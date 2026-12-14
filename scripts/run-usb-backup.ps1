param([Parameter(Mandatory = $true)][string]$ConfigPath)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
try {
    $config = Get-Content -Raw -LiteralPath $ConfigPath | ConvertFrom-Json
    if ($config.projectRef -notmatch '^[a-z0-9]+$') { throw 'Invalid project reference.' }
    Write-Host 'Stop Suite changes for the duration of this backup. Use only the designated drive and secure its readable contents.'
    if ((Read-Host 'Type BACKUP to confirm') -cne 'BACKUP') { throw 'Backup cancelled.' }
    $key = Read-Host 'Storage service key' -AsSecureString
    $keyPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($key)
    try {
        $env:PRINTLAB_BACKUP_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($keyPointer)
        $env:PRINTLAB_BACKUP_URL = "https://$($config.projectRef).supabase.co"
        node scripts/backup-runner.mjs $ConfigPath
        if ($LASTEXITCODE -ne 0) { throw 'Backup did not pass verification.' }
    } finally {
        Remove-Item Env:SUPABASE_DB_PASSWORD,Env:PRINTLAB_BACKUP_KEY,Env:PRINTLAB_BACKUP_URL -ErrorAction SilentlyContinue
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($keyPointer)
    }
} catch {
    [Console]::Error.WriteLine('Backup failed or was cancelled. Preserve prior sets and resolve the issue before retrying.')
    exit 1
}
