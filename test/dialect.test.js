'use strict';
// Everyday English of many places, trade words and the words they teach him: what is understood on the PC, and what stays as it was said.
process.env.TZ = 'America/Toronto';
const test = require('node:test');
const assert = require('node:assert');
const dialect = require('../src/main/dialect');
const { times, twoTimes } = require('../src/main/dialect/time');
const { spell } = require('../src/main/dialect/spell');
const { ways } = require('../src/main/dialect/ways');
const { vocabulary } = require('../src/main/hearing');
const { expects } = require('../src/main/dialect/trades');
const { everyone } = require('./all-parts');
const { CORPORA, measure, bench } = require('./dialect-bench');

const NOW = new Date(2026, 5, 10, 11); // a Wednesday
const first = (s, about) => dialect.readings(s, { now: NOW, ...about });

test('times of a place or a trade become ones that the task list knows', () => {
  for (const [said, is] of [
    ['this arvo', 'this afternoon'], ['in a fortnight', 'in 14 days'], ['a week on Friday', 'in 9 days'], ['Friday week', 'in 9 days'], ['Wednesday week', 'in 14 days'], ['tomorrow week', 'in 8 days'],
    ['EOD tomorrow', 'tomorrow at 5 pm'], ['by close of business', 'at 5 pm today'], ['at 1430 hours', 'at 14:30'], ['at gone nine', 'at nine'], ['quarter till six', 'quarter to six'],
  ]) assert.equal(times(said, NOW), is, said);
  for (const same of ['the EOD report', 'the COB figures are wrong', 'at 2050 dollars', 'arrival at gate 1430']) assert.equal(times(same, NOW), same);
});

test('“half seven” is half past, and is only a question for who also speaks a language where it is not', () => {
  assert.equal(twoTimes('wake me at half seven', ['en-GB']), null);
  const both = twoTimes('wake me at half seven', ['en-GB', 'de-DE']);
  assert.deepEqual([both.late.text, both.early.text], ['wake me at 7:30', 'wake me at 6:30']);
  assert.equal(twoTimes('wake me at half one', ['nl']).early.says, '12:30');
  for (const no of ['half past seven', 'half an hour', 'cut it in half', 'half a dozen']) assert.equal(twoTimes(no, ['de']), null, no);
});

test('names, quotes, and what is to be typed, written, sent or explained are left alone', () => {
  for (const s of ['type bin that', 'write chuck it in the bin', 'reply that I’m chuffed', 'translate bin that into Spanish', 'what does bin that mean', 'say “shut that window”', 'tell Dana to shut that window', 'why is it called a rubber', 'make this sound more Australian', 'the word arvo']) {
    assert.deepEqual(first(s), [], s);
    assert.deepEqual(dialect.sure(s, { now: NOW }), [], s);
  }
  for (const s of ['call de Vries', 'open da Vinci', 'email Tae']) assert.equal(spell(s).slice(5), s.slice(5));
  // What a reminder is to say stays as they said it; when it is due does not.
  assert.ok(first('mind me the morn tae get ma da a wee cake').includes('remind me tomorrow to get ma da a wee cake'), JSON.stringify(first('mind me the morn tae get ma da a wee cake')));
});

test('letters that stand for something, artists and what goes on a list are no dialect; dialect still is', async (t) => {
  for (const s of ['Add VAT to the invoice', 'Restart the WAN port', 'Open the MSG file', 'Play Sam Smith', 'play Sam Cooke', 'play sam smith songs', 'Cal Newport is on', 'Cal is late', 'Wan Chai', 'the vat return for June']) assert.equal(spell(s), s);
  for (const [said, is] of [['play sam music', 'play some music'], ['I wan some music', 'I want some music'], ['close dat wan', 'close that one'], ['Vat time is it', 'What time is it'], ['Vat is the veather', 'What is the weather'], ['gimme the vol', 'give me the volume'], ['whats on my cal tmrw', 'whats on my calendar tomorrow'], ['GIMME THE VOL', 'Give me THE volume']]) assert.equal(spell(said), is);
  const b = await bench(t), { talk } = b;
  const read = (text) => { Object.assign(talk, { last: null, held: null, answered: null, said: null }); return talk.reading(talk.heardAs(text).text).text; };
  for (const s of ['Play Sam Smith', 'Add VAT to my list', 'Add MSG to the shopping list']) assert.equal(read(s), s);
  assert.equal(read('add ting to the list'), 'add ting to my list', 'what is to stand there is theirs');
  assert.match(read('gimme some music'), /^play some music/);
  assert.match(read('finna turn it up'), /^turn the volume up/);
});

test('no reading makes something risky of a sentence that did not order it', () => {
  const risky = /^(?:close|quit|force|shut|turn off|restart|put the computer|lock|delete|empty|send|buy|pay)\b/i;
  for (const s of ['the boss shut that window yesterday', 'she binned that file', 'should I shut this window', 'don’t close that tab', 'never bin that', 'gonnae no shut that window', 'dinnae shut the tab', 'don’t you dare bin that', 'if I shut the computer down will I lose it', 'the wifi cut off', 'I closed the tab', 'he told me to lock the computer', 'we need to get rid of the tab in the spreadsheet', 'put it to bed', 'close to the window', 'lock in the price', 'kill time', 'leave the tab open', 'bin day is tomorrow', 'my computer keeps shutting down', 'he finna close the shop', 'y’all closing the shop'])
    for (const r of [...first(s), ...dialect.sure(s, { now: NOW })]) assert.doesNotMatch(r, risky, `${s} -> ${r}`);
  // An order stays one.
  assert.ok(first('ta-ra then, lock the PC up').some((r) => /^lock the/.test(r)));
  assert.equal(ways('pull the plug on the wifi')[0].text, 'turn off the wifi');
});

test('words that they have taught him are put in, and only there', () => {
  const terms = [{ says: 'numbers page', means: 'Excel' }, { says: 'home time', means: 'lock the computer' }];
  assert.ok(first('open the numbers page', { terms }).includes('open Excel'));
  assert.deepEqual(dialect.sure('home time', { terms }), ['lock the computer']);
  assert.ok(!first('is it home time yet', { terms }).some((r) => /^lock/.test(r)));
  assert.deepEqual(first('type the numbers page', { terms }), []);
});

test('the transcriber is told of their words, and of the trade of the program in front', () => {
  const list = vocabulary({ terms: ['board pack'], trade: expects('Q3 - Excel'), windows: ['Q3 - Excel'] });
  assert.ok(list.includes('board pack') && list.includes('accrual') && list.length <= 80);
  assert.deepEqual(expects('Holiday photos'), []);
});

test('teaching a word, using it, asking for it and forgetting it', async (t) => {
  const b = await everyone(t), say = async (s) => { const r = await b.route(s); return { who: r.who, said: { answer: String(r.said?.answer ?? r.said) } }; };
  b.apps.list = [{ name: 'Excel', cmd: ['x'] }];
  assert.match((await say('at work the numbers page means Excel')).said.answer, /^Got it\. When you say the numbers page, you mean Excel\.$/);
  assert.equal(b.talk.reading('open the numbers page').text, 'open Excel');
  assert.match((await say('what words have I taught you')).said.answer, /“numbers page” means Excel|“the numbers page” means Excel/);
  const lore = b.agent.lore.map((f) => f({ texts: ['make a chart from the numbers page'], fresh: true, app: '' })).join(' ');
  assert.match(lore, /numbers page/);
  // Another meaning takes the place of the first.
  await say('by the numbers page I mean Word');
  assert.deepEqual(b.parts.terms.all().map((x) => x.means), ['Word']);
  assert.match((await say('forget what the numbers page means')).said.answer, /just a word again/);
  assert.equal(b.parts.terms.all().length, 0);
  // On the page "What I've learned" it can be forgotten and brought back.
  await say('at work the pack means Excel');
  const { view } = b.parts.learned.inside, [w] = view().words;
  assert.deepEqual([w.words, w.thing], ['pack', 'Excel']);
});

test('he asks once which hour “half seven” is, and goes by the answer', async (t) => {
  const b = await everyone(t);
  const { settings } = b.agent, { get } = settings, kept = {};
  Object.assign(settings, { get: (k) => (k in kept ? kept[k] : get(k)), set: (o) => Object.assign(kept, o) });
  b.talk.languages = () => ['en-GB', 'de-DE'];
  const asked = [];
  b.talk.on('caption', (c) => c.kind === 'ask' && asked.push(c.text));
  await b.talk.submit('set an alarm for half seven');
  assert.deepEqual(asked, ['Did you mean 7:30 or 6:30?']);
  await b.talk.submit('6:30');
  assert.equal(kept.halfHour, 'early');
  assert.ok(b.list.items.some((x) => x.alarm && [390, 1110].includes(x.when?.times[0])), JSON.stringify(b.list.items)); // minutes after midnight
  await b.talk.submit('set an alarm for half nine');
  assert.equal(asked.length, 1);
});

test('both corpora go where they should, and nothing is wrongly caught', async (t) => {
  assert.ok(CORPORA.tuned.length >= 300 && CORPORA.held.length + CORPORA.fresh.length >= 300);
  const b = await bench(t);
  for (const [name, least] of [['tuned', 0.94], ['held', 0.86], ['fresh', 0.8]]) {
    const list = CORPORA[name], { wrong, caught } = await measure(b, list), n = list.filter((r) => r.means).length;
    assert.deepEqual(caught.map((c) => c.row.said).filter((x) => !/^(?:rephrase bung|write down she)/.test(x)), []); // these go to the lists and the notes without this as well
    assert.ok((n - wrong.length) / n >= least, `${name}: ${n - wrong.length} of ${n}`);
  }
});
