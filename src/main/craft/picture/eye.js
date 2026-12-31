'use strict';
// What runs beside a rendered design, in a world of its own that the page can’t reach: it fits headlines to their room,
// reads where every word stands, and shows one layer at a time. Each is a function that is handed over as text.

/** Waits for typefaces and pictures, then makes `data-fit` true: "width" fills the line, "box" the room it is in. */
async function settle() {
  await document.fonts.ready;
  await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
  for (const el of document.querySelectorAll('[data-fit]')) {
    const box = el.dataset.fit === 'box', most = Number(el.dataset.max) || 4000, inner = document.createElement('span');
    inner.style.cssText = box ? 'display:block' : 'display:inline-block;white-space:nowrap';
    inner.append(...el.childNodes);
    el.append(inner);
    const room = () => { const s = getComputedStyle(el); return [el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), el.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom)]; };
    const fits = (px) => { el.style.fontSize = `${px}px`; const [w, h] = room(); return inner.scrollWidth <= w + 0.5 && inner.getBoundingClientRect().width <= w + 0.5 && (!box || inner.offsetHeight <= h + 0.5); };
    // A word of three letters as wide as an upright page would push all else off it.
    const page = el.closest('page')?.getBoundingClientRect(), tall = !box && !el.dataset.max && page && page.height > page.width * 1.2 ? page.height * 0.3 : Infinity;
    let low = 4, high = Math.min(most, tall);
    while (high - low > 0.25) { const mid = (low + high) / 2; if (fits(mid)) low = mid; else high = mid; }
    el.style.fontSize = `${low}px`;
  }
  // A badge goes where it hides nothing: not the words, not a face, and away from what is drawn.
  for (const el of document.querySelectorAll('.badge:not([data-stay])')) {
    const page = el.closest('page').getBoundingClientRect(), short = Math.min(page.width, page.height), rects = [], add = (r, weight) => r.width * r.height > 1 && rects.push([r, weight]);
    const words = document.createTreeWalker(el.closest('page'), NodeFilter.SHOW_TEXT);
    for (let t = words.nextNode(); t; t = words.nextNode()) if (t.data.trim() && !el.contains(t)) { const range = document.createRange(); range.selectNodeContents(t); for (const r of range.getClientRects()) add(r, 40); }
    for (const k of document.querySelectorAll('[data-keep]')) add(k.getBoundingClientRect(), 40);
    for (const k of document.querySelectorAll('draw,qr,shape,img,svg')) if (!el.contains(k) && !k.closest('draw svg')) { const r = k.getBoundingClientRect(); if (r.width * r.height < page.width * page.height * 0.7) add(r, k.matches('qr') ? 40 : 1); }
    let best = null;
    for (const scale of [1, 0.84, 0.7]) {
      const w = el.offsetWidth * scale, h = el.offsetHeight * scale, gap = short * 0.05, xs = [page.width - w - gap, gap, (page.width - w) / 2], ys = [gap, page.height - h - gap, (page.height - h) / 2, page.height * 0.28, page.height * 0.62];
      for (const [i, x] of xs.entries()) for (const y of ys) {
        const X = page.left + x, Y = page.top + y, pad = short * 0.012, hidden = rects.reduce((n, [r, k]) => n + k * Math.max(0, Math.min(r.right, X + w + pad) - Math.max(r.left, X - pad)) * Math.max(0, Math.min(r.bottom, Y + h + pad) - Math.max(r.top, Y - pad)), 0) / (w * h) + (i === 2 ? 0.2 : 0) + (1 - scale);
        if (!best || hidden < best.hidden - 1e-6) best = { hidden, x: X, y: Y, scale };
      }
      if (best.hidden < 0.3) break;
    }
    const put = (k, v) => el.style.setProperty(k, v);
    if (best.scale < 1) { put('width', `${el.offsetWidth * best.scale}px`); put('font-size', `${best.scale}em`); put('zoom', '1'); }
    for (const k of ['right', 'bottom']) put(k, 'auto');
    put('left', '0px'); put('top', '0px');
    const from = el.offsetParent.getBoundingClientRect();
    put('left', `${best.x - from.left}px`); put('top', `${best.y - from.top}px`);
  }
  await new Promise((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); });
  return true;
}

/** Every run of words with its place and look, and what else can be measured without looking at pixels. */
function look() {
  const page = document.querySelector('page'), P = page.getBoundingClientRect(), out = [], own = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const name = (el) => (el.dataset?.layer || el.id || (typeof el.className === 'string' ? el.className : el.className?.baseVal) || el.tagName).toString().slice(0, 40).toLowerCase();
  // What it says, with a gap where a line or a block ends, so that two lines never become one word.
  const said = (el) => [...el.childNodes].map((n) => (n.nodeType === 3 ? n.textContent : n.nodeType !== 1 ? '' : /^br$/i.test(n.tagName) ? ' ' : /^inline/.test(getComputedStyle(n).display) ? said(n) : ` ${said(n)} `)).join('');
  const shown = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.02) return 0; } return 1; };
  const family = (s) => s.split(',')[0].replace(/["']/g, '').trim();
  const pen = document.createElement('canvas').getContext('2d');
  let n = 0;
  for (const el of page.querySelectorAll('*')) {
    if (!own(el) || !shown(el) || el.closest('defs,title,desc')) continue;
    const range = document.createRange(), rects = [];
    for (const t of el.childNodes) if (t.nodeType === 3 && t.textContent.trim()) { range.selectNodeContents(t); rects.push(...range.getClientRects()); }
    const live = rects.filter((r) => r.width > 0.5 && r.height > 0.5);
    if (!live.length) continue;
    // Letters one by one, as a leaf of the same colour may hide just two of them; and what must not be torn apart.
    const bits = [], torn = [];
    for (const t of el.childNodes) {
      if (t.nodeType !== 3) continue;
      const box = (from, to) => { range.setStart(t, from); range.setEnd(t, to); return [...range.getClientRects()].filter((r) => r.width > 0.5); };
      for (const m of t.data.matchAll(/[\p{L}\p{N}%&]/gu)) if (bits.length < 220) { const r = box(m.index, m.index + m[0].length); if (r.length === 1) bits.push([r[0].left, r[0].top, r[0].width, r[0].height, m[0]]); }
      for (const m of t.data.matchAll(/\+?\d[\d ()/-]{5,}\d|[$€£]\s?\d[\d.,]*|\b\d{1,2}(?::\d\d)? ?(?:am|pm)\b/gi)) { const r = box(m.index, m.index + m[0].length); if (r.length > 1 && Math.abs(r[0].top - r[r.length - 1].top) > 2) torn.push(m[0]); }
    }
    const s = getComputedStyle(el), x = Math.min(...live.map((r) => r.left)), y = Math.min(...live.map((r) => r.top)), right = Math.max(...live.map((r) => r.right)), bottom = Math.max(...live.map((r) => r.bottom));
    // Letters that a box with overflow:hidden cuts off, or that run out of the page.
    let cut = '';
    const size = parseFloat(s.fontSize), slack = size * 0.12, svg = !!el.ownerSVGElement;
    for (let e = el; e && e !== page; e = e.parentElement) { const c = getComputedStyle(e); if (/hidden|clip/.test(c.overflowX + c.overflowY) && !e.ownerSVGElement && e.tagName.toLowerCase() !== 'svg') { const b = e.getBoundingClientRect(); if (x < b.left - slack || right > b.right + slack || y < b.top - size * 0.35 || bottom > b.bottom + size * 0.35) cut = 'by its box'; } }
    if (x < P.left - slack || right > P.right + slack || y < P.top - size * 0.3 || bottom > P.bottom + size * 0.3) cut = 'by the edge of the page';
    const m = svg ? el.getScreenCTM() : null, turned = (() => { for (let e = el; e && e !== page; e = e.parentElement) { const t = getComputedStyle(e).transform; if (t && t !== 'none' && !/^matrix\([\d.]+, 0, 0,/.test(t)) return true; if (getComputedStyle(e).writingMode !== 'horizontal-tb') return true; } return false; })();
    // The tail of a y that runs into the letter below it: seen in the real shapes of the letters, not in their line boxes.
    let touch = '';
    if (!svg && size > Math.min(P.width, P.height) * 0.04 && bits.length > 1) {
      pen.font = `${s.fontStyle} ${s.fontWeight} ${size}px ${s.fontFamily}`;
      const up = s.textTransform === 'uppercase', reach = new Map(), of = (c) => { if (!reach.has(c)) { const k = pen.measureText(up ? c.toUpperCase() : c); reach.set(c, [k.actualBoundingBoxAscent, k.actualBoundingBoxDescent]); } return reach.get(c); };
      for (const a of bits) { if (touch || of(a[4])[1] < size * 0.08) continue; const b = bits.find((q) => q[1] - a[1] > size * 0.3 && q[1] - a[1] < size * 1.6 && q[0] < a[0] + a[2] && a[0] < q[0] + q[2] && of(a[4])[1] + of(q[4])[0] > q[1] - a[1] - size * 0.015); if (b) touch = `${a[4]}${b[4]}`; }
    }
    out.push({ el, n: n++, touch, tight: bits.length > 1 ? (parseFloat(s.letterSpacing) || 0) / size : 0, text: said(el).trim().replace(/\s+/g, ' ').slice(0, 1500), own: [...el.childNodes].filter((t) => t.nodeType === 3).map((t) => t.textContent.trim()).join(' ').slice(0, 120), x, y, w: right - x, h: bottom - y, size: size * (m ? Math.hypot(m.b, m.d) : 1), weight: Number(s.fontWeight) || 400, family: family(s.fontFamily), color: s.color, align: svg ? s.textAnchor : s.textAlign, caps: s.textTransform === 'uppercase', deco: !!el.closest('[aria-hidden=true],[data-deco]'), turned, cut, bits, torn, block: (() => { let b = el; while (b.parentElement && b.parentElement !== page && getComputedStyle(b).display.startsWith('inline')) b = b.parentElement; return name(b) + Math.round(b.getBoundingClientRect().left) + ',' + Math.round(b.getBoundingClientRect().top); })(), path: (() => { const p = []; for (let e = el; e && e !== page; e = e.parentElement) p.push([...e.parentElement.children].indexOf(e)); return p.reverse().join('.'); })() });
  }
  const pictures = [...document.images].filter((i) => !i.src.startsWith('data:image/svg')).map((i) => { const r = i.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, real: [i.naturalWidth, i.naturalHeight], fit: getComputedStyle(i).objectFit }; });
  const codes = [...page.querySelectorAll('qr')].map((q) => { const r = q.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const things = [...page.querySelectorAll('svg,img,shape,qr')].filter((e) => shown(e)).map((e) => e.getBoundingClientRect()).filter((r) => r.width * r.height > 4).map((r) => ({ x: r.left, y: r.top, w: r.width, h: r.height }));
  // How much of a face, or of a hero that was drawn by hand, lies under something else.
  const keeps = [], inView = (x, y) => x > P.left && x < P.right && y > P.top && y < P.bottom;
  const solid = (e) => {
    if (e.closest('[data-deco],[data-keep]') || Number(getComputedStyle(e).opacity) < 0.5) return false;
    if (/^(?:img|qr)$/i.test(e.tagName)) return true;
    if (e.ownerSVGElement) { const s = getComputedStyle(e); return s.fill !== 'none' && Number(s.fillOpacity) > 0.5; }
    const s = getComputedStyle(e), alpha = /rgba?\([^)]*?[,/]\s*([\d.]+)\)$/.exec(s.backgroundColor), clear = s.backgroundColor === 'transparent' || (s.backgroundColor.startsWith('rgba') && alpha && Number(alpha[1]) < 0.5);
    return !clear;
  };
  const wordsAt = (x, y, skip) => out.some((t) => !t.deco && t.bits.some((b) => x >= b[0] && x <= b[0] + b[2] && y >= b[1] && y <= b[1] + b[3]) && !skip.contains(t.el));
  const heroes = [...page.querySelectorAll('[data-layer]')].filter((e) => {
    if (e.querySelector('[data-keep]') || /background|ground|texture|sky|pattern|frame|border|rays|glow/i.test(e.dataset.layer)) return false;
    // A figure is made of several parts and is large; a stripe or a circle is neither.
    return [...e.querySelectorAll('svg')].some((v) => { const b = v.getBoundingClientRect(); return b.width * b.height > P.width * P.height * 0.1 && (/\bhero\b/i.test(e.dataset.layer) || v.querySelectorAll('path,circle,ellipse,rect,polygon').length > 7); });
  });
  for (const [el, face] of [...[...page.querySelectorAll('[data-keep]')].map((e) => [e, true]), ...heroes.map((e) => [e, false])]) {
    const all = face ? [el] : [...el.querySelectorAll('svg')], boxes = all.map((e) => e.getBoundingClientRect()), l = Math.min(...boxes.map((b) => b.left)), t = Math.min(...boxes.map((b) => b.top)), r = Math.max(...boxes.map((b) => b.right)), b = Math.max(...boxes.map((x) => x.bottom)), whole = face ? el.parentElement : el, by = new Map();
    let out = 0, seen = 0, hidden = 0, mid = 0, gone = 0;
    for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) {
      const x = l + ((i + 0.5) / 24) * (r - l), y = t + ((j + 0.5) / 24) * (b - t);
      if (!inView(x, y)) { out++; continue; }
      const stack = document.elementsFromPoint(x, y), own = stack.findIndex((e) => whole.contains(e) && (e.ownerSVGElement ? e.tagName !== 'svg' : false));
      if (own < 0) continue;
      const upper = i > 3 && i < 20 && j < 14; // where the face of a figure is, most of the time
      seen++;
      if (upper) mid++;
      const over = stack.slice(0, own).find((e) => !whole.contains(e) && !e.contains(whole) && solid(e));
      if (!over && !(face && wordsAt(x, y, whole))) continue;
      hidden++;
      if (upper) gone++;
      const who = over ? name(over.closest('[data-layer]') || over) : 'words';
      by.set(who, (by.get(who) || 0) + 1);
    }
    if (seen > 20) keeps.push({ face, name: face ? el.dataset.keep : name(el), x: l, y: t, w: r - l, h: b - t, away: out / 576, covered: face || mid < 20 ? hidden / seen : Math.max(hidden / seen, gone / mid), by: [...by].sort((p, q) => q[1] - p[1])[0]?.[0] || '' });
  }
  for (const t of out) delete t.el;
  return { w: P.width, h: P.height, texts: out, keeps, pictures, codes, things, over: [page.scrollWidth > P.width + 2, page.scrollHeight > P.height + 2] };
}

/** Hides the words but leaves all else, so that what is behind them can be measured. */
function wordless(on) {
  for (const [e, was] of globalThis.bobWas || []) was === null ? e.removeAttribute('style') : e.setAttribute('style', was);
  globalThis.bobWas = [];
  document.getElementById('bob-wordless')?.remove();
  if (!on) return true;
  const put = (e, k, v) => { if (!globalThis.bobWas.some(([x]) => x === e)) globalThis.bobWas.push([e, e.getAttribute('style')]); e.style.setProperty(k, v, 'important'); };
  const all = [...document.querySelectorAll('page, page *')], looks = all.map((e) => { const s = getComputedStyle(e); return [s.color, s.webkitBackgroundClip === 'text' || s.backgroundClip === 'text', s.borderTopColor, s.borderRightColor, s.borderBottomColor, s.borderLeftColor]; });
  // A colour is taken away from words only: borders, shapes and patterns are painted with it as well.
  all.forEach((e, i) => {
    const [color, clipped, ...edges] = looks[i], worded = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (clipped) return put(e, 'background', 'none');
    if (e.ownerSVGElement && /^(?:text|tspan|textPath)$/i.test(e.tagName)) return put(e, 'fill', 'transparent'), put(e, 'stroke', 'none');
    if (!worded) return undefined;
    put(e, '-webkit-text-fill-color', 'transparent'); put(e, 'text-shadow', 'none'); put(e, '-webkit-text-stroke', '0'); put(e, 'text-decoration-color', 'transparent');
    for (const c of e.children) if (!/^(?:text|tspan)$/i.test(c.tagName)) put(c, '-webkit-text-fill-color', 'transparent');
    return color && edges;
  });
  return true;
}

/** The words alone on nothing, to know how much of each there should be to see. */
function wordy(on) {
  for (const [e, was] of globalThis.bobWas || []) was === null ? e.removeAttribute('style') : e.setAttribute('style', was);
  globalThis.bobWas = [];
  if (!on) return true;
  document.documentElement.style.background = 'none';
  const all = [document.body, ...document.querySelectorAll('page, page *')], clip = all.map((e) => getComputedStyle(e).webkitBackgroundClip === 'text'), seen = all.map((e) => getComputedStyle(e).visibility !== 'hidden');
  all.forEach((e, i) => {
    globalThis.bobWas.push([e, e.getAttribute('style')]);
    const put = (k, v) => e.style.setProperty(k, v, 'important'), worded = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    put('visibility', worded && seen[i] ? 'visible' : 'hidden');
    if (!clip[i]) put('background', 'none');
    put('border-color', 'transparent'); put('box-shadow', 'none'); put('mix-blend-mode', 'normal');
  });
  return true;
}

/** Marks what becomes a layer of its own, from the bottom up. @returns [{ name, blend, opacity }], the ground first */
function layers(most) {
  const page = document.querySelector('page');
  let all = [...page.querySelectorAll('[data-layer]')];
  if (all.length < 2) {
    let at = page;
    while (at.children.length === 1 && at.firstElementChild.children.length) at = at.firstElementChild;
    all = [...at.children].flatMap((e) => (e.matches('.margin,.fill') && e.children.length > 1 && e.children.length < 12 && !/^(?:i|svg|img)$/i.test(e.tagName) ? [...e.children] : [e]));
  }
  all = all.filter((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden'; }).slice(-most);
  const depth = (e) => { let z = 0; for (let x = e; x && x !== page; x = x.parentElement) z = Number(getComputedStyle(x).zIndex) || z; return z; };
  all = all.map((e, i) => ({ e, i, z: depth(e) })).sort((a, b) => a.z - b.z || a.i - b.i).map((x) => x.e);
  const seen = {}, list = all.map((e, i) => {
    const s = getComputedStyle(e), said = (e.dataset.layer || e.getAttribute('aria-label') || (e.children.length < 6 && e.textContent.trim().replace(/\s+/g, ' ').slice(0, 32)) || (typeof e.className === 'string' && e.className.split(' ').filter((c) => !/^(?:fill|margin|row|col|[tg]\d)$/.test(c))[0]) || e.tagName.toLowerCase()).trim();
    const name = seen[said] ? `${said} ${++seen[said]}` : ((seen[said] = 1), said);
    e.dataset.bobLayer = String(i + 1);
    return { name: name.charAt(0).toUpperCase() + name.slice(1), blend: s.mixBlendMode, opacity: Number(s.opacity) };
  });
  return [{ name: 'Background', blend: 'normal', opacity: 1 }, ...list];
}

/** Shows only layer `n`; 0 is the ground, -1 is everything again. */
function only(n) {
  document.getElementById('bob-only')?.remove();
  if (n < 0) return true;
  const s = document.createElement('style'), me = `page [data-bob-layer="${n}"]`;
  s.id = 'bob-only';
  s.textContent = n === 0
    ? 'page [data-bob-layer],page [data-bob-layer] *{visibility:hidden!important}'
    : `html,body,page{background:none!important}page *{visibility:hidden!important}${me},${me} *:not([data-bob-layer]):not([data-bob-layer] [data-bob-layer] *){visibility:visible!important}${me} [data-bob-layer],${me} [data-bob-layer] *{visibility:hidden!important}${me}{opacity:1!important;mix-blend-mode:normal!important}`;
  document.head.append(s);
  return true;
}

/** A drawing by itself, when the page is nothing but one svg. */
function drawing() {
  const page = document.querySelector('page');
  let at = page;
  while (at.children.length === 1 && at.firstElementChild.tagName.toLowerCase() !== 'svg') at = at.firstElementChild;
  const svg = at.children.length === 1 && at.firstElementChild.tagName.toLowerCase() === 'svg' ? at.firstElementChild : null;
  if (!svg || page.textContent.trim() !== svg.textContent.trim()) return null;
  const copy = svg.cloneNode(true), a = [svg, ...svg.querySelectorAll('*')], b = [copy, ...copy.querySelectorAll('*')];
  // What the page’s style sheet says goes into the drawing itself.
  a.forEach((e, i) => { const s = getComputedStyle(e); for (const k of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'opacity', 'fill-opacity', 'stroke-opacity', 'fill-rule', 'stop-color', 'stop-opacity', ...(/^(?:text|tspan|textPath)$/.test(e.tagName) ? ['font-family', 'font-size', 'font-weight', 'font-stretch', 'font-style', 'letter-spacing', 'text-anchor', 'dominant-baseline'] : [])]) { const v = s.getPropertyValue(k); if (v) b[i].setAttribute(k, v); } b[i].removeAttribute('class'); b[i].removeAttribute('style'); for (const t of ['transform']) if (s[t] && s[t] !== 'none' && !e.getAttribute('transform')) b[i].setAttribute('transform', s[t]); });
  const v = svg.viewBox.baseVal, r = svg.getBoundingClientRect();
  if (!svg.getAttribute('viewBox')) copy.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
  copy.setAttribute('width', v?.width || r.width); copy.setAttribute('height', v?.height || r.height);
  for (const x of copy.querySelectorAll('[data-bob-layer]')) x.removeAttribute('data-bob-layer');
  copy.removeAttribute('data-bob-layer');
  return { svg: new XMLSerializer().serializeToString(copy), ground: getComputedStyle(page).backgroundColor };
}

const call = (fn, ...args) => `(${fn})(${args.map((a) => JSON.stringify(a)).join(',')})`;

module.exports = { settle, look, wordless, wordy, layers, only, drawing, call };
