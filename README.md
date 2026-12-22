# Bob

Bob lives at the top of your Windows screen. Press **Ctrl+Shift+Space**, say what you want, and he does it with your mouse, keyboard and apps while you watch. He runs on your own OpenAI key.

![Bob following a plan and drawing on the screen](assets/screenshot.png)

## Install

1. [Download Bob-Setup.exe](https://github.com/georrrgess-jpg/skyplunge/releases/latest/download/Bob-Setup.exe).
2. Run it. It isn't code-signed, so Windows SmartScreen may warn you: choose **More info**, then **Run anyway**.
3. Paste your OpenAI key and choose **Wake Bob**.

Windows 10 (build 19041 or later) or Windows 11, 64-bit.

## Use

| To | Do this |
| --- | --- |
| Wake or rest Bob | Ctrl+Shift+Space, or click him |
| Talk | Just speak. He keeps listening until you rest or mute him |
| Type instead | The keyboard button, or Ctrl+D while his bar has focus |
| Stop immediately | Esc twice, the red button, or say "stop" |
| Change direction | Say the new instruction while he works |
| Take over | Move the mouse or type. He waits until you finish |
| Answer a question | Say yes or no, or click |
| Quiet him | Talk over him, or turn his voice off in Settings |

Bob starts while you are still talking: say "open Chrome and find me a flight" and Chrome opens at "and". He says out loud what he is starting.

These run on your PC without the AI model, alone or joined with "and" or "then":

- open, switch to, minimize or close an app, folder or website
- close, open, reopen or switch browser tabs, also by name ("close the YouTube tab"). "Go to Gmail" finds the tab in any window, or opens it if there is none
- start a new Google Doc, Sheet, Slides deck or Form, open your Downloads or Documents, print, make text bold, search inside a document, put a window on the left or right
- take a screenshot and paste it, here or in another app
- search Google, YouTube, Amazon, Reddit, Wikipedia, Maps, GitHub, Stack Overflow, Gmail, Drive and more
- scroll, zoom, copy, paste, undo, save, press a key, change the volume, control music, tell the time
- open a site in the browser you name ("open YouTube in Chrome"). It opens in the profile you used last, so Chrome doesn't stop to ask who you are
- tell you the weather, do sums, and say hello
- write on your screen ("write hello on the screen in big red letters") and restyle it ("make it bigger", "make it blue")

General questions ("why is the sky blue?") skip the screenshot, and he starts speaking after the first sentence. He searches the web when the answer may have changed.

### Office work, code and research

Bob has a short guide for each of these, and gets it only while you use that program:

- **Documents and slides:** Google Docs, Google Slides, Word, PowerPoint, Notion. He puts in headings, lists and tables with their formatting in one go.
- **Spreadsheets:** Google Sheets and Excel. He jumps to cells by address, enters whole tables and formulas at once, and reads the sheet as text before he works on it.
- **Email, calendar and chat:** Gmail, Outlook, Google Calendar, Teams, Slack. He drafts; you confirm before anything is sent.
- **Code:** VS Code, Visual Studio, JetBrains editors, terminals, GitHub.
- **The web:** he reads a page's full text instead of scrolling through it, and notes facts as he goes.

"Open the budget spreadsheet" finds your own document by name in Desktop, Documents, Downloads, Pictures and OneDrive. Bob pastes through the clipboard and puts back the text or picture you had copied when he is done. Copied files and private items from a password manager cannot be put back; he tells you when that happens.

### Speed

In 1.3.0 clicks in a row take about 89 ms each, down from 185 ms in 1.2.0, and Bob adds 281 ms between steps, down from 336 ms. That was measured on one Windows test machine without the model, whose thinking time comes on top. He also skips sending a picture when the screen has not changed, and starts afresh sooner in long sessions, which keeps each step cheaper.

### Longer jobs

Bob thinks a demanding request through before he starts, then moves fast. He writes a short plan, shows which step he is on, keeps notes of what he finds, and goes back to stages he has skipped before he calls the job done. When a click changes nothing, or he keeps landing on the same screen, he is told so, thinks harder and tries another route. He closes sign-in offers and pop-ups that have a "not now". He never signs in for you.

### Drawing

Ask him to point something out, label it or draw it: bubbles, loose text, arrows, circles, highlights and freehand pictures, in any colour and size. "Make your text bigger" changes it for good, as do the size and colour in Settings. "Clear the screen" wipes it all.

For everything else, try "find a pancake recipe on YouTube", "what does this error mean?", "show me how to crop this" or "send Dana a screenshot of this". Screenshots go to the clipboard and to Pictures\Bob.

## Cost

You pay OpenAI directly. At the prices listed in December 2026:

- **Working:** at the **Smart** pace, the default, usually $0.003 to $0.005 for a one-step request, up to $0.01 when you come back to him after a break, and $0.015 to $0.025 for a ten-step document. That is worked out from OpenAI's price list with `node test/cost-bench.js`, not measured on a bill. Smart answers fast, then works at OpenAI's standard speed, which costs half. **Fast** stays fast throughout and costs up to twice as much on longer jobs. **Careful** thinks more before each step. **Saver** gives plain requests to a smaller model at a tenth of the price. It is less capable, so the usual one takes over when it gets stuck.
- Ask "how much did that cost?" or "how much have I spent?", also while he works. The answer is worked out on your PC and is free. Only when it is unclear what you mean, as while shopping, does the question go to the model, together with what Bob cost.
- **Talking:** about $0.02 per minute that Bob speaks. Everyday lines are kept on your PC and cost nothing after the first time. His voice is AI-generated.
- **Listening:** $0.017 per minute of actual speech. Silence is detected on your PC and never sent.
- **Web searches:** about $0.01 each.
- The instant commands above skip the model.

Bob pauses and asks when a session reaches your limit ($1 by default).

## Privacy and safety

- Screenshots go to OpenAI while Bob works on a request, along with the text of a page, document or sheet when he reads it, and the names of your open windows and browser tabs. Speech goes to OpenAI while he is awake and unmuted, including nearby conversation. When somebody speaks, up to 80 names of programs, open windows and tabs go along, so that he hears them right. InPrivate and Private Browsing windows are left out, but Chrome doesn't mark its incognito windows, so Bob can't tell those apart. Mute or rest him when that matters.
- For the weather, only the name of a town goes to Open-Meteo: the one you ask about, the one in Settings, or else a guess from your PC's time zone.
- Your key is encrypted with your Windows account and is never shown to the interface.
- Before sending, posting, buying or deleting, he asks. The model is told to, and a separate check on your PC looks at the real button name and window. Neither is perfect, so watch him around anything important.
- He won't type into password boxes that Windows identifies as such.
- He can't control apps running as administrator.

## Develop

```bash
npm install
npm start
npm test         # logic
npm run smoke    # drives a real Windows desktop, no key needed
npm run dist     # builds the installer, on Windows
```

| File | What it does |
| --- | --- |
| `src/main/agent.js` | Runs the model's commands as they stream in |
| `src/main/session.js` | Listening, instant commands, stop and approvals |
| `src/main/local.js`, `language.js`, `phrases.js`, `names.js` | What people say, and which of it runs instantly |
| `src/main/facts.js`, `hearing.js`, `system.js` | Units, dates and percentages; names to listen for; volume and brightness |
| `src/main/guides.js` | What he knows about each program |
| `src/main/markup.js`, `clip.js`, `files.js` | Formatting, the clipboard, finding documents |
| `src/main/quick.js`, `chat.js`, `weather.js` | Answers that need no hands |
| `src/main/browsers.js` | Opens pages past a browser's welcome screens |
| `src/main/voice.js` | Bob's speaking voice |
| `src/main/prompt.js` | Bob's instructions and command list |
| `src/main/risk.js` | The local safety check |
| `src/main/input/win32.js` | Mouse and keyboard through user32 |
| `src/renderer/bob.js`, `thread.js` | Bob's face, and the line of light along his bar |
| `src/renderer/theme.css`, `themes.js`, `panel.css` | The look that every window shares |
| `src/renderer/overlay.js` | Bubbles, text and drawings |

Weather data by [Open-Meteo](https://open-meteo.com/) (CC BY 4.0, free for non-commercial use), place names by [GeoNames](https://www.geonames.org/). Speech detection uses [Silero VAD](https://github.com/snakers4/silero-vad) (MIT). The typefaces are [Onest](https://github.com/simpals/onest) and [Nunito](https://github.com/googlefonts/nunito) (both OFL).
