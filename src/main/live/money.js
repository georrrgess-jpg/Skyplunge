'use strict';
// "How much is 50 euros in dollars?" The whole table of the day is fetched, so that neither the sum
// nor the currency leaves the PC.

const PLACES = [
  { url: 'https://api.frankfurter.dev/v1/latest?base=EUR', source: 'European Central Bank', day: (d) => Date.parse(d.date) },
  { url: 'https://open.er-api.com/v6/latest/EUR', source: 'ExchangeRate-API', day: (d) => d.time_last_update_unix * 1000 }, // knows more of them
];
const FRESH_MS = 3 * 3600e3; // they are set once a day
const LIMIT_MS = 2000;
const OLD_MS = 10 * 24 * 3600e3; // rates older than this are not today's any more

// code: [one, several, what people call it, sign, no small change]
const CURRENCIES = {
  USD: ['US dollar', 'US dollars', 'us dollars?|american dollars?|usd', '$'], EUR: ['euro', 'euros', 'euros?|eur', '€'], GBP: ['pound', 'pounds', 'british pounds?|pounds? sterling|uk pounds?|sterling|quid|gbp', '£'],
  CAD: ['Canadian dollar', 'Canadian dollars', 'canadian dollars?|canadian|cad', 'C$'], AUD: ['Australian dollar', 'Australian dollars', 'australian dollars?|aussie dollars?|aud', 'A$'], NZD: ['New Zealand dollar', 'New Zealand dollars', 'new zealand dollars?|kiwi dollars?|nzd', 'NZ$'],
  JPY: ['yen', 'yen', 'japanese yen|yen|jpy', '¥', true], CHF: ['Swiss franc', 'Swiss francs', 'swiss francs?|francs?|chf', 'CHF '], CNY: ['yuan', 'yuan', 'chinese yuan|yuan|renminbi|rmb|cny', 'CN¥'], INR: ['rupee', 'rupees', 'indian rupees?|rupees?|inr', '₹'],
  MXN: ['Mexican peso', 'Mexican pesos', 'mexican pesos?|mxn', 'MX$'], BRL: ['Brazilian real', 'Brazilian reais', 'brazilian (?:reals?|reais)|reais|brl', 'R$'], KRW: ['won', 'won', '(?:south )?korean won|won|krw', '₩', true], SEK: ['Swedish krona', 'Swedish kronor', 'swedish (?:krona|kronor|crowns?)|sek', 'SEK '],
  NOK: ['Norwegian krone', 'Norwegian kroner', 'norwegian (?:kroner?|crowns?)|nok', 'NOK '], DKK: ['Danish krone', 'Danish kroner', 'danish (?:kroner?|crowns?)|dkk', 'DKK '], PLN: ['zloty', 'zloty', '(?:polish )?(?:zloty|zlotys|złoty)|pln', 'PLN '], CZK: ['Czech koruna', 'Czech koruna', 'czech (?:korunas?|crowns?)|korunas?|czk', 'CZK '],
  HUF: ['forint', 'forints', '(?:hungarian )?forints?|huf', 'HUF ', true], TRY: ['Turkish lira', 'Turkish lira', '(?:turkish )?liras?', '₺'], ZAR: ['rand', 'rand', '(?:south african )?rand|zar', 'R '], SGD: ['Singapore dollar', 'Singapore dollars', 'singapore dollars?|sgd', 'S$'], HKD: ['Hong Kong dollar', 'Hong Kong dollars', 'hong kong dollars?|hkd', 'HK$'],
  THB: ['baht', 'baht', '(?:thai )?baht|thb', '฿'], PHP: ['Philippine peso', 'Philippine pesos', '(?:philippine|filipino) pesos?', '₱'], IDR: ['rupiah', 'rupiah', '(?:indonesian )?rupiah|idr', 'Rp ', true], ILS: ['shekel', 'shekels', '(?:israeli )?shekels?|ils', '₪'], AED: ['dirham', 'dirhams', '(?:uae |emirati )?dirhams?|aed', 'AED '],
};
const DOLLARS = { US: 'USD', CA: 'CAD', AU: 'AUD', NZ: 'NZD', SG: 'SGD', HK: 'HKD' }; // whose "dollars" are their own

const NAMES = `(?:${[...Object.values(CURRENCIES).map((c) => c[2]), 'dollars?|bucks|pounds?'].join('|')})`;
const NUMBER = '(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?(?: ?(?:k|thousand|million|billion|hundred))?|an?|one';
const SUM = `(?:([$€£¥₹]) ?(${NUMBER})(?: ?(${NAMES}))?|(${NUMBER}) ?(${NAMES}|[€$£]))`;
const ASK = "(?:(?:what(?:'s| is| are| would)|how much(?:'s| is| are| would| do| does)|convert|exchange|do you know (?:what|how much)) )?";
const SUM_IN = new RegExp(`^${ASK}${SUM}(?: (?:be|is|are|worth|be worth|cost|equal|come to|make))*(?: (?:to|in|into|as)(?: (?:an? )?(${NAMES}))(?: (?:right )?now| today)?)$`, 'i');
const HOW_MANY = new RegExp(`^how many (${NAMES}) (?:is|are|in|for|do i get for|can i get for|would i get for)(?: there)?(?: in)? ${SUM}(?: (?:right )?now| today)?$`, 'i');
const RATE = new RegExp(`^(?:what(?:'s| is)|check|tell me) (?:the )?(?:current |today's )?(?:exchange rate|conversion rate|rate) (?:for|of|between|from)(?: the)? (${NAMES}) (?:to|and|in|against|into)(?: the)? (${NAMES})(?: (?:right )?now| today)?$`, 'i');

const code = (said, country) => {
  const s = String(said || '').toLowerCase();
  if (['$', 'dollar', 'dollars', 'bucks'].includes(s)) return DOLLARS[country] || 'USD';
  if (/^pounds?$/.test(s) || s === '£') return 'GBP';
  return Object.keys(CURRENCIES).find((k) => CURRENCIES[k][3] === said || new RegExp(`^(?:${CURRENCIES[k][2]})$`, 'i').test(s)) || null;
};
const amount = (s) => {
  if (/^(?:an?|one)$/i.test(s)) return 1;
  const m = /^([\d,.]+) ?(\w+)?$/.exec(s);
  return Number(m[1].replace(/,/g, '')) * ({ k: 1e3, thousand: 1e3, million: 1e6, billion: 1e9, hundred: 100 }[(m[2] || '').toLowerCase()] || 1);
};

/** "How much is 50 euros in dollars?" to { n, from, to } or null. Both must be named: "that" and "the table" are on the screen. */
function moneyQuestion(text, country = 'US') {
  const t = text.trim().replace(/[‘’]/g, "'").replace(/[?.!\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|so|and)[ ,]+)*(?:bob[ ,.!]+)?(?:(?:can|could|would) you )?(?:please )?/i, '').replace(/[ ,]+(?:please|for me)$/i, '');
  if (t.length > 90) return null;
  let n = 1, from, to, m = SUM_IN.exec(t);
  if (m) [n, from, to] = [amount(m[2] || m[4]), m[3] || m[1] || m[5], m[6]];
  else if ((m = HOW_MANY.exec(t))) [n, from, to] = [amount(m[3] || m[5]), m[4] || m[2] || m[6], m[1]];
  else if ((m = RATE.exec(t))) [from, to] = [m[1], m[2]];
  else return null;
  [from, to] = [code(from, country), code(to, country)];
  return from && to && from !== to && Number.isFinite(n) && n > 0 ? { n, from, to } : null;
}

const round = (n, c) => (CURRENCIES[c][4] && n >= 10 ? Math.round(n) : n >= 1 ? Math.round(n * 100) / 100 : Number(n.toPrecision(3)));
const digits = (n, c, spoken) => {
  const r = round(n, c), big = spoken && r >= 1000 ? Math.round(r) : r;
  return big.toLocaleString('en-US', big % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: big < 1 ? 6 : 2 } : {});
};
const said = (n, c, spoken) => `${digits(n, c, spoken)} ${CURRENCIES[c][round(n, c) === 1 ? 0 : 1]}`;
const sign = (n, c) => `${CURRENCIES[c][3]}${digits(n, c)}`;

class Money {
  /** @param country() the two letters of where they live, for "dollars" */
  constructor({ fetch, country = () => 'US', now = Date.now, limit = LIMIT_MS }) {
    Object.assign(this, { fetch, country, now, limit });
    this.tables = [];
  }

  table(i) {
    const old = this.tables[i];
    if (old && this.now() - old.at < FRESH_MS) return old.promise;
    const { url, source, day } = PLACES[i];
    const promise = this.fetch(url, { signal: AbortSignal.timeout(this.limit), credentials: 'omit' }).then(async (r) => {
      if (!r.ok) throw new Error(`the rates answered ${r.status}`);
      const d = await r.json();
      if (!d?.rates || typeof d.rates !== 'object' || !(this.now() - day(d) < OLD_MS)) throw new Error('the rates are not there');
      return { rates: { ...d.rates, EUR: 1 }, source, day: day(d) };
    });
    const entry = (this.tables[i] = { at: this.now(), promise });
    promise.catch(() => this.tables[i] === entry && (this.tables[i] = null));
    return promise;
  }

  /** For session.use() */
  match(text, about = {}) {
    const q = !about.wasAsked && moneyQuestion(text, this.country());
    if (!q) return null;
    if (!('spoken' in about)) this.table(0).catch(() => {}); // it is here by the time the question is over
    return { care: 'soon', run: () => this.answer(q) };
  }

  async answer({ n, from, to }) {
    for (let i = 0; i < PLACES.length; i++) {
      const t = await this.table(i).catch((e) => (console.error('Exchange rates:', e.message), null));
      const a = Number(t?.rates[from]), b = Number(t?.rates[to]);
      if (!(a > 0 && b > 0)) continue;
      const out = (n / a) * b;
      return { answer: `${said(n, from)} ${round(n, from) === 1 ? 'is' : 'are'} about ${said(out, to, true)}.`, card: { type: 'money', from: sign(n, from), fromName: CURRENCIES[from][1], to: sign(out, to), toName: CURRENCIES[to][1], source: `${t.source}, ${new Date(t.day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}` } };
    }
    return null;
  }
}

module.exports = { Money, moneyQuestion, PLACES };
