'use strict';
// Makes the finished film out of a cut with ffmpeg: every clip as whole frames, transitions, pictures over it, titles and captions (as an
// .ass file, which every ffmpeg can draw), and the sound that ../audio has mixed. Everything the user or the model has written gets into
// a file or a list of numbers, never into the line of filters.
const fs = require('fs');
const path = require('path');
const ff = require('./ffmpeg');
const { ass, faces } = require('./titles');

const GROUP = 12; // so many files are open at a time; more are done in parts
const n6 = (x) => Number(x.toFixed(6)).toString();

/** The picture of one piece, exactly v.frames long. */
function chain(v, cut, i, out, luts, tone) {
  const { width: W, height: H, rate } = cut, m = cut.media[v.media], R = `${rate[0]}/${rate[1]}`, up = v.zoom[0] !== v.zoom[1], near = !up || v.fit === 'fill' ? Math.min(...v.zoom) : 1, [Z, Y] = [W, H].map((x) => Math.round((x * near) / 2) * 2), [fx, fy] = v.focus.map(n6), f = [];
  if (m.hdr && tone) f.push('zscale=t=linear:npl=203', 'format=gbrpf32le', 'zscale=p=bt709', 'tonemap=hable:desat=0', 'zscale=t=bt709:m=bt709:r=tv');
  if (v.steady && m.kind === 'video') f.push(v.steady === 'trf' ? `vidstabtransform=input=${v.id}.trf:smoothing=25:optzoom=1:interpol=bicubic,unsharp=5:5:0.4:3:3:0` : 'deshake=rx=48:ry=48:edge=mirror,crop=iw*0.94:ih*0.94');
  if (v.turn) f.push({ 90: 'transpose=clock', 180: 'hflip,vflip', 270: 'transpose=cclock' }[v.turn]);
  if (m.kind === 'video') f.push(`setpts=(PTS-STARTPTS)/${n6(v.speed)}`, `fps=${R}:start_time=0`);
  let body = f.join(',');
  // The focus is where things happen: it comes to the middle as far as the picture reaches.
  const at = (size, frame, k) => `max(0\\,min(${size}-${frame}\\,${size}*${k}-${frame}/2))`;
  if (v.fit === 'blur') body = `${body ? `${body},` : ''}split=2[a${i}][b${i}];[a${i}]scale=${W >> 3 & ~1}:${H >> 3 & ~1}:force_original_aspect_ratio=increase,crop=${W >> 3 & ~1}:${H >> 3 & ~1},gblur=sigma=6,eq=brightness=-0.12,scale=${W}:${H}:flags=bicubic,setsar=1[c${i}];[b${i}]scale=${W}:${H}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos,setsar=1[d${i}];[c${i}][d${i}]overlay=(W-w)/2:(H-h)/2`;
  else if (v.fit === 'fit') body += `${body ? ',' : ''}scale=${W}:${H}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black`;
  else body += `${body ? ',' : ''}scale=${Z}:${Y}:force_original_aspect_ratio=increase:force_divisible_by=2:flags=lanczos,crop=${W}:${H}:${at('iw', W, fx)}:${at('ih', H, fy)}`;
  const g = ['setsar=1'];
  if (up) {
    const z = `${n6(v.zoom[0] / near)}+${n6((v.zoom[1] - v.zoom[0]) / near)}*min(1\\,on/${Math.max(1, v.frames - 1)})`, [px, py] = spot(v, m, W, H, Z, Y);
    // Twice the size first, or a slow zoom trembles from pixel to pixel.
    g.push(`scale=${W * 2}:${H * 2}:flags=bilinear`, `zoompan=z='${z}':d=1:x='(iw-iw/zoom)*${n6(px)}':y='(ih-ih/zoom)*${n6(py)}':s=${W}x${H}:fps=${R}`);
  }
  g.push(...looks(v.look, luts), ...looks(cut.look, luts), 'format=yuv420p', 'setsar=1', 'tpad=stop=-1:stop_mode=clone', `trim=end_frame=${v.frames}`, 'setpts=PTS-STARTPTS', `settb=${rate[1]}/${rate[0]}`);
  return `[${i}:v:0]${body},${g.join(',')}[${out}]`;
}
/** Where the focus of a clip lies in the finished frame, 0 to 1: a slow zoom goes there, and not to the middle of the picture. */
function spot(v, m, W, H, Z, Y) {
  const [w, h] = v.turn % 180 ? [m.height, m.width] : [m.width, m.height], k = v.fit === 'fill' ? Math.max(Z / w, Y / h) : Math.min(W / w, H / h);
  return [[w * k, W, v.focus[0]], [h * k, H, v.focus[1]]].map(([size, frame, f]) => { const off = size > frame ? Math.max(0, Math.min(size - frame, size * f - frame / 2)) : (size - frame) / 2, p = (size * f - off) / frame; return p >= 0 && p <= 1 ? p : 0.5; });
}
function looks(l, luts) {
  if (!l) return [];
  const w = l.warmth * 0.18;
  return [l.lut && `lut3d=file=${luts.get(l.lut)}:interp=tetrahedral`, l.warmth && `colorbalance=rm=${n6(w)}:gm=${n6(w * 0.15)}:bm=${n6(-w)}:rh=${n6(w * 0.5)}:bh=${n6(-w * 0.5)}`, (l.brightness || l.contrast !== 1 || l.saturation !== 1) && `eq=brightness=${n6(l.brightness)}:contrast=${n6(l.contrast)}:saturation=${n6(l.saturation)}`].filter(Boolean);
}
function input(v, cut) {
  const m = cut.media[v.media], sec = (v.frames / cut.rate[0]) * cut.rate[1] * v.speed;
  return m.kind === 'image' ? ['-loop', '1', '-framerate', `${cut.rate[0]}/${cut.rate[1]}`, '-t', n6(sec + 0.2), ...ff.open(m.path)] : ['-ss', n6(v.from), '-t', n6(sec + 0.5), ...ff.open(m.path)];
}

/** Puts pieces one after the other, with their transitions. @returns lines of filters that end in [name] */
function row(list, cut, name, plain) {
  const lines = [], at0 = list[0].at, tb = `settb=${cut.rate[1]}/${cut.rate[0]}`;
  let runs = [];
  list.forEach((v, k) => { if (!k || v.cross) runs.push({ from: k, to: k, v }); else runs.at(-1).to = k; });
  runs.forEach((r, k) => { const n = r.to - r.from + 1; r.tag = `r${k}`; lines.push(n === 1 ? `[p${r.from}]null[${r.tag}]` : `${Array.from({ length: n }, (_, j) => `[p${r.from + j}]`).join('')}concat=n=${n}:v=1:a=0,${tb}[${r.tag}]`); });
  let had = runs[0].tag;
  runs.slice(1).forEach((r, k) => {
    const { kind, frames } = r.v.cross, dur = (frames * cut.rate[1]) / cut.rate[0], off = ((r.v.at - at0) * cut.rate[1]) / cut.rate[0];
    lines.push(`[${had}][${r.tag}]xfade=transition=${{ dissolve: 'fade', dip: 'fadeblack', flash: 'fadewhite', wipe: 'smoothleft', slide: 'slideleft', zoom: plain ? 'fade' : 'zoomin' }[kind]}:duration=${n6(dur)}:offset=${n6(off)},${tb}[x${k}]`);
    had = `x${k}`;
  });
  lines.push(`[${had}]null[${name}]`);
  return lines;
}

/** The frame that a film is packed into. */
const pack = (cut, encoder, last) => [...(encoder === 'libx264' ? ['-c:v', 'libx264', '-preset', last ? (cut.frames * cut.width * cut.height > 4e10 ? 'veryfast' : 'fast') : 'ultrafast', '-crf', last ? '18' : '10', ...(last ? ['-profile:v', 'high'] : [])] : ['-c:v', encoder, '-b:v', `${Math.round((cut.width * cut.height * Math.min(60, cut.fps)) / 5200)}k`]), '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-r', `${cut.rate[0]}/${cut.rate[1]}`];

/**
 * @param o { program, cut, sound: WAV or '', out, dir: a folder of our own, run, signal, step, burn }
 * @returns the file
 */
async function film({ program, cut, sound, out, dir, run, signal, step = () => {}, burn = true }) {
  const luts = new Map(), all = [...cut.video, ...cut.over];
  for (const l of [cut.look, ...all.map((v) => v.look)]) if (l?.lut && !luts.has(l.lut)) { const name = `look${luts.size}.cube`; fs.copyFileSync(l.lut, path.join(dir, name)); luts.set(l.lut, name); }
  const words = cut.titles.length || (burn && cut.captions.length);
  if (words) fs.writeFileSync(path.join(dir, 'words.ass'), ass(cut, { burn }));
  const face = words ? faces(dir) : '';
  let encoder = 'libx264', tone = true, plain = false, script1 = '-filter_complex_script';
  const go = async (args, seconds, from, share) => {
    for (;;) try { return await ff.go(program, args(), run, { signal, cwd: dir, seconds, step: (p) => step(`Making the film, ${Math.round(from + (p * share) / 100)} percent`) }); } catch (e) {
      if (encoder === 'libx264' && /Unknown encoder 'libx264'/i.test(e.err || '')) encoder = process.platform === 'win32' ? 'h264_mf' : 'mpeg4';
      else if (script1 !== '-/filter_complex' && /filter_complex_script/i.test(e.err || '')) script1 = '-/filter_complex'; // its name since version 8
      else if (tone && /zscale/i.test(e.err || '')) tone = false; // this ffmpeg cannot do HDR; the film is a little pale then
      else if (!plain && /zoomin/i.test(e.err || '')) plain = true; // an old ffmpeg does not know this transition
      else throw e;
    }
  };
  const sec = (f) => (f * cut.rate[1]) / cut.rate[0];
  // How the camera shook is found first, over the very pictures that are used. An ffmpeg without that has a simpler way.
  for (const v of all.filter((x) => x.steady && cut.media[x.media].kind === 'video')) {
    step('Holding the camera still');
    v.steady = await ff.go(program, [...input(v, cut), '-map', '0:v:0', '-vf', `vidstabdetect=shakiness=7:accuracy=12:result=${v.id}.trf`, '-f', 'null', '-'], run, { signal, cwd: dir }).then(() => 'trf', (e) => { if (signal?.aborted) throw e; return 'simple'; });
  }
  // The end: pictures over it, letters, fades, and the sound.
  const finish = (first, overs, base) => {
    const f = [];
    let had = 'base';
    f.push(`${first}[base]`);
    overs.forEach((o, k) => { f.push(chain(o, cut, base + k, `q${k}`, luts, tone), `[q${k}]setpts=PTS+${n6(sec(o.at))}/TB[w${k}]`, `[${had}][w${k}]overlay=enable='between(t\\,${n6(sec(o.at - 0.4))}\\,${n6(sec(o.at + o.frames - 0.6))})':eof_action=pass[y${k}]`); had = `y${k}`; });
    const g = [];
    if (words) g.push(`ass=words.ass${face ? `:fontsdir=${face}` : ''}`);
    if (cut.fadeIn) g.push(`fade=t=in:s=0:n=${cut.fadeIn}`);
    if (cut.fadeOut) g.push(`fade=t=out:s=${cut.frames - cut.fadeOut}:n=${cut.fadeOut}`);
    f.push(`[${had}]${[...g, 'format=yuv420p'].join(',')}[out]`);
    return f;
  };
  const tail = () => ['-map', '[out]', ...pack(cut, encoder, true), '-frames:v', String(cut.frames), '-map_metadata', '-1', '-map_chapters', '-1', '-movflags', '+faststart', out];
  const audio = (i) => (sound ? ['-map', `${i}:a:0`, '-c:a', 'aac', '-b:a', '256k'] : []);
  const script = (lines0) => { const file = path.join(dir, 'filters.txt'); fs.writeFileSync(file, lines0.join(';\n')); return [script1, 'filters.txt']; };
  if (cut.video.length + cut.over.length <= GROUP) {
    await go(() => { const n = cut.video.length, list = [...cut.video.map((v, i) => chain(v, cut, i, `p${i}`, luts, tone)), ...row(cut.video, cut, 'v', plain), ...finish('[v]null', cut.over, n)]; return [...cut.video.flatMap((v) => input(v, cut)), ...cut.over.flatMap((v) => input(v, cut)), ...(sound ? ['-i', sound] : []), ...script(list), ...audio(n + cut.over.length), ...tail()]; }, sec(cut.frames), 0, 99);
    return out;
  }
  // Many pieces: a dozen at a time, cut where there is no transition.
  const groups = [[]];
  cut.video.forEach((v) => { if (groups.at(-1).length >= GROUP && !v.cross) groups.push([]); groups.at(-1).push(v); });
  const names = [];
  let done = 0;
  for (const [k, g] of groups.entries()) {
    const name = `part${k}.mp4`, frames = g.at(-1).at + g.at(-1).frames - g[0].at;
    await go(() => [...g.flatMap((v) => input(v, cut)), ...script([...g.map((v, i) => chain(v, cut, i, `p${i}`, luts, tone)), ...row(g, cut, 'v', plain)]), '-map', '[v]', ...pack(cut, encoder, false), '-frames:v', String(frames), '-video_track_timescale', String(cut.rate[0]), name], sec(frames), (done / cut.frames) * 60, (frames / cut.frames) * 60);
    done += frames;
    names.push(name);
  }
  fs.writeFileSync(path.join(dir, 'parts.txt'), names.map((n) => `file '${n}'\n`).join(''));
  await go(() => [...['-f', 'concat', '-safe', '0', '-i', 'parts.txt'], ...cut.over.flatMap((v) => input(v, cut)), ...(sound ? ['-i', sound] : []), ...script(finish(`[0:v]setpts=N/(${cut.rate[0]}/${cut.rate[1]})/TB,settb=${cut.rate[1]}/${cut.rate[0]}`, cut.over, 1)), ...audio(1 + cut.over.length), ...tail()], sec(cut.frames), 60, 39);
  for (const n of names) fs.rmSync(path.join(dir, n), { force: true });
  return out;
}

module.exports = { film, ass };
