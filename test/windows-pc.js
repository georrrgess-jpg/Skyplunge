'use strict';
// The switches of a real Windows PC: its volume mixer, sound outputs, night light, Recycle Bin and what it says
// about itself. A PC in the cloud has no speakers and no radios, so there it only has to say so and not fall over.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const mixer = require('../src/main/pc/mixer');
const hw = require('../src/main/pc/hardware');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};
const timed = async (fn) => {
  const at = performance.now(), got = await fn();
  return [got, Math.round(performance.now() - at)];
};
/** Six seconds of a quiet tone, so that there is a program that makes a sound. */
function tone(file) {
  const n = 44100 * 6, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(44100, 24); b.writeUInt32LE(88200, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(800 * Math.sin(i / 16)), 44 + i * 2);
  fs.writeFileSync(file, b);
}

module.exports = async ({ app, talk, parts, wake, settings }) => {
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 58000);
  const errors = [];
  for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (x) => errors.push(x?.stack || String(x)));
  let player = null;
  try {
    settings.set({ onboarded: true });
    await wake({ keyboard: true });
    check('his own process has a name', mixer.exeOf(process.pid).length > 0, mixer.exeOf(process.pid));
    const [outs, ms] = await timed(() => mixer.outputs());
    check('the sound outputs are listed', outs === null || outs.every((d) => d.id && d.name), outs ? `${outs.map((d) => `${d.name}${d.on ? ' *' : ''}`).join(', ') || 'none'}; ${ms} ms` : 'no sound on this PC');
    const [near, look] = await timed(() => mixer.around(mixer.exeOf));
    check('what plays and who has a microphone is told, or that there is no sound here', near === null || (Array.isArray(near.plays) && Array.isArray(near.listens)), `${JSON.stringify(near)}; ${look} ms`);
    parts.ears.look();
    check('and with that he knows what goes on around them', !talk.ears.room().call, JSON.stringify(talk.ears.room()));
    if (outs?.length) {
      const wav = path.join(os.tmpdir(), 'bob-tone.wav');
      tone(wav);
      player = spawn('powershell.exe', ['-NoProfile', '-Command', `(New-Object Media.SoundPlayer '${wav}').PlaySync()`], { windowsHide: true, stdio: 'ignore' });
      let p = null;
      for (let i = 0; i < 40 && !p; i++) await sleep(100), (p = mixer.programs(mixer.exeOf)?.find((x) => x.exe === 'powershell'));
      check('a program that plays is in the mixer', p, JSON.stringify(mixer.programs(mixer.exeOf)));
      if (p) {
        const heard = mixer.around(mixer.exeOf)?.plays.find((x) => x.exe === 'powershell');
        check('and how loud it is', heard && heard.peak > 0 && heard.peak < 1, JSON.stringify(heard));
        const [set, took] = await timed(() => mixer.setProgram(['powershell'], mixer.exeOf, { level: 30 }));
        check('its volume alone is set', set?.[0]?.level === 30 && mixer.programs(mixer.exeOf).find((x) => x.exe === 'powershell')?.level === 30, `${took} ms`);
        mixer.setProgram(['powershell'], mixer.exeOf, { mute: true });
        check('and muted', mixer.programs(mixer.exeOf).find((x) => x.exe === 'powershell')?.muted === true);
        mixer.setProgram(['powershell'], mixer.exeOf, { level: 100, mute: false });
      }
      const now = outs.find((d) => d.on);
      if (now) check('the output that is in use can be picked', mixer.useOutput(now.id), now.name);
    }
    const mic = mixer.mic();
    if (mic) {
      mixer.mic(true);
      check('the microphone is muted for all', mixer.mic()?.muted === true);
      mixer.mic(mic.muted);
    }
    const night = await hw.night();
    if (night) {
      check('night light on', (await hw.night(true)) === 'on');
      check('and off', (await hw.night(false)) === 'off');
      if (night === 'on') await hw.night(true);
    } else console.log('SKIP  night light: this Windows keeps nothing about it');
    const [bt, slow] = await timed(() => hw.radio('Bluetooth'));
    check('Bluetooth: on, off or none', ['on', 'off', 'none', null].includes(bt), `${bt}; ${slow} ms`);
    const bin = hw.bin();
    check('the Recycle Bin says how full it is', bin && bin.count >= 0 && bin.size >= 0, JSON.stringify(bin));
    const file = path.join(app.getPath('documents'), `Bob bin ${Date.now()}.txt`);
    fs.writeFileSync(file, 'x'.repeat(5000));
    await require('electron').shell.trashItem(file);
    check('and counts one more after a file went there', hw.bin().count >= (bin?.count || 0) + 1, JSON.stringify(hw.bin()));
    const drives = await hw.drives();
    check('drives with their free space', drives.some((d) => d.drive === 'C' && d.free > 0 && d.size > d.free), JSON.stringify(drives));
    const [heavy, long] = await timed(() => hw.heavy());
    check('the programs that take the most', heavy?.length > 5 && heavy.some((p) => p.bytes > 2 ** 25), `${long} ms, ${heavy?.length}`);
    const wmi = Number(execFileSync('powershell.exe', ['-NoProfile', '-Command', '(Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory'], { windowsHide: true }).toString()) * 1024;
    const m = hw.memory();
    check('memory as Windows counts it', Math.abs(m.size - m.used - wmi) < 2 ** 30, `${Math.round((m.size - m.used) / 2 ** 20)} MB free`);
    const sticks = await hw.sticks();
    check('what is plugged in can be asked', Array.isArray(sticks) && !sticks.some((d) => d.drive === 'C'), JSON.stringify(sticks));
    const specs = await hw.specs();
    check('what is in this PC', /Windows/.test(specs?.windows || '') && specs.processor.length > 3, JSON.stringify(specs));
    check('the network has a name', await hw.network(), JSON.stringify(await hw.network()));
    // Through the front door.
    const said = [];
    talk.on('caption', (c) => c.text && said.push(c.text));
    for (const [text, answer] of [['how much space do i have left', /GB of .* free on C/], ['how long has my pc been on', /been on for/], ["what's using my memory", /memory goes to/], ["don't let the pc sleep for 2 minutes", /for 2 minutes/]]) {
      await talk.submit(text);
      for (let i = 0; i < 100 && !answer.test(said.at(-1) || ''); i++) await sleep(50);
      check(text, answer.test(said.at(-1) || ''), said.at(-1));
    }
    let wants = ''; // Electron tells Windows a moment later
    for (let i = 0; i < 12 && !/DISPLAY:\s*\r?\n\[/.test(wants); i++) i && (await sleep(250)), (wants = execFileSync('powercfg.exe', ['/requests'], { windowsHide: true }).toString());
    check('Windows is told to stay awake', /DISPLAY:\s*\r?\n\[/.test(wants), wants.replace(/\s+/g, ' ').slice(0, 300));
    parts.pc.inside.do_awakeOff();
  } catch (e) {
    check('no error on the way', false, e.stack);
  }
  player?.kill();
  check('nothing was thrown', !errors.length, errors[0] || '');
  clearTimeout(watchdog);
  const failed = results.filter((ok) => !ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  app.exit(failed ? 1 : 0);
};
