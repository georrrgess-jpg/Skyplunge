'use strict';
// The browser link as the person meets it: what they say, the one question, the page's own answers and the check-up.
// The part is the real one; Windows, the browser and the link are pretended.
const { home: tmp } = require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const browserlink = require('../src/main/parts/browserlink');
const { intent, choice } = require('../src/main/browser-link/intent');
const { blockedBy, parse, readRules, profileOf, usualPlace } = require('../src/main/browser-link/survey');
const { checkup, suggest, hero } = require('../src/main/browser-link/checkup');
const { pretend } = require('./pretend-extensions');

const turn = () => new Promise((r) => setImmediate(r));

function bob(t, browser = 'chrome', more = {}, { answer = 1, rules = async () => ({}) } = {}) {
  const pc = pretend(browser, more), said = [], opened = [], pages = {}, skills = [], asked = [], states = [];
  const talk = Object.assign(new EventEmitter(), { use: (s) => skills.push(s), setState: (...s) => states.push(s) });
  const agent = Object.assign(new EventEmitter(), pc.agent, { approval: null });
  Object.assign(agent.browsers, more.browsers);
  const win = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => true, webContents: new EventEmitter() });
  const ctx = {
    app: { getPath: () => fs.mkdtempSync(path.join(tmp, 'link-')) }, settings: { key: () => 'k', keyGeneration: 1 }, talk, agent, input: pc.input, uia: pc.uia,
    clipboard: { writeText: (s) => { pc.copied = s; } },
    home: { page: (n, h) => { pages[n] = h; }, tell() {}, window: () => win, open: (p) => { opened.push(p); if (p === 'browserlink') visit = pages.browserlink.enter(); } },
    electron: { safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() }, dialog: { showMessageBox: async (_w, q) => (asked.push(q), { response: answer }) } },
  };
  let visit, quit;
  ctx.onQuit = (fn) => { quit = fn; };
  const pressed = {}, shown = [];
  ctx.listen = (_w, name, fn) => { pressed[name] = fn; };
  talk.on('local-caption', (c) => (said.push(c.text), shown.push(c)));
  let hooks, clock = Date.now();
  const timing = { now: () => clock, pause: async (ms, _v, { signal } = {}) => { clock += ms; await turn(); signal?.throwIfAborted(); } }; // no real waiting
  browserlink(ctx, { connect: (_c, h) => { hooks = h; return pc.host; }, timing, rules, isWin: true });
  t.after(() => quit?.());
  const say = async (text, info = { direct: 'typed' }) => {
    const found = skills[0].match(text, info);
    if (!found) return false;
    await found.run();
    return true;
  };
  const act = (data) => pages.browserlink.act({ id: visit, data });
  const view = () => pages.browserlink.view({ id: visit });
  const until = async (ready) => {
    for (let i = 0; i < 4000; i++) { if (await ready()) return; await turn(); }
    assert.fail('it never came to that: ' + JSON.stringify([said, pc.log]));
  };
  return { pressed, shown, visit: () => visit, pc, said, opened, pages, talk, agent, asked, states, hooks, say, act, view, until, enter: () => { visit = pages.browserlink.enter(); } };
}

test('one question before anything: it says every step, what Bob will see, and what can go to OpenAI', async (t) => {
  const b = bob(t);
  assert.equal(await b.say('Install your browser extension'), true);
  assert.deepEqual(b.opened, ['browserlink']);
  assert.equal(b.said.at(-1), 'I’ll take Chrome, as it’s in front. Shall I connect to Chrome? Say “do it for me”, “guide me” or “not now”.');
  const { flow, question, hero: top } = await b.view(), text = [question.title, ...question.lines.map((l) => l.text), question.note].join(' ');
  assert.equal(flow.phase, 'ask');
  assert.equal(question.lines.length, 4);
  for (const word of [/Windows account/, /extensions page/, /Developer mode/, /from my own folder/, /addresses of open sites/, /OpenAI/]) assert.match(text, word);
  assert.equal(top.state, 'new');
  assert.deepEqual(b.pc.log, [], 'something was done before the answer');
  assert.deepEqual(b.asked, [], 'a second question');
  // Neither "not now" nor an answer to an older question sets anything up.
  await assert.rejects(b.act({ op: 'do', id: 'another' }), /question has closed/);
  await assert.rejects(b.act({ op: 'do' }), /question has closed/);
  assert.equal(await b.say('not now'), true);
  assert.equal((await b.view()).flow, null);
  await assert.rejects(b.act({ op: 'do', id: flow.id }), /question has closed/);
  assert.deepEqual(b.pc.log, []);
  assert.equal(await b.say('do it for me'), false, 'nothing is being asked any more');
});

test('a “yes” to something that was asked after it is no yes to the link', async (t) => {
  // He has asked whether he may send a letter. That question has to get the answer.
  const b = bob(t);
  await b.say('install your browser extension');
  b.agent.approval = { question: 'Send it?' };
  for (const words of ['yes', 'ok', 'no', 'do it', 'not now', 'I’ll do it myself']) assert.equal(await b.say(words), false, words);
  b.agent.approval = null;
  // A job has asked something since, and so has he in passing.
  b.talk.request = 3;
  for (const words of ['yes', 'go ahead', 'never mind']) assert.equal(await b.say(words, { direct: 'spoken', wasAsked: true }), false, words);
  b.agent.offered = { question: 'Shall I add it to your calendar?' };
  assert.equal(await b.say('yes'), false);
  assert.deepEqual(b.pc.log, [], 'nothing was set up');
  // With the question still to be seen, and nothing else asked, it is about that.
  b.agent.offered = null;
  assert.equal(await b.say('do it for me'), true);

  const c = bob(t);
  await c.say('install your browser extension');
  c.pages.browserlink.leave(await c.visit());
  c.talk.request = 1;
  assert.equal(await c.say('yes'), false, 'they have closed the page and gone on to something else');
  assert.deepEqual(c.pc.log, []);
});

test('"do it for me" by voice sets it up, shows that he is at it and ends with the test', async (t) => {
  const b = bob(t, 'edge', { tabs: [{ tabId: 3, origin: 'https://www.example.com', permission: 'ask', active: true }, { tabId: 4, origin: 'https://news.example.org', permission: 'ask' }] });
  await b.say('add yourself to Edge');
  assert.equal(b.said.at(-1), 'Shall I connect to Edge? Say “do it for me”, “guide me” or “not now”.');
  await b.say('do it for me');
  await b.until(async () => (await b.view()).flow?.phase === 'done');
  assert.equal(b.said.at(-1), 'Connected. I can see that you have example.com open, and 1 more.');
  assert.deepEqual([b.states[0][0], b.states.at(-1)[0]], ['acting', 'ready']);
  assert.equal(b.pc.registered, true);
  assert.equal(b.said.filter((s) => /Connected/.test(s)).length, 1);
});

test('the buttons on the page do the same, and "stop" ends it at once', async (t) => {
  const b = bob(t);
  b.enter();
  let v = await b.act({ op: 'setup', browser: 'chrome' });
  assert.equal(v.flow.phase, 'ask');
  v = await b.act({ op: 'guide', id: v.flow.id });
  assert.equal(v.flow.mode, 'guide');
  await b.until(() => b.pc.copied === 'chrome://extensions/');
  b.pc.copied = 'something of their own';
  await b.act({ op: 'copy' });
  assert.equal(b.pc.copied, 'chrome://extensions/');
  assert.equal(await b.say('do it for me'), true);
  await b.until(() => b.pc.log.includes('press devMode'));
  b.talk.emit('stopped');
  const { length } = b.pc.log;
  for (let i = 0; i < 40; i++) await turn();
  assert.equal(b.pc.log.length, length);
  v = await b.view();
  assert.deepEqual([v.flow.phase, v.hero.state], ['stopped', 'almost']);
  await b.act({ op: 'do', id: v.flow.id });
  await b.until(async () => (await b.view()).flow?.phase === 'done');
  assert.equal((await b.view()).hero.state, 'connected');
  await b.act({ op: 'later' });
  assert.equal((await b.view()).flow, null);
});

test('a job of his own has the screen: setting up does not begin beside it, and stops for a new one', async (t) => {
  const b = bob(t);
  b.enter();
  const { flow } = await b.act({ op: 'setup', browser: 'chrome' });
  b.agent.running = true;
  await assert.rejects(b.act({ op: 'do', id: flow.id }), /still busy/);
  b.agent.running = false;
  await b.act({ op: 'do', id: flow.id });
  b.agent.emit('begin', {});
  await b.until(async () => (await b.view()).flow?.phase === 'stopped');
  assert.ok(!b.pc.log.includes('press loadUnpacked'));
});

test('why isn’t it working? One answer and one thing to do, which a yes then does', async (t) => {
  const b = bob(t, 'chrome', { registered: true, developer: true, loaded: '8.0.0' });
  await b.say('Why isn’t the browser link working?');
  assert.equal(b.said.at(-1), 'My extension in Chrome hasn’t connected. Shall I finish that for you?');
  const { check, flow } = await b.view();
  assert.deepEqual(check.rows.map((r) => r.ok), [true, true, true, false]);
  assert.equal(flow, null);
  assert.ok(!b.pc.log.some((l) => /press|keys/.test(l)));
  await b.say('yes');
  await b.until(async () => (await b.view()).flow?.phase === 'done');
  assert.ok(b.pc.connected);
  await b.say('is Chrome connected?');
  assert.equal(b.said.at(-1), 'Version 8.0.0 is up to date.');
});

test('set up before: no question again, after an update only Reload, and said once when he wakes', async (t) => {
  const b = bob(t, 'chrome', { registered: true, developer: true, loaded: '6.3.0', stale: true });
  const v = (b.enter(), await b.view());
  assert.equal(v.hero.state, 'attention');
  assert.deepEqual(v.hero.button, { op: 'reload', label: 'Reload it for me', ask: 'Shall I press it for you?', browser: 'chrome' });
  assert.deepEqual(b.said, []);
  for (let i = 0; i < 2; i++) b.talk.emit('state', { state: 'ready' });
  await b.until(() => b.said.length);
  for (let i = 0; i < 20; i++) await turn();
  assert.deepEqual(b.said, ['I’ve been updated. Chrome still has my old extension, which goes on working. For the new one say “reload the browser link”, and I’ll press Reload.']);
  await b.say('reload the browser link');
  await b.until(async () => (await b.view()).flow?.phase === 'done');
  assert.deepEqual(b.pc.log.filter((l) => l.startsWith('press')), ['press dev-reload-button']);
  assert.ok(!b.pc.log.includes('register chrome'));
});

test('“Show me how” opens the page, lights up the switch and then Reload, presses neither, and says once that it is done', async (t) => {
  for (const [browser, where] of [['chrome', /1\. If Developer mode is off, turn it on: the switch at the top right of the page\. 2\. Only then: press Reload, the round arrow, on the card “Bob for Browser”\./], ['edge', /the switch on the left side of the page\. .*2\. Only then: press Reload/]]) {
    const b = bob(t, browser, { registered: true, connected: true, version: '6.3.0', loaded: '6.3.0', developer: false, browsers: { usual: () => browser } });
    let owed = true;
    const { detail } = b.pc.host;
    b.pc.host.detail = (id) => (id === browser ? detail() : { reload: false });
    b.pc.host.renewed = () => owed && !(owed = false);
    b.talk.emit('state', { state: 'ready' });
    await b.until(() => b.said.length);
    const [button] = b.shown.at(-1).acts;
    assert.deepEqual([button.label, button.data], ['Show me how', browser]);
    const [, may] = /const SEND = \/(.*)\/;/.exec(fs.readFileSync(path.join(__dirname, '../src/preload.js'), 'utf8'));
    assert.match(button.send, new RegExp(may), 'a press of it gets through');
    b.pressed[button.send](button.data);
    assert.match(b.said.at(-1), where);
    const lit = (what) => b.until(async () => (await b.view()).flow?.steps.find((s) => s.state === 'now')?.id === what);
    b.enter();
    await lit('developer');
    assert.ok(b.pc.page, 'he has opened the page himself');
    assert.ok(!b.pc.log.some((l) => l.startsWith('press')), 'and pressed nothing on it');
    b.pc.developer = true; // they turn it on
    await lit('reload');
    b.pc.loaded = b.pc.latest; // and press Reload
    b.pc.wake();
    b.hooks.onChange();
    await b.until(async () => (await b.view()).flow?.phase === 'done');
    b.hooks.onChange();
    assert.equal(b.said.filter((x) => /^Connected|new extension runs/.test(x)).length, 1);
    assert.ok(!b.pc.log.some((l) => l.startsWith('press')));
  }
});

test('reloaded without his help he notices as well, and says so once; whom he never told, he does not tell this either', async (t) => {
  for (const told of [true, false]) {
    const b = bob(t, 'chrome', { registered: true, connected: true, version: '6.3.0', loaded: '6.3.0', developer: true });
    let owed = told;
    b.pc.host.renewed = () => owed && !(owed = false);
    b.talk.emit('state', { state: 'ready' });
    await b.until(() => b.said.length);
    b.pc.loaded = b.pc.latest;
    b.pc.wake();
    for (let i = 0; i < 3; i++) b.hooks.onChange();
    assert.deepEqual(b.said.slice(1), told ? ['My new extension runs in Chrome now. You don’t have to do anything else.'] : []);
  }
});

test('asked to do it himself with Developer mode off, he leaves that switch to them', async (t) => {
  const b = bob(t, 'chrome', { registered: true, connected: true, version: '6.3.0', loaded: '6.3.0', developer: false });
  await b.say('reload the browser link');
  await b.until(() => b.said.some((x) => /I leave that switch to you/.test(x)));
  assert.ok(!b.pc.log.includes('press devMode') && !b.pc.developer);
});

test('a link that somebody took out of Windows is only put back when they press the button', async (t) => {
  const b = bob(t, 'chrome', { link: 'missing' });
  b.enter();
  const v = await b.view();
  assert.deepEqual(v.hero.button, { op: 'mend', label: 'Put it back', ask: 'Shall I put it back?', browser: 'chrome' });
  assert.deepEqual(b.pc.log, []);
  await b.act({ op: 'mend', browser: 'chrome' });
  assert.deepEqual(b.pc.log, ['register chrome']);
  // Never set up: "mend" is no way round the question.
  const never = bob(t);
  never.enter();
  assert.equal((await never.act({ op: 'mend', browser: 'chrome' })).flow.phase, 'ask');
  assert.equal((await never.act({ op: 'reload', browser: 'chrome' })).flow.phase, 'ask');
  assert.deepEqual(never.pc.log, []);
});

test('removing asks first, takes the link out and then shows where the extension goes', async (t) => {
  const no = bob(t, 'chrome', { registered: true, connected: true, version: '8.0.0', loaded: '8.0.0', developer: true }, { answer: 0 });
  await no.say('remove the browser link');
  assert.equal(no.asked.length, 1);
  assert.deepEqual(no.pc.log, []);
  const b = bob(t, 'chrome', { registered: true, connected: true, version: '8.0.0', loaded: '8.0.0', developer: true });
  await b.say('disconnect from Chrome');
  assert.equal(b.pc.log[0], 'unregister chrome');
  await b.until(async () => (await b.view()).flow?.mode === 'guide');
  await b.until(() => b.pc.page);
  assert.ok(!b.pc.log.some((l) => l.startsWith('press')), 'the extension itself is theirs to remove');
  b.pc.loaded = '';
  await b.until(async () => (await b.view()).flow?.phase === 'done');
  await b.say('remove the browser link');
  assert.equal(b.said.at(-1), 'There’s no link with Chrome to remove.');
});

test('a rule of whoever looks after the PC is said plainly, and nothing is tried', async (t) => {
  const b = bob(t, 'chrome', {}, { rules: async () => ({ ExtensionInstallBlocklist: { 1: '*' } }) });
  await b.say('connect to Chrome');
  assert.match(b.said.at(-1), /doesn’t allow extensions like mine in Chrome\. I can’t change that/);
  assert.equal((await b.view()).flow, null);
  await assert.rejects(b.act({ op: 'setup', browser: 'chrome' }), /can’t change that/);
  assert.deepEqual(b.pc.log, []);
});

test('which browser is meant when none is named, and what is said of one that cannot', async (t) => {
  const usual = bob(t, 'chrome', { other: true });
  await usual.say('set up the browser link');
  assert.match(usual.said.at(-1), /^I’ll take Chrome, the one you use\. Shall I/);
  const brave = bob(t, 'edge', { other: true, browsers: { usual: () => 'brave' } });
  await brave.say('hook up my browser');
  assert.match(brave.said.at(-1), /^My extension doesn’t work in Brave, so I’ll take Edge\. Shall I/);
  await brave.say('connect to Brave');
  assert.equal(brave.said.at(-1), 'I can’t link with Brave. My extension only works in Chrome, Edge and Firefox.');
  await brave.say('sum up my open tabs');
  assert.match(brave.said.at(-1), /^For that I need my extension in your browser\./);
  // Words that somebody else brought in start nothing.
  const page = bob(t);
  await page.say('connect to Chrome', { direct: null });
  assert.match(page.said.at(-1), /Ask me directly/);
  assert.equal((page.enter(), await page.view()).flow, null);
});

test('many ways to say it are understood on the PC, and other wishes are left alone', () => {
  const table = {
    setup: ['install your browser extension', 'set up the browser link', 'connect to Chrome', 'add yourself to Edge', 'hook up my browser', 'Bob, can you install your Chrome extension please?', 'install your extension in Firefox', 'connect my browser',
      'connect Chrome to Bob', 'link up with my browser', 'put yourself in Chrome', 'set yourself up in Chrome', 'get your extension working in Edge', 'pair with Firefox', 'reconnect to Chrome', 'how do I install your browser extension?',
      'how do I connect you to Chrome?', 'help me set up the browser link', 'I want you in my browser', 'I’d like to use your browser extension', 'can I get your browser extension?', 'okay so connect to Microsoft Edge now', 'reload the browser link', 'connect to Brave'],
    check: ['Why isn’t the browser link working?', 'why is the browser link not working', 'why doesn’t your extension connect', 'is the browser link working?', 'is Chrome connected?', 'are you connected to Edge?', 'fix your browser extension', 'the browser link stopped working', 'why can’t you see my tabs?', 'check the browser link'],
    remove: ['remove the browser link', 'uninstall your extension from Chrome', 'disconnect from Edge', 'remove yourself from Firefox'],
    open: ['open browser link', 'show me the browser link', 'open the browser extension'],
  };
  for (const [op, list] of Object.entries(table)) for (const words of list) assert.equal(intent(words)?.op, op, words);
  assert.deepEqual([intent('add yourself to Edge').browser, intent('connect to Google Chrome').browser, intent('connect my browser').browser, intent('connect to Brave').other], ['edge', 'chrome', undefined, 'Brave']);
  for (const words of ['open my browser', 'install Chrome', 'install the Firefox browser', 'connect to wifi', 'connect my calendar', 'add a dentist appointment', 'install the Grammarly extension', 'remove the Grammarly extension from Chrome', 'remove the Chrome extension',
    'remove the extension from Chrome', 'which extensions do I have?', 'put Chrome on the left', 'start Chrome', 'turn off Chrome', 'install this extension', 'add that extension to Chrome', 'set up Chrome', 'put yourself in the corner', 'connect my phone to Chrome', 'set up a meeting in the browser', 'what is a browser extension'])
    assert.equal(intent(words), undefined, words);
  for (const [words, how] of [['Do it for me.', 'do'], ['yes, do it for me', 'do'], ['go ahead', 'do'], ['guide me', 'guide'], ['no, I’ll do it myself', 'guide'], ['show me how', 'guide'], ['not now', 'later'], ['No thanks.', 'later'], ['do the dishes', undefined], ['yes and also open Word', undefined]]) assert.equal(choice(words), how, words);
});

test('the rules of the PC: which of them keep Bob out, read as Windows prints them', async () => {
  const id = 'jijickbbihkinhfaedbphfjhelpidnhi';
  for (const [browser, tree, why] of [
    ['chrome', {}, ''],
    ['chrome', { ExtensionInstallBlocklist: { 1: 'abcdefghijklmnopabcdefghijklmnop' } }, ''],
    ['chrome', { ExtensionInstallBlocklist: { 1: '*' } }, 'extensions'],
    ['chrome', { ExtensionInstallBlocklist: { 1: '*' }, ExtensionInstallAllowlist: { 1: id } }, ''],
    ['edge', { '': { ExtensionSettings: '{"*":{"installation_mode":"blocked"}}' } }, 'extensions'],
    ['edge', { 'ExtensionSettings\\*': { installation_mode: 'blocked' }, ['ExtensionSettings\\' + id]: { installation_mode: 'allowed' } }, ''],
    ['chrome', { ['ExtensionSettings\\' + id]: { installation_mode: 'removed' } }, 'extensions'],
    ['chrome', { ExtensionAllowedTypes: { 1: 'theme' } }, 'extensions'],
    ['chrome', { '': { DeveloperToolsAvailability: 2 } }, 'developer'],
    ['chrome', { '': { DeveloperToolsAvailability: 2, ExtensionDeveloperModeSettings: 0 } }, ''],
    ['edge', { '': { ExtensionDeveloperModeSettings: 1 } }, 'developer'],
    ['chrome', { NativeMessagingBlocklist: { 1: '*' } }, 'link'],
    ['chrome', { NativeMessagingBlocklist: { 1: '*' }, NativeMessagingAllowlist: { 1: 'com.skyplunge.bob' } }, ''],
    ['chrome', { '': { NativeMessagingUserLevelHosts: 0 } }, 'link'],
    ['firefox', { '': { DisableDeveloperTools: 1 } }, 'developer'],
    ['firefox', { '': { ExtensionSettings: '{\\0  "*": {"installation_mode": "blocked"}\\0}' } }, 'extensions'],
    ['firefox', { '': { DeveloperToolsAvailability: 2 } }, ''],
  ]) assert.equal(blockedBy(browser, tree), why, browser + JSON.stringify(tree));
  const text = '\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Google\\Chrome\r\n    DeveloperToolsAvailability    REG_DWORD    0x2\r\n    HomepageLocation    REG_SZ    https://a b.example\r\n\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Google\\Chrome\\ExtensionInstallBlocklist\r\n    1    REG_SZ    *\r\n\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Google\\ChromeOS\r\n    x    REG_SZ    y\r\n';
  assert.deepEqual(parse(text, 'SOFTWARE\\Policies\\Google\\Chrome'), { '': { DeveloperToolsAvailability: 2, HomepageLocation: 'https://a b.example' }, ExtensionInstallBlocklist: { 1: '*' } });
  // Only ever a question to Windows, and the rules for the whole PC win.
  const asked = [];
  const tree = await readRules('chrome', (exe, args, _o, done) => {
    asked.push([exe, ...args].join(' '));
    done(null, args[1].startsWith('HKLM') ? text : text.replaceAll('LOCAL_MACHINE', 'CURRENT_USER').replace('0x2', '0x1').replace('REG_SZ    *', 'REG_SZ    none'));
  });
  assert.deepEqual(asked, ['HKCU', 'HKLM'].map((r) => 'reg.exe query ' + r + '\\SOFTWARE\\Policies\\Google\\Chrome /s'));
  assert.deepEqual([tree[''].DeveloperToolsAvailability, tree.ExtensionInstallBlocklist], [2, { 1: '*' }]);
});

test('the check-up stops at the first thing that is wrong, and the top of the page shows the most pressing one', () => {
  const ready = { id: 'chrome', name: 'Chrome', installed: true, usual: true, running: true, front: false, blocked: '' };
  const status = (more) => ({ supported: true, connected: [], configured: ['chrome'], ...more });
  for (const [b, s, d, state, op] of [
    [{ installed: false }, { configured: [] }, {}, 'missing', undefined],
    [{ usual: false }, { configured: [] }, {}, 'blocked', undefined],
    [{ blocked: 'developer' }, {}, {}, 'blocked', undefined],
    [{}, { configured: [] }, { link: 'none' }, 'off', 'setup'],
    [{}, { configured: [] }, { link: 'other' }, 'attention', undefined],
    [{}, { configured: [] }, { link: 'missing', trouble: 'missing' }, 'attention', 'mend'],
    [{}, {}, { link: 'moved', program: false, trouble: 'lost' }, 'attention', undefined],
    [{}, {}, { link: 'ours', trouble: 'start' }, 'attention', 'mend'],
    [{}, {}, { link: 'ours', reload: true }, 'attention', 'reload'],
    [{ running: false }, {}, { link: 'ours' }, 'waiting', 'launch'],
    [{}, {}, { link: 'ours' }, 'waiting', 'resume'],
    [{}, { connected: ['chrome'] }, { link: 'ours', running: '6.3.0', reload: true }, 'attention', 'reload'],
    [{ blocked: 'developer' }, { connected: ['chrome'] }, { link: 'ours' }, 'connected', undefined],
  ]) {
    const r = checkup({ ...ready, ...b }, status(s), d);
    assert.deepEqual([r.state, r.todo?.op], [state, op], JSON.stringify([b, s, d]));
    assert.ok(r.rows.slice(0, -1).every((row) => row.ok));
    assert.equal(r.rows.at(-1).ok, state === 'connected');
  }
  const tiles = (...states) => states.map((state, i) => ({ ...ready, id: ['chrome', 'edge', 'firefox'][i], name: ['Chrome', 'Edge', 'Firefox'][i], state, text: 'why', todo: null }));
  assert.equal(hero(tiles('connected', 'attention', 'off'), 'chrome', true).title, 'Edge needs a hand');
  assert.equal(hero(tiles('connected', 'connected', 'off'), 'chrome', true).title, 'Connected to Chrome and Edge');
  assert.equal(hero(tiles('off', 'waiting', 'off'), 'chrome', true).state, 'almost');
  assert.equal(hero(tiles('off', 'off', 'off'), 'edge', true).button.label, 'Connect Edge');
  assert.equal(hero(tiles('blocked', 'missing', 'missing'), null, true).button, null);
  assert.equal(suggest([{ ...ready, blocked: 'link' }, { ...ready, id: 'edge', running: false }], 'chrome'), 'edge');
  assert.equal(suggest([ready, { ...ready, id: 'edge', front: true }], 'chrome'), 'edge');
});

test('the profile goes by the name that its owner gave it, and only the usual places count for a browser', () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'profiles-'));
  fs.mkdirSync(path.join(dir, 'Profile 2'));
  fs.writeFileSync(path.join(dir, 'Local State'), JSON.stringify({ profile: { last_used: 'Profile 2', info_cache: { Default: { name: 'Home' }, 'Profile 2': { name: 'Work\u202e' } } } }));
  assert.deepEqual(profileOf(dir), { profile: 'Work', profiles: 2 });
  assert.deepEqual(profileOf(path.join(dir, 'none')), { profile: '', profiles: 0 });
  const env = { ProgramFiles: 'C:\\Program Files', LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local' };
  for (const [file, ok] of [['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', true], ['c:\\users\\me\\appdata\\local\\programs\\Google\\Chrome\\Application\\chrome.exe', true], ['D:\\Portable\\Google\\Chrome\\Application\\chrome.exe', false]]) assert.equal(usualPlace('chrome', file, env), ok, file);
});
