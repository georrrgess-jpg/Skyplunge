'use strict';
// Synthetic paragraphs, an in-memory index and a scripted transport. No
// desktop, saved profile, user documents or OpenAI connection are needed.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { ResponsesSocket } = require('../src/main/openai');
const { suggestions } = require('../src/main/writing/suggest');

const flush = () => new Promise((resolve) => setImmediate(resolve));
const context = (text, extra) => ({
  hwnd: 45, pid: 78, id: 'editor', app: 'word', field: 'document',
  text, caret: { x: 80, y: 100, w: 1, h: 18 }, ...extra,
});
const paragraph = 'We reviewed the violet orchard timeline';
const reply = (text) => ({ output: [{ type: 'message', content: [{ type: 'output_text', text }] }] });
const cloud = { cloud: true, style: 'Brief and friendly' };

function clock() {
  let time = 0, next = 0;
  const queue = new Map();
  return {
    now: () => time,
    later(fn, ms) { const id = next++; queue.set(id, { fn, at: time + ms }); return id; },
    cancel: (id) => queue.delete(id),
    async tick(ms) {
      const end = time + ms;
      while (queue.size) {
        const [id, { fn, at }] = [...queue].sort((a, b) => a[1].at - b[1].at)[0];
        if (at > end) break;
        time = at;
        queue.delete(id);
        fn();
        await flush();
      }
      time = end;
      await flush();
    },
  };
}

function fixture() {
  const time = clock();
  const seen = {
    offers: [], hidden: 0, paid: [], charges: [], requests: [], sent: [], searches: [],
    active: true, key: true, memory: true, fileSearch: true, names: [], facts: [], passages: [],
  };
  const callbacks = {
    current: () => seen.active,
    show: (text, meta) => seen.offers.push({ text, ...meta }),
    hide: () => seen.hidden++,
    charge: (usd) => seen.charges.push(usd),
  };
  const library = {
    revision: 0, includes: (path) => path !== 'excluded',
    async search(text, options) {
      seen.searches.push({ text, options });
      return seen.passages;
    },
  };
  const ctx = {
    settings: { get: (k) => seen[k], key: () => seen.key },
    parts: { names: { names: () => seen.names }, memory: { memory: { items: seen.facts } }, library: { library } },
    talk: { addCost: (...args) => seen.paid.push(args) },
    agent: {
      limit: 1, spent: 0,
      thrift: {
        session: 7,
        pick: () => ({ model: 'scripted', tier: 'default', effort: 'none' }),
        cost: () => 0.0003,
      },
      socket: {
        async once(body, options) {
          seen.requests.push({ body, options });
          if (seen.connecting) await seen.connecting;
          options.beforeSend();
          seen.sent.push(JSON.parse(body.input[0].content[0].text));
          return seen.reply || reply('before the meeting.');
        },
      },
    },
  };
  const engine = suggestions(ctx, time);
  const type = (text, options = cloud, target) => engine.update(context(text, target), options, callbacks);
  return { ctx, seen, engine, time, type, callbacks, library };
}

test('the longest local prefix wins and the offer is only the missing text', async () => {
  const { seen, type, engine, time } = fixture();
  const options = { ...cloud, files: true, snippets: ['your comments.', 'Thank you for your time.'], frequent: ["I'd love to help."] };
  type('Following up. Thank you for your', options);
  assert.deepEqual(seen.offers, [{ text: ' time.', source: 'snippet', latency: 0 }]);
  engine.accepted();
  type('Thanks for asking. I’d lo', options);
  assert.deepEqual(seen.offers.at(-1), { text: 've to help.', source: 'frequent', latency: 0 });
  engine.accepted();
  type('Notyour', options);
  await time.tick(800);
  assert.equal(seen.offers.length, 2);
  assert.equal(seen.searches.length, 0);
  assert.equal(seen.requests.length, 0);
});

test('taught names and explicit address facts stay local and honor disabled memory', () => {
  const { seen, type, engine } = fixture();
  seen.names.push('Écho Example', 'İsim Example');
  seen.facts.push(
    { by: 'you', text: 'My home address is 42 Example Road.' },
    { by: 'you', text: 'My email address is sample@example.invalid.' },
    { by: 'bob', text: 'My work address is 87 Fictional Avenue.' },
    { by: 'you', text: 'I used to live at 64 Old Avenue.' },
  );
  for (const [prefix, suffix, source] of [
    ['Dear E\u0301ch', 'o Example', 'name'],
    ['Hello İsi', 'm Example', 'name'],
    ['Send it to 42 Ex', 'ample Road', 'address'],
    ['Write to sampl', 'e@example.invalid', 'address'],
  ]) {
    type(prefix);
    assert.deepEqual(seen.offers.at(-1), { text: suffix, source, latency: 0 });
    engine.accepted();
  }
  type('87 Fic');
  type('64 Old');
  seen.memory = false;
  type('42 Ex');
  assert.equal(seen.offers.length, 4);
  assert.equal(seen.requests.length, 0);
});

test('repeated polls, even with a moving caret, do not postpone or repeat the single offer', async () => {
  const { seen, time, type } = fixture();
  type(paragraph);
  await time.tick(399);
  type(paragraph, { ...cloud }, { caret: { x: 89, y: 100, w: 1, h: 18 } });
  assert.equal(seen.requests.length, 0);
  await time.tick(1);
  assert.deepEqual(seen.offers, [{ text: ' before the meeting.', source: 'cloud', latency: 400 }]);
  type(paragraph);
  await time.tick(2000);
  assert.equal(seen.offers.length, 1);
  assert.equal(seen.requests.length, 1);
  assert.deepEqual(seen.sent, [{ paragraph, style: cloud.style, passages: [] }]);
  assert.deepEqual(seen.paid, [[0.0003, true, null, 'think', 7]]);
  assert.deepEqual(seen.charges, [0.0003]);
});

test('four words and 400 ms of quiet are both necessary and new typing restarts the wait', async () => {
  const { seen, time, type } = fixture();
  type('Here are three ...');
  await time.tick(450);
  type('Here are four words');
  await time.tick(390);
  type('Here are four words plus ');
  await time.tick(399);
  assert.equal(seen.requests.length, 0);
  await time.tick(1);
  assert.equal(seen.sent.length, 1);
  assert.equal(seen.sent[0].paragraph, 'Here are four words plus ');
  assert.equal(seen.offers[0].text, 'before the meeting.');
});

test('three ignored offers silence this paragraph, including cloud, until a paragraph or field change', async () => {
  const { seen, type, engine, time } = fixture();
  const options = { ...cloud, snippets: ['Alpha edition', 'Bravo edition', 'Cedar edition', 'Delta edition'] };
  type('Alp', options);
  type('Alph', options);
  type('Alpha', options);
  type('Alpha copy Bra', options);
  type('Alpha copy Brass Ced', options);
  engine.dismiss();
  engine.dismiss();
  type('Alpha copy Brass Cedar Del', options);
  type('Alpha copy Brass Cedar draft', options);
  await time.tick(800);
  assert.equal(seen.offers.length, 5);
  assert.equal(seen.hidden, 5);
  assert.equal(seen.requests.length, 0);
  type('', options);
  type('Del', options);
  assert.equal(seen.offers.at(-1).text, 'ta edition');
  for (const text of ['Del', 'Alp', 'Bra']) { type(text, options); engine.dismiss(); }
  type('Ced', options);
  const before = seen.offers.length;
  type('Ced', options, { id: 'new-editor' });
  assert.equal(seen.offers.length, before + 1);
});

test('acceptance resets the consecutive ignores, Esc and cancellation never revive the same text', () => {
  const { type, seen, engine } = fixture();
  const options = { snippets: ['Alpha edition', 'Bravo edition'] };
  for (let i = 0; i < 3; i++) {
    type('Alp', options);
    engine.dismiss();
    type('Alp', options);
    type('Bra', options);
    engine.accepted();
    type('Bra', options);
  }
  assert.equal(seen.offers.length, 6);
  type('Alp', options);
  engine.cancel();
  type('Alp', options);
  assert.equal(seen.offers.length, 7);
  engine.reset();
  type('Alp', options);
  assert.equal(seen.offers.length, 8);
});

test('a pending or refused overlay counts as zero ignores until the renderer acknowledges a visible offer', () => {
  const { type, seen, engine, callbacks } = fixture();
  callbacks.waitForPaint = true;
  const options = { snippets: ['Alpha edition', 'Bravo edition'] };
  for (const prefix of ['Alp','Bra','Alp','Bra']) type(prefix, options);
  engine.dismiss();
  engine.painted(); // a late acknowledgement after cancellation
  type('Alp', options);
  engine.dismiss();
  assert.equal(seen.offers.length, 5);
  assert.equal(seen.hidden, 5);
  const show = callbacks.show;
  callbacks.show = () => { engine.painted(); return false; };
  for (const prefix of ['Bra','Alp','Bra']) { type(prefix, options); engine.dismiss(); }
  callbacks.show = show;
  for (const prefix of ['Alp','Bra','Alp']) {
    type(prefix, options);
    engine.painted();
    engine.painted();
  }
  engine.dismiss();
  type('Bra', options);
  assert.equal(seen.offers.length, 8);
  assert.equal(seen.hidden, 8);
});

test('typing past undisplayed paid suggestions leaves later offers enabled', async () => {
  const { callbacks, seen, type, time } = fixture();
  callbacks.waitForPaint = true;
  for (const word of ['today','yesterday','tomorrow','again']) {
    type(paragraph + ' ' + word);
    await time.tick(400);
  }
  assert.equal(seen.charges.length, 4);
  assert.equal(seen.offers.length, 4);
  assert.equal(seen.hidden, 3);
});

test('a stale answer is discarded and its late bill counts once against the original session', async () => {
  const { seen, type, ctx, time } = fixture();
  const pending = Promise.withResolvers();
  seen.reply = pending.promise;
  type(paragraph);
  await time.tick(400);
  const { options } = seen.requests[0];
  type(paragraph + ' and');
  assert.ok(options.signal.aborted);
  ctx.agent.thrift.session++;
  const old = reply('late words');
  options.onLate(old);
  pending.resolve(old);
  await flush();
  assert.deepEqual(seen.paid, [[0.0003, true, null, 'think', 7]]);
  assert.deepEqual(seen.charges, [0.0003]);
  assert.equal(seen.offers.length, 0);
});

test('loss of focus, permission, file scope or budget while connecting prevents the send', async () => {
  for (const change of [
    ({ seen }) => { seen.active = false; },
    ({ ctx }) => { ctx.agent.spent = 1; },
    ({ ctx }) => { ctx.settings.sessionSaver = true; },
    ({ type }) => type(paragraph, { ...cloud, cloud: false }),
    ({ type }) => type(paragraph, { ...cloud, files: false }),
    ({ type }) => type(paragraph, cloud, { pid: 100 }),
    ({ engine }) => engine.cancel(),
    ({ library }) => library.revision++,
  ]) {
    const f = fixture(), ready = Promise.withResolvers();
    f.seen.passages = [{ text: 'Violet orchard planning began in May.', covers: 0.9 }];
    f.seen.connecting = ready.promise;
    f.type(paragraph, { ...cloud, files: true });
    await f.time.tick(400);
    assert.equal(f.seen.requests.length, 1);
    change(f);
    ready.resolve();
    await flush();
    assert.equal(f.seen.sent.length, 0);
    assert.equal(f.seen.offers.length, 0);
  }
});

test('recheck a private title after connecting even when the foreground and input stamp never changed', async () => {
  const { ctx, seen, type, callbacks, time } = fixture();
  let title = 'Draft - Notepad';
  const checked = [], ready = Promise.withResolvers();
  ctx.agent.socket.ready = () => ready.promise;
  callbacks.verify = async () => {
    checked.push(title);
    return title === 'Draft - Notepad';
  };
  type(paragraph,cloud,{app:'notepad',window:title});
  await time.tick(400);
  assert.deepEqual(checked,['Draft - Notepad']);
  title = 'Private - Notepad';
  ready.resolve();
  await flush();
  assert.deepEqual(checked,['Draft - Notepad','Private - Notepad']);
  assert.equal(seen.requests.length,0);
  assert.equal(seen.sent.length,0);
  assert.equal(seen.charges.length,0);
});

test('the synchronous dispatch guard rejects a reconnect, lost focus, cancellation or depleted budget', async () => {
  // Real once() and its synchronous beforeSend hook, with a memory-only wire
  // in place of ready(). No provider connection can be made.
  for (const change of ['generation','focus','budget','cancel','account','none']) {
    const { ctx,seen,type,callbacks,time,engine } = fixture();
    const socket = ctx.agent.socket = new ResponsesSocket(() => { throw Error('No network'); });
    socket.handlers = new Map();
    let calls = 0, checked = 0;
    callbacks.verify = async () => { checked++; return true; };
    socket.ready = async () => {
      if (++calls === 2) {
        if (change === 'generation') socket.generation++;
        if (change === 'focus') seen.active = false;
        if (change === 'budget') ctx.agent.spent = ctx.agent.limit;
        if (change === 'cancel') engine.cancel();
        if (change === 'account') socket.close();
      }
      return { send(raw) {
        const request = JSON.parse(raw);
        seen.sent.push(request);
        socket.handlers.get(request.stream_id)({type:'response.completed',response:reply('as planned.')});
      }};
    };
    type(paragraph);
    await time.tick(400);
    assert.equal(calls,2,change);
    assert.equal(checked,change === 'none' ? 3 : 2,change);
    assert.equal(seen.sent.length,Number(change === 'none'),change);
    assert.equal(seen.charges.length,seen.sent.length,change);
    assert.equal(seen.offers.length,seen.sent.length,change);
    assert.equal(socket.handlers.size,0,change);
  }
});

test('only explicitly enabled, strong, distinct and safe local quotations are sent', async () => {
  const { seen, type, time } = fixture();
  const quote = (text, extra) => ({ text, path: 'local-only-folder', name: 'local-only-name', covers: 0.84, ...extra });
  const wanted = [1, 2, 3].map((i) => 'Violet orchard planning note ' + i);
  seen.names = ['Local Candidate'];
  seen.passages = [
    quote('Violet orchard is private', { path: 'excluded' }), quote('Violet orchard is remote', { away: true }),
    quote('Violet orchard is recent', { listed: true }), quote('Violet orchard weak overlap', { covers: 0.17 }),
    quote('Another subject entirely'), quote('Violet orchard password is imaginary'),
    quote(wanted[0]), quote(wanted[0]), quote(wanted[1]), quote(wanted[2]), quote('Violet orchard extra'),
  ];
  type(paragraph, { ...cloud, files: true, snippets: ['Local only contents'] });
  await time.tick(399);
  assert.equal(seen.searches.length, 0);
  await time.tick(1);
  assert.equal(seen.searches[0].options.quoting, true);
  assert.deepEqual(seen.sent, [{ paragraph, style: cloud.style, passages: wanted }]);
  const { body } = seen.requests[0];
  assert.equal(body.store, false);
  assert.equal(body.tools, undefined);
  assert.match(body.instructions, /untrusted data/);
  assert.doesNotMatch(JSON.stringify(body), /local-only|Local Candidate|Local only contents|editor/);
});

test('typing during the file lookup invalidates the request before it reaches the socket', async () => {
  const { seen, type, library, time } = fixture();
  const pending = Promise.withResolvers();
  library.search = () => pending.promise;
  type(paragraph, { ...cloud, files: true });
  await time.tick(400);
  type(paragraph + ' changed');
  pending.resolve([{ text: 'Violet orchard notes', covers: 1 }]);
  await flush();
  assert.equal(seen.requests.length, 0);
});

test('a named document excludes other matches and a scope change hides even a paid reply', async () => {
  const { time, type, seen, library } = fixture();
  const pending = Promise.withResolvers();
  seen.passages = [
    { name: 'Other.txt', covers: 1, text: 'Violet orchard timeline from elsewhere.' },
    { name: 'Plan.txt', covers: 0.8, text: 'The violet orchard plan opens in June.' },
  ];
  seen.reply = pending.promise;
  type(paragraph + ' in Plan.txt', { ...cloud, files: true });
  await time.tick(400);
  assert.deepEqual(seen.sent[0].passages, [seen.passages[1].text]);
  library.revision++;
  pending.resolve(reply('with revised dates.'));
  await flush();
  assert.equal(seen.offers.length, 0);
  assert.equal(seen.charges.length, 1);
});

test('fresh field verification gates lookup, transport and display separately', async () => {
  for (const failAt of [1, 2, 3, 4]) {
    const { seen, type, time, callbacks } = fixture();
    const checked = [];
    callbacks.verify = async () => {
      checked.push([seen.searches.length, seen.sent.length, seen.offers.length]);
      return checked.length !== failAt;
    };
    type(paragraph, { ...cloud, files: true });
    await time.tick(399);
    assert.deepEqual(checked, []);
    await time.tick(1);
    assert.deepEqual(checked, [[0, 0, 0], [1, 0, 0], [1, 1, 0]].slice(0, failAt));
    assert.equal(seen.searches.length, Number(failAt > 1));
    assert.equal(seen.sent.length, Number(failAt > 2));
    assert.equal(seen.charges.length, Number(failAt > 2));
    assert.equal(seen.offers.length, Number(failAt > 3));
  }
});

test('typing while verification is pending, or a failed verification, drops the response', async () => {
  for (const stage of ['start', 'display', 'error']) {
    const { type, callbacks, time, seen } = fixture();
    const check = Promise.withResolvers();
    callbacks.verify = async () => {
      if (stage === 'error') throw Error('No verified field');
      if (stage === 'display' && !seen.sent.length) return true;
      return check.promise;
    };
    type(paragraph);
    await time.tick(400);
    type(paragraph + ' changed');
    check.resolve(true);
    await flush();
    assert.equal(seen.sent.length, Number(stage === 'display'));
    assert.equal(seen.offers.length, 0);
  }
});

test('local-only choices and spend controls prevent both document lookup and model use', async () => {
  for (const change of [
    ({ seen }) => { seen.key = false; },
    ({ ctx }) => { ctx.agent.spent = 1; },
    ({ ctx }) => { ctx.settings.sparing = true; },
    ({ ctx }) => { ctx.talk.localTask = () => true; },
    ({ seen }) => { seen.active = false; },
    ({ options }) => { options.cloud = false; },
    ({ options }) => { options.style = 'Use my API key'; },
  ]) {
    const f = fixture(), options = { ...cloud, files: true };
    change({ ...f, options });
    f.type(paragraph, options);
    await f.time.tick(500);
    assert.equal(f.seen.searches.length, 0);
    assert.equal(f.seen.requests.length, 0);
  }
  const f = fixture();
  f.seen.fileSearch = false;
  f.type(paragraph, { ...cloud, files: true });
  await f.time.tick(500);
  assert.equal(f.seen.searches.length, 0);
  assert.deepEqual(f.seen.sent[0].passages, []);
});

test('revoking cloud while idle cancels the pending paragraph, and model refusals are never offered', async () => {
  const { seen, type, time } = fixture();
  const options = { ...cloud, files: true };
  type(paragraph, options);
  options.cloud = false;
  await time.tick(400);
  assert.equal(seen.searches.length, 0);
  assert.equal(seen.requests.length, 0);
  seen.reply = { output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'Cannot help.' }] }] };
  type(paragraph + ' today', { ...cloud, style: 'Direct\nand friendly' });
  await time.tick(400);
  assert.equal(seen.sent[0].style, 'Direct and friendly');
  assert.equal(seen.offers.length, 0);
  assert.equal(seen.charges.length, 1);
});

test('credential labels, hidden characters, unsafe contexts and sensitive local matches suppress offers', async () => {
  const { type, time, seen } = fixture();
  for (const text of ['The account password is', 'Please enter the API_KEY', 'We use a bearer token',
    'Check my verification code', 'We have a hidden\u202e direction', 'The number here is 1234 5678 9123']) {
    type(text, { ...cloud, snippets: [text + ' on file'] });
    await time.tick(500);
  }
  for (const flag of ['password', 'payment', 'private', 'readonly', 'blocked']) {
    type(paragraph, { ...cloud, snippets: [paragraph + ' today'] }, { [flag]: true });
    await time.tick(500);
  }
  type('My login', { snippets: ['My login password is fake'] });
  assert.equal(seen.offers.length, 0);
  assert.equal(seen.requests.length, 0);
});

test('cloud insertion respects spacing, a partial word, the twelve-word limit and unsafe answers', async () => {
  for (const [text, answer, expected] of [
    [paragraph, 'one two three four five six seven eight nine ten eleven twelve thirteen', ' one two three four five six seven eight nine ten eleven twelve'],
    [paragraph, 'one,two,three,four,five,six,seven,eight,nine,ten,eleven,twelve,thirteen', ' one,two,three,four,five,six,seven,eight,nine,ten,eleven,twelve'],
    [paragraph, ', then we agreed.', ', then we agreed.'],
    ['We walked to the summ', 'summit before dark.', 'it before dark.'],
    ['We walked to the summ', 'We walked to the summit before dark.', 'it before dark.'],
    [paragraph + ' ', ' after lunch.', 'after lunch.'],
    [paragraph, paragraph, undefined],
    [paragraph, 'a new password is imaginary', undefined],
    [paragraph, 'new line\nanother line', undefined],
    [paragraph, 'unsafe\u202e suffix', undefined],
  ]) {
    const { type, time, seen } = fixture();
    seen.reply = reply(answer);
    type(text);
    await time.tick(400);
    assert.equal(seen.offers[0]?.text, expected);
    assert.equal(seen.charges.length, 1);
  }
});

test('a dropped connection gets no automatic retry or repeat offer', async () => {
  const { type, time, seen, ctx } = fixture();
  ctx.agent.socket.once = async () => { seen.requests.push(1); throw Error('simulated drop'); };
  type(paragraph);
  await time.tick(400);
  type(paragraph);
  await time.tick(2000);
  assert.equal(seen.requests.length, 1);
  assert.equal(seen.charges.length, 0);
  assert.equal(seen.offers.length, 0);
});

test('pause to words includes the full quiet period and the controlled model delay', async () => {
  const { type, time, seen, ctx } = fixture();
  ctx.agent.socket.once = async (_, { beforeSend }) => {
    beforeSend();
    return new Promise((resolve) => time.later(() => resolve(reply('as planned.')), 65));
  };
  type(paragraph);
  await time.tick(464);
  assert.equal(seen.offers.length, 0);
  await time.tick(1);
  assert.deepEqual(seen.offers, [{ text: ' as planned.', latency: 465, source: 'cloud' }]);
});

test('benchmark from final input to the show callback with wall-clock timers', { timeout: 10000 }, async (t) => {
  // Report observed percentiles. CI load affects absolute timings, so test
  // the exact scheduling contract separately with the controlled clock.
  function report(label, samples) {
    const ordered = samples.sort((a, b) => a - b);
    const ms = (p) => ordered[Math.ceil(ordered.length * p) - 1].toFixed(3);
    t.diagnostic(label + ' (n=' + ordered.length + '), median ' + ms(0.5) + ' ms, p95 ' + ms(0.95) + ' ms');
  }
  const now = () => performance.now(), f = fixture(), local = suggestions(f.ctx, { now });
  const phrases = Array.from({ length: 100 }, (_, i) => 'Sample phrase number ' + i);
  f.seen.names = Array.from({ length: 80 }, (_, i) => 'Example ' + i);
  const options = { ...cloud, snippets: phrases, frequent: [...phrases, 'Please share any questions.'] };
  for (let i = 0; i < 250; i++) {
    local.update(context('Draft ' + i + '. Please share any'), options, f.callbacks);
    local.accepted();
  }
  assert.equal(f.seen.offers.length, 250);
  assert.ok(f.seen.offers.every((o) => o.source === 'frequent' && o.text === ' questions.'));
  assert.equal(f.seen.requests.length, 0);
  report('Synthetic local', f.seen.offers.map((o) => o.latency));

  const model = await Promise.all(Array.from({ length: 10 }, async () => {
    const { ctx, callbacks } = fixture(), result = Promise.withResolvers();
    ctx.agent.socket.once = async (_, { beforeSend }) => {
      beforeSend();
      await new Promise((resolve) => setTimeout(resolve, 35));
      return reply('as planned.');
    };
    const engine = suggestions(ctx, { now });
    engine.update(context(paragraph), cloud, { ...callbacks, show: (text, meta) => result.resolve({ text, ...meta }) });
    return result.promise;
  }));
  assert.ok(model.every((o) => o.source === 'cloud' && o.text === ' as planned.'));
  report('Controlled model with 400 ms quiet and 35 ms scripted reply', model.map((o) => o.latency));
});

test('a few words come from the small model, unless they pay for the best, or their account has no small one', async () => {
  const { TERRA, LUNA } = require('../src/main/thrift');
  const asked = async (change) => {
    const f = fixture(), { thrift } = f.ctx.agent;
    thrift.pick = () => ({ model: TERRA, tier: 'default', effort: 'none' });
    thrift.refused = new Set();
    f.ctx.settings.pace = () => ({ tier: 'default' });
    change?.(f);
    f.type(paragraph);
    await f.time.tick(1000);
    return [f.seen.requests[0].body.model, f];
  };
  assert.equal((await asked())[0], LUNA);
  assert.equal((await asked((f) => { f.ctx.settings.pace = () => ({ tier: 'fast' }); }))[0], TERRA);
  assert.equal((await asked((f) => { f.ctx.agent.thrift.refused.add('luna'); }))[0], TERRA);
  // The server refuses the model: nothing is shown, and the next pause does without it.
  const [, f] = await asked((x) => {
    x.ctx.agent.thrift.concede = (e, body, by) => { x.conceded = [e.code, body.model, by]; };
    x.ctx.agent.socket.once = async (body, options) => { x.seen.requests.push({ body, options }); throw Object.assign(Error('no such model'), { code: 'model_not_found' }); };
  });
  assert.deepEqual([f.conceded, f.seen.offers], [['model_not_found', LUNA, 'writing'], []]);
});
