'use strict';
// Compare on the same runner. Alternate order to reduce disk-cache and load bias.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const keys = ['residentBytes', 'startMs', 'installerBytes'];
function median(values) {
  if (values.length !== 5 || values.some(v => !Number.isFinite(v) || v <= 0)) throw Error('Need five valid Windows measurements');
  return [...values].sort((a,b) => a-b)[2];
}
function assess(before, after, note, base) {
  const failures = [];
  for (const key of keys) {
    const a = before[key], b = after[key];
    if (![a,b].every(v => Number.isFinite(v) && v > 0)) throw Error('No valid measurement for ' + key);
    if (b * 100 <= a * 105) continue;
    const reason = note?.base === base && note?.reasons?.[key];
    if (typeof reason !== 'string' || reason.trim().length < 20) failures.push(key);
  }
  return failures;
}
function installer(cwd) {
  const dir = path.join(cwd,'dist');
  const files = fs.readdirSync(dir).filter(n => /^Bob-Setup-.+\.exe$/i.test(n));
  if (files.length !== 1) throw Error('Expected exactly one installer in ' + dir);
  return fs.statSync(path.join(dir,files[0])).size;
}
function run(cwd, output) {
  const env = { ...process.env, REST_REPORT:output, REST_SPEED:'1' };
  const p = spawnSync(process.execPath, [path.join(__dirname,'windows.js')], {cwd,env,stdio:'inherit',timeout:150000,windowsHide:true});
  if (p.status !== 0) throw p.error || Error('Windows benchmark exited with ' + p.status);
  const rows = fs.readFileSync(output,'utf8').trim().split(/\r?\n/).map(JSON.parse);
  const rest = rows.find(r=>r.stage==='rest');
  if (!rest?.processes.length || !rest.windows.some(w=>w.page==='island') || !rows.find(r=>r.pages)?.pages.every(p=>p.ok))
    throw Error('Incomplete benchmark');
  return { residentBytes: rest.resident, startMs:rest.barMs };
}
function compare(baseDir, base) {
  if (!/^[a-f0-9]{40}$/.test(base)) throw Error('Expected exact baseline revision');
  const dirs = [path.resolve(baseDir),process.cwd()];
  const output = fs.mkdtempSync(path.join(process.cwd(),'test-output','performance-'));
  const rows = [[],[]];
  for (let i=0;i<5;i++) for (const side of i%2?[1,0]:[0,1])
    rows[side].push(run(dirs[side], path.join(output,side+'-'+i+'.jsonl')));
  const [before,after] = rows.map((list,i)=>({
    residentBytes:median(list.map(r=>r.residentBytes)), startMs:median(list.map(r=>r.startMs)), installerBytes:installer(dirs[i]),
  }));
  const file = path.join(__dirname,'exception.json');
  const note = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : null;
  const failures = assess(before,after,note,base);
  const summary = JSON.stringify({base,before,after,note,failures},null,2);
  fs.writeFileSync(path.join(output,'summary.json'),summary);
  console.log(summary);
  if (failures.length) throw Error('Increase over 5% without an explanation for this base in test/rest/exception.json — '+failures.join(', '));
}
if (require.main === module) {
  fs.mkdirSync('test-output',{recursive:true});
  compare(...process.argv.slice(2));
}
module.exports = { median, assess };
