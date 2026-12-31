'use strict';
// The page "Goals" as one uses it: with the mouse, the keyboard and a screen reader, while Bob works on behind it. The store and
// the changes behind the page are the real ones; see goals-home.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, taskList, example, skip } = require('./goals-home');
const { step } = example;
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);

test('the words that are put together from numbers and days', async () => {
  const w = await import('../src/renderer/home/goals-words.js');
  assert.deepEqual([0, 0.001, 0.01, 0.42, 1, 1.2].map(w.cents), ['0 cents', 'less than a cent', '1 cent', '42 cents', '$1', '$1.20']);
  assert.deepEqual([w.share(0.12, 0.5), w.share(1.2, 2)], ['12 of 50 cents', '$1.20 of $2']);
  assert.deepEqual(w.limits({ limit: 0.35, spent: 0.3 }), [0.35, 0.5, 1, 2, 5, 10]);
  assert.ok(w.enough({ limit: 0.5, spent: 0.42 }, 0.11) >= 0.42 + 0.11 * 1.5);
  assert.ok(w.enough({ limit: 0.5, spent: 0.1 }, 0.01) > 0.5, 'more than now, or nothing would come of it');
  const due = (left, more) => w.dueWords({ left, text: '9 March', is: 'departure', ...more });
  assert.deepEqual([due(19), due(1), due(0), due(-1), w.dueWords(null)].map((d) => d.big), ['19 days', 'Tomorrow', 'Today', '1 day', 'No day yet']);
  assert.equal(due(-1).small, 'since the departure · 9 March');
  assert.deepEqual([3, 1, 0, -2, null].map(w.ended), ['Done, three days early', 'Done, one day early', 'Done, just in time', 'Done, two days late', 'Done']);
  assert.deepEqual([w.dayAfter('2027-02-28'), w.dayAfter('2027-03-27'), w.dayAfter('2027-12-31')], ['2027-03-01', '2027-03-28', '2028-01-01']);
  const title = (id) => ({ a: 'Book', b: 'Pack', c: 'Compare' })[id];
  assert.equal(w.touches({ moved: ['a', 'b'], stale: ['c'], look: [], usd: 0.07 }, title), 'I move “Book” and “Pack”. I do “Compare” again, for about 7 cents.');
  const asked = { moved: [], stale: ['a', 'b', 'c'], look: [], usd: 0.16, asks: true };
  assert.equal(w.touches(asked, title), 'Three steps would be out of date. Doing them again costs about 16 cents; I ask first.', 'what needs a yes is not promised');
  assert.equal(w.touches(asked, title, [], { room: 0.05, made: true }), 'Three steps are out of date. Doing them again costs about 16 cents, more than the limit has left; I wait for your word.');
  assert.equal(w.minutes(1), 'about a minute');
  assert.deepEqual([w.standing({ state: 'on', late: true, needs: 6 }), w.standing({ state: 'on', needs: 1 })].map((x) => x.text), ['A step is late, six things wait for you', 'One thing waits for you']);
  const buttons = Object.values(w.WAYS).flat().join(' ');
  assert.doesNotMatch(buttons, /\bI’ll\b|\bYou do\b/, 'a button names the act, and leaves open nobody’s “I”');
  assert.equal(w.touches({ moved: ['a', 'b', 'c'], stale: [], look: [] }, title), 'I move three steps.');
  assert.equal(w.touches({ moved: [], stale: [], look: [], lay: { late: ['a', 'b'] } }, title, ['a']), 'Nothing else changes. Then “Pack” is late.');
  assert.equal(w.touches({ refused: [{ why: 'past' }] }), 'That day has gone by.');
  assert.equal(w.plain('# Title\n**Bold** and [a link](https://example.com)\n- one\n| a | b |'), 'Title Bold and a link one');
});

test('every reason for a refusal has its sentence, and every way that a step can offer has its button', async () => {
  const w = await import('../src/renderer/home/goals-words.js'), src = require('node:fs').readFileSync(require.resolve('../src/main/goals/change'), 'utf8');
  const reasons = [...new Set([...src.matchAll(/\bno\('([\w-]+)'\)/g)].map((m) => m[1]))];
  assert.ok(reasons.length > 6);
  for (const why of reasons) assert.notEqual(w.refusal({ refused: [{ why }] }), why === 'wrong' ? '' : w.refusal({ refused: [{ why: 'wrong' }] }), why);
  for (const s of example.view().need.steps) for (const a of s.acts) assert.ok(w.WAYS[a], a);
});

test('the only goal is simply shown, with the way to the day and what waits', { skip }, async (t) => {
  const r = await open(t), { p } = r;
  assert.equal(await p.locator('h1').innerText(), 'Trip to Lisbon');
  assert.equal(await r.k('back').count(), 0, 'there is no list to go back to');
  assert.match(await p.locator('.gl-path').getAttribute('aria-label'), /^The way from 12 February to 9 March: 4 of 16 steps done\. .*Next: Check your passport/);
  assert.equal(await p.locator('.gl-dot').count(), 17);
  // The dots stand on the line, in the order of their days, and today between what was and what comes.
  const x = await p.locator('.gl-dot').evaluateAll((all) => all.map((d) => parseFloat(d.style.left)));
  assert.deepEqual(x, [...x].sort((a, b) => a - b));
  assert.deepEqual(await p.locator('#page h2').allInnerTexts(), ['Needs you', 'Next', 'Made for you', 'What I go by', 'Something else to get done?']);
  await p.locator('.gl-dot[data-step=s6]').click();
  assert.equal(await p.evaluate(() => document.activeElement.dataset.k), 'step/s6');
  assert.ok(await r.k('step/s6').isVisible());
  assert.doesNotMatch(await p.locator('li[data-step=s6]').innerText(), /Book Which hotel/, 'what is not decided yet is not put into a sentence');
  r.fine();
});

test('the list, opening one and coming back', { skip }, async (t) => {
  const r = await open(t, { goals: example.goals }), { p } = r;
  assert.equal(await p.locator('h1').innerText(), 'Goals');
  assert.equal(await p.locator('.gl-card:visible').count(), 2);
  await p.locator('.gl-card', { hasText: 'Lisbon' }).focus();
  await p.keyboard.press('Enter');
  await wait(p, () => document.querySelector('h1').textContent === 'Trip to Lisbon');
  assert.equal(await p.evaluate(() => document.activeElement.tagName), 'H1');
  await r.k('back').click();
  await wait(p, () => document.querySelector('h1').textContent === 'Goals');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.k), 'open/lisbonab', 'the keyboard is where it was');
  await p.getByText('Done (1)').click();
  await p.locator('.gl-card', { hasText: 'Birthday' }).click();
  await wait(p, () => document.querySelector('h1').textContent === 'Birthday dinner');
  assert.match(await p.locator('.gl-hero').innerText(), /Done\s+Two days early/);
  assert.equal(await r.k('say').count(), 0);
  r.fine();
});

test('a goal is opened from outside, and one that is gone leads to the list', { skip }, async (t) => {
  const r = await open(t, { goals: example.goals, part: 'lisbonab' });
  assert.equal(await r.p.locator('h1').innerText(), 'Trip to Lisbon');
  r.store.drop('lisbonab');
  await wait(r.p, () => document.querySelector('h1').textContent === 'Goals');
  const other = await open(t, { goals: example.goals, part: 'nothere' });
  assert.equal(await other.p.locator('h1').innerText(), 'Goals');
  other.fine();
});

test('one can leave the page and come back, also while something is still on its way', { skip }, async (t) => {
  const r = await open(t), { p } = r;
  await p.evaluate(() => window.tell({ page: 'goals', data: { id: 'lisbonab' } }));
  for (const name of ['calendar', 'goals', 'settings', 'goals']) {
    await p.evaluate((n) => document.dispatchEvent(new CustomEvent('go', { detail: { name: n } })), name);
    await wait(p, (n) => document.body.dataset.page === n, name);
  }
  await wait(p, () => document.querySelector('#view h1')?.textContent === 'Trip to Lisbon');
  assert.deepEqual(r.errors.filter((e) => /goals/.test(e)), []);
});

test('decisions: his picks are chosen already, one button takes them all, in their own words too', { skip }, async (t) => {
  const g = structuredClone(example.going);
  g.steps.push(step('s18', 'What do you bring home?', 'decide', { tries: 1 }), step('s19', 'Tram or on foot?', 'decide', { options: [{ label: 'Tram', why: '' }, { label: 'On foot', why: '' }], pick: 1 }));
  const r = await open(t, { goals: [g] }), { p } = r;
  assert.ok(await r.k('pick/s8/0').isChecked());
  assert.ok(await r.k('pick/s19/1').isChecked());
  await r.k('pick/s8/0').focus();
  await p.keyboard.press('ArrowDown');
  assert.ok(await r.k('pick/s8/1').isChecked(), 'the arrow keys choose');
  await r.k('own/s19').fill('By boat');
  assert.ok(!(await r.k('pick/s19/1').isChecked()), 'own words take the place of his pick');
  await r.k('own/s18').fill('<img src=x onerror=alert(1)>');
  // Bob is done with something meanwhile: nothing of what they did is lost.
  r.store.mark('lisbonab', 's4', { state: 'failed', why: 'the page did not open' });
  await p.locator('[data-row="need/s4"]').waitFor();
  assert.ok(await r.k('pick/s8/1').isChecked());
  assert.deepEqual([await r.k('own/s19').inputValue(), await r.k('own/s18').inputValue()], ['By boat', '<img src=x onerror=alert(1)>']);
  await r.k('take').click();
  await wait(p, () => !document.querySelector('.gl-decisions'));
  assert.deepEqual(r.sent('answers')[0].list, [{ step: 's8', pick: 1, label: 'Cascais' }, { step: 's18', text: '<img src=x onerror=alert(1)>' }, { step: 's19', text: 'By boat' }], 'in the order of the page');
  assert.equal(r.store.get('lisbonab').steps.find((s) => s.id === 's8').answer, 'Cascais');
  r.fine();
});

test('done, not today, with me, and the way back', { skip }, async (t) => {
  const r = await open(t), { p } = r, the = (id) => r.store.get('lisbonab').steps.find((s) => s.id === id);
  await r.press('Not today: Check your passport');
  await wait(p, () => !/was for yesterday/.test(document.querySelector('.gl-next').innerText));
  assert.equal(the('s14').day, '2027-02-19', 'late ones go to tomorrow, not to the day after the one that has gone by');
  await r.press('Undo', { exact: true });
  await wait(p, () => /was for yesterday/.test(document.querySelector('.gl-next').innerText));
  await r.press('Do it with me: Check your passport');
  assert.deepEqual([r.sent('withMe'), the('s14').state], [[{ id: 'lisbonab', step: 's14' }], 'open'], 'it is not ticked by that');
  await r.press('Done: Check your passport');
  await wait(p, () => /Book the flight/.test(document.querySelector('.gl-yours h3').textContent));
  assert.equal(the('s14').state, 'done');
  assert.match(await p.locator('.gl-how').innerText(), /5 of 16/);
  assert.ok(await p.evaluate(() => document.querySelector('.gl-next').contains(document.activeElement)), 'the keyboard goes on in the same part');
  await r.k('undo').click();
  await wait(p, () => /4 of 16/.test(document.querySelector('.gl-how').innerText));
  r.fine();
});

test('steps that want a word have their ways, and each does what it says', { skip }, async (t) => {
  const r = await open(t, { state: { left: { steps: 2, usd: 0.11 }, moved: { day: '2027-03-11' } } }), { p } = r;
  const row = (id) => p.locator(`[data-row="need/${id}"]`), ops = () => r.sent('alter').at(-1).ops;
  assert.match(await row('limit').innerText(), /2 steps wait: the 50 cents are used up/);
  await row('s9').getByRole('button', { name: /good enough/ }).click();
  await row('s9').waitFor({ state: 'detached' });
  assert.deepEqual(ops(), [{ op: 'take', step: 's9' }]);
  await row('s10').getByRole('button', { name: /^Take it over/ }).click();
  await row('s10').waitFor({ state: 'detached' });
  assert.deepEqual(ops(), [{ op: 'give', step: 's10', who: 'you' }]);
  await row('s13').getByRole('button', { name: /^Start it/ }).click();
  await wait(p, () => true);
  assert.deepEqual(r.sent('press'), [{ id: 'lisbonab', step: 's13' }], 'a program starts over its own question, never through a change');
  await row('s12').getByRole('button', { name: /still holds/ }).click();
  await row('s12').waitFor({ state: 'detached' });
  await row('redo').getByRole('button', { name: /^Do it again/ }).click();
  await row('redo').waitFor({ state: 'detached' });
  assert.equal(r.sent('redo').length, 1);
  await row('limit').getByRole('button').click();
  await wait(p, () => /of (?:7|8)\d cents/.test(document.querySelector('.gl-cost').innerText));
  await row('day').getByRole('button').click();
  await wait(p, () => /11 March/.test(document.querySelector('.gl-due').innerText));
  assert.deepEqual(ops(), [{ op: 'due', day: '2027-03-11', from: 'calendar', sure: true }]);
  r.fine();
});

test('a fact shows what it would touch before it is kept, and nothing is kept until then', { skip }, async (t) => {
  const r = await open(t), { p } = r;
  await r.k('fact/budget').click();
  assert.equal(await p.evaluate(() => document.activeElement.dataset.k), 'edit/budget');
  await p.keyboard.type(' '); // the value was not chosen to be overwritten
  await r.k('edit/budget').fill('600 euros');
  await wait(p, () => /“Compare flights”.*(?:would be out of date\. Doing (?:that|them) again costs about|again, for about) \d+ cents/.test(document.querySelector('.gl-touch').textContent));
  assert.equal(r.sent('alter').length, 0);
  // Work in the background goes on while they type.
  await p.keyboard.press('End');
  r.store.mark('lisbonab', 's4', { state: 'failed', why: 'the page did not open' });
  await p.locator('[data-row="need/s4"]').waitFor();
  assert.deepEqual(await p.evaluate(() => [document.activeElement.dataset.k, document.activeElement.value, document.activeElement.selectionStart]), ['edit/budget', '600 euros', 9]);
  await p.keyboard.press('Escape');
  assert.deepEqual([await p.locator('.gl-edit:not(.parting *)').count(), await p.evaluate(() => document.activeElement.dataset.k)], [0, 'fact/budget']);
  await p.keyboard.press('Enter');
  assert.equal(await r.k('edit/budget').inputValue(), '800 euros', 'what was left is not brought up again');
  await r.k('edit/budget').fill('600 euros');
  await p.keyboard.press('Enter');
  await wait(p, () => /600 euros/.test(document.querySelector('[data-k="fact/budget"]').innerText));
  assert.deepEqual(r.sent('alter')[0].ops, [{ op: 'set', key: 'budget', value: '600 euros', from: 'said' }]);
  // A guess is marked, and can be confirmed as it is.
  await r.k('fact/people').click();
  await wait(p, () => document.querySelector('[data-k="keep/people"]').textContent === 'It’s right');
  await r.k('keep/people').click();
  await wait(p, () => !/guess/.test(document.querySelector('[data-k="fact/people"]').innerText));
  r.fine();
});

test('another day: refused when it has gone by, told and kept when it fits', { skip }, async (t) => {
  const r = await open(t), { p } = r;
  await r.k('due').click();
  await r.k('edit/due').fill('2027-01-05');
  await wait(p, () => /gone by/.test(document.querySelector('.gl-touch').textContent));
  assert.ok(await r.k('keep/due').isDisabled());
  await r.k('edit/due').fill('2027-03-12');
  await wait(p, () => /^I (?:move|do) |out of date/.test(document.querySelector('.gl-touch').textContent));
  await r.k('keep/due').click();
  await wait(p, () => /22 days/.test(document.querySelector('.gl-due').innerText));
  assert.equal(r.store.get('lisbonab').due.day, '2027-03-12');
  r.fine();
});

test('all steps: tick, move, hand over, leave out and delete, each with its way back', { skip }, async (t) => {
  const r = await open(t), { p } = r, the = (id) => r.store.get('lisbonab').steps.find((s) => s.id === id), row = (id) => p.locator(`li[data-step=${id}]`);
  await r.k('fold/steps').click();
  await r.k('tick/s17').click();
  await wait(p, () => document.querySelector('[data-k="tick/s17"]')?.getAttribute('aria-checked') === 'true');
  assert.equal(the('s17').state, 'done');
  await r.press('Undo', { exact: true });
  await wait(p, () => document.querySelector('[data-k="tick/s17"]').getAttribute('aria-checked') === 'false');
  await r.k('step/s4').click();
  assert.equal(await r.k('step/s4').getAttribute('aria-expanded'), 'true');
  assert.match(await row('s4').innerText(), /in Lisbon from 9 March/);
  await r.k('day/s4').focus();
  await r.k('day/s4').fill('2027-02-20');
  assert.equal(r.sent('alter').filter((x) => x.ops[0].op === 'move').length, 0, 'while it is written it is not moved yet');
  await p.keyboard.press('Enter');
  await wait(p, () => /Saturday/.test(document.querySelector('li[data-step=s4]').innerText));
  assert.equal(await r.k('step/s4').getAttribute('aria-expanded'), 'true', 'it stays open');
  await row('s4').getByRole('button', { name: /^Take it over/ }).click();
  await wait(p, () => /You ·/.test(document.querySelector('li[data-step=s4]').innerText));
  await row('s4').getByRole('button', { name: /^Leave it out/ }).click();
  await wait(p, () => /Left out/.test(document.querySelector('li[data-step=s4]')?.innerText || '') || !document.querySelector('li[data-step=s4]')?.checkVisibility());
  assert.equal(the('s4').state, 'skipped');
  await r.press('Undo', { exact: true });
  await wait(p, () => /You ·/.test(document.querySelector('li[data-step=s4]')?.innerText || ''));
  await row('s4').getByRole('button', { name: /^Delete/ }).click();
  await row('s4').waitFor({ state: 'detached' });
  await r.press('Undo', { exact: true });
  await row('s4').waitFor();
  r.fine();
});

test('what Bob does behind the page moves nothing away from under the hand', { skip }, async (t) => {
  const r = await open(t, { height: 620 }), { p } = r;
  await r.k('fact/city').scrollIntoViewIfNeeded();
  await r.k('say').hover();
  await r.k('say').fill('make it');
  const y = () => p.evaluate(() => document.querySelector('[data-k=say]').getBoundingClientRect().top), was = await y(), same = await r.k('made/s1').elementHandle();
  r.store.mark('lisbonab', 's4', { state: 'failed', why: 'the page did not open' });
  await p.locator('[data-row="need/s4"]').waitFor({ state: 'attached' });
  await p.waitForTimeout(400);
  assert.ok(Math.abs((await y()) - was) < 1.5, `it went by ${(await y()) - was}`);
  assert.equal(await r.k('say').inputValue(), 'make it');
  assert.ok(await same.evaluate((e) => e.isConnected), 'what has not changed is not drawn again');
  await p.keyboard.type(' cheaper');
  await p.keyboard.press('Enter');
  await p.getByText('The rest stays.').first().waitFor();
  assert.deepEqual([r.sent('say'), await r.k('say').inputValue()], [[{ id: 'lisbonab', text: 'make it cheaper' }], '']);
  r.fine();
});

test('whatever a goal is called, it is text', { skip }, async (t) => {
  const g = structuredClone(example.going), bad = '<script>window.hurt=1</script><img src=x onerror="window.hurt=1">';
  Object.assign(g, { title: bad, done: bad });
  g.facts[0].value = bad;
  for (const s of g.steps) s.title = `${bad} ${s.id}`;
  for (const s of g.steps) if (s.out) Object.assign(s.out, { line: bad, text: bad, table: s.out.table && { head: [bad, bad], rows: [{ cells: [bad, bad], href: 'https://example.com/a' }] }, sources: [{ title: bad, url: 'https://example.com/b' }] });
  const r = await open(t, { goals: [g, { ...structuredClone(g), id: 'other', title: bad + '2' }] }), { p } = r;
  await p.locator('.gl-card').first().click();
  await p.locator('.gl-hero').waitFor();
  await r.k('fold/steps').click();
  await p.locator('.gl-tile').first().click();
  await p.locator('.dialog').waitFor();
  assert.equal(await p.evaluate(() => [window.hurt, document.querySelectorAll('#page script, #page img, dialog img, dialog script').length].join()), ',0');
  assert.match(await p.locator('h1').innerText(), /^<script>window\.hurt=1<\/script><img/);
  r.fine();
});

test('a result in full: its table, where it is from, what was there before, and never a path', { skip }, async (t) => {
  const r = await open(t, { goals: [example.done, example.going] }), { p } = r;
  await p.locator('.gl-card', { hasText: 'Lisbon' }).click();
  await r.k('made/s1').click();
  await p.locator('.dialog').waitFor();
  assert.equal(await p.locator('dialog tbody tr').count(), 3);
  await p.locator('.dialog').getByRole('button', { name: 'Flights to Lisbon' }).click();
  assert.deepEqual(r.sent('open'), [{ id: 'lisbonab', step: 's1', url: 'https://example.com/flights' }]);
  await p.locator('.dialog').getByRole('button', { name: 'Open in Excel' }).click();
  await wait(p, () => /in Documents/.test(document.getElementById('toast').textContent));
  assert.deepEqual(r.sent('paper'), [{ id: 'lisbonab', step: 's1', as: 'xlsx' }]);
  await p.keyboard.press('Escape');
  await p.locator('.dialog').waitFor({ state: 'detached' });
  assert.equal(await p.evaluate(() => document.activeElement.dataset.k), 'made/s1');
  await r.k('made/s11').click();
  await p.locator('.dialog').getByText('What was there before').click();
  assert.match(await p.locator('.dialog').innerText(), /about 15 degrees/);
  await p.keyboard.press('Escape');
  await p.locator('.dialog').waitFor({ state: 'detached' });
  await r.k('made/s9').click();
  await p.locator('.dialog').getByText('The times of the tile museum are missing.', { exact: true }).waitFor(); // one sentence, with one full stop
  await p.keyboard.press('Escape');
  await p.locator('.dialog').waitFor({ state: 'detached' });
  await r.k('back').click();
  await p.getByText('Done (1)').click();
  await p.locator('.gl-card', { hasText: 'Birthday' }).click();
  await p.locator('.gl-tile img').waitFor();
  assert.doesNotMatch(JSON.stringify(await p.evaluate(() => document.body.outerHTML)), /Somebody/);
  await r.k('made/s2').click();
  await p.locator('.dialog').getByRole('button', { name: /^Show in folder/ }).click();
  assert.deepEqual(r.sent('open').at(-1), { id: 'birthday', step: 's2', n: 0, how: 'folder' });
  r.fine();
});

test('from the wish to the plan: an example goes into the box, the question is answered, and the steps come', { skip }, async (t) => {
  const r = await open(t, { goals: [] }), { p } = r;
  await p.locator('.say').first().click();
  assert.deepEqual([await r.k('wish').inputValue(), r.sent('start').length], ['Get me ready for a trip to Lisbon in March', 0], 'it is put there and not sent');
  await p.keyboard.press('Enter');
  await p.locator('.gl-bones:not(.parting *)').waitFor();
  const tell = async (more) => { r.state.planning = [{ ...r.state.planning[0], ...more }]; r.tell({ id: 'planned1' }); };
  await tell({ title: 'Trip to Lisbon', question: 'Which day do you leave?' });
  await r.k('answer').fill('the 9');
  await tell({ due: { day: '2027-03-16', text: '16 March', left: 26, sure: false, is: 'departure' } });
  await wait(p, () => /26 days/.test(document.querySelector('.gl-hero').innerText));
  assert.deepEqual(await p.evaluate(() => [document.activeElement.dataset.k, document.activeElement.value]), ['answer', 'the 9']);
  await p.keyboard.type('th');
  await p.keyboard.press('Enter');
  await wait(p, () => true);
  assert.deepEqual(r.sent('say'), [{ id: 'planned1', text: 'the 9th' }]);
  // The plan is there, under the same id.
  const g = { ...structuredClone(example.draft), id: 'planned1' };
  r.state.planning = [];
  r.api.get = (id) => (id === 'planned1' ? { ...example.view('fairabcd'), id } : null);
  const { summary } = require('../src/main/goals/view');
  r.api.view = () => ({ goals: [{ ...summary(g, example.NOW) }], planning: [], kept: true, key: true, awake: true });
  r.tell({ id: 'planned1' });
  await r.k('begin').waitFor();
  assert.equal(await p.locator('.gl-bones:not(.parting *)').count(), 0);
  assert.match(await p.locator('.gl-begin').innerText(), /About 20 cents, never more than/);
  await r.k('begin').click();
  assert.deepEqual(r.sent('begin'), ['planned1']);
  r.fine();
});

test('a plan that did not work out keeps the wish and can be tried again; making one can be stopped', { skip }, async (t) => {
  const plan = { id: 'planned1', title: '', wish: 'Get me ready for the fair', due: null, question: '', trouble: 'I couldn’t make a good plan just now.' };
  const r = await open(t, { goals: [], state: { planning: [plan] } }), { p } = r;
  assert.match(await p.locator('.gl').innerText(), /Get me ready for the fair[\s\S]*There is no plan yet/);
  await r.k('retry').click();
  await p.locator('.gl-bones:not(.parting *)').waitFor();
  assert.deepEqual(r.sent('start'), [{ wish: plan.wish, id: 'planned1' }]);
  await r.k('stop').click();
  await p.getByText('Nothing planned yet').waitFor();
  assert.deepEqual(r.sent('drop'), ['planned1']);
  r.fine();
});

test('pause, go on, the limit, and forgetting with a second look and a way back', { skip }, async (t) => {
  const r = await open(t), { p } = r;
  await r.k('pause').click();
  await p.getByText(/I do nothing for it until you say so/).waitFor();
  await r.k('go').click();
  await r.k('pause').waitFor();
  await r.k('limit').selectOption({ label: '$1' });
  await wait(p, () => /49 cents of \$1/.test(document.querySelector('.gl-cost').innerText));
  assert.equal(r.store.get('lisbonab').limit, 1);
  await r.press('Forget it', { exact: true });
  assert.equal(r.sent('drop').length, 0, 'it asks first');
  await r.press('Keep it', { exact: true });
  await r.press('Forget it', { exact: true });
  await r.press('Forget it', { exact: true });
  await p.getByText('Nothing planned yet').waitFor();
  assert.equal(r.store.list().length, 0);
  await r.press('Undo', { exact: true });
  await wait(p, () => document.querySelector('h1').textContent === 'Trip to Lisbon');
  r.fine();
});

test('what could not be done is said, and what was typed stays', { skip }, async (t) => {
  const r = await open(t), { p } = r;
  r.state.fail = 'I’m offline, so I can’t read that just now.';
  await r.k('say').fill('make it cheaper');
  await p.keyboard.press('Enter');
  await p.getByText(r.state.fail).first().waitFor(); // it is also told to a screen reader, whose line has the same words
  assert.equal(await r.k('say').inputValue(), 'make it cheaper');
  r.fine();
});

test('no key, no line, asleep, private, not all of the calendar: one line each, and the user can go on', { skip }, async (t) => {
  for (const [state, words] of [[{ key: false }, /need your OpenAI key/], [{ offline: true }, /line is down/], [{ awake: false }, /go on when I’m awake/], [{ partial: true }, /couldn’t see all of your calendar/]]) {
    const r = await open(t, { state });
    assert.match(await r.p.locator('.gl-notes').innerText(), words);
    assert.ok(await r.p.getByRole('button', { name: 'Done: Check your passport' }).isEnabled());
    r.fine();
    await r.p.close();
  }
});

test('keyboard alone, from the top to a decision, and less motion moves nothing', { skip }, async (t) => {
  const r = await open(t, { reduced: true }), { p } = r;
  await p.locator('h1').focus();
  const way = [];
  for (let i = 0; i < 9; i++) { await p.keyboard.press('Tab'); way.push(await p.evaluate(() => document.activeElement.dataset.k)); }
  assert.deepEqual(way.slice(0, 5), ['due', 'pick/s8/0', 'own/s8', 'you/s8', 'take']);
  await p.evaluate(() => { window.moves = 0; const old = Element.prototype.animate; Element.prototype.animate = function (f, o) { if (JSON.stringify(f).includes('translate(')) window.moves++; return old.call(this, f, o); }; });
  await r.press('Done: Check your passport');
  await wait(p, () => /5 of 16/.test(document.querySelector('.gl-how').innerText));
  assert.equal(await p.evaluate(() => window.moves), 0);
  r.fine();
});

test('the task list says until when a step of a goal is good, and to what it belongs', { skip }, async (t) => {
  const { NOW } = example, day = (n) => { const d = new Date(NOW); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const task = (id, title, by, more) => ({ id, title, kind: 'task', prompt: '', when: '', next: 0, on: true, done: 0, at: NOW, by, goal: 'lisbonab', goalTitle: by ? 'Trip to Lisbon' : '', ...more });
  const { p, errors } = await taskList(t, [task('a', 'Check your passport', day(-1)), task('b', 'Book the flight', day(0)), task('c', 'Book the hotel', day(1)), task('d', 'Buy a plug', day(4)), task('e', 'Pack', day(17)), task('f', 'Old one', day(-9)), task('g', 'Call home', '')]);
  const rows = await p.locator('.card').evaluateAll((all) => all.map((c) => c.innerText.replace(/\s+/g, ' ').trim()));
  const at = (title) => rows.find((r) => r.includes(title));
  assert.match(at('Check your passport'), /was for yesterday/);
  assert.match(at('Check your passport'), /Trip to Lisbon/);
  assert.match(at('Book the flight'), /Today/);
  assert.match(at('Book the hotel'), /by tomorrow/);
  assert.match(at('Buy a plug'), new RegExp(`by ${new Date(NOW + 4 * 864e5).toLocaleDateString('en-US', { weekday: 'long' })}`));
  assert.match(at('Pack'), /by Mar \d+/);
  assert.match(at('Old one'), /was for Feb \d+/);
  assert.doesNotMatch(at('Call home'), /Lisbon|by |was for/);
  assert.ok(rows.indexOf(at('Book the flight')) < rows.indexOf(at('Book the hotel')), 'today stands above later');
  if (process.env.BOB_GOALS_SHOTS) await p.waitForTimeout(600), await p.screenshot({ path: `${process.env.BOB_GOALS_SHOTS}/tasks.png` });
  assert.deepEqual(errors, []);
});

test('the page over the real part: from the wish to the plan, the yes, a tick, a fact and the way back', { skip }, async (t) => {
  const { hear } = require('./goals-heard'), b = await hear(t);
  b.work.gate = new Promise(() => {}); // his steps begin, and are not over during the test
  b.plans.ms = 1200;
  const r = await open(t, { goals: [], api: b.page }), { p } = r;
  const { tell } = b.ctx.home;
  b.ctx.home.tell = (page, data) => { tell(page, data); if (page === 'goals') r.tell(data); };
  await r.k('wish').fill('Get me ready for my trip to Lisbon in March');
  await p.keyboard.press('Enter');
  await r.k('answer').waitFor();
  await r.k('answer').fill('the 9th');
  await p.keyboard.press('Enter');
  await r.k('begin').waitFor();
  assert.match(await p.locator('.gl-due:not(.parting *)').innerText(), /19 days/);
  assert.equal(await p.locator('.gl-bones:not(.parting *)').count(), 0);
  await r.k('begin').click();
  await r.k('pause').waitFor();
  await p.locator('.gl-mine').waitFor();
  const [g] = b.store.list();
  assert.deepEqual([g.state, g.due.day], ['on', '2027-03-09']);
  // One of theirs is ticked and opened again.
  const mine = (await b.page.get(g.id)).next.yours;
  await r.press(`Done: ${mine.title}`);
  await p.waitForFunction(() => /1 of 1\d/.test(document.querySelector('.gl-how').innerText));
  assert.equal(b.store.get(g.id).steps.find((s) => s.id === mine.id).state, 'done');
  await r.k('undo').click();
  await p.waitForFunction(() => /0 of 1\d/.test(document.querySelector('.gl-how').innerText));
  // What a fact would touch comes from the same place as the change.
  await r.k('fact/budget').click();
  await r.k('edit/budget').fill('600 euros');
  await p.waitForFunction(() => document.querySelector('.gl-touch').textContent.length > 5);
  await r.k('keep/budget').click();
  await p.waitForFunction(() => /600 euros/.test(document.querySelector('[data-k="fact/budget"]')?.innerText));
  await r.k('say').fill('what is next');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => document.querySelector('[data-k=say]').value === '');
  await r.press('Forget it', { exact: true });
  await r.press('Forget it', { exact: true });
  await p.getByText('Nothing planned yet').waitFor();
  assert.equal(b.store.list().length, 0);
  await r.press('Undo', { exact: true });
  await p.waitForFunction(() => /Lisbon/.test(document.querySelector('h1').textContent));
  assert.equal(b.store.get(g.id).facts.find((f) => f.key === 'budget').value, '600 euros');
  r.fine();
});

test('without a key the way leads to Settings, and a guessed day is called one', { skip }, async (t) => {
  const plan = { id: 'planned1', title: 'Trip to Lisbon', wish: 'Get me ready for my trip', due: { day: '2027-03-16', text: '16 March', left: 26, sure: false, is: 'departure' }, question: '', trouble: 'I need your OpenAI key to plan this. Your wish is still here.' };
  const r = await open(t, { goals: [], state: { planning: [plan], key: false } }), { p } = r;
  assert.match(await p.locator('.gl-due:not(.parting *)').innerText(), /my guess/);
  assert.equal(await r.k('retry').count(), 0, 'it could not succeed');
  assert.ok(await r.k('to-settings').isVisible());
  r.fine();
});

test('a goal whose day is over can be put away', { skip }, async (t) => {
  const over = { ...structuredClone(example.going), due: { day: '2027-02-10', sure: true, from: 'said', is: 'departure', event: '' } }, r = await open(t, { goals: [over] }), { p } = r;
  await p.locator('[data-row="need/over"]').getByRole('button', { name: 'Put it away' }).click();
  await wait(p, () => !document.querySelector('[data-row="need/over"]'));
  assert.equal(r.store.get('lisbonab').state, 'done');
  r.fine();
});

test('a diamond moves along the line as a dot does, and rows of two parts do not cross', async () => {
  const fs = require('node:fs'), moves = fs.readFileSync(require.resolve('../src/renderer/home/goals-path.js'), 'utf8');
  assert.match(moves, /const from = [^\n]*translate: `/, 'the turn of an element turns its transform, and not its translate');
});
