// Shared by Setup and the companion. Verify the actual trusted signer, not
// version strings, certificate subjects, or the first embedded PKCS#7 blob.
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Security.Principal;

[assembly: DefaultDllImportSearchPaths(DllImportSearchPath.System32)]

namespace BobAccess {
  internal static class Trust {
    internal static readonly string Root = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
    internal static readonly string Folder = Path.Combine(Root, "Bob Accessibility");
    internal static readonly string Companion = Path.Combine(Folder, "BobAccessibility.exe");
    internal static readonly string Bob = Path.Combine(Root, @"Bob\Bob.exe");
    internal static readonly string Package = Path.Combine(Root, @"Bob\resources\app.asar");

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct FileData {
      internal uint Size;
      internal string Path;
      internal IntPtr Handle, Subject;
    }
    [StructLayout(LayoutKind.Sequential)]
    private struct TrustData {
      internal uint Size;
      internal IntPtr Policy, Sip;
      internal uint UI, Revocation, Kind;
      internal IntPtr File;
      internal uint Action;
      internal IntPtr State, Url;
      internal uint Flags, Context;
      internal IntPtr Settings;
    }
    [DllImport("wintrust.dll", ExactSpelling = true)]
    private static extern int WinVerifyTrust(IntPtr hwnd, ref Guid action, ref TrustData data);
    [DllImport("wintrust.dll", ExactSpelling = true)]
    private static extern IntPtr WTHelperProvDataFromStateData(IntPtr state);
    [DllImport("wintrust.dll", ExactSpelling = true)]
    private static extern IntPtr WTHelperGetProvSignerFromChain(IntPtr data, uint index, bool counter, uint which);
    [DllImport("wintrust.dll", ExactSpelling = true)]
    private static extern IntPtr WTHelperGetProvCertFromChain(IntPtr signer, uint index);

    internal static string Hash(Stream file) {
      using (var sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(file)).Replace("-", "");
    }

    internal static void Signed(string path) {
      Policy.Require(Identity.Publisher.Length == 64);
      using (var locked = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read)) {
        var action = new Guid("00AAC56B-CD44-11D0-8CC2-00C04FC295EE");
        var info = new FileData { Size = (uint)Marshal.SizeOf(typeof(FileData)),
          Path = path, Handle = locked.SafeFileHandle.DangerousGetHandle() };
        var data = new TrustData { Size = (uint)Marshal.SizeOf(typeof(TrustData)), UI = 2,
          Revocation = 1, Kind = 1, Action = 1, Flags = 0x80 | 0x1000 | 0x2000,
          File = Marshal.AllocHGlobal((int)info.Size) };
        Marshal.StructureToPtr(info, data.File, false);
        try {
          Policy.Require(WinVerifyTrust(new IntPtr(-1), ref action, ref data) == 0 && data.State != IntPtr.Zero);
          var provider = WTHelperProvDataFromStateData(data.State);
          Policy.Require(provider != IntPtr.Zero);
          var signer = WTHelperGetProvSignerFromChain(provider, 0, false, 0);
          Policy.Require(signer != IntPtr.Zero);
          var certificate = WTHelperGetProvCertFromChain(signer, 0);
          Policy.Require(certificate != IntPtr.Zero);
          // CRYPT_PROVIDER_CERT begins with a DWORD and an aligned PCCERT_CONTEXT.
          using (var leaf = new X509Certificate2(Marshal.ReadIntPtr(certificate, IntPtr.Size)))
          using (var raw = new MemoryStream(leaf.RawData))
            Policy.Require(Hash(raw) == Identity.Publisher);
        } finally {
          data.Action = 2;
          WinVerifyTrust(new IntPtr(-1), ref action, ref data);
          Marshal.DestroyStructure(data.File, typeof(FileData));
          Marshal.FreeHGlobal(data.File);
        }
      }
    }

    private static bool Trusted(IdentityReference sid) {
      return sid.Value == "S-1-5-18" || sid.Value == "S-1-5-32-544" ||
        sid.Value == "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464"; // TrustedInstaller
    }
    // Check every component down from Program Files. An ACL error, writable
    // owner, junction or inherited grant is a hard failure, even for upgrades.
    internal static void Protected(string path) {
      Policy.Require(Root.Length > 3 && Path.IsPathRooted(Root) &&
        (path == Root || path.StartsWith(Root + "\\", StringComparison.OrdinalIgnoreCase)));
      for (;;) {
        var attrs = File.GetAttributes(path);
        Policy.Require((attrs & FileAttributes.ReparsePoint) == 0);
        FileSystemSecurity security = (attrs & FileAttributes.Directory) != 0 ?
          (FileSystemSecurity)Directory.GetAccessControl(path) : File.GetAccessControl(path);
        Policy.Require(Trusted(security.GetOwner(typeof(SecurityIdentifier))));
        var descriptor = new RawSecurityDescriptor(security.GetSecurityDescriptorBinaryForm(), 0);
        Policy.Require(descriptor.DiscretionaryAcl != null && descriptor.DiscretionaryAcl.Count > 0);
        foreach (FileSystemAccessRule rule in security.GetAccessRules(true, true, typeof(SecurityIdentifier))) {
          if (rule.AccessControlType != AccessControlType.Allow ||
              (rule.PropagationFlags & PropagationFlags.InheritOnly) != 0 || Trusted(rule.IdentityReference)) continue;
          // FILE_WRITE_* | DELETE_CHILD | DELETE | WRITE_DAC | WRITE_OWNER | GENERIC_WRITE | GENERIC_ALL
          Policy.Require(((uint)rule.FileSystemRights & 0x500D0156) == 0);
        }
        if (path == Root) return;
        path = Path.GetDirectoryName(path);
      }
    }
  }
}
