'use strict';
// What only shows when all of Bob is there at once: a long job in front with others behind it, questions and a correction
// in the middle, a click that slips, a restart, and a job that is taken up again by those words alone.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { everyone, sleep } = require('./all-parts');
const { desktop } = require('./everyday');

const until = async (is, what, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end && !is(); ) await sleep(5);
  assert.ok(is(), what || String(is));
};
const heard = (body) => JSON.stringify(body.input.filter((i) => i.role !== 'developer'));
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

/** Twelve boxes on a page, and one more that is only asked for later. `slides`: under this one, once, another box gets the click. */
function form({ slides = 0 } = {}) {
  const ticks = {}, press = (n) => (d) => ((ticks[n] = (ticks[n] || 0) + 1), d.mark(`box ${n}`));
  const buttons = Object.fromEntries([...range(12), 'hotel'].map((n) => [`Box ${n}`, press(n)]));
  return { ticks, slides, screens: { form: { title: 'Trip - Forms', exe: 'forms', text: 'Twelve boxes to tick', buttons } } };
}

/** A model that ticks two at a time, knows only what it is told, and hears of the hotel when they say so. */
function worker(b, count, { plan = true, ms = 25 } = {}) {
  const done = new Set();
  let first = true, more = false;
  b.script.shift = () => {
    const said = heard(b.requests.at(-1));
    for (const m of said.matchAll(/ticked so far: ([\d, ]+)/g)) for (const n of m[1].split(',')) done.add(+n);
    if (/hotel/.test(said)) more = true;
    const left = [...range(count), ...(more ? ['hotel'] : [])].filter((n) => !done.has(n)).slice(0, 2);
    const head = first && plan ? 'plan Boxes 1 to 6 | Boxes 7 to 12\n' : '';
    first = false;
    left.forEach((n) => done.add(n));
    const step = left.includes(7) ? 'step 2\n' : '';
    return { text: left.length ? `${head}${step}${left.map((n) => `press Box ${n}`).join('\n')}\n` : 'done All the boxes are ticked.\n', ms };
  };
  return done;
}

/** Everything of Bob on the pretend desk with that form. */
async function bob(t, page, options = {}) {
  const b = await everyone(t, { real: true, bare: true, ...options });
  b.pc = desktop(b, page.screens, { start: 'form', ms: 1 });
  b.captions.length = 0;
  // Those behind his windows and the quick answers: by what is asked, as several ask at once.
  const answers = [], { create } = b.agent.socket;
  b.agent.socket.create = (body, how) => {
    if (how.aside) {
      const hit = answers.find((a) => a.re.test(JSON.stringify(body.input).slice(-110))); // what is asked stands at the end
      b.chats.unshift(hit ? hit.reply : 'done Nothing.');
    }
    return create.call(b.agent.socket, body, how);
  };
  return { ...b, answers };
}

test('twelve steps in front, two jobs behind, three questions, a wish that comes later: all of it is done, and once', { timeout: 60000 }, async (t) => {
  const page = form(), b = await bob(t, page), n = () => Object.keys(page.ticks).length;
  b.answers.push({ re: /thank you note/i, reply: 'The note is ready.\n\nThank you, Sam.' }, { re: /packing list/i, reply: 'The list is ready.\n\nSocks, shirts.' },
    { re: /capital of Portugal/, reply: 'Lisbon.' }, { re: /which one/i, reply: 'ANSWER The first one, as it was free.' });
  worker(b, 12);
  b.talk.submit('tick the twelve boxes of this form');
  await until(() => n() >= 1);
  b.talk.submit('also write a thank you note to Sam in the background');
  await until(() => n() >= 3);
  b.say('What is the capital of Portugal?');
  b.talk.submit('also write a packing list for three days in the background');
  await until(() => n() >= 5);
  b.say('How far are you?');
  await until(() => n() >= 7);
  b.say('And also tick the hotel box.');
  await until(() => n() >= 9);
  b.say('Which one did you pick and why?');
  await until(() => !b.agent.running && !b.talk.jobs.asides.length && !b.talk.jobs.queue.length, 'all of it is over');
  await sleep(60);
  assert.deepEqual(page.ticks, Object.fromEntries([...range(12), 'hotel'].map((x) => [x, 1])), 'each once, the late one too');
  const said = b.captions.join('\n');
  for (const re of [/Lisbon\./, /1 of 2|first|Boxes 1 to 6|Boxes 7 to 12/, /The first one, as it was free/, /All the boxes are ticked/, /note is ready/i, /list is ready/i]) assert.match(said, re);
  assert.ok(!b.requests.some((q) => /in the background|just begun/.test(heard(q))), 'the job in front hears no more of the others than what came of them');
  assert.ok(b.requests.length <= 10, `${b.requests.length} replies`);
});

test('he is stopped and closed; the next day “carry on” is enough, and no box is ticked twice', { timeout: 60000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-again-')), page = form();
  const first = await bob(t, page, { dir }), n = () => Object.keys(page.ticks).length;
  worker(first, 12);
  first.talk.submit('tick the twelve boxes of this form');
  await until(() => n() >= 7);
  first.say('stop');
  await until(() => !first.agent.running);
  const had = n();
  await sleep(700);
  first.quit();
  first.talk.end();
  await sleep(300);

  const b = await bob(t, page, { dir });
  let told = '';
  b.script.shift = () => {
    told ||= heard(b.requests.at(-1));
    const left = range(12).filter((x) => !page.ticks[x]).slice(0, 3);
    return { text: left.length ? `${left.map((x) => `press Box ${x}`).join('\n')}\n` : 'done All the boxes are ticked.\n', ms: 10 };
  };
  b.talk.submit('carry on');
  await until(() => b.agent.running, 'he knows what is meant');
  await until(() => !b.agent.running);
  assert.match(told, /tick the twelve boxes/, 'the wish itself');
  assert.match(told, /Boxes 7 to 12/, 'and where he was');
  assert.match(told, /Box 6|Boxes 1 to 6/);
  assert.ok(had >= 7 && had < 12);
  assert.deepEqual(Object.values(page.ticks), Array(12).fill(1));
  assert.match(b.captions.join('\n'), /Going on with/);
  assert.equal(b.captions.at(-1), 'All the boxes are ticked.');
});
