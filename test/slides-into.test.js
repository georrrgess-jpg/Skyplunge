'use strict';
// A finished deck on its way into PowerPoint, Google Slides and Canva, with a pretend net and a pretend program. Nothing here
// contacts Google or Canva, and their pages are not tried.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { into, slideCount } = require('../src/main/craft/slides/into');
const { wishOf } = require('../src/main/parts/slides');
const { Trouble } = require('../src/main/connect/net');
const { ComError } = require('../src/main/office/com-error');
const { bob, until } = require('./crew-rig');

const names = (n, charts = 0) => ['PK\x03\x04[Content_Types].xml', ...Array.from({ length: n }, (_, i) => `ppt/slides/slide${i + 1}.xml\xff\xfe${i}ppt/slides/_rels/slide${i + 1}.xml.rels`), ...Array.from({ length: charts }, (_, i) => `ppt/charts/chart${i + 1}.xml`), 'ppt/slideLayouts/slideLayout1.xml'].join('\0');
function deck(t, slides = 3, { charts = 0, extra = 0 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-into-')), file = path.join(dir, 'Foxes.pptx');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  fs.writeFileSync(file, Buffer.concat([Buffer.from(names(slides, charts), 'latin1'), Buffer.alloc(extra)]));
  return file;
}
const SLIDES = 'application/vnd.google-apps.presentation';
/** A Google account whose answers are given; it notes what was asked of it. */
function account(...answers) {
  const calls = [], pass = {
    has: () => true, async ensure(right) { assert.equal(right, 'driveFile'); },
    async request(url, o) {
      assert.deepEqual([o.right, o.redirect], ['driveFile', 'error']);
      calls.push({ url: new URL(url), ...o });
      const a = answers.shift();
      if (a instanceof Error) throw a;
      return { status: 200, ok: !a.status || a.status < 300, headers: new Headers(a.headers || {}), text: a.text ?? JSON.stringify(a), json: () => a, ...(a.status ? { status: a.status } : {}) };
    },
  };
  return { all: [{ id: 'g', address: 'me@example.com', name: 'Google', pass }], calls };
}
const go = (file, where, more) => { const opened = []; return into({ file, title: 'Foxes', where, consent: async () => true, browse: (u) => opened.push(u), open: async () => '', office: () => null, accounts: () => [], pause: async () => {}, ...more }).then((r) => ({ ...r, tabs: opened })); };

test('Google: a yes, one upload, a look at what arrived, and its page opens', async (t) => {
  const file = deck(t, 3), g = account({ id: 'abc_1', mimeType: SLIDES, webViewLink: 'https://evil.example/x' }, { text: names(3) }), asked = [], steps = [];
  const r = await go(file, 'google', { accounts: () => g.all, consent: async (q) => (asked.push(q), true), step: (s) => steps.push(s) });
  assert.match(asked[0], /^me@example\.com · Put “Foxes\.pptx” into Google Drive as a presentation \(3 slides, only you/);
  const [up, back] = g.calls, body = up.body.toString('latin1');
  assert.deepEqual([up.method, up.url.origin + up.url.pathname, up.url.searchParams.get('uploadType')], ['POST', 'https://www.googleapis.com/upload/drive/v3/files', 'multipart']);
  const edge = /boundary=(.+)$/.exec(up.headers['Content-Type'])[1], [, about, media, end] = body.split(`--${edge}`);
  assert.deepEqual(JSON.parse(about.split('\r\n\r\n')[1]), { name: 'Foxes', mimeType: SLIDES });
  assert.match(media, /^\r\nContent-Type: application\/vnd\.openxmlformats-officedocument\.presentationml\.presentation\r\n\r\nPK/);
  assert.equal(Buffer.compare(Buffer.from(media.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, ''), 'latin1'), fs.readFileSync(file)), 0, 'every byte');
  assert.match(end, /^--/);
  assert.equal(back.url.pathname, '/drive/v3/files/abc_1/export');
  assert.deepEqual(r.tabs, ['https://docs.google.com/presentation/d/abc_1/edit'], 'only an address of Google');
  assert.ok(r.checked && steps.length === 2);
  assert.match(r.said, /in the Drive of me@example\.com, with all 3 slides\./);
});

test('Google: a large one in two steps, and never to another server', async (t) => {
  const file = deck(t, 2, { extra: 6 << 20 }), to = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=1';
  const g = account({ headers: { location: to } }, { id: 'big', mimeType: SLIDES }, { text: names(2) });
  assert.ok((await go(file, 'google', { accounts: () => g.all })).checked);
  assert.deepEqual([g.calls[0].headers['X-Upload-Content-Length'], g.calls[1].method, g.calls[1].body.length], [String(fs.statSync(file).size), 'PUT', fs.statSync(file).size]);
  const bad = account({ headers: { location: 'https://evil.example/u' } });
  await assert.rejects(go(file, 'google', { accounts: () => bad.all }), /could not take/);
  assert.equal(bad.calls.length, 1);
});

test('Google: no, a missing slide, no count, a full Drive, and a sign-in that ended', async (t) => {
  const file = deck(t, 3, { charts: 1 }), none = account();
  assert.ok((await go(file, 'google', { accounts: () => none.all, consent: async () => false })).denied);
  assert.equal(none.calls.length, 0, 'nothing goes out without a yes');
  const less = await go(file, 'google', { accounts: () => account({ id: 'a', mimeType: SLIDES }, { text: names(2) }).all });
  assert.match(less.said, /only 2 of 3 slides arrived.*charts as pictures/);
  assert.equal(less.checked, false);
  assert.match((await go(file, 'google', { accounts: () => account({ id: 'a', mimeType: SLIDES }, { status: 403, text: 'exportSizeLimitExceeded' }).all })).said, /couldn’t count/);
  const left = await go(file, 'google', { accounts: () => account(new Trouble('Your sign-in with Google has ended.', 'auth')).all });
  assert.ok(left.task && /has ended\. I’ll bring/.test(left.said));
  assert.match((await go(file, 'google', { accounts: () => account({ status: 403, text: 'storageQuotaExceeded' }).all }).catch((e) => e)).message, /Drive is full/);
  await assert.rejects(go(file, 'google', { accounts: () => account({ status: 503, text: '' }).all }), /Look in your Drive before/);
  await assert.rejects(go(file, 'google', { accounts: () => account({ id: 'a', mimeType: 'application/zip' }).all }), /did not turn it into Slides/);
});

test('without an account, and for Canva, the steps on the screen are exact', async (t) => {
  const file = deck(t, 4, { charts: 2 }), g = await go(file, 'google'), c = await go(file, 'canva');
  assert.ok(g.task.includes(file) && c.task.includes(file));
  assert.match(g.task, /https:\/\/slides\.new[^]*import slides[^]*Keep original theme[^]*number 4/);
  assert.match(c.task, /canva\.com[^]*Create a design[^]*Import file[^]*4 pages[^]*Double-click[^]*leaves out charts, and there are 2 here/);
  for (const r of [g, c]) assert.match(r.task, /sign in themselves\. Buy nothing/);
  assert.doesNotMatch((await go(deck(t, 4), 'canva')).task, /leaves out charts/);
  assert.ok((await go(deck(t, 301), 'canva')).refused);
});

test('PowerPoint: opened, and counted once it is up', async (t) => {
  const file = deck(t, 3), opened = [], answers = [new ComError('closed', ''), new ComError('nothing', ''), { slides: 3 }];
  const office = { on: true, async ask(app, what, args, { doc }) { assert.deepEqual([app, what, doc], ['powerpoint', 'state', file]); const a = answers.shift(); if (a instanceof Error) throw a; return a; } };
  const r = await go(file, 'powerpoint', { open: async (f) => (opened.push(f), ''), office: () => office });
  assert.deepEqual([opened, r.checked], [[file], true]);
  assert.match(r.said, /with all 3 slides/);
  answers.push({ slides: 2 });
  assert.match((await go(file, 'powerpoint', { office: () => office })).said, /shows 2 slides instead of 3/);
  answers.push(new ComError('missing', ''));
  assert.match((await go(file, 'powerpoint', { office: () => office })).said, /PowerPoint isn’t on this PC/);
  assert.equal((await go(file, 'powerpoint')).said, '“Foxes” is open.');
  await assert.rejects(go(file, 'powerpoint', { open: async () => 'No application is associated.' }), /No application is associated\./);
  await assert.rejects(go(path.join(path.dirname(file), 'gone.pptx'), 'canva'), /isn’t where I put it/);
  assert.equal(slideCount(names(12)), 12);
});

test('which sentences are about it', () => {
  const yes = { 'open it in Google Slides': 'google', 'Put that deck into Canva.': 'canva', 'open the presentation in PowerPoint': 'powerpoint', 'Bob, can you put this into Canva please?': 'canva', 'great, now move the slides to Google Slides': 'google', 'import “Foxes” into Canva': 'canva', 'open the deck you made in Google Slides': 'google', 'turn it into a Google Slides presentation': 'google', 'upload it to Google Drive': 'google' };
  for (const [s, where] of Object.entries(yes)) assert.equal(wishOf(s)?.where, where, s);
  for (const s of ['open Google Slides', 'open Canva', 'make a presentation in Google Slides', 'put a picture in PowerPoint', 'open the budget in PowerPoint', 'how do I open it in Canva', 'put it in Google Docs', 'open it', 'open it in Google Slides and make the title red', 'put the slide 3 text into Canva']) assert.equal(wishOf(s), null, s);
});

async function withDeck(t, ways = {}, more = {}) {
  const b = await bob(t, { ends: 'all' }), file = deck(t, 3), entry = { id: 'd1', tool: 'slides', title: 'Foxes', files: [{ path: file, what: 'the deck' }], at: Date.now(), ...more }, list = [entry];
  b.ctx.parts.craft = { list: () => list, get: (id) => list.find((p) => p.id === id) };
  const part = (b.ctx.parts.slides = require('../src/main/parts/slides')(b.ctx, { pause: async () => {}, browse: () => {}, open: async () => '', office: () => null, ...ways }));
  return { ...b, list, entry, part, skill: b.talk.daily.slides };
}

test('“put it into Canva” becomes a job on the screen with its steps', async (t) => {
  const b = await withDeck(t), lined = [], { lineUp } = b.talk.jobs;
  b.talk.jobs.lineUp = (text, o) => (lined.push([text, o]), { id: 'x' });
  await b.talk.submit('put it into Canva');
  await until(() => lined.length);
  b.talk.jobs.lineUp = lineUp;
  assert.match(lined[0][0], /^Put my presentation “Foxes” into Canva$/);
  assert.equal(b.skill.match(lined[0][0]), null, 'the job itself does not come back here');
  assert.match(lined[0][1].note, /Create a design/);
  assert.match(b.captions.join(' '), /I’ll bring “Foxes” into Canva/);
  // Something else came after it, so “it” is that; and a deck that is long over is not “it” either.
  b.list.unshift({ id: 's', tool: 'music', title: 'Song', files: [{ path: 'x.wav' }], at: Date.now() });
  assert.equal(b.skill.match('put it into Canva'), null);
  assert.ok(b.skill.match('put the deck into Canva'));
  b.entry.at -= 8 * 24 * 3600e3;
  assert.equal(b.skill.match('put the deck into Canva'), null);
  assert.ok(b.skill.match('put “Foxes” into Canva'));
  b.list.length = 0;
  assert.equal(b.skill.match('put the deck into Canva'), null);
});

test('into Google it goes beside everything else, after a yes', async (t) => {
  const g = account({ id: 'abc', mimeType: SLIDES }, { text: names(3) }), tabs = [], b = await withDeck(t, { accounts: () => g.all, browse: (u) => tabs.push(u) });
  Object.assign(b.crew.asking.times, { look: 5, gather: 5, tell: 20 });
  await b.talk.submit('open the deck in Google Slides');
  await until(() => b.agent.approval);
  assert.equal(g.calls.length, 0);
  assert.match(b.agent.approval.question || b.agent.approval.text, /me@example\.com · Put “Foxes\.pptx”/);
  b.agent.answer(true);
  await until(() => tabs.length);
  await until(() => b.captions.some((c) => /with all 3 slides/.test(c)));
  assert.equal(b.requests.length, 0, 'no model was needed');
});

test('in the whole app the sentence gets here', async (t) => {
  const { everyone } = require('./all-parts'), b = await everyone(t);
  const file = deck(t, 3);
  assert.ok(!(await b.route('put the deck into Canva')).all.includes('slides'), 'he has made none');
  b.parts.craft.list = () => [{ id: 'd', tool: 'slides', title: 'Foxes', files: [{ path: file }], at: Date.now() }];
  for (const s of ['open it in Google Slides', 'put that deck into Canva', 'move the presentation to Google Slides', 'put this into Canva please']) assert.ok((await b.route(s)).all.includes('slides'), s); // and the job on the screen that it starts goes on to the agent
});

test('the slides and charts of a file that Bob really makes are counted right', async (t) => {
  const { build } = require('../src/main/craft/slides/deck'), { pptx } = require('../src/main/craft/slides/pptx');
  for (const name of ['quarter', 'volcanoes']) {
    const made = build(fs.readFileSync(path.join(__dirname, 'decks', `${name}.deck`), 'utf8')), data = pptx(made), file = deck(t), charts = require('../src/main/library/zip').open(data).names.filter((k) => /^ppt\/charts\/chart\d+\.xml$/.test(k)).length;
    fs.writeFileSync(file, data);
    assert.equal(slideCount(data), made.slides.length, name);
    assert.equal(slideCount(data.toString('utf8')), made.slides.length, 'also as the text that comes back from the net');
    assert.equal(/leaves out charts/.test((await go(file, 'canva')).task), charts > 0, name);
  }
});
