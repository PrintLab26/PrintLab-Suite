# Specifically approved fake-data Development setting only. No token is printed.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class PrintLabDevelopmentCredential {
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
  $token = [PrintLabDevelopmentCredential]::ReadToken()
  if ([string]::IsNullOrWhiteSpace($token)) { throw 'CLI management credential unavailable' }
  $headers = @{ Authorization = "Bearer $token" }
  $uri = 'https://api.supabase.com/v1/projects/wfthuzatvwvcfyszyogu/config/auth'
  $current = Invoke-RestMethod -Method Get -Uri $uri -Headers $headers
  if ($current.disable_signup -ne $false) { throw 'Development signup setting changed; no update performed' }
  $result = Invoke-RestMethod -Method Patch -Uri $uri -Headers $headers -ContentType 'application/json' -Body '{"disable_signup":true}'
  if ($result.disable_signup -ne $true) { throw 'Provider did not confirm the requested setting' }
  Write-Output 'Development public signup disabled; only disable_signup was requested.'
} catch {
  [Console]::Error.WriteLine('Could not confirm the Development signup change. Check the setting before retrying.')
  exit 1
} finally {
  $token = $null; $headers = $null; $current = $null; $result = $null
}
