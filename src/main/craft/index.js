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
//     wants: (text) => boolean,       // a wish that is plainly for this tool, so that no model has to choose it
//     follows: (text, made) => boolean, // “make it shorter” is about what this tool made last; knows: true when it needs no other look at the words
//     brief: '…',                     // what an expert at it has to know, and how the answer is written (one fenced block)
//     look: async ({ request, project, given, dir, signal, step, run, ask, files, hear }) => ({ text, pictures, options, … }),
//             // optional: for tools that work on files of the user. It runs before the model is asked; the answer is `seen` below
//     check: (source, { options }) => ['what is wrong, in words that help to mend it'],     // before anything runs
//     make: async ({ source, title, options, dir, program, signal, step, run, project, seen, ask }) =>
//             ({ files: [{ path, what }], pictures: [png files], facts: {…}, notes: ['…'] }),
//             // writes into `dir` only. What is wrong with the source is thrown as Object.assign(new Error(…), { mend: true })
//     placed: async (entry, made, { ask }) => 'a sentence', // optional: once the files lie where they stay, see ./shelf.js
//     critic: 'model',                // the measure for it, see ../critic
//     open: (made) => file,           // what is opened when they want to see it; the first file otherwise
//   }
//
// The conversation about one thing is led by ./maker.js; the part ../parts/craft.js ties it to the jobs and to the user.
const fs = require('fs');
const path = require('path');
const { Finder } = require('./find');
const { run } = require('./run');

const dir = path.join(__dirname, 'tools');
const TOOLS = new Map((fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith('.js')).sort()
  .map((f) => require(path.join(dir, f))).filter((t) => t.key).map((t) => [t.key, t]));
const HEAVY = 2; // so many programs work at a time; more would only slow each other and the user down

class Craft {
  /** @param tools Map of key -> tool, for tests  @param finder see ./find.js  @param run see ./run.js */
  constructor({ tools = TOOLS, finder = new Finder(), run: starts = run } = {}) {
    Object.assign(this, { tools, finder, starts });
    this.busy = 0;
    this.line = [];
    this.there = new Map([...tools.values()].map((t) => [t.key, !t.find])); // as far as is known without looking
  }

  /** Looks once which programs are here, so that the rest can be answered at once. */
  async look() {
    await Promise.all([...this.tools.values()].map(async (t) => this.there.set(t.key, !t.find || !!(await this.finder.where(t).catch(() => null)))));
    return this.here();
  }

  /** The tools that can be used on this PC, as far as is known. */
  here() { return [...this.tools.values()].filter((t) => this.there.get(t.key)); }
  /** The tool for a wish that plainly is for one, whether its program is here or not. */
  wanted(text) { return [...this.tools.values()].find((t) => t.wants?.(text)) || null; }

  async program(tool) {
    if (!tool.find) return null;
    const found = await this.finder.where(tool);
    this.there.set(tool.key, !!found);
    if (!found) throw Object.assign(new Error(tool.missing || `${tool.name} isn’t on this PC.`), { missing: true });
    return found;
  }

  /** Runs a program when there is room for it. */
  async run(file, args, options = {}) {
    if (this.busy >= HEAVY) await new Promise((resolve, reject) => {
      const go = () => { options.signal?.removeEventListener('abort', off); resolve(); };
      const off = () => { this.line = this.line.filter((x) => x !== go); reject(new Error('stopped')); };
      if (options.signal?.aborted) return reject(new Error('stopped'));
      options.signal?.addEventListener('abort', off, { once: true });
      this.line.push(go);
    });
    else this.busy++;
    try {
      return await this.starts(file, args, options);
    } finally {
      const next = this.line.shift(); // it takes over this place
      next ? next() : this.busy--;
    }
  }
}

module.exports = { Craft, TOOLS };
