'use strict';
// What the Writing page shows and sets of how texts read: the lasting choices, for always and for single programs, one
// example for each level, and a text of their own to try them on. All of it happens on this PC and costs nothing.
const manner = require('./manner');
const { programName } = require('./window-picture');

// The same small story six times, so that one sees what a level does. The words that a dialect changes are in all of them.
const SAMPLES = {
  plain: 'The town center has a new library. The rooms have three colors. You can sit and read there. It is free.',
  simple: 'The new library in the town center is open. Each floor has its own color, so you find your way fast. It is free to read there.',
  everyday: 'The new library in the town center is open at last. Each floor has its own color, which makes it easy to find your way, and reading there costs nothing.',
  professional: 'The new library in the town center is now open to the public. Each of its three floors is organized by color, and admission is free of charge.',
  academic: 'The library recently opened in the town center organizes its collection by color, an arrangement that is intended to help visitors orient themselves. Admission is free of charge.',
  expert: 'The new central library replaces conventional signage with color-coded zoning of its open stacks, organized by subject across three floors, and levies no admission charge.',
};
const NEAR = ['plain', 'plain', 'plain', 'plain', 'simple', 'simple', 'everyday', 'everyday', 'everyday', 'professional', 'professional', 'professional', 'professional']; // for a school grade
/** Programs that are offered by name; any other one is there once something was chosen for it in front of it. */
const KNOWN = { word: 'Word', outlook: 'Outlook', gmail: 'Gmail', gdocs: 'Google Docs', outlookweb: 'Outlook in the browser', powerpoint: 'PowerPoint', gslides: 'Google Slides', onenote: 'OneNote', notepad: 'Notepad', lowriter: 'LibreOffice Writer', teams: 'Teams', slack: 'Slack', whatsapp: 'WhatsApp', discord: 'Discord', linkedin: 'LinkedIn', notion: 'Notion' };
const LONGEST = 6000; // letters of a text to try
const FAULTS = {
  long: (n) => (n === 1 ? 'One sentence is very long' : `${n} sentences are very long`), chain: (n) => (n === 1 ? 'One sentence strings several together' : `${n} sentences string several together`),
  splice: (n) => (n === 1 ? 'A comma stands where a sentence ends' : `At ${n} places a comma stands where a sentence ends`), alike: () => 'Several sentences begin alike', even: () => 'Several sentences are of one length',
  empty: (n) => (n === 1 ? 'One phrase says nothing' : `${n} phrases say nothing`),
};

module.exports = (ctx) => {
  const part = () => ctx.parts?.manner, { settings } = ctx;
  const named = (app) => KNOWN[app] || programName(app);
  function view() {
    const all = part()?.view();
    if (!all) return null;
    const { always, programs, levels, dialects, tones } = all;
    // One dialect for each language; an older choice has only the one.
    const own = always.dialects || (always.dialect ? { [always.dialect.slice(0, 2)]: always.dialect } : {});
    const first = sample({ level: always.level, dialect: own.en }).text;
    return {
      sample: first, always: { ...always, dialects: own }, offers: { levels, dialects, tones },
      programs: Object.entries(programs).map(([key, choice]) => ({ key, name: named(key), choice })).sort((a, b) => a.name.localeCompare(b.name)),
      known: Object.entries(KNOWN).filter(([key]) => !programs[key]).map(([key, name]) => ({ key, name })),
      no: (settings.get?.('mannerNo') || []).map((key) => manner.say(key)),
    };
  }
  function sample({ level, dialect } = {}) {
    const l = manner.levelOf(level), text = SAMPLES[l?.grade ? NEAR[l.grade] : l?.key || 'everyday'];
    return { text: manner.dialectOf(dialect)?.tongue === 'en' ? manner.swap(text, dialect).text : text };
  }
  const program = (v) => (typeof v === 'string' && /^[\w .+-]{1,40}$/.test(v) ? v : '');
  return {
    view,
    set({ choice, app, tongue } = {}) { // `tongue`: which language's dialect ends, when it is null
      const at = program(app);
      if (app && !at) return view();
      part()?.set(choice, { hold: at ? 'program' : 'always', ...(at && { program: at }), ...(/^[a-z]{2}$/.test(tongue) && { tongue }) });
      return view();
    },
    drop({ app } = {}) {
      if (program(app)) part()?.drop(`program:${app}`);
      return view();
    },
    /** After a no he does not offer it again. They can take that back. */
    offer() {
      settings.set?.({ mannerNo: [] });
      return view();
    },
    sample,
    /** A text of their own: how it reads now, what is not well built, and the same in a dialect. Nothing of it is kept. */
    taste({ text, dialect } = {}) {
      const s = typeof text === 'string' ? text.slice(0, LONGEST) : '', measured = s.trim() ? manner.level(s) : null, tongue = measured?.tongue || manner.dialect(s)?.key.slice(0, 2) || 'en';
      if (!s.trim()) return { measured: null, notes: [], text: '' };
      const count = {};
      for (const f of manner.faults(s)) count[f.kind] = (count[f.kind] || 0) + 1;
      const fits = manner.dialectOf(dialect)?.tongue === tongue, swapped = fits ? manner.swap(s, dialect) : null;
      return { measured, tongue, notes: Object.entries(count).filter(([k]) => FAULTS[k]).map(([k, n]) => FAULTS[k](n)).slice(0, 3), was: s, text: swapped?.text || s, changed: !!swapped && swapped.text !== s };
    },
  };
};
module.exports.SAMPLES = SAMPLES;
