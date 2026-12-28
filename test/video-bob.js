'use strict';
// Bob with the real part for videos, his agent and his skills, in front of a pretend program: for the tests of "do what
// this video does" and for its bench. The video is written down and the model is scripted.
require('./own-home');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { studio } = require('./video-desk');
const { Tape } = require('./video-tape');
const { Skills } = require('../src/main/teach/store');
const { SkillTalk } = require('../src/main/teach/talk');
const { sleep } = require('./rig');

const WORLD = {
  title: 'harbor.png - Pixelroom',
  bar: [{ name: '&File', key: 'Alt+F', sub: [{ name: 'Export As...' }, { name: 'Close' }] }, { name: '&Image', key: 'Alt+I', sub: [{ name: 'Crop to Content...' }, { name: 'Invert' }] }, { name: '&Colors', key: 'Alt+C', sub: [{ name: 'Color Temperature...' }] }],
  windows: {
    crop: { on: 'Image > Crop to Content', head: 'Crop', fields: { Width: '640' }, buttons: { Apply: 'ok', Cancel: 'ok' } },
    warm: { on: 'Colors > Color Temperature', head: 'Color Temperature', fields: { Warmth: '0' }, buttons: { OK: 'ok', Cancel: 'ok' } },
  },
};
const SAID = [
  [1, 'hi there in this video I show you how to make a photo warmer and smaller'],
  [12, 'open the image menu and choose crop to selection'],
  [18, 'set the width to 1200 and press apply'],
  [30, 'now go to colors, color temperature'],
  [36, 'I set the warmth to 35 because I like it warm'],
  [44, 'and press OK'],
  [50, 'that is it, thank you'],
];
const STEPS = { title: 'Crop and warm a photo', program: 'Pixelroom', version: '2.8', web: false, file: 'photo', steps: [
  { at: 12, does: 'menu', path: ['Image', 'Crop to Selection'], label: 'Crop to Selection', words: 'Open the crop window', meaning: 'cuts the photo', changes: 'the crop window opens', see: ['Width'], still: 1 },
  { at: 18, does: 'set', label: 'Width', value: '1200', words: 'Make it 1200 wide', see: [] },
  { at: 20, does: 'press', label: 'Apply', words: 'Apply the crop', see: [] },
  { at: 30, does: 'menu', path: ['Colors', 'Color Temperature'], label: 'Color Temperature', words: 'Open the color temperature', see: ['Warmth'] },
  { at: 36, does: 'set', label: 'Warmth', value: '35', words: 'Make it warmer', taste: true, why: 'it depends on the light in your photo' },
  { at: 44, does: 'press', label: 'OK', words: 'Close the window', see: [] },
] };

/** @param program what the title of the window ends with, and its exe  @param file a file of theirs, open in it */
async function bob(t, { model = () => null, film = {}, world = WORLD, key = true, program = 'Pixelroom', exe = 'pixelroom', name = 'harbor.png' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-video-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, name);
  fs.writeFileSync(file, 'the photo');
  const s = await studio(t, structuredClone(world)), { r } = s, { talk, agent, input } = r, asked = [], opened = [], pages = new Map(), heard = [], cards = [];
  r.agent.socket.once = async (body) => {
    asked.push(body);
    const text = body.input[0].content.map((c) => c.text || '').join('\n');
    const data = model({ instructions: body.instructions, text, images: body.input[0].content.filter((c) => c.type === 'input_image').length }) ?? (/list of steps/.test(body.instructions) ? STEPS : /nothing goes by that name/.test(body.instructions) ? { pick: Number(/(\d+) Image > Crop to Content/.exec(text)?.[1] || 0), sure: true } : { found: false });
    return { usage: { input_tokens: 100, output_tokens: 20 }, output: [{ type: 'message', content: [{ text: JSON.stringify(data) }] }] };
  };
  const { settings } = r.agent, { get } = settings;
  settings.get = (k) => (k === 'videoJump' || k === 'videoStills' ? true : get(k));
  settings.key = () => (key ? 'k' : '');
  r.files.found = [];
  r.files.find = async (name) => fs.readdirSync(dir).filter((f) => f.toLowerCase().includes(name.toLowerCase())).map((f) => ({ file: path.join(dir, f), score: f.toLowerCase() === name.toLowerCase() ? 9 : 5 }));
  const show = (f) => { opened.push(path.basename(f)); s.shut(); // another file, and no window of the last one
    input.title = `${path.basename(f)} - ${program}`; input.windows[0].title = input.title; };
  r.files.open = async (f) => show(f);
  input.programOf = () => ({ pid: 1, path: '' });
  input.windows[0].title = world.title;
  input.windows[0].exe = exe;
  const store = new Skills(path.join(dir, 'skills.json')), teacher = Object.assign(new (require('node:events'))(), { watching: false, draft: null });
  const skillTalk = new SkillTalk({ store, teacher, talk, agent });
  talk.use(skillTalk);
  talk.on('caption', (c) => c.kind !== 'clear' && c.kind !== 'stream' && heard.push(c));
  const ctx = { talk, agent, input, settings, apps: r.apps, files: r.files, uia: r.uia, parts: { skills: { store, talk: skillTalk } }, onSettings() {}, onQuit() {}, listen() {}, send: (_w, channel, d) => channel === 'video:show' && cards.push(d), screen: { getCursorScreenPoint: () => ({ x: 0, y: 0 }) }, eyes: { current: () => ({ workArea: { x: 0, y: 0, width: 1600, height: 900 } }) }, FLOATING: {},
    makeWindow: () => ({ isDestroyed: () => false, setAlwaysOnTop() {}, setContentProtection() {}, setIgnoreMouseEvents() {}, setBounds() {}, showInactive() {}, hide() {} }),
    home: { page: (n, h) => pages.set(n, h), tell() {}, open: (n) => opened.push(`page ${n}`), window: () => null } };
  const part = require('../src/main/parts/video')(ctx);
  await sleep(5);
  const tape = new Tape({ title: 'Warm photos in Pixelroom', length: 55, rows: SAID.map(([at, x]) => [at, at + 6, x]), ...film });
  const { session, lesson } = part.inside.core();
  session.front = async () => tape;
  session.visit = async () => tape;
  lesson.visit = async () => tape;
  lesson.patience = 400;
  const say = async (text, until = null) => { const from = heard.length; until ||= () => heard.slice(from).some((c) => c.kind !== 'say'); r.say(text); await sleep(20); for (let i = 0; i < 2400 && !until(); i++) await sleep(5); if (!until()) throw new Error(`“${text}” came to nothing: ${JSON.stringify(heard.slice(from).map((c) => c.text))}`); await sleep(20); };
  const page = (name, data) => pages.get('video')[name](data);
  return { ...s, dir, file, asked, opened, heard, page, part, session, lesson, tape, store, say, talk, agent, last: () => heard.at(-1)?.text || '' };
}

module.exports = { bob, WORLD, SAID, STEPS };
