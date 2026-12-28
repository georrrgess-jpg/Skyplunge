'use strict';
// Where the pictures of the reference board come from: Wikimedia Commons, Wikipedia and Openverse. All three are open to
// everybody and need no key; every picture in them has a licence that allows it to be used, and says who made it.
//
// They are told the words that are looked for and nothing else. What comes back was written by strangers: it is cut
// down to plain text here, and it is only ever shown, never followed.
//   https://www.mediawiki.org/wiki/API:Search, API:Imageinfo   https://api.openverse.org/v1/
const COMMONS = 'https://commons.wikimedia.org/w/api.php', WIKI = 'https://en.wikipedia.org/w/api.php', OPEN = 'https://api.openverse.org/v1/images/';
const WHO = 'BobDesktopAssistant/7 (a board of pictures at a time, asked for by a person)';
const LATE_MS = 6000;
const SMALL_W = 500, LARGE_W = 960; // widths that Wikimedia has ready; any other is refused when much is asked of it

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', copy: '©', eacute: 'é', uuml: 'ü', ouml: 'ö', auml: 'ä' };
/** The words of a piece of HTML in one line. */
function plain(html, most = 200) {
  let t = String(html ?? '').replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(?:p|div|li|tr)>/gi, ' ').replace(/<[^>]*>/g, '');
  t = t.replace(/&(#x?[\da-f]+|\w+);/gi, (all, e) => {
    if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? ' ';
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 31 && n < 0x10ffff && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : ' ';
  });
  t = t.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length <= most) return t;
  // To the end of a sentence, else of a word: no text on the board stops in the middle of one.
  const cut = t.slice(0, most), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return end > most * 0.4 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:(–-]+$/, '')}…`;
}
/** An address that may be opened: https, of a real host, without a name or password in it. */
function web(url) {
  try {
    const u = new URL(String(url || '').replace(/^\/\//, 'https://').replace(/^http:\/\//i, 'https://'));
    return u.protocol === 'https:' && !u.username && !u.password && /^(?=.*[a-z])[a-z\d-]+(?:\.[a-z\d-]+)+$/i.test(u.hostname) && !/\.(?:local|localhost|internal|lan|home|onion)$/i.test(u.hostname) ? u.href.slice(0, 600) : '';
  } catch {
    return '';
  }
}

/** Who made it, short enough for a line under a small picture. */
function author(html) {
  let t = plain(html, 160).replace(/^(?:photo(?:graph)?(?:er| by|ed by)?|photographer|author|by|created by|image by|artist)\s*:?\s+(?=\S)/i, '').replace(/^(?:user|benutzer|utilisateur):/i, '').replace(/\s*\((?:talk|diskussion|discussion|t|c|contribs|[^)]*contribs[^)]*)\)/gi, '').replace(/\s*\bat (?:[a-z-]+[. ])?wikipedia\b.*$/i, '').replace(/\s*\((?:https?:|www\.)[^)]*\)/gi, '').replace(/^(?:©|\(c\)|copyright)\s*(?:\d{4}\s*)?(?:by )?/i, '').replace(/https?:\/\/\S+/g, '').replace(/[\s,;:|]+$/, '').replace(/(?<=\p{L}{3})\.$/u, '').trim();
  if (/^(?:unknown|anonymous|n\/?a|see (?:below|description)|not (?:known|given|provided))\b/i.test(t) || !t) return 'Unknown author';
  if (t.length > 40) t = (t.split(/ \(|, | - | – |; | from | in /)[0] || t).trim();
  return t.length > 40 ? `${t.slice(0, 40).replace(/\s+\S*$/, '')}…` : t;
}
const LICENCES = { by: 'CC BY', 'by-sa': 'CC BY-SA', 'by-nc': 'CC BY-NC', 'by-nd': 'CC BY-ND', 'by-nc-sa': 'CC BY-NC-SA', 'by-nc-nd': 'CC BY-NC-ND', cc0: 'CC0', pdm: 'Public domain', 'sampling+': 'CC Sampling+' };
const licence = (s) => {
  const t = plain(s, 60);
  if (/^(?:pd\b|public domain)/i.test(t)) return 'Public domain';
  return t.replace(/^cc-/i, 'CC ').replace(/^CC (by[a-z-]*)-(\d\.\d)/i, (_, a, b) => `CC ${a.toUpperCase()} ${b}`).replace(/\bcc0\b.*/i, 'CC0') || 'See its page';
};

const DRAWN = /\b(?:paintings?|drawings?|drawn|illustrat\w+|engravings?|etchings?|lithographs?|woodcuts?|sketch(?:es)?|watercolou?rs?|posters?|prints? by|frescos?|murals?|manuscripts?|cartoons?|caricatures?|comics?|oil on (?:canvas|panel|wood)|gouaches?|pastels?|artworks?|book of|plates? from|vector|clip ?art|svg|digital art|concept art|logos?|coats? of arms|reconstruction|restoration by)\b/i;
const names = (s) => String(s || '').split('|').map((c) => c.trim()).filter(Boolean);
// Categories that say something about the file and nothing about the picture.
const HOUSEKEEPING = /^(?:cc[- ]|pd[- ]|gfdl|self-published|files? |images? (?:from|with|by|uploaded)|media |uploaded|photographs? (?:by|taken)|taken with|quality images|valued images|featured pictures|pages |artworks? (?:with|missing)|license|extracted|cropped|flickr|creator|wikidata|\d{4}|all media|pictures? of the (?:day|year))|\b(?:missing|uploaded|template|wikimedia|wiki loves|sdc|exif|canon|nikon|sony|unidentified|needing)\b/i;

/** A file of Commons as one of the board's. */
function ofCommons(p) {
  const i = p?.imageinfo?.[0], m = i?.extmetadata || {};
  if (!i?.url || !/^image\/(?:jpeg|png|webp|gif|svg\+xml)$/.test(i.mime || '') || p.imagerepository === 'local') return null;
  const file = String(p.title || '').replace(/^File:/i, ''), title = plain(file.replace(/\.\w{3,4}$/, '').replace(/_/g, ' '), 90), about = plain(m.ImageDescription?.value, 260), cats = names(plain(m.Categories?.value, 2000).replace(/…$/, ''));
  const wide = i.width || 0, small = web(i.thumburl || i.url), url = web(i.url);
  if (!small || !url) return null;
  // The address of a small picture tells that of the larger one.
  const large = /\/thumb\//.test(small) && wide > LARGE_W ? small.replace(/\/(?:lossy-page1-|lossless-page1-)?\d+px-(?=[^/]*$)/, (s) => s.replace(/\d+px/, `${LARGE_W}px`)) : /svg/.test(i.mime) || wide > 2400 ? small : url;
  const drawn = /svg/.test(i.mime) || DRAWN.test(`${title} ${cats.filter((c) => !/^(?:quality|valued|featured)/i.test(c)).join(' ')}`) || (DRAWN.test(about) && !/\bphoto/i.test(about));
  return {
    id: `c${p.pageid || title}`, title, about: about && about.toLowerCase() !== title.toLowerCase() ? about : '', author: author(m.Artist?.value || m.Credit?.value), authorPage: web(/href="([^"]+)"/.exec(m.Artist?.value || '')?.[1]), licence: licence(m.LicenseShortName?.value), licencePage: web(m.LicenseUrl?.value),
    page: web(i.descriptionurl), short: web(i.descriptionshorturl), from: 'Wikimedia Commons', small, large, w: wide, h: i.height || 0, kind: drawn ? 'drawing' : 'photo', cats: cats.filter((c) => !HOUSEKEEPING.test(c)).slice(0, 8), marks: [title, about, ...cats].join(' | '),
    fine: cats.some((c) => /^(?:quality images|valued images|featured pictures)/i.test(c)), at: p.index || 0,
  };
}

const PLACES = { flickr: 'Flickr', wikimedia: 'Wikimedia Commons', met: 'The Met', rijksmuseum: 'Rijksmuseum', smithsonian: 'Smithsonian', brooklynmuseum: 'Brooklyn Museum', clevelandmuseum: 'Cleveland Museum of Art', museumsvictoria: 'Museums Victoria', nypl: 'New York Public Library', sciencemuseum: 'Science Museum', stocksnap: 'StockSnap', rawpixel: 'rawpixel', nasa: 'NASA', bio_diversity: 'Biodiversity Heritage Library', wordpress: 'WordPress photos', inaturalist: 'iNaturalist', europeana: 'Europeana' };
/** A hit of Openverse as one of the board's. Its pictures are fetched from Openverse itself, so nobody else hears of it. */
function ofOpen(r, at = 0) {
  if (!r?.id || !/^[\da-f-]{36}$/i.test(r.id) || r.mature || (Array.isArray(r.unstable__sensitivity) && r.unstable__sensitivity.length)) return null;
  const tags = (Array.isArray(r.tags) ? r.tags : []).map((t) => plain(t?.name, 40)).filter(Boolean).slice(0, 30), title = plain(r.title, 90).replace(/\.(?:jpe?g|png|gif|webp)$/i, '') || 'Untitled', code = String(r.license || '').toLowerCase();
  const thumb = `${OPEN}${r.id}/thumb/`, v = /^\d\.\d$/.test(r.license_version || '') && !['pdm', 'cc0'].includes(code) ? ` ${r.license_version}` : '', place = PLACES[r.source] || PLACES[r.provider] || plain(r.source || r.provider, 40);
  const drawn = r.category ? /illustration|artwork/.test(r.category) : DRAWN.test(`${title} ${tags.join(' ')}`);
  return {
    id: `o${r.id}`, title, about: '', author: author(r.creator), authorPage: web(r.creator_url), licence: LICENCES[code] ? `${LICENCES[code]}${v}` : licence(r.license), licencePage: web(r.license_url), page: web(r.foreign_landing_url), short: '',
    from: place && place !== 'Wikimedia Commons' ? `${place}, through Openverse` : place || 'Openverse', small: thumb, large: `${thumb}?full_size=true&compressed=true`, w: r.width || 0, h: r.height || 0, kind: drawn ? 'drawing' : 'photo', cats: [], marks: [title, ...tags].join(' | '), fine: false, at,
    ...(web(r.related_url) ? { related: `${OPEN}${r.id}/related/` } : {}),
  };
}

class Shelves {
  constructor({ fetch, late = LATE_MS }) {
    Object.assign(this, { fetch, late });
    this.shut = new Map(); // a collection that has had enough of us, and until when
  }

  async read(url, params, signal) {
    const host = new URL(url).hostname;
    if (this.shut.get(host) > Date.now()) throw Object.assign(new Error(`${host} asked for a pause`), { busy: true });
    const stop = AbortSignal.any([AbortSignal.timeout(this.late), ...(signal ? [signal] : [])]);
    const r = await this.fetch(params ? `${url}?${new URLSearchParams(params)}` : url, { signal: stop, credentials: 'omit', headers: { 'User-Agent': WHO, 'Api-User-Agent': WHO, Accept: 'application/json' } });
    if (r.status === 429 || r.status === 503) {
      const wait = Math.min(600, Math.max(30, Number(r.headers?.get?.('retry-after')) || 60));
      this.shut.set(host, Date.now() + wait * 1000);
      throw Object.assign(new Error(`${host} answered ${r.status}`), { busy: true });
    }
    if (!r.ok) throw new Error(`${host} answered ${r.status}`);
    return r.json();
  }

  files(params, signal) {
    return this.read(COMMONS, { action: 'query', format: 'json', formatversion: 2, generator: 'search', gsrnamespace: 6, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: SMALL_W, iiextmetadatalanguage: 'en', iiextmetadatafilter: 'Artist|Credit|LicenseShortName|LicenseUrl|ImageDescription|Categories', ...params }, signal)
      .then(({ query }) => (query?.pages || []).map(ofCommons).filter(Boolean).sort((a, b) => a.at - b.at));
  }

  /** @param o { fine: only pictures that its people have found to be of high quality, category, n, from: how many to leave out } */
  commons(words, { kind = '', fine = false, category = '', n = 30, from = 0 } = {}, signal) {
    const safe = (s) => String(s).replace(/["|:]/g, ' ').replace(/\s+/g, ' ').trim();
    const search = [safe(words), kind === 'drawing' ? 'filetype:bitmap|drawing' : 'filetype:bitmap', 'filew:>600', fine ? 'incategory:"Quality images|Valued images|Featured pictures on Wikimedia Commons"' : '', category ? `incategory:"${safe(category)}"` : ''].filter(Boolean).join(' ');
    return this.files({ gsrsearch: search, gsrlimit: n, ...(from ? { gsroffset: from } : {}) }, signal);
  }

  /** What an encyclopedia knows by that name. @returns { title, says, page, first: the file of its main picture } or null */
  async article(name, signal) {
    const { query } = await this.read(WIKI, { action: 'query', format: 'json', formatversion: 2, redirects: 1, generator: 'search', gsrsearch: name, gsrlimit: 1, prop: 'extracts|pageimages|info|pageprops|description', exintro: 1, explaintext: 1, exsentences: 2, piprop: 'name', inprop: 'url' }, signal);
    const p = query?.pages?.[0];
    if (!p?.title || p.missing || p.pageprops?.disambiguation !== undefined) return null;
    return { title: plain(p.title, 80), says: plain(p.extract, 260), short: plain(p.description, 90), page: web(p.fullurl), first: p.pageimage ? String(p.pageimage).replace(/_/g, ' ') : '' };
  }

  /** The pictures of an article, its main one first. Only those of Commons: what lies at Wikipedia alone is often not free. */
  async pictures({ title, first }, signal) {
    const { query } = await this.read(WIKI, { action: 'query', format: 'json', formatversion: 2, generator: 'images', titles: title, gimlimit: 40, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: SMALL_W, iiextmetadatalanguage: 'en', iiextmetadatafilter: 'Artist|Credit|LicenseShortName|LicenseUrl|ImageDescription|Categories' }, signal);
    const lead = `File:${first}`;
    return (query?.pages || []).filter((p) => p.imagerepository === 'shared').map((p) => ({ ...p, pageid: p.pageid || p.title, index: p.title === lead ? 0 : 1 })).map(ofCommons).filter(Boolean).sort((a, b) => a.at - b.at).map((x) => ({ ...x, told: true }));
  }

  async open(words, { kind = '', page = 1, n = 20 } = {}, signal) {
    const { results } = await this.read(OPEN, { q: words, page, page_size: n, mature: false, excluded_source: 'wikimedia', ...(kind === 'photo' ? { category: 'photograph' } : kind === 'drawing' ? { category: 'illustration,digitized_artwork' } : {}) }, signal);
    return (results || []).map(ofOpen).filter(Boolean);
  }

  /** Those like one of them, as the collection sees it. */
  async like(x, signal) {
    if (x.related) return ((await this.read(x.related, null, signal)).results || []).map(ofOpen).filter(Boolean);
    return x.cats?.length ? this.commons('', { category: x.cats[0], n: 30 }, signal) : [];
  }
}

module.exports = { Shelves, ofCommons, ofOpen, plain, web, author, licence, WHO, DRAWN };
