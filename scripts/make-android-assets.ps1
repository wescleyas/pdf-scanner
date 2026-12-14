Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$res = Join-Path $root "android\app\src\main\res"
$source = [System.Drawing.Image]::FromFile((Join-Path $root "public\icon-512.png"))

function Save-Scaled([System.Drawing.Image]$image, [int]$size, [string]$file, [string]$background = "", [double]$scale = 1.0) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  if ($background -ne "") {
    $g.Clear([System.Drawing.ColorTranslator]::FromHtml($background))
  } else {
    $g.Clear([System.Drawing.Color]::Transparent)
  }
  $draw = [int]($size * $scale)
  $offset = [int](($size - $draw) / 2)
  $g.DrawImage($image, $offset, $offset, $draw, $draw)
  $g.Dispose()
  $bmp.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

$legacy = @{ "mdpi" = 48; "hdpi" = 72; "xhdpi" = 96; "xxhdpi" = 144; "xxxhdpi" = 192 }
$foreground = @{ "mdpi" = 108; "hdpi" = 162; "xhdpi" = 216; "xxhdpi" = 324; "xxxhdpi" = 432 }

foreach ($density in $legacy.Keys) {
  $dir = Join-Path $res "mipmap-$density"
  if (-not (Test-Path $dir)) { continue }
  Save-Scaled $source $legacy[$density] (Join-Path $dir "ic_launcher.png")
  Save-Scaled $source $legacy[$density] (Join-Path $dir "ic_launcher_round.png")
  Save-Scaled $source $foreground[$density] (Join-Path $dir "ic_launcher_foreground.png") "" 0.66
}

$splashDirs = Get-ChildItem $res -Directory | Where-Object { $_.Name -like "drawable-port-*" -or $_.Name -like "drawable-land-*" }
foreach ($dir in $splashDirs) {
  Save-Scaled $source 1280 (Join-Path $dir.FullName "splash.png") "#0A3D3A" 0.22
}

$source.Dispose()
Write-Host "Ícones e splash do Android atualizados."
