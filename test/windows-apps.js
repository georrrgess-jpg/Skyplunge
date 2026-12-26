'use strict';
// On a real Windows PC: work inside programs without mouse, keyboard or focus, and whole ways through real menus.
// Runs in Bob, as the others do; `node test/windows-apps.js` does only the part about Office.
// Office is not on the test PC, so ./office-server.js stands in for it: a process of its own that answers through COM,
// registered for this user only and taken away again afterwards. A PC that has Office is left alone.
const assert = require('node:assert');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { Helper } = require('../src/main/office/helper');
const { toBlocks } = require('../src/main/markup');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failed = [];
const NODE = process.versions.electron ? 'node' : process.execPath;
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

const nodePath = () => (NODE === 'node' ? execFileSync('where', ['node'], { windowsHide: true }).toString().split(/\r?\n/)[0].trim() : NODE);

function register(app) {
  const server = path.join(__dirname, 'office-server.js');
  reg('add', `${CLASSES}\\${NAMES[app]}.Application\\CLSID`, '/ve', '/d', ID[app], '/f');
  reg('add', `${CLASSES}\\CLSID\\${ID[app]}\\LocalServer32`, '/ve', '/d', `"${nodePath()}" ${(process.env.BOB_TEST_NODE || '').trim()} "${server}" ${app}`, '/f');
}
function unregister(app) {
  for (const key of [`${NAMES[app]}.Application`, `CLSID\\${ID[app]}`]) if (there(`${CLASSES}\\${key}`)) reg('delete', `${CLASSES}\\${key}`, '/f');
}

/** Starts a stand-in. @returns { eval, tell, stop } */
async function program(app) {
  const extra = (process.env.BOB_TEST_NODE || '').split(' ').filter(Boolean);
  const p = spawn(NODE, [...extra, path.join(__dirname, 'office-server.js'), app], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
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
    await check('Excel: a row goes in above the total, which counts it, and comes back', async () => {
      await excel.eval("(app.open([['Item', 'Price'], ['Tea', 4], ['Milk', 2.5], ['Total', '=SUM(B2:B3)']], 'Sum.xlsx'), 1)");
      const r = await helper.ask({ app: 'excel', do: 'row', args: { values: ['Jam', '3'] } });
      assert.deepEqual(await excel.eval("app.books[0].front.Range('A4:B5').Formula"), [['Jam', 3], ['Total', '=SUM(B2:B4)']]);
      assert.deepEqual(r.sums, ['B5 = 9.5']);
      await helper.ask({ app: 'excel', do: 'undo', args: { step: r.undo } });
      assert.equal(await excel.eval('app.books[0].front.UsedRange.Address(false)'), 'A1:B4');
    });
    await check('Excel: a list is made clean, rows that are there twice go, codes keep their noughts, and all of it comes back', async () => {
      await excel.eval("(app.open([['Name', 'Code', 'Paid'], ['Ada ', \"'007\", 4], ['', '', ''], ['ada', \"'007\", 4], ['Cy', 'z', 9], ['Total', '', '=SUM(C2:C5)']], 'List.xlsx'), 1)");
      const all = () => excel.eval("app.books[0].front.Range('A1:C6').Formula"), was = await all(), first = await helper.ask({ app: 'excel', do: 'clean', args: {} }), second = await helper.ask({ app: 'excel', do: 'clean', args: { twice: true } });
      assert.deepEqual([first.rows, first.cells, first.twice, second.rows, second.left], [1, 1, 1, 1, 2]);
      assert.deepEqual((await all()).slice(0, 4), [['Name', 'Code', 'Paid'], ['Ada', '007', 4], ['Cy', 'z', 9], ['Total', '', '=SUM(C2:C3)']]);
      for (const r of [second, first]) await helper.ask({ app: 'excel', do: 'undo', args: { step: r.undo } });
      assert.deepEqual(await all(), was);
      assert.equal(await excel.eval("app.books[0].front.Range('B2').Value"), '007');
      await excel.eval('(app.books.splice(0, 1), 1)');
    });
    await check('Excel: a table on an empty sheet looks finished, a chart has its place and its title, and a broken cell elsewhere is told', async () => {
      await excel.eval("(app.open([], 'New.xlsx'), 1)");
      try {
        const r = await helper.ask({ app: 'excel', do: 'write', args: { at: 'A1', rows: [['City', 'Sales'], ['Oslo', '1200'], ['Rome', '800'], ['Total', '=SUM(B2:B3)'], ['Share', '=B2/B3']] } });
        assert.equal(r.neat, true);
        assert.deepEqual(await excel.eval("[app.books[0].front.look('A1').ink.Bold, app.books[0].front.look('B2').NumberFormat]"), [true, '#,##0.00']); // B5 comes to 1.5, which would be a 2 without its decimals
        for (let i = 0; i < 2; i++) await helper.ask({ app: 'excel', do: 'chart', args: { at: 'A1:B3' } });
        const spots = await excel.eval('app.books[0].front.charts.map((c) => [c.Top, c.Height, c.Chart.ChartTitle.Text])');
        assert.ok(spots[1][0] >= spots[0][0] + spots[0][1], JSON.stringify(spots));
        assert.equal(spots[0][2], 'Sales by City');
        const w = await helper.ask({ app: 'excel', do: 'write', args: { at: 'B3', rows: [['0']] } });
        assert.match(String(w.broke), /B5 \(#DIV\/0!\)/);
      } finally {
        await excel.eval('(app.books.splice(0, 2), 1)'); // the checks below want the first sheet, whatever became of this one
      }
    });
    await check('PowerPoint and Outlook: a front page, and a draft with the signature that says what is missing', async () => {
      await slides.eval("(app.open('Deck.pptx'), 1)");
      await helper.ask({ app: 'powerpoint', do: 'add', args: { title: 'Sales', lines: [{ text: 'For the board', level: 1 }] } });
      assert.equal(await slides.eval('app.shows[0].slides[0].layout'), 1);
      await mail.eval("((app.signature = '<p>Dana Fox, Sales</p>'), 1)");
      const d = await helper.ask({ app: 'outlook', do: 'draft', args: { to: 'dana@example.com', subject: 'Offer', html: '<p>The offer is attached.</p>' }, windows: [1] });
      assert.equal(d.signed, true);
      assert.match(d.missing.join(), /nothing is attached/);
      assert.match(await mail.eval('app.drafts.at(-1).HTMLBody'), /attached\.<\/p><p>Dana Fox/);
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

// --- windows that are not in front ---------------------------------------------------------------------------------
// Two small programs: one to be worked in, and one with an open menu that belongs to the user meanwhile.
const FORM = `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.StartPosition = 'Manual'; $f.Left = 40; $f.Top = 40; $f.Width = 460; $f.Height = 420
$n = 0
function tell { $f.Text = "BobBack n=$script:n check=$($c.Checked) radio=$($r2.Checked) text=$($t.Text) secret=$($p.Text.Length)" }
$b = New-Object Windows.Forms.Button; $b.Text = 'Count up'; $b.Left = 20; $b.Top = 20; $b.Width = 120; $b.Add_Click({ $script:n++; tell })
$c = New-Object Windows.Forms.CheckBox; $c.Text = 'Wrap lines'; $c.Left = 20; $c.Top = 60; $c.Width = 160; $c.Add_CheckedChanged({ tell })
$r1 = New-Object Windows.Forms.RadioButton; $r1.Text = 'Small'; $r1.Left = 20; $r1.Top = 100; $r1.Checked = $true
$r2 = New-Object Windows.Forms.RadioButton; $r2.Text = 'Large'; $r2.Left = 20; $r2.Top = 130; $r2.Add_CheckedChanged({ tell })
$t = New-Object Windows.Forms.TextBox; $t.AccessibleName = 'Full name'; $t.Left = 20; $t.Top = 170; $t.Width = 200; $t.Text = 'old'; $t.Add_TextChanged({ tell })
$p = New-Object Windows.Forms.TextBox; $p.AccessibleName = 'Secret'; $p.Left = 20; $p.Top = 210; $p.Width = 200; $p.UseSystemPasswordChar = $true; $p.Add_TextChanged({ tell })
$m = New-Object Windows.Forms.Button; $m.Text = 'Ask me'; $m.Left = 20; $m.Top = 250; $m.Width = 120; $m.Add_Click({ [void][Windows.Forms.MessageBox]::Show($f, 'Sure', 'BobAsks') })
$f.Controls.AddRange(@($b, $c, $r1, $r2, $t, $p, $m)); tell
[void]$f.ShowDialog()`;
const USER = `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'BobFront'; $f.StartPosition = 'Manual'; $f.Left = 560; $f.Top = 40; $f.Width = 400; $f.Height = 300
$menu = New-Object Windows.Forms.MainMenu; $file = New-Object Windows.Forms.MenuItem '&File'
[void]$file.MenuItems.Add('Open'); [void]$file.MenuItems.Add('Close'); [void]$menu.MenuItems.Add($file); $f.Menu = $menu
[void]$f.ShowDialog()`;
const PAGE = `<!doctype html><meta charset="utf-8"><title>BobPage</title><style>body{font:20px sans-serif;height:4000px}</style>
<button onclick="n++">Count up</button> <label><input type="checkbox" id="c">Wrap lines</label> <input id="t" aria-label="Full name" value="old"> <input id="p" type="password" aria-label="Secret"> <a href="#there">Go there</a>
<script>let n=0,inputs=0;t.addEventListener('input',()=>inputs++);setInterval(()=>document.title='BobPage n='+n+' check='+c.checked+' text='+t.value+' inputs='+inputs+' secret='+p.value.length+' hash='+location.hash+' down='+(scrollY>100),50)</script>`;

/** @param about what Bob hands to a test */
async function windows({ input, uia, agent, browsers }) {
  const { screen: display } = require('electron');
  const started = [], powershell = (code) => started.push(spawn('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(code, 'utf16le').toString('base64')], { stdio: 'ignore', windowsHide: false }));
  const called = (start) => input.listWindows().find((w) => w.title.startsWith(start));
  const until = async (ok, what, ms = 20000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) {
      const got = await ok();
      if (got) return got;
    }
    throw new Error(`waited in vain: ${what}`);
  };
  const thing = (w, name) => until(async () => {
    const hit = await uia.find(w.id, [name], { exact: true });
    return hit && !hit.many && hit;
  }, name);
  const desk = require('../src/main/input/win32');

  /** Everything that must be as it was: the pointer, the window in front, and its open menu. */
  async function undisturbed(front, work) {
    const at = JSON.stringify(display.getCursorScreenPoint()), before = String(input.foreground());
    assert.equal(before, String(front.id), 'the window of the user is in front to begin with');
    assert.ok(desk.popupsOver(front.id).length, 'its menu is open to begin with');
    const got = await work();
    await sleep(250);
    assert.equal(JSON.stringify(display.getCursorScreenPoint()), at, 'the pointer has moved');
    const now = String(input.foreground());
    assert.equal(now, before, `another window is in front: ${now} ${input.foregroundTitle()} (${input.foregroundExe()}), popups ${desk.popupsOver(front.id).length}, ${input.listWindows().map((w) => `${w.id} ${w.title}`).join(' | ')}`);
    assert.ok(desk.popupsOver(front.id).length, 'the menu was closed');
    return got;
  }
  const openMenu = async (front) => {
    if (desk.popupsOver(front.id).length) return;
    await input.focusWindow(front.id);
    await until(() => String(input.foreground()) === String(front.id), 'the window of the user in front');
    await input.combo(['alt', 'f']);
    await until(() => desk.popupsOver(front.id).length, 'its menu');
  };

  try {
    powershell(FORM);
    powershell(USER);
    const back = await until(() => called('BobBack'), 'the window to work in'), front = await until(() => called('BobFront'), 'the window of the user');
    const title = () => called('BobBack')?.title || '', shows = (part) => until(() => title().includes(part), `${part} in ${title()}`, 3000);
    const press = (name, part) => check(`a program behind: ${name}`, async () => {
      const it = await thing(back, name);
      await openMenu(front);
      const r = await undisturbed(front, () => uia.pressIn(back.id, it));
      assert.equal(r.quiet, true, JSON.stringify(r));
      await shows(part);
      return JSON.stringify(r);
    });
    await press('Count up', 'n=1 ');
    await press('Wrap lines', 'check=True');
    await press('Large', 'radio=True');
    await check('a program behind: a text box', async () => {
      const it = await thing(back, 'Full name');
      await openMenu(front);
      const r = await undisturbed(front, () => uia.setIn(back.id, it, 'Sam é ☺'));
      assert.deepEqual([r.quiet, r.was], [true, 'old'], JSON.stringify(r));
      await shows('text=Sam é ☺');
    });
    await check('a program behind: never a password', async () => {
      const r = await uia.setIn(back.id, { ...(await thing(back, 'Secret')), password: undefined }, 'x');
      assert.deepEqual(r, { password: true });
      assert.match(title(), /secret=0/);
    });
    await check('a program behind: a button that opens a dialog does not hold him up', async () => {
      const it = await thing(back, 'Ask me'), at = Date.now(), r = await uia.pressIn(back.id, it);
      assert.equal(r.quiet, true, JSON.stringify(r));
      assert.ok(Date.now() - at < 2500);
      const box = await until(() => called('BobAsks'), 'the dialog');
      input.closeWindow(box.id);
      return JSON.stringify(r);
    });

    const page = path.join(require('node:os').tmpdir(), 'bob-apps-page.html');
    require('node:fs').writeFileSync(page, PAGE);
    for (const name of ['chrome', 'edge']) {
      const found = browsers.find(name);
      if (!found) {
        console.log(`skip ${name}: it is not here`);
        continue;
      }
      spawn(found.file, ['--no-first-run', '--no-default-browser-check', '--new-window', `file:///${page.replace(/\\/g, '/')}`], { detached: true, stdio: 'ignore' });
      const w = await until(() => input.listWindows().find((x) => x.title.startsWith('BobPage') && !x.title.startsWith('BobPage done')), `the page in ${name}`, 30000);
      const now = () => input.listWindows().find((x) => x.id === w.id)?.title || '', reads = (part) => until(() => now().includes(part), `${part} in ${now()}`, 4000);
      const inPage = (what, fn) => check(`${name} behind: ${what}`, async () => {
        const go = await fn();
        await openMenu(front);
        const r = await undisturbed(front, go[0]);
        assert.equal(r.quiet, true, JSON.stringify(r));
        await reads(go[1]);
        return JSON.stringify(r).slice(0, 100);
      });
      await inPage('a button', async () => { const it = await thing(w, 'Count up'); return [() => uia.pressIn(w.id, it), 'n=1 ']; });
      await inPage('a check box', async () => { const it = await thing(w, 'Wrap lines'); return [() => uia.pressIn(w.id, it), 'check=true']; });
      await inPage('a text box, and the page hears of it', async () => { const it = await thing(w, 'Full name'); return [() => uia.setIn(w.id, it, 'Sam'), 'text=Sam inputs=1']; });
      await inPage('a link', async () => { const it = await thing(w, 'Go there'); return [() => uia.pressIn(w.id, it), 'hash=#there']; });
      await inPage('scrolling', async () => { const a = input.area(w.id); return [() => uia.scrollIn(w.id, { x: a.x + a.w / 2, y: a.y + a.h / 2 }, 600), 'down=true']; });
      await check(`${name} behind: never a password`, async () => {
        assert.deepEqual(await uia.setIn(w.id, { ...(await thing(w, 'Secret')), password: undefined }, 'x'), { password: true });
        assert.match(now(), /secret=0/);
      });
      input.closeWindow(w.id);
      await until(() => !input.listWindows().some((x) => x.id === w.id), 'the page to close');
    }

    await check('a press by name in front leaves the pointer where it is', async () => {
      await input.focusWindow(back.id);
      await until(() => String(input.foreground()) === String(back.id), 'the window in front');
      const at = JSON.stringify(display.getCursorScreenPoint()), { press: byName } = require('../src/main/aim');
      await byName(agent, { names: ['Count up'] }, { signal: new AbortController().signal, notes: [] });
      await shows('n=2 ');
      assert.equal(JSON.stringify(display.getCursorScreenPoint()), at);
    });
  } finally {
    started.forEach((p) => p.kill());
  }
}

// --- whole ways through menus -----------------------------------------------------------------------------------------
// The menus of Windows itself, three deep, and those that .NET draws. The title tells what was chosen.
const MENUS = (title, old) => `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = '${title} none'; $f.Width = 520; $f.Height = 320; $f.StartPosition = 'Manual'; $f.Left = 60; $f.Top = 60
${old ? `
function Item($t, $kids) { $m = New-Object Windows.Forms.MenuItem $t; if ($kids) { $m.MenuItems.AddRange([Windows.Forms.MenuItem[]]$kids) } else { $m.add_Click({ $f.Text = '${title} ' + $this.Text.Replace('&', '') }) }; $m }
$grey = Item '&Save'; $grey.Enabled = $false
$wrap = Item '&Word Wrap'; $wrap.add_Click({ $this.Checked = -not $this.Checked; $f.Text = '${title} wrap=' + $this.Checked })
$bar = New-Object Windows.Forms.MainMenu
$bar.MenuItems.AddRange([Windows.Forms.MenuItem[]]@((Item '&File' @((Item '&New'), $grey, (Item '&Export' @((Item '&Image...'), (Item '&PDF document'), (Item '&Web page' @((Item '&One file'), (Item '&With pictures'))))))), (Item '&View' @($wrap))))
$f.Menu = $bar` : `
function Item($t, $kids) { $m = New-Object Windows.Forms.ToolStripMenuItem $t; if ($kids) { $m.DropDownItems.AddRange([Windows.Forms.ToolStripItem[]]$kids) } else { $m.add_Click({ $f.Text = '${title} ' + $this.Text.Replace('&', '') }) }; $m }
$wrap = Item '&Word Wrap'; $wrap.add_Click({ $this.Checked = -not $this.Checked; $f.Text = '${title} wrap=' + $this.Checked })
$bar = New-Object Windows.Forms.MenuStrip
$bar.Items.AddRange([Windows.Forms.ToolStripItem[]]@((Item '&File' @((Item '&New'), (Item '&Export' @((Item '&Image...'), (Item '&PDF document'), (Item '&Web page' @((Item '&One file'), (Item '&With pictures'))))))), (Item '&View' @($wrap))))
$f.MainMenuStrip = $bar; $f.Controls.Add($bar)`}
[Windows.Forms.Application]::Run($f)`;

/** Walks real menus: two made for this, then those of Notepad, Paint and File Explorer, each only where it is there. */
async function menus({ input, uia, agent }) {
  const { walk } = require('../src/main/menus/walk'), { parseLine } = require('../src/main/parser'), desk = require('../src/main/input/win32');
  const fs = require('node:fs'), os = require('node:os'), started = [];
  const until = async (ok, what, ms = 15000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) {
      const got = await ok();
      if (got) return got;
    }
    throw new Error(`waited in vain: ${what}; open are ${input.listWindows().map((w) => `${w.exe} “${w.title}”`).join(', ')}`);
  };
  const run = (file, args) => {
    const p = spawn(file, args, { stdio: 'ignore', windowsHide: false });
    p.on('error', () => {}); // it is not on this PC, and the window never comes
    started.push(p);
  };
  const powershell = (code) => run('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(code, 'utf16le').toString('base64')]);
  const front = async (w) => {
    await input.focusWindow(w.id);
    await until(() => String(input.foreground()) === String(w.id), `${w.title} in front`, 5000);
  };
  // What is there, just as Windows tells it, is only printed when a check fails: a run takes ten minutes, and this has to be enough to understand it.
  let seen = [];
  const box = (r) => (r ? `${Math.round(r.x)},${Math.round(r.y)} ${r.w}x${r.h}` : '-');
  const tell = async (w, when) => {
    const wins = desk.tellWindows(w.id), out = [`-- ${when}; in front ${input.foreground()}, menuOpen ${desk.menuOpen(w.id)}, popupsOver ${desk.popupsOver(w.id).map(Number)}, siblings ${desk.siblings(w.id).map(Number)}`];
    for (const v of wins.filter((v) => v.seen || v.counts)) out.push(`   window ${v.id} ${v.class} “${v.title}” style ${v.style} ex ${v.more} owner ${v.owner}${v.cloaked ? ' cloaked' : ''}${v.counts ? ' counts as popup' : ''}${v.front ? ' in front' : ''} frame ${box(v.frame)}`);
    out.push(`   and ${wins.filter((v) => !v.seen).length} unseen: ${wins.filter((v) => !v.seen).map((v) => v.class).slice(0, 12).join(', ')}`);
    const at = Date.now(), all = await uia.scout.ask({ kind: 'raw', hwnds: [...wins.filter((v) => v.seen && v.id !== Number(w.id)).map((v) => v.id).slice(0, 6), w.id] }, 5000);
    if (!Array.isArray(all)) out.push(`   raw: ${JSON.stringify(all)} after ${Date.now() - at} ms`);
    else for (const { hwnd, all: things } of all) {
      out.push(`   in ${hwnd}: ${things.length} things`);
      for (const r of things) out.push(`     ${r.type} “${r.name}” ${box(r)}${r.away ? ' OFFSCREEN' : ''}${r.off ? ' off' : ''} state ${(r.state ?? 0).toString(16)} role ${r.role} toggle ${r.toggle} open ${r.open} can ${r.can}${r.key ? ` key ${r.key}` : ''}${r.keys ? ` keys ${r.keys}` : ''}${r.does ? ` does ${r.does}` : ''} ${r.framework || ''} ${r.class || ''}${r.window ? ` window ${r.window}` : ''}`);
    }
    return out.join('\n');
  };
  const shut = async (w) => {
    for (let i = 0; i < 4 && (i < 2 || desk.menuOpen(w.id)) && String(input.foreground()) === String(w.id); i++) await input.combo(['esc']), await sleep(150);
  };
  /** A check that prints what there was when it fails, and closes what it left open, so that the next one stands for itself. @param w the window */
  const look = (name, w, fn, after = null) => check(name, async () => {
    seen = [];
    try {
      return await fn();
    } catch (e) {
      console.log(`---- what there was: ${name}`);
      console.log([...seen, await tell(w, 'after it failed').catch((x) => x.stack)].join('\n'));
      await shut(w);
      if (after) await after().catch((x) => console.log(x.stack));
      console.log('----');
      throw e;
    }
  });
  let explored = 0;
  /** Opens a menu in each way there is, and prints what comes of it and when. Twice in a run at most: the two programs differ. */
  const explore = (w, names) => async () => {
    if (explored++ > 1) return;
    const ways = {
      'from inside': async (hit) => JSON.stringify(await uia.act(w.id, hit, 'open')), 'pressed from inside': async (hit) => JSON.stringify(await uia.pressIn(w.id, hit)),
      'alt and f': async () => input.combo(['alt', 'f']), 'with the mouse': async (hit) => input.click(hit.x, hit.y, { button: 'left' }),
    };
    for (const [how, way] of Object.entries(ways)) {
      await front(w).catch(() => {});
      const hit = ((await uia.level(w.id)) || []).find((r) => names.includes(r.name.replace(/&/g, '')));
      if (!hit) return console.log(`none of ${names} is there`);
      console.log(`== ${how}: ${JSON.stringify(hit)}`);
      const at = Date.now();
      console.log(`   gave ${await way(hit)} after ${Date.now() - at} ms`);
      for (const ms of [50, 300, 1300]) {
        await sleep(Math.max(0, ms - (Date.now() - at)));
        console.log(await tell(w, `${how}, ${Date.now() - at} ms`));
      }
      await shut(w);
      console.log(`   after esc: menuOpen ${desk.menuOpen(w.id)}, siblings ${desk.siblings(w.id).map(Number)}`);
    }
  };
  const go = async (line) => {
    const steps = [], from = Date.now(), w = { id: input.foreground() };
    const failed = async (e) => seen.push(`${line}: ${e.message}`, await tell(w, 'before it was closed').catch((x) => x.stack));
    const batch = { signal: new AbortController().signal, notes: [], steps, failed };
    seen.push({ toString: () => `${line}\n${steps.map((s) => `   ${s.at - from} ms ${JSON.stringify({ ...s, at: undefined })}`).join('\n')}` });
    const got = await walk(agent, parseLine(line), batch);
    return { ...got, notes: batch.notes.join(' '), ms: Date.now() - from };
  };
  const closed = (w) => until(() => !desk.popupsOver(w.id).length, 'the menu to be closed', 3000);
  const titled = (start) => input.listWindows().find((w) => w.title.startsWith(start));
  /** A program that may be missing here, or look different: then the check is left out, and it says so. */
  const real = async (name, find, fn) => {
    const w = await until(find, `${name} to open`, 12000).catch(() => null);
    if (!w) return console.log(`skip the menus of ${name}: it did not open here`);
    await front(w).catch(() => {});
    await sleep(500);
    await fn(w);
  };
  try {
    for (const [title, old] of [['BobMenuA', true], ['BobMenuB', false]]) {
      const kind = old ? 'menus of Windows' : 'menus of .NET';
      powershell(MENUS(title, old));
      const w = await until(() => titled(title), `the window with ${kind}`, 20000);
      await front(w);
      const reads = (part) => until(() => titled(title)?.title.includes(part), `${part} in ${titled(title)?.title}`, 3000);
      await look(`${kind}: three levels in one go`, w, async () => {
        const got = await go('menu File > Export > Web page > One file');
        await reads('One file');
        await closed(w);
        return `${got.ms} ms walked`;
      }, explore(w, ['File']));
      await look(`${kind}: the closest name counts`, w, async () => {
        await go('menu File > Export > PDF');
        await reads('PDF document');
      });
      await look(`${kind}: a miss says what there is and closes them`, w, async () => {
        await assert.rejects(go('menu File > Export > Spreadsheet'), /PDF document/);
        await closed(w);
      });
      if (old) {
        await look(`${kind}: what is greyed out is told`, w, async () => {
          await assert.rejects(go('menu File > Save'), /greyed out/);
          await closed(w);
        });
      }
      await look(`${kind}: a tick is set once`, w, async () => {
        await go('menu View > Word wrap = on');
        await reads('wrap=True');
        const again = await go('menu View > Word wrap = on');
        await sleep(300);
        assert.match(titled(title).title, /wrap=True/, JSON.stringify(again));
        assert.equal(again.was, true, 'and it was told that it is on already');
        await go('menu View > Word wrap = off');
        await reads('wrap=False');
      }, async () => {
        await go('menu View').catch((e) => console.log(e.message));
        console.log(await tell(w, 'the View menu, open'));
        await shut(w);
      });
      input.closeWindow(w.id);
    }

    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-menus-')), note = path.join(folder, 'bob menu note.txt');
    fs.writeFileSync(note, 'Some words to look at.');
    run('notepad.exe', [note]);
    await real('Notepad', () => input.listWindows().find((w) => /^\*?bob menu note/i.test(w.title) && /notepad/i.test(w.exe)), async (w) => {
      await look('Notepad: what is in its File menu', w, async () => {
        const got = await go('menu File'), names = got.things.map((r) => r.name).join(', ');
        assert.match(names, /save/i);
        await input.combo(['esc']);
        await sleep(200);
        await input.combo(['esc']);
        return names.replace(/\s+/g, ' ').slice(0, 200);
      });
      await look('Notepad: zooming in, two levels down', w, async () => {
        await front(w);
        const got = await go('menu View > Zoom > Zoom in');
        await closed(w);
        return `${got.names.join(' > ')}, ${got.ms} ms`;
      });
      await look('Notepad: a way that is not there leaves no menu open', w, async () => {
        await assert.rejects(go('menu View > Zoom > Sideways'), /no "Sideways"/);
        await closed(w);
      });
      input.closeWindow(w.id);
    });

    run('mspaint.exe', []);
    await real('Paint', () => input.listWindows().find((w) => /mspaint/i.test(w.exe)), async (w) => {
      await look('Paint: its File menu', w, async () => {
        const got = await go('menu File'), names = got.things.map((r) => r.name).join(', ');
        assert.match(names, /save|new|open/i);
        await shut(w);
        return names.replace(/\s+/g, ' ').slice(0, 200);
      }, explore(w, ['File tab', 'File']));
      input.closeWindow(w.id);
    });

    run('explorer.exe', [folder]);
    await real('File Explorer', () => input.listWindows().find((w) => /explorer/i.test(w.exe) && w.title.includes(path.basename(folder))), async (w) => {
      await check('File Explorer: the properties of a file by its right-click menu', async () => {
        await until(async () => (await uia.find(w.id, ['bob menu note']))?.name, 'the file in the folder', 8000);
        const got = await go('menu on bob menu note > Properties');
        const box = await until(() => input.listWindows().find((x) => /^bob menu note.* Properties$/i.test(x.title)), 'its properties', 8000);
        input.closeWindow(box.id);
        return `${got.names.join(' > ')}, ${got.ms} ms`;
      });
      input.closeWindow(w.id);
    });
  } finally {
    started.forEach((p) => p.kill());
  }
}

async function all(about) {
  try {
    await office();
    if (about) await windows(about);
    if (about) await menus(about);
  } catch (e) {
    failed.push('the rest');
    console.log(`FAIL the rest: ${e.stack}`);
  }
  console.log(failed.length ? `${failed.length} failed: ${failed.join('; ')}` : 'all good');
  return failed.length ? 1 : 0;
}

if (require.main === module) all().then((code) => process.exit(code));
else module.exports = async ({ app, ...about }) => {
  setTimeout(() => (console.log('FAIL timed out'), app.exit(1)), 420000);
  for (let i = 0; i < 100 && !about.uia.ready; i++) await sleep(100);
  app.exit(await all(about));
};
