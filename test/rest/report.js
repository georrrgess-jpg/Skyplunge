'use strict';
// Publish counts and synthetic workloads only. Never record window titles, paths or user input.
const fs = require('node:fs');
const path = require('node:path');
const [dir, prefix, dest] = process.argv.slice(2);
const read = (n) =>
  fs
    .readFileSync(path.join(dir, prefix + n + '.jsonl'), 'utf8')
    .trim()
    .split(/\r?\n/)
    .map(JSON.parse);
const rows = ['run,utc,stage,elapsedMs,barMs,privateResidentBytes,privateCommitBytes,totalWorkingBytes,mainHeapBytes'];
const processes = ['run,stage,pid,type,windows,privateResidentBytes,privateCommitBytes,workingBytes'];
const parts = ['run,stage,part,sampledLiveBytes,initialHeapDeltaBytes,windowIds'];
const times = ['run,job,elapsedMs'];
for (let n = 1; n <= 5; n++) {
  const run = read(n);
  if (
    !['started', 'rest', 'minute-1', 'minute-60', 'ten-jobs'].every((stage) => run.some((x) => x.stage === stage)) ||
    run.some((m) => m.error || m.settingsError)
  )
    throw Error('Incomplete run ' + n);
  for (const m of run) {
    if (!m.stage) continue;
    if (!m.resident || !m.committed) throw Error('Missing private readings');
    rows.push(
      [
        n,
        m.time,
        m.stage,
        m.ms,
        m.barMs,
        m.resident,
        m.committed,
        m.processes.reduce((s, p) => s + (p.workingKB || 0) * 1024, 0),
        m.heap.heapUsed,
      ].join(','),
    );
    for (const p of m.processes) {
      const pages = m.windows.filter((w) => w.pid === p.pid).map((w) => w.id + '-' + w.page + (w.visible ? '' : '-hidden'));
      processes.push([n, m.stage, p.pid, p.name || p.type, pages.join('|'), p.resident, p.committed, p.workingKB * 1024 || ''].join(','));
    }
    for (const [name, p] of Object.entries(m.parts))
      parts.push([n, m.stage, name, p.sampledLive, p.startupHeapDelta, p.windows.join('|')].join(','));
    if (m.jobs) {
      if (m.jobs.length !== 10) throw Error('Missing jobs');
      for (const [job, ms] of m.jobs) times.push([n, job, ms].join(','));
    }
  }
}
fs.mkdirSync(dest, { recursive: true });
for (const [name, data] of Object.entries({ totals: rows, processes, parts, jobs: times }))
  fs.writeFileSync(path.join(dest, name + '.csv'), data.join('\n') + '\n');
