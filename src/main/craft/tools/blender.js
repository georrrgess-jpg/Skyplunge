'use strict';
// Blender, out of sight: the model writes a short Python source with the kit in ../blender/bob, which runs in the user's own
// Blender. Only what ../blender/guard.py knows as harmless is let through. While it is being bettered there are quick, small
// pictures; the fine picture, the film and the files for other programs are made once, of the best version.
const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const { nameOf } = require('../shelf');
const { surroundings } = require('../run');
const wish = require('../blender/wish');
const { Live } = require('../blender/live');
const { brief, more } = require('../blender/brief');

const KIT = path.join(__dirname, '..', 'blender');
const BUILD_MS = 6 * 60e3, FILM_S = 9 * 60, QUICK = { size: [800, 600], samples: 24, seconds: 60 }, FINE = { size: [1600, 1200], samples: 128, seconds: 240 };
const OURS = ['bpy', 'bmesh', 'mathutils', 'math', 'random', 'colorsys', 'itertools', 'functools', 'bob'];
const OPENS = /\.(?:blend|glb|gltf|fbx|obj|stl|ply|usd[acz]?)$/i;
const NOTES = 40; // so many lines that a source prints go back to the model, each costs
const FORMATS = ['glb', 'fbx', 'obj', 'stl', '3mf', 'usd', 'ply'];
const live = new Live({ kit: kitTo });
const mend = (text) => Object.assign(new Error(text), { mend: true });

/** The kit as real files: in the finished program it is inside an archive that Blender cannot read. */
async function kitTo(dir) {
  const to = path.join(dir, 'kit');
  await fsp.mkdir(path.join(to, 'bob'), { recursive: true });
  for (const [from, into] of [[KIT, to], [path.join(KIT, 'bob'), path.join(to, 'bob')]]) for (const f of fs.readdirSync(from)) if (f.endsWith('.py')) await fsp.writeFile(path.join(into, f), fs.readFileSync(path.join(from, f)));
  return to;
}

/** What is wanted, by the user's words first and by the model's options where they say nothing. */
function wanted(request, options, project) {
  const said = wish.purpose(`${request}`), o = options || {}, before = project?.options || {};
  const list = String(o.format || o.formats || '').toLowerCase().split(/[^a-z0-9]+/).filter((f) => FORMATS.includes(f));
  const use = said.for || (/^(?:print|game|web|animation)$/.test(o.for || '') ? o.for : '') || '';
  const formats = [...new Set([...said.formats, ...list, ...(use === 'print' ? ['stl', '3mf'] : use === 'game' || use === 'web' ? ['glb'] : [])])];
  const dims = /^(\d{3,4})\s*x\s*(\d{3,4})$/.exec(o.size || ''), size = said.size || (dims ? [Number(dims[1]), Number(dims[2])] : null);
  return {
    for: use, formats, size: size && size.map((x) => Math.min(4096, Math.max(256, x))), faces: said.faces || Math.min(2e6, Number(o.faces) || 0),
    clear: said.clear || /^(?:clear|transparent|none)$/.test(o.background || ''), watch: said.watch, file: said.file, before,
  };
}

async function blender({ program, run, dir, step }, job, { ms = BUILD_MS, name = 'job' } = {}) {
  const kit = fs.existsSync(path.join(dir, 'kit')) ? path.join(dir, 'kit') : await kitTo(dir), file = path.join(dir, `${name}.json`), answer = path.join(dir, 'result.json');
  await fsp.rm(answer, { force: true });
  await fsp.writeFile(file, JSON.stringify({ out: dir, ...job }));
  const args = ['--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python', path.join(kit, 'runner.py'), '--', file], notes = [];
  const ended = await run(program.file, args, { ms, onLine: (line) => { if (line.startsWith('@@note ')) { if (notes.length < NOTES) notes.push(line.slice(7, 1007)); } else if (line.startsWith('@@')) step(line.slice(2)); } });
  let r = null;
  try { r = JSON.parse(await fsp.readFile(answer, 'utf8')); } catch {}
  if (!r) throw Object.assign(new Error(`Blender ended without a result (${ended.code}). ${`${ended.err}\n${ended.out}`.split('\n').filter((l) => /error|exception|cannot|failed|memory|OpenGL|Vulkan/i.test(l)).slice(-3).join(' ').slice(0, 400)}`), { crashed: true });
  if (r.old) throw Object.assign(new Error(`Your Blender is version ${r.old}. I need 4.0 or newer. The newest one is free at blender.org.`), { cannot: true });
  if (r.error) throw r.mend ? mend(r.error) : Object.assign(new Error(r.error), { trace: r.trace });
  // The maker handles a completely empty draft. Also catch a partial
  // scene, and check the final pass before it replaces a working draft.
  if (!job.mode && (r.files?.length || !job.sheet)) {
    const files = (r.files || []).filter((f) => {
      try { const s = fs.statSync(f.path); return s.isFile() && s.size > 0; } catch { return false; }
    });
    const has = (ext) => files.some((f) => f.path.toLowerCase().endsWith('.' + ext));
    if (!has('blend') || !has('png')) throw mend('The scene or its picture is missing. Check the scene and render again.');
    const missing = (job.formats || []).filter((ext) => !has(ext === 'usd' ? 'usdc' : ext));
    if (missing.length) r.notes.push('Missing exports: ' + missing.join(', ') + '. The Blender scene is available.');
    r.files = files;
  }
  return { ...r, said: notes };
}

/** A graphics card makes it quicker, but its driver may take Blender down with it: then it goes on without, and stays so. */
let card = true;
async function carefully(o, job, how) {
  try {
    return await blender(o, { ...job, gpu: card }, how);
  } catch (e) {
    if (e.late) throw mend('It took longer than a few minutes, so it was stopped. Make it lighter: fewer copies, less detail, no fuse or booleans in loops.');
    if (!e.crashed || !card) throw e.crashed ? mend(`${e.message}\nIt may be too much at once: fewer copies, less detail, no booleans on very fine meshes.`) : e;
    card = false;
    return blender(o, { ...job, gpu: false }, how);
  }
}

const n = (x) => (Math.abs(x) >= 100 ? Math.round(x) : Number(x.toPrecision(3)));
const unitOf = (f) => (Math.abs(f.unit - 0.001) < 1e-6 ? 'mm' : Math.abs(f.unit - 0.01) < 1e-6 ? 'cm' : 'm');
/** What is told about it: short, and in words. */
function told(f) {
  const out = { size: `${f.size.map(n).join(' × ')} ${unitOf(f)}`, faces: f.faces, objects: f.objects };
  if (f.export_faces) out['faces in the file'] = f.export_faces;
  if (f.frames > 1) out.length = `${n(f.frames / 24)} s`;
  if (f.print) Object.assign(out, { 'printed size': `${f.print.mm.join(' × ')} mm`, 'open edges': f.print.open, material: `${f.print.volume} cm³` });
  return Object.defineProperty(out, 'all', { value: f, enumerable: false }); // for the critic
}
const listed = (files) => files.filter((f, i) => fs.existsSync(f.path) && files.findIndex((x) => x.path === f.path) === i);

/** Where a file is that they have named: a whole path, or a name in the places where people keep things. */
function theirs(name) {
  if (!name || !OPENS.test(name)) return '';
  const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };
  if (path.isAbsolute(name)) return isFile(name) ? name : '';
  const homes = [...new Set([os.homedir(), process.env.OneDrive].filter(Boolean))], found = [];
  const look = (dir, deep) => {
    let all = [];
    try { all = fs.readdirSync(dir, { withFileTypes: true }).slice(0, 4000); } catch { return; }
    for (const f of all) {
      const at = path.join(dir, f.name);
      if (f.isFile() && f.name.toLowerCase() === path.basename(name).toLowerCase()) found.push({ at, time: fs.statSync(at).mtimeMs });
      else if (deep && f.isDirectory() && !/^(?:\.|node_modules$|Earlier versions$)/.test(f.name)) look(at, deep - 1);
    }
  };
  for (const h of homes) for (const d of ['Desktop', 'Documents', 'Downloads', '3D Objects']) look(path.join(h, d), 2);
  return found.sort((a, b) => b.time - a.time)[0]?.at || '';
}

/** Their file is read before a word is written: what is in it, how big, and what is wrong with it. Always a copy. */
async function prepare({ request, project, dir, program, signal, step, run }) {
  const { file } = wish.purpose(request);
  const from = file ? theirs(file) : project?.options?.theirs || '';
  if (file && !from) throw Object.assign(new Error(`I can’t find “${path.basename(file)}” on your desktop or in your documents and downloads.`), { cannot: true });
  if (!from || !fs.existsSync(from)) return {};
  step(`Looking into ${path.basename(from)}`);
  const into = path.join(dir, 'theirs');
  await fsp.mkdir(into, { recursive: true });
  const copy = path.join(into, path.basename(from));
  await fsp.copyFile(from, copy);
  const r = await blender({ program, run, dir: into, step }, { name: 'look', mode: 'look', file: copy }, { ms: 120000 });
  return { file: { from, copy }, options: { theirs: from }, given: `It works on a copy of their file ${path.basename(from)}, which is open when your source begins; get its objects with bob.got("NAME"). In it:\n${r.objects.map((o) => JSON.stringify(o)).join('\n').slice(0, 6000)}` };
}

async function make(o) {
  const { source, options, dir, request, project, finishes, signal } = o, name = nameOf(o.title), w = wanted(request, options, project), { file } = o.ready || {};
  if (file) options.theirs = file.from;
  else delete options.theirs;
  const job = { name, source, file: file?.copy, for: w.for, faces: w.faces, clear: w.clear, sheet: true };
  const quick = shape(w.size, QUICK.size);
  const r = finishes ? await carefully(o, { ...job, ...QUICK, size: quick, film: false, formats: w.for === 'print' ? ['stl'] : [] })
    : await carefully(o, { ...job, ...FINE, size: w.size || FINE.size, formats: w.formats, film_size: [1280, 720], seconds: FILM_S }, { ms: FILM_S * 1500 });
  if (w.watch && !live.on) await live.open(o.program.file, { env: surroundings() }).catch((e) => r.notes.push(e.message));
  if (live.on) await live.show({ source, name, file: file?.copy }, signal).catch(() => {});
  return { files: listed(r.files), pictures: r.pictures.filter((p) => fs.existsSync(p)), facts: told(r.facts), notes: [...r.said, ...r.notes], options };
}

/** The same shape as what is wanted in the end, only small. */
const shape = (size, [w]) => (size ? [Math.round((w * size[0]) / Math.max(...size) / 2) * 2, Math.round((w * size[1]) / Math.max(...size) / 2) * 2] : QUICK.size);

async function finish(o) {
  const { source, options, dir, request, project, step } = o, name = nameOf(o.title), w = wanted(request, options, project), { file } = o.ready || {};
  const old = o.made, all = old.facts.all || {}, moves = all.frames > 1;
  // While the finest is made, what is there already stays whole: if anything goes wrong they get that.
  const into = path.join(dir, 'final');
  await fsp.mkdir(into, { recursive: true });
  const job = { name, source, file: file?.copy, for: w.for, faces: w.faces, clear: w.clear, sheet: false, formats: w.formats, film: false, texture: w.for === 'web' ? 1024 : 2048 };
  let r;
  try {
    step('Making the fine version');
    r = await carefully({ ...o, dir: into }, { ...job, ...FINE, size: w.size || FINE.size, samples: moves ? 64 : FINE.samples }, { ms: BUILD_MS * 1.5 });
  } catch (e) {
    if (o.signal?.aborted) throw e;
    const warning = 'I kept the preview because the final render failed.' + (w.formats.length ? ' Check the file list for missing exports.' : '');
    return { ...old, notes: [...old.notes, warning], tells: [warning] };
  }
  const out = { files: listed(r.files), pictures: listed(r.files.filter((f) => /\.png$/i.test(f.path) && f.what === 'the picture')).map((f) => f.path), facts: told({ ...all, ...r.facts }), notes: [...old.notes, ...r.notes] };
  out.tells = r.notes.filter((s) => s.startsWith('Missing exports:'));
  if (moves) {
    const film = await filmed({ ...o, dir: into }, { name, source, file: file?.copy, size: [1280, 720], film_size: filmSize(w.size) });
    if (film) out.files.splice(1, 0, film.file), out.notes.push(...film.notes);
    else {
      const warning = 'I couldn’t export the film. The movement is in the .blend file.';
      out.notes.push(warning);
      out.tells.push(warning);
    }
  }
  return out;
}
const filmSize = (size) => { const [w, h] = size || [1280, 720], f = Math.min(1, 1280 / Math.max(w, h)); return [Math.round((w * f) / 2) * 2, Math.round((h * f) / 2) * 2]; };

/** Blender's quick engine films in a fraction of the time, but only with a graphics card; without one the slow one does it. */
async function filmed(o, job) {
  for (const engine of card ? ['eevee', 'cycles'] : ['cycles']) {
    try {
      const r = await blender(o, { ...job, mode: 'film', engine, gpu: card, samples: engine === 'eevee' ? 48 : 24, seconds: FILM_S }, { ms: (FILM_S + 180) * 1000, name: `film-${engine}` });
      return { file: r.files[0], notes: r.notes };
    } catch (e) {
      if (o.signal?.aborted || /stopped/.test(e.message)) throw e;
    }
  }
  return null;
}

/** A first look before Blender is started. What counts is the allow-list in ../blender/guard.py, inside Blender. */
function check(source) {
  const bad = [];
  if (!/\bbob\b/.test(source)) bad.push('It does not use bob. Begin with “import bob”.');
  for (const m of source.matchAll(/^[ \t]*(?:from[ \t]+([\w.]+)[ \t]+import|import[ \t]+([^\n#;]+))/gm)) for (const name of (m[1] || m[2]).split(',')) {
    const top = name.trim().split(/[\s.]/)[0];
    if (top && !OURS.includes(top)) bad.push(`import ${top} is not allowed; there are ${OURS.join(', ')}.`);
  }
  if (/(?:^|[^\w.])(?:open|exec|eval|compile|getattr|setattr|globals|__import__)\s*\(/.test(source)) bad.push('open, exec, eval, getattr and the like are not allowed. Files are written for you.');
  if (/\bbpy\.(?:app|utils|types|msgbus|path)\b|\bbpy\.ops\.(?:wm|script|text|preferences|render|export_\w+|import_\w+)\b/.test(source)) bad.push('Only bpy.data, bpy.context and modelling operators are allowed. Rendering, saving and exporting are done for you.');
  return bad;
}

module.exports = {
  key: 'blender', name: 'Blender', makes: '3D models, scenes, characters, renders, animations, game assets, figures to print',
  find: {
    places: ['%ProgramFiles%\\Blender Foundation\\*\\blender.exe', '%ProgramFiles(x86)%\\Steam\\steamapps\\common\\Blender\\blender.exe', '%ProgramFiles%\\Steam\\steamapps\\common\\Blender\\blender.exe', '%LOCALAPPDATA%\\Programs\\Blender*\\blender.exe', 'C:\\ProgramData\\chocolatey\\lib\\blender.portable\\tools\\*\\blender.exe', '%USERPROFILE%\\scoop\\apps\\blender\\current\\blender.exe', 'D:\\Program Files\\Blender Foundation\\*\\blender.exe', 'D:\\SteamLibrary\\steamapps\\common\\Blender\\blender.exe'],
    exe: ['blender.exe'], path: ['blender'], linux: ['/usr/bin/blender', '/snap/bin/blender'],
  },
  missing: 'Blender isn’t on this PC. It’s free at blender.org; once it’s there I can make that.',
  without: (text, { subject, part }) => [
    ...(subject ? [{ label: 'Show a hologram', can: 'shall I show it as a hologram', words: /\bhologram\b/i, say: `Show me ${subject} as a hologram` }] : []),
    ...(part ? [{ label: 'Make a part to print', can: 'make a plain part to print', words: /\b(?:part|print\w*)\b/i, tool: 'shape', text: /\bprint/i.test(text) ? text.replace(/,? (?:in|with|using) blender\b/i, '') : `${text.replace(/,? (?:in|with|using) blender\b/i, '').replace(/[.!?\s]+$/, '')}, as a part to 3D-print` }] : []),
  ],
  asks: 'May I start Blender out of sight to make 3D things? Your own files stay as they are.',
  wants: wish.wants, follows: wish.follows,
  starter: require('../blender/workshop').starter,
  brief, more, check, make, prepare, finish, critic: 'model',
  open: (made) => made.files.find((f) => /\.blend$/i.test(f.path))?.path || made.files[0]?.path,
  sure: true, // follows() is strict enough by itself
  live, theirs, wanted, told, kitTo, QUICK, FINE,
};
