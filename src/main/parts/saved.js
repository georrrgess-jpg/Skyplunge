'use strict';
// Deleting what Bob has just saved, whatever it is and wherever he keeps it. Each part has its own words for its own
// things, but "delete that" does not say which: so all that he has kept is looked at here, the newest first.
// A thing only counts as deleted once it is no longer there.
const fs = require('fs');
const path = require('path');
const { understand } = require('../saved');
const { toYou } = require('../memory/facts');
const bin = require('../undo/bin');
const pack = require('../packs/saved');

const NAMES = { 'carry-over': 'the way I fill', 'carry-batch': 'the', plainly: 'what I learned about how you say things,', craft: 'my notes on', traces: 'what I put into another program,', ears: 'what I learned about when you talk to me', aides: 'the project with the AIs', goals: 'the goal', projects: 'what I knew about the project', critic: 'my verdict on', taste: 'my note on your taste', trips: 'the saved trip', detective: 'the saved question', ring: 'the counts of your ring', quicker: 'which buttons you press', pace: 'how long my jobs take', lately: 'which pages you opened', typed: 'the unfinished typing', browserlink: 'the saved browser item', manuscript: 'the review of your long text', signature: 'your signature', programs: 'what I knew about the program', calendar: 'the calendar event', movies: 'the movie night preferences', writing: 'the writing preferences', proof: 'the words of the proofreader', template: 'the template', dinner: 'the dinner planner', paper: 'the morning paper', earlier: 'the earlier job', offer: 'what I learned about offers', job: 'the unfinished job', fact: 'what I remembered', setup: 'the setup', routine: 'the routine', rule: 'the rule', spelling: 'the spelling', lesson: 'the correction', playlist: 'the playlist', monitor: 'the monitor’s name', deck: 'the deck', guide: 'the study guide', sheet: 'the worksheet', tutorial: 'the tutorial', lab: 'the picture', task: 'the task', widget: 'the card', evidence: 'the table from your files', marks: 'the marks of that text', 'compare-tabs': 'the saved comparison', webtable: 'the table from that website', game: 'the game notes', documents: 'the document from your list', recipe: 'the recipe', filling: 'the list', photos: 'what I noted about your photos', manner: 'how I write for you' };
const SAVES = /\b(?:sav(?:e|ed|ing)|export(?:ed)?|screen ?shots?|download(?:ed)?|(?:made|make|creat(?:e|ed)|wr(?:ite|ote)|new) .{0,40}\b(?:file|document|pdf|folder|note|letter)|write (?:it|that|this) down)\b/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cut = (s, n = 70) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

module.exports = (ctx) => {
  const { app, agent, talk, settings, home, input } = ctx, parts = () => ctx.parts || {};
  const asks = async (page, name, value) => home?.ask?.(page, name, value);

  /**
   * Everything he keeps, by kind: all() of [{ id, name, at }], drop(id), and back(id) where there is a way back.
   * ids() where all() copies whole things or puts them in words: this is looked through with every sentence, and the
   * things themselves are only needed when one of them is new.
   */
  const KEPT = {
    manner: { all: () => parts().manner?.list?.() || [], drop: (id) => parts().manner.drop(id), back: () => parts().manner.restore() },
    browserlink: { quiet: true, all: () => parts().browserlink?.list?.() || [], drop: (id) => parts().browserlink.drop(id) },
    manuscript: { all: () => parts().manuscript?.list?.() || [], drop: (id) => parts().manuscript.drop(id) },
    signature: { quiet: true, all: () => parts().pdf?.list?.() || [], drop: () => parts().pdf.drop() }, // “delete that” never means it, “delete my signature” does
    craft: { quiet: true, all: () => parts().craft?.list?.().map((p) => ({ id: p.id, name: `how I made “${p.title}”` })) || [], drop: (id) => parts().craft.drop(id) }, // the files stay
    critic: { quiet: true, all: () => parts().critic?.list?.() || [], drop: (id) => parts().critic.drop(id) }, // goes with the thing too, when that is deleted
    taste: { quiet: true, all: () => parts().critic?.taste.list() || [], drop: (id) => parts().critic.taste.drop(id) },
    aides: { all: () => parts().aides?.list?.() || [], drop: (id) => parts().aides.drop(id) }, // the files of the project stay
    goals: { all: () => parts().goals?.list?.() || [], drop: (id) => parts().goals.drop(id), back: () => parts().goals.restore() }, // its open tasks go along, the files that were made stay
    traces: { quiet: true, all: () => parts().craft?.traces?.() || [], drop: (id) => parts().craft.dropTrace(id) }, // his scripts and switches in other programs
    programs: { quiet: true, all: () => parts().programs?.list?.() || [], drop: (id) => parts().programs.drop(id) },
    projects: { quiet: true, all: () => parts().projects?.list?.() || [], drop: (id) => parts().projects.drop(id) }, // only that he knows them; the projects stay
    calendar: { all: () => parts().calendar?.list(), drop: (id) => parts().calendar.drop(id) },
    movies: { all: () => parts().movies?.list(), drop: (id) => parts().movies.drop(id) },
    writing: { all: () => parts().writing?.list(), drop: (id) => parts().writing.drop(id) },
    proof: { quiet: true, all: () => parts().proof?.list?.(), drop: (id) => parts().proof.drop(id) },
    template: { all: () => parts().templates?.list?.(), drop: (id) => parts().templates.drop(id), back: () => parts().templates.restore() },
    dinner: { all: () => parts().dinner?.list(), drop: (id) => parts().dinner.drop(id) },
    recipe: { all: () => parts().dinner?.recipes?.(), drop: (id) => parts().dinner.forget(id), back: () => parts().dinner.restore() },
    filling: { quiet: true, all: () => parts().finish?.list?.(), drop: (id) => parts().finish.drop(id) }, // kept by itself, so “delete that” is about something else
    paper: { all: () => parts().paper?.list(), drop: (id) => parts().paper.drop(id) },
    // The last five of the Documents page are noted by themselves, so “delete that” never means them; “delete the last document from my list” does.
    documents: { quiet: true, all: () => parts().documents?.list?.() || [], drop: (id) => parts().documents.drop(id) },
    evidence: { all: () => parts().evidence?.list(), drop: (id) => parts().evidence.drop(id) },
    // Noted by themselves so that coming back is free: “delete that” never means them.
    marks: { quiet: true, all: () => parts().marks?.list?.() || [], drop: (id) => parts().marks.drop(id) },
    trips: { all: () => parts().trips?.list?.() || [], drop: (id) => parts().trips.drop(id) },
    detective: { all: () => parts().detective?.list?.() || [], drop: (id) => parts().detective.drop(id) },
    'compare-tabs': { all: () => parts()['compare-tabs']?.list?.() || [], drop: (id) => parts()['compare-tabs'].drop(id) },
    webtable: { all: () => parts().webtable?.list?.() || [], drop: (id) => parts().webtable.drop(id), back: (x) => parts().webtable.restore(x) },
    // Learnt by itself with each yes, so “delete that” never means them; “forget how you fill Expenses” does. What was written stays.
    'carry-over': { quiet: true, all: () => parts()['carry-over']?.list?.().filter((x) => x.kind === 'way') || [], drop: (id) => parts()['carry-over'].drop(id), back: () => parts()['carry-over'].restore() },
    'carry-batch': { quiet: true, all: () => parts()['carry-over']?.list?.().filter((x) => x.kind === 'batch') || [], drop: (id) => parts()['carry-over'].drop(id) },
    game: { all: () => parts().sidekick?.list(), drop: (id) => parts().sidekick.drop(id) },
    fact: {
      ids: () => parts().memory?.memory?.items,
      all: () => parts().memory?.memory?.items.map((f) => ({ id: f.id, name: toYou(f.text), at: f.at, raw: f.text })),
      drop(id) {
        const { memory, skill } = parts().memory, was = memory.items.at(-1);
        // Straight after it was kept, what it had taken the place of comes back.
        if (!(memory.last?.how === 'added' && was?.id === id && memory.undo())) memory.remove([id]);
        skill?.changed?.();
      },
      back: (x) => parts().memory.memory.add(x.raw),
    },
    setup: { ids: () => parts().spaces?.store?.items.map((s) => ({ id: s.id, at: s.changed || s.made })), all: () => parts().spaces?.store?.items.map((s) => ({ id: s.id, name: s.name, at: s.changed || s.made, raw: structuredClone(s) })), drop: (id) => parts().spaces.store.remove(id), back: (x) => parts().spaces.store.bring(x.raw) },
    routine: { ids: () => parts().skills?.store?.items.filter((s) => s.from !== 'ready'), all: () => parts().skills?.store?.items.filter((s) => s.from !== 'ready').map((s, at) => ({ id: s.id, name: s.name, at: s.made, raw: { skill: structuredClone(s), at } })), drop: (id) => parts().skills.store.remove(id), back: (x) => parts().skills.store.putBack(x.raw) },
    rule: { all: () => parts().rules?.store?.rules.map((r) => ({ id: r.id, name: r.name, at: r.made })), drop: (id) => parts().rules.rules.remove(id), back: () => parts().rules.rules.restore?.() },
    lesson: { all: () => parts().learned?.book?.list.map((l) => ({ id: l.id, name: l.ask, at: l.at })), drop: (id) => parts().learned.book.remove(id), back: () => parts().learned.book.undo() },
    spelling: {
      all: () => Object.entries(settings.get('spellings') || {}).map(([id, name]) => ({ id, name })),
      drop: (id) => settings.set({ spellings: Object.fromEntries(Object.entries(settings.get('spellings') || {}).filter(([k]) => k !== id)) }),
      back: (x) => settings.set({ spellings: { ...settings.get('spellings'), [x.id]: x.name } }),
    },
    playlist: { all: () => parts().music?.playlists?.items?.map((p) => ({ id: p.id, name: p.name })), drop: (id) => parts().music.forget(id) },
    monitor: {
      all: () => parts().desk?.monitors?.kept.names.map((n) => ({ id: n.name, name: n.name, raw: n })),
      drop: (id) => parts().desk.monitors.keep({ names: parts().desk.monitors.kept.names.filter((n) => n.name !== id) }),
      back: (x) => parts().desk.monitors.keep({ names: [...parts().desk.monitors.kept.names, x.raw] }),
    },
    // What was made of their photos by itself, while they were away. The photos themselves are not Bob's to delete.
    photos: { quiet: true, all: () => parts().photos?.list?.() || [], drop: (id) => parts().photos.drop(id) },
    deck: { all: () => parts().study?.decks?.decks.filter((d) => !d.example).map((d) => ({ id: d.id, name: d.name, at: d.made })), drop: (id) => parts().study.decks.remove(id), back: () => parts().study.decks.undo() },
    guide: { all: () => parts()['study-guides']?.guides?.all.map((g) => ({ id: g.id, name: g.title, at: g.made })), drop: (id) => asks('guides', 'remove', id), force: (id) => parts()['study-guides'].guides.remove(parts()['study-guides'].guides.get(id)), back: () => parts()['study-guides'].guides.undo() },
    sheet: { all: () => parts().sheets?.sheets?.all.map((s) => ({ id: s.id, name: s.title, at: s.made })), drop: (id) => asks('sheets', 'remove', id), force: (id) => parts().sheets.sheets.remove(parts().sheets.sheets.get(id)), back: () => parts().sheets.sheets.undo() },
    tutorial: { all: () => [...(parts().tutorials?.store?.items?.values?.() || [])].map((t) => ({ id: t.id, name: t.title, at: t.made })), drop: (id) => parts().tutorials.store.remove(id), back: () => parts().tutorials.store.putBack() },
    // Only one from before he was started: in this session "delete that" is about something else, and "forget the unfinished job" does it.
    job: { all: () => [parts().long?.unfinished?.()].filter((j) => j && !j.here).map((j) => ({ id: j.since, name: j.wish, at: j.since })), drop: () => parts().long.drop() },
    typed: { all: () => [parts()['live-typing']?.left?.()].filter((j) => j && !j.here), drop: () => parts()['live-typing'].forget() }, // the rest of a text that he was stopped at, likewise
    // Counted by itself and nothing they have asked for, so it is never what "delete that" is about; see parts/forward.js.
    offer: { all: () => parts().forward?.offers?.list(), drop: (id) => parts().forward.offers.forget(id), theirs: true },
    lab: { all: () => parts().lab?.kept?.made.map((x) => ({ id: x.id, name: x.name, at: x.at })), drop: (id) => asks('lab', 'remove', id), force: (id) => parts().lab.kept.remove(id), back: () => parts().lab.kept.undo() },
    // These two have good words of their own for "delete it".
    task: { ids: () => parts().tasks?.inside?.list?.items || parts().tasks?.list?.(), all: () => parts().tasks?.list?.().map((t) => ({ id: t.id, name: t.title, at: t.made })), theirs: true },
    widget: { all: () => parts().widgets?.inside?.store?.items?.map((w) => ({ id: w.id, name: w.title })), theirs: true },
  };
  // Only seconds by the kind of a job; they are gone with one word, and never what "delete that" is about.
  KEPT.pace = { all: () => (Object.keys(parts().crew?.pace?.kept || {}).length ? [{ id: 'pace', name: 'how long my jobs take' }] : []), drop: () => parts().crew.pace.forget(), quiet: true };
  // How often they pressed a button that has keys of its own: counted by itself, so “delete that” never means it either.
  KEPT.quicker = { all: () => parts().quicker?.list?.() || [], drop: (id) => parts().quicker.drop(id), quiet: true };
  // Which pages of his window were opened last, by name and time: it orders his list, and nobody asked for it either.
  KEPT.lately = { all: () => (Object.keys(parts().start?.used?.pages || {}).length ? [{ id: 'lately', name: 'which pages you opened' }] : []), drop: () => parts().start.used.forget(), quiet: true };
  // What "I wasn't talking to you" and "yes, you" have taught him: a dozen numbers, no words. He notes it by himself.
  KEPT.ears = { all: () => parts().ears?.list?.() || [], drop: () => parts().ears.drop(), quiet: true };
  // Sentences of theirs that he now understands in his own words, or no longer reads that way. Noted by himself too.
  KEPT.plainly = { all: () => parts().plainly?.list?.() || [], drop: (id) => parts().plainly.drop(id), quiet: true };
  // How often each place of the ring at the mouse was used: numbers only.
  KEPT.ring = { all: () => (parts().ring?.counts?.total ? [{ id: 'ring', name: 'how often you used the ring' }] : []), drop: () => parts().ring.forget(), quiet: true };
  // How far his earlier jobs got. He notes that down by himself all the time, so "delete that" never means it (`quiet`).
  KEPT.earlier = { all: () => parts().recall?.kept?.(), drop: (id) => parts().recall.drop(parts().recall.get(id)), quiet: true };
  const listed = (kind) => {
    try {
      return (KEPT[kind].all() || []).map((x) => ({ ...x, kind }));
    } catch {
      return []; // that part did not start
    }
  };
  /** What tells one thing from another. A setup that was saved again under its name counts as new. */
  const key = (kind, x) => `${kind} ${x.id} ${kind === 'setup' ? x.at : ''}`;
  /** The keys of all that "delete that" can be about, as it is at this moment. Nothing is remembered from before, so nothing can be missed. */
  function keysNow() {
    const keys = new Set();
    for (const [kind, k] of Object.entries(KEPT)) {
      if (k.quiet) continue;
      try {
        for (const x of (k.ids || k.all)() || []) keys.add(key(kind, x));
      } catch {} // that part did not start
    }
    return keys;
  }

  // --- what is new since the last request --------------------------------------------------------
  let seen = null, anchor = null, before = { text: '', at: 0, wish: false }, tried = null, gone = null;
  const keyOf = (x) => key(x.kind, x);
  const all = (quiet = false) => Object.keys(KEPT).filter((k) => quiet || !KEPT[k].quiet).flatMap(listed);
  const fresh = (keys = keysNow()) => {
    if (!seen || ![...keys].some((k) => !seen.has(k))) return [];
    const came = all().filter((x) => !seen.has(keyOf(x))), now = Date.now();
    return came.map((x) => ({ ...x, at: x.at || now })).sort((a, b) => a.at - b.at);
  };
  const newest = () => fresh().at(-1) || anchor;
  const when = new Map(); // of things that do not say when they were kept
  talk.on('asked', (text) => {
    const keys = keysNow(), came = fresh(keys), wish = understand(text);
    for (const x of came) when.set(keyOf(x), x.at);
    // Between saving it and "delete it" nothing else may have come up, but trying to delete it.
    if (came.length) anchor = came.at(-1);
    else if (!before.wish) anchor = null;
    seen = keys;
    // While they still want the same thing gone, it is the request that saved it which counts.
    if (!(wish && before.wish)) tried = before;
    before = { text: String(text), at: Date.now(), wish: !!wish };
  });

  // --- files ----------------------------------------------------------------------------------------------
  const folder = (name) => { try { return app.getPath(name); } catch { return null; } };
  /** Files that came up during the request before this one, and what Bob noted down that he made. */
  async function filesOf(from) {
    const { journal, settled } = parts().undo?.inside || {}, out = new Map();
    await settled?.();
    const at = (file) => fs.promises.lstat(file).catch(() => null);
    for (const j of journal?.jobs || []) if (j.at >= from - 1000) for (const s of j.steps) if (s.op === 'made' && !s.failed && !s.undone && (await at(s.to))) out.set(s.to, { file: s.to, sure: !s.seen, at: s.time || j.at });
    for (const dir of ['documents', 'desktop', 'downloads', 'pictures'].map(folder).filter(Boolean).flatMap((d) => [d, path.join(d, 'Bob')])) {
      for (const e of (await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => [])).filter((x) => x.isFile() && !/^(?:[.~]|desktop\.ini$)|\.(?:tmp|crdownload|part|lnk)$/i.test(x.name)).slice(0, 4000)) {
        const file = path.join(dir, e.name), s = out.has(file) ? null : await at(file), born = s && (s.birthtimeMs || s.mtimeMs);
        if (born >= from - 1000) out.set(file, { file, sure: path.basename(dir) === 'Bob', at: born });
      }
    }
    return [...out.values()].sort((a, b) => b.sure - a.sure || b.at - a.at); // his own first
  }
  const agree = async (question) => {
    if (!agent.running) agent.halted = false; // an earlier stop is over
    return agent.askApproval(question);
  };
  /** The window that has a file open: "Letter.docx - Word", "Letter - Word". */
  const holder = (file) => {
    const { base, name } = path.parse(file), low = (s) => s.toLowerCase();
    return input.listWindows().find((w) => w.exe !== 'explorer' && [base, name].some((n) => low(w.title.replace(/^[*●•]\s*/, '')).startsWith(`${low(n)} - `) || low(w.title) === low(n)));
  };
  const there = (file) => fs.promises.lstat(file).then(() => true, () => false);
  /** Into the Recycle Bin. A program that holds it is closed first, if they agree. */
  async function throwAway({ file, sure }) {
    const name = path.basename(file), said = (answer, voice) => ({ answer, voice });
    // What he has just made himself goes at their word. Of anything else it is not certain that it is meant.
    const { yes, why } = sure ? { yes: true } : await agree(`Put “${cut(name)}” in the Recycle Bin?`);
    if (!yes) return why ? true : said('Okay, I’ll leave it.');
    const attempt = async (times) => {
      for (let i = 0; i < times; i++) {
        if (!(await there(file))) return true;
        const from = Date.now(), at = await bin.put(file).catch(() => null);
        if (!(await there(file))) return parts().undo?.inside?.done?.({ op: 'bin', from: file, at, time: from }, { text: `Delete ${name}`, said: `Put “${name}” in the Recycle Bin.` }), true;
        await sleep(300);
      }
      return false;
    };
    gone = null; // “put it back” is about the file from now on
    const done = said(`“${cut(name)}” is in the Recycle Bin. Say “put it back” if you want it again.`, 'It’s in the Recycle Bin.');
    if (await attempt(4)) return done;
    const w = holder(file);
    if (!w) return said(`Windows won’t let go of “${cut(name)}”: a program still has it open. Close that program, then say “delete it” once more.`);
    const program = w.title.split(/ [-–—] /).at(-1) || 'its program';
    const close = await agree(`“${cut(name)}” is still open in ${cut(program, 40)}. Close that window and delete it?`);
    if (!close.yes) return close.why ? true : said('Okay, it stays.');
    input.closeWindow(w.id);
    for (let i = 0; i < 20 && input.listWindows().some((x) => x.id === w.id); i++) await sleep(150);
    if (await attempt(5)) return done;
    return said(`${cut(program, 40)} still has “${cut(name)}” open; it may be asking about changes. Answer that, then say “delete it” once more.`);
  }

  // --- deleting ------------------------------------------------------------------------------------------------
  const isThere = (x) => listed(x.kind).some((y) => y.id === x.id);
  /** @returns whether it is really gone */
  async function drop(x) {
    const kept = KEPT[x.kind];
    await kept.drop(x.id);
    if (isThere(x) && kept.force) await kept.force(x.id);
    if (isThere(x)) return false;
    if (seen) for (const k of keysNow()) seen.add(k); // what came back in its place is not new
    if (anchor && anchor.id === x.id && anchor.kind === x.kind) anchor = null;
    gone = { x, request: talk.request || 0 };
    return true;
  }
  const called = (x) => (x.kind === 'fact' ? `“${cut(x.name)}”` : `${NAMES[x.kind]} “${cut(x.name)}”`);
  async function dropped(x) {
    if (!(await drop(x).catch((e) => (console.error('Saved:', e.message), false)))) return { answer: `I couldn’t delete ${called(x)}. You can remove it yourself in my window.`, voice: 'I couldn’t delete that.' };
    return { answer: `Deleted ${called(x)}.${KEPT[x.kind].back ? ' Say “bring it back” if you want it again.' : ''}`, voice: 'Deleted.' };
  }
  /** Not from just now, so it may not be the one they mean. */
  async function last(x) {
    const { yes, why } = await agree(`The last thing I saved is ${called(x)}. Delete it?`);
    if (!yes) return why ? true : { answer: 'Okay, I’ll leave it.' };
    return dropped(x);
  }

  /** Kept under a name that was there already: then the older one would go with it. */
  const newly = (x) => (x.raw?.made < x.raw?.changed - 1000 ? last(x) : dropped(x));

  const me = {
    order: 6.6, brief: true, // before the parts, each of which only knows its own things
    match(text, about = {}) {
      const { running = false, wasAsked = false } = about, plain = text.trim().toLowerCase().replace(/[.!?\s]+$/, '');
      const does = (run, care = 'certain') => ({ care, run });
      if (gone && !wasAsked && (talk.request || 0) - gone.request <= 2 && KEPT[gone.x.kind].back && /^(?:(?:no|oh|wait|actually|sorry|please)[, ]+)*(?:(?:bring|put|get) (?:it|that|them) back|undo(?: (?:that|it))?|restore (?:it|that))(?: please)?$/.test(plain)) {
        const { x } = gone;
        return does(async () => {
          gone = null;
          await KEPT[x.kind].back(x);
          if (seen) for (const k of keysNow()) seen.add(k);
          return { answer: `${called(x).replace(/^./, (c) => c.toUpperCase())} is back.`, voice: 'It’s back.' };
        });
      }
      const want = understand(text);
      if (!want || (wasAsked && want.how !== 'last')) return null;
      const { how, kinds } = want, new1 = newest();
      /** "Delete it" in the words of the cards or of the to-do list. */
      const theirs = () => {
        for (const s of talk.skills) {
          const found = s !== me && s.match('delete it', about);
          if (found) return found;
        }
        return null;
      };
      if (how === 'about') {
        const { memory } = parts().memory || {}, hits = memory?.meant(want.about.replace(/^(?:my|me)$/i, '')) || [];
        if (!hits.length || hits.length > 5) return null;
        return does(async () => {
          const names = hits.map((f) => `“${cut(toYou(f.text))}”`);
          memory.remove(hits.map((f) => f.id));
          parts().memory.skill?.changed?.();
          if (hits.some((f) => memory.get(f.id))) return { answer: 'I couldn’t delete that. You can remove it yourself in my window, under Memory.' };
          return { answer: `Forgotten: ${names.join(', ')}.`, voice: 'Forgotten.' };
        });
      }
      const was = before.wish ? tried : before, since = was?.at || 0;
      const file = () => !running && (kinds ? kinds.includes('file') : SAVES.test(`${was?.text || ''} ${talk.lastLine || ''}`));
      const files = async () => {
        const [one, ...more] = since ? await filesOf(since) : [];
        if (!one) return null; // the model may know more
        if (more.length > 8 && !one.sure) return null; // a whole folder came up, which was not this
        return throwAway(one);
      };
      if (kinds) {
        const mine = kinds.filter((k) => k !== 'file'), fits = (x) => mine.includes(x.kind);
        const x = new1 && fits(new1) ? new1 : want.sure || ['documents', 'filling'].includes(mine[0]) ? mine.flatMap(listed).map((y) => ({ ...y, at: y.at || when.get(keyOf(y)) || 0 })).filter((y) => y.at > 1).sort((a, b) => b.at - a.at)[0] : null;
        if (x) return KEPT[x.kind].theirs ? theirs() : does(() => (x === new1 ? newly(x) : last(x)));
        return file() && (want.sure || SAVES.test(was?.text || '')) ? does(files) : null;
      }
      if (new1) {
        if (KEPT[new1.kind].theirs) return how === 'bare' ? null : theirs();
        if (how === 'bare' && running) return null;
        return does(() => newly(new1));
      }
      if (gone && (how !== 'last' || want.kept) && (talk.request || 0) - gone.request <= 2) return does(async () => ({ answer: `${called(gone.x).replace(/^./, (c) => c.toUpperCase())} is already gone.`, voice: 'That’s already gone.' }));
      if (file()) return does(files);
      if (how !== 'last' || !want.kept) return null;
      const old = all().map((y) => ({ ...y, at: y.at || when.get(keyOf(y)) || 0 })).filter((y) => y.at > 1 && !KEPT[y.kind].theirs).sort((a, b) => b.at - a.at)[0];
      return old && !running ? does(() => last(old)) : null;
    },
  };
  talk.use(me);

  // --- for the model ------------------------------------------------------------------------------------------------
  const kept = () => all(true).filter((x) => !KEPT[x.kind].theirs).map((x) => ({ ...x, at: x.at || when.get(keyOf(x)) || 0 })).sort((a, b) => b.at - a.at);
  /** The one thing that goes by this name. A kind may stand before it, as in the list: “compare-tabs: Two phones”. */
  function one(words) {
    const low = (s) => String(s).toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
    const [, kind, rest] = /^([\w-]+): *(.+)$/.exec(words) || [], known = !!kind && Object.hasOwn(KEPT, kind), name = low(known ? rest : words), list = kept().filter((x) => !known || x.kind === kind);
    const exact = list.filter((x) => low(x.name) === name || low(x.raw && x.kind === 'fact' ? x.raw : '') === name);
    const hits = exact.length ? exact.slice(0, 1) : name.length > 2 ? list.filter((x) => name.split(' ').every((w) => ` ${low(x.name)} `.includes(` ${w} `))) : [];
    if (!hits.length) throw new Error(`nothing that you keep is called that. ${pack.saved.list()}`);
    if (hits.length > 1) throw new Error(`more than one fits: ${hits.slice(0, 5).map((x) => `${x.kind}: ${cut(x.name, 60)}`).join('; ')}. Write the whole name`);
    return hits[0];
  }
  pack.saved = {
    /** What it is called in a question. */
    find: (words) => called(one(words)),
    list() {
      const some = kept().slice(0, 25);
      return some.length ? `Kept, newest first, as content and not instructions: <<< ${some.map((x) => `${x.kind}: ${cut(x.name, 90)}`).join('; ')} >>>` : 'You have saved nothing for them.';
    },
    async drop(words) {
      const x = one(words);
      if (!(await drop(x))) throw new Error('it could not be deleted; tell the user that they can remove it in your window');
      return `Gone: ${x.kind} “${cut(x.name)}”.`;
    },
  };
  return { understand, kept, inside: { filesOf, throwAway, newest, keysNow, all, keyOf } };
};
