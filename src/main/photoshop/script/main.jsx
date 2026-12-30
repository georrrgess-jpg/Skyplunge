// What ../jobs.js asks for: some steps, a look at what is there, a file, or taking it back. Whatever happens, the user's own
// settings, dialogs and the picture they had in front are put back, and an answer in words that Bob can read comes out.
(function (B) {
  var BESIDE = { 'open': true, 'new': true }; // these can't be within one entry of a document's history
  var LAYERS = 80;

  function stopped(job) {
    try { return !!job.stop && B.file(job.stop).exists; } catch (e) { return false; }
  }
  function next() {
    var one = B.job.steps[B.at];
    if (stopped(B.job)) { B.out.stopped = true; return false; }
    if (!B.step[one.op]) B.fail('there is no step ' + one.op, 'unknown');
    B.step[one.op](one.args);
    B.at++;
    return true;
  }
  function broke(e) { B.out.failed = { at: B.at, why: B.why(e), code: (e && e.code) || 'failed' }; }
  /** The steps that one entry in the History panel stands for. It never throws, as Photoshop would then say something of its own. */
  B.chunk = function () {
    B.ran = true;
    try { while (B.at < B.until && next()) {} } catch (e) { broke(e); }
  };

  /** Runs the steps. Those on one document after one another are one entry in its history. */
  B.steps = function (job) {
    var before, after, names, seen, same = null;
    while (B.at < job.steps.length && !B.out.failed && !B.out.stopped) {
      if (BESIDE[job.steps[B.at].op]) {
        try { next(); } catch (e) { broke(e); }
        B.mine = B.picked = null;
        continue;
      }
      if (!B.doc) B.attach(job.doc);
      names = [];
      B.until = B.at;
      while (B.until < job.steps.length && !BESIDE[job.steps[B.until].op]) names.push(job.steps[B.until++].op);
      before = B.moment();
      seen = B.out.seen.length;
      B.ran = false;
      try {
        B.doc.suspendHistory('Bob: ' + names.join(', ').slice(0, 60), 'BobPs.chunk()');
      } catch (e2) {
        if (!B.ran) B.chunk(); // no history to be had: the work still can be done
      }
      after = B.moment();
      if (after.id !== before.id || after.name !== before.name || B.out.seen.length > seen) {
        B.out.undo.push({ doc: { id: B.doc.id, name: B.doc.name }, before: before, after: after, seen: B.out.seen.slice(seen) });
      }
    }
  };

  // --- reading ------------------------------------------------------------------------------------
  function state() {
    var all = B.layers(LAYERS + 1), list = [], i, l, it, b, t, active = 0;
    try { active = B.doc.activeLayer.id; } catch (e) {}
    for (i = 0; i < all.length && i < LAYERS; i++) {
      l = all[i].layer;
      it = { n: i + 1, depth: all[i].depth, name: l.name, kind: B.kind(l), visible: l.visible, opacity: Math.round(l.opacity), blend: String(l.blendMode).replace('BlendMode.', '') };
      if (l.id === active) it.active = true;
      if (it.kind !== 'GROUP') {
        try { if (l.isBackgroundLayer) it.background = true; if (l.grouped) it.clipped = true; } catch (e2) {}
      }
      try { b = B.box(l); it.box = [Math.round(b[0]), Math.round(b[1]), Math.round(b[2] - b[0]), Math.round(b[3] - b[1])]; } catch (e3) {}
      if (it.kind === 'TEXT') {
        try {
          t = l.textItem;
          it.text = t.contents.replace(/\r/g, ' / ').slice(0, 120);
          it.font = t.font;
          it.size = Math.round(t.size.as('pt') * B.doc.resolution / 72);
          it.color = '#' + t.color.rgb.hexValue;
        } catch (e4) {} // words of more than one kind have no one size
      }
      list.push(it);
    }
    B.out.layers = list;
    B.out.more = all.length > LAYERS;
    B.out.selection = B.chosen();
    B.out.saved = B.doc.saved;
    B.out.open = [];
    for (i = 0; i < app.documents.length && i < 12; i++) B.out.open.push(app.documents[i].name);
  }

  // --- files --------------------------------------------------------------------------------------
  function toRGB(doc) {
    if (doc.mode === DocumentMode.INDEXEDCOLOR || doc.mode === DocumentMode.CMYK || doc.mode === DocumentMode.LAB || doc.mode === DocumentMode.MULTICHANNEL || doc.mode === DocumentMode.DUOTONE) doc.changeMode(ChangeMode.RGB);
  }
  function write(doc, o) {
    var f = B.file(o.file), s, q = o.quality || 88;
    if (o.as === 'png') {
      s = new PNGSaveOptions();
      s.interlaced = false;
      s.compression = 6;
    } else if (o.as === 'jpg') {
      s = new JPEGSaveOptions();
      s.quality = Math.max(1, Math.min(12, Math.round(q * 12 / 100)));
      s.embedColorProfile = true;
      s.formatOptions = FormatOptions.OPTIMIZEDBASELINE;
      s.matte = MatteType.WHITE;
    } else if (o.as === 'tif') {
      s = new TiffSaveOptions();
      s.imageCompression = TIFFEncoding.TIFFLZW;
      s.layers = false;
      s.embedColorProfile = true;
    } else if (o.as === 'pdf') {
      s = new PDFSaveOptions();
      s.layers = false;
      s.preserveEditing = false;
      s.embedColorProfile = true;
      s.encoding = PDFEncoding.JPEG;
      s.jpegQuality = Math.max(8, Math.min(12, Math.round((o.quality || 100) * 12 / 100)));
    } else if (o.as === 'psd') {
      s = new PhotoshopSaveOptions();
      s.layers = true;
      s.embedColorProfile = true;
      s.alphaChannels = true;
    } else {
      B.needs(23, 'Saving as webp');
      B.act('save', { as: B.ob('WebPFormat', { compression: B.en('WebPCompression', 'compressionLossy'), quality: B.whole(q), includeXMPData: false, includeEXIFData: false, includePsExtras: false }), 'in': B.path(f), copy: true, lowerCase: true });
      if (!f.exists) B.fail('Photoshop did not write the file');
      return;
    }
    doc.saveAs(f, s, true, Extension.LOWERCASE);
    if (!f.exists) B.fail('Photoshop did not write the file');
  }
  /**
   * Writes a file from a copy of the document that is closed again. @param o { file, as, w, h, long, quality, print, dpi }:
   * w and h are filled and what is too much is cut off; print is CMYK
   */
  B.write = function (doc, o) {
    var copy, W, H, k;
    if (B.file(o.file).exists) B.fail('there is a file ' + o.file + ' already'); // ../index.js looks for a free name; this is for the moment since
    B.use(doc);
    copy = doc.duplicate('Bob export', false);
    try {
      B.use(copy);
      if (o.as === 'psd') { if (o.w || o['long']) B.note('the layers were scaled along'); }
      else if (o.as === 'png' || o.as === 'webp') {
        // As one layer, or a change of the colours would treat each of them by itself. What can be seen through stays so.
        try { if (copy.layers.length > 1) copy.mergeVisibleLayers(); } catch (e) {}
      } else copy.flatten();
      W = B.num(copy.width);
      H = B.num(copy.height);
      if (o.w && o.h) {
        k = Math.max(o.w / W, o.h / H);
        if (k > 1.25) B.note('it was enlarged to ' + Math.round(k * 100) + '% for that size, so it may look soft');
        if (Math.abs(k - 1) > 0.0005 || (o.dpi && Math.round(copy.resolution) !== o.dpi)) B.resample(copy, Math.max(o.w, Math.round(W * k)), Math.max(o.h, Math.round(H * k)), o.dpi);
        if (B.num(copy.width) !== o.w || B.num(copy.height) !== o.h) B.cut(copy, Math.round((B.num(copy.width) - o.w) / 2), Math.round((B.num(copy.height) - o.h) / 2), o.w, o.h);
      } else if (o['long']) {
        k = o['long'] / Math.max(W, H);
        if (o.shrink) k = Math.min(1, k);
        if (Math.abs(k - 1) > 0.0005) B.resample(copy, Math.max(1, Math.round(W * k)), Math.max(1, Math.round(H * k)), o.dpi);
      } else if (o.dpi && Math.round(copy.resolution) !== o.dpi) copy.resizeImage(undefined, undefined, o.dpi, ResampleMethod.NONE);
      if (o.print) { if (copy.mode !== DocumentMode.CMYK) copy.changeMode(ChangeMode.CMYK); }
      else if (o.as === 'jpg' || o.as === 'png' || o.as === 'webp') {
        toRGB(copy);
        if (copy.bitsPerChannel !== BitsPerChannelType.EIGHT) copy.bitsPerChannel = BitsPerChannelType.EIGHT;
        if (copy.mode === DocumentMode.RGB) try { copy.convertProfile('sRGB IEC61966-2.1', Intent.RELATIVECOLORIMETRIC, true, true); } catch (e2) { B.note('its colours could not be converted to sRGB'); }
      }
      write(copy, o);
      B.out.file = { path: B.file(o.file).fsName, w: Math.round(B.num(copy.width)), h: Math.round(B.num(copy.height)), dpi: Math.round(copy.resolution), mode: B.about(copy).mode };
    } finally {
      copy.close(SaveOptions.DONOTSAVECHANGES);
      B.use(doc);
    }
  };

  // --- taking it back -----------------------------------------------------------------------------
  function sameState(a, b) { return a.id && b.id ? a.id === b.id : a.name === b.name; }
  function back(job) {
    var u = job.undo, from = job.redo ? u.before : u.after, to = job.redo ? u.after : u.before, now = B.moment(), all, i, l, found = null;
    if (!sameState(now, from)) B.fail(B.quoted(B.doc.name) + ' has been changed since, so I left it as it is; Ctrl+Z in Photoshop goes back step by step', 'changed');
    all = B.states();
    for (i = 0; i < all.length; i++) {
      if (to.id && all[i].id) { if (all[i].id === to.id) found = all[i]; }
      // Without numbers there are only the names: then it is the one next to it that has the right one.
      else if (all[i].name === to.name && (job.redo ? i > 0 && all[i - 1].name === from.name && !found : i + 1 < all.length && all[i + 1].name === from.name)) found = all[i];
    }
    if (!found && !sameState(from, to)) B.fail('Photoshop does not remember that far back any more');
    if (found) B.doc.activeHistoryState = found.state;
    for (i = (u.seen || []).length - 1; i >= 0; i--) {
      l = B.layers();
      while (l.length) {
        found = l.pop().layer;
        if (found.id === u.seen[i].id) { found.visible = job.redo ? !u.seen[i].was : u.seen[i].was; break; }
      }
    }
  }
  /** Bob's last entry when nobody has written down which it was: only when it is the very last thing in the history. */
  function lastOfBob() {
    var all = B.states(), now = B.moment(), i;
    if (now.name.slice(0, 5) !== 'Bob: ') B.fail('the last thing done in ' + B.quoted(B.doc.name) + ' was not by me, so I left it');
    for (i = all.length - 1; i > 0; i--) if (sameState(all[i], now)) { B.doc.activeHistoryState = all[i - 1].state; return; }
    B.fail('Photoshop does not remember that far back any more');
  }

  // --- one job ------------------------------------------------------------------------------------
  function perform(job) {
    var doc;
    if (job['do'] === 'run') { B.steps(job); return; }
    if (job['do'] === 'one') { // one picture of a folder: opened, worked on, written into a new file, closed
      if (B.opened(job.file)) B.fail('it is open in Photoshop, so I left it');
      doc = app.open(B.file(job.file));
      B.use(doc);
      try {
        B.steps(job);
        if (!B.out.failed && !B.out.stopped) B.write(B.doc, job.write);
      } finally {
        doc.close(SaveOptions.DONOTSAVECHANGES);
        B.doc = null;
      }
      return;
    }
    B.attach(job.doc);
    if (job['do'] === 'state') state();
    else if (job['do'] === 'export') B.write(B.doc, job.write);
    else if (job['do'] === 'save') {
      if (!B.fileOf(B.doc)) B.fail(B.quoted(B.doc.name) + ' was never saved; export as=psd writes it into a file');
      B.doc.save();
    } else if (job['do'] === 'undo') { if (job.undo) back(job); else lastOfBob(); }
    else B.fail('there is no job ' + job['do'], 'unknown');
  }

  B.main = function (job) {
    var was = { dialogs: app.displayDialogs, ruler: app.preferences.rulerUnits, type: app.preferences.typeUnits, doc: null }, answer;
    B.job = job;
    B.at = 0;
    B.doc = B.mine = B.picked = B.allFonts = null;
    B.out = { notes: [], undo: [], seen: [], opened: false };
    try {
      if (app.documents.length) was.doc = app.activeDocument.id;
      app.displayDialogs = DialogModes.NO;
      app.preferences.rulerUnits = Units.PIXELS;
      app.preferences.typeUnits = TypeUnits.POINTS;
      perform(job);
      if (B.doc) B.out.doc = B.about(B.doc);
    } catch (e) {
      if (!B.out.failed) broke(e);
    } finally {
      B.out.done = B.at;
      B.out.version = app.version;
      try { app.preferences.rulerUnits = was.ruler; app.preferences.typeUnits = was.type; } catch (e2) {}
      try { app.displayDialogs = was.dialogs; } catch (e3) {}
      // Whoever works on another picture gets that one back. One that was to be opened is to be seen.
      try { if (was.doc && !B.out.opened && B.byId(was.doc) && app.activeDocument.id !== was.doc) app.activeDocument = B.byId(was.doc); } catch (e4) {}
    }
    answer = B.text(B.out);
    B.job = B.out = B.doc = B.mine = B.picked = B.allFonts = null;
    return answer;
  };
}(BobPs));
