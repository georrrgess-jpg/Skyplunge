'use strict';
// A pretend Google Docs as a page in a real browser, and a PC with two screens around it. As far as it can be seen from
// outside it is built like the real one: the text is painted on a canvas and stands nowhere in the page, the keys go to a
// hidden frame with an empty box, tabs within the document change the address, what is pasted takes its time, saving comes
// later still, and somebody else writes in the same document. It was written down from how the real one behaves, which is
// no proof of the real one. Bob's end is his own: his agent, his keyboard and mouse, and what lets two share one PC.
const path = require('node:path');
const Module = require('node:module');
const { setTimeout: sleep } = require('node:timers/promises');
const fs = require('node:fs');
const { home } = require('./own-home');

const LEFT = 41, RIGHT = 42, WIDE = 1100; // his window with the document, theirs, and where the second screen begins
const pc = {};
const raw = {
  moveTo: (x, y) => void (pc.at = { x, y }), wheel() {}, escapeDown: () => false, cursor: () => ({ ...pc.at }), menuOpen: () => false, vkFor: () => 1,
  button: (b, down) => down && pc.log.push(`click in ${pc.front}`), anyKeyDown: () => pc.key || pc.down, buttonDown: () => pc.down,
  keyEvent: (k, down) => pc.keyEvent(k, down), typeChunk: (s) => pc.type(s),
  foreground: () => pc.front, foregroundTitle: () => pc.windows.find((w) => w.id === pc.front)?.title || '', titleOf: (id) => pc.windows.find((w) => w.id === id)?.title || '',
  listWindows: () => pc.windows.map((w) => ({ ...w, front: w.id === pc.front })), exists: (id) => pc.windows.some((w) => w.id === id), exeOfWindow: (id) => pc.windows.find((w) => w.id === id)?.exe || '',
  windowInfo: (id) => { const w = pc.windows.find((v) => v.id === id); return w ? { x: w.x, y: 0, width: WIDE, height: 860, scale: 1 } : { x: 0, y: 0, width: 0, height: 0 }; },
  windowAt: (x) => (x < WIDE ? LEFT : RIGHT), focusWindow: (id) => ((pc.front = id), pc.log.push(`front ${id}`), true),
};
for (const name of ['linux.js', 'win32.js']) {
  const file = path.join(__dirname, '../src/main/input', name);
  require.cache[file] = Object.assign(new Module(file), { exports: raw, loaded: true });
}
const { Input } = require('../src/main/input');
const { Share } = require('../src/main/desk/share');
const { rig } = require('./rig');
const { Doc } = require('./pretend-gdocs');
const { debug, program, until } = require('./real-browser');

/** Runs in the page. */
function docs({ tabs, title, late, save, mode }) {
  const all = tabs.map((t) => new Doc({ ...t, title })), el = (id) => document.getElementById(id), canvas = el('kix'), pen = canvas.getContext('2d');
  let doc = all[0], top = 0, lines = [], frame = null, timer = 0;
  const S = (window.docs = { all, server: null, saves: 0, pastes: 0, keys: [], ready: false, eaten: 0, half: 0 });
  S.server = all.map((d) => d.text);
  const named = () => { document.title = `${doc.title} - Google Docs`; el('name').value = doc.title; };
  const show = (d) => { doc = d; history.replaceState(null, '', `?tab=${d.tab}`); el('tabs').innerHTML = all.map((t, i) => `<div role="treeitem" aria-selected="${t === d}" data-i="${i}">Tab ${i + 1}</div>`).join(''); draw(); };
  function draw() {
    const size = { h1: 26, h2: 20, h3: 17 };
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    lines = [];
    let y = 40 - top, at = 0;
    for (const p of doc.paras) {
      const h = size[p.kind] || 14, font = (pen.font = `${h}px serif`);
      let from = 0, x = 60 + (/text-indent:\s*-/.test(p.look || '') ? 30 : 0);
      do {
        let to = Math.min(p.text.length, from + Math.floor(1150 / h));
        while (to < p.text.length && to > from && p.text[to] !== ' ') to--;
        const text = p.text.slice(from, to);
        lines.push({ at: at + from, text, x, y, h, font });
        if (y > 0 && y < canvas.height) { pen.fillStyle = '#111'; pen.fillText(text, x, y); }
        y += h * 1.5;
        from = to;
      } while (from < p.text.length);
      at += p.text.length + 1;
      y += 6;
    }
    const l = lines.findLast((x) => x.at <= doc.at);
    if (l) { pen.font = l.font; pen.fillRect(l.x + pen.measureText(l.text.slice(0, doc.at - l.at)).width, l.y - l.h, 1.5, l.h * 1.2); if (l.y > canvas.height - 40 || l.y < 20) { const go = top + l.y - 300; if (Math.max(0, go) !== top) { top = Math.max(0, go); draw(); } } }
  }
  S.where = (words) => { const l = lines.find((x) => x.text.includes(words)); if (!l) return null; const r = canvas.getBoundingClientRect(); pen.font = l.font; return { x: r.x + l.x + pen.measureText(l.text.slice(0, l.text.indexOf(words) + 6)).width, y: r.y + l.y - 4 }; };
  S.scrollTo = (words) => { const at = doc.text.indexOf(words), l = lines.findLast((x) => x.at <= at); top = Math.max(0, top + l.y - 200); draw(); };
  const changed = () => { draw(); el('state').textContent = 'Saving…'; clearTimeout(timer); timer = setTimeout(() => { S.server = all.map((d) => d.text); S.saves++; el('state').textContent = 'Saved to Drive'; }, save); };
  // Somebody else: their letters go in at a place of their own, and everybody's cursor moves along with the text.
  S.other = (words, end = false) => {
    const d = all[0], at = end ? d.text.length : d.text.indexOf('NOTES OF ANN') + 12, [i, a] = d.spot(at), p = d.paras[i];
    p.text = p.text.slice(0, a) + words + p.text.slice(a);
    for (const k of ['at', 'mark']) if (d[k] !== null && (d[k] > at)) d[k] += words.length;
    for (const u of d.undo) { const q = u.paras.find((x) => x.text.startsWith('NOTES OF ANN')); if (q && !end) { q.text = p.text; if (u.at > at) u.at += words.length; } }
    changed();
  };
  const pieces = (html, plain) => {
    if (!html) return plain.split('\n').map((text) => ({ kind: 'p', text }));
    const out = [];
    for (const e of new DOMParser().parseFromString(html, 'text/html').querySelectorAll('h1,h2,h3,h4,p,li,tr,blockquote')) {
      if (e.tagName === 'P' && e.closest('li,td,blockquote')) continue;
      out.push({ kind: e.tagName === 'BLOCKQUOTE' ? 'p' : e.tagName.toLowerCase(), look: e.getAttribute('style') ? ` style="${e.getAttribute('style')}"` : '', text: e.tagName === 'TR' ? [...e.cells].map((c) => c.textContent).join('\t') : e.textContent });
    }
    return out;
  };
  const html = (list) => `<meta charset="utf-8"><b id="docs-internal-guid-1" style="font-weight:normal">${list.map((p) => { const t = document.createElement('span'); t.textContent = p.text; return p.kind === 'li' ? `<ul><li>${t.outerHTML}</li></ul>` : p.kind === 'tr' ? `<table><tr><td>${t.outerHTML}</td></tr></table>` : `<${p.kind}${p.look || ''}>${t.outerHTML}</${p.kind}>`; }).join('')}</b>`;
  function key(k) {
    const d = doc;
    S.keys.push(k);
    if (k === 'ctrl+a') { d.mark = 0; d.at = d.text.length; } else if (k === 'ctrl+shift+home') d.mark = 0;
    else if (k === 'ctrl+shift+up') {
      if (d.mark === null) d.mark = d.at;
      const [i, a] = d.spot(d.mark);
      d.mark = Math.min(d.mark, d.paras.slice(0, a ? i : Math.max(0, i - 1)).reduce((n, p) => n + p.text.length + 1, 0));
    } else if (k === 'right' || k === 'left') {
      if (d.mark !== null) [d.at, d.mark] = [d.range()[k === 'right' ? 1 : 0], null];
      else d.at = Math.max(0, Math.min(d.text.length, d.at + (k === 'right' ? 1 : -1)));
    } else if (k === 'ctrl+end') Object.assign(d, { at: d.text.length, mark: null });
    else if (k === 'ctrl+home') Object.assign(d, { at: 0, mark: null });
    else if (k === 'down' || k === 'up' || k === 'end' || k === 'home') {
      const n = lines.findLastIndex((l) => l.at <= d.at), l = lines[k === 'down' ? n + 1 : k === 'up' ? n - 1 : n];
      if (l) Object.assign(d, { at: k === 'home' ? l.at : k === 'end' ? l.at + l.text.length : Math.min(l.at + l.text.length, l.at + (d.at - lines[n].at)), mark: null });
    } else if (k === 'enter') { d.save(); d.put([{ kind: 'p', text: '' }, { kind: 'p', text: '' }]); changed(); } else if (k === 'ctrl+z') { d.back(); changed(); }
    draw();
  }
  function ready() {
    frame = document.createElement('iframe');
    frame.className = 'docs-texteventtarget-iframe';
    frame.style.cssText = 'position:absolute;left:0;top:-200px;width:100px;height:50px;border:0';
    document.body.append(frame);
    const inner = frame.contentDocument;
    inner.body.innerHTML = '<div contenteditable="true" role="textbox" aria-label="Document content" style="outline:0"></div>';
    const box = inner.body.firstChild;
    S.focus = () => { frame.contentWindow.focus(); box.focus(); };
    inner.addEventListener('keydown', (e) => {
      const k = [e.ctrlKey && 'ctrl', e.altKey && 'alt', e.shiftKey && 'shift', { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'enter', Escape: 'esc', Home: 'home', End: 'end' }[e.key] || e.key.toLowerCase()].filter(Boolean).join('+');
      if (['ctrl+c', 'ctrl+v'].includes(k)) return;
      e.preventDefault();
      if (mode) return;
      if (e.key.length === 1 && !e.ctrlKey && !e.altKey) { doc.save(); const u = doc.paras[doc.spot(doc.range()[0])[0]]; doc.put([{ kind: u.kind, look: u.look, text: e.key }]); S.keys.push('letter'); return changed(); }
      key(k);
    });
    inner.addEventListener('paste', (e) => {
      e.preventDefault();
      if (mode) return;
      const got = pieces(e.clipboardData.getData('text/html'), e.clipboardData.getData('text/plain')), d = doc, wait = late[S.pastes++ % late.length];
      if (S.eaten > 0) return void S.eaten--; // a busy page has not heard it
      // While it works on that, the page hears nothing. What is pressed meanwhile waits in the browser and comes after it.
      for (const end = performance.now() + wait; performance.now() < end; );
      d.save();
      d.put(S.half > 0 && got.length > 2 ? (S.half--, got.slice(0, 2)) : got);
      changed();
    });
    inner.addEventListener('copy', (e) => {
      e.preventDefault();
      if (doc.mark === null || doc.mark === doc.at) return;
      const c = doc.chosen();
      e.clipboardData.setData('text/plain', c.map((p) => (p.kind === 'li' ? `* ${p.text}` : p.text)).join('\n'));
      e.clipboardData.setData('text/html', html(c));
    });
    S.focus();
    S.ready = true;
    el('state').textContent = 'Saved to Drive';
    draw();
  }
  canvas.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const l = lines.find((x) => e.offsetY <= x.y + x.h * 0.3) || lines.at(-1);
    pen.font = l.font;
    let n = 0;
    while (n < l.text.length && l.x + pen.measureText(l.text.slice(0, n + 1)).width <= e.offsetX) n++;
    Object.assign(doc, { at: l.at + n, mark: null });
    S.focus?.();
    draw();
  });
  el('tabs').addEventListener('click', (e) => { const i = e.target.dataset.i; if (i) { show(all[i]); S.focus(); } });
  el('name').addEventListener('change', () => { for (const d of all) d.title = el('name').value; named(); });
  /** What has the keyboard, as the browser would tell it to Windows. */
  S.state = () => { const a = document.activeElement; return { title: document.title, address: location.href, box: a === frame ? { name: 'Document content', type: 50004 } : a?.id === 'name' ? { name: 'Rename', type: 50004 } : a?.id === 'find' ? { name: 'Find in document', type: 50004 } : { name: document.title, type: 50030 } }; };
  S.text = () => all.map((d) => d.text);
  S.kinds = () => all[0].paras.map((p) => [p.kind, p.text, p.look || '']);
  named();
  show(all[0]);
  setTimeout(ready, 700);
}
const PAGE = (o) => `<!doctype html><meta charset="utf-8"><title>Google Docs</title><style>body{margin:0;font:14px sans-serif;overflow:hidden}header,#tabs{padding:6px}#tabs{position:absolute;width:90px}#kix{position:absolute;left:110px;top:70px;border:1px solid #ccc}</style>
<header><input id="name" aria-label="Rename"> <span id="state" role="status">Loading</span> <input id="find" aria-label="Find in document"><div role="menubar">File Edit View Insert Format Tools Extensions Help</div></header>
<div id="tabs" role="tree"></div><canvas id="kix" width="900" height="720"></canvas><script>${Doc};(${docs})(${JSON.stringify(o).replace(/</g, '\\u003c')})</script>`;

const KEYS = { up: ['ArrowUp', 38], down: ['ArrowDown', 40], left: ['ArrowLeft', 37], right: ['ArrowRight', 39], enter: ['Enter', 13], esc: ['Escape', 27], home: ['Home', 36], end: ['End', 35], tab: ['Tab', 9], backspace: ['Backspace', 8], delete: ['Delete', 46] };

/**
 * @param text what the first tab holds  @param o { late: ms that each paste takes, in turn, save: ms until it is saved, mode, second: text of the second tab }
 * @returns the rig, and { page, seen(), pc, user } with user.works() that goes on typing in their own window, user.clicks(words) into the document
 */
async function open(t, { text = '', second = 'Another tab', late = [150, 700, 250, 1100], save = 1800, mode = '', title = 'Harbour essay' } = {}) {
  const r = rig(t), profile = fs.mkdtempSync(path.join(home, 'docs-')), web = debug(program(), profile);
  t.after(async () => { await web.close(); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); });
  const page = await web.tab('https://docs.google.com/document/d/pretend123/edit', () => PAGE({ tabs: [{ id: 'pretend123', tab: 't.0', text }, { id: 'pretend123', tab: 't.two', text: second }], title, late, save, mode }));
  await page.say('Page.bringToFront');
  await until(() => page.evaluate(() => window.docs?.ready), 'the pretend document is there');
  // Windows is told by the browser and not by the page, so that it also gets an answer while the page is busy: the one from before.
  let known = null;
  const state = async () => { const asked = page.evaluate(() => docs.state()).then((s) => (known = s)); return (await Promise.race([asked.catch(() => null), sleep(60)])) || known || asked; };
  Object.assign(pc, { at: { x: 200, y: 200 }, front: LEFT, key: false, down: false, log: [], notes: '', astray: '', windows: [{ id: LEFT, title: `${title} - Google Docs - Google Chrome`, exe: 'chrome', x: 0 }, { id: RIGHT, title: 'Shopping - Notepad', exe: 'notepad', x: WIDE }] });
  // The keys go where the keyboard is at that moment, one after another.
  let line = Promise.resolve(), mods = new Set();
  const next = (fn) => (line = line.then(fn).catch((e) => pc.log.push(`lost: ${e.message}`)));
  const { board } = r;
  pc.type = (s) => { const to = pc.front; if (to === RIGHT) pc.astray += s; else next(() => page.say('Input.insertText', { text: s })); };
  pc.keyEvent = (k, down) => {
    if (['ctrl', 'shift', 'alt', 'win'].includes(k)) return void (down ? mods.add(k) : mods.delete(k));
    const held = [...mods], combo = [...held, k].join('+');
    if (!down) return;
    if (pc.front === RIGHT) return void (pc.astray += `[${combo}]`);
    pc.log.push(combo);
    if (process.env.BOB_TRACE) console.log('#', Date.now() % 1e5, 'key', combo);
    next(async () => {
      const bits = (held.includes('alt') ? 1 : 0) + (held.includes('ctrl') ? 2 : 0) + (held.includes('shift') ? 8 : 0), [name, code] = KEYS[k] || [k, k.toUpperCase().charCodeAt(0)];
      for (const type of ['rawKeyDown', 'keyUp']) await page.say('Input.dispatchKeyEvent', { type, key: name, code: KEYS[k] ? name : `Key${k.toUpperCase()}`, windowsVirtualKeyCode: code, modifiers: bits });
      // The clipboard of Windows is Bob's in this test, so the page gets it from here, by the same event.
      if (combo === 'ctrl+v') {
        const parts = Object.fromEntries(await Promise.all(Object.entries(board.held).map(async ([type, v]) => [type, typeof v === 'string' ? v : await v.text()])));
        if (process.env.BOB_TRACE) console.log('#', Date.now() % 1e5, 'paste', JSON.stringify((parts['text/plain'] || '').slice(0, 40)), (parts['text/plain'] || '').length);
        await page.evaluate((parts) => { let a = document.activeElement; if (a.contentDocument) a = a.contentDocument.activeElement; const d = new DataTransfer(); for (const [type, v] of Object.entries(parts)) d.setData(type, v); a.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, parts);
      }
      if (process.env.BOB_TRACE) console.log('#', Date.now() % 1e5, 'state', combo, JSON.stringify(await page.evaluate(() => { const d = docs.all[0]; return [d.paras.map((p) => p.kind + ':' + p.text.slice(0, 12) + '~' + p.text.slice(-22)), d.at, d.mark, d.text.length]; })));
      if (combo === 'ctrl+c') {
        const got = await page.evaluate(() => { let a = document.activeElement; if (a.contentDocument) a = a.contentDocument.activeElement; const d = new DataTransfer(); a.dispatchEvent(new ClipboardEvent('copy', { clipboardData: d, bubbles: true, cancelable: true })); return Object.fromEntries([...d.types].map((x) => [x, d.getData(x)])); });
        if (process.env.BOB_TRACE) console.log('#', Date.now() % 1e5, 'copied', JSON.stringify((got['text/plain'] || '').slice(0, 40)), (got['text/plain'] || '').length);
        if (Object.keys(got).length) board.held = got;
      }
    });
  };
  // Bob's own keyboard and mouse in place of the ones that rig.js pretends.
  const { input, uia } = r, kept = ['on', 'emit', '_events', '_eventsCount', '_maxListeners'];
  for (const k of Object.keys(input)) if (!kept.includes(k)) delete input[k];
  const own = new Input();
  for (const [k, v] of Object.entries(own)) if (!kept.includes(k)) input[k] = v;
  Object.setPrototypeOf(input, Input.prototype);
  input.speed = 'instant';
  input.sameScreen = (a, b) => a.x < WIDE === b.x < WIDE;
  Object.assign(uia, {
    focused: async () => { if (pc.front === RIGHT) return { name: 'Text editor', type: 50004, x: WIDE + 10, y: 50, w: 900, h: 700 }; const s = await state(); return { ...s.box, x: 120, y: 90, w: 900, h: 700 }; },
    address: async (id) => (id === LEFT || String(id) === String(LEFT) ? { hidden: false, address: (await state()).address.replace(/^https:\/\//, '') } : null),
    find: async (_w, names) => (names.includes(mode) ? { name: mode, wanted: mode } : null), sees: async (_w, names) => names.some((n) => pc.windows[0].title.includes(n)),
    text: async () => 'File Edit View Insert Format Tools Extensions Help', behind: async () => (pc.front === RIGHT ? { text: pc.notes.slice(-80), readonly: false } : { text: '', readonly: false }), selection: async () => ({ text: '', known: false }),
  });
  const share = (input.share = new Share({ input, raw, displayAt: (p) => (p.x < WIDE ? 'left' : 'right'), bobs: () => 'left', on: () => true, busy: () => r.agent.running, said() {}, behind: (n) => uia.behind(n) }));
  input.watching = true;
  const eyes = setInterval(() => input.poll(), 12), names = setInterval(() => state().then((s) => void (pc.windows[0].title = `${s.title} - Google Chrome`), () => {}), 200);
  r.agent.on('finished', () => share.stop());
  t.after(() => { clearInterval(eyes); clearInterval(names); share.stop(); });

  let over = false;
  const user = {
    strays: 0, // letters of theirs that went into the document
    async key(ch) {
      pc.key = true;
      if (pc.front === RIGHT) pc.notes += ch;
      else { user.strays++; next(() => page.say('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, text: ch, windowsVirtualKeyCode: ch.toUpperCase().charCodeAt(0) })); }
      await sleep(45);
      pc.key = false;
    },
    async goes(x, y, id) { pc.at = { x, y }; await sleep(30); pc.down = true; pc.front = id; await sleep(40); pc.down = false; await sleep(20); },
    /** Writes in their own window, with the pauses that people make between two thoughts. */
    async works(pause = [1500, 2600, 1200]) {
      await user.goes(WIDE + 300, 300, RIGHT);
      for (let n = 0; !over && r.agent.running; n++) {
        for (const ch of 'milk and bread ') {
          if (over || !r.agent.running || user.away) break;
          if (pc.front !== RIGHT) await user.goes(WIDE + 300, 300, RIGHT); // they see that it is not their window, and click into it
          await user.key(ch);
          await sleep(70);
        }
        await sleep(pause[n % pause.length]);
      }
    },
    /** Clicks into the document, where those words stand, and goes back to their own window. */
    async clicks(words) {
      user.away = true;
      await sleep(150);
      await page.evaluate((w) => docs.scrollTo(w), words);
      const at = await page.evaluate((w) => docs.where(w), words);
      await user.goes(at.x, at.y, LEFT);
      for (const type of ['mousePressed', 'mouseReleased']) await page.say('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
      await sleep(200);
      await user.goes(WIDE + 300, 300, RIGHT);
      user.away = false;
    },
  };
  t.after(() => { over = true; });
  return { ...r, share, page, user, pc, seen: () => page.evaluate(() => ({ text: docs.text(), kinds: docs.kinds(), server: docs.server, saves: docs.saves, keys: docs.keys.length })), shot: async (file) => fs.writeFileSync(file, Buffer.from((await page.say('Page.captureScreenshot', {})).data, 'base64')) };
}

module.exports = { open, pc, sleep, until, program, LEFT, RIGHT };
