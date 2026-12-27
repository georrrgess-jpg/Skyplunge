'use strict';
// No real desktop, named pipe, signature APIs, installation or elevation.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { setImmediate: tick } = require('node:timers/promises');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { Journal } = require('../src/main/undo/journal');
const { broker } = require('../src/main/assist-access/broker');
const part = require('../src/main/parts/accessibility');

const read = { op: 'read', part: 1, selection: false };
const focus = { ...read, about: ['focus'] };
const press = { op: 'press', names: ['Find Next'] };
const type = { op: 'type', text: 'violet' };
const denied = (task) => assert.rejects(task, (e) => e.pushedBack && /Administrator access/.test(e.message));
function rig(t, profile = 'notepad') {
  const env = { ticks: 100, yes: true, frame: true, alive: true, approval: 'never', days: 1, start: 0, stop: 0 };
  const rect = { x: -240, y: 92, w: 302, h: 174 };
  env.target = { hwnd: 12, pid: 34, profile, created: '133000000000000001', rect };
  const agent = Object.assign(new EventEmitter(), { running: true, heard: 1, holds: new Map(), trail: {}, asked: 13 });
  const talk = Object.assign(new EventEmitter(), { active: true, jobs: { current: { id: 'job-1', text: 'Find violet' } } });
  const power = new EventEmitter(), ctl = new AbortController();
  const batch = agent.batch = { signal: ctl.signal, notes: [] };
  const settings = { keyGeneration: 4, get: (key) => key === 'keepUndo' ? env.days : env.approval };
  const journal = new Journal(fs.mkdtempSync(path.join(os.homedir(), 'access-')), { days: () => env.days });
  const entry = journal.begin({ text: 'Test job', how: 'job' });
  const parts = { undo: { inside: { journal, current: () => entry } } };
  const prompts = [], frames = [], wires = [], bindings = [];
  let changed, quit;
  const input = { permit: (id) => assert.equal(id, 12) };
  const api = broker({ agent, talk, input, settings, parts, electron: { powerMonitor: power },
    onQuit: (fn) => { quit = fn; }, onSettings: (fn) => { changed = fn; } }, {
    now: () => env.ticks,
    candidate: () => env.target,
    start() {
      env.start++;
      return {
        alive: () => env.alive,
        stop() { env.stop++; },
        bind: async (scope, expiry) => { bindings.push({ scope, expiry }); await env.bind?.(); },
        async send(wire) {
          wires.push(wire);
          assert.match(journal.read(journal.fileOf(entry)).steps.at(-1).what, /outcome unknown/);
          if (env.send) return env.send(wire);
          return ({ read: 'READ query 1 0', focus: 'FOCUS next', 'press next': 'INVOKED', 'type query violet': 'TYPED' })[wire];
        },
      };
    },
  });
  agent.askApproval = (question, options) => new Promise((resolve) => {
    assert.equal(options.local, true);
    assert.ok(!agent.approval);
    const prompt = agent.approval = { ...options, id: ++agent.asked, question, resolve };
    prompts.push(prompt);
    queueMicrotask(() => {
      if (env.yes !== null) {
        if (env.voice) agent.answer(env.yes);
        else api.answer(prompt.id, env.yes);
      }
    });
  });
  agent.answer = (yes, why, id) => {
    const a = agent.approval;
    if (!a || (id !== undefined && id !== a.id)) return;
    agent.approval = null;
    a.resolve({ yes, why });
  };
  talk.on('accessibility-frame', (rect, shown) => {
    frames.push(rect);
    if (rect && env.frame !== null) shown(env.frame);
  });
  agent.emit('begin');
  t.after(() => { quit(); journal.close(entry); });
  return Object.assign(env, { api, agent, talk, settings, input, power, ctl, batch, journal, entry, prompts, frames,
    wires, bindings, changed, quit, run: (cmd = read) => api.execute(cmd, batch) });
}

test('ordinary, non-Windows and unsigned builds do not change input or register any command', () => {
  const agent = {};
  for (const isWin of [false, true]) for (const isPackaged of [false, true]) {
    assert.deepEqual(part({ isWin, app: { isPackaged }, agent }), {});
    assert.deepEqual(agent, {});
  }
});

test('release packaging rejects an ordinary Electron shell or a missing protection', () => {
  const { hardened } = require('../accessibility/host');
  const keys = { RunAsNode: 0, EnableNodeOptionsEnvironmentVariable: 2, EnableNodeCliInspectArguments: 3,
    EnableEmbeddedAsarIntegrityValidation: 4, OnlyLoadAppFromAsar: 5 };
  const wire = { version: '1', 0: 48, 2: 48, 3: 48, 4: 49, 5: 49 };
  assert.equal(hardened(wire, keys), true);
  for (const index of Object.values(keys)) {
    assert.equal(hardened({ ...wire, [index]: wire[index] ^ 1 }, keys), false);
    assert.equal(hardened({ ...wire, [index]: undefined }, keys), false);
  }
  assert.equal(hardened({ ...wire, version: '2' }, keys), false);
});

test('literal, current affirmative on the island is required, including with approval off', async (t) => {
  const h = rig(t);
  h.yes = null;
  const task = h.run();
  const { id, question } = h.prompts[0];
  assert.match(question, /Notepad Find window as administrator.*this job.*10 minutes/);
  assert.equal(h.api.answer(id - 1, true), false);
  assert.equal(h.start, 0);
  assert.equal(h.api.answer(id, true), true);
  assert.equal(await task, true);
  assert.equal(h.api.answer(id, true), false);
  assert.equal(h.bindings[0].expiry, 600100);
  assert.deepEqual(h.frames[0], h.target.rect);
  assert.match(h.batch.notes[0], /<<<\nFind what \(edit, enabled\).*Find Next \(button, disabled\).*Focus is on Find what\.\n>>>/);
  assert.equal(h.agent.trail.noReplay, true);
});

test('read, focus, pressed and typed actions have redacted durable History and one window grant', async (t) => {
  const h = rig(t, 'wordpad');
  for (const cmd of [read, focus, type, press]) assert.equal(await h.run(cmd), true);
  assert.equal(h.start, 1);
  assert.deepEqual(h.wires, ['read', 'focus', 'type query violet', 'press next']);
  assert.equal(h.prompts.length, 2);
  assert.match(h.prompts[1].question, /Replace the Find what field with “violet”/);
  assert.match(h.batch.notes[1], /Focus is on Find Next/);
  assert.equal(h.batch.moves, 2);
  h.agent.emit('finished');
  assert.equal(h.stop, 1);
  assert.equal(h.frames.at(-1), null);
  const audit = h.journal.read(h.journal.fileOf(h.entry)).steps;
  assert.equal(audit.length, 6);
  assert.equal(audit.every((s) => s.op === 'out' && s.what.includes('WordPad Find (administrator)')), true);
  assert.doesNotMatch(JSON.stringify(audit), /violet|unknown|133000000000000001/);
  assert.match(audit.at(-1).what, /access ended/);
});

test('approval always prompts again for a press, cancellation revokes the grant', async (t) => {
  const h = rig(t);
  h.approval = 'always';
  await h.run();
  h.yes = false;
  await denied(h.run(press));
  assert.equal(h.prompts.length, 2);
  assert.equal(h.stop, 1);
  assert.deepEqual(h.wires, ['read']);
  await denied(h.run());
  assert.equal(h.prompts.length, 2);
});

for (const [why, change] of Object.entries({
  'voice or Crew answers': (h) => { h.voice = true; },
  'truthy nonboolean answers': (h) => { h.yes = 'yes'; },
  'user denial': (h) => { h.yes = false; },
  'missing renderer': (h) => h.talk.removeAllListeners('accessibility-frame'),
  'refused frame acknowledgement': (h) => { h.frame = false; },
  'invalid rectangle': (h) => { h.target.rect.h = NaN; },
  'scheduled task': (h) => { h.agent.by = {}; },
  'locked hold': (h) => h.agent.holds.set('locked', true),
  'wrong batch': (h) => { h.agent.batch = {}; },
  'other approval': (h) => { h.agent.approval = { id: 1 }; },
  'private target': (h) => { h.input.permit = () => { throw Error('private'); }; },
  'unknown application': (h) => { h.target.profile = 'setup'; },
  'history disabled': (h) => { h.days = 0; },
  'journal swallowed a disk error': (h) => { h.journal.write = () => {}; },
  'batch cancelled': (h) => h.ctl.abort(),
  'automatic repeated action': (h) => { h.batch.going = {}; },
})) test('no helper launch after ' + why, async (t) => {
  const h = rig(t);
  change(h);
  await denied(h.run());
  assert.equal(h.start, 0);
  assert.deepEqual(h.wires, []);
});

for (const [why, change] of Object.entries({
  'ten minutes': (h) => { h.ticks += 600000; },
  'account generation': (h) => { h.settings.keyGeneration++; },
  'other user input': (h) => { h.agent.heard++; },
  'a missing pipe peer': (h) => { h.alive = false; },
  'window handle change': (h) => { h.target = { ...h.target, hwnd: 55 }; },
  'process ID reuse': (h) => { h.target = { ...h.target, created: '133000000000000002' }; },
  'process change': (h) => { h.target = { ...h.target, pid: 37 }; },
  'window close': (h) => { h.target = null; },
  'changed current job': (h) => { h.talk.jobs.current = { ...h.talk.jobs.current }; },
  'frame lost': (h) => h.talk.emit('accessibility-frame-lost'),
  'frame listener removed': (h) => h.talk.removeAllListeners('accessibility-frame'),
  'power suspend': (h) => h.power.emit('suspend'),
  'lock': (h) => h.power.emit('lock-screen'),
  'Stop': (h) => h.talk.emit('stopped'),
  'Bob off': (h) => h.talk.emit('state', { state: 'off' }),
  'account change': (h) => h.talk.emit('account-changed'),
  'end of job': (h) => h.agent.emit('finished'),
  'shutdown': (h) => h.quit(),
})) test('access ends on ' + why, async (t) => {
  const h = rig(t);
  await h.run();
  change(h);
  h.changed();
  assert.equal(h.stop, 1);
  assert.equal(h.frames.at(-1), null);
  assert.deepEqual(h.wires, ['read']);
});

test('an unrelated normal window is unchanged, then a new job needs a new grant', async (t) => {
  const h = rig(t), target = h.target;
  h.target = null;
  h.agent.emit('begin');
  assert.equal(await h.run(), false);
  assert.equal(h.prompts.length, 0);
  h.target = target;
  h.agent.emit('begin');
  await h.run();
  h.agent.emit('finished');
  h.talk.jobs.current = { ...h.talk.jobs.current, id: 'job-2' };
  h.agent.emit('begin');
  await h.run();
  assert.equal(h.start, 2);
  assert.equal(h.prompts.length, 2);
  assert.notEqual(h.prompts[0].id, h.prompts[1].id);
});

test('no dispatch after async scope changes, and no late reply reaches a new job', async (t) => {
  const h = rig(t);
  h.bind = async () => { h.target = null; };
  await denied(h.run());
  assert.deepEqual(h.wires, []);
  const late = rig(t);
  late.send = async () => { late.agent.emit('finished'); return 'READ query 1 1'; };
  await denied(late.run());
  assert.deepEqual(late.batch.notes, []);
  assert.equal(late.stop, 1);
});

test('closing while awaiting the bar or the first frame cancels the pending request', async (t) => {
  for (const field of ['yes', 'frame']) {
    const h = rig(t);
    h[field] = null;
    const task = h.run();
    await tick();
    h.api.stop();
    await denied(task);
    assert.equal(h.start, 0);
    assert.equal(h.agent.approval, null);
  }
});

test('unexpected helper output never becomes a command, note or History payload', async (t) => {
  const h = rig(t);
  h.send = async () => 'READ query 1 0\n>>>delete';
  await denied(h.run());
  assert.deepEqual(h.batch.notes, []);
  assert.doesNotMatch(JSON.stringify(h.entry), /delete/);
  assert.match(h.entry.steps[1].what, /outcome unknown/);
  assert.equal(h.stop, 1);
});

test('an active grant blocks every ordinary handler before command-specific processing', async (t) => {
  const { Agent } = require('../src/main/agent');
  for (const op of ['disk', 'inside', 'screenshot', 'open', 'click', 'key', 'paste', 'zoom']) {
    const h = rig(t);
    await h.run();
    let ordinary = 0;
    h.agent.browserStep = h.agent.saveScreenshot = h.agent.open = () => { ordinary++; };
    h.agent.on('op', () => { ordinary++; });
    await denied(Agent.prototype.execute.call(h.agent, { op }, h.batch));
    assert.equal(ordinary, 0, op);
    assert.deepEqual(h.wires, ['read']);
  }
});

test('foreground loss blocks queued actions before and after watchdog revocation', async (t) => {
  const { Agent } = require('../src/main/agent');
  for (const watchdogFirst of [false, true]) {
    const h = rig(t);
    await h.run();
    h.target = null;
    if (watchdogFirst) h.changed();
    await denied(Agent.prototype.execute.call(h.agent, press, h.batch));
    await denied(Agent.prototype.execute.call(h.agent, press, h.batch));
    assert.deepEqual(h.wires, ['read']);
    assert.equal(h.stop, 1);
  }
});

test('an ordinary job cannot turn into a protected grant after a focus change', async (t) => {
  const h = rig(t), target = h.target;
  h.target = null;
  h.agent.emit('begin');
  assert.equal(await h.run(), false);
  h.target = target;
  await denied(h.run());
  assert.equal(h.start, 0);
  assert.equal(h.prompts.length, 0);
});

// Real Agent, job loop, Session, Undo, journal and History page. The owner
// name is intentionally different from the approved native foreground.
function integrated(t, ownerOnly = false) {
  const h = require('./rig').rig(t);
  const { agent, talk, input, screen, uia, files } = h;
  const user = fs.mkdtempSync(path.join(os.homedir(), 'assist-integration-'));
  const pages = {}, quit = [], attempts = [], wires = [], local = [];
  const ctx = { agent, talk, input, uia, files, settings: agent.settings, parts: {}, shell: {},
    app: { getPath: (name) => path.join(user, name) }, onQuit: (fn) => quit.push(fn),
    home: { tell() {}, page: (name, methods) => { pages[name] = methods; } } };
  const target = { hwnd: 12, pid: 34, profile: 'notepad', created: '133000000000000001', rect: { x: 6, y: 8, w: 302, h: 170 } };
  input.windows = [{ front: true, id: 9, title: 'Personal.txt - Notepad', exe: 'notepad' }];
  input.permit = () => {};
  for (const [object, names] of [[files, ['find']], [screen, ['grab', 'look', 'prepare', 'settle', 'crop']], [uia, ['text', 'outline', 'focused', 'nameAt']]]) {
    for (const key of names) object[key] = () => { attempts.push(key); return ''; };
  }
  screen.restricted = () => false;
  const env = { yes: true, target: ownerOnly ? null : target, protected: true };
  const api = broker(ctx, {
    now: () => 200, candidate: () => env.target,
    protectedWindow: () => env.protected,
    start: () => ({ bind() {}, alive: () => true, stop() {}, send(wire) {
      wires.push(wire);
      return wire === 'read' ? 'READ query 1 1' : wire === 'focus' ? 'FOCUS next' : wire === 'type query violet' ? 'TYPED' : 'INVOKED';
    } }),
  });
  ctx.parts.undo = require('../src/main/parts/undo')(ctx);
  talk.active = true;
  talk.on('local-caption', (message) => local.push(message.text));
  talk.on('accessibility-frame', (rect, shown) => shown?.(true));
  talk.on('approval', (a) => { if (a && env.yes !== null) queueMicrotask(() => api.answer(a.id, env.yes)); });
  t.after(() => quit.forEach((fn) => fn()));
  const undo = ctx.parts.undo.inside;
  const settled = async () => {
    await h.idle();
    await undo.settled();
    return undo.journal.jobs[0];
  };
  const run = (request) => {
    talk.jobs.begin(request);
    agent.send(request);
    return settled();
  };
  const submit = async (text) => { await talk.submit(text); return settled(); };
  return { ...h, pages, attempts, local, wires, run, undo, env, api, submit, settled };
}

test('Session.submit checks the protected foreground before chat, shortcuts, skills or ordinary job notices', async (t) => {
  const b = integrated(t), seen = [];
  b.talk.on('asked', (text) => seen.push(text));
  b.talk.use({ order: 0, match(text) { seen.push(text); return null; } });
  b.agent.routines.hear = (text) => seen.push(text);
  const cost = b.talk.cost, spent = b.agent.spent;
  const focus = await b.submit('What has focus?');
  assert.equal(focus.outcome, 'done');
  assert.match(b.local.at(-1), /Focus is on Find Next/);
  assert.equal((await b.submit('Press Enter')).outcome, 'failed');
  assert.equal((await b.submit('Type violet')).outcome, 'done');
  assert.deepEqual(b.wires, ['focus', 'type query violet']);
  assert.equal(b.questions.length, 3);
  assert.ok(b.questions.every((q) => q.local));
  assert.equal(b.talk.cost, cost);
  assert.equal(b.agent.spent, spent);
  assert.deepEqual([seen, b.attempts, b.log, b.requests, b.asides], [[], [], [], [], []]);
  assert.doesNotMatch(JSON.stringify([b.agent.history, b.agent.goal, b.talk.jobs.recent, b.undo.journal.jobs]), /violet|Personal\.txt/i);
});

test('a refused approval and a rejected four-digit search are recorded as failed, including after reload', async (t) => {
  const b = integrated(t);
  b.env.yes = false;
  for (const text of ['Read controls', 'Type 1482']) {
    const job = await b.submit(text);
    assert.equal(job.outcome, 'failed');
    assert.equal(b.undo.journal.read(b.undo.journal.fileOf(job)).outcome, 'failed');
    assert.equal(b.pages.history.list().jobs[0].outcome, 'failed');
    assert.doesNotMatch(JSON.stringify(job), /1482|Personal\.txt/);
  }
  assert.equal(b.questions.length, 1);
  assert.deepEqual([b.wires, b.log, b.requests, b.asides], [[], [], [], []]);
});

test('a correction at the authorization prompt cancels without a fresh loop, leaked text or stale approval', async (t) => {
  for (const direct of [false, true]) {
    const b = integrated(t);
    b.env.yes = null;
    await b.talk.submit('Read controls');
    await tick();
    const { id } = b.agent.approval;
    if (direct) assert.equal(b.agent.send('Type plum', { how: 'fix' }), false);
    else await b.talk.submit('No, type plum instead');
    b.env.target = null;
    b.env.protected = false;
    const job = await b.settled();
    assert.equal(b.api.answer(id, true), false);
    assert.equal(job.outcome, 'stopped');
    assert.equal(b.agent.approval, null);
    assert.deepEqual([b.agent.inbox, b.log, b.requests, b.asides, b.wires], [[], [], [], [], []]);
    assert.doesNotMatch(JSON.stringify([b.agent.goal, b.agent.history, job]), /plum/i);
  }
});

test('a revised transcript cancels only its own job, even at the second approval', async (t) => {
  const b = integrated(t), turn = {};
  b.env.yes = null;
  b.talk.speechStart();
  b.talk.speechEnd(true);
  await b.talk.onFinal('Type violet', turn);
  await tick();
  assert.equal(b.api.answer(b.agent.approval.id, true), true);
  await tick();
  const id = b.agent.approval.id;
  assert.equal(b.questions.length, 2);
  b.talk.onRevised('Type plum', turn);
  assert.equal((await b.settled()).outcome, 'stopped');
  assert.equal(b.api.answer(id, true), false);
  assert.deepEqual(b.wires, []);
  await b.talk.submit('Read controls');
  await tick();
  b.talk.onRevised('Type plum', turn);
  assert.equal(b.api.answer(b.agent.approval.id, true), true);
  assert.equal((await b.settled()).outcome, 'done');
  assert.deepEqual(b.wires, ['read']);
  assert.deepEqual([b.asides, b.requests, b.log], [[], [], []]);
});

test('after protected rejection a separate ordinary Session request can use its normal shortcut', async (t) => {
  const b = integrated(t);
  assert.equal((await b.submit('Press Enter')).outcome, 'failed');
  assert.deepEqual(b.log, []);
  b.env.target = null;
  b.env.protected = false;
  await b.talk.submit('Press Enter');
  assert.deepEqual(b.log, ['key enter']);
  assert.deepEqual([b.wires, b.questions, b.asides, b.requests], [[], [], [], []]);
});

test('protected requests cannot run from a task, multi-step queue or an old foreground', async (t) => {
  const b = integrated(t);
  for (const options of [{ whole: true }, { by: { localOnly: true } }, { by: {} }, { reviewed: true }]) {
    assert.equal((await b.talk.submit('Read controls', options)).ok, false);
  }
  b.agent.retiring = Promise.resolve();
  const task = b.submit('What has focus?');
  b.env.target = null;
  b.env.protected = false;
  assert.equal((await task).outcome, 'failed');
  assert.deepEqual([b.questions, b.wires, b.requests, b.asides, b.log], [[], [], [], [], []]);
});

test('speech cannot start an early shortcut or send protected words to ordinary chat after a focus change', async (t) => {
  const b = integrated(t), seen = [];
  b.talk.on('transcript', ({ text }) => { if (text) seen.push(text); });
  b.talk.speechStart();
  b.talk.onPartial('Open Chrome and');
  b.talk.speechEnd(true);
  b.env.target = null;
  b.env.protected = false;
  const turn = {};
  await b.talk.onFinal('Type violet', turn);
  assert.equal((await b.settled()).outcome, 'failed');
  b.talk.onRevised('Type plum', turn);
  assert.deepEqual([seen, b.log, b.asides, b.requests, b.wires], [[], [], [], [], []]);
});

test('local Find uses the bar and records no window text or search phrase', async (t) => {
  const b = integrated(t);
  b.agent.prepare();
  b.agent.nearly();
  await assert.rejects(b.agent.modelShot(new AbortController().signal), /cannot be captured/);
  assert.equal(b.screen.restricted(), true);
  const job = await b.run('Type violet and press Find Next');
  assert.deepEqual(b.attempts, []);
  assert.equal(b.requests.length, 0);
  assert.equal(b.questions.length, 2);
  assert.deepEqual(b.wires, ['type query violet', 'press next']);
  const book = b.undo.journal;
  assert.doesNotMatch(fs.readFileSync(book.fileOf(job), 'utf8'), /violet|Personal\.txt/);
  assert.match(b.local.at(-1), /Find Next/);
  // Earlier ordinary work must not hide administrator receipts.
  job.steps.unshift(...Array.from({ length: 8 }, (_, i) => ({ op: 'acts', title: 'Window ' + i })));
  for (const options of [{}, { overview: true }]) {
    const shown = b.pages.history.list(options).jobs[0].did.join(' ');
    assert.match(shown, /approved for this job.*replaced the Find what field.*invoked Find Next.*access ended/);
  }
});

test('codes and credential context are rejected before a question, capture or persistence', async (t) => {
  const b = integrated(t);
  for (const request of ['Type 1482', 'Type 1-4-8-2', 'Find my verification code', 'Type my one-time passcode', 'Find my sign-in credentials']) {
    const job = await b.run(request);
    const raw = fs.readFileSync(b.undo.journal.fileOf(job), 'utf8');
    assert.doesNotMatch(raw, /1482|1-4-8-2|verification|passcode|credential|Personal\.txt/);
    assert.equal(job.text, 'Administrator window access');
  }
  assert.deepEqual(b.wires, []);
  assert.deepEqual(b.questions, []);
  assert.deepEqual(b.attempts, []);
  assert.deepEqual(b.requests, []);
});

test('an elevated owner document is protected but cannot be approved', async (t) => {
  const b = integrated(t, true);
  await b.run('Read controls');
  const owner = b.input.windows[0];
  await b.undo.watch.textOf(owner);
  await b.undo.watch.guardDocument(owner);
  assert.deepEqual(b.attempts, []);
  assert.deepEqual(b.questions, []);
  assert.deepEqual(b.requests, []);
});

test('the Workshop preview worker drops a protected target without requesting pixels', async (t) => {
  const { ctx, input, page, desk, talk, agent } = await require('./crew-rig').bob(t);
  input.windows = [{ id: 10, pid: 4, title: 'Draft', exe: 'editor', front: true }];
  ctx.home.window = () => ({ webContents: ctx, isVisible: () => true });
  let reads = 0, frame;
  desk.picture = async () => { reads++; return 'private'; };
  talk.jobs.begin('Update a draft');
  agent.emit('begin', { text: 'Update a draft' });
  agent.assistPrivate = (id) => id === 10;
  const timer = global.setInterval;
  try {
    global.setInterval = (fn) => ({ unref() { frame = fn; } });
    page.look(talk.jobs.current.id);
  } finally { global.setInterval = timer; }
  await frame();
  assert.equal(reads, 0);
  assert.deepEqual(page.state().shots, {});
  page.look(null);
});

test('only enumerated actions and short, literal, nonsecret text reach the pipe', async (t) => {
  for (const cmd of [{ op: 'open' }, { op: 'click', x: 1 }, { op: 'set' }, { op: 'key' },
    { ...press, names: ['Find Next', 'Install'] }, { ...press, names: ['Delete'] }, { ...press, id: 1 },
    { ...press, how: 'double' }, { ...read, selection: true }, { ...read, part: 2 },
    ...['a\nb', 'hello\t', 'policy;open', 'not in request', 'password is blue', 'A'.repeat(81), 'x\u202E'].map((text) => ({ op: 'type', text }))]) {
    const h = rig(t);
    if (cmd.text && cmd.text !== 'not in request') h.talk.jobs.current.text = cmd.text;
    await denied(h.run(cmd));
    assert.equal(h.prompts.length, 0);
    assert.equal(h.start, 0);
  }
});

test('the separate helper, installer, disabled source pin and native boundary retain their limits', () => {
  const file = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
  const helper = ['Trust', 'Policy', 'Peer', 'Program', 'Window'].map((name) => file('accessibility/' + name + '.cs')).join('\n');
  const native = file('src/main/assist-access/native.js');
  assert.match(file('accessibility/Helper.manifest'), /level="asInvoker" uiAccess="true"/);
  assert.match(file('accessibility/Setup.manifest'), /level="requireAdministrator" uiAccess="false"/);
  assert.doesNotMatch(helper, /Process\.Start|ShellExecute|SendInput|SendKeys|PostMessage|SetForegroundWindow|SetWindowsHookEx|Registry\.|File\.(?:Write|Create|Move|Delete)|ValuePattern\.Current\.Value|GetFocusedElement|AutomationElement\.RootElement|SwitchDesktop/);
  for (const term of ['self.UIAccess', 'OpenInputDesktop', 'WinSta0', 'WTSQuerySessionInformation', 'Default', 'GetNamedPipeServerProcessId',
    'ProcessIdToSessionId', 'GetTokenInformation', 'sid.Equals(self.User)', 'IsPasswordProperty, true', 'Identity.Host', 'Identity.Archive',
    'WinVerifyTrust', 'WTHelperGetProvCertFromChain', 'Trust.Protected', 'ReparsePoint', 'GetTickCount64', 'PeekNamedPipe']) assert.ok(helper.includes(term), term);
  for (const term of ['CreateNamedPipeW', '0x80003, 9, 1', 'D:P(D;;GA;;;NU)', '0x00100003', 'GetNamedPipeClientProcessId',
    'WinVerifyTrust', 'WTHelperGetProvCertFromChain', 'randomBytes(32)', 'id[0] === pid', "verb: 'open'"]) assert.ok(native.includes(term), term);
  assert.doesNotMatch(native, /verb: 'runas'|process\.env|child_process/);
  const setup = file('accessibility/Setup.cs');
  assert.match(setup, /O:BAD:P\(A;OICI;FA;;;SY\)\(A;OICI;FA;;;BA\)\(A;OICI;FRFX;;;BU\)/);
  assert.match(setup, /Trust\.Signed\(stage\)[\s\S]*File\.Move\(stage, Trust\.Companion\)/);
  assert.doesNotMatch(setup, /Directory\.Delete\([^,]+,\s*true\)/);
  assert.equal(require('../src/main/assist-access/publisher'), '');
});
