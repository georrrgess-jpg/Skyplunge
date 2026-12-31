'use strict';
// Changing a goal touches what it has to and nothing else; a wave of doing things again stops where nothing has changed.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { apply, settle, read, asked, print, halts } = require('../src/main/goals/change');
const { Goals, sound, stepOf, ready, over } = require('../src/main/goals/store');
const { shape } = require('../src/main/goals/plan');
const { place } = require('../src/main/goals/lay');
const { summary } = require('../src/main/goals/view');
const example = require('./goals-example');
const { step, out } = example;

const NOW = example.NOW, lie = { now: NOW };
const act = (goal, ...ops) => { const before = structuredClone(goal), got = apply(goal, ops, lie); assert.deepEqual(goal, before, 'the old one is untouched'); assert.deepEqual(sound(got.goal), got.goal, 'as the store keeps it'); return got; };
const seeded = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const res = (text) => out(text, { text });
const done = (id, who, more = {}) => step(id, `Step ${id}`, who, { state: 'done', ...(who === 'bob' ? { out: res(`old ${id}`), base: print(res(`old ${id}`)) } : who === 'decide' ? { answer: `old ${id}`, base: print(`old ${id}`), options: [{ label: `old ${id}`, why: '' }, { label: `new ${id}`, why: '' }] } : {}), ...more });
const goalOf = (steps, more = {}) => sound({ ...example.going, id: 'testtest', facts: [{ key: 'city', label: 'City', value: 'Lisbon', type: 'text', from: 'said' }], limit: 5, spent: 0, log: [], ...more, steps });

test('500 graphs: exactly what a slow and simple reckoning says is done again', () => {
  const rnd = seeded(3);
  let waves = 0;
  for (let i = 0; i < 500; i++) {
    const n = 2 + Math.floor(rnd() * 14), steps = Array.from({ length: n }, (_, k) => done(`s${k + 1}`, ['bob', 'bob', 'you', 'decide'][Math.floor(rnd() * 4)], { uses: rnd() < 0.25 ? ['city'] : [], needs: [...new Set(Array.from({ length: Math.floor(rnd() * 3) }, () => `s${1 + Math.floor(rnd() * k)}`))].filter(() => k) }));
    const differs = Object.fromEntries(steps.map((s) => [s.id, rnd() < 0.5])), g = goalOf(steps);
    // Slowly: a step is done again when it goes by the city, or when something that it needs was done again and came out different.
    const again = new Map(), look = new Set();
    for (const s of g.steps) {
      const wave = s.needs.some((x) => again.get(x) && differs[x]), direct = s.uses.includes('city') && !(s.who === 'decide' && !s.needs.length);
      if (s.who === 'you') { if (direct || wave) look.add(s.id); } else again.set(s.id, direct || wave);
    }
    let { goal: now, did } = apply(g, [{ op: 'set', key: 'city', value: 'Porto' }], lie);
    const seen = new Set(did.open.concat(did.stale));
    for (let turn = 0; ; turn++) {
      assert.ok(turn < 60);
      now = { ...now, steps: now.steps.map((s) => (s.state === 'stale' ? { ...s, redo: true } : s)) };
      const [next] = ready(now, '2027-02-18'), ask = now.steps.find((s) => s.who === 'decide' && s.state === 'open' && s.needs.every((x) => over(stepOf(now, x))));
      if (next) { seen.add(next.id); ({ goal: now } = settle(now, next.id, res(`${differs[next.id] ? 'new' : ' OLD '} ${next.id}`))); } else if (ask) { seen.add(ask.id); ({ goal: now } = apply(now, [{ op: 'answer', step: ask.id, text: `${differs[ask.id] ? 'new' : 'old'} ${ask.id}` }], lie)); } else break;
    }
    const expected = [...again].filter(([, yes]) => yes).map(([id]) => id).sort();
    if (expected.length > 2) waves++;
    assert.deepEqual([...seen].sort(), expected, `graph ${i}`);
    assert.deepEqual(now.steps.filter((s) => s.look).map((s) => s.id), [...look], `graph ${i}`);
    assert.ok(now.steps.every(over), `graph ${i}: all of it is over again`);
  }
  assert.ok(waves > 50, String(waves));
});

test('the flight is on another day: what goes by it, and the days that have to move', () => {
  const { goal: g, did } = act(example.going, { op: 'due', day: '2027-03-10' });
  assert.equal(g.due.is, 'departure');
  assert.deepEqual(did.set, ['due']);
  assert.deepEqual(did.stale, ['s1', 's11']);
  assert.deepEqual(did.halt, ['s4']);
  assert.equal(stepOf(g, 's4').state, 'open');
  assert.deepEqual(did.look, ['s12']);
  assert.equal(stepOf(g, 's3').state, 'open');
  assert.deepEqual(did.moved, [], 'what holds stays where it is, and what they have put there anyway');
  assert.ok(did.usd > 0.08 && !did.redo && did.asks, 'more than the limit leaves');
  const same = act(example.going, { op: 'due', day: '2027-03-09' }).did;
  assert.deepEqual([same.set, same.stale.length, same.halt.length, same.moved.length], [[], 0, 0, 0]);
  const soon = act(example.draft, { op: 'due', day: '2027-03-12' });
  assert.deepEqual(soon.did.moved, ['s6'], 'the last measuring belongs just before the end');
});

test('a fact: a guess that was right changes nothing, a new one costs nothing, little is done again by itself', () => {
  const g = goalOf([done('s1', 'bob', { uses: ['city'], what: 'Write about {city}.' }), step('s2', 'b', 'bob', { needs: ['s1'] }), done('s3', 'bob')]);
  const right = act(g, { op: 'set', key: 'city', value: 'lisbon' });
  assert.deepEqual([right.did.set, right.did.stale], [[], []]);
  const other = act(g, { op: 'set', key: 'City', value: 'Porto' });
  assert.deepEqual([other.did.stale, other.did.redo, other.did.asks], [['s1'], true, false]);
  assert.deepEqual(ready(other.goal, '2027-02-18').map((s) => s.id), ['s1'], 's2 waits for it');
  const poor = apply({ ...g, spent: 0.99, limit: 1 }, [{ op: 'set', key: 'city', value: 'Porto' }], lie);
  assert.deepEqual([poor.did.redo, poor.did.asks, ready(poor.goal, '2027-02-18')], [false, true, []]);
  const yes = act(poor.goal, { op: 'again', step: 's1' });
  assert.deepEqual(ready(yes.goal, '2027-02-18').map((s) => s.id), ['s1']);
  const fresh = act(g, { op: 'set', key: 'Dog sitter', value: 'Ann' });
  assert.deepEqual([fresh.did.set, fresh.goal.facts.at(-1).label, fresh.goal.facts.at(-1).from], [['dog_sitter'], 'Dog sitter', 'said']);
  assert.equal(act(fresh.goal, { op: 'set', key: 'dog_sitter', value: '' }).goal.facts.length, 1, 'gone');
  assert.equal(act(g, { op: 'set', key: 'city', value: '' }).goal.facts.length, 1, 'one that steps go by is only empty');
});

test('a wave stops at an equal result, and what stood there before is still to be seen', () => {
  const g = goalOf([done('s1', 'bob', { uses: ['city'] }), done('s2', 'bob', { needs: ['s1'] }), done('s3', 'you', { needs: ['s2'] }), step('s4', 'd', 'bob', { needs: ['s2'], state: 'going', hold: 0.02 })]);
  const { goal: a } = act(g, { op: 'set', key: 'city', value: 'Porto' });
  const equal = settle(a, 's1', res('OLD  s1'));
  assert.deepEqual([equal.stale, equal.look, equal.halt], [[], [], []]);
  const one = settle(a, 's1', res('something else'));
  assert.deepEqual([one.stale, one.redo], [['s2'], true]);
  assert.equal(stepOf(one.goal, 's1').old.text, 'old s1');
  const two = settle(one.goal, 's2', res('also'));
  assert.deepEqual([two.stale, two.look, two.halt], [[], ['s3'], ['s4']], 'one that runs with the old result stops');
  assert.equal(stepOf(two.goal, 's4').state, 'open');
  assert.deepEqual(settle(g, 'gone', res('x')).goal, g, 'a step that was dropped meanwhile');
});

test('a part is not built on until it is taken, and a try that was not good enough is never “what was there before”', () => {
  const g = goalOf([done('s1', 'bob', { uses: ['city'] }), done('s2', 'bob', { needs: ['s1'] })]), { goal: a } = act(g, { op: 'set', key: 'city', value: 'Porto' });
  const part = settle(a, 's1', { ...res('half'), checked: false }, { state: 'part', why: 'the price is missing' });
  assert.deepEqual([part.stale, stepOf(part.goal, 's1').state, stepOf(part.goal, 's1').why], [[], 'part', 'the price is missing']);
  const taken = act(part.goal, { op: 'take', step: 's1' });
  assert.deepEqual([stepOf(taken.goal, 's1').state, taken.did.stale], ['done', ['s2']]);
  const again = act(part.goal, { op: 'again', step: 's1' }), full = settle(again.goal, 's1', res('whole'));
  assert.deepEqual([stepOf(full.goal, 's1').old.text, full.stale], ['old s1', ['s2']]);
});

test('answers: a pick, their own words, another one later, and what only the plan knew', () => {
  const g = goalOf([done('s1', 'bob'), step('s2', 'Which?', 'decide', { needs: ['s1'], options: [{ label: 'Sintra', why: '' }, { label: 'Cascais', why: '' }], pick: 1 }), step('s3', 'c', 'bob', { needs: ['s2'], what: 'Plan {s2}.' })]);
  const a = act(g, { op: 'answer', step: 's2' });
  assert.deepEqual([stepOf(a.goal, 's2').answer, stepOf(a.goal, 's2').assumed], ['Cascais', false]);
  assert.deepEqual(ready(a.goal, '2027-02-18').map((s) => s.id), ['s3']);
  const b = settle(a.goal, 's3', res('the plan')).goal;
  assert.deepEqual(act(b, { op: 'answer', step: 's2', text: 'cascais' }).did.stale, []);
  assert.deepEqual(act(b, { op: 'answer', step: 's2', pick: 0 }).did.stale, ['s3']);
  const own = act(b, { op: 'answer', step: 's2', text: 'Évora' });
  assert.deepEqual([stepOf(own.goal, 's2').answer, own.did.stale], ['Évora', ['s3']]);
  assert.equal(act(g, { op: 'give', step: 's2', who: 'bob' }).goal.steps[1].assumed, true, '“you decide”');
  assert.equal(act(goalOf([step('s1', 'Which?', 'decide'), step('s2', 'b', 'bob', { needs: ['s1'] })]), { op: 'answer', step: 's1' }).did.refused[0].why, 'answer');
});

test('steps come, go, change hands and are ticked', () => {
  const g = example.going;
  const added = act(g, { op: 'add', step: { id: 'x', title: 'Find the opening times of the museum', who: 'bob', what: 'Find the opening times of the tile museum in Lisbon.', needs: ['s2', 'nothing'] } }, { op: 'add', step: { title: 'Visit the museum', who: 'you', needs: ['x'], minutes: 90 } });
  assert.deepEqual(added.did.added, ['s18', 's19']);
  const [museum, visit] = added.goal.steps.slice(-2);
  assert.deepEqual([museum.what, museum.uses, museum.needs, visit.needs], ['Find the opening times of the tile museum in {city}.', ['city'], ['s2'], ['s18']]);
  assert.ok(visit.day > museum.day);
  assert.equal(act(g, { op: 'add', step: { title: 'Book the restaurant', who: 'bob' } }).goal.steps.at(-1).who, 'you');

  const less = act(g, { op: 'drop', step: 's16' });
  assert.deepEqual(less.did.dropped, ['s16', 's8'], 'and the question that only it hung on');
  const mid = act(g, { op: 'drop', step: 's2' });
  assert.deepEqual([stepOf(mid.goal, 's3').needs, stepOf(mid.goal, 's3').what.startsWith('Book Morning, direct')], [['s1'], true]);
  assert.deepEqual(act(g, { op: 'drop', step: 's4' }).did.halt, ['s4']);

  const mine = act(g, { op: 'give', step: 's4', who: 'you' });
  assert.deepEqual([mine.did.halt, stepOf(mine.goal, 's4').who, stepOf(mine.goal, 's4').check], [['s4'], 'you', null]);
  assert.equal(act(g, { op: 'give', step: 's3', who: 'bob' }).did.refused[0].why, 'binds', 'he does not book');
  assert.equal(stepOf(act(g, { op: 'give', step: 's12', who: 'bob' }, { op: 'give', step: 's6', who: 'you' }).goal, 's6').who, 'you');
  assert.deepEqual(act(g, { op: 'give', step: 's14', who: 'bob' }).did.refused.map((r) => r.why), ['hands'], 'nobody looks at a passport for them');

  const ticked = act(g, { op: 'tick', step: 's14', on: true }, { op: 'tick', step: 's10', on: true }, { op: 'take', step: 's12' });
  assert.deepEqual(['s14', 's10', 's12'].map((id) => [stepOf(ticked.goal, id).state, stepOf(ticked.goal, id).look]), [['done', ''], ['done', ''], ['done', '']]);
  assert.equal(stepOf(act(ticked.goal, { op: 'tick', step: 's14', on: false }).goal, 's14').state, 'open');
  assert.equal(stepOf(act(g, { op: 'skip', step: 's10' }).goal, 's10').state, 'skipped');
  assert.equal(stepOf(act(g, { op: 'skip', step: 's15', on: false }).goal, 's15').state, 'open');
});

test('moving a step fixes it, an order that changes is done again, and names and limits', () => {
  const g = example.going, moved = act(g, { op: 'move', step: 's6', day: '2027-02-27' });
  assert.deepEqual([moved.did.moved, stepOf(moved.goal, 's6').fixed], [['s6'], true]);
  assert.equal(stepOf(act(moved.goal, { op: 'move', step: 's6', day: '' }).goal, 's6').fixed, false);
  const edit = act(g, { op: 'edit', step: 's7', what: 'Find three day trips from Lisbon for a rainy day.' });
  assert.deepEqual([edit.did.stale, stepOf(edit.goal, 's7').uses], [['s7'], ['city']]);
  assert.deepEqual(act(g, { op: 'edit', step: 's7', title: 'Look for day trips' }).did.stale, [], 'another name is no other order');
  assert.equal(act(g, { op: 'limit', usd: 0.8 }).goal.limit, 0.8);
  assert.equal(act(g, { op: 'name', title: 'Portugal' }).goal.title, 'Portugal');
  const { did, goal } = act(g, { op: 'move', step: 's6', day: '2027-02-01' }, { op: 'move', step: 's1', day: '2027-03-01' }, { op: 'tick', step: 'nobody' }, { op: 'limit', usd: 9999 }, { op: 'due', day: '2027-01-01' }, { op: 'due', day: 'soon' }, { op: '__proto__' }, { op: 'constructor' }, null, { op: 'again', step: 's10' });
  assert.deepEqual(did.refused.map((r) => r.why), ['past', 'over', 'gone', 'wrong', 'past', 'wrong', 'wrong', 'wrong', 'wrong']);
  assert.equal(stepOf(goal, 's10').state, 'open', 'and what could be done is done');
});

test('undo restores byte for byte, and says which jobs have to stop', () => {
  const store = new Goals({ now: () => NOW }), { id } = store.add({ ...example.going }), before = store.put(example.going.steps ? { ...store.get(id), title: 'Lisbon' } : null), bytes = JSON.stringify(before);
  store.put(apply(before, [{ op: 'set', key: 'city', value: 'Porto' }, { op: 'drop', step: 's16' }], lie).goal);
  assert.notEqual(JSON.stringify(store.get(id)), bytes);
  const was = store.get(id), back = store.back(id);
  assert.equal(stepOf(back, 's4').state, 'open', 'its job was stopped by the change');
  assert.equal(JSON.stringify({ ...back, steps: back.steps.map((s) => (s.id === 's4' ? { ...s, state: 'going', hold: 0.07 } : s)) }), bytes);
  assert.deepEqual(halts(was, back), []);
  assert.deepEqual(halts(before, was), ['s4']);
});

test('a goal from the wish to the end, day by day, with a change and an undo on the way', () => {
  let now = +new Date(2027, 1, 1, 9), usd = 0;
  const day = () => new Date(now).toLocaleDateString('sv'), store = new Goals({ now: () => now }), s = (id, title, who, needs = [], more = {}) => ({ id, title, who, needs, what: title, ...more });
  const { goal: plan } = shape({ title: 'Trip to Lisbon', facts: [{ key: 'city', value: 'Lisbon' }], steps: [s('a', 'Compare hotels in Lisbon', 'bob'), s('b', 'Which hotel?', 'decide', ['a']), s('c', 'Book the hotel', 'you', ['b'], { latest: 7 }), s('d', 'Write a day plan for {b}', 'bob', ['b']), s('e', 'Find museums in Lisbon', 'bob'), s('f', 'Pack', 'you', ['d'], { latest: 1, earliest: 2 })] }, { wish: 'my trip to Lisbon', now, due: { day: '2027-03-09', sure: true, from: 'said' } });
  const { id } = store.add(place(plan, { now }).goal), alter = (...ops) => { const { goal, did } = apply(store.get(id), ops, { now }); store.put(goal); return did; };
  store.put({ ...store.get(id), state: 'on', begun: now });
  const work = () => {
    for (let turn = 0; turn < 20; turn++) {
      const [next] = ready(store.get(id), day());
      if (!next) return;
      store.mark(id, next.id, { state: 'going', hold: 0.05, tries: 1 });
      const got = settle(store.get(id), next.id, res(`${next.title} in ${store.get(id).facts[0].value}`));
      store.put(got.goal, { undo: false });
      store.mark(id, next.id, { at: now, usd: 0.05 }, { spent: 0.05 });
      usd += 0.05;
    }
    assert.fail('no end');
  };
  work();
  assert.deepEqual(store.get(id).steps.map((x) => x.state), ['done', 'open', 'open', 'open', 'done', 'open']);
  store.mark(id, 's2', { options: [{ label: 'Alfama' }, { label: 'Baixa' }], pick: 0 });
  alter({ op: 'answer', step: 's2' });
  work();
  const did = alter({ op: 'set', key: 'city', value: 'Porto' });
  assert.deepEqual([did.stale, did.redo, did.asks], [['s1', 's5'], false, true], 'fourteen cents are asked about');
  work();
  assert.equal(stepOf(store.get(id), 's1').state, 'stale', 'and until then nothing is done again');
  alter({ op: 'again', step: 's1' }, { op: 'again', step: 's5' });
  work();
  assert.deepEqual(['s1', 's5', 's2'].map((x) => stepOf(store.get(id), x).state), ['done', 'done', 'open'], 'other hotels, so the question is there again');
  store.back(id);
  store.back(id);
  assert.deepEqual([stepOf(store.get(id), 's1').out.text, stepOf(store.get(id), 's2').answer, store.get(id).facts[0].value], ['Compare hotels in Lisbon in Lisbon', 'Alfama', 'Lisbon']);
  assert.ok(Math.abs(store.get(id).spent - usd) < 1e-6, 'the money is spent all the same');
  for (let n = 0; n < 40 && store.get(id).state !== 'done'; n++) {
    const yours = summary(store.get(id), now);
    assert.equal(yours.late, false, `${day()}: ${yours.next}`);
    for (const x of store.get(id).steps) if (x.who === 'you' && !over(x) && x.day <= day() && x.needs.every((y) => over(stepOf(store.get(id), y)))) alter({ op: 'tick', step: x.id });
    work();
    now = +new Date(new Date(now).getFullYear(), new Date(now).getMonth(), new Date(now).getDate() + 1, 9);
    if (store.get(id).state !== 'done') store.put(place(store.get(id), { now }).goal, { undo: false });
  }
  assert.equal(store.get(id).state, 'done');
  assert.ok(day() <= '2027-03-09', day());
});

test('what the model reads out of a sentence is held to the same rules', () => {
  const g = example.going, said = 'Make it cheaper, 600 euros at most, and add a visit to the tile museum';
  const { ops } = read({ ops: [{ op: 'set', key: 'budget', value: '600 euros' }, { op: 'set', key: 'people', value: '3' }, { op: 'limit', usd: 20 }, { op: 'add', step: { id: 'm', title: 'Visit the tile museum', who: 'you', needs: ['s9', 'zzz'], day: '2020-01-01' } }, { op: 'drop', step: 'Get travel insurance' }] }, g, { said });
  assert.deepEqual(ops.map((o) => o.op), ['set', 'set', 'add', 'drop'], 'never the limit');
  assert.deepEqual([ops[0].from, ops[1].from, ops[2].step.needs, ops[3].step], ['said', 'guess', ['s9'], 's15']);
  assert.deepEqual(read({ ask: 'Which museum?' }, g), { ask: 'Which museum?' });
  for (const bad of [null, {}, { ops: [] }, { ops: [{ op: 'limit', usd: 1 }] }, { ops: [{ op: 'drop', step: 's99' }] }, { ops: [{ op: 'due', day: 'Friday' }] }, { ops: [{ op: 'add', step: {} }] }, { ops: 'x' }]) assert.ok(read(bad, g).wrong, JSON.stringify(bad));
  const sent = asked(g, said, NOW);
  assert.deepEqual([sent.goal.steps.length, sent.said], [17, said]);
  assert.ok(JSON.stringify(sent).length < 5000, `${JSON.stringify(sent).length} letters`);
});

test('a result is told from another by what others go by, and not by blanks and capitals', () => {
  assert.equal(print(res('Three  hotels\n')), print(res('three hotels')));
  assert.notEqual(print(out('x', { table: { head: ['a'], rows: [{ cells: ['1'] }] } })), print(out('x', { table: { head: ['a'], rows: [{ cells: ['2'] }] } })));
  assert.equal(print(null), '');
});
