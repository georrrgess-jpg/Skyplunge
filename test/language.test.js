'use strict';
// What people really say, and what runs because of it. The sentences are in ./corpus.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFile, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rig, sleep } = require('./rig');
const { NOW, INSTALLED, TABS, world, brain, mark, rows, show } = require('./corpus/world');
const traps = require('./corpus/traps.json');
const local = require('../src/main/local');
const quick = require('../src/main/quick');
const apps = require('../src/main/apps');
const { facts, aboutCost } = require('../src/main/facts');
const spending = require('../src/main/parts/spending');
const { alike, closest } = require('../src/main/names');
const { tidy, secondThought, takenBack, number, count, level, compile } = require('../src/main/language');
const { vocabulary } = require('../src/main/hearing');

const { plan, planEarly, careFor, isUnfinished } = local;
const kit = { local, quick, facts: { facts, aboutCost }, apps };

/** Bob as he was before language.js, from the history of this repository. */
function before(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-old-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const f of ['local', 'quick', 'apps', 'browsers', 'ink']) fs.writeFileSync(path.join(dir, `${f}.js`), execFileSync('git', ['show', `a6aecfd:src/main/${f}.js`], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'ignore'] }));
  return { local: require(path.join(dir, 'local')), quick: require(path.join(dir, 'quick')), apps: require(path.join(dir, 'apps')) };
}

test('understands what people say, and leaves alone what only sounds like it', (t) => {
  const line = (name, r) => t.diagnostic(`${name}: ${r.recognised} of ${r.wanted} recognised (${((r.recognised / r.wanted) * 100).toFixed(1)}%), ${r.falseAlarms.length} false alarms in ${r.alike} look-alikes, ${r.wrong.length} others done wrong`);
  let old = null;
  try {
    old = before(t);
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
  // Nobody has tuned anything on these, so they say how he does with sentences he has never met. Only the numbers, please.
  if (old) line('fresh, before', mark(old, 'fresh'));
  const now = mark(kit, 'fresh');
  line('fresh, now', now);
  assert.ok(now.recognised / now.wanted >= 0.8 && now.falseAlarms.length <= now.alike * 0.02, `${now.recognised} of ${now.wanted}, ${now.falseAlarms.length} false alarms`);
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
    ['What’s 5 foot 10 in centimetres?', '5 foot 10 is 177.8 centimeters.'], ['two and a half miles in km', '2.5 miles is about 4.02 kilometers.'], ['How many ounces in a cup?', '1 cup is 8 fluid ounces.'], ['How many ounces in a pound?', '1 pound is 16 ounces.'], ['minus 40 fahrenheit in celsius', '-40 degrees Fahrenheit is -40 degrees Celsius.'],
    ['What’s 20 percent off 60?', '48. That’s 12 off.'], ['What percentage of 80 is 20?', '25%.'], ['How do you spell rhythm?', 'Rhythm: R, H, Y, T, H, M.'],
  ]) assert.equal(ask(q), a, q);
  assert.match(ask('What time is it in Tokyo?', { now: new Date('2026-12-22T10:30:00Z') }), /^It’s 7:30 PM.* in Tokyo\.$/);
  assert.equal(ask('What date is next Friday?'), 'This Friday is December 25, and the one after is January 1, 2027.'); // people do not agree, so both
  // Two right answers, somebody else's calendar, money, or a guess at the letters: not here.
  for (const q of ['What day is Thanksgiving?', 'What time is it in Australia?', 'When is the meeting?', 'How many days until the deadline?', 'How much is 20 pounds in dollars?', 'How many cells are selected?', 'What’s 20 percent of the total?', 'Spell it out', 'How much does that cost?']) assert.equal(ask(q), undefined, q);
  // A pint has 16 or 20 ounces, a gigabyte 1,000 or 1,024 megabytes, and there are two Portlands.
  for (const q of ['How many ounces in a pint?', 'How many litres in a gallon?', 'How many megabytes in a gigabyte?', 'What time is it in Portland?', 'What time is it in Washington?', 'What time is it in San Juan?', 'How do you spell their?', 'How do you spell Caitlin?']) assert.equal(ask(q), undefined, q);
  for (const [q, a] of [['How many pints in a gallon?', '1 gallon is 8 pints.'], ['How do you spell February?', 'February: F, E, B, R, U, A, R, Y.']]) assert.equal(ask(q), a, q);
  assert.equal(ask('How do you spell neccessary?', { spoken: false }), undefined, 'typed, it may be wrong already');
});

test('sums with numbers in words, the British way as well', () => {
  const sum = (q) => quick.sums(q)?.answer;
  for (const [q, a] of [['What is a hundred and twenty divided by four?', '30.'], ['two hundred and fifty divided by five', '50.'], ['three hundred and sixty five times twenty four', '8,760.'], ['What’s twenty percent of two hundred and fifty?', '50.'], ['two million three hundred thousand plus five', '2,300,005.'], ['one point five times three', '4.5.'], ['two and three quarters times four', '11.'], ['one hundred twenty divided by four', '30.'],
    ['What is two hundred and fifty thousand divided by ten?', '25,000.'], ['a hundred and fifty thousand times two', '300,000.'], ['three hundred sixty five thousand divided by five', '73,000.'], ['a hundred and twenty million divided by four', '30,000,000.'], ['What’s ten percent of two hundred and fifty thousand?', '25,000.']]) assert.equal(sum(q), a, q);
  // This "and" could be a plus or belong to the number.
  for (const q of ['What’s 100 and 20 divided by 4?', 'What’s five and six times two?']) assert.equal(sum(q), undefined, q);
  assert.deepEqual(['two hundred and fifty', 'a thousand and one', 'twenty twenty', 'five and six', 'two three'].map(number), [250, 1001, null, null, null]);
  assert.deepEqual(['nine hundred and ninety nine thousand nine hundred and ninety nine', 'two million three hundred and fifty thousand', 'Three Hundred And Sixty Five Thousand'].map(number), [999999, 2350000, 365000]);
  assert.deepEqual(['two hundred and five hundred', 'two hundred five hundred thousand', 'a hundred and a thousand', 'five and two hundred and fifty thousand'].map(number), [null, null, null, null], 'two numbers');
});

test('listens for what is on screen first, and for 80 names at most', () => {
  const many = Array.from({ length: 300 }, (_, i) => ({ name: `Program Zet${i}` }));
  const words = vocabulary({ apps: [...many, { name: 'Adobe Photoshop 2026' }, { name: 'Uninstall Zork' }], windows: ['Q3 budget.xlsx - Excel', 'Inbox (4) - dana@example.com - Gmail - Google Chrome'], tabs: ['Cheap flights to Lisbon - Skyscanner', 'Call 555 1234 567 <now>\n'], recent: ['Figma'] });
  assert.ok(words.length === 80 && words[0] === 'Bob' && words[1] === 'Figma');
  for (const w of ['Excel', 'Q3 budget', 'Skyscanner', 'Photoshop', 'Gmail']) assert.ok(words.indexOf(w) > 0 && words.indexOf(w) < 20, `${w}: ${words.slice(0, 20)}`);
  assert.ok(!/@|555|[<>\n]|Uninstall/.test(words.join('|')), 'no addresses, numbers or anything the transcriber refuses');
  assert.equal(new Set(words.map((w) => w.toLowerCase())).size, 80);
  const secret = vocabulary({ windows: ['Divorce lawyer consultation and 1 more page - [InPrivate] - Microsoft Edge', 'Zurich clinic — Mozilla Firefox Private Browsing', 'New Incognito Tab - Google Chrome', 'Lisbon trip - Obsidian'] });
  assert.deepEqual(secret, ['Bob', 'Obsidian', 'Lisbon trip'], 'nothing from private windows');
});

test('the very first sentence is as quick as the tenth', async (t) => {
  // In a process of its own, as this one has made everything ready long ago.
  const took = (warm) => Number(execFileSync(process.execPath, ['-e', `
    const { brain, world } = require('./test/corpus/world'), local = require('./src/main/local'), quick = require('./src/main/quick'), apps = require('./src/main/apps');
    const env = brain({ local, quick, apps }).env(world(), null);
    if (${warm}) local.rehearse(env);
    setTimeout(() => { const t = process.hrtime.bigint(); for (const s of ['Open Spotify', 'Close this tab', 'Look up cheap flights']) { local.planEarly(s, env); local.plan(s, env); } console.log(Number(process.hrtime.bigint() - t) / 1e6); }, ${warm ? 2500 : 0});`], { cwd: path.join(__dirname, '..'), encoding: 'utf8' }));
  const [cold, warm] = [took(false), took(true)];
  t.diagnostic(`the first three sentences together: ${cold.toFixed(0)} ms without a rehearsal, ${warm.toFixed(1)} ms with one`);
  assert.ok(warm < cold / 4, `${cold} and ${warm} ms`);
});

test('nor does the first number, unit or city hold him up', async (t) => {
  // With everything a sentence goes through in session.js, each in a process of its own, and warm only once the rehearsal is over.
  // Counted in the processor's time, as other tests keep the machine busy meanwhile.
  const first = (say, warm) => new Promise((done, failed) => execFile(process.execPath, ['-e', `
    const { brain, world } = require('./test/corpus/world'), local = require('./src/main/local'), quick = require('./src/main/quick'), { facts } = require('./src/main/facts'), apps = require('./src/main/apps');
    const env = brain({ local, quick, apps }).env(world(), null), others = [quick.smallTalk, quick.sums, quick.weatherQuestion, quick.isQuestion, local.isUnfinished, (t) => facts(t)];
    const measure = () => { const t = process.cpuUsage(); for (const fn of [local.planEarly, ...others, local.plan]) fn(${JSON.stringify(say)}, env); console.log(process.cpuUsage(t).user / 1000); };
    let over = null;
    if (${warm}) local.rehearse(env, [...others, () => { clearTimeout(over); over = setTimeout(measure, 700); }]);
    if (!${warm}) measure();
    else over = setTimeout(measure, 20000);`], { cwd: path.join(__dirname, '..'), encoding: 'utf8' }, (err, out) => (err ? failed(err) : done(Number(out)))));
  await Promise.all(['Turn the volume to thirty five', 'What is two hundred and ten divided by three', 'What time is it in Madrid', 'How many grams in an ounce'].map(async (say) => {
    const cold = await first(say, false);
    let warm = await first(say, true);
    if (warm >= cold / 12) warm = Math.min(warm, await first(say, true)); // tidying up memory may have come in between
    t.diagnostic(`${say}: ${cold.toFixed(0)} ms without a rehearsal, ${warm.toFixed(1)} ms with one`);
    assert.ok(warm < cold / 12, `${say}: ${cold} and ${warm} ms`);
  }));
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
  r.input.showForeground = (how, id) => {
    r.log.push(`${how} ${id}`);
    if (how === 'minimize') r.input.windows = r.input.windows.map((w) => (w.id === id ? { ...w, front: false, minimized: true } : w));
  };
  await r.talk.start();
  r.tell = async (text) => {
    r.log.length = 0;
    await r.talk.submit(text, { spoken: true });
    return r.log;
  };
  return r;
}

test('what leans on the sentence before counts for half a minute, unless he is named', () => {
  const { env } = brain(kit);
  const said = (after, say, ago, scene = '') => {
    const { steps } = plan(after, env(world(), null));
    return plan(say, env(world(scene), { steps, text: after, at: Date.now() - ago * 1000 })).steps.map(show).join(' > ');
  };
  for (const [after, say, now, scene] of [
    ['Search YouTube for cats', 'On Amazon', 'search amazon: cats'], ['Search YouTube for cats', 'What about Reddit?', 'search reddit: cats'], ['Search YouTube for cats', 'Same on eBay', 'search ebay: cats'], ['Search YouTube for cats', 'Same in Firefox', 'search youtube: cats in firefox'], ['Open YouTube', 'In Edge', 'site youtube in edge'],
    ['Close this tab', 'Bring it back', 'ctrl+shift+t'], ['Close this tab', 'Open it again', 'ctrl+shift+t'], ['Minimise everything', 'Put it back', 'win+shift+m'], ['Show the desktop', 'Bring them back', 'win+d'],
    ['Switch to Word', 'Switch back', 'alt+tab', 'word'], ['Switch to Word', 'Go back to where I was', 'alt+tab', 'word'], ['Switch to Word', 'Put it on the left', 'win+left', 'word'], ['Switch to Word', 'Hide it', 'minimize Word', 'word'],
    ['Open YouTube', 'Look for a parking spot', 'search youtube: a parking spot', 'youtube'],
  ]) {
    assert.equal(said(after, say, 20, scene), now, say);
    assert.equal(said(after, say, 40, scene), '', `${say}, to somebody in the room`);
    assert.equal(said(after, `Bob, ${say}`, 40, scene), now, `Bob, ${say}`);
  }
  // These say what is wanted by themselves, however long ago that was.
  assert.equal(said('Open YouTube', 'Search for lofi beats', 100, 'youtube'), 'search youtube: lofi beats');
  assert.equal(said('Close this tab', 'Undo that', 100), 'ctrl+shift+t');
  // With something else in front by now, that is what is meant.
  assert.equal(said('Switch to Word', 'Minimise it', 100, 'slack'), 'minimize');
  // What is no search at any other time is none on a page that can search either.
  for (const say of ['Look up, he’s here', 'Look up the sum of that column', 'Look up there']) assert.equal(said('Open YouTube', say, 5, 'youtube'), '', say);
  assert.equal(plan('Open YouTube and look for lofi beats', env(world(), null)).steps.map(show).join(), 'search youtube: lofi beats');
});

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
  assert.equal(r.captions.at(-1), 'Zoomed to about 150%');
  assert.deepEqual(plan('Make that bold', r.talk.env).steps, [], 'there is no bold on YouTube');
  r.input.windows = [{ id: 7, title: 'News — Mozilla Firefox', exe: 'firefox', front: true }];
  assert.equal((await r.tell('Zoom to 150 percent')).length, 5, 'Firefox takes a step more: 110, 120, 133, 150');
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
  // A quarter of a minute on, "close it" may be about the door, unless he is named. With something else in front it is that.
  const later = (say, ms) => {
    r.talk.last.at -= ms;
    return local.plan(say, r.talk.env).steps.map((s) => s.kind).join();
  };
  r.input.windows = [CHROME, WORD, ...NOTES]; // it is opened again
  await r.tell('Switch to Word');
  r.talk.seen = null;
  assert.deepEqual([later('Close it', 15000), later('Bob, close it', 0)], ['', 'close']);
  r.input.windows = r.input.windows.map((w) => ({ ...w, front: w.id === CHROME.id }));
  r.talk.seen = null;
  assert.equal(later('Bob, close it', 0), '');
  // The same goes for what people say all day.
  await r.tell('Scroll down');
  assert.deepEqual([later('Again?', 0), later('Can you do that again?', 0), later('More', 20000)], ['', 'scroll', 'scroll']);
  for (const say of ['More', 'Up', 'Again', 'Keep going', 'Too much']) assert.equal(later(say, 11000), '', say);
  assert.equal(later('Again please Bob', 0), 'scroll');
  await r.tell('Search YouTube for cats');
  assert.deepEqual(await r.tell('Same in Chrome'), ['browser chrome https://www.youtube.com/results?search_query=cats']);
  await r.tell('Switch to Notepad');
  assert.deepEqual(await r.tell('No, the other one'), ['focus 4']);
  assert.deepEqual(await r.tell('Minimise this window'), ['minimize 4']);
  assert.deepEqual(await r.tell('Bring it back'), ['focus 4']);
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
  for (const t of ['Open Spotify and never mind', 'Open Spotify and then never mind', 'Open Spotify but forget it']) {
    assert.deepEqual(await r.tell(t), [], t);
    assert.equal(r.captions.at(-1), 'Okay, I’ll leave it.', t);
  }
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
  // Teams has settings for sound as well as Windows.
  r.input.windows = [{ id: 8, title: 'Weekly sync | Microsoft Teams', exe: 'ms-teams', front: true }];
  assert.deepEqual(await r.tell('Open the audio settings'), []);
  await r.idle();
  assert.match(r.lastText(), /may be settings of ms-teams itself, or else ms-settings:sound of Windows/);
  assert.deepEqual(await r.tell('Open the Windows audio settings'), ['launch Sound settings']);
});

test('the names to listen for follow what is open, and go out only when somebody speaks to him', async (t) => {
  const r = await ready(t, [CHROME]);
  const told = [];
  r.talk.stt.configure = ({ keywords }) => told.push(keywords);
  const speak = (ends = true) => {
    r.talk.seen = null;
    r.talk.speechStart();
    if (ends) r.talk.speechEnd(false);
  };
  await r.talk.listen();
  assert.ok(!told[0].includes('Lofi beats'), 'nobody has said anything yet');
  speak();
  assert.ok(told[1].includes('Lofi beats') && !told[1].includes('Figma'));
  speak();
  assert.equal(told.length, 2, 'nothing new');
  r.input.windows = [{ id: 9, title: 'Homepage draft – Figma', exe: 'figma', front: true }];
  r.talk.stt.turns.push({ text: 'Open the' });
  speak();
  assert.equal(told.length, 2, 'not while an earlier sentence is being written down');
  r.talk.stt.reset();
  speak();
  assert.ok(told[2].indexOf('Figma') > 0 && told[2].indexOf('Figma') < 4);
});

test('muted, he keeps to himself what is open', async (t) => {
  const r = await ready(t, [CHROME]);
  const told = [];
  r.talk.stt.ws = { readyState: 1, send: (m) => told.push(m), close() {} };
  r.talk.speechStart();
  r.talk.speechEnd(false);
  assert.match(told.find((m) => /session\.update/.test(m)), /Lofi beats/);
  r.talk.muted = true; // the button for the microphone
  told.length = 0;
  r.input.windows = [{ id: 9, title: 'Divorce lawyer consultation - Obsidian', exe: 'obsidian', front: true }];
  r.talk.seen = null;
  r.talk.attune();
  await sleep(20);
  assert.equal(told.length, 0);
  r.talk.stt.sendConfig(); // the line dropped and is back
  assert.ok(!/Lofi|Divorce/.test(told.join()));
  r.talk.muted = false;
  r.talk.attune();
  assert.match(told.at(-1), /Divorce/);
  r.talk.stt.ws = null;
});

test('what is said about a new window waits for that window, and a stop ends the wait', async (t) => {
  const r = await ready(t, [CHROME]);
  r.talk.apps.find = (n) => (/^calculator$/i.test(n) ? { name: 'Calculator' } : null);
  const opens = (ms) => setTimeout(() => (r.input.windows = [CHROME, { id: 5, title: 'Calculator', exe: 'calculatorapp' }]), ms);
  for (const [say, did] of [['Open Calculator and move it to the other screen', 'key win+shift+right'], ['Open Calculator and minimise it', 'minimize 5'], ['Open Calculator and put it on the left', 'key win+left']]) {
    r.input.windows = [CHROME];
    opens(250);
    assert.deepEqual(await r.tell(say), ['launch Calculator', 'focus 5', did], say);
  }
  r.input.windows = [CHROME];
  opens(250);
  const job = r.tell('Open Calculator and put it on the left');
  await sleep(120);
  r.talk.stopEverything();
  await job;
  await sleep(300);
  assert.deepEqual(r.log, ['launch Calculator']);
  // The same while he finds out where the cursor is, or which tabs there are.
  r.input.windows = [{ ...WORD, front: true }, { ...CHROME, front: false }];
  const slowly = (value) => () => sleep(80).then(() => value);
  r.uia.focusedIsEditable = slowly(true);
  r.uia.tabs = slowly([{ name: 'Recipe', x: 5, y: 5 }, { name: 'News', x: 9, y: 5 }]);
  for (const say of ['Delete that line', 'Close the news tab']) {
    const busy = r.tell(say);
    await sleep(40);
    r.talk.stopEverything();
    await busy;
    await sleep(100);
    assert.deepEqual(r.log, [], say);
  }
});

test('one sentence looks at the windows once, however long that takes', async (t) => {
  const r = await ready(t, [CHROME]);
  const list = r.input.listWindows.bind(r.input);
  let looks = 0;
  r.input.listWindows = () => {
    looks++;
    for (const end = Date.now() + 80; Date.now() < end; );
    return list();
  };
  assert.deepEqual(await r.tell('Switch to nowhere at all'), []);
  assert.ok(looks <= 2, `${looks} times`);
});

test('a key that deletes or confirms is not waved through because it comes in threes', async (t) => {
  const r = await ready(t, [{ id: 6, title: 'Downloads - File Explorer', exe: 'explorer', front: true }]);
  r.input.title = 'Downloads - File Explorer';
  const until = async (n) => {
    for (let i = 0; i < 100 && r.questions.length < n; i++) await sleep(5);
    assert.equal(r.questions.length, n);
  };
  let job = r.tell('Press delete three times');
  await until(1);
  assert.match(r.questions[0].question, /^Delete 3 files/);
  assert.deepEqual(r.log, []);
  r.agent.answer(true);
  assert.deepEqual(await job, ['key delete', 'key delete', 'key delete']);
  // The second Enter lands on another button than the first.
  r.input.title = 'Setup';
  r.input.onKey = () => (r.uia.name = 'Delete everything');
  job = r.tell('Press enter three times');
  await until(2);
  assert.deepEqual(r.log, ['key enter']);
  r.agent.answer(false);
  assert.deepEqual(await job, ['key enter']);
});

test('says what he cost', async (t) => {
  const r = await ready(t, [CHROME]);
  spending({ talk: r.talk, agent: r.agent });
  await r.tell('What have you cost so far?');
  assert.equal(r.captions.at(-1), 'Nothing so far.');
  r.talk.addCost(0.043, true);
  await r.tell('Scroll down');
  await r.tell('And how much did that cost?');
  assert.equal(r.captions.at(-1), 'Nothing. I did that on this PC without asking OpenAI. Since you woke me it’s about 4 cents, speech included.');
  assert.equal(r.requests.length, 0);
});

test('says what a day cost, over all the times he was awake, and what it went on', async (t) => {
  const r = await ready(t, [CHROME]);
  const purse = { view: () => ({ today: 0.12, month: 1.4 }), where: () => [{ kind: 'think', usd: 0.07 }, { kind: 'listen', usd: 0.04 }, { kind: 'speak', usd: 0.01 }] };
  spending({ talk: r.talk, agent: r.agent, parts: { start: { purse } } });
  const ask = async (q) => (await r.tell(q), r.captions.at(-1));
  assert.equal(await ask('How much have you cost me today?'), 'Today it’s about 12 cents: about 7 cents for thinking and looking at the screen and about 4 cents for hearing you, and the rest for smaller things.');
  assert.match(await ask('How much have I spent on you this month?'), /^This month it’s about \$1\.40/);
  assert.match(await ask('Where does my money go?'), /^In the last seven days it’s about 12 cents: about 7/);
  assert.equal(r.requests.length, 0);
});

test('what is made of the same words is worked out once, and does not pile up', () => {
  const { remembered } = require('../src/main/later');
  let made = 0;
  const low = remembered((t) => (made++, t.toLowerCase()), 3);
  assert.deepEqual([low('Open Word'), low('Open Word'), made], ['open word', 'open word', 1]);
  for (const t of ['A', 'B', 'C', 'D']) low(t); // more than are kept: all are forgotten, and it begins again
  assert.deepEqual([low('Open Word'), made], ['open word', 6]);
  const long = 'A letter '.repeat(100);
  assert.equal(low(long), low(long));
  assert.equal(made, 7, 'every part of him asks for the same one');
  low(`${long}.`);
  low(long);
  assert.equal(made, 9, 'of long texts only the last is kept');
  assert.equal(low(''), '');
});
