# Compile the independent probes in the ignored cache with their local assets.
$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    $out = 'cache\recognition-tests'
    foreach ($folder in @('vision', 'tests')) {
        New-Item -ItemType Directory -Force -Path "$out\$folder" | Out-Null
    }
    Get-ChildItem -LiteralPath vision -File | Copy-Item -Destination "$out\vision"
    $images = (Get-ChildItem -LiteralPath tests -Filter 'Vision-*.png').FullName
    Copy-Item -LiteralPath $images -Destination "$out\tests"
    foreach ($test in @('VisionTest', 'LiveVisionTest', 'LayerTest', 'MapTest')) {
        $exe = "$out\$test.exe"
        & $compiler /nologo /codepage:65001 /target:exe /optimize+ /platform:x64 "/out:$exe" `
            /reference:System.Core.dll /reference:System.Web.Extensions.dll /reference:System.Drawing.dll `
            src\Vision.cs src\FieldReader.cs src\LayerReader.cs src\MapReader.cs "tests\$test.cs"
        if ($LASTEXITCODE) { throw "$test compile failed ($LASTEXITCODE)" }
        if ($test -eq 'VisionTest') {
            & $exe --synthetic --scaled data\opening.png $images
        } else {
            & $exe
        }
        if ($LASTEXITCODE) { throw "$test failed ($LASTEXITCODE)" }
        Write-Output "$test passed"
    }
} finally {
    Pop-Location
}
