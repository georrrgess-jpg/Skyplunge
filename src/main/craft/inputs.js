'use strict';
// What a tool gets from elsewhere as files: the render that another job has made, a table that was found, the text of an essay,
// a photo that the user named. Each is copied, never used in place, so that nothing of the user's can be written over, and lies
// beside the source under a plain name, which every program can open: small letters, no blanks, nothing outside ASCII.
const fs = require('fs');
const path = require('path');

const MOST = 24; // files for one job
const BIG = 512 << 20; // what is larger than this in all stays where it is
const KINDS = {
  picture: /^(?:png|jpe?g|webp|gif|bmp|tiff?|svg|heic|psd)$/, sound: /^(?:wav|mp3|flac|ogg|m4a|aac|aiff?|opus)$/, notes: /^midi?$/,
  film: /^(?:mp4|mov|mkv|webm|avi|m4v)$/, model: /^(?:blend|stl|obj|glb|gltf|fbx|step|stp|3mf|ply|dae|usd[az]?)$/, table: /^(?:csv|tsv|xlsx?|ods)$/,
  slides: /^(?:pptx?|odp|key)$/, text: /^(?:md|txt|docx?|odt|rtf|pdf|srt|vtt|tex|html?|json)$/,
};
const kindOf = (file) => { const ext = path.extname(file).slice(1).toLowerCase(); return Object.keys(KINDS).find((k) => KINDS[k].test(ext)) || 'file'; };

/** "Füchse im Schnee.PNG" to fuchse-im-schnee.png, and never the same twice. */
function plainName(file, taken = new Set()) {
  const { name, ext } = path.parse(path.basename(file)), end = ext.toLowerCase().replace(/[^.a-z0-9]/g, '');
  const base = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'file';
  const free = /^(?:con|prn|aux|nul|com\d|lpt\d)$/.test(base) ? `${base}-1` : base;
  for (let n = 1; ; n++) {
    const to = `${free}${n > 1 ? `-${n}` : ''}${end}`;
    if (!taken.has(to)) return taken.add(to), to;
  }
}

/** How large a picture is, from the first bytes of the file; '' when they do not say. */
function sizeOf(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const head = Buffer.alloc(32);
    fs.readSync(fd, head, 0, 32, 0);
    if (head.readUInt32BE(0) === 0x89504e47) return `${head.readUInt32BE(16)} x ${head.readUInt32BE(20)}`;
  } catch {} finally { if (fd !== undefined) try { fs.closeSync(fd); } catch {} }
  return '';
}

/**
 * Copies what is handed on into a folder of the job's own.
 * @param list [{ path, what, kind, from }], or { name, text } for what exists only as words yet  @param dir where to
 * @returns [{ name, path, what, kind, from, size, was: where it came from, for tools that only ever read }]
 */
function collect(list, dir) {
  const taken = new Set(), out = [];
  let left = BIG;
  for (const it of list) {
    if (out.length >= MOST) break;
    try {
      const own = it.text !== undefined, size = own ? Buffer.byteLength(it.text) : fs.statSync(it.path).size;
      if (!size || size > left || (!own && !fs.statSync(it.path).isFile())) continue;
      fs.mkdirSync(dir, { recursive: true });
      const name = plainName(own ? it.name : it.path, taken), to = path.join(dir, name);
      own ? fs.writeFileSync(to, it.text) : fs.copyFileSync(it.path, to, fs.constants.COPYFILE_FICLONE);
      left -= size;
      out.push({ name, path: to, what: it.what || '', kind: it.kind || kindOf(name), from: it.from || '', size, was: own ? to : it.path });
    } catch {} // moved or locked since: the source is told what there is, and not what there was
  }
  return out;
}

/** Lays them into the folder where one version is made. @returns the same with their paths there */
function place(inputs, into) {
  return inputs.map((i) => {
    const to = path.join(into, i.name);
    if (!fs.existsSync(to)) fs.copyFileSync(i.path, to, fs.constants.COPYFILE_FICLONE);
    return { ...i, path: to };
  });
}

/** For whoever writes the source. */
const tell = (inputs) => (inputs.length ? `These files lie in the folder where your source runs. Open them by these names, and write over none of them:\n${inputs.map((i) => {
  const pixels = i.kind === 'picture' ? sizeOf(i.path) : '';
  return `- ${i.name}: ${[i.kind, i.what && i.what !== i.kind ? i.what : '', pixels && `${pixels} pixels`, i.from && `from “${i.from}”`].filter(Boolean).join(', ')}`;
}).join('\n')}` : '');

/**
 * The source for a tool that opens files by their whole path. The model writes the plain name and that is what is kept, so that
 * a change next week still finds the file, whatever folder it lies in by then.
 */
function located(source, inputs = []) {
  let out = String(source);
  for (const i of inputs) out = out.replace(new RegExp(`(^|[\\s"'“(=:])${i.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[\\s"'”)|,;])`, 'gim'), (_, before) => before + i.path);
  return out;
}

module.exports = { collect, place, tell, located, plainName, kindOf };
