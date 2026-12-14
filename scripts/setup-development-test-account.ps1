# Interactive Development-only setup. Passwords are not echoed or passed in command arguments.
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
Write-Host 'Development test account: dev.catalogue. Use a unique passphrase of at least 15 characters.'
$first = Read-Host 'Password' -AsSecureString
$second = Read-Host 'Confirm password' -AsSecureString
$firstPtr = [IntPtr]::Zero
$secondPtr = [IntPtr]::Zero
try {
  $firstPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($first)
  $secondPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($second)
  $payload = @{ password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($firstPtr); confirmation = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secondPtr) } | ConvertTo-Json -Compress
  $start = [System.Diagnostics.ProcessStartInfo]::new()
  $start.FileName = (Get-Command node.exe).Source
  $start.Arguments = 'scripts/setup-development-test-account.mjs'
  $start.WorkingDirectory = $projectRoot
  $start.UseShellExecute = $false
  $start.RedirectStandardInput = $true
  $process = [System.Diagnostics.Process]::Start($start)
  $process.StandardInput.Write($payload)
  $process.StandardInput.Close()
  $payload = $null
  $process.WaitForExit()
  if ($process.ExitCode -ne 0) { throw 'Development account setup did not complete.' }
} finally {
  if ($firstPtr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($firstPtr) }
  if ($secondPtr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secondPtr) }
  $first.Dispose()
  $second.Dispose()
}
