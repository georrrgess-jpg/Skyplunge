'use strict';
// Talking like on the phone, in the real app: recorded voices (test/voices) in place of the
// microphone, the real detector, session, bar and loudspeaker, and a stand-in for OpenAI at the
// other end (fake-phone.js). An instant command is as quick as without it and done once, he goes
// on through a cough and an "uh-huh" and stops for words, muted nothing is sent, and a line that
// drops leaves the quick way. Says how long each took.
// Start it like the others: BOB_TEST=test/windows-talk.js BOB_OPENAI_KEY=not-a-real-key
const fs = require('fs');
const path = require('path');
const { ipcMain } = require('electron');
const { start } = require('./fake-openai');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LONG = 'There are three things to know about this plant. It likes to stand by the window but not in the sun, it wants water twice a week in summer and once in winter, and it does not care for being moved around, so find it a good place and leave it there.';

/** Runs in the hidden page: a microphone that plays what it is given. */
const PRETEND = () => {
  const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  const ctx = new AudioContext({ sampleRate: 24000 }), room = ctx.createGain();
  const noise = (seconds, loud) => {
    const s = ctx.createBufferSource();
    s.buffer = ctx.createBuffer(1, 24000 * seconds, 24000);
    s.buffer.getChannelData(0).forEach((_, i, a) => (a[i] = (Math.random() - 0.5) * loud));
    s.connect(room);
    return s;
  };
  const hiss = noise(2, 0.002);
  hiss.loop = true;
  hiss.start();
  navigator.mediaDevices.getUserMedia = async (want) => {
    if (want.video) return real(want);
    const out = ctx.createMediaStreamDestination();
    room.connect(out);
    return out.stream;
  };
  window.pretend = {
    cough: () => noise(0.18, 0.7).start(),
    play: async (base64, from = 0, seconds = 60) => {
      const s = ctx.createBufferSource();
      s.buffer = await ctx.decodeAudioData(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer);
      s.connect(room);
      s.start(0, from, seconds);
      return Date.now();
    },
  };
};

/** The first and last ms of a recording with a voice in them. */
function span(wav) {
  const pcm = wav.subarray(44), loud = [];
  for (let i = 0; i + 1 < pcm.length; i += 2) if (Math.abs(pcm.readInt16LE(i)) > 900) loud.push(i / 48);
  return [loud[0], loud.at(-1)];
}

module.exports = async ({ app, talk, settings, windows, speaker, parts, wake }) => {
  setTimeout(() => (console.log('FAIL  took too long'), app.exit(1)), 150000);
  let bad = 0;
  const check = (name, ok, more = '') => {
    if (!ok) bad++;
    console.log(`${ok ? 'ok   ' : 'FAIL '} ${name}${more ? ` (${more})` : ''}`);
  };
  const until = async (what, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end && !(await what()); ) await sleep(10);
    return !!(await what());
  };
  const was = Object.fromEntries(['conversation', 'voice', 'onboarded', 'wakeWord', 'easyAfter', 'listening'].map((k) => [k, settings.get(k)]));
  const fake = await start(), { phone } = fake;
  try {
    process.env.BOB_API_BASE = fake.base;
    const page = (code) => windows().capture.webContents.executeJavaScript(code);
    const voices = Object.fromEntries(['call', 'talk'].map((n) => [n, fs.readFileSync(path.join(__dirname, 'voices', `${n}.wav`))]));
    /** @returns when the voice in it begins and ends, by the clock */
    const play = async (name, from = 0, seconds = 60) => {
      const at = await page(`pretend.play('${voices[name].toString('base64')}', ${from}, ${seconds})`), [a, b] = span(voices[name]);
      return { begins: at + Math.max(0, a - from * 1000), ends: at + Math.min(b - from * 1000, seconds * 1000) };
    };
    await sleep(2500);
    windows().settingsWindow?.close();
    talk.emit('prefer', { wakeWord: false, voice: 'natural', conversation: 'quick', easyAfter: 0, listening: 'live' }); // both ways with the same transcriber, or the two could not be compared
    parts.talk.allowance.mark({ offered: true, usd: 0, warned: false });
    await sleep(300);
    await page(`(${PRETEND})(); 0`);
    speaker.warm = () => {};
    const done = [], silent = [];
    let live = 0, starts = 0;
    talk.on('caption', (c) => c.kind === 'done' && c.text && done.push({ text: c.text, at: Date.now() }));
    speaker.on('silence', () => silent.push(Date.now()));
    speaker.on('audio', ({ id }) => id === 'live' && (live = Date.now()));
    ipcMain.on('mic:start', () => starts++);
    const bar = (code) => windows().island.webContents.executeJavaScript(code);
    // His voice begins a moment after the words are there, so that moment has to pass first.
    const quiet = async () => (await sleep(600), until(() => !speaker.talking() && talk.state === 'ready' && !talk.speaking, 25000));

    await wake();
    await sleep(9000); // the detector loads, and its code gets quicker for a while

    /** From the end of their voice to the answer of an instant command, three times over. */
    const instant = async () => {
      const took = [];
      for (let i = 0; i < 3; i++) {
        const n = done.length;
        fake.heard.push('What time is it?');
        phone.replies.push({ delegate: true });
        const { ends } = await play('call');
        if (!(await until(() => done.length > n))) return check('an instant command is done', false);
        took.push(done[n].at - ends);
        await quiet();
        await sleep(700);
        if (done.length > n + 1) check('an instant command is done once', false, done.slice(n).map((d) => d.text).join(' / '));
      }
      return took.map(Math.round);
    };
    const before = await instant();
    check('the quick way opens no line', phone.calls.length === 0);
    talk.emit('prefer', { conversation: 'natural' });
    phone.replies.length = 0;
    const after = await instant();
    console.log(`note  end of the voice to the answer of an instant command: quick ${before} ms, natural ${after} ms`);
    const mid = (a) => [...a].sort((x, y) => x - y)[1];
    check('an instant command is as quick as before', mid(after) - mid(before) < 150, `${mid(after) - mid(before)} ms more`);
    check('and opens no line either, as it is done without', phone.calls.length === 0, `${phone.calls.length} lines`);

    const tell = async () => {
      fake.heard.push('I wonder about this plant.');
      phone.replies.length = 0;
      phone.replies.push({ say: LONG, through: true });
      const { ends } = await play('call');
      live = 0;
      if (!(await until(() => live > 0))) return check('he answers', false);
      console.log(`note  end of the voice to his first sound: ${Math.round(live - ends)} ms, with ${150} ms of thinking at the other end`);
      await sleep(900);
    };
    await tell();
    check('one line for that, with his voice on it', phone.calls.length === 1 && phone.calls[0].spoken.length > 0, `${phone.calls.length} lines`);
    check('nothing that the other end objects to', !phone.calls.some((c) => c.events.includes('error')));
    check('the bar shows the line, and that he speaks', await bar("!document.getElementById('call').classList.contains('gone') && document.getElementById('island').classList.contains('talking')"));
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, 'talk-bar.png'), (await windows().island.webContents.capturePage()).toPNG());
    let n = silent.length;
    await page('pretend.cough()');
    await sleep(900);
    check('a cough does not stop him', silent.length === n && speaker.talking());
    fake.heard.push('Uh-huh.');
    const heard = starts;
    await play('call', span(voices.call)[0] / 1000, 0.42);
    await sleep(1300);
    check('an “uh-huh” does not stop him', silent.length === n && speaker.talking(), starts > heard ? 'it was heard' : 'it was too short to be heard');
    if (starts === heard) fake.heard.length = 0;

    fake.heard.push({ text: 'Okay but tell me about the light that it needs in winter', pace: 120 });
    phone.replies.length = 0;
    n = silent.length;
    const { begins } = await play('talk');
    const stopped = await until(() => silent.length > n, 4000);
    check('words stop him', stopped);
    if (stopped) console.log(`note  beginning of the voice to his silence: ${Math.round(silent[n] - begins)} ms`);
    const cutAt = silent.at(-1);
    await sleep(700);
    check('what still came of it is not played', !(live > cutAt + 5));
    await sleep(2500);
    talk.stopEverything();
    await quiet();

    // With the button, as a person does it: muted, the microphone itself is off, and only the button turns it on again.
    const mic = async (off) => (await bar("document.getElementById('mic').click()"), until(() => talk.muted === off));
    await mic(true);
    const { loudMs } = phone.calls.at(-1);
    await play('talk');
    await sleep(3000);
    check('muted, nothing is sent and the line is closed', phone.calls.at(-1).loudMs === loudMs && !!phone.calls.at(-1).closed);
    check('and the sign is gone', await bar("document.getElementById('call').classList.contains('gone')"));
    await mic(false);

    await sleep(500);
    const lines = phone.calls.length;
    fake.heard.push('I wonder about the light in this room.', 'What time is it?');
    phone.replies.length = 0;
    phone.replies.push({ say: 'It is a little dark.' });
    await play('call');
    await until(() => phone.calls.length > lines && phone.calls.at(-1).start);
    check('a new line for the next words, with what was said before', phone.calls.length === lines + 1 && phone.calls.at(-1).start?.input.length > 1);
    await quiet();
    phone.calls.at(-1).drop();
    await sleep(300);
    const m = done.length;
    await play('call');
    check('after the line has dropped he goes on the quick way', (await until(() => done.length > m)) && phone.calls.length === lines + 1);
    check('what it cost is counted', parts.talk.allowance.day().usd > 0 && talk.cost > 0, `$${parts.talk.allowance.day().usd.toFixed(3)}`);
  } catch (e) {
    check('the script ran to its end', false, e.stack);
  }
  talk.end();
  settings.set(was);
  await fake.close();
  console.log(bad ? `${bad} failed` : 'all passed');
  app.exit(bad ? 1 : 0);
};
