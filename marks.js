// The marks on a page that somebody is reading. Injected like page.js, and only into a page that page.js has just read
// and found to be no private one. The words get their color through the browser's own highlights, which change nothing in
// the page; signs and the counter live in one closed layer of their own. Nobody but the reader sees any of it.
'use strict';

function marksOnPage(request) {
  const { op, origin, url, doc } = request;
  const stale = { code: 'STALE', error: 'The page changed. Ask Bob to read it again.' };
  const denied = { code: 'BLOCKED', error: 'That page cannot be marked.' };
  const reader = globalThis[Symbol.for('bob.browser.current')], key = Symbol.for('bob.browser.marks');
  if (window !== window.top || origin !== location.origin || url !== location.href || !document.body || reader?.doc !== doc || reader?.url !== url) return stale;
  if (!globalThis.CSS?.highlights || typeof Highlight !== 'function') return { code: 'OLD', error: 'This browser cannot mark words yet.' };

  const LETTERS = 150000, BLOCKS = 6000;
  const skip = 'script,style,template,noscript,iframe,object,embed,svg,canvas,video,audio,math,pre,select,option,button,input,textarea,[contenteditable]:not([contenteditable="false"]),[role=button],[role=textbox],[role=searchbox],[role=menu],[role=menubar],[role=toolbar],[role=tablist],[hidden],[inert],[aria-hidden="true"]';
  const beside = 'nav,aside,footer,[role=navigation],[role=banner],[role=contentinfo],[role=complementary],[role=search],[role=dialog],[role=alertdialog]';
  const secret = /\b(?:\d[ -]?){13,19}\b|\b(?:password|passcode|verification code|one.time code|api key|access token)\s*[:=]\s*\S/i;

  if (op === 'text') {
    globalThis[key]?.close?.();
    const seen = (el) => !el.checkVisibility || el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    const amount = (el) => [...el.querySelectorAll('p,li,blockquote')].reduce((n, p) => n + (p.closest(beside) || !seen(p) ? 0 : p.textContent.length), 0);
    // What the page itself calls its article, if most of its text is in there. Else all of it, without menus and the foot.
    const all = amount(document.body), parts = [...document.querySelectorAll('article,main,[role=main]')].slice(0, 60).map((el) => [el, amount(el)]).filter(([, n]) => n > 400 && n > all * 0.6);
    const root = parts.sort((a, b) => a[1] - b[1])[0]?.[0] || document.body;
    const boxes = new Map(), nodes = [], blocks = [];
    const boxOf = (el) => {
      if (boxes.has(el)) return boxes.get(el);
      const flat = el !== root && /^(?:inline|contents|ruby)/.test(getComputedStyle(el).display) && getComputedStyle(el).display !== 'inline-block';
      const box = flat && el.parentElement ? boxOf(el.parentElement) : el;
      boxes.set(el, box);
      return box;
    };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode(node) {
      if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
      if (node.matches(skip) || node.matches(beside) || (node.matches('header') && !node.closest('article,main'))) return NodeFilter.FILTER_REJECT;
      return node.matches('br') ? NodeFilter.FILTER_ACCEPT : seen(node) || getComputedStyle(node).display === 'contents' ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_REJECT;
    } });
    let now = null, letters = 0, breaks = 0, cut = false;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType !== Node.TEXT_NODE) { breaks++; if (now?.text && !now.text.endsWith(' ')) now.gap = true; continue; }
      const data = node.data, box = boxOf(node.parentElement);
      if (!data.trim()) { if (now?.box === box && now.text) now.gap = true; continue; }
      if (letters > LETTERS || blocks.length >= BLOCKS) { cut = true; break; }
      if (now?.box !== box || breaks > 1) blocks.push(now = { box, text: '', node: [], at: [], link: 0, gap: false });
      breaks = 0;
      const id = nodes.push(node) - 1, linked = !!node.parentElement.closest('a[href]'), was = now.text.length;
      for (let i = 0; i < data.length; i++) {
        if (/\s/.test(data[i])) { now.gap = true; continue; }
        // Letters nobody sees, and those that turn the order of the others around.
        if (/[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\x00-\x08\x0e-\x1f\x7f-\x9f]/.test(data[i])) continue;
        if (now.gap && now.text) now.text += ' ', now.node.push(-1), now.at.push(0);
        now.gap = false;
        now.text += data[i], now.node.push(id), now.at.push(i);
      }
      if (linked) now.link += now.text.length - was;
      letters += now.text.length - was;
    }
    // Bob puts what comes from outside between <<< and >>>, so a page must not be able to write these itself. Letter for
    // letter, so that every place in a block stays the same; what is kept here for finding the words is not touched.
    const calmed = (s) => s.replace(/<{3,}/g, (m) => '‹'.repeat(m.length)).replace(/>{3,}/g, (m) => '›'.repeat(m.length));
    const hidden = /[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\x00-\x1f\x7f-\x9f]/g;
    const head = (el) => !!el.closest('h1,h2,h3,h4,h5,h6,[role=heading],legend,caption,dt,th');
    const good = blocks.filter((b) => b.text.length > 1 && !secret.test(b.text) && !(b.link > b.text.length * 0.7 && !/[.!?]["”’)]*$/.test(b.text)));
    globalThis[key] = { doc, url, nodes, blocks: good, root };
    return { ok: true, url: location.href, title: calmed(document.title.replace(hidden, '').slice(0, 300)), lang: (document.documentElement.lang || '').slice(0, 12), cut, blocks: good.map((b) => [head(b.box) ? 'h' : 'p', calmed(b.text)]) };
  }
  if (op !== 'mark') return denied;

  const held = globalThis[key];
  if (!held?.blocks || held.doc !== doc || held.url !== url) return stale;
  const { nodes, blocks, root } = held;
  const SIGNS = { 0: ['Main point', 'M8 3.2l1.5 3 3.3.5-2.4 2.3.6 3.3L8 10.7l-3 1.6.6-3.3L3.2 6.7l3.3-.5z'], 1: ['Number or date', 'M6.7 3.5 5.7 12.5M10.3 3.5 9.3 12.5M3.5 6.3h9M3.2 9.7h9'], 2: ['Answer to your question', 'M3.7 8.3l2.9 2.9 5.7-6.2'], 3: ['Speaks against it', 'M8 3.8v5M8 11.7v.3'] };
  // Exactly the words that were read, letter by letter, or no mark at all.
  const spans = [];
  let gone = 0;
  for (const [b, s, e, kind, mask, n] of request.marks) {
    const block = blocks[b];
    let ok = !!block && e <= block.text.length && s < e && block.node[s] >= 0 && block.node[e - 1] >= 0 && !!SIGNS[kind];
    for (let i = s; ok && i < e; i++) {
      const node = nodes[block.node[i]];
      if (node && (!node.isConnected || node.data[block.at[i]] !== block.text[i])) ok = false;
    }
    if (!ok) { gone++; continue; }
    const range = document.createRange();
    range.setStart(nodes[block.node[s]], block.at[s]);
    range.setEnd(nodes[block.node[e - 1]], block.at[e - 1] + 1);
    spans.push({ n, kind, mask, range, el: nodes[block.node[s]].parentElement, first: nodes[block.node[s]], pieces: [...new Set(block.node.slice(s, e))].filter((i) => i >= 0).map((i) => [nodes[i], nodes[i].data]) });
  }
  if (!spans.length || gone > request.marks.length / 4) return stale;

  const VIEWS = { less: 1, normal: 2, more: 4, main: 8, number: 16, answer: 32, against: 64 };
  const id = doc, runtime = globalThis.browser?.runtime || globalThis.chrome?.runtime;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The color of the letters tells whether they stand on something light or dark, whatever that is made of.
  const dark = (el) => {
    const [r, g, b] = (getComputedStyle(el).color.match(/[\d.]+/g) || [0, 0, 0]).map(Number);
    return 0.299 * r + 0.587 * g + 0.114 * b > 140;
  };
  for (const span of spans) span.dark = dark(span.el);

  const host = document.createElement('div');
  host.style.cssText = 'all:initial!important;position:absolute!important;left:0!important;top:0!important;width:0!important;height:0!important;z-index:2147483646!important';
  const shadow = host.attachShadow({ mode: 'closed' });
  const make = (tag, css, into = shadow) => { const el = document.createElement(tag); el.style.cssText = css; into.append(el); return el; };
  const glyph = (kind, size, into) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'display:block;width:' + size + 'px;height:' + size + 'px';
    path.setAttribute('d', SIGNS[kind][1]);
    path.style.cssText = kind === 0 ? 'fill:currentColor' : 'fill:none;stroke:currentColor;stroke-width:' + (kind === 1 ? 1.4 : 2) + ';stroke-linecap:round;stroke-linejoin:round';
    svg.append(path);
    into.append(svg);
    return svg;
  };
  const FONT = '"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif';
  const tint = (kind, night) => (kind === 3 ? (night ? ['#8db8ff', '#0b1b36'] : ['#2f62b8', '#ffffff']) : night ? ['#ffcf66', '#2b1d00'] : ['#8a5a00', '#ffffff']);
  const layer = make('div', 'position:absolute;left:0;top:0');
  for (const span of spans) {
    const [back, front] = tint(span.kind, span.dark);
    span.sign = make('div', 'position:absolute;display:none;box-sizing:border-box;width:16px;height:16px;border-radius:50%;align-items:center;justify-content:center;pointer-events:auto;cursor:pointer;background:' + back + ';color:' + front + ';transition:transform .16s', layer);
    span.sign.setAttribute('role', 'img');
    span.sign.setAttribute('aria-label', SIGNS[span.kind][0]);
    span.sign.title = SIGNS[span.kind][0];
    glyph(span.kind, 12, span.sign);
    span.sign.addEventListener('click', (event) => { if (event.isTrusted) go(list.indexOf(span), false); });
  }

  // The counter at the edge.
  const night = dark(document.body), ink = night ? '#f2f3f7' : '#1d2230', soft = night ? '#b3b8c6' : '#555c6e', line = night ? 'rgba(255,255,255,.16)' : 'rgba(20,28,50,.13)';
  const bar = make('div', 'position:fixed;box-sizing:border-box;padding:5px;border-radius:18px;display:flex;align-items:center;gap:1px;' +
    'background:' + (night ? 'rgba(32,35,46,.96)' : 'rgba(255,255,255,.97)') + ';color:' + ink + ';border:1px solid ' + line + ';box-shadow:0 10px 30px rgba(8,16,40,' + (night ? '.5' : '.18') + ');font:600 13px/1.2 ' + FONT + ';pointer-events:auto;user-select:none');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Bob’s marks');
  const button = (label, d, run, size = 34) => {
    const el = make('button', 'all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:46px;height:' + size + 'px;flex:none;border-radius:12px;cursor:pointer;color:' + soft, bar);
    el.type = 'button';
    el.title = label;
    el.setAttribute('aria-label', label);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.style.cssText = 'width:16px;height:16px;display:block';
    path.setAttribute('d', d);
    path.style.cssText = 'fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round';
    svg.append(path);
    el.append(svg);
    const lit = (on) => { el.style.background = on ? (night ? 'rgba(255,255,255,.1)' : 'rgba(20,28,50,.07)') : 'transparent'; };
    el.addEventListener('pointerenter', () => lit(true));
    el.addEventListener('pointerleave', () => lit(false));
    el.addEventListener('focus', () => { el.style.outline = el.matches(':focus-visible') ? '2px solid ' + (night ? '#8db8ff' : '#176cda') : 'none'; });
    el.addEventListener('blur', () => { el.style.outline = 'none'; });
    el.addEventListener('click', (event) => { if (event.isTrusted) run(); });
    return el;
  };
  button('Mark before (Up)', 'M3.5 10l4.5-4.5 4.5 4.5', () => go(at < 0 ? near(-1) : at - 1));
  const count = make('div', 'text-align:center;padding:3px 0 4px;min-height:34px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-variant-numeric:tabular-nums', bar);
  const big = make('div', 'font:700 16px/1.15 ' + FONT + ';color:' + ink, count), small = make('div', 'font:500 11.5px/1.2 ' + FONT + ';color:' + soft, count);
  button('Next mark (Down)', 'M3.5 6l4.5 4.5L12.5 6', () => go(at < 0 ? near(1) : at + 1));
  const rule = make('div', 'flex:none;background:' + line, bar);
  const fewer = button('Fewer marks', 'M4 8h8', () => step(-1), 26), further = button('More marks', 'M4 8h8M8 4v8', () => step(1), 26);
  button('Take the marks away (Escape)', 'M4.5 4.5l7 7M11.5 4.5l-7 7', () => close(), 26);
  /** At the edge, beside the text. Where there is no room beside it, at the foot. */
  function settle() {
    const flat = innerWidth < 640;
    Object.assign(bar.style, flat ? { left: '50%', right: 'auto', top: 'auto', bottom: '14px', transform: 'translateX(-50%)', flexDirection: 'row', width: 'auto' } :
      { left: 'auto', right: '12px', top: '50%', bottom: 'auto', transform: 'translateY(-50%)', flexDirection: 'column', width: '58px' });
    Object.assign(rule.style, flat ? { width: '1px', height: '24px', margin: '0 4px' } : { width: '26px', height: '1px', margin: '4px 0' });
    Object.assign(count.style, flat ? { flexDirection: 'row', gap: '5px', padding: '0 6px', whiteSpace: 'nowrap', minWidth: '58px' } : { flexDirection: 'column', gap: '0', padding: '3px 0 4px', whiteSpace: 'normal', minWidth: '0' });
    for (const el of bar.querySelectorAll('button')) el.style.width = flat ? '36px' : '46px';
    later();
  }
  const live = make('div', 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap', bar);
  live.setAttribute('role', 'status');

  let view = VIEWS[request.view] ? request.view : 'normal', list = [], at = -1, closed = false, due = 0;
  const color = new Map([['bob-main', new Highlight()], ['bob-against', new Highlight()], ['bob-main-night', new Highlight()], ['bob-against-night', new Highlight()], ['bob-now', new Highlight()], ['bob-now-night', new Highlight()]]);
  for (const [name, paint] of color) { paint.priority = name.startsWith('bob-now') ? 2 : 1; CSS.highlights.set(name, paint); }
  function draw() {
    const was = list[at];
    list = spans.filter((s) => !s.lost && s.mask & VIEWS[view]);
    at = was ? list.indexOf(was) : -1;
    for (const paint of color.values()) paint.clear();
    for (const s of spans) s.sign.style.display = list.includes(s) ? 'flex' : 'none';
    for (const s of list) color.get((s.kind === 3 ? 'bob-against' : 'bob-main') + (s.dark ? '-night' : '')).add(s.range);
    if (list[at]) color.get('bob-now' + (list[at].dark ? '-night' : '')).add(list[at].range);
    big.textContent = at < 0 ? String(list.length) : String(at + 1);
    small.textContent = at < 0 ? (list.length === 1 ? 'mark' : 'marks') : 'of ' + list.length;
    const steps = Object.keys(VIEWS).slice(0, 3).map((v) => spans.filter((s) => !s.lost && s.mask & VIEWS[v]).length), i = ['less', 'normal', 'more'].indexOf(view);
    for (const [el, can] of [[fewer, i > 0], [further, i < 0 || steps.slice(i + 1).some((n) => n > steps[i])]]) { el.style.opacity = can ? '1' : '.35'; el.setAttribute('aria-disabled', String(!can)); }
    place();
  }
  /** Beside the line where the marked words begin. In the margin if there is room, else on the corner of the first letter. */
  function place() {
    const zero = host.getBoundingClientRect(), taken = [];
    for (const s of list) {
      const r = [...s.range.getClientRects()].find((q) => q.width > 0 && q.height > 0);
      if (!r || hidden(s.el, r)) { s.sign.style.visibility = 'hidden'; continue; }
      const box = blockOf(s.el).getBoundingClientRect(), margin = Math.max(box.left - 23, 0), roomy = box.left >= 21;
      let x = roomy ? margin : r.left - 7, y = roomy ? r.top + r.height / 2 - 8 : r.top - 9;
      while (taken.some(([a, b]) => Math.abs(a - x) < 15 && Math.abs(b - y) < 18)) y += 19;
      taken.push([x, y]);
      s.sign.style.visibility = 'visible';
      s.sign.style.left = Math.round(x - zero.left) + 'px';
      s.sign.style.top = Math.round(y - zero.top) + 'px';
      s.sign.style.transform = s === list[at] ? 'scale(1.25)' : 'none';
    }
  }
  function blockOf(el) { while (el.parentElement && /^(?:inline|contents)/.test(getComputedStyle(el).display)) el = el.parentElement; return el; }
  /** Scrolled away inside a box of the page's own: its sign must not float beside something else. */
  function hidden(el, r) {
    for (let box = el; box && box !== document.body && box !== document.documentElement; box = box.parentElement) {
      if (box.scrollHeight <= box.clientHeight + 1 || !/auto|scroll|hidden|clip/.test(getComputedStyle(box).overflowY)) continue;
      const edge = box.getBoundingClientRect();
      if (r.bottom < edge.top + 4 || r.top > edge.bottom - 4) return true;
    }
    return !el.isConnected;
  }
  const later = () => { if (!due) due = requestAnimationFrame(() => { due = 0; if (!closed) place(); }); };
  const top = (s) => s.range.getBoundingClientRect().top;
  /** The first press goes to where they are reading, not back to the beginning. */
  function near(way) {
    if (way > 0) { const i = list.findIndex((s) => top(s) >= 0); return i < 0 ? list.length - 1 : i; }
    const i = list.findLastIndex((s) => top(s) < innerHeight); return i < 0 ? 0 : i;
  }
  function go(to, scroll = true) {
    if (!list.length) return;
    at = Math.max(0, Math.min(list.length - 1, to));
    draw();
    const s = list[at], r = s.range.getBoundingClientRect();
    if (scroll) {
      // The boxes around it first, then the page: a third of the way down is where one reads.
      if (hidden(s.el, r)) s.el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const now = s.range.getBoundingClientRect(), wish = innerHeight * 0.33;
      if (now.top < innerHeight * 0.12 || now.bottom > innerHeight * 0.86) window.scrollBy({ top: now.top - wish, behavior: calm() ? 'instant' : 'smooth' });
    }
    live.textContent = (at + 1) + ' of ' + list.length + ', ' + SIGNS[s.kind][0] + ': ' + s.range.toString().replace(/\s+/g, ' ').trim().slice(0, 400);
  }
  function step(way) {
    const names = ['less', 'normal', 'more'], i = names.indexOf(view);
    const to = i < 0 ? 1 : Math.max(0, Math.min(2, i + way));
    if (names[to] !== view) show(names[to]);
  }
  function show(name) { view = name; draw(); live.textContent = list.length + (list.length === 1 ? ' mark' : ' marks'); }
  const status = () => ({ ok: true, view, at: at + 1, of: list.length, n: list.map((s) => s.n), now: list[at]?.n || 0 });

  function keys(event) {
    if (!event.isTrusted || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.isComposing) return;
    const deep = event.composedPath?.()[0], el = deep instanceof Element ? deep : document.activeElement;
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); return close(); }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key) || !list.length) return;
    // In a field, a list or a menu the arrows belong to that.
    if (el?.closest?.('input,textarea,select,video,audio,[contenteditable]:not([contenteditable="false"]),[role=listbox],[role=menu],[role=menubar],[role=grid],[role=tree],[role=slider],[role=spinbutton],[role=combobox],[role=radiogroup],[role=tablist]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    go(at < 0 ? near(event.key === 'ArrowDown' ? 1 : -1) : at + (event.key === 'ArrowDown' ? 1 : -1));
  }
  /** The text has changed under a mark: that mark goes, the others stay. */
  function check() {
    let lost = false;
    for (const s of spans) if (!s.lost && s.pieces.some(([node, data]) => !node.isConnected || node.data !== data)) lost = s.lost = true;
    if (location.href.split('#')[0] !== url.split('#')[0] || spans.every((s) => s.lost)) return close();
    if (!host.isConnected) document.documentElement.append(host);
    if (lost) draw(); else later();
  }
  let waiting = 0;
  const watch = new MutationObserver((all) => {
    if (all.every((m) => host.contains(m.target)) || waiting) return;
    waiting = setTimeout(() => { waiting = 0; if (!closed) check(); }, 120);
  });
  const sizes = new ResizeObserver(later);
  function heard(message, sender, reply) {
    if (message?.type !== 'marks' || message.id !== id) return;
    const { act } = message;
    if (act === 'clear') close();
    else if (act === 'next') go(at < 0 ? near(1) : at + 1);
    else if (act === 'back') go(at < 0 ? near(-1) : at - 1);
    else if (Object.hasOwn(VIEWS, act)) show(act);
    reply(status());
  }
  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(waiting);
    watch.disconnect();
    sizes.disconnect();
    for (const [name, paint] of color) if (CSS.highlights.get(name) === paint) CSS.highlights.delete(name);
    host.remove();
    window.removeEventListener('keydown', keys, true);
    window.removeEventListener('pagehide', close);
    window.removeEventListener('resize', settle);
    document.removeEventListener('scroll', later, true);
    document.removeEventListener('load', later, true);
    runtime?.onMessage?.removeListener(heard);
    list = [];
    if (globalThis[key]?.close === close) delete globalThis[key];
  }
  document.documentElement.append(host);
  settle();
  window.addEventListener('resize', settle);
  watch.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  sizes.observe(document.body);
  sizes.observe(root);
  window.addEventListener('keydown', keys, true);
  window.addEventListener('pagehide', close, { once: true });
  document.addEventListener('scroll', later, true);
  document.addEventListener('load', later, true);
  runtime?.onMessage?.addListener(heard);
  globalThis[key] = { doc, url, close, status };
  draw();
  if (!calm() && bar.animate) bar.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'cubic-bezier(0.22,1,0.36,1)' });
  return status();
}

// Two colors and no more: what matters, and what speaks against it. Each has a sign as well.
const MARK_STYLES = `
::highlight(bob-main) { background-color: #ffe7a0; }
::highlight(bob-against) { background-color: #cfe0ff; }
::highlight(bob-main-night) { background-color: rgba(255, 196, 64, .3); }
::highlight(bob-against-night) { background-color: rgba(110, 165, 255, .36); }
::highlight(bob-now) { text-decoration: underline 2px #8a5a00; }
::highlight(bob-now-night) { text-decoration: underline 2px #ffcf66; }
@media print {
  ::highlight(bob-main), ::highlight(bob-against), ::highlight(bob-main-night), ::highlight(bob-against-night) { background-color: transparent; }
}
`;

if (typeof module !== 'undefined') module.exports = { marksOnPage, MARK_STYLES };
