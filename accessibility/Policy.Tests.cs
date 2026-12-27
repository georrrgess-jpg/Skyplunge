// A console test executable with no reference to the UI, IPC or installer code.
using System;
using System.IO;
using System.Text;

namespace BobAccess {
  internal static class PolicyTests {
    private const string Bind = "BOB1 42 9 1234 notepad 600001";
    private static int count;
    private static void Assert(bool ok) { if (!ok) throw new Exception("unexpected result " + count); count++; }
    private static void Reject(Action test) {
      try { test(); } catch (InvalidOperationException) { count++; return; }
      catch (InvalidDataException) { count++; return; }
      throw new Exception("accepted invalid case " + count);
    }
    private static string Read(string s) {
      using (var m = new MemoryStream(Encoding.UTF8.GetBytes(s))) return Policy.Read(m);
    }
    private static void Main() {
      var scope = new Policy(Bind, 1);
      Assert(scope.Window.ToInt64() == 42 && scope.Created == 1234 && scope.Pid == 9);
      Assert(scope.Command("1 read", 1) == "read");
      Assert(scope.Command("2 focus", 2) == "focus");
      Assert(scope.Command("3 press next", 3) == "press next");
      Assert(scope.Command("4 type query blue 42", 600000) == "type query blue 42");
      Reject(() => scope.Command("5 read", 600001));
      Reject(() => new Policy(Bind, 0));
      Reject(() => new Policy(Bind, 600001));
      foreach (string s in new [] { "0", "BOB1 0 1 1 notepad 11", Bind + " ", Bind + "\n", Bind.Replace("notepad", "consent"), Bind.Replace("42","-42") })
        Reject(() => new Policy(s, 1));
      foreach (string s in new [] { "", "2 read", "1 READ", "1 press delete", "1 press next now", "1 type password x",
          "1 type query a\n", "1 type query abc&&shutdown", "1 type query x\t", "1 type query " + new string('a', 81),
          "1 type query password is blue", "1 type query Secret", "1 type query 123456", "1 type query log in",
          "1 type query 1234", "1 type query 1-2-3-4", "1 type query verification code", "1 type query one-time password",
          "1 click 0 0", "1 focus other", "1 exec", "1 read 13", "1 save", "1 key enter", "1 " + Bind })
        Reject(() => new Policy(Bind, 1).Command(s, 1));
      var used = new Policy(Bind, 1);
      used.Command("1 read", 1);
      Reject(() => used.Command("1 read", 1));
      Assert(Read("1 read\n") == "1 read");
      foreach (string s in new [] { "\n", "no end", "\0\n", "x\r\n", "\u202E\n", new string('a', 160) + "\n" })
        Reject(() => Read(s));
      var digest = new string('A', 64);
      Assert(Policy.Desktop("WinSta0", "Default", "Default", "Default", 0));
      Assert(!Policy.Desktop("Service", "Default", "Default", "Default", 0));
      Assert(!Policy.Desktop("WinSta0", "Winlogon", "Default", "Default", 0));
      Assert(!Policy.Desktop("WinSta0", "Default", "Secure", "Default", 0));
      Assert(!Policy.Desktop("WinSta0", "Default", "Default", "Winlogon", 0));
      Assert(!Policy.Desktop("WinSta0", "Default", "Default", null, 0));
      Assert(!Policy.Desktop("WinSta0", "Default", "Default", "Default", 4));
      Assert(Policy.Host(1, 1, true, false, false, digest, digest, digest, digest));
      Assert(!Policy.Host(1, 2, true, false, false, digest, digest, digest, digest));
      Assert(!Policy.Host(1, 1, false, false, false, digest, digest, digest, digest));
      Assert(!Policy.Host(1, 1, true, true, false, digest, digest, digest, digest));
      Assert(!Policy.Host(1, 1, true, false, true, digest, digest, digest, digest));
      Assert(!Policy.Host(1, 1, true, false, false, "", "", digest, digest));
      Assert(!Policy.Host(1, 1, true, false, false, "other", digest, digest, digest));
      Assert(!Policy.Host(1, 1, true, false, false, digest, digest, "other", digest));
      Assert(scope.Matches("n", "n", digest, digest, "Find", "#32770", "Notepad"));
      Assert(!scope.Matches("n", "n", "", "", "Find", "#32770", "Notepad"));
      Assert(!scope.Matches("n", "n", "altered", digest, "Find", "#32770", "Notepad"));
      Assert(!scope.Matches("n", "n", digest, digest, "Find", "#32770", "Other"));
      foreach (var s in new [] { "Sign in", "Windows Security", "Users", "Policy", "Password", "UAC", "Find ", "Accounts", "Find\u202E" }) {
        Assert(!scope.Matches("n", "n", digest, digest, s, "#32770", "Notepad"));
        Assert(!scope.Matches(s, "n", digest, digest, "Find", "#32770", "Notepad"));
      }
      Assert(Policy.Control(true, 1152, "Edit", "Find what:", false, false, false, false));
      Assert(Policy.Control(false, 1, "Button", "Find Next", false, false, false, false));
      foreach (bool? password in new bool?[] { null, true })
        Assert(!Policy.Control(true, 1152, "Edit", "Find what:", password, false, false, false));
      Assert(!Policy.Control(true, 1152, "Edit", "Find what:", false, false, false, true));
      Assert(!Policy.Control(true, 1152, "Edit", "Find what:", false, true, false, false));
      Assert(!Policy.Control(true, 1152, "Edit", "Find what:", false, false, true, false));
      Assert(!Policy.Control(true, 0, "Edit", "Find what:", false, false, false, false));
      Assert(!Policy.Control(false, 1, "Button", "Install", false, false, false, false));
      Console.WriteLine("{0} offline policy checks passed.", count);
    }
  }
}
