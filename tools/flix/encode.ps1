# 输出为 HLS（index.m3u8 + seg*.ts）。MP4 的 -movflags +faststart 只作用于 MP4 容器，对 TS 分段无效。
# 若把 .mp4/.m4v 直链放进 html/flix/files 且要缩略图/边下边播更顺，请另跑 remux-faststart.ps1（无损重封装）。
param(
  [string]$InputDir = "C:\Users\XXPxx\Videos\raw",
  [string]$OutputDir = "C:\Users\XXPxx\Desktop\nginx-1.29.5\html\videos",
  [int]$SegmentSeconds = 6,
  [int]$Cq = 22,
  [string]$Preset = "p4",
  [string]$AudioBitrate = "128k"
)

$ErrorActionPreference = "Stop"

function Write-Info($m) { Write-Host "[*] $m" -ForegroundColor Cyan }
function Write-Ok($m) { Write-Host "[+] $m" -ForegroundColor Green }
function Write-WarnX($m) { Write-Host "[!] $m" -ForegroundColor Yellow }
function Write-ErrX($m) { Write-Host "[-] $m" -ForegroundColor Red }

if (-not (Get-Command ffmpeg.exe -ErrorAction SilentlyContinue)) {
  throw "ffmpeg.exe not found in PATH. Install ffmpeg first."
}

if (-not (Test-Path -LiteralPath $InputDir)) {
  throw "Input directory not found: $InputDir"
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

$exts = @(".mp4",".mkv",".mov",".avi",".m4v",".wmv",".flv",".webm")
$files = Get-ChildItem -LiteralPath $InputDir -File | Where-Object { $exts -contains $_.Extension.ToLowerInvariant() }
if (-not $files) {
  Write-WarnX "No video files found in $InputDir"
  exit 0
}

$encodersTxt = ffmpeg -hide_banner -encoders 2>$null | Out-String
$useNvenc = $encodersTxt -match "h264_nvenc"
if ($useNvenc) { Write-Info "Encoder: h264_nvenc" } else { Write-WarnX "h264_nvenc not found, fallback to libx264" }

$done = 0; $skip = 0; $fail = 0
foreach ($f in $files) {
  $name = [IO.Path]::GetFileNameWithoutExtension($f.Name)
  $safe = ($name -replace '[\\/:*?"<>|]', "_").Trim()
  $dest = Join-Path $OutputDir $safe
  $playlist = Join-Path $dest "index.m3u8"

  if (Test-Path -LiteralPath $playlist) {
    Write-WarnX "Skip exists: $safe"
    $skip++
    continue
  }

  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  Write-Info "Encoding: $($f.Name)"

  $args = @(
    "-hide_banner","-loglevel","warning","-stats",
    "-y","-i",$f.FullName
  )

  if ($useNvenc) {
    $args += @(
      "-c:v","h264_nvenc","-preset",$Preset,"-rc","vbr","-cq",$Cq,
      "-vf","scale='trunc(iw/2)*2:trunc(ih/2)*2'"
    )
  } else {
    $args += @(
      "-c:v","libx264","-preset","medium","-crf","23",
      "-vf","scale='trunc(iw/2)*2:trunc(ih/2)*2'"
    )
  }

  $args += @(
    "-c:a","aac","-b:a",$AudioBitrate,
    "-hls_time",$SegmentSeconds,
    "-hls_playlist_type","vod",
    "-hls_segment_type","mpegts",
    "-hls_segment_filename",(Join-Path $dest "seg%04d.ts"),
    $playlist
  )

  & ffmpeg @args
  if ($LASTEXITCODE -eq 0) {
    Write-Ok "Done: $safe"
    $done++
  } else {
    Write-ErrX "Failed: $($f.Name)"
    Remove-Item -LiteralPath $dest -Recurse -Force -ErrorAction SilentlyContinue
    $fail++
  }
}

Write-Host ""
Write-Host "Done=$done Skip=$skip Fail=$fail Total=$($files.Count)"
