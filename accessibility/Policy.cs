// The wire grammar and the entire set of approved surfaces. No desktop calls here.
using System;
using System.Globalization;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;

namespace BobAccess {
  internal sealed class Policy {
    internal const ulong MaxTime = 600000;
    internal readonly uint Pid;
    internal readonly IntPtr Window;
    internal readonly long Created;
    internal readonly ulong Expires;
    internal readonly string Profile;
    private int next = 1;

    internal static void Require(bool condition) {
      if (!condition) throw new InvalidOperationException();
    }

    // One binding per process. Both sides use GetTickCount64 (including sleep).
    internal Policy(string line, ulong now) {
      Require(Regex.IsMatch(line, @"\ABOB1 [1-9][0-9]{0,9} [1-9][0-9]{0,9} [1-9][0-9]{0,18} (notepad|wordpad) [1-9][0-9]{0,18}\z"));
      var fields = line.Split(' ');
      Window = new IntPtr((long)UInt32.Parse(fields[1], CultureInfo.InvariantCulture));
      Pid = UInt32.Parse(fields[2], CultureInfo.InvariantCulture);
      Created = Int64.Parse(fields[3], CultureInfo.InvariantCulture);
      Profile = fields[4];
      Expires = UInt64.Parse(fields[5], CultureInfo.InvariantCulture);
      Require(Expires > now && Expires - now <= MaxTime);
    }

    internal void Check(ulong now) {
      Require(Expires > now && Expires - now <= MaxTime);
    }

    internal string Command(string line, ulong now) {
      Check(now);
      Require(next <= 256);
      var prefix = next++.ToString(CultureInfo.InvariantCulture) + " ";
      Require(line.StartsWith(prefix, StringComparison.Ordinal));
      string op = line.Substring(prefix.Length);
      Require(op == "read" || op == "focus" || op == "press next" ||
        Regex.IsMatch(op, @"\Atype query [A-Za-z0-9][A-Za-z0-9 ,.'?-]{0,79}\z"));
      // No credential-like queries even in the reviewed Find field. This
      // additional precaution is separate from the password-control veto.
      if (op.StartsWith("type query ", StringComparison.Ordinal)) {
        Require(!Regex.IsMatch(op, @"\b(pass[ -]?(word|key|code|phrase)|credential|secret|security|pin|otp|token|account|sign[ -]?in|log[ -]?in|api[ -]?key|verification|verify|authenticat\w*|2fa|mfa|one[ -]?time|recovery|code|unlock|challenge)s?\b|[0-9](?:[ .-]?[0-9]){3}|[A-Za-z0-9]{24}",
          RegexOptions.IgnoreCase | RegexOptions.CultureInvariant));
      }
      return op;
    }

    internal static bool Desktop(string station, string current, string target, string input, int state) {
      return station == "WinSta0" && current == "Default" && target == "Default" && input == "Default" && state == 0;
    }

    internal static bool Host(uint expected, uint owner, bool alive, bool elevated, bool accessibility,
                              string exe, string pinnedExe, string package, string pinnedPackage) {
      return expected != 0 && owner == expected && alive && !elevated && !accessibility &&
        Regex.IsMatch(pinnedExe, @"\A[A-F0-9]{64}\z") && exe == pinnedExe &&
        Regex.IsMatch(pinnedPackage, @"\A[A-F0-9]{64}\z") && package == pinnedPackage;
    }

    internal static string Read(Stream stream) {
      var line = new StringBuilder();
      while (line.Length < 160) {
        int b = stream.ReadByte();
        if (b == 10 && line.Length > 0) return line.ToString();
        Require(b >= 32 && b <= 126);
        line.Append((char)b);
      }
      throw new InvalidDataException();
    }

    // A positive, closed catalog excludes sign-in, accounts, security, policy,
    // UAC (even on the normal desktop), installers and arbitrary text editors.
    // An image's digest identifies the reviewed vendor build, including for
    // Windows components whose Authenticode signature is in a system catalog.
    internal bool Matches(string path, string expectedPath, string digest, string pinned,
                          string title, string windowClass, string ownerClass) {
      return title == "Find" && windowClass == "#32770" &&
        ownerClass == (Profile == "notepad" ? "Notepad" : "WordPadClass") &&
        String.Equals(path, expectedPath, StringComparison.OrdinalIgnoreCase) &&
        Regex.IsMatch(pinned, @"\A[A-F0-9]{64}\z") && digest == pinned;
    }

    internal static bool Control(bool query, int id, string nativeClass, string label,
                                 bool? password, bool hidden, bool foreign, bool passwordStyle) {
      if (password != false || hidden || foreign || passwordStyle) return false;
      return query ? id == 1152 && nativeClass == "Edit" && (label == "Find what:" || label == "Find what")
                   : id == 1 && nativeClass == "Button" && label == "Find Next";
    }
  }
}
