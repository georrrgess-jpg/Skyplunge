'use strict';
// Makes assets/places.gz: the towns of the world, for "only from Italy" and "near Siena" without the internet.
//   npm pack cities.json@1.1.67 all-the-cities@3.1.0   (in an empty folder; unpack both there, and npm install pbf@3)
//   node scripts/make-places.js <folder with the two unpacked packages>
// Both hold data of GeoNames (geonames.org, CC BY 4.0): the first has the places as they are named today and the names
// of the regions, the second says how many people live there.
//
// The file is text, packed: "#CC" begins a country, "@Name" a region of it, and every line after that is one town:
// name, latitude and longitude in hundredths of a degree, and how many people live there as a power of two.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const LEAST = 2000; // people; the seat of a region counts with fewer
const from = path.resolve(process.argv[2] || '.');
const towns = JSON.parse(fs.readFileSync(path.join(from, 'cities.json', 'cities.json'), 'utf8')), regions = new Map(JSON.parse(fs.readFileSync(path.join(from, 'cities.json', 'admin1.json'), 'utf8')).map((r) => [r.code, r.name]));
const peopled = new Map();
for (const c of require(path.join(from, 'all-the-cities'))) {
  const [lon, lat] = c.loc.coordinates, key = `${c.country} ${Math.round(lat * 20)} ${Math.round(lon * 20)}`;
  if (!peopled.has(key)) peopled.set(key, []);
  peopled.get(key).push({ n: /PPLC|PPLA$/.test(c.featureCode) ? Math.max(LEAST, c.population) : c.population, name: c.name, lat, lon });
}
/** The same place in the other list: within a few kilometers and of the same name. One without a match is a part of a town, or has another name there. */
function people(t) {
  const lat = Number(t.lat), lon = Number(t.lng), near = [];
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) near.push(...(peopled.get(`${t.country} ${Math.round(lat * 20) + y} ${Math.round(lon * 20) + x}`) || []));
  const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), name = plain(t.name);
  return near.filter((c) => plain(c.name) === name || plain(c.altName || '') === name).sort((a, b) => b.n - a.n)[0]?.n || 0;
}
const by = new Map();
let n = 0;
for (const t of towns) {
  const many = people(t);
  if (many < LEAST) continue;
  const region = regions.get(`${t.country}.${t.admin1}`) || '';
  if (!by.has(t.country)) by.set(t.country, new Map());
  if (!by.get(t.country).has(region)) by.get(t.country).set(region, []);
  by.get(t.country).get(region).push([t.name.replace(/[\t\n]/g, ' '), Math.round(t.lat * 100), Math.round(t.lng * 100), Math.round(Math.log2(many))]);
  n++;
}
const text = [...by].sort().map(([cc, all]) => `#${cc}\n${[...all].sort().map(([name, list]) => `@${name}\n${list.sort((a, b) => b[3] - a[3]).map((l) => l.join('\t')).join('\n')}`).join('\n')}`).join('\n');
const packed = zlib.gzipSync(text, { level: 9 });
fs.writeFileSync(path.join(__dirname, '..', 'assets', 'places.gz'), packed);
console.log(`${n} towns, ${by.size} countries, ${packed.length} bytes`);
