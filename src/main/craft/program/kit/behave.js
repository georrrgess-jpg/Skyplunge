/* What moves on the page and what is always needed: signs, small charts, a word at the bottom of the window, what is kept. */
(() => {
  'use strict';
  const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)'), SVG = 'http://www.w3.org/2000/svg';
  root.classList.add('js');
  const load = (key, other) => { try { const v = localStorage.getItem(key); return v === null ? other : JSON.parse(v); } catch { return other; } };
  const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
  const icon = (name) => { const i = document.createElement('i'); i.dataset.icon = name; i.setAttribute('aria-hidden', 'true'); dress(i); return i; };
  const dress = (i) => { if (i.dataset.icon !== i.kitIcon) { i.kitIcon = i.dataset.icon; i.innerHTML = ICONS[i.dataset.icon] || ''; if (!i.hasAttribute('aria-label')) i.setAttribute('aria-hidden', 'true'); } };

  /** A word at the bottom of the window; with `undo` also a button that takes it back. */
  function toast(text, { undo, label = 'Undo', ms = undo ? 7000 : 3200 } = {}) {
    let box = document.querySelector('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); document.body.append(box); }
    const t = document.createElement('div'), words = document.createElement('span');
    t.className = 'toast'; words.textContent = text; t.append(words);
    if (undo) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = () => { t.remove(); undo(); }; t.append(b); }
    box.replaceChildren(t);
    setTimeout(() => t.remove(), ms);
  }
  /** Changes the page so that what is there before melts into what comes after. */
  function change(work) { if (calm.matches || !document.startViewTransition || document.hidden) return work(); document.startViewTransition(work); }
  /** Lets a number run to its new value; everything else in the text stays. */
  function count(el, to, { ms = 900, digits = 0 } = {}) {
    const from = Number(el.dataset.now) || 0, write = (v) => { el.textContent = (el.dataset.pre || '') + v.toLocaleString(root.lang || undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits }) + (el.dataset.post || ''); };
    el.dataset.now = to; cancelAnimationFrame(el.kitCount);
    if (calm.matches || document.hidden || from === to) return write(to);
    const begun = performance.now(), go = (now) => { const p = Math.min(1, Math.max(0, now - begun) / ms); write(from + (to - from) * (1 - (1 - p) ** 4)); if (p < 1) el.kitCount = requestAnimationFrame(go); };
    write(from); el.kitCount = requestAnimationFrame(go);
  }

  const make = (tag, at, ...kids) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); e.append(...kids); return e; };
  /** data-chart="bars" or "line", data-values="Mon 3, Tue 5", and if wanted data-goal, data-unit and data-on (the one that matters). */
  function chart(el) {
    const values = (el.dataset.values || '').split(/\s*[,;]\s*/).map((s) => /^(.*?)[\s:]*(-?\d+(?:\.\d+)?)$/.exec(s.trim())).filter(Boolean).map((m) => [m[1], Number(m[2])]);
    if (!values.length) return el.replaceChildren();
    const goal = Number(el.dataset.goal) || 0, unit = el.dataset.unit || '', W = Math.max(280, Math.round(el.clientWidth) || 560), H = Number(el.dataset.high) || Math.round(Math.max(170, Math.min(300, W * .42))), top = Math.max(goal, ...values.map((v) => v[1]), 0) || 1, low = Math.min(0, ...values.map((v) => v[1])), y = (v) => 22 + (H - 50) * (1 - (v - low) / (top - low)), step = W / values.length, line = el.dataset.chart === 'line';
    const svg = make('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${el.getAttribute('aria-label') || 'Chart'}: ${values.map(([n, v]) => `${n} ${v}${unit && ` ${unit}`}`).join(', ')}` }), show = (v) => v.toLocaleString(root.lang || undefined), skip = Math.ceil(values.length / (W / 46));
    svg.append(make('line', { class: 'g', x1: 0, x2: W, y1: y(0), y2: y(0) }));
    if (goal) svg.append(make('line', { class: 'goal', x1: 4, x2: W - 4, y1: y(goal), y2: y(goal) }));
    if (line) {
      const at = values.map(([, v], i) => `${((i + .5) * step).toFixed(1)} ${y(v).toFixed(1)}`);
      svg.append(make('path', { class: 'a', d: `M${at[0].split(' ')[0]} ${y(0)}L${at.join('L')}L${at.at(-1).split(' ')[0]} ${y(0)}Z` }), make('path', { class: 'l', pathLength: 1, d: `M${at.join('L')}` }));
    }
    values.forEach(([name, v], i) => {
      const x = (i + .5) * step, w = Math.min(step * .62, 64), on = el.dataset.on ? el.dataset.on === name : i === values.length - 1, g = make('g', {}, make('title', {}, `${name}: ${show(v)} ${unit}`));
      if (!line) g.append(make('rect', { class: `b${on ? ' on' : ''}`, x: x - w / 2, y: Math.min(y(v), y(0)), width: w, height: Math.max(v ? 3 : 0, Math.abs(y(0) - y(v))), rx: Math.min(6, w / 4), style: `animation-delay:${i * 45}ms` }));
      else if (on) g.append(make('circle', { cx: x, cy: y(v), r: 6, fill: 'var(--accent)' }));
      if ((!line && step > 26) || (line && on)) g.append(make('text', { class: 'v', x, y: Math.min(y(v), y(0)) - 9, 'text-anchor': 'middle' }, show(v)));
      if (i % skip === 0) g.append(make('text', { x, y: H - 6, 'text-anchor': 'middle' }, name));
      svg.append(g);
    });
    el.classList.toggle('still', !!el.kitDrawn); el.kitDrawn = true;
    el.replaceChildren(svg);
  }

  const seen = 'IntersectionObserver' in window ? new IntersectionObserver((all) => { for (const { target, isIntersecting } of all) if (isIntersecting) { seen.unobserve(target); arrive(target); } }, { threshold: .12, rootMargin: '0px 0px -5% 0px' }) : null;
  const arrive = (el) => { if (el.dataset.count !== undefined) { const m = /^(\D*)([\d.,\s]*\d)(.*)$/s.exec(el.textContent), n = m && Number(m[2].replace(/[,\s](?=\d{3})/g, '')); if (m && Number.isFinite(n)) { el.dataset.pre = m[1]; el.dataset.post = m[3]; count(el, n, { digits: (m[2].split('.')[1] || '').length }); } } el.classList.add('in'); };
  /** Everything in `from` that asks for the kit; what a script adds later is found by itself. */
  function look(from) {
    const all = (s) => [...(from.matches?.(s) ? [from] : []), ...from.querySelectorAll(s)];
    all('[data-icon]').forEach(dress);
    all('[data-chart]').forEach((el) => { if (!el.kitDrawn) { chart(el); new ResizeObserver(() => { if (Math.abs(el.clientWidth - (el.kitWide || 0)) > 20) { el.kitWide = el.clientWidth; chart(el); } }).observe(el); } });
    all('[data-in]:not(.in), [data-count]').forEach((el) => { if (el.kitSeen) return; el.kitSeen = true; if (el.dataset.in === 'each') [...el.children].forEach((c, i) => c.style.setProperty('--n', i)); if (seen) seen.observe(el); else el.classList.add('in'); });
  }
  const theme = () => { const t = load('kit-theme', ''); if (t) root.dataset.theme = t; };
  theme();
  function begin() {
    const nav = document.querySelector('.top nav');
    if (nav && nav.querySelectorAll('a').length > 2 && !document.querySelector('.menu')) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'menu icon plain'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'Menu');
      b.innerHTML = '<svg viewBox="0 0 24 24" width="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
      const open = (yes) => b.setAttribute('aria-expanded', String(yes));
      b.onclick = () => open(b.getAttribute('aria-expanded') !== 'true');
      nav.before(b); nav.addEventListener('click', () => open(false));
      addEventListener('keydown', (e) => { if (e.key === 'Escape' && b.getAttribute('aria-expanded') === 'true') { open(false); b.focus(); } });
      addEventListener('click', (e) => { if (!e.target.closest('.top')) open(false); });
    }
    for (const b of document.querySelectorAll('[data-theme-switch]')) b.addEventListener('click', () => { const dark = root.dataset.theme ? root.dataset.theme === 'dark' : getComputedStyle(root).colorScheme.includes('dark'); change(() => { root.dataset.theme = dark ? 'light' : 'dark'; }); save('kit-theme', dark ? 'light' : 'dark'); });
    look(document.body);
    new MutationObserver((all) => { for (const m of all) { if (m.type === 'childList') m.addedNodes.forEach((n) => n.nodeType === 1 && !(n instanceof SVGElement) && look(n)); else if (m.attributeName === 'data-icon') dress(m.target); else if (m.target.kitDrawn) chart(m.target); } }).observe(document.body, { childList: true, subtree: true, attributeFilter: ['data-icon', 'data-values', 'data-goal', 'data-on'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin); else begin();
  window.kit = { load, save, toast, change, count, icon };
})();
