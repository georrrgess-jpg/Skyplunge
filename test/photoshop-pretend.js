'use strict';
// A stand-in for Photoshop in which the real script of ../src/main/photoshop runs: documents, layers, words, selections,
// history and the descriptors that its undocumented side takes. It keeps to what makes the real one awkward: a background
// can't be moved, making a hidden layer the active one shows it, a group does not go beside a group, a missing font is
// passed over in silence, text is measured in points of the document, and the history knows nothing of what is hidden.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ComError } = require('../src/main/office/com-error');

const ENUMS = {
  DialogModes: 'ALL ERROR NO', Units: 'PIXELS CM INCHES', TypeUnits: 'POINTS PIXELS MM', DocumentMode: 'RGB CMYK GRAYSCALE LAB INDEXEDCOLOR MULTICHANNEL DUOTONE BITMAP', ChangeMode: 'RGB CMYK GRAYSCALE', NewDocumentMode: 'RGB', DocumentFill: 'WHITE TRANSPARENT',
  LayerKind: 'NORMAL TEXT SMARTOBJECT SOLIDFILL GRADIENTFILL PATTERNFILL LEVELS CURVES HUESATURATION VIBRANCE BRIGHTNESSCONTRAST EXPOSURE COLORBALANCE BLACKANDWHITE GRADIENTMAP',
  BlendMode: 'PASSTHROUGH NORMAL DISSOLVE DARKEN MULTIPLY COLORBURN LINEARBURN LIGHTEN SCREEN COLORDODGE LINEARDODGE OVERLAY SOFTLIGHT HARDLIGHT VIVIDLIGHT LINEARLIGHT PINLIGHT HARDMIX DIFFERENCE EXCLUSION HUE SATURATION COLORBLEND LUMINOSITY',
  ElementPlacement: 'PLACEBEFORE PLACEAFTER PLACEATBEGINNING PLACEATEND INSIDE', AnchorPosition: 'TOPLEFT TOPCENTER TOPRIGHT MIDDLELEFT MIDDLECENTER MIDDLERIGHT BOTTOMLEFT BOTTOMCENTER BOTTOMRIGHT',
  ResampleMethod: 'NONE AUTOMATIC BICUBIC', TrimType: 'TOPLEFT TRANSPARENT', Direction: 'HORIZONTAL VERTICAL', TextType: 'POINTTEXT PARAGRAPHTEXT', Justification: 'LEFT CENTER RIGHT', SaveOptions: 'DONOTSAVECHANGES SAVECHANGES', Extension: 'LOWERCASE',
  FormatOptions: 'OPTIMIZEDBASELINE', MatteType: 'WHITE', TIFFEncoding: 'TIFFLZW', PDFEncoding: 'JPEG', BitsPerChannelType: 'EIGHT SIXTEEN', Intent: 'RELATIVECOLORIMETRIC', NoiseDistribution: 'GAUSSIAN', DepthMapSource: 'NONE', Geometry: 'HEXAGON',
};
const KINDS = { levels: 'LEVELS', curves: 'CURVES', hueSaturation: 'HUESATURATION', vibrance: 'VIBRANCE', brightnessEvent: 'BRIGHTNESSCONTRAST', exposure: 'EXPOSURE', colorBalance: 'COLORBALANCE', blackAndWhite: 'BLACKANDWHITE', gradientMapClass: 'GRADIENTMAP', solidColorLayer: 'SOLIDFILL', gradientLayer: 'GRADIENTFILL' };

/** @param options { version, fonts, fails: { event: message }, subject: false when nothing is found, on: (event, plain) => {} } */
function photoshop({ version = '27.1.0', fonts, fails = {}, subject = true, onStep = () => {} } = {}) {
  let ids = 100, quiet = 0;
  const E = Object.fromEntries(Object.entries(ENUMS).map(([type, names]) => [type, Object.fromEntries(names.split(' ').map((n) => [n, { toString: () => `${type}.${n}` }]))]));
  const oops = (message, number = 8800) => { throw Object.assign(new Error(message), { number }); };
  class UnitValue { constructor(v, type) { this.value = Number(v); this.type = type; } as() { return this.value; } }
  const px = (n) => new UnitValue(n, 'px'), num = (u) => (u instanceof UnitValue ? u.value : Number(u));
  class SolidColor {
    constructor() { this.rgb = { hexValue: '000000' }; }
    get lab() { return { l: 50, a: 1, b: 2 }; }
  }
  const app = {
    version, displayDialogs: E.DialogModes.ERROR, preferences: { rulerUnits: E.Units.CM, typeUnits: E.TypeUnits.MM }, backgroundColor: new SolidColor(), documents: [], acts: [], log: [], actions: ['Vintage/My set'],
    fonts: (fonts || [['ArialMT', 'Arial', 'Regular'], ['Arial-BoldMT', 'Arial', 'Bold'], ['Georgia-Bold', 'Georgia', 'Bold'], ['Georgia', 'Georgia', 'Regular'], ['Helvetica-Light', 'Helvetica', 'Light']]).map(([postScriptName, family, style]) => ({ postScriptName, family, style, name: `${family} ${style}` })),
  };
  let active = null;
  Object.defineProperty(app, 'activeDocument', { get: () => active || oops('No documents are open'), set: (d) => { if (!app.documents.includes(d)) oops('no such document'); active = d; app.log.push(`front ${d.name}`); } });

  // --- layers ------------------------------------------------------------------------------------
  class Layer {
    constructor(doc, parent, name, box) {
      Object.assign(this, { id: ++ids, doc, parent, typename: 'ArtLayer', f: { name, kind: E.LayerKind.NORMAL, opacity: 100, fillOpacity: 100, blendMode: E.BlendMode.NORMAL, grouped: false, bg: false, box: box || [0, 0, 0, 0], mask: '', effects: null, filters: [], spec: null, text: null, allLocked: false }, shown: true });
    }
    get visible() { return this.shown; } set visible(v) { this.shown = v; }
    get isBackgroundLayer() { return this.f.bg; } set isBackgroundLayer(v) { this.f.bg = v; this.f.name = 'Layer 0'; this.doc.touch('Layer From Background'); }
    get kind() { return this.f.kind; } set kind(k) { if (k !== E.LayerKind.TEXT) oops('can only be made a text'); this.f.kind = k; this.f.text = { contents: '', font: 'ArialMT', size: 12, color: '000000', justification: E.Justification.LEFT, tracking: 0, leading: 0, kind: E.TextType.POINTTEXT, w: 0, h: 0, x: 0, y: 0 }; this.doc.touch('Type'); }
    get bounds() { if (this.f.text) this.set(); return this.f.box.map(px); }
    get boundsNoEffects() { return this.bounds; }
    get textItem() { return new TextItem(this); }
    get grouped() { return this.f.grouped; } set grouped(v) { if (v && this.f.grouped) this.f.grouped = false; else this.f.grouped = v; this.doc.touch('Clip'); }
    free() { if (this.f.bg) oops('Could not complete your request because the layer is locked.'); }
    /** The words as they are set: half a size wide for each letter, 1.2 of it high for each line. */
    set() {
      const t = this.f.text, k = this.doc.resolution / 72, size = t.size * k, wide = (s) => s.length * size * 0.5;
      let lines = t.contents.split('\r');
      if (t.kind === E.TextType.PARAGRAPHTEXT) {
        lines = lines.flatMap((l) => l.split(' ').reduce((all, w) => { const last = all.at(-1); if (last && wide(`${last} ${w}`) <= t.w * k) all[all.length - 1] = `${last} ${w}`; else all.push(w); return all; }, []));
        lines = lines.slice(0, Math.max(0, Math.floor((t.h * k) / (size * 1.2)))); // what has no room is not drawn
      }
      const w = Math.max(0, ...lines.map(wide));
      this.f.box = t.contents && lines.length ? [t.x, t.y, t.x + w, t.y + lines.length * size * 1.2] : [0, 0, 0, 0];
    }
    translate(x, y) { this.free(); const [dx, dy] = [num(x), num(y)]; if (this.f.text) { this.f.text.x += dx; this.f.text.y += dy; } this.f.box = this.f.box.map((n, i) => n + (i % 2 ? dy : dx)); this.doc.touch('Move'); }
    resize(kx, ky, anchor) {
      this.free();
      const [l, t, r, b] = this.f.box, w = (r - l) * Math.abs(kx) / 100, h = (b - t) * Math.abs(ky) / 100, mid = String(anchor).endsWith('MIDDLECENTER');
      const x = mid ? (l + r - w) / 2 : l, y = mid ? (t + b - h) / 2 : t;
      this.f.box = [x, y, x + w, y + h];
      if (kx < 0 || ky < 0) this.f.flipped = kx < 0 ? 'x' : 'y';
      this.doc.touch('Free Transform');
    }
    rotate(a) { this.free(); this.f.turned = a; this.doc.touch('Rotate'); }
    move(other, place) {
      this.free();
      const where = String(place).split('.')[1], from = this.parent.layers;
      if (this.typename === 'LayerSet' && other.typename === 'LayerSet') oops('Illegal argument - argument 1');
      const into = /ATBEGINNING|ATEND|INSIDE/.test(where);
      if (into && other.typename !== 'LayerSet') oops('not a group');
      from.splice(from.indexOf(this), 1);
      const to = into ? other : other.parent, all = to.layers;
      if (!into && where === 'PLACEAFTER' && other.f.bg) oops('nothing goes below the background');
      all.splice(where === 'PLACEATEND' ? all.length : into ? 0 : all.indexOf(other) + (where === 'PLACEAFTER' ? 1 : 0), 0, this);
      this.parent = to;
      this.doc.touch('Layer Order');
    }
    duplicate() { const l = this.typename === 'LayerSet' ? new LayerSet(this.doc, this.parent) : new Layer(this.doc, this.parent); l.f = { ...this.f, bg: false, name: `${this.f.name} copy`, text: this.f.text && { ...this.f.text } }; this.parent.layers.splice(this.parent.layers.indexOf(this), 0, l); this.doc.current = l; this.doc.touch('Duplicate Layer'); return l; }
    remove() { const all = this.parent.layers; if (this.parent === this.doc && all.length < 2) oops('a document needs a layer'); const at = all.indexOf(this); all.splice(at, 1); this.gone = true; if (this.doc.current === this) this.doc.current = all[Math.min(at, all.length - 1)] || this.parent; this.doc.touch('Delete Layer'); }
    merge() { const all = this.parent.layers, below = all[all.indexOf(this) + 1]; if (!below) oops('nothing below'); all.splice(all.indexOf(this), 1); this.doc.current = below; this.doc.touch('Merge Down'); return below; }
    filter(name, ...args) { if (this.f.kind !== E.LayerKind.SMARTOBJECT && this.f.kind !== E.LayerKind.NORMAL) oops(`The command ${name} is not currently available`); this.f.filters = [...this.f.filters, [name, ...args.map((a) => (typeof a === 'object' && Object.getPrototypeOf(a) === Object.prototype && Object.hasOwn(a, 'toString') ? String(a) : a))]]; this.doc.touch(name); }
    applyGaussianBlur(...a) { this.filter('Gaussian Blur', ...a); }
    applyMotionBlur(...a) { this.filter('Motion Blur', ...a); }
    applyUnSharpMask(...a) { this.filter('Unsharp Mask', ...a); }
    applyAddNoise(...a) { this.filter('Add Noise', ...a); }
    applyLensBlur(...a) { this.filter('Lens Blur', ...a); }
  }
  for (const k of ['name', 'opacity', 'fillOpacity', 'blendMode', 'allLocked']) {
    Object.defineProperty(Layer.prototype, k, { get() { if (this.gone) oops('The object is no longer available'); return this.f[k]; }, set(v) { if (k !== 'name' && this.f.bg) oops('The background can’t have that'); if (v === undefined) oops('Enumerated value expected'); this.f[k] = v; this.doc.touch(k); } });
  }
  class LayerSet extends Layer {
    constructor(doc, parent, name) { super(doc, parent, name); this.typename = 'LayerSet'; this.layers = []; this.f.blendMode = E.BlendMode.PASSTHROUGH; }
    get kind() { return undefined; }
    get grouped() { return false; }
    get isBackgroundLayer() { return undefined; }
    get bounds() { const b = this.layers.map((l) => l.bounds.map(num)); return (b.length ? [Math.min(...b.map((x) => x[0])), Math.min(...b.map((x) => x[1])), Math.max(...b.map((x) => x[2])), Math.max(...b.map((x) => x[3]))] : this.f.box).map(px); }
  }
  class TextItem {
    constructor(l) { this.l = l; this.t = l.f.text || oops('this layer has no text'); }
    get font() { return this.t.font; } set font(v) { if (app.fonts.some((f) => f.postScriptName === v)) this.put('font', v); }
    get size() { return new UnitValue(this.t.size, 'pt'); } set size(v) { if (!(v instanceof UnitValue)) oops('a size needs its unit'); this.put('size', v.value); }
    get color() { return { rgb: { hexValue: this.t.color } }; } set color(c) { this.put('color', c.rgb.hexValue); }
    get leading() { return new UnitValue(this.t.leading, 'pt'); } set leading(v) { this.put('leading', num(v)); }
    set useAutoLeading(v) { this.put('auto', v); }
    set width(v) { this.put('w', num(v)); } set height(v) { this.put('h', num(v)); }
    put(k, v) { this.l.f.text = this.t = { ...this.t, [k]: v }; this.l.doc.touch('Edit Type Layer'); }
  }
  for (const k of ['contents', 'justification', 'tracking', 'kind']) Object.defineProperty(TextItem.prototype, k, { get() { return this.t[k]; }, set(v) { if (v === undefined) oops('value expected'); this.put(k, v); } });

  // --- documents ---------------------------------------------------------------------------------
  class Doc {
    constructor({ name, file = '', w, h, dpi = 72, mode = E.DocumentMode.RGB, flat = true }) {
      Object.assign(this, { id: ++ids, typename: 'Document', layers: [], sel: null, saved: true, histogram: Array.from({ length: 256 }, (_, i) => (i >= 20 && i <= 220 ? 100 : 0)), componentChannels: ['r', 'g', 'b'], activeChannels: ['m'], s: { name, file, w, h, dpi, mode, bits: E.BitsPerChannelType.EIGHT, profile: 'Adobe RGB' } });
      if (flat) { const l = new Layer(this, this, 'Background', [0, 0, w, h]); l.f.bg = true; this.layers.push(l); this.current = l; }
      this.past = [];
      this.record('Open');
    }
    get name() { return this.s.name; } get mode() { return this.s.mode; } get resolution() { return this.s.dpi; }
    get width() { return px(this.s.w); } get height() { return px(this.s.h); }
    get fullName() { if (!this.s.file) oops('The document has not yet been saved'); return new File(this.s.file.replace(/%/g, '%25')); }
    get bitsPerChannel() { return this.s.bits; } set bitsPerChannel(v) { this.s.bits = v; }
    get activeLayer() { return this.current; } set activeLayer(l) { if (!l || l.gone || l.doc !== this) oops('no such layer'); this.current = l; l.shown = true; }
    get artLayers() { return { add: () => { const l = new Layer(this, this, 'Layer'); this.put(l); return l; } }; }
    get layerSets() { return { add: () => { const l = new LayerSet(this, this, 'Group'); this.put(l); return l; } }; }
    /** Above the active one, and within its group, as Photoshop has it. */
    put(l) { const by = this.current && !this.current.gone ? this.current : null, home = by ? by.parent : this; l.parent = home; home.layers.splice(by ? home.layers.indexOf(by) : 0, 0, l); this.current = l; this.touch('New Layer'); }
    everything() { const all = []; const walk = (p) => p.layers.forEach((l) => { all.push(l); if (l.layers) walk(l); }); walk(this); return all; }
    front() { if (active !== this) oops('requires that the target document is the frontmost document'); }

    // history: what each layer and the document were like, with the layers that are hidden left out
    snap() { const walk = (p) => p.layers.map((l) => ({ l, f: { ...l.f }, kids: l.layers ? walk(l) : null })); return { s: { ...this.s }, tree: walk(this), sel: this.sel && [...this.sel], current: this.current }; }
    back(state) {
      const put = (p, kids) => { p.layers = kids.map(({ l, f, kids: k }) => { l.f = { ...f }; l.parent = p; l.gone = false; if (k) put(l, k); return l; }); };
      this.everything().forEach((l) => { l.gone = true; });
      Object.assign(this, { s: { ...state.s }, sel: state.sel && [...state.sel], current: state.current });
      put(this, state.tree);
    }
    record(name) { this.past = this.past.slice(0, (this.now ?? -1) + 1); this.past.push({ id: ++ids, name, was: this.snap() }); this.now = this.past.length - 1; }
    touch(name) { this.saved = false; onStep(name, this); if (this.held) this.held.changed = true; else this.record(name); }
    get historyStates() { this.front(); return this.past; }
    get activeHistoryState() { this.front(); return this.past[this.now]; }
    set activeHistoryState(state) { this.front(); this.now = this.past.indexOf(state); if (this.now < 0) oops('no such state'); this.back(state.was); }
    suspendHistory(name, code) { this.front(); this.held = { changed: false }; try { vm.runInContext(code, context); } finally { const { changed } = this.held; this.held = null; if (changed) this.record(name); } }

    // the canvas
    all(fn) { for (const l of this.everything()) if (!l.layers) l.f = { ...l.f, box: fn(l.f.box), ...(l.f.text ? { text: { ...l.f.text, x: fn([l.f.text.x, l.f.text.y, 0, 0])[0], y: fn([l.f.text.x, l.f.text.y, 0, 0])[1] } } : {}) }; }
    resizeImage(w, h, dpi, how) {
      if (how === E.ResampleMethod.NONE) { const k = this.s.dpi / dpi; for (const l of this.everything()) if (l.f.text) l.f = { ...l.f, text: { ...l.f.text, size: l.f.text.size * k, w: l.f.text.w * k, h: l.f.text.h * k } }; this.s.dpi = dpi; return this.touch('Image Size'); }
      const kx = num(w) / this.s.w, ky = num(h) / this.s.h;
      this.all((b) => b.map((n, i) => n * (i % 2 ? ky : kx)));
      Object.assign(this.s, { w: num(w), h: num(h), dpi: dpi || this.s.dpi });
      return this.touch('Image Size');
    }
    crop(box) { const [l, t, r, b] = [...box].map(num); this.all((x) => x.map((n, i) => n - (i % 2 ? t : l))); this.s.w = r - l; this.s.h = b - t; this.sel = null; this.touch('Crop'); }
    resizeCanvas(w, h, anchor) {
      const a = String(anchor), dw = num(w) - this.s.w, dh = num(h) - this.s.h, x = /LEFT/.test(a) ? 0 : /RIGHT/.test(a) ? dw : dw / 2, y = /TOP/.test(a) ? 0 : /BOTTOM/.test(a) ? dh : dh / 2;
      this.all((b) => b.map((n, i) => n + (i % 2 ? y : x)));
      this.s.w = num(w); this.s.h = num(h); this.s.edge = app.backgroundColor.rgb.hexValue;
      this.touch('Canvas Size');
    }
    rotateCanvas(a) { const r = (Math.abs(a) * Math.PI) / 180, { w, h } = this.s; this.s.w = Math.round(w * Math.abs(Math.cos(r)) + h * Math.abs(Math.sin(r))); this.s.h = Math.round(w * Math.abs(Math.sin(r)) + h * Math.abs(Math.cos(r))); this.s.turned = a; this.touch('Rotate Canvas'); }
    flipCanvas(d) { this.s.flipped = String(d); this.touch('Flip Canvas'); }
    trim(how) { this.s.trimmed = String(how); this.touch('Trim'); }
    flatten() { const l = new Layer(this, this, 'Background', [0, 0, this.s.w, this.s.h]); l.f.bg = true; this.layers = [l]; this.current = l; this.touch('Flatten Image'); }
    mergeVisibleLayers() { if (this.layers.length < 2) oops('The command Merge Visible is not currently available'); const l = new Layer(this, this, 'Merged', [0, 0, this.s.w, this.s.h]); this.layers = [l]; this.current = l; this.touch('Merge Visible'); }
    changeMode(m) { this.s.mode = E.DocumentMode[String(m).split('.')[1]]; this.touch('Mode'); }
    convertProfile(p) { this.s.profile = p; this.touch('Convert to Profile'); }
    duplicate(name) {
      const d = new Doc({ ...this.s, name, file: '', flat: false, w: this.s.w, h: this.s.h, dpi: this.s.dpi, mode: this.s.mode });
      const copy = (from, to) => { to.layers = from.layers.map((l) => { const c = l.layers ? new LayerSet(d, to) : new Layer(d, to); c.f = { ...l.f }; c.shown = l.shown; if (l.layers) copy(l, c); return c; }); };
      copy(this, d);
      d.current = d.layers[0];
      d.record('Duplicate');
      app.documents.push(d);
      active = d;
      return d;
    }
    save() { app.log.push(`save ${this.s.file}`); fs.writeFileSync(this.s.file, 'saved'); this.saved = true; }
    saveAs(file, options, copy) { if (!copy) oops('that would change the document'); fs.writeFileSync(file.fsName, JSON.stringify({ as: options.constructor.name, ...options, w: this.s.w, h: this.s.h, dpi: this.s.dpi, mode: String(this.s.mode), profile: this.s.profile, layers: this.everything().length })); app.log.push(`write ${path.basename(file.fsName)}`); }
    close(how) { if (how !== E.SaveOptions.DONOTSAVECHANGES) oops('it would be saved'); app.documents.splice(app.documents.indexOf(this), 1); app.log.push(`close ${this.name}`); active = app.documents.at(-1) || null; }
    get selection() {
      const d = this, need = () => d.sel || oops('The command is not currently available');
      return {
        get bounds() { return need().map(px); },
        select(points) { d.sel = [points[0][0], points[0][1], points[2][0], points[2][1]]; d.touch('Rectangular Marquee'); },
        selectAll() { d.sel = [0, 0, d.s.w, d.s.h]; d.touch('Select Canvas'); }, deselect() { d.sel = null; d.touch('Deselect'); },
        invert() { need(); d.turned = !d.turned; d.touch('Select Inverse'); }, expand(n) { d.sel = need().map((x, i) => x + (i < 2 ? -1 : 1) * num(n)); d.touch('Expand'); }, contract(n) { d.sel = need().map((x, i) => x + (i < 2 ? 1 : -1) * num(n)); d.touch('Contract'); },
        feather(n) { need(); d.soft = num(n); d.touch('Feather'); }, fill(c) { d.current.f = { ...d.current.f, box: [...need()], filled: c.rgb.hexValue }; d.touch('Fill'); }, clear() { need(); d.current.f = { ...d.current.f, cleared: true }; d.touch('Clear'); },
      };
    }
  }

  // --- what is not documented --------------------------------------------------------------------
  const names = new Map(), back = [];
  const idOf = (name) => { if (!names.has(name)) { back.push(name); names.set(name, back.length); } return names.get(name); };
  app.stringIDToTypeID = (s) => idOf(String(s));
  app.charIDToTypeID = (s) => { if (s.length !== 4) oops('four letters'); return idOf(`%${s}`); };
  const word = (id) => back[id - 1] ?? oops('no such id');
  class ActionReference { constructor() { this.v = []; } putClass(c) { this.v.push(word(c)); } putEnumerated(c, t, v) { this.v.push(`${word(c)}.${word(v)}`); } putProperty(c, p) { this.v.push(`${word(c)}:${word(p)}`); } putIdentifier(c, n) { this.v.push(`${word(c)}#${n}`); } putIndex(c, n) { this.v.push(`${word(c)}@${n}`); } }
  class ActionList { constructor() { this.v = []; } putInteger(n) { this.v.push(whole(n)); } putDouble(n) { this.v.push(n); } putObject(c, d) { this.v.push({ is: word(c), ...d.v }); } }
  const whole = (n) => (Number.isInteger(n) ? n : oops('an integer is needed'));
  class ActionDescriptor {
    constructor() { this.v = {}; }
    put(k, v) { this.v[word(k)] = v; }
    putBoolean(k, v) { this.put(k, !!v); } putString(k, v) { this.put(k, String(v)); } putDouble(k, v) { this.put(k, Number.isFinite(v) ? v : oops('a number is needed')); } putInteger(k, v) { this.put(k, whole(v)); }
    putUnitDouble(k, u, v) { this.put(k, `${Number.isFinite(v) ? v : oops('a number is needed')} ${word(u)}`); } putEnumerated(k, t, v) { this.put(k, word(v)); } putObject(k, c, d) { this.put(k, { is: word(c), ...d.v }); } putClass(k, c) { this.put(k, word(c)); }
    putList(k, l) { this.put(k, l.v); } putPath(k, f) { this.put(k, f.fsName); } putReference(k, r) { this.put(k, r.v.join(' of ')); }
    hasKey(k) { return word(k) in this.v; } getInteger(k) { return this.v[word(k)] ?? oops('no such key'); } getBoolean(k) { return this.v[word(k)] ?? oops('no such key'); }
    getObjectValue(k) { const d = new ActionDescriptor(), { is, ...rest } = this.v[word(k)]; d.v = structuredClone(rest); return d; }
  }
  const DO = {
    make(a, d) {
      if (a.new === 'channel') { if (d.current.f.mask) oops('The command Make is not currently available'); if (d.current.f.bg) oops('no mask on a background'); if (a.using === 'revealSelection' && !d.sel) oops('nothing selected'); d.current.f = { ...d.current.f, mask: a.using }; d.sel = null; return 'Add Layer Mask'; }
      if (a.null === 'artboardSection') { const g = new LayerSet(d, d, a.using.name); g.f.box = [a.artboardRect.left, a.artboardRect.top, a.artboardRect.right, a.artboardRect.bottom]; d.layers.unshift(g); d.current = g; return 'New Artboard'; }
      if (d.activeChannels !== d.componentChannels) oops('General Photoshop error occurred');
      const type = a.using.type, l = new Layer(d, d, `${type.is || type} 1`, [0, 0, d.s.w, d.s.h]);
      l.f.kind = E.LayerKind[KINDS[type.is || type]] || oops(`no such layer ${type.is || type}`);
      l.f.spec = type;
      if (type.is === 'curves' && type.adjustment) oops('curves only take their points afterwards');
      if (d.sel) { l.f.mask = 'revealSelection'; d.sel = null; }
      if (d.current.f.grouped) l.f.grouped = true; // it joins the chain
      d.put(l);
      return 'New Adjustment Layer';
    },
    set(a, d) {
      if (/selection/.test(a.null)) { d.sel = a.to.is === 'ellipse' ? ['left', 'top', 'right', 'bottom'].map((k) => parseFloat(a.to[k])) : [...d.current.f.box]; d.round = true; return 'Elliptical Marquee'; }
      if (/layerEffects/.test(a.null)) { d.current.f = { ...d.current.f, effects: a.to }; return 'Layer Style'; }
      d.current.f = { ...d.current.f, spec: a.to };
      return 'Modify Layer';
    },
    delete(a, d) { d.current.f = { ...d.current.f, mask: '' }; return 'Delete Mask'; },
    placeEvent(a, d) { const l = new Layer(d, d, path.basename(a.null)); l.f.kind = E.LayerKind.SMARTOBJECT; const w = 400, h = 300; l.f.box = [(d.s.w - w) / 2, (d.s.h - h) / 2, (d.s.w + w) / 2, (d.s.h + h) / 2]; d.put(l); return 'Place'; },
    newPlacedLayer(a, d) { const { current: c } = d, l = new Layer(d, c.parent, c.name); l.f = { ...c.f, kind: E.LayerKind.SMARTOBJECT, bg: false, name: `${c.name} smart`, mask: '', effects: null }; l.shown = c.shown; c.parent.layers.splice(c.parent.layers.indexOf(c), 1, l); c.gone = true; d.current = l; return 'Convert to Smart Object'; },
    placedLayerReplaceContents(a, d) { d.current.f = { ...d.current.f, name: path.basename(a.null), box: [10, 10, 60, 40] }; return 'Replace Contents'; },
    autoCutout(a, d) { if (subject) d.sel = [50, 50, 150, 150]; return 'Select Subject'; },
    selectSky(a, d) { d.sel = [0, 0, d.s.w, 40]; return 'Select Sky'; },
    colorRange(a, d) { d.sel = [0, 0, 30, 30]; return 'Color Range'; },
    removeBackground(a, d) { d.current.f = { ...d.current.f, mask: 'removeBackground' }; return 'Remove Background'; },
    mergeVisible(a, d) { d.put(new Layer(d, d, 'Layer 9', [0, 0, d.s.w, d.s.h])); return 'Stamp Visible'; },
    'Adobe Camera Raw Filter'(a, d) { d.current.filter('Camera Raw', a); return ''; },
    adaptCorrect(a, d) { d.current.filter('Shadows/Highlights', a); return ''; },
    fill(a, d) { if (d.current.f.kind !== E.LayerKind.NORMAL || !d.sel) oops('The command Fill is not currently available'); d.current.f = { ...d.current.f, healed: [...d.sel] }; return 'Fill'; },
    syntheticFill(a, d) { const l = new Layer(d, d, 'Generative Layer'); d.put(l); return 'Generative Fill'; },
    editArtboardEvent: () => 'Edit Artboard',
    save(a, d) { fs.writeFileSync(a.in, JSON.stringify({ as: a.as.is, ...a.as, w: d.s.w, h: d.s.h })); return ''; },
  };
  app.executeAction = (event, d, dialogs) => {
    const name = word(event);
    if (dialogs !== E.DialogModes.NO) oops('a dialog would open');
    app.acts.push([name, structuredClone(d.v)]);
    if (fails[name]) oops(fails[name]);
    if (!Object.hasOwn(DO, name)) oops(`${name} is not known`);
    const said = DO[name](d.v, active);
    if (said) active.touch(said);
    return new ActionDescriptor();
  };
  app.executeActionGet = (ref) => {
    const d = new ActionDescriptor(), what = ref.v.join(' of ');
    if (what === 'historyState.targetEnum') d.v = { ID: active.past[active.now].id };
    else if (/^historyState@/.test(what)) d.v = { ID: active.past[Number(what.split('@')[1]) - 1].id };
    else if (/layerEffects/.test(what)) { if (active.current.f.effects) d.v = { layerEffects: active.current.f.effects }; } else if (what === 'layer.targetEnum') d.v = { hasUserMask: !!active.current.f.mask };
    else oops(`nothing known of ${what}`);
    return d;
  };
  app.doAction = (name, set) => { if (!app.actions.includes(`${name}/${set}`)) oops(`The object “action ${name}” is not currently available.`); app.log.push(`action ${name}`); active.touch(name); };

  class File {
    constructor(p) { this.fsName = String(p).replace(/%([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))); }
    get exists() { return fs.existsSync(this.fsName); }
    get name() { return encodeURI(path.basename(this.fsName)); }
  }
  const open = ({ name, file = '', w = 1000, h = 800, dpi, mode }) => { const d = new Doc({ name: name || path.basename(file), file, w, h, dpi, mode: mode && E.DocumentMode[mode] }); app.documents.push(d); active = d; return d; };
  app.open = (f) => { if (!f.exists || /broken/.test(f.fsName)) oops('Could not open the file because it is not the right kind of document.'); app.log.push(`open ${path.basename(f.fsName)}`); return open({ file: f.fsName }); };
  app.documents.add = (w, h, dpi, name, mode, fill) => { if (!(mode && fill)) oops('missing'); return open({ name, w: num(w), h: num(h), dpi }); };

  const options = Object.fromEntries(['PNGSaveOptions', 'JPEGSaveOptions', 'TiffSaveOptions', 'PDFSaveOptions', 'PhotoshopSaveOptions'].map((n) => [n, { [n]: class {} }[n]]));
  const context = vm.createContext({ ...E, app, UnitValue, SolidColor, File, ActionDescriptor, ActionReference, ActionList, ...options });
  // This engine is newer than Photoshop's own; what that one has not got must not be used by mistake.
  vm.runInContext('delete Array.prototype.indexOf; delete Array.prototype.map; delete Array.prototype.forEach; delete Array.prototype.filter; delete Array.prototype.includes; delete String.prototype.trim; delete String.prototype.includes; delete String.prototype.startsWith; delete Object.keys; delete Date.now; JSON = undefined;', context);
  return { app, E, open, run: (code) => vm.runInContext(code, context), quiet, layers: (d = active) => d.layers.map((l) => l.name) };
}

/** Com as ../src/main/photoshop/jobs.js uses it. @param how { installed, running, busy } */
class PretendCom {
  constructor(shop, how = {}) { Object.assign(this, { shop, installed: true, runs: true, started: 0, ...how }); }
  clsid() { return this.installed ? {} : null; }
  running() { return this.runs ? this.app() : null; }
  start() { this.started++; this.runs = true; return this.app(); }
  app() { return { get: (name, code) => { if (this.busy) throw new ComError('busy', 'it is busy'); if (name !== 'DoJavaScript') throw new Error(name); return this.shop.run(code); } }; }
  release() {}
}

module.exports = { photoshop, PretendCom };
