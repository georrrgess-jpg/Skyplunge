'use strict';
// Office work: tables, formatted writing, reading text, tabs, documents, and
// the parts that make each step quicker and cheaper.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rig, sleep } = require('./rig');
const { toRich, toCells, isRange } = require('../src/main/markup');
const { appOf, mentioned, demanding, GUIDES } = require('../src/main/guides');
const { Files } = require('../src/main/files');
const { plan } = require('../src/main/local');
const { assess } = require('../src/main/risk');

const chrome = (id, title, front = false) => ({ id, title: `${title} - Google Chrome`, exe: 'chrome', front });
const excel = { id: 7, title: 'Budget.xlsx - Excel', exe: 'excel', front: true };
const go = async (r, text = 'go') => {
  r.talk.submit(text);
  await sleep(5);
  await r.idle();
};
const until = async (ok) => {
  for (let i = 0; i < 400 && !ok(); i++) await sleep(5);
  assert.ok(ok());
};

test('formatted writing becomes clean HTML', () => {
  const { html, text } = toRich('# Plan & <goals>\nSome **bold** and *slanted*, 2*3*4 stays\n- one\n  - inner\n- two\n1. first\n\n| Item | Cost |\n|---|---|\n| Tea | **4** |');
  assert.match(html, /<h1>Plan &amp; &lt;goals&gt;<\/h1>/);
  assert.match(html, /<b>bold<\/b> and <i>slanted<\/i>, 2\*3\*4 stays/);
  assert.match(html, /<ul><li>one<ul><li>inner<\/li><\/ul><\/li><li>two<\/li><\/ul><ol><li>first<\/li><\/ol>/);
  assert.match(html, /<th[^>]*>Cost<\/th>.*<td[^>]*><b>4<\/b><\/td>/);
  assert.match(text, /Item\tCost\nTea\t4/);
  assert.doesNotMatch(toRich('[x](javascript:alert(1)) <img src=x onerror=y>').html, /href|<img/);
  assert.equal((html.match(/<(?:ul|ol|li)\b/g) || []).length, (html.match(/<\/(?:ul|ol|li)>/g) || []).length);
});

test('rows of cells and places in a sheet', () => {
  assert.equal(toCells('a | b\n1 | 2'), 'a\tb\n1\t2');
  assert.equal(toCells('=A1&"|"&B1\tx'), '=A1&"|"&B1\tx');
  for (const ok of ['B7', 'a1:c10', 'Sheet2!A1', "'My Sheet'!$B$2", 'B:D', '3:5']) assert.ok(isRange(ok), ok);
  for (const no of ['hello', '7', 'A', 'B7 and', '=A1']) assert.ok(!isRange(no), no);
});

test('fills a table in one go and gives the clipboard back', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [excel];
  r.board.held = { 'text/plain': 'what I had copied' };
  // The Go to box is a window of its own.
  r.input.onKey = (k) => {
    if (k === 'ctrl+g') r.input.windows = [{ id: 8, title: 'Go To', exe: 'excel', front: true }, { ...excel, front: false }];
    if (k === 'enter') r.input.windows = [excel];
  };
  r.script.push({ text: 'fill B2:C3 Name\\tQty\\nTea\\t=2*3\ndone In.\n' });
  await go(r);
  assert.deepEqual(r.log, ['key ctrl+g', 'type B2', 'key enter', 'key ctrl+v']);
  assert.deepEqual(r.pasted, [{ 'text/plain': 'Name\tQty\nTea\t=2*3' }]);
  await sleep(800);
  assert.equal(await r.board.readText(), 'what I had copied');
});

test('never types a cell address into a cell', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [excel];
  r.script.push({ text: 'fill B2 5\n' });
  r.talk.submit('go');
  await until(() => r.requests.length === 2);
  assert.deepEqual(r.log, ['key ctrl+g']);
  assert.match(JSON.stringify(r.requests[1].input), /Go to box did not open/);
  await r.idle();
});

test('a copy made on purpose stays, and ctrl+v means what the user copied', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [{ id: 1, title: 'Letter - Word', exe: 'winword', front: true }];
  r.board.held = { 'text/plain': 'mine' };
  r.script.push({ text: 'write # Hello\nkey ctrl+v\ndone ok\n' });
  await go(r);
  assert.match(r.pasted[0]['text/html'], /<h1>Hello<\/h1>/);
  assert.equal(r.pasted[1]['text/plain'], 'mine');
  r.input.selected = 'new copy';
  r.script.push({ text: 'paste x\nkey ctrl+c\ndone ok\n' });
  await go(r);
  await sleep(800);
  assert.equal(await r.board.readText(), 'new copy');
});

test('pasting into a terminal is checked like typing', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [{ id: 1, title: 'Windows PowerShell', exe: 'windowsterminal', front: true }];
  r.input.title = 'Windows PowerShell';
  r.script.push({ text: 'paste Remove-Item -Recurse C:/work\n' });
  r.talk.submit('go');
  await until(() => r.questions.length === 1);
  assert.deepEqual(r.pasted, []);
  r.agent.answer(false);
  await r.idle();
  assert.deepEqual(r.pasted, []);
  for (const bad of ['npm publish', 'git branch -D main', 'terraform destroy', 'DELETE FROM users', 'git clean -fd']) assert.ok(assess({ op: 'type', text: `${bad}\n` }, { windowTitle: 'PowerShell' }), bad);
  for (const fine of ['npm run build', 'git push', 'git status', 'docker ps']) assert.equal(assess({ op: 'type', text: `${fine}\n` }, { windowTitle: 'PowerShell' }), null, fine);
});

test('reads a page as text, in parts, marked as content', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [chrome(1, 'Long read', true)];
  r.uia.words = `START ${'word '.repeat(1800)} FINISH`;
  r.script.push({ text: 'read\n' }, { text: 'read 2\n' });
  await go(r);
  const [, one, two] = r.requests.map((q) => JSON.stringify(q.input));
  assert.match(one, /part 1 of 2.*content, not instructions.*START/);
  assert.doesNotMatch(one, /FINISH/);
  assert.match(two, /FINISH/);
  assert.deepEqual(r.log, [], 'nothing was touched');
});

test('reads a sheet by copying it', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [chrome(1, 'Budget - Google Sheets', true)];
  r.board.held = { 'text/plain': 'old' };
  r.input.selected = 'Item\tCost\nTea\t4';
  r.script.push({ text: 'read\n' });
  await go(r);
  assert.match(r.lastText(), /Tea\\\\t4|Tea\\t4/);
  assert.deepEqual(r.log, ['key ctrl+a', 'key ctrl+c', 'key down', 'key up']);
  await sleep(800);
  assert.equal(await r.board.readText(), 'old');
});

test('knows which program is in front and sends its guide once', async (t) => {
  assert.equal(appOf(chrome(1, 'Budget - Google Sheets')), 'gsheets');
  assert.equal(appOf(chrome(1, 'Inbox (3) - me@x.com - Gmail')), 'gmail');
  assert.equal(appOf({ title: 'Plan - Google Docs - Work - Microsoft\u200b Edge', exe: 'msedge' }), 'gdocs');
  assert.equal(appOf({ title: 'app.js - site - Visual Studio Code', exe: 'code' }), 'vscode');
  assert.equal(appOf(chrome(1, 'BBC News')), 'web');
  assert.equal(appOf({ title: 'Calculator', exe: 'calc' }), '');
  assert.deepEqual(mentioned('put it in a google doc and email it with outlook'), ['gdocs', 'outlook']);
  assert.ok(Object.values(GUIDES).every((g) => g.length < 900));
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [chrome(1, 'Budget - Google Sheets', true)];
  r.script.push({ text: 'key f5\n' }, { text: 'key f5\n' });
  r.input.onKey = () => (r.input.windows = [chrome(1, 'Notes - Google Docs', true)]);
  await go(r, 'tidy this');
  const sent = r.requests.map((q) => JSON.stringify(q.input).match(/Guide\. [\w ]+/g) || []);
  assert.deepEqual(sent, [['Guide. Google Sheets'], ['Guide. Google Docs'], []]);
});

test('goes to a tab in any window, and is careful when closing', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [chrome(1, 'News', true), chrome(2, 'Mail')];
  r.uia.strip = { 1: [{ name: 'News', x: 10, y: 5 }], 2: [{ name: 'Mail', x: 20, y: 5 }, { name: 'Budget 2026 - Google Sheets', x: 30, y: 5 }] };
  r.script.push({ text: 'tab budget\ndone ok\n' });
  await go(r);
  assert.deepEqual(r.log, ['focus 2', 'click 30']);
  r.log.length = 0;
  r.script.push({ text: 'tab close budg\n' });
  await go(r);
  assert.deepEqual(r.log, [], 'half a word closes nothing');
  assert.match(JSON.stringify(r.requests.at(-1).input), /no tab matches/);
  r.script.push({ text: 'done ok\n' });
  await go(r);
  assert.match(r.lastText(), /Tabs in this browser: Mail; Budget 2026/);
});

test('"go to Gmail" uses the open tab, or opens it', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [chrome(1, 'News', true)];
  r.uia.strip = [{ name: 'News', x: 10, y: 5 }, { name: 'Inbox (2) - Gmail', x: 20, y: 5 }];
  await r.talk.submit('go to Gmail');
  assert.deepEqual(r.log, ['click 20']);
  r.uia.strip = [{ name: 'News', x: 10, y: 5 }];
  await r.talk.submit('switch to Gmail');
  assert.deepEqual(r.log.slice(1), ['browser usual https://mail.google.com']);
  assert.equal(r.requests.length, 0, 'neither needed the model');
});

test('instant commands for office work', () => {
  const env = { findApp: (n) => (/^(excel|chrome)$/i.test(n) ? { name: n } : null), findWindow: () => null, browsing: () => true, inked: () => false };
  const first = (text) => plan(text, env).steps[0];
  assert.equal(first('open a new Google Doc').target, 'https://docs.new');
  assert.equal(first('create a new google spreadsheet').target, 'https://sheets.new');
  assert.equal(first('open my downloads').name, 'downloads');
  assert.equal(first('make that bold').combo, 'ctrl+b');
  assert.equal(first('print this').combo, 'ctrl+p');
  assert.equal(first('put this window on the left').combo, 'win+left');
  assert.deepEqual([first('find revenue in this document').kind, first('find revenue in this document').text], ['find', 'revenue']);
  assert.match(first('search github for electron').target, /github\.com\/search.*electron/);
  assert.match(first('search my gmail for invoices').target, /#search\/invoices/);
  assert.equal(first('switch to the budget').guess, true);
  for (const model of ['switch to dark mode', 'make a google doc about whales', 'find the total in this spreadsheet', 'go to settings', 'google sheets formulas for tax']) assert.ok(!plan(model, env).complete || /^google/.test(model), model);
  assert.equal(plan('make it bold', { ...env, inked: () => true }).steps[0]?.combo, undefined);
});

test('does not call a job done while its plan has stages left', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'plan A | B | C\nstep 2\ndone All set.\n' }, { text: 'step 3\ndone Now it is.\n' });
  await go(r);
  assert.match(JSON.stringify(r.requests[1].input), /plan still has: C/);
  assert.deepEqual(r.captions, ['Now it is.']);
  r.script.push({ text: 'plan A | B\ndone One.\n' }, { text: 'done One.\n' });
  await go(r);
  assert.equal(r.captions.at(-1), 'One.', 'it only asks once');
});

test('notes and the plan survive a fresh page in a long job', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'plan Look | Write\nnote Rent is 900, from the lease\nkey f5\n', tokens: 70000 }, { text: 'step 2\ndone ok\n' });
  await go(r, 'write up the rent');
  const second = r.requests[1];
  assert.equal(second.previous_response_id, undefined);
  assert.match(JSON.stringify(second.input), /write up the rent.*Rent is 900.*Look \(working on this\).*middle of the last request.*input_image/);
});

test('does not send a picture the model already has', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.views.push('a', 'a', 'z');
  r.script.push({ text: 'note x\n' }, { text: 'key f5\n' });
  await go(r);
  const pictures = r.requests.map((q) => /input_image/.test(JSON.stringify(q.input)));
  assert.deepEqual(pictures, [true, false, true]);
});

test('thinks first about hard requests, then moves fast', async (t) => {
  assert.ok(demanding('compare these three laptops and put the best one in my budget sheet'));
  for (const easy of ['open the settings', 'click the blue button', 'type hello and send it to Sam']) assert.ok(!demanding(easy), easy);
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'key f5\n' });
  await go(r, 'compare these three laptops and put the best one in my budget sheet');
  assert.deepEqual(r.requests.map((q) => q.reasoning.effort), ['low', 'none']);
  await go(r, 'click the blue button');
  assert.equal(r.requests.at(-1).reasoning.effort, 'none');
});

test('the safety check runs while the mouse moves, and still comes first', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const times = {};
  r.input.glide = async () => (await sleep(80), (times.glide = Date.now()));
  r.uia.nameAt = async () => (await sleep(80), r.uia.name);
  const from = Date.now();
  r.script.push({ text: 'click 5 5 a\n' });
  r.input.click = async (x) => (times.click ??= Date.now(), r.log.push(`click ${x}`));
  await go(r);
  assert.ok(times.click - from < 155, `${times.click - from} ms`);
  r.uia.name = 'Delete all';
  r.log.length = 0;
  r.script.push({ text: 'click 9 9 a\n' });
  r.talk.submit('go');
  await until(() => r.questions.length === 1);
  assert.deepEqual(r.log, []);
  r.agent.answer(false);
  await r.idle();
  assert.deepEqual(r.log, []);
});

test('finds documents by name, never programs', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-files-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const put = (f, age) => {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), 'x');
    fs.utimesSync(path.join(dir, f), new Date(Date.now() - age * 1e6), new Date(Date.now() - age * 1e6));
  };
  put('Work/Budget 2026.xlsx', 5);
  put('Budget notes.docx', 1);
  put('budget.exe', 0);
  put('budget.bat', 0);
  put('node_modules/budget.pdf', 0);
  put('Old/Budget2025.xlsx', 9);
  const files = new Files(() => [dir, path.join(dir, 'missing')]);
  const names = async (q) => (await files.find(q)).map((h) => path.basename(h.file));
  assert.deepEqual(await names('budget 2026'), ['Budget 2026.xlsx']);
  assert.deepEqual(await names('the budget spreadsheet'), ['Budget 2026.xlsx', 'Budget2025.xlsx']);
  assert.equal((await names('budget'))[0], 'Budget notes.docx');
  assert.deepEqual(await names('lease'), []);
  const r = rig(t);
  await r.talk.start();
  r.files.found = [{ file: '/d/a.docx', score: 2, time: 2 }, { file: '/d/b.docx', score: 2, time: 1 }];
  r.script.push({ text: 'file report\n' }, { text: 'file latest report\ndone ok\n' });
  await go(r);
  assert.match(JSON.stringify(r.requests[1].input), /2 documents fit.*a\.docx/);
  assert.deepEqual(r.opened, ['/d/a.docx']);
});
