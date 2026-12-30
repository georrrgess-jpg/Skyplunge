'use strict';
// CI under BOB_TEST. Synthetic subjects and pixels, real Electron overlay,
// preload and PNG round trip. No desktop capture, input or model request.
const { ipcMain, nativeImage, screen } = require('electron');
const { EventEmitter, once } = require('node:events');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const part = require('../src/main/parts/here');

module.exports = async ({ app, windows, eyes }) => {
  const timeout = setTimeout(() => app.exit(1), 30000);
  let remove, api, ok = false;
  try {
    const win = windows().overlay, wc = win.webContents;
    if (wc.isLoading()) await once(wc, 'did-finish-load');
    const talk = Object.assign(new EventEmitter(), { use() {} });
    const dir = fs.mkdtempSync(path.join(app.getPath('temp'), 'bob-here-'));
    const display = screen.getDisplayMatching(win.getBounds());
    const area = { x: display.bounds.x, y: display.bounds.y, w: 800, h: 500 };
    const frame = { w: area.w, h: area.h };
    const png = nativeImage.createFromBitmap(Buffer.alloc(area.w * area.h * 4, 255), { width: area.w, height: area.h }).toDataURL();
    const first = { key: 'first', x: area.x + 120, y: area.y + 150, w: 60, h: 24 };
    const second = { key: 'second', x: area.x + 420, y: area.y + 240, w: 50, h: 24 };
    let shown = [first, second], tick;
    const open = () => ({
      begin: async () => ({ offered: shown }), current: () => ({ area }), bind: async () => {},
      find: async () => new Map(shown.map((r) => [r.key, { ...r }])), capture: async () => ({ png, frame }),
    });
    const ctx = { windows, talk, parts: {}, agent: new EventEmitter(), app: { getPath: () => dir }, electron: { nativeImage },
      screen, toDip: (p) => p, eyes: { physicalBounds: (d) => d.bounds },
      send: (w, channel, data) => w.webContents.send(channel, data),
      listen: (target, channel, fn) => {
        const handler = (event, msg) => { if (event.sender === target().webContents) fn(msg); };
        ipcMain.on(channel, handler);
        remove = () => ipcMain.removeListener(channel, handler);
      } };
    const ask = async () => ({ steps: [{ subject: 1, to: 2, mark: 'line', label: 'Without returns', say: 'Returns explain the difference.' }] });
    api = part(ctx, { open, ask, every: (fn) => { tick = fn; } });
    const say = (text) => talk.daily.here.match(text, { direct: 'spoken' }).run();
    const drawn = () => wc.executeJavaScript('!!document.getElementById("here")');
    await say('Explain this right here');
    assert.ok(api.up && await drawn());
    await say('Save this');
    const files = fs.readdirSync(path.join(dir, 'Bob'));
    assert.equal(files.length, 1);
    const out = nativeImage.createFromPath(path.join(dir, 'Bob', files[0]));
    assert.deepEqual(out.getSize(), { width: frame.w, height: frame.h });
    assert.ok(out.toBitmap().some((b) => b < 90), 'export contains ink');
    // As in the app, which looks every 32 ms and reads everything about once a second.
    const within = async (ms, what) => {
      for (const end = Date.now() + ms; Date.now() < end; await sleep(32)) {
        await tick();
        if (await what()) return true;
      }
      return false;
    };
    const looks = () => wc.executeJavaScript('document.getElementById("here")?.toDataURL() ?? ""'), before = await looks();
    first.y += 52;
    assert.ok(await within(2500, async () => (await drawn()) && (await looks()) !== before), 'the line follows what it points at');
    shown = [first];
    assert.ok(await within(2500, async () => !await drawn()), 'missing second endpoint hides the whole comparison');
    await say('Clear');
    assert.ok(!api.up);
    console.log('PASS  Here overlay, added line, PNG, scroll and loss');
    // Move only our transparent overlay. The points are generated locally.
    // Check which display Windows used, the renderer scale and both endpoints.
    let projected;
    const board = require('../src/main/here/overlay').overlay({
      ...ctx, eyes, listen: undefined,
      toDip: (p) => screen.screenToDipPoint({ x: Math.round(p.x), y: Math.round(p.y) }),
      send(w, event, data) { projected = data; w.webContents.send(event, data); },
    });
    for (const d of screen.getAllDisplays()) {
      const p = eyes.physicalBounds(d);
      if (p.width < 640 || p.height < 480) continue;
      const a = { x: p.x + 110, y: p.y + 120, w: 80, h: 28 };
      const b = { x: p.x + 330, y: p.y + 240, w: 60, h: 28 };
      const line = { key: 'a', to: 'b', mark: 'line', label: 'Test line', also: [] };
      const words = { n: 1, total: 1, text: 'Test', keys: [] };
      const found = new Map([['a', a], ['b', b]]);
      const rect = { x: p.x, y: p.y, w: p.width, h: p.height };
      assert.ok(board.show(line, words, found, rect));
      await sleep(200);
      assert.ok(board.show(line, words, found, rect));
      const scale = await wc.executeJavaScript('window.devicePixelRatio');
      assert.equal(screen.getDisplayMatching(win.getBounds()).id, d.id);
      assert.equal(scale, d.scaleFactor);
      const origin = screen.dipToScreenPoint(win.getBounds());
      for (const [actual, expected] of [[projected.box, a], [projected.to, b]]) {
        assert.ok(Math.abs(origin.x + actual.x * scale - expected.x) <= 2, 'horizontal projection');
        assert.ok(Math.abs(origin.y + actual.y * scale - expected.y) <= 2, 'vertical projection');
      }
      assert.ok(await drawn());
      board.hide(true);
      console.log('PASS  Display ' + p.x + ',' + p.y + ' at ' + scale * 100 + '%');
    }
    ok = true;
  } catch (e) { console.error(e); } finally {
    api?.clear();
    remove?.();
    clearTimeout(timeout);
    app.exit(ok ? 0 : 1);
  }
};
