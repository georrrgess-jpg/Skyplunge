'use strict';
// Export measurements only. Keep local paths, messages, process IDs and traces out of the summary.
const fs = require('node:fs');
const path = require('node:path');
const [lab, paired, output, duration = '480', prefix = 'final-speed', ...repeats] = process.argv.slice(2);
const minutes = Number(duration);
if (!Number.isSafeInteger(minutes) || minutes < 10 || minutes % 10) throw Error('Choose a multiple of ten minutes');
const read = (dir, name) => fs.readFileSync(path.join(dir, name + '.jsonl'), 'utf8').trim().split(/\r?\n/).map(JSON.parse);
const valid = (m) => m?.resident > 0 && m?.committed > 0 && m.processes.length > 0 &&
  m.processes.every(p => p.resident > 0 && p.committed > 0);
function snapshots(label, stages) {
  const rows = read(lab, label);
  const lines = ['utc,stage,elapsedMs,privateResidentBytes,privateCommitBytes,mainHeapBytes,processes,windows'];
  for (const stage of stages) {
    const m = rows.find(r => r.stage === stage);
    if (!valid(m)) throw Error('Missing Windows sample for ' + stage);
    lines.push([m.time, stage, m.ms, m.resident, m.committed, m.heap.heapUsed, m.processes.length, m.windows.length].join(','));
  }
  return lines;
}
const latency = ['series,version,run,utc,barMs,privateResidentBytes,privateCommitBytes,ring1Ms,ring2Ms,ring3Ms,ring4Ms,ring5Ms,coldSettingsMs,historyMs,memoryMs,settingsMs,historyAgainMs,settingsAgainMs'];
const sets = [paired, ...repeats].flatMap((folder, index) => [
  [folder, '0-', '8.1', 0, 'alternating-' + (index + 1)], [folder, '1-', '8.2', 0, 'alternating-' + (index + 1)],
]);
for (const [dir, name, version, start, series] of [[lab, 'calm-base', '8.1', 1, 'separate'], [lab, prefix, '8.2', 1, 'separate'], ...sets]) {
  for (let run = 0; run < 5; run++) {
    const rows = read(dir, name + (start + run));
    const rest = rows.find(r => r.stage === 'rest');
    const rings = rows.find(r => r.ringMs)?.ringMs;
    const pages = rows.find(r => r.pages)?.pages;
    if (!valid(rest) || !rest.barMs || rings?.length !== 5 || pages?.length !== 6 || !pages.every(p => p.ok))
      throw Error('Incomplete timing run for ' + name + (start + run));
    latency.push([series, version, run + 1, rest.time, rest.barMs, rest.resident,
      rest.committed, ...rings, ...pages.map(p => p.ms)].join(','));
  }
}
// The overnight observation can outlast a local build. Never create a row for
// an interval we have not observed, or label an unfinished observation complete.
const run = read(lab, 'soak');
const intervals = run.filter(m => /^minute-\d+0$/.test(m.stage)).length;
if (intervals > minutes / 10 || run.some(m => m.error)) throw Error('Unexpected stability data');
const soak = snapshots('soak', ['started', 'rest', 'minute-1', ...Array.from({ length: intervals }, (_, i) => 'minute-' + (i + 1) * 10)]);
const quiet = snapshots('silent-cycle', ['off', 'listening', 'listening-idle', 'off-idle']);
fs.mkdirSync(output, { recursive: true });
for (const [name, lines] of Object.entries({ latency, [intervals === minutes / 10 ? 'soak-' + minutes : 'soak-partial']: soak, quiet }))
  fs.writeFileSync(path.join(output, name + '.csv'), lines.join('\n') + '\n');
