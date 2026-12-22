'use strict';
// “Hey Bob” in the real app, with recorded voices (test/voices) in place of the
// microphone: no word leaves the PC before his name, the request in the same
// breath is done, and locking the screen lets go of the microphone. Also says
// how quick he is and how much of the processor waiting costs.
// Start it like the others: BOB_TEST=test/windows-wake.js BOB_OPENAI_KEY=not-a-real-key
const fs = require('fs');
const path = require('path');
const { ipcMain, powerMonitor } = require('electron');
const { start } = require('./fake-openai');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs in the hidden page: a microphone that plays what it is given. */
const PRETEND = () => {
  const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  const ctx = new AudioContext({ sampleRate: 24000 }), room = ctx.createGain(), streams = new Set();
  const hiss = ctx.createBufferSource();
  hiss.buffer = ctx.createBuffer(1, 48000, 24000);
  hiss.buffer.getChannelData(0).forEach((_, i, a) => (a[i] = (Math.random() - 0.5) * 0.002));
  hiss.loop = true;
  hiss.connect(room);
  hiss.start();
  navigator.mediaDevices.getUserMedia = async (want) => {
    if (want.video) return real(want);
    const out = ctx.createMediaStreamDestination();
    room.connect(out);
    streams.add(out.stream);
    return out.stream;
  };
  window.pretend = {
    open: () => [...streams].filter((s) => s.getTracks().some((t) => t.readyState === 'live')).length,
    play: async (base64) => {
      const s = ctx.createBufferSource();
      s.buffer = await ctx.decodeAudioData(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer);
      s.connect(room);
      const over = new Promise((r) => (s.onended = r));
      s.start();
      await over;
    },
  };
};

module.exports = async ({ app, talk, settings, windows, speaker }) => {
  setTimeout(() => (console.log('FAIL  took too long'), app.exit(1)), 100000);
  let bad = 0;
  const check = (name, ok, more = '') => {
    if (!ok) bad++;
    console.log(`${ok ? 'ok   ' : 'FAIL '} ${name}${more ? ` (${more})` : ''}`);
  };
  const until = async (what, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end && !(await what());) await sleep(20);
    return !!(await what());
  };
  const was = { wakeWord: settings.get('wakeWord'), voice: settings.get('voice'), onboarded: settings.get('onboarded') };
  const fake = await start();
  try {
    process.env.BOB_API_BASE = fake.base;
    const page = (code) => windows().capture.webContents.executeJavaScript(code);
    const play = (name) => page(`pretend.play('${fs.readFileSync(path.join(__dirname, 'voices', `${name}.wav`)).toString('base64')}')`);
    await sleep(2500);
    windows().settingsWindow?.close();
    await page(`(${PRETEND})(); 0`);
    speaker.warm = () => {};
    let sent = 0, called = 0, at = 0;
    const seen = [];
    ipcMain.on('mic:audio', () => sent++);
    ipcMain.on('mic:called', () => (called++, (at = Date.now())));
    talk.on('transcript', (t) => t.final && t.text && seen.push(t.text));
    talk.on('caption', (c) => c.kind === 'done' && seen.push(c.text));

    talk.emit('prefer', { wakeWord: true, voice: 'off' });
    check('he listens for his name once that is switched on', await until(() => page('pretend.open() === 1')));
    await sleep(16000); // the models load, and their code gets quicker for a while
    const metric = () => app.getAppMetrics().find((m) => m.pid === windows().capture.webContents.getOSProcessId()).cpu.cumulativeCPUUsage;
    let cpu = metric();
    await sleep(8000);
    console.log(`note  waiting in a quiet room takes ${(((metric() - cpu) / 8) * 100).toFixed(1)}% of one core`);
    cpu = metric();
    for (let i = 0; i < 3; i++) await play('talk');
    console.log(`note  while others talk it takes ${(((metric() - cpu) / 7.3) * 100).toFixed(1)}% of one core`);
    await sleep(1500);
    check('talk about another Bob does not wake him, and no sound leaves the page', !called && !sent && !talk.active, `${called} calls, ${sent} blocks`);

    fake.heard.push('Hey Bob, what time is it?');
    const over = play('call').then(() => Date.now());
    check('his name wakes him', await until(() => called === 1 && talk.active));
    console.log(`note  he knew it ${at - (await over)} ms after the end of the sentence`);
    check('what was said in the same breath is done, without his name in it', await until(() => seen.length > 1), seen.join(' / '));
    check('it was the request alone', seen[0] === 'what time is it?', seen[0]);

    talk.end();
    talk.muted = false;
    settings.set({}); // as when he is sent to rest by hand, which main.js does through the same event
    windows().capture.webContents.send('mic', { on: false, deviceId: settings.get('micId') });
    check('at rest he listens again', await until(() => page('pretend.open() === 1')));
    powerMonitor.emit('lock-screen');
    check('locking the screen lets go of the microphone', await until(() => page('pretend.open() === 0')));
    powerMonitor.emit('unlock-screen');
    check('and unlocking it brings his ears back', await until(() => page('pretend.open() === 1')));

    fake.heard.push('Hey Rob, open Chrome.');
    const before = seen.length;
    await play('call');
    check('a mistake passes without a word', (await until(() => called === 2 && !talk.active)) && seen.length === before, seen.slice(before).join(' / '));

    talk.emit('prefer', { wakeWord: false });
    check('switched off, the microphone is off', await until(() => page('pretend.open() === 0')));
  } catch (e) {
    check('the script ran to its end', false, e.stack);
  }
  settings.set(was);
  await fake.close();
  console.log(bad ? `${bad} failed` : 'all passed');
  app.exit(bad ? 1 : 0);
};
