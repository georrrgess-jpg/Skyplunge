'use strict';
// From the text of a moving picture to its files. Bob's hidden window draws frame after frame (./play.js), ffmpeg joins them to an
// MP4 where the user has it, a GIF Bob writes himself, and the same thing always exists as a page that plays in any browser.
// While the maker is still trying out versions only a sheet of small pictures is drawn; the whole film once, of the one that stays.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { read, SIZES } = require('./source');
const { build, times } = require('./scenes');
const { player, cropped } = require('./play');
const { gauge } = require('./gauge');
const tables = require('./table');
const gif = require('./gif');
const { late } = require('../../late');
const { music } = late(() => require('./sound'));
const ff = require('../film/ffmpeg');
const stages = require('../picture/stage');

const mend = (text) => Object.assign(new Error(text), { mend: true });
const clean = (s) => String(s).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Film';
const CSP = "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; media-src data:";
const PIECE = 60; // frames that are drawn before ffmpeg gets them
const GIF_LONG = 720, GIF_FPS = 20, GIF_MOST = 20; // pixels, pictures and seconds

/** What the wish says about its shape and its file, where the source does not. */
function wished(text) {
  const t = String(text).toLowerCase(), shape = /\b(?:vertical|upright|portrait|tik ?tok|reels?|shorts|(?:you ?tube|yt|insta(?:gram)?) short|(?:instagram|insta|whatsapp|snapchat|facebook) (?:story|stories|status)|status video|9 ?[:x] ?16|for (?:my |the )?phone)\b/.test(t) ? '9:16' : /\b(?:square|1 ?[:x] ?1|(?:instagram|insta) post)\b/.test(t) ? '1:1' : /\b(?:4 ?[:x] ?5)\b/.test(t) ? '4:5' : /\b(?:youtube|16 ?[:x] ?9|landscape|widescreen|presentation|slides?|tv)\b/.test(t) ? '16:9' : '';
  const gifs = /\bgifs?\b/.test(t), film = /\b(?:mp4|videos?|films?|movies?|reels?|shorts?|tik ?tok|youtube|stor(?:y|ies))\b/.test(t), page = /\b(?:html|web ?page|for my (?:web ?)?site|in (?:the|a|my) browser)\b/.test(t);
  const m = /\b(\d+(?:\.\d+)?|half a|an?(?= min)|one|two|three|ten|fifteen|twenty|thirty|forty|sixty)[ -]?(seconds?|secs?|s|minutes?|mins?)\b/.exec(t), n = m && ({ 'half a': 0.5, a: 1, an: 1, one: 1, two: 2, three: 3, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, sixty: 60 }[m[1]] ?? Number(m[1]));
  return { shape, gif: gifs, film: film || (!gifs && !page), page, seconds: n ? n * (/^m/.test(m[2]) ? 60 : 1) : 0 };
}

const html = ({ css, html: body }, extra = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}"><style>${css}\nhtml,body{margin:0;background:#000}</style></head><body>${body}${extra}</body></html>`;

/** The film as a page of its own: it plays by itself, with a line to go to any moment, and needs nothing from the network. */
function page(film, made, title, sound = '') {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const css = `${made.css}
html,body{margin:0;height:100%;background:#0b0b0d;overflow:hidden}#room{position:fixed;inset:0;display:grid;place-items:center;cursor:pointer}#fit{position:relative;flex:none}#fit>#film{transform-origin:0 0;position:absolute;left:0;top:0}
#bar{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);display:flex;align-items:center;gap:12px;width:min(560px,calc(100vw - 32px));padding:9px 16px;border-radius:99px;background:rgb(18 18 22/.78);color:#fff;font:600 13px/1 system-ui,"Segoe UI",sans-serif;transition:opacity .3s;font-variant-numeric:tabular-nums}
#bar.off{opacity:0;pointer-events:none}#bar button{all:unset;cursor:pointer;width:26px;height:26px;display:grid;place-items:center;border-radius:50%}#bar button:focus-visible,#bar input:focus-visible{outline:2px solid #fff;outline-offset:2px}#bar input{flex:1;accent-color:#fff;min-width:60px;height:22px}#bar svg{width:20px;height:20px;fill:currentColor}`;
  const run = `const film=${JSON.stringify(times(film))};(async()=>{await Promise.all([...document.fonts].map(f=>f.load().catch(()=>{})));await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})));
const p=(${player})(film),$=(i)=>document.getElementById(i),fit=$('fit'),el=$('film'),bar=$('bar'),line=$('line'),go=$('go'),snd=$('snd');let t=0,was=0,on=true,quiet=0;
const size=()=>{const k=Math.min(innerWidth/film.w,innerHeight/film.h);fit.style.width=film.w*k+'px';fit.style.height=film.h*k+'px';el.style.transform='scale('+k+')';};size();addEventListener('resize',size);
const clock=(s)=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'),draw=()=>{p.at(t);line.value=t;$('now').textContent=clock(t)+' / '+clock(film.seconds);};
const sign=()=>{go.innerHTML=on?'<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>':'<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg>';go.setAttribute('aria-label',on?'Pause':'Play');};
const play=(yes)=>{if(yes&&t>=film.seconds)t=0;on=yes;was=0;sign();if(snd){snd.currentTime=t;yes?snd.play().catch(()=>{}):snd.pause();}};
const tick=(now)=>{if(on){if(was){t+=Math.min(.1,(now-was)/1000);if(snd&&!snd.paused&&Math.abs(snd.currentTime-t)>.15&&snd.currentTime<film.seconds)t=snd.currentTime;}was=now;if(t>=film.seconds){if(film.loop){t%=film.seconds;}else{t=film.seconds;play(false);}}draw();if(now>quiet)bar.classList.add('off');}requestAnimationFrame(tick);};
const show=()=>{bar.classList.remove('off');quiet=performance.now()+2200;};addEventListener('pointermove',show);addEventListener('keydown',(e)=>{show();if(e.target===go&&(e.key===' '||e.key==='Enter'))return;if(e.key===' '){e.preventDefault();play(!on);}if(e.target!==line&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){t=Math.max(0,Math.min(film.seconds,t+(e.key==='ArrowRight'?2:-2)));if(snd)snd.currentTime=t;draw();}if(e.key==='f')document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();});
$('room').onclick=()=>{play(!on);show();};go.onclick=()=>play(!on);line.oninput=()=>{t=Number(line.value);was=0;if(snd)snd.currentTime=t;draw();show();};$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
if(matchMedia('(prefers-reduced-motion: reduce)').matches){on=false;t=Math.min(film.seconds,film.scenes[0].sec*.8);}sign();draw();show();if(on)play(true);requestAnimationFrame(tick);})();`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta http-equiv="Content-Security-Policy" content="${CSP}; script-src 'unsafe-inline'"><style>${css}</style></head><body><div id="room"><div id="fit">${made.html}</div></div><div id="bar"><button id="go" aria-label="Pause"></button><input id="line" type="range" min="0" max="${film.seconds}" step="0.01" value="0" aria-label="Moment"><span id="now"></span><button id="full" aria-label="Full screen"><svg viewBox="0 0 24 24"><path d="M4 4h6v2H6v4H4zM14 4h6v6h-2V6h-4zM4 14h2v4h4v2H4zM18 14h2v6h-6v-2h4z"/></svg></button></div>${sound ? `<audio id="snd" src="data:audio/wav;base64,${sound}"${film.loop ? ' loop' : ''}></audio>` : ''}<script>${run}</script></body></html>`;
}

// For a page that plays, each thing is a layer of its own, which is quick. A frame that is kept is drawn afresh instead: layers keep the
// place between two pixels that they had when they were painted, and the same moment would look a little different each time.
const STILL = '<style>*{will-change:auto!important}</style>';
/** A hidden window in which the film stands, ready to be asked for any moment. */
async function open(film, made, { signal, ms }) {
  const stage = await stages.open({ signal, ms });
  try {
    await stage.show(html(made, STILL), { w: film.size[0], h: film.size[1] });
    if (!made.cropped) { // the same drawings stand in every window and in the page, already cut to their edges
      const boxes = await stage.ask(`(${cropped})()`);
      made.html = made.html.replace(/data-crop ([^>]*?)viewBox="[^"]*"/g, (_, rest) => `${rest}viewBox="${boxes.shift()}"`);
      made.cropped = true;
      await stage.show(html(made, STILL), { w: film.size[0], h: film.size[1] });
    }
    await stage.ask('Promise.all([...[...document.fonts].map((f) => f.load().catch(() => {})), ...[...document.images].map((i) => i.decode().catch(() => {}))]).then(() => 1)');
    await stage.ask(`globalThis.bobFilm = (${player})(${JSON.stringify(times(film))}); 1`);
    return { stage, at: (t) => stage.ask(`bobFilm.at(${t})`) };
  } catch (e) { await stage.close(); throw e; }
}

/** Which moments the critic sees: how each scene comes in, and how it stands when all is there. */
function spots(film) {
  const n = film.scenes.length, at = (s, x) => Math.min(film.seconds - 0.001, s.at + x);
  if (n === 1) return Array.from({ length: 8 }, (_, i) => [(i + 0.5) * (film.seconds / 8), film.scenes[0], 1]);
  const full = film.scenes.map((s, i) => [at(s, s.sec - 0.12), s, i + 1]), coming = film.scenes.map((s, i) => [at(s, Math.min(1.15, s.sec * 0.35)), s, i + 1]);
  return (n <= 10 ? [...coming, ...full] : full.slice(0, 30)).sort((a, b) => a[0] - b[0]);
}
async function sheet(film, shown, file, { signal }) {
  const list = spots(film), [w, h] = film.size, up = h > w * 1.1, cols = up ? (list.length > 12 ? 8 : 6) : list.length > 16 ? 5 : list.length > 9 || list.length === 8 ? 4 : 3, wide = Math.floor((1400 - (cols + 1) * 8) / cols), scale = wide / w, cells = [];
  for (const [t, s, n] of list) { await shown.at(t); cells.push(`<figure><img src="data:image/jpeg;base64,${(await shown.stage.shot({ scale, jpeg: 88 })).toString('base64')}"><figcaption>${n} ${s.kind} · ${t.toFixed(1)} s</figcaption></figure>`); }
  const paper = await stages.open({ signal });
  try {
    const rows = Math.ceil(cells.length / cols), high = Math.round(wide * (h / w)) + 24;
    await paper.show(`<!doctype html><style>body{margin:0;background:#d9d9dd;padding:8px;display:grid;grid-template-columns:repeat(${cols},${wide}px);gap:8px;font:600 13px/20px sans-serif;color:#222}figure{margin:0}img{display:block;width:${wide}px}</style>${cells.join('')}`, { w: 1400, h: rows * (high + 8) + 8 });
    await paper.ask('Promise.all([...document.images].map((i) => i.decode())).then(() => 1)');
    fs.writeFileSync(file, await paper.shot({}));
  } finally { await paper.close(); }
  return file;
}

function understood({ source, request = '', given = '', project = null, inputs = [] }) {
  const film = read(source), wish = wished(`${project?.brief || ''}\n${request}`), late1 = wished(request);
  if (!film.shape) { const s = late1.shape || wish.shape || '16:9'; film.shape = s; film.size = SIZES[s]; }
  film.wrong.push(...tables.fill(film, inputs));
  const made = film.wrong.length ? { wrong: [], html: '', css: '' } : build(film, { inputs, known: [request, given, project?.brief, project?.request, project?.source].filter(Boolean).join('\n') });
  return { film, made, wish: { ...wish, gif: film.as ? film.as === 'gif' : late1.gif || (wish.gif && !/\b(?:mp4|video)\b/i.test(request)), film: film.as ? film.as === 'mp4' : wish.film || late1.film, page: film.as ? film.as === 'web' : wish.page }, wrong: [...film.wrong, ...made.wrong] };
}

/** Everything that is wrong with a source and can be told without drawing it. */
const check = (source, { inputs, ready, ...o } = {}) => understood({ source, inputs, ...ready?.about, ...o }).wrong;

async function make(o) {
  const { title, dir, signal, step } = o, { film, made, wish, wrong } = understood({ ...o.ready?.about, ...o });
  if (wrong.length) throw mend(wrong.join('\n'));
  step('Drawing the scenes');
  const shown = await open(film, made, { signal });
  try {
    const seen = [];
    for (const [i, s] of film.scenes.entries()) { await shown.at(Math.min(film.seconds - 0.001, s.at + s.sec - 0.06)); seen.push({ n: i + 1, kind: s.kind, sec: s.sec, ...(await shown.stage.ask(`(${gauge})(${i})`)) }); }
    const picture = await sheet(film, shown, path.join(dir, 'look.png'), { signal }), file = path.join(dir, `${clean(title)}.html`);
    fs.writeFileSync(file, page(film, made, title));
    return { files: [{ path: file, what: 'a page that plays it in every browser' }], pictures: [picture], facts: { length: `${film.seconds} s`, size: film.size.join('x'), scenes: film.scenes.length }, notes: [], seen, film, wish };
  } finally { await shown.stage.close(); }
}

const HANDS = 6, EACH = 400 << 20; // windows that draw at the same time, and the free memory that each of them has to find
/** How many: one for each processor as far as that helps, two of them left to the rest of the PC where there are many. Two at most on battery, in a call and so on. */
const handsFor = ({ sparing = false, cpus = os.cpus().length, free = os.freemem() } = {}) => Math.max(1, Math.min(cpus < 4 ? 1 : sparing ? 2 : cpus < 7 ? 4 : HANDS, Math.floor(free / EACH)));
/** Draws every frame and hands them on in pieces. */
async function reel(film, made, { count, fps, shot, piece, signal, step, sparing = false, hands = handsFor({ sparing }) }) {
  const pieces = Array.from({ length: Math.ceil(count / PIECE) }, (_, i) => i), left = [...pieces]; let done = 0, said = -1;
  const one = async () => {
    if (!left.length) return;
    const shown = await open(film, made, { signal });
    try {
      while (left.length) {
        const p = left.shift(), shots = [];
        for (let i = p * PIECE; i < Math.min(count, (p + 1) * PIECE); i++) {
          if (signal?.aborted) throw new Error('stopped');
          await shown.at(i / fps);
          shots.push(await shown.stage.shot(shot));
          const now = Math.floor((++done / count) * 20) * 5;
          if (now !== said) { said = now; step(`Drawing the film, ${now} percent`); }
        }
        await piece(p, shots);
      }
    } catch (e) { left.length = 0; throw e; } finally { await shown.stage.close(); }
  };
  await one0(one, Math.min(hands, pieces.length));
}
/** All of them end before an error goes on, so that no window stays behind. */
async function one0(work, n) { const all = await Promise.allSettled(Array.from({ length: n }, work)), bad = all.find((r) => r.status === 'rejected'); if (bad) throw bad.reason; }

async function mp4({ film, made, out, dir, program, run, signal, step, sound, sparing }) {
  const count = Math.round(film.seconds * film.fps), parts = [], work = path.join(dir, 'work');
  fs.mkdirSync(work, { recursive: true });
  // What Chromium hands over is a JPEG, with other colours and another range than a film has.
  const colour = ['-vf', 'scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=full:out_range=limited,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
  let encoder = 'libx264';
  const pack = () => (encoder === 'libx264' ? ['-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-profile:v', 'high'] : ['-c:v', encoder, '-b:v', '12M']);
  try {
    await reel(film, made, { count, fps: film.fps, shot: { jpeg: 95 }, signal, step, sparing, piece: async (p, shots) => {
      const raw = path.join(work, `${p}.mjpeg`), to = path.join(work, `${String(p).padStart(4, '0')}.mp4`), join = () => ff.go(program, ['-f', 'mjpeg', '-framerate', String(film.fps), '-i', raw, ...colour, ...pack(), '-an', '-video_track_timescale', '30000', to], run, { signal });
      fs.writeFileSync(raw, Buffer.concat(shots));
      // The other window may have changed the encoder meanwhile: what counts is the one that this piece was tried with.
      try { await join(); } catch (e) { if (!/Unknown encoder 'libx264'/i.test(e.err || '')) throw e; encoder = process.platform === 'win32' ? 'h264_mf' : 'mpeg4'; await join(); }
      fs.rmSync(raw, { force: true });
      parts[p] = to;
    } });
    step('Joining it');
    const list = path.join(work, 'list.txt');
    fs.writeFileSync(list, parts.map((f) => `file '${path.basename(f)}'`).join('\n'));
    const fade = Math.min(1.6, film.seconds / 4);
    await ff.go(program, ['-f', 'concat', '-safe', '0', '-i', list, ...(sound ? ['-i', sound, '-map', '0:v', '-map', '1:a', '-af', `afade=t=in:d=0.15,afade=t=out:st=${(film.seconds - fade).toFixed(2)}:d=${fade.toFixed(2)}`, '-c:a', 'aac', '-b:a', '192k'] : []), '-c:v', 'copy', '-t', String(film.seconds), '-map_metadata', '-1', '-movflags', '+faststart', out], run, { signal });
  } finally { fs.rmSync(work, { recursive: true, force: true }); } // also when it was stopped: the frames take hundreds of megabytes
  return out;
}

/** Only as many colours, pixels and pictures as a GIF can carry without becoming a burden. */
async function gifOf({ film, made, out, signal, step, sparing }) {
  const long = film.seconds > 8 ? 560 : GIF_LONG, scale = long / Math.max(...film.size), seconds = Math.min(film.seconds, GIF_MOST), fps = seconds > 10 ? 15 : GIF_FPS, count = Math.max(1, Math.round(seconds * fps)), all = [];
  await reel(film, made, { count, fps, shot: { scale }, signal, step, sparing, piece: async (p, shots) => { all[p] = shots; } });
  step('Writing the GIF');
  fs.writeFileSync(out, await gif.beside(all.flat(), { fps, signal }));
  return seconds < film.seconds ? `The GIF shows the first ${GIF_MOST} seconds.` : '';
}

/** The page's sound has to be small: one channel, 24 000 values a second. */
function small(file) {
  const W = require('../audio/wav'), { hz, ch } = W.read(file), step = hz / 24000, n = Math.floor(ch[0].length / step), out = Buffer.alloc(44 + n * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + n * 2, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(24000, 24); out.writeUInt32LE(48000, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) { let v = 0, k = 0; for (let j = Math.floor(i * step); j < Math.floor((i + 1) * step); j++) { for (const c of ch) { v += c[j] || 0; k++; } } out.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round((v / Math.max(1, k)) * 32767))), 44 + i * 2); }
  return out.toString('base64');
}

async function finish(o) {
  const { title, dir, signal, step, run, ready, sparing, made: seen } = o, { film, made, wish } = understood({ ...ready?.about, ...o }), name = path.join(dir, clean(title)), files = [], notes = [], tells = [], program = ready?.program || '';
  let sound = '';
  if (film.music && !/^(?:none|no|off)$/i.test(film.music) && (wish.film || wish.page)) {
    try { sound = await music({ said: film.music, seconds: film.seconds, title, dir: path.join(dir, 'music'), signal, step }); } catch (e) { if (signal?.aborted) throw e; console.error('Motion:', e.message); tells.push('It has no music, that didn’t work this time.'); }
  }
  if (wish.gif) { const cut = await gifOf({ film, made, out: `${name}.gif`, signal, step, sparing }); files.push({ path: `${name}.gif`, what: 'the GIF, which goes round for ever' }); if (cut) tells.push(cut); }
  let joined = false;
  if (wish.film && program) {
    // An ffmpeg that does not start, or knows no encoder that works here, costs them the MP4 and not the rest.
    try { await mp4({ film, made, out: `${name}.mp4`, dir, program, run, signal, step, sound, sparing }); joined = true; } catch (e) {
      if (signal?.aborted || /\bENOSPC\b|no space left/i.test(e.message)) throw e;
      console.error('Motion:', e.message);
      fs.rmSync(`${name}.mp4`, { force: true });
      tells.push('The ffmpeg on this PC couldn’t join it to an MP4, so it’s a page that plays the film in your browser.');
    }
    if (joined) files.unshift({ path: `${name}.mp4`, what: `the film, ${film.size.join('x')}` });
  }
  if (wish.page || (wish.film && !joined)) {
    if (!made.cropped) await (await open(film, made, { signal })).stage.close();
    fs.writeFileSync(`${name}.html`, page(film, made, title, sound ? small(sound) : ''));
    files.push({ path: `${name}.html`, what: 'a page that plays it in every browser' });
    if (wish.film && !program) tells.push('There’s no ffmpeg on this PC, the free program that joins pictures to a video. So it’s a page that plays the film in your browser, not an MP4.');
  }
  fs.rmSync(path.join(dir, 'music'), { recursive: true, force: true });
  // What the critic saw lies in another folder and is told once more, so that the shelf keeps it.
  const pictures = (seen?.pictures || []).filter((f) => fs.existsSync(f)).map((f) => { const to = path.join(dir, path.basename(f)); if (path.resolve(f) !== path.resolve(to)) fs.copyFileSync(f, to); return to; });
  return { files, pictures, notes, tells, facts: { length: `${film.seconds} s`, size: film.size.join('x'), scenes: film.scenes.length, ...(sound ? { music: film.music } : {}) } };
}

module.exports = { check, make, finish, wished, page, understood, handsFor };
