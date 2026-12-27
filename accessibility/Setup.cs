// Separate package with one embedded, pre-signed payload. No command paths,
// services, scheduled tasks, shell invocation, certificate import or registry.
using System;
using System.IO;
using System.Reflection;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Windows.Forms;

namespace BobAccess {
  internal static class Setup {
    [STAThread]
    private static int Main(string[] args) {
      try {
        var setup = Assembly.GetExecutingAssembly();
        Trust.Signed(setup.Location);
        Policy.Require(new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator));
        Policy.Require(args.Length == 0 || (args.Length == 1 && args[0] == "/remove"));
        bool remove = args.Length == 1;
        if (MessageBox.Show((remove ? "Remove" : "Install") + " Bob Accessibility in Program Files?",
            "Bob Accessibility", MessageBoxButtons.YesNo, MessageBoxIcon.Question,
            MessageBoxDefaultButton.Button2) != DialogResult.Yes) return 2;
        Trust.Protected(Trust.Root);
        if (remove) {
          Trust.Protected(Trust.Companion);
          // A trusted remover can also unlink a damaged or retired release.
          // The destination is fixed and protected, never supplied by a user.
          File.Delete(Trust.Companion);
          Directory.Delete(Trust.Folder, false);
        } else {
          // Refuse pre-existing directories. Uninstall before replacing a release.
          Policy.Require(!Directory.Exists(Trust.Folder) && !File.Exists(Trust.Folder));
          var acl = new DirectorySecurity();
          acl.SetSecurityDescriptorSddlForm("O:BAD:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;FRFX;;;BU)");
          Directory.CreateDirectory(Trust.Folder, acl);
          Trust.Protected(Trust.Folder);
          var stage = Path.Combine(Trust.Folder, "install.tmp.exe");
          bool created = false;
          try {
            using (var source = setup.GetManifestResourceStream("BobAccessibility.exe")) {
              Policy.Require(source != null);
              using (var file = new FileStream(stage, FileMode.CreateNew, FileAccess.Write, FileShare.None)) {
                created = true;
                source.CopyTo(file);
              }
            }
            Trust.Protected(stage);
            Trust.Signed(stage);
            File.Move(stage, Trust.Companion);
          } catch {
            if (created) File.Delete(stage);
            Directory.Delete(Trust.Folder, false);
            throw;
          }
        }
        MessageBox.Show(remove ? "Bob Accessibility was removed." : "Installed. Restart Bob to use the companion.", "Bob Accessibility");
        return 0;
      } catch {
        MessageBox.Show("Could not complete setup. Close Bob, check the signed package and its folder permissions, and remove the previous version before installing.", "Bob Accessibility");
        return 1;
      }
    }
  }
}
