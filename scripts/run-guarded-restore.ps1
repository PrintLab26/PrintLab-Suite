param([Parameter(Mandatory=$true)][string]$ConfigPath)
$ErrorActionPreference = 'Stop'
$config = Get-Content -Raw -LiteralPath $ConfigPath | ConvertFrom-Json
Write-Host 'RECOVERY PROTOTYPE: an approved empty replacement target is required.'
$planJson = & node scripts/restore-guarded.mjs plan $ConfigPath
if ($LASTEXITCODE -ne 0) { throw 'Read-only plan failed; restore stopped.' }
$plan = $planJson | ConvertFrom-Json
Write-Host "Source: $($plan.sourceRef)  Target: $($plan.targetRef)  Organization: $($plan.organizationId)  Region: $($plan.region)"
Write-Host "Backup: $($plan.backupId)  Manifest SHA-256: $($plan.manifestDigest)  Plan SHA-256: $($plan.planDigest)"
Write-Host 'Independently verify the source and write pause, exclusive target access, and disabled external delivery and schedules.'
if ((Read-Host 'Type CONFIRMED after verifying these safety conditions') -cne 'CONFIRMED') { throw 'Safety conditions not confirmed; restore stopped.' }
$expected = "RESTORE $($plan.targetRef) $($plan.backupId) $($plan.organizationId) $($plan.planDigest)"
$answer = Read-Host "Type $expected to continue"
if ($answer -cne $expected) { throw 'Confirmation did not match; restore stopped.' }
try {
  $env:PRINTLAB_RESTORE_CONFIRM = $answer
  $env:PRINTLAB_RESTORE_ACK = 'CONFIRMED'
  & node scripts/restore-guarded.mjs restore $ConfigPath
  if ($LASTEXITCODE -ne 0) { throw 'Restore did not complete; preserve the target and investigate before retrying.' }
} finally { Remove-Item Env:PRINTLAB_RESTORE_CONFIRM,Env:PRINTLAB_RESTORE_ACK -ErrorAction SilentlyContinue }
