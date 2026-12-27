'use strict';
// Opt-in, Windows x64 only. Run from the project root with
// node --require ./test/own-home.js --test test/scoped-controls-native.js
//
// No foreground, point, keyboard or mouse queries. All handles are created
// below, never shown, and checked for ownership before every provider read.
// A hidden window MUST fail the production lookup. For the positive tests
// we exercise the pure matcher on a copy of the native labels and geometry.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { Worker } = require('node:worker_threads');
const { sign, leave } = require('../src/main/leave');
const { request } = require('../src/main/easier/lens');
const { lookup } = require('../src/main/easier/control-scope');

function fixture() {
  const koffi = require('koffi'), user = koffi.load('user32.dll');
  const create = user.func('intptr __stdcall CreateWindowExW(uint32 ex, str16 cls, str16 name, uint32 style, int x, int y, int w, int h, intptr parent, intptr menu, intptr instance, void *param)');
  const owner = user.func('uint32 __stdcall GetWindowThreadProcessId(intptr hwnd, _Out_ uint32 *pid)');
  const visible = user.func('int __stdcall IsWindowVisible(intptr hwnd)');
  const destroy = user.func('int __stdcall DestroyWindow(intptr hwnd)');
  const rename = user.func('int __stdcall SetWindowTextW(intptr hwnd, str16 text)');
  const comboInfo = user.func('int __stdcall GetComboBoxInfo(intptr hwnd, void *info)');
  const state = user.func('intptr __stdcall SendMessageW(intptr hwnd, uint32 msg, uintptr w, intptr l)');
  const peek = user.func('int __stdcall PeekMessageW(void *msg, intptr hwnd, uint32 first, uint32 last, uint32 how)');
  const dispatch = user.func('intptr __stdcall DispatchMessageW(void *msg)');
  const instance = koffi.load('kernel32.dll').func('intptr __stdcall GetModuleHandleW(str16 name)')(null);
  const box = { x: -29000, y: -29000, width: 880, height: 360, scale: 1 };
  // WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, WS_POPUP | WS_CLIPCHILDREN.
  // Never request WS_VISIBLE, including for the combo that owns the edit.
  const root = create(0x08000080, '#32770', 'Scoped controls test', 0x82000000, box.x, box.y, box.width, box.height, 0, 0, instance, null);
  const children = [];
  function hidden(hwnd) {
    const pid = [0];
    assert.ok(hwnd && (hwnd === root || children.includes(hwnd)), 'fixture HWND required');
    assert.ok(owner(hwnd, pid));
    assert.equal(pid[0], process.pid);
    assert.equal(visible(hwnd), 0);
  }
  // Windows may send WM_GETOBJECT while UIA reads this process. Pump only
  // the fixture's queue, and always tear down the parent and children.
  hidden(root);
  const msg = Buffer.alloc(64);
  const pump = setInterval(() => { while (peek(msg, root, 0, 0, 1)) dispatch(msg); }, 5);
  return {
    root, box, children,
    add(cls, name, x, y, flags = 0) {
      const hwnd = create(0, cls, name, 0x40000000 + flags, x, y, 125, 24, root, 100 + children.length, instance, null);
      children.push(hwnd);
      hidden(hwnd);
      return hwnd;
    },
    comboEdit(combo) {
      hidden(combo);
      // COMBOBOXINFO on x64. Use only the edit owned by our own combo.
      const info = Buffer.alloc(64);
      info.writeUInt32LE(info.length);
      assert.ok(comboInfo(combo, info));
      assert.equal(info.readBigUInt64LE(40), BigInt(combo));
      const edit = Number(info.readBigUInt64LE(48));
      children.push(edit);
      hidden(edit);
      return edit;
    },
    caption(hwnd, name) { hidden(hwnd); assert.ok(rename(hwnd, name)); },
    checked(hwnd, on) { hidden(hwnd); state(hwnd, 0xf1, Number(on), 0); }, // BM_SETCHECK sets fixture data, never a click
    check() { hidden(root); children.forEach(hidden); },
    dispose() { clearInterval(pump); assert.ok(destroy(root)); },
  };
}

async function readFixture(f, run) {
  const stop = sign(), worker = new Worker(require.resolve('../src/main/uia-worker'), { workerData: { stop, fixture: f.children } });
  const next = () => once(worker, 'message', { signal: AbortSignal.timeout(6000) }).then(([m]) => m);
  let id = 0;
  async function ask(job) {
    f.check();
    const answer = next();
    worker.postMessage({ ...job, id: ++id });
    const result = await answer;
    f.check();
    assert.equal(result.id, id);
    assert.ok(!result.result?.error, result.result?.error);
    return result.result;
  }
  try {
    assert.ok((await next()).ready, 'Windows UI Automation must be available');
    // The owner is ours too, but was not on the list given at startup.
    assert.equal(await ask({ kind: 'raw', hwnds: [f.root], self: true }), null);
    await run({
      async labels() {
        const rows = await ask({ kind: 'raw', hwnds: f.children, self: true });
        assert.equal(rows.length, f.children.length);
        return rows.map(({ hwnd, all }, i) => {
          assert.equal(hwnd, Number(f.children[i]));
          assert.equal(all.length, 1);
          assert.equal(all[0].window, hwnd);
          return all[0];
        });
      },
      live: (command) => ask({ kind: 'controls', hwnd: f.root, popups: [], rows: true, most: 64, box: f.box, ask: request(command) }),
    });
  } finally {
    // Let a COM call finish before the worker exits.
    const closed = once(worker, 'exit', { signal: AbortSignal.timeout(6000) });
    leave(worker, stop);
    worker.unref();
    assert.equal((await closed)[0], 0);
  }
}

test('native Win32 labels, row identity and state without displaying or activating the fixture', async (t) => {
  assert.equal(process.platform, 'win32', 'This manual test requires Windows');
  assert.equal(process.arch, 'x64');
  const f = fixture();
  try {
    const first = f.add('Static', 'Invoice 103', 34, 60);
    f.add('Button', '&Edit', 340, 60);
    const second = f.add('Static', 'Invoice 104', 34, 125);
    f.add('Button', 'Edit', 340, 125);
    const paid = f.add('Button', 'Paid', 490, 125, 3); // BS_AUTOCHECKBOX
    f.add('Button', 'Delete', 640, 125, 0x08000000); // WS_DISABLED
    f.add('Static', 'Résumé №4', 34, 190);
    const total = f.add('Static', 'Total 104', 184, 125);
    f.add('Static', '&Open:', 34, 246);
    const combo = f.add('ComboBox', '', 184, 246, 2); // CBS_DROPDOWN, as in a launcher
    f.caption(f.comboEdit(combo), 'Synthetic field contents');
    f.add('Button', 'Export…', 340, 246);
    const partial = f.add('Button', 'Partial', 490, 246, 6); // BS_AUTO3STATE
    f.checked(paid, true);
    f.checked(partial, 2);
    await readFixture(f, async ({ labels, live }) => {
      const initial = await labels();
      assert.deepEqual(initial.map((r) => r.name), ['Invoice 103', 'Edit', 'Invoice 104', 'Edit', 'Paid', 'Delete', 'Résumé №4',
        'Total 104', 'Open:', 'Open:', 'Open:', 'Export…', 'Partial']);
      assert.deepEqual(initial.map((r) => r.type), [50020, 50000, 50020, 50000, 50002, 50000, 50020, 50020, 50020, 50003, 50004, 50000, 50002]);
      assert.ok(initial.every((r) => r.framework === 'Win32' && r.w > 0 && r.h > 0));
      assert.ok(initial.every((r) => r.nativeHidden === true));
      assert.ok(initial.every((r) => r.runtime));
      assert.equal(new Set(initial.map((r) => r.runtime)).size, initial.length);
      assert.equal(initial[4].toggle, 1);
      assert.equal(initial[5].off, true);
      assert.equal(initial[12].toggle, 2);
      assert.equal(initial[12].state & 0x20, 0x20);
      assert.doesNotMatch(JSON.stringify(initial), /Synthetic field contents/);
      t.diagnostic(initial.filter((r) => !r.away).length + ' of ' + initial.length + ' hidden controls reported IsOffscreen=false');
      t.diagnostic(initial.filter((r) => !r.away && !(r.state & 0x18000)).length + ' also lacked a legacy invisible or offscreen flag');

      // Pure interpretation of native labels, geometry and state. No HWND
      // or input adapter is passed to the matcher, even for an exact hit.
      const find = (list, command) => {
        const items = list.map(({ type, name, x, y, w, h, id, off, toggle }) => ({ type, name, x, y, w, h, automationId: id, off, toggle }));
        return lookup({ items, box: f.box }, request(command));
      };
      const edit = 'Click Edit beside Invoice 104';
      const chosen = find(initial, edit);
      assert.equal(chosen.total, 1);
      assert.equal(chosen.items[0].automationId, initial[3].id);
      assert.notEqual(chosen.items[0].automationId, initial[1].id);
      assert.equal(find(initial, 'Click the Edit button in this window').total, 2);
      assert.equal(find(initial, 'Click Delete beside Invoice 104').enabled, 0);
      assert.equal(find(initial, 'Check the Paid checkbox beside Invoice 104').items[0].on, true);
      assert.equal(find(initial, 'Check the Partial checkbox in this window').items[0].on, undefined);
      const open = find(initial, 'Focus the Open field in this window');
      assert.equal(open.total, 1);
      assert.equal(open.items[0].name, 'Open:');
      assert.equal(open.items[0].type, 50004);
      assert.equal(find(initial, 'Press the Export button in this window').suggested, true);
      assert.ok(find(initial, 'Click Edit beside Invoice 10').problem);

      f.checked(paid, false);
      f.caption(total, 'Different amount');
      const changed = await labels();
      assert.deepEqual(changed.map((r) => r.runtime), initial.map((r) => r.runtime));
      assert.equal(find(changed, 'Check the Paid checkbox beside Invoice 104').items[0].on, false);
      assert.notEqual(find(changed, edit).items[0].rowKey, chosen.items[0].rowKey);
      f.caption(first, 'Invoice 104');
      assert.match(find(await labels(), edit).problem, /More than one row/);
      f.caption(second, 'Invoice 103');
      assert.equal(find(await labels(), edit).items[0].automationId, initial[1].id);

      // Positive interpretation never confers permission to act. The real
      // UIA operation on the hidden owner must refuse even an exact match.
      assert.equal(await live(edit), null);
      assert.equal(await live('Click Delete beside Invoice 103'), null);
    });
  } finally { f.dispose(); }
});
