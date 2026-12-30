'use strict';
// GIMP without a window: turns the steps of ../ops.js into one job for its Script-Fu and runs that in one start, also for a
// whole folder. The code is fixed (./steps.scm); what a source says goes in as plain data, see `data` below. Script-Fu is
// used since it is the one language that GIMP 2.10 and 3 both bring on Windows. GIMP gets a profile folder of its own, so
// the user's settings and a GIMP that is open stay as they are.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { OPS, IMAGE } = require('../ops');
const { SIZES, MM } = require('../sizes');
const tones = require('./tones');

const MOST = 500; // pictures of a folder
const SHEET = 6; // pictures of a folder that are shown to the critic
const DEEP = new Set(['levels', 'curves', 'brightness', 'exposure', 'temperature', 'mono', 'gradient', 'tones', 'hue', 'vibrance']);
const mend = (text) => Object.assign(new Error(text), { mend: true });

const string = (s) => `"${String(s).replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\n').replace(/[\x00-\x1f\x7f]/g, ' ')}"`;
/** A value as data for Scheme: it stands in a quoted list, so it can never be called. */
function data(v, colour = false) {
  if (v === true || v === false) return v ? '#t' : '#f';
  if (typeof v === 'number') { if (!Number.isFinite(v)) throw new Error('that is no number'); return String(Number(v.toFixed(6))).replace(/e.*$/, ''); }
  if (Array.isArray(v)) return `(${v.map((x) => data(x)).join(' ')})`;
  if (v && typeof v === 'object') return 'px' in v ? `(px . ${data(v.px)})` : `(part . ${data(v.part)})`;
  return colour ? data([1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16))) : string(v);
}
const call = (n, name, args, op) => `(step ${n} step-${name} '(${Object.entries(args).filter(([, v]) => v !== undefined).map(([k, v]) => `(${k} . ${data(v, /^a colour/.test(OPS[op]?.args[k]?.say || ''))})`).join(' ')}))`;

const channels = (values, channel = 'rgb') => ({ [channel === 'rgb' ? 'all' : channel]: values });
/** What a step is in GIMP: mostly one step of the same name. */
function turned({ op, args: { layer, ...a } }) {
  const on = { layer };
  switch (op) {
    case 'levels': return [...(a.auto ? [['auto', on]] : []), ...(Object.keys(a).some((k) => !['auto', 'channel'].includes(k)) ? [['lut', { ...on, ...channels(tones.levels(a), a.channel) }]] : [])];
    case 'curves': return [['lut', { ...on, ...channels(tones.curve(a.points), a.channel) }]];
    case 'brightness': return [['lut', { ...on, all: tones.brightness(a) }]];
    case 'exposure': return [['lut', { ...on, all: tones.exposure(a) }]];
    case 'temperature': return [['lut', { ...on, ...tones.temperature(a) }]];
    case 'mono': return [['mono', { ...on, r: (a.red ?? 30) / 100, g: (a.green ?? 59) / 100, b: (a.blue ?? 11) / 100 }], ...(a.tint ? [['lut', { ...on, ...tones.toned(a.tint) }]] : [])];
    case 'gradient': return a.as === 'fill' ? [['fade', { ...a }]] : [['grey', on], ['lut', { ...on, ...tones.between(a.from, a.to) }]];
    default: return [[op, { ...on, ...a }]];
  }
}

/** What GIMP cannot do well, said before it is started. */
function unfit(steps) {
  const bad = [];
  for (const { op, args: a, line } of steps) {
    const no = (why) => bad.push(`“${line.slice(0, 60)}”: ${why}`);
    if (op === 'select' && a.what === 'sky') no('GIMP can’t find the sky by itself; select what=color with x= and y= in it, or a box');
    if (op === 'mask' && a.from === 'subject') no('GIMP can’t find the main thing by itself; use cutout on a plain background, or select an ellipse or box first');
    if (op === 'crop' && !Object.keys(a).some((k) => k !== 'at')) no('say ratio=, width= and height=, or trim=yes');
    if (op === 'resize' && !Object.keys(a).length) no('say long=, width=, height= or percent=');
    if (op === 'place' && /\.(?:dng|cr[23]|nef|arw|raf|orf|rw2)$/i.test(a.file)) no('camera raw files need another program first');
    if (op === 'levels' && (a.white ?? 255) <= (a.black ?? 0)) no('white= has to be over black=');
  }
  return bad;
}

const safe = (s) => String(s).normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80) || 'Picture';

/** The pictures of a folder, without those in folders within it. */
function pictures(folder) {
  let all;
  try { all = fs.readdirSync(folder, { withFileTypes: true }); } catch { throw mend(`The folder “${folder}” isn’t there.`); }
  const names = all.filter((f) => f.isFile() && IMAGE.test(f.name) && !f.name.startsWith('.')).map((f) => path.join(folder, f.name)).sort();
  if (!names.length) throw mend(`There is no picture in “${folder}”.`);
  return names;
}

// Steps that change each point by itself. A photo of 24 megapixels takes 30 seconds for a handful of them, a small one three;
// so when it is made smaller right after them anyway, that is done before them. The result is the same to the eye.
const POINTWISE = new Set(['levels', 'curves', 'brightness', 'exposure', 'temperature', 'mono', 'hue', 'vibrance', 'tones']);
function sooner(steps) {
  const out = [];
  for (const s of steps) {
    let i = out.length;
    if (s.op === 'resize' && (s.args.long || s.args.percent < 100 || (s.args.width || s.args.height))) while (i && POINTWISE.has(out[i - 1].op)) i--;
    out.splice(i, 0, s);
  }
  return out;
}

/** The whole job as text. @returns { text, files: Map id -> { path, what }, … } */
function job({ steps, dir, title = 'Picture', major3 }) {
  const batch = steps[0]?.op === 'batch' ? pictures(steps[0].args.folder) : null, rest = sooner(batch ? steps.slice(1) : steps);
  const sources = (batch || [null]).slice(0, MOST), files = new Map(), taken = new Set(), notes = [];
  const outs = rest.filter((s) => s.op === 'export').length, first = rest.find((s) => s.op === 'open')?.args.file;
  if (batch && batch.length > MOST) notes.push(`Only the first ${MOST} of ${batch.length} pictures were done.`);
  const list = outs ? rest : [...rest, { op: 'export', args: { as: /\.jpe?g$/i.test(first || batch?.[0] || '') ? 'jpg' : 'png' } }];
  const deep = list.filter((s) => DEEP.has(s.op)).length > 1;
  const free = (name, end) => { let at = `${name}.${end}`; for (let i = 2; taken.has(at.toLowerCase()); i++) at = `${name} ${i}.${end}`; taken.add(at.toLowerCase()); return path.join(dir, at); };
  const peek = path.join(dir, '.after.png'), prior = path.join(dir, '.before.png'), sheet = path.join(dir, '.look.png'), out = [];
  sources.forEach((source, n) => {
    const body = [], stem = source && safe(path.basename(source).replace(/\.\w+$/, ''));
    if (source) body.push(call(0, 'open', { file: source, deep, quick: n > 0 && sources.length > 3 || undefined }));
    list.forEach((s, i) => {
      if (s.op === 'export') {
        const { as, size, print, bleed = 0, name, ...more } = s.args, it = size && SIZES[size], paper = it?.mm, extra = paper ? (2 * bleed / 25.4) * 300 : 0;
        const file = free(stem ? (outs > 1 && name ? `${stem} ${safe(name)}` : stem) : safe(name || title), as), id = String(files.size + 1);
        files.set(id, { path: file, what: [it?.says, as === 'psd' ? 'with its layers, for Photoshop' : '', print ? 'at 300 dpi for printing' : ''].filter(Boolean).join(', '), as, size });
        body.push(call(i + 1, 'export', { file, as, id, long: more.long, quality: more.quality, dpi: print || paper ? 300 : undefined, box: it ? [Math.round(it.w + extra), Math.round(it.h + extra)] : undefined }));
        if (print) notes.push('GIMP made it in RGB, not CMYK; most print shops change it themselves, but ask if yours wants CMYK.');
      } else for (const [name, args] of turned(s)) body.push(call(i + 1, name, s.op === 'open' ? { ...args, deep } : args, s.op));
    });
    if (!source) { const file = free(safe(title), 'xcf'); files.set('xcf', { path: file, what: 'with its layers, for GIMP' }); body.push(`(step ${list.length + 1} step-keep '((file . ${string(file)})))`); }
    if (n < SHEET) body.push(`(step ${list.length + 1} step-peek '((pair . ${batch && sources.length > 3 ? '#f' : '#t'})${n ? '' : ` (after . ${string(peek)}) (before . ${string(prior)})`}))`);
    out.push(`(guarded "${n + 1}" (lambda ()\n${body.join('\n')}\n(forget)))`);
  });
  out.push(`(if (pair? looks) (sheet ${string(sheet)} (if (> (img-w (car looks)) (* 1.25 (img-h (car looks)))) ${batch ? 2 : 1} ${batch ? 4 : 2}) ${batch ? 460 : 690}))`, '(say "over")');
  return { text: `(if three (load ${string(major3)}))\n${out.join('\n')}\n`, files, peek, prior, sheet, sources, list, notes: [...new Set(notes)] };
}

/** GIMP's own words made useful. */
function meant(why, line) {
  const w = why.replace(/^! /, '').replace(/^Error: /, '').replace(/^Procedure execution of [\w-]+ failed(?: on invalid input arguments)?:?\s*/i, '').trim();
  return `${line ? `“${line.slice(0, 90)}”: ` : ''}${/could not (?:be )?open|opening .* failed|not found|no such file|does not exist/i.test(w) ? 'that file could not be opened' : w || 'GIMP could not do it'}`;
}

/**
 * Does the job. @param o { steps, title, dir, program, run, step }
 * @returns { files, notes, width, height, layers, seconds, done, after, before, look }
 */
async function edit({ steps, title, dir, program, run, signal, step = () => {}, profile = path.join(os.tmpdir(), 'bob-gimp') }) {
  const codeDir = path.join(dir, '.job');
  fs.mkdirSync(codeDir, { recursive: true });
  const at = path.join(codeDir, 'job.scm'), newer = path.join(codeDir, 'steps-3.scm'), slashes = (f) => f.replace(/\\/g, '/');
  const it = job({ steps, title, dir, major3: slashes(newer) });
  fs.writeFileSync(at, `${fs.readFileSync(path.join(__dirname, 'steps.scm'), 'utf8')}\n${it.text}`);
  fs.writeFileSync(newer, fs.readFileSync(path.join(__dirname, 'steps-3.scm')));
  for (const v of ['2', '3']) fs.mkdirSync(`${profile}-${v}`, { recursive: true });
  const words = steps.some((s) => s.op === 'text'), many = it.sources.length;
  let line = 0, ended = 0;
  const over = new AbortController(); // GIMP 3 stays there after a mistake that nobody caught
  const said = await run(program.file, ['-i', '-d', '-s', ...(words ? [] : ['-f']), '--batch-interpreter=plug-in-script-fu-eval', '-b', `(load ${string(slashes(at))})`, '-b', '(gimp-quit 0)'], {
    ms: 180000 + 30000 * many, signal: signal ? AbortSignal.any([signal, over.signal]) : over.signal, env: { GIMP2_DIRECTORY: `${profile}-2`, GIMP3_DIRECTORY: `${profile}-3` },
    onLine: (l) => { if (/experienced an execution error/.test(l)) setTimeout(() => over.abort(), 1500).unref(); const m = /BOB (step|done|fail) (\d+)/.exec(l); if (!m) return; if (m[1] === 'step') line = Number(m[2]); else if (many > 1) step(`Picture ${++ended} of ${many}`); },
  }).catch((e) => { if (signal?.aborted || !over.signal.aborted) throw e; return { ...e, ms: 0 }; });
  const heard = [...`${said.err}\n${said.out}`.matchAll(/BOB (\w+) ?([^\r\n]*(?:\r?\n(?!\S*(?:Warning|Message|BOB)|\s*$)[^\r\n]+)*)/g)].map((m) => [m[1], m[2].trim()]);
  const of = (kind) => heard.filter(([k]) => k === kind).map(([, v]) => v);
  const fails = of('fail').map((f) => /^(\d+) (\d+) ([^]*)$/.exec(f)).filter(Boolean).map(([, n, l, why]) => ({ n: Number(n), why: meant(why, it.list[l - 1]?.line || '') }));
  const files = [...it.files.values()].filter((f) => fs.existsSync(f.path) && fs.statSync(f.path).size).map(({ path: p, what }) => ({ path: p, what }));
  if (fails.length && (fails.length === many || many === 1)) throw mend(fails[0].why);
  if (!of('over').length && !of('done').length) {
    const why = /^.*(?:error|failed|cannot|unable).*$/im.exec(said.err.replace(/^.*GEGL-Message.*$/gm, ''))?.[0];
    throw Object.assign(new Error(line ? `GIMP stopped at ${meant(why || '', it.list[line - 1]?.line)}` : `GIMP did not start as it should${why ? `: ${why.slice(0, 200)}` : '.'}`), { mend: line > 0 });
  }
  const [width, height] = (of('file')[0] || '').split(' ').map((n) => Math.round(Number(n)));
  const notes = [...new Set(of('note')), ...it.notes, ...(fails.length ? [`${fails.length} of ${many} pictures could not be done: ${fails.slice(0, 3).map((f) => `${path.basename(it.sources[f.n - 1])} (${f.why})`).join(', ')}.`] : [])];
  const there = (f) => (fs.existsSync(f) ? f : null);
  return { files, notes, width, height, layers: Number(of('layers')[0] || 1), seconds: Math.round(said.ms / 100) / 10, done: many - fails.length, after: there(it.peek), before: there(it.prior), look: there(it.sheet), size: [...it.files.values()][0]?.size || '' };
}

module.exports = { edit, job, sooner, data, turned, unfit, pictures, safe };
