'use strict';
// Tries src/main/craft/audio/audacity.js with a real Audacity on a real Windows: switches its connection on, starts it,
// cleans, cuts and mixes a spoken voice, and measures what came out with a reader of its own. See .github/workflows/programs.yml.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const audacity = require('../../src/main/craft/audio/audacity');

const out = path.resolve('test-output');
fs.mkdirSync(out, { recursive: true });
const at = (name) => path.join(out, name);
const left = () => fs.readdirSync(os.tmpdir()).filter((f) => /^bob-audio-|^bob-audacity-/.test(f)), before = left(); // of a run that was ended
let bad = 0;
const is = (ok, what, more = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}  ${more}`); };
const db = (x) => Math.round(20 * Math.log10(Math.max(x, 1e-7)) * 10) / 10;

/** @returns { rate, tracks: [numbers from -1 to 1] } */
function read(file) {
  const b = fs.readFileSync(file);
  let at = 12, f = null;
  for (; at < b.length; at += 8 + b.readUInt32LE(at + 4) + (b.readUInt32LE(at + 4) & 1)) {
    const id = b.toString('latin1', at, at + 4);
    if (id === 'fmt ') f = { channels: b.readUInt16LE(at + 10), rate: b.readUInt32LE(at + 12), bits: b.readUInt16LE(at + 22) };
    if (id === 'data') break;
  }
  const wide = f.bits / 8, n = Math.floor(Math.min(b.readUInt32LE(at + 4), b.length - at - 8) / wide / f.channels), tracks = Array.from({ length: f.channels }, () => new Float32Array(n));
  for (let i = 0; i < n; i++) for (let c = 0; c < f.channels; c++) tracks[c][i] = b.readIntLE(at + 8 + (i * f.channels + c) * wide, wide) / 2 ** (f.bits - 1);
  return { ...f, tracks, seconds: n / f.rate };
}
function save(name, rate, tracks) {
  const n = tracks[0].length, c = tracks.length, b = Buffer.alloc(44 + n * c * 2);
  b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(c, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * c * 2, 28); b.writeUInt16LE(c * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * c * 2, 40);
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, tracks[k][i])) * 32767), 44 + (i * c + k) * 2);
  fs.writeFileSync(at(name), b);
  return at(name);
}
const level = (w, from, to, t = 0) => { let s = 0; const a = Math.round(from * w.rate), z = Math.min(w.tracks[t].length, Math.round(to * w.rate)); for (let i = a; i < z; i++) s += w.tracks[t][i] ** 2; return db(Math.sqrt(s / Math.max(1, z - a))); };
const tone = (w, hz, from, to) => { let a = 0, b = 0, n = 0; for (let i = Math.round(from * w.rate); i < to * w.rate; i++, n++) { a += w.tracks[0][i] * Math.cos(2 * Math.PI * hz * i / w.rate); b += w.tracks[0][i] * Math.sin(2 * Math.PI * hz * i / w.rate); } return db(2 * Math.hypot(a, b) / n); };
/** The longest stretches below a level. */
function pauses(w, below, least = 0.3) { const l = [], hop = 0.01; let from = -1; for (let t = 0; t + hop <= w.seconds; t += hop) { if (level(w, t, t + hop) < below) { if (from < 0) from = t; } else { if (from >= 0 && t - from >= least) l.push([from, t]); from = -1; } } return l; }
const picture = (name) => { try { execFileSync('powershell.exe', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${at(name)}')`], { timeout: 30000 }); } catch (e) { console.log('no picture:', e.message.split('\n')[0]); } };
const lines = (cfg) => { try { return fs.readFileSync(cfg, 'utf8').split(/\r?\n/).filter((l) => /mod-script-pipe|^mod-mp3|ActiveProj|^\d+=/i.test(l)).join('\n   '); } catch (e) { return e.code; } };

/** What stands in Audacity's windows, for whoever reads the log, and presses OK or No there so that the rest can still be tried. */
const windows = () => { try { return execFileSync('powershell.exe', ['-NoProfile', '-Command', `Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes; Add-Type -Namespace Bob -Name Press -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);'; $A=[System.Windows.Automation.AutomationElement]; $T=[System.Windows.Automation.TreeScope]; foreach($p in Get-Process Audacity){ $c=New-Object System.Windows.Automation.PropertyCondition($A::ProcessIdProperty,$p.Id); foreach($w in $A::RootElement.FindAll($T::Children,$c)){ foreach($d in @($w)+@($w.FindAll($T::Children,$c)|?{$_.Current.ControlType.ProgrammaticName -match 'Window'})){ $k=$d.FindAll($T::Children,$c); '['+$d.Current.Name+'] '+(($k|%{$_.Current.Name}|select -First 14) -join ' / '); foreach($b in $k){ if($b.Current.Name -match '^(OK|No|Skip|Accept & continue)$'){ 'pressing '+$b.Current.Name; [Bob.Press]::PostMessage([IntPtr]$b.Current.NativeWindowHandle,0xF5,[IntPtr]0,[IntPtr]0); break } } } } }`], { timeout: 40000 }).toString().trim(); } catch (e) { return e.message.slice(0, 300); } };
const real = audacity.Pipe.prototype.say;
let seen = 0;
audacity.Pipe.prototype.say = function (command, o) {
  const from = Date.now(), slow = setTimeout(() => { if (seen++ < 8) console.log(`    no answer yet to: ${command.slice(0, 200)}\n${windows()}`); }, 9000);
  return real.call(this, command, { ...o, ms: Math.min(o?.ms || 60000, 40000) }).finally(() => { clearTimeout(slow); if (Date.now() - from > 3000) console.log(`    ${Date.now() - from} ms for ${command.slice(0, 120)}`); });
};

(async () => {
  const v = read(at('voice.wav')), n = v.tracks[0].length, gap = pauses(v, -60, 2);
  let x = 1;
  const hiss = () => ((x = (x * 16807) % 2147483647) / 2147483647) * 2 - 1, loud = Math.max(...Array.from({ length: Math.ceil(n / 1000) }, (_, i) => Math.max(...v.tracks[0].subarray(i * 1000, i * 1000 + 1000).map(Math.abs))));
  const voice = v.tracks[0].map((s) => s / loud * 0.4), q = [gap[0][0] + 0.4, gap[0][1] - 0.4];
  console.log(`voice ${v.seconds.toFixed(2)} s, pauses ${JSON.stringify(gap.map((g) => g.map((t) => +t.toFixed(2))))}`);
  const clean = save('clean.wav', v.rate, [voice]), noisy = save('noisy é.wav', v.rate, [voice.map((s) => s + 0.012 * hiss())]);
  const hum = save('hum.wav', v.rate, [voice.map((s, i) => s + 0.05 * Math.sin(2 * Math.PI * 50 * i / v.rate) + 0.02 * Math.sin(2 * Math.PI * 100 * i / v.rate))]);
  const music = save('music.wav', v.rate, [330, 331].map((hz) => new Float32Array(6 * v.rate).map((_, i) => 0.3 * Math.sin(2 * Math.PI * hz * i / v.rate))));

  const cfg = audacity.cfgOf();
  console.log('settings', cfg, audacity.moduleOn());
  let asked = 0, t = Date.now(), pipe;
  try {
    pipe = await audacity.open({ ask: async (question) => { asked++; console.log('asked:', question); return true; } });
  } catch (e) {
    // The very first start asks for the language and such, before anything else.
    console.log('first start:', e.message, Object.keys(e).join());
    picture('first-start.png');
    console.log('  ', lines(cfg));
    is(false, 'opens at the first start');
    execFileSync('taskkill.exe', ['/IM', 'Audacity.exe', '/F'], { stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 3000));
    pipe = await audacity.open({ ask: async () => true });
  }
  is(true, 'opened', `${Date.now() - t} ms, asked ${asked} times`);
  console.log('  ', lines(cfg));
  is(audacity.moduleOn() === 'on', 'the module is on', audacity.moduleOn());
  picture('open.png');
  const go = async (what, file, steps, name, more = {}) => {
    const from = Date.now();
    try {
      const made = await audacity.play({ file, steps, pipe, ...more, out: { wav: at(name), ...more.out } });
      console.log(`      ${what}: ${Date.now() - from} ms ${JSON.stringify(made.facts)} ${made.notes.join(' | ')}`);
      return read(at(name));
    } catch (e) {
      is(false, what, `${e.message} [${Object.keys(e).join()}]`);
      picture(`fail-${name}.png`);
      if (e.late || e.asks) { console.log('   ', (() => { try { return windows(); } catch { return ''; } })()); throw e; } // a window in the way spoils all the rest too
      return null;
    }
  };
  const known = await pipe.commands(); // so the noise after it needs a fresh start already
  for (const id of ['Compressor', 'LegacyCompressor', 'Limiter', 'LegacyLimiter', 'NoiseReduction', 'LoudnessNormalization', 'Export2']) console.log('  ', id, JSON.stringify(known.get(id)?.map((p) => p.key)));

  // A new Audacity shows windows of its own first. Bob leaves them to the user, who is played here.
  const user = setInterval(() => { const seen = windows(); if (/pressing/.test(seen)) console.log(`    the user answers: ${seen.replace(/\s+/g, ' ').slice(0, 300)}`); }, 4000);
  const first = await go('first windows', clean, [], 'first.wav', { step: (t) => console.log(`      ${t}`) });
  clearInterval(user);
  is(!!first, 'waits for the first windows and goes on');
  if (!first) process.exit(1);

  const files = { mp3: at('noise.mp3'), aup3: at('noise.aup3') };
  let w = await go('noise', noisy, [{ do: 'noise', from: q[0], to: q[1], amount: 18 }], 'noise.wav', { out: files, tags: { title: 'Bees é', artist: 'Bob' } });
  if (w) { const a = level(read(noisy), ...q), b = level(w, ...q); is(a - b > 14, 'noise reduction', `${a} -> ${b} dB in the pause`); is(fs.readFileSync(files.mp3).includes('TIT2') && fs.statSync(files.aup3).size > 50000, 'MP3 with its title, and a project'); }
  w = await go('silence', clean, [{ do: 'silence', min: 0.7, keep: 0.5, threshold: -50 }], 'silence.wav');
  if (w) { const p = pauses(w, -50, 0.45), most = Math.max(0, ...p.map(([a, b]) => b - a)); is(p.length >= 1 && Math.abs(most - 0.5) < 0.08, 'pauses', `longest ${most.toFixed(2)} s, ${v.seconds.toFixed(2)} -> ${w.seconds.toFixed(2)} s`); }
  w = await go('hum', hum, [{ do: 'hum' }], 'hum-out.wav');
  if (w) for (const hz of [50, 100]) { const a = tone(read(hum), hz, ...q), b = tone(w, hz, ...q); is(a - b >= 20, `hum ${hz} Hz`, `${a} -> ${b} dB`); }
  w = await go('loudness', noisy, [{ do: 'highpass', hz: 80 }, { do: 'eq', points: [{ hz: 100, db: -3 }, { hz: 300, db: 0 }, { hz: 3000, db: 3 }, { hz: 10000, db: 0 }] }, { do: 'compress', threshold: -24, ratio: 3 }, { do: 'deess' }, { do: 'loudness' }], 'loud.wav');
  if (w) { const m = await audacity.measure(at('loud.wav')); is(Math.abs(m.lufs + 19) <= 0.5 && m.peak <= -0.8, 'mono loudness', `${m.lufs} LUFS, peak ${m.peak}`); }
  w = await go('compress', clean, [{ do: 'compress', threshold: -30, ratio: 6 }], 'comp.wav');
  if (w) { const a = Math.max(...pauseless(read(clean))), b = Math.max(...pauseless(w)); is(a - b > 3, 'compressor', `loudest part ${a} -> ${b} dB`); }
  w = await go('limit', clean, [{ do: 'gain', db: 6 }, { do: 'limit', ceiling: -6 }], 'limit.wav');
  if (w) { const m = await audacity.measure(at('limit.wav')); is(m.peak <= -5.9 && m.peak > -7, 'limiter', `peak ${m.peak} dB`); }
  w = await go('duck', clean, [{ do: 'duck', file: music, amount: 14, gain: 0, fade: 0 }], 'duck.wav');
  if (w) { const speaks = tone(w, 330, gap[0][0] - 1.2, gap[0][0] - 0.4), rests = tone(w, 330, gap[0][0] + 1.3, gap[0][1] - 0.7); is(rests - speaks >= 8, 'ducking', `music ${rests} dB alone, ${speaks} dB under the voice`); }
  w = await go('duck and loudness', clean, [{ do: 'duck', file: music }, { do: 'loudness' }], 'mix.wav');
  if (w) { const m = await audacity.measure(at('mix.wav')); is(Math.abs(m.lufs + 16) <= 0.5 && m.channels === 2, 'stereo loudness', `${m.lufs} LUFS, peak ${m.peak}`); }
  w = await go('cut, join, chapters', clean, [{ do: 'cut', parts: [{ from: gap[0][0] + 0.5, to: gap[0][1] - 0.5 }] }, { do: 'join', file: music, crossfade: 1, before: true }, { do: 'fadeout', seconds: 1 }, { do: 'chapters', list: [{ at: 0, text: 'Start' }, { at: 5, text: 'Ünd "so"' }] }], 'cut.wav', { out: { labels: at('cut.txt'), aup3: at('cut.aup3') } });
  if (w) { const should = v.seconds - (gap[0][1] - gap[0][0] - 1) + 5; is(Math.abs(w.seconds - should) < 0.05, 'cut and join', `${w.seconds.toFixed(3)} s, should be ${should.toFixed(3)}`); }
  w = await go('second noise', noisy, [{ do: 'noise', from: q[0], to: q[1], amount: 12 }], 'noise2.wav'); // needs a fresh start
  if (w) { const a = level(read(noisy), ...q), b = level(w, ...q); is(a - b > 9 && a - b < 15, 'noise reduction once more, 12 dB', `${a} -> ${b} dB`); }
  is((await pipe.tracks()).length === 0, 'the window is empty again');
  await audacity.play({ file: clean, steps: [], out: { wav: at('stay.wav') }, pipe, stay: true });
  picture('stay.png');
  pipe.close();
  await audacity.open({}).then(() => is(false, 'a window with something in it is refused'), (e) => is(e.yours, 'a window with something in it is refused', e.message));
  await new Promise((r) => setTimeout(r, 1500));
  await pipe.connect();
  t = Date.now();
  const look = setInterval(() => { try { console.log('   ', Date.now() - t, 'ms:', execFileSync('powershell.exe', ['-NoProfile', '-Command', 'Get-Process Audacity | % { "$($_.Id) window=[$($_.MainWindowTitle)] answers=$($_.Responding) threads=$($_.Threads.Count)" }'], { timeout: 9000 }).toString().trim()); } catch { console.log('   ', Date.now() - t, 'ms: gone'); } }, 1200);
  await pipe.quit();
  clearInterval(look);
  console.log('    had to be ended:', !!pipe.ended);
  is(!(await audacity.running()), 'closed without a question', `${Date.now() - t} ms`);
  picture('end.png');
  await whole(noisy, music);
  is((await audacity.switchOff()) === 'off' && audacity.moduleOn() === 'off', 'switched off again');
  is(left().every((f) => before.includes(f)), 'nothing left behind');
  for (const f of fs.readdirSync(out)) if (/\.(?:aup3|wav)$/.test(f)) fs.rmSync(at(f)); // only the pictures and the MP3 are worth keeping
  console.log(bad ? `${bad} FAILED` : 'ALL PASSED');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL ', e.stack, Object.keys(e).join()); picture('end.png'); console.log('  ', lines(audacity.cfgOf())); process.exit(1); });

function pauseless(w) { const l = []; for (let t = 0; t + 0.3 <= w.seconds; t += 0.1) l.push(level(w, t, t + 0.3)); return l; }

/** The whole job as somebody asks for it, with an answer of the model written here: Bob's own cuts, then everything else in Audacity. No ffmpeg, so the MP3 is Audacity's. */
async function whole(voice, music) {
  const craftDir = path.join('..', '..', 'src', 'main', 'craft'), { Craft, TOOLS } = require(craftDir), { make } = require(path.join(craftDir, 'maker')), critic = require(path.join('..', '..', 'src', 'main', 'critic'));
  require(path.join(craftDir, 'film', 'ffmpeg')).known = '';
  const source = JSON.stringify({ kind: 'voice', use: [{ file: 'a1' }], pauses: { longer: 1.2, keep: 0.6 }, chapters: [{ at: 0, title: 'Welcome' }, { at: 8, title: 'Sea shells' }], lead: 2, tail: 2, music: [{ file: 'a2', at: 0, gain: -8, duck: 12, loop: true, fadeIn: 1, fadeOut: 2 }], tags: { artist: 'Zoë' } });
  const from = Date.now(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'whole-')), said = [`title: Bees é\n\`\`\`json\n${source}\n\`\`\``, 'score: 8\nwrong: nothing\ndone Ok.'];
  try {
    const m = await make({ tool: TOOLS.get('audio'), request: `make a podcast in Audacity from "${voice}" with "${music}" under it, as an mp3`, dir, critic, craft: new Craft({ tools: TOOLS }), ask: async () => true, think: async () => said.shift() });
    console.log(`      whole job: ${Date.now() - from} ms ${JSON.stringify(m.facts)} ${m.notes.join(' ')} | ${m.files.map((f) => `${path.basename(f.path)} ${fs.statSync(f.path).size}`).join(', ')} | ${JSON.stringify(m.local.findings.map((f) => f.what))}`);
    is(/^Done in Audacity/.test(m.notes[0]), 'the whole job is done in Audacity');
    is(Math.abs(m.sound.after.lufs + 16) <= 0.5 && m.sound.after.truePeak <= -0.8, 'its loudness', `${m.sound.after.lufs} LUFS, true peak ${m.sound.after.truePeak}`);
    const mp3 = m.files.find((f) => /\.mp3$/.test(f.path)), head = mp3 && fs.readFileSync(mp3.path).subarray(0, 400);
    is(m.files.some((f) => /\.aup3$/.test(f.path)) && head?.toString('latin1', 0, 3) === 'ID3' && head.includes(Buffer.from('Zoë', 'utf16le')), 'its project and its MP3 with tags');
  } catch (e) { is(false, 'whole job', e.stack); }
  is(!(await audacity.running()), 'Audacity is closed again');
}
