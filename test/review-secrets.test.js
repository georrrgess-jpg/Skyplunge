'use strict';
// Every way in 9.0 by which a key, a password or a card number could leave this PC or be kept: what goes to the model with a
// thing that he makes, what one job hands to the next, tables, prompts for other AIs, taught jobs and catalogues of papers.
// The secrets are made up and put together here, so that no search for keys in this repository finds one.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { look, bare } = require('../src/main/aides/private');
const { make } = require('../src/main/craft/maker');
const critic = require('../src/main/critic');
const { everyone } = require('./all-parts');

const many = (s, n) => s.repeat(n), CARD = ['4111', '1111', '1111', '1111'].join(' '), IBAN = ['DE89', '3704', '0044', '0532', '0130', '00'].join(' ');
const KEYS = { openai: `sk-proj-${many('a1B2c3D4', 4)}`, github: `ghs_${many('a1B2', 9)}`, amazon: `ASIA${many('A1B2', 4)}`, npm: `npm_${many('a1B2c3D4e', 4)}`, mail: `SG.${many('a1B2', 5)}.${many('c3D4', 10)}`, slack: `xoxe-${many('1a2B', 6)}` };
const WORD = ['hunter22', 'Blue'].join('-');
const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-secrets-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const clean = (text, what) => { for (const s of [CARD, IBAN, WORD, ...Object.values(KEYS)]) assert.ok(!text.includes(s), `${what}: ${s.slice(0, 5)}…`); };
const ALL = `Password: ${WORD}\nCard ${CARD}\nAccount ${IBAN}\n${Object.values(KEYS).join('\n')}`;

test('every kind of key is taken out of a prompt for another AI', () => {
  for (const [kind, key] of Object.entries(KEYS)) assert.ok(!look(`use ${key} for it`).text.includes(key), kind);
});

test('what is no secret stays as it is', () => {
  for (const s of ['Saved as C:\\Users\\me\\Pictures\\IMG 1735603260000.jpg', 'mean 0.4111111111111111, sd 5.500000000000004', '512 340 220 118 604 733 210', 'part AB12 3456 7890 1234', 'The password was too short, so nobody got in.', 'pin 13 is the LED', 'on 2026-12-31 12:13:14']) assert.equal(bare(s), s);
  assert.equal(bare(`the wifi password is ${WORD}`, `a poster with the wifi password ${WORD}`), `the wifi password is ${WORD}`, 'what they want on it themselves');
  assert.ok(!bare(`the password is ${WORD}\n${KEYS.openai}`, `with ${WORD}`).includes(KEYS.openai), 'and nothing else along with it');
});

test('what a tool has found in their files, what came out of it and what went wrong reach neither the maker nor the judge with a secret in it', async (t) => {
  const asked = [], dir = folder(t);
  let n = 0;
  const tool = {
    key: 'x', name: 'x', makes: 'x', brief: 'Write it.', critic: 'text', words: true,
    async make({ dir: to }) {
      if (!n++) throw Object.assign(new Error(`Traceback\n${ALL}`), { mend: true });
      const file = path.join(to, 'a.txt');
      fs.writeFileSync(file, 'x');
      return { files: [{ path: file }], pictures: [], words: `The table:\n${ALL}`, notes: [`Seen: ${ALL}`] };
    },
  };
  const think = async (input) => (asked.push(JSON.stringify(input)), asked.length < 3 ? `title: A\n\`\`\`\nline ${asked.length}\n\`\`\`` : 'score: 9\nwrong: nothing\ndone It is there.');
  await make({ tool, craft: {}, critic, request: 'sum it up', ready: { given: `Their notes: the cell makes ATP.\n${ALL}` }, dir, rounds: 1, plan: { own: true, rounds: 1, enough: 8 }, think, examine: async (input) => (asked.push(JSON.stringify(input)), '') });
  const sent = asked.join('\n');
  for (const s of ['the cell makes ATP', 'Traceback', 'The table:', 'Seen:']) assert.ok(sent.includes(s), `${s} itself went`);
  clean(sent, 'sent');
});

test('what stands in a thing that he made goes on to the next job without the secrets', () => {
  const { given } = require('../src/main/crew/given');
  const text = given([{ title: 'Notebook', text: 'look at my table', line: 'It is ready.', result: 'It is ready.', data: { files: [], words: `Average 4.2\n${ALL}` } }], { fits: () => true }).join('\n');
  assert.match(text, /Average 4\.2/);
  clean(text, 'given');
});

test('a table is described without passwords, cards and keys, whatever the columns are called', (t) => {
  const { preview } = require('../src/main/craft/notebook/data'), file = path.join(folder(t), 'users.csv');
  fs.writeFileSync(file, ['city,user_password,cardNumber,note,more', ...[1, 2, 3].map((i) => `Bonn,${WORD}${i},${4000 + i},${CARD},${KEYS.openai}`)].join('\n'));
  const { given } = preview(file);
  assert.match(given, /Bonn/);
  for (const s of [WORD, '4001', CARD.slice(0, 14), KEYS.openai.slice(0, 16)]) assert.ok(!given.includes(s), s.slice(0, 5));
});

test('a taught job keeps no key or card number, also from a box that does not say what it is for', async () => {
  const { Recorder } = require('../src/main/teach/recorder'), box = { type: 50004, name: 'Number', value: '' }, clip = { text: '' };
  const r = new Recorder({ readClip: async () => clip.text }), acts = [];
  r.add = (a) => acts.push(a);
  for (const s of [CARD, KEYS.openai]) {
    r.run = { field: box, secret: false, keys: s, edited: false, all: false, before: '' };
    await r.endRun();
    clip.text = s;
    for (const name of ['c', 'v']) await r.happened({ kind: 'key', name, mods: ['ctrl'], look: Promise.resolve(box) });
  }
  assert.equal(acts.length, 6);
  clean(JSON.stringify(acts), 'kept');
  assert.ok(acts.filter((a) => a.k !== 'copy').every((a) => a.secret), 'they type it themselves');
  r.run = { field: box, secret: false, keys: 'Bonn', edited: false, all: false, before: '' };
  await r.endRun();
  assert.equal(acts.at(-1).text, 'Bonn');
});

test('copied references go to the catalogues, and a key or a password that was copied does not', async (t) => {
  const b = await everyone(t, { without: ['scholar'] }), asked = [];
  let secret = false, copied = `LeCun, Y. (2015). Deep learning. Nature, 521, 436-444.\nthe key for it is ${KEYS.openai}`;
  Object.assign(b.ctx, { clip: { ...b.ctx.clip, isSecret: async () => secret }, clipboard: { readText: async () => copied, writeText: async () => {} }, scholar: { lookup: { verify: async (r) => (asked.push(r), { status: 'found', say: 'It is real.', work: null }) } } });
  const part = require('../src/main/parts/scholar')(b.ctx);
  await part.run({ do: 'verify', refs: [], copied: true });
  assert.equal(asked.length, 1);
  clean(asked.join(), 'asked');
  secret = true;
  copied = 'something that a password manager has put there';
  await part.run({ do: 'verify', refs: [], copied: true });
  assert.equal(asked.length, 1);
});

test('a card number in a text that he judges, or that he makes cards from, does not reach the judge', async (t) => {
  const { words } = require('../src/main/craft/study/given'), { bob, until } = require('./crew-rig'), { say, DULL } = require('./critic-cases');
  const file = path.join(folder(t), 'notes.txt');
  fs.writeFileSync(file, `The cell makes ATP in its mitochondria, and it needs oxygen for that.\n\n${ALL}\n`);
  assert.match((await words(file)).text, /mitochondria/);
  clean((await words(file)).text, 'notes');
  const b = await bob(t), asked = [], { create } = b.agent.socket;
  let done = false;
  b.agent.socket.create = (body, how) => (asked.push(JSON.stringify(body)), create(body, how));
  b.talk.on('caption', (c) => { if (c.card?.type === 'critic') done = true; });
  b.ctx.critic = { window: async () => ({ title: 'Letter', kind: 'text', words: `${DULL}\n\n${ALL}`, pictures: [], files: [], file: '' }) };
  b.ctx.electron = { safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (x) => x.toString() } };
  b.ctx.parts.critic = require('../src/main/parts/critic')(b.ctx);
  t.after(() => { critic.shrink = null; });
  b.answers.push({ re: /outside examiner/, replies: [say('text', [6, 5, 3, 4, 4], ['the first sentence: a stock phrase > begin with one person'])] });
  await b.talk.submit('be a strict critic of my essay');
  await until(() => done);
  assert.ok(asked.length);
  clean(asked.join('\n'), 'judged');
});

test('the log on the disk holds no secret that an error has quoted', (t) => {
  const source = fs.readFileSync(path.join(__dirname, '../src/main/main.js'), 'utf8'), body = /^function note\(what\) \{[^]*?^\}/m.exec(source)[0], dir = folder(t);
  const near = (name) => require(path.join(__dirname, '../src/main', name));
  new Function('path', 'fs', 'app', 'LOG_BYTES', 'console', 'require', `${body}\nreturn note;`)(path, fs, { getPath: () => dir }, 1e6, { error() {} }, near)(`SyntaxError: this is not valid JSON\n${ALL}`);
  const log = fs.readFileSync(path.join(dir, 'bob.log'), 'utf8');
  assert.match(log, /not valid JSON/);
  clean(log, 'log');
});
