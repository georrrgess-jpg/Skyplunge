'use strict';
// Making things in other programs from the inside: a model in Blender, a beat, a poster. Each program is a tool in ./tools,
// and every file there is loaded by itself, as the packs are:
//
//   module.exports = {
//     key: 'blender', name: 'Blender',
//     makes: '3D models, scenes, renders, animations',  // a few words, for whoever chooses between the tools
//     find: { places, exe, path, linux },   // see ./find.js. Without it the tool needs no program and is always there
//     missing: 'Blender isn’t on this PC. It’s free at blender.org.',
//     asks: 'May I start Blender out of sight …?',      // asked once, the first time; '' for what Bob does all by himself
//     wants: (text) => boolean,       // a wish that is plainly for this tool, so that no model has to choose it. For a part of a
//             // larger wish the name of the thing is enough, see ./parts.js
//     follows: (text, made) => boolean,   // “make it bigger”, about what was made last; with sure: true it is asked about
//             // every sentence, else only about those that begin as a change does, see ON in ../parts/craft.js
//     about: /…/i,                    // the words that bring it to the mind of the model on the screen, where those in `makes` are
//             // not the right ones, see `fits` in ../parts/craft.js
//     brief: '…',                     // what an expert at it has to know, and how the answer is written (one fenced block)
//     check: (source, { options, ready, inputs, request, project }) => ['what is wrong, in words that help to mend it'],     // before anything runs
//     make: async ({ source, title, options, dir, program, signal, step, run, project, request, given, ready, inputs, ask, hear }) =>
//             ({ files: [{ path, what, kind, folder }], pictures: [png files], facts: {…}, notes: ['… for the model'], tells: ['… for the user'], unseen: true when it could not be tried: then no score is claimed }),
//             // writes into `dir` only. What is wrong with the source is thrown as Object.assign(new Error(…), { mend: true }).
//             // `folder` is where a file goes within that of the thing, “Stems” or “src/pages”. With words: true, `words` is
//             // what the thing says, for the model to read
//     critic: 'model',                // the measure for it, see ../critic
//     open: (made) => file,           // what is opened when they want to see it; the first file otherwise
//
//     // Only where it helps; each of these may be left out:
//     prepare: async ({ ctx, request, project, given, after, inputs, dir, program, signal, step, run, ask, files, hear }) => ({ given, pictures, options, asks, … }),
//             // looks first at what the user named: a table, their clips, a recording. All of the answer goes to check and make as
//             // `ready`; `given` and up to four `pictures` go to the model with the wish, `options` stay with the thing, and
//             // `asks` takes the place of the question above. An error is told to the user as it is, nothing has been paid for yet
//     finds: true, reads: true,       // it looks for the files that were named itself, or reads them itself. For all others ./named.js
//             // does so, and the files lie with the source and what stands in them comes with the wish
//     finish: async (as make, and made: { files, pictures, facts, notes }) => ({ files, pictures, facts, notes, tells }),   // what takes long is
//             // made once, of the version that stays, when all rounds are over. `make` then hears `finishes: true` and stays quick.
//             // Without it the files of `make` are the finished ones
//     placed: async (entry, made, { ask }) => 'a sentence',   // once the files lie where they stay, see ./shelf.js
//     whole: true,                    // its files refer to each other: a newer version takes their places, the old ones are kept
//     reread: (project) => source,    // the source with what the user has changed in the files since, '' when unknown
//     more: [{ when: /\banimat/i, text: '…' }],   // parts of the brief that few wishes need, paid for by those alone
//     eye: false,                     // its figures tell all there is to know, so no picture goes to the model
//     glance: false,                  // its picture does not tell which of two versions is better; what is measured does
//     words: 'judge',                 // what it says is all in the source, so only a judge has to be given it
//     side: 768,                      // pixels: how large its picture has to be for the model, 1024 when nothing is said
//     alone: true,                    // its program can be at work only once
//     warm: ({ program, run }) => {}, // gets ready what takes long, while the first answer is still on its way
//     small: (text) => boolean,       // a change that the small model can write, beside those that ./small.js knows
//     says: ['Make a …'],             // three sentences to try, for the page Studio
//   }
//
// `ask(question, { key })` in prepare, make and placed waits for their yes; with a `key` a yes counts from then on. `files` is
// the finder of ../toolkit/found.js, `hear(wav)` gives the words with their times, and is null without a key of theirs.
//
// What other jobs have made is handed on as files: `inputs: [{ name, path, what, kind, from }]`. In `make` each lies in `dir`,
// where the program runs, under its plain `name`: a source simply says open('fox.png'). kind: picture, sound, notes, film,
// model, table, text, slides or file. A tool that opens files by their whole path says `paths: true` and gets them put into its
// source; in `prepare`, `after` has the places they came from, for those that only read. See ./inputs.js.
//
// `sparing` is true for `make` on battery, during a call and on a small PC they work on: fewer samples or a smaller preview then,
// never a lesser result. Nothing else goes on in its folder, so files of several versions cannot get in each other's way.
//
// `make` may also give back `then: [{ title, text, kind }]`: what is left to be done in a window of the user's own, such as
// bringing a melody into their open project. It becomes a job of its own, which has the files and waits for a quiet moment.
//
// The conversation about one thing is led by ./maker.js; the part ../parts/craft.js ties it to the jobs and to the user.
const fs = require('fs');
const path = require('path');
const { Finder } = require('./find');
const { partOf, madeBy } = require('./parts');
const { plain, elsewhere } = require('./picture/wishes');
const wish = require('./wish');
const { run } = require('./run');

/** One with handles to move, on the Discover page: that is for ../lab, which draws it as well when it is not there yet. */
const EXPLAINS = /\binteractive (?:model|picture)s? (?:of|about|on|for)\b/i;

const dir = path.join(__dirname, 'tools');
const TOOLS = new Map((fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith('.js')).sort()
  .map((f) => require(path.join(dir, f))).filter((t) => t.key).map((t) => [t.key, t]));
const HEAVY = 2; // so many programs work at a time; more would only slow each other and the user down
const literally = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** "… and save it as a PDF" says how they want it, and nothing of who makes it. */
const SAVED = /,? (?:and|then|and then) (?:save|export|store|give me) (?:it|them|that|this)(?: (?:as|to|in))? (?:an? )?(?:pdf|png|jpe?g|svg|mp3|mp4|wav|midi|pptx)s?(?: file)?(?: please)?[.!\s]*$/i;

class Craft {
  /** @param tools Map of key -> tool, for tests  @param finder see ./find.js  @param run see ./run.js */
  constructor({ tools = TOOLS, finder = new Finder(), run: starts = run } = {}) {
    Object.assign(this, { tools, finder, starts });
    this.busy = 0;
    this.line = []; // [{ go, rank, who, at }]
    this.ran = ''; // whose program ran last: another job is asked first
    this.heavy = () => HEAVY; // the part knows whether the PC has more to give, see ../parts/craft.js
    this.there = new Map([...tools.values()].map((t) => [t.key, !t.find])); // as far as is known without looking
  }

  /** Looks once which programs are here, so that the rest can be answered at once. */
  async look() {
    await Promise.all([...this.tools.values()].map(async (t) => this.there.set(t.key, !t.find || !!(await this.finder.where(t).catch(() => null)))));
    return this.here();
  }

  /** The tools that can be used on this PC, as far as is known. */
  here() { return [...this.tools.values()].filter((t) => this.there.get(t.key)); }
  /** Those that a sentence is for. Several ask that of the same sentence before anything is done about it, so the last answers are kept. */
  wanting(text) {
    const said = (this.asked ||= new Map());
    this.within ||= new Set(); // those of which only a part is the order: whoever understands the whole of it goes first
    if (!said.has(text)) {
      if (said.size >= 40) said.clear(), this.within.clear();
      const plain = String(text).replace(SAVED, '');
      const own = [...this.tools.values()].filter((t) => t.wants?.(text) || (plain !== text && t.wants?.(plain)));
      // Nobody knows it by his own rules: then by the name of the thing, see ./parts.js.
      const by = own.length ? null : [plain, text].map((t) => this.product(t)).find((p) => p?.sure);
      said.set(text, by ? [this.tools.get(by.key)] : own.length ? own : this.among(text));
      if (!by && !own.length && said.get(text).length) this.within.add(text);
    }
    return said.get(text);
  }
  /** Nor by the whole sentence: then by the order that is in it, wherever it stands, see ./wish.js. "We're playing cards, I need a score card", "gig poster, A3". */
  among(text) {
    if (elsewhere(wish.settled(text), ` ${plain(wish.settled(text))}`)) return []; // in a program of theirs, about what is on the screen, or with a second errand
    for (const o of wish.orders(text)) {
      if (!o.sure) continue;
      if (o.text === text) { if (this.tools.has('picture') && wish.forDesk(text, text)) return [this.tools.get('picture')]; continue; }
      const own = [...this.tools.values()].filter((t) => t.wants?.(o.text)), by = own.length ? null : this.product(o.text);
      if (own.length) return [own.length > 1 ? this.wanted(o.text) || own[0] : own[0]];
      if (by?.sure) return [this.tools.get(by.key)];
      if (this.tools.has('picture') && wish.forDesk(o.text, text)) return [this.tools.get('picture')];
    }
    return [];
  }
  /** The makers that the model should hear of, where nothing is plain enough to begin: by a thing that is named anywhere in it, or only described. */
  hinted(text) {
    const keys = new Set(wish.described(text));
    for (const o of wish.orders(text)) { const p = this.product(o.text); if (p) keys.add(p.key); if (wish.named(o.text)) keys.add('picture'); for (const t of this.tools.values()) if (t.wants?.(o.text)) keys.add(t.key); }
    return [...keys].filter((k) => this.tools.has(k));
  }
  /** What the table of things says of it: { key, size, sure } or null, see ./parts.js. */
  product(text) { return madeBy(text, (key) => this.tools.has(key)); }
  /** The tool for a wish that plainly is for one, whether its program is here or not. Named by the user, it is that one. */
  wanted(text) {
    const all = this.wanting(text);
    const named = all.filter((t) => new RegExp(`\\b${literally(t.name)}\\b`, 'i').test(text));
    if (!named.length && EXPLAINS.test(text)) return null;
    if (all.length < 2) return all[0] || null;
    if (named.length) return named[0];
    // What is made stands first and what it is about after it: "a poster of a drum kit" is a poster.
    const words = text.split(/\s+/), here = (list) => list.find((t) => this.there.get(t.key)) || list[0];
    for (let n = 2; n < words.length; n++) {
      const sure = all.filter((t) => t.wants(words.slice(0, n).join(' ')));
      if (sure.length) return here(sure);
    }
    return here(all);
  }

  /** The tool for one part of a larger wish, where less has to be said, see ./parts.js. Only what is here is thought of. */
  part(text) {
    const own = this.wanted(text), key = own ? '' : partOf(text, (k) => this.tools.has(k));
    return own || (key && this.there.get(key) ? this.tools.get(key) : null) || null;
  }

  async program(tool) {
    if (!tool.find) return null;
    const found = await this.finder.where(tool);
    this.there.set(tool.key, !!found);
    if (!found) throw Object.assign(new Error(tool.missing || `${tool.name} isn’t on this PC.`), { missing: true });
    return found;
  }

  /**
   * Runs a program when there is room for it. Who waits is let in by `rank()`, the highest first, then those of another job
   * than the last one, then in the order they came.
   * @param options as ./run.js has them, and who: the job, rank: () => number
   */
  async run(file, args, { who = '', rank = () => 0, ...options } = {}) {
    if (this.busy >= Math.max(1, this.heavy())) await new Promise((resolve, reject) => {
      const seat = { who, rank, go: () => { options.signal?.removeEventListener('abort', off); resolve(); } };
      const off = () => { this.line = this.line.filter((x) => x !== seat); reject(new Error('stopped')); };
      if (options.signal?.aborted) return reject(new Error('stopped'));
      options.signal?.addEventListener('abort', off, { once: true });
      this.line.push(seat);
    });
    else this.busy++;
    this.ran = who;
    try {
      return await this.starts(file, args, options);
    } finally {
      this.next();
    }
  }

  /** One has ended: its place goes to the next, or stays free when the PC has less to give by now. */
  next() {
    const room = this.busy <= Math.max(1, this.heavy()), best = room && this.line.reduce((a, b) => {
      if (!a) return b;
      const by = b.rank() - a.rank() || (a.who === this.ran) - (b.who === this.ran);
      return by > 0 ? b : a;
    }, null);
    if (!best) return void this.busy--;
    this.line = this.line.filter((x) => x !== best);
    best.go(); // it takes over this place
  }
}

module.exports = { Craft, TOOLS };
