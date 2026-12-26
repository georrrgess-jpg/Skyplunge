'use strict';
// Work that does not go to plan, on a real Windows: a window that comes up while he thinks, a file that is there already,
// a button that is greyed out or dead, a clipboard that is taken, a download, a slow program, a stop in the middle.
// The model is scripted, everything else is real.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { clipboard } = require('electron');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${String(info).replace(/\s+/g, ' ').slice(0, 500)})` : ''}`);
  return !!ok;
};
const note = (text) => console.log(`note  ${text}`);
const quoted = (file) => `'${file.replace(/'/g, "''")}'`;

// A window of a program without a console. Started out of sight, its first ShowWindow is ignored, so it is shown once more.
const FORM = (title, more) => `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -Name W -Namespace Bob -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);'
$f = New-Object Windows.Forms.Form; $f.Text = '${title}'; $f.StartPosition = 'Manual'; $f.Left = 260; $f.Top = 200; $f.Width = 420; $f.Height = 240
${more}
$f.Add_Shown({ [void][Bob.W]::ShowWindow($f.Handle, 5); $f.Activate() })
[Windows.Forms.Application]::Run($f)`;
// The box has the cursor in a field, and writes down whatever lands in it.
const UPDATER = (file) => FORM('Update available', `
$t = New-Object Windows.Forms.TextBox; $t.Left = 20; $t.Top = 20; $t.Width = 300; $t.Add_TextChanged({ [IO.File]::WriteAllText(${quoted(file)}, $t.Text) }); $f.Controls.Add($t)
$a = New-Object Windows.Forms.Button; $a.Text = 'Update now'; $a.Left = 20; $a.Top = 110; $a.Width = 120; $a.Add_Click({ [IO.File]::WriteAllText(${quoted(file)}, 'UPDATED') }); $f.Controls.Add($a)
$b = New-Object Windows.Forms.Button; $b.Text = 'Later'; $b.Left = 160; $b.Top = 110; $b.Width = 120; $b.Add_Click({ $f.Close() }); $f.Controls.Add($b)`);
// It holds it with a window of its own, as real programs do. Without one, Windows lets others in as well.
const HOLDER = (flag, ms) => `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -Name C -Namespace Bob -MemberDefinition '[DllImport("user32.dll")] public static extern bool OpenClipboard(IntPtr h); [DllImport("user32.dll")] public static extern bool CloseClipboard();'
$f = New-Object Windows.Forms.Form; $h = $f.Handle
while (-not [Bob.C]::OpenClipboard($h)) { Start-Sleep -Milliseconds 20 }
[IO.File]::WriteAllText(${quoted(flag)}, 'held'); [Threading.Thread]::Sleep(${ms})
[void][Bob.C]::CloseClipboard(); [IO.File]::WriteAllText(${quoted(flag)}, 'free'); $f.Dispose()`;
/** Whether another program has the clipboard open, by asking Windows for it. */
let user32 = null;
const taken = () => {
  if (process.platform !== 'win32') return true;
  if (!user32) {
    const lib = require('koffi').load('user32.dll');
    user32 = { open: lib.func('bool __stdcall OpenClipboard(intptr_t h)'), close: lib.func('bool __stdcall CloseClipboard()') };
  }
  if (!user32.open(0)) return true;
  user32.close();
  return false;
};

const LOOKS = '<style>body{font:20px sans-serif;padding:30px}button,a{font:inherit;padding:12px 22px;display:inline-block;margin:10px 0}</style>';
const PAGES = {
  '/load1': `<title>Bob work load1</title>${LOOKS}<h1>One file</h1><a href="/file1" download>Get the file</a>`,
  '/load2': `<title>Bob work load2</title>${LOOKS}<h1>Another file</h1><a href="/file2" download>Get the file</a>`,
  '/dead': `<title>Bob work dead</title>${LOOKS}<h1>A form</h1><input aria-label="Name"><br><button>Save my form</button>`,
  '/red': `<title>Bob work red</title>${LOOKS}<h1>Another form</h1><input aria-label="Mail"><br><button onclick="wrong.textContent='Enter a valid email address'">Continue</button><p id="wrong" style="color:#c00"></p>`,
};

module.exports = async ({ app, clip, socket, agent, talk, wake, input, eyes, settings, windows, uia, browsers, apps }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const procs = [];
  const tidy = () => {
    for (const p of procs) try { execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
    for (const exe of ['notepad.exe', 'chrome.exe', 'msedge.exe']) try { execFileSync('taskkill', ['/F', '/IM', exe], { stdio: 'ignore' }); } catch {} // a machine for tests only
  };
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    tidy();
    app.exit(1);
  }, 172000);
  const script = [], captions = [], questions = [], answers = [], told = [];
  let turns = 0;
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  socket.create = async (_body, { onDelta, signal }) => {
    turns++;
    told.push(agent.lastReport || '');
    const next = script.length ? script.shift() : 'done ok';
    const text = typeof next === 'function' ? await next() : next; // something happens while he thinks
    for (const part of `${text}\n`.match(/[^]{1,9}/g)) {
      if (signal.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      onDelta('tool', part);
      await sleep(2);
    }
    onDelta('written', '');
    return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  };
  talk.on('caption', (c) => ['done', 'error'].includes(c.kind) && captions.push(c.text));
  talk.on('approval', (a) => {
    if (!a) return;
    questions.push(a.question);
    const yes = answers.length ? answers.shift() : false;
    setTimeout(() => agent.answer(yes), 100);
  });
  const until = async (what, ms = 6000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(25)) {
      const got = await what();
      if (got) return got;
    }
    return null;
  };
  const find = (re) => input.listWindows().find((w) => re.test(w.title));
  const same = (a, b) => String(a) === String(b);
  const run = async (...replies) => {
    script.splice(0, script.length, ...replies);
    for (const list of [captions, questions, told]) list.length = 0;
    turns = 0;
    const t = Date.now();
    talk.submit('scripted test request');
    await sleep(40);
    if (!(await until(() => !agent.running, 45000))) talk.stopEverything();
    return { turns, ms: Date.now() - t, said: captions.at(-1) || '', report: [...told, agent.lastReport || ''].join(' | ') };
  };
  const brief = (r) => JSON.stringify({ turns: r.turns, ms: r.ms, captions, questions, told: r.report.slice(0, 330) });
  const powershell = (code) => {
    const p = spawn('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(code, 'utf16le').toString('base64')], { stdio: 'ignore', windowsHide: true });
    procs.push(p);
    return p;
  };
  const photo = async (name) => fs.writeFileSync(path.join(OUT, `work-${name}.png`), await eyes.full().catch(() => Buffer.alloc(0)));
  const toFront = async (w) => {
    input.focusWindow(w.id);
    return until(() => same(input.foreground(), w.id), 2500);
  };
  const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '').replace(/^\ufeff/, '');
  const dir = path.join(app.getPath('temp'), `Bob work ${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  const at = (name) => path.join(dir, name);
  const typed = (file) => file.replace(/\\/g, '\\\\'); // as the model has to write it
  /** Notepad with a file of its own. */
  const notepad = async (name, text = '') => {
    fs.writeFileSync(at(name), text);
    spawn('notepad.exe', [at(name)], { detached: true, stdio: 'ignore' }).unref();
    const w = await until(() => find(new RegExp(`^\\*?${name.replace(/\.txt$/, '')}`, 'i')), 15000);
    if (!w) throw new Error('Notepad did not open');
    await toFront(w);
    await sleep(300);
    return { ...w, text: async () => (await toFront(w), await input.combo(['ctrl', 's']), await sleep(500), read(at(name))) };
  };
  /** One of the situations. What goes wrong in it does not keep the others from being tried. */
  const part = async (name, fn) => {
    const t = Date.now();
    try {
      await fn();
    } catch (e) {
      check(`${name}: no exceptions`, false, e.stack);
      await photo(name.replace(/\W+/g, '-'));
    }
    if (agent.running) talk.stopEverything();
    script.length = answers.length = 0;
    note(`${name} took ${((Date.now() - t) / 1000).toFixed(1)} s`);
  };
  let server = null, browser = null;

  try {
    settings.set({ onboarded: true, check: 'off', learning: false, approval: 'risky' });
    await sleep(1500);
    windows().home?.close();
    await wake({ keyboard: true });
    await sleep(300);

    await part('a window that comes up', async () => {
      powershell(UPDATER(at('landed.txt')));
      const pad = await notepad('Tide.txt'), box = await until(() => find(/^Update available$/), 25000);
      if (!check('the updater is there', box)) return;
      // It calls itself to the front once it is shown, which may be after it was found.
      await until(() => same(input.foreground(), box.id), 3000);
      await toFront(pad);
      await sleep(300);
      if (!check('Notepad is in front when he begins', same(input.foreground(), pad.id), input.foregroundTitle())) return;
      const r = await run(async () => (note(`the updater came to the front: ${!!(await toFront(box))}`), 'type the tide comes in at six\ndone It is written.'));
      check('nothing is typed into a window that came up while he was thinking', read(at('landed.txt')) === '', read(at('landed.txt')) || brief(r));
      check('it is waved off with “Later”', await until(() => !find(/^Update available$/), 1500), brief(r));
      const text = await pad.text();
      check('and the text is in Notepad, once', text.trim() === 'the tide comes in at six', `“${text}” ${brief(r)}`);
      note(`that took ${r.turns} turn${r.turns === 1 ? '' : 's'}`);
      const other = find(/^Update available$/);
      if (other) input.closeWindow(other.id);
    });

    await part('a file that is there already', async () => {
      fs.writeFileSync(at('Kept.txt'), 'the old text');
      const pad = await notepad('Draft.txt', 'the new text');
      const save = `key ctrl+shift+s\nexpect Save As\nkey ctrl+a\ntype ${typed(at('Kept.txt'))}\nkey enter`;
      answers.push(false);
      const r = await run(`${save}\ndone It is saved.`, 'expect Confirm Save As\npress Yes\ndone It is replaced.', 'done I left the old one.');
      await photo('confirm');
      check('with a question still open he does not say that it is saved', !captions.includes('It is saved.') && /still open/.test(r.report), brief(r));
      check('he asks before a file is replaced', questions.some((q) => /replace/i.test(q)), brief(r));
      check('a no leaves the file as it was', read(at('Kept.txt')) === 'the old text' && !captions.includes('It is replaced.'), read(at('Kept.txt')));
      for (let i = 0; i < 4 && !same(input.foreground(), pad.id); i++) await input.combo(['esc']), await sleep(350);
      await toFront(pad);
      answers.push(true);
      const y = await run(`${save}\nexpect Confirm Save As\npress Yes\nexpect Kept\ndone It is replaced.`);
      check('a yes replaces it', await until(() => read(at('Kept.txt')) === 'the new text', 2500), `“${read(at('Kept.txt'))}” ${brief(y)}`);
      check('and he asked for that as well, once', questions.length === 1 && /replace/i.test(questions[0]), JSON.stringify(questions));
    });

    await part('a greyed-out button', async () => {
      await notepad('Search.txt', 'some words to look through');
      const r = await run('key ctrl+f\nexpect Find what\nkey ctrl+a delete\npress Find Next\ndone Found it.', 'done There is nothing to look for yet.');
      await photo('greyed');
      check('a greyed-out button of Notepad is named as that', /greyed out/.test(r.report) && !captions.includes('Found it.'), brief(r));
      const w = find(/^Find$/);
      if (w) input.closeWindow(w.id);
    });

    await part('a clipboard that is taken', async () => {
      const pad = await notepad('Paste.txt');
      await clipboard.writeText('OLD what the user had copied');
      powershell(HOLDER(at('held.txt'), 9000));
      if (!check('another program holds the clipboard', await until(() => read(at('held.txt')) === 'held', 20000))) return;
      if (!check('and Windows says so too, or this tells nothing about Bob', taken())) return;
      const r = await run('paste NEW line\ndone It is pasted.', async () => {
        check('and still does after the first try', read(at('held.txt')) === 'held' && taken());
        await until(() => read(at('held.txt')) === 'free', 12000);
        console.log(`note  once it is free: “${await clipboard.readText().catch((e) => e.message)}”, ${JSON.stringify(await clipboard.read().then((all) => all.map((i) => i.types), (e) => e.message))}, kept: ${JSON.stringify(Object.keys(clip.saved || {}))}`);
        return 'paste NEW line\ndone It is pasted.';
      });
      const text = await pad.text();
      check('what the user had copied is never pasted', !/OLD/.test(text), `“${text}”`);
      check('he says that the clipboard is taken, and pastes once it is free', text.trim() === 'NEW line' && /holding the clipboard/.test(r.report), `“${text}” ${brief(r)}`);
      console.log(`note  kept: ${JSON.stringify(Object.keys(clip.saved || {}))}, lost: ${clip.lost}, holds: “${await clipboard.readText().catch(() => '')}”`);
      await sleep(1500);
      const back = await clipboard.readText();
      check('the user has what they had copied', back === 'OLD what the user had copied', back);
    });

    // --- in the browser ---
    const files = ['one', 'two'].map((n) => `bob-work-${Date.now()}-${n}.txt`), sent = { from: 0, to: 0, times: 0 };
    server = http.createServer((q, res) => {
      if (!/^\/file/.test(q.url)) return void res.writeHead(PAGES[q.url] ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }).end(PAGES[q.url] || '');
      const piece = Buffer.alloc(300000, 'bob '), pieces = 9;
      sent.from = Date.now();
      sent.times++;
      res.writeHead(200, { 'content-type': 'text/plain', 'content-length': piece.length * pieces, 'content-disposition': `attachment; filename="${files[Number(q.url.slice(-1)) - 1]}"` });
      let n = 0;
      const timer = setInterval(() => {
        res.write(piece);
        if (++n < pieces) return;
        clearInterval(timer);
        res.end();
        sent.to = Date.now();
      }, 700);
      res.on('close', () => clearInterval(timer));
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const root = `http://127.0.0.1:${server.address().port}`;
    await browsers.load?.();
    browser = browsers.find('chrome') || browsers.find('edge');
    const page = async (which) => {
      spawn(browser.file, [`--user-data-dir=${at('profile')}`, '--no-first-run', '--no-default-browser-check', '--start-maximized', `${root}/${which}`], { detached: true, stdio: 'ignore' }).unref();
      const w = await until(() => find(new RegExp(`^Bob work ${which}`)), 25000);
      if (!w) throw new Error(`the page “${which}” did not open`);
      await toFront(w);
      await until(async () => (await uia.outline(w.id, { patience: 2000 }))?.items.some((r) => /^(?:Get the file|Save my form|Continue)$/.test(r.name)), 10000);
      await sleep(400);
      return w;
    };
    if (check('finds a browser', browser)) {
      await part('a download', async () => {
        const w = await page('load1'), there = path.join(app.getPath('downloads'), files[0]);
        const seen = [];
        let watching = true;
        const watch = (async () => {
          while (watching) {
            if (sent.from) seen.push([await uia.sees(w.id, [files[0]]).catch(() => false), await agent.counting().catch(() => '')]);
            await sleep(700);
          }
        })();
        const r = await run('press Get the file\nuntil Download complete\ndone It is there.', 'done It takes too long.');
        const end = Date.now();
        watching = false;
        await watch;
        await photo('download');
        check('he waits for a download, in one turn', r.turns === 1 && r.said === 'It is there.', brief(r));
        check('and says so when it is there, not before', sent.to > 0 && end >= sent.to - 50 && end - sent.to < 4000 && fs.existsSync(there) && fs.statSync(there).size === 2700000, `${sent.to ? end - sent.to : '-'} ms after the last byte, ${fs.existsSync(there) ? fs.statSync(there).size : 'no file'}`);
        note(`${/has arrived in Downloads/.test(r.report) ? 'the folder told it' : 'the window told it'}; Windows can see the download bubble: ${seen.some((s) => s[0])}, what it counts: ${[...new Set(seen.map((s) => s[1]).filter(Boolean))].slice(0, 4).join(' > ') || 'nothing'}`);
        check('the link is followed once', sent.times === 1, `${sent.times} times`);
        // By its name, which the bubble shows from the first moment. On a page of its own: Chrome asks before a second download from the same one.
        await page('load2');
        sent.from = sent.to = 0;
        const n = await run(`press Get the file\nuntil ${files[1]}\ndone It is there.`, 'done It takes too long.'), late = sent.to && Date.now() - sent.to;
        check('waiting for the name of the file is no quicker than the file', n.said === 'It is there.' && sent.to > 0 && late >= -50, `${late} ms after the last byte; ${brief(n)}`);
      });
      await part('a dead button', async () => {
        await page('dead');
        const was = await eyes.look(), shot = await eyes.grab(), off = (a) => (a && was ? a.reduce((k, v, i) => k + (Math.abs(v - was[i]) > 9), 0) : 'no picture');
        note(`with nothing done, the picture for the model is ${off(shot.look)} dots off the quick one, the one to compare with ${off(shot.plain)}`);
        const r = await run('press Save my form\ndone It is saved.', 'done It would not save.'), now = await eyes.look();
        check('a button that does nothing is not called a success', !captions.includes('It is saved.') && r.said === 'It would not save.', brief(r));
        if (was && now) note(`${was.reduce((k, v, i) => k + (Math.abs(v - now[i]) > 9), 0)} of ${was.length} dots differ after the press; five are taken for a change`);
      });
      await part('an error under the button', async () => {
        await page('red');
        const r = await run('press Continue\ndone That went through.', 'done It wants a proper address.');
        await photo('red');
        check('an error in red under the button is not called a success', !captions.includes('That went through.') && /Enter a valid email/.test(r.report), brief(r));
      });
    }

    await part('a slow program', async () => {
      const known = apps.find.bind(apps), launch = apps.launch.bind(apps);
      let started = 0, shown = 0;
      apps.find = (n, ...more) => (/^slowpoke$/i.test(n) ? { name: 'Slowpoke' } : known(n, ...more));
      apps.launch = async (a) => {
        if (a.name !== 'Slowpoke') return launch(a);
        started++;
        const t = Date.now();
        powershell(`Start-Sleep -Seconds 9\n${FORM('Slowpoke is ready', "$l = New-Object Windows.Forms.Label; $l.Text = 'Here at last'; $l.Left = 20; $l.Top = 20; $f.Controls.Add($l)")}`);
        until(() => find(/^Slowpoke/), 30000).then(async (w) => {
          if (!w) return;
          shown = Date.now() - t;
          // Windows lets a program that somebody opened come to the front; one that a test starts may have to be helped.
          if (!(await until(() => same(input.foreground(), w.id), 400))) note(`it had to be brought to the front: ${!!(await toFront(w))}`);
        });
      };
      try {
        const r = await run('open Slowpoke\nexpect Slowpoke is ready\ndone It is open.', 'done It does not start.');
        check('a program that takes nine seconds is waited for, in one turn', r.turns === 1 && r.said === 'It is open.' && started === 1, `its window came after ${shown} ms; ${brief(r)}`);
      } finally {
        Object.assign(apps, { find: known, launch });
      }
    });

    await part('a stop while he types', async () => {
      const pad = await notepad('Long.txt'), { raw } = input, chunk = raw.typeChunk, times = [];
      raw.typeChunk = (s) => (times.push(Date.now()), chunk(s));
      try {
        const going = run(`type ${'all work and no play '.repeat(700)}\ndone It is written.`);
        await until(() => times.length > 25, 8000);
        const t = Date.now(), before = times.length;
        talk.stopEverything();
        await going;
        await sleep(900);
        const text = await pad.text();
        check('a stop ends the typing at once', before > 25 && times.at(-1) - t < 100 && text.length < 14000, `the last keys came ${times.at(-1) - t} ms after the stop, ${times.length - before} time(s) after it; ${text.length} letters are there`);
        check('and he does not say that it is done', !captions.includes('It is written.'), JSON.stringify(captions));
        check('no key is left down', input.held.size === 0, [...input.held].join());
      } finally {
        raw.typeChunk = chunk;
      }
    });
  } catch (e) {
    check('no exceptions', false, e.stack);
    await photo('failed');
  }
  server?.close();
  tidy();
  clearTimeout(watchdog);
  const failed = results.filter((r) => !r).length;
  console.log(failed ? `${failed} of ${results.length} failed` : `All ${results.length} passed`);
  app.exit(failed ? 1 : 0);
};
