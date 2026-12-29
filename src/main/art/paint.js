'use strict';
// The studio's way into Paint: finds or opens it, never on top of a drawing that is there, makes the sheet ready, has
// the picture planned as strokes and drawn with the user's mouse. These are methods of Studio.
const { paint } = require('./drawing');
const { paintIdea, simpleSubject } = require('./paint-subject');
const { commission, FORMATS, titleOf } = require('./direct');
const { PaintApp, LEAST, isPaint, isNew, waitForCanvas } = require('./paint-app');
const { PaintHand, about } = require('./paint-hand');
const { saveDrawing, openDrawing, pngBytes } = require('./paint-file');
const { untilStopped } = require('./pending');
const { look } = require('./check');
const path = require('node:path');

const NORMAL = 180, OPENS_MS = 15000, TOOLS_MS = 7000, TITLE_MS = 1500;
const empty = (p) => !!p && !p.doubt && p.ink === 0;
const changed = () => Object.assign(new Error('the Paint canvas changed while I was waiting. I left it alone'), { closed: true });
const samePixels = (a, b) => a.width === b.width && a.height === b.height &&
  Buffer.from(a.data.buffer, a.data.byteOffset, a.data.byteLength).equals(Buffer.from(b.data.buffer, b.data.byteOffset, b.data.byteLength));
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
  async dots(area, signal) {
    const { src, bounds: b } = await untilStopped(signal, () => this.wide());
    return untilStopped(signal, () => this.easel.read({ src, most: 8192, part: { x: area.x - b.x, y: area.y - b.y, w: Math.round(area.w), h: Math.round(area.h) } }, signal));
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
  async paintWith(halt, { here = false, box = null, target } = {}) {
    halt.throwIfAborted();
    const { agent } = this, { input } = agent;
    const wait = (ms) => untilStopped(halt, () => sleep(ms));
    const tools = async (w, ms, starting = false) => {
      const app = new PaintApp({ agent, look: (a) => this.dots(a, halt), signal: halt, ...(this.patience?.pause && { pause: this.patience.pause }) });
      for (const end = Date.now() + ms; ; await wait(200)) {
        // A Paint that is just starting may lose the front for a moment.
        const front = String(input.foreground()) === String(w.id);
        if (!front && !starting) return null;
        if (front && await app.recognise(w.id, w.title)) {
          await app.ready();
          if (app.inFront) return app;
          if (!starting) return null;
        }
        if (Date.now() >= end) return null;
      }
    };
    const there = input.listWindows().filter(isPaint).sort((a, b) => !!b.front - !!a.front);
    // Even an explicit mouse request must not restore a stuck window or
    // launch another Paint over it. Wait before the first attempt to focus.
    for (const w of (here || box ? there.slice(0, 1) : there)) {
      await waitForCanvas(input, w.id, halt, this.patience?.pause);
    }
    if (here || box) {
      // Never substitute another sheet for "this canvas". Keep even an
      // apparently blank one at its current size and skip all test strokes.
      const w = there[0];
      if (!w || (!w.front && (box || there.length > 1))) return null;
      if (target && (String(target.id) !== String(w.id) || target.title !== w.title)) throw changed();
      if (!w.front) await untilStopped(halt, () => agent.bring?.(w.id, halt).catch?.(() => {}));
      const app = await tools(w, 0), paper = app && await app.paper();
      if (!paper || paper.doubt || !app.inFront) return null;
      const frame = JSON.stringify(input.area(app.id));
      let area = paper;
      if (box) {
        const x = Math.max(paper.x, box.x), y = Math.max(paper.y, box.y);
        area = { x, y, w: Math.min(paper.x + paper.w, box.x + box.w) - x, h: Math.min(paper.y + paper.h, box.y + box.h) - y };
        if (area.w < 120 || area.h < 90) return null;
      }
      const before = await this.dots(area, halt);
      // A white viewport doesn't establish that a saved or modified document
      // is empty. Its content may be offscreen or on a hidden layer.
      const question = !empty(paper) ? 'There’s already something on that canvas. Shall I draw over it?'
        : !isNew(w) ? 'This is an existing Paint document. Shall I draw on it?' : '';
      if (question && !(await this.permission(halt, () => this.ask(question)))) return { refused: true };
      app.checkWindow();
      if (!app.inFront || JSON.stringify(input.area(app.id)) !== frame) throw changed();
      return { app, paper: area, over: true, before, frame };
    }
    for (const w of there.filter(isNew).slice(0, 3)) {
      if (!w.front) await untilStopped(halt, () => agent.bring?.(w.id, halt).catch?.(() => {})), await wait(200);
      if (halt.aborted) throw stop();
      const app = await tools(w, 0);
      if (!app) continue;
      let paper = await app.paper();
      // What is out of view may have something on it. A window with a drawing in it stays as it is.
      if (empty(paper) && app.cramped(paper)) {
        if (await app.enlarge()) paper = await app.paper();
        if (empty(paper) && paper.cut.length) await app.atFullSize(), (paper = await app.fromAfar(await app.paper()));
        if (halt.aborted) throw stop();
      }
      if (empty(paper) && !paper.cut?.length) return { app, paper };
    }
    const before = new Set(there.map((w) => String(w.id)));
    try {
      const opening = AbortSignal.any([halt, AbortSignal.timeout(OPENS_MS)]);
      await untilStopped(opening, () => agent.open('Paint', null, opening));
    } catch {
      return null;
    }
    let fresh = null, titled = 0;
    for (const end = Date.now() + OPENS_MS; !fresh && Date.now() < end; await wait(120)) {
      if (halt.aborted) throw stop();
      const w = input.listWindows().find((x) => isPaint(x) && !before.has(String(x.id)));
      if (!w?.front) continue;
      if (isNew(w)) fresh = w;
      // Paint may restore a saved file or an unsaved tab on startup. Its window is there before its title is.
      else if (Date.now() - (titled ||= Date.now()) > TITLE_MS) return null;
    }
    if (!fresh) return null;
    const app = await tools(fresh, TOOLS_MS, true);
    if (app) await app.enlarge();
    for (let i = 0; app && i < 12; i++, await wait(200)) {
      let paper = await app.paper();
      if (empty(paper) && paper.cut.length) paper = await app.fromAfar(paper);
      if (empty(paper) && !paper.cut.length) return { app, paper };
    }
    return null; // something is on it, or it cannot be told
  },

  /**
   * Draws in Paint. @param c the commission @param o ref: a picture of theirs to draw after, box: the canvas as the model has pointed it out,
   *   here, best, seconds, vet: they have not been asked yet whether he may take the mouse
   */
  inPaint(c, { ref = null, box = null, here = false, best = false, seconds = 0, style = null, vet = false, signal, bill, onBegin = () => {}, owner } = {}) {
    const withTools = async (halt, job) => {
      const { agent, planner } = this, { input } = agent;
      if (!ref && (c.free || !this.maker.model) && !paintIdea(c, 1.5)?.sure) {
        return { ok: false, text: 'I can’t draw that subject offline yet. Try a simpler picture, like an apple or a lighthouse.' };
      }
      const candidates = here || box ? input.listWindows().filter(isPaint) : [];
      const target = candidates.find((w) => w.front) || (!box && candidates.length === 1 && candidates[0]);
      if ((here || box) && !target) return { ok: false, text: 'I couldn’t identify that Paint canvas. Bring it to the front and try again.' };
      if (vet) await this.permission(halt, () => agent.vet(`Draw ${ref ? 'it' : c.title || 'it'} in Paint with your mouse`, halt));
      halt.throwIfAborted();
      onBegin({ ...c, doing: ref ? 'Drawing it in Paint' : c.doing });
      const found = await this.paintWith(halt, { here, box, target });
      halt.throwIfAborted();
      if (!found) {
        if (here || box) return { ok: false, text: 'I couldn’t identify that Paint canvas. Bring it to the front and try again.' };
        if (vet || c.free) return { ok: false, text: 'I couldn’t find an empty canvas in Paint. Open a new blank canvas and try again.' };
        return this.noPaint(c, ref);
      }
      if (found.refused) return { ok: false, refused: true, text: 'Okay, I won’t.' };
      // Where his own brushes don't come to anything he draws as in any other program with a canvas, with what is in Paint's hand.
      const { app } = found;
      const older = (p, why) => {
        if (!here && !box && !halt.aborted && app.inFront && p?.w >= 120 && p.h >= 90) {
          app.checkWindow();
          return { older: { x: p.x, y: p.y, w: p.w, h: p.h }, where: this.front().key, why };
        }
        return { ok: false, text: `I couldn’t draw there because ${why}.` };
      };
      let { paper } = found, alone = !found.over;
      const room = app.room();
      const image = await untilStopped(halt, () => this.toDraw(c, { ref, best, job, halt, ratio: Math.max(0.6, Math.min(1.7, room.w / room.h)) }));
      if (image.refused) return image;
      if (!app.inFront || (found.frame && JSON.stringify(input.area(app.id)) !== found.frame)) throw changed();
      app.checkWindow();
      input.hurry?.(true);
      let hand = null;
      const tell = (text) => { if (agent.running) agent.emit('state', 'acting', text); else this.talk.setState?.('drawing', text); };
      try {
        hand = this.brush = new PaintHand({
          app, input, box: paper, look: (a) => this.dots(a, halt), signal: halt, tell, touchUp: planner.touchUp,
          say: (text) => agent.emit('caption', { kind: 'say', text, voice: '' }), note: (text) => this.noted?.(text), ...this.patience,
        });
        app.mine = () => hand.mine();
        app.onWait = () => tell('Waiting for Paint to catch up');
        app.note = hand.note;
        Object.assign(hand, { start: hand.now(), since: hand.now(), window: hand.key(), limit: 6e5 });
        input.expected = input.cursor();
        tell('Getting Paint ready');
        if (alone && !box && (await hand.hold(() => app.atFullSize()))) paper = (await app.paper()) || paper;
        if (halt.aborted) throw stop();
        // Making the picture took a while, and to change the size of a sheet cuts off what is on it.
        const large = () => hand.hold(async () => {
          const now = await app.paper();
          if (!empty(now)) throw changed();
          return app.spread(image.width / image.height, now);
        });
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
        // After a takeover even a mark in the trial corner may be theirs.
        if (hand.count.pauses) alone = false;
        const fit = this.fitted(image, paper), time = seconds || NORMAL;
        tell('Working out the strokes');
        const { pace, ...tools } = app.tools(), whole = alone && !paper.cut?.length && fit.w === paper.w && fit.h === paper.h;
        if (!whole) tools.fill = false; // round about it lies something that a fill would run into
        const before = found.before || await this.dots(paper, halt);
        const plan = await untilStopped(halt, () => planner.plan(image, fit, { seconds: time, tools, pace, style: LINES.has(style || c.style) ? 'line' : ref ? 'copy' : 'drawing' }, halt));
        if (halt.aborted) throw stop();
        if (!plan?.steps?.length) throw new Error('there was nothing to draw in that picture');
        // Approval and planning may take seconds. A new mark, a different
        // document in the same window or a moved sheet invalidates that plan.
        const check = () => {
          app.checkWindow();
          if (!app.inFront || hand.key() !== hand.window) throw changed();
        };
        check();
        if (!samePixels(before, await this.dots(paper, halt))) throw changed();
        const over = alone ? null : await this.dots(fit, halt);
        check();
        Object.assign(hand, { box: fit, sheet: { ...fit } });
        const done = await hand.draw(plan, image, { seconds: time, over });
        halt.throwIfAborted();
        return this.drawn(c, ref, app, { ...done, box: fit, planned: plan.ms });
      } catch (e) {
        if (!e.closed && !e.dead) throw e;
        return { ok: false, text: `I stopped: ${e.message}.`, note: `The drawing in Paint is unfinished: ${e.message}.` };
      } finally {
        input.hurry?.(false);
        if (this.brush === hand) this.brush = null;
      }
    };
    const draw = async (halt, job) => {
      const r = await withTools(halt, job);
      halt.throwIfAborted();
      if (!r?.older) return r;
      if (this.front().key !== r.where || !this.paintInFront) throw changed();
      return this.inside(c, r.older, { ref, signal, bill, onBegin, owner: job });
    };
    if (!owner) return this.paintJob(draw, { signal, bill, title: c.title });
    owner.title = c.title;
    return draw(owner.stop.signal, owner);
  },

  /** A reference can start in the viewer, a new drawing starts in Paint itself. */
  paintJob(draw, options) {
    return this.work(draw, options).catch((e) => {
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
    if (ref) return this.easel.read({ src: ref.image, most: 1100 }, halt);
    const own = c.free || !this.maker.model, known = paintIdea(c, ratio), h = 760, size = { w: Math.round(h * ratio), h };
    if (known?.sure && (own || !best)) {
      const [colours, lines] = await Promise.all(['flat', 'colouring'].map((medium) => this.easel.read({ src: paint(known.script, { ...size, medium, seed: c.wish }).svg, most: 1100, back: medium === 'flat' ? known.back : '#ffffff' }, halt)));
      return lined(colours, lines);
    }
    if (own) throw Object.assign(new Error('I have no picture to draw from'), { closed: true });
    const wide = { ...c, quality: best ? 'medium' : 'low', background: 'opaque', n: 1, size: ratio > 1.2 ? FORMATS.landscape : ratio < 0.8 ? FORMATS.portrait : FORMATS.square, prompt: `${c.subject}.\nAn illustration that will be copied by hand with a round brush: a clear main subject that fills the picture, strong simple composition, clean edges, distinct areas of flat colour with two or three steps of light and shade each, a simple background. No fine texture, no grain, no text.` };
    if (!(await this.afford(this.maker.price(wide), 'A picture to draw from', halt))) return { refused: true, ok: false, text: 'Okay, I won’t.' };
    const { image } = await this.order(job, wide, { signal: halt, agree: this.again(wide, 0, halt) });
    return this.easel.read({ src: image, most: 1100 }, halt);
  },

  drawn(c, ref, app, done) {
    const { lines, ms, cut, again, rounds, error, pauses } = done;
    const some = cut === 'waited' ? ' It is unfinished, as the mouse was in use for a long time.' : cut === 'time' ? ' It was cut short, so the finest parts are missing; offer to add more detail.' : '';
    const text = cut === 'waited' ? 'I’ve left the drawing unfinished, since you were using the mouse.' : cut === 'time' ? 'I left the drawing in Paint with some details missing.' : error > 45 ? 'I left the drawing in Paint, but it looks different from the picture I was drawing.' : 'There it is, drawn in Paint.';
    this.lastPainted = { at: Date.now(), wish: c.wish, version: app.version, ...done };
    return { ok: done.ok, text, note: `Drew ${ref ? ref.name : c.title} in Paint with ${lines} strokes in ${Math.round(ms / 1000)} s${rounds ? `, and looked at it ${rounds + 1} times to mend it` : ''}.${some} It is not saved.${again > 20 ? ' Many strokes had to be drawn twice.' : ''}${pauses ? ' They used the mouse in between.' : ''}${error > 45 ? ' It has not come out close to the picture: say so.' : ''}` };
  },

  /** No Paint, or one whose tools he cannot find: the longer way, with the model's help. */
  noPaint(c, ref) {
    if (ref) return this.handOver(ref);
    return { ok: false, ask: true, text: '', note: `Paint could not be worked by itself. ${HOW}` };
  },

  /** @param p from paint-said.js */
  async saidPaint(p, o) {
    const { seconds, here, best } = p;
    if (p.clarify) return { ok: false, text: 'I couldn’t tell how you wanted that drawn. I left Paint alone. Try “draw a red circle in Paint offline” or “draw a red circle in Paint without saving”.' };
    if (p.blocked || (p.noMouse && !this.pictures)) return { ok: false, text: 'I can’t draw on a live canvas without using the mouse. I left Paint alone.' };
    if (p.ref) return this.after({ ...p.ref, seconds, here, best, free: p.free }, o);
    const c = commission(p.wish, { screen: this.screenSize() });
    // “A blue square” describes the subject, even though “square” can
    // also be the format of a picture.
    if (simpleSubject(p.wish)) c.title = titleOf(p.wish.replace(/^\w+ (?:me )?/i, ''), c.title);
    if (p.free) c.free = true;
    if (this.pictures && !here && !p.mouse) return this.paintFile(c, { ...o, best });
    return this.inPaint(c, { ...o, seconds, here, best, vet: true });
  },

  /** A new picture belongs in a new document, even if Paint has an untitled drawing open. */
  paintFile(c, { signal, bill, onBegin = () => {}, best = false, direct } = {}) {
    return this.work(async (halt, job) => {
      const action = `Save ${c.title || 'a drawing'} in Pictures/Bob and open it in Paint`;
      if (direct === 'spoken' || direct === 'typed') await this.permission(halt, () => this.agent.vet(action, halt));
      else if (!(await this.permission(halt, () => this.ask(`${action}?`)))) return { ok: false, refused: true, text: 'Okay, I won’t.' };
      halt.throwIfAborted();
      onBegin({ doing: 'Making a new drawing for Paint' });
      const [w, h] = c.size, known = paintIdea(c, w / h);
      let src, script;
      if (known?.sure && (!best || c.free || !this.maker.model)) {
        script = known.script;
        src = paint(script, { w, h, seed: c.wish, medium: this.medium(c), clear: c.background === 'transparent', sticker: c.style === 'sticker' }).svg;
      } else {
        if (c.free || !this.maker.model) return { ok: false, text: 'I can’t draw that subject offline yet. Try a simpler picture, like an apple or a lighthouse.' };
        // No preview images: only the finished image goes to Paint.
        const order = { ...c, n: 1, quality: best ? 'medium' : 'low', glances: 0 };
        if (!(await this.afford(this.maker.price(order), 'A drawing for Paint', halt))) return { ok: false, refused: true, text: 'Okay, I won’t.' };
        halt.throwIfAborted();
        ({ image: src } = await untilStopped(halt, () => this.order(job, order, { signal: halt, agree: this.again(order, 0, halt) })));
      }
      halt.throwIfAborted();
      const result = await untilStopped(halt, () => this.easel.picture({ src, type: 'image/png', verify: true, back: script && known.back }, halt));
      const bytes = pngBytes(result?.bytes ?? result);
      const sample = result?.sample ?? await untilStopped(halt, () => this.easel.read({ src: result, most: 256 }, halt));
      if (!sample?.width || !sample.height || sample.width > 256 || sample.height > 256 || sample.data?.length !== sample.width * sample.height * 4) {
        return { ok: false, text: 'I couldn’t check the drawing. I left Paint alone.' };
      }
      if (look(sample).faults.includes('blank')) {
        return { ok: false, text: 'The drawing came out blank. I left Paint alone.' };
      }
      halt.throwIfAborted();
      let file;
      try {
        file = await untilStopped(halt, () => saveDrawing(this.pictures(), c.title, bytes, halt));
      } catch (e) {
        halt.throwIfAborted();
        const image = 'data:image/png;base64,' + bytes.toString('base64');
        const id = this.board.show({ kind: 'picture', title: c.title, image, actions: [] });
        this.keep({ c, image, script }, { fresh: true, id });
        return { ok: false, text: `${e.code === 'ENOSPC' ? 'Your disk is full.' : 'I couldn’t save the PNG in Pictures/Bob.'} The picture is on my board. You can copy it into Paint.` };
      }
      halt.throwIfAborted();
      const leaf = path.basename(file);
      // Keep the actions with this message, including when it appears as a
      // side note. A failed launch does not undo a successful save.
      const acts = [{ label: 'Open', send: 'island:open', data: file }, { label: 'Show in folder', send: 'island:show', data: file }];
      const { epoch, request } = this.talk;
      const stalled = () => {
        if (halt.aborted || !this.talk.active || this.talk.epoch !== epoch || this.talk.request !== request ||
            this.job || this.agent.running || this.agent.approval) return;
        this.talk.emit('caption', { kind: 'done', voice: '', stock: false, text: 'Paint stopped responding. Your saved PNG is in Pictures/Bob.', acts });
      };
      let status;
      try {
        status = this.launchPaint ? await this.launchPaint(file, halt, stalled)
          : (await openDrawing(this.agent, file, halt)) ? 'opened' : 'unconfirmed';
      } catch { status = 'failed'; }
      halt.throwIfAborted();
      const saved = `I saved “${leaf}” in Pictures/Bob.`;
      const text = status === 'opened' ? `It’s open in Paint. ${saved}`
        : status === 'busy' ? `Paint isn’t responding, so I left it alone. ${saved}`
        : status === 'pending' ? `I’m still waiting for Paint, so I didn’t open another window. ${saved}`
        : `${saved} I couldn’t confirm it opened in Paint. Use File › Open in Paint to pick it up there.`;
      return { ok: status === 'opened', file, acts, text };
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
