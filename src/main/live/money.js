'use strict';
// "How much is 50 euros in dollars?" The whole table of the day is fetched, so that neither the sum
// nor the currency leaves the PC. A table is kept until the next one comes out.
const { understood } = require('../later');
const { Opened } = require('../opening');
const facts = require('../facts');
const { rx } = require('../patterns');

const HOUR = 3600e3, DAY = 24 * HOUR;
/** When the European Central Bank has the next rates: on the next working day, by four in the afternoon there. */
const nextDay = (day) => day + ({ 5: 3, 6: 2 }[new Date(day).getUTCDay()] || 1) * DAY + 15 * HOUR;
const PLACES = [
  { url: 'https://api.frankfurter.dev/v1/latest?base=EUR', source: 'European Central Bank', day: (d) => Date.parse(d.date), next: (d) => nextDay(Date.parse(d.date)) },
  { url: 'https://open.er-api.com/v6/latest/EUR', source: 'ExchangeRate-API', day: (d) => d.time_last_update_unix * 1000, next: (d) => d.time_next_update_unix * 1000 }, // knows more of them
];
const BANK = new Set('EUR USD JPY CZK DKK GBP HUF PLN RON SEK CHF ISK NOK TRY AUD BRL CAD CNY HKD IDR ILS INR KRW MXN MYR NZD PHP SGD THB ZAR'.split(' ')); // those of the first place
const AGAIN_MS = HOUR; // the next rates are due and not there yet: look again after this
const HEDGE_MS = 900; // with no answer by then, the other place is asked as well
const LIMIT_MS = 2000;
const OLD_MS = 10 * DAY; // rates older than this are not today's any more

// code: [one, several, what people call it, sign, no small change]
const CURRENCIES = {
  USD: ['US dollar', 'US dollars', 'us dollars?|american dollars?|usd', '$'], EUR: ['euro', 'euros', 'euros?|eur', '€'], GBP: ['pound', 'pounds', 'british pounds?|pounds? sterling|uk pounds?|english pounds?|sterling|quid|gbp', '£'],
  CAD: ['Canadian dollar', 'Canadian dollars', 'canadian dollars?|canadian|cad', 'C$'], AUD: ['Australian dollar', 'Australian dollars', 'australian dollars?|aussie dollars?|aud', 'A$'], NZD: ['New Zealand dollar', 'New Zealand dollars', 'new zealand dollars?|kiwi dollars?|nzd', 'NZ$'],
  JPY: ['yen', 'yen', 'japanese yen|yen|jpy', '¥', true], CHF: ['Swiss franc', 'Swiss francs', 'swiss francs?|francs?|chf', 'CHF '], CNY: ['yuan', 'yuan', 'chinese yuan|yuan|renminbi|rmb|cny', 'CN¥'], INR: ['Indian rupee', 'Indian rupees', 'indian rupees?|inr', '₹'],
  MXN: ['Mexican peso', 'Mexican pesos', 'mexican pesos?|mxn', 'MX$'], BRL: ['Brazilian real', 'Brazilian reais', 'brazilian (?:reals?|reais)|reais|brl', 'R$'], KRW: ['won', 'won', '(?:south )?korean won|won|krw', '₩', true], SEK: ['Swedish krona', 'Swedish kronor', 'swedish (?:krona|kronor|crowns?)|sek', 'SEK '],
  NOK: ['Norwegian krone', 'Norwegian kroner', 'norwegian (?:kroner?|crowns?)|nok', 'NOK '], DKK: ['Danish krone', 'Danish kroner', 'danish (?:kroner?|crowns?)|dkk', 'DKK '], ISK: ['Icelandic krona', 'Icelandic kronur', 'icelandic (?:krona|kronur|kroner?|crowns?)|isk', 'ISK ', true],
  PLN: ['zloty', 'zloty', '(?:polish )?(?:zloty|zlotys|złoty)|pln', 'PLN '], CZK: ['Czech koruna', 'Czech koruna', 'czech (?:korunas?|crowns?)|korunas?|czk', 'CZK '], HUF: ['forint', 'forints', '(?:hungarian )?forints?|huf', 'HUF ', true], RON: ['Romanian leu', 'Romanian lei', '(?:romanian )?(?:leu|lei)|ron', 'RON '],
  TRY: ['Turkish lira', 'Turkish lira', '(?:turkish )?liras?', '₺'], ZAR: ['rand', 'rand', '(?:south african )?rand|zar', 'R '], SGD: ['Singapore dollar', 'Singapore dollars', 'singapore dollars?|sgd', 'S$'], HKD: ['Hong Kong dollar', 'Hong Kong dollars', 'hong kong dollars?|hkd', 'HK$'],
  THB: ['baht', 'baht', '(?:thai )?baht|thb', '฿'], PHP: ['Philippine peso', 'Philippine pesos', '(?:philippine|filipino) pesos?', '₱'], IDR: ['rupiah', 'rupiah', '(?:indonesian )?rupiah|idr', 'Rp ', true], MYR: ['ringgit', 'ringgit', '(?:malaysian )?ringgits?|myr', 'RM '],
  ILS: ['shekel', 'shekels', '(?:israeli )?shekels?|ils', '₪'], AED: ['dirham', 'dirhams', '(?:uae |emirati )?dirhams?|aed', 'AED '], TWD: ['Taiwan dollar', 'Taiwan dollars', '(?:new )?taiwan(?:ese)? dollars?|twd', 'NT$'], VND: ['dong', 'dong', '(?:vietnamese )?dong|vnd', '₫', true],
  SAR: ['Saudi riyal', 'Saudi riyals', 'saudi (?:riyals?|rials?)|sar', 'SAR '], QAR: ['Qatari riyal', 'Qatari riyals', 'qatari? (?:riyals?|rials?)|qar', 'QAR '], KWD: ['Kuwaiti dinar', 'Kuwaiti dinars', 'kuwaiti? dinars?|kwd', 'KWD '], EGP: ['Egyptian pound', 'Egyptian pounds', 'egyptian pounds?|egp', 'E£'],
  MAD: ['Moroccan dirham', 'Moroccan dirhams', 'moroccan dirhams?', 'MAD '], NGN: ['naira', 'naira', '(?:nigerian )?nairas?|ngn', '₦'], KES: ['Kenyan shilling', 'Kenyan shillings', 'kenyan shillings?|kes', 'KSh '], GHS: ['cedi', 'cedis', '(?:ghanaian )?cedis?|ghs', 'GH₵'],
  PKR: ['Pakistani rupee', 'Pakistani rupees', 'pakistani? rupees?|pkr', 'PKR '], LKR: ['Sri Lankan rupee', 'Sri Lankan rupees', 'sri lankan? rupees?|lkr', 'LKR '], BDT: ['taka', 'taka', '(?:bangladeshi )?takas?|bdt', 'BDT '], NPR: ['Nepalese rupee', 'Nepalese rupees', 'nepal(?:ese|i)? rupees?|npr', 'NPR '],
  UAH: ['hryvnia', 'hryvnias', '(?:ukrainian )?hryvnias?|uah', '₴'], RUB: ['ruble', 'rubles', '(?:russian )?(?:rubles?|roubles?)|rub', '₽'], ARS: ['Argentine peso', 'Argentine pesos', '(?:argentine|argentinian) pesos?|ars', 'AR$'], CLP: ['Chilean peso', 'Chilean pesos', 'chilean pesos?|clp', 'CL$', true],
  COP: ['Colombian peso', 'Colombian pesos', 'colombian pesos?', 'CO$', true], DOP: ['Dominican peso', 'Dominican pesos', 'dominican pesos?|dop', 'RD$'], PEN: ['Peruvian sol', 'Peruvian soles', 'peruvian sol(?:es)?|soles', 'S/'], CRC: ['colón', 'colones', '(?:costa rican )?(?:col[oó]n|colones)|crc', '₡', true], JMD: ['Jamaican dollar', 'Jamaican dollars', 'jamaican dollars?|jmd', 'J$'],
};
const HERE = { US: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'NZD', JP: 'JPY', CH: 'CHF', CN: 'CNY', IN: 'INR', MX: 'MXN', BR: 'BRL', KR: 'KRW', SE: 'SEK', NO: 'NOK', DK: 'DKK', IS: 'ISK', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', TR: 'TRY', ZA: 'ZAR', SG: 'SGD', HK: 'HKD', TH: 'THB', PH: 'PHP', ID: 'IDR', MY: 'MYR', IL: 'ILS', AE: 'AED', TW: 'TWD', VN: 'VND', SA: 'SAR', QA: 'QAR', KW: 'KWD', EG: 'EGP', MA: 'MAD', NG: 'NGN', KE: 'KES', GH: 'GHS', PK: 'PKR', LK: 'LKR', BD: 'BDT', NP: 'NPR', UA: 'UAH', RU: 'RUB', AR: 'ARS', CL: 'CLP', CO: 'COP', DO: 'DOP', PE: 'PEN', CR: 'CRC', JM: 'JMD' };
for (const c of 'AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK'.split(' ')) HERE[c] = 'EUR';
/** Several countries have these: their own where they live, and otherwise the one most people mean, if there is one. */
const SHARED = [[/^(?:\$|dollars?|bucks)$/, /dollar/, 'USD'], [/^(?:£|pounds?)$/, /pound/, 'GBP'], [/^pesos?$/, /peso/, 'MXN'], [/^rupees?$/, /rupee/, 'INR'], [/^(?:kroner?|krona|kronor|crowns?)$/, /kron|koruna/, null], [/^(?:riyals?|rials?)$/, /riyal/, null], [/^dirhams?$/, /dirham/, 'AED']];
const CALLED = Object.entries(CURRENCIES).map(([c, [, , said, sign]]) => [c, new RegExp(`^(?:${said})$`, 'i'), sign]);

const SIGNS = '[$€£¥₹₩₺₪₱฿]', NAMES = `(?:${[...Object.values(CURRENCIES).map((c) => c[2]), 'dollars?|bucks|pounds?|pesos?|rupees?|kroner?|krona|kronor|crowns?|riyals?|rials?'].join('|')})`;
const WORD = '(?:an?|half|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)';
const NUMBER = `(?:(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?(?: and a (?:half|quarter))?(?: ?(?:k|thousand|million|billion|hundred))?|${WORD}(?:[ -](?:${WORD}|and|point|billion))*)`;
const SUM = `(?:(${SIGNS}) ?(${NUMBER})(?: ?(${NAMES}))?|(${NUMBER}) ?(${NAMES}|${SIGNS}))`;
const WHAT = "(?:(?:and|what(?:'s| is| are| was| would| does| do)?|how much(?:'s| is| are| would| do| does| will)?|tell me(?: how much(?: is| are)?)?|do you know (?:what|how much)(?: is| are)?) )?", DO = '(?:(?:convert|change|turn|exchange) )?';
const WORTH = '(?: (?:be|is|are|worth|cost|costs|equal|equals|make|makes|come|comes|to|get me|that))*', NOW = '(?: (?:right now|now|today|currently|at the moment|these days|please))*';
const OURS = '(?:my|our|local) (?:own )?(?:currency|money)';
const all = (s) => new Opened(`^${s}${NOW}$`, 'i');
const SUM_IN = all(`(?:${WHAT}|${DO})${SUM}${WORTH} (?:to|in|into|as)(?: (?:an? )?(${NAMES}|${OURS}))`);
const SUM_ONLY = all(`(?:how much|what)(?:'s| is| are) ${SUM}(?: worth)?(?: (?:here|at home))?`);
const HOW_MANY = all(`how many (${NAMES}) (?:is|are|in|for|does|do|would|will|(?:do|can|would|will|could) (?:i|you|we) get (?:for|from|with))(?: there)?(?: in)? ${SUM}(?: (?:be|make|cost|get me|come to|buy))?`);
const RATE = [
  all(`${WHAT}(?:the |an? |one )?(${NAMES})(?: (?:worth|trading|doing|at))*(?: (?:to|in|into|against|versus|vs\\.?)(?: the| an?)? (${NAMES}|${OURS}))(?: (?:exchange |conversion )?rate)?`),
  all(`${WHAT}(?:the )?(?:current |today's |latest )?(${NAMES})(?: |-| to )(${NAMES}) (?:exchange |conversion )?rate`),
  all(`(?:what(?:'s| is)|check|tell me|give me|how(?:'s| is)) (?:the )?(?:current |today's |latest )?(?:exchange rate|conversion rate|rate) (?:for|of|between|from)(?: the| an?)? (${NAMES})(?: (?:to|and|in|against|into|versus)(?: the| an?)? (${NAMES}|${OURS}))?`),
  all(`how(?:'s| is) the (${NAMES})(?: doing)? (?:against|versus|compared to|to) the (${NAMES})`),
  all(`(?:what(?:'s| is)|how much(?:'s| is)) the (${NAMES}) (?:worth|at|exchange rate)`),
];

/** @param country where they live, as two letters @returns the three letters of a currency, or null */
function code(said, country) {
  const s = String(said || '').toLowerCase(), own = HERE[country];
  if (rx`^${OURS}$`.test(s)) return own || null;
  const shared = SHARED.find(([re]) => re.test(s));
  if (shared) return own && shared[1].test(CURRENCIES[own][0].toLowerCase()) ? own : shared[2];
  return CALLED.find(([, re, sign]) => sign === said || re.test(s))?.[0] || null;
}
const BIG = { k: 1e3, hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9 };
/** "1,200", "two hundred and fifty", "3 and a half thousand", "half a million" */
function amount(said) {
  const m = /^(.*?)[ -]?(k|hundred|thousand|million|billion)$/i.exec(said);
  if (m) return (m[1] ? amount(m[1]) : 1) * BIG[m[2].toLowerCase()];
  return facts.amount(said) ?? NaN;
}

/** "How much is 50 euros in dollars?" to { n, from, to, rate } or null. "That" and "the table" are on the screen, and pounds may be a weight. */
const moneyQuestion = (text, country = 'US') => (asked[country] ||= understood((t) => question(t, country)))(text);
const asked = {};
function question(text, country) {
  const t = text.trim().replace(/[‘’]/g, "'").replace(/[?.!\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|so|and)[ ,]+)*(?:bob[ ,.!]+)?(?:(?:can|could|would) you )?(?:please )?/i, '').replace(/[ ,]+(?:please|for me)$/i, '');
  if (t.length > 90) return null;
  let n = 1, from, to, rate = false, m = SUM_IN.exec(t);
  const own = HERE[country] || null;
  if (m) [n, from, to] = [amount(m[2] || m[4]), m[3] || m[1] || m[5], m[6]];
  else if ((m = HOW_MANY.exec(t))) [n, from, to] = [amount(m[3] || m[5]), m[4] || m[2] || m[6], m[1]];
  else if ((m = SUM_ONLY.exec(t)) && !/^pounds?$/i.test(m[5]) && !/^what's an? |^what is an? /i.test(t)) [n, from, to] = [amount(m[2] || m[4]), m[3] || m[1] || m[5], own];
  else if ((m = RATE.map((re) => re.exec(t)).find(Boolean))) [from, to, rate] = [m[1], m[2] || own, true];
  else return null;
  [from, to] = [code(from, country), to === own ? own : code(to, country)];
  return from && to && from !== to && Number.isFinite(n) && n > 0 ? { n, from, to, rate } : null;
}

const NAMED = new RegExp(`(?:^|[^\\w$€£])(?:(${SIGNS})|\\d*\\b(${NAMES})\\b)`, 'i'), ABOUT = /\b(?:how (?:much|many)|convert|change|exchange|what(?:'s| is)?|rate|worth)\b|\d.*\b(?:in|to)\b/i;
/** The currency in a sentence that is still being said, when it is going to be a question about money. */
function heard(text, country) {
  // Splitting a bill uses arithmetic, even when the amount names a currency.
  if (/\bsplit\b.*\b(?:ways|parts|between|among)\b/i.test(text)) return null;
  const m = ABOUT.test(text) && NAMED.exec(text);
  return m ? code(m[1] || m[2], country) || 'EUR' : null;
}

const round = (n, c) => (CURRENCIES[c][4] && n >= 10 ? Math.round(n) : n >= 1 ? Math.round(n * 100) / 100 : Number(n.toPrecision(3)));
const digits = (n, c, spoken, rate) => {
  const r = rate ? Number(n.toPrecision(4)) : round(n, c), big = spoken && r >= 1000 ? Math.round(r) : r;
  return big.toLocaleString('en-US', big % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: big < 1 ? 6 : rate ? 4 : 2 } : {});
};
const said = (n, c, spoken, rate) => `${digits(n, c, spoken, rate)} ${CURRENCIES[c][round(n, c) === 1 ? 0 : 1]}`;
const sign = (n, c, rate) => `${CURRENCIES[c][3]}${digits(n, c, false, rate)}`;
const named = (day, options) => new Date(day).toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
/** ", by Friday's rate", when the rates are not those of today or yesterday. */
function aged(day, now) {
  const days = Math.floor(now / DAY) - Math.floor(day / DAY);
  return days < 2 ? '' : days < 7 ? `, by ${named(day, { weekday: 'long' })}’s rate` : `, by the rate of ${named(day, { month: 'long', day: 'numeric' })}`;
}

class Money {
  /** @param country() the two letters of where they live, for "dollars" */
  constructor({ fetch, country = () => 'US', now = Date.now, limit = LIMIT_MS, hedge = HEDGE_MS }) {
    Object.assign(this, { fetch, country, now, limit, hedge });
    this.tables = [];
  }

  async load({ url, source, day, next }) {
    const r = await this.fetch(url, { signal: AbortSignal.timeout(this.limit), credentials: 'omit' });
    if (!r.ok) throw new Error(`the rates answered ${r.status}`);
    const d = await r.json();
    if (!d?.rates || typeof d.rates !== 'object' || !(this.now() - day(d) < OLD_MS)) throw new Error('the rates are not there');
    return { rates: { ...d.rates, EUR: 1 }, source, day: day(d), next: next(d) };
  }

  /** The table of one place. With the place out of reach the last one does, while it is young enough. */
  table(i) {
    const old = this.tables[i];
    if (old && this.now() < old.until) return old.promise;
    const entry = (this.tables[i] = { until: Infinity });
    const keep = (value, until) => (Object.assign(entry, { value, until }), value);
    entry.promise = this.load(PLACES[i]).then((value) => keep(value, Math.max(value.next || 0, this.now() + AGAIN_MS)), (e) => {
      if (old?.value && this.now() - old.value.day < OLD_MS) return keep(old.value, this.now() + AGAIN_MS / 6);
      this.tables[i] = null;
      throw e;
    });
    entry.promise.catch(() => {});
    return entry.promise;
  }

  /** The first table that has both of them. The other place is asked when the first is slow or broken. */
  rates(from, to) {
    const both = (t) => (Number(t.rates[from]) > 0 && Number(t.rates[to]) > 0 ? t : Promise.reject(new Error('they do not know that currency')));
    const bank = BANK.has(from) && BANK.has(to), first = this.table(bank ? 0 : 1).then(both);
    if (!bank) return first;
    let timer;
    const other = new Promise((go) => {
      timer = setTimeout(go, this.hedge);
      first.then(() => clearTimeout(timer), () => (clearTimeout(timer), go()));
    }).then(() => this.table(1)).then(both);
    return Promise.any([first, other]);
  }

  /** For session.use(). Without `spoken` in it the sentence is still being said, and the rates can be on their way. */
  match(text, about = {}) {
    if (about.wasAsked) return null;
    const country = this.country(), q = moneyQuestion(text, country);
    if (!('spoken' in about) && !about.practice) {
      if (q) this.rates(q.from, q.to).catch(() => {});
      else {
        const c = heard(text, country);
        if (c) this.table(BANK.has(c) ? 0 : 1).catch(() => {});
      }
    }
    return q && { care: 'soon', run: () => this.answer(q) };
  }

  async answer({ n, from, to, rate }) {
    const t = await this.rates(from, to).catch((e) => (console.error('Exchange rates:', e.errors?.[0]?.message || e.message), null));
    if (!t) return null;
    const out = (n / t.rates[from]) * t.rates[to];
    return { answer: `${said(n, from)} ${round(n, from) === 1 ? 'is' : 'are'} about ${said(out, to, true, rate)}${aged(t.day, this.now())}.`, card: { type: 'money', from: sign(n, from), fromName: CURRENCIES[from][1], to: sign(out, to, rate), toName: CURRENCIES[to][1], source: `${t.source}, ${named(t.day, { month: 'short', day: 'numeric' })}` } };
  }
}

module.exports = { HERE, Money, moneyQuestion, heard, PLACES };
