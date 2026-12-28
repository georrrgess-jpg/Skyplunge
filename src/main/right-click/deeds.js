'use strict';
// What Bob does with files that come from the right-click menu, "Send to", the share window or the ring at the mouse. The
// toolkit does most of it. Naming a file after what is in it, summing it up and taking away a background live here, and
// can be asked for in words too. All of it is asked about, written down and undone as a spoken order is.
const fs = require('fs');
const path = require('path');
const { look } = require('../undo/pick');
const { KINDS } = require('../toolkit/kinds');
const { blot } = require('../memory/secrets');
const { DEEDS } = require('./menu');

const FRESH_MS = 20000; // an order from the menu is run by then, or it was lost on the way
const READ = 6000; // letters of a file that a name is made from
const SUM = 24000; // letters that are summed up, of all files together
const ASK_USD = 0.03; // a dearer one is asked about first, with its price
const LOOKS = /\.(?:png|jpe?g|jfif|webp|bmp|gif)$/i; // pictures that Chromium opens, so that they can be shown to the model
const no = (message) => Object.assign(new Error(message), { said: true });
const base = path.basename, stem = (f) => path.parse(f).name;
const cut = (s, n = 60) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const FORBIDDEN = /[<>:"/\\|?*\u0000-\u001f]/g, TAKEN = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;

/** A name that Windows takes, from what the model has written, or ''. The ending stays as it was. */
function named(said, was) {
  const ext = path.extname(was);
  let s = String(said || '').normalize('NFC').replace(FORBIDDEN, ' ').replace(/\s+/g, ' ').trim();
  if (ext && s.toLowerCase().endsWith(ext.toLowerCase())) s = s.slice(0, -ext.length);
  s = [...s].slice(0, 80).join('').replace(/^[. ]+|[. ]+$/g, '');
  return s && !TAKEN.test(s) ? `${s}${ext}` : '';
}

// What people say for the ones that the toolkit has no words for. The files are those that are selected or were given.
const FILES = '(?:it|this|them|these|(?:this|the|these|those)(?: (?:\\d+|selected))? (?:files?|documents?|docs?|pdfs?|pictures?|photos?|images?|scans?|letters?|invoices?|receipts?))';
const INSIDE = '(?:(?:after|by|for|from|based on|according to|to) (?:what(?:[’\']?s| is) (?:in|inside|on)(?: (?:it|them|there))?|what (?:it|they)(?: (?:says?|is|are|shows?))?(?: about)?|(?:its|their|the) contents?))';
const NAME = new RegExp(`^(?:(?:re)?name|give) ${FILES} (?:(?:a )?(?:better |proper |good |fitting |sensible )?names? )?(?:${INSIDE})$|^(?:give|find) ${FILES} (?:a )?(?:better|proper|good|fitting|sensible) names?$|^(?:give|find) (?:a )?(?:better|proper|good|fitting|sensible) names? (?:to|for) ${FILES}$`, 'i');
const SUMS = new RegExp(`^(?:sum(?:marize|marise)? (?:up )?${FILES.replace('it|this|them|these|', '')}(?: up)?(?: for me)?|(?:give me|make) a summary of ${FILES.replace('it|this|them|these|', '')})$`, 'i');
const CUTS = /^(?:(?:remove|delete|erase|take away|take off|cut out|get rid of|strip|clear) (?:the |its )?background(?: (?:from|of|in|behind) (?:this|the|that) (?:selected )?(?:picture|photo|image|file))?|make (?:the|its) background (?:of (?:this|the) (?:picture|photo|image|file) )?(?:transparent|clear)|cut (?:it|this(?: picture| photo| image)?) out)$/i;
const bare = (t) => t.trim().replace(/[.!?]+$/, '').replace(/^(?:(?:hey |ok(?:ay)? )?bob,? |please |now |(?:can|could|would) you (?:please )?)+/i, '').replace(/,? (?:please|now|bob)$/i, '');
function understand(text) {
  const t = bare(text);
  return NAME.test(t) ? 'name' : SUMS.test(t) ? 'sum' : CUTS.test(t) ? 'cutout' : '';
}

class Deeds {
  /**
   * @param deps ctx, ask (instructions, payload, signal, max, paid, images) => JSON, cost(tokensIn, tokensOut) in dollars, shrink(file, side) => { url, size: [w, h] },
   *   a small copy of a picture as a data URL, or null; plain(file, to) takes away a plain background on this PC => whether it could
   */
  constructor(deps) {
    Object.assign(this, deps);
    this.pending = null;
    this.order = 13.8; // before the toolkit
    this.brief = true;
  }

  get kit() { return this.ctx.parts.toolkit?.inside; }
  get sign() { return this.ctx.parts.pdf?.sign; }

  /** What stands in his line for an order that was chosen in a menu. */
  said(id, files) {
    const n = files.length, one = `“${cut(base(files[0]) || files[0], 50)}”`, these = n === 1 ? one : `these ${n} files`;
    return {
      name: `Name ${these} after what’s in ${n === 1 ? 'it' : 'them'}`, sum: `Sum up ${these}`, smaller: `Make ${these} smaller`, together: `Put ${these} together`, pdf: `Make a PDF of ${n === 1 ? one : `each of these ${n} files`}`,
      onepdf: `Make a PDF of ${these}`, sign: `Sign ${one}`, tidy: `Tidy the folder ${one}`, zip: `Zip ${these}`, unzip: `Unpack ${these}`, cutout: `Take the background out of ${one}`,
    }[id];
  }

  /** Runs one of them as if it had been typed. @returns once it is over */
  async run(id, files, { from = 'menu' } = {}) {
    const text = this.said(id, files);
    if (!text) throw no('I don’t know that one.');
    this.pending = { text, id, files, at: Date.now(), from };
    return this.ctx.talk.submit(text, { direct: 'typed' });
  }

  match(text, { wasAsked, running, practice } = {}) {
    const p = this.pending;
    if (p?.text === text && Date.now() - p.at < FRESH_MS) {
      return { care: 'certain', files: true, run: () => ((this.pending = null), this.deed(p.id, p.files, text)) };
    }
    if (wasAsked || running) return null;
    const id = understand(text);
    if (!id || !this.kit) return null;
    if (!practice) this.kit.found.ahead();
    return { care: 'soon', files: true, run: async () => {
      const found = await this.kit.found.find({ ...this.meant(text), ...(id === 'cutout' && { kind: 'picture', ext: KINDS.picture.ext }) }).catch((e) => ({ why: e }));
      if (found.why || !found.files?.length) return id === 'name' && found.why?.said ? { answer: found.why.message } : null; // it may be about something on the screen
      return this.deed(id, found.files, text);
    } };
  }

  meant(text) {
    const { meant } = require('../toolkit/found'), said = new RegExp(FILES, 'i').exec(bare(text))?.[0] || 'this';
    return meant(said) || { pointed: true, many: false, kind: '', ext: /./ };
  }

  /** @returns what he says, as every skill does */
  deed(id, files, text) {
    const { skill } = this.kit || {};
    if (!skill) return { answer: 'My file tools aren’t running. Restart me and try again.' };
    const wish = (more) => skill.run(text, { files, whole: true, ...more });
    if (id === 'together') {
      if (files.length < 2) return this.more(files);
      if (files.every((f) => KINDS.sheet.ext.test(f))) return wish({ do: 'gather' });
      return wish({ do: 'merge' });
    }
    if (id === 'onepdf') return wish({ do: 'topdf', together: true });
    if (id === 'pdf') return wish({ do: 'topdf' });
    if (id === 'smaller') return wish({ do: 'smaller', under: 0 });
    if (id === 'zip' || id === 'unzip') return wish({ do: id });
    if (id === 'tidy') return skill.run(text, { do: 'tidy', in: files[0], by: '' });
    if (id === 'sign') return this.signed(files[0]);
    if (id === 'name') return skill.work(text, 'Reading what is in there', (job) => this.name(job, files));
    if (id === 'sum') return skill.work(text, 'Reading', (job) => this.sum(job, files));
    if (id === 'cutout') return skill.work(text, 'Cutting it out', (job) => this.cutout(job, files[0]));
    return null;
  }

  async more(files) {
    await this.kit.skill.given(files, true);
    return { answer: `That’s only “${cut(base(files[0]))}”. Select it together with the others, right-click, and choose this again.` };
  }

  async signed(file) {
    if (!this.sign) return { answer: 'I can’t sign PDFs yet in this version.' };
    const got = await this.sign(file);
    return got === undefined || got === null ? true : typeof got === 'string' ? { answer: got } : got;
  }

  // --- reading ------------------------------------------------------------------------------------
  /** What a file says, or what it shows. @returns { text, image } */
  async inside(file) {
    let text = '';
    const read = this.ctx.parts.ocr?.skill;
    if (!KINDS.zip.ext.test(file) && read) {
      const got = await read.document(file).catch((e) => ({ why: e }));
      text = got.text?.trim() || '';
    }
    const image = text.replace(/\s/g, '').length < 40 && LOOKS.test(file) ? await Promise.resolve(this.shrink?.(file)).catch(() => null) : null;
    return { text: blot(text), image: image?.url || null };
  }

  /** What it will cost, and a yes for what is dear. */
  async afford(job, usd, what) {
    const { cents } = require('../cost-answers'), { agent } = this.ctx;
    if (!this.ctx.settings.key()) throw no('For that I need your OpenAI key. You can add it in Settings');
    if (agent.spent + usd > agent.limit) throw no('That would go over your spending limit for this session');
    return usd < ASK_USD || job.ask(`${what} costs about ${cents(usd)}, as it goes to OpenAI. Go ahead?`, { always: true });
  }
  price(files, letters, out) {
    return files.reduce((usd, f) => usd + this.cost(300 + (LOOKS.test(f) ? 800 : letters / 4), out), 0);
  }

  async name(job, files) {
    const some = files.slice(0, DEEDS.name.most), { where } = this.kit.toolkit, all = [];
    for (const f of some) {
      const l = await look(f);
      if (!l || l.dir) continue;
      await where.check(f);
      all.push({ ...l, name: base(f) });
    }
    if (!all.length) throw no('I can only name files, and I see none there');
    if (!(await this.afford(job, this.price(all.map((f) => f.file), READ, 40), `Naming ${all.length === 1 ? 'it' : `${all.length} files`}`))) return null;
    const jobs = [], bad = [];
    let n = 0;
    const one = async (f) => {
      const { text, image } = await this.inside(f.file).catch(() => ({}));
      if (job.signal.aborted) return;
      if (!text && !image) return void bad.push(f.name);
      const got = await this.ask(
        'Give this file a short, clear name after what is in it: what it is, whom or what it is about, and its date as YYYY-MM-DD at the front if it has one that matters. At most 8 words, in the language of the content, no ending, no account or card numbers. If the content says too little, use an empty string. Answer {"name": "..."}.',
        { called: f.name, content: (text || '').slice(0, READ) }, job.signal, 400, undefined, image ? [image] : [],
      );
      const name = named(got?.name, f.name);
      if (all.length > 1) job.say(`${++n} of ${all.length}`);
      if (name && name !== f.name) jobs.push({ f, name });
      else bad.push(f.name);
    };
    const line = [...all];
    await Promise.all(Array.from({ length: 3 }, async () => { while (line.length && !job.signal.aborted) await one(line.shift()); }));
    if (job.signal.aborted) throw Object.assign(new Error('stopped'), { code: 'aborted' });
    if (!jobs.length) throw no(`I couldn’t tell from what’s in ${all.length === 1 ? 'it' : 'them'} what to call ${all.length === 1 ? 'it' : 'them'}, so nothing was renamed`);
    if (jobs.length > 1 && !(await job.ask(`Rename ${jobs.length} files like this: ${jobs.slice(0, 3).map((j) => `“${cut(j.f.name, 40)}” to “${cut(j.name, 60)}”`).join(', ')}?`))) return null;
    const moved = [], disk = this.kit.toolkit.disk({ note: (s) => (s.op === 'move' && moved.push(s), job.log.note(s)), mark: job.log.mark });
    // Two files of the same content get a number there, and nothing that exists is written over.
    const plan = await disk.shift(jobs.map((j) => j.f), jobs.map((j) => path.join(path.dirname(j.f.file), j.name)), 'rename');
    await plan.run(job.signal);
    const done = moved.filter((s) => !s.failed);
    if (!done.length) throw no('Windows didn’t let me rename it. It may be open in a program');
    const left = files.length - done.length;
    const answer = done.length === 1 ? `It is called “${base(done[0].to)}” now.` : `Renamed ${done.length} files. The first is “${base(done[0].to)}”.`;
    return this.kit.skill.told(this.kit.toolkit.told(`${answer}${left > 0 && files.length > 1 ? ` ${left} kept ${left === 1 ? 'its' : 'their'} old name${left === 1 ? '' : 's'}${files.length > some.length ? `, as I take ${some.length} at a time` : ''}.` : ''}`, 'Done.', done.map((s) => s.to), done.map((s) => this.kit.toolkit.row(s.to, '', { from: base(s.from) }))));
  }

  async sum(job, files) {
    const some = files.slice(0, DEEDS.sum.most), each = Math.floor(SUM / some.length);
    if (!(await this.afford(job, this.cost(300 + Math.min(SUM, some.length * 8000) / 4, 500), `Summing up ${some.length === 1 ? 'it' : `${some.length} files`}`))) return null;
    const parts = [], images = [], bad = [];
    for (const [i, f] of some.entries()) {
      if (job.signal.aborted) throw Object.assign(new Error('stopped'), { code: 'aborted' });
      if (some.length > 1) job.say(`${i + 1} of ${some.length}`);
      const { text, image } = await this.inside(f).catch(() => ({}));
      if (!text && !image) bad.push(base(f));
      else parts.push({ file: base(f), content: (text || '').slice(0, each), ...(image && { picture: images.push(image) }), ...(text?.length > each && { cut: true }) });
    }
    if (!parts.length) throw no(`I found nothing to read in ${some.length === 1 ? `“${cut(base(some[0]))}”` : 'them'}`);
    job.say('Summing up');
    const got = await this.ask(
      'Sum up what is in these files for a busy person: what it is and what matters in it, with amounts, dates and what has to be done. Plain words, in American English unless the content is all in another language that the person seems to read. Only what the content says. Answer {"short": "one or two sentences", "points": ["at most 5 short points"]}.',
      { files: parts }, job.signal, 900, undefined, images,
    );
    const short = String(got?.short || '').trim().slice(0, 700), points = (Array.isArray(got?.points) ? got.points : []).filter((p) => typeof p === 'string' && p.trim()).slice(0, 5).map((p) => p.trim().slice(0, 240));
    if (!short) throw no('I couldn’t sum that up. Try again in a moment');
    const text = [short, ...points.map((p) => `• ${p}`)].join('\n'), cutShort = parts.some((p) => p.cut);
    const note = `${cutShort ? `\nI read the beginning ${parts.length === 1 ? 'of it' : 'of each'}, as ${parts.length === 1 ? 'it is' : 'some are'} long.` : ''}${bad.length ? `\nThere was nothing to read in ${bad.length === 1 ? `“${cut(bad[0])}”` : `${bad.length} of them`}.` : ''}${files.length > some.length ? `\nThose were the first ${some.length} of ${files.length}.` : ''}`;
    return { answer: `${text}${note}`, voice: short, acts: [{ label: 'Copy', send: 'island:copy', data: text }, ...(some.length === 1 ? [{ label: 'Open', send: 'island:open', data: some[0] }] : [])] };
  }

  /** A picture without its background, as a new one beside it. A plain background goes here for free, any other with the picture model. */
  async cutout(job, file) {
    if (!LOOKS.test(file)) throw no('I can do that with PNG, JPG and WebP pictures. Convert it first, and ask me again');
    const { toolkit } = this.kit, to = await toolkit.beside(file, 'cut out', '.png'), before = await fs.promises.stat(file).catch(() => null);
    if (!before) throw no('That picture isn’t there any more');
    let bytes = await this.plain(file), how = '';
    if (!bytes) {
      const maker = this.ctx.parts.art?.maker, { cents } = require('../cost-answers');
      if (!this.ctx.settings.key() || !maker) throw no('Its background isn’t plain, so I would need your OpenAI key for that');
      const image = await this.shrink(file, 1024);
      if (!image) throw no('I couldn’t open that picture');
      const [w, h] = image.size, job2 = { quality: 'medium', size: w > h * 1.2 ? [1536, 1024] : h > w * 1.2 ? [1024, 1536] : [1024, 1024], inputs: 1 };
      if (!(await job.ask(`Its background isn’t plain, so OpenAI would have to cut it out. Send this picture there for about ${cents(maker.price(job2))}? It redraws the picture, so small things in it can change.`, { always: true }))) return null;
      job.say('OpenAI is at it');
      const made = await maker.make({ ...job2, background: 'transparent', images: [image.url], glances: 0, prompt: 'Cut out the main subject of this picture. Keep it exactly as it is: same shape, colors, light, letters and position. Remove everything behind it and leave the background fully transparent.' }, { signal: job.signal, agree: async () => true });
      bytes = Buffer.from(made.image.slice(made.image.indexOf(',') + 1), 'base64');
      how = ' OpenAI redrew it, so compare it with the original.';
    }
    const saved = await toolkit.save(job, bytes, to, file);
    return this.kit.skill.told(toolkit.told(`The background is gone, in “${base(saved.file)}”, beside the original.${how}`, 'Done.', [saved.file], [toolkit.row(saved.file, '', { from: base(file) })]));
  }
}

module.exports = { Deeds, understand, named };
