'use strict';
// Public title searches through Bob's free-source transport. The only search
// terms are prospective titles. The household and its history stay out of them.
const { availability, trusted } = require('./discover-services');
const JUSTWATCH = 'https://apis.justwatch.com/graphql';
const APPLE = 'https://itunes.apple.com/search';
const PICTURES = 'https://images.justwatch.com';
const countries = {
  US: 'USA', GB: 'GBR', CA: 'CAN', AU: 'AUS', NZ: 'NZL', IE: 'IRL', DE: 'DEU',
  FR: 'FRA', ES: 'ESP', IT: 'ITA', NL: 'NLD', BR: 'BRA', MX: 'MEX', IN: 'IND',
};
const COUNTRIES = Object.freeze(Object.keys(countries));
const languages = { DE: 'de', FR: 'fr', ES: 'es', IT: 'it', NL: 'nl', BR: 'pt', MX: 'es' };

// Bob's conservative viewing floors for local certificates, not a claim
// that parental-guidance categories have a statutory minimum. No global
// fallback for e.g. PG, U or M. Unknown / unrated titles are left out.
const ratings = {
  US: { G: 0, PG: 8, 'PG-13': 13, R: 18, 'NC-17': 18, 'TV-Y': 0, 'TV-Y7': 7, 'TV-Y7-FV': 7, 'TV-G': 0, 'TV-PG': 10, 'TV-14': 14, 'TV-MA': 18 },
  GB: { U: 0, PG: 8, '12A': 12, 12: 12, 15: 15, 18: 18 },
  CA: { G: 0, C: 0, C8: 8, 'C8+': 8, PG: 10, '14A': 14, '14+': 14, '18A': 18, '18+': 18, R: 18 },
  AU: { G: 0, PG: 15, M: 15, 'MA15+': 15, 'R18+': 18 },
  NZ: { G: 0, PG: 10, M: 16, R13: 13, R15: 15, R16: 16, R18: 18, RP13: 13, RP16: 16, RP18: 18 },
  IE: { G: 0, PG: 8, '12A': 12, 12: 12, '15A': 15, 15: 15, 16: 16, 18: 18 },
  DE: { 0: 0, 6: 6, 12: 12, 16: 16, 18: 18 },
  FR: { U: 0, TP: 0, 'TOUS PUBLICS': 0, 10: 10, 12: 12, 16: 16, 18: 18 },
  ES: { A: 0, TP: 0, 7: 7, 12: 12, 16: 16, 18: 18 },
  IT: { T: 0, '6+': 6, '14+': 14, '18+': 18, VM14: 14, VM18: 18 },
  NL: { AL: 0, 6: 6, 9: 9, 12: 12, 14: 14, 16: 16, 18: 18 },
  BR: { L: 0, 10: 10, 12: 12, 14: 14, 16: 16, 18: 18 },
  MX: { AA: 0, A: 0, B: 12, B15: 15, C: 18 },
  IN: { U: 0, 'U/A': 12, 'U/A 7+': 7, 'U/A 13+': 13, 'U/A 16+': 16, A: 18 },
};
function certificate(value, country) {
  if (typeof value !== 'string') return null;
  const rating = value.trim().toUpperCase();
  const code = country === 'DE' ? rating.replace(/^FSK ?/, '') : rating;
  const minAge = ratings[country]?.[code];
  return Number.isInteger(minAge) ? { rating, minAge } : null;
}

const titleKey = (s) => typeof s === 'string' ? s.normalize('NFKC').toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim() : '';
const list = (x) => Array.isArray(x) ? x : [];

// A single request searches for the entire deck. Variables, never query
// text, contain the model's suggestions. Each offer belongs to the very
// same result as the certificate, and both use the same explicit country.
function searchRequest(picks, country, pictures = true) {
  const variables = { country, language: languages[country] || 'en' };
  const fields = 'content(country: $country, language: $language) { title originalTitle originalReleaseYear originalReleaseDate fullPath runtime ageCertification' + (pictures ? ' posterUrl(profile: S332, format: JPG)' : '') + ' } ' +
    'offers(country: $country, platform: WEB, filter: {}) { monetizationType standardWebURL package { clearName } }';
  const filters = picks.map((pick, i) => {
    variables['filter' + i] = { searchQuery: pick.title };
    return '$filter' + i + ': TitleFilter!';
  });
  const searches = picks.map((_, i) => 't' + i + ': popularTitles(country: $country, first: 4, filter: $filter' + i +
    ') { edges { node { __typename ...Film ...Series } } }');
  const query = 'query MovieNight($country: Country!, $language: Language!, ' + filters.join(', ') + ') { ' + searches.join(' ') + ' } ' +
    'fragment Film on Movie { ' + fields + ' } fragment Series on Show { ' + fields + ' }';
  return JSON.stringify({ query, variables });
}

async function read(fetch, url, signal, body) {
  const stop = AbortSignal.any([signal, AbortSignal.timeout(4500)]);
  try {
    stop.throwIfAborted();
    const r = await fetch(url, {
      signal: stop, redirect: 'error', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { method: 'POST', body } : {}),
    });
    if (r.status === 400 || r.status === 422) return { errors: [] };
    if (!r.ok || r.redirected || (r.url && r.url !== url) || !r.body) return null;
    const chunks = [];
    let size = 0;
    for await (const chunk of r.body) {
      stop.throwIfAborted();
      if ((size += chunk.byteLength) > 1024 * 1024) return null;
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    signal.throwIfAborted();
    return null;
  }
}

// Where everybody is an adult, a title without a certificate is no risk to anybody.
function facts(pick, { country, services, age }, minutes, rating, source, offers) {
  const cert = certificate(rating, country) || (age >= 18 && { rating: '', minAge: 18 });
  if (!cert || !Number.isInteger(minutes) || minutes < 1 || minutes > 600) return null;
  const where = availability(offers, services, country, pick.kind);
  return { ...pick, country, ...cert, minutes, ...where, sources: [source, where.url].filter(Boolean) };
}

function justWatch(result, pick, group) {
  const { country, seen } = group;
  const key = titleKey(pick.title);
  const matches = list(result?.edges).map((e) => e?.node).filter((node) => {
    const c = node?.content;
    return node?.__typename === (pick.kind === 'movie' ? 'Movie' : 'Show') && c?.originalReleaseYear === pick.year &&
      [c.title, c.originalTitle].some((name) => titleKey(name) === key);
  });
  // Don't try another source to overturn a known restriction or ambiguity.
  if (!matches.length) return undefined;
  if (matches.length !== 1) return null;
  const { content: c, offers } = matches[0];
  if ([c.title, c.originalTitle].some((name) => seen.has(titleKey(name)))) return null;
  if (c.originalReleaseDate != null && !(Date.parse(c.originalReleaseDate) <= Date.now())) return null;
  const path = typeof c.fullPath === 'string' && /^\/([a-z]{2})\/[\p{L}-]+\/[\p{L}\p{N}_%-]+\/?$/u.exec(c.fullPath);
  if (!path || (path[1] === 'uk' ? 'GB' : path[1].toUpperCase()) !== country || /%(?![89a-f][\da-f])/i.test(c.fullPath)) return null;
  const row = facts(pick, group, c.runtime, c.ageCertification, 'https://www.justwatch.com' + c.fullPath, offers);
  return row && drawn.test(c.posterUrl) ? { ...row, poster: c.posterUrl } : row;
}

// An independent storefront search can establish the movie facts when
// the guide is down. A sale or rental is never a subscription, and an
// individual episode cannot certify a whole series.
async function apple(fetch, pick, group, signal) {
  const { country } = group;
  const query = new URLSearchParams({ term: pick.title, country, media: 'movie', entity: 'movie', limit: 5 });
  const data = await read(fetch, APPLE + '?' + query, signal);
  const matches = list(data?.results).filter((x) => x?.kind === 'feature-movie' && x.country === countries[country] &&
    titleKey(x.trackName) === titleKey(pick.title) && typeof x.releaseDate === 'string' &&
    Date.parse(x.releaseDate) <= Date.now() && new Date(x.releaseDate).getUTCFullYear() === pick.year);
  if (!matches.length) return undefined; // nothing is known of it here
  if (matches.length !== 1) return null;
  const item = matches[0], url = typeof item.trackViewUrl === 'string' && item.trackViewUrl.split(/[?#]/, 1)[0];
  if (!url || !Number.isInteger(item.trackTimeMillis)) return null;
  const page = /^https:\/\/itunes\.apple\.com\/([a-z]{2})\/movie\/[\w-]+\/id\d+\/?$/.exec(url);
  if (page?.[1] !== country.toLowerCase() && !trusted('Apple TV+', url, country, 'movie')) return null;
  return facts(pick, group, Math.ceil(item.trackTimeMillis / 60000), item.contentAdvisoryRating, url);
}

const drawn = /^\/poster\/\d{1,12}\/s332(?:\/[\w-]{1,120}(?:\.jpe?g)?)?$/;
/** A title page of the catalog, and nothing else of it. */
const listed = (url) => typeof url === 'string' && /^https:\/\/www\.justwatch\.com\/[a-z]{2}\/[\p{L}-]+\/[\p{L}\p{N}_%-]+\/?$/u.test(url);

/** The film's own picture as a data URL, for a page that may not load anything itself. */
async function poster(fetch, path, signal) {
  if (typeof path !== 'string' || !drawn.test(path)) return '';
  const stop = AbortSignal.any([signal, AbortSignal.timeout(6000)]);
  try {
    const r = await fetch(PICTURES + path, { signal: stop, redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Accept: 'image/jpeg' } });
    if (!r.ok || r.redirected || !r.body) return '';
    const chunks = [];
    let size = 0;
    for await (const chunk of r.body) {
      if ((size += chunk.byteLength) > 400 * 1024) return '';
      chunks.push(chunk);
    }
    const all = Buffer.concat(chunks);
    return all.length > 100 && all.readUIntBE(0, 3) === 0xffd8ff ? 'data:image/jpeg;base64,' + all.toString('base64') : '';
  } catch {
    signal.throwIfAborted();
    return '';
  }
}

async function search(fetch, picks, group, signal) {
  if (!picks.length) return { picks: [], spare: [], fault: false };
  let reply = await read(fetch, JUSTWATCH, signal, searchRequest(picks, group.country));
  // Pictures are an extra. A catalog that does not hand them out like this is asked without them.
  if (reply && !reply.data) reply = await read(fetch, JUSTWATCH, signal, searchRequest(picks, group.country, false));
  const fault = !reply?.data;
  const rows = picks.map((pick, i) => justWatch(reply?.data?.['t' + i], pick, group));
  const missing = picks.map((_, i) => i).filter((i) => rows[i] === undefined && picks[i].kind === 'movie');
  // Two at a time and a shared deadline even if the whole guide is unavailable.
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(5000)]);
  async function fill() {
    while (missing.length && !deadline.aborted) {
      const i = missing.shift();
      try { rows[i] = await apple(fetch, picks[i], group, deadline); }
      catch (e) { if (!deadline.aborted) throw e; }
    }
  }
  await Promise.all([fill(), fill()]);
  signal.throwIfAborted();
  // Two differently localized names can identify the same title page.
  const seen = new Set(), fit = [], spare = [];
  rows.forEach((row, i) => {
    const other = !!group.kind && picks[i].kind !== group.kind;
    // Nothing is known of it: because nobody could be asked, or because nobody has heard of it.
    if (row === undefined) return void spare.push({ ...picks[i], why: fault ? 'unchecked' : 'unknown' });
    if (!row || row.minAge > group.age || seen.has(row.sources[0])) return;
    seen.add(row.sources[0]);
    if (other || row.minutes > group.minutes) spare.push({ ...row, why: other ? 'kind' : 'long' });
    else fit.push(row);
  });
  return { picks: fit, spare, fault };
}

module.exports = { COUNTRIES, titleKey, search, poster, listed };
