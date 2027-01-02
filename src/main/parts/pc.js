'use strict';
// The PC and his own voice at a word: shut down, restart, sleep, dark mode, "mute yourself". What ends their
// work on the PC is always asked first, also when they have told him not to ask, and a stop still counts after a yes.
// Everything else about the PC, such as the volume of one program or the sound output, is in ../pc.
const { saveNew } = require('../save-once');
const path = require('path');
const { unwrapped } = require('../plainer');
const { straight } = require('../language');
const windows = require('../system');
const { isBrowser } = require('../apps');
const { PcSkill } = require('../pc/skill');
const { Settings } = require('../pc/settings');
const leaving = require('../pc/leaving');

const PC = '(?:(?:the|my|this) )?(?:computer|pc|laptop|machine|windows)';
const SOON = '(?: (?:now|down|up|again|please|for (?:me|the night)|for now))*';
const re = (s) => new RegExp(`^(?:${s})${SOON}$`, 'i');
const POWER = [
  ['off', re(`(?:shut ?down|power (?:off|down)|turn off|switch off|shut off) ${PC}|(?:shut|turn|switch|power) ${PC} (?:off|down)`)],
  ['restart', re(`(?:restart|reboot) ${PC}`)],
  ['leave', re(`(?:log|sign) (?:me )?(?:off|out)(?: of)? ${PC}|(?:log|sign) (?:me )?(?:off|out)(?: of (?:my )?(?:windows|account on ${PC}))?`)],
  ['sleep', re(`(?:put|send) ${PC} (?:to|into|in) sleep(?: mode)?|(?:make|let|have) ${PC} (?:go to )?sleep`)],
];
const ASK = { off: 'Shut down the computer?', restart: 'Restart the computer?', sleep: 'Put the computer to sleep?', leave: 'Sign out of Windows?' };
/** When nothing stands against it that he can see. */
const ELSE = {
  off: 'A program with unsaved work will ask you about it first.', restart: 'A program with unsaved work will ask you about it first.', sleep: '',
  leave: 'Everything that is open closes; a program with unsaved work asks you first.',
};
const SAYS = { off: 'Shutting down in a moment. Say “stop” if you didn’t mean it.', restart: 'Restarting in a moment. Say “stop” if you didn’t mean it.', sleep: 'Going to sleep in a moment. Say “stop” if you didn’t mean it.', leave: 'Signing out in a moment. Say “stop” if you didn’t mean it.' };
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
  const { agent, talk, settings, input, pc = windows } = ctx;
  const electron = ctx.electron || (process.versions.electron ? require('electron') : {}), mixer = ctx.mixer || require('../pc/mixer');
  let before = settings.get?.('voice') === 'windows' ? 'windows' : 'natural', blocker = null; // the voice that “unmute yourself” brings back
  ctx.onSettings?.((s) => { if (s.voice && s.voice !== 'off') before = s.voice; });

  const env = {
    exeOf: mixer.exeOf || (() => ''),
    windows: () => input?.listWindows?.() || [],
    ask: (q) => ctx.parts?.hand?.ask(q), // one of several, see ../hand/choice.js
    offline: () => electron.net?.isOnline?.() === false,
    tell: (text) => talk.emit('caption', { kind: 'done', text }),
    async press(keys) {
      if (!ctx.isWin) return false;
      await input.combo(keys);
      return true;
    },
    open: (name, cmd, destination) => agent.open(name, { name, cmd, ...(destination && { destination }) }).then(() => true, () => false),
    browse: (url) => Promise.resolve().then(() => (ctx.openLink || agent.openUrl)(url)).then(() => true, () => false),
    /** Windows is told that something is being shown, as a player does with a film. */
    awake(on) {
      const { powerSaveBlocker } = electron;
      if (!powerSaveBlocker) return false;
      if (blocker !== null) powerSaveBlocker.stop(blocker);
      blocker = on ? powerSaveBlocker.start('prevent-display-sleep') : null;
      return true;
    },
    /** A half or a quarter of the screen that he looks at: on the clipboard, and in the folder of his other pictures. */
    async snap(part) {
      const { nativeImage } = electron;
      if (!nativeImage) return false;
      const image = nativeImage.createFromBuffer(await ctx.eyes.full()), { width: w, height: h } = image.getSize(), on = (side) => part.includes(side);
      const half = { x: on('right') ? Math.floor(w / 2) : 0, y: on('bottom') ? Math.floor(h / 2) : 0, width: on('left') || on('right') ? Math.floor(w / 2) : w, height: on('top') || on('bottom') ? Math.floor(h / 2) : h };
      const png = image.crop(half).toPNG(), file = path.join(ctx.app.getPath('pictures'), 'Bob', `Screenshot ${new Date().toLocaleString('sv').replace(/[: ]/g, '-')}.png`);
      await ctx.clipboard.write([new ctx.ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]);
      const saved = await saveNew(file, png);
      if (!saved.reused) talk.emit('made', { file: saved.file });
      return true;
    },
  };
  const inside = new PcSkill({
    talk, agent, pc, env, mixer, hardware: ctx.hardware || require('../pc/hardware'), settings: new Settings({ open: env.open, input, uia: ctx.uia }),
    undo: (step, about) => ctx.parts?.undo?.inside?.done?.(step, about),
  });
  ctx.onQuit?.(() => env.awake(false));

  async function power(kind) {
    if (agent.running) return { answer: 'I’m still working on something. Say “stop” first, then ask me again.' };
    agent.halted = false; // an earlier stop is over
    const lost = leaving.told(await leaving.atStake(ctx), kind) || ELSE[kind], question = `${ASK[kind]}${lost ? ` ${lost}` : ''}`;
    const { yes, why } = await agent.askApproval(question);
    if (!yes) return why ? true : { answer: 'Okay, I won’t.' };
    const { epoch } = talk;
    talk.say(question, { answer: SAYS[kind] });
    setTimeout(async () => {
      if (epoch !== talk.epoch || !talk.active || agent.running) return;
      if (!(await pc.power(kind))) talk.emit('caption', { kind: 'done', text: `Windows wouldn’t ${{ off: 'shut down', restart: 'restart', sleep: 'go to sleep', leave: 'sign you out' }[kind]}. The Start menu has a button for it.` });
    }, ctx.graceMs ?? GRACE_MS).unref?.();
    return true;
  }

  async function dark(on, text) {
    if ((await pc.isDark?.()) === on) return { answer: on ? 'Dark mode is on already.' : 'Light mode is on already.' }; // and there is nothing to undo
    if (!(await pc.setDark(on))) return null; // the model can use the settings
    ctx.parts?.undo?.inside?.done?.({ op: 'pc', what: 'dark', name: 'the look of Windows', before: !on, after: on }, { text, said: on ? 'Dark mode is on.' : 'Light mode is on.' });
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
    order: 7.02, brief: true, spot: true,
    match(text, { running, wasAsked, brief, practice } = {}) {
      if (wasAsked) return null;
      const t = unwrapped(straight(text));
      if (!t || t.length > 90) return null;
      const own = VOICE.find(([, one]) => one.test(t) || one.test(straight(text).replace(/[\s.!?]+$/, '')));
      if (own) return { care: 'soon', run: async () => voice(own[0]) };
      const unsure = leaving.wonders(text);
      if (unsure) return practice ? { care: 'now' } : { care: 'now', run: async () => ({ answer: leaving.advice(await leaving.atStake(ctx), unsure) }) };
      const kind = !/^(?:don'?t|do not)\b/i.test(t) && POWER.find(([, one]) => one.test(t) || one.test(unwrapped(leaving.unsaid(t))))?.[0];
      // "Log me out" is said to a website too.
      if (kind === 'leave' && !/windows|pc|computer|laptop|machine/i.test(t) && isBrowser(env.windows().find((w) => w.front) || {})) return null;
      if (kind) return brief ? null : { care: 'certain', run: () => power(kind) }; // nothing comes after that
      const on = running ? null : darkness(t);
      if (on !== null) return { care: 'soon', run: () => dark(on, text) };
      const r = inside.read(t);
      if (r?.act === 'destination') {
        if (practice || running || agent.running || agent.approval || talk.fromPreviousAccount?.()) return null;
        // Keep the established launch steps, their captions and their place
        // in a multistep request when they already reach this exact place.
        // A broader page (Network for Ethernet) must not win this check.
        const local = talk.understand?.(t), to = r.destination;
        if (local?.complete && local.steps.length === 1) {
          const step = local.steps[0];
          if (step.kind === 'folder' && to.kind === 'explorer' && step.name === to.name.toLowerCase()) return null;
          if (step.kind === 'open' && step.app?.cmd?.length === to.cmd.length && to.cmd.every((arg, i) => step.app.cmd[i] === arg)) return null;
        }
      }
      return r && { care: ['bin', 'later', 'radio', 'screenOff'].includes(r.act) ? 'certain' : 'soon', run: () => inside.run(r, text) };
    },
  });
  return { darkness, inside };
};
