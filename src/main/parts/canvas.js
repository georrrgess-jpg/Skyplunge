'use strict';
// The board: a floating see-through window on which Bob shows diagrams and
// pictures. It never takes the keyboard, lets clicks through beside the panel,
// and Bob's own screen capture does not see it.
//
//   show({ id?, kind: 'diagram' | 'picture', title, source?, svg?, image?, scene?, waiting?, actions?, place?, growing? }) returns the id
//   strokes(id, { width, height, strokes: [{ d, color, width, fill? }], base?: { w, h, colors }, ms }) resolves when they are painted
//   current(), close(id?), copy(id?, 'png' | 'svg'), save(id?, 'png' | 'svg'), onAction(fn), view('bigger' | ...)
//   attention() says whether a bare "it" can only mean the board
const fs = require('fs');
const path = require('path');
const { boardSkill } = require('../drawing/phrases');
const { Sketch } = require('../drawing/sketch');

const KINDS = new Set(['diagram', 'picture']);
const PLACES = new Set(['center', 'left', 'right']);
const EXPORT_MS = 8000;
// Words after which the board will most likely be wanted.
const DRAWN = /\b(?:draw|sketch|paint|diagram|flow ?chart|chart|graph|plot|mind ?map|timeline|infographic|visuali[sz]e|roadmap|gantt|venn)\b/i;
const FRESH_MS = 45000, NEAR_MS = 300000; // how long "it" and "the chart" are surely about the board
const POINTED_MS = 15000; // how long a pointer moved onto the board says that they look at it
const NUDGE = 4, LEAP = 500; // pixels between two looks at the pointer: less is a shaky table, more is no hand

/** A name that Windows accepts for a file. */
const fileName = (title) => (String(title || '').replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '') || 'Picture from Bob');

module.exports = (ctx) => {
  const { app, screen, settings, input, agent, talk, clipboard, ClipboardItem, eyes, send } = ctx;
  let win = null, loaded = null; // the window and a promise of its page
  let item = null, count = 0; // what is on the board
  let rect = null, over = false, holding = false, watch = null;
  let rest = null, pointed = 0; // where the pointer last lay since the panel is there, and when the user last moved it on the panel
  let dark = settings.get('boardDark') === true;
  const listeners = new Set(), heardLook = new Set(), jobs = new Map(); // jobs: exports and paintings under way
  let font = null;

  // ------------------------------------------------------------- the window ---
  const area = () => eyes.current().workArea;

  function open() {
    if (win && !win.isDestroyed()) return loaded;
    win = ctx.makeWindow('canvas', { ...ctx.FLOATING, ...area(), title: 'Bob board' });
    win.setAlwaysOnTop(true, 'screen-saver', 1);
    win.setContentProtection(true); // Bob must see the screen underneath, not his own drawing
    win.setIgnoreMouseEvents(true);
    win.on('close', (e) => {
      if (quitting) return;
      e.preventDefault(); // Alt+F4 puts it away
      close();
    });
    const mine = win;
    loaded = new Promise((resolve) => (win.ready = resolve)).then(() => {
      tell('settings', settings.view());
      tell('canvas:look', { dark });
    });
    mine.webContents.on('render-process-gone', () => mine === win && ((win = null), (rect = null), mine.destroy()));
    return loaded;
  }
  let quitting = false;
  ctx.onQuit?.(() => {
    quitting = true;
    clearInterval(watch);
  });
  const tell = (channel, data) => send(win, channel, data);

  /**
   * What the board must not lie on: a question of Bob's, whose buttons hang from his bar, and the task list if it is open.
   * @returns { top } or { top, left, right } in the board's own pixels; only what limits it
   */
  let bar = null, asking = false;
  function room() {
    const at = win?.isDestroyed() === false ? win.getBounds() : area(), out = {};
    const island = ctx.windows().island, tasks = ctx.parts?.tasks?.seen?.();
    if (asking && bar && island?.getBounds) out.top = Math.ceil(island.getBounds().y - at.y + bar.y + bar.height + 14);
    if (!tasks) return out;
    const from = tasks.x - at.x, to = from + tasks.width;
    if (to < 0 || from > at.width) return out; // on another screen
    return at.width - to > from ? { ...out, left: Math.ceil(to + 16) } : { ...out, right: Math.floor(from - 16) };
  }
  ctx.listen(() => ctx.windows().island, 'island:rect', (r) => {
    bar = r;
    if (asking && item) tell('canvas:room', room());
  });
  talk.on?.('approval', (a) => {
    asking = !!a;
    if (!item) return;
    if (asking) ctx.windows().island?.moveTop?.();
    tell('canvas:room', room());
  });

  /** The task list has come, gone or moved. */
  const makeRoom = () => void (item && tell('canvas:room', room()));

  function pass(through) {
    if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(through);
  }

  /** The window covers the whole screen; it takes the mouse only while the user's own pointer is on the panel. */
  function track() {
    if (!win || win.isDestroyed() || !rect || holding) return;
    const p = screen.getCursorScreenPoint(), b = win.getBounds();
    const x = p.x - b.x, y = p.y - b.y;
    const on = x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
    const bobs = input.gliding || input.bobMovedLast;
    // A pointer that lay there before the board opened says nothing, nor does one that Bob has moved.
    const way = rest ? Math.hypot(p.x - rest.x, p.y - rest.y) : 0;
    if (way > NUDGE || bobs || !rest) rest = p;
    if (way > NUDGE && way < LEAP && !bobs) pointed = on ? Date.now() : 0;
    const next = on && !(bobs && !agent.approval);
    if (next === over) return;
    over = next;
    pass(!next);
  }
  // Bob may have to click something underneath his own board.
  input.on('glide', () => {
    if (holding) return;
    over = false;
    pass(true);
  });

  function appear() {
    if (!win || win.isDestroyed()) return;
    const a = area(), b = win.getBounds();
    if (!win.isVisible() || !item?.shown) {
      if (['x', 'y', 'width', 'height'].some((k) => a[k] !== b[k])) win.setBounds(a);
      win.showInactive();
      win.setAlwaysOnTop(true, 'screen-saver', 1);
      ctx.windows().island?.moveTop?.(); // his bar stays in front
    }
    if (item) item.shown = true;
    if (!watch) watch = setInterval(track, 50);
  }

  function vanish() {
    clearInterval(watch);
    watch = null;
    over = holding = false;
    pass(true);
    rect = rest = null;
    pointed = 0;
    win?.hide();
  }

  const listen = (name, fn) => ctx.listen(() => win, `canvas:${name}`, fn);
  listen('ready', () => win.ready());
  listen('rect', (r) => (rect = r));
  listen('gone', () => item || vanish());
  listen('hold', (on) => {
    holding = !!on;
    if (on) return;
    track();
    used();
  });
  listen('out', () => {
    if (holding || !over) return;
    over = false;
    pass(true);
  });
  listen('act', async ({ name, id }) => {
    if (!item) return;
    used();
    if (name === 'close') return close();
    if (name === 'look') return look(!dark);
    if (name === 'copy' || name === 'save' || name === 'copysvg') {
      const done = await (name === 'save' ? save() : copy(null, name === 'copysvg' ? 'svg' : 'png')).then(() => true, (e) => (console.error('Board:', e.message), false));
      return tell('canvas:done', { name, ok: done });
    }
    if (name === 'action') listeners.forEach((fn) => fn({ id: item.id, action: id }));
  });
  listen('made', ({ job, data, error }) => {
    const waiting = jobs.get(job);
    jobs.delete(job);
    if (error) waiting?.reject(new Error(error));
    else waiting?.resolve(data);
  });
  ctx.onSettings?.((s) => {
    tell('settings', s);
    const before = touched;
    heardLook.forEach((fn) => fn());
    touched = before; // it is only drawn again, nobody has used it
  });

  /** Has the page do something that takes a moment, and waits for the outcome. */
  const ask = (channel, data, ms) =>
    new Promise((resolve, reject) => {
      const job = ++count;
      const timer = setTimeout(() => jobs.delete(job) && reject(new Error('the board did not answer')), ms);
      jobs.set(job, { resolve: (v) => (clearTimeout(timer), resolve(v)), reject: (e) => (clearTimeout(timer), reject(e)) });
      tell(channel, { job, ...data });
    });

  // ------------------------------------------------------------ what "it" means ---
  let touched = null; // when the board was last drawn or used, during which request, and which window was in front
  const front = () => {
    const id = input.listWindows().find((w) => w.front)?.id;
    return id === undefined ? null : Number(id);
  };
  const used = () => (touched = { at: Date.now(), request: talk.request || 0, front: front() });

  /**
   * fresh: they have just seen or used the board and asked for nothing else since, or have just moved the pointer onto it.
   * near: it is a while ago, but they are still at the same window.
   */
  function attention() {
    if (holding || (over && Date.now() - pointed < POINTED_MS)) return { fresh: true, near: true };
    if (!item || !touched || front() !== touched.front) return { fresh: false, near: false };
    const ago = Date.now() - touched.at;
    return { fresh: ago < FRESH_MS && (talk.request || 0) - touched.request <= 1, near: ago < NEAR_MS };
  }

  // ------------------------------------------------------------ what it shows ---
  function show(spec) {
    const id = String(spec.id ?? `board${++count}`);
    const before = item?.id === id ? item : null;
    const next = { place: 'center', actions: [], ...before, ...spec, id };
    next.kind = KINDS.has(next.kind) ? next.kind : 'picture';
    if (!PLACES.has(next.place)) next.place = 'center';
    // A finished picture ends the wait; a new wait keeps the old picture underneath it.
    if (!spec.waiting && (spec.svg || spec.image || spec.scene)) next.waiting = null;
    if (spec.image && !spec.svg) next.svg = null;
    if (spec.svg && !spec.image) next.image = null;
    if (spec.svg && !spec.scene) next.scene = null;
    next.growing = !!spec.growing;
    next.at = Date.now();
    item = next;
    if (!next.growing) used();
    open().then(() => {
      if (item !== next) return; // something newer took its place
      appear();
      const { kind, title, svg, image, scene, waiting, actions, place, growing } = next;
      tell('canvas:show', { room: room(), id, kind, title: String(title || ''), svg: scene || !svg ? null : portable(svg), hasSvg: !!svg, image, scene, waiting, actions: (actions || []).slice(0, 6), place, growing });
    });
    return id;
  }

  const strokes = (id, { width, height, strokes: list, base = null, ms = 2500 }) =>
    open().then(() => {
      if (item?.id !== String(id)) return;
      return ask('canvas:strokes', { id: String(id), width, height, strokes: list, base, ms }, ms + 6000).catch(() => {});
    });

  function current() {
    if (!item) return null;
    const { id, kind, title, source, image, svg, at } = item;
    return { id, kind, title, source, ...(image ? { image } : {}), ...(svg ? { svg } : {}), at };
  }

  function close(id) {
    if (!item || (id != null && item.id !== String(id))) return false;
    item = null;
    tell('canvas:close');
    setTimeout(() => item || !watch || vanish(), 600); // in case the page does not say when it has faded
    return true;
  }

  const wanted = (id) => {
    if (!item || (id != null && item.id !== String(id)) || !(item.svg || item.image)) throw new Error('there is nothing on the board');
    return item;
  };

  /** The drawing with its typeface inside, so that it looks the same anywhere. */
  function portable(svg) {
    if (!/Nunito/.test(svg) || /@font-face/.test(svg)) return svg;
    font ||= fs.readFileSync(path.join(ctx.ROOT, 'assets', 'nunito.woff2')).toString('base64');
    return svg.replace(/(<svg\b[^>]*>)/, `$1<style>@font-face{font-family:Nunito;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:200 1000}</style>`);
  }

  /** The picture as a PNG, a diagram at twice its size. */
  async function png(id) {
    const { svg, image } = wanted(id);
    if (image?.startsWith('data:image/png;base64,')) return Buffer.from(image.slice(22), 'base64');
    await open();
    return Buffer.from(await ask('canvas:export', { svg: svg && portable(svg), image, scale: 2 }, EXPORT_MS));
  }

  async function copy(id, as = 'png') {
    const { svg } = wanted(id);
    if (as === 'svg') {
      if (!svg) throw new Error('this picture has no SVG');
      const text = portable(svg);
      await clipboard.write([new ClipboardItem({ 'image/svg+xml': new Blob([text], { type: 'image/svg+xml' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]).catch(() => clipboard.writeText(text));
    } else await clipboard.write([await asItem(id)]);
    ctx.clip?.keep?.(); // copied on purpose
    return true;
  }
  const asItem = async (id) => new ClipboardItem({ 'image/png': new Blob([await png(id)], { type: 'image/png' }) });

  /** The picture is on the clipboard only to be pasted once. @returns a function that puts back what the user had copied */
  async function lend() {
    wanted();
    await ctx.clip.lend(await asItem());
    return () => {
      ctx.clip.pasted(400); // a picture takes a program longer to fetch than words
      return ctx.clip.giveBack();
    };
  }

  /** @returns the path of the file in Pictures/Bob */
  async function save(id, as = 'png') {
    const { title, svg } = wanted(id);
    const data = as === 'svg' && svg ? portable(svg) : await png(id);
    const dir = path.join(app.getPath('pictures'), 'Bob'), ext = as === 'svg' && svg ? 'svg' : 'png';
    await fs.promises.mkdir(dir, { recursive: true });
    for (let n = 1; ; n++) {
      const file = path.join(dir, `${fileName(title)}${n > 1 ? ` (${n})` : ''}.${ext}`);
      try {
        await fs.promises.writeFile(file, data, { flag: 'wx' }); // never over an older one
        return file;
      } catch (e) {
        if (e.code !== 'EEXIST' || n > 500) throw e;
      }
    }
  }

  /** @param how 'bigger', 'smaller', 'fit', 'in', 'out', 'left', 'right', 'center' */
  function view(how) {
    if (!item) return false;
    tell('canvas:view', { how });
    return true;
  }

  /** Light or dark paper. Diagrams are drawn again by whoever listens. */
  function look(toDark) {
    dark = !!toDark;
    settings.set({ boardDark: dark });
    tell('canvas:look', { dark });
    heardLook.forEach((fn) => fn());
  }

  const api = {
    show, makeRoom, strokes, current, close, copy, save, view, look, png, lend, attention, used,
    isDark: () => dark,
    accent: () => settings.get('accent'),
    onAction: (fn) => (listeners.add(fn), () => listeners.delete(fn)),
    onLook: (fn) => (heardLook.add(fn), () => heardLook.delete(fn)),
    warm: open,
  };
  const sketch = (agent.sketch = new Sketch(api));
  agent.on?.('finished', () => {
    sketch.settle();
    // They pressed stop before the model heard of it, and will ask for something else now.
    if (sketch.objection) agent.lastReport = agent.lastReport?.replace(sketch.objection, '');
    sketch.objection = null;
  });
  /** What the model is told of the board when a conversation starts afresh. */
  agent.onBoard = () => {
    if (!item || item.waiting || !(item.svg || item.image)) return '';
    const source = String(item.source || '').slice(0, 2400);
    return `On the board over the screen, not in the screenshot: the ${item.kind} "${String(item.title).slice(0, 80)}".${source ? ` You made it with:\n${source}\n` : ''}`;
  };
  const skill = boardSkill({ board: api, sketch, talk, agent, input });
  talk.use?.({
    match(text) {
      if (DRAWN.test(text)) open(); // so that it is there when the first line is
      return skill.match(text);
    },
  });
  return api;
};
module.exports.fileName = fileName;
