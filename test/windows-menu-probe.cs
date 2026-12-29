// For windows-menu.js: asks Windows for the right-click menu of some files, as File Explorer does, without showing it.
//   MenuProbe.exe list <file with the names>            what stands in it and under "Ask Bob", and how long that took
//   MenuProbe.exe do <words> <file with the names>      chooses that line under "Ask Bob"
//   MenuProbe.exe send <link> <file with the names>     drops them on a link, as "Send to" does
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

static class Probe {
  [ComImport, Guid("000214E6-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellFolder {
    void ParseDisplayName(IntPtr owner, IntPtr context, [MarshalAs(UnmanagedType.LPWStr)] string name, IntPtr eaten, out IntPtr pidl, IntPtr attributes);
    void EnumObjects(IntPtr owner, uint flags, out IntPtr list);
    void BindToObject(IntPtr pidl, IntPtr context, ref Guid iid, out IntPtr made);
    void BindToStorage(IntPtr pidl, IntPtr context, ref Guid iid, out IntPtr made);
    [PreserveSig] int CompareIDs(IntPtr param, IntPtr one, IntPtr other);
    void CreateViewObject(IntPtr owner, ref Guid iid, out IntPtr made);
    void GetAttributesOf(uint n, [MarshalAs(UnmanagedType.LPArray)] IntPtr[] items, ref uint attributes);
    void GetUIObjectOf(IntPtr owner, uint n, [MarshalAs(UnmanagedType.LPArray, SizeParamIndex = 1)] IntPtr[] items, ref Guid iid, IntPtr reserved, [MarshalAs(UnmanagedType.IUnknown)] out object made);
  }
  [ComImport, Guid("000214F4-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IContextMenu2 {
    [PreserveSig] int QueryContextMenu(IntPtr menu, uint at, uint first, uint last, uint flags);
    void InvokeCommand(ref Invoke info);
    [PreserveSig] int GetCommandString(IntPtr id, uint flags, IntPtr reserved, IntPtr name, uint size);
    [PreserveSig] int HandleMenuMsg(uint message, IntPtr w, IntPtr l);
  }
  [ComImport, Guid("00000122-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDropTarget {
    [PreserveSig] int DragEnter([MarshalAs(UnmanagedType.IUnknown)] object data, uint keys, long point, ref uint effect);
    [PreserveSig] int DragOver(uint keys, long point, ref uint effect);
    [PreserveSig] int DragLeave();
    [PreserveSig] int Drop([MarshalAs(UnmanagedType.IUnknown)] object data, uint keys, long point, ref uint effect);
  }
  [StructLayout(LayoutKind.Sequential)]
  struct Invoke {
    public int size, mask; public IntPtr owner, verb, parameters, directory; public int show, hotkey; public IntPtr icon;
  }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHParseDisplayName(string name, IntPtr context, out IntPtr pidl, uint wanted, out uint attributes);
  [DllImport("shell32.dll", PreserveSig = false)]
  static extern void SHBindToParent(IntPtr pidl, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out IShellFolder folder, out IntPtr child);
  [DllImport("user32.dll")] static extern IntPtr CreatePopupMenu();
  [DllImport("user32.dll")] static extern int GetMenuItemCount(IntPtr menu);
  [DllImport("user32.dll")] static extern IntPtr GetSubMenu(IntPtr menu, int at);
  [DllImport("user32.dll")] static extern uint GetMenuItemID(IntPtr menu, int at);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetMenuStringW(IntPtr menu, uint at, StringBuilder text, int size, uint how);

  static readonly Guid Folder = new Guid("000214E6-0000-0000-C000-000000000046"), Menu = new Guid("000214E4-0000-0000-C000-000000000046"), Data = new Guid("0000010e-0000-0000-C000-000000000046"), Target = new Guid("00000122-0000-0000-C000-000000000046");

  /// <summary>Something that the shell has for these files, which all lie in one folder.</summary>
  static object Ask(string[] files, Guid iid) {
    IShellFolder folder = null;
    var children = new IntPtr[files.Length];
    for (int i = 0; i < files.Length; i++) {
      IntPtr pidl; uint attributes; IShellFolder parent; var f = Folder;
      SHParseDisplayName(files[i], IntPtr.Zero, out pidl, 0, out attributes);
      SHBindToParent(pidl, ref f, out parent, out children[i]);
      if (folder == null) folder = parent;
    }
    object made;
    folder.GetUIObjectOf(IntPtr.Zero, (uint)children.Length, children, ref iid, IntPtr.Zero, out made);
    return made;
  }
  static string Text(IntPtr menu, int at) {
    var s = new StringBuilder(300);
    GetMenuStringW(menu, (uint)at, s, s.Capacity, 0x400); // by position
    return s.ToString().Replace("&", "").Split('\t')[0];
  }

  [STAThread]
  static int Main(string[] args) {
    Console.OutputEncoding = new UTF8Encoding(false);
    string[] files = File.ReadAllLines(args[args.Length - 1], Encoding.UTF8);
    if (args[0] == "send") {
      var target = (IDropTarget)Ask(new[] { args[1] }, Target);
      object data = Ask(files, Data);
      uint effect = 5; // copy or link
      Console.WriteLine("the link and the files are there");
      target.DragEnter(data, 1, 0, ref effect);
      effect = 5;
      Console.WriteLine("dropped " + target.Drop(data, 0, 0, ref effect).ToString("x"));
      Pump(3000);
      return 0;
    }
    var clock = Stopwatch.StartNew();
    var context = (IContextMenu2)Ask(files, Menu); // folders are only asked for the first kind of menu, which then says that it is the second as well
    IntPtr menu = CreatePopupMenu();
    context.QueryContextMenu(menu, 0, 1, 0x7FFF, 0);
    Console.WriteLine("ms " + clock.Elapsed.TotalMilliseconds.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture));
    for (int i = 0; i < GetMenuItemCount(menu); i++) {
      string name = Text(menu, i);
      if (name.Length > 0) Console.WriteLine("line " + name);
      IntPtr under = GetSubMenu(menu, i);
      if (args[0] == "do" && name == args[1] && under == IntPtr.Zero) { // the line itself, where nothing is under it
        var whole = new Invoke { size = Marshal.SizeOf(typeof(Invoke)), mask = 0x100, verb = (IntPtr)(GetMenuItemID(menu, i) - 1), show = 1 };
        context.InvokeCommand(ref whole);
        Console.WriteLine("done");
        Pump(3000);
        return 0;
      }
      if (name != "Ask Bob" || under == IntPtr.Zero) continue;
      clock.Restart();
      context.HandleMenuMsg(0x117, under, (IntPtr)i); // it is being opened
      Console.WriteLine("under ms " + clock.Elapsed.TotalMilliseconds.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture));
      for (int j = 0; j < GetMenuItemCount(under); j++) {
        string one = Text(under, j);
        if (one.Length == 0) continue;
        Console.WriteLine("under " + one);
        if (args[0] == "do" && one == args[1]) {
          var info = new Invoke { size = Marshal.SizeOf(typeof(Invoke)), mask = 0x100, verb = (IntPtr)(GetMenuItemID(under, j) - 1), show = 1 }; // 0x100: wait for it
          context.InvokeCommand(ref info);
          Console.WriteLine("done");
          Pump(3000);
          return 0;
        }
      }
    }
    return 0;
  }
  static void Pump(int ms) {
    for (var clock = Stopwatch.StartNew(); clock.ElapsedMilliseconds < ms; System.Threading.Thread.Sleep(10)) Application.DoEvents();
  }
}
