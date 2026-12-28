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
const PARTS = {
  europe: 'AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM UA VA XK',
  scandinavia: 'DK NO SE', asia: 'AE AF AM AZ BD BH BN BT CN GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE',
  africa: 'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW',
  'north america': 'BM CA GL MX PM US', 'central america': 'BZ CR GT HN NI PA SV', 'south america': 'AR BO BR CL CO EC FK GF GY PE PY SR UY VE', 'latin america': 'AR BO BR BZ CL CO CR CU DO EC GT HN HT MX NI PA PE PR PY SV UY VE',
  caribbean: 'AG AI AW BB BL BQ BS CU CW DM DO GD GP HT JM KN KY LC MF MQ MS PR SX TC TT VC VG VI', oceania: 'AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PW SB TO TV VU WF WS',
};

class Places {
  constructor(file = FILE) {
    this.towns = [];
    this.regions = []; // [country, name]
    this.names = new Map(); // plain name -> numbers of towns, the largest first
    const cc = new Set();
    let country = '', region = -1;
    for (const line of zlib.gunzipSync(fs.readFileSync(file)).toString('utf8').split('\n')) {
      if (line[0] === '#') cc.add((country = line.slice(1)));
      else if (line[0] === '@') region = this.regions.push([country, line.slice(1)]) - 1;
      else if (line) {
        const [name, lat, lon, many] = line.split('\t');
        this.towns.push({ name, lat: lat / 100, lon: lon / 100, many: 2 ** many, region, country });
      }
    }
    this.grid = new Map();
    this.towns.forEach((t, i) => {
      const cell = `${Math.floor(t.lat)} ${Math.floor(t.lon)}`;
      this.grid.has(cell) ? this.grid.get(cell).push(i) : this.grid.set(cell, [i]);
    });
    const english = new Intl.DisplayNames(['en'], { type: 'region' });
    this.countries = new Map([...cc].map((c) => [c, english.of(c)]));
    this.lands = new Map();
    for (const [c, name] of this.countries) for (const n of [name, ...(ALSO[c]?.split('|') || [])]) this.lands.set(plain(n), c);
  }

  /** Only once a town is asked for by its name. */
  index() {
    if (this.names.size) return this.names;
    this.towns.forEach((t, i) => {
      const n = plain(t.name);
      this.names.has(n) ? this.names.get(n).push(i) : this.names.set(n, [i]);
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
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) for (const i of this.grid.get(`${Math.floor(lat) + y} ${((Math.floor(lon) + x + 540) % 360) - 180}`) || []) {
      const t = this.towns[i], across = Math.abs(t.lon - lon), km = KM * Math.hypot(t.lat - lat, Math.min(across, 360 - across) * turn);
      // The middle of a big city is farther away than that of its suburb, and still it is the city one would name.
      const weigh = km - Math.min(9, Math.sqrt(t.many) / 170);
      if (weigh < far) (far = weigh), (best = { town: t.name, region: t.region, country: t.country, km });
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
    if (PARTS[n]) return { kind: 'country', codes: PARTS[n].split(' '), name: n.replace(/(?<!\p{L})\p{L}/gu, (c) => c.toUpperCase()) };
    const land = this.lands.get(n);
    if (land && !(land === 'GE' && mine && !mine.country.has('GE') && mine.country.has('US'))) return { kind: 'country', codes: [land], name: this.countries.get(land) };
    this.index();
    const areas = this.areas.get(n) || [], towns = (this.names.get(n) || []).map((i) => this.towns[i]).sort((a, b) => b.many - a.many);
    const been = mine && towns.find((t) => mine.country.has(t.country) && this.around(t, mine)), own = mine ? areas.filter((i) => mine.region.has(i)) : [];
    const area = (ids) => ({ kind: 'region', ids, name: this.regionName(ids[0]) }), town = (t) => ({ kind: 'town', lat: t.lat, lon: t.lon, km: 8 + Math.sqrt(t.many) / 60, name: t.name, many: t.many });
    if (own.length) return area(own); // it holds the town of the same name as well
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
