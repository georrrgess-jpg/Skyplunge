'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseLine, LineStream } = require('../src/main/parser');
const { assess, classifyAnswer } = require('../src/main/risk');
const { plan, planEarly, isStop, isUnfinished } = require('../src/main/local');
const { Apps, toUrl, findWindow } = require('../src/main/apps');
const { pickTab } = require('../src/main/session');
const { responseCost } = require('../src/main/openai');

const apps = new Apps();
apps.list = ['Google Chrome', 'Spotify', 'Microsoft Word', 'Visual Studio Code', 'Visual Studio Code - Insiders', 'WordPad', 'Steam', 'Phone Link', 'Discord', 'Notepad', 'Paint 3D'].map((name) => ({ name, cmd: ['x'] }));
const find = (n) => apps.find(n, 80);

test('parses every command shape', () => {
  assert.deepEqual(parseLine('click 10 20 Save button'), { op: 'click', x: 10, y: 20, mods: [], label: 'Save button' });
  assert.deepEqual(parseLine('click 10, 20 +ctrl +shift link').mods, ['ctrl', 'shift']);
  assert.equal(parseLine('click 10 20 Shift schedule').label, 'Shift schedule');
  assert.equal(parseLine('type hello  world\\n').text, 'hello  world\n');
  assert.equal(parseLine('type C:\\\\new').text, 'C:\\new');
  assert.deepEqual(parseLine('key ctrl+shift+t enter').combos, [['ctrl', 'shift', 't'], ['enter']]);
  assert.equal(parseLine('scroll 5 5 -3').amount, -3);
  assert.equal(parseLine('scroll 5 5 3 h').horizontal, true);
  assert.equal(parseLine('arrow 1 2 3 4 Click here').label, 'Click here');
  assert.equal(parseLine(''), null);
  assert.throws(() => parseLine('click here'));
  assert.throws(() => parseLine('format c:'));
});

test('lines are released as soon as they are complete', () => {
  const got = [];
  const s = new LineStream((l) => got.push(l));
  s.push('click 1 2 a\nty');
  assert.deepEqual(got, ['click 1 2 a']);
  s.push('pe hi');
  s.end();
  assert.deepEqual(got, ['click 1 2 a', 'type hi']);

  const text = 'It rained  all night, and by morning the street had turned into a shallow river.\\nNobody minded.';
  const typed = [];
  const t = new LineStream((l) => typed.push(parseLine(l).text));
  for (const c of `type ${text}\n`) t.push(c);
  assert.ok(typed.length > 2, 'long text is typed in pieces as it arrives');
  assert.equal(typed.join(''), text.replace('\\n', '\n'));
});

test('risky steps are caught without the model’s help', () => {
  const click = (label, elementName) => assess({ op: 'click', label }, { elementName });
  for (const l of ['Send', 'Send message', 'Place your order', 'Delete', 'Buy now', 'Post', 'Pay $20', 'Checkout']) assert.ok(click(l), l);
  for (const l of ['Save', 'Reply box', 'Search', 'Submit search', 'Cancel', 'Playlist', 'Sent folder', 'Format menu', 'Undo delete', '']) assert.equal(click(l), null, l);
  assert.ok(click('blue button', 'Delete forever'), 'the real element name wins over a vague label');
  const key = (combo, ctx) => assess({ op: 'key', combos: [combo] }, ctx);
  assert.ok(key(['enter'], { windowTitle: '#general | Discord', typed: 'hi all' }));
  assert.equal(key(['enter'], { windowTitle: 'Google - Chrome', typed: 'weather' }), null);
  assert.ok(key(['enter'], { windowTitle: 'Windows PowerShell', typed: 'Remove-Item C:\\x -Recurse' }));
  assert.equal(key(['enter'], { windowTitle: 'Windows PowerShell', typed: 'dir' }), null);
  assert.ok(key(['delete'], { windowTitle: 'Downloads - File Explorer' }));
  assert.equal(key(['delete'], { windowTitle: 'Untitled - Notepad' }), null);
  assert.ok(assess({ op: 'type', text: 'hello\n' }, { windowTitle: 'WhatsApp' }));
});

test('spoken answers', () => {
  for (const t of ['aye', 'Aye, go on.', 'och aye', 'yes boss', 'Yes, mate.']) assert.equal(classifyAnswer(t), 'yes', t);
  for (const t of ['naw', 'nae', 'don’t bother', 'dinnae bother', 'leave it', 'naw mate']) assert.equal(classifyAnswer(t), 'no', t);
  for (const t of ['cheers', 'sound', 'crack on', 'aye right', 'nae bother', 'aye but naw', 'aye aye captain my captain', 'yes boss called me', 'grand']) assert.equal(classifyAnswer(t), 'other', t);
  for (const t of ['Yes.', 'yeah do it', 'Go ahead', 'Bob, yes please', 'okay', 'Sure, sounds good.', 'Yes, send it, thanks']) assert.equal(classifyAnswer(t), 'yes', t);
  for (const t of ['No.', 'don’t', "Don't send it", 'wait', 'cancel', 'Okay, no.', 'Okay, wait.', 'Yeah, no.', 'Ok don’t.', 'Yes, but not yet.']) assert.equal(classifyAnswer(t), 'no', t);
  for (const t of ['Change the subject first', 'Sure, make it Friday instead', 'okay so what I told him was', 'yes but change the subject line to hello first']) assert.equal(classifyAnswer(t), 'other', t);
});

const windows = [
  { id: 1, title: 'Inbox - Gmail - Google Chrome', exe: 'chrome', front: true },
  { id: 2, title: '#general | Friends - Discord', exe: 'discord' },
  { id: 3, title: 'Why Spotify is slow - Mozilla Firefox', exe: 'firefox' },
];
const env = { findApp: find, findWindow: (n, exact) => findWindow(windows, n, exact) };
const show = ({ steps, complete }) => steps.map((s) => s.combo || (s.kind === 'open' ? s.app?.name || s.target : s.kind + (s.name ? ` ${s.name}` : ''))).join(' > ') + (complete ? '' : ' + model');

test('instant commands, alone and in chains', () => {
  const cases = {
    'Hey Bob, open Chrome please.': 'Google Chrome',
    'Open YouTube.': 'https://www.youtube.com',
    'Take a screenshot.': 'screenshot',
    'Take a screenshot and paste it into the chat.': 'screenshot > paste',
    'Screenshot this, then paste it in Discord': 'screenshot > paste',
    'Close this tab.': 'ctrl+w',
    'Can you close the Chrome tab for me?': 'ctrl+w',
    'close the Gmail tab': 'tab gmail',
    'Close tab and open YouTube': 'ctrl+w > https://www.youtube.com',
    'Open a new tab and go to Reddit': 'https://www.reddit.com',
    'Open Chrome and Spotify': 'Google Chrome > Spotify',
    'switch to Discord': 'focus discord',
    'close Discord': 'close discord',
    'press control shift t': 'ctrl+shift+t',
    'Google salt and pepper chicken': 'https://www.google.com/search?q=salt%20and%20pepper%20chicken',
    'look up how to open and close a jar': 'https://www.google.com/search?q=how%20to%20open%20and%20close%20a%20jar',
    'go to example.com': 'https://example.com',
  };
  for (const [said, want] of Object.entries(cases)) assert.equal(show(plan(said, env)), want, said);
  assert.equal(plan('Scroll down a bit', env).steps[0].amount, 3);
});

test('anything that needs eyes or judgement goes to the model', () => {
  const none = [
    'open the file I was editing', 'scroll down until you see pricing', 'open the settings for this page', 'search for shoes', 'back up my files', 'close all tabs',
    'close the tab on the left', 'press the send button', 'don’t close this tab', 'close it', 'go to settings', 'google the news and open the first result', 'show me how to crop this',
    'close Spotify', // only a web page mentions it
    'delete this and close the window',
  ];
  none.push(
    'Open the link', 'Open the link and read it', 'Go back and check the second email', 'go back and add a comma', 'Close Discord and save', 'Close the tab and save it', 'Save this and close the window', 'close Discord but save first',
    'Put this in the chat', 'Attach it to the email', 'Add this to my budget', 'Look up the total in this spreadsheet', 'Look up Dana’s email in Discord', 'Search Google for the invoice and forward it to Dana',
  );
  for (const t of none) assert.equal(show(plan(t, env)), ' + model', t);
  assert.equal(show(plan('Copy that and put it in the chat', env)), 'ctrl+c > paste');
  assert.equal(show(plan('Go back', env)), 'alt+left');
  assert.equal(show(plan('Look up flights in Toronto', env)), 'https://www.google.com/search?q=flights%20in%20Toronto');
  assert.equal(show(plan('Open Chrome and search for the weather in Toronto', env)), 'https://www.google.com/search?q=the%20weather%20in%20Toronto');
  assert.equal(show(plan('Screenshot this and send it to Dana', env)), 'screenshot + model');
  for (const t of ['No, stop.', 'Wait, stop', 'Stop, stop.', 'Stop right now.', 'Stop doing that!', 'Stop please', 'Bob, never mind.', 'Okay stop', 'Cancel that']) assert.ok(isStop(t), t);
  for (const t of ['Stop the music', 'Cancel my subscription', 'Stop, open Chrome instead', 'No', 'Wait']) assert.ok(!isStop(t), t);
  for (const t of ['stop typing', 'Stop writing!', 'don’t type any more']) assert.ok(isStop(t), t);
  assert.ok(!isStop('stop typing so fast') && !isStop('don’t type that'));
  assert.ok(isStop('Stop!') && isStop('Bob, stop') && !isStop('stop the video') && !isStop('stop by the store page'));
});

test('starts while you are still talking, but only on finished thoughts', () => {
  const early = (t) => planEarly(t, env).map((s) => s.note).join(', ');
  assert.equal(early('Open Chrome and'), 'Opened Chrome');
  assert.equal(early('Could you open Spotify, then play'), 'Opened Spotify');
  assert.equal(early('Take a screenshot and paste'), 'Took a screenshot');
  for (const t of ['Open Chrome', 'Open the document and', 'Close Discord and open', 'Close this window and open', 'Google cats and open', 'Take a screenshot']) assert.equal(early(t), '', t);
  for (const t of ['Open the.', 'Hey Bob, can you', 'search for']) assert.ok(isUnfinished(t), t);
  for (const t of ['Open Chrome.', 'What is this for?', 'Close this tab', 'Summarize this.', 'Find me a flight please.', 'Turn it on.', 'Sign in.', 'Find one I would like.']) assert.ok(!isUnfinished(t), t);
});

test('picks the right window and tab', () => {
  assert.equal(findWindow(windows, 'chrome').id, 1);
  assert.equal(findWindow(windows, 'spotify').id, 3);
  assert.equal(findWindow(windows, 'spotify', true), null);
  const tabs = [{ name: 'Inbox (3) - Gmail' }, { name: 'YouTube' }, { name: 'Lofi beats - YouTube' }];
  assert.equal(pickTab(tabs, 'gmail').name, 'Inbox (3) - Gmail');
  assert.throws(() => pickTab([{ name: 'Newsletter draft - Mailchimp' }], 'news', true), /no tab/);
  assert.throws(() => pickTab([{ name: 'Budget.xlsx' }], 'x', true), /no tab/);
  assert.equal(pickTab([{ name: 'Newsletter draft' }], 'news').name, 'Newsletter draft');
  assert.throws(() => pickTab(tabs, 'youtube'), /2 tabs match/);
  assert.throws(() => pickTab(tabs, 'reddit'), /no tab/);
  assert.throws(() => pickTab([], 'gmail'), /could not be read/);
});

test('app matching and safe links', () => {
  assert.equal(apps.find('vs code').name, 'Visual Studio Code');
  assert.equal(apps.find('word').name, 'Microsoft Word');
  assert.equal(apps.find('photoshop'), null);
  assert.equal(toUrl('youtube.com/watch?v=1'), 'https://youtube.com/watch?v=1');
  for (const bad of ['file:///C:/x', 'javascript:alert(1)', 'ms-settings:', 'Spotify', 'notes.txt']) assert.equal(toUrl(bad), null, bad);
});

test('a command written like a point of a list is still a command', () => {
  for (const [line, op, key, value] of [['1. open notepad', 'open', 'target', 'notepad'], ['- click 100 200 OK', 'click', 'x', 100], ['`type hello`', 'type', 'text', 'hello'], ['type: hello', 'type', 'text', 'hello'], ['Done: I opened it', 'done'], ['Say: Hello there', 'say'], ['* key ctrl+s', 'key'], ['2) press Save', 'press']]) {
    const cmd = parseLine(line);
    assert.equal(cmd.op, op, line);
    if (key) assert.equal(cmd[key], value, line);
  }
  for (const line of ['Sure: I can do that', '1. Open Settings', '- Type your message', '1. Press Alt+F4', '`Paste it`', '1. First of all', '- Milk', '`Milk`']) assert.throws(() => parseLine(line), /unknown command/, line);
});

test('a file is there in full or as it was, never in part', async () => {
  const fs = require('fs'), path = require('path');
  const { write, writeSync } = require('../src/main/safe-file');
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'bob-safe-')), file = path.join(dir, 'deeper', 'list.json');
  await write(file, 'one');
  writeSync(file, 'two');
  assert.equal(fs.readFileSync(file, 'utf8'), 'two');
  await write(file, 'three');
  assert.deepEqual([fs.readFileSync(file, 'utf8'), fs.readdirSync(path.dirname(file))], ['three', ['list.json']]);
  // It is cut off while it writes: the old one is still whole.
  const { writeFileSync } = fs;
  fs.writeFileSync = (f, text) => { writeFileSync(f, text.slice(0, 2)); throw new Error('no more power'); };
  try {
    assert.throws(() => writeSync(file, 'four'), /no more power/);
  } finally {
    fs.writeFileSync = writeFileSync;
  }
  assert.equal(fs.readFileSync(file, 'utf8'), 'three');
});

test('cost', () => {
  const usage = { input_tokens: 2380, input_tokens_details: { cached_tokens: 1229, cache_write_tokens: 1148 }, output_tokens: 30 };
  assert.ok(Math.abs(responseCost('gpt-6.1-terra', usage, false) - 0.00164945) < 1e-6);
  assert.equal(responseCost('gpt-6.1-terra', usage, true), 2 * responseCost('gpt-6.1-terra', usage, false));
});
