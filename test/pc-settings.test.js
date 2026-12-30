'use strict';
// The switches, pages and small knobs of Windows at a word: what is understood, that a switch is pressed on its page and looked
// at again before he says it is on, and what happens where it is not found. Settings itself is a pretend one.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { understand } = require('../src/main/pc/phrases');
const { PcSkill } = require('../src/main/pc/skill');
const { Settings } = require('../src/main/pc/settings');
const pretend = require('./pretend-pc');

/** @param flips the switches that the page has, by name  @param refuses when a press changes nothing */
function pc({ flips = {}, refuses = false, yes = true, front = 'winword', open = false } = {}) {
  const p = pretend(), log = [], asked = [], undo = [], notes = [], has = new Map(Object.entries(flips));
  let windows = [{ id: 1, exe: front, front: true, title: 'x' }, ...(open ? [{ id: 40, exe: 'systemsettings', front: false, title: 'Settings' }] : [])];
  const input = { listWindows: () => windows, closeWindow: (id) => (log.push(`close ${id}`), (windows = windows.filter((w) => w.id !== id))) };
  const uia = {
    find: async (id, names) => { const n = id === 40 && names.find((x) => has.has(x)); return n ? { name: n, on: has.get(n), x: 1, y: 1 } : null; },
    pressIn: async (_, it) => (log.push(`press ${it.name}`), refuses || has.set(it.name, !has.get(it.name)), { quiet: true, sure: true }),
    sees: async (_, [n]) => n === 'up to date' && has.has('fine'),
  };
  const env = {
    exeOf: () => '', windows: () => windows, press: async (keys) => (log.push(keys.join('+')), (p.state.caps = !p.state.caps), true), tell() {},
    open: async (name, cmd) => (log.push(cmd.at(-1)), (windows = [{ id: 40, exe: 'systemsettings', front: true, title: 'Settings' }, ...windows.filter((w) => w.id !== 40).map((w) => ({ ...w, front: false }))]), true),
  };
  const agent = { askApproval: async (q) => (asked.push(q), { yes }), note: (s) => notes.push(s) };
  const skill = new PcSkill({ talk: {}, agent, pc: {}, mixer: p.mixer, hardware: p.hardware, env, settings: new Settings({ open: env.open, input, uia, wait: 60 }), undo: (s) => undo.push(s) });
  const say = async (t) => { const r = skill.read(t); return r ? skill.run(r, t) : undefined; };
  return { ...p, say, skill, log, asked, undo, notes, has, windows: () => windows };
}

test('everyday words for the settings of Windows', () => {
  for (const [s, act, more] of [
    ['turn on do not disturb', 'flip', { key: 'quiet', on: true }], ['do not disturb off', 'flip', { key: 'quiet', on: false }], ['turn off notifications', 'flip', { key: 'notify', on: false }], ['turn battery saver on', 'flip', { key: 'saver', on: true }], ['turn on airplane mode', 'flip', { key: 'airplane' }],
    ['turn on the hotspot', 'flip', { key: 'hotspot' }], ['disable sticky keys', 'flip', { key: 'sticky', on: false }], ['rotate my screen', 'settings', { page: 'display' }], ['change the screen resolution', 'settings', { page: 'display' }], ['change my wallpaper', 'settings', { page: 'personalization-background' }],
    ['which programs start with windows', 'settings', { page: 'startupapps' }], ['stop programs from opening when I start my computer', 'settings', { page: 'startupapps' }], ["don't open spotify at startup", 'settings', { page: 'startupapps' }], ['stop teams from starting with windows', 'settings', { page: 'startupapps' }], ['change my windows password', 'settings', { page: 'signinoptions' }], ['change my time zone', 'settings', { page: 'dateandtime' }],
    ['add a printer', 'settings', { page: 'printers' }], ['pair a new device', 'settings', { page: 'bluetooth' }], ['show me the wifi password', 'settings', { page: 'network-wifi' }], ['delete temporary files', 'settings', { page: 'storagesense' }], ['make the mouse pointer bigger', 'settings', { page: 'easeofaccess-mousepointer' }],
    ['check for updates', 'updates'], ['is my computer up to date', 'updates', { asked: true }], ['check my pc for viruses', 'virus'], ['connect to the vpn', 'vpn', { on: true }], ['set chrome as my default browser', 'standard', { browser: 'Google Chrome' }],
    ['show hidden files', 'shown', { what: 'hidden', on: true }], ['hide file extensions', 'shown', { what: 'endings', on: false }], ['make my mouse faster', 'mouse', { faster: true }], ['my mouse is too fast', 'mouse', { faster: false }], ['the mouse is too slow', 'mouse', { faster: true }],
    ['turn off caps lock', 'caps', { on: false }], ['why am I typing in all caps', 'caps', { on: false }], ['turn off the lights on my keyboard', 'keyLights'], ['restart my wifi', 'again', { kind: 'WiFi' }], ['why is my internet so slow', 'slowNet'], ['run a speed test', 'speedTest'],
    ['is my printer working', 'printerIs'], ['cancel printing', 'unprint'], ['show me the on screen keyboard', 'page'], ['take a screenshot of just a part of the screen', 'region'],
  ]) {
    const got = understand(s, Date.now(), {});
    assert.equal(got?.act, act, `${s}: ${JSON.stringify(got)}`);
    for (const [k, v] of Object.entries(more || {})) assert.equal(got[k], v, `${s}: ${k}`);
  }
});

test('what is about something else stays with the others', () => {
  for (const s of [
    "don't open spotify", 'stop spotify', "don't start without me", 'open spotify at startup', 'how do I turn on do not disturb', 'turn off the notifications of WhatsApp', 'remind me to turn on airplane mode', 'what is airplane mode', 'when I open Spotify turn on do not disturb', 'change the background of this slide', 'change my password', 'change my netflix password', 'what is the password',
    'make the text bigger', 'make this text bigger', 'check for updates in Spotify', 'update my resume', 'update the table', 'check the document for mistakes', 'check this for errors', 'print this', 'stop', 'cancel the meeting', 'show me the files', 'show hidden meaning', 'find my printer invoice',
    'make my text faster to read', 'the mouse ate the cheese', 'turn off the lights', 'turn off the kitchen lights', 'rotate this picture', 'rotate the pdf', 'turn the page', 'connect my headphones', 'open the settings of Word', 'scan this document', 'add a device to the list', 'change the language of this text', 'test my knowledge',
  ]) assert.equal(understand(s, Date.now(), {}), null, `${s}: ${JSON.stringify(understand(s, Date.now(), {}))}`);
  // A page or a program may have settings of that name itself.
  for (const [s, front, browser] of [['turn off notifications', 'chrome', true], ['check for updates', 'chrome', true], ['change the wallpaper', 'whatsapp', false], ['change the background', 'powerpnt', false], ['open the display settings', 'obs64', false], ['turn on the animations', 'powerpnt', false]]) assert.equal(understand(s, Date.now(), { front, browser }), null, `${s} in ${front}`);
  assert.equal(understand('change the wallpaper of my pc', Date.now(), { front: 'whatsapp' })?.what, 'wallpaper');
});

test('a switch is pressed on its page, looked at again, and the page closes behind him', async () => {
  const b = pc({ flips: { 'Do not disturb': false } });
  assert.match((await b.say('turn on do not disturb')).answer, /Do not disturb is on/);
  assert.deepEqual(b.log, ['ms-settings:notifications', 'press Do not disturb', 'close 40']);
  assert.equal(b.has.get('Do not disturb'), true);
  assert.match((await b.say('turn on do not disturb')).answer, /on already/);
  assert.equal(b.log.filter((x) => /press/.test(x)).length, 1, 'nothing is pressed when it is so already');
  // and back
  assert.equal(await b.skill.back(b.undo[0]), '');
  assert.equal(b.has.get('Do not disturb'), false);
  // Settings that were open before stay open.
  const open = pc({ flips: { 'Sticky keys': true }, open: true });
  assert.match((await open.say('turn off sticky keys')).answer, /Sticky keys are off/);
  assert.ok(open.windows().some((w) => w.id === 40));
});

test('he never says it is on when it is not: then the model takes over on the open page', async () => {
  for (const b of [pc({ flips: { 'Do not disturb': false }, refuses: true }), pc({ flips: { 'Nicht stören': false } })]) {
    b.skill.settings.item = ((was) => (id, names, fits, ms) => was.call(b.skill.settings, id, names, fits, Math.min(ms ?? 60, 60)))(b.skill.settings.item);
    assert.equal(await b.say('turn on do not disturb'), null);
    assert.match(b.notes[0], /“Do not disturb” is open and in front already: turn it on there/);
    assert.equal(b.undo.length, 0);
  }
});

test('airplane mode is asked first, as he cannot hear them after it', async () => {
  const no = pc({ flips: { 'Airplane mode': false }, yes: false });
  assert.match((await no.say('turn on airplane mode')).answer, /leave it off/);
  assert.deepEqual([no.asked.length, no.log], [1, []]);
  const off = pc({ flips: { 'Airplane mode': true }, yes: false });
  assert.match((await off.say('turn off airplane mode')).answer, /is off/);
  assert.equal(off.asked.length, 0);
});

test('small knobs: done, said and taken back', async () => {
  const b = pc();
  assert.match((await b.say('show file extensions')).answer, /endings of file names are shown now/);
  assert.equal(await b.skill.back(b.undo[0]), '');
  assert.equal(b.state.shown.endings, false);
  assert.match((await b.say('make my mouse faster')).answer, /faster now, 13 of 20/);
  assert.equal(await b.skill.back(b.undo[1]), '');
  assert.equal(b.state.mouse, 10);
  b.state.mouse = 20;
  assert.match((await b.say('make my mouse faster')).answer, /fastest already/);
  assert.match((await b.say('turn off caps lock')).answer, /Caps Lock is off/);
  assert.deepEqual(b.log, ['capslock']);
  assert.match((await b.say('turn off caps lock')).answer, /off already/);
  assert.equal(b.log.length, 1);
  assert.match((await b.say('restart my wifi')).answer, /off for a moment and is on again/);
  b.state.planned = true;
  assert.match((await b.say('cancel the shutdown')).answer, /Canceled/);
  assert.match((await b.say('cancel the shutdown')).answer, /no shutdown planned/);
});

test('the printer: what is wrong with it, and what waits', async () => {
  const b = pc();
  assert.match((await b.say('is my printer working')).answer, /TS5300 is ready.*Nothing is waiting/);
  Object.assign(b.state.printer, { offline: true, jobs: ['Letter.docx'] });
  assert.match((await b.say('why won’t my printer print'.replace('’', "'"))).answer, /offline.*“Letter.docx” is waiting/);
  b.state.printer.jobs = ['a', 'b'];
  assert.match((await b.say('cancel printing')).answer, /Canceled/);
  assert.match(b.asked[0], /Cancel all 2 documents/);
  assert.match((await b.say('cancel printing')).answer, /Nothing is waiting/);
  const { printer } = require('../src/main/pc/knobs');
  assert.deepEqual(await printer(async () => '{"name":"HP","offline":false,"state":7,"error":0,"jobs":"one.pdf"}'), { name: 'HP', offline: true, error: 0, jobs: ['one.pdf'] });
  assert.deepEqual([await printer(async () => 'none'), await printer(async () => 'rubbish')], ['none', null]);
});

test('whether hidden files are shown: read, never set, and not to be read at all', async () => {
  const { shown } = require('../src/main/pc/knobs'), pc = (values) => async (_file, [act, , , name, , , , to]) => {
    if (!values) return null;
    if (act === 'add') return (values[name] = Number(to)), '';
    return name === undefined ? 'HKEY_CURRENT_USER' : name in values ? `    ${name}    REG_DWORD    0x${values[name].toString(16)}` : null;
  };
  const refresh = async () => '';
  assert.deepEqual([await shown('hidden', undefined, { ask: pc({ Hidden: 1 }) }), await shown('endings', undefined, { ask: pc({ HideFileExt: 1 }) })], [true, false]);
  assert.deepEqual([await shown('hidden', undefined, { ask: pc({}) }), await shown('endings', undefined, { ask: pc({}) })], [false, false], 'as Windows comes');
  assert.deepEqual([await shown('hidden', undefined, { ask: pc(null) }), await shown('endings', undefined, { ask: pc(null) }), await shown('hidden', true, { ask: pc(null), refresh })], [null, null, null]);
  assert.equal(await shown('endings', true, { ask: pc({ HideFileExt: 1 }), refresh }), true);
});

test('the jobs of a printer with brackets in its name are found by its name, not by a pattern', async () => {
  const { printer } = require('../src/main/pc/knobs');
  let asked = '';
  await printer(async (script) => ((asked = script), 'none'));
  assert.doesNotMatch(asked, /-like/);
  assert.match(asked, /StartsWith\(\$p\.Name \+ ', '/);
});

test('every drive is looked at, up to Z, and one on a computer that is off keeps nobody waiting', async () => {
  const { drives, GB } = require('../src/main/pc/hardware'), looked = [];
  const statfs = async (root) => { looked.push(root); if (/^[PQ]/.test(root)) return new Promise(() => {}); return { bavail: 10, blocks: root[0] === 'F' ? 0 : 100, bsize: GB }; };
  const there = () => [{ d: 'C' }, { d: 'F' }, { d: 'M' }, { d: 'P', afar: true }, { d: 'Q', afar: true }, { d: 'Z' }];
  const began = Date.now(), all = await drives('', { there, statfs, patience: 120 });
  assert.deepEqual(all.map((x) => x.drive), ['C', 'M', 'Z']);
  assert.ok(Date.now() - began < 1000);
  assert.ok(!looked.includes('Q:\\'), 'no second one that may not answer either');
  assert.deepEqual((await drives('M', { there, statfs })).map((x) => x.drive), ['M']);
});

test('how busy programs are, on this PC', { skip: process.platform !== 'win32' }, async () => {
  const { heavy, drives } = require('../src/main/pc/hardware'), end = Date.now() + 4000, spin = () => { const till = Date.now() + 60; while (Date.now() < till); if (Date.now() < end) setImmediate(spin); };
  spin();
  const all = await heavy();
  assert.ok(all.length > 5 && all.every((p) => p.cpu >= 0 && p.cpu <= 100 && p.bytes > 0), JSON.stringify(all.slice(0, 5)));
  assert.ok((await drives()).some((d) => d.drive === (process.env.SystemDrive || 'C:')[0]));
});
