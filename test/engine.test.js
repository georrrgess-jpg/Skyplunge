'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseLine, LineStream } = require('../src/main/parser');
const { assess, classifyAnswer } = require('../src/main/risk');
const { matchLocal, matchEarlyOpen, isStop } = require('../src/main/local');
const { Apps, toUrl } = require('../src/main/apps');
const { responseCost } = require('../src/main/openai');

const apps = new Apps();
apps.list = ['Google Chrome', 'Spotify', 'Microsoft Word', 'Visual Studio Code', 'Visual Studio Code - Insiders', 'WordPad', 'Steam', 'Notepad', 'Paint 3D'].map((name) => ({ name, cmd: ['x'] }));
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
  for (const t of ['Yes.', 'yeah do it', 'Go ahead', 'Bob, yes please', 'okay', 'Sure, sounds good.', 'Yes, send it, thanks']) assert.equal(classifyAnswer(t), 'yes', t);
  for (const t of ['No.', 'don’t', "Don't send it", 'wait', 'cancel', 'Okay, no.', 'Okay, wait.', 'Yeah, no.', 'Ok don’t.', 'Yes, but not yet.']) assert.equal(classifyAnswer(t), 'no', t);
  for (const t of ['Change the subject first', 'Sure, make it Friday instead', 'okay so what I told him was', 'yes but change the subject line to hello first']) assert.equal(classifyAnswer(t), 'other', t);
});

test('instant commands only fire when unambiguous', () => {
  assert.equal(matchLocal('Hey Bob, open Chrome please.', find).app.name, 'Google Chrome');
  assert.equal(matchLocal('Open YouTube.', find).target, 'https://www.youtube.com');
  assert.equal(matchLocal('Scroll down a bit', find).amount, 3);
  assert.equal(matchLocal('new tab', find).combo, 'ctrl+t');
  assert.equal(matchLocal('Take a screenshot.', find).kind, 'screenshot');
  assert.match(matchLocal('Google best pizza near me', find).target, /q=best%20pizza%20near%20me/);
  for (const t of ['Open Chrome and search for cats', 'open the file I was editing', 'scroll down until you see pricing', 'open the settings for this page', 'search for shoes', 'back up my files']) assert.equal(matchLocal(t, find), null, t);
  assert.ok(isStop('Stop!') && isStop('Bob, stop') && !isStop('stop the video') && !isStop('stop by the store page'));
});

test('acts while listening, but only on a finished app name', () => {
  assert.equal(matchEarlyOpen('Open Chrome and', find).app.name, 'Google Chrome');
  assert.equal(matchEarlyOpen('Could you open Spotify, then play', find).app.name, 'Spotify');
  assert.equal(matchEarlyOpen('Open Chrome', find), null);
  assert.equal(matchEarlyOpen('Open the document and', find), null);
});

test('app matching and safe links', () => {
  assert.equal(apps.find('vs code').name, 'Visual Studio Code');
  assert.equal(apps.find('word').name, 'Microsoft Word');
  assert.equal(apps.find('photoshop'), null);
  assert.equal(toUrl('youtube.com/watch?v=1'), 'https://youtube.com/watch?v=1');
  for (const bad of ['file:///C:/x', 'javascript:alert(1)', 'ms-settings:', 'Spotify', 'notes.txt']) assert.equal(toUrl(bad), null, bad);
});

test('cost', () => {
  const usage = { input_tokens: 2380, input_tokens_details: { cached_tokens: 1229, cache_write_tokens: 1148 }, output_tokens: 30 };
  assert.ok(Math.abs(responseCost('gpt-6.1-terra', usage, false) - 0.00164945) < 1e-6);
  assert.equal(responseCost('gpt-6.1-terra', usage, true), 2 * responseCost('gpt-6.1-terra', usage, false));
});
