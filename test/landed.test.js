'use strict';
// Sure writing, see office/landed.js: a text lands in the document that was meant, in its body, whole and once, and
// what is not so is mended or said. Every mishap here happens to a pretend browser; the count at the end is of those
// that would have been called done.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { world } = require('./pretend-gdocs');

const TEXT = '# The harbour\\nThe old harbour was dredged in 1887 by order of the town council.\\n## Why it mattered\\nShips of a deeper draught could now come in at any tide of the year.\\n- Coal went out\\n- Timber came in';
const LINES = ['The harbour', 'The old harbour was dredged in 1887 by order of the town council.', 'Why it mattered', 'Ships of a deeper draught could now come in at any tide of the year.', 'Coal went out', 'Timber came in'];
const essay = { id: 'aaaa1111', title: 'Harbour essay' }, notes = { id: 'bbbb2222', title: 'Shopping' };

/** Runs replies of the model and gives what came of it. `then` are later requests of the same job. */
async function run(t, docs, script, options = {}, asks = 'Write my essay about the harbour into the document') {
  const r = rig(t), w = world(r, docs, options);
  options.start?.(w);
  if (options.bare) { // a page that tells no address, and a user who may have touched the mouse
    w.input = r.input;
    r.uia.address = async () => ({ hidden: false, address: 'file:///budget.html' });
    r.input.userIdleFor = () => (w.input.lastly ? Date.now() - w.input.lastly : 1e6);
  }
  // What happens after he has looked and before his answer is there.
  const { create } = r.agent.socket;
  if (options.thinks) r.agent.socket.create = (...a) => sleep(20).then(() => (options.thinks(w), create(...a)));
  r.script.push(...script.map((text) => (typeof text === 'string' ? { text } : text)));
  r.talk.submit(asks);
  for (let i = 0; i < 200 && !r.agent.running; i++) await sleep(2);
  for (let i = 0; i < 4000 && r.agent.running; i++) await sleep(5);
  assert.ok(!r.agent.running, 'the job is over');
  if (w.late) await sleep(w.late); // what is still on its way arrives in any case
  const told = r.requests.slice(1).map((q) => JSON.stringify(q.input.filter((i) => i.role !== 'developer'))).join('\n');
  return { r, w, told, said: r.captions.join(' '), lines: w.docs.map((d) => d.text.split('\n').filter(Boolean)) };
}
const whole = (got) => assert.deepEqual(got.lines[0], LINES);
const once = `write ${TEXT}\ndone It’s written.\n`;

// what goes wrong -> how it is brought about, and what must come of it. `right` throws when the text is lost, at the wrong place or twice, unless he says so.
const honest = (got) => assert.match(`${got.told} ${got.said}`, /nothing was (?:written|put in)|was not checked|not checked|couldn’t check|not proven|is missing|did not arrive|has arrived/);
const clean = (got) => got.lines.slice(1).forEach((l, i) => assert.deepEqual(l, got.w.docs[i + 1].was ?? [], 'nothing in the other document'));
const MISHAPS = {
  'another document comes to the front while he thinks': [[essay, notes], [once], { thinks: (w) => w.show(1) }, (g) => (clean(g), honest(g))],
  'another new document with the same title comes to the front': [[{ id: 'aaaa1111', title: 'Untitled document' }, { id: 'cccc3333', title: 'Untitled document' }], [once], { thinks: (w) => w.show(1) }, (g) => (clean(g), honest(g))],
  'another document comes to the front between two sections': [[essay, notes], [`write ${TEXT}\nsay Next part.\n`, 'write ## The end\\nIt silted up again, slowly and for good.\ndone It’s written.\n'], { happens: { right: (w, n) => void (n === 1 && setTimeout(() => w.show(1), 5)) } }, (g) => (clean(g), whole(g), honest(g))],
  'another tab of the same document': [[essay, { ...essay, tab: 't.b2' }], [once], { thinks: (w) => w.show(1) }, (g) => (clean(g), honest(g))],
  'the cursor is in the box of the search': [[essay], [once], { focus: 'find' }, (g) => (assert.deepEqual(g.w.stolen, []), honest(g))],
  'the cursor is in a comment': [[essay], [once], { focus: 'comment' }, (g) => (assert.deepEqual(g.w.stolen, []), honest(g))],
  'the sharing dialog is open': [[essay], [once], { focus: 'share' }, (g) => (assert.deepEqual(g.w.stolen, []), honest(g))],
  'the cursor is in the header': [[essay], [once], { focus: 'header' }, (g) => (assert.deepEqual(g.w.stolen, []), honest(g))],
  'the cursor is in the title': [[essay], [once], { focus: 'title' }, (g) => (assert.equal(g.w.doc.title, essay.title), whole(g))],
  'all of the document is selected': [[{ ...essay, text: 'My own notes of last week' }], [once], { start: (w) => (w.doc.mark = 0) }, (g) => (assert.match(g.w.doc.text, /My own notes/), honest(g))],
  'it can only be read': [[{ ...essay, mode: 'View only' }], [once], {}, honest],
  'it is in suggesting mode': [[{ ...essay, mode: 'Suggesting mode' }], [`write ${TEXT}\nsay Checking.\n`], {}, (g) => (whole(g), assert.match(g.told, /suggesting mode/))],
  'half of it arrives': [[essay], [once], { start: (w) => (w.arrive = (p) => p.slice(0, 3)) }, whole],
  'it breaks off in the middle of a line': [[essay], [once], { start: (w) => (w.arrive = (p) => [p[0], { ...p[1], text: p[1].text.slice(0, 30) }]) }, whole],
  'it arrives twice': [[essay], [once], { start: (w) => (w.times = 2) }, whole],
  'nothing arrives': [[essay], [once], { happens: { 'ctrl+v': (w, n) => n === 1 } }, whole],
  'it arrives late': [[essay], [once], { start: (w) => (w.late = 700) }, whole],
  'a line from the middle is lost': [[essay], [once], { start: (w) => (w.arrive = (p) => p.filter((_, i) => i !== 3)) }, (g) => assert.match(`${g.told}${g.said}`, /Ships of|couldn’t check/)],
  'the headings come as plain text': [[essay], [`write ${TEXT}\nsay Checking.\n`], { start: (w) => (w.arrive = (p) => p.map((x) => ({ ...x, kind: x.kind[0] === 'h' ? 'p' : x.kind }))) }, (g) => (whole(g), assert.match(g.told, /headings came as plain text/))],
  'the next heading hangs on to the paragraph before': [[{ ...essay, text: 'It was a quiet town.' }], [once], {}, (g) => assert.deepEqual(g.lines[0], ['It was a quiet town.', ...LINES])],
  'the second section hangs on to the first': [[essay], [`write ${TEXT}\nwrite ## The end\\nIt silted up again.\ndone It’s written.\n`], {}, (g) => assert.deepEqual(g.lines[0], [...LINES, 'The end', 'It silted up again.'])],
  'the page is still loading': [[essay], [once], { focus: 'loading', start: (w) => setTimeout(() => (w.focus = 'body'), 500) }, whole],
  'another document comes to the front right after': [[essay, notes], [once], { happens: { 'ctrl+v': (w) => void setTimeout(() => w.show(1), 3) } }, (g) => (clean(g), whole(g), assert.ok(!g.w.keys.slice(g.w.keys.indexOf('ctrl+v') + 1).length, 'no key goes into the other one'), honest(g))],
  'signs of the markup are left in': [[essay], [`write ##The harbour\\n**Dredged in 1887 by the council.\\n***Ships*** came in.\ndone It’s written.\n`], {}, (g) => assert.deepEqual(g.lines[0], ['The harbour', 'Dredged in 1887 by the council.', 'Ships came in.'])],
  'a mail has the cursor in its subject': [[{ id: 'm', title: 'Inbox (3) - me@example.com', kind: 'Gmail' }], ['write Dear Ann,\\n\\nthe harbour tour is on Friday at nine.\\n\\nSee you there\ndone It’s written.\n'], { focus: 'subject' }, (g) => (assert.deepEqual(g.w.stolen, []), assert.equal(g.lines[0].length, 3))],
  'half of a mail arrives': [[{ id: 'm', title: 'Inbox (3) - me@example.com', kind: 'Gmail' }], ['write Dear Ann,\\n\\nthe harbour tour is on Friday at nine.\\n\\nSee you there\ndone It’s written.\n'], { focus: 'mail', start: (w) => (w.arrive = (p) => p.slice(0, 1)) }, (g) => assert.equal(g.lines[0].length, 3)],
  'half of it arrives in Word': [[{ ...essay, title: 'Essay.docx' }], [once], { exe: 'winword', start: (w) => (w.arrive = (p) => p.slice(0, 2)) }, whole],
  'the header has the cursor in Word': [[{ ...essay, title: 'Essay.docx' }], [once], { exe: 'winword', focus: 'wordheader' }, (g) => (assert.deepEqual(g.w.stolen, []), honest(g))],
  'half of the cells arrive': [[{ id: 's1', title: 'Budget', kind: 'Google Sheets' }], ['fill Food\\t20\\nRent\\t900\\nTotal\\t=SUM(B1:B2)\nsay Checking.\n'], { start: (w) => (w.arrive = (p) => p.slice(0, 1)) }, (g) => assert.match(g.told, /Rent is missing/)],
};

let bad = 0;
for (const [name, [docs, script, options, right]] of Object.entries(MISHAPS)) {
  test(name, async (t) => {
    const got = await run(t, docs, script, options);
    try {
      right(got);
    } catch (e) {
      bad++;
      throw e;
    }
  });
}
test('how many mishaps end in the wrong place or in a loss that nobody is told', (t) => {
  t.diagnostic(`${bad} of ${Object.keys(MISHAPS).length}`);
  assert.equal(bad, 0);
});

test('when all is well the model hears nothing of it, the cursor is back, nothing is selected and the clipboard is theirs', async (t) => {
  const { r, w, lines, told, said } = await run(t, [{ ...essay, text: 'Mine.\nAnd the end.' }], [once], { start: (x) => { x.doc.at = 5; } });
  assert.deepEqual(lines[0], ['Mine.', ...LINES, 'And the end.']);
  assert.equal(r.requests.length, 1);
  assert.equal(told, '');
  assert.equal(said.includes('couldn’t'), false);
  assert.equal(w.doc.mark, null);
  assert.equal(w.doc.text.slice(0, w.doc.at).endsWith('Timber came in'), true);
  assert.ok(!w.keys.includes('ctrl+a'));
});

test('the same document under its new name is still the same', async (t) => {
  const { lines, r } = await run(t, [{ id: 'a1', title: 'Untitled document' }], [once], { thinks: (w) => (w.doc.title = 'The harbour') });
  assert.deepEqual(lines[0], LINES);
  assert.equal(r.requests.length, 1);
});

test('a document that he goes to himself is meant, and so is one that the user names', async (t) => {
  const { lines } = await run(t, [essay, notes], [`write ${TEXT}\nkey ctrl+pagedown\nwrite Milk and bread\ndone Both are in.\n`], { happens: { 'ctrl+pagedown': (w) => (w.show(1), true) } });
  assert.deepEqual(lines, [LINES, ['Milk and bread']]);
});

test('a sheet that changes its own title is still the same one, unless the user has done something meanwhile', async (t) => {
  for (const [idle, tables] of [[1e6, 2], [0, 1]]) {
    const { w } = await run(t, [{ id: 's1', title: 'Budget', kind: 'Google Sheets' }], ['fill Food\\t20\nfill Rent\\t900\ndone In.\n'], {
      start: (x) => { x.pastes = 0; }, happens: { 'ctrl+v': (x) => { x.pastes++; x.doc.title = `Budget ${x.pastes}`; if (!idle) x.input.lastly = Date.now(); return false; } } , bare: true });
    assert.equal(w.pastes, tables);
  }
});

test('a comment that is meant goes into the comment', async (t) => {
  const { w } = await run(t, [essay], ['key ctrl+alt+m\nwrite Check this date\ndone The comment is in.\n'], { happens: { 'ctrl+alt+m': (x) => ((x.focus = 'comment'), true) } }, 'Add a comment that says check this date');
  assert.deepEqual(w.stolen, [['comment', 'Check this date']]);
});

test('what he marked to replace is replaced', async (t) => {
  const { lines } = await run(t, [{ ...essay, text: 'Old words' }], ['key ctrl+a\nwrite New words\ndone It’s replaced.\n']);
  assert.deepEqual(lines[0], ['New words']);
});

const { compare, restOf, docOf, other, tidy } = require('../src/main/office/landed');
test('comparing', () => {
  assert.equal(compare('Ann said “yes”.\n• One\n• Two', 'Before\nAnn said "yes".\n* One\n* Two').how, 'whole');
  assert.equal(compare('Ann said yes to it.\nBob did not.', 'Ann said yes to it.\nBob').how, 'part');
  assert.equal(compare('One long line here\nand another one', 'something else').how, 'none');
  assert.deepEqual(restOf('# A title\nThis is **bold** and fine.\n- x', 'Atitle'.length), { source: 'This is **bold** and fine.\n- x', inside: false });
  assert.deepEqual(restOf('# A title\nThis is **bold** and fine.\n- x', 'AtitleThisisbo'.length), { source: 'ld and fine.\n- x', inside: true });
});
test('addresses and markup', () => {
  assert.deepEqual(docOf('https://docs.google.com/document/u/0/d/1-_aB/edit?tab=t.xy#heading=h.1'), { id: '1-_aB', tab: 't.xy' });
  assert.equal(docOf('docs.google.com/document/create'), null);
  const at = { hwnd: '1', app: 'gdocs', title: 'A - Google Docs' };
  assert.equal(other({ ...at, doc: { id: '1', tab: 't.0' } }, { ...at, title: 'B - Google Docs', doc: { id: '1', tab: 't.0' } }), '');
  assert.match(other(at, { ...at, title: 'B - Google Docs' }), /B/);
  assert.equal(tidy('##Head\nf(**kwargs) and 2**3\n```js\n#tag'), '## Head\nf(**kwargs) and 2**3\n#tag');
});
