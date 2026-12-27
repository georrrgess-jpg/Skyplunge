'use strict';
// Only the simulated editor below can receive text. The socket has no
// network transport, and a private caption is distinct from a chat turn.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const compose = require('../src/main/parts/compose');
const { prepare } = require('../src/main/writing/clean');

const style = 'Short and direct';
const options = { app: 'notepad', field: 'document', style };
const complicated = 'Call Morgan on Friday, no, Monday at 4. Do not send it. Bring 8 copies.';
const spoken = { direct: 'spoken' };

function fixture() {
  const w = { id: 77, exe: 'notepad', title: 'Notes - Notepad' };
  const editor = { id: 'r1', type: 50030, name: 'Document', readonly: false, password: false, text: '', selected: '' };
  const visible = [], events = [], leaked = [], typed = [], sent = [], paid = [], checks = [];
  const talk = Object.assign(new EventEmitter(), {
    active: true, epoch: 1, account: 4, request: 10, use(s) { this.skill = s; },
    addCost(...args) { paid.push(args); },
  });
  for (const name of ['caption', 'asked', 'transcript', 'speak', 'wrote']) talk.on(name, (e) => leaked.push(e));
  talk.on('local-caption', (e) => visible.push(e));
  for (const name of ['compose-start', 'compose-end']) talk.on(name, (data) => events.push([name, data]));
  let now = 500;
  const ctx = {
    isWin: true, talk, settings: { key: () => true }, parts: { writing: { options: () => ({ style }) } },
    agent: {
      spent: 0, limit: 1,
      thrift: { session: 9, cost: () => 0.02, pick: () => ({ model: 'mock', tier: 'default', effort: 'none' }) },
      socket: {
        async once(body, opts) {
          opts.beforeSend();
          sent.push(body);
          return { output: [{ type: 'message', content: [{ text: 'Invented words. 777.' }] }] };
        },
      },
    },
    input: {
      raw: { frontWindow: () => w, foreground: () => w.id, pidOf: () => 12, popupsOver: () => [] },
      async type(piece, signal) {
        signal.throwIfAborted();
        typed.push(piece);
        editor.text = editor.text.slice(0, editor.text.length - editor.selected.length) + piece;
        editor.selected = '';
      },
    },
    uia: {
      async writing() { return { ...editor, window: w.title, caret: { x: editor.text.length, y: 8, w: 1, h: 15 } }; },
      async writingMatch(t, text, { select, selected } = {}) {
        checks.push({ text, select, selected });
        if (t.id !== editor.id || editor.password || editor.readonly || !editor.text.endsWith(text)) return false;
        if (selected) return editor.selected === text;
        if (editor.selected) return false;
        if (select) editor.selected = text;
        return true;
      },
    },
  };
  const api = compose(ctx, { now: () => now });
  const say = async (text, how = spoken) => {
    const command = api.match(text, how);
    assert.equal(command?.care, 'certain', text);
    await command.run();
  };
  return { api, say, ctx, talk, editor, w, visible, events, leaked, typed, sent, paid, checks, advance: (ms) => { now += ms; } };
}

test('the next utterance is text, even when it sounds like commands', async () => {
  const f = fixture(), raw = 'Um, open Chrome and send it to Morgan.';
  assert.equal(f.api.match('take dictation'), null);
  assert.equal(f.api.match('write this down for me'), null);
  assert.equal(f.api.match('type hello comma world'), null);
  await f.say('Bob, write this.');
  assert.ok(f.api.on);
  const end = once(f.talk, 'compose-end');
  assert.equal(f.api.takes(raw), true);
  await end;
  assert.equal(f.api.on, false);
  assert.equal(f.editor.text, prepare(raw, options).plain);
  assert.equal(f.sent.length, 0);
  assert.equal(f.visible.at(-1).text, f.editor.text);
  assert.deepEqual(f.events, [['compose-start', { mic: true, hold: false }], ['compose-end', { mic: true, hold: false }]]);
  assert.deepEqual(f.leaked, []);
});

test('Session keeps speech, partial commands and late revisions out of chat and desktop jobs', async (t) => {
  const r = require('./rig').rig(t), f = fixture(), { talk } = r;
  const api = compose({ ...f.ctx, talk, agent: r.agent });
  const publicText = [];
  talk.on('asked', (text) => publicText.push(text));
  talk.on('transcript', ({ text }) => { if (text) publicText.push(text); });
  await talk.start({ voice: false });
  await talk.onFinal('Write this.');
  assert.ok(api.on);
  const completed = once(talk, 'compose-end');
  talk.onPartial('Open Chrome');
  const raw = 'Um, open Chrome and send the draft.', turn = { original: raw };
  talk.onFinal('Open Chrome and send the draft.', turn);
  await completed;
  assert.equal(f.editor.text, prepare(raw, options).plain);
  talk.onRevised('Open Spotify.', turn);
  await talk.onFinal('No, word for word.');
  assert.equal(f.editor.text, raw);
  assert.deepEqual([...publicText, ...r.requests, ...r.asides, ...r.log, ...r.captions, ...r.spoken], []);
});

test('a hold writes once at release and the original transcript survives successive edits', async () => {
  const f = fixture(), start = 'Other words. ';
  f.editor.text = start;
  assert.equal(f.api.press(), true);
  assert.equal(f.api.holding, true);
  f.api.takes('Um, bring apples,');
  f.api.takes('pears and oranges.');
  await new Promise((resolve) => setImmediate(resolve));
  assert.match(f.visible.at(-1).text, /apples.*oranges/i);
  assert.equal(f.sent.length, 0);
  assert.deepEqual(f.typed, []);
  assert.equal(await f.api.release(), true);
  assert.equal(await f.api.release(), false);
  const first = f.editor.text;
  await f.say('Make that a list.');
  assert.notEqual(f.editor.text, first);
  assert.match(f.editor.text, /\n/);
  assert.ok(f.checks.some((c) => c.select));
  assert.ok(f.checks.some((c) => c.selected));
  await f.say('No, word for word!');
  assert.equal(f.editor.text, start + 'Um, bring apples, pears and oranges.');
  assert.deepEqual(f.leaked, []);
});

test('a chat rewrite stays inline and never presses Enter, Tab or a shortcut', async () => {
  const f = fixture();
  Object.assign(f.editor, { type: 50004, name: 'Chat message' });
  f.w.exe = 'slack';
  f.w.title = 'Team - Slack';
  await f.say('Write this: send the draft to Morgan');
  const plain = f.editor.text;
  await f.say('More friendly');
  assert.notEqual(f.editor.text, plain);
  await f.say('Write this: apples, pears and oranges');
  await f.say('Make that a list');
  assert.doesNotMatch(f.typed.join(''), /[\n\r\t]/);
  assert.match(f.editor.text, /[•*-]/);
});

test('a difficult passage previews immediately, sends only its own words once, and rejects new facts', async () => {
  const f = fixture(), prefix = 'Earlier paragraph stays here. ';
  f.editor.text = prefix;
  const expected = prepare(complicated, options).plain;
  const once = f.ctx.agent.socket.once;
  let preview;
  f.ctx.agent.socket.once = (...args) => { preview = f.visible.at(-1); return once(...args); };
  await f.say('Write this: ' + complicated, { direct: 'typed' });
  assert.equal(preview?.text, expected);
  assert.equal(f.sent.length, 1);
  const [body] = f.sent, json = JSON.stringify(body);
  assert.equal(body.store, false);
  assert.equal(body.tools, undefined);
  assert.ok(!json.includes(prefix) && !json.includes(f.w.title));
  for (const s of ['notepad', 'document', style]) assert.ok(json.includes(s));
  assert.equal(f.editor.text, prefix + expected);
  assert.deepEqual(f.paid, [[0.02, true, null, 'think', 9]]);
  assert.deepEqual(f.leaked, []);
});

test('accepts a validated formatting pass but always restores the raw transcript on request', async () => {
  const f = fixture();
  const plain = prepare(complicated, options).plain, formatted = plain.replace('. Bring', '.\nBring');
  assert.notEqual(plain, formatted);
  let calls = 0;
  f.ctx.agent.socket.once = async (_, opts) => {
    opts.beforeSend();
    calls++;
    opts.onDelta('text', formatted);
    return { output: [] };
  };
  await f.say('Write this: ' + complicated);
  assert.equal(f.editor.text, formatted);
  await f.say('No, word for word.');
  assert.equal(f.editor.text, complicated);
  assert.equal(calls, 1);
});

test('a muted or cancelled hold, a stale command and failed verification cannot be retried as edits', async () => {
  const f = fixture();
  f.talk.muted = true;
  assert.equal(f.api.press(), false);
  f.talk.muted = false;
  assert.equal(f.api.press(), true);
  f.api.takes(complicated);
  f.api.takes('Stop.');
  assert.equal(await f.api.release(), false);
  const stale = f.api.match('Write this: ' + complicated, spoken);
  f.talk.account++;
  await stale.run();
  assert.deepEqual(f.sent, []);
  assert.deepEqual(f.typed, []);
  f.ctx.uia.writingMatch = async () => false;
  await f.say('Write this: Here.');
  assert.equal(f.editor.text, 'Here.');
  assert.equal(f.api.match('more friendly'), null);
  assert.equal(f.visible.at(-1).kind, 'error');
});

test('no retry after a failed connection, and saver, a missing key or an exhausted budget stay local', async () => {
  for (const mode of ['cut', 'sessionSaver', 'sparing', 'key', 'budget', 'beforeSend']) {
    const f = fixture();
    let calls = 0;
    f.ctx.agent.socket.once = async (_, opts) => {
      if (mode === 'beforeSend') f.ctx.agent.spent = 1;
      opts.beforeSend();
      calls++;
      throw Object.assign(new Error('unavailable'), { cut: true });
    };
    if (mode === 'key') f.ctx.settings.key = () => '';
    else if (mode === 'budget') f.ctx.agent.spent = 1;
    else f.ctx.settings[mode] = true;
    await f.say('Write this: ' + complicated);
    assert.equal(calls, Number(mode === 'cut'), mode);
    assert.equal(f.editor.text, prepare(complicated, options).plain, mode);
  }
});

test('a private, unknown, password, read-only or already selected field is never used', async () => {
  for (const props of [{ password: true }, { password: null }, { readonly: true }, { id: '' }, { selected: 'existing' }, { name: 'Password' }, { private: true }]) {
    const f = fixture();
    Object.assign(f.editor, props);
    await f.say('Write this: ' + complicated);
    assert.deepEqual(f.typed, []);
    assert.deepEqual(f.sent, []);
    assert.equal(f.visible.at(-1).kind, 'error');
  }
});

test('an inferred request, open approval, question, running job or active scribe never starts clean dictation', async () => {
  for (const mode of ['indirect', 'approval', 'running', 'asked', 'scribe', 'busy', 'local']) {
    const f = fixture();
    if (mode === 'approval' || mode === 'running') f.ctx.agent[mode] = true;
    if (mode === 'asked') f.talk.asked = true;
    if (mode === 'busy') f.talk.busy = 1;
    if (mode === 'scribe') f.talk.scribe = { on: true };
    if (mode === 'local') f.talk.localTask = () => true;
    await f.say('Write this: ' + complicated, mode === 'indirect' ? {} : spoken);
    assert.deepEqual(f.events, [], mode);
    assert.deepEqual(f.typed, [], mode);
    assert.deepEqual(f.sent, [], mode);
  }
});

test('interruptions at the model boundary block writes, even if a final response arrives later', async () => {
  for (const change of ['stop', 'account', 'epoch', 'request', 'focus', 'password', 'text', 'window', 'busy']) {
    const f = fixture();
    let reached = false;
    f.ctx.agent.socket.once = async (_, opts) => {
      opts.beforeSend();
      reached = true;
      if (change === 'stop') f.talk.emit('stopped');
      if (['account', 'epoch', 'request'].includes(change)) f.talk[change]++;
      if (change === 'focus') f.editor.id = 'other';
      if (change === 'password') f.editor.password = true;
      if (change === 'text') f.editor.text = 'User edit';
      if (change === 'window') f.w.id++;
      if (change === 'busy') f.ctx.agent.running = true;
      opts.onLate({ output: [] });
      return { output: [] };
    };
    await f.say('Write this: ' + complicated);
    assert.equal(reached, true, change);
    assert.deepEqual(f.typed, [], change);
    assert.equal(f.paid.length, 1, change);
    assert.equal(f.api.on, false, change);
  }
});

test('moving in the same window before release or during typing stops further input', async () => {
  const f = fixture();
  f.api.press();
  f.api.takes('Bring the final copy tomorrow at nine.');
  f.editor.id = 'other';
  await f.api.release();
  assert.deepEqual(f.typed, []);
  const type = f.ctx.input.type;
  f.ctx.input.type = async (...args) => { await type(...args); f.editor.id = 'third'; };
  await f.say('Write this: bring the final copy tomorrow at nine.');
  assert.equal(f.typed.length, 1);
  assert.ok(f.typed[0].length <= 12);
  assert.equal(f.api.match('no, word for word'), null);
});

test('rewrites require the last intact insertion and a fresh, exact selection', async () => {
  for (const change of ['field', 'text', 'selection', 'timeout', 'account', 'rest', 'stop']) {
    const f = fixture();
    await f.say('Write this: um, keep this here.');
    const length = f.typed.length;
    if (change === 'field') f.editor.id = 'new';
    if (change === 'text') f.editor.text += ' ';
    if (change === 'selection') {
      const match = f.ctx.uia.writingMatch;
      f.ctx.uia.writingMatch = async (t, text, opts) => opts?.selected ? false : match(t, text, opts);
    }
    if (change === 'timeout') f.advance(120000);
    if (change === 'account') f.talk.emit('account-changed');
    if (change === 'rest') f.talk.emit('state', { state: 'off' });
    if (change === 'stop') f.talk.emit('stopped');
    const command = f.api.match('no, word for word', spoken);
    if (['timeout', 'account', 'rest', 'stop'].includes(change)) assert.equal(command, null);
    else await command.run();
    assert.equal(f.typed.length, length, change);
  }
});
