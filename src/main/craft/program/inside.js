'use strict';
// What is asked of a page from the inside. Every function here is sent into the page as text, so it can only use what it brings
// along itself. Nothing of it stays there: the finished program knows nothing of Bob.

/** Runs before anything of the page: boxes that would wait for a person are answered, and written down. */
function before() {
  const seen = (window.__bob = { said: [], saves: [], opened: [] });
  const note = (kind, text) => { if (seen.said.length < 40) seen.said.push(`${kind}: ${String(text ?? '').slice(0, 120)}`); };
  window.alert = (t) => note('alert', t);
  window.confirm = (t) => (note('confirm', t), true);
  window.prompt = (t, d) => (note('prompt', t), d || 'Test');
  window.print = () => note('print', document.title);
  window.open = (u) => (seen.opened.push(String(u)), null);
  // The clipboard is the user's: a button “Copy” that Bob presses leaves in it what was there.
  const command = Document.prototype.execCommand;
  Object.defineProperty(Document.prototype, 'execCommand', { value(name, ...more) { if (/^(?:copy|cut)$/i.test(name = String(name))) { seen.saves.push(name.toLowerCase()); return true; } return command.call(this, name, ...more); } });
  if (navigator.clipboard) for (const k of ['write', 'writeText']) Object.defineProperty(Clipboard.prototype, k, { value: async () => { seen.saves.push('copy'); } });
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download')) seen.saves.push(this.download || this.href.slice(0, 80)); else click.call(this); };
}

/** What can be seen to be wrong with a page as it stands. */
function audit({ phone }) {
  const out = { overflow: [], contrast: [], nameless: [], unlabelled: [], noalt: [], tiny: [], small: [], covered: [], cut: [] };
  const wide = document.documentElement.clientWidth, css = (e) => getComputedStyle(e);
  const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (e.checkVisibility ? e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : true); };
  const name = (e) => {
    const by = (e.getAttribute('aria-labelledby') || '').split(/\s+/).map((id) => id && document.getElementById(id)?.textContent).filter(Boolean).join(' ');
    return (by || e.getAttribute('aria-label') || e.innerText || e.textContent || e.value || e.title || [...e.querySelectorAll('img[alt],svg title,[aria-label]')].map((x) => x.alt || x.getAttribute('aria-label') || x.textContent).join(' ') || '').trim();
  };
  const which = (e) => {
    const words = (e.innerText || e.value || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return `<${e.tagName.toLowerCase()}${e.id ? ` id="${e.id}"` : typeof e.className === 'string' && e.className ? ` class="${e.className.slice(0, 40)}"` : ''}>${words ? ` “${words}”` : ''}`;
  };
  const add = (list, what) => { if (list.length < 8 && !list.includes(what)) list.push(what); };

  const all = [...document.body.querySelectorAll('*')].slice(0, 6000);
  // Wider than the window: only what really sticks out and is not in a box that scrolls or cuts it off.
  if (document.documentElement.scrollWidth > wide + 1) {
    for (const e of all) {
      const r = e.getBoundingClientRect();
      if (r.right + scrollX <= wide + 1 || !r.width || !shown(e)) continue;
      let up = e.parentElement, held = false;
      for (; up && up !== document.body; up = up.parentElement) if (css(up).overflowX !== 'visible') { held = true; break; }
      if (!held && ![...e.children].some((c) => c.getBoundingClientRect().right + scrollX > wide + 1)) add(out.overflow, `${which(e)} ends at ${Math.round(r.right + scrollX)}px of ${wide}px`);
    }
    if (!out.overflow.length) out.overflow.push(`the page is ${document.documentElement.scrollWidth}px wide in a window of ${wide}px`);
  }

  // Contrast, as the WCAG count it; where a picture or a gradient is behind the words nobody can tell from here.
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const memo = new Map();
  const rgb = (c) => {
    if (!memo.has(c)) { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = '#000'; canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data; memo.set(c, [r, g, b, a / 255]); }
    return memo.get(c);
  };
  const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];
  const light = ([r, g, b]) => { const f = (x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ground = (e) => {
    const layers = [];
    for (let up = e; up; up = up.parentElement) {
      const s = css(up);
      if (s.backgroundImage !== 'none' || Number(s.opacity) < 1 || s.mixBlendMode !== 'normal') return null;
      const c = rgb(s.backgroundColor);
      if (c[3]) layers.push(c);
      if (c[3] === 1) break;
      if (['absolute', 'fixed'].includes(s.position) && c[3] < 1) return null; // what lies under it is not its parent
    }
    return layers.reduceRight((under, c) => over(c, under), css(document.documentElement).colorScheme.includes('dark') && matchMedia('(prefers-color-scheme: dark)').matches ? [18, 18, 18, 1] : [255, 255, 255, 1]);
  };
  for (const e of all) {
    const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join('').trim();
    if (!own || !shown(e) || ['SCRIPT', 'STYLE', 'OPTION', 'NOSCRIPT'].includes(e.tagName) || e.closest('svg,[aria-hidden="true"],[inert]') || e.disabled || e.closest('[disabled],[aria-disabled="true"]')) continue;
    const s = css(e), size = parseFloat(s.fontSize), bg = ground(e);
    if (size < 11 && /[a-z]{3}/i.test(own)) add(out.small, `${which(e)} at ${size}px`);
    if (!bg || !/[\p{L}\p{N}]/u.test(own) || s.webkitTextFillColor !== s.color || s.backgroundClip === 'text') continue;
    const fg = over(rgb(s.color), bg), a = light(fg), b = light(bg), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const need = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5;
    if (ratio < need - 0.05) add(out.contrast, `${which(e)} ${ratio.toFixed(1)}:1 instead of ${need}:1`);
  }

  for (const e of document.querySelectorAll('button,a[href],[role="button"],summary')) {
    if (!shown(e)) continue;
    if (!name(e)) add(out.nameless, which(e));
    const r = e.getBoundingClientRect();
    if (phone && (r.width < 24 || r.height < 24) && !(e.tagName === 'A' && css(e).display === 'inline')) add(out.tiny, `${which(e)} ${Math.round(r.width)}×${Math.round(r.height)}px`);
    if (e.scrollWidth > e.clientWidth + 2 && css(e).overflow === 'hidden' && css(e).textOverflow !== 'ellipsis' && e.clientWidth) add(out.cut, which(e));
  }
  for (const e of document.querySelectorAll('input,select,textarea')) {
    if (!shown(e) || ['hidden', 'submit', 'button', 'reset', 'image'].includes(e.type)) continue;
    if (!e.labels?.length && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.title) add(out.unlabelled, `${which(e)}${e.placeholder ? ` with only the placeholder “${e.placeholder.slice(0, 30)}”` : ''}`);
  }
  for (const e of document.querySelectorAll('img:not([alt]),svg[role="img"]:not([aria-label]):not([aria-labelledby])')) if (e.tagName === 'IMG' || !e.querySelector('title')) add(out.noalt, which(e));
  const empty = !document.body.innerText.trim() && !document.querySelector('canvas,svg,img,video');
  const canvases = [...document.querySelectorAll('canvas')].filter(shown).map((c) => { const r = c.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom) }; });
  // How much of the window has something in it: a narrow column in a wide and otherwise empty window looks unfinished.
  let left = innerWidth, right = 0, low = 0;
  for (const e of all) {
    if (!/^(?:IMG|SVG|CANVAS|VIDEO|INPUT|BUTTON|SELECT|TEXTAREA|TABLE|FIGURE)$/i.test(e.tagName) && ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
    const r = e.getBoundingClientRect(), top = r.top + scrollY;
    if (!r.width || top > innerHeight || r.right < 0 || css(e).visibility === 'hidden') continue;
    left = Math.min(left, Math.max(0, r.left)); right = Math.max(right, Math.min(innerWidth, r.right)); low = Math.max(low, Math.min(innerHeight, top + r.height));
  }
  const used = Math.round((Math.max(0, right - left) * low * 100) / (innerWidth * innerHeight));
  const blue = [...document.querySelectorAll('a[href]')].filter((e) => shown(e) && /^rgb\((?:0, 0, 238|85, 26, 139)\)$/.test(css(e).color)).slice(0, 4).map(which);
  return { ...out, used, blue, empty, canvases, title: document.title, lang: document.documentElement.lang, words: document.body.innerText.trim().split(/\s+/).length, high: document.documentElement.scrollHeight, h1: document.querySelectorAll('h1').length };
}

/** Puts something sensible into every field, as a person would before pressing the button. */
function fill() {
  const day = new Date(Date.now() + 864e5).toISOString().slice(0, 10), values = { email: 'anna@example.com', tel: '+44 20 7946 0000', url: 'https://example.com', number: '3', date: day, time: '10:30', 'datetime-local': `${day}T10:30`, month: day.slice(0, 7), search: 'a', password: 'Correct-Horse-7', color: '#336699' };
  let n = 0;
  for (const e of document.querySelectorAll('input,textarea,select')) {
    if (e.disabled || e.readOnly || !e.getClientRects().length || ['hidden', 'file', 'submit', 'button', 'reset', 'checkbox', 'radio', 'range'].includes(e.type)) continue;
    if (e.tagName === 'SELECT' ? e.selectedIndex > 0 : e.value) continue;
    if (e.tagName === 'SELECT') { if (e.options.length < 2) continue; e.selectedIndex = 1; }
    else {
      const min = Number(e.min), max = Number(e.max), v = e.type === 'number' ? String(Math.min(e.max ? max : 3, Math.max(e.min ? min : 3, 3))) : values[e.type] || 'Buy fresh bread';
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, e.maxLength > 0 ? v.slice(0, e.maxLength) : v);
    }
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
    n++;
  }
  return n;
}

/** What can be pressed, each with a number of its own. Needs getEventListeners of the console. */
function pressable({ first = 0 } = {}) {
  const heard = (e, kinds) => { try { const l = getEventListeners(e); return kinds.some((k) => l[k]?.length); } catch { return false; } };
  const KINDS = ['click', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'touchstart', 'touchend', 'change', 'input', 'submit', 'keydown'], PRESSED = KINDS.slice(0, 7);
  const list = [];
  let n = first;
  for (const e of document.querySelectorAll('button,[role="button"],[role="tab"],[role="switch"],summary,input[type="checkbox"],input[type="radio"],input[type="button"],input[type="submit"],a[href^="#"],a:not([href]),[onclick]')) {
    if (e.disabled || !e.getClientRects().length || e.dataset.bobN) continue;
    const wired = !!(e.onclick || heard(e, KINDS) || e.tagName === 'SUMMARY' || (e.tagName === 'A' && e.getAttribute('href')?.length > 1) || /^(?:checkbox|radio)$/.test(e.type) || e.hasAttribute('popovertarget') || e.hasAttribute('commandfor') || (e.form && e.type !== 'button') || e.closest('label,summary'));
    let listens = wired;
    for (let up = e.parentElement; up && !listens; up = up.parentElement) listens = heard(up, PRESSED);
    listens ||= heard(document, PRESSED) || heard(window, PRESSED);
    e.dataset.bobN = n;
    list.push({ n: n++, listens, wired, tag: e.tagName, words: (e.innerText || (/^(?:checkbox|radio)$/.test(e.type) ? e.labels?.[0]?.innerText : e.value) || e.getAttribute('aria-label') || e.title || '').trim().replace(/\s+/g, ' ').slice(0, 40), href: e.getAttribute('href') || '' });
  }
  return list;
}
const forget = () => { for (const e of document.querySelectorAll('[data-bob-n]')) delete e.dataset.bobN; };

/** Where it can be pressed, or why not. */
function spot({ n }) {
  let e = document.querySelector(`[data-bob-n="${n}"]`);
  if (!e || !e.isConnected || e.disabled) return null;
  // A choice that is drawn by its label is pressed there; the box itself may be hidden.
  if (/^(?:checkbox|radio)$/.test(e.type) && e.labels?.[0]?.getClientRects().length) e = e.labels[0];
  e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  const r = e.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
  if (!top) return null; // out of sight on purpose, as “Skip to the content” is until it has the keyboard
  const free = (top === e || e.contains(top) || top.contains(e) || !!e.closest('label')?.contains(top) || (e.labels && [...e.labels].some((l) => l.contains(top))));
  return { x, y, free, by: free ? '' : `<${top.tagName.toLowerCase()}${top.id ? ` id="${top.id}"` : ''}${typeof top.className === 'string' && top.className ? ` class="${top.className.slice(0, 40)}"` : ''}>` };
}

/** All of what a person could notice, as one number. */
function state() {
  let h = 5381;
  const mix = (s) => { for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; };
  mix(document.documentElement.className + document.body.className + (document.documentElement.getAttribute('style') || '') + JSON.stringify(document.documentElement.dataset) + document.title);
  mix(document.body.innerHTML.replace(/ data-bob-n="\d+"/g, ''));
  for (const e of document.querySelectorAll('input,textarea,select')) mix(e.type === 'checkbox' || e.type === 'radio' ? String(e.checked) : String(e.value));
  for (const d of document.querySelectorAll('dialog,details')) mix(String(d.open));
  for (const c of [...document.querySelectorAll('canvas')].slice(0, 3)) try { mix(c.toDataURL('image/webp', 0.2)); } catch {}
  mix(`${Math.round(scrollX)},${Math.round(scrollY)}${location.hash}${document.activeElement?.tagName}${document.activeElement?.id}`);
  const b = window.__bob;
  if (b) mix(`${b.said.length},${b.saves.length},${b.opened.length}`);
  try { mix(JSON.stringify(localStorage)); } catch {}
  return h;
}
const keysHeard = () => {
  const on = new Set();
  for (const e of [window, document, document.documentElement, document.body, ...document.querySelectorAll('canvas,[tabindex],main,input')]) try { for (const k of ['keydown', 'keyup', 'keypress']) if (getEventListeners(e)[k]?.length) on.add(k); } catch {}
  if (window.onkeydown || document.onkeydown || document.body.onkeydown || window.onkeyup || document.onkeyup) on.add('keydown');
  return [...on];
};
/** Lists, tables and charts in sight, when not one of them has anything in it. */
const hollow = () => {
  const all = [...document.querySelectorAll('ul,ol,tbody,[data-chart]')].filter((e) => !e.closest('[hidden],nav,.toasts') && (e.checkVisibility?.() ?? true)), bare = all.filter((e) => !e.children.length && !e.textContent.trim());
  return bare.length === all.length ? bare.slice(0, 4).map((e) => `<${e.tagName.toLowerCase()}${e.id ? ` id="${e.id}"` : ''}>`) : [];
};
const kept = () => window.__bob || { said: [], saves: [], opened: [] };

module.exports = { before, audit, fill, pressable, forget, spot, state, keysHeard, hollow, kept };
