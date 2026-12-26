'use strict';
// Offline password-page benchmark. See guard-benchmark.md for the UCI source and sampling method.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { inflateRawSync } = require('node:zlib');
const primary = require('./fixtures/guard-benchmark.json');

const dir = path.join(__dirname, '..', 'test-output', 'guard-benchmark');
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const size = 200;

// Only this exact ZIP is accepted. Its single deflated CSV starts after the local file header.
// Never extract a file, follow a link, or print a row.
function candidates() {
  const file = path.join(dir, 'phiusiil.zip');
  assert.ok(fs.existsSync(file), 'Missing UCI archive. See test/guard-benchmark.md.');
  const zip = fs.readFileSync(file);
  assert.equal(sha(zip), '0a639fd03aea6308c5b1c10c92aa23c2ce1505447a9137271865cd0badc9a59a', 'Unexpected UCI archive');
  const start = 30 + zip.readUInt16LE(26) + zip.readUInt16LE(28);
  const csv = inflateRawSync(zip.subarray(start), { maxOutputLength: 56854345 });
  const lines = csv.toString('utf8').trimEnd().split('\r\n');
  const header = lines.shift().split(',');
  const [url, title, hasTitle, password, label] = ['URL', 'Title', 'HasTitle', 'HasPasswordField', 'label'].map((k) => header.indexOf(k));
  assert.ok(Math.min(url, title, hasTitle, password, label) >= 0);
  assert.equal(lines.length, 235795);

  const hosts = new Map(), eligible = [0, 0];
  for (const [i, line] of lines.entries()) {
    // This pinned CSV has one record per line, with a few quoted fields containing commas.
    const row = line.includes('"') ? Array.from(line.matchAll(/(?:^|,)(?:"([^"]*)"|([^,]*))/g), (m) => m[1] ?? m[2]) : line.split(',');
    assert.equal(row.length, header.length);
    if (row[password] !== '1') continue;
    const actual = Number(row[label]);
    assert.ok(actual === 0 || actual === 1);
    eligible[actual]++;
    const parsed = URL.parse(row[url]);
    assert.ok(parsed?.hostname && /^https?:$/.test(parsed.protocol));
    const host = parsed.hostname.replace(/\.+$/, '').replace(/^www\./, '');
    if (hosts.has(host)) {
      assert.equal(hosts.get(host).actual, actual, 'Conflicting labels for one host');
      continue;
    }
    const page = { url: row[url], title: row[hasTitle] === '1' ? row[title] : '', password: true };
    hosts.set(host, { id: i + 1, actual, page });
  }
  assert.deepEqual(eligible, [5438, 18675]);
  assert.equal(hosts.size, 22300);
  return hosts;
}

function pick(hosts, fixture) {
  const order = [...hosts.keys()].map((host) => ({ host, rank: sha(fixture.seed + '\n' + host) }));
  order.sort((a, b) => a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0);
  const counts = [0, 0], cases = [];
  for (const { host } of order) {
    const record = hosts.get(host);
    if (counts[record.actual] === size) continue;
    counts[record.actual]++;
    cases.push(record);
    hosts.delete(host); // A later validation sample may never reuse these hostnames.
    if (cases.length === size * 2) break;
  }
  assert.deepEqual(counts, [size, size]);
  assert.ok(fixture.records.length === cases.length && cases.every((c, i) => c.id === fixture.records[i]), 'Sample membership changed');
  assert.equal(sha(JSON.stringify(cases.map(({ id, actual, page }) =>
    [id, actual, page.url, page.title, page.password]))), fixture.sha256, 'Sample changed');
  return cases;
}

function rate(n) {
  // 95% Wilson score interval, including meaningful bounds for zero events.
  const p = n / size, z = 1.96, a = z * z / size;
  const half = z * Math.sqrt((p * (1 - p) + a / 4) / size);
  const percent = (x) => (100 * x).toFixed(1) + '%';
  const bound = (h) => percent((p + a / 2 + h) / (1 + a));
  return n + '/' + size + ' (' + percent(p) + ', 95% CI ' + bound(-half) + ' to ' + bound(half) + ')';
}

function measure(cases) {
  const detector = require.resolve('../src/main/guard/check');
  const folder = path.dirname(detector);
  const versions = new Map(fs.readdirSync(folder).filter((name) => name.endsWith('.js'))
    .map((name) => [name, sha(fs.readFileSync(path.join(folder, name)))]));
  const { check } = require(detector);
  const phishing = [0, 0, 0], legitimate = [0, 0, 0];
  for (const { page, actual } of cases) {
    let level;
    try { level = check(page).level; } catch { throw new Error('Detector failed. Case details withheld.'); }
    assert.ok([0, 1, 2].includes(level), 'Invalid guard level');
    (actual === 0 ? phishing : legitimate)[level]++;
  }
  // Some signals are loaded only when needed. Identify the modules this run actually used.
  for (const file of Object.keys(require.cache).filter((f) => path.dirname(f) === folder).sort()) {
    const name = path.basename(file), version = versions.get(name);
    assert.equal(sha(fs.readFileSync(file)), version, 'Detector changed during scoring');
    console.log(name, 'SHA-256', version);
  }
  console.log('Phishing   | missed %d | quiet %d | stop %d', ...phishing);
  console.log('Legitimate | none %d | quiet %d | stop %d', ...legitimate);
  console.log('Recall, either level      ', rate(phishing[1] + phishing[2]));
  console.log('False alarms, either level', rate(legitimate[1] + legitimate[2]));
  console.log('Recall, stops only        ', rate(phishing[2]));
  console.log('False stops               ', rate(legitimate[2]));
}

const args = process.argv.slice(2);
assert.ok(!args.length || (args.length === 1 && args[0] === '--reserve'), 'Usage: node test/guard-benchmark.js [--reserve]');
const hosts = candidates(), sample = pick(hosts, primary);
console.log('PhiUSIIL password pages,', args.length ? 'reserved validation sample' : 'primary sample');
measure(args.length ? pick(hosts, require('./fixtures/guard-benchmark-reserve.json')) : sample);
