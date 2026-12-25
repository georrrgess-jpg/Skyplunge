'use strict';
// Questions about Bob himself: what he sees, what he keeps, how he is woken, quietened and closed. A model that
// answers questions does not know this program and would make something up, so the answers stand here and go by
// how he is set. What he listens to is in ../parts/around.js, what he costs in ../parts/spending.js.
const { flat } = require('./around');

const SETTINGS = [{ label: 'Open Settings', send: 'island:settings' }];
const page = (label, data) => [{ label, send: 'island:home', data }];
const keysOf = (shortcut) => String(shortcut || 'Control+Shift+Space').replace(/Control|CommandOrControl/, 'Ctrl').replace(/\bSuper\b/, 'Win');

const ABOUT = [
  [/^(?:(?:can|do|are) you (?:always |actually |even |still )?(?:see|seeing|watch|watching|look at|looking at|record|recording) (?:my (?:screen|desktop|pc|computer)|what i(?:'m| am) (?:doing|looking at)|what(?:'s| is) on my screen)(?: all the time| right now| now)?|what (?:can|do) you see(?: on my screen)?(?: all the time)?|when (?:do|can) you see my screen|do you (?:take|send|keep) (?:screenshots|pictures)(?: of my screen)?)$/i,
    ({ rewind }) => ({ answer: `Only while I work on something for you. Then a picture of your screen goes to OpenAI, so that I know where to click. ${rewind ? 'Rewind is on as well: it keeps the words that were on your screen, on this PC only.' : 'In between I don’t look.'}` })],
  [/^(?:(?:do|did|are|will) you (?:save|saving|keep|keeping|store|storing|remember|log)(?:ing)? (?:my|our|these|all my|all our|the)?\s*(?:conversations?|chats?|data|recordings?|voice|history|what i say|everything(?: i say)?|information)|what (?:do|have) you (?:save|saved|store|stored|keep|kept) (?:about|on|of) me|where (?:is|does|do) (?:all )?(?:my|the) (?:data|conversations?|recordings?|information)(?: (?:go|stored|kept|saved|sent))*(?: to)?|(?:who|what) (?:gets|sees|has) my data|is my data (?:safe|private|secure))$/i,
    () => ({ answer: 'What I remember about you, my history and what you taught me stay on this PC, and you can clear them in my window. For a request, your words and what I have to see or read for it go to OpenAI.', acts: page('Show the history', 'history') })],
  [/^(?:(?:how (?:do|can) i|can i|can you|could you) (?:change|switch|set|get) (?:your|you a(?:nother)?|a different|another|the) voice|(?:do you have|have you got) (?:another|other|a different) voices?|can you (?:sound|talk|speak) (?:different(?:ly)?|like (?:a|an) .{3,20}))$/i,
    ({ voice }) => ({ answer: `Under Voice in Settings you can choose between my natural voice, the one of Windows, and none, when I only write. Now it is ${{ natural: 'the natural one', windows: 'the one of Windows', off: 'off' }[voice] || 'the natural one'}.`, acts: SETTINGS })],
  [/^(?:do|can|will) you (?:also |still )?(?:work|run|help|function)(?: me)? (?:offline|without (?:the |an? )?(?:internet|wi-?fi|connection)(?: connection)?|when (?:the (?:internet|wi-?fi) is (?:down|off)|i(?:'m| am) offline))$/i,
    () => ({ answer: 'Only in part. To hear you and to think I need the internet. What you type to me and I can do by myself still works: opening programs, timers, reminders, the volume, sums.' })],
  [/^(?:how (?:do|can) i (?:turn|switch) (?:you|bob) off|how (?:do|can) i (?:close|quit|exit|shut down|get rid of|disable) (?:you|bob)(?: (?:completely|altogether|for good))?|how (?:do|can) i (?:turn|switch) you off (?:completely|altogether|for good))$/i,
    () => ({ answer: 'Say “go to sleep” and I rest until you wake me. To close me altogether, right-click my icon beside the clock and choose “Quit Bob”. When I’m in the middle of something, “stop” is enough.' })],
  [/^(?:how (?:do|can|should) i (?:wake|call|start|get|activate|summon|open) (?:you|bob)(?: up)?(?: again| back)?|what(?:'s| is) (?:your|the) (?:shortcut|hot ?key|wake word|key)(?: (?:for|to wake) you)?)$/i,
    ({ shortcut, wakeWord }) => ({ answer: `Press ${keysOf(shortcut)} or click me${wakeWord ? ', or say “Hey Bob”' : '. You can also switch on “Hey Bob” in Settings, and then my name is enough'}.`, acts: SETTINGS })],
  [/^(?:how (?:do|can) i (?:stop|interrupt|cancel) you|how do i make you stop)$/i,
    () => ({ answer: 'Say “stop”, press Esc twice, or press the red button on my bar. If you take the mouse where I’m working, I wait until you’re done.' })],
  [/^(?:can i trust you|(?:are|is) (?:you|this|bob) (?:safe|secure|trustworthy|dangerous)|(?:will|do|would|could|can) you (?:delete|send|buy|post|order|change) (?:things|anything|something|stuff|my (?:files|things)|e-?mails)(?: by (?:mistake|accident|yourself)| without (?:asking|telling)(?: me)?| on your own)+|do you (?:always )?ask (?:me )?(?:first|before .{3,40})|what if you make a mistake|do you (?:ever )?make mistakes)$/i,
    ({ approval }) => approval === 'never'
      ? { answer: 'You have told me not to ask before risky steps, so I send, buy and delete when a request calls for it. You can change that in Settings, under “Ask before acting”.', acts: SETTINGS }
      : { answer: 'Before I send, post, buy or delete anything, I ask you. I can make mistakes, so check what matters. Say “undo that” and I take back what can be taken back, but nothing that has been sent.' }],
  [/^(?:what (?:can'?t|can ?not|won'?t|don'?t) you do|what (?:are you (?:not able to|unable to|bad at) ?(?:do)?|are your (?:limits|limitations|weaknesses))|is there anything you can'?t do)$/i,
    () => ({ answer: 'I can’t work in programs that run as administrator, I don’t type into password boxes, and I can’t take back what has been sent. Most other things on this PC I can try.' })],
  [/^(?:are you (?:chat ?gpt|gpt|siri|alexa|cortana|copilot|gemini|open ?ai|made by open ?ai|from open ?ai)|(?:which|what) (?:ai |language )?model (?:are you|do you use|is this)|what (?:ai )?(?:are you )?(?:running|based|built) on|do you use (?:chat ?gpt|open ?ai|ai))$/i,
    () => ({ answer: 'I’m Bob, a program on this PC. What I can’t work out by myself I send to a model of OpenAI, on your own account.' })],
];

/** @param get reads a setting  @returns { answer, acts } or null when it is about something else */
function himself(text, get) {
  const t = flat(text);
  const say = t.length < 80 && ABOUT.find(([re]) => re.test(t))?.[1];
  return say ? say(Object.fromEntries(['rewind', 'voice', 'shortcut', 'wakeWord', 'approval'].map((k) => [k, get(k)]))) : null;
}

module.exports = { himself };
