'use strict';
// What keeps the main process busy: for the checks on Windows, where a stall means that a key of the user goes unnoticed.
const { Session } = require('node:inspector');
const { monitorEventLoopDelay } = require('node:perf_hooks');

/** @returns stop() => { ms: the longest stall, by: what took the most time in all, longest first } */
async function watch() {
  const s = new Session();
  s.connect();
  const post = (m, p) => new Promise((yes, no) => s.post(m, p, (e, v) => (e ? no(e) : yes(v))));
  await post('Profiler.enable');
  await post('Profiler.setSamplingInterval', { interval: 1000 });
  await post('Profiler.start');
  const late = monitorEventLoopDelay({ resolution: 5 });
  late.enable();
  return async () => {
    late.disable();
    const { profile } = await post('Profiler.stop');
    s.disconnect();
    const nodes = new Map(profile.nodes.map((n) => [n.id, n])), parent = {}, sum = {};
    for (const n of profile.nodes) for (const c of n.children || []) parent[c] = n.id;
    profile.samples.forEach((id, i) => {
      const seen = new Set();
      for (let x = id; x; x = parent[x]) {
        const { functionName, url, lineNumber } = nodes.get(x).callFrame, name = `${functionName || 'fn'} ${url.split(/[\\/]/).slice(-2).join('/')}:${lineNumber + 1}`;
        if (/^\(|^fn :|node:/.test(name) || seen.has(name)) continue;
        seen.add(name);
        sum[name] = (sum[name] || 0) + profile.timeDeltas[i] / 1000;
      }
    });
    return { ms: Math.round(late.max / 1e6), by: Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([name, ms]) => `${name} ${Math.round(ms)}`) };
  };
}

module.exports = { watch };
