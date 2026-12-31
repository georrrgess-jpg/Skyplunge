'use strict';
// Nothing of a wish falls under the table, and “done” is only said for what stands where it was put.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pieces, loose, places, changes, inFile, inBoxes } = require('../src/main/master/account');
const { shaped } = require('../src/main/master/offer');
const { relate, follows } = require('../src/main/master/relate');
const { Play } = require('../src/main/master/play');

const text = (key, label, value, more = {}) => ({ key, label, kind: 'text', value, ask: true, ...more });
const club = { name: 'reading club', about: '', wordings: [], lines: ['set Date: {date}', 'set Text: {book}'], params: [{ key: 'date', label: 'Date', kind: 'date', value: '01/21/2027', ask: true }, text('book', 'Topic', 'Quiet Rivers', { ask: false })] };

test('names, numbers, dates, files and quoted words are taken out of a wish', () => {
  const got = pieces('send invoice-12.pdf to kim@example.com for “late fee”, that’s 1,200 for Dana Miller on May 20 2027').map((p) => `${p.kind} ${p.text}`);
  for (const want of ['words late fee', 'mail kim@example.com', 'file invoice-12.pdf', 'date May 20 2027', 'name Dana Miller']) assert.ok(got.includes(want), `${want}: ${got.join('; ')}`);
});

test('what has no place in the job is named, with the places where it could go', () => {
  assert.deepEqual(loose('do my reading club on 05/20/2027 about Paper Boats', club, { date: '05/20/2027' }), ['Paper Boats']);
  assert.deepEqual(places('Paper Boats', club, { date: '05/20/2027' }).map((p) => p.label), ['Topic']);
  assert.deepEqual(loose('do my reading club on the 20th of May 2027 about Paper Boats', club, { date: '05/20/2027', book: 'Paper Boats' }), []);
  assert.equal(changes(club, [{ values: { date: '05/20/2027', book: 'Quiet Rivers' } }]), '05/20/2027 instead of 01/21/2027');
});

test('a day that only tells about something is no value without a place', () => {
  const job = { name: 'project folder', about: '', params: [{ key: 'name', label: 'Name', kind: 'text', value: 'Baker roof' }], lines: ['press New folder'] }, left = (wish) => loose(wish, job, { name: 'Miller fence' });
  assert.deepEqual(left('Miller fence is starting on Monday, set up the usual stuff for it'), []);
  assert.deepEqual(left('the Miller fence job begins next Tuesday, folder please'), []);
  assert.deepEqual(left('do the project folder for Miller fence on Monday'), ['Monday']);
  assert.deepEqual(left('project folder for Miller fence in March'), ['March']);
});

test('a value that is not in the file, or stands in the wrong box, is a miss', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'account-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'note.txt');
  fs.writeFileSync(file, 'Open from 8:30');
  assert.deepEqual(await inFile(file, [{ value: '8:30' }, { value: 'Kim Baker' }]), { missing: ['Kim Baker'], seen: true });
  assert.equal((await inFile(path.join(dir, 'gone.txt'), [{ value: 'x1' }])).seen, false);
  const wants = [{ box: 'Subject', value: 'Order for the office' }, { box: 'Message body', value: 'Please send 20 boxes.' }];
  assert.deepEqual(inBoxes(wants, [{ name: 'Subject', value: 'Order for the officePlease send 20 boxes.' }, { name: 'Message body', value: '' }]).wrong.map((w) => w.box), ['Subject', 'Message body']);
  assert.deepEqual(inBoxes(wants, [{ name: 'Subject', value: 'Order for the office' }, { name: 'Message body', value: 'Please send 20 boxes.' }]).seen, ['Subject', 'Message body']);
  assert.deepEqual(inBoxes(wants, [{ name: 'Subject' }]).blind, ['Subject', 'Message body'], 'a box that does not say what it holds proves nothing');
});

test('values go to their places by their shape, and never where there are two', () => {
  const talk = { name: 'job interview', params: [text('name', 'Name', 'Dana Miller'), { key: 'date', label: 'Date', kind: 'date', value: '01/12/2027', ask: true }, text('to', 'To', 'dana@example.com'), text('second', 'Second time', '15:00', { ask: false }), text('time', 'Time', '14:30', { ask: false })] };
  assert.deepEqual(shaped('do my job interview with Kim Baker, kim@example.com, on 01/19/2027 from 9:00 to 9:45', [talk]).values, { name: 'Kim Baker', date: '01/19/2027', to: 'kim@example.com', time: '9:00', second: '9:45' });
  assert.equal(shaped('do my job interview with Kim Baker and tell the front desk', [talk]), null);
  assert.equal(shaped('do my job interview with Kim Baker, Robin Carter', [talk]), null);
});

test('a town that stands in the form and in the greeting changes in both', () => {
  const params = relate([text('who', 'Customer', 'Dana Miller'), text('city', 'City', 'Hamilton'), text('body', 'Message', 'Hello Dana Miller, our shop in Hamilton is open.')]);
  assert.equal(follows(params, { who: 'Lee Carter', city: 'Kingston' }).body, 'Hello Lee Carter, our shop in Kingston is open.');
});

test('the question before a mail goes out shows it, and one with a text in the wrong box is not sent', async () => {
  const asked = [], agent = { beforeAsking: null, consent: async (q) => (asked.push(q), { yes: true }) };
  let items = [{ name: 'To', value: 'kim@example.com' }, { name: 'Subject', value: 'HelloCome at 9' }, { name: 'Text', value: '' }];
  const play = new Play({ agent, look: async () => ({ items }) });
  const lines = ['set To: {to}', 'set Subject: Hello', 'set Text: Come at 9', 'press Send'];
  const run = play.begin({ lines, params: [], master: { stages: [{ id: 's1', from: 0, to: 4, proof: [], ways: [], risky: true }] } }, [{ values: { to: 'kim@example.com' } }]);
  Object.assign(run, { following: true, lost: { stage: 's1', i: 0 } });
  await assert.rejects(() => agent.consent('Click “Send”?'), /“Subject” holds “HelloCome at 9”/);
  assert.deepEqual(asked, []);
  items = [{ name: 'To', value: 'kim@example.com' }, { name: 'Subject', value: 'Hello' }, { name: 'Text', value: 'Come at 9' }];
  await agent.consent('Click “Send”?');
  assert.equal(asked.length, 1);
  assert.match(agent.beforeAsking('Click “Send”?'), /To: kim@example.com · Subject: Hello · Text: Come at 9/);
  assert.equal(agent.beforeAsking('Turn on the light?'), '');
});

test('a new name given up with Esc leaves no trace, and a second file in the same program is opened', () => {
  const { distil } = require('../src/main/teach/distil'), about = { appName: (x) => x.exe, now: new Date(2026, 11, 22), monthFirst: true }, lines = (acts) => distil(acts, about).steps.map((x) => x.line);
  const folder = { k: 'screen', title: 'Downloads - File Explorer', exe: 'explorer' }, row = (name, double) => ({ k: 'click', name, type: 50007, ...(double && { double: true }) }), key = (c) => ({ k: 'key', combo: c.split('+') });
  const said = lines([folder, row('photo 2.png'), key('f2'), { k: 'text', text: 'Mill Road afetr', field: { name: 'Name', type: 50004 } }, key('esc'), key('f2'), { k: 'text', text: 'Mill Road after', field: { name: 'Name', type: 50004 } }, key('enter')]).join('\n');
  const pad = (name) => ({ k: 'screen', title: `${name} - Notepad`, exe: 'notepad' }), task = { ...row('Downloads - File Explorer'), type: 50000, shell: true };
  const two = lines([folder, row('Door.txt', true), pad('Door.txt'), { k: 'text', text: 'Open' }, key('ctrl+s'), task, folder, row('Website.txt', true), task, pad('Website.txt'), { k: 'text', text: 'We are open' }, key('ctrl+s')]);
  assert.ok(two.indexOf('file Website.txt') > two.indexOf('file Door.txt'), two.join('; '));
  assert.ok(!said.includes('afetr') && said.includes('Mill Road after'), said);
});
