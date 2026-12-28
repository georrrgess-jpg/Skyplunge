'use strict';
// Local release check, run after npm run dist. Never start an installer or
// register a native host. Use BOB_TEST_DIST to select a staged build.
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const asar = require('@electron/asar');
const yaml = require('js-yaml');
const root = path.resolve(__dirname, '..');
const dir = path.resolve(root, process.env.BOB_TEST_DIST || 'dist');
const resources = path.join(dir, 'win-unpacked', 'resources');
const archive = path.join(resources, 'app.asar');
const { version } = require('../package.json');
const read = (file) => fs.readFileSync(file);
const manifest = (file) => JSON.parse(read(file));
const fromPackage = (file) => asar.extractFile(archive, path.normalize(file));
const all = (folder) => fs.readdirSync(folder, { recursive:true, withFileTypes:true })
  .filter((item) => item.isFile()).map((item) => path.relative(folder,path.join(item.parentPath,item.name))).sort();

assert.equal(JSON.parse(fromPackage('package.json')).version, version);
assert.equal(require('../src/main/assist-access/publisher'), '', 'Review the preview signing gate');
const source = all(path.join(root, 'src'));
for (const name of source) {
  const key = path.join('src', name);
  assert.ok(read(path.join(root, key)).equals(fromPackage(key)), key + ' is out of date');
}
const disallowed = /(?:^|[\\/])(?:accessibility[\\/]|BobAccessibility(?:Setup)?(?:\.unsigned)?\.exe$|Policy\.Tests\.exe$)/i;
for (const key of [...asar.listPackage(archive), ...all(resources)]) assert.ok(!disallowed.test(key), key);
for (const component of ['browser-63','browser-host-63']) {
  const built = path.join(root,'dist',component);
  const packed = path.join(resources,component);
  assert.deepEqual(all(packed), all(built));
  for (const key of all(built)) {
    assert.ok(read(path.join(built,key)).equals(read(path.join(packed,key))), key);
  }
}
assert.deepEqual(all(path.join(resources,'browser-host-63')), ['BobBrowserHost.exe']);
for (const browser of ['chromium','firefox']) {
  const bundle = path.join(resources,'browser-63',browser);
  const m = manifest(path.join(bundle,'manifest.json'));
  // The browser extension has a version of its own.
  const expected = require('../browser-extension/build').manifest(browser);
  assert.deepEqual(m, expected, browser + ' manifest differs from the extension source');
  assert.equal(m.incognito,'not_allowed');
  assert.ok(m.permissions.includes('nativeMessaging'));
  for (const file of ['access.css','access.html','access.js','bob.js','page.js','marks.js','session.js','sites.js','background.js']) {
    assert.ok(read(path.join(root,'browser-extension', file)).equals(read(path.join(bundle,file))),file);
  }
}
const latest = yaml.load(read(path.join(dir,'latest.yml')).toString());
const name = 'Bob-Setup-' + version + '.exe';
assert.equal(latest.version,version);
assert.equal(latest.path,name);
const setup = read(path.join(dir,name));
const sha512 = createHash('sha512').update(setup).digest('base64');
assert.equal(latest.sha512,sha512);
assert.ok(latest.files.some((f) => f.url === name && f.size === setup.length && f.sha512 === sha512));
console.log('Verified ' + source.length + ' source files, disabled companion, browser resources and installer metadata.');
console.log(createHash('sha256').update(setup).digest('hex') + '  ' + name);
