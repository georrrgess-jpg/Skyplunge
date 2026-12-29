'use strict';
// Where a photo was taken, in names, and which place somebody means by one. The list of towns is a file of Bob's own
// (scripts/make-places.js), so no position of a photo ever leaves the PC.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const FILE = path.join(__dirname, '..', '..', '..', 'assets', 'places.gz');
const KM = 111.2; // one degree
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// What people say for a country, beside its name.
const ALSO = { US: 'usa|us|america|united states of america|the states|the us', GB: 'uk|britain|great britain|united kingdom', NL: 'holland', CZ: 'czech republic|czechia', TR: 'turkey|turkiye', CI: 'ivory coast', AE: 'emirates|uae', KR: 'korea|south korea', KP: 'north korea', VA: 'vatican', MM: 'burma', CV: 'cape verde', IE: 'republic of ireland', CN: 'mainland china', RU: 'russia', BA: 'bosnia', MK: 'macedonia', CD: 'congo', HK: 'hong kong', MO: 'macau|macao', PS: 'palestine', TL: 'east timor', SZ: 'swaziland', FK: 'falklands', FO: 'faroes' };
// Towns that people may call as they are called there.
const HOME = { munchen: 'Munich', koln: 'Cologne', nurnberg: 'Nuremberg', wien: 'Vienna', praha: 'Prague', roma: 'Rome', milano: 'Milan', firenze: 'Florence', venezia: 'Venice', napoli: 'Naples', torino: 'Turin', genova: 'Genoa', lisboa: 'Lisbon', sevilla: 'Seville', warszawa: 'Warsaw', kobenhavn: 'Copenhagen', goteborg: 'Gothenburg', geneve: 'Geneva', bruxelles: 'Brussels', 'den haag': 'The Hague', athina: 'Athens', moskva: 'Moscow', nyc: 'New York City', la: 'Los Angeles' };
// Where people go that is neither a town nor a region: its middle and how far it goes, in kilometers.
const SPOTS = new Map(`santorini 36.41 25.44 14;mykonos 37.45 25.36 12;crete 35.23 24.9 135;corfu 39.6 19.86 38;rhodes 36.2 28 45;zakynthos 37.79 20.78 24;mallorca 39.62 2.98 60;majorca 39.62 2.98 60;menorca 39.97 4.09 26
ibiza 38.98 1.42 26;formentera 38.7 1.45 14;tenerife 28.29 -16.6 48;gran canaria 27.95 -15.6 30;lanzarote 29.04 -13.63 33;fuerteventura 28.4 -14.05 55;la palma 28.68 -17.86 26;cinque terre 44.13 9.7 11;amalfi coast 40.63 14.6 18;capri 40.55 14.24 5
lake garda 45.6 10.65 32;lake como 45.98 9.26 28;lake maggiore 45.95 8.65 34;lake constance 47.65 9.3 36;lake geneva 46.45 6.55 42;lake bled 46.36 14.09 5;dolomites 46.5 11.85 55;the alps 46.5 10 330;alps 46.5 10 330;black forest 48.1 8.2 65;algarve 37.12 -8.2 85
provence 43.8 5.3 105;french riviera 43.55 7 58;cote d azur 43.55 7 58;normandy 49.1 .2 140;brittany 48.2 -2.9 135;costa brava 41.9 3.05 52;costa del sol 36.6 -4.65 75;andalusia 37.4 -4.8 215;cornwall 50.4 -4.9 65;lake district 54.5 -3.1 32;cotswolds 51.8 -1.8 42;isle of skye 57.3 -6.25 36;scottish highlands 57.3 -4.7 115
grand canyon 36.15 -112.2 75;yellowstone 44.6 -110.5 55;yosemite 37.8 -119.55 36;big sur 36.2 -121.75 42;lake tahoe 39.1 -120.03 24;death valley 36.4 -116.9 62;zion 37.3 -113.03 18;niagara falls 43.08 -79.07 10;cape cod 41.75 -70.2 42;florida keys 24.8 -81 88;maui 20.8 -156.33 38;oahu 21.47 -157.98 36;kauai 22.06 -159.52 28
phuket 7.95 98.33 28;koh samui 9.52 100.02 14;patagonia -48 -71.5 720;galapagos -.6 -90.6 150;machu picchu -13.16 -72.55 7;uluru -25.34 131.04 22;great barrier reef -18.3 147.4 560;zanzibar -6.1 39.35 52;serengeti -2.33 34.83 110;cappadocia 38.65 34.85 38;dead sea 31.5 35.48 34`
  .split(/[;\n]/).map((s) => { const [, n, lat, lon, km] = /^(.+?) (-?[\d.]+) (-?[\d.]+) (\d+)$/.exec(s.trim()); return [n, { lat: +lat, lon: +lon, km: +km }]; }));
const cap = (n) => n.replace(/(?<!\p{L})\p{L}/gu, (c) => c.toUpperCase()).replace(/ (Of|The) /g, (w) => w.toLowerCase());
const PARTS = {
  europe: 'AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM UA VA XK',
  scandinavia: 'DK NO SE', asia: 'AE AF AM AZ BD BH BN BT CN GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE',
  africa: 'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW',
  'north america': 'BM CA GL MX PM US', 'central america': 'BZ CR GT HN NI PA SV', 'south america': 'AR BO BR CL CO EC FK GF GY PE PY SR UY VE', 'latin america': 'AR BO BR BZ CL CO CR CU DO EC GT HN HT MX NI PA PE PR PY SV UY VE',
  caribbean: 'AG AI AW BB BL BQ BS CU CW DM DO GD GP HT JM KN KY LC MF MQ MS PR SX TC TT VC VG VI', oceania: 'AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PW SB TO TV VU WF WS',
};

class Places {
  constructor(file = FILE) {
    this.towns = []; // names in the order of the bundled file
    this.regions = []; // [country, name]
    this.names = new Map(); // most names have just one town
    // make-places.js stores coordinates in hundredths of a degree. Keep those
    // integers exactly. The region already identifies the country.
    const lines = zlib.gunzipSync(fs.readFileSync(file)).toString('utf8').split('\n');
    this.lat = new Int16Array(lines.length);
    this.lon = new Int16Array(lines.length);
    this.region = new Uint32Array(lines.length);
    this.people = new Float64Array(lines.length);
    const cc = new Set();
    let country = '', region = -1;
    for (const line of lines) {
      if (line[0] === '#') cc.add((country = line.slice(1)));
      else if (line[0] === '@') region = this.regions.push([country, line.slice(1)]) - 1;
      else if (line) {
        const a = line.indexOf('\t'), b = line.indexOf('\t', a + 1), c = line.indexOf('\t', b + 1);
        const i = this.towns.push(line.slice(0, a)) - 1;
        this.lat[i] = Number(line.slice(a + 1, b));
        this.lon[i] = Number(line.slice(b + 1, c));
        this.people[i] = 2 ** Number(line.slice(c + 1));
        this.region[i] = region;
      }
    }
    // One linked list per degree cell. A zero means empty. Build backwards so
    // that equally good candidates are visited in their original order.
    this.grid = new Uint32Array(181 * 361);
    this.next = new Uint32Array(this.towns.length);
    for (let i = this.towns.length - 1; i >= 0; i--) {
      const cell = (Math.floor(this.lat[i] / 100) + 90) * 361 + Math.floor(this.lon[i] / 100) + 180;
      this.next[i] = this.grid[cell];
      this.grid[cell] = i + 1;
    }
    const english = new Intl.DisplayNames(['en'], { type: 'region' });
    this.countries = new Map([...cc].map((c) => [c, english.of(c)]));
    this.lands = new Map();
    for (const [c, name] of this.countries) for (const n of [name, ...(ALSO[c]?.split('|') || [])]) this.lands.set(plain(n), c);
  }

  /** Only once a town is asked for by its name. */
  index() {
    if (this.names.size) return this.names;
    this.towns.forEach((name, i) => {
      const n = plain(name), first = this.names.get(n);
      if (first === undefined) this.names.set(n, i);
      else if (typeof first === 'number') this.names.set(n, [first, i]);
      else first.push(i);
    });
    this.areas = new Map();
    this.regions.forEach(([, name], i) => {
      for (const n of new Set([plain(name), plain(name).replace(/ (?:province|region|state|county|district|governorate|prefecture|oblast|voivodeship)$/, '')])) if (n) this.areas.has(n) ? this.areas.get(n).push(i) : this.areas.set(n, [i]);
    });
    return this.names;
  }

  /** The nearest town to a position: { town, region, country, km }, or null in the middle of an ocean */
  at(lat, lon) {
    let best = null, far = 200; // km
    const turn = Math.cos((lat * Math.PI) / 180);
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
      const cell = (Math.floor(lat) + y + 90) * 361 + ((Math.floor(lon) + x + 540) % 360);
      for (let j = this.grid[cell]; j; j = this.next[j - 1]) {
        const i = j - 1, across = Math.abs(this.lon[i] / 100 - lon);
        const km = KM * Math.hypot(this.lat[i] / 100 - lat, Math.min(across, 360 - across) * turn);
        // The middle of a big city is farther away than that of its suburb, and still it is the city one would name.
        const weigh = km - Math.min(9, Math.sqrt(this.people[i]) / 170);
        if (weigh < far) (far = weigh), (best = { town: this.towns[i], region: this.region[i], country: this.regions[this.region[i]][0], km });
      }
    }
    return best;
  }

  regionName(i) {
    return this.regions[i]?.[1] || '';
  }

  /** "Siena, Tuscany, Italy", in as few words as tell where it is */
  told({ town, region, country }, { short = false } = {}) {
    const land = this.countries.get(country) || country, area = this.regionName(region);
    return [...new Set([town, short ? '' : area, land].filter(Boolean))].join(', ');
  }

  /**
   * What somebody means by a name.
   * @param mine the towns, regions and countries of their own photos: { town: Map, region: Map, country: Map } with how many there are.
   *   Of two places with one name, it is the one where they have been
   * @returns { kind: 'country', codes } | { kind: 'region', ids } | { kind: 'town', lat, lon, km } with `name`, or null
   */
  find(said, mine = null) {
    let n = plain(said).replace(/^the /, '');
    if (HOME[n]) n = plain(HOME[n]);
    if (!n) return null;
    if (PARTS[n]) return { kind: 'country', codes: PARTS[n].split(' '), name: cap(n) };
    const land = this.lands.get(n);
    if (land && !(land === 'GE' && mine && !mine.country.has('GE') && mine.country.has('US'))) return { kind: 'country', codes: [land], name: this.countries.get(land) };
    this.index();
    const areas = this.areas.get(n) || [], found = this.names.get(n);
    const towns = (typeof found === 'number' ? [found] : found || []).map((i) => ({
      name: this.towns[i], lat: this.lat[i] / 100, lon: this.lon[i] / 100, many: this.people[i], country: this.regions[this.region[i]][0],
    })).sort((a, b) => b.many - a.many);
    const been = mine && towns.find((t) => mine.country.has(t.country) && this.around(t, mine)), own = mine ? areas.filter((i) => mine.region.has(i)) : [];
    const area = (ids) => ({ kind: 'region', ids, name: this.regionName(ids[0]) }), town = (t) => ({ kind: 'town', lat: t.lat, lon: t.lon, km: 8 + Math.sqrt(t.many) / 60, name: t.name, many: t.many });
    if (own.length) return area(own); // it holds the town of the same name as well
    const spot = SPOTS.get(n);
    if (spot && !(been && been.many >= 1 << 16)) return { kind: 'town', ...spot, many: 1 << 20, spot: true, name: cap(n) };
    if (been) return town(been);
    // Nobody who says Bali means the town of that name in Bengal, but Paris is more than a district of Panama.
    if (areas.length && !(towns[0]?.many >= 1 << 19 && !areas.some((i) => this.regions[i][0] === towns[0].country))) return area(areas);
    return towns.length ? town(towns[0]) : null;
  }

  around(t, mine) {
    const km = 8 + Math.sqrt(t.many) / 60;
    return (mine.spots || []).some(([lat, lon]) => KM * Math.hypot(lat - t.lat, (lon - t.lon) * Math.cos((lat * Math.PI) / 180)) <= km);
  }
}

/** Whether a photo fits what find() made of a name. */
function fits(p, where) {
  if (where.kind === 'country') return where.codes.includes(p.country);
  if (where.kind === 'region') return where.ids.includes(p.region);
  return p.lat != null && KM * Math.hypot(p.lat - where.lat, (p.lon - where.lon) * Math.cos((p.lat * Math.PI) / 180)) <= where.km;
}

module.exports = { Places, fits, plain };
