'use strict';
// Go through the model's real command parser, streaming Batch and approval
// flow. The model, keyboard, windows, clipboard and UIA provider are fakes.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { desk, el, KINDS: { EDIT, BUTTON } } = require('./aim-rig');

const run = { key: 'win+r', title: 'Run', exe: 'explorer.exe', label: 'Open:' };
const search = { key: 'win+s', title: 'Search', exe: 'SearchHost.exe', label: 'Type here to search' };
const other = { title: 'Notes', exe: 'notepad' };
function front(b, { title, exe }, id = 1) {
  Object.assign(b.input.windows[0], { title, exe, id });
  b.input.title = title;
  b.input.windowAt = () => id;
}
async function setup(t, app, { approval = 'risky', occupied = true, ...extra } = {}) {
  const field = el(EDIT, app.label, 240, 75, { w: 240, focused: true, runtime: [4, 17], value: '', ...extra });
  const b = await desk(t, [field], { approval });
  b.field = field;
  b.board.held = { 'text/plain': 'Synthetic clipboard' };
  front(b, occupied ? app : other);
  b.talk.on('approval', (q) => {
    if (!q) return;
    const yes = b.answer?.(q) ?? false;
    setImmediate(() => b.agent.answer(yes));
  });
  b.model = async (words, ...lines) => {
    b.script.push({ text: lines.join('\n') + '\n' }, { text: 'done ok\n' });
    b.agent.send(words); // bypass the local phrase shortcuts on purpose
    await b.idle();
    assert.ok(b.requests.length, 'expected the scripted model path');
    return b.lastText();
  };
  return b;
}

test('unavailable UIA in occupied Windows Search never toggles it away and types into Notepad', async (t) => {
  const b = await setup(t, search);
  const document = el(EDIT, 'Notepad', 350, 220, { focused: true, value: 'Original document', runtime: [12, 42] });
  const focused = b.uia.focused.bind(b.uia);
  b.uia.focused = (opts) => b.input.foregroundExe() === search.exe ? Promise.resolve(null) : focused(opts);
  b.input.onKey = (keys) => {
    if (keys === 'win+s') {
      front(b, other, 2);
      b.things = [document];
    }
  };
  await b.model('Find calculator in Windows Search', 'key win+s', 'type calculator', 'key enter');
  assert.deepEqual(b.log, []);
  assert.equal(b.input.foregroundExe(), search.exe);
  assert.equal(document.value, 'Original document');
});

for (const app of [run, search]) {
  test(app.title + ' is left open when an occupied field cannot be verified', async (t) => {
    for (const change of ['no focus', 'private', 'disabled', 'offscreen', 'wrong field', 'missing identity', 'covered', 'offline']) {
      const b = await setup(t, app, { approval: 'never' });
      if (change === 'no focus') b.field.focused = false;
      if (change === 'private') b.field.password = true;
      if (change === 'disabled') b.field.off = true;
      if (change === 'offscreen') b.field.away = true;
      if (change === 'wrong field') b.field.name = 'Account name';
      if (change === 'missing identity') delete b.field.runtime;
      if (change === 'covered') b.things.push(el(BUTTON, 'Cover', 240, 75));
      if (change === 'offline') b.uia.focused = async () => { throw new Error('Provider failed'); };
      await b.model('Open ' + app.title, 'key ' + app.key, 'else key ctrl+v', 'type hidden', 'key enter');
      assert.deepEqual(b.log, [], change);
      assert.deepEqual(b.pasted, [], change);
      assert.equal(b.field.value, '', change);
    }
  });

  test(app.title + ' can arrive during approval, with or without a verified edit', async (t) => {
    for (const focused of [true, false]) {
      const b = await setup(t, app, { occupied: false, approval: 'always', focused });
      b.answer = () => { front(b, app, 2); return true; };
      await b.model('Open ' + app.title, 'key ' + app.key);
      assert.equal(b.questions.length, 1);
      assert.deepEqual(b.log, []);
      assert.ok(b.asked.focus, 'inspect the new launcher before doing anything');
    }
  });

  test(app.title + ' with unknown password status cannot accept input, even after a successful initial check', async (t) => {
    for (const step of ['opening', 'approval']) {
      const b = await setup(t, app, { approval: 'always' });
      const focused = b.uia.focused.bind(b.uia);
      let unknown = step === 'opening';
      b.uia.focused = async (opts) => {
        const reading = await focused(opts);
        if (reading && unknown) delete reading.password;
        return reading;
      };
      b.answer = () => { unknown = true; return true; };
      await b.model('Find calculator', 'key ' + app.key, 'type calculator');
      assert.equal(b.questions.length, step === 'opening' ? 0 : 1, step);
      assert.deepEqual(b.log, [], step);
    }
  });

  test(app.title + ' is checked after an earlier chord, before a paste or an Enter can escape', async (t) => {
    const b = await setup(t, app, { occupied: false, focused: false });
    b.input.onKey = (key) => { if (key === 'tab') front(b, app, 2); };
    await b.model('Open ' + app.title, 'key tab ' + app.key + ' ctrl+v enter');
    assert.deepEqual(b.log, ['key tab']);
    assert.deepEqual(b.pasted, []);
    assert.deepEqual(b.questions, []);
  });

  test(app.title + ' is opened at most once and a verified edit can take the next command', async (t) => {
    const b = await setup(t, app, { occupied: false });
    b.input.onKey = (key) => { if (key === app.key) front(b, app, 2); };
    await b.model('Find calculator', 'key ' + app.key + ' ' + app.key + ' ctrl+a', 'type calculator');
    assert.deepEqual(b.log, ['key ' + app.key, 'key ctrl+a', 'type calculator']);
    assert.equal(b.field.value, 'calculator');
  });

  test(app.title + ' shortcut that did not open its target cannot send text to the previous app', async (t) => {
    const b = await setup(t, app, { occupied: false });
    await b.model('Find calculator', 'key ' + app.key, 'type calculator', 'key enter');
    assert.deepEqual(b.log, ['key ' + app.key]);
    assert.equal(b.field.value, '');
  });

  test(app.title + ' launcher does not implicitly authorize the contents of the clipboard', async (t) => {
    const b = await setup(t, app);
    await b.model('Open ' + app.title, 'key ' + app.key + ' ctrl+v enter');
    assert.deepEqual(b.log, []);
    assert.deepEqual(b.pasted, []);
    assert.equal(b.questions.length, 1);
    assert.match(b.questions[0].question, /Paste/);
    assert.doesNotMatch(JSON.stringify(b.questions), /Synthetic clipboard/);
  });

  test(app.title + ' never gets a stray clipboard paste or text when it takes over the keyboard', async (t) => {
    for (const cmd of ['key ctrl+v', 'key shift+insert', 'type calculator']) {
      const b = await setup(t, app, { occupied: false, approval: 'always' });
      b.answer = () => { front(b, app, 3); return true; };
      await b.model('Insert it here', cmd);
      assert.equal(b.questions.length, 1, cmd);
      assert.deepEqual(b.log, [], cmd);
    }
    const b = await setup(t, app, { occupied: false });
    b.input.onKey = (key) => { if (key === 'tab') front(b, app, 3); };
    await b.model('Paste in the next box', 'key tab ctrl+v');
    assert.deepEqual(b.log, ['key tab']);
    assert.deepEqual(b.pasted, []);
  });

  test(app.title + ' requires a verified edit even for a clipboard shortcut on its own', async (t) => {
    const b = await setup(t, app, { password: true, approval: 'never' });
    await b.model('Paste', 'key ctrl+v');
    assert.deepEqual(b.log, []);
    assert.deepEqual(b.pasted, []);
    const q = await setup(t, app);
    q.answer = () => true;
    await q.model('Paste', 'key ctrl+v');
    assert.deepEqual(q.log, ['key ctrl+v']);
    assert.equal(q.questions.length, 1);
    assert.match(q.questions[0].question, /Paste/);
  });

  test(app.title + ' rechecks the active edit when clipboard restoration finishes', async (t) => {
    const b = await setup(t, app);
    b.answer = () => true;
    const restore = b.agent.clip.giveBack.bind(b.agent.clip);
    b.agent.clip.giveBack = async () => { await restore(); b.field.runtime = [4, 19]; };
    await b.model('Paste into ' + app.title, 'key ' + app.key, 'key ctrl+v');
    assert.equal(b.questions.length, 1);
    assert.deepEqual(b.log, []);
    assert.deepEqual(b.pasted, []);
  });

  test('a request to dismiss ' + app.title + ' never reopens it after it disappears during consent', async (t) => {
    const b = await setup(t, app, { approval: 'always' });
    b.answer = () => { front(b, other, 2); return true; };
    await b.model('Dismiss ' + app.title, 'key ' + app.key);
    assert.equal(b.questions.length, 1);
    assert.deepEqual(b.log, []);
  });
}

test('a verified Run command in a compound shortcut still gets its exact local approval', async (t) => {
  const b = await setup(t, run, { value: 'calc' });
  b.answer = () => true;
  await b.model('Open calculator', 'key win+r enter');
  assert.deepEqual(b.log, ['key enter']);
  assert.deepEqual(b.questions.map((q) => [q.question, q.local]), [['Run “calc”?', true]]);
});

test('Windows Search cannot take a bare model write unless its own edit still has a live identity', async (t) => {
  for (const [command, extra] of [['type calculator', { runtime: undefined }], ['write calculator', { name: 'Account' }],
    ['paste calculator', { focused: false }], ['type calculator', { password: true }]]) {
    const b = await setup(t, search, { ...extra, approval: 'never' });
    await b.model('Find calculator', command);
    assert.deepEqual(b.log, [], command);
    assert.equal(b.field.value, '', command);
  }
});

test('a previous search is not silently overwritten or quoted in the model report, but explicit replacement works', async (t) => {
  const previous = 'Previous local query';
  const b = await setup(t, search, { value: previous });
  const report = await b.model('Search for calculator', 'key win+s', 'type calculator');
  assert.deepEqual(b.log, []);
  assert.equal(b.field.value, previous);
  assert.match(report, /set Search/);
  assert.doesNotMatch(report, /Previous local query/);
  for (const lines of [['key win+s ctrl+a', 'type calculator'], ['key win+s', 'set Search: calculator']]) {
    const q = await setup(t, search, { value: previous });
    const replaced = await q.model('Replace the search with calculator', ...lines);
    assert.deepEqual(q.log, ['key ctrl+a', 'type calculator']);
    assert.equal(q.field.value, 'calculator');
    assert.doesNotMatch(replaced, /Previous local query/);
  }
});

test('clipboard consent does not append to an old search or command without an explicit selection', async (t) => {
  for (const app of [search, run]) {
    const b = await setup(t, app, { value: 'Old private entry' });
    b.answer = () => true;
    const report = await b.model('Paste in ' + app.title, 'key ' + app.key + ' ctrl+v');
    assert.deepEqual(b.log, []);
    assert.equal(b.field.value, 'Old private entry');
    assert.doesNotMatch(report, /Old private entry/);
  }
});

test('pasting into Run needs a second, local decision to execute the pasted command', async (t) => {
  const b = await setup(t, run);
  b.answer = (q) => q.question.startsWith('Paste');
  const report = await b.model('Paste the clipboard into Run', 'key win+r ctrl+v enter');
  assert.deepEqual(b.log, ['key ctrl+v']);
  assert.equal(b.field.value, 'Synthetic clipboard');
  assert.equal(b.questions.length, 2);
  assert.equal(b.questions[1].question, 'Run “Synthetic clipboard”?');
  assert.equal(b.questions[1].local, true);
  assert.doesNotMatch(report, /Synthetic clipboard/);
});

test('clipboard approval is not permission to submit a live search result', async (t) => {
  const b = await setup(t, search);
  b.answer = (q) => q.question.startsWith('Paste');
  await b.model('Paste the clipboard into Windows Search', 'key win+s ctrl+v enter');
  assert.deepEqual(b.log, ['key ctrl+v']);
  assert.equal(b.field.value, 'Synthetic clipboard');
  assert.equal(b.questions.length, 2);
  assert.doesNotMatch(JSON.stringify(b.questions), /Synthetic clipboard/);
});

test('a live search result needs a separate decision, including administrator shortcuts', async (t) => {
  for (const key of ['enter', 'ctrl+shift+enter']) {
    const b = await setup(t, search, { value: 'Private query' });
    await b.model('Open Windows Search', 'key win+s ' + key);
    assert.deepEqual(b.log, []);
    assert.equal(b.questions.length, 1);
    assert.match(b.questions[0].question, key === 'enter' ? /Search result/ : /administrator/);
    assert.doesNotMatch(JSON.stringify(b.questions), /Private query/);
  }
});

test('a query that changes during consent cannot open a different result', async (t) => {
  for (const approval of ['risky', 'always']) {
    const b = await setup(t, search, { value: 'Original private search', approval });
    b.answer = () => { b.field.value = 'Other private search'; return true; };
    const report = await b.model('Open the search result', 'key win+s', 'key enter');
    assert.equal(b.questions.length, 1, approval);
    assert.deepEqual(b.log, [], approval);
    assert.doesNotMatch(report, /Original private search|Other private search/);
  }
});

test('a bare typed newline cannot submit an earlier search after selection', async (t) => {
  const b = await setup(t, search, { value: 'Private query' });
  await b.model('Open Windows Search', 'key win+s ctrl+a', 'type \\n');
  assert.deepEqual(b.log, ['key ctrl+a']);
  assert.equal(b.field.value, 'Private query');
  assert.doesNotMatch(JSON.stringify(b.questions), /Private query/);
});

test('a genuine request to press Enter on a selected result still works after approval', async (t) => {
  const b = await setup(t, search, { approval: 'always' });
  b.things = [el(BUTTON, 'Calculator', 240, 150, { focused: true })];
  b.answer = () => true;
  await b.model('Press Enter', 'key enter');
  assert.equal(b.questions.length, 1);
  assert.deepEqual(b.log, ['key enter']);
});

test('a typed query is checked before Enter and can be submitted once when unchanged', async (t) => {
  for (const changed of [false, true]) {
    const b = await setup(t, search);
    b.agent.on('did', ({ cmd }) => { if (changed && cmd.op === 'type') b.field.value = 'Someone else’s query'; });
    const report = await b.model('Open calculator', 'key win+s', 'type calculator', 'key enter');
    assert.deepEqual(b.log, changed ? ['type calculator'] : ['type calculator', 'key enter']);
    assert.deepEqual(b.questions, []);
    assert.doesNotMatch(report, /Someone else’s query/);
  }
});

test('a query with a trailing newline verifies the same edit again between the letters and Enter', async (t) => {
  for (const change of ['none', 'field', 'window']) {
    const b = await setup(t, search);
    b.field.onType = () => {
      if (change === 'field') b.field.runtime = [4, 23];
      if (change === 'window') front(b, other, 2);
    };
    await b.model('Find calculator', 'key win+s', 'type calculator\\n');
    assert.deepEqual(b.log, change === 'none' ? ['type calculator', 'key enter'] : ['type calculator'], change);
  }
});

test('a second line cannot run in the app opened by the first search', async (t) => {
  const b = await setup(t, search, { approval: 'never' });
  const report = await b.model('Find calculator', 'key win+s', 'type calculator\\nabc', 'else key enter');
  assert.deepEqual(b.log, []);
  assert.match(report, /one Windows Search query/);
});

test('a new Search window cannot receive an Enter intended for the previous window', async (t) => {
  const b = await setup(t, search, { occupied: false, approval: 'always' });
  b.answer = () => { front(b, search, 2); return true; };
  await b.model('Press Enter', 'key enter');
  assert.equal(b.questions.length, 1);
  assert.deepEqual(b.log, []);
});

test('a queued press or click must wait for the launcher, not click through to Notepad', async (t) => {
  for (const next of ['press Search box', 'click 240 75 Search box']) {
    const b = await setup(t, search, { occupied: false });
    b.things = [el(BUTTON, 'Search box', 240, 75)];
    await b.model('Use Windows Search', 'key win+s', next, 'type calculator');
    assert.deepEqual(b.log, ['key win+s'], next);
  }
});

test('if the old app stays in front briefly, the verified launcher receives the text without a second toggle', async (t) => {
  const b = await setup(t, search, { occupied: false });
  b.input.onKey = (key) => { if (key === 'win+s') setTimeout(() => front(b, search, 2), 45); };
  const type = b.input.type;
  b.input.type = (...args) => {
    assert.equal(b.input.foregroundExe(), search.exe);
    return type(...args);
  };
  await b.model('Search for calculator', 'key win+s', 'type calculator');
  assert.deepEqual(b.log, ['key win+s', 'type calculator']);
  assert.equal(b.field.value, 'calculator');
});

test('a newly requested launcher can briefly have no window, then no focused edit, without losing the request', async (t) => {
  const b = await setup(t, search, { occupied: false });
  b.input.onKey = (key) => {
    if (key !== search.key) return;
    front(b, { title: '', exe: '' }, 0);
    setTimeout(() => front(b, search, 2), 40);
  };
  const focused = b.uia.focused.bind(b.uia);
  let waiting = true;
  b.uia.focused = (opts) => {
    if (waiting && opts?.identity && b.input.foreground() === 2) {
      waiting = false;
      return Promise.resolve(null);
    }
    return focused(opts);
  };
  await b.model('Search for calculator', 'key win+s', 'type calculator');
  assert.equal(waiting, false);
  assert.deepEqual(b.log, ['key win+s', 'type calculator']);
  assert.equal(b.field.value, 'calculator');
});

test('an occupied launcher with missing focus is checked once, without waiting for a replacement field', async (t) => {
  const b = await setup(t, search);
  let reads = 0;
  const focused = b.uia.focused.bind(b.uia);
  b.uia.focused = (opts) => opts?.identity && ++reads === 1 ? Promise.resolve(null) : focused(opts);
  await b.model('Search for calculator', 'key win+s', 'type calculator');
  assert.equal(reads, 1);
  assert.deepEqual(b.log, []);
});

test('a different window arriving in place of the launcher does not get the next shortcut', async (t) => {
  const b = await setup(t, run, { occupied: false });
  b.input.onKey = () => front(b, { title: 'Another app', exe: 'mail' }, 4);
  await b.model('Use Run to open calculator', 'key win+r ctrl+v enter');
  assert.deepEqual(b.log, ['key win+r']);
  assert.deepEqual(b.pasted, []);
  assert.deepEqual(b.questions, []);
});

test('typing is cancelled if the search field or owning app changes during approval', async (t) => {
  for (const change of ['identity', 'host', 'cover']) {
    const b = await setup(t, search, { approval: 'always' });
    b.answer = () => {
      if (change === 'identity') b.field.runtime = [4, 18];
      if (change === 'host') front(b, other);
      if (change === 'cover') b.things.push(el(BUTTON, 'Other', 240, 75));
      return true;
    };
    await b.model('Search for calculator', 'key win+s', 'type calculator');
    assert.equal(b.questions.length, 1, change);
    assert.deepEqual(b.log, [], change);
  }
});

test('a user may deliberately toggle or dismiss the matching launcher, or request its literal shortcut', async (t) => {
  for (const [app, wish] of [[run, 'Close the Run dialog'], [search, 'Toggle Windows Search'], [run, 'Press Win+R'], [search, 'Hit Windows + S']]) {
    const b = await setup(t, app, { focused: false });
    await b.model(wish, 'key ' + app.key);
    assert.deepEqual(b.log, ['key ' + app.key], wish);
  }
  const b = await setup(t, search);
  await b.model('Close the browser, then open Windows Search', 'key win+s');
  assert.deepEqual(b.log, []);
  const q = await setup(t, search, { focused: false });
  await q.model('Press Win+S', 'key win+s', 'type unwanted');
  assert.deepEqual(q.log, [], 'an unexpected second instruction cannot inherit permission for a deliberate shortcut');
});

test('an unrelated window or a resizable Explorer folder called Run does not swallow the shortcut', async (t) => {
  for (const exe of ['chrome', 'explorer']) {
    const b = await setup(t, run, { focused: false });
    front(b, { title: 'Run', exe });
    if (exe === 'explorer') b.input.raw = { sizable: (id) => id === 1 };
    await b.model('Open the Run dialog', 'key win+r');
    assert.deepEqual(b.log, ['key win+r']);
  }
  const b = await setup(t, search, { approval: 'always', occupied: false });
  await b.model('Open Windows Search', 'key win+s');
  assert.equal(b.questions.length, 1);
  assert.deepEqual(b.log, []);
});
