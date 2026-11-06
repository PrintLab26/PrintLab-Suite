[CmdletBinding()]
param(
    [ValidateRange(1, 65535)]
    [int]$Port = 8080
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$distPath = Join-Path $projectRoot 'dist'

if (-not (Test-Path -LiteralPath $distPath -PathType Container)) {
    throw "Prototype directory not found: $distPath"
}

$pythonCommand = Get-Command 'python' -ErrorAction SilentlyContinue
$pythonArguments = @('-m', 'http.server', $Port, '--bind', '127.0.0.1', '--directory', $distPath)

if ($pythonCommand) {
    Write-Host "Serving PrintLab Suite at http://localhost:$Port/"
    Write-Host 'Press Ctrl+C to stop the preview.'
    & $pythonCommand.Source @pythonArguments
    exit $LASTEXITCODE
}

$pythonLauncher = Get-Command 'py' -ErrorAction SilentlyContinue
if ($pythonLauncher) {
    Write-Host "Serving PrintLab Suite at http://localhost:$Port/"
    Write-Host 'Press Ctrl+C to stop the preview.'
    & $pythonLauncher.Source @pythonArguments
    exit $LASTEXITCODE
}

throw 'Python 3 is required. Install Python, ensure python.exe or py.exe is on PATH, and rerun this script.'
