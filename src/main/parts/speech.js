'use strict';
// How fast he speaks, at a word: "speak slower", "a bit faster", "talk at your normal speed".
// And "no, I mean Tuesday" right after something he has done: whoever did it is asked to make it Tuesday.
const path = require('path');
const { unwrapped } = require('../plainer');
const { straight } = require('../language');
const { PACES } = require('../voice');
const { mended, corrects } = require('../mended');
const { Stops } = require('../stops');

const STEPS = Object.keys(PACES);
const HOW = '(?: (?:just )?(?:a (?:bit|little)(?: bit)?|much|way|even|slightly))?';
const DOWN = new RegExp(`^(?:(?:speak|talk|read|go)${HOW} (?:more )?(?:slower|slowly)|(?:you (?:talk|speak|read)|you're (?:talking|speaking|reading)|you're|that's|your voice is)(?: way| much| a (?:bit|little))? too (?:fast|quick|quickly)(?: for me)?|slow down(?:${HOW})? when you (?:talk|speak)|slow(?: down)? your (?:voice|speech)(?: down)?)$`, 'i');
const UP = new RegExp(`^(?:(?:speak|talk|read|go)${HOW} (?:more )?(?:faster|quicker|quickly)|(?:you (?:talk|speak|read)|you're (?:talking|speaking|reading)|your voice is)(?: way| much| a (?:bit|little))? too (?:slow|slowly)(?: for me)?|speed up your (?:voice|speech)|speed your (?:voice|speech) up)$`, 'i');
const USUAL = /^(?:(?:speak|talk|read)(?: again)? (?:normally|at (?:your|the|a) (?:normal|usual|regular) (?:speed|pace)|(?:in|with) your (?:normal|usual) (?:speed|pace))(?: again)?|(?:go )?back to your (?:normal|usual) (?:speed|pace)|reset your (?:speaking )?(?:speed|pace))$/i;
const MORE = /^(?:no[\s,]+)?(?:(?:still|even|a (?:bit|little)|much|way|too|not)[\s]+)*(slower|slowly|slow|faster|quicker|fast)(?: (?:please|again|enough))*$/i; // only right after it was changed
const THAT = /^(?:say|repeat|read) (?:that|it)(?: (?:again|once more))?(?: (?:but|and))?(?: (?:just )?(?:a (?:bit|little)|much))? (?:more )?(?:slower|slowly)$/i;

const DOES = /^(?:(?:please|just|don't|do not) )*(?:stop|cancel|drop|skip|forget|leave|pause|hold|resume|continue|go on|make|write|change|turn|use|put|add|remove|take|give|keep|let|set|open|close|find|look|search|show|play|tell|say|start|do|delete|undo|move|rename|send|mention|include|limit|shorten|(?:the|my|that|this) [\w' -]{2,40}? (?:should|must|has to|needs?|can wait)\b)\b/i; // what is said after "no" or "actually" that is a request of its own
const CORRECT_MS = 90e3; // for this long it is about what they said last

module.exports = (ctx) => {
  const { app, settings, talk, speaker } = ctx;
  // How they pause when they talk, as three numbers, see stops.js.
  if (app) {
    talk.stops = new Stops(path.join(app.getPath('userData'), 'pauses.json'));
    ctx.onQuit?.(() => talk.stops.write());
  }
  // The settings know any number (see ease.js), a word takes the nearest step.
  const pace = () => settings.get('voiceSpeed') || PACES.normal, now = () => STEPS.reduce((a, b) => (Math.abs(PACES[b] - pace()) < Math.abs(PACES[a] - pace()) ? b : a));
  if (speaker) {
    speaker.pace = pace;
    // Explicit read-aloud and the pace sample can override ordinary silence,
    // including while typing. Session Saver still keeps both on the PC.
    speaker.localOnly = () => talk.active && settings.sessionSaver;
  }

  function to(step, said) {
    if (settings.get('voice') === 'off') return { answer: 'My voice is off at the moment. Say “unmute yourself” to hear me.' };
    if (pace() === PACES[step]) return { answer: said };
    talk.emit('prefer', { voiceSpeed: PACES[step] });
    return { answer: said };
  }
  let changed = 0;
  function by(n) {
    changed = Date.now();
    const at = STEPS.indexOf(now()), next = STEPS[at + n];
    if (!next) return to(now(), n < 0 ? 'This is as slow as I can speak.' : 'This is as fast as I can speak.');
    return to(next, n < 0 ? 'Okay, I’ll speak slower from now on.' : 'Okay, I’ll speak faster from now on.');
  }
  talk.use?.({
    order: 6.04, // before the volume and the voice itself, see pc.js
    match(text, { running, wasAsked } = {}) {
      const t = unwrapped(straight(text));
      if (wasAsked || !t || t.length > 60) return null;
      if (THAT.test(t) && talk.lastLine) return { care: 'soon', run: async () => {
        const line = talk.lastVoice || talk.lastLine;
        if (now() !== STEPS[0]) talk.emit('prefer', { voiceSpeed: PACES[STEPS[STEPS.indexOf(now()) - 1]] });
        return { answer: talk.lastLine, voice: line };
      } };
      const more = !running && Date.now() - changed < CORRECT_MS && MORE.exec(t);
      if (more) {
        const slower = /^slow/i.test(more[1]), over = /\btoo\b/i.test(t); // "too slow" is a wish for faster
        return { care: 'soon', run: async () => by(slower !== over ? -1 : 1) };
      }
      if (DOWN.test(t)) return { care: 'soon', run: async () => by(-1) };
      if (UP.test(t)) return { care: 'soon', run: async () => by(1) };
      if (USUAL.test(t)) return { care: 'soon', run: async () => to('normal', 'Okay, back to my usual pace.') };
      return null;
    },
  });

  // --- put right after it was done -------------------------------------------------
  let last = null; // { text, at }
  talk.on('asked', (text) => corrects(text) || (last = { text, at: Date.now() }));
  const mine = {
    order: 5.02,
    amends: true, // parts/heard.js asks everybody but this one
    match(text, about = {}) {
      const { running, wasAsked } = about, fix = !running && !wasAsked && last && Date.now() - last.at < CORRECT_MS && !talk.agent.approval && corrects(text);
      if (!fix) return null;
      // "No, stop the timer" and "actually make it red" say themselves what to do: "make it stop the timer" would be nonsense.
      const does = DOES.test(fix);
      if (!does && fix.split(' ').length > 8) return null;
      // Whoever knows such words himself comes first. A reminder, a timer or an alarm is changed in its place.
      for (const way of does ? [text, fix] : [text, `make it ${fix}`]) {
        for (const s of talk.skills) {
          const found = s !== mine && s.match(way, about);
          if (found) return found;
        }
      }
      // Something opened or looked up is done once more, the right way.
      if (does) return null;
      const whole = mended(`${last.text.replace(/[.!?\s]+$/, '')}, no, I mean ${fix}`);
      if (whole.includes('I mean') || talk.skillFor(whole) || !talk.knows(whole)) return null;
      return { care: 'soon', run: async () => (await talk.submit(whole), true) };
    },
  };
  talk.use?.(mine);
  return { pace: now, by };
};
