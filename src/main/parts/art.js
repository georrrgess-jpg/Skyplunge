'use strict';
// Bob's studio in the app: gives the studio its easel (a hidden page that turns
// drawings into pixels), its helpers and the key, and lets it hear plain wishes.
const fs = require('fs');
const path = require('path');
const { ImageMaker } = require('../art/images');
const { Studio } = require('../art/studio');
const { Sources, kindOf, privateWindow } = require('../art/sources');
const { paintLauncher } = require('../art/paint-launch');
const desktop = require('../art/desktop');

const IDLE_MS = 90e3; // the easel and the tracer go away when nobody draws
const SLOW_MS = 25e3;

module.exports = (ctx) => {
  const { talk, agent, settings, eyes, send } = ctx;

  // --------------------------------------------------------------- the easel ---
  let win = null, loaded = null, count = 0, idle = null;
  const jobs = new Map();
  // Register before the page is ready. A cancelled request must free its timer
  // and slot even if neither the page nor the worker ever answers. Retire
  // stranded work only when it isn't serving another request.
  function request(queue, signal, start, ms, timeout, retire) {
    const job = ++count;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(timeout, ms);
      const finish = (fn) => (value) => {
        if (!queue.delete(job)) return;
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        fn(value);
      };
      const entry = { resolve: finish(resolve), reject: finish(reject) };
      const abort = () => {
        entry.reject(signal.reason);
        if (!queue.size) retire();
      };
      queue.set(job, entry);
      if (signal?.aborted) return abort();
      signal?.addEventListener('abort', abort, { once: true });
      try { start(job, entry); } catch (e) { entry.reject(e); }
    });
  }
  // Failure before 'ready' used to leave a drawing waiting forever. Retire
  // this window and its pending calls together. A later drawing gets a new one.
  function open() {
    if (win && !win.isDestroyed()) return loaded;
    win?.lost('The drawing window closed.');
    win = ctx.makeWindow('art-easel', { width: 200, height: 200, skipTaskbar: true, focusable: false });
    const mine = win;
    loaded = new Promise((resolve, reject) => {
      const timer = setTimeout(() => mine.lost('The drawing window didn’t start in time.'), SLOW_MS);
      mine.ready = () => { clearTimeout(timer); resolve(mine); };
      mine.lost = (why) => {
        clearTimeout(timer);
        if (win !== mine) return;
        win = loaded = null;
        const error = new Error(why);
        reject(error);
        for (const j of jobs.values()) j.reject(error);
        if (!mine.isDestroyed()) mine.destroy();
      };
    });
    mine.webContents.on('render-process-gone', () => mine.lost('The drawing window stopped responding. Try again.'));
    mine.webContents.on('did-fail-load', (_event, _code, _description, _url, main) => {
      if (main !== false) mine.lost('The drawing window couldn’t load. Try again.');
    });
    mine.once('closed', () => mine.lost('The drawing window closed.'));
    return loaded;
  }
  ctx.listen(() => win, 'canvas:easelready', () => win?.ready());
  ctx.listen(() => win, 'canvas:easeldone', ({ job, value, error }) => {
    const j = jobs.get(job);
    if (error) j?.reject(new Error(`the picture could not be read: ${error}`));
    else j?.resolve(value);
  });
  const rest = () => {
    clearTimeout(idle);
    idle = setTimeout(() => {
      if (jobs.size || traces.size || studio.job) return rest();
      win?.destroy();
      win = null;
      worker?.terminate();
      worker = null;
    }, IDLE_MS);
    idle.unref?.();
  };
  const call = (name) => async (args, signal) => {
    signal?.throwIfAborted();
    const ready = open(), mine = win;
    rest();
    return request(jobs, signal, (job, entry) => {
      ready.then(() => {
        if (!jobs.has(job)) return;
        if (win !== mine || mine.isDestroyed()) throw new Error('The drawing window closed.');
        send(mine, 'canvas:easel', { job, name, args });
      }).catch(entry.reject);
    }, SLOW_MS, () => mine.lost('The drawing window didn’t answer. Try again.'), () => mine.lost('Drawing stopped.'));
  };
  const easel = Object.fromEntries(['read', 'mark', 'picture', 'crop', 'grid', 'effect', 'compare', 'region'].map((n) => [n, call(n)]));

  /** Both are there by the time that the picture is composed. */
  easel.warm = () => (open().catch(() => {}), tracer(), rest());

  // -------------------------------------------------------------- the tracer ---
  let worker = null;
  const traces = new Map();
  function tracer() {
    if (!worker) {
      const { Worker } = require('worker_threads');
      const mine = (worker = new Worker(path.join(__dirname, '..', 'art', 'trace-worker.js')));
      worker.on('message', ({ job, value, error }) => {
        const t = traces.get(job);
        if (error) t?.reject(new Error(error));
        else t?.resolve(value);
      });
      const lost = (e) => {
        // A retired worker can emit both error and exit, even after a new
        // worker has begun planning the next drawing.
        if (worker !== mine) return;
        worker = null;
        for (const t of traces.values()) t.reject(e instanceof Error ? e : new Error('tracing stopped'));
      };
      worker.on('error', lost);
      worker.on('exit', lost);
      worker.unref();
    }
    return worker;
  }
  async function trace(image, options, signal) {
    signal?.throwIfAborted();
    const mine = tracer();
    rest();
    const retire = () => {
      if (worker !== mine) return;
      worker = null;
      mine.terminate();
    };
    return request(traces, signal, (job) => mine.postMessage({ job, image, options }), 2 * SLOW_MS, () => {
      for (const t of traces.values()) t.reject(new Error('Planning the strokes took too long. I stopped drawing.'));
      retire();
    }, retire);
  }

  /** The picture that the user has copied, and nothing else of the clipboard. */
  async function copied() {
    const [item] = await ctx.clipboard.read();
    if (!item?.types.includes('image/png') || (await ctx.clip.isSecret())) return null;
    const blob = await item.getType('image/png');
    return blob.size > 40 << 20 ? null : `data:image/png;base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;
  }

  // The board is made by another part, which may start after this one.
  const board = new Proxy({}, { get: (_, k) => (...a) => { const b = ctx.parts.canvas; if (!b?.[k]) throw new Error('the board is not available'); return b[k](...a); } });
  const heard = [];
  const later = { onAction: (fn) => heard.push(fn) };
  const maker = new ImageMaker({ getKey: () => settings.key(), session: () => ctx.agent.thrift?.session, onCost: (usd, session) => talk.addCost(usd, true, null, 'picture', session) });
  // Where a picture of theirs may be. The screen itself is looked at last, and only the window in front.
  const { input } = ctx;
  const sources = new Sources({
    copied, files: ctx.files,
    front: () => { const id = input.foreground(), w = input.listWindows().find((x) => x.front) || {}; return { id, title: w.title || input.foregroundTitle?.() || '', exe: w.exe || input.foregroundExe?.() || '' }; },
    look: async ({ id, title }, signal) => {
      // A new tab in the same window can be private. Never use a capture
      // taken while a different tab or window was in front.
      const same = () => String(input.foreground()) === String(id) &&
        (input.foregroundTitle?.() ?? title) === title;
      signal?.throwIfAborted();
      if (!same()) return null;
      const a = input.area(id), b = eyes.physicalBounds(eyes.current());
      if (!a) return null;
      const x = Math.max(0, (a.x - b.x) / b.width), y = Math.max(0, (a.y - b.y) / b.height), p = input.cursor?.();
      const bytes = await eyes.full();
      signal?.throwIfAborted();
      if (!same()) return null;
      return { src: `data:image/png;base64,${bytes.toString('base64')}`, area: { x, y, w: Math.min(1, (a.x + a.w - b.x) / b.width) - x, h: Math.min(1, (a.y + a.h - b.y) / b.height) - y }, pointer: p ? { x: (p.x - b.x) / b.width, y: (p.y - b.y) / b.height } : null };
    },
    region: easel.region,
    beside: async (side, signal) => {
      const b = eyes.physicalBounds(eyes.current()), half = b.x + b.width / 2;
      const all = input.listWindows().filter((w) => !/^mspaint(?:\.exe)?$/i.test(w.exe || '') && !w.min && input.placement(w.id)?.state !== 'min').map((w) => ({ ...w, area: input.area(w.id) })).filter((w) => w.area && w.area.w > 160 && w.area.h > 120 && w.area.x < b.x + b.width && w.area.x + w.area.w > b.x);
      const wide = (w) => w.area.w > b.width * 0.62, there = (w) => (w.area.x + w.area.w / 2 < half) === (side === 'left');
      const hit = side ? all.find((w) => !wide(w) && there(w)) || all.find(wide) : all[0];
      if (!hit) return null;
      // Let Sources explain privacy without bringing a private tab or a
      // password manager into view, or selecting a different window instead.
      if (privateWindow(hit)) return hit;
      if (!hit.front) {
        signal?.throwIfAborted();
        await agent.bring?.(hit.id, signal).catch?.(() => {}); // or a picture of the screen would show what lies over it
        signal?.throwIfAborted();
        await new Promise((r) => setTimeout(r, 350));
        signal?.throwIfAborted();
      }
      return { id: hit.id, title: hit.title, exe: hit.exe, ...(side && wide(hit) ? { half: side } : {}) };
    },
  });
  // What turns a picture into strokes for the mouse. It thinks for a while, so it does that on the side.
  const planner = fs.existsSync(path.join(__dirname, '..', 'art', 'mouse-plan.js')) ? {
    plan: (image, box, options, signal) => trace(image, { mouse: { ...options, box } }, signal),
    touchUp: (image, seen, box, options, signal) => trace(image, { mouse: { ...options, box, seen } }, signal),
  } : null;
  const studio = new Studio({
    board: new Proxy(board, { get: (_, k) => (k === 'onAction' ? later.onAction : board[k]) }), maker, easel, trace, planner, agent, talk, desktop, copied, sources,
    pictures: process.platform === 'win32' ? () => ctx.app.getPath('pictures') : null,
    launchPaint: ctx.isWin ? paintLauncher(ctx) : null,
    screenSize: () => { const { bounds, scaleFactor } = eyes.current(); return [bounds.width * scaleFactor, bounds.height * scaleFactor]; },
    grab: () => eyes.grab(),
    wide: async () => ({ src: `data:image/png;base64,${(await eyes.full()).toString('base64')}`, bounds: eyes.physicalBounds(eyes.current()) }), // every dot of the screen
    budget: () => settings.get('budget'),
    kept: { get: () => settings.get('wallpaper'), set: (wallpaper) => settings.set({ wallpaper }) },
  });
  /** A picture let go over his bar or his board. The bytes say what it is, not the page. */
  function dropped({ name, image } = {}) {
    if (ctx.parts.lacking?.took()) return; // it was the answer to “which photo?”
    const bytes = Buffer.from(String(image || '').split(';base64,')[1] || '', 'base64'), kind = kindOf(bytes), called = String(name || '').replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 80) || 'your picture';
    if (!kind) return talk.emit('caption', { kind: 'done', text: `I can’t open ${called} as a picture. A JPG or PNG up to 40 MB works.`, voice: '' });
    try {
      studio.given({ image: `data:image/${kind};base64,${bytes.toString('base64')}`, name: called });
      talk.emit('caption', { kind: 'done', text: 'Nice one. Shall I draw it?', voice: '' });
    } catch (e) {
      console.error('Dropped picture:', e.message);
    }
  }
  ctx.listen(() => ctx.windows?.().island, 'island:dropped', dropped);
  setImmediate(() => {
    ctx.parts.canvas?.onAction?.((a) => heard.forEach((fn) => fn(a)));
    ctx.parts.canvas?.listen?.('dropped', dropped);
  });
  agent.studio = studio;
  talk.use?.(studio.skill());
  talk.use?.(studio.whileDrawing());
  ctx.onQuit?.(() => {
    clearTimeout(idle);
    studio.job?.stop.abort();
    win?.lost('Bob is closing.');
    worker?.terminate();
  });
  return { studio, maker, easel, trace, sources };
};
