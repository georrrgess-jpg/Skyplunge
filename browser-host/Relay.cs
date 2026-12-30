// One process started by the selected browser and one started by Bob.
// Both speak native messaging over binary stdio. Windows checks the account
// and process identities on the local pipe between them. No network sockets,
// shared keys, files containing page content, or commands to run. The only
// program it ever starts is Bob himself, see Start.
using System;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using Microsoft.Win32.SafeHandles;

[assembly: AssemblyTitle("Bob for Browser")]
[assembly: AssemblyCompany("Skyplunge")]
[assembly: AssemblyDescription("Local native messaging relay for Bob")]
[assembly: AssemblyProduct("Bob")]

internal static class Relay {
  const string Origin = "chrome-extension://jijickbbihkinhfaedbphfjhelpidnhi/";
  const string Firefox = "bob-browser@skyplunge.com";
  const int MaxFrame = 512 * 1024;
  static readonly Process Self = Process.GetCurrentProcess();
  static readonly string Image = Self.MainModule.FileName;
  static readonly SecurityIdentifier User = WindowsIdentity.GetCurrent().User;

  [DllImport("kernel32.dll")]
  static extern bool GetNamedPipeClientProcessId(SafePipeHandle pipe, out int pid);
  [DllImport("kernel32.dll")]
  static extern bool GetNamedPipeServerProcessId(SafePipeHandle pipe, out int pid);
  [DllImport("ntdll.dll")]
  static extern int NtQueryInformationProcess(IntPtr process, int kind, [Out] IntPtr[] info, int size, out int read);

  static bool Same(string a, string b) {
    return String.Equals(a, b, StringComparison.OrdinalIgnoreCase);
  }

  internal static Process Parent(Process child) {
    // PROCESS_BASIC_INFORMATION.InheritedFromUniqueProcessId. Only inspect
    // the calling process. If Windows cannot establish its identity, stop.
    var info = new IntPtr[6];
    int size = IntPtr.Size * info.Length, read;
    if (NtQueryInformationProcess(child.Handle, 0, info, size, out read) != 0 || read != size)
      throw new InvalidOperationException();
    var parent = Process.GetProcessById(info[5].ToInt32());
    if (parent.SessionId != Self.SessionId || parent.StartTime > child.StartTime)
      throw new InvalidOperationException();
    return parent;
  }

  internal static bool IsBob(string caller) {
    var resources = Directory.GetParent(Path.GetDirectoryName(Image));
    string root = resources.Parent.FullName;
    return (Same(resources.Name, "resources") && Same(caller, Path.Combine(root, "Bob.exe"))) ||
      (Same(resources.Name, "dist") && Same(caller, Path.Combine(root, @"node_modules\electron\dist\electron.exe")));
  }

  static bool Installed(string caller, string relative) {
    foreach (var root in new [] { Environment.SpecialFolder.ProgramFiles,
          Environment.SpecialFolder.ProgramFilesX86, Environment.SpecialFolder.LocalApplicationData }) {
      if (Same(caller, Path.Combine(Environment.GetFolderPath(root), relative))) return true;
    }
    // Some browsers install for one user under LocalAppData\Programs.
    if (Same(caller, Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "Programs", relative))) return true;
    return false;
  }

  internal static string Browser(string caller, string[] args) {
    if (args.Length == 2 && args[1] == Firefox && Path.IsPathRooted(args[0]) && !args[0].StartsWith(@"\\") &&
        Same(Path.GetFileName(args[0]), "com.skyplunge.bob.json") &&
        Installed(caller, @"Mozilla Firefox\firefox.exe")) return "firefox";
    if (args.Length < 1 || args.Length > 2 || args[0] != Origin) return null;
    ulong window;
    if (args.Length == 2 && (!args[1].StartsWith("--parent-window=", StringComparison.Ordinal) ||
        !UInt64.TryParse(args[1].Substring(16), out window))) return null;
    if (Installed(caller, @"Google\Chrome\Application\chrome.exe")) return "chrome";
    if (Installed(caller, @"Microsoft\Edge\Application\msedge.exe")) return "edge";
    return null;
  }

  static int Main(string[] args) {
    try {
      var parent = Parent(Self);
      var caller = parent.MainModule.FileName;
      if (args.Length == 2 && args[0] == "--listen" && IsBob(caller) &&
          (args[1] == "chrome" || args[1] == "edge" || args[1] == "firefox")) {
        // Also exit if Bob crashed while waiting for the first connection.
        parent.Exited += (s, e) => Environment.Exit(0);
        parent.EnableRaisingEvents = true;
        Listen(args[1]);
      } else {
        // Some Chromium versions launch the registered exe through cmd.
        if (Same(caller, Path.Combine(Environment.SystemDirectory, "cmd.exe")) ||
            Same(caller, Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.SystemX86), "cmd.exe")))
          caller = Parent(parent).MainModule.FileName;
        string browser = Browser(caller, args);
        if (browser == null) return 1;
        Connect(browser);
      }
      return 0;
    } catch { return 1; } // Never emit diagnostics into browser messages or logs.
  }

  internal static string Name(string browser) {
    // Keep separate installations, users, desktop sessions and browsers apart.
    using (var hash = SHA256.Create()) {
      var bytes = Encoding.UTF8.GetBytes(Image.ToUpperInvariant() + "|" + User.Value + "|" + Self.SessionId);
      return "com.skyplunge.bob." + browser + "." + BitConverter.ToString(hash.ComputeHash(bytes));
    }
  }

  static bool Peer(PipeStream pipe, bool server) {
    int pid;
    bool known = server ? GetNamedPipeClientProcessId(pipe.SafePipeHandle, out pid) :
                          GetNamedPipeServerProcessId(pipe.SafePipeHandle, out pid);
    if (!known) return false;
    using (var other = Process.GetProcessById(pid)) {
      return other.SessionId == Self.SessionId && Same(other.MainModule.FileName, Image);
    }
  }

  internal static void Listen(string browser) {
    var acl = new PipeSecurity();
    acl.SetAccessRuleProtection(true, false);
    acl.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.NetworkSid, null),
      PipeAccessRights.FullControl, AccessControlType.Deny));
    acl.AddAccessRule(new PipeAccessRule(User, PipeAccessRights.FullControl, AccessControlType.Allow));
    using (var server = new NamedPipeServerStream(Name(browser), PipeDirection.InOut, 1,
        PipeTransmissionMode.Byte, PipeOptions.Asynchronous, 65536, 65536, acl)) {
      Write(Console.OpenStandardOutput(), Encoding.UTF8.GetBytes("{\"event\":\"waiting\"}"));
      server.WaitForConnection();
      if (!Peer(server, true)) throw new InvalidOperationException();
      Write(Console.OpenStandardOutput(), Encoding.UTF8.GetBytes("{\"event\":\"attached\"}"));
      Pump(server);
    }
  }

  // Whether the greeting has the key "wake" with the value true, wherever it
  // stands in it. A quote inside a JSON string always has a backslash before
  // it, so nothing that is only text can look like that key.
  internal static bool Wakes(string hello) {
    return Regex.IsMatch(hello, @"^\s*\{\s*""event""\s*:\s*""hello""\s*[,}]") &&
      Regex.IsMatch(hello, @"[{,]\s*""wake""\s*:\s*true\s*[,}]");
  }

  internal static void Connect(string browser) {
    using (var client = new NamedPipeClientStream(".", Name(browser), PipeDirection.InOut,
        PipeOptions.Asynchronous, TokenImpersonationLevel.Identification)) {
      byte[] hello = null;
      try { client.Connect(1800); } catch (TimeoutException) {
        // Bob isn't there. He is started for one thing only: somebody chose
        // "Send to Bob" in the menu of the browser, which the extension says
        // in its greeting. Whatever else it wants, it has to wait for him.
        var input = Console.OpenStandardInput();
        hello = Read(input, BitConverter.ToInt32(Read(input, 4), 0));
        if (!Wakes(Encoding.UTF8.GetString(hello)) || !Start()) throw;
        client.Connect(45000);
      }
      if (!Peer(client, false)) throw new InvalidOperationException();
      if (hello != null) Write(client, hello);
      Pump(client);
    }
  }

  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct Startup {
    public int size; public string reserved, desktop, title; public int x, y, width, height, columns, rows, fill, flags;
    public short show, more; public IntPtr extra, input, output, error;
  }
  [StructLayout(LayoutKind.Sequential)]
  struct Started { public IntPtr process, thread; public int pid, tid; }
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CreateProcessW(string program, StringBuilder line, IntPtr process, IntPtr thread, bool inherit,
    uint flags, IntPtr environment, string folder, ref Startup startup, out Started made);
  [DllImport("kernel32.dll")]
  static extern bool CloseHandle(IntPtr handle);

  // The Bob that this file came with, and no other program. He gets none of
  // the browser's pipes, and leaves its job, or he would close with it.
  static bool Start() {
    var resources = Directory.GetParent(Path.GetDirectoryName(Image));
    if (!Same(resources.Name, "resources")) return false;
    string root = resources.Parent.FullName, program = Path.Combine(root, "Bob.exe");
    if (!File.Exists(program)) return false;
    foreach (uint flags in new uint[] { 0x01000000, 0 }) { // CREATE_BREAKAWAY_FROM_JOB, where the browser allows it
      var startup = new Startup { size = Marshal.SizeOf(typeof(Startup)) };
      Started made;
      if (!CreateProcessW(program, new StringBuilder("\"" + program + "\" --from-windows"), IntPtr.Zero, IntPtr.Zero,
          false, flags, IntPtr.Zero, root, ref startup, out made)) continue;
      CloseHandle(made.thread);
      CloseHandle(made.process);
      return true;
    }
    return false;
  }

  static byte[] Read(Stream source, int size) {
    if (size <= 0 || size > MaxFrame) throw new InvalidDataException();
    var bytes = new byte[size];
    for (int at = 0; at < size;) {
      int got = source.Read(bytes, at, size - at);
      if (got == 0) throw new EndOfStreamException();
      at += got;
    }
    return bytes;
  }

  static void Write(Stream dest, byte[] bytes) {
    dest.Write(BitConverter.GetBytes(bytes.Length), 0, 4);
    dest.Write(bytes, 0, bytes.Length);
    dest.Flush();
  }

  static void Copy(Stream source, Stream dest) {
    try {
      while (true) Write(dest, Read(source, BitConverter.ToInt32(Read(source, 4), 0)));
    } catch { Environment.Exit(0); } // Either end closing invalidates the whole session.
  }

  static void Pump(PipeStream pipe) {
    new Thread(() => Copy(Console.OpenStandardInput(), pipe)) { IsBackground = true }.Start();
    Copy(pipe, Console.OpenStandardOutput());
  }
}
