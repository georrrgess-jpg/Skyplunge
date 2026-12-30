# Bob for Browser on Windows

Bob registers the native host for **one browser at a time**, after you have answered his one question in Browser link. Use the standard Windows installation of Chrome, Edge or Firefox. Other Chromium browsers, such as Brave, Vivaldi and Opera, are refused by the relay. Each browser keeps control of extension installation and site permissions, and Bob changes neither its policies nor its profile files.

## Connect

Say "connect to Chrome" or press **Connect** in Browser link. Bob says what will happen and waits for one of three answers:

* **Do it for me.** Bob opens the browser's own extensions page, turns on Developer mode, presses **Load unpacked** and enters his folder. He uses the same checked presses as in any other window, looks after each one whether it took, and skips what is done already. At the first step that he cannot confirm he presses nothing more, says why and shows you where to press.
* **Guide me.** You press, he watches. The list in Browser link ticks itself off, the address and then the folder are on the clipboard, and his light on the screen marks the place.
* **Not now.** Nothing is registered or changed.

By hand it is this:

| Browser | Address | What to press |
| --- | --- | --- |
| Chrome | `chrome://extensions/` | Turn on **Developer mode**, select **Load unpacked** and choose the **chromium** folder. [Chrome instructions](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world) |
| Edge | `edge://extensions/` | Turn on **Developer mode**, select **Load unpacked** and choose the **chromium** folder. [Edge instructions](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/native-messaging) |
| Firefox | `about:debugging#/runtime/this-firefox` | Select **Load Temporary Add-on** and choose **manifest.json** in the **firefox** folder. Repeat this step after restarting Firefox. [Firefox instructions and limits](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) |

The folder is `browser-extension` in Bob's user data directory, beside his settings. It is a copy of the files that Bob is installed with. Bob compares the two byte by byte when he starts and renews the copy after an update, so the place that a browser has remembered never moves. The browser runs the old version until its card is reloaded. Bob says so once, and "reload the browser link" does it.

One profile can connect per browser at a time: the second one waits until the first is closed, since Bob keeps one conversation with each browser and could not tell the tabs of two profiles apart. If a policy blocks extensions, Developer mode or native messaging, Bob names it and stops. Leave that setting in place.

"Why isn't the browser link working?" goes through the browser, its policies, the registration, the files, the version and the connection in that order, and ends with one thing to do.

## Disconnect and remove

To clear saved site choices, use **Revoke** or **Forget** in Bob for Browser. Firefox can retain extension storage across temporary installations. In Bob, **Remove link** closes the connection, takes the registration out of Windows and, with the last browser that uses it, deletes Bob's copy of the extension. Bob then shows you **Remove** on the extension card: only you can remove the extension itself. Repeat for each browser before uninstalling Bob.

## How the connection works

The browser starts `BobBrowserHost.exe` for a [Chrome](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging), [Edge](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/native-messaging) or [Firefox](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Native_messaging) native messaging port. Bob starts a separate copy for each enabled browser. They exchange length-prefixed UTF-8 JSON over standard input and output and one Windows named pipe. The relay opens no network socket and saves no page content. The desktop app handles permissions, activity records and any separate request to summarize excerpts online.

* Bob writes `browser-host/<browser>/com.skyplunge.bob.json` in its user data directory. The selected browser's per-user `NativeMessagingHosts\com.skyplunge.bob` default value points to it. At startup Bob puts the path in his own two files right when an update has moved his program. He writes nothing to the registry then: a value that has gone missing is only put back when you press **Put it back**, and one that belongs to another copy of Bob is left alone. Policies are read with `reg.exe query` and never written.
* The allowed IDs are `jijickbbihkinhfaedbphfjhelpidnhi` for Chromium and `bob-browser@skyplunge.com` for Firefox. The relay checks the launching executable and extension argument, then Bob checks the browser and protocol version. The extension may add its own version to its first message, so that Bob knows when the browser still runs an old one. An Edge process finding Chrome's registration still needs its own enabled Edge connection.
* The [pipe permissions](https://learn.microsoft.com/en-us/windows/win32/ipc/named-pipe-security-and-access-rights) deny network logons and allow only the current account. Each end checks the other process's Windows session and executable path. This assumes a trusted Windows account and local installation. Software able to alter Bob or an unpacked extension under that account can alter its behavior.
* If Bob isn't running, the relay ends. There is one exception: when somebody has just chosen **Send to Bob** in the browser's menu, the extension says so in its first message with `"wake": true`, and the relay starts the `Bob.exe` of its own installation, quietly, and waits up to 45 seconds for him.
* Each frame is limited to 512 KiB. Only the current connection can answer an outstanding request. Losing the connection rejects outstanding requests and discards the session. A timeout never retries a click or edit.

## Build and check

From the repository root on x64 Windows, run `node browser-extension/build.js` and `node browser-host/build.js`. The second command uses the Windows .NET Framework C# compiler. Bob expects `browser-63` and `browser-host-63` beside each other under `dist` in development or `resources` when packaged. The build scripts do not install or register anything.

Run `node --test test/browser-host-63*.test.js` in the Bob checkout. The tests use an in-memory registry and a temporary native executable on Windows. `test/browser-setup-70.test.js` and `test/browser-setup-voice-70.test.js` go through the setup with a pretend browser. None of them launches a browser, grants site access, or verifies real browser startup, extension pages and prompts.
