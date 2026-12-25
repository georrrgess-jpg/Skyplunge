'use strict';
// The PC and his own voice at a word: shut down, restart, sleep, dark mode, "mute yourself". What ends their
// work on the PC is always asked first, also when they have told him not to ask, and a stop still counts after a yes.
const { unwrapped } = require('../plainer');
const { straight } = require('../language');
const windows = require('../system');

const PC = '(?:(?:the|my|this) )?(?:computer|pc|laptop|machine|windows)';
const SOON = '(?: (?:now|down|up|again|please|for (?:me|the night)|for now))*';
const re = (s) => new RegExp(`^(?:${s})${SOON}$`, 'i');
const POWER = [
  ['off', re(`(?:shut ?down|power (?:off|down)|turn off|switch off|shut off) ${PC}|(?:shut|turn|switch|power) ${PC} (?:off|down)`)],
  ['restart', re(`(?:restart|reboot) ${PC}`)],
  ['sleep', re(`(?:put|send) ${PC} (?:to|into|in) sleep(?: mode)?|(?:make|let|have) ${PC} (?:go to )?sleep`)],
];
const ASK = {
  off: 'Shut down the computer? A program with unsaved work will ask you about it first.',
  restart: 'Restart the computer? A program with unsaved work will ask you about it first.',
  sleep: 'Put the computer to sleep?',
};
const SAYS = { off: 'Shutting down in a moment. Say “stop” if you didn’t mean it.', restart: 'Restarting in a moment. Say “stop” if you didn’t mean it.', sleep: 'Going to sleep in a moment. Say “stop” if you didn’t mean it.' };
const GRACE_MS = 6000;

const DARK = re('(?:turn|switch) (on|off) (?:the )?(dark|light) (?:mode|theme)|(?:turn|switch) (?:the )?(dark|light) (?:mode|theme) (on|off)|(?:switch|change|go|turn)(?: (?:it|windows|everything|the (?:computer|pc)))?(?: back)? (?:in)?to (dark|light) (?:mode|theme)|(?:enable|use) (dark|light) (?:mode|theme)|(disable) (dark|light) (?:mode|theme)');
/** @returns true for dark, false for light, null when it is about neither */
function darkness(t) {
  const m = DARK.exec(t);
  if (!m) return null;
  const off = [m[1], m[4]].some((x) => /off/i.test(x || '')) || !!m[7];
  return /dark/i.test(m[2] || m[3] || m[5] || m[6] || m[8]) !== off;
}

const VOICE = [
  ['off', /^(?:mute yourself|(?:stop|quit) talking(?: out loud| to me)?(?: from now on)?|(?:be (?:quiet|silent)|don't (?:talk|speak)) from now on|turn (?:off your voice|your voice off)|just write(?: from now on)?|be silent from now on(?: just write)?)(?: for now)?$/i],
  ['on', /^(?:unmute yourself|you (?:can|may) (?:talk|speak)(?: to me)? again|(?:talk|speak) to me again|turn (?:on your voice|your voice (?:back )?on)|start talking again)$/i],
  ['up', /^(?:speak up|(?:speak|talk)(?: (?:a (?:bit|little)|much))? louder|(?:your voice is|you(?:'re| are)) too quiet)(?: i can't hear you)?$/i],
  ['down', /^(?:(?:speak|talk)(?: (?:a (?:bit|little)|much))? (?:quieter|softer|more quietly)|(?:stop talking|don't (?:talk|speak)) so loud(?:ly)?|(?:your voice is|you(?:'re| are)(?: talking)?) too loud)$/i],
  ['pace', /^(?:(?:speak|talk)(?: (?:a (?:bit|little)|much))? (?:more )?(?:slower|slowly|faster|quicker|quickly)|you (?:talk|speak) too (?:fast|slow|slowly|quickly)|slow down when you (?:talk|speak))$/i],
];

module.exports = (ctx) => {
  const { agent, talk, settings, pc = windows } = ctx;
  let before = 'natural';

  async function power(kind) {
    if (agent.running) return { answer: 'I’m still working on something. Say “stop” first, then ask me again.' };
    agent.halted = false; // an earlier stop is over
    const { yes, why } = await agent.askApproval(ASK[kind]);
    if (!yes) return why ? true : { answer: 'Okay, I won’t.' };
    const { epoch } = talk;
    talk.say(ASK[kind], { answer: SAYS[kind] });
    setTimeout(async () => {
      if (epoch !== talk.epoch || !talk.active || agent.running) return;
      if (!(await pc.power(kind))) talk.emit('caption', { kind: 'done', text: `Windows wouldn’t ${{ off: 'shut down', restart: 'restart', sleep: 'go to sleep' }[kind]}. The Start menu has a button for it.` });
    }, ctx.graceMs ?? GRACE_MS).unref?.();
    return true;
  }

  async function dark(on) {
    if (!(await pc.setDark(on))) return null; // the model can use the settings
    return { answer: on ? 'Dark mode is on.' : 'Light mode is on.' };
  }

  async function voice(how) {
    const now = settings.get('voice');
    if (how === 'off') {
      if (now === 'off') return { answer: 'My voice is off already.' };
      before = now;
      talk.emit('prefer', { voice: 'off' });
      return { answer: 'Okay, from now on I only write. Say “unmute yourself” when you want to hear me again.', voice: '' };
    }
    if (how === 'on') {
      if (now === 'off') talk.emit('prefer', { voice: before });
      return now === 'off' ? { answer: 'I’m back.' } : (await ctx.parts?.trouble?.why('sound')) || { answer: 'My voice is on. If you can’t hear me, check the volume of your PC.' };
    }
    if (how === 'pace') return { answer: 'I can’t change how fast I speak yet, sorry. I can write instead: say “mute yourself”.' };
    const is = pc.getVolume();
    if (!is) return { answer: `I’m as loud as your PC. Say “turn it ${how}” and I will be too.` };
    if (how === 'up' && is.level > 99 && !is.muted) return { answer: 'I’m as loud as your PC, and that is at its loudest.' };
    const level = Math.max(5, Math.min(100, is.level + (how === 'up' ? 15 : -15)));
    if (is.muted) pc.setMuted(false);
    pc.setVolume(level);
    return { answer: `I’m as loud as your PC, so I’ve turned that ${how} to ${level}%.` };
  }

  talk.use({
    order: 7,
    match(text, { running, wasAsked } = {}) {
      if (wasAsked) return null;
      const t = unwrapped(straight(text));
      if (!t || t.length > 60) return null;
      const own = VOICE.find(([, one]) => one.test(t) || one.test(straight(text).replace(/[\s.!?]+$/, '')));
      if (own) return { care: 'soon', run: async () => voice(own[0]) };
      const kind = !/^(?:don'?t|do not)\b/i.test(t) && POWER.find(([, one]) => one.test(t))?.[0];
      if (kind) return { care: 'certain', run: () => power(kind) };
      const on = running ? null : darkness(t);
      return on === null ? null : { care: 'soon', run: () => dark(on) };
    },
  });
  return { darkness };
};
