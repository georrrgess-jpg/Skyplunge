'use strict';
// Boundaries around the new wording, including Session's live focus and
// approval checks. All windows, clipboard data and model replies are fake.
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { rig } = require('./rig');
const { brain, world } = require('./corpus/world');
const local = require('../src/main/local');
const quick = require('../src/main/quick');
const { env } = brain({ local, quick, apps: require('../src/main/apps') });

const desktop = (scene) => env(world(scene), null);
const unsupported = (s, c) => assert.deepEqual(local.plan(s, c).steps, [], s);
const editor = () => ({ type: 50004, runtime: 'field', name: 'Body', password: false });

test('title searches keep their titles even when they include a direction', () => {
  const { understand } = require('../src/main/desk/phrases');
  for (const [s, target] of [
    ['Go to the tab named Far Right', 'Far Right'],
    ['Show me the tab called Left', 'Left'],
    ['Go to the tab about the right to vote', 'right to vote'],
    ['Go to the tab on mortgage rates', 'mortgage rates'],
    ['Go to the tab named Tab on the Right', 'Tab on the Right'],
  ]) {
    const got = understand(s);
    assert.equal(got?.act, 'tabgo', s);
    assert.equal(got.name.toLowerCase(), target.toLowerCase(), s);
  }
  for (const [s, key] of [
    ['Go to the tab on the far right', 'ctrl+9'], ['Show me the tab on my far left', 'ctrl+1'],
    ['Take me to the tab on my left', 'ctrl+shift+tab'], ['Go to the tab on the right', 'ctrl+tab'],
  ]) {
    assert.equal(understand(s), null, s);
    assert.equal(local.plan(s, desktop()).steps[0]?.combo, key, s);
  }
});

test('only an immediate undo or back request can skip the history search', () => {
  const { understand } = require('../src/main/rewind/skill');
  const now = new Date(2026, 9, 12, 18, 0).getTime();
  for (const s of ['Reopen the browser tab I closed yesterday', 'Reopen the tab I closed at 2 PM',
    'Take me back to the tab I closed last week', 'Go back to the page I was on yesterday',
    'Get the tab I closed yesterday back']) {
    const got = understand(s, now);
    assert.equal(got?.act, 'find', s);
    assert.ok(got.from && got.to && got.from < got.to, s);
    unsupported(s, desktop());
  }
  for (const s of ['Reopen the lemon recipe tab I closed', 'Go back to the lemon recipe page I was just on']) {
    const got = understand(s, now);
    assert.equal(got?.act, 'find', s);
    assert.ok(got.words.includes('lemon'), s);
    unsupported(s, desktop());
  }
  for (const s of ['What was the name of the tab I closed?', 'What was the browser tab I just closed?']) {
    const got = understand(s, now);
    assert.equal(got?.act, 'find', s);
    assert.equal(got.opens, false, s);
  }
  for (const s of ['Reopen the browser tab I closed by mistake', 'Get the tab I just closed back',
    'Go back to the page I was just on']) assert.equal(understand(s, now), null, s);
});

test('limits on positions are the same with no tab titles, one browser or several', () => {
  for (const open of [1, 2]) {
    const windows = world();
    if (open === 2) windows.push({ id: 'second', exe: 'firefox', title: 'Blank - Mozilla Firefox' });
    const c = { ...env(windows, null), tabs: () => [] };
    for (const s of [
      'Switch to the ninth tab', 'Switch to the 9th tab', 'Jump to the 12th tab', 'Jump to the eleventh tab',
      'Close two tabs', 'Close three browser tabs', 'Close the tenth tab', 'Close the twentieth tab',
      'Switch to the 3th tab', 'Switch to tab zero', 'Switch to tab 4.25', 'Switch to tab number 3%',
      'Jump to the rightmost tab with the invoice', 'Switch to the tab that says Delete',
      'Switch to the tab just to my left if it is Gmail', 'Close the first browser tab',
      'Close the last tab', 'Close the 4th tab', 'Close the rightmost tab', 'Close the pinned tab',
      'Close the unsaved tab', 'Close the tab I just opened', 'Close the unpinned tab',
      'Close the tab at the far right', 'Close the left-most tab', 'Close the inactive tab',
    ]) unsupported(s, c);
    for (const [s, key] of [['Switch to the 8th tab', 'ctrl+8'], ['Show me tab number 2', 'ctrl+2'],
      ['Go to the last tab', 'ctrl+shift+tab'], ['Go to the rightmost tab', 'ctrl+9'],
      ['Move the tab to the right', 'ctrl+shift+pagedown']]) {
      assert.equal(local.plan(s, c).steps[0]?.combo, key, s);
    }
    assert.deepEqual(local.plan('Close the Gmail tab', c).steps.map((s) => [s.kind, s.name, s.closes, s.late]), [['tab', 'gmail', true, true]]);
    assert.equal(local.plan('Go to the Windows 11 tab', c).steps[0]?.name, 'windows 11');
  }
});

test('speech cleanup cannot revive the five original false matches as executable shortcuts', async (t) => {
  const r = rig(t);
  r.input.windows = world();
  await r.talk.start({ voice: false });
  for (const s of ['Close the rightmost tab.', 'Close the unsaved tab.', 'Switch to the ninth tab.',
    'Go to tab number 2.5.', 'Go to tab 4 percent.']) {
    const heard = r.talk.heardAs(s).text;
    const read = r.talk.reading(heard);
    for (const part of read.parts || [read.text]) {
      assert.deepEqual(r.talk.understand(part).steps, [], s);
      assert.deepEqual(local.planEarly(`${part} and then delete`, r.talk.env), [], s);
    }
  }
  assert.deepEqual([r.log, r.pasted, r.requests, r.asides], [[], [], [], []]);
});

test('position, word, line and clipboard shortcuts stay in their own apps', () => {
  for (const scene of ['word', 'excel', 'vscode', 'notepad', 'explorer', 'teams']) {
    for (const s of ['Go to the rightmost tab', 'Refresh the current tab', 'Take me back two pages',
      'Put my cursor in the address bar', 'Scroll down a page', 'Jump two tabs to the left']) unsupported(s, desktop(scene));
  }
  for (const scene of ['excel', 'explorer', 'teams', 'spotify', 'youtube']) {
    for (const s of ['Highlight the next word', 'Select to end of line', 'Move my cursor one word left',
      'Move the cursor to the end of this line', 'Paste my clipboard contents here']) unsupported(s, desktop(scene));
  }
  for (const scene of ['word', 'notepad', 'docs']) {
    for (const s of ['Select to end of line', 'Highlight the previous word', 'Move my cursor one word left']) {
      const [step] = local.plan(s, desktop(scene)).steps;
      assert.deepEqual([step.field, step.solo], [true, true], s);
    }
  }
  const terminal = env([{ exe: 'windowsterminal', title: 'Terminal', front: true }], null);
  for (const s of ['Copy what I’ve highlighted', 'Paste the clipboard contents here', 'Select the previous word']) unsupported(s, terminal);
  unsupported('Paste the clipboard contents here', desktop('vscode'));
});

test('an unfinished instruction cannot send a shortcut ahead of a qualification', () => {
  for (const [scene, requests] of [
    ['', ['Show me tab number four', 'Go forward two pages', 'Scroll up a page', 'Jump two tabs to the right',
      'Switch to the leftmost tab', 'Reload the page I’m on', 'Get the tab I just closed back', 'Put my cursor in the address bar']],
    ['word', ['Select to the end of this line', 'Move my cursor one word left', 'Copy what I’ve highlighted', 'Paste my clipboard contents here']],
  ]) {
    const c = desktop(scene);
    for (const s of requests) {
      assert.ok(local.plan(s, c).complete, s);
      assert.deepEqual(local.planEarly(`${s} and delete the`, c), [], s);
      for (const rest of ['and delete the duplicates', 'then send the report', 'after the meeting starts', 'if I have permission']) unsupported(`${s} ${rest}`, c);
    }
  }
});

test('a repeated tab shortcut is vetted together and a refusal really ends the request', { timeout: 5000 }, async (t) => {
  const r = rig(t, { approval: 'always' });
  r.input.windows = world();
  await r.talk.start({ voice: false });
  const vet = t.mock.method(r.agent, 'vet'), grab = t.mock.method(r.screen, 'grab');
  for (const yes of [false, true]) {
    const question = once(r.talk, 'approval');
    const running = r.talk.submit('Jump two tabs to the right.');
    const [asked] = await question;
    assert.match(asked.question, /tab/i);
    assert.deepEqual(r.log, []);
    assert.deepEqual(vet.mock.calls.at(-1).arguments[0], { op: 'key', combos: [['ctrl', 'tab'], ['ctrl', 'tab']] });
    const pending = r.agent.approval;
    if (yes) {
      await r.talk.submit('Yes', { during: null }); // speech from before the question
      assert.equal(r.agent.approval, pending);
      assert.deepEqual(r.log, []);
    }
    await r.talk.submit(yes ? 'Yes' : 'No', { during: pending });
    const result = await running;
    if (!yes) assert.equal(result?.ok, false);
    assert.deepEqual(r.log, yes ? ['key ctrl+tab', 'key ctrl+tab'] : []);
  }
  assert.equal(r.questions.length, 2);
  assert.deepEqual([r.requests, r.asides, grab.mock.callCount()], [[], [], 0]);
});

test('clipboard paste requires a confirmed editor and honors a declined approval', { timeout: 5000 }, async (t) => {
  const r = rig(t, { approval: 'always' });
  r.input.windows = world('word');
  r.uia.focus = editor();
  const focus = t.mock.method(r.uia, 'focused');
  await r.talk.start({ voice: false });
  await r.board.writeText('offline example');
  for (const yes of [false, true]) {
    const question = once(r.talk, 'approval');
    const running = r.talk.submit('Paste what’s on my clipboard here.');
    const [asked] = await question;
    assert.deepEqual(r.pasted, []);
    assert.doesNotMatch(asked.question, /offline example/);
    assert.ok(!asked.question.includes(r.input.front().title));
    r.agent.answer(yes);
    await running;
    assert.deepEqual(r.pasted, yes ? [{ 'text/plain': 'offline example' }] : []);
  }
  assert.deepEqual([r.requests, r.asides], [[], []]);
  assert.equal(focus.mock.callCount(), 3); // once before each question, again after yes
  for (const call of focus.mock.calls) {
    assert.equal(call.arguments[0].identity, true);
    assert.ok(!call.arguments[0].value);
  }
});

test('a change of editor, document or field during approval stops paste without a retry', { timeout: 8000 }, async (t) => {
  for (const [scene, change] of [
    ['word', (r) => { r.input.windows = world('notepad'); }],
    ['word', (r) => { r.input.front().exe = 'windowsterminal'; }],
    ['docs', (r) => { r.input.front().title = 'Another tab - Google Chrome'; }],
    ['notepad', (r) => { r.uia.focus = { ...editor(), runtime: 'other' }; }],
    ['word', (r) => { r.uia.focus = { ...editor(), password: true }; }],
    ['docs', (r) => { r.uia.focus = null; }],
  ]) {
    const r = rig(t, { approval: 'always' });
    r.input.windows = world(scene);
    r.uia.focus = editor();
    await r.talk.start({ voice: false });
    const s = 'Paste the clipboard contents here';
    const [step] = r.talk.understand(s).steps, w = r.input.front();
    assert.deepEqual([step.editorId, step.editorTitle, step.editorExe], [w.id, w.title, w.exe]);
    const send = t.mock.method(r.agent, 'send'), grab = t.mock.method(r.screen, 'grab');
    const question = once(r.talk, 'approval'), done = r.talk.submit(s);
    await question;
    change(r);
    r.agent.answer(true);
    assert.equal((await done)?.ok, false, scene);
    assert.deepEqual([r.log, r.pasted, r.requests, r.asides], [[], [], [], []], scene);
    assert.deepEqual([send.mock.callCount(), grab.mock.callCount(), r.questions.length], [0, 0, 1]);
    r.talk.end();
  }
});

test('an unverifiable editor is refused before approval without asking the model', async (t) => {
  for (const focus of [null, { ...editor(), password: true }, { ...editor(), password: undefined },
    { ...editor(), type: 50000 }, { ...editor(), runtime: '' }, { ...editor(), off: true }]) {
    const r = rig(t);
    r.input.windows = world('notepad');
    r.uia.focus = focus;
    await r.talk.start({ voice: false });
    const grab = t.mock.method(r.screen, 'grab'), send = t.mock.method(r.agent, 'send');
    assert.equal((await r.talk.submit('Paste the contents of my clipboard here'))?.ok, false);
    assert.deepEqual([r.log, r.questions, r.pasted, r.requests, r.asides], [[], [], [], [], []]);
    assert.deepEqual([grab.mock.callCount(), send.mock.callCount()], [0, 0]);
    r.talk.end();
  }
});

test('a missing focus service or queued document change cannot delegate a paste retry', async (t) => {
  for (const change of [
    (r) => { r.uia.focused = async () => { throw new Error('offline focus service'); }; },
    (r) => { r.input.front().title = 'Another document - Google Docs - Google Chrome'; },
  ]) {
    const r = rig(t);
    r.input.windows = world('docs');
    r.uia.focus = editor();
    await r.talk.start({ voice: false });
    const [step] = r.talk.understand('Paste what’s on my clipboard here').steps;
    change(r);
    const result = await r.talk.run([step]);
    assert.equal(result.pushedBack, true);
    assert.deepEqual([r.log, r.questions, r.pasted, r.requests, r.asides], [[], [], [], [], []]);
    r.talk.end();
  }
});

test('a second clause cannot supply a new meaning for paste here', async (t) => {
  const r = rig(t);
  r.input.windows = world('word');
  r.uia.focus = editor();
  await r.talk.start({ voice: false });
  for (const s of ['Paste the clipboard contents here and press Enter', 'Paste my clipboard contents here then save',
    'Open Run and paste the clipboard contents here', 'Select all and paste what’s on my clipboard here']) {
    assert.deepEqual(r.talk.understand(s).steps, [], s);
    assert.equal(r.talk.reading(s).parts, undefined, s);
    assert.deepEqual(local.planEarly(s, r.talk.env).filter((k) => k.editorId), [], s);
  }
});

test('the field is checked again as the key is about to run', async (t) => {
  for (const [scene, editable, phrase] of [
    ['word', false, 'Select the next word'], ['word', false, 'Move my cursor one word right'],
    ['notepad', null, 'Paste my clipboard contents here'], ['notepad', false, 'Paste the clipboard contents here'],
    ['', true, 'Scroll down by two pages'], ['', true, 'Jump to bottom of page'],
  ]) {
    const r = rig(t);
    r.input.windows = world(scene);
    r.uia.editable = editable;
    if (scene === 'notepad') r.uia.focus = editable === null ? null : { ...editor(), type: 50000 };
    await r.talk.start({ voice: false });
    const [step] = r.talk.understand(phrase).steps;
    assert.ok(step, phrase);
    const refusal = step.editorId ? { pushedBack: true, message: /field taking the keyboard changed/ } : /text box|cursor/;
    await assert.rejects(r.talk.perform(step), refusal, phrase);
    assert.deepEqual([r.log, r.pasted], [[], []], phrase);
  }
});
