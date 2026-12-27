# Bob for Browser on Windows

Bob registers the native host for **one browser at a time** when you confirm setup in Browser link. Use the standard Windows installation of Chrome, Edge or Firefox. The preview includes unpacked extension files. Each browser keeps control of extension installation and site permissions.

## Connect

1. Start Bob. Choose your browser in Browser link and confirm setup. Bob registers the local connection for your Windows account, selects the extension files in Explorer and asks the browser to open its extension manager.
2. Finish in the browser you chose. If its manager did not open, enter the address below in that browser.

| Browser | Address | Approval in this preview |
| --- | --- | --- |
| Chrome | `chrome://extensions/` | Turn on **Developer mode**, select **Load unpacked** and choose the **chromium** folder. [Chrome instructions](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world) |
| Edge | `edge://extensions/` | Turn on **Developer mode**, select **Load unpacked** and choose the **chromium** folder. [Edge instructions](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/native-messaging) |
| Firefox | `about:debugging#/runtime/this-firefox` | Select **Load Temporary Add-on** and choose **manifest.json** in the **firefox** folder. Repeat this step after restarting Firefox. [Firefox instructions and limits](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) |

3. Open **Bob for Browser**. Choose **Connect** if needed. Look for **Connected to Bob** before asking Bob to work on a page. The first request for a site asks you to choose access separately.

One profile can connect per browser at a time. After restarting Bob, reopen the extension and choose **Connect**. If your administrator blocks developer extensions, leave that setting in place.

## Disconnect and remove

To clear saved site choices, use **Revoke** or **Forget** in Bob for Browser. Firefox can retain extension storage across temporary installations. In Bob, remove the browser link to close the connection and unregister its local host. Use **Remove** on the extension card in the browser manager above to remove the extension itself. Repeat for each browser before uninstalling Bob.

## How the connection works

The browser starts `BobBrowserHost.exe` for a [Chrome](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging), [Edge](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/native-messaging) or [Firefox](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Native_messaging) native messaging port. Bob starts a separate copy for each enabled browser. They exchange length-prefixed UTF-8 JSON over standard input and output and one Windows named pipe. The relay opens no network socket and saves no page content. The desktop app handles permissions, activity records and any separate request to summarize excerpts online.

* Bob writes `browser-host/<browser>/com.skyplunge.bob.json` in its user data directory. The selected browser's per-user `NativeMessagingHosts\com.skyplunge.bob` default value points to it. Setup leaves browser policies and profiles alone.
* The allowed IDs are `jijickbbihkinhfaedbphfjhelpidnhi` for Chromium and `bob-browser@skyplunge.com` for Firefox. The relay checks the launching executable and extension argument, then Bob checks the browser and protocol version. An Edge process finding Chrome's registration still needs its own enabled Edge connection.
* The [pipe permissions](https://learn.microsoft.com/en-us/windows/win32/ipc/named-pipe-security-and-access-rights) deny network logons and allow only the current account. Each end checks the other process's Windows session and executable path. This assumes a trusted Windows account and local installation. Software able to alter Bob or an unpacked extension under that account can alter its behavior.
* Each frame is limited to 512 KiB. Only the current connection can answer an outstanding request. Losing the connection rejects outstanding requests and discards the session. A timeout never retries a click or edit.

## Build and check

From the repository root on x64 Windows, run `node browser-extension/build.js` and `node browser-host/build.js`. The second command uses the Windows .NET Framework C# compiler. Bob expects `browser-63` and `browser-host-63` beside each other under `dist` in development or `resources` when packaged. The build scripts do not install or register anything.

Run `node --test test/browser-host-63*.test.js` in the Bob checkout. The tests use an in-memory registry and a temporary native executable on Windows. They do not launch a browser, grant site access, or verify real browser startup and prompts.
