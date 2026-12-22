# Bob

Bob lives at the top of your Windows screen. Press **Ctrl+Shift+Space**, say what you want, and he does it with your mouse, keyboard and apps while you watch. He runs on your own OpenAI key.

![Bob asking before he sends a message](assets/screenshot.png)

## Install

1. Open the latest passing run on this repository's **Actions** tab, download **Bob-Setup**, and unzip it.
2. Run the installer. It isn't code-signed, so Windows SmartScreen may warn you: choose **More info**, then **Run anyway**.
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

Try "open Spotify", "find a pancake recipe on YouTube", "what does this error mean?", "show me how to crop this" or "take a screenshot" (saved in Pictures\Bob).

## Cost

You pay OpenAI directly. At the prices listed in December 2026:

- **Working:** most test tasks cost $0.004 to $0.02 at the Fast pace. **Saver** halves the model price.
- **Listening:** $0.017 per minute of actual speech. Silence is detected on your PC and never sent.
- Simple commands such as "scroll down" or "open Chrome" skip the model.

Bob pauses and asks when a session reaches your limit ($1 by default).

## Privacy and safety

- Screenshots go to OpenAI while Bob works on a request. Speech goes to OpenAI while he is awake and unmuted, including nearby conversation. Mute or rest him when that matters.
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
| `src/main/session.js` | Voice, instant commands, stop and approvals |
| `src/main/prompt.js` | Bob's instructions and command list |
| `src/main/risk.js` | The local safety check |
| `src/main/input/win32.js` | Mouse and keyboard through user32 |
| `src/renderer/bob.js` | Bob's face |

Speech detection uses [Silero VAD](https://github.com/snakers4/silero-vad) (MIT). The typeface is [Nunito](https://github.com/googlefonts/nunito) (OFL).
