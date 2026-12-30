'use strict';
// Watches the user do something once, as when Bob is taught (../teach/recorder.js), and takes a picture of each step.
const { Recorder, privateBox } = require('../teach/recorder');
const { isSecret } = require('../memory/secrets');
const { isBrowser } = require('../apps');
const { without } = require('./camera');

const AFTER_MS = 300; // the last letter is on the screen by then
const AWAKE_MS = 10e3; // the live picture closes by itself when nobody looks

/** Around a middle, as Windows tells it, to a rectangle on the screen. */
const boxOf = (r) => (r && r.w > 0 && r.h > 0 ? { x: r.x - r.w / 2, y: r.y - r.h / 2, w: r.w, h: r.h } : null);

class Filmer extends Recorder {
  reset() {
    super.reset();
    this.camera?.reset();
    this.now = this.fresh = null;
    this.left = 0; // things done where nobody may look
    this.blind = new Map(); // windows where something private went into a box that nobody could name, to { title, plain }
    this.scan = null; // the last look for password boxes: { win, title, boxes: a promise }
    this.secrets = []; // { box, name, type, win, title, area }: a private box, and the window it stood in
  }

  start() {
    super.start();
    this.camera.ready();
    this.awake = setInterval(() => this.camera.ready(), AWAKE_MS);
    this.awake.unref?.();
  }

  /** @returns what was done, each with its picture, and the picture of how it looks at the end */
  async stop() {
    if (!this.on_) return { acts: [], last: null };
    clearInterval(this.awake);
    clearTimeout(this.soon);
    const last = (this.last = this.shoot());
    await super.stop();
    await this.camera.known();
    let gone = 0;
    const acts = this.acts.filter((a) => (this.camera.hidden.has(a.win) ? (gone++, false) : ((a.gap = (a.gap || 0) + gone), true)));
    this.left += gone;
    return { acts, last };
  }

  look() {
    const w = this.input.front();
    if (this.paused() || this.camera.isShut(w)) return;
    this.camera.meet(w);
    super.look();
  }

  arrived(e) {
    if (!this.on_ || this.paused()) return;
    if (!e.own && this.camera.isShut(this.input.front())) return void (e.kind === 'button' && e.down && this.left++);
    super.arrived(e);
    if (e.own) return;
    if (e.kind === 'rest') return this.camera.ready(e.x, e.y);
    clearTimeout(this.soon);
    if (e.kind === 'key' && this.typing) {
      this.fresh = null;
      this.soon = setTimeout(() => (this.fresh = this.shoot()), AFTER_MS);
      this.soon.unref?.();
    } else if (e.kind === 'button' ? e.down : !e.waiting && e.kind === 'key') e.pic = this.shoot(e.x, e.y);
  }

  /** A picture, and where the private boxes that are known by now stand in it, whichever window is in front: they may have been moved since. */
  shoot(x, y) {
    const pic = this.camera.take(x, y), boxes = new Map(pic ? this.secrets.filter((s) => s.name && pic.windows.some((w) => w.id === s.win)).map((s) => [`${s.win} ${s.name}`, s]) : []);
    if (pic) this.scanned(pic);
    // By its kind too: the word beside a box often has the same name.
    if (boxes.size) pic.found = Promise.all([...boxes.values()].map(({ win, name, type }) => Promise.resolve(this.uia.find(win, [name], type && { types: new Set([type]) })).then(boxOf, () => null).then((box) => box && { win, box })));
    return pic;
  }

  /** Asks for all password boxes in the window in front, also for those that nobody has typed in or whose name is not known. */
  scanned(pic) {
    if (!this.uia.passwords || !pic.front) return void (pic.boxes = null);
    const { front: win, title } = pic, before = this.scan?.win === win && this.scan.title === title ? this.scan.boxes : null;
    const now = Promise.resolve().then(() => this.uia.passwords(win)).then((all) => (all ? all.map(boxOf).filter(Boolean) : null), () => null);
    // A press can lead to the next page before Windows has looked, so what stood on this one a moment ago counts too.
    pic.boxes = Promise.all([now, before]).then(([a, b]) => (a || b?.length ? [...(a || []), ...(b || [])] : null));
    this.scan = { win, title, boxes: now };
  }

  async happened(e) {
    this.now = e;
    await super.happened(e);
    // The box that something private was pasted into is only known by now.
    const act = this.acts.at(-1);
    if (act?.k !== 'paste') return;
    const plain = isSecret(act.text);
    if (plain) Object.assign(act, { secret: true, text: '' });
    if (!act.secret) return;
    const field = await e.look;
    field ? this.hide(field, act.pic) : this.blinded(act.win, act.pic, plain);
  }

  /** @param plain whether it was a key or a card number, which go into boxes like any other */
  blinded(win, pic, plain) {
    this.blind.set(win, { title: pic?.title, plain });
  }

  hide(field, pic) {
    const box = boxOf(field);
    if (box && pic) this.secrets.push({ box, name: field.name || '', type: field.type, win: pic.front, title: pic.title, area: pic.windows.find((w) => w.id === pic.front)?.area || null });
  }

  async endRun() {
    const { run } = this;
    if (!run) return;
    const at = this.acts.length, pic = this.fresh || this.now?.pic || null;
    this.fresh = null;
    await super.endRun();
    const act = this.acts[at];
    if (act?.k !== 'text') return;
    const plain = isSecret(act.text);
    if (plain) Object.assign(act, { secret: true, text: '', whole: false }); // a key or a card number in a box like any other
    // Where it was typed is not known, so it cannot be covered either.
    Object.assign(act, { pic: act.secret && !run.field ? null : pic, box: boxOf(run.field) });
    if (act.secret) run.field ? this.hide(run.field, pic) : this.blinded(act.win, pic, plain);
  }

  add(act) {
    act.win = act.id ?? this.now?.pic?.front ?? this.shown?.id;
    act.gap = this.left; // more than at the one before: something was done in between that is not in here
    if (['click', 'key', 'copy', 'paste'].includes(act.k)) {
      const { now } = this;
      act.pic = now?.pic || null;
      if (act.k === 'click') Object.assign(act, { point: { x: now.x, y: now.y } }), now.look?.then((r) => ((act.box = boxOf(r)), r && privateBox(r) && this.hide(r, act.pic)));
    }
    super.add(act);
  }

  /** Where in this picture something private stands: the box may have moved along with its window, or be seen beside the one in front. */
  async secretsIn(pic) {
    const front = pic.windows.find((w) => w.id === pic.front)?.area, boxes = await pic.boxes, blind = this.blind.get(pic.front);
    // Something private was typed somewhere in there, and nobody can say where: nothing of that window is shown. That there is
    // no password box is no answer for a card number, so that one is covered for as long as its page is there.
    if (blind && (!boxes || (blind.plain && (blind.title === undefined || blind.title === pic.title)))) return [front || { x: pic.bounds.x, y: pic.bounds.y, w: pic.bounds.width, h: pic.bounds.height }];
    const found = [...((await pic.found) || []).filter(Boolean), ...(boxes || []).map((box) => ({ win: pic.front, box }))];
    const kept = this.secrets.flatMap((s) => {
      const w = pic.windows.find((v) => v.id === s.win);
      // Another title is another page in a browser. Everywhere else the box is still there under it, and is covered.
      if (w ? isBrowser(w) && w.title !== s.title : s.win !== pic.front) return [];
      const [dx, dy] = w?.area && s.area ? [w.area.x - s.area.x, w.area.y - s.area.y] : [0, 0];
      return [{ win: s.win, box: { ...s.box, x: s.box.x + dx, y: s.box.y + dy } }];
    });
    // What the window in front hides needs no cover.
    return [...found, ...kept].flatMap(({ win, box }) => (win === pic.front || !front ? [box] : without(box, front)));
  }
}

module.exports = { Filmer, boxOf };
