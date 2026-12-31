'use strict';
// The days of a plan: 2,000 graphs by a fixed seed, and the cases in which days are easily lost.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { lay, place, lasts, strain, loadOf } = require('../src/main/goals/lay');
const { add, between } = require('../src/main/goals/when');
const { over } = require('../src/main/goals/store');
const { step } = require('./goals-example');

const NOW = +new Date(2027, 1, 18, 9, 30), TODAY = '2027-02-18'; // a Thursday
const goal = (due, steps) => ({ due: due && { day: due, sure: true }, steps });
const seeded = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const at = (day, h) => +new Date(...day.split('-').map((x, i) => x - (i === 1)), h);

function drawn(rnd, { most = 24, fixed = true } = {}) {
  const pick = (list) => list[Math.floor(rnd() * list.length)], n = 1 + Math.floor(rnd() * most), days = Math.floor(rnd() ** 2 * 300);
  const steps = Array.from({ length: n }, (_, i) => {
    const who = pick(['bob', 'bob', 'you', 'you', 'decide']), latest = rnd() < 0.2 ? Math.floor(rnd() * 20) : null;
    return step(`s${i + 1}`, `Step ${i + 1}`, who, { extra: i % 2 === 1, minutes: pick([5, 15, 30, 45, 60, 120, 300]), latest, earliest: rnd() < 0.1 ? (latest || 0) + Math.floor(rnd() * 5) : null, state: pick(['open', 'open', 'open', 'open', 'open', 'done', 'going', 'skipped', 'part']),
      needs: [...new Set(Array.from({ length: Math.floor(rnd() * 3) }, () => `s${1 + Math.floor(rnd() * i)}`))].filter((x) => i && x !== `s${i + 1}`), ...(fixed && who === 'you' && rnd() < 0.08 && { fixed: true, day: add(TODAY, Math.floor(rnd() * (days + 1))) }) });
  });
  const rows = Array.from({ length: Math.floor(rnd() * 40) }, () => { const start = at(add(TODAY, Math.floor(rnd() * (days + 3))), 7 + Math.floor(rnd() * 12)); return { start, end: start + pick([30, 60, 240, 600]) * 60e3 }; });
  return { goal: goal(rnd() < 0.1 ? null : add(TODAY, days), steps), lie: { now: NOW, rows, hours: { start: 9, end: 17 }, load: rnd() < 0.3 ? { [add(TODAY, 1)]: 50, [add(TODAY, 2)]: 20 } : {} } };
}

test('2,000 plans: in order, in time, two a day at the most, and the same again', () => {
  const rnd = seeded(7);
  let fit = 0, cut = 0;
  for (let i = 0; i < 2000; i++) {
    const { goal: g, lie } = drawn(rnd), got = lay(g, lie), open = g.steps.filter((s) => !over(s)), by = new Map(open.map((s) => [s.id, s])), day = got.days, where = `plan ${i}`;
    assert.deepEqual(Object.keys(day).sort(), open.map((s) => s.id).sort(), where);
    assert.deepEqual(lay(g, lie), got, where);
    assert.deepEqual(lasts(g), got.last, where);
    const count = {};
    for (const s of open) {
      if (s.fixed) assert.equal(day[s.id], s.day, `${where}: a fixed day stays`);
      if (s.who === 'you' && !s.fixed) count[day[s.id]] = (count[day[s.id]] || 0) + 1;
      if (s.fixed) continue;
      assert.ok(day[s.id] >= TODAY, where);
      if (g.due && s.earliest !== null) assert.ok(between(day[s.id], g.due.day) <= s.earliest, `${where}: not before its time`);
      for (const n of s.needs) if (by.has(n)) assert.ok(day[n] < day[s.id] || (day[n] === day[s.id] && s.who === 'bob' && by.get(n).who === 'bob'), `${where}: ${s.id} after ${n}`);
      if (got.fits && g.due) assert.ok(day[s.id] <= got.last[s.id] && day[s.id] <= g.due.day, `${where}: ${s.id} in time`);
    }
    assert.ok(Object.values(count).every((n) => n <= 2), `${where}: two a day`);
    assert.equal(got.late.some((id) => day[id] > got.last[id] || got.last[id] < TODAY), !got.fits, where);
    if (!g.due) assert.deepEqual([got.late, got.fits], [[], true], where);
    if (got.fits) { fit++; assert.deepEqual(got.cut, []); }
    else if (got.cut.length) { cut++; assert.ok(lay({ ...g, steps: g.steps.filter((s) => !got.cut.includes(s.id)) }, lie).fits, `${where}: that heals it`); }
  }
  assert.ok(fit > 1000 && cut > 20, `${fit} fit, ${cut} are healed by leaving something out`);
});

test('what he calls impossible is, against trying every way', () => {
  const rnd = seeded(11);
  let no = 0, wrong = 0;
  for (let i = 0; i < 1500; i++) {
    const { goal: g } = drawn(rnd, { most: 6, fixed: false });
    if (!g.due || between(TODAY, g.due.day) > 5) continue;
    const got = lay(g, { now: NOW }), open = g.steps.filter((s) => !over(s)), last = lasts(g);
    const ways = (k, days, n) => {
      if (k === open.length) return true;
      const s = open[k]; // drawn so that what a step needs stands before it
      for (let d = TODAY; d <= last[s.id]; d = add(d, 1)) {
        if (s.earliest !== null && between(d, g.due.day) > s.earliest) continue;
        if (s.needs.some((x) => days[x] && !(days[x] < d || (days[x] === d && s.who === 'bob' && open.find((y) => y.id === x).who === 'bob')))) continue;
        if (s.who === 'you' && (n[d] || 0) >= 2) continue;
        if (ways(k + 1, { ...days, [s.id]: d }, s.who === 'you' ? { ...n, [d]: (n[d] || 0) + 1 } : n)) return true;
      }
      return false;
    }, can = ways(0, {}, {});
    if (!can) { no++; assert.equal(got.fits, false, `plan ${i}`); } else if (!got.fits) wrong++;
  }
  assert.ok(no > 50, String(no));
  assert.ok(wrong <= 1, `${wrong} would have been possible`);
});

test('24 steps over a year with a full calendar are laid in no time', () => {
  const steps = Array.from({ length: 24 }, (_, i) => step(`s${i + 1}`, `Step ${i + 1}`, ['bob', 'decide', 'you', 'you'][i % 4], { needs: i > 3 ? [`s${i - 3}`] : [], minutes: 50 }));
  const rows = Array.from({ length: 1500 }, (_, i) => { const start = at(add(TODAY, i % 365), 9 + (i % 7)); return { start, end: start + 3600e3 }; }), g = goal(add(TODAY, 365), steps);
  for (let i = 0; i < 20; i++) lay(g, { now: NOW, rows });
  const from = process.hrtime.bigint();
  for (let i = 0; i < 10; i++) lay(g, { now: NOW, rows });
  const ms = Number(process.hrtime.bigint() - from) / 1e7;
  assert.ok(ms < 20, `${ms} ms`);
});

test('one a day on working days, spread over the weeks that there are, and an evening’s work on a weekend', () => {
  const you = (id, more) => step(id, id, 'you', more), { days } = lay(goal('2027-03-09', [you('s1'), you('s2'), you('s3'), you('s4', { minutes: 600 })]), { now: NOW });
  assert.deepEqual(days, { s1: '2027-02-18', s2: '2027-02-22', s3: '2027-02-23', s4: '2027-02-27' });
  assert.equal(lay(goal('2027-03-09', [you('s1', { minutes: 300 })]), { now: NOW, rows: Array.from({ length: 30 }, (_, i) => ({ start: at(add(TODAY, i), 11), end: at(add(TODAY, i), 15) })) }).days.s1, '2027-02-20', 'Saturday, as no working day has five hours');
  assert.deepEqual(lay(goal('2027-02-20', [you('s1'), you('s2')]), { now: NOW }).days, { s1: TODAY, s2: TODAY }, 'two small ones on one day rather than one on the last');
  assert.equal(lay(goal('2027-02-20', [you('s1', { minutes: 60 }), you('s2')]), { now: NOW }).days.s2, '2027-02-19', 'the day before when there is no other');
  assert.equal(lay(goal('2027-03-09', [you('s1')]), { now: NOW, load: { '2027-02-18': 50 } }).days.s1, '2027-02-19', 'another goal has the day already');
  assert.equal(lay(goal('2027-03-09', [you('s1')]), { now: +new Date(2027, 1, 18, 19) }).days.s1, '2027-02-19', 'this evening is no opening');
});

test('clock change, leap day, tomorrow, past and none', () => {
  const chain = [step('s1', 'a', 'bob'), step('s2', 'b', 'you', { needs: ['s1'], latest: 1, earliest: 1 }), step('s3', 'c', 'you', { needs: ['s2'], latest: 0, earliest: 0 })];
  assert.deepEqual(lay(goal('2027-03-29', chain), { now: NOW }).days, { s1: TODAY, s2: '2027-03-28', s3: '2027-03-29' }, 'over the night in which an hour is lost');
  assert.deepEqual(lay(goal('2028-03-01', chain), { now: +new Date(2028, 1, 20, 9) }).days, { s1: '2028-02-20', s2: '2028-02-29', s3: '2028-03-01' });
  assert.equal(lay(goal('2027-02-19', chain), { now: NOW }).fits, false);
  const past = lay(goal('2027-02-10', chain), { now: NOW });
  assert.deepEqual([past.fits, past.late], [false, ['s1', 's2', 's3']]);
  const free = lay(goal(null, chain), { now: NOW });
  assert.deepEqual([free.days, free.late, free.last], [{ s1: TODAY, s2: '2027-02-19', s3: '2027-02-22' }, [], { s1: null, s2: null, s3: null }]);
  assert.deepEqual(lay(goal('2027-03-09', []), { now: NOW }).days, {});
  const full = Array.from({ length: 30 }, (_, i) => ({ start: at(add(TODAY, i), 0), end: at(add(TODAY, i + 1), 0) })), busy = lay(goal('2027-03-09', [chain[0], { ...chain[1], latest: null, earliest: null }]), { now: NOW, rows: full });
  assert.deepEqual([busy.fits, busy.tight, busy.late], [true, ['s2'], []], 'a full calendar is said, and is no reason to give up');
});

test('what is tight, what is late, and what to leave out', () => {
  const party = goal('2027-02-20', [step('s1', 'Order the cake', 'you', { latest: 1 }), step('s2', 'Shop', 'you'), step('s3', 'Find games', 'bob')]), got = lay(party, { now: NOW });
  assert.ok(got.fits);
  const short = lay(goal('2027-02-19', ['s1', 's2', 's3', 's4', 's5'].map((id) => step(id, id, 'you', { minutes: 10, extra: id === 's2' }))), { now: NOW });
  assert.deepEqual([short.fits, short.late.length, short.cut], [false, 1, ['s2']]);
  assert.deepEqual(lay(goal('2027-02-19', ['s1', 's2', 's3', 's4', 's5'].map((id) => step(id, id, 'you', { minutes: 10 }))), { now: NOW }).cut, [], 'what is needed is never what he would leave out');
  assert.deepEqual(lay(goal('2027-02-20', [step('s1', 'Order the cake', 'you', { latest: 2 })]), { now: NOW }).tight, ['s1']);
});

test('what belongs to the end is for the end, and what others wait for comes early', () => {
  const trip = goal('2027-07-10', [step('s1', 'Pack', 'you', { latest: 1 }), step('s2', 'Check your passport', 'you'), step('s3', 'Ask for days off', 'you'), step('s4', 'Buy a guide', 'you'), step('s5', 'Say what you like', 'you'), step('s6', 'Find day trips', 'bob', { needs: ['s5'] })]), { days, fits } = lay(trip, { now: NOW });
  assert.ok(fits && days.s1 >= '2027-07-06' && days.s1 <= '2027-07-09', `packed on ${days.s1}`);
  assert.deepEqual([days.s5, days.s2], [TODAY, '2027-02-19']);
  assert.ok(days.s3 > '2027-03-10' && days.s4 > '2027-04-10' && days.s4 < '2027-06-10', 'in turn, with room at the end');
  assert.ok(lay(goal('2027-02-22', trip.steps), { now: NOW }).fits, 'and with four days all of it is still in time');
});

test('the event moves away: what belongs to its last days goes with it, and the rest stays', () => {
  const party = place(goal('2027-03-20', [step('s1', 'Shop', 'you', { latest: 1 }), step('s2', 'Ask for days off', 'you')]), { now: NOW }).goal, next = place({ ...party, due: { ...party.due, day: '2027-04-10' } }, { now: NOW }).goal;
  assert.ok(next.steps[0].day >= '2027-04-06', next.steps[0].day);
  assert.equal(next.steps[1].day, party.steps[1].day);
});

test('a missed day is late only when time presses', () => {
  const plan = place(goal('2027-07-10', [step('s1', 'a', 'you')]), { now: NOW }).goal, tomorrow = NOW + 864e5, next = place(plan, { now: tomorrow });
  assert.deepEqual([strain(plan, tomorrow).late.size, next.lay.late, next.goal.steps[0].day], [0, [], '2027-02-19']);
  assert.ok(strain({ ...plan, steps: [{ ...plan.steps[0], fixed: true }] }, tomorrow).late.has('s1'), 'but a day that they have named themselves is one');
});

test('a day that holds is kept, a missed one stands for two days when time presses, and then moves on', () => {
  const plan = place(goal('2027-02-25', [step('s1', 'a', 'you'), step('s2', 'b', 'you', { needs: ['s1'] }), step('s3', 'c', 'decide'), step('s4', 'd', 'you', { needs: ['s3'] })]), { now: NOW }).goal, later = (n) => +new Date(2027, 1, 18 + n, 9);
  assert.deepEqual(place(plan, { now: NOW }).goal, plan, 'laid again, nothing moves');
  const moved = place({ ...plan, due: { ...plan.due, day: '2027-02-27' } }, { now: NOW });
  assert.deepEqual(moved.goal.steps, plan.steps, 'two days more touch nothing');
  const next = place(plan, { now: later(1) });
  assert.equal(next.goal.steps[0].day, TODAY);
  assert.deepEqual([next.lay.late, next.lay.fits], [['s1'], true]);
  assert.ok(next.goal.steps[1].day > '2027-02-19', 'what follows moves');
  assert.ok(strain(next.goal, later(1)).late.has('s1'));
  const week = place(plan, { now: later(4) });
  assert.ok(week.goal.steps[0].day >= '2027-02-22' && !week.lay.late.length, 'nobody comes back to a heap of late steps');
  assert.deepEqual(loadOf([{ id: 'a', state: 'on', steps: plan.steps }, { id: 'b', state: 'draft', steps: plan.steps }], 'c')[TODAY], 20);
});

test('however little fits, nothing of theirs is laid after the day they leave, and it is still called late', () => {
  const plan = goal('2027-02-19', Array.from({ length: 9 }, (_, i) => step(`s${i + 1}`, `Step ${i + 1}`, 'you', { minutes: 120, needs: i ? [`s${i}`] : [] }))), got = place(plan, { now: NOW });
  assert.ok(got.goal.steps.every((s) => s.day <= '2027-02-19'), got.goal.steps.map((s) => s.day).join(' '));
  assert.ok(!got.lay.fits && got.lay.late.length);
  assert.deepEqual(place(got.goal, { now: NOW }).goal, got.goal, 'laid again, nothing moves');
  const after = place(got.goal, { now: NOW + 5 * 864e5 }).goal;
  assert.ok(after.steps.every((s) => s.day), 'and once that day is over, the days go on');
});
