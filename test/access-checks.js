'use strict';
// Looks at a page as somebody does who can't see it, can't use a mouse, or sees little: does everything that can be pressed
// have a name in the accessibility tree of Chromium, can it be reached with Tab, does one see where the focus is, is it
// large enough, and does all writing stand out from what is behind it. For access.test.js, and to try a page by hand.
const { execSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { outside } = require('./own-home');

const ROOT = path.join(__dirname, '..'), TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm' };

/** A browser whose pages have the clock of the test: what they get from here says "today", and they have to agree. */
async function told(browser) {
  if (!process.env.BOB_TEST_CLOCK) return browser;
  const { page } = require('./daytime'), { newContext } = browser; // newPage() asks for one of these as well
  browser.newContext = async (...a) => { const c = await newContext.apply(browser, a); await c.addInitScript(page); return c; };
  return browser;
}

/** Playwright is not among what Bob is made of. It is taken from this folder or from what is installed for all of the PC. */
function playwright() {
  for (const from of ['playwright', () => path.join(execSync('npm root -g', { env: outside(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(), 'playwright')]) {
    try {
      const tool = require(typeof from === 'string' ? from : from());
      // Like ui-browser.js, support an existing Chromium on offline test hosts.
      const executablePath = process.env.BOB_TEST_CHROME;
      return { ...tool, chromium: { launch: async (options) => told(await tool.chromium.launch(executablePath ? { executablePath, ...options } : options)) } };
    } catch {}
  }
  return null;
}
function serve() {
  const server = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, u.startsWith('/assets/') ? u : u.startsWith('/three/') ? `node_modules/three/build/${u.slice(7)}` : `src/renderer${u}`); // as in main.js
    fs.readFile(f, (e, bytes) => (e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || '' }).end(bytes)));
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done({ base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}

const PRESSED = new Set(['button', 'link', 'textbox', 'searchbox', 'checkbox', 'radio', 'slider', 'combobox', 'switch', 'tab', 'menuitem', 'option', 'spinbutton', 'listbox', 'menuitemradio', 'menuitemcheckbox', 'alertdialog', 'dialog', 'radiogroup']);
/** What a screen reader gets: everything that can be pressed or filled in and has no name there. */
async function nameless(page) {
  const cdp = await page.context().newCDPSession(page), { nodes } = await cdp.send('Accessibility.getFullAXTree');
  const bad = nodes.filter((n) => !n.ignored && PRESSED.has(n.role?.value) && !n.name?.value?.trim()), out = [];
  for (const n of bad) {
    const { node } = await cdp.send('DOM.describeNode', { backendNodeId: n.backendDOMNodeId }).catch(() => ({ node: { nodeName: '?', attributes: [] } }));
    out.push(`${n.role.value} <${node.nodeName.toLowerCase()} ${(node.attributes || []).join(' ').slice(0, 80)}>`);
  }
  await cdp.detach();
  return { bad: out, all: nodes.filter((n) => !n.ignored && PRESSED.has(n.role?.value)).length };
}

/** In the page: what can be pressed, how large it is, and what is written where. */
function look() {
  const shown = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest('[inert]');
  const called = (e) => (e.getAttribute('aria-label') || e.textContent.trim() || e.title || e.id || e.outerHTML).slice(0, 50);
  const can = [...document.querySelectorAll('button, a[href], input, select, textarea, [role=button], [role=switch], [tabindex="0"]')].filter((e) => shown(e) && !e.disabled);
  // 24 by 24 is the least (WCAG 2.5.8). A box in a row that can be pressed as a whole is as large as the row, and a link
  // in the middle of a sentence as large as its words.
  const small = can.filter((e) => {
    const whole = (/checkbox|radio/.test(e.type) && e.labels?.[0]) || e, b = whole.getBoundingClientRect();
    if (!b.width || (e.matches('a') && getComputedStyle(e).display === 'inline')) return false;
    return b.height < 23.5 || b.width < 23.5;
  }).map((e) => `${called(e)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);
  const see = (el) => { let o = 1; for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o; };
  const words = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const el = walk.currentNode.parentElement, text = walk.currentNode.textContent.trim();
    if (!text || !shown(el) || el.closest('[aria-hidden=true], option, script, style, .only-read, :disabled, [aria-disabled=true]')) continue;
    const r = document.createRange();
    r.selectNodeContents(walk.currentNode);
    const b = r.getClientRects()[0], c = getComputedStyle(el);
    if (!b || b.width < 3 || b.top < 0 || b.bottom > innerHeight || b.left < 0 || b.right > innerWidth) continue;
    const at = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    if (at && !el.contains(at) && !at.contains(el)) continue; // it lies under something
    let out = false; // scrolled out of its area, or cut in two by the edge: it is read once it is scrolled in
    for (let e = el.parentElement; e && !out; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflow)) { const k = e.getBoundingClientRect(); out = b.left < k.left - 1 || b.right > k.right + 1 || b.top < k.top - 1 || b.bottom > k.bottom + 1; }
    if (out) continue;
    const line = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    line.fillStyle = c.webkitTextFillColor || c.color;
    line.fillRect(0, 0, 1, 1);
    const [red, green, blue, a] = line.getImageData(0, 0, 1, 1).data;
    if (a < 8) continue; // letters that are cut out of a colour
    words.push({ text: text.slice(0, 40), x: b.x, y: b.y, w: b.width, h: b.height, ink: [red, green, blue].map((v) => (v * 255) / a > 255 ? 255 : v), a: (a / 255) * see(el), large: parseFloat(c.fontSize) >= 24 || (parseFloat(c.fontSize) >= 18.66 && Number(c.fontWeight) >= 700) });
  }
  const wide = Math.max(...[document.documentElement, document.getElementById('page')].filter(Boolean).map((e) => e.scrollWidth - e.clientWidth));
  // Writing that is cut off for good: no dots, no scrolling, and more of it than there is room for. What
  // is one pixel large is there for the ear only.
  const cut = [...document.querySelectorAll('button, h1, h2, h3, p, label, span, small')].filter((e) => shown(e) && e.children.length === 0 && e.textContent.trim()).filter((e) => {
    const c = getComputedStyle(e);
    return /hidden|clip/.test(c.overflowX) && c.textOverflow !== 'ellipsis' && !e.closest('.only-read') && e.clientWidth > 1 && e.clientHeight > 1 && c.webkitLineClamp === 'none' && (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 4);
  }).map(called);
  return { can: can.length, small, words, wide, cut };
}

const light = (c) => { const [r, g, b] = c.map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** Contrast as it comes out on the screen, over whatever is behind: a picture without the writing says what that is. */
async function faint(page, reader, words, least = 4.5) {
  const off = await page.addStyleTag({ content: '*, *::before, *::after { -webkit-text-fill-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important; transition: none !important; animation-play-state: paused !important } svg, canvas { visibility: hidden !important }' });
  const png = (await page.screenshot({ scale: 'css' })).toString('base64');
  await off.evaluate((e) => e.remove());
  const under = await reader.evaluate(async ([png, words]) => {
    const i = new Image();
    i.src = `data:image/png;base64,${png}`;
    await i.decode();
    const g = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d', { willReadFrequently: true });
    g.drawImage(i, 0, 0);
    return words.map((w) => [0.08, 0.5, 0.92].map((k) => [...g.getImageData(Math.min(i.width - 1, Math.round(w.x + w.w * k)), Math.min(i.height - 1, Math.round(w.y + w.h / 2)), 1, 1).data].slice(0, 3)));
  }, [png, words]);
  return words.flatMap((w, i) => {
    const worst = Math.min(...under[i].map((back) => ratio(w.ink.map((v, k) => v * w.a + back[k] * (1 - w.a)), back)));
    return worst + 0.05 < (w.large && least === 4.5 ? 3 : least) ? [`“${w.text}” ${worst.toFixed(2)}`] : [];
  });
}

/** Colours that are still on their way from one look to the other say nothing; what goes round for ever is not waited for. */
const settle = (page) => page.evaluate(async () => {
  for (const end = performance.now() + 4000; performance.now() < end; await new Promise((r) => setTimeout(r, 60))) {
    if (!document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity)) return;
  }
});

/** A list is one stop for Tab: from there the down arrow has to lead to every row, and Tab on to what the row holds. */
async function lists(page, separate) {
  for (let i = 0; i < 12; i++) {
    const there = await page.evaluate((separate) => {
      const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('[inert]') && !e.disabled;
      const lost = [...document.querySelectorAll('button, a[href], input, select, textarea')].find((e) => e.tabIndex < 0 && shown(e) && !(separate && e.closest(separate)) && !window.__seen.has(e) && !(window.__tried ||= new Set()).has(e));
      if (!lost) return false;
      window.__tried.add(lost);
      for (let box = lost.parentElement; box && box !== document.body; box = box.parentElement) {
        const from = [...box.querySelectorAll('[tabindex="0"]')].find((e) => window.__seen.has(e));
        if (from) return from.focus(), true;
      }
      return true;
    }, separate);
    if (!there) return;
    for (let n = 0, last = ''; n < 60 && last !== 'stays'; n++) {
      await page.keyboard.press('ArrowDown');
      last = await page.evaluate(() => {
        const e = document.activeElement, was = window.__at;
        window.__at = e;
        if (!e || e === document.body || e === was) return 'stays';
        const c = getComputedStyle(e), b = e.getBoundingClientRect(), ring = c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 1.5;
        if (!window.__seen.has(e)) window.__seen.set(e, { ok: ring, off: b.bottom < 0 || b.top > innerHeight });
        for (const x of e.querySelectorAll('button, a[href], input, select, textarea')) if (x.tabIndex === 0 && !window.__seen.has(x)) window.__seen.set(x, { ok: true, off: false });
        return '';
      });
    }
  }
}

/** Tab from the beginning to the end: what is never reached, and where one can't see that one is there. */
async function walk(page, most = 260, { arrows = true, separate = '' } = {}) {
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.__seen = new Map();
    window.__plain = new Map([...document.querySelectorAll('button, a[href], input, select, textarea, [tabindex]')].map((e) => [e, look(e)]));
    function look(e) { const c = getComputedStyle(e); return [c.outlineStyle === 'none' ? '' : c.outlineWidth + c.outlineColor, c.boxShadow, c.backgroundColor, c.borderColor].join(); }
    window.__step = () => {
      const e = document.activeElement;
      if (!e || e === document.body) return 'out';
      if (window.__seen.has(e)) {
        // Chromium tabs through month, day and year within one native control.
        if (e === window.__previous && e.matches('input[type=date],input[type=time],input[type=datetime-local]') && window.__internal++ < 5) return '';
        return 'again';
      }
      window.__previous = e;
      window.__internal = 0;
      const c = getComputedStyle(e), ring = c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 1.5, near = ['label, .line, .row, form, .field', '.field', '.card'].map((s) => e.closest(s)).filter((x) => x && x !== e);
      const b = e.getBoundingClientRect();
      window.__seen.set(e, { ok: ring || look(e) !== window.__plain.get(e) || near.some((x) => getComputedStyle(x).outlineStyle !== 'none'), off: b.bottom < 0 || b.top > innerHeight });
      return '';
    };
  });
  for (let i = 0, over = 0; i < most && over < 2; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(() => window.__step())) over++;
  }
  if (arrows) await lists(page, separate); // not where they change what stands on the page
  return page.evaluate(() => {
    const called = (e) => (e.getAttribute('aria-label') || e.textContent.trim() || e.title || e.id || e.outerHTML).slice(0, 50);
    const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('[inert]') && !e.disabled;
    // One of a set of choices is enough: the arrows lead to the others (radio groups, lists, menus and rows of tools).
    const led = (e) => { const g = e.closest('[role=radiogroup], [role=listbox], [role=menu], [role=tablist], [role=toolbar], [role=tree], [role=grid]'); return g && [...g.querySelectorAll('*')].some((x) => window.__seen.has(x)); };
    const can = [...document.querySelectorAll('button, a[href], input, select, textarea, [tabindex="0"]')].filter(shown);
    return { lost: can.filter((e) => !window.__seen.has(e) && !led(e) && !(e.type === 'radio')).map(called), blind: [...window.__seen].filter(([, s]) => !s.ok).map(([e]) => called(e)), out: [...window.__seen].filter(([, s]) => s.off).map(([e]) => called(e)), n: window.__seen.size };
  });
}

module.exports = { playwright, serve, nameless, look, faint, settle, walk, ratio };
