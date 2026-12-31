'use strict';
// The user writes and clicks on their only monitor while several jobs go on behind their window, on a real Windows: in
// two forms, one of which pushes a window of its own to the front, in Notepad, and in files. Then he has the mouse
// himself, they take it, and he goes on without it. The user's part is played through Windows itself. The model is
// scripted, with the time that a real one takes to answer.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const raw = require('../src/main/input/win32');

const OUT = path.join(__dirname, '..', 'test-output');
const THINKS_MS = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
const FORMS = '[void][Windows.Forms.Application]::EnableVisualStyles()';
const THEIRS = `
Add-Type -AssemblyName System.Windows.Forms; ${FORMS}
$f = New-Object Windows.Forms.Form; $f.Text = 'Their window'; $f.StartPosition = 'Manual'; $f.Left = 330; $f.Top = 330; $f.Width = 520; $f.Height = 330
$box = New-Object Windows.Forms.TextBox; $box.Multiline = $true; $box.Left = 20; $box.Top = 20; $box.Width = 460; $box.Height = 240; $box.Font = New-Object Drawing.Font('Segoe UI', 12)
$f.Controls.Add($box); $f.Add_Shown({ $f.Activate(); $box.Focus() })
$box.Add_TextChanged({ $f.Text = 'Their window has ' + $box.Text.Length })
$f.Add_FormClosing({ })
$t = New-Object Windows.Forms.Timer; $t.Interval = 200; $t.Add_Tick({ [IO.File]::WriteAllText($env:THEIR_FILE, $box.Text) }); $t.Start()
[Windows.Forms.Application]::Run($f)`;
/** An order to fill in. Saving writes a file; a rude one then puts a window of its own in front of everything. */
const ORDER = (name, x, rude) => `
Add-Type -AssemblyName System.Windows.Forms; ${FORMS}
$f = New-Object Windows.Forms.Form; $f.Text = '${name}'; $f.StartPosition = 'Manual'; $f.Left = ${x}; $f.Top = 40; $f.Width = 430; $f.Height = 300
function Put($c, $label, $y) { $l = New-Object Windows.Forms.Label; $l.Text = $label; $l.Left = 20; $l.Top = $y; $l.Width = 90; $f.Controls.Add($l); $c.AccessibleName = $label; $c.Left = 120; $c.Top = $y; $c.Width = 250; $f.Controls.Add($c) }
$who = New-Object Windows.Forms.TextBox; Put $who 'Name' 20
$town = New-Object Windows.Forms.TextBox; Put $town 'Town' 60
$fast = New-Object Windows.Forms.CheckBox; $fast.Text = 'Express'; $fast.Left = 120; $fast.Top = 100; $f.Controls.Add($fast)
$go = New-Object Windows.Forms.Button; $go.Text = 'Keep'; $go.Left = 120; $go.Top = 150; $go.Width = 120; $go.Height = 34; $f.Controls.Add($go)
$said = New-Object Windows.Forms.Label; $said.Left = 20; $said.Top = 210; $said.Width = 360; $f.Controls.Add($said)
$go.Add_Click({ [IO.File]::WriteAllText((Join-Path $env:CREW_DIR '${name}.txt'), $who.Text + '|' + $town.Text + '|' + $fast.Checked); $said.Text = 'The order was kept'
${rude ? `  $n = New-Object Windows.Forms.Form; $n.Text = 'Thank you'; $n.StartPosition = 'Manual'; $n.Left = 420; $n.Top = 380; $n.Width = 300; $n.Height = 160; $n.TopMost = $false; $n.Show(); $n.Activate(); $n.BringToFront()` : ''} })
[Windows.Forms.Application]::Run($f)`;

/** Whether there is a picture on the stage that is no single colour, and Bob on it. */
const LIVE = `(() => {
  const img = document.querySelector('.cw-shot'), him = document.querySelector('.cw-him');
  if (!img || img.hidden || img.naturalWidth < 200 || !him?.style.translate) return false;
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = c.height = 40;
  x.drawImage(img, 0, 0, 40, 40);
  const d = x.getImageData(0, 0, 40, 40).data, light = [];
  for (let i = 0; i < d.length; i += 4) light.push(d[i] + d[i + 1] + d[i + 2]);
  return Math.max(...light) - Math.min(...light) > 150;
})()`;

module.exports = async ({ app, socket, agent, talk, wake, parts, input, eyes, settings, windows, home }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 220000);
  const dir = path.join(app.getPath('documents'), `Bob crew ${Date.now().toString(36)}`), theirs = path.join(dir, 'theirs.txt');
  const env = { ...process.env, CREW_DIR: dir, THEIR_FILE: theirs };
  const until = async (what, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(25)) {
      const got = await what();
      if (got) return got;
    }
    return null;
  };
  const find = (re) => raw.listWindows().find((w) => re.test(w.title));
  const photo = async (name) => home.window() && fs.writeFileSync(path.join(OUT, `crew-${name}.png`), (await home.window().webContents.capturePage()).toPNG());
  const shot = async (name) => fs.writeFileSync(path.join(OUT, `crew-${name}.png`), await eyes.full().catch(() => Buffer.alloc(0)));

  // --- the model ---
  const script = [], seen = [];
  let calls = 0;
  const numbered = (text, name) => new RegExp(`\\[(\\d+) [^\\]]*\\] ${name}`).exec(text)?.[1] || '99';
  /** What a hand says next, by the job it has and what it has said so far. */
  // It sees the window from the start, so everything goes into one reply; without it, it has to ask for it first.
  const order = (title, name, town, fast) => ({
    re: new RegExp(`The job: Fill in the ${title}`, 'i'),
    says: [(t) => (numbered(t, 'Keep') === '99' ? `use ${title}` : `fill ${numbered(t, 'Name')} ${name}\nfill ${numbered(t, 'Town')} ${town}\n${fast ? `choose ${numbered(t, 'Express')} on\n` : ''}click ${numbered(t, 'Keep')}\nwait was kept\ndone The ${title} is kept.`)],
  });
  const JOBS = [
    order('first order', 'Ada Lovelace', 'London', true),
    order('second order', 'Alan Turing', 'Wilmslow'),
    { re: /The job: Rename the photos/i, says: [() => `disk rename ${dir}\\*.jpg => Beach {nn}\ndone Twelve photos are renamed.`] },
    { re: /The job: Write the shopping list/i, says: ['open Notepad', (t) => `fill ${/\[(\d+) field\]/.exec(t)?.[1] || 99} Milk\\nBread\\nPears\ndone The list is in Notepad.`] },
    order('third order', 'Grace Hopper', 'New York'),
  ].map((j) => ({ ...j, at: 0 }));
  const PLAN = `1 pc | First order | Fill in the first order for Ada Lovelace in London, express
2 pc | Second order | Fill in the second order for Alan Turing in Wilmslow
3 pc | Holiday photos | Rename the photos in the folder
4 pc | Shopping list | Write the shopping list into Notepad: milk, bread, pears`;
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  socket.create = async (body, { onDelta, signal, aside }) => {
    const text = JSON.stringify(body.input);
    if (!aside) {
      const reply = script.shift() || 'done ok\n';
      for (const part of reply.match(/[^]{1,12}/g)) {
        if (signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
        onDelta('tool', part);
        await sleep(3);
      }
      return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
    }
    calls++;
    await sleep(THINKS_MS);
    if (signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
    const last = body.input.at(-1)?.content?.map((c) => c.text || '').join('\n') || '';
    const job = JOBS.find((j) => j.re.test(text)), next = /You split a request/.test(text) ? PLAN : job ? job.says[Math.min(job.at++, job.says.length - 1)] : 'done Nothing to do.';
    const reply = typeof next === 'function' ? next(last) : next;
    seen.push(`${reply.replace(/\n/g, ' / ').slice(0, 130)} <- ${last.replace(/\n/g, ' / ').slice(0, 420)}`);
    onDelta('text', reply);
    return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'message', content: [{ type: 'output_text', text: reply }] }] };
  };
  const captions = [];
  talk.on('caption', (c) => c.text && captions.push(c.text));
  talk.on('approval', (a) => a && (console.log(`note  asked: ${a.question}`), setTimeout(() => agent.answer(true), 100)));

  const procs = [], run = (code) => procs.push(spawn('powershell.exe', ['-NoProfile', '-Command', code], { stdio: 'ignore', windowsHide: false, env }));
  try {
    fs.mkdirSync(dir);
    for (let i = 1; i <= 12; i++) fs.writeFileSync(path.join(dir, `IMG_${String(i).padStart(2, '0')}.jpg`), `${i}`);
    settings.set({ onboarded: true, check: 'off', learning: false, voice: 'off', ends: 'all' }); // the summary at the end is part of what is tried here
    home.window()?.close();
    for (const w of raw.listWindows()) input.showForeground('minimize', w.id);
    run(ORDER('First order', 20, false));
    run(ORDER('Second order', 470, true));
    await until(() => find(/^First order/) && find(/^Second order/), 40000);
    await wake({ quiet: true });
    home.open('crew');
    await until(() => home.window()?.isVisible());
    await sleep(1200);
    run(THEIRS);
    const form = await until(() => find(/^Their window/), 30000);
    if (!check('two orders and their own window are open', form && find(/^First order/) && find(/^Second order/), raw.listWindows().map((w) => w.title).join(' | '))) throw new Error('cannot go on without them');
    await sleep(800);

    // The hand of the user, which Bob's own watcher must notice by itself.
    const area = raw.area(form.id), inBox = { x: area.x + 200, y: area.y + 90 };
    const hand = {
      click: async (x, y) => {
        raw.moveTo(x, y);
        await sleep(40);
        raw.button('left', true);
        await sleep(60);
        raw.button('left', false);
        await sleep(60);
      },
      key: async (k) => (raw.keyEvent(k, true), await sleep(22), raw.keyEvent(k, false), await sleep(38)),
    };
    let typed = '', writing = true, away = 0, looks = 0, worst = 0, gone = 0, moved = 0, where = inBox;
    const others = new Map();
    const guard = (async () => { // who has the keyboard, every few milliseconds
      for (let last = Date.now(); writing; await sleep(4)) {
        const now = Date.now(), at = raw.foreground(), here = raw.cursor();
        looks++;
        if (String(at) !== String(form.id)) (away += now - last), (gone += now - last), others.set(raw.titleOf(at) || String(at), (others.get(raw.titleOf(at) || String(at)) || 0) + now - last);
        else gone = 0;
        worst = Math.max(worst, gone);
        if (Math.hypot(here.x - where.x, here.y - where.y) > 3) moved++;
        last = now;
      }
    })();
    const write = (async () => {
      const LINE = 'theusergoesonwritingwhilebobisatwork';
      for (let i = 0; writing; i++) {
        const c = LINE[i % LINE.length];
        await hand.key(c);
        typed += c;
      }
    })();
    await hand.click(inBox.x, inBox.y);
    where = raw.cursor();
    moved = 0;
    typed = ''; // what came before the click may have gone anywhere
    await sleep(400);
    const start0 = fs.existsSync(theirs) ? fs.readFileSync(theirs, 'utf8').length : 0;
    console.log(`note  they had written ${start0} letters by then`);

    // --- one wish, four jobs, one monitor ---
    const began = Date.now();
    calls = 0;
    talk.submit('While I work, fill in the first order for Ada Lovelace in London, fill in the second order for Alan Turing in Wilmslow, rename the photos and write the shopping list into Notepad');
    await until(() => parts.crew.view().jobs.length === 4, 8000);
    // Twelve photos are more than he changes without showing them first.
    let shown = null;
    const review = setInterval(async () => {
      const { current } = (await home.ask('review', 'view')) || {};
      if (!current || shown) return;
      // Nobody approves what is not there to be read yet.
      const rows = await home.window()?.webContents.executeJavaScript("document.querySelectorAll('.review-row').length").catch(() => 0);
      if (rows !== current.items.length || shown) return;
      shown = { rows: current.items.length, untouched: fs.existsSync(path.join(dir, 'IMG_12.jpg')) };
      await home.ask('review', 'decide', { id: current.id, selected: current.items.map((_, i) => i) });
    }, 50);
    let most = 0;
    const count = setInterval(() => (most = Math.max(most, parts.crew.view().jobs.filter((j) => j.state === 'working').length)), 30);
    await sleep(1300);
    await photo('at-work');
    await shot('screen');
    check('the Workshop shows the window that he is in, live, with Bob at his place in it', await until(() => home.window().webContents.executeJavaScript(LIVE), 9000), await home.window().webContents.executeJavaScript(`JSON.stringify([...document.querySelectorAll('.cw-card')].map((c) => c.className)) + ' ' + document.querySelector('.cw-him')?.style.translate + ' ' + document.querySelector('.cw-shot')?.naturalWidth`));
    await photo('live');
    const all = await until(() => parts.crew.past.length >= 4 && !parts.crew.view().jobs.length, 60000), took = Date.now() - began;
    clearInterval(count);
    clearInterval(review);
    check('the photos are shown before they are renamed', shown?.rows === 12 && shown.untouched, JSON.stringify(shown));
    await sleep(2800); // whatever still wants to come to the front
    writing = false;
    await Promise.all([write, guard]);
    await sleep(600);
    for (const l of seen.splice(0)) console.log('note ', l);
    for (const p of parts.crew.past) console.log(`note  ${p.title}: ${p.state}, ${p.ms} ms, ${p.line}`);
    console.log(`note  ${took} ms for all, ${calls} replies of the model`);
    check('all four are done', all && parts.crew.past.every((p) => p.state === 'done'), parts.crew.past.map((p) => `${p.title}: ${p.state}`).join(', '));
    check('it took no more replies than needed', calls <= 6, calls);
    const show = Object.fromEntries(parts.crew.past.map((p) => [p.title, p.show]));
    check('what they brought is there to be looked at: the boxes of the forms and the files with their old names', Object.values(show).filter((x) => x?.type === 'form').length >= 2 && Object.values(show).some((x) => x?.type === 'files' && x.count === 12 && /^IMG_/.test(x.files[0].was)), Object.entries(show).map(([t, x]) => `${t}: ${x?.type} ${x?.fields.map((f) => `${f.name}=${f.value}`)} ${x?.count}`).join(' | '));
    // As long as somebody types he waits with it.
    await until(() => captions.some((c) => /^All 4 are done/.test(c)), 6000);
    check('and they were told in one go', captions.filter((c) => /^All 4 are done|is kept|are renamed|in Notepad/.test(c)).length === 1, captions.slice(-4).join(' | '));
    check('several of them went on at once', most >= 3, most);
    const sum = parts.crew.past.reduce((n, p) => n + p.ms, 0);
    check('together they took much less time than one after the other', took < sum * 0.75, `${took} ms instead of ${sum} ms`);
    const kept = (n) => (fs.existsSync(path.join(dir, `${n}.txt`)) ? fs.readFileSync(path.join(dir, `${n}.txt`), 'utf8') : 'nothing');
    check('the first order is as it was asked for', kept('First order') === 'Ada Lovelace|London|True', kept('First order'));
    check('the second one too', kept('Second order') === 'Alan Turing|Wilmslow|False', kept('Second order'));
    check('the photos are renamed', fs.readdirSync(dir).filter((f) => /^Beach \d\d\.jpg$/.test(f)).length === 12, fs.readdirSync(dir).join(', ').slice(0, 160));
    const pad = find(/Notepad/i), read = pad ? await parts.crew.desk().text(pad.id) : '';
    check('Notepad is open behind their window', !!pad, pad?.title);
    check('with the list in it', /Milk\s+Bread\s+Pears/.test(read), JSON.stringify(read).slice(0, 120));

    // --- and they did not notice a thing ---
    const text = fs.readFileSync(theirs, 'utf8'), theirsNow = text.slice(-typed.length);
    check('every letter that they typed is in their window', typed.length > 60 && theirsNow === typed, `${typed.length} typed, ${text.length} there${theirsNow === typed ? '' : `: …${text.slice(-60)} instead of …${typed.slice(-60)}`}`);
    check('their window was in front all the time but for moments that nobody sees', worst < 90 && away < 400, `away ${away} ms in all, at most ${worst} ms at once, in ${looks} looks: ${[...others].map(([t, ms]) => `${t} ${ms}`).join(', ')}`);
    check('and the pointer was never moved', moved === 0, moved);
    check('the window that pushed itself to the front has been laid behind', !!find(/^Thank you/) && String(raw.foreground()) === String(form.id), raw.foregroundTitle());
    check('each has an entry of its own in the history', parts.undo.inside.journal.jobs.filter((j) => /order|photos|shopping/i.test(JSON.stringify(j))).length >= 3, parts.undo.inside.journal.jobs.length);
    await photo('done');

    // --- he has the mouse, they want their computer back ---
    run(ORDER('Third order', 240, false));
    const third = await until(() => find(/^Third order/), 30000);
    await sleep(1500);
    raw.focusWindow(third.id);
    await sleep(1500); // the last touch of the user has to be a while ago
    const a = raw.area(third.id), past = parts.crew.past.length;
    script.push(...Array.from({ length: 40 }, () => `click ${Math.round(a.x + 200)} ${Math.round(a.y + 215)}\nwait 500\n`));
    talk.submit('fill in the third order for Grace Hopper in New York and keep it');
    check('he begins with the mouse', await until(() => agent.running && parts.crew.view().jobs[0]?.kind === 'hands', 5000));
    await sleep(900);
    where = inBox;
    const back = Date.now();
    await hand.click(inBox.x, inBox.y);
    let more = '';
    while (Date.now() - back < 12000 && parts.crew.past.length === past) await hand.key('x'), (more += 'x');
    check('they take it, and he goes on behind their window by himself', await until(() => parts.crew.past.length > past, 8000) && parts.crew.past[0].state === 'done', `${Date.now() - back} ms, ${captions.slice(-3).join(' | ')}`);
    await sleep(500);
    for (const l of seen.splice(0)) console.log('note ', l);
    check('what he had begun gets done', kept('Third order') === 'Grace Hopper|New York|False', kept('Third order'));
    const after = fs.readFileSync(theirs, 'utf8');
    check('while they went on typing in theirs', /x{20,}/.test(after) && String(raw.foreground()) === String(form.id), `${more.length} typed, ${(/x+/.exec(after)?.[0] || '').length} there, ${raw.foregroundTitle()}`);

    // --- a result as a file ---
    parts.crew.past.unshift({ id: 'paper', title: 'Heat pumps: worth it?', kind: 'think', state: 'done', line: 'Yes, after nine years.', result: '', steps: [], after: [], over: Date.now(), ms: 1, usd: 0, show: { type: 'report', files: [], documents: [], fields: [], text: '## At a glance\n- **$11,900** to put in, é ☺\n\n| | Pump | Gas |\n|---|---|---|\n| To put in | $11,900 | $4,600 |', table: { head: ['', 'Pump', 'Gas'], rows: [{ cells: ['To put in', '$11,900', '$4,600'], href: '' }] }, sources: [{ url: 'https://energy.example/a?x=1&y=2', title: 'Costs & more', date: '12 March 2026' }] } });
    const made = [];
    for (const as of ['docx', 'xlsx', 'pdf', 'txt']) made.push(await parts.crew.handlers.save({ id: 'paper', as }));
    check('a report is kept as Word, Excel, PDF and text in Documents', made.every((f) => fs.statSync(f).size > 60 && path.basename(path.dirname(f)) === 'Bob'), made.map((f) => `${path.basename(f)} ${fs.statSync(f).size}`).join(', '));
    check('the PDF was printed by Windows', fs.readFileSync(made[2]).subarray(0, 5).toString() === '%PDF-' && fs.statSync(made[2]).size > 4000, fs.statSync(made[2]).size);
    // A part that is no XML ends the script, so that it never says how many it has read. What PowerShell tells about its own progress is no fault.
    const READ = `$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; Add-Type -AssemblyName System.IO.Compression.FileSystem; $n = 0; foreach ($f in $env:PAPERS.Split('|')) { $z = [IO.Compression.ZipFile]::OpenRead($f); foreach ($e in $z.Entries) { $r = New-Object IO.StreamReader($e.Open()); [void][xml]$r.ReadToEnd(); $r.Close(); $n++ }; $z.Dispose() }; Write-Output "read $n"`;
    const [told, trouble] = await new Promise((done) => { let out = '', err = ''; const p = spawn('powershell.exe', ['-NoProfile', '-EncodedCommand', Buffer.from(READ, 'utf16le').toString('base64')], { env: { ...process.env, PAPERS: made.slice(0, 2).join('|') }, windowsHide: true }); p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d)); p.on('close', (code) => done([out.trim(), `${code || ''} ${/<S S="Error">/.test(err) || !/CLIXML/.test(err) ? err.replace(/\s+/g, ' ').slice(0, 400) : ''}`.trim()])); });
    check('every part of the Word and the Excel file is sound for Windows itself', /^read \d\d$/.test(told) && !trouble, `${told} ${trouble}`);
    made.forEach((f) => fs.unlinkSync(f));
    await shot('end');
  } catch (e) {
    for (const l of seen.splice(0)) console.log('note ', l);
    check('no unexpected errors', false, e.stack);
  }
  for (const p of procs) p.kill();
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
