'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { table, ext } = require('./pattern');
const stale = () => Error('That item changed. Check the original and start again.');
const stamp = (s) => [s.dev,s.ino,s.birthtimeNs].join(':');
async function inspect(file,dir=false) {
  const s = await fs.lstat(file,{bigint:true});
  if (s.isSymbolicLink() || !s.ino || (dir ? !s.isDirectory() : !s.isFile() || s.nlink !== 1n)) throw stale();
  return dir ? stamp(s) : stamp(s) + ':' + s.size + ':' + s.mtimeNs;
}
async function folder(root) {
  if (!path.isAbsolute(root) || root === path.parse(root).root || /^\\\\/.test(root) ||
      /(?:^|[\\/])(?:windows|program files(?: \(x86\))?|programdata|appdata|\.git)(?:[\\/]|$)/i.test(root)) throw Error('Choose a local working folder.');
  const id = await inspect(root,true);
  const entries = (await fs.readdir(root,{withFileTypes:true})).filter((d) => !/^[.$]|[\\/:*?"<>|\x00-\x1f]|[ .]$/.test(d.name));
  const files = entries.filter((d) => d.isFile() && ext(d.name) && !/^(?:desktop\.ini|thumbs\.db)$/i.test(d.name))
    .map((d) => d.name).sort((a,b) => a.localeCompare(b,undefined,{numeric:true}));
  const dirs = entries.filter((d) => d.isDirectory()).map((d) => d.name);
  if (files.length < 3 || files.length > 1000 || !dirs.length || dirs.length > 80) throw Error('Choose a folder with 3 to 1,000 regular files and 1 to 80 destination subfolders. Create the subfolders first.');
  const sub = new Map(), ids = [];
  for (const dir of dirs) sub.set(dir,await inspect(path.join(root,dir),true));
  for (const name of files) ids.push(await inspect(path.join(root,name)));
  return {root,id,files,dirs,sub,ids};
}
async function paths(f,i,to) {
  const dir = path.join(f.root,to);
  if (!f.sub.has(to) || await inspect(f.root,true) !== f.id || await inspect(dir,true) !== f.sub.get(to)) throw stale();
  return [path.join(f.root,f.files[i]), path.join(dir,f.files[i])];
}
// Create the new directory entry exclusively. Neither direction can overwrite
// a file. An interrupted transfer leaves the data intact at both names.
async function transfer(f,i,to,undo=false) {
  const names = await paths(f,i,to);
  const [from,dest] = undo ? names.reverse() : names;
  if (await inspect(from) !== f.ids[i]) throw stale();
  await fs.link(from,dest);
  await paths(f,i,to);
  for (const file of [from,dest]) {
    const s = await fs.lstat(file,{bigint:true});
    if (!s.isFile() || s.nlink !== 2n || stamp(s) + ':' + s.size + ':' + s.mtimeNs !== f.ids[i]) throw stale();
  }
  await fs.unlink(from);
  return () => transfer(f,i,to,true);
}
async function moves(f) {
  if (await inspect(f.root,true) !== f.id) throw stale();
  const now = new Set(await fs.readdir(f.root)), missing = f.files.filter((n) => !now.has(n));
  if (!missing.length) return [];
  const changes = [];
  for (const dir of f.dirs) {
    if (await inspect(path.join(f.root,dir),true) !== f.sub.get(dir)) throw stale();
    const names = new Set(await fs.readdir(path.join(f.root,dir)));
    for (const n of missing) if (names.has(n)) {
      const i = f.files.indexOf(n);
      if (await inspect(path.join(f.root,dir,n)) === f.ids[i]) changes.push({i,after:dir});
    }
  }
  if (changes.length !== missing.length) throw Error('Some files moved outside these subfolders or changed. Start again.');
  return changes;
}
async function readRows(file) {
  if (!/\.(?:tsv|txt|csv)$/i.test(file) || /^\\\\/.test(file)) throw Error('Choose a local UTF-8 .csv, .tsv or .txt file.');
  await inspect(file);
  const handle = await fs.open(file,'r');
  try {
    const data = Buffer.alloc(500001);
    const { bytesRead } = await handle.read(data,0,data.length,0);
    if (bytesRead >= data.length) throw Error('Choose a file under 500 KB.');
    return table(new TextDecoder('utf-8',{fatal:true}).decode(data.subarray(0,bytesRead)),/\.csv$/i.test(file));
  } finally { await handle.close(); }
}
function delta(before,after,target) {
  if (before.length !== after.length || after[0].length > Math.max(before[0].length,target+1)) throw stale();
  const edits = [];
  before.forEach((r,i) => {
    if (r.some((v,j) => j !== target && v !== (after[i][j] || ''))) throw Error('Only change the chosen result column. Reopen the file for structural changes.');
    if ((r[target] || '') !== (after[i][target] || '')) edits.push({i,after:after[i][target] || ''});
  });
  return edits;
}
module.exports = { folder, transfer, moves, readRows, delta };
