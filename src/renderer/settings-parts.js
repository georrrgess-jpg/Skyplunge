// The words of the settings: what each choice is called and what it does. Only data, without a window: the settings page
// (settings.js, settings-easier.js) draws its rows from them, and Bob knows them by the same words when he is asked for one
// of them, see main/self/catalogue.js. The rows that stand in settings.html have their names there.

/** “Accessibility”, group by group. */
export const PARTS = [
  ['See', 'eye', 'see', [
    { k: 'textSize', as: 'range', min: 100, max: 200, step: 5, t: 'Size of my text', find: 'bigger larger font zoom low vision', help: (v, w) => (v ? `${v} percent, in all my windows` : `As Windows has it: ${w.windows} percent`), of: (v, w) => v || Math.min(200, w.windows) },
    { k: 'contrast', as: 'one', of3: { auto: 'As Windows', high: 'High' }, t: 'Contrast', find: 'high contrast colors colours visible low vision', help: { auto: 'I follow the contrast themes of Windows.', high: 'Stronger text and a line round everything you can press.' } },
    { k: 'typeface', as: 'one', of3: { usual: 'Usual', easy: 'Easier to read' }, t: 'Letters', find: 'font dyslexia hyperlegible typeface', help: { usual: 'The letters I always write in.', easy: 'Wider apart, and l, I and 1 can’t be mixed up.' } },
    { k: 'motion', as: 'one', of3: { auto: 'As Windows', less: 'Less' }, t: 'Movement', find: 'animation reduce motion dizzy vestibular', help: { auto: 'Less when Windows has animation effects off.', less: 'Things fade in and out. Nothing slides, grows or bounces.' } },
    { k: 'glass', as: 'one', of3: { auto: 'As Windows', solid: 'Solid' }, t: 'See-through windows', find: 'transparency opaque blur solid', help: { auto: 'Your desktop shines through a little.', solid: 'Nothing shines through.' } },
    { k: 'seen', as: 'switch', t: 'Show my windows to other programs', find: 'magnifier zoom remote help screen share record', help: 'For Windows Magnifier, remote help and recordings. I see myself then, too.' },
  ]],
  ['Captions', 'text', 'captions', [
    { k: 'captions', as: 'one', of3: { off: 'Off', his: 'What I say', both: 'Both of us' }, t: 'Whose words', find: 'subtitles deaf hard of hearing live words', help: { off: 'Say “captions on” whenever you need them.', his: 'Word for word, as I say them.', both: 'What I say, and what I heard you say.' } },
    { k: 'captionSize', as: 'range', min: 18, max: 48, step: 2, t: 'Their size', find: 'subtitles bigger', help: (v) => `${v} pixels` },
    { k: 'captionLook', as: 'one', of3: { dark: 'White on black', light: 'Black on white', yellow: 'Yellow on black' }, t: 'Their look', find: 'subtitles color colour yellow', help: () => 'Whatever my own look is, these stay as they are.' },
    { k: 'captionPlace', as: 'one', of3: { bottom: 'Bottom', top: 'Top' }, t: 'Where they stand', find: 'subtitles place', help: () => 'Or drag them where you want them.' },
    { k: 'captionLines', as: 'one', of3: { 2: 'Two', 3: 'Three' }, t: 'How many lines', find: 'subtitles', number: true, help: () => 'More of them stay up longer.' },
  ]],
  ['Sounds and my voice', 'ear', 'hear', [
    { k: 'flash', as: 'switch', t: 'Light for what has a sound', find: 'flash visual alerts deaf timer', help: 'The edge of the screen lights up for timers, questions and trouble.', try: ['flash', 'Show me'] },
    { k: 'signalSounds', as: 'switch', t: 'Sounds for what you’d have to see', find: 'audio cues blind', help: 'Short ones for heard, asking, done, trouble and microphone off.', try: ['signal', 'Play one'] },
    { k: 'voiceSpeed', as: 'range', min: 0.7, max: 1.5, step: 0.05, t: 'How fast I speak', find: 'speed slower faster voice pace', help: (v) => (v < 0.9 ? 'Slowly' : v < 1.05 ? 'A little slower than usual' : v < 1.2 ? 'My usual pace' : v < 1.35 ? 'Quickly' : 'Very quickly'), try: ['hear', 'Hear me'] },
    { k: 'voiceVolume', as: 'range', min: 0.3, max: 1.5, step: 0.05, t: 'How loud I am', find: 'volume louder quieter voice', help: (v) => `${Math.round(v * 100)} percent. The rest of your PC stays as it is.` },
  ]],
  ['Speak and read', 'clock', 'speak', [
    { k: 'patience', as: 'one', of3: { quick: 'Quick', relaxed: 'Relaxed', patient: 'Patient', endless: 'As long as you like' }, t: 'How long I wait when you pause', find: 'stutter slow speech cut off interrupt time', help: { quick: 'I answer as soon as I think you’re done.', relaxed: 'A second and a half of quiet.', patient: 'Three seconds of quiet. A thin line on my bar shows how much is left.', endless: 'I don’t start until you say “that’s all”.' } },
    { k: 'stay', as: 'one', of3: { 1: 'As usual', 2: 'Twice as long', 0: 'Until you close them' }, order: [1, 2, 0], t: 'How long my messages stay', find: 'time timeout disappear read slowly', number: true, help: () => 'Answers, notices and captions, before they go by themselves.' },
  ]],
  ['Move and press', 'hand', 'press', [
    { k: 'roomy', as: 'switch', t: 'Bigger buttons', find: 'targets tremor touch large', help: 'More room for everything that can be pressed, and more space between.' },
    { act: 'numbers', t: 'Work without a mouse', find: 'numbers grid voice hands free voice access', help: 'Say “show numbers” and then the number to press, such as “press 14”. “Show the grid” reaches any place on the screen. “Scroll down” and “press and hold” work, too.', try: ['numbers', 'Show numbers'] },
  ]],
  ['Without looking', 'speak', 'reader', [
    { k: 'describe', as: 'switch', t: 'Tell me what is on the screen', find: 'blind describe low vision narrator', help: 'For “where am I”, “what’s on my screen” and “what is this”: in words, from top to bottom, with the names of the buttons.' },
    { k: 'readerSays', as: 'one', of3: { all: 'Everything', answers: 'Answers', questions: 'Questions' }, t: 'What your screen reader hears from me', find: 'narrator nvda jaws announcements', help: { all: 'All I do, step by step.', answers: 'My answers and questions, not each step.', questions: 'Only what needs an answer. Best when I speak myself.' } },
  ]],
];

/** What a choice means, below the row that has it. */
export const HELP = {
  liveStyle: { calm: 'Unhurried and even, with time to think. About 40 words a minute.', natural: 'Bursts, breaths, and a slip now and then that I put right. About 60 words a minute.', quick: 'Like somebody who types all day. About 95 words a minute.', careful: 'No slips. I weigh a word now and then before it stays.', demo: 'Even, clean and without waiting. Made for recordings.', own: 'As you have set it in the typing controls.' },
  wakeEase: { strict: 'Hardly ever by mistake. Say it clearly, and not from too far.', balanced: 'Right for most rooms and voices.', easy: 'For quiet or far voices. Other words will wake me now and then.' },
  voice: { natural: 'An AI voice from OpenAI, about 2¢ for each minute I talk.', windows: 'The voice built into Windows. Free, but I can’t hear you while I talk.', off: 'Only in writing.' },
  listening: { thrifty: 'Your words show up at each pause. About 0.5¢ a minute.', live: 'Your words show up while you speak. About 1.7¢ a minute.' },
  conversation: { quick: 'You speak, I do it or answer. You pay only while one of us talks.', natural: 'Like on the phone: cut in whenever you like. 5¢ a minute while the line is open, on top of the rest.' },
  pace: { best: 'I think before I act and don’t wait in line. Thinking costs nearly twice as much.', smart: 'Cheap for every day. When OpenAI is busy, I may answer more slowly.', careful: 'I think before I act, and may answer more slowly. Costs about a third more than Balanced.', saver: 'A smaller model for simple things and the Windows voice. I may answer more slowly.' },
  check: { long: 'A second look at long jobs before I say they are done.', always: 'A second look at every job. A little slower and dearer.', off: 'I say it is done as soon as I think it is.' },
  critic: { auto: 'I look over what I make like a strict expert and improve it: not at all at Cheapest, once at Balanced, up to three times at Best.', strict: 'Up to four rounds, whatever the pace. Longer, and a few cents more.', off: 'You get the first version that works.' },
  ends: { answers: 'Quiet, whether it worked or not. I speak up with an answer you asked for, or when I need you.', all: 'I tell you about each one, also when it didn’t work.', none: 'Only when I need you. The rest is in the Workshop.' },
  forward: { quiet: 'I do what you ask and offer nothing.', normal: 'I mention what matters, and offer a next step where you tend to say yes.', eager: 'I offer the next step whenever there is one.' },
  approval: { risky: 'Before sending, buying or deleting.', always: 'Before every click and keystroke.', never: 'I won’t check with you, even before sending or deleting.' },
};
export const BROWSERS = { chrome: 'Google Chrome', edge: 'Microsoft Edge', firefox: 'Firefox', brave: 'Brave', vivaldi: 'Vivaldi' };
/** What his writing on the screen can be coloured with. */
export const INKS = { 'My own color': '', Red: '#FF4D5E', Yellow: '#FFD43B', Green: '#2BD576', Blue: '#3D8BFF', Purple: '#9B5CFF', Pink: '#FF5CA8', White: '#FFFFFF' };
