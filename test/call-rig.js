'use strict';
// Bob in a live conversation: the real session, agent, voice and part of the app, with somebody who
// speaks in real time, a loudspeaker that plays, and a stand-in for OpenAI.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rig, sleep } = require('./rig');
const { start } = require('./fake-openai');
const { ears, utter } = require('./speech');
const { Voice } = require('../src/main/voice');

async function bench(t, { set = {}, kept, phone = {}, ...options } = {}) {
  const fake = await start();
  process.env.BOB_API_BASE = fake.base;
  Object.assign(fake.phone, phone);
  const r = rig(t, options), { talk, agent } = r;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-call-'));
  if (kept) fs.writeFileSync(path.join(dir, 'talk.json'), JSON.stringify(kept));
  const own = { conversation: 'natural', talkLimit: 1, voice: 'natural', ...set }, { settings } = agent, get = settings.get;
  settings.get = (k) => (k in own ? own[k] : get(k));
  const player = { until: 0, log: [] };
  const voice = new Voice({ getKey: () => 'k', mode: () => own.voice, dir });
  voice.warm = () => {}; // it would learn lines meanwhile
  talk.voice = voice;
  talk.stt.start = async () => {};
  ears(talk);
  // The loudspeaker, as in island.js: it says when it begins and when it has been quiet for a moment.
  let over;
  voice.on('audio', ({ id, pcm }) => {
    player.until = Math.max(player.until, Date.now()) + pcm.length / 48;
    player.log.push({ id, at: Date.now(), ms: pcm.length / 48 });
    voice.heardPlaying(true);
    clearTimeout(over);
    over = setTimeout(() => voice.heardPlaying(false), player.until - Date.now() + 160);
  });
  voice.on('silence', () => {
    if (player.until > Date.now()) player.silencedAt = Date.now();
    player.until = 0;
    clearTimeout(over);
    voice.heardPlaying(false);
  });
  // As main.js wires them.
  const aloud = (text, how) => talk.live?.says(text, how) || voice.say(text, how);
  const seen = [], shows = [], sent = new Map(), settled = [], quits = [];
  talk.on('caption', (c) => {
    seen.push({ ...c, at: Date.now() });
    const line = c.voice ?? (['done', 'ask', 'say'].includes(c.kind) ? c.text : '');
    if (line) aloud(line, { stock: c.stock, kind: c.kind });
  });
  talk.on('speak', ({ text, more }) => aloud(text, { more, kind: 'speak' }));
  talk.on('approval', (a) => a && voice.say(a.question, { urgent: true }));
  voice.on('cost', (usd) => talk.addCost(usd, true));
  talk.on('prefer', (patch) => {
    Object.assign(own, patch);
    settled.forEach((fn) => fn({}));
  });
  const ctx = {
    app: { getPath: () => dir }, talk, agent, speaker: voice, settings, windows: () => ({ island: 'island', capture: 'capture' }),
    send: (win, channel, data) => channel === 'call' && shows.push({ ...data, at: Date.now() }),
    listen: (_, channel, fn) => sent.set(channel, fn), onSettings: (fn) => settled.push(fn), onQuit: (fn) => quits.push(fn),
  };
  const { call, allowance } = require('../src/main/parts/talk')(ctx);
  const until = async (fn, what = 'it', ms = 6000) => {
    for (const t0 = Date.now(); !fn(); await sleep(5)) assert.ok(Date.now() - t0 < ms, `${what} took too long`);
  };
  t.after(async () => {
    talk.end();
    quits.forEach((fn) => fn());
    clearTimeout(over);
    voice.rest();
    await sleep(20);
    await fake.close();
    delete process.env.BOB_API_BASE;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await talk.start({ voice: false });
  return {
    ...r, fake, line: fake.phone, own, voice, call, allowance, player, seen, shows, until, dir, settled, quits,
    page: (channel, data) => sent.get(channel)?.(data),
    /** Somebody speaks. The voice at the other end writes down the same. */
    speak: (...parts) => utter(talk, parts.flat()),
    told: (how) => fake.phone.calls.flatMap((c) => c.told).filter((x) => !how || x.how === how).map((x) => x.text),
    phoneSaid: () => fake.phone.calls.flatMap((c) => c.spoken.map((s) => s.said)),
    now: () => fake.phone.calls.at(-1),
    launched: () => r.log.filter((l) => /launch|browser/.test(l)),
  };
}

module.exports = { bench, sleep };
