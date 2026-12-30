'use strict';
// The quiet question for a newer Bob, with pretend answers: when it is asked, what it sends, and what has to be right
// before anything is started.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const part = require('../src/main/parts/updates');

const { later, reading, ASK, PAGE } = part;
const BYTES = Buffer.from('an installer, as far as this test goes '.repeat(4000));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const release = (tag = 'v9.1.0', file = {}, more = {}) => ({
  tag_name: tag, html_url: `${PAGE}/tag/${tag}`, draft: false, prerelease: false, published_at: '2026-12-25T10:00:00Z',
  assets: [{ name: 'notes.txt', size: 3 }, { name: 'Bob-Setup.exe', size: BYTES.length, digest: `sha256:${sha(BYTES)}`, browser_download_url: `${PAGE}/download/${tag}/Bob-Setup.exe`, ...file }], ...more,
});
const answer = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });
const pieces = (bytes) => (async function* () { for (let i = 0; i < bytes.length; i += 30000) yield bytes.subarray(i, i + 30000); })();

/** One Bob who may look for a newer one. */
function bob(t, { api = () => answer(release()), file = () => ({ ok: true, status: 200, body: pieces(BYTES) }), dir = null, settings = {}, version = '3.9.0', running = false, launch = async () => {}, more = {} } = {}) {
  const base = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'updates-')), temp = path.join(base, 'temp');
  fs.mkdirSync(temp, { recursive: true });
  if (!dir) t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const o = { asked: [], opened: [], started: [], told: [], left: 0, clock: Date.parse('2026-12-25T12:00:00Z'), base, temp, settings: { updates: true, onboarded: true, ...settings }, pages: {} };
  const agent = { running };
  o.agent = agent;
  o.part = part({
    app: { getPath: (n) => (n === 'temp' ? temp : base), getVersion: () => version, isPackaged: false, quit: () => o.left++ },
    settings: { get: (k) => o.settings[k] }, home: { page: (n, h) => (o.pages[n] = h), tell: (n) => o.told.push(n), open: (n) => o.opened.push(n) }, shell: { openExternal: (u) => o.opened.push(u) }, agent, talk: o.talk = { jobs: { asides: [] }, use: (x) => (o.skill = x) },
  }, {
    fetch: async (url, options) => (o.asked.push({ url, options }), url === ASK ? api(o) : file(o, options)),
    launch: async (exe) => (o.started.push({ exe, bytes: fs.readFileSync(exe) }), launch(exe)),
    updates: { now: () => o.clock }, ...more,
  });
  o.news = o.pages.news;
  return o;
}

test('a later version is one with a greater number, and nothing else is', () => {
  assert.ok(later('3.10.0', '3.9.9') && later('v4.0.0', '3.99.99') && later('3.9.1', '3.9.0'));
  for (const [a, b] of [['3.9.0', '3.9.0'], ['3.8.9', '3.9.0'], ['latest', '3.9.0'], ['3.9', '3.8.0'], ['', '1.0.0'], ['4.0.0-beta', '3.9.0'], [undefined, '3.9.0']]) assert.ok(!later(a, b), `${a} after ${b}`);
});

test('only a finished release with a file that can be checked is something to install', () => {
  assert.strictEqual(reading(release()).file.sha, sha(BYTES));
  assert.strictEqual(reading(release('v9.1.0', {}, { draft: true })), null);
  assert.strictEqual(reading(release('v9.1.0', {}, { prerelease: true })), null);
  for (const bad of [{ digest: null }, { digest: 'md5:00' }, { size: 0 }, { name: 'Setup.exe' }, { browser_download_url: 'https://example.com/Bob-Setup.exe' }, { browser_download_url: 'https://github.com/georrrgess-jpg/Skyplunge.example/releases/download/x' }]) assert.strictEqual(reading(release('v9.1.0', bad)).file, null, JSON.stringify(bad));
  assert.strictEqual(reading(release('v9.1.0', {}, { html_url: 'https://example.com' })).page, `${PAGE}/latest`, 'nor does it lead anywhere else');
  for (const odd of [null, 'x', {}, { tag_name: 'nightly' }]) assert.strictEqual(reading(odd), null);
});

test('GitHub is asked once a day and hears nothing about the user', async (t) => {
  const o = bob(t);
  await o.part.quietly();
  assert.strictEqual(o.asked.length, 1);
  const [{ url, options }] = o.asked;
  assert.strictEqual(url, 'https://api.github.com/repos/georrrgess-jpg/Skyplunge/releases/latest');
  assert.deepStrictEqual(options.headers, { accept: 'application/vnd.github+json', 'user-agent': 'Bob' });
  assert.ok(!options.body && !options.method && options.credentials === 'omit');
  await o.part.quietly();
  o.clock += 23 * 3600e3;
  await o.part.quietly();
  assert.strictEqual(o.asked.length, 1, 'not again on the same day');
  const again = bob(t, { dir: o.base });
  again.clock = o.clock;
  await again.part.quietly();
  assert.strictEqual(again.asked.length, 0, 'nor after he was started anew');
  o.clock += 2 * 3600e3;
  await o.part.quietly();
  assert.strictEqual(o.asked.length, 2);
  o.clock -= 400 * 864e5;
  await o.part.quietly();
  assert.strictEqual(o.asked.length, 3, 'a clock that was set back does not silence him for a year');
});

test('switched off he asks nobody, and still looks when told to', async (t) => {
  const o = bob(t, { settings: { updates: false } });
  await o.part.quietly();
  assert.strictEqual(o.asked.length, 0);
  assert.strictEqual((await o.news.check()).newer.version, '9.1.0');
});

test('without the internet, or with a strange answer, nothing is said and nothing breaks', async (t) => {
  const off = bob(t, { api: () => { throw new Error('net::ERR_INTERNET_DISCONNECTED'); } });
  await off.part.quietly();
  assert.notStrictEqual(off.part.news()?.kind, 'newer');
  assert.strictEqual(off.part.view().trouble, '');
  await off.part.quietly();
  assert.strictEqual(off.asked.length, 2, 'nobody heard the first question, so it may be asked again');
  await assert.rejects(off.news.check(), /could not reach GitHub/);
  for (const api of [() => answer({}, 403), () => answer('<html>'), () => ({ ok: true, json: async () => JSON.parse('{') })]) {
    const o = bob(t, { api });
    await o.part.quietly();
    await o.part.quietly();
    assert.strictEqual(o.asked.length, 1);
    assert.notStrictEqual(o.part.news()?.kind, 'newer');
  }
});

test('a newer one is told once on the start page and stays in the settings', async (t) => {
  const o = bob(t);
  assert.deepStrictEqual(o.part.news(), { kind: 'fresh', version: '3.9.0' }, 'who knew him before the update is told that he is new');
  await o.part.quietly();
  assert.deepStrictEqual([o.part.news().kind, o.part.news().version], ['newer', '9.1.0']);
  o.told.length = 0;
  o.news.away();
  assert.deepStrictEqual([...new Set(o.told)].sort(), ['news', 'start'], 'the dot in the list goes with the card');
  assert.strictEqual(o.part.news(), null);
  assert.strictEqual(o.news.view().newer.version, '9.1.0');
  const next = bob(t, { dir: o.base });
  assert.strictEqual(next.part.news(), null, 'also after the next start');
  const updated = bob(t, { dir: o.base, version: '9.1.0' });
  assert.deepStrictEqual(updated.part.news(), { kind: 'fresh', version: '9.1.0' });
  assert.strictEqual(updated.news.view().newer, null);
  assert.strictEqual(bob(t, { settings: { onboarded: false } }).part.news(), null, 'whoever meets him for the first time hears nothing of versions');
});

test('it is fetched, checked, started, and then he makes way for it', async (t) => {
  const o = bob(t);
  await o.news.check();
  const v = await o.news.install();
  assert.strictEqual(v.trouble, '');
  assert.strictEqual(o.started.length, 1);
  assert.deepStrictEqual(o.started[0].bytes, BYTES);
  assert.ok(path.relative(o.temp, o.started[0].exe).match(/^bob-update-[^/\\]+[/\\]Bob-Setup\.exe$/), 'in a folder of its own');
  assert.strictEqual(o.part.view().doing, 'starting');
  await new Promise((r) => setTimeout(r, 1400));
  assert.strictEqual(o.left, 1);
  await o.part.updates.sweep();
  assert.deepStrictEqual(fs.readdirSync(o.temp), [], 'and the next Bob clears away what is left of it');
});

test('what is not exactly what was published is thrown away and never started', async (t) => {
  const other = Buffer.from(BYTES);
  other[17] ^= 1;
  const cases = { 'one byte is different': () => ({ ok: true, body: pieces(other) }), 'it is cut short': () => ({ ok: true, body: pieces(BYTES.subarray(0, 50000)) }), 'it does not end': () => ({ ok: true, body: pieces(Buffer.concat([BYTES, BYTES])) }), 'it is not there': () => ({ ok: false, status: 404 }), 'the line drops': () => ({ ok: true, body: (async function* () { yield BYTES.subarray(0, 100); throw new Error('net::ERR_CONNECTION_RESET'); })() }) };
  for (const [name, file] of Object.entries(cases)) {
    const o = bob(t, { file });
    await o.news.check();
    const v = await o.news.install();
    assert.strictEqual(o.started.length, 0, name);
    assert.match(v.trouble, /release page/, name);
    assert.doesNotMatch(v.trouble, /ERR_|404/, name);
    assert.deepStrictEqual(fs.readdirSync(o.temp), [], name);
    assert.strictEqual(v.doing, '', 'and it can be tried again');
    o.news.page();
    assert.deepStrictEqual(o.opened, [`${PAGE}/tag/v9.1.0`]);
  }
});

test('a release without a checksum is not fetched at all', async (t) => {
  const o = bob(t, { api: () => answer(release('v9.1.0', { digest: null })) });
  await o.news.check();
  const v = await o.news.install();
  assert.match(v.trouble, /can’t check it/);
  assert.ok(o.asked.every((x) => x.url === ASK));
});

test('a download on which nothing comes any more is given up', async (t) => {
  const o = bob(t, { file: (_, { signal }) => ({ ok: true, body: (async function* () { yield BYTES.subarray(0, 100); await new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('aborted')))); })() }), more: { updates: { stall: 40 } } });
  await o.news.check();
  const alive = setInterval(() => {}, 20);
  const v = await o.news.install();
  clearInterval(alive);
  assert.match(v.trouble, /did not come through/);
});

test('in the middle of a job he finishes that first', async (t) => {
  const o = bob(t, { running: true });
  await o.news.check();
  await assert.rejects(o.news.install(), /still on a job/);
  o.agent.running = false;
  await o.news.install();
  assert.strictEqual(o.started.length, 1);
});

test('given something to do while the update was fetched, he does not leave, and what was fetched is not fetched again', async (t) => {
  for (const work of [(o) => (o.agent.running = true), (o) => (o.agent.approval = {}), (o) => (o.agent.studio = { job: {} }), (o) => (o.talk.answering = {}), (o) => (o.talk.busy = 1), (o) => (o.talk.compose = { on: true }),
    (o) => (o.talk.scribe = { on: true }), (o) => (o.talk.review = { busy: () => true }), (o) => (o.talk.jobs.asides = [{}]), (o) => (o.talk.jobs.queue = [{}])]) {
    const o = bob(t, { file: (x) => (work(x), { ok: true, status: 200, body: pieces(BYTES) }) });
    await o.news.check();
    const v = await o.news.install();
    assert.match(v.trouble, /on a job now/, work);
    assert.deepStrictEqual([o.started.length, v.doing], [0, '']);
    await assert.rejects(o.news.install(), /still on a job/);
    Object.assign(o.agent, { running: false, approval: null, studio: null });
    Object.assign(o.talk, { answering: null, busy: 0, compose: null, scribe: null, review: null, jobs: { asides: [], queue: [] } });
    const { length } = o.asked;
    await o.news.install();
    assert.deepStrictEqual([o.started.length, o.asked.length], [1, length]);
    assert.deepStrictEqual(o.started[0].bytes, BYTES);
  }
});

test('he stays when the installer did not come up, or closed again at once', async (t) => {
  const refused = bob(t, { launch: async () => { throw Object.assign(new Error('Windows did not let me start it.'), { plain: true }); } });
  await refused.news.check();
  assert.match((await refused.news.install()).trouble, /did not let me start it/);
  const closed = bob(t, { launch: async () => ({ gone: () => true }) }), there = bob(t, { launch: async () => ({ gone: () => false }) });
  for (const o of [closed, there]) await o.news.check(), await o.news.install();
  await new Promise((r) => setTimeout(r, 1400));
  assert.deepStrictEqual([refused.left, closed.left, there.left], [0, 0, 1]);
  assert.match(closed.news.view().trouble, /closed again before it began/);
  assert.strictEqual(closed.news.view().doing, '', 'and it can be tried again');
});

test('what stands in his notes on the disk is believed no more than an answer from outside', async (t) => {
  const file = (more = {}) => ({ url: `${PAGE}/download/v9.1.0/Bob-Setup.exe`, size: BYTES.length, sha: sha(BYTES), ...more });
  const read = (latest) => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'updates-'));
    t.after(() => fs.rmSync(base, { recursive: true, force: true }));
    fs.writeFileSync(path.join(base, 'updates.json'), JSON.stringify({ at: 1, heard: 1, was: '3.9.0', latest }));
    return bob(t, { dir: base }).part.updates.saved.latest;
  };
  const good = { version: '9.1.0', page: `${PAGE}/tag/v9.1.0`, at: 5, file: file() };
  assert.deepStrictEqual(read(good), good);
  for (const bad of [{ url: 'https://example.com/Bob-Setup.exe' }, { url: `${PAGE}/../../other/releases/download/v9.1.0/Bob-Setup.exe` }, { url: `${PAGE}/%2e%2e/%2e%2e/other/download/v9.1.0/Bob-Setup.exe` }, { url: `${PAGE}/download/v1.0.0/Bob-Setup.exe` },
    { url: `${PAGE}/download/v9.1.0/Other.exe` }, { url: 'https://github.com@example.com/georrrgess-jpg/Skyplunge/releases/download/v9.1.0/Bob-Setup.exe' }, { url: 7 }, { sha: 'x' }, { sha: '' }, { sha: undefined }, { size: -1 }, { size: '5' }, { size: 1e12 }]) assert.strictEqual(read({ ...good, file: file(bad) }).file, null, JSON.stringify(bad));
  assert.strictEqual(read({ ...good, page: 'file:///C:/x.exe' }).page, `${PAGE}/latest`);
  for (const odd of ['x', 7, [], {}, { version: 'latest' }]) assert.strictEqual(read(odd), null);
});

test('the answer GitHub really gives for this project is understood', () => {
  // As it came for version 3.7.0, but for what is not looked at
  const r = reading({ tag_name: 'v3.7.0', draft: false, prerelease: false, published_at: '2026-12-25T06:26:51Z', html_url: 'https://github.com/georrrgess-jpg/Skyplunge/releases/tag/v3.7.0', assets: [{ name: 'Bob-Setup.exe', size: 133166091, digest: 'sha256:ce7a3f9afc35d34e9276051f18b2fed80e7db9ad876c611d6ca18e132561a638', browser_download_url: 'https://github.com/georrrgess-jpg/Skyplunge/releases/download/v3.7.0/Bob-Setup.exe' }] });
  assert.deepStrictEqual([r.version, r.file.size, r.file.sha.length], ['3.7.0', 133166091, 64]);
});

test('asked about himself he answers without the model, and Windows’ own updates are not his', async (t) => {
  const o = bob(t), say = async (x) => (await o.skill.match(x, {})?.run())?.answer;
  assert.match(await say('Hey Bob, what version are you?'), /^I’m Bob 3\.9\.0\.$/);
  assert.match(await say('Is there an update for you?'), /^Yes, Bob 9\.1\.0 is there/);
  assert.deepStrictEqual([o.opened, o.started], [['news'], []], 'it is shown, and starts only on a press');
  assert.match(await say('Are you up to date?'), /9\.1\.0/);
  await say('What’s new in this version?');
  await say('What do you send to OpenAI?');
  assert.deepStrictEqual(o.opened.slice(-2), ['news', 'privacy']);
  for (const x of ['Check for updates', 'Update my report', 'Is there an update on the flight?', 'What’s new?', 'Update Windows']) assert.strictEqual(o.skill.match(x, {}), null, x);
  assert.strictEqual(o.skill.match('Are you up to date?', { wasAsked: true }), null);
  const off = bob(t, { api: () => { throw new Error('offline'); } });
  assert.match((await off.skill.match('are you up to date', {}).run()).answer, /couldn’t reach GitHub/);
  const same = bob(t, { api: () => answer(release('v3.9.0')) });
  assert.match((await same.skill.match('are you up to date', {}).run()).answer, /that is the newest/);
});

test('only an answer lets him say that he is the newest, not that he has asked', async (t) => {
  for (const api of [() => answer({ message: 'API rate limit exceeded' }, 403), () => answer({ message: 'Not Found' }, 404), () => answer({})]) {
    const o = bob(t, { api });
    await o.part.quietly();
    assert.strictEqual(o.news.view().looked, 0);
    assert.match((await o.skill.match('are you up to date', {}).run()).answer, /couldn’t reach GitHub/);
    await assert.rejects(o.news.check(), /could not reach GitHub/);
    const asked = o.asked.length;
    await o.part.quietly();
    assert.strictEqual(o.asked.length, asked, 'and by himself he does not ask again on that day');
  }
  const o = bob(t, { api: () => answer(release('v3.9.0')) });
  await o.part.quietly();
  assert.strictEqual(o.news.view().looked, o.clock);
});
