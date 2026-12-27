// One short-lived companion per confirmed dialog. A dropped pipe, lost
// foreground, unexpected byte or error ends the grant without a retry.
using System;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using Microsoft.Win32.SafeHandles;

namespace BobAccess {
  internal static class Program {
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    private static extern SafeFileHandle CreateFile(string pipe, uint access, uint share, IntPtr acl, uint creation, uint flags, IntPtr template);
    [DllImport("kernel32.dll")] private static extern bool PeekNamedPipe(SafeFileHandle pipe, IntPtr b, uint size, IntPtr read, out uint available, IntPtr left);
    [DllImport("kernel32.dll")] private static extern ulong GetTickCount64();

    private static void Reply(Stream pipe, string data) {
      byte[] line = Encoding.ASCII.GetBytes(data + "\n");
      pipe.Write(line, 0, line.Length);
      pipe.Flush();
    }

    [MTAThread]
    private static int Main(string[] args) {
      try {
        Policy.Require(args.Length == 2 && Regex.IsMatch(args[0], @"\A[0-9a-f]{64}\z") &&
          Regex.IsMatch(args[1], @"\A[1-9][0-9]{0,9}\z") && Environment.Is64BitProcess);
        uint pid = UInt32.Parse(args[1], CultureInfo.InvariantCulture);
        // A malicious local launch must not be able to leave a blocked
        // UIAccess process waiting indefinitely, even before authentication.
        using (var limit = new Timer(_ => Environment.Exit(1), null, 20000, Timeout.Infinite))
        using (var self = new Peer(Peer.GetCurrentProcessId()))
        using (var bob = new Peer(pid)) {
          Policy.Require(self.UIAccess);
          self.Verify(Trust.Companion);
          // Only connect to this local pipe namespace. SYNCHRONIZE and data
          // access, OPEN_EXISTING and SECURITY_SQOS_PRESENT | SECURITY_ANONYMOUS.
          using (var pipe = CreateFile(@"\\.\pipe\Bob.Accessibility." + args[0], 0x100003, 0,
                    IntPtr.Zero, 3, 0x100000, IntPtr.Zero)) {
            Policy.Require(!pipe.IsInvalid);
            bob.Bob(pipe);
            using (var io = new FileStream(pipe, FileAccess.ReadWrite, 1, false)) {
              var scope = new Policy(Policy.Read(io), GetTickCount64());
              Action live = () => {
                uint owner, available;
                Policy.Require(bob.Alive && Peer.GetNamedPipeServerProcessId(pipe, out owner) && owner == pid &&
                  PeekNamedPipe(pipe, IntPtr.Zero, 0, IntPtr.Zero, out available, IntPtr.Zero) && available == 0);
                scope.Check(GetTickCount64());
              };
              using (var window = new Window(scope, live))
              using (var watch = new Timer(_ => {
                try {
                  scope.Check(GetTickCount64());
                  Policy.Require(bob.Alive);
                  window.CheckNative();
                } catch { Environment.Exit(1); }
              }, null, 150, 150)) {
                limit.Change(checked((int)(scope.Expires - GetTickCount64())), Timeout.Infinite);
                Reply(io, "BOUND");
                for (;;) {
                  string line = Policy.Read(io);
                  string command = scope.Command(line, GetTickCount64());
                  window.Check();
                  string response = window.Execute(command);
                  live();
                  Reply(io, response);
                }
              }
            }
          }
        }
      } catch { return 1; } // No target data, exceptions or stack traces on the wire.
    }
  }
}
