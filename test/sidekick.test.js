'use strict';
// Real request/session code, synthetic window data and scripted responses. No device, active desktop or API.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const install = require('../src/main/parts/sidekick');
const { parse } = require('../src/main/sidekick/phrases');
const { Journal } = require('../src/main/sidekick/memory');
const { Card } = require('../src/main/sidekick/window');
const { permitsWindow, matchGame, known, competitive, canRegister } = require('../src/main/sidekick/games');
const { rig } = require('./rig');

const AREA = { x: -480, y: 0, w: 480, h: 270 };
const SKY = { id: 31, exe: 'SkyrimSE.exe', title: 'Skyrim Special Edition', front: true };
const MIXED = { id: 37, exe: 'eldenring', title: 'ELDEN RING', front: true };
const GAME = { id: 61, exe: 'journeygame', title: 'The Long Trail', front: true };
const RANKED = { id: 17, exe: 'VALORANT-Win64-Shipping', title: 'VALORANT', front: true };
const BROWSER = { id: 22, exe: 'chrome', title: 'Skyrim online help - Google Chrome', front: true };
const SCENE = { mode: 'solo', confidence: 'high', game: 'Skyrim', place: 'North Hall', quest: 'The Brass Door', topic: 'The brass lock', facts: 'A carved moth above two levers.', build: 'Light armor' };
const GUIDE = { status: 'ok', nudge: 'Look closely at the carving above the door.', hint: 'Look for a lever with the same marking.', answer: 'Use the lever with the moth. The gate will open.' };
const PRINT = Buffer.from('synthetic game window only');
function fake(t, { dir = fs.mkdtempSync(path.join(home, 'sidekick-')), w = SKY, session = null } = {}) {
  const paid = [], calls = [], shots = [], spoken = [], captions = [], replies = [], actions = [], states = [], pages = {}, events = [];
  const state = { front: { ...w }, pid: 27, focus: { type: 50032, password: false }, borderless: true, area: { ...AREA }, memory: true, key: true, voice: 'natural' };
  const input = Object.assign(session?.input || {}, {
    front: () => state.front, foreground: () => state.front?.id, listWindows: () => [state.front].filter(Boolean),
    programOf: () => ({ pid: state.pid }), monitorAt: () => AREA, area: () => state.area, frame: () => state.area,
    combo: () => actions.push('key'), click: () => actions.push('click'), type: () => actions.push('type'), focusWindow: () => actions.push('focus'),
  });
  const talk = session?.talk || Object.assign(new EventEmitter(), { active: true, use(s) { this.skill = s; }, setState: (...s) => states.push(s) });
  const agent = session?.agent || { spent: 0, limit: 1 };
  talk.addCost = (usd, local, by, kind) => { paid.push([kind, usd, local, by]); agent.spent += usd; };
  talk.on('caption', (c) => captions.push(c));
  const speaker = { mode: () => state.voice, say: (text, opts) => spoken.push({ text, opts }), stop() {} };
  if (!session) agent.thrift = { pick: () => ({ model: 'pretend', effort: 'none', tier: 'default' }), refused: new Set() };
  agent.thrift.cost = () => 0.002;
  agent.socket ||= {};
  agent.socket.once = async (body, opt) => {
    calls.push(body);
    if (state.during) await state.during(body, opt);
    if (state.failure) throw state.failure;
    const data = replies.shift() || (body.tools ? GUIDE : SCENE);
    const annotations = [{ type: 'url_citation', url: 'https://www.guide.example/door?token=private' }];
    const search = body.tools && !state.noSearch ? [{ type: 'web_search_call', status: 'completed' }] : [];
    return { output: [...search, { type: 'message', content: [{ text: (state.preamble || '') + JSON.stringify(data), annotations }] }] };
  };
  const win = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => true, isDestroyed: () => false, setContentProtection: (x) => events.push(x) });
  const bits = new Uint8Array(AREA.w * AREA.h * 4);
  bits.fill(255, bits.length / 2);
  const ctx = {
    parts: {}, talk, agent, input, speaker, isWin: true, app: { getPath: () => dir },
    onSettings: (fn) => { state.changed = fn; },
    settings: { key: () => state.key, get: (k) => state[k] },
    home: { page: (key, api) => { pages[key] = api; }, window: () => win, tell() {}, open: (key) => events.push(key) },
    uia: {
      focused: async (opts) => { assert.deepEqual(opts, { value: false }); return state.focus; },
      scout: { ask: async (msg) => {
        shots.push(msg);
        state.onPrint?.();
        return { w: AREA.w, h: AREA.h, bits: state.blank ? new Uint8Array(bits.length) : bits };
      } },
    },
    eyes: { ensure: () => actions.push('stream'), grab: () => actions.push('desktop') },
    electron: { powerMonitor: new EventEmitter(), nativeImage: { createFromBitmap: () => ({ isEmpty: () => false, toJPEG: () => PRINT }) } },
  };
  const side = install(ctx, { borderless: () => state.borderless });
  const page = pages.sidekick;
  const ask = async (text, opts = { direct: 'spoken' }) => {
    const found = side.match(text, opts);
    assert.equal(found?.care, 'certain', 'claimed ' + text);
    assert.equal(await found.run(), true);
    assert.equal(talk.busy || 0, 0);
  };
  const register = (mode = 'solo', name = 'The Long Trail') => {
    const { session } = page.enter(), [g] = page.windows({ session });
    return page.register({ session, mode, token: g.token, name, confirmed: true });
  };
  t.after(() => {
    side.cancel();
    assert.deepEqual(actions, [], 'no keys, mouse, window focus change or desktop streaming');
    assert.ok(captions.every((c) => c.voice === ''), 'a caption must not trigger the regular voice');
  });
  return { side, ctx, talk, page, ask, register, state, input, agent, paid, calls, shots, spoken, replies, captions, events, states, dir, win,
    file: path.join(dir, 'sidekick.json'), last: () => captions.at(-1)?.text };
}

test('locking, sleeping or changing games during connection setup discards the requested picture', async (t) => {
  const { ResponsesSocket } = require('../src/main/openai');
  for (const event of ['lock-screen', 'suspend', 'focus']) {
    const r = fake(t);
    let opened = false, sent = false;
    r.agent.socket = new ResponsesSocket(() => 'test');
    r.agent.socket.handlers = new Map();
    r.agent.socket.ready = async () => {
      opened = true;
      if (event === 'focus') r.state.front = { ...BROWSER };
      else r.ctx.electron.powerMonitor.emit(event);
      return { send() { sent = true; throw new Error('unexpected send'); } };
    };
    await r.ask('I’m stuck');
    assert.ok(opened, event);
    assert.equal(sent, false, event);
    assert.equal(r.shots.length, 1);
    assert.equal(r.spoken.length, 0);
    assert.equal(r.agent.socket.handlers.size, 0);
  }
});

test('only deliberate questions request a picture, never rehearsal, a partial, synthetic work or a pending approval', async (t) => {
  const r = fake(t);
  for (const text of ['open the game', 'search for a sword', 'I was stuck yesterday', 'weak spots in the economy', 'do not take a picture', 'what is a nudge?']) assert.equal(parse(text), null, text);
  for (const text of ['I’m stuck', 'weak spot?', 'is this sword better?', 'remind me what I was doing']) {
    assert.equal(r.side.match(text, { practice: true }), null);
    assert.equal(r.side.match(text, { direct: 'spoken' }).care, 'certain');
    await r.ask(text, {});
    assert.match(r.last(), /automated/);
  }
  r.agent.approval = { question: 'Proceed?' };
  await r.ask('Bob, I am stuck!');
  r.agent.approval = null;
  r.agent.running = true;
  await r.ask('weak spot?');
  r.agent.running = false;
  await r.ask('I’m stuck and press the spacebar');
  await r.ask('Open game sidekick');
  assert.deepEqual(r.events, ['sidekick']);
  assert.equal(r.shots.length + r.calls.length + r.spoken.length, 0);
  assert.equal(fs.existsSync(r.file), false);
});

test('one game-only picture, one verified quest search, one nudge, and no extra calls for hint or answer', async (t) => {
  const r = fake(t);
  const turn = {};
  await r.ask('Hey Bob, I’m stuck!', { direct: 'spoken', turn });
  assert.equal(turn.sidekick, true);
  assert.deepEqual(r.shots, [{ kind: 'picture', hwnds: [SKY.id], single: true, area: AREA, width: 1600 }]);
  assert.equal(r.calls.length, 2);
  const [vision, guide] = r.calls;
  assert.equal(vision.tools, undefined);
  assert.equal(vision.store, false);
  assert.equal(vision.input[0].content[1].image_url, 'data:image/jpeg;base64,' + PRINT.toString('base64'));
  assert.equal(guide.store, false);
  assert.deepEqual(guide.tools, [{ type: 'web_search', search_context_size: 'low' }]);
  assert.equal(guide.tool_choice, 'required');
  assert.equal(guide.max_tool_calls, 1);
  assert.match(guide.input[0].content[0].text, /North Hall.*Brass Door/);
  assert.doesNotMatch(JSON.stringify(guide), /input_image|base64|SkyrimSE|user_location/);
  assert.deepEqual(r.paid, [['think', 0.002, true, null], ['think', 0.002, true, null], ['search', 0.01, true, null]]);
  assert.deepEqual(r.spoken.map((s) => s.text), [GUIDE.nudge]);
  const disk = fs.readFileSync(r.file, 'utf8');
  assert.doesNotMatch(disk, /base64|token=|lever|image_url|SkyrimSE/);
  assert.match(disk, /guide\.example/);
  await r.ask('Hint');
  await r.ask('Give me the answer', { direct: 'typed' });
  assert.deepEqual(r.spoken.map((s) => s.text), [GUIDE.nudge, GUIDE.hint, GUIDE.answer]);
  assert.equal(r.calls.length, 2);
  assert.equal(r.shots.length, 1);
  assert.deepEqual(new Journal(r.file).list()[0].tips.map((tip) => tip.level), ['nudge', 'hint', 'answer']);
  await r.ask('I’m stuck');
  assert.equal(r.shots.length, 2);
  assert.match(JSON.stringify(r.calls.at(-1).input), /moth.*gate will open/);
  assert.equal(r.spoken.at(-1).text, GUIDE.nudge);
});

test('weak spots and gear each use one picture, gear compares visible stats using only that game’s build', async (t) => {
  const r = fake(t);
  await r.ask('Remember my build is a frost archer');
  await r.ask('Save my progress as reach the forge');
  assert.equal(r.calls.length + r.shots.length, 0);
  r.replies.push({ ...SCENE, topic: 'Brass guard' }, GUIDE);
  await r.ask('Weak spot?');
  assert.ok(r.calls[1].tools);
  assert.match(r.calls[1].instructions, /weak spot/);
  r.replies.push({ ...SCENE, topic: 'Silver and iron swords', facts: 'Iron +10 damage, silver +12 frost' }, { ...GUIDE, nudge: 'Silver adds two frost damage for your build.' });
  await r.ask('Is this sword better?');
  assert.equal(r.calls[3].tools, undefined);
  assert.match(JSON.stringify(r.calls[3].input), /frost archer.*reach the forge/);
  assert.doesNotMatch(JSON.stringify(r.calls[2].input), /frost archer|reach the forge/);
  assert.equal(r.shots.length, 2);
  assert.match(r.spoken.at(-1).text, /Silver/);
  const other = fake(t, { dir: r.dir });
  await other.ask('Remind me what I was doing');
  assert.match(other.spoken.at(-1).text, /North Hall.*reach the forge/);
  assert.equal(other.spoken.at(-1).opts.as, 'windows');
  assert.equal(other.calls.length + other.shots.length, 0);
  other.state.front = { id: 77, title: 'Hades', exe: 'Hades', front: true };
  await other.ask('Remind me what I was doing');
  assert.match(other.last(), /don’t have notes/);
  other.replies.push({ ...SCENE, game: 'Hades', quest: 'The river' }, GUIDE);
  await other.ask('I’m stuck');
  assert.doesNotMatch(JSON.stringify(other.calls[1]), /frost archer|reach the forge/);
  assert.equal(other.side.list().length, 2);
  other.side.drop('skyrimse');
  assert.equal(other.side.list()[0].name, 'Hades');
  assert.doesNotMatch(fs.readFileSync(r.file, 'utf8'), /frost archer|reach the forge/);
});

test('window metadata rejects exclusive fullscreen, hidden, framed, private and unverified states', () => {
  const permitted = ({ style = 0x90000000, state = 5, error = 0, affinity = 0 } = {}) => permitsWindow({
    style: (hwnd, index) => { assert.equal(hwnd, SKY.id); assert.equal(index, -16); return style; },
    state: (out) => { out[0] = state; return error; },
    affinity: (hwnd, out) => { out[0] = affinity; return true; },
  }, SKY.id);
  assert.equal(permitted(), true);
  assert.equal(permitted({ state: 2 }), true);
  for (const change of [{ style: 0 }, { style: 0x80000000 }, { style: 0x90c00000 }, { style: 0x90040000 }, { state: 0 },
    { state: 1 }, { state: 3 }, { state: 4 }, { state: 6 }, { error: -1 }, { affinity: 1 }, { affinity: 17 }]) {
    assert.equal(permitted(change), false, JSON.stringify(change));
  }
});

test('known matches, title cues, wrong games, unsupported modes, private windows and focused fields all fail silently before a print', async (t) => {
  const r = fake(t);
  for (const w of [RANKED, { ...SKY, title: 'Skyrim - Ranked PvP' }, { ...SKY, title: 'Skyrim - log in' }, { ...SKY, title: 'Skyrim (Private)' },
    { ...SKY, title: 'Skyrim Together' }, { ...SKY, title: 'Skyrim Launcher' }, { ...SKY, title: 'Other title' }, { ...SKY, bubble: 8 },
    { ...SKY, minimized: true }, { ...SKY, front: false }, GAME, MIXED, BROWSER, null]) {
    r.state.front = w;
    await r.ask('I’m stuck');
    assert.ok(r.last());
    if (w === RANKED) assert.match(r.last(), /competitive/);
  }
  r.state.front = SKY;
  for (const focus of [null, { password: true }, { password: false }, { type: 50004, password: false }, { error: 'failed' }, {},
    { type: 50032, password: false, name: 'Sign in' }]) {
    r.state.focus = focus;
    await r.ask('Weak spot?');
  }
  r.state.focus = { password: false, type: 50032 };
  r.state.borderless = false;
  await r.ask('Is this sword better?');
  assert.match(r.last(), /borderless/);
  r.state.borderless = true;
  r.state.area = { ...AREA, w: AREA.w - 1 };
  await r.ask('I’m stuck');
  r.state.area = AREA;
  r.agent.spent = r.agent.limit;
  await r.ask('I’m stuck');
  assert.match(r.last(), /spending limit/);
  r.agent.spent = 0;
  r.state.key = false;
  await r.ask('I’m stuck');
  assert.match(r.last(), /OpenAI key/);
  assert.equal(r.shots.length + r.calls.length + r.spoken.length, 0);
});

test('real foreground wins over Share’s virtual window, including when no real window has the keyboard', async (t) => {
  const r = fake(t);
  let actual = RANKED;
  r.input.raw = { frontWindow: () => actual, foreground: () => actual?.id };
  r.input.share = { work: () => SKY.id };
  assert.equal(r.side.competitive(), true);
  assert.equal(r.side.holdScreen(), true);
  await r.ask('I’m stuck');
  assert.match(r.last(), /competitive/);
  actual = BROWSER;
  assert.equal(r.side.competitive(), false);
  assert.equal(r.side.isGame(), false);
  actual = null;
  assert.equal(r.side.isGame(), false);
  await r.ask('I’m stuck');
  actual = SKY;
  assert.equal(r.side.isGame(), true);
  await r.ask('I’m stuck');
  assert.equal(r.calls.length + r.spoken.length + r.shots.length, 0);
});

test('registration is tied to the selected live program, with a fresh solo confirmation for each launch', async (t) => {
  const r = fake(t, { w: GAME });
  const { session } = r.page.enter();
  assert.equal(r.side.isGame(), false);
  const [pick] = r.page.windows({ session });
  const first = { session, token: pick.token, mode: 'solo', name: 'The Long Trail' };
  assert.throws(() => r.page.register(first), /Confirm/);
  assert.throws(() => r.page.register({ ...first, confirmed: true }), /changed/);
  const [stale] = r.page.windows({ session });
  r.state.pid++;
  assert.throws(() => r.page.register({ ...first, token: stale.token, confirmed: true }), /changed/);
  assert.throws(() => r.page.register({ ...first, token: String(GAME.id), confirmed: true }), /changed/);
  r.register();
  assert.equal(r.side.isGame(), true);
  r.replies.push({ ...SCENE, game: GAME.title }, GUIDE);
  await r.ask('I’m stuck');
  assert.equal(r.spoken.length, 1);
  r.state.pid++;
  await r.ask('I’m stuck');
  assert.match(r.last(), /confirm solo/i);
  r.register('competitive');
  assert.equal(r.side.competitive(), true);
  await r.ask('Weak spot?');
  assert.match(r.last(), /competitive/);
  r.state.front = MIXED;
  await r.ask('I’m stuck');
  assert.match(r.last(), /confirm solo/i);
  r.register();
  r.replies.push({ ...SCENE, game: 'Elden Ring' }, GUIDE);
  await r.ask('I’m stuck');
  assert.equal(r.spoken.length, 2);
  r.state.front = RANKED;
  assert.throws(() => r.register('solo'), /competitive/);
  const now = r.page.enter();
  r.state.front = BROWSER;
  assert.deepEqual(r.page.windows(now), []);
  r.win.isFocused = () => false;
  assert.throws(() => r.page.windows(now), /to the front/);
  r.page.leave(now.session);
  assert.throws(() => r.page.view(now), /to the front/);
  assert.equal(r.events.at(-1), false);
  assert.equal(r.shots.length, 2);
});

test('once Bob has seen a match, choosing solo on the page does not bring the help back until the game is started again', async (t) => {
  const r = fake(t, { w: MIXED });
  r.register();
  r.replies.push({ ...SCENE, game: 'Elden Ring', mode: 'competitive' });
  await r.ask('I’m stuck');
  assert.equal(r.side.competitive(), true);
  assert.throws(() => r.register(), /start it again/);
  assert.equal(r.side.competitive(), true, 'the match is still remembered');
  const calls = r.calls.length;
  await r.ask('I’m stuck');
  assert.match(r.last(), /competitive/);
  assert.equal(r.calls.length, calls);
  r.state.pid++;
  r.register();
  assert.equal(r.side.competitive(), false);
  r.replies.push({ ...SCENE, game: 'Elden Ring' }, GUIDE);
  await r.ask('I’m stuck');
  assert.equal(r.spoken.length, 1);
  // What the player themselves chose by mistake can be put right.
  const own = fake(t, { w: GAME });
  own.register('competitive');
  assert.equal(own.side.competitive(), true);
  own.register('solo');
  assert.equal(own.side.competitive(), false);
});

test('more games against others are known by program and title, and games for one player are not taken for them', () => {
  const w = (exe, title) => ({ id: 5, exe, title });
  for (const [exe, title] of [['tf_win64', 'Team Fortress 2'], ['HuntGame', 'Hunt: Showdown 1896'], ['WorldOfTanks', 'WoT Client'], ['aces', 'War Thunder'], ['bf6', 'Battlefield™ 6'], ['RainbowSix_BE', 'Tom Clancy’s Rainbow Six® Siege'],
    ['bfv_trial', 'Battlefield™ V'], ['HeroesOfTheStorm_x64', 'Heroes of the Storm'], ['Hearthstone', 'Hearthstone'], ['PioneerGame', 'ARC Raiders'], ['NarakaBladepoint', 'NARAKA'], ['MTGA', 'MTGA'], ['Among Us', 'Among Us'], ['DayZ_x64', 'DayZ']]) {
    assert.equal(matchGame(w(exe, title)), true, title);
  }
  for (const [exe, title] of [['SkyrimSE', 'Skyrim Special Edition'], ['portal2', 'PORTAL 2'], ['hl2', 'HALF-LIFE 2'], ['Hades', 'Hades'], ['witcher3', 'The Witcher 3'], ['deltarune', 'DELTARUNE'], ['tanks', 'My Tanks'], ['vlc', 'Monsters Among Us.mkv - VLC'],
    ['reader', 'For Honor and Glory.epub'], ['chrome', 'World of Tanks - Google Chrome'], ['WINWORD', 'Hearthstone deck.docx - Word'], ['Stardew Valley', 'Stardew Valley'], ['bf-planner', 'Battlefield Vietnam maps']]) {
    assert.equal(matchGame(w(exe, title)), false, title);
  }
});

test('Minecraft with mods is known like the plain one, alone and with others', () => {
  const w = (title) => ({ id: 5, exe: 'javaw', title });
  for (const title of ['Minecraft 1.21.1', 'Minecraft* 1.20.1', 'Minecraft* 1.20.1 - Singleplayer', 'Minecraft Forge 1.12.2', 'Minecraft NeoForge* 1.21.1']) {
    assert.equal(known(w(title))?.name, 'Minecraft', title);
    assert.equal(canRegister(w(title)), true, title);
    assert.equal(competitive(w(title)), false, title);
  }
  for (const title of ['Minecraft* 1.20.1 - Multiplayer (3rd-party Server)', 'Minecraft* 1.20.1 - Multijoueur (Serveur tiers)', 'Minecraft 1.21 - Mehrspieler (LAN)']) assert.equal(competitive(w(title)), true, title);
  for (const title of ['Minecraft Launcher', 'Minecraft skins 2 - Paint', 'TLauncher 2.9', 'IntelliJ IDEA']) assert.equal(known(w(title)), undefined, title);
});

test('a registered launch stays guarded when the title changes, without carrying over permission to print', async (t) => {
  const menu = { ...GAME, exe: 'myquest.exe', title: 'My Quest - Main Menu' };
  for (const mode of ['competitive', 'solo']) {
    const r = fake(t, { w: menu });
    r.register(mode, 'My Quest');
    r.state.front = { ...menu, title: 'My Quest - Chapter 1' };
    // A small window cannot satisfy the independent monitor-size guard.
    r.state.area = { ...AREA, w: AREA.w - 10 };
    assert.equal(r.side.isGame(), true);
    assert.equal(r.side.competitive(), mode === 'competitive');
    assert.equal(r.side.holdScreen(), true);
    r.state.area = AREA;
    await r.ask('I’m stuck');
    assert.match(r.last(), mode === 'competitive' ? /competitive/ : /recognize/);
    assert.equal(r.shots.length + r.calls.length + r.spoken.length, 0);
    r.state.pid++;
    assert.equal(r.side.isGame(), false, 'a different process reusing the handle does not inherit the launch');
  }
});

test('the returned scene cannot authorize online help, a different title, an uncertain quest or unsafe data', async (t) => {
  for (const change of [{ mode: 'competitive' }, { mode: 'private' }, { mode: 'uncertain' }, { mode: 'solo', confidence: 'low' }, { quest: '' }, { place: 'Unknown' },
    { facts: 'Invader closing in' }, { game: 'Hades' }, { topic: 'https://example.invalid' }, { place: null }, { facts: 'password is secret' }]) {
    const r = fake(t);
    r.replies.push({ ...SCENE, ...change });
    await r.ask('I’m stuck');
    assert.equal(r.shots.length, 1);
    assert.equal(r.calls.length, 1, JSON.stringify(change));
    assert.equal(r.spoken.length, 0);
    assert.deepEqual(r.side.list(), []);
    if (change.mode === 'competitive') {
      assert.equal(r.side.competitive(), true);
      await r.ask('Weak spot?');
      assert.equal(r.shots.length, 1, 'the match is remembered for this window');
    }
  }
});

test('missing search, invalid advice, blank GPU surfaces and broken connections do not lead to retries', async (t) => {
  for (const change of [{ noSearch: true }, { blank: true }, { preamble: 'I’m not sure, but here is an example ' },
    { failure: Object.assign(new Error('private diagnostic'), { code: 'network' }) }]) {
    const r = fake(t);
    Object.assign(r.state, change);
    await r.ask('I’m stuck');
    assert.equal(r.shots.length, 1);
    assert.equal(r.calls.length, change.noSearch ? 2 : change.blank ? 0 : 1);
    assert.ok(r.last());
    assert.doesNotMatch(r.last(), /private diagnostic/);
    assert.equal(r.spoken.length, 0);
    assert.deepEqual(r.side.list(), []);
  }
  for (const invalid of ['First. Second. Third.', 'Visit https://example.invalid', 'Press Ctrl and run this command.', '', 'x'.repeat(221),
    'I’m not sure.', 'I can’t confirm this location.', 'This ranked match needs defense.', GUIDE.hint.toUpperCase().slice(0, -1)]) {
    const r = fake(t);
    r.replies.push(SCENE, { ...GUIDE, nudge: invalid });
    await r.ask('I’m stuck');
    assert.equal(r.calls.length, 2);
    assert.equal(r.spoken.length, 0);
  }
});

test('a stop, mode change, foreground switch or exhausted budget during a request discards stale results', async (t) => {
  const r = fake(t);
  r.state.onPrint = () => { r.state.front = BROWSER; };
  await r.ask('I’m stuck');
  assert.equal(r.calls.length, 0);
  assert.equal(r.spoken.length, 0);
  for (const change of [(x) => { x.state.front = RANKED; }, (x) => { x.state.borderless = false; },
    (x) => { x.agent.spent = x.agent.limit; }, (x) => x.talk.emit('stopped'), (x) => { x.state.pid++; }]) {
    const row = fake(t);
    row.state.during = () => change(row);
    await row.ask('I’m stuck');
    assert.equal(row.calls.length, 1);
    assert.equal(row.spoken.length, 0);
    assert.deepEqual(row.side.list(), []);
  }
  const end = fake(t);
  end.state.during = (body) => { if (body.tools) end.state.front = RANKED; };
  await end.ask('I’m stuck');
  assert.equal(end.calls.length, 2);
  assert.equal(end.spoken.length, 0);
  assert.deepEqual(end.side.list(), []);
  end.state.front = SKY;
  assert.equal(end.side.competitive(), false, 'the newly foreground match did not mute the prior solo game');
});

test('study requests stay with the current lesson when the player returns to a worksheet', async (t) => {
  const r = fake(t);
  r.ctx.parts.sheets = { coach: { sheet: { active: true } } };
  await r.ask('I’m stuck');
  assert.equal(r.shots.length, 1);
  r.state.area = { ...AREA, w: AREA.w - 20 };
  r.state.front = { ...BROWSER, title: 'Practice algebra' };
  assert.equal(r.side.match('I’m stuck'), null);
  assert.equal(r.side.match('hint'), null);
  await r.ask('Game sidekick, I’m stuck');
  r.state.front = null;
  assert.equal(r.side.holdScreen(), true);
  assert.equal(r.side.match('I’m stuck'), null);
  assert.equal(r.side.match('hint'), null);
  r.state.front = { ...GAME, exe: 'NewGame-Win64-Shipping.exe' };
  assert.equal(r.side.holdScreen(), true);
  await r.ask('I’m stuck');
  r.state.front = RANKED;
  await r.ask('hint');
  assert.match(r.last(), /competitive/);
  assert.equal(r.shots.length, 1);
  assert.equal(r.spoken.length, 1);
});

test('late changes to consent, budget and approval during the focus check prevent even the first picture', async (t) => {
  for (const change of [(r) => { r.state.key = false; }, (r) => { r.agent.spent = r.agent.limit; },
    (r) => { r.agent.approval = {}; }, (r) => { r.talk.jobs = { current: {} }; }, (r) => { r.talk.review = { current: () => ({}) }; }]) {
    const r = fake(t);
    r.ctx.uia.focused = async () => { change(r); return r.state.focus; };
    await r.ask('I’m stuck');
    assert.equal(r.shots.length + r.calls.length + r.spoken.length, 0);
    assert.ok(r.last());
  }
});

test('forgetting a game cancels in-flight guidance without recreating notes or playing a late answer', async (t) => {
  const r = fake(t);
  await r.ask('Remember my build is a frost archer');
  r.state.during = (body, { signal }) => {
    if (!body.tools) return;
    r.side.drop('skyrimse');
    assert.ok(signal.aborted);
  };
  await r.ask('I’m stuck');
  assert.equal(r.calls.length, 2);
  assert.equal(r.spoken.length, 0);
  assert.deepEqual(new Journal(r.file).list(), []);
  await r.ask('hint');
  assert.match(r.last(), /no recent clue/);
  assert.equal(r.paid.length, 3, 'the completed search is charged even though the answer is discarded');
});

test('settings and deletion remove stale clues, protect notes and honor voice and memory settings', async (t) => {
  const r = fake(t);
  r.state.voice = 'off';
  await r.ask('I’m stuck');
  assert.equal(r.spoken.length, 0);
  const { session, games: [game] } = r.page.enter();
  assert.throws(() => r.page.save({ session, ...game, build: 'password is secret' }), /private/);
  const saved = r.page.save({ session, ...game, build: 'Mage', progress: 'Cross the\nbridge' });
  assert.equal(saved.games[0].build, 'Mage');
  assert.equal(saved.games[0].progress, 'Cross the bridge');
  assert.throws(() => r.page.save({ session, ...game, build: 'Archer' }), /changed/);
  r.page.pause({ session, paused: true });
  await r.ask('I’m stuck');
  assert.match(r.last(), /paused/);
  assert.equal(new Journal(r.file).paused, true);
  r.page.pause({ session, paused: false });
  await r.ask('hint');
  assert.match(r.last(), /no recent clue/);
  r.page.forget({ session, id: game.id });
  assert.deepEqual(r.side.list(), []);
  assert.doesNotMatch(fs.readFileSync(r.file, 'utf8'), /Mage|bridge|Skyrim/);
  r.state.memory = false;
  r.state.changed();
  await r.ask('I’m stuck');
  assert.deepEqual(r.side.list(), []);
  await r.ask('remind me what I was doing');
  assert.match(r.last(), /Memory is off/);
});

test('the card never takes focus, shares commands, or shows after the target has gone', async () => {
  const sent = [], made = [];
  class Window extends EventEmitter {
    constructor(opts) {
      super();
      this.opts = opts;
      this.webContents = Object.assign(new EventEmitter(), { setWindowOpenHandler() {}, setZoomFactor() {}, send: (...args) => sent.push(args) });
      made.push(this);
    }
    isDestroyed() { return this.closed; }
    destroy() { this.closed = true; this.emit('closed'); }
    setIgnoreMouseEvents(x) { this.ignores = x; }
    setAlwaysOnTop(on, level) { this.above = [on, level]; }
    setContentProtection(x) { this.protected = x; }
    loadURL(url) { this.url = url; return Promise.resolve(); }
    showInactive() { this.visible = true; }
  }
  const c = new Card({ ROOT: __dirname, electron: { BrowserWindow: Window }, toDip: (p) => p,
    screen: { getDisplayNearestPoint: () => ({ bounds: { x: -1600, y: 0, width: 1600, height: 1000 } }) } });
  const line = { level: 'nudge', text: GUIDE.nudge };
  c.show(AREA, line, () => false, () => {}, assert.fail);
  await new Promise(setImmediate);
  assert.equal(made[0].closed, true);
  assert.equal(made[0].visible, undefined);
  c.show(AREA, line, () => true, () => {}, assert.fail);
  await new Promise(setImmediate);
  const w = made[1];
  assert.equal(w.url, 'bob://app/sidekick.html');
  assert.equal(w.opts.alwaysOnTop, true);
  assert.deepEqual(w.above, [true, 'screen-saver'], 'a borderless game on top does not cover it');
  assert.equal(w.opts.focusable, false);
  assert.equal(w.opts.webPreferences.sandbox, true);
  assert.equal(w.opts.webPreferences.nodeIntegration, false);
  assert.ok(w.protected && w.ignores && w.visible && w.opts.x < 0);
  assert.deepEqual(sent, [['sidekick:line', line]]);
  c.hide();
  assert.equal(w.closed, true);
});

test('the real Session isolates typed and spoken sidekick turns, including revisions and approvals', async (t) => {
  const session = rig(t), r = fake(t, { session });
  const { talk, screen, agent, requests, asides, log } = session;
  let warmed = 0;
  screen.ensure = async () => { warmed++; };
  await talk.start({ voice: false });
  talk.speechStart();
  talk.onPartial('I’m stuck');
  talk.speechEnd(true);
  assert.equal(r.shots.length, 0);
  const turn = {};
  await talk.onFinal('I’m stuck', turn);
  assert.equal(turn.sidekick, true);
  assert.equal(r.shots.length, 1);
  assert.equal(warmed, 0);
  talk.onRevised('open a browser instead', turn);
  await talk.submit('Weak spot?', { direct: 'typed' });
  assert.equal(r.shots.length, 2);
  r.state.front = RANKED;
  await talk.submit('I’m stuck', { direct: 'typed' });
  assert.match(r.last(), /competitive/);
  agent.approval = { question: 'Delete?' };
  await talk.submit('I’m stuck', { direct: 'typed' });
  assert.equal(agent.approval.question, 'Delete?');
  agent.approval = null;
  assert.equal(r.shots.length, 2);
  assert.equal(requests.length + asides.length + log.length, 0);
});
