'use strict';
// A spreadsheet that is checked and repaired, and a document whose comments are worked through, on a real Windows desktop:
// from the page to the file on the disk, in the threads that do the work there. Where Excel or Word is installed, they open
// what came out; where not, that is said and nothing is claimed.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { document } = require('./comments-make');
const { read } = require('../src/main/comments/docx');
const { example } = require('../src/main/doctor/example');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};
const until = async (ok, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) { const got = await ok(); if (got) return got; }
  return null;
};
const has = (id) => process.platform === 'win32' && spawnSync('reg', ['query', `HKCR\\${id}\\CLSID`], { windowsHide: true }).status === 0;
const shell = (code, file) => { const got = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', code], { windowsHide: true, encoding: 'utf8', timeout: 60000, env: { ...process.env, BOB_FILE: file } }); return `${got.stdout || ''}${got.stderr || ''}`.trim(); };

module.exports = async ({ app, settings, socket, talk, wake, home, parts }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 170000);
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-doctor-'))), errors = [], sent = [], captions = [];
  for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (x) => errors.push(x?.stack || String(x)));
  socket.ready = async () => {};
  socket.create = async (body) => { if (!body.prompt_cache_options?.prewarm) sent.push(body); return { id: 'x', usage: { input_tokens: 1, output_tokens: 1 }, output: [] }; };
  socket.once = async (body) => { sent.push(body); throw Error('Nobody should be asked here.'); };
  for (const e of ['caption', 'local-caption']) talk.on(e, (c) => c.text && captions.push(c.text));
  const { dialog } = require('electron'), before = dialog.showSaveDialog;
  let target = '';
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: target });
  const page = (code) => home.window()?.webContents.executeJavaScript(code, true).catch((e) => `! ${e.message}`);
  const seen = (sel, text = '') => until(() => page(`[...document.querySelectorAll(${JSON.stringify(sel)})].some((x) => x.offsetParent && x.innerText.includes(${JSON.stringify(text)}))`), 15000);
  const press = async (text) => { check(`"${text}" is there`, await seen('button', text)); await page(`[...document.querySelectorAll('button')].filter((x) => x.offsetParent && !x.disabled && x.innerText.includes(${JSON.stringify(text)})).at(-1)?.click()`); };
  const picture = async (name) => fs.writeFileSync(path.join(OUT, name), (await home.window().webContents.capturePage()).toPNG());
  try {
    settings.set({ onboarded: true, learning: false, voice: 'off' });
    await wake({ keyboard: true });

    // The spreadsheet.
    const book = path.join(dir, 'Orders.xlsx'), data = Buffer.from(example().data);
    fs.writeFileSync(book, data);
    parts.doctor.give([book]);
    home.open('doctor');
    check('the findings are there', await seen('.dc-side .dk-item'));
    await sleep(500);
    await picture('doctor-findings.png');
    captions.length = 0;
    talk.submit('explain this sheet', { direct: 'typed' });
    check('what the sheet does, said by voice', await until(() => captions.some((c) => c.length > 40)), captions.at(-1));
    target = path.join(dir, 'Orders - checked.xlsx');
    await press('Repair step by step');
    for (let i = 0; i < 12 && await until(() => page(`!!document.querySelector('.dc-do .btn.main')`), 2500); i++) { await page(`document.querySelector('.dc-do .btn.main').click()`); await sleep(400); }
    await press('Save the copy');
    check('the repaired copy is on the disk', await until(() => fs.existsSync(target)), fs.existsSync(target) && fs.statSync(target).size);
    check('the workbook itself is as it was', fs.readFileSync(book).equals(data));
    await picture('doctor-saved.png');
    if (has('Excel.Application')) {
      const said = shell(`$x = New-Object -ComObject Excel.Application; try { $x.DisplayAlerts = $false; $b = $x.Workbooks.Open($env:BOB_FILE, 0, $true); $x.CalculateFull(); $bad = 0; foreach ($s in $b.Worksheets) { foreach ($c in $s.UsedRange.Cells) { if ($c.Text -like '#*!' -or $c.Text -eq '#NAME?') { $bad++ } } }; "opened $($b.Worksheets.Count) $bad"; $b.Close($false) } finally { $x.Quit() }`, target);
      check('Excel opens it, and nothing is broken in it', /^opened [1-9]\d* 0$/.test(said), said.slice(0, 300));
    } else console.log('----  Excel is not installed here, so it has not opened the copy');

    // The document.
    const file = path.join(dir, 'Notes.docx'), notes = document(4), was = read(notes.bytes);
    fs.writeFileSync(file, notes.bytes);
    parts.comments.give([file]);
    home.open('comments');
    check('the comments are there', await seen('.cm-item'));
    await sleep(500);
    await picture('comments-list.png');
    await press('Do all the small ones');
    await press('Yes, do');
    check('the small ones have a yes', await seen('.cm-item .cm-yes'));
    captions.length = 0;
    talk.submit('what is still open?', { direct: 'typed' });
    check('what is still open, said by voice', await until(() => captions.some((c) => /still open/.test(c))), captions.at(-1));
    target = path.join(dir, 'Notes - answered.docx');
    await press('Save the copy with');
    await press('Choose where');
    check('the copy is said to be saved', await seen('h2', 'Saved as Notes - answered.docx'));
    await picture('comments-saved.png');
    const doc = read(fs.readFileSync(target));
    check('some comments are resolved in it, and none is lost', doc.threads.length === was.threads.length && doc.threads.filter((x) => x.done).length > was.threads.filter((x) => x.done).length, `${doc.threads.filter((x) => x.done).length} of ${doc.threads.length}`);
    check('the document itself is as it was', fs.readFileSync(file).equals(notes.bytes));
    if (has('Word.Application')) {
      const said = shell(`$w = New-Object -ComObject Word.Application; try { $w.DisplayAlerts = 0; $d = $w.Documents.Open($env:BOB_FILE, $false, $true); "opened $($d.Comments.Count) $($d.Revisions.Count)"; $d.Close(0) } finally { $w.Quit() }`, target), n = doc.threads.reduce((k, x) => k + 1 + x.replies.length, 0);
      check('Word opens it, with every comment and the changes', new RegExp(`^opened ${n} [1-9]`).test(said), said.slice(0, 300));
    } else console.log('----  Word is not installed here, so it has not opened the copy');
    check('nothing went to the model', !sent.length, sent.length);
  } catch (e) {
    check('no trouble on the way', false, e.stack);
  }
  dialog.showSaveDialog = before;
  check('no errors', !errors.length, errors.join('\n').slice(0, 600));
  fs.rmSync(dir, { recursive: true, force: true });
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
