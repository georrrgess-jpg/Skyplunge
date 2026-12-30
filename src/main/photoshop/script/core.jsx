// Runs inside Photoshop, in its own old JavaScript (ES3: no JSON, no let, no arrows, no Array.indexOf). ../script.js puts
// these files behind one another, and what is to be done comes in as data: nothing that a person or a model wrote ever
// becomes a part of this code. Nested a ? b : c needs its brackets here, as this engine reads it from the left.
//
// This file: words back and forth, descriptors for what the documented objects do not offer, documents, layers and history.
var BobPs = {};
(function (B) {
  // --- saying things ------------------------------------------------------------------------------
  function hex4(n) {
    var h = n.toString(16);
    while (h.length < 4) h = '0' + h;
    return h;
  }
  function quoted(v) {
    var out = '', i, c;
    for (i = 0; i < v.length; i++) {
      c = v.charCodeAt(i);
      if (c < 32 || c > 126 || c === 34 || c === 92) out += '\\u' + hex4(c);
      else out += v.charAt(i);
    }
    return '"' + out + '"';
  }
  /** As JSON, which this engine has not got. */
  B.text = function (v) {
    var parts = [], i, k;
    if (v === null || v === undefined) return 'null';
    if (typeof v === 'number') return isFinite(v) ? String(v) : 'null';
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (typeof v === 'string') return quoted(v);
    if (v instanceof Array) {
      for (i = 0; i < v.length; i++) parts.push(B.text(v[i]));
      return '[' + parts.join(',') + ']';
    }
    if (typeof v === 'object') {
      for (k in v) if (v.hasOwnProperty(k) && typeof v[k] !== 'function') parts.push(quoted(k) + ':' + B.text(v[k]));
      return '{' + parts.join(',') + '}';
    }
    return quoted(String(v));
  };

  /** Stops the step with words of our own; anything else that goes wrong comes in Photoshop's words. */
  B.fail = function (message, code) {
    var e = new Error(message);
    e.own = true;
    e.code = code || 'nothing';
    throw e;
  };
  B.why = function (e) {
    var m;
    if (e && e.own) return e.message;
    m = String((e && e.message) || e).replace(/\s+/g, ' ').replace(/^ | $/g, '');
    if (e && e.number === 8007) return 'it was cancelled in Photoshop';
    if (/not currently available/i.test(m)) return 'Photoshop can\'t do that here right now (' + m.slice(0, 160) + ')';
    return m.slice(0, 240);
  };
  B.holds = function (text, part) { return text.indexOf(part) >= 0; };
  B.note = function (text) { B.out.notes.push(text); };
  B.quoted = function (name) { return '\u201c' + name + '\u201d'; };
  B.major = function () { return parseInt(app.version, 10) || 0; };
  B.needs = function (version, what) {
    if (B.major() < version) B.fail(what + ' needs Photoshop ' + version + ' or newer; this is ' + app.version, 'unknown');
  };

  // --- descriptors --------------------------------------------------------------------------------
  // Written as plain objects: { radius: B.px(5), mode: B.en('blendMode', 'multiply') }. A name that begins with % is one of
  // the four-letter kind.
  function id(name) {
    return name.charAt(0) === '%' ? app.charIDToTypeID(name.slice(1)) : app.stringIDToTypeID(name);
  }
  function Tagged(kind, a, b) { this.kind = kind; this.a = a; this.b = b; }
  B.whole = function (n) { return new Tagged('whole', Math.round(n)); };
  B.px = function (n) { return new Tagged('unit', 'pixelsUnit', n); };
  B.pct = function (n) { return new Tagged('unit', 'percentUnit', n); };
  B.deg = function (n) { return new Tagged('unit', 'angleUnit', n); };
  B.en = function (type, value) { return new Tagged('en', type, value); };
  B.ob = function (cls, fields) { return new Tagged('ob', cls, fields); };
  B.kindOf = function (cls) { return new Tagged('cls', cls); };
  B.path = function (file) { return new Tagged('path', file); };
  B.raw = function (cls, descriptor) { return new Tagged('raw', cls, descriptor); };
  /** Each item: ['class', c], ['en', c, type, value], ['prop', name], ['id', c, n], ['index', c, n] */
  B.ref = function () {
    var items = [], i;
    for (i = 0; i < arguments.length; i++) items.push(arguments[i]);
    return new Tagged('ref', items);
  };
  function reference(items) {
    var r = new ActionReference(), i, it;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (it[0] === 'class') r.putClass(id(it[1]));
      else if (it[0] === 'en') r.putEnumerated(id(it[1]), id(it[2]), id(it[3]));
      else if (it[0] === 'prop') r.putProperty(id('property'), id(it[1]));
      else if (it[0] === 'selection') r.putProperty(id('channel'), id('selection'));
      else if (it[0] === 'id') r.putIdentifier(id(it[1]), it[2]);
      else r.putIndex(id(it[1]), it[2]);
    }
    return r;
  }
  function listOf(values) {
    var l = new ActionList(), i, v;
    for (i = 0; i < values.length; i++) {
      v = values[i];
      if (v instanceof Tagged && v.kind === 'whole') l.putInteger(v.a);
      else if (v instanceof Tagged && v.kind === 'ob') l.putObject(id(v.a), B.desc(v.b));
      else l.putDouble(v);
    }
    return l;
  }
  B.desc = function (fields) {
    var d = new ActionDescriptor(), name, v, k;
    for (name in fields) {
      if (!fields.hasOwnProperty(name)) continue;
      v = fields[name];
      k = id(name);
      if (typeof v === 'boolean') d.putBoolean(k, v);
      else if (typeof v === 'string') d.putString(k, v);
      else if (typeof v === 'number') d.putDouble(k, v);
      else if (v instanceof Array) d.putList(k, listOf(v));
      else if (v.kind === 'whole') d.putInteger(k, v.a);
      else if (v.kind === 'unit') d.putUnitDouble(k, id(v.a), v.b);
      else if (v.kind === 'en') d.putEnumerated(k, id(v.a), id(v.b));
      else if (v.kind === 'ob') d.putObject(k, id(v.a), B.desc(v.b));
      else if (v.kind === 'raw') d.putObject(k, id(v.a), v.b);
      else if (v.kind === 'cls') d.putClass(k, id(v.a));
      else if (v.kind === 'path') d.putPath(k, v.a);
      else if (v.kind === 'ref') d.putReference(k, reference(v.a));
    }
    return d;
  };
  B.id = id;
  B.act = function (event, fields) { return app.executeAction(id(event), B.desc(fields || {}), DialogModes.NO); };
  B.get = function () {
    var items = [], i;
    for (i = 0; i < arguments.length; i++) items.push(arguments[i]);
    return app.executeActionGet(reference(items));
  };
  B.rgb = function (hex) {
    return B.ob('RGBColor', { red: parseInt(hex.substr(1, 2), 16), grain: parseInt(hex.substr(3, 2), 16), blue: parseInt(hex.substr(5, 2), 16) });
  };
  B.solid = function (hex) {
    var c = new SolidColor();
    c.rgb.hexValue = hex.slice(1);
    return c;
  };

  // --- measures -----------------------------------------------------------------------------------
  B.num = function (u) { return u instanceof UnitValue ? u.as('px') : Number(u); };
  B.width = function () { return B.num(B.doc.width); };
  B.height = function () { return B.num(B.doc.height); };
  B.least = function () { return Math.min(B.width(), B.height()); };
  /** { px } or { part } of something, in pixels. */
  B.len = function (v, whole) { return Math.round(v.part === undefined ? v.px : v.part * whole); };
  B.box = function (layer) {
    var b;
    try { b = layer.boundsNoEffects; } catch (e) { b = null; }
    if (!b) b = layer.bounds;
    return [B.num(b[0]), B.num(b[1]), B.num(b[2]), B.num(b[3])];
  };
  /** Where something of this size goes: at a place with a margin, or with its left top corner at x and y. */
  B.spot = function (w, h, args, margin) {
    var at = args.at || 'center', W = B.width(), H = B.height(), x = (W - w) / 2, y = (H - h) / 2;
    if (B.holds(at, 'left')) x = margin;
    if (B.holds(at, 'right')) x = W - w - margin;
    if (B.holds(at, 'top')) y = margin;
    if (B.holds(at, 'bottom')) y = H - h - margin;
    if (args.x) x = B.len(args.x, W);
    if (args.y) y = B.len(args.y, H);
    return [Math.round(x), Math.round(y)];
  };
  B.anchor = function (at) {
    var names = { 'center': 'MIDDLECENTER', 'top': 'TOPCENTER', 'bottom': 'BOTTOMCENTER', 'left': 'MIDDLELEFT', 'right': 'MIDDLERIGHT', 'top-left': 'TOPLEFT', 'top-right': 'TOPRIGHT', 'bottom-left': 'BOTTOMLEFT', 'bottom-right': 'BOTTOMRIGHT' };
    return AnchorPosition[names[at || 'center']];
  };
  B.shift = function (layer, dx, dy) {
    if (Math.abs(dx) > 0.4 || Math.abs(dy) > 0.4) layer.translate(new UnitValue(dx, 'px'), new UnitValue(dy, 'px'));
  };

  // --- documents ----------------------------------------------------------------------------------
  /** A file, though its name may have a % in it, which would be read as the beginning of an escape. */
  B.file = function (path) { return new File(path.replace(/%/g, '%25')); };
  B.fileOf = function (doc) {
    try { return doc.fullName.fsName; } catch (e) { return ''; } // it was never saved
  };
  B.byId = function (n) {
    var i;
    for (i = 0; i < app.documents.length; i++) if (app.documents[i].id === n) return app.documents[i];
    return null;
  };
  B.opened = function (path) {
    var i, want = path.toLowerCase().replace(/\\/g, '/');
    for (i = 0; i < app.documents.length; i++) if (B.fileOf(app.documents[i]).toLowerCase().replace(/\\/g, '/') === want) return app.documents[i];
    return null;
  };
  B.use = function (doc) {
    if (!app.documents.length || app.activeDocument.id !== doc.id) app.activeDocument = doc;
    B.doc = doc;
    return doc;
  };
  /** The document that this is about: the one the job began with, or the one in front. */
  B.attach = function (wanted) {
    var doc;
    if (wanted && wanted.id) {
      doc = B.byId(wanted.id);
      if (!doc) B.fail(B.quoted(wanted.name || 'The picture') + ' is not open any more', 'gone');
    } else {
      if (!app.documents.length) B.fail('no picture is open in Photoshop; open one first', 'nothing');
      doc = app.activeDocument;
    }
    return B.use(doc);
  };
  B.about = function (doc) {
    return { id: doc.id, name: doc.name, full: B.fileOf(doc), w: Math.round(B.num(doc.width)), h: Math.round(B.num(doc.height)), dpi: Math.round(doc.resolution), mode: String(doc.mode).replace('DocumentMode.', '') };
  };

  // --- layers -------------------------------------------------------------------------------------
  B.isSet = function (layer) { return layer.typename === 'LayerSet'; };
  B.kind = function (layer) {
    if (B.isSet(layer)) return 'GROUP';
    try { return String(layer.kind).replace('LayerKind.', ''); } catch (e) { return 'ADJUSTMENT'; } // some of the newer kinds can't be told
  };
  /** Pixels, a smart object, words or a fill, and not one that only changes what is below it. */
  B.isThing = function (layer) { return /^(?:GROUP|NORMAL|SMARTOBJECT|TEXT|SOLIDFILL|GRADIENTFILL|PATTERNFILL|VIDEO|LAYER3D)$/.test(B.kind(layer)); };
  B.isPhoto = function (layer) { return /^(?:NORMAL|SMARTOBJECT|VIDEO)$/.test(B.kind(layer)); };
  /** All layers from the top down, as [{ layer, depth }]. */
  B.layers = function (most) {
    var all = [];
    function walk(parent, depth) {
      var i;
      for (i = 0; i < parent.layers.length; i++) {
        if (most && all.length >= most) return;
        all.push({ layer: parent.layers[i], depth: depth });
        if (B.isSet(parent.layers[i])) walk(parent.layers[i], depth + 1);
      }
    }
    walk(B.doc, 0);
    return all;
  };
  function plain(name) { return name.toLowerCase().replace(/\s+/g, ' ').replace(/^ | $/g, ''); }
  B.find = function (name) {
    var all = B.layers(), want = plain(name), same = [], part = [], names = [], i, n;
    for (i = 0; i < all.length; i++) {
      n = plain(all[i].layer.name);
      if (all[i].layer.name === name) return all[i].layer;
      if (n === want) same.push(all[i].layer);
      else if (want.length > 2 && B.holds(n, want)) part.push(all[i].layer);
      if (names.length < 12) names.push(all[i].layer.name);
    }
    if (same.length) return same[0];
    if (part.length === 1) return part[0];
    if (/^#?\d+$/.test(want) && all[Number(want.replace('#', '')) - 1]) return all[Number(want.replace('#', '')) - 1].layer;
    if (part.length) B.fail('several layers fit ' + B.quoted(name) + '; say the whole name or the number from photoshop state');
    return B.fail('there is no layer ' + B.quoted(name) + '; there is ' + names.join(', ') + (all.length > names.length ? ' and ' + (all.length - names.length) + ' more' : ''));
  };
  /** Makes a layer the active one. Photoshop shows a hidden one with that, so it is hidden again. */
  B.pick = function (layer) {
    var was = layer.visible;
    B.doc.activeLayer = layer;
    if (layer.visible !== was) layer.visible = was;
    return layer;
  };
  function alive(layer) {
    try { return !!layer && typeof layer.name === 'string'; } catch (e) { return false; }
  }
  /** The layer that a step is about: the one it names, the one that was picked or made last, or the active one. */
  B.target = function (args) {
    var l;
    if (args.layer) return B.pick(B.find(args.layer));
    if (alive(B.mine)) return B.pick(B.mine);
    l = B.doc.activeLayer;
    return B.isThing(l) ? B.pick(l) : B.photo({});
  };
  /** The same for what only works on pixels: never the words above them or a colour layer. */
  B.photo = function (args) {
    var all, i, l;
    if (args.layer) return B.pick(B.find(args.layer));
    if (alive(B.mine) && B.isPhoto(B.mine)) return B.pick(B.mine);
    l = B.doc.activeLayer;
    if (!B.isSet(l) && B.isPhoto(l)) return B.pick(l);
    all = B.layers();
    for (i = all.length - 1; i >= 0; i--) if (B.isPhoto(all[i].layer) && all[i].layer.visible) return B.pick(all[i].layer);
    return B.fail('there is no layer with a picture in it');
  };
  /** A background layer can't be moved, seen through or masked; so it becomes a layer like others. */
  B.loose = function (layer) {
    var name = layer.name;
    if (!B.isSet(layer) && layer.isBackgroundLayer) {
      layer.isBackgroundLayer = false;
      layer.name = name;
    }
    if (layer.allLocked) B.fail('the layer ' + B.quoted(name) + ' is locked');
    return layer;
  };
  B.clipped = function (layer) {
    try { return !B.isSet(layer) && !!layer.grouped; } catch (e) { return false; }
  };
  B.background = function () {
    var l = B.doc.layers[B.doc.layers.length - 1];
    return !B.isSet(l) && l.isBackgroundLayer ? l : null;
  };
  /** Moves a layer to stand in front of or behind another. A group only goes there beside a layer, not beside a group. */
  B.beside = function (layer, other, place) {
    var step;
    if (!B.isSet(layer)) { layer.move(other, place); return; }
    step = B.doc.artLayers.add();
    step.move(other, place);
    layer.move(step, ElementPlacement.PLACEBEFORE);
    step.remove();
  };
  B.blend = function (name) {
    var odd = { 'color': 'COLORBLEND' };
    return BlendMode[odd[name] || name.replace(/-/g, '').toUpperCase()];
  };
  B.dress = function (layer, args) {
    if (args.blend) layer.blendMode = B.blend(args.blend);
    if (args.opacity !== undefined) layer.opacity = args.opacity;
  };

  // --- what is selected ---------------------------------------------------------------------------
  B.chosen = function () {
    var b;
    try { b = B.doc.selection.bounds; } catch (e) { return null; }
    return b ? [B.num(b[0]), B.num(b[1]), B.num(b[2]), B.num(b[3])] : null;
  };
  B.rect = function (l, t, r, b) { B.doc.selection.select([[l, t], [r, t], [r, b], [l, b]]); };
  B.ellipse = function (l, t, r, b) {
    B.act('set', { 'null': B.ref(['selection']), to: B.ob('ellipse', { top: B.px(t), left: B.px(l), bottom: B.px(b), right: B.px(r) }), antiAlias: true });
  };

  // --- history ------------------------------------------------------------------------------------
  /** Which state of the History panel is the current one, by a number that stays its own. */
  B.moment = function () {
    var out = { id: 0, name: '' }, d;
    try { out.name = B.doc.activeHistoryState.name; } catch (e) {}
    try {
      d = B.get(['en', 'historyState', 'ordinal', 'targetEnum']);
      out.id = d.getInteger(id('ID'));
    } catch (e2) {}
    return out;
  };
  B.states = function () {
    var all = [], i, one;
    for (i = 0; i < B.doc.historyStates.length; i++) {
      one = { id: 0, name: B.doc.historyStates[i].name, state: B.doc.historyStates[i] };
      try { one.id = B.get(['index', 'historyState', i + 1]).getInteger(id('ID')); } catch (e) {}
      all.push(one);
    }
    return all;
  };
}(BobPs));
