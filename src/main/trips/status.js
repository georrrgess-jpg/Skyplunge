// Read a public airline result in an isolated, short-lived Bob tab. No personal booking details go to a flight provider.
'use strict';
const { dateNear, unsureDate, clockOf, local, instant, nextDay, HOUR } = require('./time');
const { clean } = require('./booking');
const { amounts, money, approximate } = require('../compare-tabs/numbers');
const carriers = {
  AA: 'aa.com', UA: 'united.com', DL: 'delta.com', WN: 'southwest.com', B6: 'jetblue.com',
  BA: 'britishairways.com', LH: 'lufthansa.com', AC: 'aircanada.com', AF: 'airfrance.com', KL: 'klm.com',
  EK: 'emirates.com', QF: 'qantas.com', AS: 'alaskaair.com', VS: 'virginatlantic.com', SQ: 'singaporeair.com',
};
// Where some of them keep the scripts, styles and pictures of their own pages. Nothing else is loaded from there.
const content = { AF: ['static-af.com'], KL: ['static-kl.com'], EK: ['ekstatic.net'], QF: ['qantasassets.com'], AS: ['alaskaair.net'] };
const HOPS = 6; // pages an airline may pass a visit through, such as from a short link to its own language
/** The same flight as pages write it: AA123, AA 123, EK4 for EK004. */
const flightNumber = (number) => new RegExp('\\b' + number.slice(0, 2) + '[ -]?0{0,3}' + number.slice(2).replace(/^0+(?=\d)/, '') + '\\b', 'i');
const carrier = (number) => carriers[number.slice(0, 2)] || '';
function sameSite(host, domain) {
  return !!domain && (host === domain || host.endsWith('.' + domain));
}
function official(sender, number) {
  const m = /^[^@<>\s]+@([a-z0-9.-]+)$/i.exec(sender);
  return !!m && sameSite(m[1].toLowerCase(), carrier(number));
}
const KEY = /^(?:(?:marketing|operating)?(?:flight|carrier|airline)(?:no|num|number|code)?|number|fn|(?:departure|flight|travel)?date|day|month|year|from|to|origin|destination|(?:departure|arrival|origin|destination)(?:airport|station|city)?(?:code)?|by|validate|ref|lang|language|locale|country|search)$/i;
const VALUE = /^(?:[A-Z]{2,3}|[a-z]{2}[-_][a-z]{2}|[a-z\d]{2}\d{1,4}[a-z]?|\d{1,4}|\d{4}[-/]\d\d?[-/]\d\d?|20\d{6}|\d\d?[-/.]\d\d?[-/.]20\d\d|flight|search|true)$/i;
// The search of one flight on one day in a single value: AA|123|2027,6,3
const SEARCH = /^[a-z\d]{2}\|?\d{1,4}\|20\d\d[-,]\d\d?[-,]\d\d?$/i;
function statusAddress(value, number, code = '') {
  try {
    const u = new URL(value), domain = carrier(number);
    if (!domain || ![domain, 'www.' + domain, 'flightstatus.' + domain].includes(u.hostname) ||
        u.protocol !== 'https:' || u.port || u.username || u.password || u.href.length > 450 || u.hash ||
        !/(?:flights?[-_/]?(?:status|tracker)|status[-_/]?flights?)/i.test(u.pathname) ||
        !/^\/[a-z0-9./_-]+$/i.test(u.pathname) || /(?:login|auth|booking|pay|confirm|account|check-?in|manage|logout|passenger)/i.test(u.pathname)) return '';
    for (const [key, q] of u.searchParams) {
      if (!KEY.test(key) || !VALUE.test(q) && !(/^search$/i.test(key) && SEARCH.test(q))) return '';
    }
    if (code && decodeURIComponent(u.href).toUpperCase().includes(code.toUpperCase())) return '';
    return u.href;
  } catch { return ''; }
}
function statusRequest(address, number, req) {
  try {
    const u = new URL(req.url), own = sameSite(u.hostname, carrier(number));
    if (u.protocol !== 'https:' || u.username || u.password || u.port || ['subFrame', 'webSocket', 'ping'].includes(req.resourceType)) return false;
    const plain = ['GET', 'HEAD'].includes(req.method);
    if (!own) return plain && ['script', 'stylesheet', 'image', 'font'].includes(req.resourceType) && (content[number.slice(0, 2)] || []).some((host) => sameSite(u.hostname, host));
    // Many of these pages ask their own airline for the times with a POST. The tab has no sign-in, no cookies and nothing typed in it.
    if (!plain) return req.method === 'POST' && req.resourceType === 'xhr';
    return req.resourceType !== 'mainFrame' || u.href === address || !!statusAddress(u.href, number);
  } catch { return false; }
}
function publicReader(ctx) {
  let browser;
  return async ({ statusUrl, number }, signal) => {
    const address = statusAddress(statusUrl, number);
    if (!address) throw Error('Choose the public result page for your flight.');
    const { Browser } = ctx.Browser ? ctx : require('../web/browser');
    browser ||= new Browser({ statusOnly: true, ask: async () => false, inspect: (item) => ctx.parts?.guard?.browser?.(item) });
    if (browser.statusRequest) throw Error('The other status page is still being read.');
    signal.throwIfAborted();
    let pages = 0;
    browser.statusRequest = (d) => !signal.aborted && statusRequest(address, number, d) && (d.resourceType !== 'mainFrame' || ++pages <= HOPS);
    const there = () => tab.url === address || !!statusAddress(tab.url, number);
    let tab;
    const stop = () => tab?.close();
    try {
      await browser.clear();
      signal.throwIfAborted();
      tab = browser.open();
      signal.addEventListener('abort', stop, { once: true });
      await tab.go(address, signal);
      if (tab.status !== 200 || !there()) throw Error('The airline result page was unavailable.');
      await tab.look();
      const text = await tab.run('read');
      signal.throwIfAborted();
      if (!there()) throw Error('The status page changed.');
      return text;
    } finally {
      signal.removeEventListener('abort', stop);
      stop();
      try { await browser.clear(); } finally { browser.statusRequest = null; }
    }
  };
}
const later = /(?:^|[\s(\d])\+\s?([12])(?!\d|:)|\bnext day\b/i;
/** @param day what a time without a date belongs to  @param first the day of departure, from which "+1" counts */
function at(row, day, zone, near = Date.parse(day + 'T12:00Z'), first = day) {
  const t = clockOf(row), more = later.exec(row);
  if (t) return instant((dateNear(row, near) || (more ? nextDay(first, +more[1] || 1) : day)) + 'T' + t, zone);
}
const dated = (row, near) => !!dateNear(row, near) || later.test(row);
// The numbers under which partners sell the same flight say nothing about another one.
const NUMBER = '(?:[A-Z]{2}|[A-Z]\\d|\\d[A-Z])[ -]?\\d{1,4}[A-Z]?';
const numbers = new RegExp('\\b' + NUMBER + '\\b', 'g');
const only = new RegExp('^(?:' + NUMBER + '\\s*[,/|&·•]?\\s*)+$');
const partner = /\b(?:code[- ]?shares?|also (?:sold|marketed|known|listed|operating|flying) as|(?:operated|marketed|sold) (?:by|as)|partner flights?|operating (?:carrier|airline|flight)|marketing (?:carrier|airline|flight)s?)\b/i;
function otherFlight(rows, match) {
  let partners = false;
  for (const row of rows) {
    const cut = row.search(partner), listed = only.test(row);
    // "AA123 / BA1512" is one flight with two names; a list of names under "Codeshares" too.
    const same = listed && (partners || match.test(row) && row.includes('/'));
    partners = cut >= 0 || partners && listed;
    if (same) continue;
    if ((cut < 0 ? row : row.slice(0, cut)).match(numbers)?.some((s) => carrier(s) && !match.test(s))) return true;
  }
  return false;
}
function offer(s, leg) {
  // Restrict fares to complete, explicit replacement quotes on this route.
  if (!/^(?:alternative|replacement|rebook|option)\b/i.test(s) || approximate.test(s) ||
      /(?:unavailable|sold out|excluding|per person|plus tax|one way|not available)/i.test(s)) return;
  const lower = s.toLowerCase(), from = leg.from.toLowerCase(), to = leg.to.toLowerCase();
  if (![' to ', ' → ', ' - ', '-', '→'].some((sep) => lower.includes(' ' + from + sep + to + ' '))) return;
  // In "arrives 07:30 USD 40" the 30 belongs to the time, never the price.
  const quote = amounts(s.replace(/\b\d{4}-\d\d-\d\d\b|\b\d{1,2}:\d{2}(?::\d\d)?\b/g, ' '));
  if (quote.length !== 1 || quote[0].rate) return;
  const t = /^(.+?)\bdepart(?:s|ure)?\b(.+?)\barriv(?:al|e|es)\b(.+)$/i.exec(s);
  if (!t) return;
  const begin = at(t[2], leg.start.slice(0, 10), leg.zone), finish = at(t[3], leg.end.slice(0, 10), leg.endZone);
  if (!(begin < finish) || finish - begin > 24 * HOUR) return;
  const { n, unit } = quote[0];
  return { begin, finish, name: clean(t[1], 70), fare: money({ n, unit }), n, unit, evidence: clean(s, 300) };
}
function observe(text, leg, source, now) {
  const lines = String(text || '').slice(0, 60000).split(/\r?\n/).map((s) => clean(s, 400)).filter(Boolean);
  const match = flightNumber(leg.number);
  const first = lines.findIndex((s) => match.test(s));
  if (first < 0) return;
  const rows = lines.slice(Math.max(0, first - 2), first + 30);
  const key = leg.start.slice(0, 10);
  if (!rows.slice(0, 12).some((s) => dateNear(s, now) === key)) return;
  const details = rows.filter((s) => !/^(?:alternative|replacement|rebook|option)\b/i.test(s))
    .flatMap((s) => s.split(/\s+(?=(?:new|actual|estimated|updated|expected|revised)\s+(?:depart|arriv))/i));
  // Multi-flight boards need a dedicated result link. Do not attribute another row's delay.
  if (otherFlight(details, match)) return;
  const clocks = (label) => details.flatMap((line, i) => {
    if (!label.test(line)) return [];
    if (clockOf(line)) return [line];
    const next = details[i + 1] || '';
    return /^(?:\d{4}-\d\d-\d\d[T ]+)?\d{1,2}:\d{2}\b/.test(next) ? [line + ' ' + next] : [];
  });
  const dep = clocks(/\b(?:(?:new|actual|estimated|updated|expected|revised)\s+depart(?:ure|s|ing)?|depart(?:ure|s|ing)?\s+(?:is )?(?:now|delayed to|updated to))\b/i);
  const arr = clocks(/\b(?:(?:new|actual|estimated|updated|expected|revised)\s+arriv(?:e|es|al|ing)|arriv(?:e|es|al|ing)\s+(?:is )?(?:now|delayed to|updated to))\b/i);
  const times = (group, day, zone) => {
    const values = [...new Set(group.filter((s) => !unsureDate(s) || dateNear(s, now)).map((s) => at(s, day, zone, now, key)).filter(Number.isFinite))];
    if (values.length > 1) throw Error('The airline gave different times.');
    return values[0];
  };
  const begin = times(dep, key, leg.zone), finish = times(arr, leg.end.slice(0, 10), leg.endZone);
  const cancelled = details.some((s) => /^(?:status\s*[:–-]?\s*)?cancel(?:l)?ed[.!]?$/i.test(s) ||
    match.test(s) && /^(?:\s+|:\s*)(?:(?:has been|is|was)\s+)?cancel(?:l)?ed\b/i.test(s.split(match).at(-1)));
  const delayed = details.some((s) => /\b(?:is delayed|has been delayed|status\s*:?\s*delayed)\b|^delayed$/i.test(s));
  const onTime = details.some((s) => /\b(?:is on time|status\s*:?\s*on time)\b|^on time$/i.test(s));
  if (cancelled && (begin || finish || onTime) || delayed && onTime || !(cancelled || delayed || onTime || begin || finish)) return;
  // A midnight crossing needs a new date. Never turn 00:15 into a 23-hour early arrival.
  if (dep.some((s) => !dated(s, now)) && Math.abs(begin - leg.begin) > 12 * HOUR ||
      arr.some((s) => !dated(s, now)) && Math.abs(finish - leg.finish) > 12 * HOUR ||
      finish && finish <= (begin || leg.begin) || begin && Math.abs(begin - leg.begin) > 36 * HOUR ||
      finish && Math.abs(finish - leg.finish) > 36 * HOUR) return;
  const quotes = rows.flatMap((s) => { try { return offer(s, leg) || []; } catch { return []; } }).slice(0, 8);
  return { source, at: now, cancelled, delayed, onTime, begin, finish, quotes };
}

// A future paid adapter can implement read({number, day, from, to}, signal), with a key held inside it.
// It returns the same flight-specific status text as a public result. No PNR, mailbox or other bookings.
function provider(ctx, paid) {
  const read = publicReader(ctx);
  return async (leg, signal, now) => {
    const { number, from, to, statusUrl } = leg, day = leg.start.slice(0, 10);
    const text = paid ? await paid.read({ number, day, from, to }, signal) : await read({ number, statusUrl }, signal);
    return observe(text, leg, paid ? 'Flight provider' : 'Airline site', now);
  };
}
/** What an approval in the older words speaks of: the day of departure where the flight leaves, and no more. */
const departureDay = (leg, now) => leg.kind === 'flight' && local(now, leg.zone).slice(0, 10) === leg.start.slice(0, 10);
/** From the evening before an early flight until it has landed, also when that is after midnight or later than booked. */
function travelDay(leg, now) {
  if (leg.kind !== 'flight') return false;
  const { begin, finish, cancelled, delayed } = leg.live || {};
  const landed = Math.max(leg.finish || leg.begin, finish || 0, (begin || leg.begin) + (leg.finish || leg.begin) - leg.begin);
  const until = Math.min(landed + (delayed && !finish ? 6 : 1) * HOUR, leg.begin + 48 * HOUR);
  return departureDay(leg, now) || now >= leg.begin - 6 * HOUR && now <= (cancelled ? leg.begin : until);
}
module.exports = { carrier, flightNumber, official, statusAddress, statusRequest, publicReader, observe, provider, departureDay, travelDay, offer };
