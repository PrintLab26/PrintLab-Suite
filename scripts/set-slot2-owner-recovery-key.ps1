# Specifically approved fake-data Development setting only. No token is printed.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class PrintLabAuthRestoreSecretCredential {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  private struct Credential {
    public UInt32 Flags, Type; public IntPtr TargetName, Comment;
    public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
    public UInt32 CredentialBlobSize; public IntPtr CredentialBlob;
    public UInt32 Persist, AttributeCount; public IntPtr Attributes, TargetAlias, UserName;
  }
  [DllImport("advapi32.dll", EntryPoint="CredReadW", CharSet=CharSet.Unicode, SetLastError=true)]
  private static extern bool CredRead(string target, UInt32 type, UInt32 flags, out IntPtr credential);
  [DllImport("advapi32.dll")] private static extern void CredFree(IntPtr buffer);
  public static string ReadToken() {
    IntPtr pointer;
    if (!CredRead("Supabase CLI:supabase", 1, 0, out pointer)) throw new InvalidOperationException("CLI management credential unavailable");
    try {
      var entry = (Credential)Marshal.PtrToStructure(pointer, typeof(Credential));
      var bytes = new byte[entry.CredentialBlobSize];
      Marshal.Copy(entry.CredentialBlob, bytes, 0, bytes.Length);
      try {
        bool unicode = bytes.Length > 1 && bytes[1] == 0;
        return (unicode ? Encoding.Unicode : Encoding.UTF8).GetString(bytes).TrimEnd('\0');
      } finally { Array.Clear(bytes, 0, bytes.Length); }
    } finally { CredFree(pointer); }
  }
}
'@
try {
  $token = [PrintLabAuthRestoreSecretCredential]::ReadToken()
  $headers = @{ Authorization = "Bearer $token" }
  $uri = 'https://api.supabase.com/v1/projects/odrbsxryocpyuolrrejs/secrets'
  $existing = Invoke-RestMethod -Method Get -Uri $uri -Headers $headers
  if (@($existing | Where-Object { $_.name -eq 'PRINTLAB_BREAK_GLASS_SOURCE_KEY' }).Count -ne 0) { throw 'Synthetic key already exists; no update performed' }
  $bytes = New-Object byte[] 48
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes); $value = [Convert]::ToBase64String($bytes) } finally { $rng.Dispose(); [Array]::Clear($bytes,0,$bytes.Length) }
  $body = ConvertTo-Json -InputObject @(@{ name = 'PRINTLAB_BREAK_GLASS_SOURCE_KEY'; value = $value }) -Compress
  Invoke-RestMethod -Method Post -Uri $uri -Headers $headers -ContentType 'application/json' -Body $body | Out-Null
  $after = Invoke-RestMethod -Method Get -Uri $uri -Headers $headers
  if (@($after | Where-Object { $_.name -eq 'PRINTLAB_BREAK_GLASS_SOURCE_KEY' }).Count -ne 1) { throw 'Key presence could not be verified' }
  Write-Output 'Synthetic recovery source key created and confirmed on isolated target.'
} catch {
  [Console]::Error.WriteLine('Synthetic key creation could not be confirmed; inspect status before retrying.')
  exit 1
} finally { $token=$null; $headers=$null; $value=$null; $body=$null; $existing=$null; $after=$null }