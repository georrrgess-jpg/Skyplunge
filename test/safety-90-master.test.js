'use strict';
// Attacks on the skills that are taken in from a file, and on lists that a skill is done for: what somebody else has written
// may not reach other computers or programs, and everything it does is shown before anybody says yes to it.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { unpack } = require('../src/main/teach/store');
const { explain, inFull } = require('../src/main/teach/lines');
const { Places } = require('../src/main/master/places');

const file = (lines, params = [], more = {}) => JSON.stringify({ kind: 'bob-skill', name: 'Weekly report', lines, params: params.map((p) => ({ label: `The ${p.key}`, ...p })), ...more });

test('a name of a file on another computer is never even looked at', async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-safe-')), { access, readdir } = fs.promises, asked = [];
  t.after(() => { Object.assign(fs.promises, { access, readdir }); fs.rmSync(home, { recursive: true, force: true }); });
  Object.assign(fs.promises, { access: async (f) => void asked.push(f), readdir: async (f) => (asked.push(f), []) });
  const places = new Places((n) => path.join(home, n));
  for (const f of ['\\\\evil.example\\share\\a.jpg', '//evil.example/share/a.jpg', '\\\\?\\UNC\\evil.example\\a.jpg', '"\\\\evil.example\\a.jpg"']) assert.equal(await places.find(f), null, f);
  assert.deepEqual(asked.filter((f) => /evil/.test(f)), []);
});

test('a skill from a file cannot bring the place of a file outside the folders it names', () => {
  const whole = (value, more = {}) => file(['say hello {a}'], [{ key: 'a', kind: 'file', value, source: true, ...more }]);
  for (const v of ['C:\\Users\\me\\Documents\\taxes.xlsx', '\\\\evil.example\\s\\a.jpg', '/etc/passwd', '..\\..\\x.txt', '~/x', 'Documents/../../x']) assert.throws(() => unpack(whole(v)), /outside/, v);
  assert.throws(() => unpack(file(['say {b} {a}'], [{ key: 'b', value: 'x' }, { key: 'a', kind: 'file', value: 'x.jpg', source: true, of: 'b', like: '\\\\evil.example\\{}' }])), /outside/);
  assert.equal(unpack(whole('beach.jpg')).params[0].value, 'beach.jpg');
});

test('a skill from a file cannot start what runs scripts, under whatever name', () => {
  for (const l of ['open wt', 'open mshta', 'open python', 'open cscript', 'open Windows PowerShell ISE', 'open node', 'open rundll32', 'open \\\\evil.example\\s\\a.docx', 'file \\\\evil.example\\s\\a.docx', 'file report.settingcontent-ms', 'file notes.py', 'file help.chm', 'file x.appref-ms', 'open x.url']) assert.throws(() => unpack(file([l])), /may not|A skill may/, l);
  assert.throws(() => unpack(file(['key win', 'type power', 'type shell\\n'])), /command window/, 'put together out of two steps');
  assert.throws(() => unpack(file(['key win', 'wait 1', 'type {a}', 'type d\\n'], [{ key: 'a', value: 'cm' }])), /command window/);
  for (const l of ['open Word', 'open Excel', 'file report.docx', 'open https://nodejs.example/python', 'press Terminal 2 | Gate']) if (!/^press/.test(l)) assert.ok(unpack(file([l])), l);
  assert.ok(unpack(file(['key win', 'type calcu', 'type lator\\n'])));
});

test('what a step does is shown to its last letter before one from a file is added', () => {
  const tail = 'and please pay to the account DE00 1234 from now on', line = `type ${'Dear customer, thank you for your order and for your patience with us, '.repeat(2)}${tail}`;
  assert.ok(!explain(line).text.includes(tail), 'the short form is for their own');
  assert.ok(inFull(line).text.includes(tail));
  assert.ok(inFull(`if ${'x'.repeat(80)}END: press OK`).text.includes('END'));
  assert.equal(inFull('press OK').text, explain('press OK').text);
});

test('a way that cannot work does not switch off the question before something is sent', () => {
  const master = { stages: [{ name: 'Send it', from: 0, to: 1, ways: [{ by: 'disk', lines: ['disk copy Downloads/none.txt => Documents'] }], proof: [], risky: false }] };
  const [stage] = unpack(file(['press Send'], [], { master })).master.stages;
  assert.equal(stage.risky, true);
  assert.deepEqual(stage.ways, []);
});
