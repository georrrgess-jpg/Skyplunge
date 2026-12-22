'use strict';
// What people really say, and what runs because of it. The sentences are in ./corpus.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rig, sleep } = require('./rig');
const { NOW, INSTALLED, TABS, world, brain, mark, rows, show } = require('./corpus/world');
const traps = require('./corpus/traps.json');
const local = require('../src/main/local');
const quick = require('../src/main/quick');
const apps = require('../src/main/apps');
const { facts } = require('../src/main/facts');
const { alike, closest } = require('../src/main/names');
const { tidy, secondThought, takenBack, number, count, level, compile } = require('../src/main/language');
const { vocabulary } = require('../src/main/hearing');

const { plan, planEarly, careFor, isUnfinished } = local;
const kit = { local, quick, facts: { facts }, apps };

/** Bob as he was before language.js, from the history of this repository. */
function before() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-old-'));
  for (const f of ['local', 'quick', 'apps', 'browsers', 'ink']) fs.writeFileSync(path.join(dir, `${f}.js`), execFileSync('git', ['show', `a6aecfd:src/main/${f}.js`], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'ignore'] }));
  return { local: require(path.join(dir, 'local')), quick: require(path.join(dir, 'quick')), apps: require(path.join(dir, 'apps')) };
}

test('understands what people say, and leaves alone what only sounds like it', (t) => {
  const line = (name, r) => t.diagnostic(`${name}: ${r.recognised} of ${r.wanted} recognised (${((r.recognised / r.wanted) * 100).toFixed(1)}%), ${r.falseAlarms.length} false alarms in ${r.alike} look-alikes, ${r.wrong.length} others done wrong`);
  let old = null;
  try {
    old = before();
  } catch {
    t.diagnostic('no history here, so nothing to compare with');
  }
  for (const [file, least] of [['tuned', 0.97], ['held', 0.88]]) {
    if (old) line(`${file}, before`, mark(old, file));
    const now = mark(kit, file);
    line(`${file}, now`, now);
    const list = (r) => r.map((x) => `${x.say} => ${x.got}, not ${x.want}`).join('\n');
    assert.equal(now.falseAlarms.length, 0, list(now.falseAlarms));
    assert.ok(now.wrong.length <= now.wanted * 0.01, list(now.wrong));
    assert.ok(now.recognised / now.wanted >= least, `${file}: only ${now.recognised} of ${now.wanted}`);
  }
  assert.ok(rows('tuned').length + rows('held').length > 1000);
});

test('everyday commands keep doing what they do', () => {
  const { decide } = brain(kit);
  for (const [say, want] of require('./corpus/everyday.json')) assert.equal(decide(say), want, say);
});

test('a sentence that only sounds like a command starts nothing, whatever is in front', () => {
  const { decide } = brain(kit);
  for (const say of traps) for (const scene of ['', 'word', 'excel', 'vscode', 'youtube', 'slack', 'notepad', 'explorer', 'docs', 'teams', 'spotify']) assert.equal(decide(say, { in: scene }), 'model', `${say} (${scene || 'gmail'})`);
});

test('nothing starts mid-sentence that the whole sentence takes back', () => {
  const { env } = brain(kit);
  for (const { say, about } of [...rows('tuned'), ...rows('held')]) {
    if (about.after) continue;
    const e = env(world(about.in), null), words = say.split(' '), whole = plan(say, e).steps.map((s) => s.id);
    for (let n = 1; n < words.length; n++) {
      const early = planEarly(words.slice(0, n).join(' '), e).map((s) => s.id);
      // Chrome may open before "and go to YouTube" is heard, and saving does no harm.
      if (/^open\|chrome\|$|^key\|ctrl\+s\|$/.test(early.join())) continue;
      if (early.length) assert.deepEqual(early, whole.slice(0, early.length), `${words.slice(0, n).join(' ')} … ${say}`);
    }
  }
});

test('a finished command does not wait for the rest of the sentence', () => {
  const { decide } = brain(kit);
  // Those that end in a word which mostly comes before another one.
  for (const { say, about } of rows('tuned')) if (/[.!?]$/.test(say) && !/\b(?:to|for|and|the|a|my|with|into|from|about|or|of)[.!?]$/i.test(say) && !/model/.test(decide(say, about))) assert.ok(!isUnfinished(say), say);
  for (const half of ['Open the', 'Go to', 'Put it on the', 'Switch to', 'Close', 'Set the volume to']) assert.ok(isUnfinished(half), half);
});

test('a typical sentence takes well under two milliseconds', (t) => {
  const first = 'Alpha Bravo Nimbus Orbit Pixel Quartz Raven Sierra Tango Umbra Vector Willow Xenon Yonder Zephyr Cobalt Delta Ember'.split(' '), second = 'Studio Manager Reader Suite Tools Sync Drive Player Editor Viewer Monitor Center'.split(' ');
  const names = [...INSTALLED], tabs = Object.values(TABS);
  for (let i = 0; names.length < 300; i++) names.push(`${first[i % 18]} ${second[(i * 7 + Math.floor(i / 18)) % 12]}`);
  for (let i = 0; tabs.length < 30; i++) tabs.push(`${first[i % 18]} ${second[i % 12]} weekly notes - Google Docs`);
  const list = Object.assign(new apps.Apps(), { list: names.map((name) => ({ name, cmd: ['x'] })) }), windows = world();
  const env = { findApp: (n) => list.find(n, 80), findWindow: (n, exact) => apps.findWindow(windows, n, exact), browsing: () => true, hasBrowser: () => true, inked: () => false, apps: () => list.list, windows: () => windows, front: () => windows[0], tabs: () => tabs, last: () => null };
  const all = [...rows('tuned'), ...rows('held')].map((r) => r.say);
  const run = (say) => {
    list.known = null; // as if it had never been asked
    const t0 = process.hrtime.bigint();
    planEarly(say, env);
    plan(say, env);
    return Number(process.hrtime.bigint() - t0) / 1e6;
  };
  all.forEach(run); // the first time also compiles the code
  const took = all.map((say) => Math.min(run(say), run(say))).sort((a, b) => a - b), at = (p) => took[Math.floor((took.length - 1) * p)];
  t.diagnostic(`both decisions, ${names.length} apps and ${tabs.length} tabs: ${at(0.5).toFixed(2)} ms typically, ${at(0.95).toFixed(2)} ms for 95 in 100, ${at(1).toFixed(2)} ms at worst`);
  assert.ok(at(0.5) < 2 && at(0.95) < 4, `${at(0.5)} and ${at(0.95)} ms`); // twice the aim, for a busy machine
});

test('names are found by their sound, but not where another word was meant', () => {
  for (const [said, name] of [['exel', 'Excel'], ['x cell', 'Excel'], ['crow m', 'Chrome'], ['spot if i', 'Spotify'], ['calculate her', 'Calculator'], ['what sap', 'WhatsApp']]) assert.ok(alike(said, name) > 0.8, `${said}, ${name}`);
  for (const [said, name] of [['times', 'Teams'], ['stream', 'Steam'], ['box', 'Xbox'], ['world', 'Word'], ['decaf', 'Discord'], ['menu', 'News'], ['note', 'OneNote'], ['slag', 'Slack']]) assert.equal(alike(said, name), 0, `${said}, ${name}`);
  const two = closest('photo shot', [{ name: 'Photoshop' }, { name: 'Photoshot' }]);
  assert.ok(two.item.name === 'Photoshot' && !closest('nothing like it', [{ name: 'Excel' }]));
  assert.ok(closest('unity hug', [{ name: 'Unity Hub' }, { name: 'Unity Hut' }]).rival, 'too close to call');
  const list = Object.assign(new apps.Apps(), { list: ['Git Bash', 'Git GUI', 'Adobe Photoshop 2026', 'Adobe Photoshop Elements 2025', 'Zoom Workplace'].map((name) => ({ name })) });
  assert.equal(list.find('git', 80), null, 'either of two');
  assert.equal(list.find('photoshop', 80).name, 'Adobe Photoshop 2026');
  assert.equal(list.find('zoom', 80).name, 'Zoom Workplace');
});

test('takes a sentence down to what was meant', () => {
  for (const [said, meant] of [['Um, Bob, could you please open, uh, Chrome for me?', 'open Chrome'], ['Would you mind closing this tab, thanks', 'close this tab'], ['Hey Bob, I was wondering if you could mute the sound', 'mute the sound'], ['open open Chrome', 'open Chrome'], ['Say please', 'Say']]) assert.equal(tidy(said), meant);
  assert.deepEqual(secondThought('open Word, no, Excel'), { before: 'open Word', after: 'Excel' });
  assert.equal(secondThought('google yes, no, maybe'), null);
  assert.equal(secondThought('search for no country for old men'), null);
  assert.ok(takenBack('open Word, never mind') && !takenBack('never mind'));
  assert.deepEqual([number('forty five'), number('a hundred and twenty'), number('one two three x'), count('a couple of times'), count('three times'), level('half'), level('70 percent'), level('150')], [45, 120, null, 2, 3, 50, 70, null]);
  assert.ok(compile('(open|launch) [the] {name}').re.test('launch the thing') && !compile('open [the] tab').re.test('open the table'));
});

test('facts that take no model', () => {
  const ask = (q, about) => facts(q, { now: NOW, spoken: true, recent: true, ...about })?.answer;
  for (const [q, a] of [
    ['How many days until Christmas?', '3 days until Christmas.'], ['What day is July 4th 2027?', 'July 4, 2027 is a Sunday.'], ['When is Easter?', 'Easter is on Sunday, March 28, 2027.'], ['How many weeks until March 3rd?', '10 weeks and 1 day until March 3.'],
    ['What’s 5 foot 10 in centimetres?', '5 foot 10 is 177.8 centimetres.'], ['two and a half miles in km', '2.5 miles is about 4.02 kilometres.'], ['How many ounces in a cup?', '1 cup is 8 fluid ounces.'], ['How many ounces in a pound?', '1 pound is 16 ounces.'], ['minus 40 fahrenheit in celsius', '-40 degrees Fahrenheit is -40 degrees Celsius.'],
    ['What’s 20 percent off 60?', '48. That’s 12 off.'], ['What percentage of 80 is 20?', '25%.'], ['How do you spell rhythm?', 'Rhythm: R, H, Y, T, H, M.'],
  ]) assert.equal(ask(q), a, q);
  assert.match(ask('What time is it in Tokyo?', { now: new Date('2026-12-22T10:30:00Z') }), /^It’s 7:30 PM.* in Tokyo\.$/);
  // Two right answers, somebody else's calendar, money, or a guess at the letters: not here.
  for (const q of ['What day is Thanksgiving?', 'What date is next Friday?', 'What time is it in Australia?', 'When is the meeting?', 'How many days until the deadline?', 'How much is 20 pounds in dollars?', 'How many cells are selected?', 'What’s 20 percent of the total?', 'Spell it out', 'How much does that cost?']) assert.equal(ask(q), undefined, q);
  assert.equal(ask('How do you spell neccessary?', { spoken: false }), undefined, 'typed, it may be wrong already');
  assert.equal(ask('How much did that cost?', { recent: false }), undefined, 'something in a shop');
});

test('listens for what is on screen first, and for 80 names at most', () => {
  const many = Array.from({ length: 300 }, (_, i) => ({ name: `Program Zet${i}` }));
  const words = vocabulary({ apps: [...many, { name: 'Adobe Photoshop 2026' }, { name: 'Uninstall Zork' }], windows: ['Q3 budget.xlsx - Excel', 'Inbox (4) - dana@example.com - Gmail - Google Chrome'], tabs: ['Cheap flights to Lisbon - Skyscanner', 'Call 555 1234 567 <now>\n'], recent: ['Figma'] });
  assert.ok(words.length === 80 && words[0] === 'Bob' && words[1] === 'Figma');
  for (const w of ['Excel', 'Q3 budget', 'Skyscanner', 'Photoshop', 'Gmail']) assert.ok(words.indexOf(w) > 0 && words.indexOf(w) < 20, `${w}: ${words.slice(0, 20)}`);
  assert.ok(!/@|555|[<>\n]|Uninstall/.test(words.join('|')), 'no addresses, numbers or anything the transcriber refuses');
  assert.equal(new Set(words.map((w) => w.toLowerCase())).size, 80);
});

test('how sure he must be', () => {
  const { env } = brain(kit), e = env(world('word'), null);
  const care = (say) => careFor(plan(say, e));
  assert.deepEqual([care('volume to 30'), care('close all notepad windows'), care('delete that line'), care('undo three times')], ['now', 'certain', 'soon', 'now']);
});

// --- on the pretend computer ---------------------------------------------------------
const CHROME = { id: 1, title: 'Lofi beats - YouTube - Google Chrome', exe: 'chrome', front: true };
const WORD = { id: 2, title: 'Report.docx - Word', exe: 'winword' };
const NOTES = [{ id: 3, title: 'a.txt - Notepad', exe: 'notepad' }, { id: 4, title: 'b.txt - Notepad', exe: 'notepad' }];

async function ready(t, windows, options) {
  const r = rig(t, options);
  r.input.windows = windows;
  r.talk.system = { setVolume: (n) => (r.log.push(`volume ${n}`), true), setMuted: (on) => (r.log.push(`muted ${on}`), true), setBrightness: async ({ level = 50, by = 0 }) => (r.log.push(`brightness ${level + by}`), level + by) };
  await r.talk.start();
  r.tell = async (text) => {
    r.log.length = 0;
    await r.talk.submit(text, { spoken: true });
    return r.log;
  };
  return r;
}

test('the new shortcuts press the right keys', async (t) => {
  const r = await ready(t, [{ ...CHROME, front: false }, { ...WORD, front: true }, ...NOTES]);
  assert.deepEqual(await r.tell('Set the volume to forty percent'), ['volume 40']);
  assert.deepEqual(await r.tell('Mute the sound'), ['muted true']);
  assert.deepEqual(await r.tell('Screen a bit brighter'), [], 'not a sentence he knows');
  await r.idle();
  assert.deepEqual(await r.tell('Make the screen a bit brighter'), ['brightness 60']);
  assert.equal(r.captions.at(-1), 'Brightness at 60%');
  assert.deepEqual(await r.tell('Undo three times'), ['key ctrl+z', 'key ctrl+z', 'key ctrl+z']);
  assert.deepEqual(await r.tell('Delete that line'), ['key home', 'key shift+end', 'key delete']);
  assert.deepEqual(await r.tell('Make that a heading 2'), ['key ctrl+alt+2']);
  assert.deepEqual(await r.tell('Close all the Notepad windows'), ['close 3', 'close 4']);
  assert.deepEqual(await r.tell('Open Bluetooth settings'), ['launch Bluetooth settings']);
  const asked = r.requests.length;
  r.input.windows = [CHROME, WORD];
  assert.deepEqual(await r.tell('Zoom to 150 percent'), ['key ctrl+0', 'key ctrl+=', 'key ctrl+=', 'key ctrl+=']);
  assert.equal(r.requests.length, asked, 'none of that needed the model');
});

test('keys for a video are never typed into a text box, nor text keys pressed outside one', async (t) => {
  const r = await ready(t, [CHROME, WORD]);
  r.uia.editable = false;
  assert.deepEqual(await r.tell('Skip ahead 30 seconds'), ['key l', 'key l', 'key l']);
  r.uia.editable = true;
  assert.deepEqual(await r.tell('Skip ahead 30 seconds'), []);
  await r.idle();
  assert.match(r.lastText(), /a text box has the cursor/);
  r.input.windows = [{ ...WORD, front: true }];
  r.uia.editable = false;
  assert.deepEqual(await r.tell('Delete that line'), []);
  await r.idle();
  assert.match(r.lastText(), /the cursor is not in the text/);
});

test('without exact control the volume keys do it, and a screen that can’t is for the model', async (t) => {
  const r = await ready(t, [CHROME]);
  r.talk.system = { setVolume: () => false, setMuted: () => false, setBrightness: async () => false };
  await r.tell('volume at 10%');
  assert.deepEqual([r.log.filter((k) => k === 'key volumedown').length, r.log.filter((k) => k === 'key volumeup').length], [50, 5]);
  assert.deepEqual(await r.tell('Mute'), ['key volumemute']);
  // Those are many presses, and Esc Esc has to end them.
  const combo = r.input.combo, before = r.log.length;
  r.input.combo = async (keys) => {
    await sleep(2);
    if (r.log.length === before + 9) r.talk.stopEverything();
    return combo.call(r.input, keys);
  };
  await r.tell('volume at 10%');
  r.input.combo = combo;
  assert.ok(r.log.length < before + 12, `${r.log.length - before} presses`);
  await r.tell('Brightness to 40');
  await r.idle();
  assert.match(r.lastText(), /does not let Windows change its brightness/);
});

test('“again”, “it” and “the other one” are about what he did last', async (t) => {
  const r = await ready(t, [CHROME, WORD, ...NOTES]);
  await r.tell('Scroll down');
  assert.deepEqual(await r.tell('Again'), ['scroll']);
  assert.deepEqual(await r.tell('And again.'), ['scroll']);
  await r.tell('Switch to Word');
  assert.deepEqual(await r.tell('Close it'), ['close 2']);
  // Half a minute on, with something else in front, "it" is that something.
  await r.tell('Switch to Word');
  r.input.windows = r.input.windows.map((w) => ({ ...w, front: w.id === CHROME.id }));
  r.talk.seen = null;
  r.talk.last.at -= 30000;
  assert.equal(local.plan('Close it', r.talk.env).steps.length, 0);
  await r.tell('Search YouTube for cats');
  assert.deepEqual(await r.tell('Same in Chrome'), ['browser chrome https://www.youtube.com/results?search_query=cats']);
  await r.tell('Switch to Notepad');
  assert.deepEqual(await r.tell('No, the other one'), ['focus 4']);
  assert.equal(r.requests.length, 0);

  // Once somebody else has had the last word, "it" could be anything.
  await r.tell('Tidy up this page');
  await r.idle();
  const asked = r.requests.length;
  assert.deepEqual(await r.tell('Close it'), []);
  await r.idle();
  assert.equal(r.requests.length, asked + 1);
  await r.tell('Scroll down');
  r.talk.last.at -= 3 * 60000;
  assert.deepEqual(await r.tell('Again'), []);
});

test('changing your mind mid-sentence is understood, and taking it back does nothing', async (t) => {
  const r = await ready(t, [CHROME]);
  assert.deepEqual(await r.tell('Open Chrome, no wait, Spotify'), ['launch spotify']);
  assert.deepEqual(await r.tell('Open Spotify, actually never mind'), []);
  assert.equal(r.captions.at(-1), 'Okay, I’ll leave it.');
  assert.equal(r.requests.length, 0);
});

test('a likely reading goes along to the model as a hint, and never as an action', async (t) => {
  const r = await ready(t, [CHROME]);
  r.talk.apps.list = ['Git Bash', 'Excel'].map((name) => ({ name, cmd: ['x'] }));
  r.talk.apps.find = (n) => r.talk.apps.list.find((a) => a.name.toLowerCase() === n.toLowerCase()) || null;
  assert.deepEqual(await r.tell('Exel'), []);
  await r.idle();
  assert.match(r.lastText(), /first guess, which may be wrong: “Exel” is probably the program Excel/);
});

test('the names to listen for follow what is open, never while somebody speaks', async (t) => {
  const r = await ready(t, [CHROME]);
  const told = [];
  r.talk.stt.configure = ({ keywords }) => told.push(keywords);
  await r.talk.listen();
  assert.ok(told[0].includes('Lofi beats') && !told[0].includes('Figma'));
  r.talk.attune();
  assert.equal(told.length, 1, 'nothing new');
  r.input.windows = [{ id: 9, title: 'Homepage draft – Figma', exe: 'figma', front: true }];
  await sleep(70);
  r.talk.speechStart();
  r.talk.attune();
  assert.equal(told.length, 1, 'not mid-sentence');
  r.talk.speechEnd(false);
  r.talk.attune();
  assert.ok(told[1].indexOf('Figma') > 0 && told[1].indexOf('Figma') < 4);
});

test('says what he cost', async (t) => {
  const r = await ready(t, [CHROME]);
  await r.tell('What have you cost so far?');
  assert.equal(r.captions.at(-1), 'Nothing so far.');
  r.talk.addCost(0.012, true);
  await r.tell('Scroll down');
  r.talk.addCost(0.031, true);
  await r.tell('How much did that cost?');
  assert.equal(r.captions.at(-1), 'That cost 3 cents. It’s 4 cents since you woke me.');
  assert.equal(r.requests.length, 0);
});
