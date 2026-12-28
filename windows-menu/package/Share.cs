// "Bob" in the share window of Windows. The window starts this when he is chosen, gives it files, words or a link, and this
// hands them to Bob in the same way as the right-click menu does (../Files.cs). It keeps nothing and shows no window.
using System;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;
using Windows.ApplicationModel;
using Windows.ApplicationModel.Activation;
using Windows.ApplicationModel.DataTransfer;
using Windows.Storage;

static class Share {
  static async Task Take(ShareTargetActivatedEventArgs args) {
    var share = args.ShareOperation;
    share.ReportStarted();
    try {
      var files = new List<string>();
      string text = "";
      if (share.Data.Contains(StandardDataFormats.StorageItems)) {
        foreach (IStorageItem item in await share.Data.GetStorageItemsAsync()) if (!String.IsNullOrEmpty(item.Path)) files.Add(item.Path);
      } else if (share.Data.Contains(StandardDataFormats.WebLink)) text = (await share.Data.GetWebLinkAsync()).ToString();
      else if (share.Data.Contains(StandardDataFormats.Text)) text = await share.Data.GetTextAsync();
      share.ReportDataRetrieved();
      Files.Hand("else", files, "share", text);
      share.ReportCompleted();
    } catch (Exception) {
      share.ReportError("Bob couldn’t take that.");
    }
  }

  [STAThread]
  static int Main() {
    try {
      var args = AppInstance.GetActivatedEventArgs() as ShareTargetActivatedEventArgs;
      if (args == null) return 0;
      Task.Run(() => Take(args)).Wait(30000);
      return 0;
    } catch (Exception) {
      return 1;
    }
  }
}
