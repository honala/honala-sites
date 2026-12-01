# 多码率 HLS（VOD）：每片输出子目录内 master.m3u8 + v0/v1/v2/stream.m3u8 + seg*.ts
# 播放器用 hls.js / Safari 会根据带宽在几档间切换。不是直播 LL-HLS，是预先转好再放 files。
param(
  [string]$InputDir = "C:\Users\XXPxx\Videos\raw",
  [string]$OutputDir = "C:\Users\XXPxx\Desktop\nginx-1.29.5\html\flix\hls",
  [int]$SegmentSeconds = 6,
  [int]$Cq = 22,
  [string]$Preset = "p4",
  [string]$AudioHigh = "128k",
  [string]$AudioMid = "128k",
  [string]$AudioLow = "96k"
)

$ErrorActionPreference = "Stop"

function Write-Info($m) { Write-Host "[*] $m" -ForegroundColor Cyan }
function Write-Ok($m) { Write-Host "[+] $m" -ForegroundColor Green }
function Write-WarnX($m) { Write-Host "[!] $m" -ForegroundColor Yellow }
function Write-ErrX($m) { Write-Host "[-] $m" -ForegroundColor Red }

if (-not (Get-Command ffmpeg.exe -ErrorAction SilentlyContinue)) {
  throw "ffmpeg.exe not found in PATH."
}
if (-not (Test-Path -LiteralPath $InputDir)) {
  throw "Input directory not found: $InputDir"
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

$exts = @(".mp4", ".mkv", ".mov", ".avi", ".m4v", ".wmv", ".flv", ".webm")
$files = Get-ChildItem -LiteralPath $InputDir -File | Where-Object { $exts -contains $_.Extension.ToLowerInvariant() }
if (-not $files) {
  Write-WarnX "No video files in $InputDir"
  exit 0
}

$encodersTxt = ffmpeg -hide_banner -encoders 2>$null | Out-String
$useNvenc = $encodersTxt -match "h264_nvenc"
if ($useNvenc) { Write-Info "ABR encoder: h264_nvenc (3 ladders)" } else { Write-WarnX "h264_nvenc not found, using libx264 (slower)" }

$done = 0; $skip = 0; $fail = 0

foreach ($f in $files) {
  $name = [IO.Path]::GetFileNameWithoutExtension($f.Name)
  $safe = ($name -replace '[\\/:*?"<>|]', "_").Trim()
  $dest = Join-Path $OutputDir $safe
  $masterPath = Join-Path $dest "master.m3u8"

  if (Test-Path -LiteralPath $masterPath) {
    Write-WarnX "Skip exists (master): $safe"
    $skip++
    continue
  }

  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  Write-Info "ABR encode: $($f.Name) -> $safe"

  $inPath = ($f.FullName -replace '\\', '/')
  Push-Location $dest
  try {
    if ($useNvenc) {
      $cq1 = [string]([Math]::Min(51, $Cq + 2))
      $cq2 = [string]([Math]::Min(51, $Cq + 4))
      $args = @(
        "-hide_banner", "-loglevel", "warning", "-stats", "-y",
        "-hwaccel", "cuda", "-hwaccel_output_format", "cuda",
        "-i", $inPath,
        "-filter_complex", "[0:v]split=3[v1][v2][v3];[v1]scale_cuda=-2:1080[v1o];[v2]scale_cuda=-2:720[v2o];[v3]scale_cuda=-2:480[v3o]",
        "-map", "[v1o]", "-map", "0:a",
        "-c:v:0", "h264_nvenc", "-preset", $Preset, "-rc", "vbr", "-cq", $Cq,
        "-b:v:0", "5M", "-maxrate:v:0", "5.5M", "-bufsize:v:0", "8M",
        "-c:a:0", "aac", "-b:a:0", $AudioHigh,
        "-map", "[v2o]", "-map", "0:a",
        "-c:v:1", "h264_nvenc", "-preset", $Preset, "-rc", "vbr", "-cq", $cq1,
        "-b:v:1", "2.5M", "-maxrate:v:1", "2.8M", "-bufsize:v:1", "4M",
        "-c:a:1", "aac", "-b:a:1", $AudioMid,
        "-map", "[v3o]", "-map", "0:a",
        "-c:v:2", "h264_nvenc", "-preset", $Preset, "-rc", "vbr", "-cq", $cq2,
        "-b:v:2", "900k", "-maxrate:v:2", "1.1M", "-bufsize:v:2", "2M",
        "-c:a:2", "aac", "-b:a:2", $AudioLow,
        "-f", "hls", "-hls_time", $SegmentSeconds, "-hls_list_size", "0", "-hls_playlist_type", "vod",
        "-hls_flags", "independent_segments", "-hls_segment_type", "mpegts",
        "-hls_segment_filename", "v%v/seg%03d.ts",
        "-master_pl_name", "master.m3u8",
        "-var_stream_map", "v:0,a:0 v:1,a:1 v:2,a:2",
        "v%v/stream.m3u8"
      )
    } else {
      $args = @(
        "-hide_banner", "-loglevel", "warning", "-stats", "-y",
        "-i", $inPath,
        "-filter_complex", "[0:v]split=3[v1][v2][v3];[v1]scale=-2:1080:flags=lanczos[v1o];[v2]scale=-2:720:flags=lanczos[v2o];[v3]scale=-2:480:flags=lanczos[v3o]",
        "-map", "[v1o]", "-map", "0:a",
        "-c:v:0", "libx264", "-preset", "medium", "-b:v:0", "5M", "-maxrate:v:0", "5.5M", "-bufsize:v:0", "8M",
        "-c:a:0", "aac", "-b:a:0", $AudioHigh,
        "-map", "[v2o]", "-map", "0:a",
        "-c:v:1", "libx264", "-preset", "medium", "-b:v:1", "2.5M", "-maxrate:v:1", "2.8M", "-bufsize:v:1", "4M",
        "-c:a:1", "aac", "-b:a:1", $AudioMid,
        "-map", "[v3o]", "-map", "0:a",
        "-c:v:2", "libx264", "-preset", "medium", "-b:v:2", "900k", "-maxrate:v:2", "1.1M", "-bufsize:v:2", "2M",
        "-c:a:2", "aac", "-b:a:2", $AudioLow,
        "-f", "hls", "-hls_time", $SegmentSeconds, "-hls_list_size", "0", "-hls_playlist_type", "vod",
        "-hls_flags", "independent_segments", "-hls_segment_type", "mpegts",
        "-hls_segment_filename", "v%v/seg%03d.ts",
        "-master_pl_name", "master.m3u8",
        "-var_stream_map", "v:0,a:0 v:1,a:1 v:2,a:2",
        "v%v/stream.m3u8"
      )
    }

    & ffmpeg.exe @args
    if ($LASTEXITCODE -eq 0) {
      Write-Ok "Done ABR: $safe (master.m3u8)"
      $done++
    } else {
      Write-ErrX "Failed: $($f.Name)"
      Remove-Item -LiteralPath $dest -Recurse -Force -ErrorAction SilentlyContinue
      $fail++
    }
  } finally {
    Pop-Location
  }
}

Write-Host ""
Write-Host "ABR done=$done skip=$skip fail=$fail"
