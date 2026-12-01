param(
  [string]$TargetDir = "C:\Users\XXPxx\Desktop\nginx-1.29.5\html\flix\files"
)

$ErrorActionPreference = "Stop"

function Write-Info($m) { Write-Host "[*] $m" -ForegroundColor Cyan }
function Write-Ok($m) { Write-Host "[+] $m" -ForegroundColor Green }
function Write-WarnX($m) { Write-Host "[!] $m" -ForegroundColor Yellow }
function Write-ErrX($m) { Write-Host "[-] $m" -ForegroundColor Red }

# 说明：-movflags +faststart 只适用于 MP4/MOV 家族（把 moov 移到文件头），利于浏览器缩略图与边下边播。
# HLS（.m3u8 + .ts）与此无关；直链丢进 flix/files 的 .mp4 / .m4v 可跑本脚本做一次无损重封装。

if (-not (Get-Command ffmpeg.exe -ErrorAction SilentlyContinue)) {
  throw "ffmpeg.exe not found in PATH."
}

if (-not (Test-Path -LiteralPath $TargetDir)) {
  throw "Directory not found: $TargetDir"
}

$exts = @(".mp4", ".m4v")
$files = Get-ChildItem -LiteralPath $TargetDir -File |
  Where-Object { $exts -contains $_.Extension.ToLowerInvariant() }

if (-not $files) {
  Write-WarnX "No .mp4 / .m4v in $TargetDir"
  exit 0
}

$done = 0; $skip = 0; $fail = 0

foreach ($f in $files) {
  $tmp = Join-Path $f.DirectoryName ($f.BaseName + ".faststart-tmp" + $f.Extension)
  Write-Info "Remux: $($f.Name)"
  & ffmpeg.exe -hide_banner -loglevel error -y -i $f.FullName -c copy -movflags +faststart $tmp
  if ($LASTEXITCODE -ne 0) {
    Write-ErrX "ffmpeg failed: $($f.Name)"
    Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
    $fail++
    continue
  }
  $newLen = (Get-Item -LiteralPath $tmp).Length
  if ($newLen -lt 1) {
    Write-ErrX "Empty output: $($f.Name)"
    Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
    $fail++
    continue
  }
  Move-Item -LiteralPath $tmp -Destination $f.FullName -Force
  Write-Ok "OK: $($f.Name)"
  $done++
}

Write-Host ""
Write-Host "faststart remux done=$done skip=$skip fail=$fail"
