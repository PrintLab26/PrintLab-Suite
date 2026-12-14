param(
    [Parameter(Mandatory = $true)][ValidatePattern('^[A-Za-z]$')][string]$DriveLetter,
    [Parameter(Mandatory = $true)][string]$ExpectedVolumeId,
    [Parameter(Mandatory = $true)][string]$ExpectedLabel
)

$ErrorActionPreference = 'Stop'
try {
    $volume = Get-Volume -DriveLetter $DriveLetter
    $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$($DriveLetter.ToUpperInvariant()):'"
    if (-not $volume -or -not $disk -or $disk.DriveType -ne 2 -or
        $volume.UniqueId -ne $ExpectedVolumeId -or $volume.FileSystemLabel -cne $ExpectedLabel -or
        $volume.HealthStatus -ne 'Healthy') {
        throw 'Drive verification failed.'
    }
    [pscustomobject]@{ DriveLetter = $DriveLetter.ToUpperInvariant(); FreeBytes = $volume.SizeRemaining } | ConvertTo-Json -Compress
} catch {
    [Console]::Error.WriteLine('Backup drive could not be verified. Check the designated removable drive, label, identity and Windows permissions.')
    exit 1
}
