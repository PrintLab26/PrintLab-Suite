# Local preview only: its browser requests go to the isolated fake-data restore target.
$ErrorActionPreference = 'Stop'
$env:VITE_SUPABASE_URL = 'https://odrbsxryocpyuolrrejs.supabase.co'
$env:VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_wGTnfIrVYy0_ES3FpO77IA_ShBQUgq9'
Write-Host 'TEST ONLY: Slot2 Restore. Open http://127.0.0.1:5188/#/sign-in'
Write-Host 'Press Ctrl+C to stop this preview.'
& node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5188 --strictPort
