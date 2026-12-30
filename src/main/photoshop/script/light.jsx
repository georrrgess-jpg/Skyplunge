// Light, colour, effects and filters. Nothing here changes the pixels of a photo: light and colour are adjustment layers,
// effects are layer styles, and filters go onto a smart object, where each can be opened again.
(function (B) {
  var S = B.step;

  // --- adjustment and fill layers -----------------------------------------------------------------
  /** What the light of the whole picture goes above: all but the words on top, with what is clipped to them. */
  function top() {
    var all = B.doc.layers, i, base;
    for (i = 0; i < all.length; i++) {
      base = i;
      while (base < all.length - 1 && B.clipped(all[base])) base++;
      if (B.kind(all[base]) !== 'TEXT') return all[i];
      i = base;
    }
    return all[0];
  }
  /** The last of the layers that are clipped to this one: one more goes above all of them, or the chain would come apart. */
  function above(layer) {
    var all = layer.parent.layers, i, at = 0;
    for (i = 0; i < all.length; i++) if (all[i].id === layer.id) at = i;
    while (at > 0 && B.clipped(all[at - 1])) at--;
    return all[at];
  }
  /**
   * Makes the layer and gives it its values. For one layer it is clipped to that; for a group it goes into it.
   * @param set values that Photoshop only takes once the layer is there
   */
  function adjust(cls, type, a, set, name) {
    var base = a.layer ? B.find(a.layer) : B.picked, inside = base && B.isSet(base), made;
    if (base && !inside && base.isBackgroundLayer && B.doc.layers.length === 1) base = null; // the same, without a clip
    B.pick(base ? (inside ? base : above(base)) : top());
    try { B.doc.activeChannels = B.doc.componentChannels; } catch (e) {} // a mask may be the one that is worked on
    B.act('make', { 'null': B.ref(['class', cls]), using: B.ob(cls, { type: type }) });
    made = B.doc.activeLayer;
    try {
      if (set) B.act('set', { 'null': B.ref(['en', cls, 'ordinal', 'targetEnum']), to: set });
      if (name) made.name = name;
      if (inside) {
        made.move(base, ElementPlacement.PLACEATBEGINNING);
        if (base.blendMode === BlendMode.PASSTHROUGH) base.blendMode = BlendMode.NORMAL; // or it would reach what is below the group
      } else if (base && !made.grouped) made.grouped = true; // setting it a second time takes it off again
      B.dress(made, a);
    } catch (e2) {
      try { made.remove(); } catch (gone) {}
      throw e2;
    }
    return made;
  }
  B.fill = function (type, fields, a, name) { return adjust('contentLayer', B.ob(type, fields), a || {}, null, name); };
  function channel(name) { return B.ref(['en', 'channel', 'channel', { rgb: 'composite', red: 'red', green: 'grain', blue: 'blue' }[name || 'rgb']]); }
  function isRGB(what) { if (String(B.doc.mode) !== 'DocumentMode.RGB') B.fail(what + ' needs a picture in RGB, and this one is in ' + B.about(B.doc).mode); }

  /** The darkest and the lightest tone that more than one in a thousand pixels have. */
  function ends() {
    var h, all = 0, i, sum, low = 0, high = 255;
    isRGB('levels auto=yes');
    h = B.doc.histogram;
    for (i = 0; i < 256; i++) all += h[i];
    for (i = 0, sum = 0; i < 256; i++) { sum += h[i]; if (sum > all / 1000) { low = i; break; } }
    for (i = 255, sum = 0; i >= 0; i--) { sum += h[i]; if (sum > all / 1000) { high = i; break; } }
    return high - low < 20 ? [0, 255] : [Math.min(low, 100), Math.max(high, 155)];
  }
  S.levels = function (a) {
    var found = a.auto ? ends() : [0, 255], black = a.black === undefined ? found[0] : a.black, white = a.white === undefined ? found[1] : a.white;
    if (black >= white) B.fail('black has to be lower than white');
    if (a.channel && a.channel !== 'rgb') isRGB('one channel');
    adjust('adjustmentLayer', B.ob('levels', { presetKind: B.en('presetKindType', 'presetKindDefault') }), a, B.ob('levels', { adjustment: [B.ob('levelsAdjustment', {
      channel: channel(a.channel), input: [B.whole(black), B.whole(white)], gamma: a.gamma || 1, output: [B.whole(a.outblack || 0), B.whole(a.outwhite === undefined ? 255 : a.outwhite)]
    })] }));
    if (a.auto) B.note(black || white < 255 ? 'black is at ' + black + ' and white at ' + white : 'its tones went from black to white already');
  };
  S.curves = function (a) {
    var points = [], i;
    if (a.channel && a.channel !== 'rgb') isRGB('one channel');
    for (i = 0; i < a.points.length; i++) points.push(B.ob('point', { horizontal: a.points[i][0], vertical: a.points[i][1] }));
    adjust('adjustmentLayer', B.ob('curves', { presetKind: B.en('presetKindType', 'presetKindDefault') }), a, B.ob('curves', { adjustment: [B.ob('curvesAdjustment', { channel: channel(a.channel), curve: points })] }));
  };
  S.brightness = function (a) {
    var contrast = Math.max(-50, a.contrast || 0);
    adjust('adjustmentLayer', B.ob('brightnessEvent', { useLegacy: false }), a, B.ob('brightnessEvent', { brightness: B.whole(a.brightness || 0), center: B.whole(contrast), useLegacy: false }));
  };
  S.exposure = function (a) {
    adjust('adjustmentLayer', B.ob('exposure', { presetKind: B.en('presetKindType', 'presetKindCustom'), exposure: a.stops, offset: 0, gammaCorrection: 1 }), a);
  };
  S.hue = function (a) {
    adjust('adjustmentLayer', B.ob('hueSaturation', { presetKind: B.en('presetKindType', 'presetKindDefault'), colorize: false }), a, B.ob('hueSaturation', { colorize: !!a.colorize, adjustment: [B.ob('hueSatAdjustmentV2', {
      hue: B.whole(a.colorize && a.hue < 0 ? a.hue + 360 : (a.hue || 0)), saturation: B.whole(a.colorize ? Math.max(0, a.saturation === undefined ? 25 : a.saturation) : (a.saturation || 0)), lightness: B.whole(a.lightness || 0)
    })] }));
  };
  S.vibrance = function (a) {
    adjust('adjustmentLayer', B.kindOf('vibrance'), a, B.ob('vibrance', { vibrance: B.whole(a.vibrance || 0), saturation: B.whole(a.saturation || 0) }));
  };
  S.temperature = function (a) {
    var w = a.warm || 0, t = a.tint || 0;
    function tone(k) { return [B.whole((w * 0.3 + t * 0.1) * k), B.whole(-t * 0.35 * k), B.whole((t * 0.1 - w * 0.4) * k)]; }
    isRGB('temperature');
    adjust('adjustmentLayer', B.ob('colorBalance', { shadowLevels: tone(0), midtoneLevels: tone(0), highlightLevels: tone(0), preserveLuminosity: true }), a, B.ob('colorBalance', { shadowLevels: tone(0.3), midtoneLevels: tone(1), highlightLevels: tone(0.5), preserveLuminosity: true }), 'Temperature');
  };
  S.mono = function (a) {
    var red = a.red === undefined ? 40 : a.red, green = a.green === undefined ? 40 : a.green, blue = a.blue === undefined ? 20 : a.blue, v;
    isRGB('mono');
    // What is said about red, green and blue goes for the colours between them as well, or a face would come out in patches.
    v = { red: B.whole(red), yellow: B.whole(Math.min(300, (red + green) / 2 + 20)), grain: B.whole(green), cyan: B.whole(Math.min(300, (green + blue) / 2 + 30)), blue: B.whole(blue), magenta: B.whole(Math.min(300, (red + blue) / 2 + 50)), useTint: !!a.tint };
    v.presetKind = B.en('presetKindType', 'presetKindCustom');
    if (a.tint) v.tintColor = B.rgb(a.tint);
    adjust('adjustmentLayer', B.ob('blackAndWhite', v), a, null, 'Black and white');
  };
  B.gradient = function (from, to) {
    function stop(hex, at) { return B.ob('colorStop', { color: B.rgb(hex), type: B.en('colorStopType', 'userStop'), location: B.whole(at), midpoint: B.whole(50) }); }
    function clear(at) { return B.ob('transferSpec', { opacity: B.pct(100), location: B.whole(at), midpoint: B.whole(50) }); }
    return B.ob('gradientClassEvent', { name: 'Bob', gradientForm: B.en('gradientForm', 'customStops'), interfaceIconFrameDimmed: 4096, colors: [stop(from, 0), stop(to, 4096)], transparency: [clear(0), clear(4096)] });
  };
  S.gradient = function (a) {
    if (a.as === 'map') adjust('adjustmentLayer', B.ob('gradientMapClass', { gradient: B.gradient(a.from, a.to) }), a, null, 'Gradient map');
    else B.fill('gradientLayer', { gradient: B.gradient(a.from, a.to), angle: B.deg(a.angle === undefined ? 90 : a.angle), type: B.en('gradientType', 'linear') }, a, 'Gradient');
  };
  S.tint = function (a) {
    var look = { layer: a.layer, opacity: a.opacity === undefined ? (a.blend ? 100 : 40) : a.opacity, blend: a.blend || 'color' };
    B.fill('solidColorLayer', { color: B.rgb(a.color) }, look, 'Tint');
  };

  // --- layer styles -------------------------------------------------------------------------------
  /** Adds one effect and leaves those that the layer has already. */
  function effect(a, key, fields) {
    var l = B.loose(B.target(a)), all = null, d;
    if (!B.isThing(l)) B.fail(B.quoted(l.name) + ' can\'t have this effect');
    try {
      d = B.get(['prop', 'layerEffects'], ['en', 'layer', 'ordinal', 'targetEnum']);
      if (d.hasKey(B.id('layerEffects'))) all = d.getObjectValue(B.id('layerEffects'));
    } catch (e) {}
    if (!all) all = B.desc({ scale: B.pct(100) });
    fields.enabled = true;
    fields.present = true;
    fields.showInDialog = true;
    all.putObject(B.id(key), B.id(key), B.desc(fields));
    B.act('set', { 'null': B.ref(['prop', 'layerEffects'], ['en', 'layer', 'ordinal', 'targetEnum']), to: B.raw('layerEffects', all) });
  }
  function mode(name) { return B.en('blendMode', name); }
  function linear() { return B.ob('shapeCurveType', { name: 'Linear' }); }
  function or(value, usual) { return value === undefined ? usual : value; }
  S.shadow = function (a) {
    var u = B.least() / 1000;
    effect(a, 'dropShadow', {
      mode: mode('multiply'), color: B.rgb(a.color || '#000000'), opacity: B.pct(or(a.opacity, 45)), useGlobalAngle: false, localLightingAngle: B.deg(or(a.angle, 120)),
      distance: B.px(or(a.distance, Math.max(2, Math.round(u * 8)))), chokeMatte: B.pct(or(a.spread, 0)), blur: B.px(or(a.size, Math.min(250, Math.max(4, Math.round(u * 16))))), noise: B.pct(0), antiAlias: false, transferSpec: linear(), layerConceals: true
    });
  };
  S.stroke = function (a) {
    effect(a, 'frameFX', {
      style: B.en('frameStyle', { outside: 'outsetFrame', inside: 'insetFrame', center: 'centeredFrame' }[a.where || 'outside']), paintType: B.en('frameFill', 'solidColor'),
      mode: mode('normal'), opacity: B.pct(or(a.opacity, 100)), size: B.px(a.size), color: B.rgb(a.color), overprint: false
    });
  };
  S.glow = function (a) {
    var f = {
      mode: mode('screen'), color: B.rgb(a.color || '#ffffff'), opacity: B.pct(or(a.opacity, 60)), glowTechnique: B.en('matteTechnique', 'softMatte'), chokeMatte: B.pct(0),
      blur: B.px(or(a.size, Math.min(250, Math.max(6, Math.round(B.least() / 50))))), shadingNoise: B.pct(0), noise: B.pct(0), antiAlias: false, transparencyShape: linear(), gradientRange: B.pct(50)
    };
    if (a.inner) f.innerGlowSource = B.en('innerGlowSourceType', 'edgeGlow');
    effect(a, a.inner ? 'innerGlow' : 'outerGlow', f);
  };
  S.fillstyle = function (a) {
    if (a.from && a.to) effect(a, 'gradientFill', { mode: mode('normal'), opacity: B.pct(or(a.opacity, 100)), gradient: B.gradient(a.from, a.to), angle: B.deg(or(a.angle, 90)), type: B.en('gradientType', 'linear'), reverse: false, align: true, scale: B.pct(100) });
    else if (a.color) effect(a, 'solidFill', { mode: mode('normal'), opacity: B.pct(or(a.opacity, 100)), color: B.rgb(a.color) });
    else B.fail('fillstyle needs color=, or from= and to=');
  };

  // --- filters ------------------------------------------------------------------------------------
  var RAW = [['temperature', 'Temp'], ['tint', 'Tint'], ['exposure', 'Ex12'], ['contrast', 'Cr12'], ['highlights', 'Hi12'], ['shadows', 'Sh12'], ['whites', 'Wh12'], ['blacks', 'Bk12'], ['texture', 'CrTx'], ['clarity', 'Cl12'], ['dehaze', 'Dhze'], ['vibrance', 'Vibr'], ['saturation', 'Strt'], ['grain', 'LNR '], ['vignette', 'VigA']];
  /** The Camera Raw filter without its window. Every value is named, or the filter would take those of its last time. */
  function cameraRaw(layer, a) {
    var d = { '%CMod': 'Filter', '%Sett': B.en('%Sett', '%Cst ') }, i, v;
    for (i = 0; i < RAW.length; i++) {
      v = a[RAW[i][0]] || 0;
      d['%' + RAW[i][1]] = RAW[i][0] === 'exposure' ? v : B.whole(v);
    }
    B.smart(layer);
    try { B.act('Adobe Camera Raw Filter', d); } catch (e) { B.fail('the Camera Raw filter did not run (' + B.why(e) + ')'); }
  }
  S.raw = function (a) {
    var some = false, i;
    for (i = 0; i < RAW.length; i++) if (a[RAW[i][0]]) some = true;
    if (!some) B.fail('raw needs a value, such as exposure=0.5 shadows=30');
    cameraRaw(B.photo(a), a);
  };
  S.tones = function (a) {
    var shadows = a.shadows || 0, highlights = Math.abs(a.highlights || 0);
    if (shadows < 0) B.fail('tones only makes shadows lighter; for darker ones use curves');
    function tone(amount) { return B.ob('adaptCorrectTones', { amount: B.pct(amount), width: B.pct(50), radius: B.whole(30) }); }
    B.smart(B.photo(a));
    B.act('adaptCorrect', { shadowMode: tone(shadows), highlightMode: tone(highlights), blackClip: 0.01, whiteClip: 0.01, center: B.whole(0), colorCorrection: B.whole(20) });
  };
  S.sharpen = function (a) { B.smart(B.photo(a)); B.doc.activeLayer.applyUnSharpMask(a.amount || 80, a.radius || 1.2, or(a.threshold, 2)); };
  S.blur = function (a) {
    var l = a.layer ? B.pick(B.find(a.layer)) : B.photo(a);
    if (a.kind === 'lens') {
      if (B.kind(l) !== 'NORMAL') B.fail('blur kind=lens only works on a plain layer of pixels; use gaussian here');
      l.applyLensBlur(DepthMapSource.NONE, 0, false, Geometry.HEXAGON, Math.min(100, a.radius), 0, 0, 0, 255, 0, NoiseDistribution.GAUSSIAN, false);
      return;
    }
    B.smart(l);
    if (a.kind === 'motion') B.doc.activeLayer.applyMotionBlur(Math.round(Math.max(-360, Math.min(360, a.angle || 0))), Math.max(1, a.radius));
    else B.doc.activeLayer.applyGaussianBlur(a.radius);
  };
  S.noise = function (a) {
    var l;
    if (!a.amount && !a.reduce) B.fail('noise needs amount= to add some, or reduce= to take it away');
    l = B.photo(a);
    if (a.reduce) cameraRaw(l, { grain: a.reduce });
    if (a.amount) { B.smart(B.photo(a)); B.doc.activeLayer.applyAddNoise(Math.max(0.1, a.amount), NoiseDistribution.GAUSSIAN, a.mono !== false); }
  };
  S.vignette = function (a) {
    var W = B.width(), H = B.height(), size = or(a.size, 60) / 100, l, dx, dy, under, mine = B.mine, was = B.doc.activeLayer;
    if (B.chosen()) B.doc.selection.deselect();
    under = top();
    l = B.doc.artLayers.add();
    l.move(under, ElementPlacement.PLACEBEFORE);
    B.pick(l);
    l.name = 'Vignette';
    B.doc.selection.selectAll();
    B.doc.selection.fill(B.solid('#000000'));
    // The clear part in the middle reaches to the edges at size 60, as there it is the corners that get dark.
    dx = W * (0.25 + size * 0.45);
    dy = H * (0.25 + size * 0.45);
    B.ellipse(W / 2 - dx, H / 2 - dy, W / 2 + dx, H / 2 + dy);
    B.doc.selection.clear();
    B.doc.selection.deselect();
    l.applyGaussianBlur(Math.min(1000, Math.max(1, Math.min(W, H) * 0.12)));
    l.blendMode = BlendMode.MULTIPLY;
    l.opacity = or(a.amount, 40);
    B.pick(was); // or what comes next would be done to the dark edges instead of the picture
    B.mine = mine;
  };
  /** Fills a round spot from what is round it. On a smart object that is a small patch on a layer of its own. */
  S.heal = function (a) {
    var W = B.width(), H = B.height(), x = B.len(a.x, W), y = B.len(a.y, H), r = Math.max(2, B.len(a.size, Math.min(W, H)) / 2), l = B.photo({}), patch = B.kind(l) !== 'NORMAL', mine = B.mine, was = B.doc.activeLayer;
    if (x > W || y > H) B.fail('that spot is out of the picture, which is ' + W + ' x ' + H);
    if (r * 2 > Math.min(W, H) * 0.6) B.fail('that is too large to be filled from what is round it');
    if (B.chosen()) B.doc.selection.deselect();
    if (patch) {
      l = B.pick(top());
      B.act('mergeVisible', { duplicate: true }); // all that is seen, on a new layer above
      if (B.doc.activeLayer.id === l.id) B.fail('the spot could not be copied onto a layer of its own');
      l = B.doc.activeLayer;
      l.name = 'Retouch';
    }
    B.ellipse(x - r, y - r, x + r, y + r);
    B.act('fill', { using: B.en('fillContents', 'contentAware'), contentAwareColorAdaptationFill: true, opacity: B.pct(100), mode: mode('normal') });
    if (patch) {
      B.ellipse(x - r * 1.1, y - r * 1.1, x + r * 1.1, y + r * 1.1);
      B.doc.selection.invert();
      B.doc.selection.clear();
    }
    B.doc.selection.deselect();
    B.pick(was);
    B.mine = mine;
  };
}(BobPs));
