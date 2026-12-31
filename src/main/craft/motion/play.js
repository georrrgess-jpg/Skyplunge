'use strict';
// Moves the page of ./scenes.js. One function that runs in the page itself: the hidden window asks it for frame after frame, and in the
// web page that goes along with a film it simply plays. `at(t)` depends on t alone, so every frame can be drawn in any order.
/* global document, Image, XMLSerializer, getComputedStyle, requestAnimationFrame */

function player(film) {
  const root = document.getElementById('film'), secs = [...root.querySelectorAll('.sc')], u = Math.min(film.w, film.h) / 100;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
  const E = {
    out: (p) => (p >= 1 ? 1 : 1 - 2 ** (-10 * p)), in: (p) => p * p * p, both: (p) => (p < 0.5 ? 16 * p ** 5 : 1 - (-2 * p + 2) ** 5 / 2), soft: (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2), line: (p) => p,
    spring: (p) => (p <= 0 ? 0 : 1 - Math.exp(-6.2 * p) * Math.cos(10.5 * p)), // goes a little beyond and comes back
    bounce: (p) => { const n = 7.5625, d = 2.75; if (p < 1 / d) return n * p * p; if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75; if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375; return n * (p -= 2.625 / d) * p + 0.984375; },
  };
  const rand = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const nice = (v, digits, plain) => (plain ? String(Math.round(v)) : Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }));

  /** Cuts the words of an element into pieces that can move by themselves. */
  function split(el, letters) {
    const out = [], walk = (n) => {
      for (const c of [...n.childNodes]) {
        if (c.nodeType === 1) { if (!/^(?:svg|br)$/i.test(c.tagName)) walk(c); continue; }
        if (c.nodeType !== 3) continue;
        const bits = document.createDocumentFragment();
        for (const part of c.data.split(/(\s+)/)) {
          if (!part.trim()) { bits.append(part); continue; }
          const w = document.createElement('span'), inner = document.createElement('i'); w.className = 'w'; w.append(inner); bits.append(w);
          if (letters) for (const g of part) { const l = document.createElement('span'); l.className = 'l'; l.textContent = g; inner.append(l); out.push(l); } else { inner.textContent = part; out.push(inner); }
        }
        c.replaceWith(bits);
      }
    };
    walk(el);
    return out;
  }
  const strokes = (el) => (/^(?:path|line|circle|polyline|polygon|rect|ellipse)$/i.test(el.tagName) ? [el] : [...el.querySelectorAll('path,line,circle,polyline,polygon,rect,ellipse')]);
  const trace = (s, p) => { if (p >= 1) { s.style.strokeDasharray = ''; s.style.strokeDashoffset = ''; s.style.visibility = ''; } else { s.style.visibility = p <= 0.002 ? 'hidden' : ''; s.style.strokeDasharray = '1 1'; s.style.strokeDashoffset = String(1 - p); } };
  const set = (el, tf, o, clip) => { el.style.transform = tf; if (o !== undefined) el.style.opacity = o >= 1 ? '' : String(Math.max(0, o)); if (clip !== undefined) el.style.clipPath = clip; };
  const cursive = (el) => /Pacifico|Caveat/.test(getComputedStyle(el).fontFamily.split(',')[0]);

  /** @returns (t) => what the element looks like t seconds after its scene has begun */
  function entrance(el, kind, at, long) {
    if (kind === 'letters' && cursive(el)) kind = 'words';
    const text = (el.matches('.h') || el.parentElement?.matches('.ones .h')) && !el.classList.contains('num'), P = (t, d = 0, l = long) => clamp((t - at - d) / l);
    if (text && kind === 'rise') { // each word comes up from behind the line on which it stands
      const all = split(el), gap = Math.min(0.09, 0.55 / Math.max(1, all.length));
      return (t) => all.forEach((w, i) => { const p = P(t, i * gap), e = E.out(p); w.style.transform = p >= 1 ? '' : `translateY(${(1 - e) * 112}%) rotate(${(1 - e) * 5}deg)`; w.parentElement.style.clipPath = p >= 1 ? '' : 'inset(-14% -8% -16% -8%)'; w.style.opacity = p <= 0 ? '0' : ''; });
    }
    if (kind === 'letters') { const all = split(el, true), gap = Math.min(0.05, 0.9 / Math.max(1, all.length)); return (t) => all.forEach((w, i) => { const p = P(t, i * gap, 0.75), e = E.spring(p); set(w, p >= 1 ? '' : `translateY(${(1 - e) * 60}%) scale(${lerp(0.4, 1, e)}) rotate(${(1 - e) * (i % 2 ? 14 : -14)}deg)`, p * 5); }); }
    if (kind === 'words') { const read = Number(el.dataset.read) || 0, all = split(el), gap = read ? read / Math.max(1, all.length) : Math.min(0.14, 1.4 / Math.max(1, all.length)); return (t) => all.forEach((w, i) => { const p = P(t, i * gap, 0.6), e = E.out(p); set(w, p >= 1 ? '' : `translateY(${(1 - e) * 26}%)`, lerp(read ? 0.16 : 0, 1, e) * clamp((t - at) * 5)); }); }
    if (kind === 'type') {
      const all = split(el, true), gap = Math.min(0.055, (long * 2) / Math.max(1, all.length)), caret = document.createElement('i');
      caret.style.cssText = 'position:absolute;width:.09em;height:.86em;background:var(--hi);pointer-events:none'; if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.append(caret);
      const spots = all.map((l) => { const r = l.getBoundingClientRect(), o = el.getBoundingClientRect(); return [(r.right - o.left) / 1, (r.top - o.top) + r.height * 0.1]; }), first = spots.length ? [all[0].getBoundingClientRect().left - el.getBoundingClientRect().left, spots[0][1]] : [0, 0];
      return (t) => { const n = Math.floor((t - at) / gap); all.forEach((l, i) => { l.style.opacity = i < n ? '' : '0'; }); const [x, y] = n <= 0 ? first : spots[Math.min(n, spots.length) - 1] || first; caret.style.left = `${x}px`; caret.style.top = `${y}px`; caret.style.opacity = t >= at - 0.2 && (n < all.length || Math.floor((t - at) * 2) % 2 === 0) && t < at + all.length * gap + 1.6 ? '1' : '0'; };
    }
    if (kind === 'draw') {
      const all = strokes(el); all.forEach((s) => s.setAttribute('pathLength', '1'));
      if (!all.length) return entrance(el, 'pop', at, long);
      // Filled parts come in once the line round them stands.
      const filled = all.map((s) => { const c = getComputedStyle(s); return c.fill !== 'none' && c.fillOpacity !== '0' && c.stroke === 'none'; });
      return (t) => { const n = all.length, share = 1 / (1 + (n - 1) * 0.45); all.forEach((s, i) => { const p = clamp((P(t) - i * 0.45 * share) / share); if (filled[i]) { s.style.opacity = String(E.soft(p)); s.style.transform = p >= 1 ? '' : `scale(${lerp(0.7, 1, E.out(p))})`; s.style.transformBox = 'fill-box'; s.style.transformOrigin = 'center'; } else trace(s, E.soft(p)); }); };
    }
    const svg = !!el.ownerSVGElement; if (svg) { el.style.transformBox = 'fill-box'; el.style.transformOrigin = 'center'; }
    const D = 9 * u, moves = {
      up: (p, e) => [`translateY(${(1 - e) * 4.5 * u}px)`, p * 3], rise: (p, e) => [`translateY(${(1 - e) * D}px)`, p * 3], drop: (p, _, s) => [`translateY(${(s - 1) * 22 * u}px)`, p * 5], left: (p, e) => [`translateX(${(e - 1) * 16 * u}px)`, p * 3], right: (p, e) => [`translateX(${(1 - e) * 16 * u}px)`, p * 3],
      pop: (p, _, s) => [`scale(${Math.max(0, s)})`, p * 8], zoom: (p, e) => [`scale(${lerp(2.1, 1, e)})`, e], fade: (p) => ['', E.soft(p)], spin: (p, e, s) => [`rotate(${(1 - e) * -200}deg) scale(${Math.max(0, s)})`, p * 8], flip: (p, e) => [`perspective(${120 * u}px) rotateX(${(1 - e) * -92}deg)`, p * 4], swing: (p, e, s) => [`rotate(${(1 - s) * -16}deg)`, p * 5],
      wipe: (p) => ['', 1, p >= 1 ? '' : `inset(-10% ${(1 - E.both(p)) * 110}% -10% -10%)`], blur: (p, e) => { el.style.filter = p >= 1 ? '' : `blur(${(1 - e) * 2.6 * u}px)`; return [`scale(${lerp(1.12, 1, e)})`, e]; },
      // A mark that comes rolling in from afar and lands.
      land: (p) => { const a = E.out(clamp(p * 1.25)), k = p < 0.55 ? lerp(0, 1.16, E.out(p / 0.55)) : lerp(1.16, 1, E.spring((p - 0.55) / 0.45)); return [`perspective(${150 * u}px) rotateY(${(1 - a) * -540}deg) rotate(${(1 - a) * -25}deg) scale(${Math.max(0, k)})`, p * 10]; },
      fromleft: (p) => [`translateX(${(E.both(p) - 1) * 101}%)`, 1], fromright: (p) => [`translateX(${(1 - E.both(p)) * 101}%)`, 1], fromup: (p) => [`translateY(${(E.both(p) - 1) * 101}%)`, 1], fromdown: (p) => [`translateY(${(1 - E.both(p)) * 101}%)`, 1],
    }, how = moves[kind] || moves.rise;
    if (kind === 'swing') el.style.transformOrigin = '50% 0';
    return (t) => { const p = P(t); if (p >= 1) { set(el, '', 1, ''); if (kind === 'blur') el.style.filter = ''; return; } const [tf, o, clip = ''] = how(p, E.out(p), E.spring(p)); set(el, tf, p <= 0 && !/^from/.test(kind) ? 0 : o, clip); };
  }

  /** The largest size at which everything has room. */
  function fit(sec) {
    const body = sec.querySelector('.body,.versus,.over'); if (!body) return;
    const boxes = body.matches('.versus') ? [...body.children] : [body], tight = body.matches('.over');
    const ok = (k) => {
      sec.style.setProperty('--k', String(k));
      return boxes.every((b) => {
        const B = b.getBoundingClientRect(), s = getComputedStyle(b), pt = parseFloat(s.paddingTop), pl = parseFloat(s.paddingLeft);
        const kids = [...b.children].filter((c) => !c.matches('.draw')).map((c) => c.getBoundingClientRect()).filter((r) => r.width && r.height);
        if (tight) return b.offsetHeight <= film.h * 0.42 && inside(b, B, pl);
        const top = Math.min(...kids.map((r) => r.top)), low = Math.max(...kids.map((r) => r.bottom));
        return low <= B.bottom - pt + 1 && top >= B.top + pt - 1 && inside(b, B, pl);
      });
    };
    const inside = (b, B, pad) => { for (const h of b.querySelectorAll('.h,.p,.num,.pill,.kick,.bars,.key,.steps,.row,.art,.dial')) { if (h.closest('.ones,.rail,.race,svg') || h.matches('.stackup .h,.bar')) continue; const r = h.getBoundingClientRect(); if (r.right > B.right - pad + 1 || r.left < B.left + pad - 1 || !h.matches('.art') && h.scrollWidth > h.clientWidth + 2 && getComputedStyle(h).display !== 'inline') return false; } return true; };
    let lo = 0.3, hi = sec.querySelector('.title') ? 1.15 : sec.querySelector('.mark1,.stackup,.ones') ? 1.2 : film.h > film.w * 1.1 ? 2.1 : 1.5;
    if (ok(hi)) return;
    for (let i = 0; i < 11; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
    ok(lo);
  }
  /** Lines of different length, each as wide as the page, like on a poster. */
  function stack(el) {
    const lines = [...el.children], W = el.clientWidth, H = el.parentElement.clientHeight, gap = parseFloat(getComputedStyle(el).rowGap) || 0;
    const size = lines.map((l) => { l.style.fontSize = '100px'; const r = l.scrollWidth; return Math.min((100 * W * 0.995) / r, 40 * u); }), high = lines.map((l, i) => (l.offsetHeight / 100) * size[i]);
    const all = high.reduce((a, b) => a + b, 0), k = Math.min(1, (H - gap * (lines.length - 1)) / all);
    lines.forEach((l, i) => { l.style.fontSize = `${size[i] * k}px`; });
    if (k < 0.8) { el.style.width = 'max-content'; el.style.alignSelf = 'center'; } // no longer as wide as the page: then in its middle
  }
  /** Each on its own, as large as it can be. */
  function ones(el) {
    for (const h of el.children) { const s = h.firstElementChild; let lo = 20, hi = 46 * u; const fits = (px) => { h.style.fontSize = `${px}px`; return s.scrollWidth <= el.clientWidth && s.offsetHeight <= el.clientHeight * 0.92 && s.scrollWidth <= s.clientWidth + 1; }; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; } fits(lo); }
  }

  function sweep(sec, i) {
    const list = [], S = film.scenes[i], add = (f) => list.push(f);
    fit(sec);
    for (const el of sec.querySelectorAll('[data-stack]')) stack(el);
    for (const el of sec.querySelectorAll('[data-ones]')) ones(el);
    // Before anything moves: what is measured has to stand where it will come to rest.
    for (const el of sec.querySelectorAll('[data-n]')) { const n = JSON.parse(el.dataset.n); el.style.display = 'inline-block'; el.style.minWidth = `${el.getBoundingClientRect().width}px`; add((t) => { const v = lerp(n.from, n.to, E.out(clamp((t - n.at) / n.long))), s = `${v < -1e-9 && !n.plain ? '−' : ''}${n.pre}${nice(v, n.digits, n.plain)}${n.post}`; if (el.textContent !== s) el.textContent = s; }); }
    for (const el of sec.querySelectorAll('[data-rail]')) {
      const when = el.dataset.rail === 'none' ? null : el.dataset.rail.split(' ').map(Number), kids = [...el.querySelectorAll('.when1')], room = el.parentElement.clientWidth, x = kids.map((k) => k.offsetLeft), W = kids[0]?.offsetWidth || 1, last = Math.max(0, x.at(-1) + W * 0.94 - room);
      if (when && last > 0) add((t) => { let v = 0; when.forEach((w, n) => { v = lerp(v, clamp(x[n] - (room - W) * 0.55, 0, last), E.both(clamp((t - w + 0.35) / 1.1))); }); el.style.transform = `translateX(${-v}px)`; });
    }
    // A small bright shape may never stand in the way of what is to be read.
    const read = [...sec.querySelectorAll('.h,.p,.kick,.pill,.num,.disc,.art,.plot,.bars,.src,.say')].map((e) => e.getBoundingClientRect()).filter((r) => r.width), pad = 5 * u;
    for (const el of sec.querySelectorAll('.back [data-b]')) { const r = el.getBoundingClientRect(); if (r.width < 24 * u && read.some((b) => r.left < b.right + pad && r.right > b.left - pad && r.top < b.bottom + pad && r.bottom > b.top - pad)) el.remove(); }
    const race = sec.querySelector('[data-race]'); if (race) add(racing(race));
    for (const el of sec.querySelectorAll('[data-a]')) { const [kind, at, long] = el.dataset.a.split(' '); add(entrance(el, kind, Number(at), Number(long))); }
    // The line under a word is drawn once the word is there.
    for (const el of sec.querySelectorAll('.mark .hi, .mark.sc .hi')) { const by = el.closest('[data-a]'); if (!by) continue; const at = Number(by.dataset.a.split(' ')[1]) + (Number(by.dataset.read) || 0) * 0.8 + 0.5; add((t) => { el.style.backgroundSize = `${E.both(clamp((t - at) / 0.6)) * 100}% .09em`; }); }
    for (const el of sec.querySelectorAll('[data-until]')) { const [a, b] = el.dataset.until.split(' ').map(Number); add((t) => { el.style.display = t >= a - 1e-6 && t < b ? '' : 'none'; const p = clamp((t - b + 0.16) / 0.16); el.style.transform = p ? `scale(${1 + p * 0.12})` : `scale(${1 + clamp(t - a, 0, 4) * 0.012})`; el.style.opacity = p ? String(1 - p) : ''; }); }
    for (const el of sec.querySelectorAll('[data-focus]')) { const over = Number(el.dataset.focus), kids = [...el.children], at = kids.map((k) => Number(k.dataset.t)); add((t) => kids.forEach((k, n) => { const next = at[n + 1] ?? 1e9, dim = E.soft(clamp((t - next - 0.05) / 0.4)) * (1 - E.soft(clamp((t - over) / 0.5))); k.style.opacity = dim ? String(1 - dim * 0.5) : ''; })); }
    for (const el of sec.querySelectorAll('[data-grow]')) { const [how, to, at, long] = el.dataset.grow.split(' '), n = parseFloat(to); add((t) => { const p = n * E.out(clamp((t - at) / long)); el.style[how] = how === 'width' ? `calc((100% - var(--nw))*${p / 100})` : `${p}%`; }); }
    for (const el of sec.querySelectorAll('[data-thread]')) { const [axis, at, long] = el.dataset.thread.split(' '); add((t) => { el.style.transform = `scale${axis.toUpperCase()}(${E.soft(clamp((t - at) / long))})`; }); }
    for (const el of sec.querySelectorAll('[data-arc]')) { const [from, part, at, long, kind] = el.dataset.arc.split(' '), a = Number(from), n = Number(part); add((t) => { const p = kind === 'ring' ? clamp((E.soft(clamp((t - at) / long)) - a) / n) : (kind === 'line' ? E.soft : E.out)(clamp((t - at) / long)); el.style.visibility = p <= 0.001 ? 'hidden' : ''; el.style.strokeDasharray = `${p * n} 2`; el.style.strokeDashoffset = String(-a); }); }
    for (const el of sec.querySelectorAll('[data-sweep]')) { const [at, long, a, b] = el.dataset.sweep.split(' ').map(Number), box = el.getBBox(); add((t) => { const p = E.soft(clamp((t - at) / long)), x = a + (b - a) * p; el.style.clipPath = `inset(0 ${Math.max(0, box.x + box.width - x)}px 0 0)`; }); }
    for (const el of sec.querySelectorAll('[data-burst]')) { const at = Number(el.dataset.burst), all = strokes(el); all.forEach((s) => s.setAttribute('pathLength', '1')); add((t) => { const p = clamp((t - at) / 0.75); all.forEach((s, n) => { const q = clamp(p * 1.25 - (n % 2) * 0.12), a = E.out(q), b = E.out(clamp(q * 1.5 - 0.42)); s.style.visibility = q <= 0 || q >= 1 ? 'hidden' : ''; s.style.strokeDasharray = `${Math.max(0.0001, a - b)} 2`; s.style.strokeDashoffset = String(-b); }); }); }
    for (const el of sec.querySelectorAll('[data-pan]')) { const how = el.dataset.pan; add((t) => { const p = t / (S.sec + 1), a = how === 'in' ? lerp(1, 1.14, p) : how === 'out' ? lerp(1.14, 1, p) : 1.1, x = how === 'left' ? lerp(3, -3, p) : how === 'right' ? lerp(-3, 3, p) : 0, y = how === 'up' ? lerp(3, -3, p) : how === 'down' ? lerp(-3, 3, p) : 0; el.style.transform = `translate(${x}%,${y}%) scale(${a})`; }); }
    for (const el of sec.querySelectorAll('[data-b]')) { const [n, turn, how] = el.dataset.b.split(' '), k = Number(n) + i * 7, r = Number(turn), way = rand(k) * 6.28, far = (how === 'drift' ? 9 : 2.2) * u, pace = 0.35 + rand(k + 3) * 0.25; add((t) => { const x = Math.cos(way + t * pace) * far, y = Math.sin(way * 1.7 + t * pace * 0.8) * far; if (how === 'slide') el.style.transform = `translate(${(t * 1.6 * u) % (12 * u)}px,${(t * 1.1 * u) % (12 * u)}px)`; else if (how === 'turn') el.style.transform = `rotate(${t * 5}deg)`; else { const s = how === 'pop' && !(film.loop && film.scenes.length === 1) ? E.out(clamp((t + 0.25 - Number(n) * 0.09) / 1.1)) : 1; el.style.transform = `translate(${x}px,${y}px) rotate(${r + t * (rand(k + 5) - 0.5) * 7}deg) scale(${s})`; } }); }
    for (const el of sec.querySelectorAll('[data-moves]')) add(acting(el, S));
    for (const el of sec.querySelectorAll('[data-fx]')) add(shower(el, S));
    const cam = sec.querySelector('.cam'); if (cam && !(film.loop && film.scenes.length === 1) && !sec.querySelector('.versus,.wall,[data-moves],[data-race]')) add((t) => { const p = t / (S.sec + 1); cam.style.transform = `scale(${i % 2 ? lerp(1.022, 1, p) : lerp(1, 1.022, p)})`; });
    return list;
  }

  /** Bars that overtake one another. The places are worked out once and smoothed, so that nobody jumps. */
  function racing(el) {
    const { years, n, unit, rows, from, to } = JSON.parse(el.dataset.race), els = [...el.querySelectorAll('.rr')], when = el.querySelector('.when'), H = el.clientHeight, W = el.clientWidth, high = H / n, HZ = 30, steps = Math.max(2, Math.ceil((to - from) * HZ)), wide = film.w > film.h;
    const value = (r, q) => { const a = clamp(Math.floor(q), 0, r.v.length - 1), b = Math.min(a + 1, r.v.length - 1); return lerp(r.v[a], r.v[b], q - a); }, rank = rows.map(() => new Float32Array(steps + 1));
    for (let s = 0; s <= steps; s++) { const q = (s / steps) * (years.length - 1), v = rows.map((r) => value(r, q)); v.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i], at) => { rank[i][s] = at; }); }
    const win = Math.round(HZ * 0.28), smooth = rank.map((r) => r.map((_, s) => { let sum = 0, k = 0; for (let j = -win; j <= win; j++) { const x = r[clamp(s + j, 0, steps)], w = 1 + Math.cos((j / (win + 1)) * Math.PI); sum += x * w; k += w; } return sum / k; }));
    const size = Math.min(high * 0.44, 4.2 * u); let nm = 0;
    els.forEach((e, i) => { e.style.height = `${high}px`; e.style.fontSize = `${size}px`; e.querySelector('.bar').style.background = rows[i].c; nm = Math.max(nm, e.querySelector('.nm').offsetWidth); });
    nm = Math.min(nm, W * (wide ? 0.24 : 0.34)); els.forEach((e) => { const x = e.querySelector('.nm'); x.style.width = `${nm}px`; x.style.whiteSpace = 'normal'; });
    const digits = Math.max(...rows.flatMap((r) => r.v)) < 20 ? 1 : 0, small = String(Math.round(Math.max(...rows.flatMap((r) => r.v)))).length + unit.length + digits, room = W - nm - size * (1.4 + small * 0.75), numeric = years.map(Number), counted = numeric.every((y) => Number.isFinite(y) && y > 999 && y < 3000);
    return (t) => {
      const p = clamp((t - from) / (to - from)), q = p * (years.length - 1), s = p * steps, a = Math.floor(s), b = Math.min(a + 1, steps), v = rows.map((r) => value(r, q)), top = Math.max(...v, 1e-9), come = (i) => E.out(clamp((t - 0.1 - (smooth[i][0] % n) * 0.05) / 0.8));
      rows.forEach((r, i) => { const at = lerp(smooth[i][a], smooth[i][b], s - a), e = els[i], c = come(i); e.style.transform = `translateY(${at * high}px)`; e.style.opacity = String(clamp((n - at) * 1.6 - 0.6 + (at <= n - 1 ? 1 : 0)) * clamp(c * 3)); e.style.zIndex = String(100 - Math.round(at)); e.children[1].style.width = `${Math.max(0.002, v[i] / top) * room * c}px`; e.children[2].textContent = `${nice(v[i] * c, digits, false)}${unit}`; });
      when.textContent = counted ? String(Math.floor(lerp(numeric[Math.floor(q)], numeric[Math.min(Math.floor(q) + 1, years.length - 1)], q - Math.floor(q)) + 1e-6)) : years[Math.round(q)];
    };
  }

  /** The parts of a drawing go where they were told to, and keep moving there. */
  function acting(el, S) {
    const moves = JSON.parse(el.dataset.moves), loops = JSON.parse(el.dataset.loops), ids = [...new Set([...moves, ...loops].map((m) => m.id))], alone = film.loop && film.scenes.length === 1;
    const parts = ids.map((id) => {
      const it = el.querySelector(`[id="${id}"]`); if (!it) return null;
      const hold = document.createElementNS('http://www.w3.org/2000/svg', 'g'); it.replaceWith(hold); hold.append(it);
      const mine = moves.filter((m) => m.id === id), tracks = {}, turns = loops.filter((l) => l.id === id);
      for (const m of mine) for (const [k, a, b] of m.set) (tracks[k] ||= []).push({ a, b, from: m.from, to: m.to, ease: E[m.ease] || E.both });
      for (const k in tracks) tracks[k].sort((x, y) => x.from - y.from);
      const low = turns.some((l) => l.kind === 'bounce'), hang = turns.some((l) => l.kind === 'swing');
      hold.style.transformBox = 'fill-box'; hold.style.transformOrigin = hang ? '50% 0%' : low ? '50% 100%' : '50% 50%';
      return { hold, tracks, turns, lines: tracks.draw ? strokes(it) : [] };
    }).filter(Boolean);
    parts.forEach((p) => p.lines.forEach((s) => s.setAttribute('pathLength', '1')));
    return (t) => parts.forEach(({ hold, tracks, turns, lines }) => {
      const now = (k, or) => { const all = tracks[k]; if (!all) return or; let v = all[0].a; for (const m of all) if (t >= m.from) v = lerp(m.a, m.b, m.ease(clamp((t - m.from) / (m.to - m.from)))); return v; };
      let x = now('x', 0), y = now('y', 0), turn = now('turn', 0), show = now('show', 1); const k = now('size', 1); let sx = k * now('wide', 1), sy = k * now('high', 1);
      for (const l of turns) {
        // In a film that goes round, every movement has to be back where it began.
        const sec = alone ? S.sec / Math.max(1, Math.round(S.sec / (l.sec || 1.6))) : l.sec || { bounce: 0.9, shadow: 0.9, float: 3, spin: 4, swing: 1.8, pulse: 1.2, wiggle: 0.5, orbit: 4, blink: 1 }[l.kind], p = ((((t - (l.late || 0)) / sec) % 1) + 1) % 1, w = Math.sin(p * 2 * Math.PI), far = l.far;
        if (l.kind === 'bounce') { const h = far ?? 200, q = (p + 0.5) % 1, touch = clamp(1 - Math.min(q, 1 - q) / 0.07); y -= h * 4 * q * (1 - q); sx *= 1 + 0.17 * touch; sy *= 1 - 0.2 * touch; if (!touch) { const fast = Math.abs(1 - 2 * q); sx *= 1 - 0.06 * fast; sy *= 1 + 0.08 * fast; } }
        else if (l.kind === 'float') y += w * (far ?? 14); else if (l.kind === 'spin') turn += p * 360 * Math.sign(far ?? 1); else if (l.kind === 'swing') turn += w * (far ?? 12); else if (l.kind === 'wiggle') turn += w * (far ?? 4);
        else if (l.kind === 'pulse') { const g = 1 + ((far ?? 8) / 100) * (0.5 + 0.5 * w); sx *= g; sy *= g; } else if (l.kind === 'orbit') { x += Math.cos(p * 2 * Math.PI) * (far ?? 60); y += w * (far ?? 60); } else if (l.kind === 'shadow') { const q = (p + 0.5) % 1, g = 1 - 4 * q * (1 - q); sx *= lerp(1 - (far ?? 45) / 100, 1.05, g); sy *= lerp(0.8, 1, g); show *= lerp(0.45, 1, g); } // of something that bounces at the same pace
        else if (l.kind === 'blink') show *= p < 0.6 ? 1 : 0.15;
      }
      hold.style.transform = `translate(${x}px,${y}px) rotate(${turn}deg) scale(${sx},${sy})`;
      hold.style.opacity = show >= 1 ? '' : String(clamp(show));
      if (lines.length) { const d = now('draw', 1); lines.forEach((s, n) => trace(s, clamp(d * lines.length - n))); }
    });
  }

  /** Confetti, snow, sparks and bubbles, each piece where physics would have it at this moment. */
  function shower(cv, S) {
    cv.width = film.w / 2; cv.height = film.h / 2;
    const g = cv.getContext('2d'), W = cv.width, H = cv.height, k = Math.min(W, H) / 100, what = cv.dataset.fx, c = getComputedStyle(cv.parentElement), col = ['--block', '--other', '--fg', '--mid'].map((n) => c.getPropertyValue(n).trim());
    return (t) => {
      g.clearRect(0, 0, W, H);
      const n = what === 'confetti' ? 150 : what === 'snow' ? 110 : what === 'bubbles' ? 34 : 70;
      for (let i = 0; i < n; i++) {
        const a = rand(i), b = rand(i + 500), d = rand(i + 900), e = rand(i + 1300);
        if (what === 'confetti') { const q = t - 0.25 - a * 0.25; if (q < 0) continue; const side = i % 2 ? 1 : -1, x = (side < 0 ? 0 : W) - side * (30 + b * 150) * k * (1 - Math.exp(-1.7 * q)), y = H * 0.94 - (70 + d * 150) * k * (1 - Math.exp(-1.7 * q)) + 26 * k * q * q * (0.5 + e); if (y > H + 9 * k) continue; g.save(); g.translate(x + Math.sin(q * 3 + i) * 2 * k, y); g.rotate(q * (3 + e * 6) * side + i); g.scale(1, Math.cos(q * (5 + d * 7) + i)); g.fillStyle = col[i % 3]; g.fillRect(-1.1 * k, -0.7 * k, 2.2 * k, 1.4 * k); g.restore(); }
        else if (what === 'snow') { const y = ((b + t * (0.05 + d * 0.07)) % 1.06) * H - 0.03 * H; g.globalAlpha = 0.35 + 0.6 * d; g.fillStyle = col[2]; g.beginPath(); g.arc(a * W + Math.sin(t * 0.8 + i) * 2.5 * k, y, (0.25 + d * 0.65) * k, 0, 7); g.fill(); g.globalAlpha = 1; }
        else if (what === 'bubbles') { const y = H * 1.1 - ((b + t * (0.06 + d * 0.06)) % 1.2) * H; g.globalAlpha = 0.5; g.strokeStyle = col[i % 2]; g.lineWidth = 0.35 * k; g.beginPath(); g.arc(a * W + Math.sin(t + i) * 2 * k, y, (1 + d * 3) * k, 0, 7); g.stroke(); g.globalAlpha = 1; }
        else { const life = 1.1 + d, q = ((t + a * life) % life) / life, r = b * 6.28, far = (12 + e * 50) * k * E.out(q); g.globalAlpha = 1 - q; g.strokeStyle = col[i % 2]; g.lineWidth = 0.5 * k; g.beginPath(); g.moveTo(W / 2 + Math.cos(r) * far, H / 2 + Math.sin(r) * far * 0.8); g.lineTo(W / 2 + Math.cos(r) * (far + 3 * k * (1 - q)), H / 2 + Math.sin(r) * (far + 3 * k * (1 - q)) * 0.8); g.stroke(); g.globalAlpha = 1; }
      }
    };
  }

  // --- from one scene to the next ---
  const over = document.createElement('div'); over.className = 'ov'; root.append(over);
  const bands = Array.from({ length: 6 }, () => { const i = document.createElement('i'); over.append(i); return i; });
  function cross(S, old, now, p) {
    const e = E.both(p), W = film.w, H = film.h, far = Math.hypot(W, H) / 2;
    const band = (n, css) => { const b = bands[n]; b.style.cssText = `position:absolute;display:block;${css}`; };
    if (S.cut === 'fade') now.style.opacity = String(E.soft(p));
    else if (S.cut === 'push' || S.cut === 'up') { const a = S.cut === 'up' ? 'Y' : 'X'; now.style.transform = `translate${a}(${(1 - e) * 100}%)`; if (old) old.style.transform = `translate${a}(${-e * 100}%)`; }
    else if (S.cut === 'zoom') { now.style.transform = `scale(${lerp(0.72, 1, E.out(p))})`; now.style.opacity = String(E.soft(clamp(p * 1.6 - 0.3))); if (old) { old.style.transform = `scale(${1 + E.in(p) * 1.4})`; old.style.opacity = String(1 - E.soft(clamp(p * 1.7))); } }
    else if (S.cut === 'circle') { const r = E.both(p) * far * 1.03, lead = E.both(clamp(p * 1.18)) * far * 1.03; now.style.clipPath = `circle(${r}px at 50% 50%)`; band(0, `inset:0;background:${S.a};clip-path:circle(${lead}px at 50% 50%);z-index:0`); over.style.zIndex = '1'; }
    else if (S.cut === 'wipe') { const x = (q) => lerp(-22, 122, q), poly = (q) => `polygon(-1% -1%,${x(q) + 9}% -1%,${x(q) - 9}% 101%,-1% 101%)`; now.style.clipPath = poly(E.both(p)); band(0, `inset:0;background:${S.b};clip-path:${poly(E.both(clamp(p * 1.12)))}`); band(1, `inset:0;background:${S.a};clip-path:${poly(E.both(clamp(p * 1.06)))}`); over.style.zIndex = '1'; }
    else if (S.cut === 'panels' || S.cut === 'slices') {
      const n = 5, up = S.cut === 'panels'; over.style.zIndex = '40'; now.style.visibility = p < 0.5 ? 'hidden' : '';
      for (let i = 0; i < n; i++) { const d = (i / (n - 1)) * 0.3, a = E.soft(clamp((p * 2 - d) / 0.7)), b = E.soft(clamp((p * 2 - 1 - d) / 0.7)), side = up || i % 2 === 0; const [from, to] = side ? [b * 100, 100 - a * 100] : [100 - a * 100, b * 100]; band(i, up ? `left:${(i * 100) / n - 0.05}%;width:${100 / n + 0.1}%;top:0;height:100%;background:${i % 2 ? S.b : S.a};clip-path:inset(${to}% 0 ${from}% 0)` : `top:${(i * 100) / n - 0.05}%;height:${100 / n + 0.1}%;left:0;width:100%;background:${i % 2 ? S.b : S.a};clip-path:inset(0 ${side ? to : from}% 0 ${side ? from : to}%)`); }
    }
  }

  const still = secs.map((s, i) => { s.hidden = false; const f = sweep(s, i); s.hidden = true; return f; }), count = film.scenes.length, alone = count === 1;
  /** The whole picture as it is after t seconds. */
  function at(t) {
    t = film.loop ? ((t % film.seconds) + film.seconds) % film.seconds : clamp(t, 0, film.seconds);
    over.style.zIndex = '-1'; bands.forEach((b) => { b.style.display = 'none'; });
    let now = count - 1;
    while (now > 0 && film.scenes[now].at > t + 1e-6) now--;
    const S = film.scenes[now], first = film.loop && !alone && now === 0, since = t - S.at, p = S.cutLong ? since / S.cutLong : 1, old = p < 1 ? (now ? now - 1 : film.loop && !alone ? count - 1 : -1) : -1;
    secs.forEach((s, i) => { const on = i === now || i === old; if (s.hidden === on) s.hidden = !on; if (on) { s.style.transform = ''; s.style.clipPath = ''; s.style.opacity = ''; s.style.visibility = ''; s.style.zIndex = i === now ? '2' : '0'; } });
    const run = (i, x) => still[i].forEach((f) => f(x));
    if (old >= 0) run(old, film.scenes[old].sec + since - film.scenes[old].cutLong * 0.45);
    run(now, since - S.cutLong * 0.45 + (alone && film.loop ? 60 * film.seconds : 0));
    if (p < 1 || first && p < 1) cross(S, old >= 0 ? secs[old] : null, secs[now], clamp(p));
    return true;
  }
  at(0);
  return { at, seconds: film.seconds };
}

/** Runs once before that: the typefaces are there, and each of Bob's drawings is cut to what can be seen of it. @returns [viewBox] */
async function cropped() {
  await Promise.all([...document.fonts].map((f) => f.load().catch(() => {})));
  const out = [], N = 250, cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
  cv.width = cv.height = N;
  for (const el of document.querySelectorAll('[data-crop]')) {
    const img = new Image(), copy = el.cloneNode(true);
    copy.setAttribute('width', N); copy.setAttribute('height', N); copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    let box = el.getAttribute('viewBox');
    try {
      img.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
      await img.decode();
      g.clearRect(0, 0, N, N); g.drawImage(img, 0, 0, N, N);
      const { data } = g.getImageData(0, 0, N, N); let x0 = N, y0 = N, x1 = -1, y1 = -1;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (data[(y * N + x) * 4 + 3] > 24) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      if (x1 > x0) { const [X, Y, W, H] = box.split(/[\s,]+/).map(Number), k = W / N, q = H / N; box = [X + (x0 - 1) * k, Y + (y0 - 1) * q, (x1 - x0 + 3) * k, (y1 - y0 + 3) * q].map((v) => Math.round(v * 10) / 10).join(' '); }
    } catch { /* then it stays as it was painted */ }
    out.push(box);
  }
  return out;
}

module.exports = { player, cropped };
