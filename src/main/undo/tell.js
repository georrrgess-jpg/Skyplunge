'use strict';
// What was done and what can be taken back, in a few plain words.
const path = require('path');
const { summary: calendar } = require('../connect/calendar-undo');
const { pageTitle } = require('../guides');

const short = (s, n = 48) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const base = (p) => short(path.basename(p));
const title = (t) => short(pageTitle(t || '').replace(/^\*/, '') || 'a window');
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const money = (usd) => require('../parts/spending').money(usd);

/** Steps of the same kind belong in one sentence. @returns [[key, steps]] in the order they came */
function groups(steps) {
  const out = new Map();
  for (const s of steps) {
    const k = { move: `${s.how} ${s.how === 'rename' ? path.dirname(s.to || '') : path.dirname(s.to || '')}`, made: `made ${s.how} ${path.dirname(s.to || '')}`, bin: `bin ${path.dirname(s.from || '')}`, typed: `typed ${s.title}`, field: `field ${s.title}`, acts: `acts ${s.title}`, added: `added ${s.to} ${s.id}`, doc: `doc ${s.file}`, calendar: `calendar ${s.how}`, page: 'page', out: 'out', setting: 'setting', tasks: 'tasks', window: 'window', folder: 'folder', pc: 'pc', windows: 'windows', own: 'own', office: `office ${s.title}` }[s.op];
    out.set(k, [...(out.get(k) || []), s]);
  }
  return [...out.values()];
}

const EASIER = { textSize: 'the size of my text', contrast: 'the contrast', motion: 'how much I move', glass: 'whether my windows are see-through', typeface: 'my letters', roomy: 'the size of my buttons', captions: 'the captions', captionSize: 'the size of the captions', captionPlace: 'where the captions stand', captionLook: 'the look of the captions', captionLines: 'the lines of captions', voiceSpeed: 'how fast I speak', voiceVolume: 'how loud I speak', patience: 'how long I wait for you', stay: 'how long my messages stay', flash: 'the light for sounds', signalSounds: 'the sounds for signals', describe: 'whether I describe the screen', readerSays: 'what your screen reader hears' };
const SETTINGS = { ...EASIER, inkSize: 'the size of my writing', inkColour: 'the color of my writing', town: 'your town for the weather', voice: 'my voice', launchAtLogin: 'whether I start with Windows' };

/** His own settings, as the page calls them: “My colours”, “Text size”. @param steps with `name`, or with several `items` */
function settingsOf(steps) {
  const { by } = require('../self/catalogue').catalogue(), keys = [...new Set(steps.flatMap((s) => (s.items ? s.items.map((i) => i.k) : [s.name])))];
  const names = keys.map((k) => SETTINGS[k] || (by.has(k) ? `my setting “${by.get(k).name}”` : 'one of my settings'));
  return names.length > 4 ? `${names.length} of my settings` : list([...new Set(names)]);
}
const alone = (steps) => steps.length === 1 && !(steps[0].items?.length > 1);

/** How a switch of the PC is after it was used, or was before. */
function switched(s, before = false) {
  const now = before ? s.before : s.after;
  switch (s.what) {
    case 'program': return `${s.name} ${now.muted ? 'muted' : `at ${now.level}%`}`;
    case 'mutes': if (s.off) return before ? 'what was muted is muted again' : 'every program can be heard again';
      return before ? 'the other programs can be heard again' : `muted ${s.name}`;
    case 'output': return `the sound ${before ? 'back ' : ''}on ${now.name}`;
    case 'mic': return `your microphone ${now.muted ? 'muted' : 'on'}`;
    case 'dark': return now ? 'dark mode on' : 'light mode on';
    case 'shown': return `${s.name.toLowerCase()} ${now ? 'shown' : 'hidden'}`;
    case 'switch': return `${s.name} ${now ? 'on' : 'off'}`;
    case 'mouse': return `the mouse speed at ${now} of 20`;
    default: return `${s.name} ${now}`;
  }
}

/** The windows of these steps: by name, or how many. */
function moved(steps) {
  const all = new Map(steps.flatMap((s) => s.was.map((w) => [w.id, w.name])));
  return all.size > 3 ? count(all.size, 'window') : list([...all.values()]);
}
/** What went into a calendar or a list, by number only: what it says there is nobody's business here. */
const into = (g) => { const [s] = g, n = g.reduce((all, x) => all + x.n, 0); return s.to === 'calendar' ? { n, what: count(n, 'date'), place: 'your calendar' } : { n, what: s.id === 'tasks' ? count(n, 'task') : count(n, 'entry', 'entries'), place: s.id === 'tasks' ? 'your tasks' : `“${short(s.name)}”` }; };
const kept = (s) => `the ${s.what} “${short(s.name)}”`;

/** "Renamed 12 files in Photos" for each kind of thing. @param name (folder) => what to call it */
function gist(steps, name = path.basename) {
  const files = (g, p) => (g.length === 1 ? `“${base(g[0][p])}”` : count(g.length, 'file'));
  return groups(steps.filter((s) => !s.failed)).map((g) => {
    const [s] = g, one = g.length === 1;
    switch (s.op) {
      case 'move': return s.how === 'rename' ? (one ? `Renamed “${base(s.from)}” to “${base(s.to)}”` : `Renamed ${files(g, 'to')} in ${name(path.dirname(s.to))}`) : `Moved ${files(g, 'to')} to ${name(path.dirname(s.to))}`;
      case 'made': return s.how === 'copy' ? `Copied ${files(g, 'to')} to ${name(path.dirname(s.to))}` : `${s.how === 'zip' ? 'Zipped into' : 'Made'} ${files(g, 'to')} in ${name(path.dirname(s.to))}`;
      case 'folder': return `Made ${one ? `the folder “${base(s.to)}”` : count(g.length, 'folder')}`;
      case 'bin': return `Put ${files(g, 'from')} in the Recycle Bin`;
      case 'doc': return `Changed “${base(s.file)}”`;
      case 'office': return `Changed “${short(s.title)}”`;
      case 'field': return `Filled in ${count(g.length, 'box', 'boxes')} in ${title(s.title)}`;
      case 'typed': return `Typed in ${title(s.title)}`;
      case 'added': return `Added ${into(g).what} to ${into(g).place}`;
      case 'setting': case 'self': return `Changed ${settingsOf(g)}`;
      case 'calendar': return one ? calendar[s.how] : `${g.length} calendar changes`;
      case 'tasks': return s.made?.length ? `Added ${count(s.made.length, 'task')}` : s.gone?.length ? `Deleted ${count(s.gone.length, 'task')}` : 'Changed your tasks';
      case 'window': return `Opened ${list(g.map((x) => title(x.title)))}`;
      case 'pc': return list(g.map((x, i) => (i ? switched(x) : upper(switched(x)))));
      case 'windows': return `Moved ${moved(g)}`;
      case 'own': return `Deleted ${list(g.map(kept))}`;
      case 'page': return `Went to ${list([...new Set(g.map((x) => x.name))].slice(0, 3))}`;
      case 'acts': return `Worked in ${title(s.title)}`;
      default: return `Did, with your okay: ${list(g.map((x) => x.what))}`;
    }
  });
}

/** How things are after undoing these steps. */
function restored(steps) {
  return groups(steps).map((g) => {
    const [s] = g, one = g.length === 1, are = one ? 'is' : 'are';
    const file = (p) => (one ? `“${base(s[p])}”` : count(g.length, 'file'));
    switch (s.op) {
      case 'move': return s.how === 'rename' ? `${file('from')} ${one ? 'has its' : 'have their'} old name${one ? '' : 's'} back` : `${file('from')} ${are} back where ${one ? 'it was' : 'they were'}`;
      case 'made': return `${file('to')} ${are} in the Recycle Bin`;
      case 'folder': return `the new folder ${one ? `“${base(s.to)}” is` : 's are'} gone`.replace('folder s', 'folders');
      case 'bin': return `${file('from')} ${are} back from the Recycle Bin`;
      case 'doc': return `“${base(s.file)}” is as it was`;
      case 'office': return `“${short(s.title)}” is as it was`;
      case 'field': return `${count(g.length, 'box', 'boxes')} in ${title(s.title)} ${one ? 'reads' : 'read'} as before`;
      case 'added': return `the ${into(g).n === 1 ? into(g).what.slice(2) : into(g).what} ${into(g).n === 1 ? 'is' : 'are'} out of ${into(g).place} again`;
      case 'typed': return `what I typed in ${title(s.title)} is gone`;
      case 'setting': case 'self': return `${settingsOf(g)} ${alone(g) ? 'is' : 'are'} as before`;
      case 'calendar': return one ? { add: 'the new event is gone', change: 'the calendar event is back as before', delete: 'a copy of the event is back without guests' }[s.how] : `${g.length} calendar changes reversed`;
      case 'tasks': return 'your task list is as before';
      case 'pc': return list(g.map((x) => switched(x, true)));
      case 'windows': {
        const alone = new Set(g.flatMap((x) => x.was.map((w) => w.id))).size === 1;
        return `${moved(g)} ${alone ? 'is back where it was' : 'are back where they were'}`;
      }
      case 'own': return `${list(g.map(kept))} ${are} back`;
      default: return `${list(g.map((x) => title(x.title)))} ${are} closed`;
    }
  });
}

/** And after doing them once more. */
const redone = (steps) => gist(steps).map((s) => s.charAt(0).toLowerCase() + s.slice(1));

/** Why some of it stays, each reason once: [{ step, why }] to sentences without a full stop. */
function reasons(left) {
  const by = new Map();
  for (const { step, why } of left) by.set(`${step.op} ${why.replace(/“[^”]*”/g, '“”')}`, [...(by.get(`${step.op} ${why.replace(/“[^”]*”/g, '“”')}`) || []), why]);
  return [...by.values()].map((w) => (w.length === 1 ? w[0] : `${w[0]}, and ${w.length - 1} more like it`));
}

module.exports = { gist, restored, redone, reasons, short, list, count, title, upper, money, base };
