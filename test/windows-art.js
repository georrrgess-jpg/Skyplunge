'use strict';
// Pictures on a real Windows desktop: the board, the clipboard, the wallpaper,
// and drawing in the real Paint with the real mouse. OpenAI is a stand-in.
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const desktop = require('../src/main/art/desktop');
const { aside } = require('./small-model');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};

/**
 * Where a line that the mouse has drawn has holes. @param lines [[{ x, y }]] in dots of the picture, @param px its pixels
 * @returns { length, bare, broken }: dots along the lines, those with paper all around them, and the lines with a hole that can be seen
 */
function holes(lines, px, near = 3, most = 6) {
  const inked = (x, y) => {
    for (let v = Math.max(0, y - near); v <= Math.min(px.height - 1, y + near); v++) for (let u = Math.max(0, x - near); u <= Math.min(px.width - 1, x + near); u++) {
      const i = (v * px.width + u) * 4;
      if (Math.min(px.data[i], px.data[i + 1], px.data[i + 2]) < 215) return true;
    }
    return false;
  };
  const out = { length: 0, bare: 0, broken: 0 };
  for (const p of lines) {
    let run = 0, longest = 0;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y)));
      for (let k = 0; k < n; k++) {
        out.length++;
        if (inked(Math.round(a.x + ((b.x - a.x) * k) / n), Math.round(a.y + ((b.y - a.y) * k) / n))) run = 0;
        else (out.bare++, (longest = Math.max(longest, ++run)));
      }
    }
    if (longest > most) out.broken++;
  }
  return out;
}

/** A part of the screen in letters, since a log shows no pictures: "." white, "-" light, "=" grey, "~" bluish as around a sheet, "#" dark, else the first letter of its colour. */
function letters(px, cols = 110) {
  const rows = Math.max(1, Math.round((cols * px.height) / px.width / 2)), out = [];
  for (let v = 0; v < rows; v++) {
    let line = '';
    for (let u = 0; u < cols; u++) {
      const i = (Math.floor(((v + 0.5) * px.height) / rows) * px.width + Math.floor(((u + 0.5) * px.width) / cols)) * 4, [r, g, b] = [px.data[i], px.data[i + 1], px.data[i + 2]], most = Math.max(r, g, b), least = Math.min(r, g, b);
      line += least >= 251 ? '.' : least > 232 ? '-' : most < 60 ? '#' : most - least < 14 ? '=' : least > 180 && b === most ? '~' : r === most ? (g > 150 ? 'y' : g > 90 ? 'o' : 'r') : g === most ? 'g' : 'b';
    }
    out.push(line);
  }
  return out;
}

/** Notes every step on the way: when it began, how long it took and what came of it. @returns { lines, stop() } */
function watched(list) {
  const lines = [], t = Date.now(), back = [], short = (v) => { try { return (JSON.stringify(v, (k, x) => (typeof x === 'number' ? Math.round(x * 1e5) / 1e5 : ['data', 'image', 'strokes', 'points', 'expected', 'agent', 'input', 'uia', 'known', 'signal'].includes(k) ? undefined : x)) || String(v)).slice(0, 420); } catch { return typeof v; } };
  let deep = 0;
  for (const [of, name, tell = short, given = () => ''] of list) {
    const was = of[name], own = Object.hasOwn(of, name);
    if (typeof was !== 'function') continue;
    of[name] = function (...a) {
      const from = Date.now(), at = '  '.repeat(deep), end = (r, bad) => lines.push(`${((from - t) / 1000).toFixed(1)} s ${at}${name} ${given.call(this, ...a)}: ${bad ? `FAILED ${bad.message}` : tell.call(this, r)} (${Date.now() - from} ms)`);
      let r;
      try { r = was.apply(this, a); } catch (e) { end(null, e); throw e; }
      if (typeof r?.then !== 'function') return end(r), r;
      deep++;
      return r.then((v) => (deep--, end(v), v), (e) => { deep--; end(null, e); throw e; });
    };
    back.push(() => (own ? (of[name] = was) : delete of[name]));
  }
  return { lines, stop: () => back.forEach((f) => f()) };
}

module.exports = async ({ app, settings, input, eyes, uia, socket, agent, talk, wake, setTyping, windows, parts }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 600000);
  const fake = await require('./fake-images').start({ delay: 150 });
  process.env.BOB_API_BASE = fake.base;
  const script = [], captions = [];
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  socket.create = aside(async (_body, { onDelta }) => {
    onDelta('tool', script.length ? script.shift() : 'done ok\n');
    await sleep(20);
    return { id: 'r' + Math.random(), usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  });
  talk.on('caption', (c) => captions.push(c.text));
  const { studio, easel } = parts.art, board = parts.canvas;
  const until = async (ok, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (ok()) return true;
    return false;
  };
  const settled = () => until(() => !studio.job && !agent.running, 150000);
  const photo = async (name) => fs.writeFileSync(path.join(OUT, `${name}.png`), await eyes.full());

  /** Paint with its own brushes, sizes and exact colours, as he finds it himself. The drawing that is open stays as it is. */
  async function withTools({ paint, calls }) {
    if (!studio.planner) return console.log('NOTE  no planner for strokes here: Paint is not drawn in with its own tools');
    const { PaintApp, isPaint } = require('../src/main/art/paint-app'), { distance } = require('../src/main/art/paint-eye');
    const look = (area) => studio.dots(area), app1 = new PaintApp({ agent, look });
    const known = await app1.recognise(paint);
    console.log(`NOTE  Paint is recognised: ${known}, ${app1.version}; ${JSON.stringify(Object.fromEntries(Object.entries(app1.has).map(([k, r]) => [k, r && [r.name, r.type, r.x, r.y, r.w, r.h]])))}`);
    check('knows the tools of this Paint', known && app1.has.brush && app1.has.first, app1.version);
    if (!known) return;
    /** Everything about one Paint that he goes by, in numbers and in letters. */
    const all = async (a, name) => {
      const area = input.area(a.id), info = input.windowInfo(a.id) || {}, list = await a.things().catch(() => []);
      console.log(`NOTE  ${name}: window ${JSON.stringify([info.x, info.y, info.width, info.height])} at ${info.scale}, ${input.placement(a.id)?.state}, inside ${JSON.stringify(area)}, room ${JSON.stringify(a.room())}, says ${JSON.stringify(a.dots(list))} at ${a.percent(list)} %, sheet ${JSON.stringify(await a.paper().catch((e) => e.message))}`);
      console.log(`NOTE  ${name} has: ${list.map((r) => `${r.name}:${r.type}${r.front ? '!' : ''}@${[r.x, r.y, r.w, r.h].map(Math.round)}${r.value ? `=${r.value}` : ''}`).join('; ').slice(0, 5000)}`);
      if (area) for (const line of letters(await look(area))) console.log(`note  ${line}`);
    };
    const old = await app1.paper(), was = old && (await look(old)), said = app1.dots(app1.known);
    await all(app1, 'the open Paint');
    check('sees that something is drawn on that sheet, and where its edges are', old && old.ink > 0.05 && (!said || old.w > said.w * 0.9), JSON.stringify([old, said]));
    const asked = calls.length, t = Date.now();
    let his = null; // the Paint that he takes for the picture
    const proto = PaintApp.prototype, sheetOf = (r) => JSON.stringify(r && { x: r.x, y: r.y, w: r.w, h: r.h, ink: Number(r.ink?.toFixed(5)), cut: r.cut, doubt: r.doubt }), trace = watched([
      [studio, 'inPaint'], [studio, 'inside', undefined, (_c, box) => JSON.stringify(box)], [studio, 'paintWith', (r) => { his = r?.app || his; return JSON.stringify(r && { window: String(r.app?.id), ...r, app: undefined }); }],
      [studio, 'toDraw', (r) => `${r?.width} x ${r?.height}`], [studio.planner, 'plan', (r) => `${r?.steps?.length} steps, ${r?.steps?.reduce((n, s) => n + s.strokes.length, 0)} strokes, ${Math.round((r?.ms || 0) / 1000)} s`, (_i, box, o) => JSON.stringify([box, o.seconds, o.pace, o.tools?.sizes, o.tools?.fill, o.tools?.custom])],
      [agent, 'open', undefined, (what) => what], [agent, 'bring', undefined, String], [input, 'focusWindow', undefined, String], [input, 'showForeground', undefined, (...a) => a.join(' ')],
      [proto, 'recognise', undefined, String], [proto, 'paper', function (r) { return `${sheetOf(r)} in ${JSON.stringify(this.known ? this.room() : null)}, says ${JSON.stringify(this.dots(this.known || []))} at ${this.percent(this.known || [])} %`; }],
      [proto, 'enlarge', function (r) { return `${r} ${JSON.stringify(this.input.area(this.id))}`; }], [proto, 'atFullSize'], [proto, 'fromAfar', sheetOf], [proto, 'spread', function (r) { return `${sheetOf(r)}, scale ${this.scale}`; }, (ratio) => ratio.toFixed(2)],
      [proto, 'tryOut', function (r) { return `${JSON.stringify(r)}, pace ${this.pace}, grows ${this.grows}, ${JSON.stringify([this.scale, this.sizes, this.cost])}, lines ${JSON.stringify(this.tried)}`; }], [proto, 'take', undefined, String], [proto, 'plainBrush'], [proto, 'openSizes', (r) => JSON.stringify(r?.map((s) => [s.name, s.size, s.x, s.y, s.selected]))], [proto, 'choose', undefined, (r) => r.name], [proto, 'shut', undefined, String], [proto, 'grow', undefined, String],
      [proto, 'size', undefined, String], [proto, 'write', undefined, (f, v) => `${f?.name} ${v}`], [proto, 'mix', undefined, String], [proto, 'remember', undefined, String], [proto, 'gone'], [proto, 'shows'], [proto, 'key', undefined, (...k) => k.join('+')],
    ]);
    // Each pause and why, whatever he waits for, and how many lines he gets done.
    const since = () => ((Date.now() - t) / 1000).toFixed(1), hears = agent.emit, paces = [];
    let hand = null, drawnThen = 0;
    studio.noted = (text) => trace.lines.push(`${since()} s * ${text}`);
    agent.emit = function (kind, ...a) { if (kind === 'caption' || kind === 'state') trace.lines.push(`${since()} s > ${kind} ${a.map((x) => x?.text ?? x).join(' ')}`.slice(0, 200)); return hears.apply(this, [kind, ...a]); };
    const clock = setInterval(() => {
      hand = studio.brush || hand;
      const n = hand?.count.lines || 0;
      paces.push(`${since()}:${n}`);
      if (hand && n === drawnThen && studio.brush) trace.lines.push(`${since()} s * no line for 5 s: ${JSON.stringify({ count: hand.count, waits: hand.waits, front: String(input.foreground()), open: hand.app.open(), window: hand.window, key: hand.key(), idle: input.userIdleFor(), busy: hand.app.busy, left: Math.round(hand.left), limit: hand.limit, away: hand.away })}`);
      drawnThen = n;
    }, 5000);
    talk.submit('copy the photo harbour view.jpg from my downloads in Paint quickly');
    // In the middle of it the mouse goes elsewhere, as if somebody had taken it.
    let taken = 0;
    if (await until(() => studio.brush?.count.lines > 25 || (!studio.job && Date.now() - t > 5000), 100000) && studio.brush) {
      taken = studio.brush.count.lines;
      input.raw.moveTo(300, 20);
      await sleep(1500);
      const { brush } = studio;
      check('waits while the user has the mouse', brush && brush.count.pauses > 0 && brush.count.lines <= taken + 2, `${taken} lines, then ${brush?.count.lines}, ${brush?.count.pauses} pauses`);
    } else check('begins to draw with its own tools', false, captions.at(-1) || '');
    const ended = await settled();
    clearInterval(clock);
    agent.emit = hears;
    studio.noted = null;
    trace.stop();
    console.log(`NOTE  his hand: ${ended ? 'came to an end' : 'STILL AT IT'}, ${JSON.stringify(hand && { ...hand.count, away: hand.away, limit: hand.limit, slow: hand.slow, map: hand.map })}; lines by the second ${paces.join(' ')}`);
    if (!ended) studio.job?.stop.abort();
    check('is done in the time that “quickly” gives him', ended && Date.now() - t < 130000, `${since()} s`);
    const { lastPainted: done } = studio;
    await photo('art-paint-tools');
    for (const line of trace.lines.filter((l, i, a) => a.length < 200 || !/ (?:write|shows|gone|key|remember|state) /.test(l)).slice(0, 260)) console.log(`note  ${line}`);
    for (const w of input.listWindows().filter(isPaint)) console.log(`NOTE  a Paint at the end: ${JSON.stringify([String(w.id), w.title, w.front, input.placement(w.id)?.state, input.area(w.id)])}`);
    if (his && String(his.id) !== String(paint)) await all(his, 'his own Paint');
    console.log(`NOTE  Paint with its own tools: ${JSON.stringify(done && { ...done, wish: undefined })}, ${((Date.now() - t) / 1000).toFixed(1)} s in all; ${captions.at(-1) || ''}`);
    check('copies a photo with exact colours, for nothing', done && calls.length === asked && done.lines > taken, `${done?.lines} lines in ${Math.round((done?.ms || 0) / 1000)} s`);
    if (!done) return;
    const goal = await easel.read({ src: `data:image/jpeg;base64,${fs.readFileSync(path.join(__dirname, '..', 'assets', 'drawn-by-bob.jpg')).toString('base64')}`, most: 1100 }), off = distance(await look(done.box), goal);
    check('and it looks like the photo', off < 40, `${off.toFixed(1)} of 255 away from it`);
    // The first Paint, behind the new one, still has what was on it.
    const others = input.listWindows().filter(isPaint);
    check('took a Paint of his own for it, as large as the screen', his && String(his.id) !== String(paint) && others.length > 1 && (input.placement(his.id)?.state ?? 'max') === 'max', `${others.length} windows`);
    if (was) {
      input.focusWindow(paint);
      await sleep(700);
      check('leaves the drawing that was open alone', distance(await look(old), was) < 2, `${others.length} windows`);
    }
  }

  try {
    settings.set({ onboarded: true });
    await sleep(2500);
    windows().settingsWindow?.close();
    await wake({ keyboard: true });
    setTyping(false);

    // His own hand, watched from the first line to the last.
    let t = Date.now();
    await talk.submit('draw a fox in the snow at sunset, keep it free');
    const seen = Date.now() - t;
    await settled();
    check('draws a picture himself, for nothing', board.current()?.title && agent.spent === 0 && !fake.asked.length, `begun after ${seen} ms, finished after ${Date.now() - t} ms`);
    await sleep(700);
    await photo('art-board');
    t = Date.now();
    await talk.submit('make it night');
    await settled();
    check('changes it at once', studio.now.versions.length === 2, `${Date.now() - t} ms`);
    // The image model's part, by the stand-in.
    await talk.submit('make a picture of a teapot');
    await settled();
    check('shows what the image model made', studio.version.image && !studio.version.script && agent.spent > 0, `$${agent.spent.toFixed(4)}`);

    // Copied, and found again as "the picture I copied".
    await talk.submit('draw a cat, keep it free');
    await settled();
    await board.copy();
    const back = await studio.copied();
    const size = back && (await easel.read({ src: back, most: 4000 }));
    check('a copied picture can be worked on', size?.width > 600, size ? `${size.width}x${size.height}` : 'nothing on the clipboard');

    // A picture of theirs, by the name of its file, redrawn by hand from the first shape to the last light.
    const folder = path.join(OUT, `files-${process.pid}`, 'Downloads');
    fs.mkdirSync(folder, { recursive: true });
    fs.copyFileSync(path.join(__dirname, '..', 'assets', 'drawn-by-bob.jpg'), path.join(folder, 'harbour view.jpg'));
    app.setPath('downloads', folder);
    const calls = fake.asked.length;
    t = Date.now();
    await talk.submit('draw the photo harbour view.jpg from my downloads');
    await settled();
    check('redraws a picture from a file, for nothing', !!studio.version?.ref && fake.asked.length === calls, `${Date.now() - t} ms, ${captions.at(-1) || ''}`);
    await sleep(700);
    await photo('art-reference');

    if (process.platform === 'win32') {
      const before = desktop.get(), said = await studio.wallpaper(false);
      const set = desktop.get();
      check('becomes the wallpaper', said.ok && /\.png$/i.test(set) && set !== before, `${said.text} ${set}`);
      const undone = await studio.wallpaper(true);
      check('and the old wallpaper comes back', before ? desktop.get() === before : !undone.ok, before || 'there was none');
      board.close();

      // Paint: the canvas is the white area in its window.
      spawn('mspaint.exe', { detached: true, stdio: 'ignore' }).unref();
      const open = await until(() => /paint/i.test(input.foregroundTitle()), 15000);
      check('Paint opens', open, input.foregroundTitle());
      if (open) {
        await sleep(1500);
        const shot = await eyes.grab(), px = await easel.read({ src: shot.dataUrl, most: 4096 });
        const white = (x, y) => { const i = (y * px.width + x) * 4; return px.data[i] > 249 && px.data[i + 1] > 249 && px.data[i + 2] > 249; };
        // The longest white run in the middle of the window tells where the canvas is.
        const { x, y, width, height } = input.windowInfo(input.foreground()), kx = px.width / shot.bounds.width, ky = px.height / shot.bounds.height;
        const row = Math.round((y - shot.bounds.y + height * 0.55) * ky);
        let left = 0, right = 0;
        for (let i = Math.max(0, Math.round((x - shot.bounds.x) * kx)), from = i, to = Math.min(px.width - 1, Math.round((x - shot.bounds.x + width) * kx)); i <= to; i++) {
          if (!white(i, row)) from = i + 1;
          else if (i - from > right - left) (left = from), (right = i);
        }
        let top = row, bottom = row;
        const mid = (left + right) >> 1;
        while (top > 0 && white(mid, top - 1)) top--;
        while (bottom < px.height - 1 && white(mid, bottom + 1)) bottom++;
        const box = [left + 6, top + 6, right - 6, bottom - 6];
        check('finds the canvas', right - left > 200 && bottom - top > 150, box.join());
        const own = input.area(input.foreground()), { planner } = studio, at = [box[0] / kx + shot.bounds.x, box[1] / ky + shot.bounds.y, box[2] / kx + shot.bounds.x, box[3] / ky + shot.bounds.y];
        check('knows the inside of the window', own && at[0] >= own.x && at[1] >= own.y && at[2] <= own.x + own.w && at[3] <= own.y + own.h && own.w <= width && own.h <= height, JSON.stringify([own, at.map(Math.round), [x, y, width, height]]));
        // What Paint calls its colours differs from one version to the next.
        const paint = input.foreground(), list = await uia.outline(paint, { patience: 1500 });
        const called = await uia.scout.ask({ kind: 'named', hwnds: uia.layers(paint), names: ['Black', 'Red', 'Brown', 'Color', 'Colour'], partly: true }, 1500);
        console.log(`NOTE  Paint lists: ${(list?.items || []).map((r) => `${r.name}:${r.type}`).join('; ').slice(0, 900)}`);
        console.log(`NOTE  Paint has by name: ${JSON.stringify((called || []).map?.((r) => [r.name, r.type, r.x, r.y, r.w, r.away || false]))}`.slice(0, 1500));
        const squares = await studio.squares({ x: Math.round(at[0]), y: Math.round(at[1]) }).catch((e) => e.message);
        console.log(`NOTE  Paint's colours by eye: ${squares instanceof Map ? JSON.stringify([...squares].map(([n, p]) => [n, p.x, p.y])) : squares}`);
        studio.planner = null; // first as in any program with a canvas, with what is in its hand. Paint's own tools have their turn below
        t = Date.now();
        script.push(`canvas ${box.join(' ')} draw an orange cat +free\ndone There it is.\n`);
        talk.submit('scripted test request');
        await sleep(100);
        await settled();
        const took = Math.round((Date.now() - t) / 1000);
        await photo('art-paint');
        const after = await easel.read({ src: (await eyes.grab()).dataUrl, most: 4096 });
        let drawn = 0, orange = 0;
        for (let v = box[1]; v < box[3]; v++) for (let u = box[0]; u < box[2]; u++) {
          const i = (v * after.width + u) * 4, [r, g, b] = after.data.slice(i, i + 3);
          if (r + g + b < 690) drawn++;
          if (r > 200 && g > 90 && g < 190 && b < 130) orange++;
        }
        const share = drawn / ((box[2] - box[0]) * (box[3] - box[1]));
        check('draws in Paint with the mouse', share > 0.01 && took < 90, `${(share * 100).toFixed(1)}% covered in ${took} s. ${agent.lastReport || ''}`);
        check('and in the colours of Paint', orange > 200, `${orange} orange dots`);

        // The same canvas, empty again, for a picture that they copied.
        const { clipboard, ClipboardItem, nativeImage } = require('electron');
        const png = nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'drawn-by-bob.jpg')).toPNG();
        await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]);
        await input.combo(['escape']);
        await input.combo(['ctrl', 'a']);
        await input.combo(['delete']);
        await sleep(700);
        const ink = async () => { const p = await easel.read({ src: (await eyes.grab()).dataUrl, most: 4096 }); let n = 0; for (let v = box[1]; v < box[3]; v += 2) for (let u = box[0]; u < box[2]; u += 2) { const i = (v * p.width + u) * 4; if (p.data[i] + p.data[i + 1] + p.data[i + 2] < 690) n++; } return (n * 4) / ((box[2] - box[0]) * (box[3] - box[1])); };
        const empty = await ink();
        check('the canvas is empty again', empty < 0.01, `${(empty * 100).toFixed(1)}%`);
        // Lines that end where the next one begins are drawn in one go: do they come out whole, and as fast as planned?
        const hand = require('../src/main/art/hand'), { plan: planned } = hand, strokeOf = input.stroke, plans = [], drawnLines = [];
        hand.plan = (...a) => (plans.push(planned(...a)), plans.at(-1));
        input.stroke = function (points) { drawnLines.push(points); return strokeOf.apply(this, arguments); };
        t = Date.now();
        script.push(`canvas ${box.join(' ')} draw a house with a tree +free\ndone There it is.\n`);
        talk.submit('scripted test request for a house');
        await sleep(100);
        await settled();
        Object.assign(hand, { plan: planned });
        input.stroke = strokeOf;
        const whole = await studio.wide(), dots = await easel.read({ src: whole.src, most: 8192 }), fx = dots.width / whole.bounds.width, fy = dots.height / whole.bounds.height;
        const { steps: sheets = [], ms: hoped = 0 } = plans[0] || {}, outlines = new Set(sheets.filter((s) => s.outline).flatMap((s) => s.lines));
        const edges = drawnLines.filter((l) => outlines.has(l)), found = holes(edges.map((l) => l.map((p) => ({ x: (p.x - whole.bounds.x) * fx, y: (p.y - whole.bounds.y) * fy }))), dots);
        const real = Number(/in (\d+) s/.exec(agent.lastReport || '')?.[1]) || (Date.now() - t) / 1000;
        console.log(`NOTE  Paint, a house: planned ${(hoped / 1000).toFixed(1)} s, really ${real.toFixed(1)} s with ${drawnLines.length} lines, ${((Date.now() - t) / 1000).toFixed(1)} s from the request to the end`);
        check('joined lines come out unbroken', edges.length > 5 && !found.broken && found.bare < found.length * 0.01, `${edges.length} outlines, ${found.length} dots long, ${found.bare} bare, ${found.broken} broken`);
        await photo('art-paint-lines');
        await input.combo(['escape']);
        await input.combo(['ctrl', 'a']);
        await input.combo(['delete']);
        await sleep(700);
        // Selecting everything has put the brush out of Paint's hand: he has to take it up again himself.
        const reports = [], hear = agent.outside.hear;
        agent.outside.hear = function (r) { reports.push(r); return hear.apply(this, arguments); };
        t = Date.now();
        const steps = [], since = () => `${((Date.now() - t) / 1000).toFixed(1)}`, { click, stroke } = input, { findNamed } = agent, { mark } = easel;
        let run = 0;
        input.click = function (x, y) { steps.push(`${since()} after ${run} lines: press ${x},${y}`); run = 0; return click.apply(this, arguments); };
        input.stroke = function () { run++; return stroke.apply(this, arguments); };
        agent.findNamed = async function (names) { const hit = await findNamed.apply(this, arguments); steps.push(`${since()} look for ${names}: ${hit ? `${hit.name || ''} ${hit.x},${hit.y}` : 'none'}`); return hit; };
        easel.mark = async function () { const m = await mark.apply(this, arguments); steps.push(`${since()} sees ${m}`); return m; };
        script.push(`canvas ${box.join(' ')} draw it +copied\ndone There it is.\n`);
        talk.submit('scripted test request about the copied picture');
        await sleep(100);
        await settled();
        const full = await ink(), p = await easel.read({ src: (await eyes.grab()).dataUrl, most: 4096 }), hues = {};
        for (let v = box[1]; v < box[3]; v += 2) for (let u = box[0]; u < box[2]; u += 2) { const i = (v * p.width + u) * 4, c = [...p.data.slice(i, i + 3)]; if (Math.min(...c) < 245) { const h = c.map((n) => Math.round(n / 32)).join('-'); hues[h] = (hues[h] || 0) + 4; } }
        for (const line of steps) console.log(`note  ${line}`);
        check('and in its colours', Object.entries(hues).filter(([h, n]) => n > 300 && Math.max(...h.split('-')) - Math.min(...h.split('-')) > 1).length > 2, JSON.stringify(Object.entries(hues).sort((a, b) => b[1] - a[1]).slice(0, 14)));
        await photo('art-paint-reference');
        check('draws a copied picture in Paint', full > empty + 0.05 && Date.now() - t < 150000, `${(full * 100).toFixed(1)}% covered in ${Math.round((Date.now() - t) / 1000)} s. ${reports.join(' / ')}`);
        Object.assign(input, { click, stroke });
        Object.assign(agent, { findNamed });
        Object.assign(easel, { mark });
        studio.planner = planner;
        await withTools({ paint, calls: fake.asked });
      }
    }
  } catch (e) {
    check('no errors', false, e.stack);
  }
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} checks passed`);
  await fake.close();
  // Opened above. It holds on to this program's output, so the check would never be over.
  if (process.platform === 'win32') try { execFileSync('taskkill', ['/F', '/IM', 'mspaint.exe'], { stdio: 'ignore' }); } catch {}
  app.exit(results.every(Boolean) && results.length ? 0 : 1);
};
Object.assign(module.exports, { holes, letters, watched });
