'use strict';
// Which sentences are marked: how a text is cut, the limit of a tenth, what is asked once and kept, and what is said to it.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { sentences } = require('../src/main/marker/sentences');
const { checked, pick, share } = require('../src/main/marker/choose');
const { ranked, kindOfText } = require('../src/main/marker/local');
const { build } = require('../src/main/marker/request');
const { choose, packed } = require('../src/main/marker/engine');
const { keeper } = require('../src/main/marker/keep');
const { understand } = require('../src/main/marker/voice');

const LEASE = [
  { kind: 'h', text: 'Lease of a workshop' },
  { kind: 'p', text: 'The landlord lets the workshop at 4 Mill Lane to the tenant from 1 May. The rent is 640 crowns a month and is due on the third working day. The parties have looked at the rooms together, and both think that they are in good order.' },
  { kind: 'p', text: 'The lease runs for two years. It renews by itself for another year unless one party gives notice three months before the end. The walls are white, and the floor is made of oak, which was laid in the spring of last year by a local firm.' },
  { kind: 'p', text: 'The tenant pays for repairs up to 300 crowns each. The landlord is not liable for tools that are stolen, e.g. from the yard. In the yard there is room for two cars, and there is a tap that everybody in the house may use for watering the plants.' },
  { kind: 'p', text: 'Keys are handed over on the first day. There are three of them, and each has a number. The house was built long ago, and a small brook runs behind it, where the children of the neighbors like to play on warm days in the summer.' },
];

test('Sentences are cut where they end, and not at “e.g.”, initials or numbers', () => {
  const cut = (s) => sentences([s]).list.map((x) => x.text);
  assert.deepEqual(cut('He paid No. 5 at 3 p.m. in cash, e.g. for bread. Dr. A. Weber saw it. "Was it dear?" she asked.'), ['He paid No. 5 at 3 p.m. in cash, e.g. for bread.', 'Dr. A. Weber saw it.', '"Was it dear?" she asked.']);
  assert.deepEqual(cut('Version 2.5 costs 3.40 more. (It was “GO HOME!” that did it.) Fine.'), ['Version 2.5 costs 3.40 more.', '(It was “GO HOME!” that did it.)', 'Fine.']);
  assert.deepEqual(cut('Der Preis gilt z.B. für Mai. Danach steigt er.'), ['Der Preis gilt z.B. für Mai.', 'Danach steigt er.']);
  assert.deepEqual(cut('水車は直される。費用は高い。'), ['水車は直される。', '費用は高い。']);
});

test('A clause that runs on for ever is cut at its own stops, and every piece knows its place', () => {
  const text = 'The tenant shall (a) keep the rooms clean and warm in every season of the year and report any damage at once to the landlord; (b) not let the rooms to anybody else without the written consent of the landlord, which may be refused; and (c) return all keys on the last day of the lease before noon, clean and complete.';
  const { list } = sentences([text]);
  assert.equal(list.length, 3);
  for (const s of list) assert.equal(text.slice(s.s, s.e), s.text);
});

test('Never more than a tenth of the words, whatever the model says', () => {
  const { list, words } = sentences(LEASE), all = list.filter((s) => !s.head).map((s) => [s.n, 'main']);
  for (const level of ['less', 'normal', 'more', 'nonsense']) assert.ok(share(pick(checked({ marks: all }, list), list, words, { level }), list, words) <= 0.1, level);
  assert.ok(share(pick(checked({ marks: all }, list), list, words, { only: 'main' }), list, words) <= 0.1);
});

test('“More” only adds, and “less” only takes away', () => {
  const { list, words } = sentences(LEASE), all = checked({ marks: [6, 3, 8, 12, 5, 10].map((n) => [n, 'main']) }, list), at = (level) => new Set(pick(all, list, words, { level }).map((m) => m.n));
  assert.ok(at('less').isSubsetOf(at('normal')) && at('normal').isSubsetOf(at('more')));
});

test('What comes back is checked: numbers that are not there, headings, doubles and kinds that nobody knows', () => {
  const { list } = sentences(LEASE);
  assert.deepEqual(checked({ marks: [[2, 'main'], [2, 'against'], [1, 'main'], [999, 'main'], ['3', 'main'], [4, 'boss'], [5, 'answer'], [4, 'number'], null] }, list), [{ n: 2, kind: 'main' }, { n: 5, kind: 'main' }, { n: 4, kind: 'main' }]);
  assert.equal(checked([[5, 'answer']], list, { purpose: 'How long?' })[0].kind, 'answer');
  assert.throws(() => checked({ marks: 'all' }, list));
});

test('Without the model he finds what binds in a contract', () => {
  const cut = sentences(LEASE);
  assert.equal(kindOfText(LEASE, cut.words), 'contract');
  const top = ranked(cut, LEASE).slice(0, 4).map((m) => cut.list[m.n - 1].text).join(' ');
  assert.match(top, /three months before the end/);
  assert.match(top, /not liable/);
  const { n, kind } = ranked(cut, LEASE, 'Who pays for repairs?')[0];
  assert.deepEqual([cut.list[n - 1].text, kind], ['The tenant pays for repairs up to 300 crowns each.', 'answer']);
});

test('The text goes out once with the purpose, secrets stay here, and only numbers come back', async () => {
  const asked = [], blocks = [...LEASE, { kind: 'p', text: 'The password is Mill-1884-lane. Ask for Maria at the gate.' }];
  const ask = async (instructions, payload) => { asked.push({ instructions, payload }); return { marks: [[6, 'answer'], [8, 'against'], [3, 'number'], [15, 'main']] }; };
  const got = await choose({ blocks, purpose: 'How do I get out of it?', title: 'Lease' }, { ask });
  assert.equal(asked.length, 1);
  assert.equal(asked[0].payload.purpose, 'How do I get out of it?');
  assert.match(asked[0].payload.sentences[0], /^1 h Lease/);
  assert.doesNotMatch(JSON.stringify(asked[0].payload), /1884/);
  assert.equal(got.by, 'model');
  assert.deepEqual(got.views.answer, [6]);
  assert.ok(got.share('more') <= 0.1);
  const { list } = sentences(blocks);
  for (const [b, s, e, , , n] of packed(got)) assert.equal(blocks[b].text.slice(s, e), list[n - 1].text);
});

test('If the model cannot be asked or answers nonsense, the PC chooses, and says why', async () => {
  const got = await choose({ blocks: LEASE, where: 'x' }, { ask: async () => { throw Error('The line is down.'); }, keep: { find: () => null, add: () => assert.fail('kept a stopgap') } });
  assert.deepEqual([got.by, got.why], ['pc', 'The line is down.']);
  assert.equal((await choose({ blocks: LEASE }, { ask: async () => ({ marks: [] }) })).by, 'pc');
  await assert.rejects(choose({ blocks: [{ kind: 'p', text: 'Too short to mark.' }] }), { short: true });
});

test('Coming back is free until the text changes, and no word of it is written down', async () => {
  let kept = {}, asked = 0;
  const keep = keeper({ read: () => structuredClone(kept), put: (v) => { kept = v; } }, { owner: () => 'me' });
  const ask = async () => { asked++; return { marks: [[6, 'against'], [3, 'number']] }; };
  const go = (blocks, more) => choose({ blocks, where: 'https://a.example/lease', about: { name: 'Lease' }, ...more }, { ask, keep });
  const first = await go(LEASE), again = await go(LEASE);
  assert.deepEqual([asked, again.free, again.views], [1, true, first.views]);
  assert.doesNotMatch(JSON.stringify(kept), /crowns|tenant|a\.example/);
  // A counter that has gone on is not another text.
  assert.equal((await go([...LEASE, { kind: 'p', text: 'Read 31 times.' }])).free, true);
  await go(LEASE.with(2, { kind: 'p', text: 'The lease runs for ten years and cannot be ended early by the tenant, whatever happens. The landlord may end it at any time within a week, without a reason. The rent goes up by a tenth every single year.' }));
  assert.equal(asked, 2);
  await go(LEASE, { purpose: 'Can I leave early?' });
  assert.equal(asked, 3, 'another purpose is another question');
  assert.deepEqual(keep.list().map((k) => k.name), ['Lease', 'Lease']);
  keep.drop(keep.list()[0].id);
  assert.equal(keep.list().length, 1);
  keep.drop();
  assert.deepEqual(keep.list(), []);
});

test('A book goes along as far as it fits, and that is known', () => {
  const cut = sentences(Array.from({ length: 900 }, (_, i) => `This is sentence number ${i} of a very long book, and it is here only to fill up the pages, as many sentences in long books are.`));
  assert.ok(build(cut).sent < cut.list.length);
  assert.ok(JSON.stringify(build(cut).payload).length < 110000);
});

test('What is said to have something marked', () => {
  const yes = {
    'Mark the sentences that matter': '', 'Bob, please highlight the important parts': '', 'mark what matters here': '', "Highlight what's important in this article": '', 'mark the key points on this page': '',
    'Show me the sentences that matter in what I am reading': '', 'underline the most important sentences in this contract': '', 'mark the main points for me': '',
    'mark the sentences that matter for my decision to rent': 'my decision to rent', 'Mark what matters if I want to cancel early': 'I want to cancel early', "highlight the important bits, I want to know who pays for repairs": 'who pays for repairs',
    'mark everything about the notice period': 'the notice period', 'highlight the sentences that say how much it costs': 'how much it costs', 'mark the passages that explain the method in this paper': 'the method',
  };
  for (const [said, purpose] of Object.entries(yes)) assert.deepEqual(understand(said), { act: 'mark', purpose, only: '' }, said);
  assert.equal(understand('mark the risks in this contract').only, 'against');
  assert.equal(understand('highlight the numbers and dates').only, 'number');
  assert.deepEqual(understand('Mark the sentences that matter in lease.pdf and save them in a copy'), { act: 'mark', purpose: '', only: '', file: 'lease.pdf', copy: true });
  assert.deepEqual(understand('save the marks in a copy'), { act: 'save' });
});

test('What is said to the marks, and what is not meant for them', () => {
  const act = (s, active) => understand(s, { active })?.act;
  for (const [said, want] of Object.entries({ 'less': 'less', 'more please': 'more', 'only the risks': 'against', 'just the numbers': 'number', 'read me the marks': 'read', 'read them to me': 'read', 'copy the marks': 'copy', 'next': 'next', 'the previous one': 'back', 'clear the marks': 'clear', 'all of them again': 'normal', 'show all marks': 'normal' })) assert.equal(act(said, true), want, said);
  for (const said of ['less', 'more please', 'only the risks', 'next', 'read them to me', 'copy them']) assert.equal(act(said, false), undefined, said);
  for (const said of ['copy the marks', 'read me the marks', 'fewer marks', 'next mark', 'marks away']) assert.ok(act(said, false), said);
  for (const said of ['mark this mail as read', 'highlight the word budget', 'mark it as done', 'highlight "important" on this page', 'mark row 5 red', 'highlight the first paragraph', 'bookmark this page', 'mark the task as important', 'show me the main street in Berlin', 'find the key', 'find the important file', 'show me the most important news', 'highlight the total in yellow', 'mark my calendar for Monday', 'show me the numbers']) assert.equal(act(said, false), undefined, said);
});
