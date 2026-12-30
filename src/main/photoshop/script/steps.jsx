// The steps of the photo language, see src/main/craft/picture/ops.js. Each gets its values checked and in plain form.
// Colour and light go into layers of their own, filters onto smart objects, and what is hidden is masked: so all of it can
// still be changed by hand later.
(function (B) {
  var S = B.step = {};
  var MOST = 30000; // pixels a side, which is what a .psd can hold

  function sized(w, h) {
    w = Math.max(1, Math.round(w));
    h = Math.max(1, Math.round(h));
    if (w > MOST || h > MOST) B.fail('that would be ' + w + ' x ' + h + ' pixels; ' + MOST + ' a side is the most');
    return [w, h];
  }

  // --- the canvas ---------------------------------------------------------------------------------
  S.open = function (a) {
    var there = B.opened(a.file), f;
    if (there) { B.use(there); B.note(B.quoted(there.name) + ' was open already'); return; }
    f = B.file(a.file);
    if (!f.exists) B.fail('there is no file ' + a.file);
    B.use(app.open(f));
    B.out.opened = true;
  };
  S['new'] = function (a) {
    var size = sized(a.size[0], a.size[1]), doc;
    doc = app.documents.add(new UnitValue(size[0], 'px'), new UnitValue(size[1], 'px'), a.dpi || 72, a.name || 'Bob', NewDocumentMode.RGB, DocumentFill.WHITE);
    B.use(doc);
    B.out.opened = true;
    if (a.color && a.color !== '#ffffff') {
      doc.selection.selectAll();
      doc.selection.fill(B.solid(a.color));
      doc.selection.deselect();
    }
  };
  S.place = function (a) {
    var f = B.file(a.file), W = B.width(), H = B.height(), l, b, w, h, to, k, box = null, spot, mask;
    if (!f.exists) B.fail('there is no file ' + a.file);
    if (B.chosen()) B.doc.selection.deselect(); // or it would be put into that, and only that part of it scaled
    B.act('placeEvent', { 'null': B.path(f), freeTransformCenterState: B.en('quadCenterState', 'QCSAverage'), offset: B.ob('offset', { horizontal: B.px(0), vertical: B.px(0) }) });
    l = B.doc.activeLayer;
    l.name = a.layer || decodeURI(f.name).replace(/\.\w+$/, '');
    b = B.box(l);
    w = b[2] - b[0];
    h = b[3] - b[1];
    if (a.width) to = B.len(a.width, W);
    if (a.width && a.height) {
      box = [to, B.len(a.height, H)];
      k = a.fit === 'cover' ? Math.max(box[0] / w, box[1] / h) : Math.min(box[0] / w, box[1] / h);
    } else if (a.width) k = to / w;
    else if (a.height) k = B.len(a.height, H) / h;
    else if (a.fit === 'cover') k = Math.max(W / w, H / h);
    else if (a.fit || w > W || h > H) k = Math.min(W / w, H / h);
    else k = 1;
    if (Math.abs(k - 1) > 0.0005) l.resize(k * 100, k * 100, AnchorPosition.TOPLEFT);
    b = B.box(l);
    w = b[2] - b[0];
    h = b[3] - b[1];
    spot = B.spot(box ? box[0] : w, box ? box[1] : h, a, 0);
    B.shift(l, spot[0] + (box ? (box[0] - w) / 2 : 0) - b[0], spot[1] + (box ? (box[1] - h) / 2 : 0) - b[1]);
    if (box && a.fit === 'cover' && (w - box[0] > 1 || h - box[1] > 1)) {
      B.rect(spot[0], spot[1], spot[0] + box[0], spot[1] + box[1]);
      mask = true;
    }
    if (mask) B.mask('revealSelection');
    B.toTop(l);
    B.mine = l;
  };
  S.resize = function (a) {
    var W = B.width(), H = B.height(), w, h, k, size;
    if (a.percent) { w = W * a.percent / 100; h = H * a.percent / 100; }
    else if (a['long']) { k = a['long'] / Math.max(W, H); w = W * k; h = H * k; }
    else if (a.width && a.height) { w = B.len(a.width, W); h = B.len(a.height, H); }
    else if (a.width) { w = B.len(a.width, W); h = H * w / W; }
    else if (a.height) { h = B.len(a.height, H); w = W * h / H; }
    else if (a.dpi) { B.doc.resizeImage(undefined, undefined, a.dpi, ResampleMethod.NONE); return; }
    else B.fail('resize needs width=, height=, long=, percent= or dpi=');
    size = sized(w, h);
    if (a.width && a.height && Math.abs(size[0] / size[1] - W / H) > 0.02 * W / H) B.note('the picture is stretched to that size; crop ratio= first keeps its shape');
    B.resample(B.doc, size[0], size[1], a.dpi);
    if (size[0] > W * 1.5) B.note('it was enlarged a lot, so it may look soft');
  };
  B.resample = function (doc, w, h, dpi) {
    try {
      doc.resizeImage(new UnitValue(w, 'px'), new UnitValue(h, 'px'), dpi, ResampleMethod.AUTOMATIC);
    } catch (e) {
      doc.resizeImage(new UnitValue(w, 'px'), new UnitValue(h, 'px'), dpi, ResampleMethod.BICUBIC);
    }
  };
  B.cut = function (doc, l, t, w, h) {
    doc.crop([new UnitValue(l, 'px'), new UnitValue(t, 'px'), new UnitValue(l + w, 'px'), new UnitValue(t + h, 'px')]);
  };
  S.crop = function (a) {
    var W = B.width(), H = B.height(), w, h, r, spot;
    if (a.trim) {
      if (B.background()) B.doc.trim(TrimType.TOPLEFT);
      else B.doc.trim(TrimType.TRANSPARENT);
      if (!a.ratio && !a.width && !a.height) return;
      W = B.width();
      H = B.height();
    }
    if (a.width) w = B.len(a.width, W);
    if (a.height) h = B.len(a.height, H);
    if (a.ratio) {
      r = a.ratio[0] / a.ratio[1];
      if (w) h = w / r;
      else if (h) w = h * r;
      else if (W / H > r) { h = H; w = H * r; }
      else { w = W; h = W / r; }
    }
    if (!w && !h) {
      if (!a.x && !a.y) B.fail('crop needs ratio=, width= and height=, or trim=yes');
      w = W - (a.x ? B.len(a.x, W) : 0);
      h = H - (a.y ? B.len(a.y, H) : 0);
    }
    w = Math.round(w || W);
    h = Math.round(h || H);
    if (w > W + 1 || h > H + 1) B.fail('that is larger than the picture, which is ' + W + ' x ' + H + '; canvas adds room round it');
    w = Math.min(w, W);
    h = Math.min(h, H);
    spot = B.spot(w, h, a, 0);
    if (spot[0] < 0 || spot[1] < 0 || spot[0] + w > W + 1 || spot[1] + h > H + 1) B.fail('that box reaches out of the picture, which is ' + W + ' x ' + H);
    B.cut(B.doc, spot[0], spot[1], w, h);
  };
  S.canvas = function (a) {
    var size = sized(B.len(a.width, B.width()), B.len(a.height, B.height())), bg = B.background(), was, fill;
    if (bg && a.color) { was = app.backgroundColor; app.backgroundColor = B.solid(a.color); }
    try {
      B.doc.resizeCanvas(new UnitValue(size[0], 'px'), new UnitValue(size[1], 'px'), B.anchor(a.at));
    } finally {
      if (was) app.backgroundColor = was;
    }
    if (a.color && !bg) {
      if (B.chosen()) B.doc.selection.deselect();
      fill = B.fill('solidColorLayer', { color: B.rgb(a.color) });
      fill.name = 'Background colour';
      fill.move(B.doc.layers[B.doc.layers.length - 1], ElementPlacement.PLACEAFTER);
    }
  };
  S.straighten = function (a) {
    var W = B.width(), H = B.height(), r = Math.abs(a.angle) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), k, w, h;
    if (!a.angle) return;
    B.doc.rotateCanvas(a.angle);
    if (a.crop === false) return;
    k = Math.min(W / (W * c + H * s), H / (W * s + H * c)); // the largest picture of the old shape without an empty corner
    w = Math.floor(W * k);
    h = Math.floor(H * k);
    B.cut(B.doc, Math.round((B.width() - w) / 2), Math.round((B.height() - h) / 2), w, h);
  };
  S.rotate = function (a) { B.doc.rotateCanvas(Number(a.angle)); };
  S.flip = function (a) {
    var l;
    if (!a.layer) { B.doc.flipCanvas(a.way === 'horizontal' ? Direction.HORIZONTAL : Direction.VERTICAL); return; }
    l = B.loose(B.target(a));
    l.resize(a.way === 'horizontal' ? -100 : 100, a.way === 'horizontal' ? 100 : -100, AnchorPosition.MIDDLECENTER);
  };

  // --- layers -------------------------------------------------------------------------------------
  B.toTop = function (layer) {
    if (B.doc.layers[0].id !== layer.id) B.beside(layer, B.doc.layers[0], ElementPlacement.PLACEBEFORE);
  };
  S.layer = function (a) {
    var l = B.doc.artLayers.add(), some = B.chosen();
    l.name = a.name;
    if (a.color) {
      B.pick(l);
      if (!some) B.doc.selection.selectAll();
      B.doc.selection.fill(B.solid(a.color));
      B.doc.selection.deselect();
    }
    B.toTop(l);
    B.dress(l, a);
    B.mine = l;
  };
  S.pick = function (a) { B.mine = B.picked = B.pick(B.find(a.layer)); };
  S.rename = function (a) {
    var l = B.target(a);
    if (!B.isSet(l) && l.isBackgroundLayer) l.isBackgroundLayer = false;
    l.name = a.to;
  };
  /** Layers that are clipped to one go where that goes, or they would hang on to whatever lies below them then. */
  S.order = function (a) {
    var l = B.loose(B.target(a)), all = l.parent.layers, at = -1, top, last = all.length - 1, i, to, chain = [], before = a.to === 'top' || a.to === 'up';
    for (i = 0; i < all.length; i++) if (all[i].id === l.id) at = i;
    top = at;
    while (!B.clipped(l) && top > 0 && B.clipped(all[top - 1])) chain.push(all[--top]);
    if (!B.isSet(all[last]) && all[last].isBackgroundLayer) last--;
    if (before) {
      to = a.to === 'top' ? 0 : top - 1;
      while (a.to === 'up' && to > 0 && B.clipped(all[to - 1]) && !B.clipped(l)) to--; // over the next one, with all that is clipped to it
    } else {
      to = a.to === 'bottom' ? last : at + 1;
      while (to < last && B.clipped(all[to]) && !B.clipped(l)) to++;
    }
    if (before ? top === 0 : at >= last) { B.note('it is at the ' + (before ? 'top' : 'bottom') + ' already'); return; }
    B.beside(l, all[to], before ? ElementPlacement.PLACEBEFORE : ElementPlacement.PLACEAFTER);
    for (i = 0; i < chain.length; i++) {
      chain[i].move(i ? chain[i - 1] : l, ElementPlacement.PLACEBEFORE);
      if (!chain[i].grouped) chain[i].grouped = true;
    }
  };
  S.move = function (a) {
    var l = B.loose(B.target(a)), b = B.box(l), to;
    if (a.by === 'yes') { B.shift(l, a.x ? B.len(a.x, B.width()) : 0, a.y ? B.len(a.y, B.height()) : 0); return; }
    if (!a.at && !a.x && !a.y) B.fail('move needs at=, or x= and y=');
    to = B.spot(b[2] - b[0], b[3] - b[1], a, a.margin ? B.len(a.margin, B.least()) : 0);
    B.shift(l, a.at || a.x ? to[0] - b[0] : 0, a.at || a.y ? to[1] - b[1] : 0);
  };
  S.scale = function (a) {
    var l = B.loose(B.target(a)), b = B.box(l), kx = 1, ky = 1;
    if (a.percent) kx = ky = a.percent / 100;
    else if (a.width && a.height) { kx = B.len(a.width, B.width()) / (b[2] - b[0]); ky = B.len(a.height, B.height()) / (b[3] - b[1]); }
    else if (a.width) kx = ky = B.len(a.width, B.width()) / (b[2] - b[0]);
    else if (a.height) kx = ky = B.len(a.height, B.height()) / (b[3] - b[1]);
    else if (!a.angle) B.fail('scale needs percent=, width=, height= or angle=');
    if (!isFinite(kx) || !isFinite(ky)) B.fail('the layer ' + B.quoted(l.name) + ' is empty');
    if (kx !== 1 || ky !== 1) l.resize(kx * 100, ky * 100, AnchorPosition.MIDDLECENTER);
    if (a.angle) l.rotate(a.angle, AnchorPosition.MIDDLECENTER);
  };
  S.show = function (a) {
    var l = a.layer ? B.find(a.layer) : (B.mine || B.doc.activeLayer);
    if (l.visible === a.on) return;
    l.visible = a.on;
    B.out.seen.push({ id: l.id, was: !a.on }); // the history leaves this out unless the user has set it otherwise
  };
  S.look = function (a) {
    var l = B.loose(B.target(a));
    B.dress(l, a);
    if (a.fill !== undefined) l.fillOpacity = a.fill;
  };
  S.copy = function (a) {
    var l = B.target(a).duplicate();
    if (a.to) l.name = a.to;
    B.mine = l;
  };
  S.group = function (a) {
    var names = a.layers.split('|'), wanted = {}, all, i, set, take = [], base, l;
    for (i = 0; i < names.length; i++) {
      l = B.loose(B.find(names[i].replace(/^\s+|\s+$/g, '')));
      wanted['n' + l.id] = true;
    }
    all = B.layers();
    for (i = 0; i < all.length; i++) {
      for (base = i; base < all.length - 1 && B.clipped(all[base].layer); base++) {}
      if (wanted['n' + all[i].layer.id] || (base > i && wanted['n' + all[base].layer.id])) take.push({ layer: all[i].layer, clipped: base > i });
    }
    set = B.doc.layerSets.add();
    set.name = a.name;
    // In the order in which they stand, whatever the order they were named in; the group takes the place of the first.
    B.beside(set, take[0].layer, ElementPlacement.PLACEBEFORE);
    for (i = 0; i < take.length; i++) {
      if (B.isSet(take[i].layer)) B.into(take[i].layer, set);
      else take[i].layer.move(set, ElementPlacement.PLACEATEND);
    }
    for (i = take.length - 1; i >= 0; i--) if (take[i].clipped && !take[i].layer.grouped) take[i].layer.grouped = true;
    B.mine = set;
  };
  B.into = function (inner, set) {
    var step = B.doc.artLayers.add();
    step.move(set, ElementPlacement.PLACEATEND);
    inner.move(step, ElementPlacement.PLACEBEFORE);
    step.remove();
  };
  S.merge = function (a) {
    if (a.what === 'all') B.doc.flatten();
    else if (a.what === 'down') B.mine = B.target(a).merge();
    else B.doc.mergeVisibleLayers();
    if (a.what !== 'down') B.mine = B.picked = null;
  };
  S['delete'] = function (a) {
    var l = B.find(a.layer);
    if (B.doc.layers.length === 1 && l.parent.typename === 'Document') B.fail(B.quoted(l.name) + ' is the only layer, and a picture needs one');
    l.remove();
    B.mine = B.picked = null;
  };

  // --- words --------------------------------------------------------------------------------------
  function bare(name) { return String(name).toLowerCase().replace(/[\s_\-]+/g, ''); }
  function fonts() {
    var i, f;
    if (B.allFonts) return B.allFonts;
    B.allFonts = [];
    for (i = 0; i < app.fonts.length; i++) {
      f = app.fonts[i];
      B.allFonts.push({ ps: f.postScriptName, family: f.family, style: f.style, full: f.name });
    }
    return B.allFonts;
  }
  /** How much of two names is alike, by pairs of letters. */
  function alike(x, y) {
    var pairs = {}, n = 0, i, p;
    for (i = 0; i < x.length - 1; i++) pairs[' ' + x.substr(i, 2)] = true;
    for (i = 0; i < y.length - 1; i++) { p = ' ' + y.substr(i, 2); if (pairs[p] === true) { n++; pairs[p] = false; } }
    return 2 * n / Math.max(1, x.length + y.length - 2);
  }
  B.font = function (name) {
    var all = fonts(), want = bare(name), best = null, rank = 99, i, f, r, near = [], seen = {}, names = [];
    for (i = 0; i < all.length; i++) {
      f = all[i];
      r = 99;
      if (bare(f.ps) === want || bare(f.full) === want || bare(f.family + f.style) === want) r = 0;
      else if (bare(f.family) === want) r = /^(?:regular|roman|book|normal|)$/i.test(f.style) ? 1 : (/^medium$/i.test(f.style) ? 2 : 3);
      if (r < rank) { rank = r; best = f; }
      if (!rank) break;
    }
    if (best) return best.ps;
    for (i = 0; i < all.length; i++) {
      if (seen[' ' + all[i].family]) continue;
      seen[' ' + all[i].family] = true;
      near.push({ n: alike(want, bare(all[i].family)), name: all[i].family });
    }
    near.sort(function (p, q) { return q.n - p.n; });
    for (i = 0; i < near.length && i < 5; i++) names.push(near[i].name);
    return B.fail('there is no font ' + B.quoted(name) + ' on this PC' + (names.length ? '; the nearest are ' + names.join(', ') : ''));
  };
  /** A font nobody has said anything about: a plain one that is there, rather than whatever was used last. */
  function usual() {
    var all = fonts(), names = ['segoeui', 'arialmt', 'arial', 'myriadpro-regular'], i, j;
    for (i = 0; i < names.length; i++) for (j = 0; j < all.length; j++) if (all[j].ps.toLowerCase() === names[i]) return all[j].ps;
    return '';
  }
  function letters(t, a, ps) {
    if (ps) {
      t.font = ps;
      if (t.font !== ps) B.fail('Photoshop did not take the font ' + B.quoted(a.font || ps));
    }
    if (a.size) t.size = new UnitValue(a.size, 'pt');
    if (a.color) t.color = B.solid(a.color);
    if (a.spacing !== undefined) t.tracking = Math.round(a.spacing);
    if (a.leading) { t.useAutoLeading = false; t.leading = new UnitValue(a.leading, 'pt'); }
    if (a.align) t.justification = Justification[a.align.toUpperCase()];
  }
  /** At 72 dpi a point is a pixel, for all that a text knows of; the pixels of the picture stay as they are. */
  function atScreen(work) {
    var dpi = B.doc.resolution;
    if (dpi === 72) return work();
    B.doc.resizeImage(undefined, undefined, 72, ResampleMethod.NONE);
    try { return work(); } finally { B.doc.resizeImage(undefined, undefined, dpi, ResampleMethod.NONE); }
  }
  /** The largest size at which the words stay within the box, no word broken in two. */
  function fitted(l, t, words, w, h) {
    var parts = words.split(/[\s\r]+/), longest = 0, i, b, low = 1, high = 5000, mid, n;
    t.kind = TextType.POINTTEXT;
    t.size = new UnitValue(100, 'pt');
    for (i = 0; i < parts.length; i++) {
      if (!parts[i] || (parts.length > 12 && parts[i].length < 6)) continue;
      t.contents = parts[i];
      b = B.box(l);
      longest = Math.max(longest, b[2] - b[0]);
    }
    if (longest) high = Math.min(high, 100 * w / longest);
    t.contents = words;
    t.kind = TextType.PARAGRAPHTEXT;
    t.width = new UnitValue(w, 'px');
    t.height = new UnitValue(Math.min(MOST, h * 8), 'px'); // what does not fit in its box is not drawn and could not be measured
    for (n = 0; n < 14 && high - low > 0.5; n++) {
      mid = (low + high) / 2;
      t.size = new UnitValue(mid, 'pt');
      b = B.box(l);
      if (b[3] - b[1] <= h && b[2] - b[0] <= w + 1) low = mid;
      else high = mid;
    }
    low = Math.floor(low);
    t.size = new UnitValue(Math.max(1, low), 'pt');
    return low;
  }
  S.text = function (a) {
    var words = a.text.replace(/\r?\n/g, '\r'), ps = a.font ? B.font(a.font) : '', l = null, edit = a.edit;
    if (edit) {
      l = a.layer ? B.find(a.layer) : (B.mine || B.doc.activeLayer);
      if (B.kind(l) !== 'TEXT') B.fail('the layer ' + B.quoted(l.name) + ' has no words in it; name one that has');
      B.pick(l);
    }
    atScreen(function () {
      var t, b, w, h, spot, W = B.width(), H = B.height(), margin = a.margin ? B.len(a.margin, B.least()) : Math.round(B.least() * 0.05);
      if (edit) {
        t = l.textItem;
        t.contents = words;
        letters(t, a, ps);
        if (a.at || a.x || a.y) {
          b = B.box(l);
          spot = B.spot(b[2] - b[0], b[3] - b[1], a, margin);
          B.shift(l, a.at || a.x ? spot[0] - b[0] : 0, a.at || a.y ? spot[1] - b[1] : 0);
        }
      } else {
        l = B.doc.artLayers.add();
        try {
          l.kind = LayerKind.TEXT;
          t = l.textItem;
          t.contents = words;
          letters(t, { font: a.font, size: a.size || Math.max(8, Math.round(H / 14)), color: a.color || '#000000', spacing: a.spacing || 0, leading: a.leading, align: a.align || (/left|right/.exec(a.at || '') || ['center'])[0] }, ps || usual());
          w = a.width ? B.len(a.width, W) : 0;
          h = a.height ? B.len(a.height, H) : 0;
          if (w) {
            if (a.fit && h) fitted(l, t, words, w, h);
            else if (a.fit) fitted(l, t, words, w, H);
            else {
              t.kind = TextType.PARAGRAPHTEXT;
              t.width = new UnitValue(w, 'px');
              t.height = new UnitValue(Math.min(MOST, (h || H) * 8), 'px');
            }
            b = B.box(l);
            if (h && b[3] - b[1] > h) B.note('the words are ' + Math.round(b[3] - b[1] - h) + ' pixels taller than their box; fit=yes makes them fit');
            t.height = new UnitValue(Math.ceil(Math.max(h, (b[3] - b[1]) * 1.3)), 'px');
          }
          B.settle(l, a, w, h, margin);
          l.name = a.layer || a.text.replace(/\s+/g, ' ').slice(0, 40);
          B.toTop(l);
        } catch (e) {
          try { l.remove(); } catch (gone) {}
          throw e;
        }
      }
      b = B.box(l);
      if (b[2] - b[0] < 1) B.note('the words don\'t show; they may have no room');
      else if (b[0] < -1 || b[1] < -1 || b[2] > W + 1 || b[3] > H + 1) B.note('the words reach out of the picture: they are ' + Math.round(b[2] - b[0]) + ' x ' + Math.round(b[3] - b[1]) + ' at ' + Math.round(b[0]) + ',' + Math.round(b[1]));
    });
    B.mine = l;
  };
  /** Puts what is seen of the words where it is wanted, within their box when they have one. */
  B.settle = function (l, a, w, h, margin) {
    var b = B.box(l), iw = b[2] - b[0], ih = b[3] - b[1], spot = B.spot(w || iw, h || ih, a, margin), side = a.align || (/left|right/.exec(a.at || '') || ['center'])[0], x = spot[0], y = spot[1];
    if (w) x += side === 'left' ? 0 : (side === 'right' ? w - iw : (w - iw) / 2);
    if (h) y += B.holds(a.at || '', 'top') ? 0 : (B.holds(a.at || '', 'bottom') ? h - ih : (h - ih) / 2);
    B.shift(l, x - b[0], y - b[1]);
  };

  // --- choosing and masks -------------------------------------------------------------------------
  B.subject = function () {
    B.needs(19, 'Finding the main thing');
    try {
      B.act('autoCutout', { sampleAllLayers: false });
    } catch (e) {
      B.fail('Photoshop did not find a main thing in this layer (' + B.why(e) + ')');
    }
    if (!B.chosen()) B.fail('Photoshop did not find a main thing in this layer');
  };
  S.subject = function (a) { B.photo(a); B.subject(); };
  B.byColour = function (hex, tolerance) {
    var lab = B.solid(hex).lab, one;
    function near() { return B.ob('labColor', { luminance: lab.l, a: lab.a, b: lab.b }); }
    one = tolerance === undefined ? 40 : Math.round(tolerance);
    B.act('colorRange', { fuzziness: B.whole(one), minimum: near(), maximum: near(), colorModel: B.whole(0) });
    if (!B.chosen()) B.fail('nothing in it has the colour ' + hex + '; a larger tolerance= finds more');
  };
  S.select = function (a) {
    var W = B.width(), H = B.height(), sel = B.doc.selection, what = a.what, l, t, w, h;
    if (!what && (a.width || a.height)) what = 'box';
    if (!what && a.color) what = 'color';
    if (what === 'none') { if (B.chosen()) sel.deselect(); return; }
    if (what === 'all') sel.selectAll();
    else if (what === 'inverse') { if (!B.chosen()) B.fail('nothing is selected that could be turned round'); sel.invert(); }
    else if (what === 'layer') { B.target({}); B.act('set', { 'null': B.ref(['selection']), to: B.ref(['en', 'channel', 'channel', 'transparencyEnum']) }); }
    else if (what === 'box' || what === 'ellipse') {
      if (!a.width || !a.height) B.fail('select ' + what + ' needs width= and height=');
      w = B.len(a.width, W);
      h = B.len(a.height, H);
      l = a.x ? B.len(a.x, W) : Math.round((W - w) / 2);
      t = a.y ? B.len(a.y, H) : Math.round((H - h) / 2);
      if (what === 'box') B.rect(l, t, l + w, t + h);
      else B.ellipse(l, t, l + w, t + h);
    } else if (what === 'color') {
      if (!a.color) B.fail('select color needs color=#rrggbb');
      if (B.chosen()) sel.deselect();
      B.photo({});
      B.byColour(a.color, a.tolerance);
    } else if (what === 'sky') {
      B.needs(22, 'Finding the sky');
      B.photo({});
      B.act('selectSky', { sampleAllLayers: false });
    } else if (!a.feather && !a.grow) B.fail('select needs what=, or feather= or grow= for what is selected now');
    if (!B.chosen()) B.fail('nothing is selected');
    if (a.grow > 0) sel.expand(new UnitValue(a.grow, 'px'));
    if (a.grow < 0) sel.contract(new UnitValue(-a.grow, 'px'));
    if (a.feather) sel.feather(new UnitValue(a.feather, 'px'));
  };
  B.masked = function () {
    try { return B.get(['en', 'layer', 'ordinal', 'targetEnum']).getBoolean(B.id('hasUserMask')); } catch (e) { return false; }
  };
  B.mask = function (how) {
    B.act('make', { 'new': B.kindOf('channel'), at: B.ref(['en', 'channel', 'channel', 'mask']), using: B.en('userMaskEnabled', how) });
  };
  S.mask = function (a) {
    var l = B.loose(a.from === 'subject' ? B.photo(a) : B.target(a)), from = a.from, base;
    if (a.clip) { base = l; if (!base.grouped) base.grouped = true; }
    if (!from) { if (a.clip && !B.chosen()) return; from = 'selection'; }
    if (from === 'none') {
      if (!B.masked()) B.fail(B.quoted(l.name) + ' has no mask');
      B.act('delete', { 'null': B.ref(['en', 'channel', 'channel', 'mask']), apply: false });
      return;
    }
    if (B.masked()) B.fail(B.quoted(l.name) + ' has a mask already; mask from=none takes it away first');
    if (from === 'all') { B.mask('revealAll'); return; }
    if (from === 'subject') B.subject();
    if (!B.chosen()) B.fail('nothing is selected; use subject or select first');
    if (a.feather) B.doc.selection.feather(new UnitValue(a.feather, 'px'));
    if (a.invert) B.doc.selection.invert();
    B.mask('revealSelection');
  };
  S.cutout = function (a) {
    var l = B.loose(B.photo(a)), first = '';
    if (B.masked()) B.fail(B.quoted(l.name) + ' has a mask already; mask from=none takes it away first');
    if (B.chosen()) B.doc.selection.deselect();
    if (a.color) {
      B.byColour(a.color, a.tolerance);
      B.doc.selection.invert();
    } else {
      if (B.major() >= 21 && !a.feather) {
        try { B.act('removeBackground'); } catch (e) { first = B.why(e); }
        if (B.masked()) return;
      }
      B.pick(l);
      try { B.subject(); } catch (e2) {
        B.fail(B.why(e2) + (first ? '; its own Remove Background did not work either' : '') + '. With a plain background, cutout color=#rrggbb takes that colour away');
      }
    }
    if (a.feather) B.doc.selection.feather(new UnitValue(a.feather, 'px'));
    B.mask('revealSelection');
  };

  // --- Photoshop only -----------------------------------------------------------------------------
  B.smart = function (layer) {
    var name = layer.name, l, was = layer.id, mine = !!B.mine && B.mine.id === was, picked = !!B.picked && B.picked.id === was;
    if (B.kind(layer) === 'SMARTOBJECT') return layer;
    B.pick(layer);
    B.act('newPlacedLayer');
    l = B.doc.activeLayer;
    l.name = name;
    if (mine) B.mine = l;
    if (picked) B.picked = l;
    return l;
  };
  S.smart = function (a) {
    var l = B.target(a);
    if (B.kind(l) === 'SMARTOBJECT') { B.note('it is a smart object already'); return; }
    B.mine = B.smart(l);
  };
  S.replace = function (a) {
    var f = B.file(a.file), l = B.find(a.layer), name = l.name, was, b, k;
    if (B.kind(l) !== 'SMARTOBJECT') B.fail(B.quoted(name) + ' is no smart object, so its contents can\'t be replaced; smart layer=' + B.quoted(name) + ' makes it one');
    if (!f.exists) B.fail('there is no file ' + a.file);
    B.pick(l);
    was = B.box(l);
    B.act('placedLayerReplaceContents', { 'null': B.path(f) });
    l = B.doc.activeLayer;
    l.name = name; // Photoshop calls it after the file
    b = B.box(l);
    k = Math.max((was[2] - was[0]) / (b[2] - b[0]), (was[3] - was[1]) / (b[3] - b[1]));
    if (isFinite(k) && Math.abs(k - 1) > 0.01) {
      l.resize(k * 100, k * 100, AnchorPosition.MIDDLECENTER);
      b = B.box(l);
      B.note('the new picture has another size, so it was scaled to fill the old place');
    }
    B.shift(l, (was[0] + was[2] - b[0] - b[2]) / 2, (was[1] + was[3] - b[1] - b[3]) / 2);
    B.mine = l;
  };
  S.artboard = function (a) {
    var size = sized(a.size[0], a.size[1]), x = a.x, y = a.y || 0, all = B.doc.layers, i, b, right = -1e9;
    B.needs(16, 'An artboard');
    if (x === undefined) {
      for (i = 0; i < all.length; i++) if (B.isSet(all[i])) { b = B.box(all[i]); right = Math.max(right, b[2]); }
      x = right > -1e9 ? right + 100 : 0;
    }
    B.act('make', { 'null': B.ref(['class', 'artboardSection']), using: B.ob('artboardSection', { name: a.name }), artboardRect: B.ob('classFloatRect', { top: y, left: x, bottom: y + size[1], right: x + size[0] }) });
    B.mine = B.doc.activeLayer;
    if (a.color) {
      try {
        B.act('editArtboardEvent', { 'null': B.ref(['en', 'layer', 'ordinal', 'targetEnum']), artboard: B.ob('artboard', { artboardBackgroundType: B.whole(4), color: B.rgb(a.color) }), changeBackground: B.whole(1) });
      } catch (e) { B.note('the colour of the artboard could not be set'); }
    }
  };
  S.action = function (a) {
    try {
      app.doAction(a.name, a.set);
    } catch (e) {
      B.fail('the action ' + B.quoted(a.name) + ' from ' + B.quoted(a.set) + ' did not run (' + B.why(e) + '); both names have to be just as in the Actions panel');
    }
    B.mine = B.picked = null;
  };
  /**
   * The keys as a recorded Generative Fill has them. Adobe does not document them, and they have changed: up to 25 the kind
   * of work was a word, later it is one of a list.
   */
  function generative(workflow, prompt) {
    var own = { gi_PROMPT: prompt, gi_MODE: workflow === 'in_painting' ? 'ginp' : 'tinp', gi_SEED: B.whole(-1), gi_NUM_STEPS: B.whole(-1), gi_GUIDANCE: B.whole(6), gi_SIMILARITY: B.whole(0), gi_CROP: false, gi_DILATE: false, gi_CONTENT_PRESERVE: B.whole(0), gi_ENABLE_PROMPT_FILTER: true, dualCrop: true, gi_ADVANCED: '{"enable_mts":true}' };
    var d = { 'null': B.ref(['en', 'document', 'ordinal', 'targetEnum']), documentID: B.whole(B.doc.id), prompt: prompt, serviceID: 'clio' };
    if (B.major() >= 26) { d.workflowType = B.en('genWorkflow', workflow); own.gentech_workflow_name = workflow; }
    else { d.workflow = workflow; own.gi_MODE = 'tinp'; }
    d.serviceOptionsList = B.ob('null', { clio: B.ob('clio', own) });
    try {
      B.act('syntheticFill', d);
    } catch (e) {
      B.fail('Photoshop did not generate anything (' + B.why(e) + '); it has to be signed in and online, with credits left');
    }
  }
  S.generate = function (a) {
    B.needs(25, 'Generative Fill');
    if (!B.chosen()) B.fail('generate fills what is selected, so select something first');
    generative('in_painting', a.prompt || '');
    B.mine = B.doc.activeLayer;
  };
  S.expand = function (a) {
    var W = B.width(), H = B.height(), size = sized(B.len(a.width, W), B.len(a.height, H)), at = a.at || 'center', l, t, bg = B.background(), dx, dy, lap = Math.round(Math.min(W, H) * 0.01);
    B.needs(25, 'Generative Expand');
    if (size[0] < W || size[1] < H || (size[0] === W && size[1] === H)) B.fail('expand needs a size larger than the picture, which is ' + W + ' x ' + H);
    if (bg) B.loose(bg); // a background would fill the new room with a colour
    B.doc.resizeCanvas(new UnitValue(size[0], 'px'), new UnitValue(size[1], 'px'), B.anchor(a.at));
    dx = size[0] - W;
    dy = size[1] - H;
    l = B.holds(at, 'left') ? 0 : (B.holds(at, 'right') ? dx : Math.floor(dx / 2));
    t = B.holds(at, 'top') ? 0 : (B.holds(at, 'bottom') ? dy : Math.floor(dy / 2));
    B.rect(l + (l > 0 ? lap : 0), t + (t > 0 ? lap : 0), l + W - (l + W < size[0] ? lap : 0), t + H - (t + H < size[1] ? lap : 0));
    B.doc.selection.invert();
    generative('out_painting', '');
  };
}(BobPs));
