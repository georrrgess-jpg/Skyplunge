'use strict';
const { home } = require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const { Places } = require('../src/main/photos/places');

function synthetic() {
  const file = path.join(fs.mkdtempSync(path.join(home, 'places-')), 'test.gz');
  const lines = [
    '#US', '@New England', 'Harbour\t4250\t-7310\t12', 'Other\t4250\t-7310\t12', 'Twin\t4570\t-7210\t13',
    '#AU', '@New South Wales', 'Twin\t-3410\t15103\t18', '@Queensland', 'Twin\t-2460\t15103\t15',
    '#FJ', '@Islands', 'East\t-1640\t17999\t11', 'West\t-1820\t-17999\t12',
  ];
  fs.writeFileSync(file, zlib.gzipSync(lines.join('\n')));
  return new Places(file);
}

test('the first town, tied positions and repeated names keep their identity and precision', () => {
  const places = synthetic();
  assert.deepEqual(places.at(42.5, -73.1), { town: 'Harbour', region: 0, country: 'US', km: 0 });
  assert.equal(places.find('Harbour').name, 'Harbour');
  const twin = places.find('Twin');
  assert.deepEqual(twin, { kind: 'town', name: 'Twin', lat: -34.1, lon: 151.03, many: 2 ** 18, km: 8 + Math.sqrt(2 ** 18) / 60 });
  const mine = { country: new Map([['US', 1]]), region: new Map(), spots: [[45.7, -72.1]] };
  assert.equal(places.find('Twin', mine).lat, 45.7);
  assert.equal(places.at(0, 0), null);
  assert.equal(places.find('Unlisted'), null);
});

test('the compact grid wraps at the date line and does not wrap at the poles', () => {
  const places = synthetic();
  assert.equal(places.at(-16.4, -179.98).town, 'East');
  assert.equal(places.at(-18.2, 179.97).town, 'West');
  assert.equal(places.at(90, 180), null);
  assert.equal(places.at(-90, -180), null);
});

test('every bundled position, name, region and population survives the compact representation', () => {
  const places = new Places();
  const file = path.join(__dirname, '..', 'assets', 'places.gz');
  let n = 0, region = -1, cc;
  for (const line of zlib.gunzipSync(fs.readFileSync(file)).toString('utf8').split('\n')) {
    if (line.startsWith('#')) cc = line.slice(1);
    else if (line.startsWith('@')) assert.deepEqual(places.regions[++region], [cc, line.slice(1)]);
    else if (line) {
      const [name, lat, lon, people] = line.split('\t');
      assert.equal(places.towns[n], name);
      assert.equal(places.region[n], region);
      assert.equal(places.lat[n] / 100, lat / 100);
      assert.equal(places.lon[n] / 100, lon / 100);
      assert.equal(places.people[n], 2 ** people);
      n++;
    }
  }
  assert.equal(places.towns.length, n);
});
