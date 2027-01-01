'use strict';
// Undo and file work on a real Windows: its Recycle Bin, a file that a program holds, capitals,
// File Explorer and Notepad. The model is scripted. Works in a folder of its own in Documents.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};

module.exports = async ({ app, socket, agent, talk, wake, parts, home, windows, input }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 235000);
  const script = [], captions = [], questions = [];
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  socket.create = async (body, { onDelta, aside }) => {
    // Since Bob 10 a short wish may first be put to the small model in plain words (talk/plainly.js). That is no job: it takes
    // none of the lines below.
    if (aside) return onDelta('text', 'NO'), { id: `r${Math.random()}`, usage: { input_tokens: 100, output_tokens: 1 }, output: [] };
    onDelta('tool', script.shift() || 'done ok\n');
    return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  };
  talk.on('caption', (c) => ['done', 'ask'].includes(c.kind) && captions.push(c.text));
  talk.on('approval', (a) => {
    if (!a) return;
    questions.push(a.question);
    setTimeout(() => agent.answer(true), 100);
  });
  const { inside } = parts.undo;
  const started = []; // programs of this test
  const dir = path.join(app.getPath('documents'), `Bob undo ${Date.now().toString(36)}`), at = (n) => path.join(dir, n);
  const ls = () => fs.readdirSync(dir).sort().join(', ');
  const until = async (what, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await what()) return true;
    return false;
  };
  const say = async (text, ...lines) => {
    if (lines.length) script.push(`${lines.join('\n')}\ndone Done.\n`);
    const p = talk.submit(text);
    await sleep(100);
    await until(() => !agent.running, 30000);
    await p;
    await inside.settled();
    await sleep(100);
    return captions.at(-1);
  };
  const undo = async () => {
    const t = Date.now(), said = await say('undo everything you just did');
    return `${said} ${Date.now() - t} ms`;
  };
  try {
    fs.mkdirSync(dir);
    wake({ quiet: true });
    await sleep(1500);

    for (let i = 1; i <= 20; i++) fs.writeFileSync(at(`IMG_${i}.jpg`), `${i}`);
    const before = ls();
    let t = Date.now();
    // More than ten changes are shown first, and nothing has happened until they are approved.
    const shown = [];
    const review = setInterval(async () => {
      const { current } = (await home.ask('review', 'view')) || {};
      if (!current || shown.some((x) => x.id === current.id)) return;
      shown.push({ id: current.id, rows: current.items.length, files: ls() });
      await home.ask('review', 'decide', { id: current.id, selected: current.items.map((_, i) => i) });
    }, 50);
    started.push({ kill: () => clearInterval(review) });
    await say('Rename these photos', `disk rename ${dir}\\*.jpg => Beach {nn}`);
    check('twenty names are shown before any of them changes', shown.length === 1 && shown[0].rows === 20 && shown[0].files === before, JSON.stringify(shown).slice(0, 200));
    check('twenty renames in one line', ls().startsWith('Beach 01.jpg, Beach 02.jpg'), `${Date.now() - t} ms`);
    let said = await undo();
    check('...and one undo gives the old names back', ls() === before, said);

    await say('Change the capitals', `disk rename ${at('IMG_1.jpg')} => img_1`);
    check('only the capitals of a name change', ls().includes('img_1.jpg'), ls().slice(0, 60));
    await undo();
    check('...and back', ls().includes('IMG_1.jpg') && !ls().includes('img_1.jpg'));

    await say('Throw two away', `disk bin ${at('IMG_1.jpg')} | ${at('IMG_2.jpg')}`);
    check('two files are in the Recycle Bin, after a question', !fs.existsSync(at('IMG_1.jpg')) && /Recycle Bin/.test(questions.at(-1)), questions.at(-1));
    said = await undo();
    check('...and come back out of it', fs.existsSync(at('IMG_1.jpg')) && fs.readFileSync(at('IMG_2.jpg'), 'utf8') === '2', said);
    fs.mkdirSync(at('Stuff'));
    fs.writeFileSync(at('Stuff\\a.txt'), 'a');
    await say('Throw the folder away', `disk bin ${at('Stuff')}`);
    await undo();
    check('a whole folder comes back as well', fs.existsSync(at('Stuff\\a.txt')));

    // A program holds one of them.
    fs.writeFileSync(at('Held.txt'), 'held');
    const holder = spawn('powershell.exe', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${at('Held.txt')}','Open','ReadWrite','None'); Write-Output ready; Start-Sleep 60`], { windowsHide: true });
    started.push(holder);
    await new Promise((r) => holder.stdout.once('data', r));
    script.push(`disk rename ${at('Held.txt')} => Free\n`, 'done It is held.\n');
    await say('Rename the held one');
    check('a file that a program holds is named, and stays', fs.existsSync(at('Held.txt')) && !fs.existsSync(at('Free.txt')));
    // The same when he has made it himself and they want it gone.
    const { throwAway } = parts.saved.inside, stuck = await throwAway({ file: at('Held.txt'), sure: true });
    check('...and he says so when it is to be deleted, and it stays', /still has it open/.test(stuck.answer) && fs.existsSync(at('Held.txt')), stuck.answer);
    holder.kill();
    await sleep(500);
    const went = await throwAway({ file: at('Held.txt'), sure: true });
    check('...and once it is closed it goes to the Recycle Bin', /Recycle Bin/.test(went.answer) && !fs.existsSync(at('Held.txt')), went.answer);
    await say('remember that my dentist is Omar Reyes');
    const knew = parts.memory.memory.items.some((f) => /Omar/.test(f.text));
    await say('delete what you just saved');
    check('a fact that he has just kept goes at the first word', knew && !parts.memory.memory.items.some((f) => /Omar/.test(f.text)), captions.at(-1));

    await say('Zip them', `disk zip ${dir}\\*.jpg => ${at('Photos.zip')}`);
    check('so are the twenty that go into one zip', shown.length === 2 && !shown[1].files.includes('Photos.zip'), `${shown.length}; ${captions.at(-1)}; the zip is there: ${fs.existsSync(at('Photos.zip'))}`);
    const opens = spawn('powershell.exe', ['-NoProfile', '-Command', `Add-Type -A System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::OpenRead('${at('Photos.zip')}').Entries.Count`], { windowsHide: true });
    started.push(opens);
    // It may say nothing at all: without a zip this must not wait for ever, and what Windows said has to be read.
    const count = await new Promise((r) => { let out = ''; for (const s of [opens.stdout, opens.stderr]) s.on('data', (d) => (out += d)); opens.once('error', (e) => r(e.message)); opens.once('close', () => r(out.trim().slice(0, 300))); });
    check('Windows can read the zip', count === '20', count);

    // By hand in File Explorer.
    started.push(spawn('explorer.exe', [at('Stuff')]));
    const seen = await until(async () => (await inside.watch.folderIn(input.listWindows().find((w) => w.exe === 'explorer' && /^Stuff/.test(w.title)))) === at('Stuff'));
    check('he knows which folder File Explorer shows', seen, JSON.stringify(input.listWindows().find((w) => w.exe === 'explorer')));
    if (seen) {
      await agent.bring(input.listWindows().find((w) => w.exe === 'explorer' && /^Stuff/.test(w.title)).id);
      await sleep(800);
      await say('Make a folder here', 'key ctrl+shift+n', 'type Taxes', 'key enter', 'wait 700');
      check('a folder that he made with the keyboard is noticed', fs.existsSync(at('Stuff\\Taxes')) && inside.journal.jobs[0].steps.some((s) => s.op === 'folder'), JSON.stringify(inside.journal.jobs[0].steps).slice(0, 300));
      said = await undo();
      check('...and goes again', !fs.existsSync(at('Stuff\\Taxes')), said);
    }

    // Letters and a document.
    fs.writeFileSync(at('Letter.txt'), 'Dear Sam');
    started.push(spawn('notepad.exe', [at('Letter.txt')]));
    const pad = () => input.listWindows().find((w) => w.exe === 'notepad' && /Letter/.test(w.title));
    if (await until(pad, 15000)) {
      await agent.bring(pad().id);
      await sleep(1000);
      const slow = Date.now(), first = await inside.watch.uia.text(pad().id); // a slow machine needs its time for the first look
      console.log(`note  the first look at its text took ${Date.now() - slow} ms: ${JSON.stringify(first)}`);
      await say('Say hello in the letter', 'key ctrl+end', 'wait 1000', 'type , hello there');
      check('he can see what he typed', inside.journal.jobs[0].steps.some((s) => s.op === 'typed' && s.after), JSON.stringify(inside.journal.jobs[0].steps).slice(0, 300));
      const words = await inside.watch.uia.text(pad().id);
      said = await undo();
      const after = await inside.watch.uia.text(pad().id);
      check('...and it goes with ctrl+z, no further than that', /hello there/.test(words) && /Dear Sam/.test(after) && !/hello/.test(after), said);
      await say('Say goodbye in the letter and save it', 'key ctrl+end', 'type , goodbye', 'key ctrl+s', 'wait 500');
      const saved = fs.readFileSync(at('Letter.txt'), 'utf8');
      said = await undo();
      check('a document that he saved is as it was', /goodbye/.test(saved) && fs.readFileSync(at('Letter.txt'), 'utf8') === 'Dear Sam', said);
    } else check('Notepad opened', false);

    home.open('history');
    await sleep(2500);
    fs.writeFileSync(path.join(OUT, 'history.png'), (await windows().home.webContents.capturePage()).toPNG());
  } catch (e) {
    check('no unexpected errors', false, e.stack);
  }
  started.forEach((p) => p.kill());
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
