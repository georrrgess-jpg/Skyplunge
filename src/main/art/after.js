'use strict';
// The part of the studio that works after a picture of theirs: redraws it by
// hand on this computer, or has the image model make something new from it.
// These are methods of Studio, kept here so that each file can be read at once.
const crypto = require('crypto');
const { STYLES } = require('./styles');
const { commission, referencePrompt, FORMATS, titleOf } = require('./direct');
const { timeFor } = require('./replicate');
const { untilStopped } = require('./pending');

const SHARP = 1100; // pixels of the original that are looked at
const FINISHED = 1500; // pixels of the drawing that is kept
const NAMES = { paint: '', oil: 'in oil', pencil: 'in pencil', colourpencil: 'in coloured pencil', ink: 'in ink', lines: 'as line art', watercolour: 'in watercolour', flat: 'in flat colour' };
// A look that hands and pens can give as well, when the image model is out of reach.
const NEAREST = { watercolour: 'watercolour', pencil: 'pencil', charcoal: 'pencil', colouredpencil: 'colourpencil', ink: 'ink', lineart: 'lines', coloring: 'lines', oil: 'oil', impressionist: 'oil', acrylic: 'oil', gouache: 'oil', flat: 'flat', poster: 'flat', popart: 'flat', comic: 'flat' };
const mark = (image) => crypto.createHash('sha256').update(image).digest('hex');
const stop = () => Object.assign(new Error('stopped'), { code: 'stopped' });
const plain = (name) => name.replace(/\.\w{3,4}$/, '');
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const NUMBER = [0, 'one', 'two', 'three', 'four'];
/** What the drawing is called on the board: "Beach, in pencil". */
const titled = (name, medium) => [cap(/^the picture/.test(name) ? 'your picture' : plain(name)).slice(0, 40), NAMES[medium]].filter(Boolean).join(', ');

/** The strokes as a picture file that keeps them sharp at any size. */
function svgOf({ width, height, paper, strokes }, most = FINISHED) {
  const k = most / Math.max(width, height), defs = [];
  const paint = (s) => {
    if (!s.fill?.from) return s.fill === true ? s.color : s.fill || 'none';
    defs.push(`<linearGradient id="g${defs.length}" gradientUnits="userSpaceOnUse" x1="${s.fill.x0}" y1="${s.fill.y0}" x2="${s.fill.x1}" y2="${s.fill.y1}"><stop stop-color="${s.fill.from}"/><stop offset="1" stop-color="${s.fill.to}"/></linearGradient>`);
    return `url(#g${defs.length - 1})`;
  };
  const list = strokes.map((s) => { const fill = paint(s); return `<path d="${s.d}" fill="${fill}"${s.width ? ` stroke="${s.fill?.from && !s.rim ? fill : s.color}" stroke-width="${s.width}"` : ''}/>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width * k)}" height="${Math.round(height * k)}" viewBox="0 0 ${width} ${height}"><defs>${defs.join('')}</defs><rect width="${width}" height="${height}" fill="${paper || '#ffffff'}"/><g stroke-linecap="round" stroke-linejoin="round">${list}</g></svg>`;
}

const methods = {
  /** @param a from reference.js */
  async after(a, { signal, bill, onBegin = () => {} } = {}) {
    if (a.paint && a.source) {
      // The queue gets its stop button during lookup. Keep that same job
      // through approval, planning and the last stroke.
      return this.paintJob(async (halt, job) => {
        const { epoch } = this.talk;
        const source = await untilStopped(halt, () => this.sources.find({ ...a.source, paint: true }, halt));
        if (source?.stopped || halt.aborted || this.talk.epoch !== epoch) return { ok: false, stopped: true, text: '' };
        if (!source || source.none) return { ok: false, text: source?.text || 'I can’t find that picture. Copy it and ask me again.' };
        if (a.free && !this.planner) return { ok: false, text: 'I can’t draw that picture in Paint offline here.' };
        return this.forPaint(source, a, { signal, bill, onBegin, owner: job });
      }, { signal, bill, title: 'Looking for the picture' });
    }
    const source = a.source && (await this.sources.find(a.source));
    const style = a.style && (a.style === a.source ? source : await this.sources.find(a.style));
    const missing = [source, style].find((r) => r?.none);
    if (missing) return this.without(a, missing);
    if (a.way === 'keep') {
      this.sources.keep(source);
      return { ok: true, text: `Got it: ${source.name}. What shall I draw from it?`, note: `They gave you a reference picture (${source.name}). "picture WISH +copied" works from it.` };
    }
    if (a.way === 'hand') return this.byStrokes(source, { medium: a.medium, detail: a.detail || 1, bold: 1, colour: a.colour !== false }, { signal, bill, onBegin });
    return this.fromPictures(a, { source, style }, { signal, bill, onBegin });
  },

  /** Nothing to draw from: said plainly when it is certain, else left to the model, which can look. */
  without(a, { text, sure }) {
    if (this.handed) this.handed = null;
    if (sure) return { ok: false, text: text || 'I can’t find that picture.' };
    if (a.source?.bare || a.source?.vague || a.source?.kind === 'mine') return { ok: false, none: true, note: 'No picture was found: none is copied, selected or open. If they mean a picture, ask them to copy it (ctrl+c) and say it again; if they mean something else on the screen, do that.' };
    return { ok: false, text: 'I can’t see which picture you mean. Copy it, or click on it in File Explorer, and ask me again.' };
  },

  /** What the board is told about a drawing after a picture. */
  sheet(name, medium, { width, height }, wish = '') {
    const r = width / height, k = 1536 / Math.max(width, height);
    return { wish: wish || `${name} ${NAMES[medium]}`.trim(), subject: '', title: titled(name, medium), style: null, format: r > 1.2 ? 'landscape' : r < 0.83 ? 'portrait' : 'square', size: [Math.round(width * k), Math.round(height * k)], quality: 'medium', background: 'opaque', n: 1, say: '', doing: `Drawing ${/^the picture/.test(name) ? name : plain(name)}` };
  },

  /**
   * Redraws a picture by hand, stroke by stroke in front of them. Nothing leaves this computer.
   * @param ref { image, name } @param how { medium, detail, bold, colour, seed }
   * @param same draws it anew on the board where it hangs, as one more version
   */
  byStrokes(ref, how, { signal, bill, onBegin = () => {}, same = false, text = '' } = {}) {
    return this.work(async (halt, job) => {
      const pixels = await untilStopped(halt, () => this.easel.read({ src: ref.image, most: SHARP }, halt)), c = this.sheet(ref.name, how.medium, pixels);
      if (halt.aborted) throw stop();
      if (same && this.board.current()?.id === this.now?.id) job.id = this.now.id;
      if (job.id && this.aside) this.show(); // two pictures side by side have another shape
      this.wait(job, c, 'Looking at it closely', ref.image);
      onBegin(c);
      const drawing = await untilStopped(halt, () => this.trace(pixels, { after: true, ...how }, halt));
      if (halt.aborted) throw stop();
      const image = this.easel.picture({ src: svgOf(drawing) }, halt);
      image.catch(() => {});
      const painting = this.board.strokes(job.id, { width: drawing.width, height: drawing.height, strokes: drawing.strokes.map(({ d, color, width, fill, rim }) => ({ d, color, width, fill, ...(rim ? { rim } : {}) })), base: { w: 1, h: 1, colors: [drawing.paper] }, ms: timeFor(drawing) });
      await untilStopped(halt, () => painting);
      const v = { c, image: await untilStopped(halt, () => image), ref, how: { ...how } };
      if (halt.aborted) throw stop();
      this.keep(v, same ? {} : { fresh: true, id: job.id });
      return { ok: true, text: text || (same ? 'How’s that?' : 'Here you go, drawn by hand right here on your PC.'), note: `On the board: ${c.title}, redrawn by you from ${ref.name} with ${drawing.strokes.length} strokes. Nothing was sent anywhere.` };
    }, { signal, bill, title: titled(ref.name, how.medium) }).catch((e) => ({ ok: false, text: e.message, note: `The picture could not be drawn: ${e.message}` }));
  },

  /** Something new from pictures of theirs. They see what would be sent, and are asked once for each picture. */
  async fromPictures(a, { source, style, more = [] }, { signal, bill, onBegin }) {
    const look = a.look || null, near = NEAREST[look], board = !!a.given; // from the reference board: these are not their own
    if (!this.reach()) {
      if (!board && (!source || (style && style.image === source.image))) return { ok: false, text: 'A new picture after yours needs OpenAI’s picture maker, which I can’t use yet. I can redraw yours by hand: say “draw this”.', note: 'Making a new picture from a reference needs OpenAI image generation, which is not available.' };
      const { medium } = near ? { medium: near } : { medium: 'paint' };
      return this.byStrokes(source || style, { medium, detail: 1, bold: 1, colour: true }, { signal, bill, onBegin, text: near ? '' : board ? `I can’t make a new one without OpenAI’s picture maker, so I drew ${more.length ? 'the first' : 'this one'} by hand.` : 'I can’t change it without OpenAI’s picture maker, so I drew it as it is.' });
    }
    const all = [...new Map([source, style, ...more].filter(Boolean).map((r) => [r.image, r])).values()].slice(0, 4), several = all.length > 1;
    const { width, height } = await this.easel.read({ src: (source || style).image, most: 64 }), r = width / height, format = r > 1.2 ? 'landscape' : r < 0.83 ? 'portrait' : 'square';
    const wish = a.change || a.said || a.wish, c = { ...commission(`draw ${a.wish}`, { screen: this.screenSize(), ...(look ? { style: look } : {}) }), wish, ...(a.style && !a.change && a.style !== a.source ? {} : { format, size: FORMATS[format] }), n: 1, background: 'opaque' };
    c.title = titleOf((a.fresh && !board ? '' : a.wish).replace(/^(?:as|into|in|with) /, ''), a.fresh ? 'A new one like it' : 'From your picture');
    const id = await this.mayGo(all, several ? `Send these ${NUMBER[all.length]} pictures to OpenAI to make a new one from them?` : 'Send this picture to OpenAI to make a new one from it?');
    if (!id) return { ok: false, refused: true, text: 'Okay, it stays here. I can redraw it by hand instead: say “draw this”.', note: 'The user did not want that picture sent. Do not try again.' };
    const content = source ? 1 : 0, at = style ? all.findIndex((p) => p.image === style.image) + 1 : 0;
    const prompt = referencePrompt({ wish: a.wish, style: STYLES[c.style], content, look: at, fresh: !!a.fresh, count: more.length ? all.length : 1, about: board ? a.subject : '', keep: board && !!a.change });
    if (!(await this.afford(this.maker.price({ ...c, inputs: all.length }), 'A picture from yours'))) return { ok: false, refused: true, text: 'Okay, I won’t.' };
    return this.work(async (halt, job) => {
      job.id = id;
      const images = await Promise.all(all.map((p) => this.easel.picture({ src: p.image, ...this.modest(p), type: 'image/jpeg', back: '#ffffff' })));
      const waiting = board ? 'OpenAI is painting it' : 'OpenAI is painting it from yours';
      const m = this.making(c, { change: true });
      this.wait(job, c, waiting, null, m);
      onBegin({ ...c, doing: `Making it with OpenAI, from ${several ? 'the pictures' : board ? 'the picture' : 'your picture'}` });
      const { image, usd } = await this.order(job, { ...c, prompt, images }, { signal: halt, agree: this.again(c, images.length), onPartial: (p) => this.wait(job, c, waiting, p, { ...m, change: false }) });
      this.keep({ c: { ...c, prompt }, image, usd }, { fresh: true, id: job.id });
      return { ok: true, text: board ? 'Here you go. OpenAI painted a new one after it.'.replace('it.', several ? 'them.' : 'it.') : 'Here you go. OpenAI painted this one from yours.', note: `On the board: ${c.title}, made by the image model from ${all.map((p) => p.name).join(' and ')}.` };
    }, { signal, bill, title: c.title }).catch((e) => ({ ok: false, text: e.message, note: `The picture could not be made: ${e.message}` }));
  },

  /** No larger than the image model looks at. */
  modest({ width, height }) {
    if (!width) return {};
    const k = Math.min(1, 1536 / Math.max(width, height));
    return { width: Math.round(width * k), height: Math.round(height * k) };
  },

  /** Shows what would leave this computer and asks. @returns the id of the board, or null */
  async mayGo(pictures, question) {
    for (const p of pictures) if (!p.width) Object.assign(p, await this.easel.read({ src: p.image, most: 2048 }).then(({ width, height }) => ({ width, height })));
    const before = this.version && !this.now.loose && this.board.current()?.id === this.now.id;
    const picked = pictures[0].from === 'board', two = pictures.length === 2 && !picked;
    const image = two ? await this.easel.compare({ left: pictures[0].image, right: pictures[1].image, words: ['What to draw', 'How it should look'] }) : pictures.length > 1 ? await this.easel.grid({ list: pictures.map((p) => p.image) }) : pictures[0].image;
    const id = this.board.show({ kind: 'picture', title: pictures.length > 1 ? `${picked ? 'The' : 'Your'} ${NUMBER[pictures.length]} pictures` : cap(pictures[0].name).slice(0, 60), image, waiting: null, actions: [] }), marks = pictures.map((p) => mark(p.image));
    if (marks.every((m) => this.sent.has(m)) || ((await this.ask(question)) && this.board.current()?.id === id)) {
      for (const m of marks) this.sent.add(m);
      return id;
    }
    if (this.board.current()?.id === id) before ? this.show() : this.board.close(id);
    return null;
  },

  /** With their mouse in Paint. The picture itself stays here. */
  forPaint(ref, how = {}, o = {}) {
    if (!this.planner) return this.handOver(ref, how);
    return this.inPaint(this.sheet(ref.name, how.medium || 'paint', { width: 4, height: 3 }), { ref: { ...ref, how }, style: NAMES[how.medium] ? how.medium : null, seconds: how.seconds || (how.detail > 1.3 ? 420 : how.detail < 0.8 ? 70 : 0), here: how.here, best: how.best, vet: !o.signal, ...o });
  },

  /** Where he can't work Paint by himself, the model has to find out where the canvas is. */
  handOver(ref, how = ref.how || {}) {
    this.handed = { ...ref, how, at: Date.now() };
    return { ok: false, ask: true, text: '', note: `They want ${ref.name} drawn in Paint. You hold that picture ready and need not see it. Bring Paint to the front with an empty canvas (open it if needed), choose a brush of about 5 px, then: canvas X1 Y1 X2 Y2 ${plain(ref.name)} +copied` };
  },

  /** The way of drawing by hand that comes closest to their words. */
  nearest(words) {
    return NEAREST[this.styleIn(words)] || 'paint';
  },

  /** The picture that is to be drawn with the mouse, or that they have copied. */
  async held() {
    if (this.handed && Date.now() - this.handed.at < 5 * 60e3) return this.handed;
    return this.sources?.given || (await this.sources?.clip()) || null;
  },

  // ------------------------------------------------------------- what follows ---
  /** @param a from aboutReplica() */
  redo(a, { signal, bill, onBegin = () => {} } = {}) {
    const { ref, how } = this.version, limit = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    if (a.kind === 'paint') return Promise.resolve(this.forPaint(ref, how, { signal, bill, onBegin }));
    if (a.kind === 'original') return this.beside(ref.image, 'The original');
    if (a.kind === 'compare') return this.beside(null, 'Side by side');
    const next = { ...how, ...(a.medium ? { medium: a.medium, bold: 1 } : {}), ...(a.more ? { detail: limit(how.detail * a.more, 0.3, 2.5) } : {}), ...(a.broad ? { bold: limit(how.bold * a.broad, 0.5, 3) } : {}), ...('colour' in a ? { colour: a.colour } : {}), ...(a.seed ? { seed: a.seed } : {}) };
    if (a.colour && ['pencil', 'ink', 'lines'].includes(how.medium)) next.medium = how.medium === 'pencil' ? 'colourpencil' : 'paint';
    if (a.more > 1 && next.detail === how.detail) return Promise.resolve({ ok: true, text: 'That’s as close as I get by hand.' });
    return this.byStrokes(ref, next, { signal, bill, onBegin, same: true });
  },

  /** Shows something on the board for a look; the drawing itself stays the current version. */
  async beside(image, title) {
    const { now, version: v } = this;
    const shown = image || (await this.easel.compare({ left: v.ref.image, right: v.image }));
    if (this.now !== now) return { ok: true, text: '' };
    now.touched = Date.now();
    this.aside = true;
    this.board.show({ id: now.id, kind: 'picture', title, image: shown, waiting: null, actions: [{ id: 'backto', label: 'Back to the drawing' }, { id: 'detail', label: 'Closer to it' }], extra: image ? null : { versus: { left: v.ref.image, right: v.image, words: ['The original', 'Bob’s drawing'], key: `${Date.now()}` } } });
    return { ok: true, text: '', note: `${title} is on the board.` };
  },

  /** A picture was dropped on Bob: he keeps it as "this" and offers what he can do with it. */
  given(picture) {
    const ref = this.sources.keep(picture);
    this.now = null;
    this.gift = { ref, id: this.board.show({ kind: 'picture', title: cap(ref.name), image: ref.image, waiting: null, actions: [{ id: 'draw', label: 'Draw it' }, { id: 'pencil', label: 'In pencil' }, { id: 'watercolour', label: 'In watercolour' }, { id: 'lines', label: 'As line art' }] }) };
    return this.gift.id;
  },
};

/** The buttons under a drawing after a picture. */
function buttons({ how }) {
  const media = [['pencil', 'In pencil', 'now in pencil'], ['watercolour', 'In watercolour', 'now in watercolour'], ['paint', 'In full colour', 'in colour']].filter(([id]) => id !== how.medium);
  return [{ id: 'compare', label: 'Compare', say: 'compare it with the original' }, ...(how.detail < 2.4 ? [{ id: 'detail', label: 'More detail', say: 'more detail' }] : []), ...media.slice(0, 2).map(([id, label, say]) => ({ id: `in${id}`, label, say })), { id: 'bold', label: 'Bigger strokes', say: 'bigger brush strokes' }].slice(0, 5);
}

module.exports = { methods, buttons, svgOf, NEAREST, mark };
