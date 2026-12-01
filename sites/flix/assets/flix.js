// ══════════════════════════════════════════
//  CONFIG  (全部持久化到 localStorage)
// ══════════════════════════════════════════
const DEFAULTS = { MEDIA_URL: '/media/', HLS_URL: '/videos/', VIDEOS_URL: '/videos/', MODE: 'auto', META_SOURCE: 'none', TMDB_KEY: '' };
const VIDEO_EXTS = new Set(['mp4','mkv','webm','mov','avi','m4v','wmv','flv']);
const SUBTITLE_EXTS = new Set(['srt','vtt','ass','ssa']);
const TMDB_IMG   = 'https://image.tmdb.org/t/p/';
const META_TTL   = 48 * 3600 * 1000;

// ══════════════════════════════════════════
//  STORE  …thin localStorage wrapper
//  Future: swap _backend to 'webdav' | 'api'
//  and replace _get/_set without touching callers.
// ══════════════════════════════════════════
const Store = (() => {
  const _get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const _set = (k,v) => { try { localStorage.setItem(k,v); return true; } catch { return false; } };
  const _del = k => { try { localStorage.removeItem(k); } catch {} };
  return {
    get:     k     => _get(k),
    set:     (k,v) => _set(k, v),
    remove:  k     => _del(k),
    getJSON: k     => { try { const v=_get(k); return v?JSON.parse(v):null; } catch { return null; } },
    setJSON: (k,v) => _set(k, JSON.stringify(v)),
    keys:    prefix => Object.keys(localStorage).filter(k => k.startsWith(prefix)),
  };
})();

// ══════════════════════════════════════════
//  EPISODE PARSER
// ══════════════════════════════════════════
function parseEpisode(filename) {
  const s = filename.replace(/\.[^.]+$/, '');
  let m;
  // S01E02 / s1e2
  m = s.match(/[Ss](\d{1,2})[Ee](\d{1,2})/);
  if (m) return { season: +m[1], episode: +m[2] };
  // 第x季第y集
  m = s.match(/第(\d+)季第(\d+)集/);
  if (m) return { season: +m[1], episode: +m[2] };
  // EP01 / E01 (no season →season 1)
  m = s.match(/(?:^|[\s._\-])[Ee][Pp]?(\d{1,3})(?:[\s._\-]|$)/);
  if (m) return { season: 1, episode: +m[1] };
  // 第x集
  m = s.match(/第(\d+)集/);
  if (m) return { season: 1, episode: +m[1] };
  return null;
}

function extractYear(filename) {
  const m = filename.match(/\b(19[5-9]\d|20[012]\d)\b/);
  return m ? +m[1] : null;
}

// subtitle map: lowercase basename →{ srt: url, vtt: url, ... }
let subtitleMap = new Map();

function loadCfg() { try { const s = Store.get('flix-config'); return s ? {...DEFAULTS,...JSON.parse(s)} : {...DEFAULTS}; } catch { return {...DEFAULTS}; } }
function saveCfg(c) { Store.set('flix-config', JSON.stringify(c)); }
let CFG = loadCfg();
if (!CFG.MEDIA_URL) CFG.MEDIA_URL = '/media/';
if (!CFG.HLS_URL) CFG.HLS_URL = CFG.VIDEOS_URL || '/videos/';
CFG.VIDEOS_URL = CFG.HLS_URL;

// 鈹€鈹€ Theme 鈹€鈹€
(function() {
  const saved = Store.get('flix-theme');
  const dark  = window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.setAttribute('data-theme', saved || (dark ? 'dark' : 'light'));
})();
document.getElementById('btn-theme').addEventListener('click', () => {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  Store.set('flix-theme', next);
});

// 鈹€鈹€ Runtime state 鈹€鈹€
let allFiles    = [];
let viewMode    = 'grid';
let currentSort = 'name-asc';
let currentGenre = 'all';
let toastTimer   = null;

// ══════════════════════════════════════════
//  UTILS
// ══════════════════════════════════════════
function esc(s) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function titleGradient(name) {
  let h = 5381;
  for (let i = 0; i < name.length; i++) h = (((h << 5) + h) ^ name.charCodeAt(i)) >>> 0;
  const h1 = h % 360, h2 = (h1 + 44 + (h >> 8) % 50) % 360;
  return `linear-gradient(150deg, hsl(${h1},38%,30%) 0%, hsl(${h2},52%,42%) 100%)`;
}

function progressKey(url) { return 'flix-pos:' + encodeURIComponent(url); }
// 带上 mtime 做缓存失效：Cloudflare 默认给媒体文件 max-age=14400（4 小时），
// 文件换了名不变的话，用户最长 4 小时都拿到旧的。URL 一变缓存自然失效。
function bustVersion(ver) {
  if (!ver) return '';
  const t = new Date(ver).getTime();
  return isFinite(t) ? '?v=' + t : '';
}
function mediaUrl(name, ver) { return CFG.MEDIA_URL + encodeURIComponent(name) + bustVersion(ver); }
function hlsFolderUrl(name) { return CFG.HLS_URL + encodeURIComponent(name) + '/'; }
/** Same logical item whether HLS plays master.m3u8 or index.m3u8 */
function playbackStorageKey(f) {
  if (f.isHLS) {
    const folder = f.hlsFolder || f.name;
    return hlsFolderUrl(folder);
  }
  return f.url;
}
function playbackProgressCandidates(f) {
  const urls = [playbackStorageKey(f)];
  if (f.isHLS) {
    const base = hlsFolderUrl(f.hlsFolder || f.name);
    urls.push(base + 'index.m3u8', base + 'master.m3u8');
  }
  urls.push(f.url);
  return urls;
}
function readPlaybackProgressObject(f) {
  for (const u of playbackProgressCandidates(f)) {
    const p = Store.getJSON(progressKey(u));
    if (p) return p;
  }
  return null;
}
function getProgressForFile(f) {
  return readPlaybackProgressObject(f);
}
function getProgress(url) { return Store.getJSON(progressKey(url)); }
function saveProgress(url, pos, dur) { Store.setJSON(progressKey(url), {pos, dur}); }
function clearProgress(url) { Store.remove(progressKey(url)); }

function favKey(name) { return 'flix-fav:' + name; }
function isFav(f)     { return !!Store.get(favKey(f.name)); }
function toggleFav(f) {
  const k = favKey(f.name);
  if (Store.get(k)) { Store.remove(k); return false; }
  Store.set(k, '1'); return true;
}

const fmt = {
  size(b) {
    if (!b) return '';
    const u = ['B','KB','MB','GB'], i = b<1024?0:b<1048576?1:b<1073741824?2:3;
    return (b/Math.pow(1024,i)).toFixed(1)+' '+u[i];
  },
  date(s) {
    if (!s) return '';
    try { return new Date(s).toLocaleDateString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit'}); } catch { return ''; }
  },
  dur(sec) {
    if (!sec) return '';
    const h=Math.floor(sec/3600), m=Math.floor((sec%3600)/60), s=sec%60;
    return h>0 ? `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}` : `${m}:${String(s).padStart(2,'0')}`;
  },
  name(s) {
    return s.replace(/\.[^.]+$/,'')
      .replace(/[\[\(][^\]\)]{0,60}[\]\)]/g,'')
      .replace(/\b(1080p|720p|480p|4K|2160p|HDR|BluRay|BDRip|WEB-DL|WEBRip|HDTV|HEVC|x264|x265|AVC|AAC|AC3|DTS|FLAC|REMUX|PROPER|REPACK|EXTENDED)\b/gi,'')
      .replace(/[._\-]+/g,' ').replace(/\s+/g,' ').trim();
  },
};

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>el.classList.remove('show'), 4000);
}

// ══════════════════════════════════════════
//  META CACHE
// ══════════════════════════════════════════
const MetaCache = {
  key: n => 'flix-meta:' + encodeURIComponent(n),
  get(n) {
    const d = Store.getJSON(this.key(n));
    if (!d) return null;
    if (Date.now() - (d._ts||0) > META_TTL) { Store.remove(this.key(n)); return null; }
    return d;
  },
  set(n, d) { Store.setJSON(this.key(n), {...d, _ts: Date.now()}); },
  clear()   { Store.keys('flix-meta:').forEach(k => Store.remove(k)); },
};

// ══════════════════════════════════════════
//  METADATA PROVIDERS
// ══════════════════════════════════════════
async function fetchTMDB(rawTitle, key, yearHint) {
  const base = `https://api.themoviedb.org/3`;
  const lang = 'language=zh-CN';

  async function search(query, extra='') {
    const r = await fetch(`${base}/search/multi?api_key=${key}&query=${encodeURIComponent(query)}&${lang}&page=1${extra}`);
    if (!r.ok) throw new Error('TMDB ' + r.status);
    return (await r.json()).results || [];
  }

  // Pass 1: search with year hint for disambiguation
  let results = yearHint ? await search(rawTitle, `&year=${yearHint}`) : [];
  // Pass 2: search without year if no confident result
  if (!results.length) results = await search(rawTitle);
  // Pass 3: try title without any trailing year/tag noise
  if (!results.length && rawTitle.includes(' ')) {
    const short = rawTitle.split(' ').slice(0, 3).join(' ');
    results = await search(short);
  }

  // Pick best result: prefer high vote_count, exact year match
  let item = results[0];
  if (!item) return null;
  if (results.length > 1 && yearHint) {
    const exact = results.find(r => {
      const y = (r.release_date || r.first_air_date || '').slice(0,4);
      return y === String(yearHint);
    });
    if (exact) item = exact;
  }

  // Fetch full details for accurate genre list and runtime
  let genres = [], runtime = null, seasons = null;
  try {
    const type = item.media_type === 'tv' ? 'tv' : 'movie';
    const dr = await fetch(`${base}/${type}/${item.id}?api_key=${key}&${lang}`);
    if (dr.ok) {
      const dd = await dr.json();
      genres  = (dd.genres||[]).map(g=>g.name);
      runtime = dd.runtime || (dd.episode_run_time?.[0]) || null;
      seasons = dd.number_of_seasons || null;
    }
  } catch {}

  return {
    title:      item.title || item.name || rawTitle,
    year:       (item.release_date || item.first_air_date || '').slice(0,4),
    overview:   item.overview || '',
    poster:     item.poster_path   ? TMDB_IMG+'w342' +item.poster_path   : null,
    backdrop:   item.backdrop_path ? TMDB_IMG+'w1280'+item.backdrop_path : null,
    rating:     item.vote_average  ? item.vote_average.toFixed(1) : null,
    vote_count: item.vote_count || 0,
    genres, runtime, seasons, source: 'TMDB',
    media_type: item.media_type,
  };
}

async function fetchBangumi(title) {
  const r = await fetch(
    `https://api.bgm.tv/search/subject/${encodeURIComponent(title)}?responseGroup=large`,
    { headers: { 'User-Agent': 'flix-vault/1.0' } }
  );
  if (!r.ok) throw new Error('Bangumi ' + r.status);
  const d = await r.json();
  const item = d.list?.[0]; if (!item) return null;
  return {
    title:   item.name_cn || item.name || title,
    year:    item.air_date?.slice(0,4) || '',
    overview: item.summary || '',
    poster:  item.images?.large?.replace('http://','https://') || null,
    backdrop: null,
    rating:  item.rating?.score ? item.rating.score.toFixed(1) : null,
    genres:  (item.tags||[]).slice(0,6).map(t=>t.name),
    source: 'Bangumi',
  };
}

async function fetchMeta(f) {
  const cached = MetaCache.get(f.name); if (cached) return cached;
  if (CFG.META_SOURCE === 'none') return null;
  try {
    let m = null;
    const cleanTitle = fmt.name(f.name);
    const year = extractYear(f.name);
    if (CFG.META_SOURCE === 'tmdb' && CFG.TMDB_KEY) m = await fetchTMDB(cleanTitle, CFG.TMDB_KEY, year);
    else if (CFG.META_SOURCE === 'bangumi')          m = await fetchBangumi(cleanTitle);
    if (m) MetaCache.set(f.name, m);
    return m;
  } catch(e) { console.warn('[flix] meta:', e); return null; }
}

// ══════════════════════════════════════════
//  HLS URL RESOLVER  (standalone, used by Player)
// ══════════════════════════════════════════
async function hlsExists(url) {
  try { const r=await fetch(url,{method:'HEAD',cache:'no-store'}); if(r.ok) return true; return (await fetch(url,{cache:'no-store'})).ok; } catch { return false; }
}
async function resolveHls(folder) {
  const base = hlsFolderUrl(folder);
  for (const f of ['master.m3u8','index.m3u8']) if (await hlsExists(base+f)) return base+f;
  return base+'index.m3u8';
}

// ══════════════════════════════════════════
//  PLAYER MODULE
// ══════════════════════════════════════════
const Player = (() => {
  let _video = null, _hls = null, _currentFile = null;
  let _dragging = false, _hideTimer = null, _nextTimer = null, _nextFile = null;

  const $= id => document.getElementById(id);

  function _fmtTime(s) {
    if (!s || isNaN(s) || !isFinite(s)) return '0:00';
    const h=Math.floor(s/3600), m=Math.floor((s%3600)/60), sec=Math.floor(s%60);
    return h>0 ? `${h}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`
               : `${m}:${String(sec).padStart(2,'0')}`;
  }

  // 鈹€鈹€ Progress persistence 鈹€鈹€
  function _pKey(storageUrl) { return 'flix-pos:'+encodeURIComponent(storageUrl); }
  function _saveP(storageUrl,pos,dur) { Store.setJSON(_pKey(storageUrl),{pos,dur}); }
  function _clearP(storageUrl) { Store.remove(_pKey(storageUrl)); }

  // 鈹€鈹€ UI sync 鈹€鈹€
  function _syncPlay(paused) {
    const btn=$('player-play-btn'); if(!btn) return;
    btn.innerHTML = paused
      ? `<svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>`
      : `<svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`;
  }

  function _syncTime() {
    if (!_video) return;
    const cur=_video.currentTime||0, dur=_video.duration||0;
    $('player-cur').textContent = _fmtTime(cur);
    $('player-dur').textContent = _fmtTime(dur);
    if (dur>0 && !_dragging) {
      const pct=(cur/dur)*100;
      $('player-progress-fill').style.width = pct+'%';
      $('player-progress-thumb').style.left  = pct+'%';
    }
  }

  function _syncBuffer() {
    if (!_video?.duration) return;
    const buf=_video.buffered;
    if (!buf.length) return;
    $('player-progress-buffered').style.width = (buf.end(buf.length-1)/_video.duration*100)+'%';
  }

  function _syncVol() {
    const vol=_video?.volume??1, muted=_video?.muted??false;
    const slider=$('player-vol-slider'); if(slider) slider.value=muted?0:vol;
    const btn=$('player-vol-btn'); if(!btn) return;
    const eff = muted||vol===0;
    if (eff) btn.innerHTML=`<svg width="15" height="15" fill="currentColor" viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15" stroke="currentColor" stroke-width="2"/><line x1="17" y1="9" x2="23" y2="15" stroke="currentColor" stroke-width="2"/></svg>`;
    else if(vol<0.5) btn.innerHTML=`<svg width="15" height="15" fill="currentColor" viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 010 7.07" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>`;
    else btn.innerHTML=`<svg width="15" height="15" fill="currentColor" viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>`;
  }

  // 鈹€鈹€ Controls auto-hide 鈹€鈹€
  function _show() {
    $('player-controls').classList.add('visible');
    clearTimeout(_hideTimer);
    _hideTimer = setTimeout(()=>{ if(_video&&!_video.paused) $('player-controls').classList.remove('visible'); }, 3200);
  }

  // 鈹€鈹€ Progress bar interaction 鈹€鈹€
  function _seek(e) {
    if (!_video?.duration) return;
    const bar=$('player-progress-bar');
    const rect=bar.getBoundingClientRect();
    const x=(e.touches?e.touches[0].clientX:e.clientX)-rect.left;
    const pct=Math.max(0,Math.min(1,x/rect.width));
    _video.currentTime=pct*_video.duration;
    $('player-progress-fill').style.width=(pct*100)+'%';
    $('player-progress-thumb').style.left=(pct*100)+'%';
  }

  // 鈹€鈹€ HLS quality 鈹€鈹€
  function _fillQ() {
    const sel=$('hls-quality'); sel.innerHTML=''; sel.onchange=null;
    if (!_hls?.levels||_hls.levels.length<=1){sel.style.display='none';return;}
    sel.style.display='inline-block';
    const auto=document.createElement('option'); auto.value='-1'; auto.textContent='自动'; sel.appendChild(auto);
    _hls.levels.forEach((lvl,i)=>{
      const o=document.createElement('option'); o.value=String(i);
      o.textContent=lvl.height?`${lvl.height}p`:`档位${i+1}`; sel.appendChild(o);
    });
    sel.value=_hls.autoLevelEnabled?'-1':String(_hls.currentLevel);
    sel.onchange=()=>{_hls.currentLevel=parseInt(sel.value,10);};
    _hls.on(Hls.Events.LEVEL_SWITCHED,()=>{ if(sel.style.display!=='none') sel.value=_hls.autoLevelEnabled?'-1':String(_hls.currentLevel); });
  }

  // 鈹€鈹€ Next-up badge 鈹€鈹€
  function _showNext(next) {
    _nextFile = next;
    $('player-next-title').textContent = '▶ ' + (MetaCache.get(next.name)?.title || fmt.name(next.name));
    $('player-next-badge').classList.add('show');
    _nextTimer = setTimeout(()=>{
      if(_nextFile) { play(_nextFile); _nextFile=null; }
      $('player-next-badge').classList.remove('show');
    }, 8000);
  }
  function _cancelNext() {
    clearTimeout(_nextTimer); _nextFile=null;
    $('player-next-badge').classList.remove('show');
  }

  // 鈹€鈹€ Subtitle 鈹€鈹€
  function addSubtitle(url, label, lang) {
    if (!_video) return;
    Array.from(_video.querySelectorAll('track')).forEach(t=>t.remove());
    if (!url) { $('player-sub-btn').style.display='none'; return; }
    const track=document.createElement('track');
    track.kind='subtitles'; track.label=label||'字幕';
    track.srclang=lang||'zh'; track.src=url; track.default=true;
    _video.appendChild(track);
    if (_video.textTracks[0]) _video.textTracks[0].mode='showing';
    $('player-sub-btn').style.display='';
    $('player-sub-btn').classList.add('sub-on');
  }

  // 鈹€鈹€ Fullscreen 鈹€鈹€
  function toggleFullscreen() {
    const wrap=_video?.closest('.modal-video-wrap'); if(!wrap) return;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else wrap.requestFullscreen?.();
  }

  // 鈹€鈹€ init 鈹€鈹€
  function init(videoEl) {
    _video=videoEl;

    // Progress bar drag
    const pw=$('player-progress-wrap');
    pw.addEventListener('mousedown',  e=>{_dragging=true;_seek(e);e.preventDefault();});
    pw.addEventListener('touchstart', e=>{_dragging=true;_seek(e);},{passive:true});
    window.addEventListener('mousemove',  e=>{if(_dragging)_seek(e);});
    window.addEventListener('touchmove',  e=>{if(_dragging)_seek(e);},{passive:true});
    window.addEventListener('mouseup',  ()=>{_dragging=false;});
    window.addEventListener('touchend', ()=>{_dragging=false;});

    $('player-play-btn').addEventListener('click',()=>{ _video.paused?_video.play().catch(()=>{}):_video.pause(); _show(); });
    $('player-skip-back').addEventListener('click',()=>{ _video.currentTime=Math.max(0,_video.currentTime-10); _show(); });
    $('player-skip-fwd').addEventListener('click', ()=>{ _video.currentTime=Math.min(_video.duration||0,_video.currentTime+10); _show(); });
    $('player-vol-btn').addEventListener('click',  ()=>{ _video.muted=!_video.muted; _syncVol(); });
    $('player-vol-slider').addEventListener('input',e=>{ _video.volume=parseFloat(e.target.value); _video.muted=e.target.value==='0'; _syncVol(); });
    $('player-fs-btn').addEventListener('click', toggleFullscreen);
    $('player-sub-btn').addEventListener('click', ()=>{
      if(!_video.textTracks[0]) return;
      const showing=_video.textTracks[0].mode==='showing';
      _video.textTracks[0].mode=showing?'hidden':'showing';
      $('player-sub-btn').classList.toggle('sub-on',!showing);
    });
    $('player-next-cancel').addEventListener('click', _cancelNext);

    document.addEventListener('fullscreenchange',()=>{
      const fs=!!document.fullscreenElement;
      $('player-fs-btn').innerHTML=fs
        ?`<svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M8 3v3a2 2 0 01-2 2H3m18 0h-3a2 2 0 01-2-2V3m0 18v-3a2 2 0 012-2h3M3 16h3a2 2 0 012 2v3"/></svg>`
        :`<svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3"/></svg>`;
    });

    // Video events →sync UI
    _video.addEventListener('play',           ()=>{ _syncPlay(false); _show(); });
    _video.addEventListener('pause',          ()=>{ _syncPlay(true);  _show(); });
    _video.addEventListener('timeupdate',     ()=>{ _syncTime(); _syncBuffer(); });
    _video.addEventListener('progress',       ()=>{ _syncBuffer(); });
    _video.addEventListener('volumechange',   ()=>{ _syncVol(); });
    _video.addEventListener('durationchange', ()=>{ _syncTime(); });

    // click on video →toggle controls
    _video.addEventListener('click', ()=>{
      const ctrl=$('player-controls');
      if (ctrl.classList.contains('visible')&&!_video.paused) ctrl.classList.remove('visible');
      else _show();
    });
    videoEl.closest('.modal-video-wrap').addEventListener('mousemove', _show);
    videoEl.closest('.modal-video-wrap').addEventListener('touchstart', _show, {passive:true});

    _syncPlay(true); _syncVol();
  }

  // 鈹€鈹€ play(file) 鈹€鈹€
  async function play(f) {
    if (!_video) return;
    _cancelNext();
    _currentFile=f;
    if (_hls){_hls.destroy();_hls=null;}
    if (_video._flixOT){_video.removeEventListener('timeupdate',_video._flixOT);delete _video._flixOT;}

    let url=f.url;
    if (f.isHLS) url=await resolveHls(f.hlsFolder||f.name);
    const storageKey = playbackStorageKey(f);

    // Clear subtitle tracks
    Array.from(_video.querySelectorAll('track')).forEach(t=>t.remove());
    $('player-sub-btn').style.display='none';

    const qSel=$('hls-quality'); qSel.style.display='none'; qSel.innerHTML=''; qSel.onchange=null;

    // Resume progress
    _video.addEventListener('loadedmetadata',()=>{
      const p=readPlaybackProgressObject(f);
      if(p&&p.pos>=5&&_video.duration&&p.pos<_video.duration-3){
        try{_video.currentTime=p.pos;}catch{}
        showToast(`从 ${_fmtTime(p.pos)} 续播`);
      }
    },{once:true});

    // Save progress
    let _last=0;
    const onTime=()=>{
      const now=Date.now(); if(now-_last<2500)return; _last=now;
      const pos=_video.currentTime,dur=_video.duration;
      if(pos>5&&dur&&!isNaN(dur)) _saveP(storageKey,pos,dur);
    };
    _video.addEventListener('timeupdate',onTime);
    _video._flixOT=onTime;

    // Auto next
    _video.addEventListener('ended',()=>{
      _clearP(storageKey); renderContinue(); renderGrid();
      const idx=allFiles.findIndex(x=>x.url===f.url);
      const next=(idx>=0&&idx<allFiles.length-1)?allFiles[idx+1]:null;
      if(next) _showNext(next);
    },{once:true});

    // Load source
    if(f.isHLS&&Hls.isSupported()){
      _hls=new Hls({enableWorker:true,lowLatencyMode:false,abrEwmaDefaultEstimate:500000,maxBufferLength:45,maxMaxBufferLength:90});
      _hls.attachMedia(_video);
      _hls.loadSource(url);
      _hls.on(Hls.Events.MANIFEST_PARSED,()=>{ _fillQ(); _video.play().catch(()=>{}); });
      _hls.on(Hls.Events.ERROR,(_,d)=>{ if(d.fatal) showToast('播放中断，请检查网络或重试'); });
    } else if(f.isHLS&&_video.canPlayType('application/vnd.apple.mpegurl')){
      _video.src=url; _video.load(); _video.play().catch(()=>{});
    } else {
      _video.src=url; _video.load();
    }

    // Auto-mount subtitle (SRT/VTT in same directory)
    (() => {
      const base = f.name.replace(/\.[^.]+$/, '').toLowerCase();
      const subs = subtitleMap.get(base);
      if (subs) {
        // Prefer VTT (native browser support), fallback SRT
        const sub = subs.vtt || subs.srt;
        if (sub) addSubtitle(sub.url, sub.label || '字幕', 'zh');
      }
    })();

    // Update header
    const meta=MetaCache.get(f.name);
    const clean=meta?.title||fmt.name(f.name);
    $('modal-title').textContent=clean;
    $('modal-top-meta').textContent=[f.isHLS?'HLS':(f.name.split('.').pop()||'').toUpperCase(),fmt.size(f.size)].filter(Boolean).join(' · ');
    $('modal-size').textContent=fmt.size(f.size);
    $('modal-date').textContent=fmt.date(f.mtime);
    const dl=$('modal-dl'); dl.href=url; dl.download=f.isHLS?(f.name||'playlist')+'.m3u8':(f.name||'video');

    _show();
  }

  // 鈹€鈹€ destroy 鈹€鈹€
  function destroy() {
    _cancelNext();
    if(_video){
      if(_video._flixOT){_video.removeEventListener('timeupdate',_video._flixOT);delete _video._flixOT;}
      _video.pause(); _video.src='';
      Array.from(_video.querySelectorAll('track')).forEach(t=>t.remove());
    }
    if(_hls){_hls.destroy();_hls=null;}
    _currentFile=null; clearTimeout(_hideTimer);
    const qSel=$('hls-quality');
    if(qSel){qSel.style.display='none';qSel.innerHTML='';qSel.onchange=null;}
    const ctrl=$('player-controls'); if(ctrl) ctrl.classList.remove('visible');
    $('player-next-badge')?.classList.remove('show');
  }

  // 鈹€鈹€ keyboard handler (called from global keydown) 鈹€鈹€
  function handleKey(key) {
    if(!_video) return false;
    if(key===' ')           {_video.paused?_video.play().catch(()=>{}):_video.pause();_show();return true;}
    if(key==='ArrowLeft')   {_video.currentTime=Math.max(0,_video.currentTime-10);_show();return true;}
    if(key==='ArrowRight')  {_video.currentTime=Math.min(_video.duration||0,_video.currentTime+10);_show();return true;}
    if(key==='ArrowUp')     {_video.volume=Math.min(1,_video.volume+0.1);return true;}
    if(key==='ArrowDown')   {_video.volume=Math.max(0,_video.volume-0.1);return true;}
    if(key==='f'||key==='F'){toggleFullscreen();return true;}
    if(key==='m'||key==='M'){_video.muted=!_video.muted;_syncVol();return true;}
    return false;
  }

  return {
    init, play, destroy, addSubtitle, toggleFullscreen, handleKey,
    get currentFile() { return _currentFile; }
  };
})();

// ══════════════════════════════════════════
//  THUMB VIDEO (event-driven, no polling)
// ══════════════════════════════════════════
function setupThumbVideo(vid, url, seekTo) {
  if (!url) return;
  let done=false, tid=null;
  const target = vid.closest('.poster-wrap') || vid.closest('.grid-thumb') || vid.closest('.list-thumb') || vid.closest('.cw-thumb');
  function commit() {
    if (done || !vid.videoWidth || !vid.videoHeight) return;
    done=true; clearTimeout(tid);
    vid.classList.add('loaded');
    if (target) { target.classList.add('thumb-ready'); const ph=target.querySelector('.poster-ph'); if(ph) ph.style.opacity='0'; }
  }
  function start() {
    if (vid.dataset.ts) return; vid.dataset.ts='1';
    vid.setAttribute('muted',''); vid.setAttribute('playsinline',''); vid.setAttribute('webkit-playsinline',''); vid.setAttribute('x5-playsinline','true');
    vid.muted=true; vid.defaultMuted=true; vid.playsInline=true; vid.preload='metadata'; vid.src=url;
    vid.addEventListener('loadedmetadata', () => {
      try { vid.currentTime = (seekTo && isFinite(seekTo)) ? seekTo : ((vid.duration&&isFinite(vid.duration)) ? Math.min(0.2, vid.duration*0.02) : 0.1); } catch {}
    }, {once:true});
    vid.addEventListener('seeked',  ()=>setTimeout(commit,80), {once:true});
    vid.addEventListener('canplay', ()=>setTimeout(commit,80), {once:true});
    vid.addEventListener('error',   ()=>clearTimeout(tid),     {once:true});
    tid = setTimeout(()=>{ if(!done) commit(); }, 10000);
    try { vid.load(); } catch {}
  }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(e=>{ if(e[0].isIntersecting){io.disconnect();start();} },{rootMargin:'200px'});
    io.observe(vid);
    setTimeout(()=>{ if(!vid.dataset.ts){try{io.disconnect()}catch{} start();} }, 2000);
  } else { start(); }
}

// ══════════════════════════════════════════
//  SERVER THUMB
//  优先用服务端预生成的封面（几十 KB 的 jpg），
//  拿不到才回退到上面那套「加载视频抽一帧」的昂贵做法。
//  —— 上行只有 3Mbps 时，前端抽帧会互相抢带宽，基本出不来。
// ══════════════════════════════════════════
function serveThumbUrl(name, ver) {
  const stem = String(name || '').replace(/\.[^.]+$/, '');
  return stem ? '/thumbs/' + encodeURIComponent(stem) + '.jpg' + bustVersion(ver) : '';
}

// 给 <img> 挂上「成功就淡入 / 404 就换成 <video> 抽帧」的逻辑
function thumbWithFallback(img, f, seekTo, videoCls) {
  const parent = img.parentNode, next = img.nextSibling;
  const reveal = () => img.classList.add('vis', 'loaded');
  img.addEventListener('load', reveal, { once: true });
  img.addEventListener('error', () => {
    if (parent && img.parentNode === parent) parent.removeChild(img);
    if (!parent || f.isHLS || !f.url) return;
    const v = document.createElement('video');
    if (videoCls) v.className = videoCls;
    v.preload = 'none'; v.muted = true; v.playsInline = true;
    parent.insertBefore(v, next);
    setupThumbVideo(v, f.url, seekTo);
  }, { once: true });
  if (img.complete && img.naturalWidth) reveal();
}

// ══════════════════════════════════════════
//  POSTER CARD (used in all rows)
// ══════════════════════════════════════════
function makePosterCard(f, i, opts={}) {
  const card = document.createElement('div');
  card.className = 'poster-card';
  card.style.animationDelay = Math.min(i*25,280)+'ms';

  const meta    = MetaCache.get(f.name);
  const grad    = titleGradient(f.name);
  const clean   = fmt.name(f.name);
  const poster  = meta?.poster || '';
  const rating  = meta?.rating || '';
  const fav     = isFav(f);
  const prog    = getProgressForFile(f);
  const pct     = prog?.dur ? Math.min(prog.pos/prog.dur, 1) : 0;
  const ext     = f.isHLS ? 'HLS' : (f.name.split('.').pop()||'').toUpperCase();
  const seekTo  = prog?.pos || undefined;

  card.innerHTML = `
    <div class="poster-wrap">
      <div class="poster-ph">
        <div class="poster-ph-bg" style="background:${grad}"></div>
        <div class="poster-ph-letter">${esc(clean)}</div>
      </div>
      ${poster ? `<img class="poster-img" src="${esc(poster)}" alt="" loading="lazy">` : ''}
      ${!poster && !f.isHLS && !opts.nothumb ? `<img class="poster-img thumb-src" src="${esc(serveThumbUrl(f.name, f.mtime))}" alt="" loading="lazy" decoding="async">` : ''}
      <div class="poster-badges">
        ${rating ? `<span class="badge badge-star">★${esc(rating)}</span>` : '<span></span>'}
        ${f.isHLS ? `<span class="badge badge-hls">HLS</span>` : ''}
      </div>
      ${pct > 0.01 ? `<div class="poster-progress"><div class="poster-progress-fill" style="width:${Math.round(pct*100)}%"></div></div>` : ''}
      <div class="poster-overlay">
        <div class="poster-play-ring">
          <svg width="12" height="12" fill="currentColor" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>
        </div>
        <div class="poster-actions-row">
          <button class="poster-action-btn fav-btn${fav?' fav-on':''}" title="收藏">
            <svg width="11" height="11" fill="${fav?'currentColor':'none'}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
          </button>
          <button class="poster-action-btn info-btn" title="详情">
            <svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          </button>
        </div>
      </div>
    </div>
    <div class="poster-info">
      <div class="poster-title">${esc(meta?.title||clean)}</div>
      <div class="poster-meta">${meta?.year||''} ${rating?'★'+rating:ext}</div>
    </div>`;

  // lazy-load poster img
  const img = card.querySelector('.poster-img');
  if (img) { img.onload=()=>img.classList.add('vis'); if(img.complete) img.classList.add('vis'); }

  // thumbnail: 服务端封面优先，拿不到才回退前端抽帧
  const thumbImg = card.querySelector('.thumb-src');
  if (thumbImg) thumbWithFallback(thumbImg, f, seekTo, 'poster-vid');

  // events
  card.querySelector('.poster-play-ring').addEventListener('click', e => { e.stopPropagation(); openPlayer(f); });
  card.querySelector('.fav-btn').addEventListener('click', e => {
    e.stopPropagation();
    const on = toggleFav(f);
    const btn = e.currentTarget;
    btn.classList.toggle('fav-on', on);
    btn.querySelector('svg').setAttribute('fill', on?'currentColor':'none');
    showToast(on ? '已加入收藏' : '已取消收藏');
    renderFavRow();
  });
  card.querySelector('.info-btn').addEventListener('click', e => { e.stopPropagation(); openDetail(f); });
  card.addEventListener('click', () => openDetail(f));
  return card;
}

// ══════════════════════════════════════════
//  ROWS
// ══════════════════════════════════════════
function renderContinue() {
  const sec   = document.getElementById('section-continue');
  const row   = document.getElementById('row-continue');
  const items = allFiles.map(f => { const p=getProgressForFile(f); return p?{f,p}:null; }).filter(Boolean)
    .sort((a,b)=>b.p.pos-a.p.pos);
  if (!items.length) { sec.style.display='none'; return; }
  sec.style.display='';
  row.innerHTML='';
  items.forEach(({f,p},i) => row.appendChild(makePosterCard(f,i)));
}

function renderFavRow() {
  const sec  = document.getElementById('section-fav');
  const row  = document.getElementById('row-fav');
  const favs = allFiles.filter(isFav);
  if (!favs.length) { sec.style.display='none'; return; }
  sec.style.display='';
  row.innerHTML='';
  favs.forEach((f,i) => row.appendChild(makePosterCard(f,i,{nothumb:true})));
}

// ══════════════════════════════════════════
//  GRID & LIST CARDS
// ══════════════════════════════════════════
function makeGridCard(f, i) {
  const card   = document.createElement('div');
  card.className = 'grid-card';
  card.style.animationDelay = Math.min(i*22,200)+'ms';

  const meta   = MetaCache.get(f.name);
  const grad   = titleGradient(f.name);
  const clean  = fmt.name(f.name);
  const poster = meta?.poster || '';
  const prog   = getProgressForFile(f);
  const pct    = prog?.dur ? Math.min(prog.pos/prog.dur,1) : 0;
  const ext    = f.isHLS?'HLS':(f.name.split('.').pop()||'').toUpperCase();
  const fav    = isFav(f);

  card.innerHTML = `
    <div class="grid-thumb${poster?' has-img':''}">
      <div class="grid-thumb-ph"><div class="grid-thumb-ph-inner" style="background:${grad};position:absolute;inset:0;border-radius:inherit"></div></div>
      ${poster ? `<img class="cover" src="${esc(poster)}" alt="" loading="lazy">` : ''}
      ${!f.isHLS && !poster ? `<img class="cover thumb-src" src="${esc(serveThumbUrl(f.name, f.mtime))}" alt="" loading="lazy" decoding="async">` : ''}
      <div class="play-overlay">
        <div class="play-ring"><svg width="12" height="12" fill="currentColor" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg></div>
      </div>
      ${pct>0.01?`<div class="card-progress"><div class="card-progress-fill" style="width:${Math.round(pct*100)}%"></div></div>`:''}
      ${f.isHLS?'<div class="grid-update">HLS</div>':''}
      ${meta?.rating?`<div style="position:absolute;top:6px;left:6px;background:rgba(0,0,0,.55);backdrop-filter:blur(4px);color:var(--star);font-size:.62rem;font-weight:700;padding:2px 5px;border-radius:4px">★${esc(meta.rating)}</div>`:''}
      <button class="grid-fav-btn${fav?' fav-on':''}" style="position:absolute;top:5px;right:5px;width:26px;height:26px;border-radius:50%;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.18);cursor:pointer;display:grid;place-items:center;color:${fav?'var(--accent-warm)':'rgba(255,255,255,.7)'};backdrop-filter:blur(4px);transition:all .15s" title="收藏">
        <svg width="11" height="11" fill="${fav?'currentColor':'none'}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
      </button>
    </div>
    <div class="grid-info">
      <div class="grid-title">${esc(meta?.title||clean)}</div>
      <div class="grid-meta">
        ${f.episode?`<span style="color:var(--accent-warm);font-weight:600;font-size:.65rem">S${String(f.episode.season).padStart(2,'0')}E${String(f.episode.episode).padStart(2,'0')}</span><span class="dot">·</span>`:''}
        ${meta?.year?`<span>${esc(meta.year)}</span><span class="dot">·</span>`:''}
        <span class="ext-tag">${esc(ext)}</span>
        ${meta?.genres?.[0]?`<span class="dot">·</span><span>${esc(meta.genres[0])}</span>`:''}
      </div>
    </div>`;

  const img = card.querySelector('.cover');
  if (img) { img.onload=()=>img.classList.add('vis'); if(img.complete) img.classList.add('vis'); }
  const gridThumb = card.querySelector('.thumb-src');
  if (gridThumb) thumbWithFallback(gridThumb, f, undefined, '');

  const favBtn = card.querySelector('.grid-fav-btn');
  favBtn.addEventListener('click', e => {
    e.stopPropagation();
    const on = toggleFav(f);
    favBtn.classList.toggle('fav-on', on);
    favBtn.querySelector('svg').setAttribute('fill', on?'currentColor':'none');
    favBtn.style.color = on ? 'var(--accent-warm)' : 'rgba(255,255,255,.7)';
    showToast(on ? '已加入收藏' : '已取消收藏');
    renderFavRow();
  });

  card._flixFile = f;
  card.addEventListener('click', () => openDetail(f));
  return card;
}

function makeListCard(f, i) {
  const div    = document.createElement('div');
  div.className = 'list-card';
  div.style.animationDelay = Math.min(i*18,180)+'ms';

  const meta   = MetaCache.get(f.name);
  const grad   = titleGradient(f.name);
  const clean  = fmt.name(f.name);
  const fav    = isFav(f);
  const ext    = f.isHLS?'HLS':(f.name.split('.').pop()||'').toUpperCase();

  div.innerHTML = `
    <div class="list-thumb">
      <div style="position:absolute;inset:0;background:${grad}"></div>
      ${!f.isHLS?`<img class="thumb-src" src="${esc(serveThumbUrl(f.name, f.mtime))}" alt="" loading="lazy" decoding="async">`:''}
    </div>
    <div class="list-info">
      <div class="list-title">${esc(meta?.title||clean)}</div>
      <div class="list-meta">
        ${f.size?`<span>${fmt.size(f.size)}</span>`:''}
        <span class="ext-tag">${esc(ext)}</span>
        ${f.mtime?`<span>${fmt.date(f.mtime)}</span>`:''}
        ${meta?.rating?`<span class="star-txt">★${esc(meta.rating)}</span>`:''}
      </div>
    </div>
    <div class="list-right">
      <button class="list-fav-btn${fav?' fav-on':''}" title="收藏">
        <svg width="11" height="11" fill="${fav?'currentColor':'none'}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
      </button>
      <div class="list-play-btn">
        <svg width="11" height="11" fill="currentColor" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>
      </div>
    </div>`;

  const listThumb = div.querySelector('.thumb-src');
  if (listThumb) thumbWithFallback(listThumb, f, undefined, '');

  div.querySelector('.list-fav-btn').addEventListener('click', e => {
    e.stopPropagation();
    const on = toggleFav(f);
    const btn = e.currentTarget;
    btn.classList.toggle('fav-on', on);
    btn.querySelector('svg').setAttribute('fill', on?'currentColor':'none');
    showToast(on ? '已加入收藏' : '已取消收藏');
    renderFavRow();
  });
  div._flixFile = f;
  div.addEventListener('click', () => openDetail(f));
  return div;
}

// ══════════════════════════════════════════
//  SKELETON
// ══════════════════════════════════════════
function showSkeletons(n) {
  const grid = document.getElementById('grid');
  grid.className = viewMode==='grid' ? 'grid-view' : 'list-view';
  grid.innerHTML = '';
  const c = Math.min(n, viewMode==='grid' ? 12 : 6);
  for (let i=0; i<c; i++) {
    const s=document.createElement('div'); s.className='skeleton-card';
    s.innerHTML='<div class="skeleton-thumb"></div><div class="skeleton-body"><div class="skeleton-line w65"></div><div class="skeleton-line w40"></div></div>';
    grid.appendChild(s);
  }
}

// ══════════════════════════════════════════
//  RENDER / SORT / FILTER
// ══════════════════════════════════════════
function sortList(arr) {
  const a=[...arr];
  switch(currentSort) {
    case 'name-asc':  return a.sort((x,y)=>x.name.localeCompare(y.name));
    case 'name-desc': return a.sort((x,y)=>y.name.localeCompare(x.name));
    case 'size-desc': return a.sort((x,y)=>y.size-x.size);
    case 'date-desc': return a.sort((x,y)=>new Date(y.mtime)-new Date(x.mtime));
    case 'date-asc':  return a.sort((x,y)=>new Date(x.mtime)-new Date(y.mtime));
    case 'ep-asc':    return a.sort((x,y)=>{
      const sx=x.episode, sy=y.episode;
      if (!sx&&!sy) return x.name.localeCompare(y.name);
      if (!sx) return 1; if (!sy) return -1;
      return sx.season!==sy.season ? sx.season-sy.season : sx.episode-sy.episode;
    });
  }
  return a;
}

function renderGrid() {
  const q  = document.getElementById('search').value.trim().toLowerCase();
  let list = allFiles.filter(f => {
    if (q) {
      const m = MetaCache.get(f.name);
      if (!f.name.toLowerCase().includes(q) && !fmt.name(f.name).toLowerCase().includes(q) && !(m?.title||'').toLowerCase().includes(q)) return false;
    }
    if (currentGenre !== 'all') {
      const m = MetaCache.get(f.name);
      if (!(m?.genres||[]).includes(currentGenre)) return false;
    }
    // Tab type filter (only applies when meta is available; uncached items pass through)
    if (currentTab === 'movie') {
      const m = MetaCache.get(f.name);
      if (m && m.media_type !== 'movie') return false;
    } else if (currentTab === 'tv') {
      const m = MetaCache.get(f.name);
      if (m && m.media_type !== 'tv') return false;
    } else if (currentTab === 'anime') {
      const m = MetaCache.get(f.name);
      if (m && m.source !== 'Bangumi' && !(m.genres||[]).some(g => ['动画','Animation','Anime'].includes(g))) return false;
    }
    return true;
  });
  list = sortList(list);

  document.getElementById('count-txt').textContent = list.length + ' 部';
  const ct2 = document.getElementById('count-txt2'); if(ct2) ct2.textContent = list.length + ' 部影片';

  const isSearch = !!q;
  // Only show continue/fav rows on 'all' tab when not searching
  const showRows = !isSearch && (currentTab === 'all' || currentTab === 'home');
  document.getElementById('section-continue').style.display = showRows ? '' : 'none';
  document.getElementById('section-fav').style.display      = showRows ? '' : 'none';
  if (showRows) { renderContinue(); renderFavRow(); }

  const grid = document.getElementById('grid');
  grid.className = viewMode==='grid' ? 'grid-view' : 'list-view';

  if (!list.length) {
    setState(isSearch ? '没有找到结果' : '影库为空', isSearch ? '试试其他关键词' : '');
    return;
  }
  document.getElementById('state').style.display = 'none';
  grid.innerHTML = '';

  // 鈹€鈹€ Windowed (chunked) rendering 鈹€鈹€
  // Avoids freezing the main thread on large libraries by rendering in batches.
  const CHUNK = 48;
  let rendered = 0;
  let _sentinel = null;
  let _io = null;

  function renderChunk() {
    const slice = list.slice(rendered, rendered + CHUNK);
    if (!slice.length) { _cleanup(); return; }
    const frag = document.createDocumentFragment();
    const mk = viewMode==='grid' ? makeGridCard : makeListCard;
    slice.forEach((f, i) => {
      const card = mk(f, rendered + i);
      card._flixFile = f;
      frag.appendChild(card);
    });
    rendered += slice.length;
    if (_sentinel && _sentinel.parentNode === grid) grid.insertBefore(frag, _sentinel);
    else grid.appendChild(frag);
    if (rendered >= list.length) _cleanup();
  }

  function _cleanup() {
    if (_io) { _io.disconnect(); _io = null; }
    if (_sentinel && _sentinel.parentNode) { _sentinel.remove(); _sentinel = null; }
  }

  if (list.length > CHUNK) {
    _sentinel = document.createElement('div');
    _sentinel.style.cssText = 'height:1px;grid-column:1/-1;pointer-events:none';
    grid.appendChild(_sentinel);
    _io = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) renderChunk();
    }, { rootMargin: '400px' });
    _io.observe(_sentinel);
  }
  renderChunk();

  // Async meta fetch for uncached items (throttled, 3 concurrent)
  if (CFG.META_SOURCE !== 'none') {
    const uncached = list.filter(f => !MetaCache.get(f.name));
    let idx = 0;
    const batch = () => {
      const slice = uncached.slice(idx, idx+3); idx+=3;
      if (!slice.length) return;
      Promise.allSettled(slice.map(f => fetchMeta(f).then(m => { if(m) renderGenreChips(); }))).finally(() => setTimeout(batch, 400));
    };
    batch();
  }
}

function render() {
  renderContinue(); renderFavRow(); renderRecentRow(); renderGrid();
  updateStats();
  // update continuing count in quick btn
  const watching = allFiles.filter(f=>{const p=getProgressForFile(f);return p&&p.pos>5;});
  const sub = document.getElementById('qbtn-continue-sub');
  if (sub) sub.textContent = watching.length ? watching.length+'部未完成' : '暂无记录';
}

// ══════════════════════════════════════════
//  GENRE CHIPS (dynamic from meta cache)
// ══════════════════════════════════════════
function renderGenreChips() {
  const genres = new Set();
  allFiles.forEach(f => { (MetaCache.get(f.name)?.genres||[]).forEach(g=>genres.add(g)); });
  const container = document.getElementById('genre-chips');
  const group     = document.getElementById('genre-group');
  container.innerHTML = '';
  if (!genres.size) { group.style.display='none'; return; }
  group.style.display='';
  genres.forEach(g => {
    const chip = document.createElement('button');
    chip.className = 'chip' + (currentGenre===g?' active':'');
    chip.textContent = g; chip.dataset.genre = g;
    chip.addEventListener('click', () => {
      currentGenre = chip.classList.contains('active') ? 'all' : g;
      container.querySelectorAll('.chip').forEach(c=>c.classList.remove('active'));
      if (currentGenre!=='all') chip.classList.add('active');
      renderGrid();
    });
    container.appendChild(chip);
  });
}

// ══════════════════════════════════════════
//  API STATUS BADGE
// ══════════════════════════════════════════
function updateApiStatus() {
  const el = document.getElementById('api-status');
  if (CFG.META_SOURCE !== 'none') {
    const label = CFG.META_SOURCE==='tmdb' ? 'TMDB' : 'BGM';
    el.innerHTML = `<span class="api-badge on"><span class="api-dot"></span>${label}</span>`;
  } else { el.innerHTML = ''; }
}

// ══════════════════════════════════════════
//  DETAIL PANEL
// ══════════════════════════════════════════
function openDetail(f) {
  const panel = document.getElementById('detail-panel');
  const clean = fmt.name(f.name);
  const grad  = titleGradient(f.name);

  // reset
  const dpBg = document.getElementById('dp-bg');
  dpBg.style.cssText = `background:${grad};position:absolute;inset:0;background-size:cover;background-position:center;opacity:0.35;filter:blur(3px);transform:scale(1.1)`;
  const dpPoster = document.getElementById('dp-poster');
  dpPoster.innerHTML = `<div style="position:absolute;inset:0;background:${grad}"></div>`;
  document.getElementById('dp-title').textContent = clean;
  document.getElementById('dp-meta').innerHTML = `
    <span>${esc(f.isHLS?'HLS':(f.name.split('.').pop()||'').toUpperCase())}</span>
    ${f.size?`<span>·</span><span>${fmt.size(f.size)}</span>`:''}
    ${f.mtime?`<span>·</span><span>${fmt.date(f.mtime)}</span>`:''}`;
  document.getElementById('dp-genres').innerHTML = '';
  document.getElementById('dp-overview').textContent = '';
  document.getElementById('dp-fileinfo').innerHTML = `
    <span><strong>文件名</strong> ${esc(f.name)}</span>
    ${f.size?`<span><strong>大小</strong> ${fmt.size(f.size)}</span>`:''}
    ${f.mtime?`<span><strong>日期</strong> ${fmt.date(f.mtime)}</span>`:''}
    <span><strong>格式</strong> ${esc(f.isHLS?'HLS (m3u8)':(f.name.split('.').pop()||'').toUpperCase())}</span>
    ${f.episode?`<span><strong>集数</strong> S${String(f.episode.season).padStart(2,'0')}E${String(f.episode.episode).padStart(2,'0')}</span>`:''}
    ${subtitleMap.has(f.name.replace(/\.[^.]+$/,'').toLowerCase())?`<span><strong>字幕</strong> ✓ 自动挂载</span>`:''}
  `;

  // actions
  const actions = document.getElementById('dp-actions');
  const favOn = isFav(f);
  actions.innerHTML = `
    <button class="btn primary dp-play">
      <svg width="11" height="11" fill="currentColor" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg> 播放
    </button>
    <a class="btn dp-dl" href="${esc(f.url)}" download="${esc(f.name)}">
      <svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
      </svg> 下载
    </a>
    <button class="btn dp-fav${favOn?' fav-on':''}">
      <svg width="11" height="11" fill="${favOn?'currentColor':'none'}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
      ${favOn ? '已收藏' : '收藏'}
    </button>`;
  actions.querySelector('.dp-play').onclick = () => { closeDetail(); openPlayer(f); };
  actions.querySelector('.dp-fav').onclick  = () => {
    const on = toggleFav(f);
    const btn = actions.querySelector('.dp-fav');
    btn.classList.toggle('fav-on', on);
    btn.querySelector('svg').setAttribute('fill', on?'currentColor':'none');
    btn.childNodes[btn.childNodes.length-1].textContent = on ? ' 已收藏' : ' 收藏';
    showToast(on ? '已加入收藏' : '已取消收藏');
    renderFavRow();
  };

  panel.classList.add('open');

  // populate from cache or fetch
  const cached = MetaCache.get(f.name);
  if (cached) { fillDetailMeta(cached); }
  else if (CFG.META_SOURCE !== 'none') {
    const loading = document.getElementById('dp-loading');
    loading.style.display = 'flex';
    fetchMeta(f).then(m => {
      loading.style.display = 'none';
      if (m) { fillDetailMeta(m); renderGrid(); renderGenreChips(); }
    }).catch(() => { loading.style.display = 'none'; });
  }
}

function fillDetailMeta(m) {
  document.getElementById('dp-title').textContent = m.title || document.getElementById('dp-title').textContent;
  let mh = '';
  if (m.rating)     mh += `<span class="detail-rating">★${esc(m.rating)}</span>`;
  if (m.year)       mh += `<span>${esc(m.year)}</span>`;
  if (m.runtime)    mh += `<span>${m.runtime} 分钟</span>`;
  if (m.seasons)    mh += `<span>${m.seasons} 季</span>`;
  if (m.source)     mh += `<span>· ${esc(m.source)}</span>`;
  if (m.media_type) mh += `<span>· ${m.media_type==='tv'?'剧集':'电影'}</span>`;
  document.getElementById('dp-meta').innerHTML = mh;
  document.getElementById('dp-genres').innerHTML = (m.genres||[]).map(g=>`<span class="detail-genre-tag">${esc(g)}</span>`).join('');
  document.getElementById('dp-overview').textContent = m.overview || '';
  if (m.backdrop || m.poster) {
    const bg = document.getElementById('dp-bg');
    bg.style.backgroundImage = `url(${m.backdrop || m.poster})`;
  }
  if (m.poster) {
    const pw = document.getElementById('dp-poster');
    const img = document.createElement('img');
    img.src=m.poster; img.alt='';
    img.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover';
    pw.appendChild(img);
  }
}

function closeDetail() { document.getElementById('detail-panel').classList.remove('open'); }

// ══════════════════════════════════════════
//  PLAYER OPEN / CLOSE  (thin wrappers over Player module)
// ══════════════════════════════════════════
async function openPlayer(f) {
  document.getElementById('modal').classList.add('open');
  await Player.play(f);
}
function closePlayer() {
  document.getElementById('modal').classList.remove('open');
  Player.destroy();
  setTimeout(()=>{ renderContinue(); renderGrid(); }, 400);
}

// ══════════════════════════════════════════
//  SETTINGS
// ══════════════════════════════════════════
function updateSettingsUI() {
  const src = document.getElementById('cfg-meta-source').value;
  document.getElementById('tmdb-key-row').style.display    = src==='tmdb'    ? 'flex'  : 'none';
  document.getElementById('bangumi-hint-row').style.display = src==='bangumi' ? 'block' : 'none';
  const badge = document.getElementById('api-badge-settings');
  const key   = document.getElementById('cfg-tmdb-key').value;
  const on    = src!=='none' && (src!=='tmdb'||key);
  badge.className = on ? 'api-badge on' : 'api-badge off';
  badge.innerHTML = `<span class="api-dot"></span>${on ? (src === 'tmdb' ? 'TMDB 已启用' : 'Bangumi 已启用') : '未启用'}`;
}

function openSettings() {
  document.getElementById('cfg-url').value         = CFG.MEDIA_URL;
  document.getElementById('cfg-hls-url').value     = CFG.HLS_URL;
  document.getElementById('cfg-mode').value        = CFG.MODE;
  document.getElementById('cfg-meta-source').value = CFG.META_SOURCE;
  document.getElementById('cfg-tmdb-key').value    = CFG.TMDB_KEY;
  updateSettingsUI();
  document.getElementById('settings-modal').classList.add('open');
}
function closeSettings() { document.getElementById('settings-modal').classList.remove('open'); }

// ══════════════════════════════════════════
//  LOAD
// ══════════════════════════════════════════
function setState(title, desc) {
  document.getElementById('state').style.display = 'flex';
  document.getElementById('grid').innerHTML = '';
  document.getElementById('state-title').textContent = title;
  document.getElementById('state-desc').textContent  = desc;
  document.getElementById('count-txt').textContent   = '';
  const c2 = document.getElementById('count-txt2'); if(c2) c2.textContent='';
}

async function fetchAutoindex(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.json();
}

function mergeSubtitleEntry(name, url) {
  const base = name.replace(/(\.[a-z]{2,3})?\.[^.]+$/, '').toLowerCase();
  if (!subtitleMap.has(base)) subtitleMap.set(base, {});
  const ext = (name.split('.').pop() || '').toLowerCase();
  const langM = name.match(/\.([a-z]{2,3})\.[^.]+$/);
  const label = langM ? ({ zh:'中文', en:'English', ja:'日本語' }[langM[1]] || langM[1]) : '字幕';
  subtitleMap.get(base)[ext] = { url, label };
}

async function load() {
  setState('加载中...', ''); showSkeletons(12);
  try {
    allFiles = [];
    subtitleMap.clear();

    const [mediaData, hlsData] = await Promise.all([
      CFG.MODE === 'hls' ? Promise.resolve([]) : fetchAutoindex(CFG.MEDIA_URL).catch(() => []),
      CFG.MODE === 'direct' ? Promise.resolve([]) : fetchAutoindex(CFG.HLS_URL).catch(() => [])
    ]);

    if (CFG.MODE !== 'hls') {
      for (const f of mediaData) {
        if (f.type !== 'file') continue;
        const ext = (f.name.split('.').pop() || '').toLowerCase();
        if (VIDEO_EXTS.has(ext)) {
          allFiles.push({ name:f.name, size:f.size||0, mtime:f.mtime, url:mediaUrl(f.name, f.mtime), isHLS:false });
        } else if (SUBTITLE_EXTS.has(ext)) {
          mergeSubtitleEntry(f.name, mediaUrl(f.name, f.mtime));
        }
      }
    }

    if (CFG.MODE !== 'direct') {
      for (const f of hlsData) {
        if (f.type !== 'directory') continue;
        allFiles.push({ name:f.name, size:f.size||0, mtime:f.mtime, url:hlsFolderUrl(f.name)+'index.m3u8', isHLS:true, hlsFolder:f.name });
      }
    }

    allFiles.sort((a,b) => (new Date(b.mtime||0)) - (new Date(a.mtime||0)));

    // Attach episode info to every file
    allFiles.forEach(f => { f.episode = parseEpisode(f.name); });

    if (!allFiles.length) { setState('影库为空', '将直链文件放入 ' + CFG.MEDIA_URL + '，或将 HLS 目录放入 ' + CFG.HLS_URL + '，刷新即可'); return; }
    document.getElementById('state').style.display='none';
    updateApiStatus();
    renderGenreChips();
    HeroCarousel.build(allFiles);
    switchTab('home');
    render();
  } catch(e) {
    setState('连接失败', '请检查 Nginx autoindex_format json 是否已开启，并确认 ' + CFG.MEDIA_URL + ' 与 ' + CFG.HLS_URL + ' 可用');
    console.error(e);
  }
}

// ══════════════════════════════════════════
//  EVENT BINDINGS
// ══════════════════════════════════════════
document.getElementById('modal-close').addEventListener('click', closePlayer);
document.getElementById('modal-backdrop').addEventListener('click', closePlayer);
document.getElementById('detail-close').addEventListener('click', closeDetail);
document.getElementById('detail-backdrop').addEventListener('click', closeDetail);
document.getElementById('btn-settings').addEventListener('click', openSettings);
document.getElementById('settings-close').addEventListener('click', closeSettings);
document.getElementById('settings-cancel').addEventListener('click', closeSettings);
document.getElementById('settings-backdrop').addEventListener('click', closeSettings);
document.getElementById('cfg-meta-source').addEventListener('change', updateSettingsUI);
document.getElementById('cfg-tmdb-key').addEventListener('input', updateSettingsUI);

document.getElementById('settings-save').addEventListener('click', () => {
  CFG.MEDIA_URL   = document.getElementById('cfg-url').value.trim() || '/media/';
  CFG.HLS_URL     = document.getElementById('cfg-hls-url').value.trim() || '/videos/';
  CFG.VIDEOS_URL  = CFG.HLS_URL;
  CFG.MODE        = document.getElementById('cfg-mode').value;
  CFG.META_SOURCE = document.getElementById('cfg-meta-source').value;
  CFG.TMDB_KEY    = document.getElementById('cfg-tmdb-key').value.trim();
  saveCfg(CFG);
  closeSettings();
  MetaCache.clear();
  updateApiStatus();
  showToast('设置已保存，正在重新加载');
  setTimeout(load, 300);
});


// ══════════════════════════════════════════
//  HERO CAROUSEL
// ══════════════════════════════════════════
const HeroCarousel = (() => {
  let slides = [], cur = 0, timer = null, total = 0;
  let touchStartX = 0, touchStartY = 0, touchDeltaX = 0, dragging = false, suppressTap = false;

  function build(files) {
    const track = document.getElementById('hero-track');
    const dots  = document.getElementById('hero-dots');
    const wrap  = document.getElementById('hero-wrap');
    if (!files.length) { wrap.style.display = 'none'; return; }

    // Pick up to 6 newest or random
    const pool = [...files].sort((a,b)=>new Date(b.mtime||0)-new Date(a.mtime||0)).slice(0, 6);
    slides = pool; total = slides.length;
    track.innerHTML = ''; dots.innerHTML = '';

    slides.forEach((f, i) => {
      const meta  = MetaCache.get(f.name);
      const grad  = titleGradient(f.name);
      const clean = meta?.title || fmt.name(f.name);
      const ext   = f.isHLS?'HLS':(f.name.split('.').pop()||'').toUpperCase();
      const heroArt = meta?.backdrop || meta?.poster || '';
      const heroClass = meta?.backdrop ? 'hero-slide-img' : 'hero-slide-img poster-fallback';

      const slide = document.createElement('div');
      slide.className = 'hero-slide';
      slide.innerHTML = `
        ${heroArt ? `<img class="${heroClass}" src="${esc(heroArt)}" loading="eager" alt="">` : `<div class="hero-slide-img" style="background:${grad}"></div>`}
        <div class="hero-slide-grad"></div>
        <div class="hero-slide-info">
          <div class="hero-slide-title">${esc(clean)}</div>
          <div class="hero-slide-meta">
            ${meta?.rating ? `<span class="hero-slide-tag hot">★${esc(meta.rating)}</span>` : ''}
            ${meta?.year   ? `<span class="hero-slide-tag">${esc(meta.year)}</span>` : ''}
            <span class="hero-slide-tag">${esc(ext)}</span>
            ${(meta?.genres||[]).slice(0,2).map(g=>`<span class="hero-slide-desc">${esc(g)}</span>`).join('')}
          </div>
        </div>`;
      slide.addEventListener('click', () => openDetail(f));
      track.appendChild(slide);

      const dot = document.createElement('div');
      dot.className = 'hero-dot' + (i===0?' active':'');
      dot.addEventListener('click', e => { e.stopPropagation(); goTo(i); });
      dots.appendChild(dot);
    });

    wrap.style.display = '';
    go(0);
    startTimer();
  }

  function go(idx) {
    cur = (idx + total) % total;
    document.getElementById('hero-track').style.transform = `translateX(-${cur*100}%)`;
    document.querySelectorAll('.hero-dot').forEach((d,i) => d.classList.toggle('active', i===cur));
  }
  function goTo(i) { clearTimer(); go(i); startTimer(); }
  function startTimer() {
    clearTimer();
    if (total <= 1) return;
    timer = setInterval(()=>go(cur+1), 4500);
  }
  function clearTimer() { clearInterval(timer); }

  function onTouchStart(e) {
    if (total <= 1) return;
    const t = e.touches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    touchDeltaX = 0;
    dragging = true;
    suppressTap = false;
    clearTimer();
  }

  function onTouchMove(e) {
    if (!dragging) return;
    const t = e.touches[0];
    touchDeltaX = t.clientX - touchStartX;
    const deltaY = t.clientY - touchStartY;
    if (Math.abs(touchDeltaX) > Math.abs(deltaY) && Math.abs(touchDeltaX) > 8) {
      suppressTap = true;
    }
  }

  function onTouchEnd() {
    if (!dragging) return;
    dragging = false;
    if (Math.abs(touchDeltaX) > 44) {
      goTo(cur + (touchDeltaX < 0 ? 1 : -1));
    } else {
      startTimer();
    }
    setTimeout(() => { suppressTap = false; }, 180);
  }

  document.getElementById('hero-prev')?.addEventListener('click', e => { e.stopPropagation(); goTo(cur-1); });
  document.getElementById('hero-next')?.addEventListener('click', e => { e.stopPropagation(); goTo(cur+1); });
  document.getElementById('hero-wrap')?.addEventListener('touchstart', onTouchStart, { passive: true });
  document.getElementById('hero-wrap')?.addEventListener('touchmove', onTouchMove, { passive: true });
  document.getElementById('hero-wrap')?.addEventListener('touchend', onTouchEnd, { passive: true });
  document.getElementById('hero-wrap')?.addEventListener('touchcancel', onTouchEnd, { passive: true });
  document.getElementById('hero-track')?.addEventListener('click', e => {
    if (!suppressTap) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  return { build };
})();

// ══════════════════════════════════════════
//  TAB NAVIGATION
// ══════════════════════════════════════════
let currentTab = 'home';

function switchTab(tab) {
  currentTab = tab;

  // Update nav tabs
  document.querySelectorAll('.nav-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  // Update bottom nav
  document.querySelectorAll('.bnav-item').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));

  const isHome = tab === 'home';
  const isFavTab = tab === 'fav';
  const isSettings = tab === 'settings';

  // Toggle hero + quick row
  document.getElementById('hero-wrap').style.display    = isHome ? '' : 'none';
  document.getElementById('quick-row').style.display    = isHome ? '' : 'none';
  document.getElementById('toolbar').style.display      = (!isHome && !isFavTab && !isSettings) ? '' : 'none';
  document.getElementById('stats-bar').style.display    = isHome ? '' : 'none';

  // Section visibility
  const cont  = document.getElementById('section-continue');
  const fav   = document.getElementById('section-fav');
  const rec   = document.getElementById('section-recent');
  const allSec = document.getElementById('section-all');

  if (isHome) {
    // show continue + recent + fav rows (if non-empty), hide full grid
    renderContinue(); renderFavRow(); renderRecentRow();
    allSec.style.display = 'none';
  } else if (isFavTab) {
    cont.style.display = 'none'; rec.style.display = 'none';
    fav.style.display = '';
    allSec.style.display = 'none';
    renderFavRow();
  } else if (isSettings) {
    cont.style.display = 'none'; rec.style.display = 'none'; fav.style.display = 'none';
    allSec.style.display = 'none';
    openSettings();
    // switch back to home if user closes settings
    return;
  } else {
    // all / movie / tv / anime
    cont.style.display = 'none'; rec.style.display = 'none'; fav.style.display = 'none';
    allSec.style.display = '';
    // Set filter hint for section title
    const titles = { all:'全部影片', movie:'电影', tv:'剧集', anime:'动漫' };
    document.getElementById('section-all-title').textContent = titles[tab] || '全部影片';
    renderGrid();
  }
}

// Tab click
document.getElementById('nav-tabs').addEventListener('click', e => {
  const t = e.target.closest('.nav-tab');
  if (t) switchTab(t.dataset.tab);
});

// Bottom nav click
document.getElementById('bottom-nav').addEventListener('click', e => {
  const b = e.target.closest('.bnav-item');
  if (b) switchTab(b.dataset.tab);
});

// history button
document.getElementById('btn-history')?.addEventListener('click', () => {
  switchTab('all');
  currentSort = 'date-desc';
  document.querySelectorAll('.chip[data-sort]').forEach(c => c.classList.toggle('active', c.dataset.sort==='date-desc'));
  renderGrid();
});

// ══════════════════════════════════════════
//  RECENT ROW
// ══════════════════════════════════════════
function renderRecentRow() {
  const sec  = document.getElementById('section-recent');
  const row  = document.getElementById('row-recent');
  const items = [...allFiles].sort((a,b)=>new Date(b.mtime||0)-new Date(a.mtime||0)).slice(0,12);
  if (!items.length) { sec.style.display='none'; return; }
  sec.style.display = '';
  row.innerHTML = '';
  items.forEach((f,i) => row.appendChild(makePosterCard(f,i,{nothumb:true})));
}

// ══════════════════════════════════════════
//  STATS BAR
// ══════════════════════════════════════════
function updateStats() {
  const totalFiles = allFiles.length;
  const watching   = allFiles.filter(f => { const p=getProgressForFile(f); return p&&p.pos>5&&p.dur&&(p.pos/p.dur)<0.95; }).length;
  const favCount   = allFiles.filter(isFav).length;
  const totalBytes = allFiles.reduce((s,f)=>s+(f.size||0),0);
  document.getElementById('stat-total').textContent    = totalFiles;
  document.getElementById('stat-watching').textContent = watching;
  document.getElementById('stat-fav').textContent      = favCount;
  document.getElementById('stat-size').textContent     = fmt.size(totalBytes) || '—';
  document.getElementById('stats-bar').style.display   = totalFiles ? '' : 'none';
}

// ══════════════════════════════════════════
//  QUICK ACTION BUTTONS
// ══════════════════════════════════════════
document.getElementById('qbtn-random')?.addEventListener('click', playRandom);
document.getElementById('qbtn-export')?.addEventListener('click', () => {
  const favs = allFiles.filter(isFav);
  favs.length ? exportM3U(favs,'收藏-playlist.m3u') : exportM3U(allFiles,'影库-playlist.m3u');
});
document.getElementById('qbtn-shortcuts')?.addEventListener('click', openShortcuts);
document.getElementById('qbtn-continue')?.addEventListener('click', () => {
  const items = allFiles.filter(f=>{ const p=getProgressForFile(f); return p&&p.pos>5; });
  if (items.length) openPlayer(items[0]);
  else showToast('暂无观看记录');
});
document.getElementById('more-recent')?.addEventListener('click', () => switchTab('all'));
document.getElementById('more-fav')?.addEventListener('click', () => switchTab('fav'));
// ══════════════════════════════════════════
//  SHORTCUTS OVERLAY
// ══════════════════════════════════════════
function openShortcuts()  { document.getElementById('shortcuts-modal').classList.add('open'); }
function closeShortcuts() { document.getElementById('shortcuts-modal').classList.remove('open'); }
document.getElementById('shortcuts-close').addEventListener('click', closeShortcuts);
document.getElementById('shortcuts-backdrop').addEventListener('click', closeShortcuts);

// ══════════════════════════════════════════
//  RANDOM PLAY
// ══════════════════════════════════════════
function playRandom() {
  if (!allFiles.length) { showToast('影库为空'); return; }
  const f = allFiles[Math.floor(Math.random() * allFiles.length)];
  showToast('🎲 ' + fmt.name(f.name));
  openPlayer(f);
}
document.getElementById('btn-random').addEventListener('click', playRandom);

// ══════════════════════════════════════════
//  M3U EXPORT
// ══════════════════════════════════════════
function exportM3U(files, filename) {
  if (!files.length) { showToast('没有可导出的影片'); return; }
  let m3u = '#EXTM3U\n';
  files.forEach(f => {
    const meta  = MetaCache.get(f.name);
    const title = meta?.title || fmt.name(f.name);
    m3u += `#EXTINF:-1,${title}\n`;
    if (meta?.poster) m3u += `#EXTIMG:${meta.poster}\n`;
    m3u += f.url + '\n';
  });
  const blob = new Blob([m3u], { type: 'audio/x-mpegurl' });
  const a    = document.createElement('a');
  a.href     = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast(`已导出 ${files.length} 部影片`);
}

document.getElementById('btn-export-m3u').addEventListener('click', () => {
  const favs = allFiles.filter(isFav);
  if (favs.length) {
    exportM3U(favs, '收藏-playlist.m3u');
  } else {
    const q    = document.getElementById('search').value.trim().toLowerCase();
    const list = q ? allFiles.filter(f => f.name.toLowerCase().includes(q)) : allFiles;
    exportM3U(list, '影库-playlist.m3u');
  }
});

// ══════════════════════════════════════════
//  CONTEXT MENU
// ══════════════════════════════════════════
let ctxTarget = null;
const ctxMenu = document.getElementById('ctx-menu');

function showCtxMenu(x, y, f) {
  ctxTarget = f;
  const favOn = isFav(f);
  const favEl = document.getElementById('ctx-fav');
  favEl.querySelector('svg').setAttribute('fill', favOn ? 'currentColor' : 'none');
  favEl.childNodes[favEl.childNodes.length - 1].textContent = favOn ? ' 取消收藏' : ' 收藏';
  ctxMenu.style.left = '0'; ctxMenu.style.top = '0';
  ctxMenu.classList.add('open');
  const mw = ctxMenu.offsetWidth, mh = ctxMenu.offsetHeight;
  const vw = window.innerWidth,  vh = window.innerHeight;
  ctxMenu.style.left = Math.min(x, vw - mw - 8) + 'px';
  ctxMenu.style.top  = Math.min(y, vh - mh - 8) + 'px';
}
function hideCtxMenu() { ctxMenu.classList.remove('open'); ctxTarget = null; }

document.getElementById('ctx-play').addEventListener('click',   () => { if(ctxTarget) openPlayer(ctxTarget); hideCtxMenu(); });
document.getElementById('ctx-detail').addEventListener('click', () => { if(ctxTarget) openDetail(ctxTarget); hideCtxMenu(); });
document.getElementById('ctx-fav').addEventListener('click',    () => {
  if (!ctxTarget) return;
  const on = toggleFav(ctxTarget);
  showToast(on ? '已加入收藏' : '已取消收藏');
  renderFavRow(); renderGrid(); hideCtxMenu();
});
document.getElementById('ctx-copy').addEventListener('click', () => {
  if (!ctxTarget) return;
  const url = location.origin + ctxTarget.url;
  navigator.clipboard?.writeText(url).then(() => showToast('链接已复制')).catch(() => showToast('复制失败'));
  hideCtxMenu();
});
document.getElementById('ctx-dl').addEventListener('click', () => {
  if (!ctxTarget) return;
  const a = document.createElement('a');
  a.href = ctxTarget.url; a.download = ctxTarget.name; a.click();
  hideCtxMenu();
});

document.addEventListener('contextmenu', e => {
  const card = e.target.closest('.grid-card, .list-card, .poster-card');
  if (!card) return;
  e.preventDefault();
  const f = card._flixFile;
  if (f) showCtxMenu(e.clientX, e.clientY, f);
});

let longPressTimer = null;
document.addEventListener('touchstart', e => {
  const card = e.target.closest('.grid-card, .list-card, .poster-card');
  if (!card || !card._flixFile) return;
  longPressTimer = setTimeout(() => {
    const t = e.touches[0];
    showCtxMenu(t.clientX, t.clientY, card._flixFile);
  }, 500);
}, { passive: true });
document.addEventListener('touchend',   () => clearTimeout(longPressTimer), { passive: true });
document.addEventListener('touchmove',  () => clearTimeout(longPressTimer), { passive: true });
document.addEventListener('click', e => { if (!ctxMenu.contains(e.target)) hideCtxMenu(); });

// 鈹€鈹€ Patch card makers to store file ref 鈹€鈹€
const _origMakeGridCard = makeGridCard;
makeGridCard = function(f, i) { const c = _origMakeGridCard(f, i); c._flixFile = f; return c; };
const _origMakeListCard = makeListCard;
makeListCard = function(f, i) { const c = _origMakeListCard(f, i); c._flixFile = f; return c; };
const _origMakePosterCard = makePosterCard;
makePosterCard = function(f, i, opts) { const c = _origMakePosterCard(f, i, opts); c._flixFile = f; return c; };

// ══════════════════════════════════════════
//  KEYBOARD SHORTCUTS
// ══════════════════════════════════════════
document.addEventListener('keydown', e => {
  const inModal  = document.getElementById('modal').classList.contains('open');
  const tag      = document.activeElement?.tagName;
  const inInput  = tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT';

  if (e.key === 'Escape') {
    if (inModal)                                                                    { closePlayer();   return; }
    if (document.getElementById('detail-panel').classList.contains('open'))        { closeDetail();   return; }
    if (document.getElementById('settings-modal').classList.contains('open'))      { closeSettings(); return; }
    if (document.getElementById('shortcuts-modal').classList.contains('open'))     { closeShortcuts(); return; }
    if (ctxMenu.classList.contains('open'))                                         { hideCtxMenu();   return; }
  }

  if (inModal) { e.preventDefault(); Player.handleKey(e.key); return; }
  if (inInput) return;

  if (e.key==='?')                        { openShortcuts(); return; }
  if (e.key==='r'||e.key==='R')           { e.preventDefault(); playRandom(); }
  if (e.key==='/')                        { e.preventDefault(); const s=document.getElementById('search'); s.focus(); s.select(); }
  if (e.key==='v'||e.key==='V')           {
    viewMode = viewMode==='grid'?'list':'grid';
    const btn=document.getElementById('btn-view');
    btn.querySelector('.view-icon-grid').style.display=viewMode==='grid'?'':'none';
    btn.querySelector('.view-icon-list').style.display=viewMode==='list'?'':'none';
    btn.classList.toggle('active',viewMode==='list');
    renderGrid();
  }
});

document.getElementById('search').addEventListener('input', renderGrid);

// 鈹€鈹€ View toggle 鈹€鈹€
document.getElementById('btn-view').addEventListener('click', () => {
  viewMode = viewMode === 'grid' ? 'list' : 'grid';
  const btn = document.getElementById('btn-view');
  btn.querySelector('.view-icon-grid').style.display = viewMode === 'grid' ? '' : 'none';
  btn.querySelector('.view-icon-list').style.display = viewMode === 'list' ? '' : 'none';
  btn.classList.toggle('active', viewMode === 'list');
  renderGrid();
});

document.querySelectorAll('.chip[data-sort]').forEach(chip => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.chip[data-sort]').forEach(c=>c.classList.remove('active'));
    chip.classList.add('active'); currentSort=chip.dataset.sort; renderGrid();
  });
});

// scroll-to-top
const stBtn = document.getElementById('scroll-top');
window.addEventListener('scroll', ()=>stBtn.classList.toggle('vis', window.scrollY>320), {passive:true});
stBtn.addEventListener('click', ()=>window.scrollTo({top:0,behavior:'smooth'}));

// swipe-to-close player (handle only)
(function() {
  const handle = document.querySelector('.modal-handle');
  const box    = document.querySelector('#modal .modal-box');
  let sy=0, drag=false;
  handle.addEventListener('touchstart', e=>{sy=e.touches[0].clientY;drag=true;},{passive:true});
  window.addEventListener('touchmove', e=>{
    if(!drag)return; const dy=e.touches[0].clientY-sy;
    if(dy>0) box.style.transform=`translateY(${dy}px)`;
  },{passive:true});
  window.addEventListener('touchend', e=>{
    if(!drag)return; drag=false;
    const dy=e.changedTouches[0].clientY-sy;
    box.style.transform='';
    if(dy>80) closePlayer();
  });
})();

// swipe-to-close detail panel
(function() {
  const handle = document.querySelector('.detail-handle');
  const sheet  = document.getElementById('detail-sheet');
  let sy=0, drag=false;
  handle.addEventListener('touchstart', e=>{sy=e.touches[0].clientY;drag=true;},{passive:true});
  window.addEventListener('touchmove', e=>{
    if(!drag)return; const dy=e.touches[0].clientY-sy;
    if(dy>0) sheet.style.transform=`translateY(${dy}px)`;
  },{passive:true});
  window.addEventListener('touchend', e=>{
    if(!drag)return; drag=false;
    const dy=e.changedTouches[0].clientY-sy;
    sheet.style.transform='';
    if(dy>80) closeDetail();
  });
})();

// 鈹€鈹€ Init Player module 鈹€鈹€
Player.init(document.getElementById('modal-video'));

load();
