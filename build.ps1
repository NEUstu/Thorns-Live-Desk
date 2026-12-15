$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
if (Test-Path -LiteralPath 'resources') {
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $packs = @(Get-ChildItem -LiteralPath 'resources' -Filter '*.zip' -File)
  $art = Join-Path $PSScriptRoot 'assets'
  foreach ($pack in $packs) {
    $zip = [IO.Compression.ZipFile]::OpenRead($pack.FullName)
    try {
      foreach ($entry in $zip.Entries) {
        if ($entry.FullName -notmatch '^(bosses|enemies|equipment|operators|skins|strategies)/[^/\\:]+\.webp$') { throw 'Unexpected resource path' }
        $dest = Join-Path $art $entry.FullName
        if (!(Test-Path -LiteralPath $dest -PathType Leaf)) {
          [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest))
          [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$dest,$false)
        }
      }
    } finally { $zip.Dispose() }
  }
}
if (!(Test-Path -LiteralPath 'assets/operators/棘刺.webp')) { throw 'Missing operator portraits. Please extract the entire source archive.' }
Add-Type -AssemblyName System.Drawing
$original=[Drawing.Image]::FromFile((Resolve-Path assets/thorns.png))
# Store Windows multi-resolution PNG entries without changing the original avatar.
$sizes=16,24,32,48,64,128,256
$icon=[IO.BinaryWriter]::new([IO.File]::Create((Join-Path $PSScriptRoot 'assets/thorns.ico')))
try {
  $icon.Write([int16]0)
  $icon.Write([int16]1)
  $icon.Write([int16]$sizes.Count)
  $pos=6+16*$sizes.Count
  $pngs=[System.Collections.Generic.List[byte[]]]::new()
  foreach($n in $sizes){
    $bmp=[Drawing.Bitmap]::new($n,$n)
    $g=[Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($original,0,0,$n,$n)
    $bytes=[IO.MemoryStream]::new()
    $bmp.Save($bytes,[Drawing.Imaging.ImageFormat]::Png)
    $pngs.Add($bytes.ToArray())
    $icon.Write([byte]($n%256))
    $icon.Write([byte]($n%256))
    $icon.Write([int16]0)
    $icon.Write([int16]1)
    $icon.Write([int16]32)
    $icon.Write([int]$bytes.Length)
    $icon.Write([int]$pos)
    $pos+=$bytes.Length
    $bytes.Dispose()
    $g.Dispose()
    $bmp.Dispose()
  }
  foreach($p in $pngs){$icon.Write($p)}
} finally { $icon.Dispose(); $original.Dispose() }
$csc=Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $csc /nologo /optimize+ /target:winexe /codepage:65001 /platform:x64 '/out:棘刺是一直在C的.exe' /win32icon:assets\thorns.ico /r:System.Core.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll /r:System.Drawing.dll /r:Microsoft.Web.WebView2.Core.dll /r:Microsoft.Web.WebView2.WinForms.dll src\*.cs
if($LASTEXITCODE){throw 'compile error'}

