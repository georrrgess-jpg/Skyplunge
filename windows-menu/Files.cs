// Takes the files that somebody has chosen in File Explorer and hands them to Bob: from "Ask Bob" in the right-click menu,
// from "Send to", and from the share window. Windows starts it when one of these is used and never before, so the menu
// itself loads nothing of Bob's. It opens no file and looks at none. It writes their names into Bob's own folder, where he
// finds them, starts him quietly if he isn't there, and ends.
//
// There is no limit to how many files there are: Windows hands them over in memory, not in a command line.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;
using System.Threading;
using Microsoft.Win32;

[assembly: AssemblyTitle("Ask Bob")]
[assembly: AssemblyCompany("Skyplunge")]
[assembly: AssemblyDescription("Hands chosen files to Bob")]
[assembly: AssemblyProduct("Bob")]

[ComImport, Guid("00000001-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IClassFactory {
  [PreserveSig] int CreateInstance(IntPtr outer, ref Guid iid, out IntPtr made);
  [PreserveSig] int LockServer(bool on);
}
// How Windows calls a line of the menu that names a class instead of a command: which one it was, the files, and "go".
[ComImport, Guid("7F9185B0-CB92-43C5-80A9-92277A4F7B54"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IExecuteCommand {
  [PreserveSig] int SetKeyState(uint keys);
  [PreserveSig] int SetParameters([MarshalAs(UnmanagedType.LPWStr)] string parameters);
  [PreserveSig] int SetPosition(long point);
  [PreserveSig] int SetShowWindow(int show);
  [PreserveSig] int SetNoShowUI(bool quiet);
  [PreserveSig] int SetDirectory([MarshalAs(UnmanagedType.LPWStr)] string directory);
  [PreserveSig] int Execute();
}
[ComImport, Guid("85075ACF-231F-40EA-9610-D26B7B58F638"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IInitializeCommand {
  [PreserveSig] int Initialize([MarshalAs(UnmanagedType.LPWStr)] string command, IntPtr bag);
}
[ComImport, Guid("1C9CD5BB-98E9-4491-A60F-31AACC72B83C"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IObjectWithSelection {
  [PreserveSig] int SetSelection(IShellItemArray items);
  [PreserveSig] int GetSelection(ref Guid iid, out IntPtr items);
}
[ComImport, Guid("B63EA76D-1F85-456F-A19C-48159EFA858B"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IShellItemArray {
  void BindToHandler(IntPtr context, ref Guid handler, ref Guid iid, out IntPtr made);
  void GetPropertyStore(int flags, ref Guid iid, out IntPtr store);
  void GetPropertyDescriptionList(IntPtr key, ref Guid iid, out IntPtr list);
  void GetAttributes(int flags, uint mask, out uint attributes);
  void GetCount(out uint count);
  void GetItemAt(uint index, out IShellItem item);
  void EnumItems(out IntPtr list);
}
[ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IShellItem {
  void BindToHandler(IntPtr context, ref Guid handler, ref Guid iid, out IntPtr made);
  void GetParent(out IShellItem parent);
  void GetDisplayName(uint form, out IntPtr name);
  void GetAttributes(uint mask, out uint attributes);
  void Compare(IShellItem other, uint hint, out int order);
}
// "Send to" and files dropped on Bob's sign come this way.
[ComImport, Guid("00000122-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDropTarget {
  [PreserveSig] int DragEnter(IDataObject data, uint keys, long point, ref uint effect);
  [PreserveSig] int DragOver(uint keys, long point, ref uint effect);
  [PreserveSig] int DragLeave();
  [PreserveSig] int Drop(IDataObject data, uint keys, long point, ref uint effect);
}

[ComVisible(true), ClassInterface(ClassInterfaceType.None)]
sealed class Chosen : IExecuteCommand, IInitializeCommand, IObjectWithSelection, IDropTarget {
  const int OK = 0, FAILED = unchecked((int)0x80004005);
  const uint FileSystemPath = 0x80058000, Copy = 1;
  string deed = "else";
  IShellItemArray items;

  public int SetKeyState(uint keys) { return OK; }
  public int SetParameters(string parameters) { return OK; }
  public int SetPosition(long point) { return OK; }
  public int SetShowWindow(int show) { return OK; }
  public int SetNoShowUI(bool quiet) { return OK; }
  public int SetDirectory(string directory) { return OK; }
  // The lines are kept in order by a number before their name: "2smaller".
  public int Initialize(string command, IntPtr bag) {
    if (!String.IsNullOrEmpty(command)) deed = command.TrimStart("0123456789".ToCharArray());
    return OK;
  }
  public int SetSelection(IShellItemArray chosen) { items = chosen; return OK; }
  public int GetSelection(ref Guid iid, out IntPtr made) {
    made = IntPtr.Zero;
    if (items == null) return FAILED;
    IntPtr unknown = Marshal.GetIUnknownForObject(items);
    try { return Marshal.QueryInterface(unknown, ref iid, out made); } finally { Marshal.Release(unknown); }
  }

  public int Execute() {
    try {
      var files = new List<string>();
      if (items != null) {
        uint n;
        items.GetCount(out n);
        for (uint i = 0; i < n; i++) {
          IShellItem item;
          items.GetItemAt(i, out item);
          IntPtr name;
          try { item.GetDisplayName(FileSystemPath, out name); } catch (Exception) { continue; } // it has no place on a disk, such as "This PC"
          files.Add(Marshal.PtrToStringUni(name));
          Marshal.FreeCoTaskMem(name);
          Marshal.ReleaseComObject(item);
        }
      }
      Files.Hand(deed, files, "menu");
      return OK;
    } catch (Exception e) {
      return Marshal.GetHRForException(e);
    } finally { Files.Over(); }
  }

  public int DragEnter(IDataObject data, uint keys, long point, ref uint effect) { effect &= Copy; return OK; }
  public int DragOver(uint keys, long point, ref uint effect) { effect &= Copy; return OK; }
  public int DragLeave() { Files.Over(); return OK; }
  public int Drop(IDataObject data, uint keys, long point, ref uint effect) {
    try {
      Files.Hand("else", Dropped(data), "send");
      effect &= Copy;
      return OK;
    } catch (Exception e) {
      effect = 0;
      return Marshal.GetHRForException(e);
    } finally { Files.Over(); }
  }

  [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
  static extern uint DragQueryFileW(IntPtr drop, uint index, StringBuilder name, uint size);
  [DllImport("ole32.dll")]
  static extern void ReleaseStgMedium(ref STGMEDIUM medium);

  static List<string> Dropped(IDataObject data) {
    var form = new FORMATETC { cfFormat = 15, dwAspect = DVASPECT.DVASPECT_CONTENT, lindex = -1, tymed = TYMED.TYMED_HGLOBAL }; // CF_HDROP
    STGMEDIUM medium;
    data.GetData(ref form, out medium);
    try {
      var files = new List<string>();
      uint n = DragQueryFileW(medium.unionmember, 0xFFFFFFFF, null, 0);
      for (uint i = 0; i < n; i++) {
        uint length = DragQueryFileW(medium.unionmember, i, null, 0) + 1;
        var name = new StringBuilder((int)length);
        DragQueryFileW(medium.unionmember, i, name, length);
        files.Add(name.ToString());
      }
      return files;
    } finally { ReleaseStgMedium(ref medium); }
  }
}

[ComVisible(true), ClassInterface(ClassInterfaceType.None)]
sealed class Factory : IClassFactory {
  public int CreateInstance(IntPtr outer, ref Guid iid, out IntPtr made) {
    made = IntPtr.Zero;
    if (outer != IntPtr.Zero) return unchecked((int)0x80040110); // CLASS_E_NOAGGREGATION
    IntPtr unknown = Marshal.GetIUnknownForObject(new Chosen());
    try { return Marshal.QueryInterface(unknown, ref iid, out made); } finally { Marshal.Release(unknown); }
  }
  public int LockServer(bool on) { return 0; }
}

static class Files {
  internal const string Class = "F1BCC1D1-75F2-482C-AD6D-84B3B43F29DD";
  const string Mine = @"Software\Skyplunge\Bob";
  const int WaitMs = 700, LifeMs = 60000;
  static readonly ManualResetEvent over = new ManualResetEvent(false);

  internal static void Over() { over.Set(); }

  [DllImport("ole32.dll")]
  static extern int CoRegisterClassObject(ref Guid clsid, [MarshalAs(UnmanagedType.IUnknown)] object factory, uint context, uint flags, out uint cookie);
  [DllImport("ole32.dll")]
  static extern int CoRevokeClassObject(uint cookie);
  [DllImport("user32.dll")]
  static extern bool AllowSetForegroundWindow(int pid);

  static string Said(string name) {
    using (var key = Registry.CurrentUser.OpenSubKey(Mine)) return key == null ? null : key.GetValue(name) as string;
  }

  /// <summary>Writes the names down where Bob finds them, whole or not at all.</summary>
  internal static void Hand(string deed, List<string> files, string from, string words = "") {
    if (files.Count == 0 && words.Length == 0) return;
    string inbox = Said("Inbox");
    if (String.IsNullOrEmpty(inbox)) return; // Bob has been removed, or the line was turned off
    Directory.CreateDirectory(inbox);
    var text = new StringBuilder("{\"do\":").Append(Quote(deed)).Append(",\"from\":").Append(Quote(from)).Append(",\"files\":[");
    for (int i = 0; i < files.Count; i++) text.Append(i == 0 ? "" : ",").Append(Quote(files[i]));
    text.Append("],\"text\":").Append(Quote(words.Length > 50000 ? words.Substring(0, 50000) : words)).Append("}");
    string name = DateTime.UtcNow.Ticks + "-" + Process.GetCurrentProcess().Id;
    string whole = Path.Combine(inbox, name + ".json"), part = Path.Combine(inbox, name + ".part");
    File.WriteAllText(part, text.ToString(), new UTF8Encoding(false));
    File.Move(part, whole);
    try { AllowSetForegroundWindow(-1); } catch (Exception) { } // so that his line can take the keyboard for "Something else"
    for (int waited = 0; waited < WaitMs; waited += 25) {
      if (!File.Exists(whole)) return; // he has taken it
      Thread.Sleep(25);
    }
    string program = Said("Program");
    if (String.IsNullOrEmpty(program) || !File.Exists(program)) return;
    var start = new ProcessStartInfo(program, "--from-windows") { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(program) };
    using (Process.Start(start)) { }
  }

  static string Quote(string s) {
    var o = new StringBuilder("\"");
    foreach (char c in s) {
      if (c == '"' || c == '\\') o.Append('\\').Append(c);
      else if (c < ' ' || c == 0x7f || Char.IsSurrogate(c)) o.Append("\\u").Append(((int)c).ToString("x4"));
      else o.Append(c);
    }
    return o.Append('"').ToString();
  }

  [MTAThread]
  static int Main(string[] args) {
    try {
      bool serves = args.Length > 0 && args[0].TrimStart('-', '/').Equals("Embedding", StringComparison.OrdinalIgnoreCase);
      if (!serves) {
        // The short way, without COM: BobFiles.exe [--do smaller] file file…
        var files = new List<string>();
        string deed = "else";
        for (int i = 0; i < args.Length; i++) {
          if (args[i] == "--do" && i + 1 < args.Length) deed = args[++i];
          else files.Add(Path.GetFullPath(args[i]));
        }
        Hand(deed, files, "send");
        return 0;
      }
      var id = new Guid(Class);
      uint cookie;
      // CLSCTX_LOCAL_SERVER, REGCLS_SINGLEUSE: one order for each start
      int hr = CoRegisterClassObject(ref id, new Factory(), 4, 0, out cookie);
      if (hr != 0) return hr;
      over.WaitOne(LifeMs);
      Thread.Sleep(50); // the answer to Windows goes out first
      CoRevokeClassObject(cookie);
      return 0;
    } catch (Exception) {
      return 1; // nothing was handed over, and nothing was changed
    }
  }
}
