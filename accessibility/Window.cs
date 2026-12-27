// Only two native common-dialog controls. Never inspect the desktop tree,
// selected text, edit values, application document, owner title or clipboard.
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Automation;

namespace BobAccess {
  internal sealed class Window : IDisposable {
    [StructLayout(LayoutKind.Sequential)]
    private struct Gui {
      internal int Size, Flags;
      internal IntPtr Active, Focus, Capture, Menu, Move, Caret;
      internal int Left, Top, Right, Bottom;
    }
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr window, uint which);
    [DllImport("user32.dll")] private static extern IntPtr GetAncestor(IntPtr window, uint which);
    [DllImport("user32.dll")] private static extern IntPtr GetDlgItem(IntPtr window, int id);
    [DllImport("user32.dll")] private static extern int GetDlgCtrlID(IntPtr control);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsWindowEnabled(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] private static extern bool GetGUIThreadInfo(uint thread, ref Gui info);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowLong(IntPtr h, int field);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr window, StringBuilder name, int max);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr window, StringBuilder name, int max);
    [DllImport("user32.dll")] private static extern IntPtr GetThreadDesktop(uint thread);
    [DllImport("user32.dll")] private static extern IntPtr GetProcessWindowStation();
    [DllImport("user32.dll")] private static extern IntPtr OpenInputDesktop(uint flags, bool inherit, uint rights);
    [DllImport("user32.dll")] private static extern bool CloseDesktop(IntPtr desktop);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern bool GetUserObjectInformation(IntPtr handle, int what, StringBuilder name, int size, out int needed);
    [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();
    [DllImport("dwmapi.dll")] private static extern int DwmGetWindowAttribute(IntPtr window, int field, out int data, int size);
    [DllImport("wtsapi32.dll", CharSet = CharSet.Unicode)]
    private static extern bool WTSQuerySessionInformation(IntPtr server, uint session, int field, out IntPtr data, out int size);
    [DllImport("wtsapi32.dll")] private static extern void WTSFreeMemory(IntPtr data);

    private readonly Policy scope;
    private readonly Peer app;
    private readonly IntPtr root, owner, query, next;
    private readonly string path, pin, digest;
    private readonly uint thread;
    private readonly Action connected;

    private static string Name(IntPtr hwnd, bool caption) {
      var text = new StringBuilder(128);
      int length = caption ? GetWindowText(hwnd, text, 128) : GetClassName(hwnd, text, 128);
      Policy.Require(length > 0 && length < 127);
      return text.ToString();
    }

    private static string ObjectName(IntPtr handle) {
      int needed;
      var text = new StringBuilder(128);
      Policy.Require(handle != IntPtr.Zero && GetUserObjectInformation(handle, 2, text, 256, out needed));
      return text.ToString();
    }

    private void Desktop() {
      IntPtr state;
      int bytes, session;
      Policy.Require(WTSQuerySessionInformation(IntPtr.Zero, app.Session, 8, out state, out bytes));
      try {
        Policy.Require(bytes == 4 && state != IntPtr.Zero);
        session = Marshal.ReadInt32(state);
      }
      finally { WTSFreeMemory(state); }
      var input = OpenInputDesktop(0, false, 1);
      Policy.Require(input != IntPtr.Zero);
      try {
        Policy.Require(Policy.Desktop(ObjectName(GetProcessWindowStation()), ObjectName(GetThreadDesktop(GetCurrentThreadId())),
          ObjectName(GetThreadDesktop(thread)), ObjectName(input), session));
      }
      finally { CloseDesktop(input); }
    }

    private uint ThreadOf(IntPtr window) {
      uint pid;
      uint tid = GetWindowThreadProcessId(window, out pid);
      Policy.Require(window != IntPtr.Zero && tid != 0 && pid == scope.Pid);
      return tid;
    }

    internal Window(Policy grant, Action live) {
      scope = grant;
      connected = live;
      app = new Peer(scope.Pid);
      Policy.Require(app.Elevated && !app.UIAccess && app.Created == grant.Created);
      root = grant.Window;
      thread = ThreadOf(root);
      Desktop();
      bool note = scope.Profile == "notepad";
      path = note ? Path.Combine(Environment.SystemDirectory, "notepad.exe") :
        Path.Combine(Trust.Root, @"Windows NT\Accessories\wordpad.exe");
      pin = note ? Identity.Notepad : Identity.Wordpad;
      Policy.Require(String.Equals(app.Path, path, StringComparison.OrdinalIgnoreCase) && pin.Length == 64);
      using (var image = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read))
        digest = Trust.Hash(image);
      owner = GetWindow(root, 4);
      CheckRoot();
      query = GetDlgItem(root, 1152);
      next = GetDlgItem(root, 1);
      Check();
    }

    private void CheckRoot() {
      int cloaked;
      Policy.Require(app.Alive && GetForegroundWindow() == root && ThreadOf(root) == thread &&
        GetAncestor(root, 2) == root && GetWindow(root, 4) == owner && ThreadOf(owner) == thread &&
        IsWindowVisible(root) && !IsIconic(root) && IsWindowEnabled(root) &&
        DwmGetWindowAttribute(root, 14, out cloaked, 4) == 0 && cloaked == 0 &&
        scope.Matches(app.Path, path, digest, pin, Name(root, true), Name(root, false), Name(owner, false)));
    }

    // Only native checks run on the watchdog thread. The main thread may be
    // blocked inside a UI Automation provider, including during revocation.
    internal void CheckNative() {
      Desktop();
      CheckRoot();
      int style = GetWindowLong(query, -16);
      Policy.Require(query != IntPtr.Zero && next != IntPtr.Zero && query != next &&
        query == GetDlgItem(root, 1152) && next == GetDlgItem(root, 1) &&
        GetAncestor(query, 1) == root && GetAncestor(next, 1) == root &&
        ThreadOf(query) == thread && ThreadOf(next) == thread &&
        Name(query, false) == "Edit" && Name(next, false) == "Button" &&
        IsWindowVisible(query) && IsWindowVisible(next) &&
        style != 0 && (style & 0x20) == 0);
    }

    internal void Check() {
      CheckNative();
      connected();
    }

    private IntPtr Focus() {
      var info = new Gui { Size = Marshal.SizeOf(typeof(Gui)) };
      Policy.Require(GetGUIThreadInfo(thread, ref info) && info.Active == root &&
        (info.Flags & ~1) == 0 && (info.Focus == query || info.Focus == next));
      return info.Focus;
    }

    // 'ignoreDefaultValue' is important. UIA's default for an unavailable
    // password property is false. Missing data is never consent.
    private AutomationElement Resolve(bool edit) {
      var h = edit ? query : next;
      var element = AutomationElement.FromHandle(h);
      object password = element.GetCurrentPropertyValue(AutomationElement.IsPasswordProperty, true);
      Policy.Require(password is bool && !(bool)password);
      var info = element.Current;
      Policy.Require(info.ControlType == (edit ? ControlType.Edit : ControlType.Button) &&
        !info.IsPassword && !info.IsOffscreen && info.ProcessId == scope.Pid &&
        (uint)info.NativeWindowHandle == (uint)h.ToInt64());
      Policy.Require(Policy.Control(edit, GetDlgCtrlID(h), Name(h, false), info.Name,
        (bool)password, info.IsOffscreen, info.ProcessId != scope.Pid, edit && (GetWindowLong(h, -16) & 0x20) != 0));
      return element;
    }

    internal string Execute(string op) {
      Check();
      var edit = Resolve(true);
      var button = Resolve(false);
      var focus = Focus();
      string focused = focus == query ? "query" : "next";
      string result;
      if (op == "read") {
        result = "READ " + focused + (edit.Current.IsEnabled ? " 1" : " 0") + (button.Current.IsEnabled ? " 1" : " 0");
      } else if (op == "focus") {
        result = "FOCUS " + focused;
      } else if (op == "press next") {
        var invoke = (InvokePattern)button.GetCurrentPattern(InvokePattern.Pattern);
        Policy.Require(button.Current.IsEnabled && IsWindowEnabled(next) && !button.Current.IsPassword && focus == Focus());
        Check();
        invoke.Invoke();
        result = "INVOKED";
      } else {
        Policy.Require(op.StartsWith("type query ", StringComparison.Ordinal));
        var value = (ValuePattern)edit.GetCurrentPattern(ValuePattern.Pattern);
        Policy.Require(!value.Current.IsReadOnly && edit.Current.IsEnabled && IsWindowEnabled(query) &&
          focus == query && Focus() == query && edit.Current.HasKeyboardFocus &&
          Object.Equals(edit.GetCurrentPropertyValue(AutomationElement.IsPasswordProperty, true), false));
        Check();
        value.SetValue(op.Substring("type query ".Length));
        result = "TYPED";
      }
      Check();
      return result;
    }

    public void Dispose() { app.Dispose(); }
  }
}
