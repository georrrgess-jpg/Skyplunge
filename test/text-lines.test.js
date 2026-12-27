'use strict';
require('./own-home');
const assert = require('node:assert/strict');
const test = require('node:test');
const { understand } = require('../src/main/text/wishes');
const { transform } = require('../src/main/text/lines');
const { desk } = require('./text-bench');

const example = 'Lime\nApple\nLime\nBerry', request = 'Remove duplicate lines from the selection';
const offline = async (t, options = {}) => {
  const b = await desk({ t, text: example, answer: () => assert.fail('local lists must not call a writer'), ...options });
  b.board.held = { 'text/plain': 'previous clipboard' };
  t.after(() => {
    assert.equal(b.asked.length + b.requests.length, 0, 'no requests to a model');
    b.lane.dismissReview();
  });
  return b;
};

test('exact list operations are local, including polite speech and British spellings', () => {
  const commands = {
    unique: [request, 'Please remove duplicate lines', 'remove duplicate entries from this list', 'deduplicate this list', 'remove duplicate lines from this text'],
    duplicates: ['how many duplicate lines are selected?', 'count duplicate entries in this list', 'How many duplicates are in this list?'],
    uniqueSorted: ['Sort and deduplicate this list', 'dedupe and sort the highlighted list', 'sort this list and remove duplicates', 'remove duplicate lines from selected text and sort them'],
    descending: ['Sort the selected lines Z to A', 'Put these lines in reverse alphabetical order', 'Sort the selected list in descending order'],
    ascending: ['Bob, could you alphabetise the selected list, please?', 'Sort the highlighted list A to Z', 'Sort the selected lines A-Z', 'sort the lines I selected'],
    clean: ['Clean up the selected list', 'Tidy this list'],
    initial: ['Capitalize the first letter of each selected line', 'Capitalise the first letter of every line in the selection'],
    trimEnd: ['Trim trailing spaces in the selected text', 'remove trailing whitespace', 'remove trailing spaces from each line'],
    trimLines: ['Trim each line in the selected text', 'Trim whitespace from each line'],
    upper: ['uppercase this list', 'make this list all caps'], lower: ['put the selected list in lowercase'], title: ['Make this title case'],
  };
  for (const [what, examples] of Object.entries(commands)) for (const command of examples) {
    const result = understand(command);
    assert.deepEqual([result?.do, result?.local, !!result?.clipboard], ['lines', what, false], command);
  }
  for (const command of ['clean up the list on my clipboard', 'deduplicate the copied list', 'sort the list I copied', 'sort the lines on my clipboard', 'remove duplicate lines from my clipboard', 'lowercase the copied list', 'delete empty lines from my clipboard', 'sort the items on my clipboard']) {
    assert.equal(understand(command)?.clipboard, true, command);
  }
});

test('these are text commands, never a request about tabs, files, a spreadsheet or a shopping list', () => {
  for (const command of [
    'Remove duplicate tabs', 'Find duplicate files in the selection', 'Remove duplicate lines in the selected spreadsheet',
    'Remove duplicates from the selected rows in Excel', 'Sort the selected files A to Z', 'Sort these contacts by date',
    'Clean up my clipboard', 'Clear the clipboard', 'Clean up my grocery list', 'Sort the shopping list',
    'Clean up this list and email it', 'How do I alphabetize the selected list?', 'Do not remove duplicate lines',
    'Remove duplicate lines except the first two paragraphs', 'Trim the first paragraph of this text', 'Count the votes in this list',
    'Sort this list by priority', 'Sort the selected list by deadline', 'Sort the selected list then hit enter',
    'Delete entries from this list', 'Clean this', 'Sort the whole page', 'Sort A-Z', 'Deduplicate', 'Remove duplicates',
    'How many words do I need for a novel?', 'How many words are selected for the dictionary?',
    'How many lines are selected in Excel?', 'Count words and remove spaces from the selection',
    'Count characters in my password', 'Count words on my clipboard and send the list', 'Count lines in my shopping list',
    'Count characters excluding spaces in the file', 'How many characters are in this movie?',
    'Sort this list and remove duplicates from my clipboard', 'Remove duplicates from this list and sort these files',
    'How many words did I select yesterday?', 'How many characters are on the screen?', 'Trim the expense report',
  ]) assert.notEqual(understand(command)?.do, 'lines', command);
  assert.equal(understand('Sort these lines alphabetically').local, 'sort');
  assert.equal(understand('lowercase the highlighted text').local, 'lower');
  assert.equal(understand('title case this').do, 'change');
  assert.equal(understand('Put this in title case').do, 'change');
  assert.equal(understand('count the words in the selection').about, 'count');
  assert.equal(understand('count characters in the selected text').about, 'count');
});

test('local counts recognize visible characters and never copy a selection into the conversation', async (t) => {
  const b = await offline(t, { text: 'a\u0301  👨‍👩‍👧‍👦\r\nB' });
  const reads = t.mock.method(b.board, 'readText');
  for (const [command, answer] of [
    ['How many words are selected?', '2 words.'],
    ['How many words did I highlight?', '2 words.'],
    ['Count the words I selected', '2 words.'],
    ['How many characters without spaces are in the selected text?', '3 characters excluding whitespace.'],
    ['Count characters in the selection excluding spaces', '3 characters excluding whitespace.'],
    ['Count characters including spaces in the selection', '6 characters including whitespace.'],
    ['How many lines are highlighted?', '2 nonblank lines.'],
  ]) {
    await b.ask(command);
    assert.equal(b.captions.at(-1), answer, command);
  }
  assert.equal(reads.mock.callCount(), 0);
  await b.ask('Count words on my clipboard');
  assert.equal(b.captions.at(-1), '2 words.');
  await b.ask('How many characters are on my clipboard?');
  assert.equal(b.captions.at(-1), '18 characters including whitespace.');
  assert.equal(reads.mock.callCount(), 2);
  assert.equal(b.card.shown, false);
  assert.deepEqual(b.e.keys, []);
});

test('the first exact copy stays, including its Unicode, case, whitespace and line endings', () => {
  const words = 'café\r\ncafe\u0301\r\n\r\ncafé\r\n Café\r\ncafé';
  assert.equal(transform(words, { local: 'unique' }).text, 'café\r\ncafe\u0301\r\n\r\n Café');
  assert.equal(transform('A\nA\n', { local: 'unique' }).text, 'A\n');
  assert.equal(transform('A\r\nA\rZ\nZ', { local: 'unique' }).text, 'A\r\nZ');
  assert.equal(transform('A\n \nA\nB\nA\n', { local: 'duplicates' }).answer, '2 duplicate lines in 4 nonblank lines.');
  assert.equal(transform('A\n \nB\n \n', { local: 'unique' }).text, undefined);
});

test('natural ordering is stable, keeps blank slots, and respects an existing numbering scheme', () => {
  const ordered = transform('  07) Lime\r\n  08) File 10\r\n  09) File 2\r\n  10) File 2', { local: 'uniqueSorted', list: true });
  assert.equal(ordered.text, '  07) File 2\r\n  08) File 10\r\n  09) Lime');
  assert.equal(transform('a\nA\n \nz\nZ\n', { local: 'descending' }).text, 'z\nZ\n \na\nA\n');
  assert.equal(transform('item 2\nitem 20\nitem 3', { local: 'descending' }).text, 'item 20\nitem 3\nitem 2');
  assert.match(transform('name\tcost\nabc\t2', { local: 'ascending' }).answer, /table/);
  assert.match(transform('- Grow\n  - Water\n- Harvest', { local: 'descending', list: true }).answer, /level/);
});

test('cleanup leaves internal spacing, markup, accents, acronyms and intentional repeats alone', () => {
  assert.equal(transform('  A   B  \n\n \t\n A   B\t\n', { local: 'blank' }).text, '  A   B  \n A   B\t\n');
  assert.equal(transform('  A   B  \n\n \t\n A   B\t\n', { local: 'clean' }).text, 'A   B\nA   B\n');
  assert.equal(transform('  A   B\t \n\t C  ', { local: 'trimEnd' }).text, '  A   B\n\t C');
  assert.equal(transform('   A B  \n  \n C \u00a0', { local: 'trimLines' }).text, 'A B\n\nC');
  assert.equal(transform('  🧪 éLAN\n2. λογος\n— abc USA\n文 🌍', { local: 'initial' }).text, '  🧪 ÉLAN\n2. Λογος\n— Abc USA\n文 🌍');
  assert.equal(transform('a' + ' '.repeat(55000) + 'b ', { local: 'trimEnd' }).text.length, 55002);
  assert.equal(transform('  résumé of the USA\r\n𐐨bc', { local: 'title' }).text, '  Résumé of the USA\r\n𐐀bc');
  assert.equal(transform('Ω\tZ\r\n文', { local: 'lower' }).text, 'ω\tz\r\n文');
  assert.match(transform('a\n'.repeat(1601), { local: 'clean' }).answer, /1,600/);
});

test('preview is literal, needs no clipboard access, and sends only the summary to the session', async (t) => {
  const b = await offline(t, { text: '~~private~~\n<u>sample</u>\n~~private~~' });
  const reads = t.mock.method(b.board, 'readText');
  await b.ask(request);
  assert.deepEqual(b.e.keys, []);
  assert.equal(reads.mock.callCount(), 0);
  assert.equal(b.card.now.text, '~~private~~\n<u>sample</u>');
  assert.ok(b.card.now.plain && b.card.now.replace);
  assert.ok(!JSON.stringify(b.captions).includes('private'));
  assert.equal(b.lane.last, null);
  assert.equal(b.lane.told, null);
  await b.ask('close the card');
  assert.equal(b.card.now, null);
  assert.equal(b.lane.review, null);
  assert.equal(b.e.text, '~~private~~\n<u>sample</u>\n~~private~~');
});

test('eleven formerly missed or paid commands all complete locally without keys or hidden edits', async (t) => {
  const b = await offline(t);
  for (const command of [
    request, 'remove duplicate entries from this list', 'deduplicate this list', 'clean up the selected list',
    'trim trailing spaces in the selected text', 'sort the selected lines Z to A', 'alphabetize the selected list',
    'how many duplicate lines are selected', 'capitalize the first letter of each selected line',
    'remove duplicate lines from this text', 'sort and deduplicate this list',
  ]) await b.ask(command);
  assert.deepEqual(b.e.keys, []);
  assert.equal(b.captions.length, 11);
  assert.equal(b.e.text, example);
  assert.equal(b.card.now.text, 'Apple\nBerry\nLime');
});

test('one reviewed paste restores the clipboard and records an undo step without selected words', async (t) => {
  const b = await offline(t);
  const journal = [];
  b.lane.undo = () => ({
    watch: { textOf: async () => b.e.text === example ? 'digest-before' : 'digest-after' },
    journal: { begin: (job) => journal.push(job), step: (_, step) => journal.push(step), patch() {} },
  });
  await b.ask(request);
  assert.equal(journal.length, 0);
  await b.ask('replace it');
  assert.equal(b.e.text, 'Lime\nApple\nBerry');
  assert.deepEqual(b.e.keys, ['ctrl+v']);
  assert.equal(await b.board.readText(), 'previous clipboard');
  assert.match(b.captions.at(-1), /Ctrl\+Z/);
  assert.equal(b.card.shown, false);
  assert.equal(b.card.now, null);
  for (const end = Date.now() + 2000; !journal.length && Date.now() < end;) await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(journal.at(-1).op, 'typed');
  assert.doesNotMatch(JSON.stringify([journal, b.agent.typed, b.captions]), /Lime|Apple|Berry/);
  await b.input.combo(['ctrl', 'z']);
  assert.equal(b.e.text, example);
});

test('an edited selection, a fresh click, a different control, and an unavailable reader each refuse a paste', async (t) => {
  for (const change of [
    (b) => { b.e.text = example + ' '; b.e.select(b.e.text); },
    (b) => b.input.emit('user', { pressed: true }),
    (b) => { b.e.window = 'different document'; },
    (b) => { b.input.windows[0].title = 'Other - Notepad'; },
    (b) => { b.e.tells = false; },
    (b) => { b.e.readonly = true; },
    (b) => { b.e.password = true; },
  ]) {
    const b = await offline(t);
    await b.ask(request);
    change(b);
    const result = await b.lane.replaceCard();
    assert.match(result.answer, /couldn’t verify/);
    assert.deepEqual(b.e.keys, []);
    assert.equal(await b.board.readText(), 'previous clipboard');
  }
});

test('approval is honored, and a selection changed while the clipboard was borrowed is untouched', async (t) => {
  const b = await offline(t);
  const get = b.agent.settings.get;
  b.agent.settings.get = (key) => key === 'approval' ? 'always' : get(key);
  let asked = 0;
  b.agent.vet = async () => { asked++; throw Object.assign(new Error('No'), { refused: true }); };
  await b.ask(request);
  assert.equal(asked, 0);
  assert.match((await b.lane.replaceCard()).answer, /won’t/);
  assert.equal(asked, 1);
  assert.deepEqual(b.e.keys, []);
  b.agent.vet = async () => { asked++; };
  const write = b.board.writeText;
  b.board.writeText = async (text) => { await write(text); b.e.select('Berry'); };
  assert.match((await b.lane.replaceCard()).answer, /couldn’t verify/);
  assert.equal(asked, 2);
  assert.equal(b.e.text, example);
  assert.deepEqual(b.e.keys, []);
  assert.equal(await b.board.readText(), 'previous clipboard');
});

test('a request about the clipboard can only offer Copy and reads no marked secrets', async (t) => {
  const b = await offline(t), original = '  Red \r\n \r\nYellow  \r\n  Red\r\n';
  b.board.held = { 'text/plain': original };
  b.lane.copy = async (text, plain) => { assert.ok(plain); await b.agent.clip.leave(text); };
  await b.ask('clean up the list on my clipboard');
  assert.equal(b.card.now.text, 'Red\r\nYellow\r\nRed\r\n');
  assert.equal(b.card.now.replace, false);
  await b.ask('replace it');
  assert.deepEqual(b.e.keys, []);
  assert.equal(await b.board.readText(), original);
  await b.ask('copy it');
  assert.equal(await b.board.readText(), 'Red\r\nYellow\r\nRed\r\n');
  const read = t.mock.method(b.board, 'readText');
  b.board.has = async () => true;
  await b.ask('deduplicate the copied list');
  assert.equal(read.mock.callCount(), 0);
  assert.equal(b.card.shown, false);
  assert.equal(b.e.text, example);
});

test('no copy fallback for missing selections, private fields or secret data, and no paste into a rich editor', async (t) => {
  for (const options of [{ selected: '' }, { tells: false }, { password: true }, { text: 'My password is not-a-real-password\nMy password is not-a-real-password' }]) {
    const b = await offline(t, options);
    await b.ask(request);
    assert.equal(b.card.shown, false);
    assert.deepEqual(b.e.keys, []);
    assert.equal(await b.board.readText(), 'previous clipboard');
  }
  const b = await offline(t);
  b.input.windows[0] = { id: 7, title: 'My paper - Word', exe: 'winword', front: true };
  await b.ask(request);
  assert.equal(b.card.now.replace, false);
  assert.match((await b.lane.replaceCard()).answer, /Copy/);
  assert.deepEqual(b.e.keys, []);
});

test('a lost editor reply, a swallowed paste and a double press never replay a key', async (t) => {
  for (const deaf of [true, false]) {
    const b = await offline(t, { deaf });
    if (!deaf) {
      const send = b.input.combo;
      b.input.combo = async (...args) => { await send(...args); throw new Error('editor reply lost'); };
    }
    await b.ask(request);
    const [first, second] = await Promise.all([b.lane.replaceCard(), b.lane.replaceCard()]);
    assert.equal(second, true);
    assert.match(first.answer, /couldn’t confirm the paste/);
    assert.equal(b.e.text, deaf ? example : 'Lime\nApple\nBerry');
    assert.equal(await b.board.readText(), 'previous clipboard');
    assert.ok(!b.card.shown && !b.lane.review);
    await b.lane.replaceCard();
    assert.deepEqual(b.e.keys, ['ctrl+v']);
  }
});

test('a protected or unsavable clipboard stays untouched, the preview is still available', async (t) => {
  const b = await offline(t);
  await b.ask(request);
  const read = t.mock.method(b.board, 'readText');
  b.board.has = async () => true;
  assert.match((await b.lane.replaceCard()).answer, /clipboard/);
  assert.equal(read.mock.callCount(), 0);
  b.board.has = async () => false;
  b.board.held = { 'application/x-files': 'fixture' };
  assert.match((await b.lane.replaceCard()).answer, /clipboard/);
  assert.deepEqual(b.board.held, { 'application/x-files': 'fixture' });
  assert.equal(b.agent.clip.lost, false);
  assert.deepEqual(b.e.keys, []);
  assert.ok(b.card.shown && b.lane.review);
});

test('a private window arriving and leaving during a read invalidates the result', async (t) => {
  const privacy = require('../src/main/private-view'), b = await offline(t);
  const read = b.uia.selection;
  b.uia.selection = async (...args) => {
    const close = privacy.protect({ getNativeWindowHandle: () => Buffer.from([7, 0, 0, 0]) });
    close();
    return read(...args);
  };
  await b.ask(request);
  assert.deepEqual(b.e.keys, []);
  assert.ok(!b.card.shown && !b.lane.review);
  assert.doesNotMatch(JSON.stringify(b.captions), /Lime|Apple|Berry/);
});

test('a pending undo receipt cannot inspect a window after the account switches', async (t) => {
  const b = await offline(t);
  let reads = 0;
  b.lane.undo = () => ({ watch: { textOf: async () => { reads++; } } });
  const pending = b.lane.note({ before: Promise.resolve('old-digest'), win: { id: 7 } });
  b.lane.reset();
  await pending;
  assert.equal(reads, 0);
});

test('with all skills registered, a stop or account switch clears previews and pending reads', async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t);
  b.input.windows = [{ id: 7, exe: 'notepad', title: 'Letter - Notepad', front: true }];
  b.uia.selection = async () => ({ text: example, readonly: false, known: true, password: false, name: '', type: 50030, window: '' });
  const { card, lane, reader, kept } = b.parts.text.inside;
  for (const command of [request, 'Sort the selected list Z to A', 'Count duplicate lines in the selection', 'Sort and deduplicate this list']) {
    assert.equal((await b.route(command)).who, 'text', command);
  }
  assert.equal(card.now.text, 'Apple\nBerry\nLime');
  assert.equal(card.now.replace, true);
  b.talk.emit('stopped');
  assert.ok(!card.shown && !lane.review && !card.now);

  await b.route(request);
  assert.equal(card.now.text, 'Lime\nApple\nBerry');
  b.parts.text.keep({ title: 'Private', text: 'Old account' });
  reader.all = reader.begins = [{ show: 'Old account' }];
  b.talk.accountChanged();
  assert.ok(!card.shown && !card.win && !card.now && !lane.review);
  assert.ok(kept.every((c) => !c.win && !c.now));
  assert.deepEqual([reader.all, reader.begins], [[], []]);

  // A selection reply arriving after the account changed must not reopen anything.
  const selection = b.uia.selection;
  let release;
  b.uia.selection = () => new Promise((resolve) => { release = resolve; });
  const pending = lane.start(understand(request));
  b.talk.accountChanged();
  release(await selection());
  await pending;
  assert.ok(!card.win && !card.now && !lane.review);
  b.uia.selection = selection;
  await lane.start(understand(request));
  assert.ok(card.shown && card.now.replace, 'the next account can make its own preview');
});
