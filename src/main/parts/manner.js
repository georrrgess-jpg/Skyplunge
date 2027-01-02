'use strict';
// How texts are to read for this user: the lasting choices of level, dialect and tone, for always or for one program.
// They are kept as one setting with nothing in it but keys from ../manner/lists.js and the names of programs, and are
// read by the rewriter, by what Bob writes himself and by the live typing. What is wished for one text only is not
// taken here: the rewriter and the live typing keep that with the text.
const manner = require('../manner');
const { tongueOf } = require('../text/tongue');
const pack = require('../packs/manner');

const PROGRAM = /^[\w .+-]{1,40}$/;
const SOON_MS = 90e3; // "stop that" and "go back to normal" mean a choice only straight after it
const SAME = { outlookweb: 'outlook', word365: 'word' }; // one program for the user, two for Windows
const CALLED = { outlook: 'Outlook', gmail: 'Gmail', word: 'Word', gdocs: 'Google Docs', slack: 'Slack', teams: 'Teams', whatsapp: 'WhatsApp', notepad: 'Notepad', powerpoint: 'PowerPoint', discord: 'Discord', linkedin: 'LinkedIn', notion: 'Notion', onenote: 'OneNote', telegram: 'Telegram', excel: 'Excel', web: 'the browser' };
const MAIL = ['outlook', 'gmail'];
const THEIRS = /^(?:(?:(?:all|everything|any)(?: of)? )?(?:my |the )?(?:texts?|writing|documents?|letters?|papers?|notes?|posts?|replies)|this|)$/i, MAILS = /^(?:(?:all|any)(?: of)? )?(?:my |the )?(?:e-?mails?|mails?)$/i;
const ABOUT = /\b(?:writ\w*|texts?|spelling|english|dialect|level|tone|style|choices?)\b/i;

/** All that is set for one program ends: "write normally in Word again", "forget how you write in Word". */
const THERE = /^(?:(?:please|now|ok(?:ay)?) )*(?:write normally|write (?:as|how|the way) you (?:like|want)|forget (?:how|the way)\b(?=.*\b(?:writ\w*|texts?|mails?|letters?)\b).*?) (in \S+(?: \S+){0,2}?)(?: again| any ?more)?[.!]*$/i;
/** "What do you know about how I want my texts?": only when something is set, otherwise his memory answers. */
const KNOWN = /^what do you (?:remember|know) about (?:how|the way) (?:i write|(?:i want |you write )?(?:my |for me|the )?(?:texts|mails|letters)?.{0,20})[?.!]*$/i;

module.exports = (ctx) => {
  const { agent, settings, talk } = ctx;
  let ended = null; // what was ended last, for "bring it back"
  let fresh = null; // { before, at }: the choice of a moment ago
  const nameOf = (app) => CALLED[app] || app.replace(/^./, (c) => c.toUpperCase());
  const appNow = () => { try { const app = agent?.appInFront?.() || ''; return SAME[app] || app; } catch { return ''; } };

  /** One lasting choice, cleaned. `dialects` has one for each language: who writes Canadian French may write British English. */
  function clean(raw) {
    const c = manner.clean(raw), tongues = {};
    delete c.change;
    for (const key of [...Object.values(raw?.dialects || {}), c.dialect]) if (manner.dialectOf(key)) tongues[key.slice(0, 2)] = key;
    const all = Object.values(tongues);
    if (!c.dialect && all.length) c.dialect = all.at(-1);
    return all.length > 1 ? { ...c, dialects: tongues } : c;
  }
  const kept = () => {
    const all = settings.get('manner') || {}, programs = {};
    for (const [name, choice] of Object.entries(all.programs || {})) {
      const c = clean(choice);
      if (PROGRAM.test(name) && Object.keys(c).length) programs[name] = c;
    }
    return { always: clean(all.always), programs };
  };
  const keep = (all) => settings.set({ manner: all });
  const held = ({ always, programs } = kept()) => Object.keys(always).length + Object.keys(programs).length > 0;
  const fits = (c, tongue) => {
    const key = tongue ? c.dialects?.[tongue] || (c.dialect?.startsWith(tongue) ? c.dialect : '') : c.dialect;
    return { ...c, dialect: key || undefined };
  };

  /**
   * What holds for a text. Said now goes before what was chosen for this text, that before the program, that before always.
   * @param o open: false for a wish such as "friendlier", which a lasting level has nothing to do with; tongue: the language of the text
   */
  function inForce({ app, said = {}, text = {}, open = true, tongue = '' } = {}) {
    const all = kept(), choice = {}, from = {}, where = app === undefined ? appNow() : SAME[app] || app;
    const take = (some, by, lasting) => {
      for (const [k, v] of Object.entries(manner.clean(some))) if (!(k in choice) && (!lasting || k === 'dialect' || open)) (choice[k] = v), (from[k] = by);
    };
    take(said, 'said');
    take(text, 'text');
    if (Object.hasOwn(all.programs, where)) take(fits(all.programs[where], tongue), 'program', true);
    take(fits(all.always, tongue), 'always', true);
    return { choice, from };
  }

  /** @returns what there is now, or null when the program is not known */
  function set(choice, { hold = 'always', program = '', tongue = '' } = {}) {
    const all = kept(), to = hold === 'program' ? SAME[program] || program || appNow() : '', add = manner.clean(choice, { ends: true });
    delete add.change;
    if (hold === 'program' && !PROGRAM.test(to)) return null;
    const old = (to ? Object.hasOwn(all.programs, to) && all.programs[to] : all.always) || {}, tongues = { ...old.dialects, ...(old.dialect && { [old.dialect.slice(0, 2)]: old.dialect }) };
    if (add.dialect) (delete tongues[add.dialect.slice(0, 2)], (tongues[add.dialect.slice(0, 2)] = add.dialect)); // the newest one last
    else if ('dialect' in add) for (const t of Object.keys(tongues)) if (!tongue || t === tongue) delete tongues[t];
    const next = clean({ ...Object.fromEntries(Object.entries({ ...old, ...add }).filter(([, v]) => v)), dialect: add.dialect || Object.values(tongues).at(-1), dialects: tongues });
    if (to) Object.keys(next).length ? (all.programs[to] = next) : delete all.programs[to];
    else all.always = next;
    keep(all);
    return view();
  }
  const inWords = (c) => manner.inWords({ ...c, dialect: undefined }).split(', ').concat(Object.values(c.dialects || (c.dialect ? { x: c.dialect } : {})).map(manner.say)).filter(Boolean).join(', ');
  const list = () => {
    const { always, programs } = kept();
    return [...(Object.keys(always).length ? [{ id: 'always', name: `how I write for you (${inWords(always)})`, choice: always }] : []), ...Object.entries(programs).map(([app, c]) => ({ id: `program:${app}`, name: `how I write in ${nameOf(app)} (${inWords(c)})`, choice: c }))];
  };
  function drop(id) {
    const all = kept();
    ended = structuredClone(all);
    fresh = null;
    if (id === 'always') all.always = {};
    else delete all.programs[String(id).replace(/^program:/, '')];
    keep(all);
  }
  function restore() {
    if (ended) keep(ended);
    ended = null;
  }
  const view = () => ({ ...kept(), levels: manner.LEVELS, dialects: manner.DIALECTS, tones: manner.TONES });
  /** A text that Bob wrote himself: the sure words of the dialect that holds are put right, or of the one named in the wish that he is at. */
  function finish(text, { app, said = agent?.running ? pack.wished(agent.goal?.text) : {} } = {}) {
    if (!text || (!said.dialect && !held())) return text;
    const { dialect } = inForce({ app, said, tongue: said.dialect ? '' : tongueOf(text) || '' }).choice;
    return dialect ? manner.swap(text, dialect).text : text;
  }

  // --- by voice --------------------------------------------------------------------------------------------
  const big = (s) => s.replace(/^./, (c) => c.toUpperCase());
  function told() {
    const { always, programs } = kept(), lines = [];
    if (Object.keys(always).length) lines.push(`${big(inWords(always))}.`);
    for (const [app, c] of Object.entries(programs)) lines.push(`In ${nameOf(app)}: ${inWords(c)}.`);
    return lines.length ? lines.join(' ') : 'Nothing is set. Each text keeps its own level and dialect, until you say something like “always write in British English”.';
  }
  function hold(r, apps) {
    const before = kept(), what = manner.inWords({ ...r.choice, change: undefined });
    for (const app of apps.length ? apps : ['']) if (!set(r.choice, { hold: app ? 'program' : 'always', program: app })) return 'I can’t tell which program is in front. Say it with its name, like “in Outlook, write formally”.';
    fresh = { before, at: Date.now() };
    const where = apps.map(nameOf).join(' and '), only = r.choice.dialect && !/^en/.test(r.choice.dialect) ? ` That is for ${manner.dialectOf(r.choice.dialect).name.replace(/^.* (?=\p{Lu})/u, '')} texts.` : '';
    return apps.length ? `In ${where}, ${what} from now on.${only}` : `From now on, ${what}.${only} Say “stop that” to end it.`;
  }
  function end(r, apps) {
    const before = kept(), was = r.was || {}, keys = Object.keys(was);
    const had = (c) => keys.filter((k) => (k === 'dialect' ? Object.values(c.dialects || { x: c.dialect }).includes(was[k]) : c[k] === was[k]));
    const places = [...(had(before.always).length && !apps.length ? [''] : []), ...Object.keys(before.programs).filter((app) => (!apps.length || apps.includes(app)) && had(before.programs[app]).length)];
    if (!places.length) return held(before) ? `That isn’t set. What is: ${told()}` : 'That isn’t set, so there is nothing to end.';
    for (const app of places) set(Object.fromEntries(had(app ? before.programs[app] : before.always).map((k) => [k, null])), { hold: app ? 'program' : 'always', program: app, tongue: was.dialect?.slice(0, 2) });
    (ended = before), (fresh = null);
    return held() ? `Done. Still set: ${told()}` : 'Done. Each text keeps its own level and dialect again.';
  }
  /** @param one only the choice of a moment ago, for "stop that"; "write normally again" ends them all */
  function away(one) {
    const now = kept();
    (ended = now), keep(one && fresh ? fresh.before : { always: {}, programs: {} });
    fresh = null;
    return held() ? `Done. Still set: ${told()}` : 'Done. Each text keeps its own level and dialect again.';
  }
  talk?.use?.({
    order: 8.06, // behind the live typing, which has the first word while it types, and before the numbers on the screen ("grade 6")
    match(text, { running, wasAsked } = {}) {
      if (wasAsked) return null;
      const care = running ? 'certain' : 'soon', does = (run) => ({ care, run: async () => ({ answer: run() }) });
      if (held() && KNOWN.test(text) && /\b(?:i write|you write|texts|mails|letters)\b/i.test(text)) return does(told);
      const there = held() && THERE.exec(text), app = there && manner.read(`stop writing at grade 6 ${there[1]}`)?.program, at = app === 'this' ? appNow() : app;
      if (there) return at && kept().programs[at] ? does(() => (drop(`program:${at}`), held() ? `Done. Still set: ${told()}` : 'Done. Each text keeps its own level and dialect again.')) : null;
      const r = manner.read(text);
      if (!r || r.doubt || manner.deceives(text)) return null;
      if (r.asks) return r.asks === 'manner' ? does(told) : null;
      const soon = fresh && Date.now() - fresh.at < SOON_MS;
      if (r.off && !r.was) return held() && (soon || ABOUT.test(text)) ? does(() => away(soon && !ABOUT.test(text))) : null;
      if (!r.hold || r.hold === 'once' || r.sentences) return null;
      if (!THEIRS.test(r.left) && !MAILS.test(r.left)) return null;
      const choice = manner.clean(r.choice);
      if (!r.off && r.step && !choice.level) choice.level = r.step < 0 ? 'simple' : 'professional';
      if (!r.off && !Object.keys({ ...choice, change: undefined }).some((k) => choice[k] && k !== 'change')) return null;
      const apps = r.program ? [r.program === 'this' ? appNow() : r.program] : MAILS.test(r.left) ? MAIL : [];
      return does(() => (r.off ? end(r, r.program ? apps : []) : hold({ choice }, apps)));
    },
  });

  /** "Stop that" never reaches the skills, as it stops whatever goes on. With nothing going on it is about the choice of a moment ago, see ./sense.js. */
  const stopped = (text) => (fresh && Date.now() - fresh.at < SOON_MS && /\b(?:that|it|this)\b/i.test(text) ? { answer: away(true), voice: '' } : null);
  const api = { inForce, set, list, drop, restore, view, finish, told, stopped };
  pack.manner = api;
  return api;
};
