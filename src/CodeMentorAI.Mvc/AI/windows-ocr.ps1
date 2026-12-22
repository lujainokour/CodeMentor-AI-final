# Reads the text in one image with the OCR engine built into Windows (Windows.Media.Ocr): no download, no internet.
# Called by Assistant/ImageText.cs with the path of a temporary PNG/JPEG/WebP file. Prints one JSON object:
#   { "en": "...", "ar": "...", "enWords": n, "enTitle": "...", "enLines": n, (same for ar), "width": w, "height": h }
# Screenshots are enlarged first (3x when narrower than 700 px, else up to 2x), because the engine reads small code fonts better that way.
param([Parameter(Mandatory = $true)][string]$Path)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Wait-Op($op, [Type]$type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }

$file = Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync((Resolve-Path $Path).Path)) ([Windows.Storage.StorageFile])
$stream = Wait-Op ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decoder = Wait-Op ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$max = [Windows.Media.Ocr.OcrEngine]::MaxImageDimension
$w = [double]$decoder.PixelWidth; $h = [double]$decoder.PixelHeight
$up = if ($w -lt 700) { 3.0 } else { 2.0 }
$scale = [Math]::Min($up, [Math]::Min($max / $w, $max / $h))
$transform = New-Object Windows.Graphics.Imaging.BitmapTransform
$transform.ScaledWidth = [uint32][Math]::Max(1, [Math]::Floor($w * $scale)); $transform.ScaledHeight = [uint32][Math]::Max(1, [Math]::Floor($h * $scale))
$transform.InterpolationMode = [Windows.Graphics.Imaging.BitmapInterpolationMode]::Fant
$bitmap = Wait-Op ($decoder.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied, $transform,
    [Windows.Graphics.Imaging.ExifOrientationMode]::RespectExifOrientation, [Windows.Graphics.Imaging.ColorManagementMode]::DoNotColorManage)) ([Windows.Graphics.Imaging.SoftwareBitmap])

$out = [ordered]@{ width = [int]$w; height = [int]$h }
foreach ($tag in @('en-US', 'ar-SA')) {
    $key = $tag.Substring(0, 2)
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage((New-Object Windows.Globalization.Language $tag))
    if ($null -eq $engine) { $out[$key] = ''; $out[$key + 'Words'] = 0; continue }
    $result = Wait-Op ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    $out[$key] = (($result.Lines | ForEach-Object { $_.Text }) -join "`n")
    $out[$key + 'Words'] = ($result.Lines | ForEach-Object { $_.Words.Count } | Measure-Object -Sum).Sum
    # The tallest line is the biggest text on the screenshot, usually the page title.
    $tallest = $result.Lines | Sort-Object { ($_.Words | ForEach-Object { $_.BoundingRect.Height } | Measure-Object -Maximum).Maximum } -Descending | Select-Object -First 1
    $out[$key + 'Title'] = if ($null -eq $tallest) { '' } else { $tallest.Text }
    $out[$key + 'Lines'] = @($result.Lines).Count
}
$stream.Dispose()
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::Out.Write(($out | ConvertTo-Json -Compress))
