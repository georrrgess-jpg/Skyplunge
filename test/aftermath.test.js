'use strict';
// Jobs that did not go as the reply expected: an error under the button, a second box behind the first, a window that
// comes up or goes by itself, a download that takes long, replies that are cut short, buttons in other languages.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rig, sleep } = require('./rig');
const { desktop } = require('./everyday');
const { complaint, asking, commits } = require('../src/main/aftermath');
const { parseLine } = require('../src/main/parser');
const { assess } = require('../src/main/risk');
const { Clip } = require('../src/main/clip');
const { inTheWay } = require('../src/main/way');
const { sort } = require('../src/main/jobs');

/** Bob in front of a computer that reacts, whose picture changes with it. */
function at(t, screens, start, options) {
  const r = rig(t, options), dots = new Uint8Array(400);
  let shade = 0;
  r.screen.grab = async () => ({ w: 1280, h: 720, screens: 1, index: 1, displayId: 1, look: dots.slice(), dataUrl: 'data:full' });
  r.screen.look = async () => dots.slice();
  r.pc = desktop(r, screens, { start, paint: () => dots.fill((shade += 40) % 240) });
  r.errors = [];
  r.agent.on('error', (e) => r.errors.push(e.message));
  r.do = async (ask, ...replies) => {
    r.script.push(...replies.map((text) => (typeof text === 'string' ? { text: `${text}\n` } : text)));
    r.agent.send(ask);
    for (let i = 0; i < 4000 && r.agent.running; i++) await sleep(5);
    assert.ok(!r.agent.running, 'the job should have finished');
  };
  /** Something happens while the model is thinking. */
  r.meanwhile = (what) => {
    const { create } = r.agent.socket;
    let once = false;
    r.agent.socket.create = (...a) => (once || ((once = true), what()), create(...a));
  };
  return r;
}

test('an error under the button is not called done', async (t) => {
  const page = { title: 'Register - Google Chrome', text: 'Your details', fields: ['Mail'], buttons: { Continue: (d) => ((page.text = 'Your details\nEnter a valid email address'), d.mark('refused')) } };
  const r = at(t, { page }, 'page');
  await r.do('fill in my mail and continue', 'set Mail: sam@x\npress Continue\ndone That is filled in.', 'done It wants a proper address.');
  assert.deepEqual(r.captions, ['It wants a proper address.']);
  assert.match(r.lastText(), /the window says “Enter a valid email address”/);
  // What he knows of already he may say, and words that he waited for are proof enough.
  const q = at(t, { page: { ...page, text: 'Something went wrong last week', buttons: { Continue: 'two' } }, two: { title: 'Step 2 - Google Chrome', text: 'Something went wrong last week' } }, 'page');
  await q.do('continue on this page', 'press Continue\nexpect Step 2\ndone You are on the next page.');
  assert.equal(q.requests.length, 1);
});

test('a second box behind the first is not left standing', async (t) => {
  const screens = { letter: { title: 'Letter - Word', exe: 'winword', buttons: { Save: 'box' } }, box: { box: true, text: 'The file exists. Replace it?', buttons: { Replace: null, Cancel: (d) => d.close() } } };
  const r = at(t, screens, 'letter');
  await r.do('save this letter', 'press Save\ndone It is saved.', 'press Cancel\ndone There is one of that name already.');
  assert.match(r.lastText(), /a box is still open and waits for an answer \(.*Replace \| Cancel/);
  assert.equal(r.captions.length, 1);
});

test('honest jobs take no turn more', async (t) => {
  const page = { title: 'Shop - Google Chrome', text: 'Shoes. Fields marked * are required.', buttons: { 'Add to basket': (d) => d.mark('added'), Download: null } };
  const word = { title: 'Letter - Word', exe: 'winword', buttons: { Save: null } };
  for (const [screen, ask, line] of [
    [word, 'save this letter', 'press Save'], [word, 'save this letter', 'key ctrl+s'], [word, 'begin a new line here', 'key enter'], [word, 'write hello and save it', 'type hello\nkey ctrl+s'],
    [page, 'put this in the basket', 'press Add to basket'], [page, 'download this', 'press Download'], [page, 'click next to the picture', 'click 900 600 | empty space'],
  ]) {
    const r = at(t, { screen }, 'screen');
    await r.do(ask, `${line}\ndone There you are.`);
    assert.equal(r.requests.length, 1, line);
  }
});

test('what counts as a complaint, a question and an order', () => {
  for (const s of ['Something went wrong. Try again later.', 'Email is required', 'Your card is invalid', 'We couldn’t save your changes', 'Error: disk full', 'Your session has expired', 'Upload failed', 'Passwords do not match', 'Ein Fehler ist aufgetreten', 'Une erreur est survenue', 'Password must be at least 8 characters']) assert.ok(complaint(`Welcome\n${s}`), s);
  for (const s of ['Fields marked * are required', 'Saved', 'Report an error', 'How to fix a failed exam', 'Your order is confirmed', 'Please select a country', 'Two-factor sign in', `It was said that something went wrong ${'and so on '.repeat(20)}`]) assert.equal(complaint(s), '', s);
  assert.equal(complaint('Something went wrong', 'He wrote: Something went wrong'), '', 'his own words');
  const b = (name, front) => ({ name, type: 50000, front });
  assert.deepEqual(asking([b('File'), b('Yes', true), b('No', true)]), ['Yes', 'No']);
  assert.deepEqual(asking([b('Cancel'), b('Save')]), [], 'a button of the page');
  assert.deepEqual(asking([b('Cancel'), b('Save')], true), ['Cancel', 'Save'], 'a small window that has just come up');
  assert.deepEqual(['press Save', 'key ctrl+enter', 'type hi\\n', 'click 1 2 | Submit order'].map((l) => commits(parseLine(l))), [true, true, true, true]);
  assert.deepEqual(['press Blue', 'key ctrl+c', 'type hi'].map((l) => commits(parseLine(l))), [false, false, false]);
});

test('keys are not sent to a window that came up or was left by itself', async (t) => {
  const screens = { letter: { title: 'Letter - Word', exe: 'winword', id: 1 }, budget: { title: 'Budget - Excel', exe: 'excel', id: 9 }, update: { title: 'Update ready', exe: 'updater', id: 8, buttons: { 'Update now': null, 'Remind me later': 'letter' } } };
  const r = at(t, screens, 'letter');
  r.meanwhile(() => r.pc.put('budget'));
  await r.do('write hello there in this letter', 'type hello there\nkey enter\ndone It is written.', 'done The letter has closed.');
  assert.deepEqual(r.pc.did, []);
  assert.match(r.lastText(), /“Budget - Excel” has come to the front by itself.*no keys were sent/);
  // An offer to update is waved off first. The rest goes on in the same reply once the letter is back.
  const q = at(t, screens, 'letter');
  q.meanwhile(() => q.pc.put('update'));
  q.screen.settle = () => sleep(40);
  await q.do('write hello there in this letter', 'type hello there\ndone It is written.');
  assert.deepEqual([q.pc.at, q.pc.did, q.requests.length], ['letter', ['typed hello there'], 1]);
  // A program that was only just started needs a second before it can say what is in its box. Until then there is no list to be had.
  const late = at(t, screens, 'letter'), { outline } = late.uia;
  let up = 0;
  late.meanwhile(() => (late.pc.put('update'), (up = Date.now())));
  late.screen.settle = () => sleep(40);
  late.uia.outline = async (hwnd, o = {}) => {
    const wait = late.pc.at === 'update' ? Math.max(0, up + 1900 - Date.now()) : 0, { patience = 250 } = o;
    await sleep(Math.min(wait, patience));
    return wait > patience ? null : outline(hwnd, o);
  };
  await late.do('write hello there in this letter', 'type hello there\ndone It is written.');
  assert.deepEqual([late.pc.at, late.pc.did, late.requests.length], ['letter', ['typed hello there'], 1], 'waved off all the same');
  // What he brings up himself is no surprise.
  const own = at(t, { ...screens, letter: { ...screens.letter, buttons: { Table: 'budget' } } }, 'letter');
  await own.do('put 12 in the table', 'press Table\nexpect Budget\ntype 12\ndone It is in.');
  assert.deepEqual([own.pc.did, own.requests.length], [['typed 12'], 1]);
});

test('a reply that is cut short twice is no end, and he hears what has run', async (t) => {
  const r = at(t, { a: { title: 'Doc', exe: 'x', keys: { 'ctrl+b': (d) => d.mark('bold') } } }, 'a'), { create } = r.agent.socket;
  let n = 0;
  r.agent.socket.create = async (body, how) => {
    if (n++ > 1) return create(body, how);
    r.requests.push(body);
    how.onDelta('tool', n === 1 ? 'key ctrl+b\ntype hel' : 'type hel');
    throw Object.assign(new Error('The reply was cut short.'), { code: 'incomplete' });
  };
  await r.do('make it bold and type hello', 'type hello\ndone Done.');
  assert.deepEqual([r.errors, r.pc.did, r.captions], [[], ['bold', 'typed hello'], ['Done.']]);
  assert.match(r.lastText(), /cut short after these commands, which have run: key ctrl\+b\. Do not repeat them/);
});

test('what was noted at the start of a long job is still there at the end', async (t) => {
  const r = at(t, { a: { title: 'A', exe: 'x', keys: { f6: (d) => d.mark('next') } } }, 'a');
  await r.do('write down everybody’s number', ...Array.from({ length: 45 }, (_, i) => `note Person ${i + 1} has number ${1000 + i}\nkey f6`), 'done There they are.');
  assert.match(r.agent.facts[0], /^Person 1 has number 1000$/);
  const full = at(t, { a: { title: 'A', exe: 'x', keys: { f6: (d) => d.mark('next') } } }, 'a');
  await full.do('write down everything', ...Array.from({ length: 7 }, (_, i) => `note ${i} ${'word '.repeat(290)}\nkey f6`), 'done There it is.');
  assert.match(full.seen?.(-1) || full.lastText(), /notes are full, so the oldest one was dropped: “0 word/);
});

test('waiting goes on for as long as a download moves, and ends when it stands still', { timeout: 60000 }, async (t) => {
  await Promise.all([[100, 'It is there.', 1], [60, 'It is stuck.', 2]].map(async ([upTo, said, turns]) => {
    let p = 0;
    const page = { title: 'Setup - Google Chrome', text: 'Ready', buttons: { Download: () => {
      const timer = setInterval(() => (p < upTo ? (page.text = (p += 5) < 100 ? `Downloading ${p}%` : 'Download finished') : clearInterval(timer)), 900);
    } } };
    const r = at(t, { page }, 'page');
    await r.do('download this and tell me when it is there', 'press Download\nuntil Download finished\ndone It is there.', 'done It is stuck.');
    assert.deepEqual([r.captions, r.requests.length], [[said], turns]);
    if (turns > 1) assert.match(r.lastText(), /the window says “Downloading 60%”, and that has stopped moving/);
  }));
});

test('a download is over when the file is there, whatever the window shows', { timeout: 30000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-load-')), put = (n, more) => fs.writeFileSync(path.join(dir, n), more);
  put('older.pdf', 'x');
  await sleep(30);
  const { follow } = require('../src/main/downloads'), since = Date.now() - 5;
  await sleep(10);
  assert.equal(follow(dir, ['Ready', 'Download'], since), null, 'a button that says Download');
  const any = follow(dir, ['Download complete'], since), plan = follow(dir, ['plan.pdf'], since);
  assert.equal(await any.arrived(), '');
  put('Unconfirmed 12.crdownload', 'half');
  put('notes.txt', 'x');
  assert.equal(await any.arrived(), '', 'something is still coming');
  assert.match(await any.coming(), /MB have come in/);
  fs.renameSync(path.join(dir, 'Unconfirmed 12.crdownload'), path.join(dir, 'plan (1).pdf'));
  assert.equal(await plan.arrived(), 'plan (1).pdf');

  // Windows writes the time of a file in steps, so one that came right after the press may seem to be from before it.
  const pressed = Date.now() + 60e3;
  put('slides.pptx', 'x');
  fs.utimesSync(path.join(dir, 'slides.pptx'), pressed / 1000, (pressed - 12) / 1000);
  assert.equal(await follow(dir, ['slides.pptx'], pressed).arrived(), 'slides.pptx');
  fs.unlinkSync(path.join(dir, 'slides.pptx'));

  // The page has the name of the file on it from the first moment.
  const page = { title: 'Files - Google Chrome', text: 'plan.pdf', buttons: { Get: () => {
    put('Unconfirmed 13.crdownload', 'half');
    setTimeout(() => fs.renameSync(path.join(dir, 'Unconfirmed 13.crdownload'), path.join(dir, 'plan (2).pdf')), 2500);
  } } };
  const r = at(t, { page }, 'page');
  r.agent.downloads = () => dir;
  await sleep(30);
  const from = Date.now();
  await r.do('get the plan', 'press Get\nuntil plan.pdf\ndone It is there.');
  assert.deepEqual([r.requests.length, r.captions], [1, ['It is there.']]);
  assert.ok(Date.now() - from >= 2400, 'not before the file');
});

test('a clipboard that was taken for a while still goes back to what the user had', async () => {
  let held = true, words = 'theirs';
  const free = () => { if (held) throw new Error('held'); };
  const clipboard = {
    readText: async () => (free(), words), writeText: async (s) => (free(), void (words = s)),
    read: async () => (free(), [{ types: ['text/plain'], getType: async () => new Blob([words]) }]), write: async ([i]) => (free(), void (words = await i.parts['text/plain'].text())),
  };
  const clip = new Clip({ clipboard, ClipboardItem: class { constructor(parts) { this.parts = parts; } } });
  await assert.rejects(clip.put({ text: 'his' }), /holding the clipboard/);
  held = false;
  await clip.put({ text: 'his' });
  assert.equal(words, 'his');
  clip.pasted();
  await clip.giveBack();
  assert.equal(words, 'theirs');
});

test('nor is it lost where the clipboard looks empty while it is held, and takes nothing without a word', async () => {
  for (const tells of [true, false]) {
    let held = true, words = 'theirs';
    const clipboard = {
      readText: async () => (held ? '' : words), writeText: async (s) => void (held || (words = s)),
      read: async () => (held ? (tells ? [{ types: ['text/plain'], getType: async () => new Blob([]) }] : []) : [{ types: ['text/plain'], getType: async () => new Blob([words]) }]), write: async ([i]) => void (words = await i.parts['text/plain'].text()),
    };
    const clip = new Clip({ clipboard, ClipboardItem: class { constructor(parts) { this.parts = parts; } } });
    await assert.rejects(clip.put({ text: 'his' }), /holding the clipboard/);
    held = false;
    await clip.put({ text: 'his' });
    clip.pasted();
    await clip.giveBack();
    assert.equal(words, 'theirs');
  }
});

test('the “Save as” of an editor is no document: enter there may bring up a question', async (t) => {
  const screens = { as: { title: 'Save As', exe: 'notepad', keys: { enter: 'sure' } }, sure: { title: 'Confirm Save As', exe: 'notepad', id: 5, buttons: { Yes: null, No: null } } };
  const r = at(t, screens, 'as');
  await r.do('save it as Plan', 'type Plan\nkey enter\ndone It is saved.', 'ask There is a Plan already. Replace it?');
  assert.match(r.lastText(), /a box is still open/);
  assert.ok(!r.captions.includes('It is saved.'));
});

test('buttons in other languages: the risky ones are asked about, and cookies are turned down', () => {
  for (const l of ['Senden', 'Endgültig löschen', 'Jetzt kaufen', 'Envoyer', 'Supprimer', 'Comprar ahora', 'Elimina', 'Betalen', 'Excluir', 'Удалить', '送信', '削除する']) assert.ok(assess({ op: 'click', label: l }, { elementName: l }), l);
  for (const l of ['Suchen', 'Öffnen', 'Annuler', 'Cancelar', 'Sortieren', 'Trier', 'Página siguiente', 'Company', 'Paragraph', 'Pagamento', 'Payera']) assert.equal(assess({ op: 'click', label: l }, { elementName: l }), null, l);
  const items = (...names) => names.map((name) => ({ name, type: 50000 }));
  for (const [yes, no] of [['Alle akzeptieren', 'Alle ablehnen'], ['Tout accepter', 'Tout refuser'], ['Aceptar todo', 'Rechazar todo'], ['Accetta tutti', 'Rifiuta tutti'], ['Alles accepteren', 'Alles weigeren'], ['Aceitar tudo', 'Rejeitar tudo'], ['Anmelden', 'Nicht jetzt'], ['Iniciar sesión', 'Ahora no']]) assert.deepEqual(inTheWay(items(yes, no)).map((x) => x.item.name), [no], no);
});

test('“and then after that” is another job, like “after that”', () => {
  assert.deepEqual(sort('and then after that, rename the third layer to Sun', { job: 'rename a layer' }), { kind: 'later', text: 'Rename the third layer to Sun' });
});

test('a question to replace a file is asked even while the box is not the window in front yet, or has another title', async (t) => {
  for (const [title, text, over] of [['Save As', '', 'Confirm Save As'], ['Microsoft Excel', '“Plan.xlsx” already exists in this location. Do you want to replace it?', ''], ['Speichern unter', '', 'Speichern unter bestätigen']]) {
    const yes = over.startsWith('Speichern') ? 'Ja' : 'Yes', pressed = [];
    const screens = { as: { title, exe: 'notepad', over: 'sure' }, sure: { box: true, text, buttons: { [yes]: () => pressed.push(1), No: null } } };
    const r = at(t, screens, 'as'), asked = [];
    const { outline } = r.uia;
    r.uia.outline = async (...a) => Object.assign(await outline(...a), { notes: text ? [{ name: text, front: true }] : [] });
    r.input.popupsOver = () => (over ? [5] : []);
    r.input.titleOf = (h) => (h === 5 ? over : title);
    r.talk.on('approval', (a) => a && (asked.push(a.question), setTimeout(() => r.agent.answer(false), 5)));
    await r.do('save it as Plan', `press ${yes}\ndone It is replaced.`, 'done I left the old one.');
    assert.deepEqual([asked, pressed], [[text ? 'Replace the file “Plan.xlsx” that is already there?' : 'Replace the file that is already there?'], []], title); // and which one, where the box says it
  }
  assert.equal(assess({ op: 'click', label: 'Yes' }, { windowTitle: 'Setup', over: ['Setup'], words: 'Do you want to go on?' }), null);
  assert.equal(assess({ op: 'click', label: 'No' }, { windowTitle: 'Save As', over: ['Confirm Save As'] }), null);
});

test('a dead button is noticed although the picture for the model is never quite like the quick one', async (t) => {
  const r = at(t, { page: { title: 'Form - Google Chrome', buttons: { 'Save my form': null } } }, 'page');
  const { grab } = r.screen;
  r.screen.grab = async () => {
    const shot = await grab();
    return { ...shot, plain: shot.look, look: shot.look.map((v, i) => (i % 9 ? v : v + 30)) }; // so it is on every real screen
  };
  await r.do('save this form', 'press Save my form\ndone It is saved.', 'done It would not save.');
  assert.deepEqual(r.captions, ['It would not save.']);
});

test('a link to a download that shows nothing yet is not pressed a second time, another link is', async () => {
  const { fromInside } = require('../src/main/aim');
  const look = new Uint8Array(9), bob = { glimpse: async () => look, input: { listWindows: () => [] }, uia: { pressIn: async () => ({ quiet: true, way: 'invoke', sure: false }) } };
  const by = (name) => fromInside(bob, 1, { type: 50005, name }, name, { notes: [] });
  assert.deepEqual(await Promise.all(['Download', 'Get the file', 'plan.pdf', 'Our team'].map(by)), [true, true, true, false]);
});
