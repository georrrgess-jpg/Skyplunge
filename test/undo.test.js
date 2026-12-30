'use strict';
// "Undo everything you just did": the journal, what is understood, and what is taken back, with the real agent.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bob } = require('./undo-rig');
const { sleep } = require('./rig');
const { Journal } = require('../src/main/undo/journal');
const { understand } = require('../src/main/undo/phrases');

test('what is understood without the model, and that a plain undo stays ctrl+z', () => {
  const all = {
    undo: ['Undo everything you just did.', 'undo the last job', 'Bob, undo what you just did please', 'undo it all', 'undo everything', 'take back what you did', 'put everything back the way it was', 'reverse everything you did to my files', 'can you undo all your changes', 'undo that job', 'Okay, undo the last thing you did', 'undo your last action', 'Bob, take back your last step please', 'undo the last thing you did to my files'],
    back: ['put it back', 'Put them back where they were', 'put the files back', 'undo the move', 'Bob, undo the rename please', 'restore the file you deleted', 'bring back the file I deleted'],
    redo: ['redo the last job', 'undo the undo', 'redo everything you undid'],
    what: ['What did you just do?', 'what have you done', 'what did you change', 'what did you change in my files', 'What have you done with my documents?', 'what did you move in my downloads'],
    show: ['show me your history', 'open the undo history'],
  };
  for (const [what, said] of Object.entries(all)) for (const s of said) assert.equal(understand(s), what, s);
  for (const s of ['undo', 'undo the last thing', 'undo the last change', 'undo the last action', 'undo my last step', 'what did you change in the recipe', 'redo', 'redo that', 'undo changes', 'show my history', 'undo the last three changes', 'undo my last commit', 'undo everything after the second paragraph', 'put it back on the shelf in the drawing', 'what did you just do that for', 'undo the changes from yesterday', 'write undo everything you just did', 'what did you do before you were an assistant', 'undo the bold in the title']) assert.equal(understand(s), null, s);
  for (const s of ['undo that', 'Bob, undo it please', 'reverse this', 'take that back', 'Take it back, please']) assert.equal(understand(s), 'that', s); // counts only right after he moved files
});

test('twenty renames cost one reply, and "undo everything you just did" costs none', async (t) => {
  const b = await bob(t, Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`Pictures/IMG_${i}.jpg`, `${i}`])));
  b.script.push({ text: 'disk rename Pictures\\*.jpg => Beach {nn}\ndone Your photos are renamed.\n' });
  await b.tell('Rename my photos to Beach and a number');
  assert.deepEqual([b.requests.length, b.ls('Pictures')[19], b.questions.length], [1, 'Beach 20.jpg', 0]);
  assert.equal(await b.tell('Undo everything you just did'), 'Taken back: 20 files have their old names back.');
  assert.deepEqual([b.requests.length, b.ls('Pictures').includes('IMG_7.jpg'), b.ls('Pictures').length], [1, true, 20]);
  assert.match(await b.tell('undo everything you just did'), /is taken back already/);
  assert.match(await b.tell('redo the last job'), /^Done again: renamed 20 files in Pictures/);
  assert.equal(b.ls('Pictures')[0], 'Beach 01.jpg');
  assert.match(await b.tell('What did you just do?'), /^Just now, for “Rename my photos .*: Renamed 20 files in Pictures\. Say “undo everything you just did”/);
  assert.equal(b.requests.length, 1);
  // The model hears of it, so that it does not go on as if the files still had their new names.
  assert.match(JSON.stringify(b.agent.history), /old names back/);
});

test('a plain undo is still ctrl+z in the program in front', async (t) => {
  const b = await bob(t, { 'Pictures/a.jpg': 'a' });
  b.script.push({ text: 'disk rename Pictures\\a.jpg => b\ndone Renamed.\n' });
  await b.tell('Rename the picture to b');
  await b.tell('undo');
  assert.ok(b.log.includes('key ctrl+z'));
  assert.deepEqual(b.ls('Pictures'), ['b.jpg']);
});

test('the Recycle Bin and many files take a yes, a no leaves everything, and Bob does not ask twice', async (t) => {
  const b = await bob(t, { 'Downloads/a.zip': 'a', 'Downloads/b.zip': 'b' });
  b.script.push({ text: 'disk bin Downloads\\*.zip\ndone Gone.\n' }, { text: 'done Okay, they stay.\n' });
  let talking = b.talk.submit('Throw away the zips in my downloads');
  for (let i = 0; i < 200 && !b.questions.length; i++) await sleep(5);
  assert.match(b.questions[0].question, /^Put 2 files from Downloads \(“a\.zip”, “b\.zip”\) in the Recycle Bin\?$/);
  b.agent.answer(false);
  await talking;
  await b.idle();
  assert.deepEqual(b.ls('Downloads'), ['a.zip', 'b.zip']);
  b.script.push({ text: 'disk bin Downloads\\*.zip\ndone Gone.\n' });
  talking = b.talk.submit('Do throw them away');
  for (let i = 0; i < 200 && b.questions.length < 2; i++) await sleep(5);
  b.agent.answer(true);
  await talking;
  await b.idle();
  await b.undo.settled();
  assert.deepEqual([b.ls('Downloads'), b.questions.length], [[], 2]);
  assert.match(await b.tell('put them back'), /2 files are back from the Recycle Bin/);
  assert.deepEqual(b.ls('Downloads'), ['a.zip', 'b.zip']);
});

test('a document that he typed in is as it was, or the older version is laid beside newer work', async (t) => {
  const b = await bob(t, { 'Documents/Budget.xlsx': 'rent 900' });
  const file = b.at('Documents/Budget.xlsx');
  b.files.found = [{ file, score: 3, time: 1 }];
  b.input.windows = [{ id: 5, title: 'Budget.xlsx - Excel', exe: 'excel', front: true }];
  b.input.onKey = (k) => k === 'ctrl+s' && fs.writeFileSync(file, 'rent 950 by Bob');
  const change = async () => {
    b.script.push({ text: 'type 950\nkey ctrl+s\ndone The rent is 950 now.\n' });
    await b.tell('Set the rent to 950 in my budget');
  };
  await change();
  assert.deepEqual(b.job().steps.filter((s) => s.op === 'doc').map((s) => !s.failed), [true]);
  assert.match(await b.tell('undo everything you just did'), /“Budget\.xlsx” is as it was/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'rent 900');
  await b.tell('redo the last job');
  assert.equal(fs.readFileSync(file, 'utf8'), 'rent 950 by Bob');
  fs.writeFileSync(file, 'rent 950 and an evening of work');
  assert.match(await b.tell('undo everything you just did'), /you have changed “Budget\.xlsx” since, so it stays, and the version from before is beside it/);
  assert.deepEqual([fs.readFileSync(file, 'utf8'), b.read('Documents/Budget (before Bob).xlsx')], ['rent 950 and an evening of work', 'rent 900']);
});

test('what he typed goes with ctrl+z, only while the text is still as he left it', async (t) => {
  const b = await bob(t);
  let steps = ['Dear Sam'];
  b.input.windows = [{ id: 5, title: 'Untitled - Notepad', exe: 'notepad', front: true }];
  b.uia.text = async () => steps.at(-1);
  b.input.type = async (s) => void steps.push(`${steps.at(-1)}${s}`);
  b.input.onKey = (k) => k === 'ctrl+z' && steps.length > 1 && steps.pop();
  const type = async () => {
    b.script.push({ text: 'type , hello\ntype  there\ndone Written.\n' });
    await b.tell('Add a friendly greeting to the letter');
  };
  await type();
  assert.match(await b.tell('undo what you just did'), /what I typed in Untitled - Notepad is gone/);
  assert.deepEqual(steps, ['Dear Sam'], 'and not one step further');
  await type();
  steps.push(`${steps.at(-1)}, how are you?`);
  assert.match(await b.tell('undo what you just did'), /has been changed since, so I left it/);
  assert.equal(steps.at(-1), 'Dear Sam, hello there, how are you?');
  await type();
  b.input.windows = [{ id: 6, title: 'Excel', exe: 'excel', front: true }, { id: 5, title: 'Untitled - Notepad', exe: 'notepad' }];
  assert.match(await b.tell('undo what you just did'), /is not in front any more/);
});

test('where ctrl+y means something else it is never pressed, and what went too far comes back', async (t) => {
  for (const [exe, redo] of [['notepad', 'ctrl+y'], ['idea64', 'ctrl+shift+z'], ['photoshop', 'ctrl+shift+z']]) {
    const b = await bob(t), keys = [], gone = [];
    let steps = ['Dear Sam'];
    b.input.windows = [{ id: 5, title: 'letter - Editor', exe, front: true }];
    b.uia.text = async () => steps.at(-1);
    b.input.type = async (s) => void steps.push(`${steps.at(-1)}${s}`);
    b.input.onKey = (k) => { keys.push(k); if (k === 'ctrl+z' && steps.length > 1) gone.push(steps.pop()); else if (k === redo && gone.length) steps.push(gone.pop()); };
    b.script.push({ text: 'type , hello\ndone Written.\n' });
    await b.tell('Add a friendly greeting to the letter');
    steps[0] = 'Dear Pat'; // the program has forgotten what was there
    steps.unshift('older');
    assert.match(await b.tell('undo what you just did'), /did not go back to the text from before, so I left it as it was/, exe);
    assert.equal(steps.at(-1), 'Dear Sam, hello');
    assert.deepEqual([...new Set(keys.filter((k) => k !== 'ctrl+z'))], [redo]);
  }
  // A program that takes the line away with that key gets one press, and it is taken back.
  const b = await bob(t), steps = ['Dear Sam'], keys = [];
  b.input.windows = [{ id: 5, title: 'letter - Odd', exe: 'odd', front: true }];
  b.uia.text = async () => steps.at(-1);
  b.input.type = async (s) => void steps.push(`${steps.at(-1)}${s}`);
  b.input.onKey = (k) => { keys.push(k); if (k === 'ctrl+z' && steps.length > 1) steps.pop(); else if (k === 'ctrl+y') steps.push('line deleted'); };
  b.script.push({ text: 'type , hello\ndone Written.\n' });
  await b.tell('Add a friendly greeting to the letter');
  steps[0] = 'Dear Pat';
  assert.match(await b.tell('undo what you just did'), /did not go all the way back/);
  assert.deepEqual([steps.at(-1), keys.filter((k) => k === 'ctrl+y').length], ['Dear Pat', 1]);
});

test('a long box that was changed near its end is left alone', async (t) => {
  const b = await bob(t), before = 'a'.repeat(400), after = `${'b'.repeat(400)} end`;
  let now = after;
  b.input.windows = [{ id: 5, title: 'Form', exe: 'form', front: true }];
  b.uia.find = async () => ({ name: 'Notes', type: 50004, x: 1, y: 1, value: now.slice(0, 300) });
  b.uia.setIn = async (_w, _box, text, { add = false } = {}) => { const was = now; now = add ? was + text : text; return { quiet: true, was }; };
  const fill = () => b.undo.done({ op: 'field', win: '5', exe: 'form', title: 'Form', target: { name: 'Notes', type: 50004 }, before, after }, { text: 'fill in the notes', said: 'Filled in.' });
  fill();
  now = `${after}, and more of mine`;
  await b.tell('undo everything you just did');
  assert.equal(now, `${after}, and more of mine`);
  now = after;
  await b.tell('undo everything you just did');
  assert.equal(now, before);
});

test('a program that shows the typed letters late is waited for', async (t) => {
  const b = await bob(t), steps = ['Dear Sam'];
  let since = 0;
  b.input.windows = [{ id: 5, title: 'Untitled - Notepad', exe: 'notepad', front: true }];
  b.uia.text = async () => (Date.now() - since < 300 ? steps.at(-2) || steps[0] : steps.at(-1));
  b.input.type = async (s) => ((since = Date.now()), void steps.push(`${steps.at(-1)}${s}`));
  b.input.onKey = (k) => k === 'ctrl+z' && steps.length > 1 && steps.pop();
  b.script.push({ text: 'type , hello there\ndone Written.\n' });
  await b.tell('Add a friendly greeting to the letter');
  assert.match(await b.tell('undo what you just did'), /what I typed in Untitled - Notepad is gone/);
  assert.deepEqual(steps, ['Dear Sam']);
});

test('files moved with the mouse in File Explorer are noticed and go back', async (t) => {
  const b = await bob(t, { 'Downloads/a.pdf': 'a', 'Downloads/b.pdf': 'b', 'Downloads/c.pdf': 'c', 'Downloads/Bills/x.pdf': 'x' });
  b.folder = b.at('Downloads');
  b.input.windows = [{ id: 7, title: 'Downloads - File Explorer', exe: 'explorer', front: true }];
  b.input.onKey = (k) => {
    if (k === 'f2') fs.renameSync(b.at('Downloads/a.pdf'), b.at('Downloads/Rent.pdf'));
    if (k === 'ctrl+shift+n') fs.mkdirSync(b.at('Downloads/New folder'));
    if (k === 'delete') return b.throwAway(b.at('Downloads/c.pdf'));
  };
  b.script.push({ text: 'key f2\nkey ctrl+shift+n\ndone Done.\n' });
  await b.tell('Rename the first file to Rent and make a folder');
  assert.deepEqual(b.job().steps.filter((s) => s.seen).map((s) => s.op).sort(), ['folder', 'move']);
  assert.match(await b.tell('undo everything you just did'), /“a\.pdf” has its old name back/);
  assert.deepEqual(b.ls('Downloads'), ['Bills', 'a.pdf', 'b.pdf', 'c.pdf']);
  b.values.approval = 'never';
  b.script.push({ text: 'key delete\ndone Done.\n' });
  await b.tell('Delete the last file');
  assert.match(await b.tell('put it back'), /“c\.pdf” is back from the Recycle Bin/);
  // Named by its kind right after such a job, it is taken back at once as well.
  for (const [said, key, ask, back] of [['restore the file you deleted', 'delete', 'Delete the last file', /“c\.pdf” is back from the Recycle Bin/], ['bring back the file I deleted', 'delete', 'Delete the last file', /“c\.pdf” is back from the Recycle Bin/], ['undo the rename', 'f2', 'Rename the first file to Rent', /“a\.pdf” has its old name back/], ['undo the move', 'f2', 'Rename the first file to Rent', /“a\.pdf” has its old name back/], ['take that back', 'f2', 'Rename the first file to Rent', /“a\.pdf” has its old name back/]]) {
    b.script.push({ text: `key ${key}\ndone Done.\n` });
    await b.tell(ask);
    assert.match(await b.tell(said), back, said);
  }
  assert.deepEqual(b.ls('Downloads'), ['Bills', 'a.pdf', 'b.pdf', 'c.pdf']);
});

test('sent things are named as what cannot be taken back', async (t) => {
  const b = await bob(t, { 'Documents/a.txt': 'a' });
  b.uia.name = 'Send';
  b.input.windows = [{ id: 9, title: 'Offer - Mail', exe: 'olk', front: true }];
  b.script.push({ text: 'disk copy Documents\\a.txt => Desktop\nclick 100 100\ndone Sent.\n' });
  const talking = b.talk.submit('Copy the file to my desktop and send the mail');
  for (let i = 0; i < 200 && !b.questions.length; i++) await sleep(5);
  b.agent.answer(true);
  await talking;
  await b.idle();
  await b.undo.settled();
  const said = await b.tell('undo everything you just did');
  assert.equal(b.page.list().jobs[0].whole, false, 'the page asks before it takes back a part only');
  assert.match(said, /^Taken back: “a\.txt” is in the Recycle Bin\. .*cannot be taken back: .*Send/);
  assert.deepEqual(b.ls('Desktop'), []);
});

test('in the middle of a job it stops first, then takes back what is done', async (t) => {
  const b = await bob(t, { 'Pictures/a.jpg': 'a' });
  b.script.push({ text: 'disk rename Pictures\\a.jpg => b\n' }, { text: 'done Never said.\n', ms: 3000 });
  const talking = b.talk.submit('Rename the picture to b and then something long');
  for (let i = 0; i < 300 && b.requests.length < 2; i++) await sleep(5);
  assert.deepEqual(b.ls('Pictures'), ['b.jpg']);
  await b.tell('undo everything you just did');
  await talking;
  assert.deepEqual([b.ls('Pictures'), b.job().outcome], [['a.jpg'], 'stopped']);
});

test('a job of long ago is only taken back after a yes, and "put it back" does not reach for it', async (t) => {
  const b = await bob(t, { 'Pictures/a.jpg': 'a' });
  b.script.push({ text: 'disk rename Pictures\\a.jpg => b\ndone Renamed.\n' }, { text: 'done What should I put back?\n' });
  await b.tell('Rename the picture to b');
  b.undo.journal.patch(b.job(), { at: Date.now() - 3 * 3600e3, end: Date.now() - 3 * 3600e3 });
  const talking = b.talk.submit('undo the last job');
  for (let i = 0; i < 200 && !b.questions.length; i++) await sleep(5);
  assert.match(b.questions[0].question, /^Do you mean “Rename the picture to b”, 3 hours ago\?/);
  b.agent.answer(false);
  await talking;
  await sleep(20);
  assert.deepEqual(b.ls('Pictures'), ['b.jpg']);
  await b.tell('put it back');
  assert.equal(b.requests.length, 2, 'that one is for the model');
});

test('the model can take back its own job, or tell what would happen', async (t) => {
  const b = await bob(t, { 'Pictures/a.jpg': 'a' });
  b.script.push({ text: 'disk rename Pictures\\a.jpg => b\nundo check\n' }, { text: 'undo\ndone As it was.\n' });
  await b.tell('Rename the picture, look at it, and put it back if it is ugly');
  assert.match(b.lastText(), /would mean: “a\.jpg” has its old name back/);
  assert.deepEqual(b.ls('Pictures'), ['a.jpg']);
});

test('a setting changed on the spot is put back, unless the user has set it to something else since', async (t) => {
  const b = await bob(t);
  b.values.inkSize = 21;
  await b.tell('make your text bigger');
  const bigger = b.values.inkSize;
  assert.ok(bigger > 21, `${b.captions}`);
  assert.equal(b.page.list().jobs[0].instant, true);
  assert.match(await b.tell('undo everything you just did'), /size of my writing/);
  assert.equal(b.values.inkSize, 21);
  await b.tell('redo the last job');
  b.values.inkSize = 50;
  assert.match(await b.tell('undo everything you just did'), /you have changed that setting since/i);
  assert.equal(b.values.inkSize, 50);
});

test('a program that he opened is closed, but not when something else is in its window by now', async (t) => {
  const b = await bob(t);
  b.input.windows = [{ id: 1, title: 'Notes', exe: 'notepad', front: true }];
  b.talk.apps.launch = async () => (b.input.windows = [{ id: 2, title: 'Spotify', exe: 'spotify', front: true }, ...b.input.windows.map((w) => ({ ...w, front: false }))]);
  b.input.closeWindow = (id) => (b.input.windows = b.input.windows.filter((w) => w.id !== id));
  await b.tell('open spotify');
  assert.match(await b.tell('undo everything you just did'), /^Taken back: Spotify is closed\.$/);
  assert.deepEqual(b.input.windows.map((w) => w.id), [1]);
  await b.tell('open spotify');
  b.input.windows[0].title = 'My long playlist';
  assert.match(await b.tell('undo everything you just did'), /shows something else now, so it stays open/);
});

test('tasks that the model saved go again', async (t) => {
  const b = await bob(t);
  b.values.town = 'Ottawa';
  b.list.add({ title: 'Milk' });
  b.script.push({ text: 'task none | Call Sam\ndone Saved.\n' });
  b.talk.on('approval', (a) => a && setImmediate(() => b.agent.answer(true)));
  await b.tell('Put a call to Sam on my list for tomorrow at three in the afternoon if he is not on it');
  if (b.list.items.length === 2) {
    assert.match(await b.tell('undo everything you just did'), /task/i);
    assert.deepEqual(b.list.items.map((x) => x.title), ['Milk']);
  } else assert.fail(`the model could not save the task: ${b.lastText()}`);
});

test('the history page: what was done, what it cost, a preview that touches nothing, undo, redo, clear', async (t) => {
  const b = await bob(t, { 'Pictures/a.jpg': 'a' });
  b.script.push({ text: 'disk rename Pictures\\a.jpg => b\ndone Renamed.\n' });
  await b.tell('Rename the picture to b');
  const { jobs: [job], days } = b.page.list();
  assert.deepEqual([days, job.text, job.did, job.undo, job.redo, job.outcome], [7, 'Rename the picture to b', ['Renamed “a.jpg” to “b.jpg”'], true, false, 'done']);
  assert.match(job.cost, /cent|\$/);
  assert.equal(job.whole, true, 'nothing of it stays, so the page needs no question');
  assert.deepEqual(await b.page.preview({ id: job.id }), { does: ['“a.jpg” has its old name back'], stays: [] });
  assert.deepEqual(b.ls('Pictures'), ['b.jpg']);
  assert.match(await b.page.turn({ id: job.id }), /^Taken back/);
  assert.deepEqual([b.ls('Pictures'), b.page.list().jobs[0].redo], [['a.jpg'], true]);
  await b.page.turn({ id: job.id, redo: true });
  assert.deepEqual(b.ls('Pictures'), ['b.jpg']);
  assert.ok(b.told.length > 0);
  assert.throws(() => b.page.keep({ days: 5000 }));
  await assert.rejects(b.page.turn({ id: '../../x' }), /no longer in the history/);
  b.page.clear();
  assert.deepEqual([b.page.list().jobs, fs.readdirSync(path.join(b.own, 'undo')).filter((n) => n.endsWith('.jsonl'))], [[], []]);
  assert.deepEqual(b.ls('Pictures'), ['b.jpg'], 'the files stay as they are');
});

test('with "not at all" nothing is written down, but the last job can still be undone', async (t) => {
  const b = await bob(t, { 'Pictures/a.jpg': 'a' }, { settings: { keepUndo: 0 } });
  b.script.push({ text: 'disk rename Pictures\\a.jpg => b\ndone Renamed.\n' });
  await b.tell('Rename the picture to b');
  assert.equal(fs.existsSync(path.join(b.own, 'undo')), false);
  await b.tell('undo everything you just did');
  assert.deepEqual(b.ls('Pictures'), ['a.jpg']);
});

test('the journal: old jobs go, and copies never take more than their room', async (t) => {
  const b = await bob(t, { 'Documents/big.txt': 'x'.repeat(1000) });
  let now = 1e12;
  const j = new Journal(path.join(b.dir, 'j'), { days: () => 7, room: 2500, now: () => now });
  const jobs = [];
  for (let i = 0; i < 4; i++) {
    now += 1000;
    const job = j.begin({ text: `${i}`, how: 'job' });
    j.step(job, { op: 'doc', file: 'x', copy: await j.keep(job, b.at('Documents/big.txt')) });
    jobs.push(job);
  }
  assert.ok(j.size() <= 2500);
  assert.equal(fs.existsSync(jobs[3].steps[0].copy), true);
  assert.equal(fs.existsSync(jobs[0].steps[0].copy), false, 'the oldest went first');
  now += 8 * 86400e3;
  j.prune();
  assert.equal(j.jobs.length, 0);
  assert.deepEqual(fs.readdirSync(path.join(b.dir, 'j')).filter((n) => n.endsWith('.jsonl')), []);
});

test('an editor that shows the whole path names the document itself, and what is said to the model stays short', async (t) => {
  const b = await bob(t, { 'Documents/a.txt': 'before' });
  const file = b.at('Documents/a.txt');
  b.input.windows = [{ id: 5, title: `*${file} - Notepad++`, exe: 'notepad++', front: true }];
  b.input.onKey = (k) => k === 'ctrl+s' && fs.writeFileSync(file, 'after');
  b.script.push({ text: 'type x\nkey ctrl+s\ndone Saved.\n' });
  await b.tell('Put an x in there');
  await b.tell('undo everything you just did');
  assert.equal(fs.readFileSync(file, 'utf8'), 'before');
  for (const name of ['disk', 'undo']) {
    const { section, brief } = require(`../src/main/packs/${name}`);
    assert.ok(section.split(/\s+/).length <= 70 && !brief, name);
  }
});

test('which jobs are meant: the last few, those of a stretch of time, and what can be undone at all', () => {
  const { several } = require('../src/main/undo/many');
  const now = new Date(2026, 5, 10, 15, 30).getTime(), at = (h, m = 0) => new Date(2026, 5, 10, h, m).getTime(), said = (t) => several(t, now);
  assert.deepEqual(said('Undo the last three things you did'), { act: 'last', n: 3, sure: true, loose: true });
  assert.deepEqual(said('Bob, take back your last two changes please'), { act: 'last', n: 2, sure: true, loose: false });
  assert.deepEqual(said('undo the last 3 things'), { act: 'last', n: 3, sure: false, loose: true });
  for (const [t, from, to] of [
    ['Undo everything you did in the last ten minutes', now - 10 * 60e3, now], ['Undo everything you changed since three', at(15), now], ['Take back everything you did this morning', at(0), at(12)],
    ['Undo all your changes from the last hour', null], ['Undo all your changes in the last hour', now - 36e5, now], ['undo what you did since 2:15 pm', at(14, 15), now], ['undo everything you did since 9', at(9), now],
  ]) assert.deepEqual(from === null ? said(t) : [said(t)?.from, said(t)?.to], from === null ? null : [from, to], t);
  for (const t of ['What can I undo?', 'what can you still take back', 'Is there anything I can undo', 'show me everything I can undo']) assert.equal(said(t)?.act, 'can', t);
  for (const t of ['What did you change today?', 'what have you done in the last hour', 'show me everything you did yesterday']) assert.equal(said(t)?.act, 'did', t);
  // Half past midnight: "two" is yesterday afternoon, "ten past midnight" was just now.
  const night = new Date(now).setHours(0, 30, 0, 0), two = new Date(night);
  two.setDate(two.getDate() - 1);
  assert.equal(several('undo everything since two o\'clock', night)?.from, two.setHours(14, 0, 0, 0));
  assert.equal(several('undo everything since midnight', night)?.from, new Date(night).setHours(0, 0, 0, 0));
  for (const t of ['undo the last thing', 'undo the changes from yesterday', 'undo everything since the second paragraph', 'what did you do before you were an assistant', 'what can I do today', 'undo my last two commits', 'what did I do today', 'undo everything since 25']) assert.equal(said(t), null, t);
});

test('several are named, asked about once and taken back, the newest first', async (t) => {
  const b = await bob(t, { 'Pictures/a.jpg': 'a', 'Downloads/x.zip': 'x' });
  const say = async (text, yes) => {
    const n = b.questions.length, went = b.tell(text);
    for (let i = 0; i < 100 && b.questions.length === n; i++) await sleep(5);
    if (b.questions.length > n) b.agent.answer(yes);
    return went;
  };
  assert.equal(await b.tell('What can I undo?'), 'There’s nothing I could take back at the moment.');
  b.script.push({ text: 'disk rename Pictures\\a.jpg => b\ndone Renamed.\n' }, { text: 'disk rename Pictures\\b.jpg => c\ndone Renamed.\n' });
  await b.tell('Rename the picture to b');
  await b.tell('Rename it to c');
  assert.match(await b.tell('What can I undo?'), /^2 things\. The latest: renamed “b\.jpg” to “c\.jpg” \(just now\); renamed “a\.jpg” to “b\.jpg”/);
  assert.equal(b.opened.at(-1), 'history');
  assert.match(await b.tell('What did you change today?'), /^Today: Renamed “a\.jpg” to “b\.jpg” at .+\. Renamed “b\.jpg” to “c\.jpg” at /);
  assert.equal(await say('Undo the last two things', false), 'Okay, I’ll leave everything as it is.');
  assert.deepEqual(b.ls('Pictures'), ['c.jpg']);
  assert.match(b.questions.at(-1).question, /^Take back these 2: renamed “b\.jpg” to “c\.jpg” and renamed “a\.jpg” to “b\.jpg”\?$/);
  assert.match(await say('Undo everything you did in the last ten minutes', true), /^Taken back all 2: /);
  assert.deepEqual(b.ls('Pictures'), ['a.jpg']);
  // The same from the page: one of them and what came after it.
  const [last, first] = b.undo.journal.jobs.filter((j) => j.how === 'job');
  await b.page.turn({ id: first.id, redo: true });
  await b.page.turn({ id: last.id, redo: true });
  assert.deepEqual(b.ls('Pictures'), ['c.jpg']);
  assert.match(await b.page.since({ id: first.id }), /^Taken back all 2/);
  assert.deepEqual(b.ls('Pictures'), ['a.jpg']);
  assert.equal(b.requests.length, 2, 'the model was only asked for the two renames');
  assert.match(await b.tell('Undo the last two things you did'), /nothing yet that I could take back/);
});

test('windows that were moved, a deleted setup and a switch of the PC are taken back as well', async (t) => {
  const b = await bob(t, {}), windows = new Map([[1, { state: 'normal', x: 0, y: 0, w: 500, h: 400 }], [2, { state: 'normal', x: 500, y: 0, w: 500, h: 400 }]]);
  const open = [{ id: 1, exe: 'winword' }, { id: 2, exe: 'excel' }], switched = [];
  b.parts.desk = { mover: { windows: () => open, where: (id) => ({ ...windows.get(id) }), frames: async (jobs) => jobs.forEach((j) => windows.set(j.id, j.goal)) } };
  b.parts.pc = { inside: { back: async (step, redo) => void switched.push([step.name, redo ? step.after.level : step.before.level]) } };
  const kept = [];
  b.parts.spaces = { store: { bring: (s) => kept.push(s.name), remove: () => kept.pop() } };
  const at = (id, x) => ({ id, exe: ['winword', 'excel'][id - 1], name: ['Word', 'Excel'][id - 1], state: 'normal', x, y: 0, w: 500, h: 400 });
  const swap = () => b.undo.done({ op: 'windows', was: [at(1, 500), at(2, 0)], after: [at(1, 0), at(2, 500)] }, { text: 'swap them', said: 'Swapped.' });
  swap();
  b.undo.done({ op: 'pc', what: 'program', name: 'Spotify', before: { level: 80, muted: false }, after: { level: 30, muted: false } }, { text: 'set Spotify to 30', said: 'Spotify is at 30%.' });
  b.undo.done({ op: 'own', what: 'setup', name: 'Work', gone: { id: 's1', name: 'Work' } }, { text: 'delete my work setup', said: 'Deleted.' });
  assert.match(await b.tell('undo everything you just did'), /^Taken back: the setup “Work” is back\.$/);
  const went = b.tell('undo the last two things you did');
  for (let i = 0; i < 100 && !b.questions.length; i++) await sleep(5);
  b.agent.answer(true);
  assert.match(await went, /^Taken back all 2: Spotify at 80% and Word and Excel are back where they were\.$/);
  assert.deepEqual([windows.get(1).x, windows.get(2).x, switched[0], kept], [500, 0, ['Spotify', 80], ['Work']]);
  // One that has been moved by hand since stays where it is.
  windows.set(1, { state: 'normal', x: 0, y: 0, w: 500, h: 400 }), windows.set(2, { state: 'normal', x: 900, y: 90, w: 300, h: 300 });
  swap();
  await b.tell('undo everything you just did');
  assert.deepEqual([windows.get(1).x, windows.get(2).x], [500, 900]);
  windows.clear();
  open.length = 0;
  swap();
  assert.match(await b.tell('undo everything you just did'), /those windows are closed/i);
});
