<#
.SYNOPSIS
  Compresses the site's videos and images for web delivery.

.DESCRIPTION
  src/assets currently ships ~363 MB (330 MB video + 33 MB images). Every byte
  is copied into the production bundle. This script re-encodes in place-safe
  fashion: originals are moved to src/assets/_originals (git-ignored) and the
  web-ready files take their place.

  Requires ffmpeg on PATH:
    winget install Gyan.FFmpeg
  Then restart the terminal so PATH refreshes.

.PARAMETER WhatIf
  Report what would be processed without writing anything.

.EXAMPLE
  ./scripts/compress-media.ps1 -WhatIf
  ./scripts/compress-media.ps1
#>
[CmdletBinding(SupportsShouldProcess = $true)]
param()

$ErrorActionPreference = 'Stop'

$root      = Split-Path -Parent $PSScriptRoot
$assets    = Join-Path $root 'src/assets'
$originals = Join-Path $assets '_originals'

if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
    Write-Error "ffmpeg not found on PATH. Install with: winget install Gyan.FFmpeg"
}

if (-not (Test-Path $originals)) {
    New-Item -ItemType Directory -Path $originals -Force | Out-Null
}

function Get-SizeMb($path) { [math]::Round((Get-Item $path).Length / 1MB, 1) }

# ---------------------------------------------------------------- videos ----
# H.264 720p, CRF 28, faststart so playback begins before the file finishes.
# Audio is dropped from hero loops (they are muted) and kept elsewhere.
$videos = Get-ChildItem -Path (Join-Path $assets 'Videos') -Filter *.mp4 -Recurse |
          Where-Object { $_.FullName -notlike "*_originals*" }

$before = 0.0
$after  = 0.0

foreach ($video in $videos) {
    $isHero   = $video.FullName -like '*Landing_Page*'
    $relative = $video.FullName.Substring($assets.Length).TrimStart('\', '/')
    $backup   = Join-Path $originals $relative
    $backupDir = Split-Path -Parent $backup

    $sizeBefore = Get-SizeMb $video.FullName
    $before += $sizeBefore

    if (-not $PSCmdlet.ShouldProcess($relative, "compress ($sizeBefore MB)")) { continue }

    if (-not (Test-Path $backupDir)) { New-Item -ItemType Directory -Path $backupDir -Force | Out-Null }

    $temp = "$($video.FullName).tmp.mp4"

    $audioArgs = if ($isHero) { @('-an') } else { @('-c:a', 'aac', '-b:a', '96k') }

    & ffmpeg -y -loglevel error -i $video.FullName `
        -vf "scale='min(1280,iw)':-2" `
        -c:v libx264 -preset slow -crf 28 -pix_fmt yuv420p `
        @audioArgs `
        -movflags +faststart `
        $temp

    if ($LASTEXITCODE -ne 0) {
        Write-Warning "ffmpeg failed for $relative — leaving original in place."
        if (Test-Path $temp) { Remove-Item $temp -Force }
        continue
    }

    Move-Item -Path $video.FullName -Destination $backup -Force
    Move-Item -Path $temp -Destination $video.FullName -Force

    $sizeAfter = Get-SizeMb $video.FullName
    $after += $sizeAfter
    Write-Host ("  {0,-40} {1,7} MB -> {2,7} MB" -f $relative, $sizeBefore, $sizeAfter)
}

# ---------------------------------------------------------------- posters ---
# One still per hero clip, for the <video poster> attribute.
$heroDir = Join-Path $assets 'Videos/Landing_Page'
if (Test-Path $heroDir) {
    $posterDir = Join-Path $assets 'Images/posters'
    if (-not (Test-Path $posterDir)) { New-Item -ItemType Directory -Path $posterDir -Force | Out-Null }

    foreach ($clip in Get-ChildItem -Path $heroDir -Filter *.mp4) {
        $poster = Join-Path $posterDir "$($clip.BaseName).jpg"
        if ($PSCmdlet.ShouldProcess($clip.Name, 'extract poster frame')) {
            & ffmpeg -y -loglevel error -ss 1 -i $clip.FullName -frames:v 1 -q:v 4 $poster
        }
    }
}

# ---------------------------------------------------------------- images ----
# WebP alongside the original; swap the <img src> once you have verified them.
foreach ($img in Get-ChildItem -Path (Join-Path $assets 'Images') -Include *.jpg, *.jpeg, *.png -Recurse) {
    if ($img.FullName -like "*_originals*") { continue }

    $webp = [System.IO.Path]::ChangeExtension($img.FullName, '.webp')
    if (Test-Path $webp) { continue }

    if ($PSCmdlet.ShouldProcess($img.Name, 'convert to WebP')) {
        & ffmpeg -y -loglevel error -i $img.FullName -vf "scale='min(1600,iw)':-2" `
            -c:v libwebp -quality 82 $webp
    }
}

if ($before -gt 0 -and $after -gt 0) {
    Write-Host ""
    Write-Host ("Video total: {0} MB -> {1} MB ({2}% smaller)" -f `
        [math]::Round($before, 1), [math]::Round($after, 1), `
        [math]::Round((1 - $after / $before) * 100))
}
Write-Host "Originals preserved in src/assets/_originals (add to .gitignore)."
