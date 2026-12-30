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
//     about: /…/i,                    // words that bring it to the mind of the model on the screen; otherwise its `makes` does, see ../packs/craft.js
//     follows: (text, made) => boolean, // “make it shorter” is about what this tool made last; knows: true (or sure: true) when it needs no other look at the words
//     brief: '…',                     // what an expert at it has to know, and how the answer is written (one fenced block)
//     prepare: async ({ ctx, request, project, after, dir, program, run, signal, step }) => ({ given: 'what the model has to know', asks, … }),
//             // optional: looks at what the user named before anything is asked or paid for. `asks` replaces the question above.
//             // Only what the model has to know, as text, will do, too. An error is told to the user as it is. check and make get all of
//             // it as `ready`. The program does not `run` before their yes. before: async ({ request }) => text is the same in short
//     look: async ({ …as for prepare, given, ask, files, hear }) => ({ text, pictures, options, … }), // the same for tools that work on files of the user:
//             // check, make and finish get it as `seen`, and its options stay with the project
//     check: (source, { options, ready }) => ['what is wrong, in words that help to mend it'],     // before anything runs
//     make: async ({ source, title, options, dir, program, signal, step, run, project, ready }) =>
//             ({ files: [{ path, what }], pictures: [png files], facts: {…}, notes: ['… for the model'], tells: ['… for the user'] }),
//             // writes into `dir` only. What is wrong with the source is thrown as Object.assign(new Error(…), { mend: true })
//             // more to give back: words: 'what the model reads' with words: true, and for files that belong together a `folder`
//             // for each (or `in`, when it is only one deep). `ask(question)`, or `ask(key, question)` when a yes is to be remembered, waits for theirs
//     whole: true,                    // files refer to each other, so a newer version takes their places, the old ones are kept
//     reread: (project) => source,    // the source with what the user has changed in the files since, '' when unknown
//     finish: async ({ source, options, files, pictures, facts, …as for make }) => ({ files, pictures, … }), // may be left out: what takes
//             // long is made once, of the best version, when all rounds are over; make then hears `finishes: true` and stays quick
//     placed: async (entry, made, { ask }) => 'a sentence', // optional: once the files lie where they stay, see ./shelf.js
//     critic: 'model',                // the measure for it, see ../critic
//     open: (made) => file,           // what is opened when they want to see it; the first file otherwise
//
//     // Only where it helps; each of these may be left out:
//     more: [{ when: /\banimat/i, text: '…' }],   // parts of the brief that few wishes need, paid for by those alone
//     eye: false,                     // its figures tell all there is to know, so no picture goes to the model
//     alone: true,                    // its program can be at work only once
//     warm: ({ program, run }) => {}, // gets ready what takes long, while the first answer is still on its way
//     small: (text) => boolean,       // a change that the small model can write, beside those that ./small.js knows
//   }
//
// What other jobs have made is handed on as files. `make` finds them as `inputs: [{ name, path, what, kind, from }]`, and each
// lies in `dir`, where the program runs, under its plain `name`: a source simply says open('fox.png'). `check` gets them, too:
// check(source, { options, inputs }). A tool that opens files by their whole path says `paths: true` and gets them put into its
// source; `after` has where they came from, for those that only read. kind: picture, sound, notes, film, model, table, text, slides or file. See ./inputs.js.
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
const { partOf } = require('./parts');
const { run } = require('./run');

const dir = path.join(__dirname, 'tools');
const TOOLS = new Map((fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith('.js')).sort()
  .map((f) => require(path.join(dir, f))).filter((t) => t.key).map((t) => [t.key, t]));
const HEAVY = 2; // so many programs work at a time; more would only slow each other and the user down
const literally = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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
  /** The tool for a wish that plainly is for one, whether its program is here or not. Named by the user, it is that one. */
  wanted(text) {
    const all = [...this.tools.values()].filter((t) => t.wants?.(text));
    if (all.length < 2) return all[0] || null;
    const named = all.filter((t) => new RegExp(`\\b${literally(t.name)}\\b`, 'i').test(text));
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
    const own = this.wanted(text), key = own ? '' : partOf(text);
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
