$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$projectRoot=Split-Path -Parent $PSScriptRoot
$source=[System.Drawing.Image]::FromFile((Join-Path $projectRoot 'ui/loom-logo.png'))
$bitmap=New-Object System.Drawing.Bitmap 256,256
$canvas=[System.Drawing.Graphics]::FromImage($bitmap)
$canvas.Clear([System.Drawing.ColorTranslator]::FromHtml('#4b3675'))
$canvas.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$scale=[Math]::Min(256/$source.Width,256/$source.Height)
$w=[int]($source.Width*$scale);$h=[int]($source.Height*$scale)
$canvas.DrawImage($source,[int]((256-$w)/2),[int]((256-$h)/2),$w,$h)
$stream=New-Object System.IO.MemoryStream
$bitmap.Save($stream,[System.Drawing.Imaging.ImageFormat]::Png)
$data=$stream.ToArray()
$file=[System.IO.File]::Create((Join-Path $projectRoot 'assets/loom.ico'))
$writer=New-Object System.IO.BinaryWriter $file
$writer.Write([uint16]0);$writer.Write([uint16]1);$writer.Write([uint16]1)
$writer.Write([byte]0);$writer.Write([byte]0);$writer.Write([byte]0);$writer.Write([byte]0)
$writer.Write([uint16]1);$writer.Write([uint16]32);$writer.Write([uint32]$data.Length);$writer.Write([uint32]22);$writer.Write($data)
$writer.Dispose();$stream.Dispose();$canvas.Dispose();$bitmap.Dispose();$source.Dispose()
$drawable=Join-Path $projectRoot 'android/app/src/main/res/drawable-nodpi'
New-Item -ItemType Directory -Force -Path $drawable | Out-Null
Copy-Item -LiteralPath (Join-Path $projectRoot 'ui/loom-logo.png') -Destination (Join-Path $drawable 'loom_logo.png')
