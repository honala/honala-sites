param(
  [string]$WorkspaceDir = "C:\Users\XXPxx\Desktop\nginx-1.29.5\workspace",
  [string]$LibraryDir   = "C:\Users\XXPxx\Desktop\nginx-1.29.5\html\flix\files",
  [string]$HlsDir       = "C:\Users\XXPxx\Desktop\nginx-1.29.5\html\flix\hls",
  [string]$BackupDir    = "C:\Users\XXPxx\Desktop\nginx-1.29.5\html\flix\_backup\imports",
  [switch]$GenerateHls
)

$ErrorActionPreference = "Stop"

function Write-Info($m) { Write-Host "[*] $m" -ForegroundColor Cyan }
function Write-Ok($m) { Write-Host "[+] $m" -ForegroundColor Green }
function Write-WarnX($m) { Write-Host "[!] $m" -ForegroundColor Yellow }

function Normalize-FlixName([string]$raw) {
  $name = [IO.Path]::GetFileNameWithoutExtension($raw)
  $name = $name -replace '\[YTS[^\]]*\]', ''
  $name = $name -replace '\[(720p|1080p|2160p|BluRay|WEBRip|WEB-DL|HYBRID)[^\]]*\]', ''
  $name = $name -replace '\b(YTS|YTS\.BZ|BluRay|WEBRip|WEB-DL|HYBRID|x264|x265|AAC|DDP5?\.?1?)\b', ''
  $name = $name -replace '[._]+', ' '
  $name = $name -replace '\s+', ' '
  $name = $name.Trim()
  $year = [regex]::Match($name, '\b(19[5-9]\d|20[0-4]\d)\b').Value
  if ($year) {
    $title = ($name -replace "\(?$year\)?", '').Trim()
    $title = $title.Trim('-', ' ', '.')
    return "$title ($year)"
  }
  return $name
}

function Get-VideoFiles($path) {
  $exts = '.mp4','.m4v','.mkv','.mov','.avi','.webm'
  Get-ChildItem -LiteralPath $path -Recurse -File | Where-Object { $exts -contains $_.Extension.ToLowerInvariant() }
}

function Get-SubtitleCandidates($path) {
  $exts = '.srt','.vtt','.ass','.ssa'
  Get-ChildItem -LiteralPath $path -Recurse -File | Where-Object { $exts -contains $_.Extension.ToLowerInvariant() }
}

function Pick-Subtitle($subs, [string[]]$patterns) {
  foreach ($p in $patterns) {
    $hit = $subs | Where-Object { $_.Name -match $p } | Select-Object -First 1
    if ($hit) { return $hit }
  }
  return $null
}

if (-not (Test-Path -LiteralPath $WorkspaceDir)) { throw "Workspace not found: $WorkspaceDir" }
New-Item -ItemType Directory -Force -Path $LibraryDir, $HlsDir, $BackupDir | Out-Null

$entries = Get-ChildItem -LiteralPath $WorkspaceDir -Force | Where-Object { $_.Name -ne 'temp' }
if (-not $entries) {
  Write-WarnX "No import candidates found in $WorkspaceDir"
  exit 0
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$archiveRoot = Join-Path $BackupDir $stamp
New-Item -ItemType Directory -Force -Path $archiveRoot | Out-Null

$encodeScript = "C:\Users\XXPxx\Desktop\nginx-1.29.5\videos-tools\encode-flix-abr.ps1"

foreach ($entry in $entries) {
  $scanPath = $entry.FullName
  Write-Info "Scanning $($entry.Name)"

  $videos = if ($entry.PSIsContainer) { Get-VideoFiles $scanPath } else { @($entry) }
  $videos = $videos | Sort-Object Length -Descending
  if (-not $videos) {
    Write-WarnX "Skip no video: $($entry.Name)"
    continue
  }

  $video = $videos[0]
  $norm = Normalize-FlixName $video.Name
  $videoExt = $video.Extension.ToLowerInvariant()
  $destVideo = Join-Path $LibraryDir ($norm + $videoExt)

  Copy-Item -LiteralPath $video.FullName -Destination $destVideo -Force
  Write-Ok "Media -> $([IO.Path]::GetFileName($destVideo))"

  $subs = if ($entry.PSIsContainer) { Get-SubtitleCandidates $scanPath } else { @() }
  $enSub = Pick-Subtitle $subs @('(^|[._ -])en(glish)?([._ -]|$)', 'english', 'sdh\.eng', '\.eng\.srt$')
  $zhSub = Pick-Subtitle $subs @('chi', 'chs', 'cht', 'zh', 'chinese', 'cantonese', 'traditional')

  if ($enSub) {
    $enExt = $enSub.Extension.ToLowerInvariant()
    Copy-Item -LiteralPath $enSub.FullName -Destination (Join-Path $LibraryDir ($norm + ".en" + $enExt)) -Force
    Write-Ok "Subtitle -> $norm.en$enExt"
  }
  if ($zhSub) {
    $zhExt = $zhSub.Extension.ToLowerInvariant()
    Copy-Item -LiteralPath $zhSub.FullName -Destination (Join-Path $LibraryDir ($norm + ".zh" + $zhExt)) -Force
    Write-Ok "Subtitle -> $norm.zh$zhExt"
  }

  if ($GenerateHls) {
    $stageDir = Join-Path $WorkspaceDir 'temp\hls-stage'
    New-Item -ItemType Directory -Force -Path $stageDir | Out-Null
    $stageVideo = Join-Path $stageDir ($norm + $videoExt)
    Copy-Item -LiteralPath $video.FullName -Destination $stageVideo -Force
    & powershell -ExecutionPolicy Bypass -File $encodeScript -InputDir $stageDir -OutputDir $HlsDir
    Remove-Item -LiteralPath $stageVideo -Force -ErrorAction SilentlyContinue
    Write-Ok "HLS -> $norm"
  }

  $archiveDest = Join-Path $archiveRoot $entry.Name
  Move-Item -LiteralPath $entry.FullName -Destination $archiveDest -Force
  Write-Ok "Archived source -> $archiveDest"
  Write-Host ""
}

Write-Host "Import finished. Archive: $archiveRoot"
