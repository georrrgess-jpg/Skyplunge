'use strict';
// Real phrases and schedules, with a clock we can advance without sleeping.
process.env.TZ = 'America/Toronto';
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { home } = require('./own-home');
const { TaskList } = require('../src/main/tasks/list');
const { Clock } = require('../src/main/tasks/clock');
const { Runner } = require('../src/main/tasks/runner');
const { TaskSkill } = require('../src/main/tasks/skill');
const { readWhen, whenText, MINUTE } = require('../src/main/tasks/when');

const at = (hour, minute = 0, day = 22) => new Date(2026, 11, day, hour, minute).getTime();
function setup(start = at(7)) {
  let time = start, request = 0;
  const now = () => time;
  const list = new TaskList(path.join(home, 'memory-only.json'), { now });
  list.save = () => {};
  const skill = new TaskSkill({ list, now, request: () => request, h24: false, monthFirst: true });
  const say = async (text) => {
    request++;
    const reply = await skill.match(text, { spoken: true })?.run();
    return reply?.answer;
  };
  const clock = new Clock(list, { now, later() {}, cancel() {} });
  const due = [];
  clock.on('due', (task, when) => due.push([task.id, when]));
  clock.on('missed', () => assert.fail('a skipped occurrence was reported as missed'));
  const go = (ms) => { time = ms; clock.look(); };
  return { list, skill, say, clock, go, due, rule: (s) => readWhen(s, { now: now() }).when };
}

test('an explicit clock time cannot cancel the opposite alarm, even straight after creation', async () => {
  for (const [set, other] of [
    ['9 AM', '9 PM'], ['9 PM', '9 AM'], ['9:30 am', '9:30 p.m.'], ['nine pm', 'nine am'],
    ['noon', '12 am'], ['midnight', '12 pm'], ['9 PM', '09:00'], ['9 AM', '9 in the evening'],
  ]) {
    const { say, list } = setup();
    await say(`Wake me up at ${set}`);
    const [alarm] = list.open();
    assert.ok(alarm, set);
    const reply = await say(`Cancel the ${other} alarm`);
    assert.equal(list.get(alarm.id), alarm, `${set} vs ${other} — ${reply}`);
    assert.match(reply, /no .*alarm|couldn’t find|don’t have/i);
    assert.match(await say(`Cancel the ${set} alarm`), /Deleted/);
    assert.equal(list.open().length, 0);
  }
});

test('bare hours ask which one, and an explicit answer or command selects exactly one', async () => {
  for (const [first, second, bare, choice] of [
    ['9 AM', '9 PM', '9', '9 pm'], ['9 AM', '9 PM', 'nine', 'the evening one'],
    ['noon', 'midnight', '12', '12 am'], ['9:15 AM', '9:15 PM', '9:15', '21:15'],
  ]) {
    const { say, list } = setup();
    await say(`Set an alarm for ${first}`);
    await say(`Set an alarm for ${second}`);
    const [two, one] = list.open();
    assert.match(await say(`Cancel the ${bare} alarm`), /Which one/);
    assert.deepEqual(list.open(), [two, one]);
    assert.match(await say(choice), /Deleted/);
    assert.deepEqual(list.open(), [one]);
    await say(`Set an alarm for ${second}`);
    await say(`Cancel my alarm at ${first}`);
    assert.equal(list.get(one.id), null);
    assert.equal(list.open().length, 1);
  }
});

test('an alarm selector cannot hit a regular reminder, to-do or job at that time', async () => {
  const { say, list, rule } = setup();
  const when = rule('at noon');
  const expected = [list.add({ title: 'Lunch', when }), list.add({ title: 'Wake up', prompt: 'open my calendar', when }), list.add({ title: 'Alarm' })].reverse();
  await say('Cancel the noon alarm');
  assert.deepEqual(list.open(), expected);
  await say('Set an alarm for noon');
  assert.match(await say('Cancel the 12 pm alarm'), /Deleted/);
  assert.deepEqual(list.open(), expected);
});

test('undoing a skip restores the same series and its actual next ring', async () => {
  const { say, list, clock, go, due } = setup();
  clock.start();
  await say('Remind me to stretch every day at 3 PM');
  const [t] = list.open();
  assert.equal(list.next(t), at(15));
  await say('Skip the stretch reminder today');
  assert.equal(list.next(t), at(15, 0, 23));
  await say('Undo that');
  assert.equal(list.get(t.id), t);
  assert.equal(t.skip, undefined);
  assert.equal(list.next(t), at(15));
  go(at(15));
  go(at(15));
  go(at(15, 0, 23));
  assert.deepEqual(due, [[t.id, at(15)], [t.id, at(15, 0, 23)]]);
});

test('undo restores a prior exception and a pending snooze without replaying past occurrences', async () => {
  const { say, list, go } = setup();
  await say('Remind me to stretch every day at 3 PM');
  const [t] = list.open();
  list.mark(t.id, { again: at(9) });
  await say('Skip the stretch reminder today');
  await say('Undo');
  assert.equal(list.next(t), at(9));
  await say('Skip the stretch reminder today');
  const previous = t.skip;
  await say('Pause the stretch reminder until Friday');
  await say('Undo');
  assert.equal(t.skip, previous);
  assert.equal(list.next(t), at(15, 0, 23));
  go(at(14, 59));
  await say('Skip the stretch reminder this week');
  go(at(15, 0));
  await say('Undo that');
  assert.equal(list.next(t), at(15, 0, 23));
});

test('skipping tomorrow leaves today alone and the clock skips only tomorrow', async () => {
  const { say, list, clock, go, due } = setup();
  clock.start();
  await say('Remind me to stretch every day at 3 PM');
  const [t] = list.open();
  await say('Skip the stretch reminder tomorrow');
  assert.equal(list.next(t), at(15));
  go(at(15));
  assert.equal(list.next(t), at(15, 0, 24));
  go(at(15, 0, 23));
  go(at(15, 0, 24));
  assert.deepEqual(due, [[t.id, at(15)], [t.id, at(15, 0, 24)]]);
});

test('repeating a disabled reminder request reports off and offers a working explicit switch', async () => {
  const { say, list, skill } = setup();
  const request = 'Remind me to stretch every day at 3 PM';
  await say(request);
  const [t] = list.open();
  await say('Turn off the stretch reminder');
  assert.equal(list.next(t), null);
  for (const answer of [await say(request), await say('When is my stretch reminder?'), await say('Do I have a reminder to stretch?'), skill.enter(request)]) {
    assert.match(answer, /off|disabled/i);
    assert.match(answer, /turn .*on|switch .*on/i);
    assert.doesNotMatch(answer, /^yes|i’ll remind|is set for/i);
  }
  assert.equal(list.next(t), null);
  assert.deepEqual(list.open(), [t]);
  await say('Turn it back on');
  assert.equal(list.next(t), at(15));
  assert.deepEqual(list.open(), [t]);
});

test('a job, reminder and different job with the same title and time are distinct', async () => {
  const { say, list, rule } = setup();
  const title = 'Check my email', when = rule('every day at 9 AM');
  const job = list.add({ title, when, prompt: 'check my email', on: false });
  await say('Remind me to check my email every day at 9 AM');
  const [reminder] = list.open();
  assert.equal(reminder.prompt, '');
  assert.equal(list.next(reminder), at(9));
  assert.equal(list.next(job), null);
  const other = list.add({ title, when, prompt: 'check my email and summarize it' });
  assert.equal(list.open().length, 3);
  assert.equal(list.add({ title, when: structuredClone(when), prompt: job.prompt }), job);
  await say('Cancel the email reminder');
  assert.deepEqual(list.open(), [other, job]);
  assert.equal(job.on, false);
});

test('identically displayed dates, cadences and seconds still keep distinct schedules', () => {
  const { list, rule } = setup();
  for (const [a, b] of [
    [{ type: 'at', at: at(8) }, { type: 'at', at: at(8) + 1000 }],
    [rule('every other day at 9'), { ...rule('every other day at 9'), anchor: '2026-12-23' }],
    [rule('every day at 9'), rule('every day at 9 starting tomorrow')],
    [rule('every 15 minutes'), { ...rule('every 15 minutes'), from: at(7) + MINUTE }],
    [{ type: 'once', times: [540], day: '2026-12-22' }, { type: 'once', times: [540, 720], day: '2026-12-22' }],
  ]) {
    assert.equal(whenText(a, { now: at(7) }), whenText(b, { now: at(7) }));
    const t = list.add({ title: 'Stretch', when: a });
    assert.notEqual(list.add({ title: 'Stretch', when: b }), t);
    assert.equal(list.add({ title: 'stretch', when: Object.fromEntries(Object.entries(a).reverse()) }), t);
  }
});

test('calendar and daily queries include recurring tasks even if an earlier day is still pending', async () => {
  const { say, list, skill } = setup();
  await say('Remind me to stretch every day at 3 PM');
  const [t] = list.open();
  assert.match(await say('What reminders do I have tomorrow?'), /stretch/i);
  assert.match(skill.during(at(0, 0, 23), at(0, 0, 24)).join(), /stretch/i);
  assert.equal(list.next(t), at(15));
  await say('Skip the stretch reminder tomorrow');
  assert.doesNotMatch(await say('What reminders do I have tomorrow?'), /stretch/i);
  assert.deepEqual(skill.during(at(0, 0, 23), at(0, 0, 24)), []);
  assert.match(await say('What reminders do I have on Friday?'), /stretch/i);
});

test('edits and repeated requests cannot quietly start a disabled job or bypass the price question', async () => {
  const { list, skill, say, rule } = setup();
  const job = list.add({ title: 'Check my email', prompt: 'check my email', when: rule('every 5 minutes'), on: false });
  assert.match(await say('check my email every 5 minutes'), /off/i);
  assert.equal(list.next(job), null);
  assert.match(await say('turn it back on'), /12 runs an hour.*limit.*okay/i);
  assert.equal(await say('no'), 'Okay.');
  assert.equal(list.next(job), null);
  list.edit(job.id, { when: rule('every 10 minutes') });
  assert.equal(list.next(job), null);
  assert.match(await say('enable the email task'), /6 runs an hour/);
  skill.own = () => false;
  await say('yes');
  assert.equal(list.next(job), null);
  skill.own = () => true;
  await say('enable the email task');
  await say('yes');
  assert.equal(list.next(job), at(7, 10));
});

function model(t, list) {
  const pack = require('../src/main/packs/tasks');
  const before = pack.tasks;
  t.after(() => { pack.tasks = before; });
  pack.tasks = {
    named: (title) => list.open().find((x) => x.title === title),
    price: (x) => x.when?.type === 'every' ? '12 runs an hour, up to your limit.' : '',
    change: (id, how) => list.turn(id, how === 'on'),
    save: (cmd, same) => same ? list.edit(same.id, cmd) : list.add(cmd),
  };
  return async (cmd, yes = false, text = 'Check my list') => {
    const questions = [], notes = [];
    const agent = { history: [{ role: 'user', text }], askApproval: async (q) => {
      questions.push(q);
      return { yes: typeof yes === 'function' ? yes() : yes };
    } };
    await pack.ops.task.run(agent, cmd, { batch: { notes, deny() {} } });
    return { questions, note: notes.join(' ') };
  };
}

test('the model reports a disabled duplicate truthfully and needs approval to activate a job', async (t) => {
  const { list, rule } = setup();
  const run = model(t, list);
  const reminder = { title: 'Stretch', prompt: '', when: rule('every day at 3 PM') };
  const off = list.add({ ...reminder, on: false });
  const reply = await run(reminder);
  assert.match(reply.note, /off/i);
  assert.match(reply.note, /switch .*on|turn .*on/i);
  assert.equal(list.next(off), null);
  const job = { title: 'Read mail', prompt: 'read new mail', when: rule('every 5 minutes') };
  const disabled = list.add({ ...job, on: false });
  const again = await run(job, true);
  assert.match(again.note, /off/i);
  assert.equal(list.next(disabled), null);
  const enable = { title: job.title, change: 'on' };
  const no = await run(enable);
  assert.match(no.questions[0], /read new mail.*12 runs an hour.*limit/);
  assert.equal(list.next(disabled), null);
  assert.equal((await run(enable, true)).questions.length, 1);
  assert.equal(list.next(disabled), at(7, 5));
});

test('a change of interval phase in the model path requires approval even when the label is unchanged', async (t) => {
  const { list, rule } = setup();
  const run = model(t, list);
  const job = { title: 'Read mail', prompt: 'read new mail', when: rule('every 5 minutes') };
  const item = list.add(job);
  const changed = { ...job, when: { ...job.when, from: at(7, 2) } };
  const no = await run(changed);
  assert.equal(no.questions.length, 1);
  assert.equal(list.next(item), at(7, 5));
  assert.equal((await run(changed, true)).questions.length, 1);
  assert.equal(list.next(item), at(7, 7));
});

test('time and next-item questions keep their requested category when other things are earlier', async () => {
  const { list, say, rule } = setup();
  list.add({ title: 'Breakfast', prompt: 'open notes', when: rule('at 7:10 am') });
  list.add({ title: 'Stretch', when: rule('at 8 am') });
  await say('Wake me up at 9 AM');
  await say('Wake me up at 9 PM');
  assert.match(await say('When is my next reminder?'), /stretch/i);
  assert.match(await say('When is my next alarm?'), /9 AM/);
  assert.doesNotMatch(await say('What’s my next alarm?'), /9 PM|stretch|breakfast/i);
  assert.match(await say('Do I have an alarm for 9 PM?'), /9 PM/);
  assert.doesNotMatch(await say('Do I have an alarm for 8 AM?'), /^Yes/i);
  assert.doesNotMatch(await say('Do I have a reminder to eat breakfast?'), /^Yes/i);
  assert.doesNotMatch(await say('Do I have a reminder for breakfast?'), /^Yes/i);
  assert.doesNotMatch(await say('Do I have an alarm set?'), /stretch|breakfast/i);
});

test('an ambiguous day-specific cancellation cannot delete a whole series', async () => {
  const { say, list, go } = setup();
  await say('Set a daily alarm for 9 AM');
  await say('Set a daily alarm for 9 PM');
  const [pm, am] = list.open();
  assert.match(await say('Cancel my alarm for tomorrow'), /Which one/);
  await say('the 9 PM one');
  assert.deepEqual(list.open(), [pm, am]);
  assert.equal(list.next(pm), at(21));
  assert.equal(list.next(am), at(9));
  go(at(22));
  assert.equal(list.next(pm, at(22)), at(21, 0, 24));
  assert.equal(list.next(am, at(22)), at(9, 0, 23));
  assert.match(await say('Cancel my alarm tomorrow at 9 AM'), /next/i);
  assert.deepEqual(list.open(), [pm, am]);
  assert.equal(list.next(am, at(22)), at(9, 0, 24));
});

test('a skip survives a restart after the skipped day without turning into a missed alert', async () => {
  const { say, list } = setup();
  await say('Remind me to stretch every day at 3 PM');
  const [t] = list.open();
  await say('Skip the stretch reminder today');
  const file = path.join(home, 'skip-restart.json');
  fs.writeFileSync(file, list.text());
  const now = () => at(7, 0, 23);
  const restarted = new TaskList(file, { now });
  restarted.save = () => {};
  const clock = new Clock(restarted, { now, later() {}, cancel() {} });
  clock.on('missed', () => assert.fail('a skipped day was treated as missed'));
  clock.start();
  assert.equal(restarted.next(restarted.get(t.id)), at(15, 0, 23));
});

test('pause until a clock time resumes at the boundary and leaves later days in place', async () => {
  const { list, say } = setup();
  await say('Remind me every hour to stretch');
  const [t] = list.open();
  await say('Pause the stretch reminder until 5 PM');
  assert.equal(list.next(t), at(17));
  assert.equal(list.next(t, at(17)), at(18));
  await say('Undo that');
  assert.equal(list.next(t), at(8));
});

test('a clock-time snooze works on a ringing timer and keeps its identity', async () => {
  const { list, skill, say } = setup();
  const runner = skill.runner = new Runner({ list, now: skill.now, talk: new EventEmitter() });
  const timer = list.add({ title: 'Timer', when: { type: 'timer', ms: MINUTE, ends: at(7), left: null } });
  list.mark(timer.id, { rang: at(7) });
  runner.set(timer.id, { state: 'ringing', heard: at(7), request: 0 });
  assert.match(await say('Snooze until 7:30 AM'), /7:30 AM/);
  assert.deepEqual(runner.ringing(), []);
  assert.equal(timer.rang, 0);
  assert.equal(timer.when.type, 'timer');
  assert.equal(list.next(timer), at(7, 30));
  assert.equal(timer.when.ms, 30 * MINUTE);
});

test('a failed or repeating snooze cannot dismiss the bell or convert a one-off into a series', async () => {
  const { list, skill, rule, say } = setup();
  const runner = skill.runner = new Runner({ list, now: skill.now, talk: new EventEmitter() });
  const alarm = list.add({ title: 'Alarm', when: rule('at 9 AM') });
  list.mark(alarm.id, { rang: at(7) });
  runner.set(alarm.id, { state: 'ringing', heard: at(7), request: 0 });
  const before = structuredClone(alarm);
  await say('Snooze every day at 9 AM');
  assert.deepEqual(alarm, before);
  assert.deepEqual(runner.ringing(), [alarm.id]);
  runner.snooze(alarm.id, { type: 'at', at: at(6) });
  assert.deepEqual(alarm, before);
  assert.deepEqual(runner.ringing(), [alarm.id]);
});

test('undoing a skip after a panel or automatic shutdown cannot switch a job back on', async () => {
  const { list, say, rule } = setup();
  const job = list.add({ title: 'Check my email', prompt: 'check my email', when: rule('every day at 9 AM') });
  await say('Skip the email task today');
  assert.equal(list.next(job), at(9, 0, 23));
  list.turn(job.id, false);
  await say('Undo that');
  assert.equal(job.on, false);
  assert.equal(list.next(job), null);
});

test('a confirmation is for the displayed action and price, even if a task changes mid-question', async (t) => {
  const { list, say, rule } = setup();
  const job = list.add({ title: 'Read mail', prompt: 'read my email', when: rule('every 5 minutes'), on: false });
  assert.match(await say('Enable the mail task'), /12 runs an hour/);
  list.edit(job.id, { when: rule('every minute') });
  await say('Yes');
  assert.equal(job.on, false);
  const run = model(t, list);
  await assert.rejects(run({ title: job.title, change: 'on' }, () => {
    list.edit(job.id, { prompt: 'read my news' });
    return true;
  }), /changed|again/i);
  assert.equal(job.on, false);
});

test('a price question cannot leave a batch partly rescheduled before a yes', async () => {
  const { list, say } = setup();
  list.add({ title: 'Read mail', prompt: 'read my email' });
  list.add({ title: 'Stretch' });
  assert.match(await say('Move all my tasks to every 5 minutes'), /12 runs an hour/);
  assert.ok(list.open().every((x) => !x.when));
  await say('no');
  assert.ok(list.open().every((x) => !x.when));
});

test('a disabled alarm answers status questions and remains off after an edit', async () => {
  const { list, say } = setup();
  await say('Wake me up at 9 AM');
  const [alarm] = list.open();
  await say('Turn off my alarm');
  assert.match(await say('Is my alarm set?'), /off/i);
  assert.match(await say('Is my 9 AM alarm on?'), /off/i);
  assert.match(await say('Move my alarm to 10 AM'), /off/i);
  assert.equal(list.next(alarm), null);
  await say('Turn it back on');
  assert.equal(list.next(alarm), at(10));
});

test('an alarm set with a label remains an alarm after renaming, saving and reopening', async () => {
  const { list, say } = setup();
  await say('Set an alarm for 9 AM called School');
  const [alarm] = list.open();
  assert.equal(alarm.title, 'School');
  assert.match(await say('When is my next alarm?'), /9 AM/);
  await say('Rename the school alarm to Bus');
  assert.equal(alarm.title, 'Bus');
  const file = path.join(home, 'named-alarm.json');
  fs.writeFileSync(file, list.text());
  const now = () => at(7);
  const reopened = new TaskList(file, { now });
  reopened.save = () => {};
  const skill = new TaskSkill({ list: reopened, now, h24: false });
  await skill.match('Cancel the 9 PM alarm', { spoken: true })?.run();
  assert.ok(reopened.get(alarm.id));
  await skill.match('Cancel the bus alarm', { spoken: true })?.run();
  assert.equal(reopened.open().length, 0);
});

test('named times, dotted suffixes and expressions crossing noon or midnight select the right alarm', async () => {
  for (const [phrase, expected] of [
    ['quarter to twelve PM', at(11, 45)], ['quarter to twelve AM', at(23, 45)],
    ['midday', at(12)], ['12:00 A.M.', at(0, 0, 23)], ['half past nine pm', at(21, 30)],
  ]) {
    const { list, say } = setup();
    await say(`Wake me up at ${phrase}`);
    const [alarm] = list.open();
    assert.ok(alarm, phrase);
    assert.equal(list.next(alarm), expected, phrase);
    await say(`Cancel the ${phrase} alarm`);
    assert.equal(list.open().length, 0, phrase);
  }
});

test('two separate skips leave the intervening reminders alone, including after undo and restart', async () => {
  const { list, say, skill } = setup();
  await say('Remind me to stretch every hour');
  const [t] = list.open();
  await say('Skip the stretch reminder tomorrow');
  await say('Skip the stretch reminder once');
  assert.equal(list.next(t), at(9));
  assert.deepEqual(skill.during(at(0, 0, 23), at(0, 0, 24)), []);
  await say('Undo that');
  assert.equal(list.next(t), at(8));
  assert.deepEqual(skill.during(at(0, 0, 23), at(0, 0, 24)), []);
  await say('Skip the stretch reminder once');
  const file = path.join(home, 'disjoint-skips.json');
  fs.writeFileSync(file, list.text());
  const reopened = new TaskList(file, { now: () => at(7) });
  const restored = reopened.get(t.id);
  assert.equal(reopened.next(restored), at(9));
  assert.equal(reopened.next(restored, at(23)), at(0, 0, 24));
});

test('a mixed request reports its disabled duplicate and the follow-up refers only to that reminder', async () => {
  const { say, list, skill } = setup();
  await say('Remind me to stretch at 9 AM');
  await say('Turn off the stretch reminder');
  const [off] = list.open();
  const answer = await say('Remind me to stretch at 9 AM and 3 PM');
  assert.match(answer, /3 PM/);
  assert.match(answer, /off|disabled/i);
  assert.equal(list.open().length, 2);
  assert.equal(list.next(off), null);
  assert.deepEqual(skill.context().recent, [off.id]);
  await say('Turn it back on');
  assert.equal(list.next(off), at(9));
});

test('a wrong calendar date never moves a reminder to today or to the end of a shorter month', () => {
  const { rule } = setup();
  for (const date of ['2027-02-29', '2027-13-09', 'February 30', 'April 31', 'February 29 2027']) {
    assert.ok(!rule(`${date} at 9 AM`), date);
  }
  assert.equal(rule('February 29 at 9 AM').day, '2028-02-29');
  assert.equal(rule('February 29 2028 at 9 AM').day, '2028-02-29');
});

test('invalid clock ranges are rejected safely, including impossible AM and PM hours', () => {
  const { rule } = setup();
  for (const range of ['14 PM and 5 PM', '9 AM and 24:12', '9 AM and 25:30']) {
    assert.ok(!rule(`every hour between ${range}`), range);
  }
  assert.deepEqual(rule('every hour between 9 AM and 5 PM').between, [540, 1020]);
});

test('the actual panel and model bindings keep one title from changing the wrong task', async (t) => {
  const b = await require('./whole').whole(t);
  const pack = require('../src/main/packs/tasks');
  const a = b.list.add({ title: 'Wake up', when: { type: 'day', n: 1, anchor: '2020-01-01', times: [540] } });
  const p = b.list.add({ title: 'Wake up', when: { ...a.when, times: [1260] } });
  await assert.rejects(pack.ops.task.run({ history: [] }, { title: 'Wake up', change: 'delete' }, { batch: { notes: [] } }), /several|choose/i);
  assert.ok(b.list.get(a.id) && b.list.get(p.id));
  b.page('turn', { id: p.id, on: false });
  b.page('edit', { id: p.id, when: 'Every day at 10 PM' });
  assert.equal(b.list.next(p), null);
  const job = b.list.add({ title: 'Read mail', when: { type: 'every', from: Date.now(), ms: 5 * MINUTE } });
  b.page('edit', { id: job.id, prompt: 'Read my email' });
  assert.equal(job.on, false);
  assert.match(b.last('tasks:told').text, /12 runs an hour/);
});

test('a model cannot mistake a question about a disabled reminder for permission to turn it on', async (t) => {
  const { list, rule } = setup();
  const run = model(t, list);
  const item = list.add({ title: 'Stretch', when: rule('every day at 3 PM'), on: false });
  for (const question of ['Is the stretch reminder on?', 'What reminders do I have on Friday?', 'Read my reminders again']) {
    const reply = await run({ title: item.title, change: 'on' }, false, question);
    assert.equal(reply.questions.length, 1, question);
    assert.equal(item.on, false, question);
  }
});

test('an alarm, timer and reminder ringing together can be dealt with separately', async () => {
  const { list, skill, say } = setup();
  const runner = skill.runner = new Runner({ list, now: skill.now, talk: new EventEmitter() });
  const alarm = list.add({ title: 'Alarm', when: { type: 'at', at: at(7) } });
  const reminder = list.add({ title: 'Feed the cat', when: { type: 'at', at: at(7) } });
  const timer = list.add({ title: 'Timer', when: { type: 'timer', ms: MINUTE, ends: at(7), left: null } });
  for (const t of [alarm, reminder, timer]) {
    list.mark(t.id, { rang: at(7) });
    runner.set(t.id, { state: 'ringing', heard: at(7), request: 0 });
  }
  await say('Stop the timer');
  assert.deepEqual(runner.ringing(), [alarm.id, reminder.id]);
  assert.equal(list.get(timer.id), null);
  await say('Snooze the alarm for 10 minutes');
  assert.deepEqual(runner.ringing(), [reminder.id]);
  assert.equal(list.next(alarm), at(7, 10));
  await say('Dismiss the reminder');
  assert.deepEqual(runner.ringing(), []);
  assert.equal(list.next(alarm), at(7, 10));
});

test('a date-specific cancellation selects only tomorrow’s one-off or recurring alarm', async () => {
  const { list, say } = setup();
  await say('Wake me up at 9 AM');
  await say('Wake me up tomorrow at 9 AM');
  const [tomorrow, today] = list.open();
  await say("Cancel tomorrow's 9 AM alarm");
  assert.equal(list.get(tomorrow.id), null);
  assert.equal(list.next(today), at(9));
  await say('Set an alarm every day at 10 AM');
  const [daily] = list.open();
  await say('Disable the 10 AM alarm tomorrow');
  assert.equal(list.next(daily), at(10));
  assert.equal(list.next(daily, at(23)), at(10, 0, 24));
});

test('a wake-up reminder with a different subject does not become an alarm', async () => {
  const { list, say } = setup();
  await say('Remind me to wake Sam at 8 AM');
  const [reminder] = list.open();
  assert.equal(reminder.title, 'Wake Sam');
  await say('Cancel my 8 AM alarm');
  assert.equal(list.next(reminder), at(8));
  assert.equal(list.get(reminder.id), reminder);
});

test('skipping tomorrow covers precisely the local day on both DST changes', async () => {
  for (const [month, day] of [[2, 7], [10, 31]]) {
    const morning = (delta) => new Date(2026, month, day + delta, 9).getTime();
    const { list, say } = setup(morning(0) - 60 * MINUTE);
    await say('Remind me to stretch every day at 9 AM');
    const [item] = list.open();
    await say('Skip the stretch reminder tomorrow');
    assert.equal(list.next(item), morning(0));
    assert.equal(list.next(item, morning(0)), morning(2));
    await say('Undo that');
    assert.equal(list.next(item, morning(0)), morning(1));
  }
});

test('AM and PM alarms created together can be managed independently even when recurring', async () => {
  const { say, list } = setup();
  await say('Set a daily alarm for 9 AM and 9 PM');
  assert.match(await say('Cancel the 9 alarm'), /which one/i);
  await say('9 PM');
  assert.equal(list.open().length, 1);
  assert.equal(list.next(list.open()[0]), at(9));
  assert.equal(list.next(list.open()[0], at(9)), at(9, 0, 23));
});

test('a clock-specific request never deletes other times in an existing shared rule', async () => {
  const { say, list } = setup();
  const t = list.add({ title: 'Alarm', when: { type: 'day', n: 1, anchor: '2026-12-22', times: [540, 1260] } });
  await say('Cancel the 9 AM alarm');
  assert.equal(list.get(t.id), t);
  assert.equal(list.next(t), at(21));
  await say('Undo');
  assert.equal(list.next(t), at(9));
  await say('Cancel the 9 PM alarm');
  assert.equal(list.next(t), at(9));
  assert.equal(list.next(t, at(9)), at(9, 0, 23));
});

test('batch activation discloses the combined cost and a refusal leaves every job off', async () => {
  const { list, say, rule } = setup();
  list.add({ title: 'Read mail', prompt: 'Read my mail', when: rule('every 5 minutes'), on: false });
  list.add({ title: 'Read news', prompt: 'Read the news', when: rule('every 10 minutes'), on: false });
  const answer = await say('Enable all my tasks');
  assert.match(answer, /18 runs an hour/);
  assert.match(answer, /\$1, your limit/);
  await say('No');
  assert.equal(list.count(), 0);
});

test('a calendar question about an ambiguous next Friday asks for a date instead of reporting an empty day', async () => {
  const { say } = setup();
  await say('Remind me to stretch every day at 3 PM');
  assert.match(await say('What reminders do I have next Friday?'), /which|what date|mean/i);
  assert.match(await say('December 25'), /stretch/i);
});

test('a shared rule accepts a bare PM clarification and a dated skip leaves the evening intact', async () => {
  const { say, list } = setup();
  const t = list.add({ title: 'Alarm', when: { type: 'day', n: 1, anchor: '2026-12-22', times: [540, 1260] } });
  await say('Cancel the 9 AM alarm tomorrow');
  assert.equal(list.next(t), at(9));
  assert.equal(list.next(t, at(21)), at(21, 0, 23));
  await say('Undo that');
  assert.equal(list.next(t, at(21)), at(9, 0, 23));
  assert.match(await say('Cancel the 9 alarm'), /which one/i);
  await say('PM');
  assert.deepEqual(t.when.times, [540]);
});

test('two disabled reminders are reported as off, without offering to turn on just the first one', async () => {
  const { say, list } = setup();
  await say('Remind me to stretch at 9 AM and 3 PM');
  await say('Turn off all my reminders');
  assert.equal(list.count(), 0);
  const answer = await say('Do I have a reminder to stretch?');
  assert.doesNotMatch(answer, /^yes/i);
  assert.match(answer, /off.*turn them back on/i);
  await say('Turn them back on');
  assert.equal(list.count(), 2);
});

test('repeating a dated skip cannot spill over to another day on a multi-time schedule', async () => {
  const { say, list } = setup();
  const t = list.add({ title: 'Alarm', when: { type: 'day', n: 1, anchor: '2026-12-22', times: [540, 1260] } });
  for (let n = 0; n < 2; n++) {
    await say('Skip the 9 AM alarm tomorrow');
    assert.equal(list.next(t), at(9));
    assert.equal(list.next(t, at(21)), at(21, 0, 23));
  }
  await say('Turn on all my alarms');
  assert.equal(list.next(t, at(21)), at(21, 0, 23));
});

test('alarm status works on an empty list and for a mismatched hour', async () => {
  const { say } = setup();
  assert.match(await say('Is my alarm set?'), /no .*alarm|couldn’t find.*alarm/i);
  await say('Wake me at 9 AM');
  assert.match(await say('When is my 9 PM alarm?'), /no .*alarm|couldn’t find.*alarm/i);
});
