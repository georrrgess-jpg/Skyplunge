'use strict';
// Bob's studio: takes a wish to a finished picture, keeps every version of it,
// and changes it when asked. Decides who paints: the image model, or this
// machine when that is free, forbidden or out of reach.
const crypto = require('crypto');
const { commission, changePrompt, ideas, FORMATS, titleOf } = require('./direct');
const { STYLES, findStyle } = require('./styles');
const { compose, alter } = require('./drawing');
// A card says what it is for in the words around the subject.
const wishFor = (c) => (c.use === 'card' ? c.wish : c.subject || c.wish);
const { paint, count, guide } = require('./drawing');
const { cleanSvg } = require('./clean-svg');
const { look, sharpness, calmPlace, namedPlace } = require('./check');
const { timeFor, base } = require('./trace');
const { palette } = require('./palette');
const { Aborted } = require('../input');
const wishes = require('./wish');
const { GLANCES } = require('./images');
const { fromReference, aboutReplica } = require('./reference');
const { Sources } = require('./sources');
const { methods, buttons, NEAREST } = require('./after');
const patterns = require('./patterns');
const versions = require('./versions');
const mockup = require('./mockup');
const hand = require('./hand');
const inPaint = require('./paint');
const { waitForCanvas, isPaint, documentName } = require('./paint-app');
const { untilStopped } = require('./pending');
const { forPaint, whileDrawing } = require('./paint-said');
const { paintIdea } = require('./paint-subject');

const FRESH_MS = 12 * 60e3; // so long "make it darker" is about the picture
const YES_MS = 90e3; // so long a bare "yes" means the sketch that has just been shown, unless he has said something else since: it is paid for
const CLEAR = 0.06; // how hard the edges of an unfinished picture must be to draw from it
const LINES = new Set(['ink', 'pencil', 'colouring', 'chalk', 'blueprint']);
const NUDGE = 24; // pixels: further than a mouse moves when the table is bumped
const SLIP = 12; // by so many pixels a canvas may be pointed out too large
const ASK_ABOVE = 0.15; // dollars for one wish, above which he asks first
const OUT_OF_REACH = new Set(['noaccess', 'nokey', 'quota', 'network', 'rate', 'auth', 'timeout', 'broken']);
const WHY = {
  noaccess: 'Your OpenAI account can’t make pictures yet, so I drew it myself.', nokey: 'I drew this one myself.', quota: 'Your OpenAI account is out of credit, so I drew it myself.',
  network: 'I can’t reach OpenAI right now, so I drew it myself.', rate: 'OpenAI is busy, so I drew it myself.', auth: 'OpenAI didn’t accept the key, so I drew it myself.', timeout: 'That took too long, so I drew it myself.', broken: 'The picture didn’t arrive, so I drew it myself.',
};
const stopped = (e) => e?.code === 'stopped' || e?.name === 'AbortError' || e?.name === 'Aborted';
const cents = (usd) => (usd < 1 ? `${Math.max(1, Math.round(usd * 100))} cents` : `$${usd.toFixed(2)}`);
const lower = (s) => (/^[A-Z][a-z]/.test(s) && !/^(?:[A-Z][a-z]+ ){1,}[A-Z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** "draw my boat" is under way as "Drawing your boat". */
function doing(c) {
  if (c?.doing) return c.doing;
  const s = (c?.subject || '').replace(/\bmy\b/gi, 'your').replace(/\bour\b/gi, 'your');
  return !s || /^(?:for|about|with|that|to)\b/i.test(s) || s.length > 70 ? 'Working on it' : `Drawing ${lower(s)}`;
}

class Studio {
  /**
   * @param deps board, maker (images.js), easel { read, picture, crop, grid, effect }, trace(image, options), agent, talk,
   *   planner { plan(image, box, options), touchUp(image, seen, box, options) } strokes for the mouse in Paint, or null,
   *   screenSize() [w, h] of the user's display, grab() the live screen for finding a calm place, desktop { get, set }, copied() the copied picture or null, sources where else a picture of theirs may be
   */
  constructor(deps) {
    Object.assign(this, deps);
    this.now = null; // { id, c, versions, at, touched, loose }
    this.job = null; // what is being made
    this.sources ||= new Sources({ copied: this.copied, files: this.agent.files || { find: async () => [] }, front: () => null, look: async () => null, region: async () => null });
    let walls = {};
    this.kept ||= { get: () => walls, set: (w) => (walls = w) }; // the wallpaper before Bob's, and Bob's; the app writes them down
    this.sent = new Set(); // copied pictures that may go to OpenAI, by their fingerprint
    this.board.onAction(({ id, action }) => {
      if (id === this.gift?.id) return void this.unwrap(action);
      if (id !== this.now?.id) return;
      if (action === 'backto') return this.show();
      if (this.pressed(action)) return;
      const wish = this.ideas().find((i) => i.id === action);
      if (wish) this.press(wish.say);
    });
  }

  get version() {
    return this.now?.versions?.[this.now.at] || null;
  }

  ideas() {
    const { now, version } = this;
    if (version?.ref) return buttons(version);
    if (version?.mock) return this.mockIdeas(version);
    if (version?.picks) return [{ id: 'again', label: `${['', '', 'Two', 'Three', 'Four'][version.picks.length]} others`, say: `${['', '', 'two', 'three', 'four'][version.picks.length]} other ones` }];
    const [, sky] = /\bsky (night|dusk|day|dawn|sunset|winter|storm|overcast)/.exec(version?.script || '') || [];
    return now ? ideas(version.c, { hand: !!version.script, hour: /night|dusk/.test(sky) ? 'night' : sky && version.c.style !== 'blueprint' ? 'day' : '' }).filter((i) => i.id !== 'wallpaper' || process.platform === 'win32') : [];
  }

  // ------------------------------------------------------------ one at a time ---
  /**
   * Runs one piece of work that every stop ends, however it is said.
   * @param signal comes with what a job of the agent's asks for
   * @param bill what it costs is added to its `usd`
   */
  async work(fn, { signal, title, bill = { usd: 0 } } = {}) {
    if (signal?.aborted || this.talk.stopped?.signal?.aborted) return { ok: false, stopped: true, text: '' };
    this.job?.stop.abort();
    const stop = new AbortController(), job = (this.job = { stop, title, bill, inside: !!signal, by: bill.by === undefined ? this.agent.by || null : bill.by }), { epoch } = this.talk;
    this.agent.running || this.talk.setState?.('drawing'); // so the bar has its red button
    const outer = () => stop.abort(), parents = new Set([signal, this.talk.stopped?.signal].filter(Boolean));
    for (const parent of parents) {
      parent.addEventListener('abort', outer, { once: true });
      if (parent.aborted) stop.abort();
    }
    const watch = setInterval(() => {
      // Said "stop", went to rest, or closed the board while it was still empty.
      if (this.talk.epoch !== epoch || (job.id && !this.board.current())) stop.abort();
    }, 60);
    try {
      stop.signal.throwIfAborted();
      const result = await fn(stop.signal, job);
      stop.signal.throwIfAborted();
      return result;
    } catch (e) {
      if (!this.job || this.job === job || job.id !== this.job.id) this.leave(job);
      if (stopped(e) || stop.signal.aborted) return { ok: false, stopped: true, text: '', error: e };
      if (e.code === 'refused') return { ok: false, refused: true, text: 'Okay, I won’t.' };
      throw e;
    } finally {
      clearInterval(watch);
      for (const parent of parents) parent.removeEventListener('abort', outer);
      if (this.job === job) {
        this.job = null;
        if (!this.agent.running && !this.agent.approval && ['drawing', 'asking'].includes(this.talk.state)) this.talk.setState('ready');
      }
    }
  }

  /** Has the image model make something, and notes what it cost where it belongs. */
  order(job, c, how) {
    how.signal?.throwIfAborted();
    const { thrift } = this.agent, from = Date.now();
    return this.maker.make(c, { ...how, onCost: (usd) => {
      job.bill.usd += usd;
      if (job.by) this.talk.emit?.('spent', { usd, by: job.by });
      if (job.inside && thrift?.busy) thrift.ledger.usd += usd; // part of what that job cost
    } }).then((made) => ((this.lasted ||= {})[c.quality || 'medium'] = Date.now() - from, made)); // the next wait says how long this took
  }

  /** Nothing half done stays behind: back to the picture before, or an empty table. */
  leave(job) {
    if (!job.id || this.board.current()?.id !== job.id) return;
    if (this.now?.id === job.id && this.version) this.show();
    else this.board.close(job.id);
  }

  async ask(question) {
    if (!this.agent.running) this.agent.halted = false;
    return (await this.agent.askApproval(question)).yes;
  }

  // A drawing may still be asking after the queue has moved it to rendering.
  // Dismiss only the question this call opened, never a later job's question.
  async permission(signal, start) {
    if (!signal) return start();
    const { agent } = this;
    let mine;
    try {
      return await untilStopped(signal, () => {
        const before = agent.approval, result = start();
        if (agent.approval !== before) mine = agent.approval;
        return result;
      });
    } finally {
      if (signal.aborted && mine && agent.approval === mine) agent.answer(false, 'they pressed stop', mine.id);
    }
  }

  /** May this be spent? Beyond the budget, or for something dear, he asks. */
  async afford(usd, what, signal) {
    const { agent } = this, over = agent.spent + usd > agent.limit;
    if (!over && usd < ASK_ABOVE) return true;
    const yes = await this.permission(signal, () => this.ask(over ? `${what} costs about ${cents(usd)}, and you’ve used $${agent.spent.toFixed(2)} this session. Go ahead?` : `${what} will cost about ${cents(usd)}. Go ahead?`));
    signal?.throwIfAborted();
    if (yes && over) agent.limit = agent.spent + usd + this.budget();
    return yes;
  }

  /** For the maker: when it has to go on with a dearer model, what was agreed to no longer holds. Asked once for all of a wish. */
  again(c, inputs = 0, signal) {
    let said = null;
    return () => (said ||= this.afford(this.maker.price({ ...c, inputs }), `This account needs another picture model. ${c.n > 1 ? `Making ${c.n} pictures` : 'A picture'}`, signal));
  }

  // ----------------------------------------------------------------- showing ---
  /** Puts the current version on the board, or on the screen itself. */
  show() {
    const { now, version: v } = this;
    now.touched = Date.now();
    this.aside = false;
    if (now.loose) return this.lay(v);
    this.board.show({ id: now.id, kind: 'picture', title: v.c.title, source: `picture ${v.c.wish}`, image: v.image, waiting: null, actions: this.ideas().map(({ id, label }) => ({ id, label })), extra: this.extras() });
  }

  keep(v, { fresh = false, id, loose = false } = {}) {
    if (fresh || !this.now) this.now = { id, versions: [], at: -1, loose };
    v.thumb = undefined;
    if (this.saying) v.did = this.saying; // what the strip of versions calls it
    this.saying = '';
    // After going back, what came later makes room.
    this.now.versions.splice(this.now.at + 1);
    this.now.versions.push(v);
    if (this.now.versions.length > 12) this.now.versions.splice(1, 1); // the first is never forgotten
    this.now.at = this.now.versions.length - 1;
    this.show();
  }

  /** @param making from making(): his sketch of it, or that the picture which is there stays to be seen while it is changed */
  wait(job, c, title, preview, making) {
    job.id = this.board.show({ ...(job.id ? { id: job.id } : {}), kind: 'picture', title: c.title, waiting: { title, ...(preview ? { preview } : {}), ...(c.n > 1 ? {} : { size: c.size }) }, actions: [], ...(making ? { extra: { making } } : {}) });
    return job.id;
  }

  /**
   * Paints a picture on the board stroke by stroke. @param src the picture, or its pixels
   * @returns false when it is unfinished and still too much of a blur to draw from
   */
  async watch(id, src, signal, { ms, unfinished = false, lines } = {}) {
    const image = src.data ? src : await untilStopped(signal, () => this.easel.read({ src, most: 900 }, signal));
    if (unfinished && sharpness(image) < CLEAR) return false;
    if (signal.aborted) throw Object.assign(new Error('stopped'), { code: 'stopped' });
    const traced = await untilStopped(signal, () => this.trace(image, { lines }, signal));
    if (signal.aborted) throw Object.assign(new Error('stopped'), { code: 'stopped' });
    const painting = this.board.strokes(id, { width: traced.width, height: traced.height, strokes: traced.strokes.map(({ d, color, width, fill }) => ({ d, color, width, fill })), base: base(image, traced.kind), ms: ms || timeFor(traced) });
    // The board finishes by itself when it is closed; a stop need not wait for it.
    await untilStopped(signal, () => painting);
    return true;
  }

  // ------------------------------------------------------------- new pictures ---
  /**
   * @param o hand: let them watch, screen: on the screen itself, box: { x, y, w, h } of a canvas in real pixels, copied: start from the copied picture,
   *   place: the part of the screen they named, signal, onBegin(text) as soon as it is under way
   * @returns { ok, text for the user, note for the model, ask: true when the model has to write the scene }
   */
  create(wish, { hand: watching = false, screen = false, place = null, box = null, ref = null, paint: mouse = false, signal, bill, onBegin = () => {} } = {}) {
    const c = commission(wish, { screen: this.screenSize() });
    if (mouse) return this.inPaint(c, { ref, seconds: ref?.how?.seconds, best: ref?.how?.best, signal, bill, onBegin });
    if (screen) Object.assign(c, { background: 'transparent', loose: true, format: 'square', size: FORMATS.square, place });
    if (box) return this.planner && this.paintInFront ? this.inBox(c, box, { ref, signal, bill, onBegin }) : this.inside(c, box, { ref, signal, bill, onBegin });
    return this.work(async (stop, job) => {
      const own = c.free || !this.maker.model;
      if (own) return this.byHand(c, { stop, job, watching, onBegin, why: c.free ? '' : WHY[this.maker.key ? 'noaccess' : 'nokey'] });
      const usd = this.maker.price(c);
      if (!(await this.afford(usd, c.n > 1 ? `Making ${c.n} pictures` : c.quality === 'high' ? 'A picture at the best quality' : 'A picture'))) return { ok: false, refused: true, text: 'Okay, I won’t.' };
      try {
        return await this.generate(c, { stop, job, watching, onBegin });
      } catch (e) {
        if (stopped(e) || stop.aborted || !OUT_OF_REACH.has(e.code)) throw e;
        return this.byHand(c, { stop, job, watching, onBegin, why: WHY[e.code], failed: e });
      }
    }, { signal, bill, title: c.title }).catch((e) => ({ ok: false, text: e.message, note: `The picture could not be made: ${e.message}` }));
  }

  async generate(c, { stop, job, watching, onBegin }) {
    // While the picture is on its way, his own first idea of it is sketched where it will be.
    const title = 'OpenAI is painting it', m = c.loose || c.n > 1 ? null : this.making(c);
    let last = null;
    if (m) this.wait(job, c, title, null, m);
    onBegin(c);
    if (c.n > 1) return this.several(c, { stop, job });
    if (m) void this.sketchFor(job, c, m, stop);
    let painting = null;
    const lines = LINES.has(STYLES[c.style]?.by);
    // Drawing by hand begins with a look at the unfinished picture. Where nothing of that is shown, it is not paid for.
    const glances = c.loose || lines ? 0 : watching ? Math.max(1, GLANCES[c.quality] || 0) : GLANCES[c.quality] || 0;
    const { image, usd } = await this.order(job, { ...c, glances }, {
      signal: stop, agree: this.again(c),
      onPartial: (partial) => {
        last = partial;
        if (c.loose) return;
        // An unfinished picture that is clear enough is enough to begin drawing: no moment is lost by watching.
        // While it is still a blur, or all lines, its strokes would be blots: then it is only shown, or not at all.
        const show = () => lines || this.wait(job, c, title, partial, m);
        if (!watching || lines) return void (painting || show());
        painting ||= this.watch(job.id, partial, stop, { unfinished: true }).then((begun) => { if (!begun && !stop.aborted && last === partial) show(); if (!begun) painting = null; return begun; }, (e) => { if (!stopped(e)) console.error('Drawing:', e.message); return true; });
      },
    });
    const v = { c, image, usd };
    if (c.loose) return this.onScreen(v, stop);
    last = image;
    if (watching && !(await painting)) await this.watch(job.id, image, stop, { ms: 4600 }).catch((e) => { if (stopped(e)) throw e; console.error('Drawing:', e.message); });
    if (stop.aborted) throw Object.assign(new Error('stopped'), { code: 'stopped' });
    this.keep(v, { fresh: true, id: job.id });
    return { ok: true, text: 'Here you go.', note: `On the board: ${c.title}.${this.tooLong(c)}` };
  }

  tooLong(c) {
    return c.tooLong ? ' The words for it were too many to letter well, so they are left out; offer to add them as text.' : '';
  }

  /** His own drawing, from words he knows; anything else the model has to put into a scene. */
  async byHand(c, { stop, job, watching = true, onBegin, why = '', script = null, given = null }) {
    const known = script ? { script, sure: true } : compose(wishFor(c), { alone: c.background === 'transparent' || c.loose, say: c.say, seed: c.wish, ratio: c.size[0] / c.size[1] });
    if (!given && !known?.sure) {
      this.leave(job);
      return { ok: false, ask: true, text: '', note: `${why.includes(',') ? `${why.split(',')[0]}. ` : ''}Draw it yourself with one command, 12 to 30 items: scene TITLE | item | item\n${guide()}` };
    }
    let svg = given?.svg, unknown = [];
    if (!svg) ({ svg, unknown } = paint(known.script, { w: c.size[0], h: c.size[1], medium: this.medium(c), clear: c.background === 'transparent', sticker: c.style === 'sticker', seed: c.seed || c.wish }));
    if (!c.loose && !job.id) this.wait(job, c, 'I’m drawing');
    onBegin(c);
    // A critical look at a small copy before anyone sees it. It is enough to begin with, too.
    const small = await untilStopped(stop, () => this.easel.read({ src: svg, most: 640 }, stop)), { faults } = look(small);
    if (faults.includes('blank')) {
      this.leave(job);
      return { ok: false, ask: true, text: '', note: 'The drawing came out empty. Nothing was shown. Write it again with larger things inside 0 to 100.' };
    }
    if (faults.includes('cut') && given) svg = given.svg.replace(/viewBox="([^"]+)"/, (_, b) => { const [x, y, w, h] = b.split(' ').map(Number); return `viewBox="${x - w * 0.09} ${y - h * 0.09} ${w * 1.18} ${h * 1.18}"`; });
    const sound = !faults.includes('pale') && !(faults.includes('cut') && given);
    // Drawn once, then handled as a picture: its filters are too slow to be worked out again at every size.
    const full = untilStopped(stop, () => this.easel.picture({ src: svg }, stop)).then((p) =>
      faults.includes('pale') ? untilStopped(stop, () => this.easel.effect({ src: p, name: 'contrast', amount: 1.6 }, stop)) : p);
    full.catch(() => {});
    if (watching && !c.loose) await this.watch(job.id, sound ? small : await full, stop, given || LINES.has(this.medium(c)) ? {} : { lines: false }).catch((e) => { if (stopped(e)) throw e; console.error('Drawing:', e.message); });
    const image = await full;
    const v = { c, script: known?.script || null, image };
    if (c.loose) return this.onScreen(v, stop, why);
    if (stop.aborted) throw Object.assign(new Error('stopped'), { code: 'stopped' });
    this.keep(v, { fresh: this.now?.id !== job.id, id: job.id });
    return { ok: true, text: why || 'Here you go.', note: `On the board: ${c.title}, drawn by you.${script && faults.includes('empty') ? ' A look at it: almost nothing happens in one half. Send the scene once more with something there, or larger things.' : ''}${unknown.length ? ` Not understood: ${unknown.slice(0, 5).join(', ')}.` : ''}` };
  }

  medium(c) {
    return STYLES[c.style]?.by || (c.quality === 'low' && c.format === 'square' ? 'flat' : 'paint');
  }

  /** A scene that the model wrote, or an SVG as the last resort. */
  scene(text, { screen = false, signal, onBegin = () => {} } = {}) {
    const wish = this.asked || '', t = String(text).trim();
    const given = /<svg[\s>]/i.test(t) ? cleanSvg(t) : null;
    if (/<svg[\s>]/i.test(t) && !/<(?:path|rect|circle|ellipse|line|poly\w+|text|use)\b/.test(given?.svg || '')) throw new Error('that SVG could not be used');
    const first = t.split(/[|\n]/)[0].trim(), title = given ? /<title>([^<]{1,60})<\/title>/.exec(given.svg)?.[1] || 'Drawing' : first.slice(0, 60);
    const c = { ...commission(wish || title, { screen: this.screenSize() }), title: titleOf(title, 'Drawing'), wish: wish || title };
    if (given) c.size = [given.width, given.height];
    if (screen) Object.assign(c, { background: 'transparent', loose: true, size: FORMATS.square });
    if (this.pending && Date.now() - this.pending.at < 5 * 60e3 && this.pending.loose) Object.assign(c, { background: 'transparent', loose: true, size: FORMATS.square });
    if (!given) {
      const test = count(t);
      if (test.count < 2) throw new Error(`a scene needs items such as "sky day | hills 60 | cat 40 90 40"${test.unknown.length ? `; not understood: ${test.unknown.slice(0, 6).join(', ')}` : ''}`);
      if (/\bclear\b/.test(t)) c.background = 'transparent';
      else if (!c.loose) c.background = 'opaque';
    }
    return this.work((stop, job) => this.byHand(c, { stop, job, onBegin, script: given ? null : t, given }), { signal, title: c.title });
  }

  // ------------------------------------------------------------ on the screen ---
  /** Lays a loose picture where the screen is calm, drawn stroke by stroke. */
  async onScreen(v, stop, why = '') {
    const image = await untilStopped(stop, () => this.easel.read({ src: v.image, most: 700 }, stop));
    const traced = await untilStopped(stop, () => this.trace(image, { size: 420 }, stop));
    if (stop.aborted) throw Object.assign(new Error('stopped'), { code: 'stopped' });
    v.strokes = { width: traced.width, height: traced.height, strokes: traced.strokes.map(({ d, color, width, fill }) => ({ d, color, width, fill })), ms: Math.min(6500, timeFor(traced)) };
    v.ratio = image.width / image.height;
    if (this.now && !this.now.loose) this.board.close(this.now.id); // it would lie on top of the new one
    this.spot = null;
    this.keep(v, { fresh: true, id: `screen${Date.now()}`, loose: true });
    await this.placed;
    return { ok: true, text: why || 'There it is.', note: 'It is on their screen; `clear` takes it away.' };
  }

  lay(v) {
    this.placed = (async () => {
      const shot = await this.grab(), grey = shot.look, W = 384, H = 216, ratio = v.ratio || 1;
      const { place } = v.c;
      let h = Math.round(H * (place?.corner || (place?.across && place.down) ? 0.32 : 0.5)), w = Math.round((h * ratio * W) / H / (shot.w / shot.h));
      if (w > W * 0.6) (h = Math.round((h * W * 0.6) / w)), (w = Math.round(W * 0.6));
      // A changed picture stays where it is, and is not drawn all over again.
      const again = !!this.spot, spot = this.spot || (grey?.length === W * H && (place ? namedPlace(grey, W, H, { width: w, height: h }, place) : calmPlace(grey, W, H, { width: w, height: h }))) || { x: (W - w) / 2, y: (H - h) / 2 };
      this.spot = spot;
      if (again) this.agent.emit('clear');
      const kx = shot.w / W, ky = shot.h / H;
      this.agent.emit('draw', { op: 'picture', image: v.image, ...(again ? {} : { strokes: v.strokes }), x: spot.x * kx, y: spot.y * ky, w: w * kx, h: h * ky, shot: { w: shot.w, h: shot.h, displayId: shot.displayId } });
    })().catch((e) => console.error('On the screen:', e.message));
  }

  // ------------------------------------------------------- inside a program ---
  /** Which window is in front, and where its inside is: changes as soon as another comes up or this one moves. */
  front() {
    const { input } = this.agent, id = input.foreground(), a = id ? input.area(id) : null;
    return { id, area: a, key: a ? [id, a.x, a.y, a.w, a.h].join() : '' };
  }

  /** The button of a tool. Paint calls two things "Brushes": the button, and what it stands in together with its list. */
  async tool(name, signal) {
    const { uia, input } = this.agent, hwnd = input.foreground();
    const all = await uia.scout?.ask?.({ kind: 'named', hwnds: uia.layers(hwnd), names: [name], partly: false }, 1500).catch(() => null);
    const there = (Array.isArray(all) ? all : []).filter((r) => !r.away && r.w > 0), whole = there.find((r) => r.type === 50031) || there.sort((a, b) => a.y - b.y)[0];
    const hit = whole || (await this.agent.findNamed([name], signal, { tries: 1, exact: true }).catch(() => null));
    return hit && { x: hit.x, y: Math.round(hit.y - (hit.type === 50031 ? (hit.h || 0) / 4 : 0)) }; // the lower half of a split button opens its list
  }

  /** Where Paint's colours are on the screen: above the canvas, in the same window. */
  async squares(box) {
    const { area: a } = this.front(), { src, bounds: b } = await this.wide();
    if (!a) return new Map();
    const px = await this.easel.read({ src, most: 8192 }), k = px.width / b.width;
    const found = palette(px, { x: (a.x - b.x) * k, y: (a.y - b.y) * k, w: a.w * k, h: (box.y - a.y) * k });
    return new Map([...found].map(([name, p]) => [name, { x: Math.round(b.x + p.x / k), y: Math.round(b.y + p.y / k) }]));
  }

  /**
   * Their mouse is held down for every line, so not one may land on the desktop or in a window behind.
   * @returns the canvas, without the few pixels by which it was pointed out too large
   */
  within(box, { area: a }) {
    const no = (why) => Object.assign(new Error(why), { area: a });
    // Lines on the desktop or in a folder would drag their files about.
    if (!a || /^explorer(?:\.exe)?$/i.test(this.agent.input.foregroundExe?.() || '')) throw no('there is no program with a canvas in front. Open one, or bring it to the front, and then point out its canvas');
    const x = Math.max(box.x, a.x), y = Math.max(box.y, a.y), x2 = Math.min(box.x + box.w, a.x + a.w), y2 = Math.min(box.y + box.h, a.y + a.h);
    if (Math.max(x - box.x, y - box.y, box.x + box.w - x2, box.y + box.h - y2) > SLIP) throw no('that canvas reaches past the window in front, so not a line was drawn. Look again and give the corners of the empty canvas inside that window');
    return { x, y, w: x2 - x, h: y2 - y };
  }

  /** The same canvas with Paint's own tools, where he can find them; else with what is in its hand. */
  async inBox(c, box, o) {
    const where = this.front(), r = await this.inPaint(c, { ...o, box: this.within(box, where) });
    return r.ask ? this.inside(c, box, o) : r;
  }

  /** Draws with the user's own mouse on a canvas that the model has pointed out. */
  inside(c, box, { ref = null, signal, bill, onBegin, owner }) {
    const draw = async (stop, job) => {
      stop.throwIfAborted();
      const where = this.front();
      const source = this.agent.input.front?.();
      const document = isPaint(source) && documentName(source.title);
      const current = () => {
        const { input } = this.agent;
        if (this.front().key !== where.key) return false;
        return !document || documentName(input.raw?.titleOf?.(where.id) ?? input.front?.()?.title) === document;
      };
      box = this.within(box, where);
      if (box.w < 120 || box.h < 90) throw new Error('that canvas is too small to draw on');
      const ratio = Math.max(0.5, Math.min(2, box.w / box.h)), h = 700, size = { w: Math.round(h * ratio), h };
      const known = ref ? null : paintIdea(c, ratio, true);
      let src, ink = null;
      const own = c.free || !this.maker.model;
      if (ref) src = ref.image;
      else if (known?.sure || own) {
        if (!known?.sure) return { ok: false, ask: true, text: '', note: `There is no picture to copy from. Draw it with stroke commands, or: scene TITLE | item | item\n${guide()}` };
        // Its colours from the one, its lines from the other: the same drawing twice.
        [src, ink] = ['flat', 'colouring'].map((medium) => paint(known.script, { ...size, medium, clear: medium === 'flat', seed: c.wish }).svg);
      } else {
        const quick = { ...c, quality: 'low', background: 'opaque', size: ratio > 1.2 ? FORMATS.landscape : ratio < 0.8 ? FORMATS.portrait : FORMATS.square, prompt: `${c.subject}.\nSimple bold picture on a pure white background: clean dark outlines, about six flat colours, large shapes, no shading, no texture, no background scenery, no text.` };
        if (!(await this.afford(this.maker.price(quick), 'A picture to draw from', stop))) return { ok: false, refused: true, text: 'Okay, I won’t.' };
        ({ image: src } = await untilStopped(stop, () => this.order(job, quick, { signal: stop, agree: this.again(quick, 0, stop) })));
      }
      onBegin(c);
      const read = (src) => untilStopped(stop, () => this.easel.read({ src, most: 900 }, stop));
      const trace = (image, options) => untilStopped(stop, () => this.trace(image, options, stop));
      const image = await read(src), k = Math.min(box.w / image.width, box.h / image.height);
      const traced = await trace(ref ? hand.vivid(image) : image, { most: ref ? 300 : 90, size: 340, brush: false, hatch: (ref ? 6 : 9) / k, inks: hand.INKS, ...(ink ? { lines: false } : {}) });
      // A drawing that is all lines has nothing to be coloured in: its lines are followed, and that is all.
      const lines = traced.kind === 'lines' ? {} : ref ? { kind: 'lines', strokes: (await trace(image, { after: true, medium: 'lines', size: 460 })).strokes } : await trace(ink ? await read(ink) : image, { lines: true, hatch: 4 / k });
      const plan = hand.plan(traced, box, { lines: lines.kind === 'lines' ? lines : null, ...(ref ? { seconds: 85, most: 500, share: 0.35 } : {}) }), { agent } = this;
      const steady = agent.steady(stop), { input } = agent;
      /** Is the pointer still where he left it? He lifts it hundreds of times, and each time they may reach for the mouse. */
      const mine = () => {
        const p = input.cursor(), left = input.expected;
        if (left && Math.hypot(p.x - left.x, p.y - left.y) > NUDGE) {
          input.noteUser(p);
          throw new Aborted('user');
        }
        steady();
      };
      // Making the picture took a while: is everything still where it was pointed out?
      if (!current()) throw new Error('the window in front has changed or moved in the meantime, so not a line was drawn. Look again and point out the canvas');
      const check = (p) => {
        stop.throwIfAborted();
        const at = input.windowAt?.(p.x, p.y);
        if (!current() || (at !== undefined && String(at) !== String(where.id))) throw new Error('the drawing window changed or is covered. I stopped drawing');
      };
      const press = async (hit) => {
        await waitForCanvas(input, where.id, stop);
        mine();
        check(hit);
        await input.click(hit.x, hit.y, { signal: stop, sure: () => check(hit) });
      };
      let squares = null; // where the colours are, by name
      const deps = {
        ...(ref ? { seconds: 100 } : {}),
        signal: stop, mine, front: () => current() ? where.key : '',
        stroke: async (points) => {
          await waitForCanvas(input, where.id, stop);
          mine();
          check(points[0]);
          return input.stroke(points, stop, { sure: () => check(points[0]) });
        },
        seen: async (points) => {
          await new Promise((r) => setTimeout(r, 120)); // until it is on the screen
          // Every dot of the screen: in a smaller picture a thin line has no colour of its own.
          if (!current()) return null;
          const { src: dataUrl, bounds: b } = await untilStopped(stop, () => this.wide()), some = [0.12, 0.25, 0.4, 0.55].map((f) => points[Math.floor((points.length - 1) * f)]);
          return untilStopped(stop, () => this.easel.mark({ src: dataUrl, points: some.map((p) => [(p.x - b.x) / b.width, (p.y - b.y) / b.height]) }, stop).catch(() => null));
        },
        pick: async (name) => {
          // Not every Paint tells what its colours are called. Then they are found by looking, once.
          const hit = squares?.get(name) || (await agent.findNamed([name], stop, { tries: squares ? 1 : 2, exact: true }).catch(() => null)) || (squares ||= await this.squares(box).catch(() => new Map())).get(name);
          if (!hit) return false;
          await press(hit);
          await new Promise((r) => setTimeout(r, 90));
          return true;
        },
      };
      let done = await hand.draw(plan, deps);
      // Nothing there, or not in colour: Paint had another tool in its hand, such as the one that selects. He takes a brush, or else the pencil, and begins again.
      for (const tool of ['Brushes', 'Pencil']) {
        if (!['nothing', 'tool'].includes(done.cut) || stop.aborted) break;
        const hit = await this.tool(tool, stop);
        if (!hit) continue;
        await press(hit);
        await new Promise((r) => setTimeout(r, 250));
        if (this.front().key !== where.key) {
          // Escape is only for a list belonging to the original window.
          const popup = () => input.popupsOver?.(where.id)?.some((id) => String(id) === String(input.foreground()));
          if (!popup()) throw new Error('the drawing window changed. I stopped drawing');
          await waitForCanvas(input, where.id, stop);
          if (!popup()) throw new Error('the drawing window changed. I stopped drawing');
          await input.combo(['esc'], stop);
          await new Promise((r) => setTimeout(r, 200));
        }
        if (this.front().key !== where.key) throw new Error('the drawing window changed. I stopped drawing');
        done = await hand.draw(plan, deps);
      }
      if (done.cut === 'tool' && !stop.aborted) done = await hand.draw(plan, { ...deps, trust: true });
      if (stop.aborted) throw Object.assign(new Error('stopped'), { code: 'stopped' });
      if (done.cut === 'nothing') throw new Error('the first line left nothing on the canvas. Pick a brush or pencil and check where the canvas is, then try again');
      const some = done.cut === 'window' ? ' The window was moved or another came to the front, so it is unfinished.' : done.cut === 'time' ? ' It was cut short so as not to take too long.' : '';
      if (!done.lines) return { ok: false, text: 'I couldn’t get any lines onto that canvas.' };
      return { ok: !some, text: some ? `I stopped after ${done.lines} strokes.${some}` : 'There it is.', note: `Drew ${c.title} on the canvas with ${done.lines} strokes in ${Math.round(done.ms / 1000)} s.${some}${done.missing.length ? ` There was no ${[...new Set(done.missing)].join(', ')} to pick, so those colours are missing.` : ''}` };
    };
    // Changing tools on the same sheet must not replace the queue's stop button.
    return owner ? draw(owner.stop.signal, owner) : this.work(draw, { signal, bill, title: c.title });
  }

  // ------------------------------------------------------------------ changes ---
  /** @param a from wish.js: what they want of the picture that is there */
  follow(a, { signal, bill, onBegin = () => {} } = {}) {
    const { now, version: v } = this;
    if (!now) return Promise.resolve({ ok: false, note: 'There is no picture of yours to change.' });
    if (a.kind === 'mock') return this.onMock(a, { signal, bill, onBegin });
    if (a.kind === 'mix') return this.mix(a, { signal, bill, onBegin });
    if (a.kind === 'versus') return Promise.resolve(this.versus(a));
    if (a.kind === 'large') return Promise.resolve(this.large(a));
    this.saying = versions.calledBy(a);
    const c = v.c, anew = v.ref && (a.kind === 'again' ? { kind: 'redo', seed: now.versions.length + 7 } : a.kind === 'style' && NEAREST[a.style] ? { kind: 'redo', medium: NEAREST[a.style] } : ['redo', 'compare', 'original', 'paint'].includes(a.kind) ? a : null);
    if (anew) return this.redo(anew, { signal, bill, onBegin });
    if (a.kind === 'again') {
      const again = { ...c, n: Math.max(1, a.n || 1) };
      // Another one of his own drawings: the same words, other chance.
      if (v.script) {
        const seed = `${c.wish}#${now.versions.length + 1}`, other = compose(wishFor(c), { seed, alone: c.background === 'transparent', say: c.say, ratio: c.size[0] / c.size[1] });
        return this.remake(other?.sure ? { ...v, script: other.script } : v, { ...again, n: 1, seed }, onBegin, signal, true);
      }
      return this.regenerate(again, { signal, bill, onBegin });
    }
    if (a.kind === 'version') return Promise.resolve(this.turnTo(a));
    if (a.kind === 'effect') return this.work(async (stop) => {
      const image = await untilStopped(stop, () => this.easel.effect({ src: v.image, name: a.effect, amount: a.amount }, stop));
      this.keep({ ...v, image, script: null });
      return { ok: true, text: '', note: `Done on the board: ${a.effect}.` };
    }, { signal });
    if (a.kind === 'wallpaper' || a.kind === 'oldwallpaper') return this.wallpaper(a.kind === 'oldwallpaper');
    if (a.kind === 'format') {
      const size = FORMATS[a.format], next = { ...c, format: a.format, size };
      if (v.script) return this.remake(v, next, onBegin, signal);
      if (!c.say) return this.work(async (stop) => {
        const image = await untilStopped(stop, () => this.easel.crop({ src: v.image, ratio: size[0] / size[1] }, stop));
        this.keep({ ...v, c: next, image });
        return { ok: true, text: '', note: `The picture is now ${a.format}.` };
      }, { signal });
      return this.edit(`Recompose this picture for a ${a.format} format. Nothing important may be cut off.`, next, { signal, bill, onBegin });
    }
    if (a.kind === 'style') {
      const next = { ...c, style: a.style };
      if (v.script) return this.remake(v, next, onBegin, signal);
      if (!this.reach()) return Promise.resolve(this.beyond(a.words));
      return this.edit(a.words, next, { style: a.style, signal, bill, onBegin });
    }
    const next = a.notext ? { ...c, say: '' } : c;
    if (v.script) {
      const script = a.notext ? v.script.replace(/\s*\|\s*text [^|]*/g, '') : alter(v.script, a.change);
      if (script) return this.remake({ ...v, script }, next, onBegin, signal);
      if (!this.reach() || c.free) return Promise.resolve({ ok: false, ask: true, text: '', note: `The picture on the board is this scene: ${v.script}\nWrite it again with the change: scene ${c.title} | item | item\n${guide()}` });
    } else if (!this.reach()) return Promise.resolve(this.beyond(a.change));
    return this.edit(a.change, next, { signal, bill, onBegin });
  }

  reach() {
    return !!this.maker.model;
  }

  beyond() {
    return { ok: false, text: 'Your OpenAI account can’t change pictures, sorry. I can still make it darker, brighter, square or black and white.', note: 'Changing a picture needs OpenAI image generation, which this account does not have.' };
  }

  /** His own drawing again with something changed: free, and nothing else moves. */
  remake(v, c, onBegin, signal, watching = false) {
    return this.work(async (stop, job) => {
      job.id = this.now.loose ? null : this.now.id;
      const { svg } = paint(v.script, { w: c.size[0], h: c.size[1], medium: this.medium(c), clear: c.background === 'transparent', sticker: c.style === 'sticker', seed: c.seed || c.wish });
      onBegin(c);
      const image = await this.easel.picture({ src: svg });
      if (stop.aborted) throw Object.assign(new Error('stopped'), { code: 'stopped' });
      if (watching && job.id) await this.watch(job.id, image, stop, { ms: 3200 }).catch((e) => { if (stopped(e)) throw e; });
      this.keep({ c, script: v.script, image, ratio: c.size[0] / c.size[1] });
      return { ok: true, text: '', note: 'The picture on the board is changed.' };
    }, { signal });
  }

  async regenerate(c, { signal, bill, onBegin }) {
    if (!this.reach()) return this.beyond();
    if (!(await this.afford(this.maker.price(c), c.n > 1 ? `Making ${c.n} pictures` : 'A picture'))) return { ok: false, refused: true, text: 'Okay, I won’t.' };
    return this.work(async (stop, job) => {
      if (this.board.current()?.id === this.now.id) job.id = this.now.id;
      const m = this.making(c), title = 'OpenAI is painting another one';
      if (c.n < 2) this.wait(job, c, title, null, m);
      onBegin(c);
      if (c.n > 1) return this.several(c, { stop, job });
      void this.sketchFor(job, c, m, stop);
      const seen = this.now.versions.length;
      const { image } = await this.order(job, { ...c, prompt: `${c.prompt}\nAnother version than before (number ${seen + 1}): a clearly different arrangement and point of view.` }, { signal: stop, agree: this.again(c), onPartial: (p) => this.wait(job, c, title, p, m) });
      this.keep({ c, image });
      return { ok: true, text: 'Here’s another one.', note: 'Another version is on the board.' };
    }, { signal, bill }).catch((e) => ({ ok: false, text: e.message, note: e.message }));
  }

  /** Has the image model change the picture. @param from another picture than the one on the board */
  async edit(change, c, { style, signal, bill, onBegin = () => {}, from = null, onto, title } = {}) {
    const inputs = 1, price = this.maker.price({ ...c, n: 1, inputs }), theirs = !from && this.version?.ref;
    // A drawing after a picture of theirs shows what that picture shows.
    if (theirs && !(await this.mayGo([theirs], 'Changing that needs OpenAI. Send your picture there?'))) return { ok: false, refused: true, text: 'Okay, it stays here.', note: 'The user did not want that picture sent. Do not try again.' };
    if (theirs) this.show();
    if (!(await this.afford(price, 'Changing the picture'))) return { ok: false, refused: true, text: 'Okay, I won’t.' };
    return this.work(async (stop, job) => {
      const v = from ? null : this.version, src = from || v.image;
      if (from) job.id = onto;
      else if (!this.now.loose) job.id = this.now.id;
      // Only this one picture goes to OpenAI, no larger than needed.
      const image = await this.easel.picture({ src, width: from ? undefined : c.size[0], height: from ? undefined : c.size[1], type: c.background === 'transparent' ? 'image/png' : 'image/jpeg', back: c.background === 'transparent' ? undefined : '#ffffff' });
      const words = title || (style ? `Painting it again as ${STYLES[style].name}` : `Changing it: ${change.replace(/[.!?]+$/, '').slice(0, 60)}`);
      const m = this.making(c, { change: true });
      if (!c.loose) this.wait(job, c, words, null, m);
      onBegin(c);
      const { image: done } = await this.order(job, { ...c, prompt: changePrompt(change, from ? null : c, { style }), images: [image] }, { signal: stop, agree: this.again({ ...c, n: 1 }, inputs), onPartial: (p) => c.loose || this.wait(job, c, words, p, { ...m, change: false }) });
      if (c.loose) return this.onScreen({ c, image: done }, stop);
      this.keep({ c, image: done }, from ? { fresh: true, id: job.id } : {});
      return { ok: true, text: 'How’s that?', note: `The picture on the board is changed: ${change}.` };
    }, { signal, bill }).catch((e) => ({ ok: false, text: e.message, note: `The picture could not be changed: ${e.message}` }));
  }

  /**
   * "Turn this photo into a painting" works on the picture they copied. That may
   * be an old one, or not the one they mean, so they see it and say yes before it
   * leaves this computer. Once for each picture.
   */
  async fromCopied({ change, style }, { signal, bill, onBegin } = {}) {
    // "This photo" may also be one that is selected or open; "the photo I copied" is not.
    const found = /\b(?:copied|clipboard)\b/i.test(change) || signal ? null : await this.sources.find({ kind: 'pointed', bare: true }), picture = found?.image || (await this.copied());
    if (!picture) return { ok: false, none: true, note: 'There is no picture on the clipboard. Select it and copy it with key ctrl+c first, then picture ... +copied.' };
    if (!this.reach() && NEAREST[style]) return this.byStrokes({ image: picture, name: found?.name || 'the picture you copied' }, { medium: NEAREST[style], detail: 1, bold: 1, colour: true }, { signal, bill, onBegin });
    if (!this.reach()) return { ...this.beyond(), text: 'That needs OpenAI’s picture maker, which your account can’t use yet.' };
    const { width, height } = await this.easel.read({ src: picture, most: 64 }), r = width / height;
    const format = r > 1.2 ? 'landscape' : r < 0.83 ? 'portrait' : 'square';
    const c = { wish: change, subject: '', title: style ? `Your picture as ${STYLES[style].name}` : 'Your picture', style, format, size: FORMATS[format], quality: 'medium', background: 'opaque', n: 1, say: '' };
    const before = this.version && !this.now.loose && this.board.current()?.id === this.now.id; // was theirs on the board until now?
    const id = this.board.show({ kind: 'picture', title: found?.name && found.from !== 'copied' ? found.name : 'The picture you copied', image: picture, waiting: null, actions: [] }), mark = crypto.createHash('sha256').update(picture).digest('hex');
    if (!this.sent.has(mark) && !((await this.ask('Send this picture to OpenAI to change it?')) && this.board.current()?.id === id)) {
      if (this.board.current()?.id === id) before ? this.show() : this.board.close(id);
      return { ok: false, refused: true, text: 'Okay, it stays here. If you meant another one, copy it and ask me again.', note: 'The user did not want that picture sent. Do not try again.' };
    }
    this.sent.add(mark);
    return this.edit(change, c, { style, signal, bill, onBegin, from: picture, onto: id, title: 'Sending your copied picture to OpenAI' });
  }

  turnTo({ to, pick }) {
    const { now, version: v } = this, hung = this.takes();
    // "No, the second one", just after one of them was taken, is still about those.
    if (hung && (v.picks || (Number.isInteger(pick ?? to) && now.at === now.versions.indexOf(hung) + 1)) && (pick || Number.isInteger(to))) {
      const n = pick ? pick - 1 : to;
      if (!hung.picks[n]) return { ok: false, text: `There are ${hung.picks.length} to choose from.` };
      now.at = now.versions.indexOf(hung);
      this.saying = '';
      this.keep({ c: { ...hung.c, n: 1 }, image: hung.picks[n], did: `Number ${n + 1}` });
      return { ok: true, text: '', note: `Number ${n + 1} is chosen.` };
    }
    const at = pick ? pick - 1 : to === 'back' ? now.at - 1 : to === 'last' ? now.versions.length - 1 : to;
    if (at < 0 || !now.versions[at]) return { ok: false, text: now.versions.length === 1 ? 'There is only this one so far.' : 'I don’t have that one.' };
    now.at = at;
    this.show();
    return { ok: true, text: '', note: `Version ${at + 1} of ${now.versions.length} is on the board again.` };
  }

  async wallpaper(old) {
    try {
      const { before = '', mine = '' } = this.kept.get();
      if (old && !before) return { ok: false, text: 'I don’t know what you had before, sorry.' };
      await this.agent.vet(old ? 'Put your old wallpaper back' : 'Change your wallpaper to this picture');
      if (old) {
        this.desktop.set(before);
        this.kept.set({ before: '', mine: '' });
        return { ok: true, text: 'Your old wallpaper is back.' };
      }
      const file = await this.board.save(this.now.id), had = this.desktop.get();
      this.desktop.set(file);
      // The one before a picture of his own is still the user's.
      this.kept.set({ before: had && had.toLowerCase() !== mine.toLowerCase() ? had : before, mine: file });
      return { ok: true, text: 'It’s on your desktop. Say “put my old wallpaper back” if you change your mind.' };
    } catch (e) {
      if (e.refused) return { ok: false, refused: true, text: 'Okay, I won’t.', note: 'The user did not want the wallpaper changed. Do not try again.' };
      return { ok: false, text: e.message, note: e.message };
    }
  }

  /** What the model's words for a change come to: done here if that is possible, else by the image model. */
  meaning(change) {
    const hung = this.takes();
    return (this.version?.mock && mockup.aboutMock(change)) || (hung && versions.aboutTakes(change, hung.picks.length)) || (this.now?.versions?.length > 1 && versions.aboutPast(change)) || (this.version?.ref && aboutReplica(change)) || wishes.aboutPicture(change) || { kind: 'change', change };
  }

  styleIn(text) {
    return findStyle(text)?.id || null;
  }

  // --------------------------------------------------------------- what is said ---
  // “Draw a dog, no AI” is not a correction to “draw AI”. Only intervene
  // on a Paint request with a constraint. “No, a cat” is still a correction.
  paintAsSaid(text) {
    if (!this.planner || !/\bno \w/i.test(text) || !/\b(?:draw|sketch|paint|doodle|illustrate|copy|replicate|recreate|redraw|trace)\b/i.test(text)) return false;
    const p = forPaint(text, { front: this.paintInFront, given: !!this.sources.given });
    return !!(p?.free || p?.mouse || p?.noMouse || p?.blocked || p?.clarify);
  }

  /** For session.use: takes plain wishes at once, without asking the model. */
  skill() {
    return {
      heeds: 'all', // "without saving it", see sense/covers.js
      order: 50.01, // after the board
      match: (text, { running, wasAsked, practice, direct, onDrawing } = {}) => {
        if (running || (wasAsked && !this.version?.picks)) return null;
        const drawWith = (start, words) => ({ care: 'certain', run: () => this.told(text, start, words, undefined, onDrawing) });
        // Ordinary commands should never have to enumerate the desktop just to rule Paint out.
        const there = this.planner && !practice && /\b(?:draw\w*|sketch\w*|paint\w*|mspaint|copy|replicate|recreate|redraw|trace|doodle|picture|image|illustrat\w*|logo|poster)\b/i.test(text)
          && forPaint(text, { front: this.paintInFront, given: !!this.sources.given });
        if (there) return drawWith((o) => this.saidPaint(there, { ...o, direct }), there.ref ? 'Looking for the picture…' : '');
        const after = fromReference(text), draw = after && drawWith((o) => this.after(after, o), after.way === 'keep' ? '' : 'Looking for the picture…');
        if (after?.clear) return draw; // it cannot mean the picture on the board
        const a = this.about(text);
        if (a) return drawWith((o) => this.follow(a, o), 'Changing it…');
        if (draw) return draw;
        const mine = wishes.fromCopied(text);
        if (mine) return drawWith((o) => this.fromCopied(mine, o), 'Sending your copied picture to OpenAI…');
        const mock = mockup.mockWish(text);
        if (mock) return this.easel.warm?.(), drawWith((o) => this.mockUp(mock, o));
        const n = wishes.newPicture(text);
        if (n && !practice) this.easel.warm?.();
        return n ? drawWith((o) => this.create(n.wish, { ...o, hand: n.hand, screen: n.screen, place: n.place })) : null;
      },
    };
  }

  /** While he draws in Paint, "wait", "go on", "how much longer" and "faster" are for his hand, before the timers and all else that they could mean. */
  whileDrawing() {
    return { order: 7.5, match: (text) => { const how = this.brush && whileDrawing(text); return how ? { care: 'now', run: async () => this.steerPaint(how) } : null; } };
  }

  about(text) {
    const { now, version } = this;
    if (!now || Date.now() - now.touched > FRESH_MS || (!now.loose && this.board.current()?.id !== now.id)) return null;
    // With something else drawn on the screen "it" could be that.
    if (!now.loose && this.talk.inked && !/\b(?:picture|image|painting|drawing|logo|poster|illustration)\b/i.test(text)) return null;
    const hung = this.takes(), sketch = version.mock && mockup.aboutMock(text), a = (sketch && (!sketch.short || (Date.now() - now.touched < YES_MS && mockup.OFFER.test(this.talk.lastLine || ''))) ? sketch : null) || (hung && versions.aboutTakes(text, hung.picks.length)) || (version.ref && aboutReplica(text)) || (now.versions.length > 1 && versions.aboutPast(text)) || wishes.aboutPicture(text);
    if (a?.lettering && !version.c.say) return null;
    return a;
  }

  /** Answers as soon as the work has begun; the rest goes on while they talk or work on. */
  async told(text, start, words = '', by = this.talk.by || null, onDrawing) {
    this.asked = text;
    const { epoch } = this.talk, turn = (this.drawingTurn = {});
    const bill = { usd: 0, picture: true, going: true, by }; // goes with what he says about it, so that he knows what it cost
    const made = (r) => this.talk.emit?.('made', { by, ok: !!r.ok, stopped: !!(r.stopped || r.refused), text: r.text || '', ...(r.file && { file: r.file, inline: !!r.acts }) });
    let begun, over = false;
    const began = new Promise((r) => (begun = r));
    const all = start({ onBegin: begun, bill }).catch((e) => ({ ok: false, text: e.message })).then((r) => ((over = true), (bill.going = false), r));
    onDrawing?.(all);
    let first = await Promise.race([began, all]);
    // What takes no longer than a glance needs no announcement.
    if (words && !over) first = (await Promise.race([all, new Promise((r) => setTimeout(r, 450, first))]));
    if (over) {
      const said = this.reply(first);
      if (said) made(first);
      return said && { ...said, spent: bill };
    }
    all.then((r) => {
      if (r.stopped) {
        made(r);
        // A delayed renderer must never erase “Stopped” or the next answer.
        if (this.drawingTurn === turn && this.talk.epoch === epoch) this.talk.emit?.('caption', { kind: 'clear' });
        return;
      }
      const said = this.reply(r);
      if (said === null) return this.pass(text);
      made(r);
      if (said.answer) {
        this.talk.cameUp?.();
        // A saved file is the final answer even if its app failed to open.
        // Keep its name out of the reusable, on-disk voice cache.
        this.agent.emit('caption', { kind: r.ok || r.file ? 'done' : 'say', text: said.answer, stock: r.ok && !r.file, spent: bill, ...(said.voice !== undefined && { voice: said.voice }), ...(said.acts && { acts: said.acts }) });
      }
      if (r.note) this.agent.remember?.('bob', r.ok ? r.note : said.answer);
    });
    return { answer: words || `${doing(first)}…`, voice: '', spent: bill };
  }

  /** What to tell them, or null when the model has to take over. */
  reply(r) {
    if (r.stopped) return { answer: '' };
    if (r.ask || r.none) {
      this.pending = { at: Date.now(), loose: false };
      this.agent.note(r.note);
      return null;
    }
    return { answer: r.text ?? '', ...(r.file && { voice: r.ok ? 'It’s open in Paint.' : 'I saved the drawing, but I couldn’t confirm it opened in Paint.' }), ...(r.acts && { acts: r.acts }) };
  }

  /** A button under the picture: the same as saying it. */
  async press(say) {
    const a = this.meaning(say);
    this.now.touched = Date.now();
    await this.carry(say, (o) => this.follow(a, o));
  }
  async carry(say, start) {
    const said = await this.told(say, start, 'Changing it…', null);
    if (said === null) this.pass(say);
    else if (said.answer) this.talk.cameUp?.(), this.agent.emit('caption', { kind: 'done', text: said.answer, voice: '', spent: said.spent });
  }

  /** A button under a picture that they have dropped on him. */
  async unwrap(action) {
    const { ref } = this.gift, medium = { draw: 'paint', pencil: 'pencil', watercolour: 'watercolour', lines: 'lines' }[action];
    if (!medium) return;
    const said = await this.told('draw this', (o) => this.byStrokes(ref, { medium, detail: 1, bold: 1, colour: true }, o), '', null);
    if (said?.answer) this.agent.emit('caption', { kind: 'done', text: said.answer, voice: '', spent: said.spent });
  }

  /** Hands it to the model after all. */
  pass(text) {
    this.agent.send(text);
  }
}

Object.defineProperties(Studio.prototype, { ...Object.getOwnPropertyDescriptors(methods), ...Object.getOwnPropertyDescriptors(inPaint.methods), ...Object.getOwnPropertyDescriptors(patterns.methods), ...Object.getOwnPropertyDescriptors(versions.methods), ...Object.getOwnPropertyDescriptors(mockup.methods) });

module.exports = { Studio };
