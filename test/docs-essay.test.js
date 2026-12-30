'use strict';
// "Write my essay into this Google Doc" while the user works in a window of their own: 1,200 words with headings,
// citations and the list of the sources, in a pretend Google Docs in a real browser (docs-page.js), with somebody else
// writing in it, slow saving, and the cursor moved away in the middle.
const { program, open, sleep, until } = require('./docs-page');
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/main/office/essay');

const skip = process.platform === 'win32' ? 'it replaces the keyboard of Windows' : program() ? false : 'no browser to test with';
// Every sentence is another one, so that each can be looked for and none stands there twice by itself.
const WHO = ['The council', 'A pilot', 'The harbour master', 'One merchant', 'The bishop', 'A widow from the quay', 'The engineer', 'His brother', 'The newspaper', 'Every carter'];
const DID = ['measured', 'praised', 'doubted', 'described', 'paid for', 'argued over', 'drew', 'inspected', 'forgot', 'defended'];
const WHAT = ['the northern mole', 'the coal berths', 'the dredging of the channel', 'the new lighthouse', 'the price of timber', 'the customs shed', 'the winter ice', 'the rail siding'];
const CITED = [['Baron', 194], ['Adams', 31], ['Dorris', 7], ['Okafor', 88]];
const HEADS = ['The old harbour', 'The dredging of 1887', 'Who gained by it', 'What was lost', 'Conclusion'];
let n = 0;
const sentence = () => { const i = n++; return `${WHO[i % 10]} ${DID[(i * 3 + Math.floor(i / 10)) % 10]} ${WHAT[(i * 5 + Math.floor(i / 8)) % 8]} early in the spring of ${1840 + i}`; };
const SECTIONS = HEADS.map((head, s) => ({ head, paras: [0, 1, 2].map((p) => `${Array.from({ length: 6 }, (_, k) => sentence() + (k === 5 ? ` (${CITED[(s + p) % 4].join(' ')})` : '')).join('. ')}.`) }));
const write = (s, title = '') => `write ${title}## ${s.head}\\n${s.paras.join('\\n')}\n`;
const CITES = ['cite mla author=Baron, Naomi; title=Harbours of the North; publisher=Oxford University Press; date=2013', 'cite mla author=Adams, Pat; title=Tides; publisher=Quay Press; date=2001', 'cite mla author=Dorris, Michael; title=Coal and Ice; publisher=Quay Press; date=1998', 'cite mla author=Okafor, Ada; title=The Price of Timber; publisher=Mole Books; date=2016'].join('\n');
const WISH = 'write a 1200 word essay in MLA about the harbour, with headings and the works cited, into this Google Doc';
const LIST = ['Works Cited', 'Adams, Pat. Tides. Quay Press, 2001.', 'Baron, Naomi. Harbours of the North. Oxford UP, 2013.', 'Dorris, Michael. Coal and Ice. Quay Press, 1998.', 'Okafor, Ada. The Price of Timber. Mole Books, 2016.'];
const RIGHT = ['The Harbour That Moved', ...SECTIONS.flatMap((s) => [s.head, ...s.paras]), ...LIST];

/** @param o { between: [after which section, what then happens], start, page: options of the page } */
async function essay(t, { between = {}, begin, asked = WISH, page = {}, pause, stop = 12 } = {}) {
  const b = await open(t, { text: 'NOTES OF ANN\n', ...page });
  await b.page.evaluate(() => { docs.all[0].at = docs.all[0].text.length; });
  await begin?.(b);
  const replies = [`${CITES}\n${write(SECTIONS[0], '# The Harbour That Moved\\n')}say First part.\n`, ...SECTIONS.slice(1).map((s) => `${write(s)}say Next part.\n`), 'citelist\ndone Your essay is written.\n'];
  // What happens after so many sections, while he thinks about the next one.
  const { create } = b.agent.socket;
  let turn = 0;
  b.agent.socket.create = async (...a) => { if (!a[1].aside) { await sleep(250); await between[turn]?.(b); turn++; await answers(...a); } return create(...a); };
  // As a model does that has the screen before it: the next part is the first one that does not stand there yet.
  const answers = async (body) => {
    const { text: [now] } = await b.seen(), next = SECTIONS.findIndex((x) => !now.includes(x.paras.at(-1)));
    b.script.push({ text: turn > stop ? 'done I could not finish it.\n' : next >= 0 ? replies[next] : now.includes('Works Cited') ? 'done Your essay is written.\n' : replies.at(-1) });
  };
  const from = Date.now();
  b.talk.submit(asked);
  await until(() => b.agent.running, 'he begins');
  b.share.start();
  const works = b.user.works(pause);
  // Ann goes on with her notes at the top, some letters at a time.
  let ann = '';
  const notes = setInterval(() => { ann += ' tide'; b.page.evaluate(() => docs.other(' tide')).catch(() => {}); }, 900);
  try { await until(() => !b.agent.running, 'he is done', 100000); } finally { clearInterval(notes); }
  await works;
  const ms = Date.now() - from;
  const now = await until(async () => { const s = await b.seen(); return s.server[0] === s.text[0] && s; }, 'it is saved');
  const lines = now.text[0].split('\n').filter((l) => l.trim());
  return { ...b, now, lines, ann, ms, told: b.requests.slice(1).map((q) => JSON.stringify(q.input.filter((i) => i.role !== 'developer'))).join('\n') };
}
function whole(got) {
  const brief = (l) => (l.length > 70 ? `${l.slice(0, 50)} … ${l.slice(-16)}` : l);
  assert.deepEqual(got.lines.map(brief), [`NOTES OF ANN${got.ann}`, ...RIGHT].map(brief));
  assert.deepEqual(got.lines.slice(1), RIGHT);
  assert.deepEqual(got.now.text[1], 'Another tab');
  const kinds = got.now.kinds.filter(([, text]) => text.trim());
  assert.deepEqual(kinds.filter(([k]) => /^h/.test(k)).map(([k, text]) => [k, text]), [['h1', RIGHT[0]], ...HEADS.map((h) => ['h2', h]), ['h1', 'Works Cited']].map(([k, text]) => [kinds.find((x) => x[1] === text)[0], text]));
  for (const [, text, look] of kinds.slice(-4)) assert.match(look, /text-indent:\s*-/, `${text} hangs`);
  assert.equal(got.pc.log.filter((l) => l === 'ctrl+enter').length, 1, 'the sources begin a page');
  assert.deepEqual(got.questions, [], 'and nothing is asked for that');
  assert.equal(got.pc.astray, '', 'none of his keys went into their window');
  assert.match(got.pc.notes, /^(?:milk and bread )+/);
  assert.equal(got.user.strays, 0);
}

test('the essay itself is one: words, sources, quotations', { skip }, () => {
  const text = RIGHT.join('\n'), words = E.count(text, { list: false });
  assert.ok(words >= 1150 && words <= 1300, `${words} words`);
  assert.deepEqual(E.match(text).missing, []);
  assert.deepEqual(E.match(text).unused, []);
});

test('1,200 words land whole while they write in another window and Ann in the same document', { skip }, async (t) => {
  const got = await essay(t);
  t.diagnostic(`${(got.ms / 1000).toFixed(1)} s, ${got.requests.length} replies, ${got.pc.log.filter((l) => l === `front ${41}`).length} times to the front`);
  if (process.env.BOB_SHOT) await got.shot(process.env.BOB_SHOT);
  whole(got);
});

test('they click elsewhere into the document in the middle of it, and the next part still comes after the last one', { skip }, async (t) => {
  const got = await essay(t, { between: { 3: (b) => b.user.clicks('The dredging of 1887') } });
  whole(got);
});

test('they click elsewhere before the new page for the sources, which still comes at the end', { skip }, async (t) => {
  whole(await essay(t, { between: { 5: (b) => b.user.clicks('Who gained by it') } }));
});

test('they click elsewhere just while he looks whether a part has arrived', { skip }, async (t) => {
  let once = false;
  const got = await essay(t, { between: { 2: (b) => { const eye = setInterval(() => { if (once || b.pc.log.filter((l) => l === 'ctrl+v').length < 3 || b.pc.log.at(-1) !== 'ctrl+shift+up') return; once = true; clearInterval(eye); b.user.clicks('The old harbour'); }, 3); t.after(() => clearInterval(eye)); } } });
  assert.ok(once);
  whole(got);
});

test('a page that stands still for seconds, loses one paste and takes half of another', { skip }, async (t) => {
  const got = await essay(t, { page: { late: [2600, 300, 3200, 100, 900], save: 3000 }, between: { 1: (b) => b.page.evaluate(() => { docs.eaten = 1; }), 3: (b) => b.page.evaluate(() => { docs.half = 1; }) } });
  whole(got);
});

test('with text of others after his place he does not guess: nothing goes to the wrong place, and he is told where to click', { skip }, async (t) => {
  const got = await essay(t, { begin: (b) => b.page.evaluate(() => { const d = docs.all[0]; d.put([{ kind: 'p', text: '' }, { kind: 'p', text: 'PLAN OF ANN: photographs come here.' }]); d.at = d.text.indexOf('PLAN OF ANN') - 1; }),
    between: { 2: async (b) => { b.moved = true; await b.user.clicks('The old harbour'); } }, stop: 3 });
  assert.match(got.told, /the user has clicked somewhere else in “Harbour essay.*nothing was put in/);
  const upTo = 1 + SECTIONS.slice(0, 2).reduce((n, x) => n + 1 + x.paras.length, 0);
  assert.deepEqual(got.lines, [`NOTES OF ANN${got.ann}`, ...RIGHT.slice(0, upTo), 'PLAN OF ANN: photographs come here.']);
});
