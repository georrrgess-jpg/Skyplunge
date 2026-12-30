# Bob for Browser

An [MIT-licensed](LICENSE) Manifest V3 extension for Chrome, Edge and Firefox on Windows. It lets Bob on this PC read and work in an existing signed-in tab, including a tab in the background. Click the blue border or **Stop Bob** to cancel work in that tab.

Version 9.0.0 tells buttons of the same name apart by the row or heading they stand in, opens the menus and lists that wait for a mouse button, fills in drop-downs, dates and rich editors, waits until a page has done its part, and says whether something is on, open or already filled in. What is written in a box is still never read. Something that a person has written there is only replaced after a yes to that very step.

Version 8.2.0 knew more tax, credit, bank and health sites and more words for signing in, left pages alone that show a card box of Square, Braintree, Authorize.Net or Plaid, and told Firefox what leaves the browser. Reload the extension after updating Bob. The version is set in build.js and is independent of Bob’s own.

## Build the unpacked extension

Use Node.js 22.2 or later. The toolbar pictures are made from Bob’s own **icon.png**, which is looked for beside build.js and in **../assets**. In a folder containing this README and the source files, run

~~~sh
node build.js
~~~

The script uses only Node’s built-in modules. It writes two complete unpacked extensions under the current working directory, in **dist/browser-63/chromium** and **dist/browser-63/firefox**. No installation, network access, account, signing key or local Bob source tree is needed to build them.

## Connect to Bob

1. Start the Windows version of Bob with Browser link support. In Browser link, select the browser and approve setup of the local native messaging host.
2. In [Chrome](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked) or [Edge](https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading), open the extensions manager, enable **Developer mode**, select **Load unpacked** and choose the **chromium** folder. Keep this folder in place while you use the extension.
3. For [Firefox testing](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/), open **about:debugging#/runtime/this-firefox**, select **Load Temporary Add-on** and open **firefox/manifest.json**. Firefox removes a temporary extension on restart. This build is unsigned.
4. Open the **Bob for Browser** toolbar popup. Bob is awake when he is connected. When he sleeps, start Bob on this PC and choose **Try again**.
5. Ask Bob to read the page in front. The first request opens an extension page with the exact site. Review the origin carefully. On an allow choice, the browser may ask for its own permission. The page you came from then returns to the front and Bob goes on.

Only use builds and a local host you trust. The extension cannot run browser jobs by itself. It requires the matching Windows host and Bob’s approval interface.

## Site access and removal

| Choice | Effect |
| --- | --- |
| **Only this time** | One task in this tab, including page changes on the same origin. Bob asks before every press and every field. Access expires after five idle minutes, a stop, tab closure, departure from that site or host disconnection. |
| **Always here** | Future tasks on this exact HTTPS origin may read, scroll, follow links, press harmless controls and fill in ordinary fields without a question. Other subdomains need their own decisions. |
| **Never** | Skip the site and omit its tabs from Bob’s tab list. This also wins over All sites. |
| **Not now** | Close this request without granting access. |

**All sites** gives every HTTPS site the treatment of Always here. Only a press on the switch in the popup, followed by the browser’s own permission question for all sites, turns it on. The icon says **ALL** while it is on. Turning it off returns that permission to the browser and stops the work that depended on it. Chromium can take permissions for single sites back at the same moment. Those sites are then listed as waiting, and need one press to go on.

**Add a site** accepts a name or a link, shows how it was understood, and offers Always here or Never. An address without www also covers the one with it, and the other way round. Plain HTTP, other ports, numeric and local addresses cannot be added.

These rules hold for every choice:

- Bob asks in his own window before a step that sends, buys, publishes, deletes, signs in, agrees to something or switches something. The extension marks submit buttons and switches itself, and refuses them without that approval.
- Banking, payment, health, password-manager, government-ID and sign-in sites stay out, also under All sites. A person can let one of them in by name, with its own words of warning. Bob then asks before every step on its private pages.
- Password, card and code fields are never read or filled. A page that shows one is left alone.
- Private windows are out of reach.

Sites that were set to Always here before version 7 keep asking about every step until the new rule has been confirmed in the popup.

The popup and its full page list the sites with their choice. Each can be changed, removed and brought back with **Undo**. If removal fails, access stays blocked in the current session. Retry removal and check the browser’s extension permissions. To disconnect completely, revoke access, remove the extension in the browser and remove the browser link in Bob.

## What crosses the boundary

- The extension communicates with the local native messaging host **com.skyplunge.bob**. No analytics, network client, remote scripts, external messaging endpoint or page-accessible extension files are included. Following a link or editing a form can cause the website itself to send requests.
- The **tabs** permission lets the extension check tab metadata locally, including the address and title for safety checks. When Bob asks for a list, eligible tabs are identified by tab number, HTTPS origin, active status and access choice. The list omits titles, paths, query strings and fragments. When Bob looks for a tab by name, the extension compares the words itself. A title is returned only for sites with access. For a tab he may not touch, he hears that another one fits, and not which. The site choices list contains origins and decisions.
- The **scripting** permission and [optional host permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions) allow work in the top frame only after a site decision and a browser permission check. No content scripts run automatically. The extension uses the browser’s isolated script world. Private windows, local addresses, alternate ports and non-HTTPS pages are always blocked, and recognized banking, payment, medical, password-manager, government-ID and sign-in pages unless that site was added by hand. The sensitive-page checks use host, address, title, headings, document text and form signals. On a long page a single word in the text is not enough, so that a newspaper that reports about a bank can be read. They can miss unusual sites and can block harmless pages. Do not grant access to confidential sites.
- A read returns a title, visible page text, numbered controls and tables to Bob. Field contents, password boxes and embedded frames are excluded. Of a box only its kind (a date, a number), the form it asks for and whether something stands in it are told. Names and text from a site are untrusted data. Nothing on the page can ask the extension to grant access or start a command. Signed-in pages can still contain personal information in ordinary text. Bob’s own settings and confirmations govern any later use, such as optional online summarization.
- The **contextMenus** permission puts **Send to Bob** into the right-click menu of selected words, and **Send link to Bob** into that of links. The browser hands over what was clicked; no page is opened, read or changed for it. Bob opens his line about it and does nothing by himself. If he isn’t running, the native host starts the Bob it was installed with, and only for this. The line goes with “Ask Bob in the right-click menu” in his settings, and it is not there in private windows.
- When you ask Bob to mark the sentences that matter, he gets the article’s text and the page’s address, for “copy the marks”. The marks use the browser’s own highlight function and lie on the words without changing the page. Their signs and the counter are in one closed layer. Up and Down jump, Escape takes everything away, and nobody else sees them.
- The **storage** permission keeps remembered origin choices and the All sites switch locally in the browser profile. The list of recent steps in the popup is held in memory only. One-time decisions, frame identifiers and references to page controls are held in memory. The extension does not save page reports, field values or credentials. The browser separately stores host permissions. The extension checks for leftover temporary permissions on startup.

### What Firefox is told

Firefox shows, before the extension is added, which kinds of data leave it. The entry `data_collection_permissions` names two of [Mozilla’s kinds](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/), both as required, because without them Bob has nothing to work with:

| Kind | Why |
| --- | --- |
| `websiteContent` | The visible text, controls, tables, marked sentences and captions of a page that you let Bob read go to Bob on this PC. For a question about them, he may send the parts he needs to OpenAI with your own key. |
| `browsingActivity` | The address of such a page and the sites of eligible open tabs go to Bob, so that he works in the right tab. |

Nothing goes to Skyplunge, and nothing leaves the browser while Bob is not asked. The kinds for passwords, payment, health and personal messages are not named: such pages and fields stay out as described above, and what you clear by hand is read as the content of that website. Chrome and Edge have no such entry.

## Review the code

| File | Responsibility |
| --- | --- |
| build.js, icons.js | Generate the Chromium service-worker manifest, the Firefox event-page manifest and the icons. |
| background.js | Identify the browser, connect the local host, enforce a handshake, route messages and set the icon. |
| sites.js | Decide what an address is, which sites stay out, and what a typed name means. |
| session.js | Filter tabs, validate permissions, expire grants, find and move tabs by number and stop pending work. |
| access.html, access.css, access.js | Display Bob, the current site, All sites, the list of sites and the question about a new one. |
| bob.js | Draw Bob’s dot and his moods. |
| marks.js | Show the marked sentences and their counter on a page, and take them away again. |
| video.js | Read a video’s captions and position, play, pause, go to a second and draw one still. It never fetches the video. In Bob’s own source it is `src/main/video/in-page.js`. |
| page.js | Check the live document, report text and controls, perform one approved operation and own the Stop frame. |

The local protocol uses [Chromium native messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging), [Edge native messaging](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/native-messaging) and [Firefox native messaging](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Native_messaging). The unpacked Chromium ID is **jijickbbihkinhfaedbphfjhelpidnhi**. The Firefox ID is **bob-browser@skyplunge.com**. Changing the public manifest key or add-on ID requires a matching change to the host allowlist.

After a version 1 hello, which also carries the version of the extension, and a ready handshake, the host may request **tabs**, **read**, **click**, **fill**, **enter**, **scroll**, **end**, **grants**, **revoke**, **find**, **show**, **open** or **shut**. A read creates a fresh document identifier. Each action must match the tab, origin and document. A click, fill or Enter in a search box also requires the numbered control and an approval. The approval is either a person’s answer to that very step, or **rule**, which the extension accepts only on a site that is open to Bob and only for controls it does not consider risky. Show and shut need the tab number, the origin and the identifier from find, and refuse when the tab has gone on to another page. Shut needs a person’s answer unless Bob opened that tab himself. Controls are checked again at the time of use. Bob presses each verified Next control to continue reading a table under the same rules. An ambiguous pager is reported without an actionable next reference. The extension never runs a page-supplied script or sequence.

In the other direction the extension sends only answers, a **stop** and a **give**: words of at most 50,000 characters or one http(s) link of at most 2,048 that somebody sent with the menu. It gives only if the ready message had `gives`, which an older Bob does not send. **gives** also comes later, when the switch in his settings is changed.

Each read is limited to 32,000 characters of text, 250 controls and five tables. Tables have row, column and text limits. Check truncation warnings before relying on an export. Closed shadow roots, canvas content, cross-origin frames, file pickers and controls that require physical input are outside this extension’s reach. A site can change its own behavior when clicked. Stop cancels outstanding work and cannot undo a completed action.
