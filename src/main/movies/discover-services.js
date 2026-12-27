'use strict';
// Only title pages can leave Movie Night. A familiar name or a provider's
// home page, redirector, store listing or search page isn't a way to watch.
const UUID = '[a-f\\d]{8}-(?:[a-f\\d]{4}-){3}[a-f\\d]{12}';
const AMAZON = { US: 'com', GB: 'co.uk', CA: 'ca', DE: 'de', FR: 'fr', IT: 'it', ES: 'es', AU: 'com.au', IN: 'in', JP: 'co.jp', MX: 'com.mx', BR: 'com.br' };
const providers = {
  Netflix: {
    domains: ['netflix.com'], aliases: ['Netflix Standard with Ads'],
    title: /^\/(?:(?<region>[a-z]{2})(?:-[a-z]{2})?\/)?title\/\d{5,12}\/?$/i,
  },
  'Disney+': {
    domains: ['disneyplus.com'], aliases: ['Disney Plus'],
    title: new RegExp('^/(?:(?:[a-z]{2})-(?<region>[a-z]{2})/)?(?:(?<kind>movies|series)/[\\w-]+/[\\w-]{6,64}|browse/entity-' + UUID + ')/?$', 'i'),
  },
  'Prime Video': {
    domains: ['primevideo.com', ...Object.values(AMAZON).map((suffix) => 'amazon.' + suffix)],
    aliases: ['Amazon Prime Video', 'Amazon Prime Video with Ads'],
    title: /^\/(?:gp\/video\/)?detail\/(?:[\w-]+\/)?(?:[a-z\d]{10,32}|amzn1\.dv\.gti\.[a-f\d-]{32,36})\/?$/i,
  },
  Hulu: {
    domains: ['hulu.com'], country: 'US',
    title: new RegExp('^/(?<kind>movie|series)/(?:[\\w-]+-)?' + UUID + '/?$', 'i'),
  },
  Max: {
    domains: ['max.com', 'play.max.com', 'hbomax.com', 'play.hbomax.com'], aliases: ['HBO Max'],
    title: new RegExp('^/(?:(?<region>[a-z]{2})/)?(?<kind>movies?|shows?)/(?:[\\w-]+/)?' + UUID + '/?$', 'i'),
  },
  'Apple TV+': {
    domains: ['tv.apple.com'], aliases: ['Apple TV Plus', 'Apple TV'],
    title: /^\/(?<region>[a-z]{2})\/(?<kind>movie|show|episode)\/[\w-]+\/umc\.cmc\.[a-z0-9]{8,45}\/?$/i,
  },
  'Paramount+': {
    domains: ['paramountplus.com'], aliases: ['Paramount Plus', 'Paramount Plus Premium', 'Paramount Plus Essential'],
    title: /^\/(?:(?<region>[a-z]{2})\/)?(?<kind>shows|movies)\/(?!(?:all|browse|search|featured|genres?|my-list)(?:\/|$))[\w-]+(?:\/[\w-]{8,64})?\/?$/i,
  },
  Peacock: {
    domains: ['peacocktv.com'], country: 'US', aliases: ['Peacock Premium', 'Peacock Premium Plus'],
    title: /^\/watch\/(?:asset\/)?(?<kind>movies|tv)\/[\w-]+\/[a-z\d-]{6,60}\/?$/i,
  },
  Tubi: {
    domains: ['tubitv.com'], aliases: ['Tubi TV'],
    title: /^\/(?<kind>movies|series|tv-shows)\/\d{3,12}\/[\w-]+\/?$/i,
  },
  'BBC iPlayer': {
    domains: ['bbc.co.uk'], country: 'GB',
    title: /^\/iplayer\/episodes?\/[a-z\d]{8}(?:\/[\w-]+)?\/?$/i,
  },
};
const SERVICES = Object.freeze(Object.keys(providers));
function canonical(name) {
  if (typeof name !== 'string' || name.length > 80) return '';
  const value = name.trim().toLowerCase();
  return SERVICES.find((s) => [s, ...(providers[s].aliases || [])].some((a) => a.toLowerCase() === value)) || '';
}

// At selection time the caller can recheck the exact URL shown on the card.
// Only discovery additionally has evidence of the country and media type.
const amazonTitle = new RegExp('^https://watch\\.amazon\\.com/detail\\?gti=amzn1\\.dv\\.gti\\.' + UUID + '$');
const huluEpisode = new RegExp('^/watch/' + UUID + '/?$');
const maxVideo = new RegExp('^/video/watch/' + UUID + '/?$');
const firstEpisode = new RegExp('^/watch/asset/tv/[\\w-]+/\\d{6,24}/seasons/\\d{1,3}/episodes/[\\w-]+/' + UUID + '/?$');
const paramountEpisode = /^\/shows\/(?!browse\/|all\/|search\/)[\w-]+\/video\/[\w-]{16,60}\/[\w-]+\/?$/;
function trusted(service, url, country, kind) {
  // The GTI is the title identifier on this one official Amazon endpoint.
  // No extra parameters, fragments, alternate hosts or redirect targets.
  if (service === 'Prime Video' && typeof url === 'string' && amazonTitle.test(url)) return true;
  // The GTI is the title identifier on this one official Amazon endpoint.
  // No extra parameters, fragments, alternate hosts or redirect targets.
  if (service === 'Prime Video' && typeof url === 'string' && amazonTitle.test(url)) return true;
  if (!SERVICES.includes(service) || typeof url !== 'string' || url.length > 500 ||
      !/^https:\/\/[a-z\d.-]+\/[\w./-]+$/.test(url) || !URL.canParse(url)) return false;
  const parsed = new URL(url), host = parsed.hostname.replace(/^www\./, ''), p = providers[service];
  if (parsed.href !== url || !p.domains.includes(host)) return false;
  if (parsed.hostname.startsWith('www.') && /^(?:play|tv)\./.test(host)) return false;
  if (service === 'Prime Video' && host.startsWith('amazon.') !== parsed.pathname.startsWith('/gp/video/')) return false;
  const m = p.title.exec(parsed.pathname);
  if (!m) {
    if (country && p.country && p.country !== country) return false;
    if (service === 'Hulu') return huluEpisode.test(parsed.pathname);
    if (service === 'Max') return host.startsWith('play.') && maxVideo.test(parsed.pathname);
    if (service === 'Peacock') return kind !== 'movie' && firstEpisode.test(parsed.pathname);
    if (service === 'Paramount+') return kind !== 'movie' && paramountEpisode.test(parsed.pathname);
    return false;
  }
  const region = m.groups?.region?.toUpperCase() || p.country;
  if (country && region && (region === 'UK' ? 'GB' : region) !== country) return false;
  if (country && host.startsWith('amazon.') && host !== 'amazon.' + AMAZON[country]) return false;
  if (kind && m.groups?.kind && (/^movies?$/i.test(m.groups.kind) ? 'movie' : 'series') !== kind) return false;
  return true;
}

// Unpack a catalog tracking link locally. Never follow it or pass its query,
// fragment or affiliate parameters to the browser.
function direct(raw) {
  if (typeof raw !== 'string' || raw.length > 4000) return '';
  if (raw.startsWith('https://click.justwatch.com/a?')) {
    const targets = new URL(raw).searchParams.getAll('r');
    if (targets.length !== 1) return '';
    raw = targets[0];
  }
  if (amazonTitle.test(raw)) return raw;
  return raw.split(/[?#]/, 1)[0];
}

function availability(offers, services, country, kind) {
  for (const service of services) {
    for (const offer of Array.isArray(offers) ? offers : []) {
      if (canonical(offer?.package?.clearName) !== service || !['FLATRATE', 'FREE', 'ADS'].includes(offer.monetizationType)) continue;
      if (offer.country != null && offer.country !== country) continue;
      const url = direct(offer.standardWebURL);
      if (trusted(service, url, country, kind)) return { service, url, verified: true };
    }
  }
  return { service: '', url: '', verified: false };
}

module.exports = { SERVICES, canonical, trusted, availability };
