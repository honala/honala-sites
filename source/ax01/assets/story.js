(() => {
  const story = document.querySelector(".story");
  const stage = story.querySelector(".stage");
  const header = document.querySelector(".site-header");
  const chapters = [...stage.querySelectorAll(".chapter")];
  const stepLinks = [...stage.querySelectorAll(".chapters-nav a")];
  const mainLinks = [...document.querySelectorAll(".main-nav a")];
  const visual = stage.querySelector(".visual");
  const canvas = visual.querySelector("#cell-canvas");
  const framesCanvas = visual.querySelector("#frame-canvas");
  const detailLinks = mainLinks.slice(2).map(link => ({ link, section: document.querySelector(link.hash) }));
  const heroAction = stage.querySelector(".hero-action-label").closest("a");
  const heroActionLabel = stage.querySelector(".hero-action-label");
  const reading = stage.querySelector("#capacity-value");
  const scrollCue = stage.querySelector(".scroll-cue");
  const scrollLabel = stage.querySelector("#scroll-label");
  const assemblySteps = [...stage.querySelectorAll(".assembly-steps li")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const cell = window.HonalaCell;
  const annotations = cell ? window.HonalaAnnotations?.create(visual) : null;
  const format = new Intl.NumberFormat("en-US");
  const scenes = [
    { start: 0,     still: 0,    step: 0, next: "#closeup",    label: "滚动拉近" },
    { start: .147,  still: .277, step: 1, next: "#structure",  label: "看电芯分解" },
    { start: .401,  still: .509, step: 2, next: "#inspection", label: "看微距特写" },
    { start: .554,  still: .637, step: 2, next: "#assembly",   label: "看电芯复装" },
    { start: .710,  still: .825, step: 3, next: "#assembled",  label: "继续复装" }
  ];
  const near = { still: .101, next: "#capacity", label: "查看容量" };
  const closed = { still: .948, next: "#comparison", label: "查看容量对比" };
  const stepEnds = [.801, .859, .896];

  let target = 0;
  let position = 0;
  let animation = 0;
  let activeChapter = -1;
  let activeMainLink = null;
  let activeAssemblyStep = -1;
  let visibleReading = 5000;
  let isNear = false;
  let isClosed = false;
  let lastTime = 0;
  let model;
  let sequence;
  let startAttempt = 0;
  let pointer = { x: 0, y: 0 };
  let orbit = { x: 0, y: 0 };
  let lastProgress = -1;
  let lastReducedMotion = reducedMotion.matches;

  const clamp = value => Math.max(0, Math.min(1, value));
  const range = (value, from, to) => clamp((value - from) / (to - from));
  const sectionAt = progress => scenes.findLastIndex(scene => progress >= scene.start);

  function updateChapter(index) {
    if (activeChapter === index) return;
    activeChapter = index;
    stage.dataset.scene = index;

    for (const [chapterIndex, chapter] of chapters.entries()) {
      const active = chapterIndex === index;
      chapter.toggleAttribute("data-active", active);
      chapter.inert = !active;
      chapter.setAttribute("aria-hidden", String(!active));
    }

    for (const [step, link] of stepLinks.entries()) {
      if (step === scenes[index].step) link.setAttribute("aria-current", "step");
      else link.removeAttribute("aria-current");
    }
  }

  function updateAssembly(index) {
    if (index < scenes.length - 1) return;
    const complete = stepEnds.filter(end => position >= end).length;
    if (complete === activeAssemblyStep) return;
    activeAssemblyStep = complete;
    for (const [step, item] of assemblySteps.entries()) {
      item.classList.toggle("is-seated", step < complete);
      if (step === complete) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    }
  }

  function updateActions(index) {
    const closeup = index === 0 && position >= .091;
    if (closeup !== isNear) {
      isNear = closeup;
      stage.toggleAttribute("data-closeup", isNear);
      heroAction.href = isNear ? near.next : scenes[0].next;
      heroActionLabel.textContent = isNear ? near.label : "拉近看电芯";
    }
    const seated = index === scenes.length - 1 && position >= stepEnds.at(-1);
    if (seated !== isClosed) {
      isClosed = seated;
      stage.toggleAttribute("data-seated", isClosed);
    }

    const cue = isNear ? near : isClosed ? closed : scenes[index];
    if (scrollCue.getAttribute("href") !== cue.next) {
      scrollCue.href = cue.next;
      scrollLabel.textContent = cue.label;
    }
  }

  function updateMainNavigation() {
    const threshold = header.offsetHeight + 104;
    let current = mainLinks[sectionAt(target) >= 2 ? 1 : 0];
    for (const { link, section } of detailLinks) {
      if (section.getBoundingClientRect().top <= threshold) current = link;
    }
    if (activeMainLink === current) return;
    activeMainLink = current;
    for (const link of mainLinks) {
      if (link === current) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }

  function updateLightingAndReading(index, reduced) {
    if (position === lastProgress && reduced === lastReducedMotion) return;
    const approach = range(position, .012, .090) * (1 - range(position, .095, .163));
    const inspection = range(position, .530, .606) * (1 - range(position, .659, .714));
    stage.style.setProperty("--progress", position.toFixed(5));
    stage.style.setProperty("--approach", reduced ? "0" : approach.toFixed(4));
    stage.style.setProperty("--inspection", reduced ? "0" : inspection.toFixed(4));

    const filling = range(position, .143, .252);
    const capacity = reduced || index !== 1 ? 5000 : Math.round((1 - (1 - filling) ** 2.5) * 500) * 10;
    if (visibleReading !== capacity) {
      visibleReading = capacity;
      reading.textContent = format.format(capacity);
    }
    lastProgress = position;
    lastReducedMotion = reduced;
  }

  function drawScene(index, reduced) {
    const still = isNear ? near.still : isClosed ? closed.still : scenes[index].still;
    let frameProgress = reduced ? still : position;
    if (!model) {
      const rendered = reduced ? null : sequence?.draw(position) ?? null;
      visual.classList.toggle("sequence", rendered !== null);
      frameProgress = rendered ?? still;
    }
    if (!cell) return;

    const pose = cell.poseAt(frameProgress);
    if (model) {
      if (!reduced && index < 2) {
        pose.yaw += orbit.x;
        pose.pitch += orbit.y;
      }
      model.draw(pose);
    }
    annotations?.paint(pose, reduced ? still : position, reduced);
  }

  function paint(time) {
    animation = 0;
    const ease = 1 - Math.exp(-Math.min(time - lastTime, 45) / 68);
    lastTime = time;
    const reduced = reducedMotion.matches;
    position += (target - position) * (reduced ? 1 : ease);
    orbit.x += (pointer.x - orbit.x) * ease;
    orbit.y += (pointer.y - orbit.y) * ease;
    if (Math.abs(target - position) < .00035) position = target;
    if (Math.abs(pointer.x - orbit.x) < .0004) orbit.x = pointer.x;
    if (Math.abs(pointer.y - orbit.y) < .0004) orbit.y = pointer.y;

    const index = sectionAt(position);
    updateChapter(index);
    updateActions(index);
    updateAssembly(index);
    updateLightingAndReading(index, reduced);
    drawScene(index, reduced);
    if (position !== target || orbit.x !== pointer.x || orbit.y !== pointer.y) requestPaint();
  }

  function requestPaint() {
    if (animation) return;
    if (performance.now() - lastTime > 60) lastTime = performance.now() - 16;
    animation = requestAnimationFrame(paint);
  }

  function readScroll() {
    const travel = story.offsetHeight - stage.offsetHeight;
    const next = clamp(travel ? (header.offsetHeight - story.getBoundingClientRect().top) / travel : 0);
    if (next !== target) requestPaint();
    target = next;
    updateMainNavigation();
  }

  function resizeModel() {
    const width = visual.clientWidth;
    const height = visual.clientHeight;
    model?.resize(width, height);
    sequence?.resize(width, height);
    annotations?.resize(width, height);
    readScroll();
    requestPaint();
  }

  function startSequence() {
    if (!sequence) sequence = window.HonalaFrames?.create(framesCanvas, requestPaint);
    resizeModel();
  }

  async function startModel() {
    if (reducedMotion.matches) return;
    if (!cell) {
      startSequence();
      return;
    }

    const attempt = ++startAttempt;
    try {
      const instance = await cell.create(canvas);
      if (attempt !== startAttempt) return;
      if (!instance) {
        startSequence();
        return;
      }
      model = instance;
      resizeModel();
      model.draw(cell.poseAt(position));
      visual.classList.remove("sequence");
      visual.classList.add("webgl");
    } catch (error) {
      console.warn("实时 3D 渲染初始化失败，使用预渲染镜头。", error);
      model = null;
      visual.classList.remove("webgl");
      startSequence();
    }
  }

  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    startAttempt++;
    model = null;
    visual.classList.remove("webgl");
    startSequence();
  });
  canvas.addEventListener("webglcontextrestored", startModel);

  stage.addEventListener("pointermove", event => {
    if (!finePointer.matches || reducedMotion.matches || activeChapter > 1 || !model) return;
    const box = stage.getBoundingClientRect();
    pointer = {
      x: (event.clientX / box.width - .5) * .13,
      y: (.5 - (event.clientY - box.top) / box.height) * .12
    };
    requestPaint();
  });
  stage.addEventListener("pointerleave", () => {
    pointer = { x: 0, y: 0 };
    requestPaint();
  });

  window.addEventListener("scroll", readScroll, { passive: true });
  window.addEventListener("resize", resizeModel, { passive: true });
  reducedMotion.addEventListener("change", () => {
    if (!reducedMotion.matches && !model) startModel();
    requestPaint();
  });

  readScroll();
  position = target;
  updateChapter(sectionAt(position));
  updateActions(sectionAt(position));
  resizeModel();
  requestAnimationFrame(() => requestAnimationFrame(() => stage.setAttribute("data-ready", "")));
  startModel();
})();
