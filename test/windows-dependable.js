'use strict';
// Trouble on a real Windows PC, in the real app: his ears fall over, his microphone goes dead, is blocked or comes back,
// the bar crashes while he works, a worker dies, and “why is there no sound?” is answered from what Windows says.
// Start it like the others: BOB_TEST=test/windows-dependable.js BOB_OPENAI_KEY=not-a-real-key
const { start } = require('./fake-openai');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs in the hidden page: a microphone that can be quiet, dead, blocked and gone. */
const PRETEND = () => {
  const ctx = new AudioContext({ sampleRate: 24000 }), room = ctx.createGain(), hiss = ctx.createBufferSource();
  hiss.buffer = ctx.createBuffer(1, 48000, 24000);
  hiss.buffer.getChannelData(0).forEach((_, i, a) => (a[i] = (Math.random() - 0.5) * 0.002));
  hiss.loop = true;
  hiss.connect(room);
  hiss.start();
  const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  window.pretend = { room, blocked: false };
  navigator.mediaDevices.getUserMedia = async (want) => {
    if (want.video) return real(want);
    if (window.pretend.blocked) throw new DOMException('no', 'NotAllowedError');
    const out = ctx.createMediaStreamDestination();
    room.connect(out);
    return out.stream;
  };
};

module.exports = async ({ app, talk, settings, windows, parts, uia, input, wake, rest }) => {
  setTimeout(() => (console.log('FAIL  took too long'), app.exit(1)), 180000);
  let bad = 0;
  const check = (name, ok, more = '') => {
    if (!ok) bad++;
    console.log(`${ok ? 'ok   ' : 'FAIL '} ${name}${more ? ` (${more})` : ''}`);
  };
  const until = async (what, ms = 9000) => {
    for (const end = Date.now() + ms; Date.now() < end && !(await what()); ) await sleep(30);
    return !!(await what());
  };
  const said = [], fake = await start(), { trouble } = parts;
  talk.on('caption', (c) => c.text && said.push(c.text));
  try {
    process.env.BOB_API_BASE = fake.base;
    const page = (code) => windows().capture.webContents.executeJavaScript(code);
    await sleep(2500);
    await page(`(${PRETEND})()`);
    settings.set({ voice: 'off' });
    await wake();
    check('a quiet room is a microphone that works', await until(() => trouble.state.mic === 'ok'), trouble.state.mic);
    await page('pretend.room.gain.value = 0');
    check('one that sends nothing is told', await until(() => said.some((s) => /sends nothing at all/.test(s)), 12000), said.at(-1));
    const bar = () => windows().island.webContents.executeJavaScript('document.getElementById("line").textContent');
    check('and the bar does not say that he listens', await until(async () => /silent/i.test(await bar())), await bar());
    await page('pretend.room.gain.value = 1');
    check('and that it works again', await until(() => said.includes('I can hear you again.')));

    // His ears fall over in the middle of it.
    windows().capture.webContents.forcefullyCrashRenderer();
    check('the hidden page is back by itself', await until(async () => !!(await page('typeof bobApi').catch(() => '')), 15000));
    windows().island.webContents.forcefullyCrashRenderer();
    check('and so is the bar', await until(async () => !!(await bar().catch(() => '')), 15000), await bar().catch((e) => e.message));

    // What Windows says about the sound.
    const out = await uia.sound(), mike = await uia.sound(true);
    console.log(`     speakers ${JSON.stringify(out)}, microphone ${JSON.stringify(mike)}`);
    said.length = 0;
    talk.submit('Why is there no sound?');
    check('“why is there no sound?” is answered without the model', await until(() => said.length > 0), said[0]);

    // A worker that dies.
    const { worker } = uia;
    await worker.terminate();
    check('a dead worker is replaced', await until(() => uia.worker !== worker && uia.ready));

    check('an own window is within reach', input.blocked() === '', input.blocked());
    rest();
  } catch (e) {
    check('the script ran to its end', false, e.stack);
  }
  settings.set({ voice: 'natural' });
  await fake.close();
  console.log(bad ? `${bad} failed` : 'all passed');
  app.exit(bad ? 1 : 0);
};
