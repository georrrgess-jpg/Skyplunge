// Pin live process handles and authenticate the server Windows says owns the
// connected pipe. No caller-supplied executable, SID or process path.
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using Microsoft.Win32.SafeHandles;

namespace BobAccess {
  internal sealed class Peer : IDisposable {
    [DllImport("kernel32.dll")] private static extern SafeFileHandle OpenProcess(uint rights, bool inherit, uint pid);
    [DllImport("kernel32.dll")] private static extern bool ProcessIdToSessionId(uint pid, out uint session);
    [DllImport("kernel32.dll")] internal static extern uint GetCurrentProcessId();
    [DllImport("kernel32.dll")] private static extern bool GetProcessTimes(SafeFileHandle h, out long creation, out long exit, out long kernel, out long user);
    [DllImport("kernel32.dll")] private static extern uint WaitForSingleObject(SafeFileHandle h, uint timeout);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    private static extern bool QueryFullProcessImageName(SafeFileHandle h, uint flags, StringBuilder path, ref int len);
    [DllImport("advapi32.dll")] private static extern bool OpenProcessToken(SafeFileHandle process, uint access, out SafeFileHandle token);
    [DllImport("advapi32.dll")] private static extern bool GetTokenInformation(SafeFileHandle token, int field, IntPtr data, uint size, out uint written);
    [DllImport("kernel32.dll")] internal static extern bool GetNamedPipeServerProcessId(SafeFileHandle pipe, out uint pid);

    private readonly SafeFileHandle process;
    internal readonly string Path;
    internal readonly long Created;
    internal readonly uint Session, Pid;
    internal readonly bool Elevated, UIAccess;
    internal bool Alive { get { return WaitForSingleObject(process, 0) == 258; } }

    private static IntPtr Token(SafeFileHandle token, int field, IntPtr buffer) {
      uint bytes;
      Policy.Require(GetTokenInformation(token, field, buffer, 1024, out bytes) && bytes >= 4);
      return buffer;
    }

    internal Peer(uint pid) {
      Pid = pid;
      process = OpenProcess(0x101000, false, pid); // synchronize and query limited information
      Policy.Require(!process.IsInvalid && Alive);
      uint ownSession;
      Policy.Require(ProcessIdToSessionId(GetCurrentProcessId(), out ownSession) && ownSession != 0 &&
        ProcessIdToSessionId(pid, out Session) && Session == ownSession);
      long exit, kernel, user;
      Policy.Require(GetProcessTimes(process, out Created, out exit, out kernel, out user));
      var path = new StringBuilder(1024);
      int count = path.Capacity;
      Policy.Require(QueryFullProcessImageName(process, 0, path, ref count) && count > 0 && count < path.Capacity);
      Path = path.ToString();
      SafeFileHandle token;
      Policy.Require(OpenProcessToken(process, 8, out token));
      using (token)
      using (var self = WindowsIdentity.GetCurrent()) {
        IntPtr data = Marshal.AllocHGlobal(1024);
        try {
          var sid = new SecurityIdentifier(Marshal.ReadIntPtr(Token(token, 1, data)));
          Policy.Require(self.User != null && sid.Equals(self.User));
          Elevated = Marshal.ReadInt32(Token(token, 20, data)) == 1;
          UIAccess = Marshal.ReadInt32(Token(token, 26, data)) == 1;
        } finally { Marshal.FreeHGlobal(data); }
      }
    }

    internal void Verify(string expected) {
      Policy.Require(String.Equals(Path, expected, StringComparison.OrdinalIgnoreCase));
      Trust.Protected(expected);
      Trust.Signed(expected);
    }

    internal void Bob(SafeFileHandle pipe) {
      uint owner;
      Policy.Require(GetNamedPipeServerProcessId(pipe, out owner) && owner == Pid && !Elevated && !UIAccess && Alive);
      Verify(Trust.Bob);
      Trust.Protected(Trust.Package);
      using (var exe = File.Open(Trust.Bob, FileMode.Open, FileAccess.Read, FileShare.Read))
      using (var archive = File.Open(Trust.Package, FileMode.Open, FileAccess.Read, FileShare.Read)) {
        Policy.Require(Policy.Host(Pid, owner, Alive, Elevated, UIAccess, Trust.Hash(exe), Identity.Host,
          Trust.Hash(archive), Identity.Archive));
      }
      Policy.Require(Alive && GetNamedPipeServerProcessId(pipe, out owner) && owner == Pid);
    }

    public void Dispose() { process.Dispose(); }
  }
}
