// Read a public airline result in an isolated, short-lived Bob tab. No personal booking details go to a flight provider.
'use strict';
const { dateOf, clockOf, local, instant, HOUR } = require('./time');
const { clean } = require('./booking');
const { amounts, money, approximate } = require('../compare-tabs/numbers');
const carriers = {
  AA: 'aa.com', UA: 'united.com', DL: 'delta.com', WN: 'southwest.com', B6: 'jetblue.com',
  BA: 'britishairways.com', LH: 'lufthansa.com', AC: 'aircanada.com', AF: 'airfrance.com', KL: 'klm.com',
  EK: 'emirates.com', QF: 'qantas.com', AS: 'alaskaair.com', VS: 'virginatlantic.com', SQ: 'singaporeair.com',
};
const carrier = (number) => carriers[number.slice(0, 2)] || '';
function sameSite(host, domain) {
  return !!domain && (host === domain || host.endsWith('.' + domain));
}
function official(sender, number) {
  const m = /^[^@<>\s]+@([a-z0-9.-]+)$/i.exec(sender);
  return !!m && sameSite(m[1].toLowerCase(), carrier(number));
}
function statusAddress(value, number, code = '') {
  try {
    const u = new URL(value), domain = carrier(number);
    if (!domain || ![domain, 'www.' + domain, 'flightstatus.' + domain].includes(u.hostname) ||
        u.protocol !== 'https:' || u.port || u.username || u.password || u.href.length > 450 || u.hash ||
        !/(?:flight[-_/]?(?:status|tracker)|status[-_/]?flight)/i.test(u.pathname) ||
        !/^\/[a-z0-9./_-]+$/i.test(u.pathname) || /(?:login|auth|booking|pay|confirm|account|check-?in|manage|logout|passenger)/i.test(u.pathname)) return '';
    for (const [key, q] of u.searchParams) {
      if (!/^(?:flight(?:no|number)?|number|fn|airline|carrier|date|departuredate|day|month|year|from|to|origin|destination|by|validate)$/i.test(key) ||
          !/^(?:[A-Z]{2,3}|[a-z\d]{2}\d{1,4}[a-z]?|\d{1,4}|\d{4}[-/]\d\d[-/]\d\d|flight|true)$/i.test(q)) return '';
    }
    if (code && decodeURIComponent(u.href).toUpperCase().includes(code.toUpperCase())) return '';
    return u.href;
  } catch { return ''; }
}
function statusRequest(address, number, req) {
  try {
    const u = new URL(req.url);
    if (!['GET', 'HEAD'].includes(req.method) || u.protocol !== 'https:' || !sameSite(u.hostname, carrier(number)) ||
        u.username || u.password || u.port || ['subFrame', 'webSocket', 'ping'].includes(req.resourceType)) return false;
    return req.resourceType !== 'mainFrame' || u.href === address;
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
    browser.statusRequest = (d) => !signal.aborted && statusRequest(address, number, d);
    let tab;
    const stop = () => tab?.close();
    try {
      await browser.clear();
      signal.throwIfAborted();
      tab = browser.open();
      signal.addEventListener('abort', stop, { once: true });
      await tab.go(address, signal);
      if (tab.status !== 200 || tab.url !== address) throw Error('The airline result page was unavailable.');
      await tab.look();
      const text = await tab.run('read');
      signal.throwIfAborted();
      if (tab.url !== address) throw Error('The status page changed.');
      return text;
    } finally {
      signal.removeEventListener('abort', stop);
      stop();
      try { await browser.clear(); } finally { browser.statusRequest = null; }
    }
  };
}
function at(row, day, zone) {
  const t = clockOf(row);
  if (t) return instant((dateOf(row) || day) + 'T' + t, zone);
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
  const match = new RegExp('\\b' + leg.number.slice(0, 2) + '[ -]?' + leg.number.slice(2) + '\\b', 'i');
  const first = lines.findIndex((s) => match.test(s));
  if (first < 0) return;
  const rows = lines.slice(Math.max(0, first - 2), first + 30);
  const key = leg.start.slice(0, 10);
  if (!rows.slice(0, 12).some((s) => dateOf(s) === key)) return;
  const details = rows.filter((s) => !/^(?:alternative|replacement|rebook|option)\b/i.test(s))
    .flatMap((s) => s.split(/\s+(?=(?:new|actual|estimated|updated|expected|revised)\s+(?:depart|arriv))/i));
  // Multi-flight boards need a dedicated result link. Do not attribute another row's delay.
  const other = details.join(' ').match(/\b(?:[A-Z]{2}|[A-Z]\d|\d[A-Z])[ -]?\d{1,4}[A-Z]?\b/g) || [];
  if (other.some((s) => carrier(s) && !match.test(s))) return;
  const clocks = (label) => details.flatMap((line, i) => {
    if (!label.test(line)) return [];
    if (clockOf(line)) return [line];
    const next = details[i + 1] || '';
    return /^(?:\d{4}-\d\d-\d\d[T ]+)?\d{1,2}:\d{2}\b/.test(next) ? [line + ' ' + next] : [];
  });
  const dep = clocks(/\b(?:(?:new|actual|estimated|updated|expected|revised)\s+depart(?:ure|s|ing)?|depart(?:ure|s|ing)?\s+(?:is )?(?:now|delayed to|updated to))\b/i);
  const arr = clocks(/\b(?:(?:new|actual|estimated|updated|expected|revised)\s+arriv(?:e|es|al|ing)|arriv(?:e|es|al|ing)\s+(?:is )?(?:now|delayed to|updated to))\b/i);
  const times = (group, day, zone) => {
    const values = [...new Set(group.map((s) => at(s, day, zone)).filter(Number.isFinite))];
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
  if (dep.some((s) => !dateOf(s)) && Math.abs(begin - leg.begin) > 12 * HOUR ||
      arr.some((s) => !dateOf(s)) && Math.abs(finish - leg.finish) > 12 * HOUR ||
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
function travelDay(leg, now) {
  return leg.kind === 'flight' && local(now, leg.zone).slice(0, 10) === leg.start.slice(0, 10);
}
module.exports = { carrier, official, statusAddress, statusRequest, publicReader, observe, provider, travelDay, offer };
