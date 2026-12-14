Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$buildDir = Join-Path $root "build"
$publicDir = Join-Path $root "public"
New-Item -ItemType Directory -Force -Path $buildDir | Out-Null

function New-IconBitmap([int]$size) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)

  $s = [float]$size
  $radius = $s * 0.24
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $radius * 2
  $path.AddArc(0, 0, $d, $d, 180, 90)
  $path.AddArc($s - $d, 0, $d, $d, 270, 90)
  $path.AddArc($s - $d, $s - $d, $d, $d, 0, 90)
  $path.AddArc(0, $s - $d, $d, $d, 90, 90)
  $path.CloseFigure()

  $rect = New-Object System.Drawing.RectangleF(0, 0, $s, $s)
  $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, [System.Drawing.ColorTranslator]::FromHtml("#17A08A"), [System.Drawing.ColorTranslator]::FromHtml("#0A3D3A"), 55)
  $blend = New-Object System.Drawing.Drawing2D.ColorBlend
  $blend.Colors = @([System.Drawing.ColorTranslator]::FromHtml("#1FB39A"), [System.Drawing.ColorTranslator]::FromHtml("#0C5B54"), [System.Drawing.ColorTranslator]::FromHtml("#082C2B"))
  $blend.Positions = @(0.0, 0.55, 1.0)
  $brush.InterpolationColors = $blend
  $g.FillPath($brush, $path)

  # Documento
  $penWidth = $s * 0.055
  $white = New-Object System.Drawing.Pen([System.Drawing.Color]::White, $penWidth)
  $white.StartCap = $white.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $white.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $docX = $s * 0.255
  $docY = $s * 0.205
  $docW = $s * 0.335
  $docH = $s * 0.455
  $docPath = New-Object System.Drawing.Drawing2D.GraphicsPath
  $r2 = $s * 0.045
  $d2 = $r2 * 2
  $docPath.AddArc($docX, $docY, $d2, $d2, 180, 90)
  $docPath.AddLine($docX + $docW - $r2, $docY, $docX + $docW, $docY + $r2)
  $docPath.AddLine($docX + $docW, $docY + $docH - $r2, $docX + $docW - $r2, $docY + $docH)
  $docPath.AddLine($docX + $r2, $docY + $docH, $docX, $docY + $docH - $r2)
  $docPath.AddLine($docX, $docY + $r2, $docX + $r2, $docY)
  $docPath.CloseFigure()
  $g.DrawPath($white, $docPath)

  # Linhas do texto
  $mint = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml("#9FE9DC"))
  $lineH = [Math]::Max(1.0, $s * 0.038)
  foreach ($i in 0..2) {
    $y = $docY + $s * (0.31 + $i * 0.085)
    $w = if ($i -eq 2) { $s * 0.13 } else { $s * 0.19 }
    $g.FillRectangle($mint, $docX + $s * 0.075, $y, $w, $lineH)
  }

  # Lupa
  $lens = [System.Drawing.Pen]::new([System.Drawing.Color]::White, [float]($s * 0.062))
  $lens.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $lens.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $cx = $s * 0.655
  $cy = $s * 0.625
  $lr = $s * 0.145
  $g.DrawEllipse($lens, $cx - $lr, $cy - $lr, $lr * 2, $lr * 2)
  $handle = [System.Drawing.Pen]::new([System.Drawing.Color]::White, [float]($s * 0.07))
  $handle.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $handle.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawLine($handle, $cx + $lr * 0.72, $cy + $lr * 0.72, $s * 0.82, $s * 0.80)

  # Brilho interno da lupa
  $shine = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(90, 255, 255, 255))
  $g.FillEllipse($shine, $cx - $lr * 0.55, $cy - $lr * 0.55, $lr * 0.55, $lr * 0.55)

  $g.Dispose()
  return $bmp
}

function Save-Png([int]$size, [string]$file) {
  $bmp = New-IconBitmap 1024
  $out = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($out)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($bmp, 0, 0, $size, $size)
  $g.Dispose()
  $out.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
  $out.Dispose()
  $bmp.Dispose()
}

foreach ($size in @(16, 24, 32, 48, 64, 128, 256)) {
  Save-Png $size (Join-Path $buildDir "icon-$size.png")
}

# ICO com frames PNG (formato aceito pelo Windows Vista+ e pelo electron-builder)
$sizes = @(16, 32, 48, 64, 128, 256)
$frames = @()
foreach ($size in $sizes) {
  $frames += [System.IO.File]::ReadAllBytes((Join-Path $buildDir "icon-$size.png"))
}
$stream = New-Object System.IO.MemoryStream
$writer = New-Object System.IO.BinaryWriter($stream)
$writer.Write([UInt16]0)
$writer.Write([UInt16]1)
$writer.Write([UInt16]$sizes.Count)
$offset = 6 + (16 * $sizes.Count)
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $size = $sizes[$i]
  $dim = if ($size -ge 256) { 0 } else { $size }
  $writer.Write([Byte]$dim)
  $writer.Write([Byte]$dim)
  $writer.Write([Byte]0)
  $writer.Write([Byte]0)
  $writer.Write([UInt16]1)
  $writer.Write([UInt16]32)
  $writer.Write([UInt32]$frames[$i].Length)
  $writer.Write([UInt32]$offset)
  $offset += $frames[$i].Length
}
foreach ($frame in $frames) { $writer.Write($frame) }
$writer.Flush()
[System.IO.File]::WriteAllBytes((Join-Path $buildDir "icon.ico"), $stream.ToArray())
$writer.Dispose()

Save-Png 512 (Join-Path $publicDir "icon-512.png")
Save-Png 192 (Join-Path $publicDir "icon-192.png")
Save-Png 180 (Join-Path $publicDir "apple-touch-icon.png")
Save-Png 32 (Join-Path $publicDir "favicon-32.png")

Write-Host "Ícones gerados em build/ e public/."
