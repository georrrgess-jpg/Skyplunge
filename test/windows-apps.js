'use strict';
// On a real Windows PC: work inside programs without mouse, keyboard or focus.
//   node test/windows-apps.js [office|patterns|chrome]
// Office is not on the test PC, so ./office-server.js stands in for it: a process of its own that answers through COM,
// registered for this user only and taken away again afterwards. A PC that has Office is left alone.
const assert = require('node:assert');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { Helper } = require('../src/main/office/helper');
const { toBlocks } = require('../src/main/markup');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.argv[2], failed = [];
async function check(name, fn) {
  const at = Date.now();
  try {
    const more = await fn();
    console.log(`ok   ${name} (${Date.now() - at} ms)${more ? ` ${more}` : ''}`);
  } catch (e) {
    failed.push(name);
    console.log(`FAIL ${name}: ${e.stack || e.message}`);
  }
}

// --- Office --------------------------------------------------------------------------------------------------------
const NAMES = { word: 'Word', excel: 'Excel', powerpoint: 'PowerPoint', outlook: 'Outlook' };
const ID = { word: '{b0b0a11c-0001-4a1e-9f00-5b0b0b0b0b01}', excel: '{b0b0a11c-0002-4a1e-9f00-5b0b0b0b0b02}', powerpoint: '{b0b0a11c-0003-4a1e-9f00-5b0b0b0b0b03}', outlook: '{b0b0a11c-0004-4a1e-9f00-5b0b0b0b0b04}' };
const reg = (...args) => execFileSync('reg', args, { stdio: 'pipe', windowsHide: true }).toString();
const there = (key) => {
  try {
    return !!reg('query', key);
  } catch {
    return false;
  }
};
const CLASSES = process.env.BOB_TEST_CLASSES || 'HKCU\\Software\\Classes';

function register(app) {
  const server = path.join(__dirname, 'office-server.js');
  reg('add', `${CLASSES}\\${NAMES[app]}.Application\\CLSID`, '/ve', '/d', ID[app], '/f');
  reg('add', `${CLASSES}\\CLSID\\${ID[app]}\\LocalServer32`, '/ve', '/d', `"${process.execPath}" ${(process.env.BOB_TEST_NODE || '').trim()} "${server}" ${app}`, '/f');
}
function unregister(app) {
  for (const key of [`${NAMES[app]}.Application`, `CLSID\\${ID[app]}`]) if (there(`${CLASSES}\\${key}`)) reg('delete', `${CLASSES}\\${key}`, '/f');
}

/** Starts a stand-in. @returns { eval, tell, stop } */
async function program(app) {
  const extra = (process.env.BOB_TEST_NODE || '').split(' ').filter(Boolean);
  const p = spawn(process.execPath, [...extra, path.join(__dirname, 'office-server.js'), app], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
  let out = '', heard = () => {};
  p.stdout.on('data', (d) => ((out += d), heard()));
  const line = (start) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${app} did not say “${start}”: ${out}`)), 20000);
    heard = () => {
      const m = out.split('\n').slice(0, -1).find((l) => l.startsWith(start));
      if (m === undefined) return;
      clearTimeout(timer);
      out = '';
      resolve(m.trim());
    };
    heard();
  });
  await line('ready');
  const tell = (o) => p.stdin.write(`${JSON.stringify(o)}\n`);
  return { tell, eval: (js) => (tell({ eval: js }), line('= ').then((l) => JSON.parse(l.slice(2)))), stop: () => new Promise((r) => (p.once('exit', r), tell({ quit: true }))), end: () => p.kill() };
}

async function office() {
  if (Object.values(NAMES).some((n) => there(`HKCR\\${n}.Application`))) return console.log('skip Office: it is installed here, and its place is not taken');
  const helper = new Helper({ limit: 6000 }), running = [];
  const start = async (app) => (running.push(await program(app)), running.at(-1));
  try {
    await check('Office that is not installed is said to be missing', () => assert.rejects(helper.ask({ app: 'word', do: 'read' }), { code: 'missing' }));
    helper.missing.clear();
    Object.keys(NAMES).forEach(register);
    await check('a program that is not open is not started', () => assert.rejects(helper.ask({ app: 'word', do: 'read' }), { code: 'closed' }));

    const word = await start('word'), excel = await start('excel'), slides = await start('powerpoint'), mail = await start('outlook');
    await word.eval("(app.open('Intro\\rHello there', 'Letter.docx', 'C:\\\\Docs'), 1)");
    await excel.eval("(app.open([['Item', 'Price'], ['Tea', 4], ['Milk', 2.5]]), 1)");
    await slides.eval('(app.open(), 1)');
    await mail.eval("(app.receive('Anna', 'It’s the budget', 'See “here”'), 1)");

    let undo;
    await check('Word: writes headings, lists and tables, whatever letters are in them', async () => {
      ({ undo } = await helper.ask({ app: 'word', do: 'write', args: { blocks: toBlocks('# Plan ☺\n**Bold** "quoted" $(calc) `x`\n- one\n\n| A | B |\n|---|---|\n| 1 | é |') } }));
      const seen = await word.eval('app.docs[0].seen');
      assert.deepEqual(seen.slice(2, 5), [[-2, 'Plan ☺'], [-1, 'Bold "quoted" $(calc) x'], [-49, 'one']]);
      assert.match((await helper.ask({ app: 'word', do: 'read' })).text, /# Plan ☺\nBold "quoted" \$\(calc\) x\none\nA \| B\n1 \| é/);
    });
    await check('Word: takes it back in one go', async () => {
      await helper.ask({ app: 'word', do: 'undo', args: { step: undo } });
      assert.equal(await word.eval('app.docs[0].plain'), 'Intro\nHello there\n');
    });
    await check('Excel: tables of values go in and come back, with what formulas come to', async () => {
      const r = await helper.ask({ app: 'excel', do: 'write', args: { at: 'B4', rows: [['=SUM(B2:B3)'], ['=Nope!A1'], ['é ☺']] } });
      assert.deepEqual(r.results, ['B4 = 6.5']);
      assert.deepEqual(r.errors, ['B5 is #NAME?']);
      const all = await helper.ask({ app: 'excel', do: 'read' });
      assert.match(all.text, /^\tA\tB\n1\tItem\tPrice\n2\tTea\t4\n3\tMilk\t2\.5\n4\t\t6\.5\n5\t\t#NAME\?\n6\t\té ☺$/);
      await helper.ask({ app: 'excel', do: 'undo', args: { step: r.undo } });
      assert.equal(await excel.eval('app.books[0].front.UsedRange.Address(false)'), 'A1:B3');
    });
    await check('PowerPoint: a slide with bullets', async () => {
      const r = await helper.ask({ app: 'powerpoint', do: 'add', args: { title: 'Goals', lines: [{ text: 'One', level: 1 }, { text: 'Two', level: 2 }], notes: 'Say hi' } });
      assert.equal(r.n, 1);
      assert.equal((await helper.ask({ app: 'powerpoint', do: 'read' })).text, '1 Goals\n  One\n  Two\n  notes: Say hi');
    });
    await check('Outlook: finds a mail by words with quotation marks, and makes a draft', async () => {
      const { mails } = await helper.ask({ app: 'outlook', do: 'list', args: { query: 'it’s "budget' }, windows: [1] });
      assert.equal(mails.length, 1);
      const d = await helper.ask({ app: 'outlook', do: 'draft', args: { to: 'dana@example.com', subject: 'Hi', html: '<p>Hi</p>' }, windows: [1] });
      assert.deepEqual(await mail.eval('[app.drafts.length, app.sent.length, app.shown.length]'), [1, 0, 0]);
      assert.equal(d.subject, 'Hi');
    });
    await check('a call costs little', async () => {
      const at = Date.now();
      for (let i = 0; i < 20; i++) await helper.ask({ app: 'excel', do: 'read' });
      return `${((Date.now() - at) / 20).toFixed(1)} ms for a sheet`;
    });
    for (const [how, what] of [[1, 'refuses calls for now'], [2, 'says to try again later']]) {
      await check(`a program that ${what} is asked again until it takes them`, async () => {
        excel.tell({ busy: 4, how });
        await sleep(100);
        assert.equal((await helper.ask({ app: 'excel', do: 'read' })).rows, 3);
      });
    }
    await check('one that stays busy is given up on, with a reason', async () => {
      excel.tell({ busy: 1000 });
      await sleep(100);
      await assert.rejects(helper.ask({ app: 'excel', do: 'read' }), { code: 'busy' });
      excel.tell({ busy: 0.5 }); // the next call is the last one turned away
      await sleep(100);
      assert.equal((await helper.ask({ app: 'excel', do: 'read' })).rows, 3);
    });
    await check('one that hangs costs a time limit, and the others go on at once', async () => {
      const quick = new Helper({ limit: 1000 }), at = Date.now();
      excel.tell({ hang: 4000 });
      await sleep(200);
      await assert.rejects(quick.ask({ app: 'excel', do: 'read' }), { code: 'slow' });
      assert.ok(Date.now() - at < 2500);
      assert.equal((await quick.ask({ app: 'word', do: 'read' })).name, 'Letter.docx');
      await sleep(4000);
      assert.equal((await quick.ask({ app: 'excel', do: 'read' })).rows, 3);
      assert.equal(quick.restarts, 1);
      quick.end();
    });
    await check('stopping in the middle lets go at once', async () => {
      const c = new AbortController(), at = Date.now();
      excel.tell({ hang: 2500 });
      await sleep(200);
      setTimeout(() => c.abort(), 300);
      await assert.rejects(helper.ask({ app: 'excel', do: 'read' }, { signal: c.signal }), { code: 'stopped' });
      assert.ok(Date.now() - at < 1500);
      await sleep(2500);
    });
    await check('one that was closed is noticed, and nothing holds on to it', async () => {
      await word.stop();
      await assert.rejects(helper.ask({ app: 'word', do: 'read' }), (e) => ['closed', 'gone'].includes(e.code));
    });
    await check('a program is started when that was asked for', async () => {
      const r = await helper.ask({ app: 'word', do: 'create', start: true });
      assert.equal(r.name, 'Document1');
    });
  } finally {
    // The one that Windows started for us is told to quit through its own object model.
    const { Com } = require('../src/main/office/com'), com = new Com();
    try {
      com.running('Word.Application')?.get('Quit');
    } catch {}
    com.release();
    helper.end();
    running.forEach((p) => p.end());
    Object.keys(NAMES).forEach(unregister);
  }
}

(async () => {
  if (!only || only === 'office') await office();
  console.log(failed.length ? `${failed.length} failed: ${failed.join('; ')}` : 'all good');
  process.exit(failed.length ? 1 : 0);
})();
