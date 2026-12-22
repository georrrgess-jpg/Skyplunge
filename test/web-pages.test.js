'use strict';
// The background browser on real pages: a real Electron, a small web on this
// PC, and a scripted model. See web-checks.js for what is checked.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');

/** How to start Electron here, or why that is not possible. */
function starter() {
  let electron = '';
  try {
    electron = require('electron');
  } catch {}
  if (!electron || !fs.existsSync(electron)) return { why: 'Electron is not installed' };
  const main = path.join(__dirname, 'web-harness.js');
  if (process.platform !== 'linux') return { cmd: electron, args: [main] };
  try {
    execFileSync('which', ['xvfb-run']);
  } catch {
    return { why: 'there is no screen to start it on' };
  }
  return { cmd: 'xvfb-run', args: ['-a', '-s', '-screen 0 1920x1080x24', electron, '--no-sandbox', main] };
}

const { cmd, args, why } = starter();
test('the background browser on real pages', { skip: why || false, timeout: 240000 }, async (t) => {
  const env = { ...process.env, WEB_OUT: fs.mkdtempSync(path.join(os.tmpdir(), 'bob-web-')) };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(cmd, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '', wrong = '';
  child.stdout.on('data', (d) => (said += d));
  child.stderr.on('data', (d) => (wrong += d));
  await new Promise((r) => child.once('close', r));
  const results = [...said.matchAll(/^CHECK (.*)$/gm)].map((m) => JSON.parse(m[1]));
  assert.ok(results.length > 15, `it did not run to the end: ${said.slice(-800)}\n${wrong.slice(-1500)}`);
  for (const r of results) await t.test(r.name, () => assert.equal(r.problem, ''));
});
