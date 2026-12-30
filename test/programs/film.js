'use strict';
// Films and recordings on a real Windows: whole jobs with canned answers of the model, with ffmpeg first, and then again in an Electron
// without it, where Bob's hidden page has to open everything. Pictures of what came out go into test-output.
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const root = path.join(__dirname, '..', '..'), craftDir = path.join(root, 'src/main/craft'), out = path.join(root, 'test-output'), page = !!process.versions.electron;
const { Craft, TOOLS } = require(craftDir), { make } = require(path.join(craftDir, 'maker')), critic = require(path.join(root, 'src/main/critic')), ff = require(path.join(craftDir, 'film/ffmpeg'));
const home = path.join(out, 'Clips für Zoë’s film'), craft = new Craft({ tools: TOOLS }), F = (n) => path.join(home, n);
const check = (yes, what) => { console.log(`${yes ? 'ok  ' : 'NOT '} ${what}`); if (!yes) process.exitCode = 1; };
const block = (o, t) => `title: ${t}\n\`\`\`json\n${JSON.stringify(o)}\n\`\`\``;

async function job(name, key, request, replies, more = {}) {
  const dir = fs.mkdtempSync(path.join(out, `${name}-`)), from = Date.now();
  try {
    const made = await make({ tool: TOOLS.get(key), request, dir, critic, craft, ask: async () => true, think: async () => replies.shift() || 'done Ok.', ...more });
    console.log(`\n== ${name}: ${((Date.now() - from) / 1000).toFixed(1)} s ${JSON.stringify(made.facts)}\n   ${made.notes.join(' ')}\n   found: ${JSON.stringify(made.local.findings.map((f) => f.what))}\n   ${made.files.map((f) => `${path.basename(f.path)} ${fs.statSync(f.path).size}`).join(', ')}`);
    if (made.pictures[0]) fs.copyFileSync(made.pictures[0], path.join(out, `${name}.png`));
    return made;
  } catch (e) { check(false, `${name}: ${e.message} ${(e.err || e.stack || '').slice(-900)}`); return null; }
}
const TALK = ['Hello and welcome to the show.', 'Today we talk about bees.'].join(' ').split(' ').map((word, i) => ({ word, start: 0.2 + i * 0.33, end: 0.5 + i * 0.33 }));

async function main() {
  if (!page) {
    const program = await ff.find();
    check(program, `ffmpeg is found: ${program}`);
    fs.mkdirSync(home, { recursive: true });
    const go = (...a) => execFileSync(program, ['-v', 'error', '-y', ...a], { cwd: home });
    go('-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=6', '-f', 'lavfi', '-i', 'sine=f=300:d=6', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', 'IMG 1 beach.mp4');
    go('-f', 'lavfi', '-i', 'mandelbrot=s=360x640:r=30', '-t', '5', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', 'IMG 2 phone.mov');
    go('-f', 'lavfi', '-i', 'color=0x475866:s=640x360:r=25', '-i', path.join(out, 'voice.wav'), '-shortest', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', 'talk.mp4');
    go('-f', 'lavfi', '-i', "aevalsrc='0.5*sin(2*PI*110*t)*exp(-9*mod(t,0.5))+0.1*sin(2*PI*440*t)':d=20", 'song.wav');
  } else ff.known = '';
  const program = await ff.find(), tag = page ? 'page' : 'ffmpeg';
  const sound = await job(`${tag}-podcast`, 'audio', `make "${F('talk.mp4')}" sound like a podcast`, [block({ kind: 'voice', pauses: { longer: 1, keep: 0.5 }, out: { formats: ['mp3', 'wav'] }, tags: { artist: 'Zoë' } }, 'Bees & honey')]);
  if (sound) { check(Math.abs(sound.sound.after.lufs - sound.sound.target) < 0.6, `it is ${sound.sound.after.lufs} LUFS`); check(sound.sound.counts.pauses >= 2, 'the pauses are shorter'); check(sound.files.some((f) => f.path.endsWith(page ? '.wav' : '.mp3')), 'the file is there'); }
  const film = await job(`${tag}-film`, 'film', `make a film from "${F('IMG 1 beach.mp4')}" and "${F('IMG 2 phone.mov')}" with the music "${F('song.wav')}", for Resolve and Premiere`, [block({ height: 720, clips: [{ file: 'c1', from: 1, to: 4, gain: 'off' }, { file: 'c2', from: 1, to: 4, cross: 0.5 }], titles: [{ text: 'Größe & Zoë', sub: '100 % sea', at: 0.3, for: 2.2, place: 'centre' }], beat: { every: 1 }, music: [{ file: 'c3', gain: 0 }], fadeOut: 0.5, for: page ? ['resolve', 'premiere'] : ['film', 'resolve', 'premiere'] }, 'Größe')]);
  if (film) {
    check(film.files.some((f) => f.path.endsWith('.fcpxml')) && film.files.some((f) => f.path.endsWith('.xml')), 'the timelines are there');
    if (!page) { const m = await ff.probe(await ff.find(), film.files[0].path, (f, a, h) => craft.run(f, a, h)); check(m.width === 1280 && Math.abs(m.seconds - film.cut.frames / film.cut.fps) < 0.1, `the film has ${m.width}x${m.height} and ${m.seconds} s`); check(Math.abs(film.film.heard.lufs + 14) < 1.5, `it is ${film.film.heard.lufs} LUFS`); }
  }
  if (film && !page) { // the artifact can't always be fetched, so the letters are counted as well: white in the middle while the title is there
    const white = (at) => { const b = execFileSync(program, ['-v', 'error', '-ss', String(at), '-i', film.files[0].path, '-frames:v', '1', '-vf', 'crop=900:200:190:260', '-f', 'rawvideo', '-pix_fmt', 'gray', '-']); return b.reduce((n, v) => n + (v > 235 ? 1 : 0), 0); };
    const [on, off] = [white(1.4), white(2.8)];
    check(on > off + 3000 && on < 60000, `the title is written: ${on} white dots, ${off} without it`);
  }
  const short = await job(`${tag}-short`, 'film', `make a vertical short with subtitles out of "${F('talk.mp4')}"`, [block({ shape: '9:16', height: 720, clips: [{ file: 'c1' }], tighten: { longer: 0.8, keep: 0.3 }, captions: { from: 'speech' }, titles: [{ text: 'Why bees?', at: 0, for: 2, place: 'top' }], voice: 'clean' }, 'Short')], { hear: async () => ({ words: TALK }) });
  if (short) check(short.files.some((f) => f.path.endsWith('.srt')) && short.cut.frames / short.cut.fps < short.cut.media.c1.seconds - 3, 'captions are there, pauses are gone');
}

if (page) {
  const { app } = require('electron');
  app.on('window-all-closed', () => {});
  app.whenReady().then(main).catch((e) => check(false, e.stack)).finally(() => app.exit(process.exitCode || 0));
} else main().then(() => {
  const r = spawnSync(require('electron'), [__filename], { encoding: 'utf8', timeout: 300e3, env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined } });
  console.log(r.stdout, r.stderr?.split('\n').filter((l) => /Error|NOT/.test(l)).slice(0, 12).join('\n'));
  check(r.status === 0, 'without ffmpeg, through the hidden page');
}).catch((e) => check(false, e.stack));
