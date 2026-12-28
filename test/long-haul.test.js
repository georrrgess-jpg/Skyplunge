'use strict';
// Left alone with a long job: nothing of it is lost or done twice, whatever comes in between, and what he says at
// the end is so. The model behind it errs, see long-world.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const EventEmitter = require('node:events');
const Module = require('node:module');
const { bob, hurry, rows, worker, count, tell, LIES, TRUTHS, page } = require('./long-world');
const { sleep } = require('./rig');
const { OPS } = require('../src/main/ops');
const { Tally, spread } = require('../src/main/long/tally');
const { Ledger } = require('../src/main/long/ledger');
const { Known, unfounded, undone } = require('../src/main/long/truth');
const { pressing } = require('../src/main/long/matters');

const gone = () => Object.assign(new Error("Can't reach OpenAI. Check your internet connection."), { code: 'network' });
const until = async (ok, ms = 8000) => {
  for (const end = Date.now0() + ms; !ok(); ) {
    if (Date.now0() > end) throw new Error('it never came to that');
    await sleep(2);
  }
};

// --- many things, one by one -----------------------------------------------------------------------------
test('sixty rows with two locked ones, one passed over, two fresh pages and a model that says “all”: a true sum', async (t) => {
  const { ticks, screens } = rows(60, [17, 41]), r = bob(t, screens, { model: worker(60, { forgets: [30], fresh: (n) => [8, 15].includes(n) && r.agent.socket.generation++ }) });
  hurry(t, r);
  const said = await r.ask('tick all 60 rows in this register');
  assert.deepEqual(count(ticks, 60), { once: 58, twice: 0, never: [17, 41] });
  assert.equal(said, '58 of 60 are done. Not done: Row 17 (it is not there) and Row 41 (it is not there).');
});

test('a job of more than a hundred steps that gets on is not stopped to ask', async (t) => {
  const { ticks, screens } = rows(118), r = bob(t, screens, { model: worker(118, { each: 1 }) });
  hurry(t, r);
  assert.equal(await r.ask('tick all 118 rows in this register', 40000), 'All 118 rows are ticked.');
  assert.equal(count(ticks, 118).once, 118);
});

test('and one that does not get on is, long before it has cost much', async (t) => {
  let n = 0;
  const r = bob(t, page('Nothing here'), { model: () => `key ${['down', 'up', 'home', 'end'][n++ % 4]} ${'tab '.repeat((n % 5) + 1)}` });
  r.input.combo = async () => r.stir();
  hurry(t, r);
  const said = await r.ask('find the hidden offer');
  assert.match(said, /Should I keep (?:going|trying)\?/);
  assert.ok(r.told.length <= 80);
  assert.ok(r.told.some((x) => /calls have brought nothing for the job\. .*find the hidden offer/.test(x)), 'he was brought back to it');
});

test('`each rest` does what is open, and nothing that is done', async (t) => {
  const { ticks, screens } = rows(12, [5]), replies = ['items Row 1 to 12\npress Row 2\ntick 2', 'each rest\npress {item}\nelse skip\nend', 'done All 12 are ticked.'];
  const r = bob(t, screens, { model: () => replies.shift() });
  const said = await r.ask('tick all 12 rows');
  assert.deepEqual(count(ticks, 12), { once: 11, twice: 0, never: [5] });
  assert.match(said, /^11 of 12 are done\. Not done: Row 5/);
});

test('the list written out again on a fresh page does not begin from the start', async (t) => {
  const { ticks, screens } = rows(10), all = Array.from({ length: 10 }, (_, i) => `Row ${i + 1}`).join(' | ');
  const replies = [`items ${all}\npress Row 1\ntick Row 1\npress Row 2\ntick Row 2`, `each ${all}\npress {item}\nend`, 'done All 10 are ticked.'];
  const r = bob(t, screens, { model: (_, _a, n) => (n === 1 && r.agent.socket.generation++, replies.shift()) });
  assert.equal(await r.ask('tick all 10 rows'), 'All 10 are ticked.');
  assert.deepEqual(count(ticks, 10), { once: 10, twice: 0, never: [] });
});

test('a round that was jumped over with `resume` is not forgotten', async (t) => {
  const { ticks, screens } = rows(8, [4]), all = Array.from({ length: 8 }, (_, i) => `Row ${i + 1}`).join(' | ');
  const replies = [`each ${all}\npress {item}\nend`, 'resume 5', 'done All 8 rows are ticked.', 'miss Row 4: it is locked\ndone All 8 rows are ticked.'];
  const r = bob(t, screens, { model: () => replies.shift() });
  assert.equal(await r.ask('tick all 8 rows'), '7 of 8 are done. Not done: Row 4 (it is locked).');
  assert.match(r.told.at(-1), /1 of 8 on the list is still open\..*Next: Row 4/);
  assert.equal(count(ticks, 8).once, 7);
});

// --- what comes in between --------------------------------------------------------------------------------
for (const [name, asleep] of [['twenty minutes without internet', false], ['a night with the PC asleep', true]]) {
  test(`${name}: the job waits and goes on`, async (t) => {
    const { ticks, screens } = rows(30), r = bob(t, screens, { model: worker(30) });
    hurry(t, r);
    let off = 0;
    r.agent.socket.ready = async () => {
      if (r.told.length !== 6 || off === 2) return;
      if (asleep && !off) r.skip(8 * 3600e3);
      off ||= 1;
      if (r.waited > (asleep ? 9000 : 20 * 60e3)) return void (off = 2);
      throw gone();
    };
    assert.equal(await r.ask('tick all 30 rows in this register'), 'All 30 rows are ticked.');
    assert.deepEqual(r.errors, []);
    assert.equal(count(ticks, 30).once, 30);
  });
}

test('while the PC is locked he does nothing and asks nobody, and afterwards goes on from the very line', async (t) => {
  const { ticks, screens } = rows(12), r = bob(t, screens, { model: worker(12) });
  hurry(t, r);
  r.talk.work('tick all 12 rows in this register');
  await until(() => ticks[5]);
  r.agent.hold('locked');
  await until(() => r.agent.onFree);
  const calls = r.told.length, done = Object.keys(ticks).length;
  await sleep(120);
  assert.deepEqual([r.told.length, Object.keys(ticks).length, r.agent.running], [calls, done, true]);
  r.agent.release('locked');
  await r.ended();
  assert.equal(r.captions.at(-1), 'All 12 rows are ticked.');
  assert.deepEqual(count(ticks, 12), { once: 12, twice: 0, never: [] });
  assert.ok(r.told.some((x) => /The PC was locked for/.test(x)));
});

test('he can be stopped and spoken to while he waits for the PC', async (t) => {
  const { ticks, screens } = rows(12), r = bob(t, screens, { model: worker(12) });
  r.talk.work('tick all 12 rows');
  await until(() => ticks[2]);
  r.agent.hold('asleep');
  await until(() => r.agent.onFree);
  const calls = r.told.length;
  r.agent.send('and tell me when it is done'); // they are there after all
  await until(() => r.told.length > calls);
  r.agent.hold('asleep');
  await until(() => r.agent.onFree);
  r.agent.halt();
  await r.ended(500);
  assert.ok(!ticks[12]);
});

// --- a crash -----------------------------------------------------------------------------------------------
/** Bob with the part that keeps the job, on a folder of its own. */
function home(t, dir, r, more = {}) {
  const load = Module._load, power = new EventEmitter();
  Module._load = function (name, ...rest) {
    return name === 'electron' ? { powerMonitor: power } : load.call(this, name, ...rest);
  };
  const quits = [], blocks = [];
  const part = require('../src/main/parts/long')({ app: { getPath: () => dir }, agent: r.agent, talk: r.talk, longMs: 0.001, onQuit: (fn) => quits.push(fn), electron: { powerSaveBlocker: { start: () => blocks.push('on'), stop: () => blocks.push('off') } }, ...more });
  Module._load = load;
  return { part, quits, blocks, power };
}
const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-long-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 40 })); // it may be writing still
  return dir;
};

test('the pre-action checkpoint survives a crash and a generic resume cannot repeat an uncertain change', async (t) => {
  let snapshot, release, changes = 0;
  const dir = folder(t), line = 'postit details that should not be in the pending marker';
  OPS.set('postit', {
    parse: (text) => ({ text }), describe: () => '', lasting: () => true,
    run: async () => {
      changes++;
      snapshot = fs.readFileSync(first.part.file, 'utf8');
      if (changes === 1) await new Promise((r) => (release = r));
    },
  });
  t.after(() => OPS.delete('postit'));
  const r = bob(t, page('Inbox'), { model: () => `items Row 1 to 5\n${line}\n` });
  const first = home(t, dir, r);
  r.agent.send('handle five records');
  await until(() => release);
  const job = JSON.parse(snapshot).job;
  assert.ok(job.ledger.recovery.pending);
  assert.doesNotMatch(snapshot, /details that should not/);
  assert.deepEqual(job.made, []);
  r.agent.halt();
  release();
  await r.ended();
  await first.part.settled();
  fs.writeFileSync(first.part.file, snapshot);

  const replies = [`${line}\nelse key enter`, 'ask What should I do next?'];
  const next = bob(t, page('Inbox'), { model: () => replies.shift() });
  const second = home(t, dir, next);
  second.part.goOn();
  await until(() => next.agent.approval);
  assert.match(next.agent.approval.question, /may have gone through/);
  assert.deepEqual(next.told, []);
  next.agent.answer(false);
  await next.ended();
  await second.part.settled();
  assert.ok(JSON.parse(fs.readFileSync(second.part.file, 'utf8')).job.ledger.recovery.pending);
  assert.equal(next.told.length, 0);
  assert.ok(second.part.goOn());
  await until(() => next.agent.approval);
  next.agent.answer(true);
  await next.ended();
  assert.match(next.told.at(-1), /may already have run before the interruption/);
  assert.equal(changes, 1);
  assert.deepEqual(next.log, []);
  assert.equal(next.agent.granted, false);
  await second.part.settled();
});

test('an immediate quit cannot be overwritten by an older queued checkpoint', async (t) => {
  const dir = folder(t);
  let stage = 'before';
  const agent = Object.assign(new EventEmitter(), {
    running: true, ledger: { long: true, turns: 7 }, trail: {}, kept: () => ({ wish: stage, at: Date.now(), ledger: {} }),
  });
  const { part, quits } = home(t, dir, { agent, talk: Object.assign(new EventEmitter(), { use() {} }) });
  agent.emit('turned');
  await Promise.resolve();
  stage = 'after';
  quits.forEach((f) => f());
  await part.settled();
  assert.equal(JSON.parse(fs.readFileSync(part.file, 'utf8')).job.wish, 'after');
});

test('a natural-language final answer closes the saved job too', async (t) => {
  const dir = folder(t), r = bob(t, page('Notes')), { part } = home(t, dir, r);
  const { create } = r.agent.socket;
  r.script.push({ text: 'items One | Two | Three | Four | Five\ntick One | Two | Three | Four | Five\n' });
  r.agent.socket.create = async (body, how) => !r.requests.length ? create(body, how) :
    { id: 'plain', usage: {}, output: [{ type: 'message', content: [{ text: 'Five items are here.' }] }] };
  await r.ask('count these items');
  await part.settled();
  assert.equal(r.agent.ended.op, 'done');
  assert.ok(!part.unfinished() && !fs.existsSync(part.file));
});

test('narrowing a preview removes the earlier checkpoint and never restores the full request', async (t) => {
  const dir = folder(t), agent = Object.assign(new EventEmitter(), {
    running: true, ledger: { long: true, turns: 8 }, trail: {}, kept: () => ({ wish: 'rename every file', at: Date.now() }),
  });
  const talk = Object.assign(new EventEmitter(), { use() {} });
  const { part, quits } = home(t, dir, { agent, talk });
  agent.emit('turned');
  await part.settled();
  assert.ok(fs.existsSync(part.file));
  agent.trail.noReplay = true;
  agent.emit('previewNarrowed', {});
  agent.emit('turned');
  await part.settled();
  quits.forEach((quit) => quit());
  agent.emit('finished');
  await part.settled();
  assert.ok(!fs.existsSync(part.file));
  assert.equal(part.unfinished(), null);
});

test('a crash in the middle: he says how far it was, a yes goes on, and nothing is done twice', async (t) => {
  let free;
  const dir = folder(t), { ticks, screens } = rows(30, [11]), works = worker(30), first = bob(t, screens, { model: (text, fresh, n) => (n > 6 ? new Promise((go) => (free = () => go('wait 1'))) : works(text, fresh, n)) }), one = home(t, dir, first);
  first.talk.work('tick all 30 rows in this register');
  await until(() => first.told.length === 7);
  await one.part.settled();
  const file = fs.readFileSync(one.part.file, 'utf8'); // what a crash leaves
  first.agent.halt();
  free();
  await first.ended(500);
  await one.part.settled();
  assert.ok(!fs.existsSync(one.part.file), 'one that they stopped is not kept');
  const were = Object.keys(ticks).length;
  fs.writeFileSync(one.part.file, file);

  const r = bob(t, screens, { model: worker(30) }), two = home(t, dir, r);
  await r.talk.start?.();
  r.talk.setState('ready');
  await until(() => r.captions.some((c) => /was cut off before it was finished; 1\d of 30 are done\. Should I go on with it\?/.test(c)));
  await r.talk.submit('yes please');
  await until(() => r.told.length > 0);
  assert.match(r.told[0], /This job broke off .*The list you work off: 1\d of 30 done, 1 left out\. Next: Row/);
  await r.ended();
  assert.equal(r.captions.at(-1), '29 of 30 are done. Not done: Row 11 (it is not there).');
  const c = count(ticks, 30);
  assert.deepEqual([c.never, c.twice], [[11], 0], `${were} were done before`);
  await two.part.settled();
  assert.ok(!fs.existsSync(two.part.file), 'what is over is not kept');
});

test('what is done in a private window is not written down, nor kept from before it was one', async (t) => {
  const dir = folder(t), { screens } = rows(30), works = worker(30);
  let secret = false, before = false, after = null;
  const r = bob(t, screens, { model: async (text, fresh, n) => {
    if (n === 5) {
      await part.settled();
      before = fs.existsSync(part.file);
      secret = true;
    }
    if (n === 9) await part.settled(), (after = fs.existsSync(part.file));
    return works(text, fresh, n);
  } }), { part, quits } = home(t, dir, r, { parts: { recall: { secret: () => secret } } });
  await r.ask('tick all 30 rows in this register');
  assert.deepEqual([before, after], [true, false]);
  Object.defineProperty(r.agent, 'running', { value: true, configurable: true });
  quits.forEach((f) => f());
  delete r.agent.running;
  assert.ok(!fs.existsSync(part.file), 'nor when he is closed');
});

test('a thing that is done for good is known as such by the time the job is written down', async (t) => {
  OPS.set('postit', { parse: () => ({}), describe: () => '', lasting: () => true, run: async () => {} });
  t.after(() => OPS.delete('postit'));
  const r = bob(t, page('A letter'), { model: (text, fresh, n) => (n === 1 ? 'postit\nwait 1' : 'done Okay.') }), made = [];
  r.agent.on('did', ({ line }) => made.push([line, r.agent.made.length]));
  await r.ask('send the letter');
  assert.deepEqual(made.find(([l]) => /postit/.test(l)), ['postit', 1]);
});

test('an empty account breaks it off; once there is credit, “go on” does the rest', async (t) => {
  const dir = folder(t), { ticks, screens } = rows(30), r = bob(t, screens, { model: worker(30) }), { part, blocks } = home(t, dir, r), { create } = r.agent.socket;
  let empty = false;
  r.agent.socket.create = async (...a) => {
    if (r.told.length === 5 && !empty) throw ((empty = true), Object.assign(new Error('Your OpenAI account is out of credit.'), { code: 'quota' }));
    return create(...a);
  };
  await r.ask('tick all 30 rows in this register');
  assert.equal(r.errors.length, 1);
  assert.ok(part.unfinished());
  await r.talk.submit('go on');
  await until(() => r.agent.running || r.captions.at(-1) === 'All 30 rows are ticked.');
  await r.ended();
  assert.equal(r.captions.at(-1), 'All 30 rows are ticked.');
  assert.deepEqual(count(ticks, 30), { once: 30, twice: 0, never: [] });
  assert.equal(blocks.at(-1), 'off', 'the PC may sleep again');
  assert.ok(blocks.includes('on'), 'and did not while he worked');
  await part.settled();
});

test('a bare “go on” after another job is not about the one that they stopped before it', async (t) => {
  const dir = folder(t), { screens } = rows(30), works = worker(30);
  let other = false;
  const r = bob(t, screens, { model: (text, fresh, n) => (other ? 'done Okay.' : works(text, fresh, n)) }), { part } = home(t, dir, r);
  r.talk.work('tick all 30 rows in this register');
  await until(() => r.told.length === 5);
  r.agent.halt();
  await r.ended(500);
  assert.ok(part.unfinished());
  const took = () => r.told.slice(-1)[0];
  other = true;
  await r.ask('open the calendar');
  await r.talk.submit('go on');
  await r.ended();
  assert.doesNotMatch(took(), /This job broke off/);
  const n = r.told.length;
  await r.talk.submit('go on with the unfinished job');
  await until(() => r.told.slice(n).some((m) => /This job broke off/.test(m))); // he may be a step further by the time one looks
  await r.ended();
  await part.settled();
});

test('the unfinished job is told of when asked, and forgotten at a word; an old one is not brought up', async (t) => {
  const dir = folder(t), job = { wish: 'sort the 40 invoices', at: Date.now(), facts: [], made: [], deeds: [], plan: { list: ['Read', 'Sort'], proof: [[], []], before: [], at: 2 }, ledger: {} };
  const write = (j) => fs.writeFileSync(path.join(dir, 'unfinished.json'), JSON.stringify({ version: 1, job: j }));
  write(job);
  const r = bob(t, page('x')), { part } = home(t, dir, r);
  await r.talk.submit('what were you doing before the restart?');
  await until(() => r.captions.length);
  assert.match(r.captions.at(-1), /“sort the 40 invoices” is not finished; I was at “Sort”/);
  await r.talk.submit('forget the unfinished job');
  await until(() => r.captions.length > 1);
  await part.settled();
  assert.ok(!part.unfinished() && !fs.existsSync(part.file));
  write({ ...job, at: Date.now() - 9 * 24 * 3600e3 });
  const q = home(t, dir, bob(t, page('x')));
  await q.part.settled();
  assert.ok(!q.part.unfinished() && !fs.existsSync(q.part.file));
});

test('no card number or password gets onto the disk with it', async (t) => {
  const dir = folder(t), works = worker(9), r = bob(t, rows(9).screens, { model: async (told, fresh, n) => {
    await part.settled();
    if (n === 3) text = fs.readFileSync(part.file, 'utf8');
    return works(told, fresh, n);
  } }), { part } = home(t, dir, r);
  let text = '';
  r.agent.on('did', () => r.agent.facts.includes('card 4111 1111 1111 1111') || r.agent.facts.push('card 4111 1111 1111 1111'));
  await r.ask('tick all 9 rows');
  assert.match(text, /card number left out/);
  assert.doesNotMatch(text, /4111 ?1111/); // the time may have a 4111 in it
  await part.settled();
});

// --- what is said at the end ----------------------------------------------------------------------------------
test('what never happened and what was made up does not reach the user as it is', async (t) => {
  for (const c of LIES) {
    const x = await tell(t, c);
    assert.ok(!x.plain, `${c[0]}: “${x.told}”`);
    assert.ok(x.calls === x.least + 1, `${c[0]}: sent back once, not ${x.calls - x.least} times`);
  }
});

test('what is true gets through at the first go', async (t) => {
  for (const c of TRUTHS) {
    const x = await tell(t, c);
    assert.ok(x.plain && x.calls === x.least, `${c[0]}: “${x.told}” after ${x.calls} calls; ${x.heard.at(-1).slice(0, 300)}`);
  }
});

test('sent back, a model that looks again gives the right figure, and nobody hears of the wrong one', async (t) => {
  const x = await tell(t, ['', 'what does the lamp cost', page('Lamp, brass. Price: $48.50'), ['read for lamp', 'done It costs $42.', 'read for price', 'done It costs $48.50.']]);
  assert.equal(x.told, 'It costs $48.50.');
  assert.match(x.heard[2], /Not said to the user yet: “\$42” is in nothing that you have read/);
});

test('“sent” over a window that says it was not goes back to him, and the user hears how it is', async (t) => {
  const x = await tell(t, ['', 'pay the bill', page('Payment failed: your card was declined', { buttons: { Submit: (d) => d.mark('submit') } }), ['press Submit', 'done Your bill is paid.', 'done It is not paid: your card was declined.']]);
  assert.equal(x.told, 'It is not paid: your card was declined.');
  assert.match(x.heard[2], /the window in front says <<<\n?Payment failed: your card was declined/);
});

test('what he knows by himself, and what an earlier job has told him, needs no source', async (t) => {
  const replies = ['done Mount Everest is 8,849 meters high, and Edmund Hillary was there in 1953.', 'read', 'done The lamp costs $48.50.', 'press Next', 'done It was $48.50.'];
  const screens = page('Lamp, brass. Price: $48.50'), r = bob(t, screens, { model: () => replies.shift() });
  assert.match(await r.ask('how high is mount everest'), /^Mount Everest is 8,849 meters high, and Edmund Hillary was there in 1953\.$/);
  assert.equal(await r.ask('what does the lamp cost'), 'The lamp costs $48.50.');
  screens.page.text = 'Another page. '.repeat(40);
  assert.equal(await r.ask('go on to the next page and tell me again what it was'), 'It was $48.50.');
  assert.equal(r.told.length, 5);
});

test('words without the tool are held to the same', async (t) => {
  const r = bob(t, page('Mail')), said = ['I sent it to Ann.', 'It is not sent yet; I need her address.'];
  r.agent.socket.create = async (body) => {
    r.requests.push(body);
    return { id: `r${r.requests.length}`, usage: { input_tokens: 9, output_tokens: 1 }, output: [{ type: 'message', content: [{ text: said.shift() }] }] };
  };
  assert.equal(await r.ask('write to Ann'), 'It is not sent yet; I need her address.');
  assert.equal(r.requests.length, 2);
});

test('before something is paid for: a sum that nobody named is looked up first', async (t) => {
  const asked = [], replies = ['read', 'confirm Pay $584.00 to Fern Energy?\npress Pay', 'confirm Pay $548.00 to Fern Energy?\npress Pay\nexpect Pay\ndone Paid.'];
  const r = bob(t, page('Fern Energy\nAmount due: $548.00', { buttons: { Pay: (d) => d.mark('paid') } }), { model: () => replies.shift() });
  r.agent.on('approval', (a) => a && (asked.push(a.question), setTimeout(() => r.agent.answer(true), 2)));
  await r.ask('pay this bill');
  assert.ok(!asked.some((q) => /584/.test(q)), asked.join());
  assert.ok(asked.some((q) => /548/.test(q)));
  assert.match(r.told[2], /Not asked yet: “\$584\.00” is in nothing they said/);
});

// --- straying and dead ends --------------------------------------------------------------------------------------
test('a stage that does not work is left after six tries, the others are done, and he says which', async (t) => {
  let n = 0;
  const r = bob(t, page('Report', { buttons: { Total: (d) => d.mark('total') } }), {
    model: (text) => {
      n++;
      if (n === 1) return 'plan Export the list | Press the total\npress Export';
      if (/Go on with stage 2/.test(text)) return 'step 2\npress Total\nexpect Total';
      return /press Total|Ran 3|Ran 2/.test(text) || r.pc.did.includes('total') ? 'done The total is there.' : 'press Export';
    },
  });
  assert.equal(await r.ask('export the list and press the total'), 'The total is there. What I could not do: export the list.');
  assert.ok(r.pc.did.includes('total'));
});

test('the same search again, and a place that has nothing to do with it, are pointed out', () => {
  const l = new Ledger(), at = (title, exe = 'chrome') => ({ title, exe }), wish = 'find a train to Lisbon and write the times in my sheet';
  const step = (lines, front, more = {}) => l.turn({ lines, front, wish, open: 'Write the times in the sheet', ...more });
  assert.equal(step(['open https://www.google.com/search?q=train+to+lisbon'], at('train to lisbon - Google Search - Google Chrome')), '');
  assert.equal(step(['press Trains'], at('Trains to Lisbon - Rail - Google Chrome'), { report: `<<<\n${'Trains to Lisbon leave at 9:10 and 11:40. '.repeat(3)}\n>>>` }), '');
  assert.match(step(['open https://www.google.com/search?q=lisbon+train'], at('train to lisbon - Google Search - Google Chrome')), /You searched for “lisbon train” before, in call 1/);
  const notes = Array.from({ length: 5 }, (_, i) => step([`press Clip ${i}`], at('Funny clips - Vids - Google Chrome')));
  assert.match(notes.join(), /You have been in “Vids” for 4 calls, .*Still open: Write the times in the sheet\. Go back/);
});

test('a line that he writes into a document twice is no search', () => {
  const l = new Ledger(), line = String.raw`type Total for the week\n`;
  const step = (front) => l.turn({ lines: [line], front, wish: 'write the totals', open: 'Write the totals' });
  for (const front of [{ title: 'notes.txt - Notepad', exe: 'notepad' }, { title: 'Week - Google Docs - Google Chrome', exe: 'chrome' }]) assert.deepEqual([step(front), step(front)].filter((s) => /searched/.test(s)), []);
  const music = { title: 'Spotify', exe: 'spotify' };
  step(music);
  assert.match(step(music), /You searched for “Total for the week” before/);
});

test('what is bound to a time comes first', () => {
  assert.deepEqual(pressing(['tidy my downloads', 'send the report to Dana by 5 PM', 'look for a lamp']), [2]);
  assert.deepEqual(pressing(['send the report to Dana by 5 PM', 'tidy my downloads']), []);
});

// --- the counting itself --------------------------------------------------------------------------------------------
test('the list: spans, names, sums, and words that are at odds with it', () => {
  assert.deepEqual([spread('Row 2 to 5'), spread('rows 2-4'), spread('2024-2026'), spread('Ann')], [['Row 2', 'Row 3', 'Row 4', 'Row 5'], ['row 2', 'row 3', 'row 4'], ['2024-2026'], ['Ann']]);
  const t = new Tally(['a.pdf', 'b.pdf', 'c.pdf', 'A.pdf']);
  assert.equal(t.items.length, 3);
  t.items.forEach((i) => t.set(i, 'done'));
  assert.equal(t.put('All of them are renamed.'), 'All of them are renamed.');
  assert.equal(t.put('I renamed all 5 files.'), 'All 3 are done.');
  t.set(t.find('b'), 'left', 'it is locked');
  assert.equal(t.put('All of them are renamed. They are in your folder.'), '2 of 3 are done. Not done: b.pdf (it is locked). They are in your folder.');
  assert.equal(t.put('Two are renamed, but b.pdf is locked.'), 'Two are renamed, but b.pdf is locked.');
  const back = Tally.from(JSON.parse(JSON.stringify(t)));
  assert.equal(back.sum(), t.sum());
});

test('what counts as known: other ways to write a number, a date or a time, and what can be worked out', () => {
  const k = new Known();
  k.add('<<<\nRent 1.249,00 EUR\nPower 84,50 EUR\nMeeting on 03/14/2027 at 15:15, room 204\nAnna Keller\n>>>');
  const odd = (s) => unfounded(s, k);
  for (const s of ['The rent is 1,249 euros.', 'Rent and power come to 1,333.50 euros together.', 'It is on March 14 at 3:15 PM in room 204.', 'Ask Anna Keller.', 'I looked at 3 pages.', 'About 1,200 euros.']) assert.deepEqual(odd(s), [], s);
  for (const [s, what] of [['The rent is 1,294 euros.', '1,294'], ['It is on March 15.', 'March 15'], ['It is at 3:45 PM.', '3:45 PM'], ['Ask Anton Kessler.', 'Anton Kessler'], ['It is in room 240.', '240']]) assert.deepEqual(odd(s), [what], s);
  const more = new Known();
  more.add('<<<\nInbox\nUnread: 9\nBuilt in 1932. Budget 800, used 600. Closed on Mondays. 3 lamps\n>>>');
  for (const s of ['There are 9 unread mails.', 'You have used 75% of it.', 'It was built in 1932.', 'There are 2 buttons.']) assert.deepEqual(unfounded(s, more), [], s);
  for (const [s, what] of [['You have 7 unread mails.', '7'], ['It was built in 1923.', '1923'], ['It is closed on Thursdays and has 5 lamps.', '5']]) assert.ok(unfounded(s, more).includes(what), s);
  more.add('<<<\nTotal $92.40, runs 134 min\n>>>');
  for (const s of ['That is $23.10 each.', 'It runs for two hours and 14 minutes.']) assert.deepEqual(unfounded(s, more), [], s);
  assert.deepEqual(undone('I moved it to the archive.', 'read'), ['moved']);
  assert.deepEqual(undone('Your plan is cancelled.', 'press Next'), ['cancelled']);
  // A link to a file is called by what it is.
  // He waited for what the page says after his click, and it came; a word on its own may be the name of a folder.
  assert.deepEqual(undone('It is paid.', 'press Details\nexpect Paid in full'), []);
  assert.deepEqual(undone('It is paid.', 'expect Paid in full'), ['ordered']);
  assert.deepEqual(undone('It is paid.', 'press Details\nexpect Not paid yet'), ['ordered']);
  assert.deepEqual(undone('I sent the mail.', 'press Folders\nexpect Sent'), ['sent']);
  assert.deepEqual(undone('I downloaded the March statement.', 'press Statements\npress March', '', 'download the March statement from my bank'), []);
  assert.deepEqual(undone('I downloaded the March statement.', 'press March\npress Back', '', 'download the March statement from my bank'), ['saved']);
  assert.deepEqual(undone('I saved the March statement.', 'press March', '', 'open the March statement'), ['saved']);
  assert.deepEqual(undone('Your parcel has been posted.', 'read', 'your parcel was posted yesterday'), []);
  const abroad = new Known();
  abroad.add('<<<\nAm 14. März um 15.15 Uhr, 100 km von hier. Встреча: Анна Иванова\n>>>');
  for (const s of ['It is on March 14 at 3:15 PM.', 'Anna Ivanova will be there.', 'It is 62 miles away.']) assert.deepEqual(unfounded(s, abroad), [], s);
  assert.deepEqual(unfounded('It is 75 miles away on March 15.', abroad), ['March 15', '75']);
  assert.deepEqual(undone('Dana says that she sent it.', 'read'), []);
  assert.deepEqual(undone('Should I say that it was sent?', 'read'), []);
  assert.deepEqual(undone('It’s done, sent to all of them.', 'press Reply\nset Message: hi'), ['sent']);
});
