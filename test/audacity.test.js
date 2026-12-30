'use strict';
// Audacity, steered from the inside: the switch in its settings, the pipe, the checked steps, and that nothing of the
// user's is touched. With a pretend Audacity everywhere, and with the real one where it is and has a screen.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PassThrough } = require('stream');
const audacity = require('../src/main/craft/audio/audacity');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audacity-test-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
const at = (name) => path.join(dir, name);
const off = async () => false;

/** A WAV file from a function of the time, for each channel. */
function sound(name, seconds, f, { channels = 1, rate = 44100 } = {}) {
  const n = Math.round(seconds * rate), b = Buffer.alloc(44 + n * channels * 2);
  b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(channels, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * channels * 2, 28); b.writeUInt16LE(channels * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * channels * 2, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < channels; c++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, f(i / rate, c))) * 32767), 44 + (i * channels + c) * 2);
  fs.writeFileSync(at(name), b);
  return at(name);
}
const sine = (hz, loud) => (t) => loud * Math.sin(2 * Math.PI * hz * t);

/** Answers like Audacity: an empty line, what it has to say, and how it went. */
class Pretend {
  constructor({ tracks = [], commands, answer = () => undefined } = {}) {
    Object.assign(this, { tracks, answer, heard: [], from: '' });
    this.known = commands || ['TruncateSilence', 'NotchFilter', 'High-passFilter', 'Low-passFilter', 'FilterCurve', 'NyquistPrompt', 'LoudnessNormalization', 'Normalize', 'Amplify', 'FadeIn', 'FadeOut', 'CrossfadeTracks', 'CrossfadeClips', 'AutoDuck', 'NoiseReduction', 'Compressor', 'Limiter'].map((id) => ({ id, params: [] }));
    const writer = new PassThrough(), reader = new PassThrough();
    writer.on('data', async (d) => {
      const command = String(d).replace(/\r?\n\0?$/, '');
      this.heard.push(command);
      const a = (await this.answer(command, this)) ?? this.does(command);
      if (a !== null) for (const bit of `\n${a}`.match(/[^]{1,7}/g)) reader.write(bit); // in small pieces, as it may come
    });
    this.pipe = new audacity.Pipe({ streams: { writer, reader } });
  }
  does(c) {
    const ok = '\nBatchCommand finished: OK\n\n', file = /Filename="([^"]+)"/.exec(c)?.[1];
    if (/^GetInfo: Type=Tracks/.test(c)) return JSON.stringify(this.tracks) + ok;
    if (/^GetInfo: Type=Commands/.test(c)) return JSON.stringify(this.known) + ok;
    if (/^Import2/.test(c)) { this.from = file; this.tracks.push({ name: path.basename(file).replace(/\.\w+$/, ''), kind: 'wave', start: 0, end: 10, channels: 1 }); }
    if (/^RemoveTracks/.test(c)) this.tracks.splice(0, /Mode=Set/.test(this.heard.at(-2)) ? 1 : 99);
    if (/^NewMonoTrack/.test(c)) this.tracks.push({ name: 'Audio Track', kind: 'wave', start: 0, end: 0, channels: 1 });
    if (/^SetTrackStatus: Name=/.test(c)) this.tracks.at(-1).name = /"([^"]+)"/.exec(c)[1];
    if (/^(?:Export2|SaveCopy)/.test(c)) if (this.from) fs.copyFileSync(this.from, file); else fs.writeFileSync(file, 'x');
    if (/^GetPreference/.test(c)) return '6' + ok;
    return ok;
  }
}
const start = async (o) => { const p = new Pretend(o); await p.pipe.connect(); return p; };

test('the switch changes only its own lines, keeps the settings from before, and can be taken back', async () => {
  const cfg = at('audacity.cfg'), module = at('mod-script-pipe.so');
  fs.writeFileSync(module, 'x');
  fs.utimesSync(module, new Date(2024, 3, 5, 6, 22, 31), new Date(2024, 3, 5, 6, 22, 31));
  const old = 'PrefsVersion=1.1.1r1\r\n[Module]\r\nmod-mp3=1\r\nmod-script-pipe=4\r\n[ModulePath]\r\nmod-mp3=C:\\\\x\\\\mod-mp3.dll\r\n[ModuleDateTime]\r\nmod-mp3=2024-04-05T06:22:31\r\n[Recent]\r\n1=mod-script-pipe=4\r\n';
  fs.writeFileSync(cfg, old);
  assert.equal(audacity.moduleOn({ exe: '', cfg, module }), 'new');
  await assert.rejects(audacity.switchOn({ exe: '', cfg, module, running: async () => true }), /close Audacity first/);
  assert.equal(fs.readFileSync(cfg, 'utf8'), old);
  assert.equal(await audacity.switchOn({ exe: '', cfg, module, running: off }), 'on');
  const now = fs.readFileSync(cfg, 'utf8');
  assert.equal(now, old.replace('pipe=4\r\n[ModulePath]', 'pipe=1\r\n[ModulePath]').replace('mp3.dll\r\n', `mp3.dll\r\nmod-script-pipe=${module.replace(/\\/g, '\\\\')}\r\n`).replace('31\r\n[Recent]', '31\r\nmod-script-pipe=2024-04-05T06:22:31\r\n[Recent]'));
  assert.equal(fs.readFileSync(`${cfg}.before-bob`, 'utf8'), old);
  fs.utimesSync(module, new Date(), new Date()); // Audacity was updated: it would leave the module off now
  assert.equal(audacity.moduleOn({ exe: '', cfg, module }), 'new');
  await audacity.switchOn({ exe: '', cfg, module, running: off });
  assert.equal(await audacity.switchOff({ exe: '', cfg, running: off }), 'off');
  assert.equal(audacity.moduleOn({ exe: '', cfg, module }), 'off');
  assert.equal(fs.readFileSync(`${cfg}.before-bob`, 'utf8'), old, 'the oldest stays');
});

test('an Audacity without the module, and one that never ran', async () => {
  const exe = at('Audacity.exe'), cfg = at('none/audacity.cfg');
  fs.writeFileSync(exe, '');
  assert.equal(audacity.moduleOn({ exe, cfg }), 'none');
  await assert.rejects(audacity.switchOn({ exe, cfg, running: off }), /can’t be steered/);
  await assert.rejects(audacity.open({ file: exe, cfg, running: off, names: { to: at('no'), from: at('no') } }), (e) => e.none && /can’t be steered/.test(e.message));
  const module = at('m.so');
  fs.writeFileSync(module, '');
  assert.equal(await audacity.switchOn({ exe, cfg, module, running: off }), 'on');
  assert.match(fs.readFileSync(cfg, 'utf8'), /^\[Module\]\r?\nmod-script-pipe=1\r?\n\[ModulePath\]/m);
});

test('it is asked before the connection is switched on, and a crash is left to the user', async () => {
  const home = at('app'), exe = path.join(home, 'Audacity.exe'), cfg = path.join(home, 'audacity.cfg'), asked = [];
  fs.mkdirSync(path.join(home, 'modules'), { recursive: true });
  fs.writeFileSync(exe, '');
  fs.writeFileSync(path.join(home, 'modules', `mod-script-pipe${process.platform === 'win32' ? '.dll' : '.so'}`), '');
  const how = { file: exe, cfg, running: off, names: { to: at('no'), from: at('no') } };
  await assert.rejects(audacity.open(how), (e) => e.module === 'new');
  await assert.rejects(audacity.open({ ...how, ask: async (q) => { asked.push(q); return false; } }), (e) => e.module === 'new');
  assert.deepEqual(asked, [audacity.QUESTION]);
  assert.ok(!fs.existsSync(cfg));
  await audacity.switchOn({ exe, cfg, running: off });
  fs.appendFileSync(cfg, `[ActiveProjects]\n1=${exe.replace(/\\/g, '\\\\')}\n`);
  await assert.rejects(audacity.open(how), (e) => e.rescue);
});

test('the pipe: one command at a time, answers in pieces, what failed, what takes too long and what is stopped', async () => {
  const go = [], p = await start({ answer: (c) => (/^Slow/.test(c) ? new Promise((r) => go.push(() => r('late one\nBatchCommand finished: OK\n\n'))) : /^Bad/.test(c) ? 'Your batch command of Bad was not recognized.\nBatchCommand finished: Failed!\n\n' : undefined) });
  assert.deepEqual(await Promise.all([p.pipe.tracks(), p.pipe.tracks()]), [[], []]);
  await assert.rejects(p.pipe.say('Bad: a=1'), (e) => e.failed && /not recognized/.test(e.message));
  await assert.rejects(p.pipe.say('Slow:', { ms: 40 }), (e) => e.late && /waiting for an answer/.test(e.message));
  const next = p.pipe.tracks();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(p.heard.filter((c) => /Tracks/.test(c)).length, 2, 'the next one waits until the slow one is through');
  go.shift()();
  assert.deepEqual(await next, []);
  const stop = new AbortController(), slow = p.pipe.say('Slow:', { signal: stop.signal });
  setTimeout(() => stop.abort(), 20);
  await assert.rejects(slow, /stopped/);
  go.shift()();
  assert.deepEqual(await p.pipe.tracks(), []);
  await assert.rejects(p.pipe.say('One:\nTwo:'), /not a command/);
  await assert.rejects(p.pipe.say(`X: ${'a'.repeat(1200)}`), /not a command/);
  const cut = p.pipe.say('Slow:');
  await new Promise((r) => setTimeout(r, 10));
  p.pipe.close();
  await assert.rejects(cut, (e) => e.gone);
});

test('the list of commands is understood on Windows too, where it has bare backslashes in it', async () => {
  const p = await start({ answer: (c) => (/Commands/.test(c) ? '[ { "id":"Export2", "params":\n [ { "key":"Filename", "default":"C:\\Users\\bob\\new.wav" } ] } ]\nBatchCommand finished: OK\n\n' : undefined) });
  assert.equal((await p.pipe.commands()).get('Export2')[0].default, 'C:\\Users\\bob\\new.wav');
});

test('whatever is not on the list is refused before anything is sent', async () => {
  const p = await start(), file = sound('in.wav', 1, sine(440, 0.3)), out = { wav: at('out.wav') };
  const wrong = [
    [{ do: 'exec', command: 'Exit:' }], [{ do: 'constructor' }], [null], 'silence', [{ do: 'gain' }], [{ do: 'gain', db: '3' }], [{ do: 'gain', db: NaN }], [{ do: 'gain', db: 99 }], [{ do: 'gain', db: 1, Command: '"' }],
    [{ do: 'cut', parts: [] }], [{ do: 'cut', parts: [{ from: 3, to: 2 }] }], [{ do: 'cut', parts: [{ from: 1, to: 3 }, { from: 2, to: 4 }] }], [{ do: 'cut', parts: [{ from: 1 }] }], [{ do: 'silence', min: 0.3, keep: 0.5 }],
    [{ do: 'hum', base: 55 }], [{ do: 'highpass', slope: 7 }], [{ do: 'eq', points: [{ hz: 200, db: 1 }, { hz: 100, db: 1 }] }], [{ do: 'duck', file: 'music.wav' }], [{ do: 'duck', file: __filename }], [{ do: 'noise', from: 1, to: 1.1 }],
    [{ do: 'noise', from: 1, to: 2 }, { do: 'noise', from: 1, to: 2 }], [{ do: 'chapters', list: [{ at: 1, text: '' }] }], Array(61).fill({ do: 'loudness' }),
  ];
  for (const steps of wrong) {
    assert.ok(audacity.check(steps).length, JSON.stringify(steps)?.slice(0, 80));
    await assert.rejects(audacity.play({ file, steps, out, pipe: p.pipe }), (e) => e.mend === true);
  }
  for (const more of [{ out: {} }, { out: { wav: at('out.mp3') } }, { out: { wav: file } }, { out: { ...out, exe: at('x.exe') } }, { file: __filename }, { file: at('no.wav') }, { tags: { evil: 'x' } }]) await assert.rejects(audacity.play({ file, out, pipe: p.pipe, ...more }), (e) => e.mend === true);
  assert.deepEqual(p.heard, []);
  assert.deepEqual(audacity.check([{ do: 'silence' }, { do: 'cut', parts: [{ from: 1, to: 2 }] }, { do: 'hum' }, { do: 'loudness', lufs: -14 }, { do: 'chapters', list: [{ at: 0, text: 'Start' }] }]), []);
});

test('the steps become exact commands, on a copy, and the window is empty again', async () => {
  const p = await start(), file = sound('voice.wav', 10, sine(440, 0.3)), was = fs.readFileSync(file);
  const made = await audacity.play({ file, pipe: p.pipe, out: { wav: at('a/out.wav'), aup3: at('a/out.aup3'), labels: at('a/marks.txt') }, tags: { title: 'Bees "&" é' }, steps: [
    { do: 'chapters', list: [{ at: 5, text: 'Two "b"' }, { at: 1, text: 'One' }] }, { do: 'cut', parts: [{ from: 1, to: 2 }, { from: 6, to: 10 }] }, { do: 'hum', harmonics: 2 }, { do: 'eq', points: [{ hz: 100, db: -6 }, { hz: 1000, db: 1.5 }] }, { do: 'compress', makeup: 6 }, { do: 'loudness' }, { do: 'fadeout', seconds: 2 }] });
  const sent = p.heard.slice(p.heard.findIndex((c) => /^Import2/.test(c))).filter((c) => !/^GetInfo|^Import2|^RemoveTracks/.test(c));
  assert.deepEqual(sent.slice(0, 7), ['SetProject: Rate=44100', 'Select: Start=6 End=10 RelativeTo=ProjectStart Track=0 TrackCount=1 Mode=Set', 'Delete:',
    'Select: Start=1.005 End=1.995 RelativeTo=ProjectStart Track=0 TrackCount=1 Mode=Set', 'SplitDelete:', 'Select: Start=0.995 End=2.005 RelativeTo=ProjectStart Track=0 TrackCount=1 Mode=Set', 'CrossfadeClips:']);
  for (const c of ['NotchFilter: FREQUENCY=100 Q=16.666667', 'FilterCurve: f0="100" v0="-6" f1="1000" v1="1.5" FilterLength=8191 InterpolateLin=0 InterpolationMethod="B-spline"', 'Amplify: Ratio=1.995262 AllowClipping=1',
    'LoudnessNormalization: StereoIndependent=0 LUFSLevel=-19 RMSLevel=-20 DualMono=0 NormalizeTo=0', 'Select: Start=8 End=10 RelativeTo=ProjectStart Track=0 TrackCount=1 Mode=Set', 'SetLabel: Label=1 Text="Two ’b’" Start=5 End=5 Selected=0']) assert.ok(sent.includes(c), c);
  assert.deepEqual(made.files.map((f) => path.basename(f.path)), ['out.wav', 'out.aup3', 'marks.txt']);
  assert.equal(fs.readFileSync(at('a/marks.txt'), 'utf8'), '1.000000\t1.000000\tOne\n5.000000\t5.000000\tTwo "b"\n');
  assert.equal(made.facts.seconds, 10);
  assert.match(made.notes.join(), /-19 LUFS/);
  assert.ok(!p.heard.join().includes(file), 'Audacity never hears of the original');
  assert.deepEqual(fs.readFileSync(file), was);
  assert.deepEqual(p.tracks, []);
});

test('newer versions name the values of compressor and limiter differently', async () => {
  const params = (l) => l.map((key) => ({ key, type: 'double' }));
  const p = await start({ commands: [{ id: 'Compressor', params: params(['thresholdDb', 'makeupGainDb', 'kneeWidthDb', 'compressionRatio', 'lookaheadMs', 'attackMs', 'releaseMs']) }, { id: 'Limiter', params: params(['thresholdDb', 'makeupTargetDb', 'kneeWidthDb', 'lookaheadMs', 'releaseMs']) }] });
  await audacity.play({ file: sound('n.wav', 1, sine(440, 0.3)), pipe: p.pipe, out: { wav: at('n2.wav') }, steps: [{ do: 'compress', threshold: -24 }, { do: 'limit', ceiling: -2 }] });
  assert.ok(p.heard.includes('Compressor: thresholdDb=-24 makeupGainDb=0 kneeWidthDb=5 compressionRatio=3 lookaheadMs=5 attackMs=10 releaseMs=150'));
  assert.ok(p.heard.includes('Limiter: thresholdDb=-2 makeupTargetDb=-2 kneeWidthDb=0 lookaheadMs=5 releaseMs=50'));
  await assert.rejects(audacity.play({ file: at('n.wav'), pipe: p.pipe, out: { wav: at('n2.wav') }, steps: [{ do: 'hum' }] }), (e) => e.without === 'NotchFilter' && !e.mend);
});

test('a project of the user is never touched', async () => {
  const file = sound('u.wav', 1, sine(440, 0.3)), theirs = { name: 'My song', kind: 'wave', start: 0, end: 5, channels: 2 }, out = { wav: at('u2.wav') };
  const there = await start({ tracks: [theirs] });
  await assert.rejects(audacity.play({ file, out, steps: [{ do: 'loudness' }], pipe: there.pipe }), (e) => e.yours);
  assert.ok(there.heard.every((c) => /^GetInfo/.test(c)));
  // They open another one while he works: from there on nothing is changed any more.
  const later = await start({ answer: (c, me) => { if (/^NotchFilter/.test(c)) me.tracks = [theirs]; } });
  await assert.rejects(audacity.play({ file, out, steps: [{ do: 'hum' }, { do: 'gain', db: 2 }], pipe: later.pipe }), (e) => e.yours && /Another project/.test(e.message));
  assert.ok(later.heard.slice(later.heard.findIndex((c) => /^NotchFilter/.test(c)) + 1).every((c) => /^GetInfo/.test(c)));
  assert.deepEqual(later.tracks, [theirs]);
});

test('Audacity’s first window is left to the user, and the work begins when it is answered', async () => {
  const file = sound('w.wav', 1, sine(440, 0.3)), out = { wav: at('w2.wav') }, no = 'Could not export to WAV format!\nBatchCommand finished: Failed!\n\n', told = [];
  let left = 2;
  const p = await start({ answer: (c) => (/^Export2.*bob-ready/.test(c) && left-- > 0 ? no : undefined) });
  await audacity.play({ file, out, steps: [], pipe: p.pipe, step: (t) => told.push(t) });
  assert.equal(told.filter((t) => /window of its own/.test(t)).length, 1);
  assert.ok(p.heard.findIndex((c) => /^Import2/.test(c)) > p.heard.findLastIndex((c) => /bob-ready\.wav/.test(c)), 'no file is opened before');
  assert.deepEqual(p.tracks, []);
  const never = await start({ answer: (c) => (/^Export2/.test(c) ? no : undefined) });
  await assert.rejects(audacity.play({ file, out, steps: [], pipe: never.pipe, patience: 0 }), (e) => e.asks && /window of its own/.test(e.message));
  assert.ok(!never.heard.some((c) => /^Import2/.test(c)) && !never.tracks.length);
});

test('whose fault it is: the file or Audacity', async () => {
  const file = sound('f.wav', 1, sine(440, 0.3)), out = { wav: at('f2.wav') };
  const no = 'It went wrong\nBatchCommand finished: Failed!\n\n';
  const cannot = await start({ answer: (c) => (/^Import2.*\.wav/.test(c) ? no : undefined) });
  await assert.rejects(audacity.play({ file, out, pipe: cannot.pipe }), (e) => e.mend && /can’t read/.test(e.message));
  const broken = await start({ answer: (c) => (/^Amplify/.test(c) ? no : undefined) });
  await assert.rejects(audacity.play({ file, out, steps: [{ do: 'gain', db: 1 }], pipe: broken.pipe }), (e) => !e.mend && /went wrong/.test(e.message));
  assert.deepEqual(broken.tracks, []);
  const p = await start();
  await assert.rejects(audacity.play({ file, out, steps: [{ do: 'cut', parts: [{ from: 8, to: 30 }] }], pipe: p.pipe }), (e) => e.mend && /only 10 s/.test(e.message));
});

test('it measures by itself: length, loudness and peak', async () => {
  const m = await audacity.measure(sound('m.wav', 5, sine(997, 0.1), { channels: 2, rate: 48000 }), { from: 1, to: 2 });
  assert.equal(m.seconds, 5);
  assert.ok(Math.abs(m.lufs - -20) < 0.2, `${m.lufs}`); // -20 dBFS at 997 Hz in both is -20 LUFS
  assert.ok(Math.abs(m.peak - -20) < 0.1 && Math.abs(m.part - -23) < 0.1);
  assert.equal((await audacity.measure(sound('q.wav', 2, () => 0))).lufs, null);
  assert.equal(await audacity.measure(__filename), null);
});

/* ---- The real one, where there is one ---- */

const exe = audacity.places.linux.find((f) => fs.existsSync(f));
test('the real Audacity does it', { skip: process.platform === 'win32' || !exe || !process.env.DISPLAY ? 'no Audacity with a screen here' : false, timeout: 180000 }, async (t) => {
  if (await audacity.running()) return t.skip('it is open already');
  const noise = (() => { let x = 1; return () => ((x = (x * 16807) % 2147483647) / 2147483647) * 2 - 1; })();
  const speech = (s) => (s % 6 < 3 ? 0.25 * Math.sin(2 * Math.PI * 220 * s) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * s)) : 0), clean = sound('clean.wav', 12, speech), music = sound('music.wav', 5, sine(1000, 0.3), { channels: 2 });
  const dirty = sound('dirty.wav', 12, (s) => speech(s) + 0.01 * noise()), hum = sound('hum.wav', 12, (s) => speech(s) + 0.05 * Math.sin(2 * Math.PI * 50 * s) + 0.02 * Math.sin(2 * Math.PI * 100 * s));
  let asked = 0;
  const pipe = await audacity.open({ ask: async () => ++asked });
  try {
    assert.equal(asked, 1);
    const go = (file, steps, out, more) => audacity.play({ file, steps, out: { wav: at(out) }, pipe, ...more }), level = async (f, from, to) => (await audacity.measure(at(f), { from, to })).part;
    const cut = await go(dirty, [{ do: 'noise', from: 3.5, to: 5.5, amount: 18 }, { do: 'silence', min: 0.6, keep: 0.5 }, { do: 'loudness' }], '1.wav', { out: { wav: at('1.wav'), mp3: at('1.mp3'), aup3: at('1.aup3') }, tags: { title: 'Bees é' } });
    assert.ok(Math.abs(cut.facts.LUFS - -19) <= 0.5 && Math.abs(cut.facts.seconds - 7) < 0.15, JSON.stringify(cut.facts));
    assert.ok(fs.readFileSync(at('1.mp3')).includes(Buffer.from('TIT2')));
    await go(dirty, [{ do: 'noise', from: 3.5, to: 5.5, amount: 18 }], '2.wav'); // a second profile, which needs a fresh start
    assert.ok((await level('dirty.wav', 4, 5)) - (await level('2.wav', 4, 5)) > 14);
    await go(hum, [{ do: 'hum' }], '3.wav');
    assert.ok((await level('hum.wav', 4, 5)) - (await level('3.wav', 4, 5)) > 20);
    const under = await go(clean, [{ do: 'duck', file: music, amount: 14, gain: 0 }], '4.wav');
    assert.equal(under.facts.channels, 2);
    const short = await go(music, [{ do: 'cut', parts: [{ from: 1, to: 2 }] }, { do: 'join', file: clean, crossfade: 1 }, { do: 'loudness' }], '5.wav');
    assert.ok(Math.abs(short.facts.seconds - 15) < 0.05 && Math.abs(short.facts.LUFS - -16) <= 0.5, JSON.stringify(short.facts));
    assert.deepEqual(await pipe.tracks(), []);
  } finally { await pipe.quit(); }
  assert.equal(await audacity.running(), false);
});
