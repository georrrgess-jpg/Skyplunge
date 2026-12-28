'use strict';
// The user goes on in a window of their own while Bob works in another, on a real Windows. A runner
// has one monitor, so its left half stands in for Bob's and its right half for theirs. The user's
// part is played through Windows itself, so the same watcher sees it that would see a real hand.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { watch } = require('./stalls');
const raw = require('../src/main/input/win32');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
// A window with a real menu and a box to type in. Its title tells what has happened in it.
const THEIRS = (x, y) => `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'Their window'; $f.StartPosition = 'Manual'; $f.Left = ${x}; $f.Top = ${y}; $f.Width = 420; $f.Height = 320
$box = New-Object Windows.Forms.TextBox; $box.Multiline = $true; $box.Left = 20; $box.Top = 60; $box.Width = 340; $box.Height = 160
$m = New-Object Windows.Forms.MainMenu; $file = $m.MenuItems.Add('File'); $item = $file.MenuItems.Add('Choose this')
$item.Add_Click({ $f.Text = 'Their window CHOSEN ' + $box.Text.Length })
$f.Menu = $m; $f.Controls.Add($box); $f.Add_Shown({ $f.Activate(); $box.Focus() })
$box.Add_TextChanged({ $f.Text = 'Their window has ' + $box.Text })
[Windows.Forms.Application]::Run($f)`;

module.exports = async ({ app, socket, agent, talk, wake, parts, input, eyes, settings, windows }) => {
  fs.mkdirSync(OUT, { recursive: true });
  require('./stuck').watch();
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 150000);
  const script = [];
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  const said = [];
  socket.create = async (body, { onDelta, signal }) => {
    const text = script.length ? script.shift() : 'done ok\n';
    const told = JSON.stringify(body.input?.slice(-1) || '').replace(/data:image[^"]+/g, '…');
    said.push(`${text.slice(0, 30)} <- ${told.slice(0, 600)}`);
    for (const part of text.match(/[\s\S]{1,9}/g)) {
      if (signal.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      onDelta('tool', part);
      await sleep(2);
    }
    return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  };
  const until = async (what, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) {
      const got = await what();
      if (got) return got;
    }
    return null;
  };
  const find = (re) => raw.listWindows().find((w) => re.test(w.title));
  const shot = async (name) => fs.writeFileSync(path.join(OUT, `${name}.png`), await eyes.full().catch(() => Buffer.alloc(0)));
  const procs = [];
  try {
    settings.set({ onboarded: true, check: 'off', learning: false });
    windows().home?.close();
    for (const w of raw.listWindows()) input.showForeground('minimize', w.id);
    const { share } = parts.share, [m] = parts.desk.monitors.list(), mid = m.x + Math.round(m.w / 2);
    Object.assign(share, { displayAt: (p) => (p.x < mid ? 'his' : 'theirs'), bobs: () => 'his', on: () => true });

    const notes = path.join(app.getPath('temp'), 'bob share notes.txt');
    fs.writeFileSync(notes, '');
    spawn('notepad.exe', [notes], { detached: true, stdio: 'ignore' }).unref();
    const pad = await until(() => find(/bob share notes/i));
    const x = mid + 60, y = m.y + 200;
    procs.push(spawn('powershell.exe', ['-NoProfile', '-Command', THEIRS(x, y)], { stdio: 'ignore', windowsHide: false }));
    const form = await until(() => find(/^Their window/), 20000);
    if (!check('Notepad and their window are open', pad && form, raw.listWindows().map((w) => w.title).join(' | '))) throw new Error('cannot go on without them');
    raw.setFrame(pad.id, { x: m.x + 20, y: m.y + 160, w: Math.round(m.w / 2) - 60, h: 420 });
    await wake({ quiet: true });
    await sleep(800);
    raw.focusWindow(pad.id);
    raw.moveTo(m.x + 200, m.y + 400);
    input.expected = raw.cursor();
    await sleep(500);

    // What the hand of the user does. Bob's own watcher must notice it by itself.
    const hand = {
      go: async (px, py) => (raw.moveTo(px, py), await sleep(60)),
      click: async (px, py) => {
        await hand.go(px, py);
        raw.button('left', true);
        await sleep(90);
        raw.button('left', false);
        await sleep(120);
      },
      key: async (k) => (raw.keyEvent(k, true), await sleep(70), raw.keyEvent(k, false), await sleep(60)),
    };
    const read = () => fs.readFileSync(notes, 'utf8');
    const area = raw.area(form.id), menuAt = { x: area.x + 18, y: area.y - 12 }, boxAt = { x: area.x + 120, y: area.y + 120 };
    let finished = 0, cuts = 0, states = [];
    agent.on('finished', () => finished++);
    agent.on('cut', () => cuts++);
    agent.on('state', (s) => states.push(s));

    // --- a menu of theirs stays open while he works ---
    const line = 'Bob writes this on his own side. ';
    script.push(...Array.from({ length: 6 }, (_, i) => `type ${line}${i}\\n\nwait 700\n`), 'key ctrl+s\nwait 500\ndone Written.\n');
    talk.submit('write six lines into this document for me please');
    await until(() => agent.running, 3000);
    await sleep(900);
    await hand.click(menuAt.x, menuAt.y);
    const opened = await until(() => raw.menuOpen(form.id), 1500);
    check('their menu opens while he works', opened);
    await sleep(2500);
    check('and stays open, however long they look at it', raw.menuOpen(form.id));
    check('he still counts as working', agent.running, states.slice(-4).join(', '));
    const here = raw.cursor();
    check('the pointer has stayed where they left it', Math.hypot(here.x - menuAt.x, here.y - menuAt.y) < 5, `${here.x},${here.y}`);
    await shot('share-menu');
    await hand.go(menuAt.x + 20, menuAt.y + 26);
    await hand.click(menuAt.x + 20, menuAt.y + 28);
    check('what they choose in it is chosen', await until(() => find(/^Their window CHOSEN/), 2000), find(/^Their window/)?.title);

    // --- and he gets on with it as soon as they leave the mouse alone for a moment ---
    check('he finishes the job', await until(() => finished, 30000), states.slice(-4).join(', '));
    await sleep(900);
    const text = read();
    for (const l of said.splice(0)) console.log('note ', l.replace(/\n/g, ' / '));
    talk.on('caption', (c) => console.log('note  caption', JSON.stringify(c).slice(0, 160)));
    check('all of his text is in his document, once and in order', Array.from({ length: 6 }, (_, i) => `${line}${i}`).every((l, i, all) => text.includes(l) && (!i || text.indexOf(l) > text.indexOf(all[i - 1]))) && text.split(line).length === 7, JSON.stringify(text.slice(0, 260)));
    check('nothing of it went into theirs', /CHOSEN 0$/.test(find(/^Their window/)?.title || ''), find(/^Their window/)?.title);
    check('their window is in front again', String(raw.foreground()) === String(form.id), raw.foregroundTitle());
    check('and he was never cut off', cuts === 0, cuts);

    // --- a click of his ---
    await hand.click(boxAt.x, boxAt.y);
    finished = 0;
    raw.focusWindow(pad.id);
    await sleep(200);
    const stalls = await watch();
    script.push('wait 900\nkey ctrl+end\ntype The last line.\nkey ctrl+s\ndone Done.\n');
    talk.submit('add a last line to this document for me please');
    await until(() => agent.running, 3000);
    await sleep(300);
    await hand.click(boxAt.x, boxAt.y);
    for (const k of ['h', 'e', 'l', 'l', 'o']) await hand.key(k);
    const { ms, by } = await stalls();
    console.log(`note  the main process stalled for at most ${ms} ms meanwhile; the time went to ${by.join(' | ')}`);
    check('what they type goes into theirs', /has hello$/i.test(find(/^Their window/)?.title || ''), find(/^Their window/)?.title);
    check('and he comes after them', await until(() => finished, 15000) && (await until(() => read().includes('The last line.'), 2000)), JSON.stringify(read().slice(-60)));
    for (const l of said.splice(0)) console.log('note ', l.replace(/\n/g, ' / '));
    await sleep(900);
    check('with nothing of his in theirs', /has hello$/i.test(find(/^Their window/)?.title || ''), find(/^Their window/)?.title);

    // --- again and again into the middle of his typing ---
    finished = 0;
    raw.focusWindow(pad.id);
    await sleep(500);
    const long = Array.from({ length: 150 }, (_, i) => `number ${i} of many.`).join(' ');
    said.length = 0;
    // For how long there was no window in front, which is when a letter is lost.
    let none = 0, longest = 0;
    const nobody = setInterval(() => ((none = raw.foreground() ? 0 : none + 1), (longest = Math.max(longest, none))), 2);
    script.push(`key ctrl+end\ntype ${long}\nkey ctrl+s\nwait 500\ndone Done.\n`);
    talk.submit('write all the numbers into this document for me please');
    await until(() => agent.running, 3000);
    let clicks = 0;
    for (let i = 0; i < 9 && agent.running; i++, clicks++) {
      await hand.click(boxAt.x + i * 3, boxAt.y);
      await sleep(330 + i * 37);
    }
    check('he gets through a long text all the same', await until(() => finished, 30000), `${clicks} clicks into theirs meanwhile`);
    clearInterval(nobody);
    for (const l of said.splice(0)) console.log('note ', l.replace(/\n/g, ' / '));
    console.log(`note  no window was in front for at most ${longest} looks in a row; he was cut off ${cuts} times`);
    await sleep(900);
    if (!read().includes(long)) {
      // Where it went wrong, and in what way: a letter lost, doubled, or two in the wrong order.
      const text = read(), start = text.indexOf('number 0 of'), got = text.slice(start), i = [...long].findIndex((c, n) => got[n] !== c);
      console.log(`note  from letter ${i}: ${JSON.stringify(got.slice(Math.max(0, i - 40), i + 60))} instead of ${JSON.stringify(long.slice(Math.max(0, i - 40), i + 60))}; ${got.length} of ${long.length}`);
    }
    check('without losing a letter', read().includes(long), read().length);
    check('and still not one of his is in theirs', /has hello$/i.test(find(/^Their window/)?.title || ''), find(/^Their window/)?.title);

    // --- on his side it is theirs at once ---
    finished = 0;
    raw.focusWindow(pad.id);
    states = [];
    script.push(`type ${'Bob goes on and on. '.repeat(120)}\nwait 300\ndone Done.\n`);
    talk.submit('write a long text into this document for me please');
    await until(() => /on and on/.test(raw.foregroundTitle()) || agent.running, 3000);
    await sleep(700);
    await hand.go(m.x + 420, m.y + 330);
    await hand.go(m.x + 520, m.y + 420);
    check('a hand on his own side still stops him', await until(() => states.includes('yielding'), 2000), states.join(', '));
    talk.stop?.();
    agent.stop?.();
    await shot('share-end');
  } catch (e) {
    check('no unexpected errors', false, e.stack);
  }
  for (const p of procs) p.kill();
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
