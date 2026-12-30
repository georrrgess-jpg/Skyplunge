'use strict';
// Normalize the id together with its provider. Several unrelated providers share 1001.
// Explanations describe a recorded failure mode, never guilt by proximity to an update.
const learn = 'https://learn.microsoft.com/en-us/';
const troubleshooting = learn + 'troubleshoot/windows-server/';
const debuggerDocs = learn + 'windows-hardware/drivers/debugger/';
const sources = {
  restart: [learn + 'troubleshoot/windows-client/performance/event-id-41-restart', 'Unexpected restarts'],
  events: [troubleshooting + 'performance/troubleshoot-unexpected-reboots-system-event-logs', 'Reboot events'],
  error: [troubleshooting + 'performance/troubleshoot-application-service-crashing-behavior', 'Application crashes'],
  heat: [learn + 'windows-hardware/design/device-experiences/examples--requirements-and-diagnostics', 'Thermal events'],
  pressure: [troubleshooting + 'performance/troubleshoot-application-service-memory-leaks', 'Low virtual memory'],
  disk: [troubleshooting + 'backup-and-storage/troubleshoot-data-corruption-and-disk-errors', 'Storage errors'],
  check: [debuggerDocs + 'bug-check-code-reference2', 'Stop codes'],
  status: [learn + 'openspecs/windows_protocols/ms-erref/596a1078-e883-4972-9bbc-49e60bebca55', 'Windows status codes'],
  managed: [learn + 'shows/inside/e0434352', '.NET exceptions'],
  fast: [learn + 'shows/inside/c0000409', 'Fail-fast exceptions'],
  graphics: [debuggerDocs + 'bug-check-0x116---video-tdr-failure', 'Graphics timeout'],
  driver: [debuggerDocs + 'bug-check-0x9f--driver-power-state-failure', 'Power-state failure'],
  hardware: [debuggerDocs + 'bug-check-0x124---whea-uncorrectable-error', 'Hardware errors'],
};
const backup = 'Back up important files before troubleshooting hardware.';
const guides = {
  app: 'Check for an update from the app’s publisher.',
  memory: 'Save your work and review memory use in Task Manager.',
  restart: 'Check Reliability Monitor for a matching failure.',
  driver: 'Review recent driver changes in Device Manager.',
  backup, heat: 'Let the PC cool down and check that the vents are clear.',
};
const table = {
  // Failure mode, description, next step, source, confidence in the reported mode.
  '116': ['graphics', 'Windows could not restart the display driver after a timeout.', 'driver', 'graphics'],
  '9F': ['power-state', 'A driver did not finish changing power state.', 'driver', 'driver'],
  '124': ['hardware', 'Windows reported an uncorrectable hardware error.', 'backup', 'hardware'],
  // A driver, a program, memory chips or a damaged file can all end in these, so the record alone is not strong evidence.
  '1A': ['memory-check', 'Windows stopped after a memory management error, which can involve a driver or hardware.', 'backup', 'check', 'Possible'],
  '7A': ['storage-read', 'Windows could not read required data from storage into memory.', 'backup', 'check'],
  '7B': ['boot-device', 'Windows lost access to the system drive during startup.', 'backup', 'check'],
  'D1': ['driver-access', 'A driver tried to use an invalid or unavailable memory address.', 'driver', 'check'],
  '133': ['watchdog', 'Windows stopped because a high-priority operation took too long.', 'driver', 'check'],
  'EF': ['critical-process', 'An essential Windows process ended unexpectedly.', 'restart', 'check'],
  '50': ['page-fault', 'Windows tried to use invalid system memory.', 'restart', 'check', 'Possible'],
  'C0000005': ['access', 'The program tried to access memory it could not use.', 'app', 'error', 'Possible'],
  'C0000374': ['heap', 'Windows detected corruption in the program’s memory.', 'app', 'error'],
  'C00000FD': ['stack', 'The program ran out of stack space.', 'app', 'status'],
  'C0000017': ['allocation', 'The program could not allocate the memory it needed.', 'memory', 'status'],
  'C000012D': ['commit', 'Windows reached its limit for committed memory.', 'memory', 'status'],
  'C0000135': ['missing-library', 'A library the program needed could not be found.', 'app', 'status'],
  'C000007B': ['image', 'Windows could not load a program file in its current format.', 'app', 'status'],
  'C000001D': ['instruction', 'The processor encountered an unsupported instruction.', 'app', 'status'],
  'C0000094': ['division', 'The program tried to divide an integer by zero.', 'app', 'status'],
  'C0000409': ['fail-fast', 'The program stopped itself after detecting a serious problem.', 'app', 'fast'],
  'E0434352': ['dotnet', 'A .NET exception stopped the program.', 'app', 'managed'],
};
const MIN = 60000, DAY = 1440 * MIN;
const leaf = v => String(v || '').split(/[\\/]/).pop().replace(/[^\p{L}\p{N} _()+.\-]/gu, '').trim().slice(0, 90);
const version = v => /^\d{1,6}(?:\.\d{1,8}){0,4}$/.test(v) ? String(v) : '';
function code(value, decimal = false) {
  const s = String(value ?? '').trim();
  const n = decimal && /^\d{1,10}$/.test(s) ? Number(s) : /^(?:0x)?[\da-f]{1,8}$/i.test(s) ? parseInt(s, 16) : 0;
  return n > 0 && n <= 0xffffffff ? n.toString(16).toUpperCase() : '';
}
const shown = c => c ? '0x' + c.padStart(8, '0') : '';
const fact = {
  crash: 'Program stopped', hang: 'Program stopped responding', restart: 'Unexpected restart',
  check: 'Windows stop code', heat: 'Critical thermal shutdown', pressure: 'Low virtual memory',
  io: 'Storage request retried or reset', block: 'Disk reported a bad block', whea: 'Hardware error recorded',
  update: 'Windows update installed', driver: 'Device configured', display: 'Display driver recovered',
  report: 'Error report', reliability: 'Reliability record', dump: 'Dump file created', log: 'Unexpected shutdown logged',
};
// Windows Error Reporting numbers its details differently for each kind of failure: where the program, the module, its
// version and the code are. Apps from the Store come with the name of their package.
const forms = {
  APPCRASH: { app: 1, module: 4, version: 5, code: 7 }, BEX: { app: 1, module: 4, version: 5, code: 8 }, BEX64: { app: 1, module: 4, version: 5, code: 8 },
  MOAPPCRASH: { store: 1, module: 5, version: 6, code: 8 }, MOBEX: { store: 1, module: 5, version: 6, code: 9 },
  CLR20R3: { app: 1, module: 4, version: 5, always: 'E0434352' },
  APPHANGB1: { app: 1, hang: true }, APPHANGXPROCB1: { app: 1, hang: true }, MOAPPHANG: { store: 1, hang: true }, MOAPPHANGXPROC: { store: 1, hang: true },
};
/** @param e.type the kind of report  @param e.p its details, in order. Reports already taken apart are left as they are. */
function unpack(e) {
  if (!e.type) return e;
  const form = Object.hasOwn(forms, String(e.type).toUpperCase()) && forms[String(e.type).toUpperCase()];
  if (!form || !Array.isArray(e.p)) return;
  const p = (n) => (n ? String(e.p[n - 1] ?? '') : '');
  return { ...e, app: form.store ? p(form.store).split('_')[0] : p(form.app), module: p(form.module), version: p(form.version), code: form.always || p(form.code), hang: !!form.hang };
}
function event(e) {
  const name = String(e.source).toLowerCase().replace(/^microsoft-windows-/, '');
  const id = Number(e.id), at = Number(e.at);
  if (!(at > 0 && at < 8640000000000000)) return;
  const k = name === 'application error' && id === 1000 ? 'crash' :
    name === 'application hang' && id === 1002 ? 'hang' :
    name === 'kernel-power' && id === 41 ? 'restart' :
    name === 'kernel-power' && id === 86 ? 'heat' :
    name === 'eventlog' && id === 6008 ? 'log' :
    ['wer-systemerrorreporting', 'bugcheck'].includes(name) && id === 1001 ? 'check' :
    name === 'resource-exhaustion-detector' && id === 2004 ? 'pressure' :
    name === 'disk' && id === 7 ? 'block' :
    /^(disk|storport|storahci|stornvme|iastor[a-z]*)$/.test(name) && [129, 153].includes(id) ? 'io' :
    name === 'whea-logger' && [1, 18, 20, 46].includes(id) ? 'whea' :
    name === 'windowsupdateclient' && id === 19 ? 'update' :
    name === 'kernel-pnp' && id === 400 ? 'driver' :
    name === 'display' && id === 4101 ? 'display' :
    name === 'windows error reporting' && id === 1001 ? 'report' : null;
  if (!k) return;
  const row = { k, at, id, from: e.reliability ? 'Reliability history' : 'Event log' };
  if (k === 'report' && !(e = unpack(e))) return;
  if (['log', 'heat'].includes(k) && e.shutdown > 0 && e.shutdown <= at) row.shutdown = Number(e.shutdown);
  if (k === 'restart' || k === 'check') row.code = code(e.code, k === 'restart');
  if (['crash', 'hang', 'report'].includes(k)) Object.assign(row, {
    app: leaf(e.app), module: leaf(e.module), version: version(e.version), code: code(e.code),
  });
  if (k === 'report' && !row.app) return;
  if (e.hang === true) row.hang = true;
  if (k === 'update') row.item = String(e.item || '').match(/\bKB\d{5,10}\b/i)?.[0];
  if (k === 'driver') row.item = leaf(e.item);
  return row;
}
function evidence(raw, now) {
  const rows = (raw.events || []).map(event).filter(Boolean);
  for (const r of raw.reports || []) {
    const e = event({ ...r, id: 1001, source: 'Windows Error Reporting' });
    if (e?.app) rows.push({ ...e, from: 'Windows Error Reporting' });
  }
  for (const d of raw.dumps || []) if (/\.dmp$/i.test(d.name)) rows.push({ at: Number(d.at), item: leaf(d.name), k: 'dump', from: 'Name and time only' });
  return rows.filter(r => r.at <= now && r.at >= now - 30 * DAY).sort((a, b) => b.at - a.at || Number(a.from === 'Reliability history') - Number(b.from === 'Reliability history'));
}
function assessment(crash, rows) {
  const before = rows.filter(r => r.at >= crash.at - 10 * MIN && r.at <= crash.at);
  const listed = table[crash.code];
  const pc = crash.kind === 'pc';
  const matches = k => before.some(r => r.k === k);
  // A thermal record may arrive at the following boot, long after the actual shutdown.
  if (pc && (crash.k === 'heat' || crash.heat))
    return ['heat', 'Windows recorded an emergency shutdown due to heat.', 'heat', 'heat', crash.heat || 'Strong'];
  if (pc && matches('whea') && !listed) return ['hardware', 'Windows reported a hardware error shortly before the restart.', 'backup', 'hardware', 'Possible'];
  if (listed && (pc ? crash.code.length < 8 : crash.code.length === 8)) return listed;
  if (crash.k === 'hang') return ['hang', 'The app stopped responding and Windows could not tell why.', 'app', 'error', 'Unclear'];
  if (pc && (matches('block') || before.filter(r => r.k === 'io').length >= 2))
    return ['storage', 'Storage errors may have interrupted Windows.', 'backup', 'disk', 'Possible'];
  if (matches('pressure')) return ['low-memory', 'Windows reported low virtual memory shortly before this failure.', 'memory', 'pressure', 'Possible'];
  if (pc && matches('display')) return ['display', 'The display driver recovered from a timeout before the restart.', 'driver', 'graphics', 'Possible'];
  if (crash.code) return ['unknown', 'Windows recorded an unfamiliar code and the cause is still unclear.', 'restart', pc ? 'check' : 'error', 'Unclear'];
  return pc ? ['unknown', 'Windows restarted unexpectedly and the log does not establish why.', 'restart', 'restart', 'Unclear'] :
    ['unknown', 'The program closed unexpectedly and Windows did not record a precise cause.', 'restart', 'error', 'Unclear'];
}
/**
 * A PC that got too hot is often left alone to cool down, so its restart is recorded much later than the heat. They belong
 * together when nothing shows that the PC ran in between. Strong when the restart itself names the same time of shutdown.
 */
function cooled(boots, rows) {
  for (const hot of boots.filter(b => b.some(r => r.k === 'heat') && !b.some(r => r.k !== 'heat'))) {
    const heat = hot.at(-1), off = heat.shutdown || heat.at;
    const later = boots.filter(b => b !== hot && b[0].at > heat.at).sort((a, b) => a[0].at - b[0].at)[0];
    if (!later || later.some(r => r.k === 'heat' || r.code) || later[0].at - off > 12 * 60 * MIN) continue;
    const said = later.find(r => r.shutdown)?.shutdown, first = Math.min(...later.map(r => r.at));
    if (said ? Math.abs(said - off) > 5 * MIN : rows.some(r => !['dump', 'report'].includes(r.k) && r.at > heat.at + 3 * MIN && r.at < first - 3 * MIN)) continue;
    later.push({ ...heat, sure: said ? 'Strong' : 'Possible' });
    boots.splice(boots.indexOf(hot), 1);
  }
}
function incidents(rows) {
  const found = [];
  const add = (e, kind, at = e.at) => {
    const problem = { ...e, kind, at, logged: e.at };
    const [cause, reason, guide, source, confidence = 'Strong'] = assessment(problem, rows);
    const risk = guide === 'backup' || rows.some(r => ['block', 'whea'].includes(r.k) && r.at <= at && r.at >= at - 10 * MIN);
    found.push({ ...problem, cause, reason, guide: risk ? 'backup' : guide, source, confidence, action: risk ? backup : guides[guide] });
  };
  const boots = [];
  for (const e of rows) if (['restart', 'check', 'log', 'heat'].includes(e.k)) {
    let boot = boots.find(g => Math.abs(g[0].at - e.at) < 3 * MIN && !g.some(r => r.k === e.k));
    if (!boot) boots.push(boot = []);
    boot.push(e);
  }
  cooled(boots, rows);
  for (const boot of boots) {
    const heat = boot.find(r => r.k === 'heat');
    const first = boot.find(r => r.code) || boot.find(r => r.k === 'restart') || boot[0];
    add(heat ? { ...first, heat: heat.sure || 'Strong' } : first, 'pc', boot.find(r => r.shutdown)?.shutdown || (heat && Math.min(heat.at, first.at)) || first.at);
  }
  for (const e of rows) if (['crash', 'hang'].includes(e.k)) {
    if (e.from === 'Reliability history' && rows.some(r => r.k === e.k && r.from === 'Event log' && Math.abs(r.at - e.at) < 3000)) continue;
    if (found.some(r => r.kind === 'app' && r.app === e.app && Math.abs(e.at - r.at) < 3000 && (r.from !== e.from || r.k === e.k && r.code === e.code && r.module === e.module))) continue;
    const report = e.app && rows.find(r => r.k === 'report' && r.app?.toLowerCase() === e.app.toLowerCase() && Math.abs(e.at - r.at) < MIN && (!e.code || !r.code || e.code === r.code));
    add({ ...e, code: e.code || report?.code, module: e.module || report?.module, version: e.version || report?.version }, 'app');
  }
  for (const e of rows) if (e.k === 'report' && e.app && (e.code || e.hang) && !found.some(r => r.kind === 'app' && Math.abs(r.at - e.at) < MIN &&
    (r.app?.toLowerCase() === e.app.toLowerCase() || e.code && r.code === e.code && (r.module || '').toLowerCase() === (e.module || '').toLowerCase())))
    add(e.hang ? { ...e, k: 'hang' } : e, 'app');
  return found.sort((a, b) => b.at - a.at);
}
function match(a, b) {
  return a.kind === b.kind && (a.app || '').toLowerCase() === (b.app || '').toLowerCase() &&
    a.cause === b.cause && a.code === b.code && (a.module || '').toLowerCase() === (b.module || '').toLowerCase();
}
const signature = r => [r.kind, r.cause, r.code, r.app, r.module].join('|').toLowerCase();
function explain(raw, now = Date.now(), index = 0) {
  const rows = evidence(raw, now), failures = incidents(rows), selected = failures[index];
  const describe = r => ({ at: r.at, title: fact[r.k], detail: [r.item || r.app, shown(r.code), r.from, r.id].filter(Boolean).join(' · ') });
  const choices = failures.slice(0, 30).map(r => ({ at: r.at, kind: r.kind, title: r.app || (r.kind === 'pc' ? 'Windows' : 'Program'), code: shown(r.code) }));
  if (!selected) return { choices, missing: raw.missing || [] };
  const past = failures.filter(r => r.at <= selected.at && match(r, selected));
  const gaps = past.slice(1).map((r, i) => past[i].at - r.at).filter(n => n > 0).sort((a, b) => a - b);
  const usual = gaps.length >= 2 ? Math.round((gaps[Math.floor(gaps.length / 2)] + gaps[Math.floor((gaps.length - 1) / 2)]) / 2) : null;
  const { at, logged, code: c, module = '', version = '', app, guide, cause, source, confidence, action, reason } = selected;
  const related = rows.filter(r => ['dump', 'report', 'log', 'check', 'restart', 'heat'].includes(r.k) && Math.abs(r.at - logged) < 3 * MIN && (!r.app || r.app === app));
  const changes = rows.filter(r => ['driver', 'update'].includes(r.k) && r.at < at && r.at >= at - 7 * DAY);
  const before = rows.filter(r => r.at >= at - 10 * MIN && r.at <= at);
  return { choices, missing: raw.missing || [], index, at, logged, cause, reason, guide, confidence, action, source, citation: sources[source][1],
    code: shown(c), module, version, repeated: past.length, usual, rare: !!c && !table[c],
    before: before.slice(0, 30).reverse().map(describe), changes: changes.slice(0, 12).map(describe), related: related.slice(0, 12).map(describe),
    signature: signature(selected) };
}
module.exports = { explain, event, evidence, incidents, signature, sources, DAY, MIN };
