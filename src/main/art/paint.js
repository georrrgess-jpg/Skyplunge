'use strict';
// The studio's way into Paint: finds or opens it, never on top of a drawing that is there, makes the sheet ready, has
// the picture planned as strokes and drawn with the user's mouse. These are methods of Studio.
const { paint } = require('./scene');
const { compose } = require('./compose');
const { commission, FORMATS } = require('./direct');
const { PaintApp, LEAST, isPaint, isNew } = require('./paint-app');
const { PaintHand, about } = require('./paint-hand');
const { saveDrawing, openDrawing } = require('./paint-file');
const { look } = require('./check');
const path = require('node:path');

const NORMAL = 180, OPENS_MS = 15000, TOOLS_MS = 7000, CLEAN = 0.0006;
const BARE = 0.00002; // a sheet that was there before him is only empty when there is nothing on it at all: a small drawing is one, too
const CORNER = { x: 16, y: 26, w: 230, h: 190 }; // where he tries out the brush, see tryOut in paint-app.js
const SAID = { wait: 'Okay, I’ll wait. Say “go on” when I can carry on.', on: 'Okay, on it.', faster: 'Okay, a bit faster.', slower: 'Okay, more slowly.', enough: 'Okay, I’ll leave it at that.', detail: 'Okay, I’ll put more into it.' };
const stop = () => Object.assign(new Error('stopped'), { code: 'stopped' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LINES = new Set(['lines', 'pencil', 'ink', 'lineart', 'coloring', 'sketch', 'charcoal']); // drawn as lines, not as areas
const HOW = 'Bring an empty canvas to the front and give its corners as well: canvas X1 Y1 X2 Y2 WISH';

/** Two drawings of the same thing in one: the colours of the first with the lines of the second. */
function lined(colours, lines) {
  const data = Uint8ClampedArray.from(colours.data);
  if (lines.width === colours.width && lines.height === colours.height) for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) data[i + c] = (data[i + c] * lines.data[i + c]) / 255;
  return { width: colours.width, height: colours.height, data };
}

const methods = {
  /** The dots of a part of the screen, one for each. */
  async dots(area) {
    const { src, bounds: b } = await this.wide();
    return this.easel.read({ src, most: 8192, part: { x: area.x - b.x, y: area.y - b.y, w: Math.round(area.w), h: Math.round(area.h) } });
  },

  /** Is Paint in front, so that "draw a cat" is meant for it? */
  get paintInFront() {
    const { input } = this.agent;
    return isPaint(typeof input.front === 'function' ? input.front() : input.listWindows?.().find((w) => w.front));
  },

  /**
   * A Paint with an empty sheet. One that has a drawing on it is left alone, and a new one is opened next to it.
   * @param here they want it on what is open, whatever is there @param box the canvas in the window in front, already pointed out
   * @returns { app, paper } or null when there is no Paint that he can work
   */
  async paintWith(halt, { here = false, box = null } = {}) {
    const { agent } = this, { input } = agent, make = () => new PaintApp({ agent, look: (a) => this.dots(a), signal: halt, ...(this.patience?.pause && { pause: this.patience.pause }) });
    const tools = async (id, ms) => { for (const app = make(), end = Date.now() + ms; ; await sleep(200)) { if (await app.recognise(id)) return app; if (Date.now() > end || halt.aborted) return null; } };
    const there = input.listWindows().filter(isPaint).sort((a, b) => !!b.front - !!a.front);
    if (box) {
      const app = there[0]?.front && (await tools(there[0].id, 0)), paper = app && (await app.paper());
      if (!app) return null;
      // Its true edges, when it is that empty sheet; else just what was pointed out, whatever lies around it.
      const both = paper ? Math.max(0, Math.min(box.x + box.w, paper.x + paper.w) - Math.max(box.x, paper.x)) * Math.max(0, Math.min(box.y + box.h, paper.y + paper.h) - Math.max(box.y, paper.y)) : 0;
      return paper && !paper.doubt && paper.ink < BARE && both > paper.w * paper.h * 0.7 ? { app, paper } : { app, paper: box, over: true };
    }
    const empty = (p) => !!p && !p.doubt && p.ink < BARE;
    for (const w of there.filter((x) => here || isNew(x)).slice(0, here ? 1 : 3)) {
      if (!w.front) await agent.bring?.(w.id).catch?.(() => {}), await sleep(200);
      if (halt.aborted) throw stop();
      const app = await tools(w.id, 0);
      if (!app) continue;
      let paper = await app.paper();
      // What is out of view may have something on it. A window with a drawing in it stays as it is.
      if (empty(paper) && app.cramped(paper)) {
        if (await app.enlarge()) paper = await app.paper();
        if (!here && empty(paper) && paper.cut.length) await app.atFullSize(), (paper = await app.fromAfar(await app.paper()));
        if (halt.aborted) throw stop();
      }
      if (empty(paper) && (here || !paper.cut?.length)) return { app, paper, ...(paper.cut?.length ? { over: true } : {}) };
      if (here && paper) return (await this.ask('There’s already something on that canvas. Shall I draw over it?')) ? { app, paper, over: true } : { refused: true };
    }
    const before = new Set(there.map((w) => String(w.id)));
    try {
      await agent.open('Paint', null, halt);
    } catch {
      return null;
    }
    let fresh = null;
    for (const end = Date.now() + OPENS_MS; !fresh && Date.now() < end; await sleep(120)) {
      if (halt.aborted) throw stop();
      const w = input.listWindows().find((x) => isPaint(x) && !before.has(String(x.id)));
      if (w && !w.front) input.focusWindow(w.id);
      else fresh = w || null;
    }
    if (!fresh) return null;
    const app = await tools(fresh.id, TOOLS_MS);
    if (app) await app.enlarge();
    for (let i = 0; app && i < 12; i++, await sleep(200)) {
      const paper = await app.paper();
      if (paper && paper.ink < CLEAN) return { app, paper, own: true };
    }
    return null;
  },

  /** Whether there is anything on a sheet besides what he may have left where he tried out the brush. */
  async theirs(paper) {
    const { width, height, data } = await this.dots(paper), k = width / paper.w;
    let n = 0;
    for (let y = 2; y < height - 2; y++) for (let x = 2; x < width - 2; x++) {
      if (x / k > CORNER.x && x / k < CORNER.x + CORNER.w && y / k > CORNER.y && y / k < CORNER.y + CORNER.h) continue;
      const i = (y * width + x) * 4;
      if (data[i] < 240 || data[i + 1] < 240 || data[i + 2] < 240) n++;
    }
    return n > 6;
  },

  /**
   * Draws in Paint. @param c the commission @param o ref: a picture of theirs to draw after, box: the canvas as the model has pointed it out,
   *   here, best, seconds, vet: they have not been asked yet whether he may take the mouse
   */
  inPaint(c, { ref = null, box = null, here = false, best = false, seconds = 0, style = null, vet = false, signal, bill, onBegin = () => {} } = {}) {
    return this.work(async (halt, job) => {
      const { agent, planner } = this, { input } = agent;
      if (vet) await agent.vet(`Draw ${ref ? 'it' : c.title || 'it'} in Paint with your mouse`);
      onBegin({ ...c, doing: ref ? 'Drawing it in Paint' : c.doing });
      const found = await this.paintWith(halt, { here, box });
      if (!found) return this.noPaint(c, ref);
      if (found.refused) return { ok: false, refused: true, text: 'Okay, I won’t.' };
      // Where his own brushes don't come to anything he draws as in any other program with a canvas, with what is in Paint's hand.
      const older = (p, why) => (!halt.aborted && p?.w >= 120 && p.h >= 90 ? { older: { x: p.x, y: p.y, w: p.w, h: p.h }, why } : { ...this.noPaint(c, ref), why });
      const { app } = found;
      let { paper } = found, alone = !found.over;
      input.hurry?.(true);
      let hand = null;
      const tell = (text) => { if (agent.running) agent.emit('state', 'acting', text); else this.talk.setState?.('drawing', text); };
      try {
        const room = app.room(), source = this.toDraw(c, { ref, best, job, halt, ratio: Math.max(0.6, Math.min(1.7, room.w / room.h)) });
        source.catch(() => {}); // told below
        hand = this.brush = new PaintHand({
          app, input, box: paper, look: (a) => this.dots(a), signal: halt, tell, touchUp: planner.touchUp,
          say: (text) => agent.emit('caption', { kind: 'say', text, voice: '' }), note: (text) => this.noted?.(text), ...this.patience,
        });
        app.mine = () => hand.mine();
        app.onWait = () => tell('Waiting for Paint to catch up');
        app.note = hand.note;
        Object.assign(hand, { start: hand.now(), since: hand.now(), window: hand.key(), limit: 6e5 });
        input.expected = input.cursor();
        tell('Getting Paint ready');
        if (alone && !box && (await hand.hold(() => app.atFullSize()))) paper = (await app.paper()) || paper;
        const image = await source;
        if (image.refused) return image;
        if (halt.aborted) throw stop();
        // Making the picture took a while, and to change the size of a sheet cuts off what is on it.
        const now = alone && !box ? await app.paper() : null;
        if (now && !now.doubt && now.ink >= (found.own ? CLEAN : BARE)) return { ok: false, text: 'There’s something on that canvas by now, so I haven’t drawn on it.', note: 'Not drawn: somebody had drawn on the sheet in Paint in the meantime.' };
        const large = () => hand.hold(async () => app.spread(image.width / image.height, (await app.paper()) || paper));
        if (alone && !box) {
          paper = await large();
          if ((paper.w < LEAST.w || paper.h < LEAST.h) && (await app.enlarge())) (hand.window = hand.key()), (paper = await large());
        }
        if (alone ? paper.w < LEAST.w || paper.h < LEAST.h : paper.w < 120 || paper.h < 90) return older(paper, `the sheet is only ${paper.w} by ${paper.h}`);
        const trial = alone ? await hand.hold(() => app.tryOut(paper)) : { ok: true };
        if (!trial.ok) return older(paper, 'the brush leaves nothing on the canvas');
        // What he has taken back may have been the size of the sheet.
        if (alone && !box) {
          const after = await app.paper();
          if (after && !after.doubt && (Math.abs(after.w - paper.w) > 4 || Math.abs(after.h - paper.h) > 4)) hand.note(`the sheet is ${after.w} x ${after.h}, not ${paper.w} x ${paper.h}`), (paper = await large());
        }
        // Somebody took the mouse in the middle of trying the brush: then what is left of that goes first.
        if (alone && hand.count.pauses) {
          if (await this.theirs(paper)) alone = false; // they have drawn something themselves meanwhile
          else if (((await app.paper())?.ink || 0) >= CLEAN) (hand.clean = true), await hand.wipe();
        }
        const fit = this.fitted(image, paper), time = seconds || NORMAL;
        tell('Working out the strokes');
        const { pace, ...tools } = app.tools(), whole = alone && !paper.cut?.length && fit.w === paper.w && fit.h === paper.h;
        if (!whole) tools.fill = false; // round about it lies something that a fill would run into
        const over = alone ? null : await this.dots(fit);
        const plan = await planner.plan(image, fit, { seconds: time, tools, pace, style: LINES.has(style || c.style) ? 'line' : ref ? 'copy' : 'drawing' });
        if (halt.aborted) throw stop();
        if (!plan?.steps?.length) throw new Error('there was nothing to draw in that picture');
        Object.assign(hand, { box: fit, sheet: { ...fit } });
        const done = await hand.draw(plan, image, { seconds: time, over });
        return this.drawn(c, ref, app, { ...done, box: fit, planned: plan.ms });
      } catch (e) {
        if (!e.closed && !e.dead) throw e;
        return { ok: false, text: `I stopped: ${e.message}.`, note: `The drawing in Paint is unfinished: ${e.message}.` };
      } finally {
        input.hurry?.(false);
        if (this.brush === hand) this.brush = null;
      }
    }, { signal, bill, title: c.title }).then((r) => (r?.older ? this.inside(c, r.older, { ref, signal, bill, onBegin }) : r)).catch((e) => {
      if (e.refused) return { ok: false, refused: true, text: 'Okay, I won’t.' };
      if (e.waited) return { ok: false, text: 'You were using the mouse, so I haven’t begun the drawing.', note: 'Not drawn: the mouse was in use for a long time.' };
      return { ok: false, text: `I couldn’t finish that in Paint: ${e.message}.`, note: `Drawing in Paint failed: ${e.message}.` };
    });
  },

  /** Where on the sheet the picture goes: whole, in its own shape, in the middle. */
  fitted(image, paper) {
    const r = image.width / image.height, k = Math.min(paper.w / r, paper.h), w = Math.round(k * r), h = Math.round(k);
    // A sheet that has the shape of the picture is filled to its edges.
    if (paper.w - w < paper.w * 0.03 && paper.h - h < paper.h * 0.03) return { x: paper.x, y: paper.y, w: paper.w, h: paper.h };
    return { x: Math.round(paper.x + (paper.w - w) / 2), y: Math.round(paper.y + (paper.h - h) / 2), w, h };
  },

  /** What he draws after, as dots: their picture, his own drawing of what he knows, or one that the image model makes. */
  async toDraw(c, { ref, best, job, halt, ratio }) {
    if (ref) return this.easel.read({ src: ref.image, most: 1100 });
    const own = c.free || !this.maker.model, known = compose(c.use === 'card' ? c.wish : c.subject || c.wish, { ratio, say: c.say, seed: c.wish }), h = 760, size = { w: Math.round(h * ratio), h };
    if (known?.sure && (own || !best)) {
      const [colours, lines] = await Promise.all(['flat', 'colouring'].map((medium) => this.easel.read({ src: paint(known.script, { ...size, medium, seed: c.wish }).svg, most: 1100 })));
      return lined(colours, lines);
    }
    if (own) throw Object.assign(new Error('I have no picture to draw from'), { closed: true });
    const wide = { ...c, quality: best ? 'medium' : 'low', background: 'opaque', n: 1, size: ratio > 1.2 ? FORMATS.landscape : ratio < 0.8 ? FORMATS.portrait : FORMATS.square, prompt: `${c.subject}.\nAn illustration that will be copied by hand with a round brush: a clear main subject that fills the picture, strong simple composition, clean edges, distinct areas of flat colour with two or three steps of light and shade each, a simple background. No fine texture, no grain, no text.` };
    if (!(await this.afford(this.maker.price(wide), 'A picture to draw from'))) return { refused: true, ok: false, text: 'Okay, I won’t.' };
    const { image } = await this.order(job, wide, { signal: halt, agree: this.again(wide) });
    return this.easel.read({ src: image, most: 1100 });
  },

  drawn(c, ref, app, done) {
    const { lines, ms, cut, again, rounds, error, pauses } = done;
    const some = cut === 'waited' ? ' It is unfinished, as the mouse was in use for a long time.' : cut === 'time' ? ' It was cut short, so the finest parts are missing; offer to add more detail.' : '';
    const text = cut === 'waited' ? 'I’ve left the drawing unfinished, since you were using the mouse.' : cut === 'time' ? 'There it is, though I ran out of time for the finest details.' : 'There it is, drawn in Paint.';
    this.lastPainted = { at: Date.now(), wish: c.wish, version: app.version, ...done };
    return { ok: true, text, note: `Drew ${ref ? ref.name : c.title} in Paint with ${lines} strokes in ${Math.round(ms / 1000)} s${rounds ? `, and looked at it ${rounds + 1} times to mend it` : ''}.${some} It is not saved.${again > 20 ? ' Many strokes had to be drawn twice.' : ''}${pauses ? ' They used the mouse in between.' : ''}${error > 45 ? ' It has not come out close to the picture: say so.' : ''}` };
  },

  /** No Paint, or one whose tools he cannot find: the longer way, with the model's help. */
  noPaint(c, ref) {
    if (ref) return this.handOver(ref);
    return { ok: false, ask: true, text: '', note: `Paint could not be worked by itself. ${HOW}` };
  },

  /** @param p from paint-said.js */
  async saidPaint(p, o) {
    const { seconds, here, best } = p;
    if (p.ref) return this.after({ ...p.ref, seconds, here, best }, o);
    const c = commission(p.wish, { screen: this.screenSize() });
    if (p.free) c.free = true;
    if (this.pictures && !here && !p.mouse) return this.paintFile(c, { ...o, best });
    return this.inPaint(c, { ...o, seconds, here, best, vet: true });
  },

  /** A new picture belongs in a new document, even if Paint has an untitled drawing open. */
  paintFile(c, { signal, bill, onBegin = () => {}, best = false, direct } = {}) {
    return this.work(async (halt, job) => {
      const action = `Save ${c.title || 'a drawing'} in Pictures/Bob and open it in Paint`;
      if (direct === 'spoken' || direct === 'typed') await this.agent.vet(action);
      else if (!(await this.ask(`${action}?`))) return { ok: false, refused: true, text: 'Okay, I won’t.' };
      halt.throwIfAborted();
      onBegin({ doing: 'Making a new drawing for Paint' });
      const [w, h] = c.size, known = compose(c.use === 'card' ? c.wish : c.subject || c.wish, {
        ratio: w / h, say: c.say, seed: c.wish, alone: c.background === 'transparent',
      });
      let src, script;
      if (known?.sure && (!best || c.free || !this.maker.model)) {
        script = known.script;
        src = paint(script, { w, h, seed: c.wish, medium: this.medium(c), clear: c.background === 'transparent', sticker: c.style === 'sticker' }).svg;
      } else {
        if (c.free || !this.maker.model) return { ok: false, text: 'I can’t draw that subject offline yet. Try a simpler picture, like an apple or a lighthouse.' };
        // No preview images: only the finished image goes to Paint.
        const order = { ...c, n: 1, quality: best ? 'medium' : 'low', glances: 0 };
        if (!(await this.afford(this.maker.price(order), 'A drawing for Paint'))) return { ok: false, refused: true, text: 'Okay, I won’t.' };
        halt.throwIfAborted();
        ({ image: src } = await this.order(job, order, { signal: halt, agree: this.again(order) }));
      }
      halt.throwIfAborted();
      const image = await this.easel.picture({ src, type: 'image/png' });
      halt.throwIfAborted();
      if (look(await this.easel.read({ src: image, most: 256 })).faults.includes('blank')) {
        return { ok: false, text: 'The drawing came out blank. I left Paint alone.' };
      }
      halt.throwIfAborted();
      let file;
      try {
        file = await saveDrawing(this.pictures(), c.title, image, halt);
      } catch (e) {
        halt.throwIfAborted();
        const id = this.board.show({ kind: 'picture', title: c.title, image, actions: [] });
        this.keep({ c, image, script }, { fresh: true, id });
        return { ok: false, text: `${e.code === 'ENOSPC' ? 'Your disk is full.' : 'I couldn’t save the PNG in Pictures/Bob.'} The picture is on my board. You can copy it into Paint.` };
      }
      halt.throwIfAborted();
      const opened = await openDrawing(this.agent, file, halt).catch(() => false);
      halt.throwIfAborted();
      const leaf = path.basename(file);
      // Keep the actions with this message, including when it appears as a
      // side note. A failed launch does not undo a successful save.
      const acts = [{ label: 'Open', send: 'island:open', data: file }, { label: 'Show in folder', send: 'island:show', data: file }];
      const text = opened ? `It’s open in Paint. I saved “${leaf}” in Pictures/Bob.`
        : `I saved “${leaf}” in Pictures/Bob. I couldn’t confirm it opened in Paint. Use File › Open in Paint to pick it up there.`;
      return { ok: opened, file, acts, text };
    }, { signal, bill, title: c.title }).catch((e) => e.refused
      ? { ok: false, refused: true, text: 'Okay, I won’t.' }
      : { ok: false, text: `I couldn’t make the drawing for Paint. ${e.message}` });
  },

  /** Something said while he draws in Paint. @returns what he says to it, or null */
  steerPaint(how) {
    const { brush } = this;
    if (!brush) return null;
    if (how === 'left') return { answer: brush.waits ? 'I’m waiting for you. Say “go on” and I’ll carry on.' : `${about(brush.rest)[0].toUpperCase()}${about(brush.rest).slice(1)} left.` };
    return brush.steer(how) ? { answer: SAID[how] } : null;
  },
};

module.exports = { methods, lined };
