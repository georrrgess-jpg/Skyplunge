'use strict';
// "How much is 100 dollars in euros?", answered by the converter's own rates of the day instead of a search:
// at once, the same every time, and with the day the rate is from.
const { signed, unitsNamed } = require('./units');
const { number } = require('../language');

const SIGN = { $: 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY' }, TIMES = { k: 1e3, thousand: 1e3, million: 1e6, billion: 1e9 };
const SUM = '([$€£¥])? ?(\\d[\\d,]*(?:\\.\\d+)?|(?:an? |one |two |three |four |five |six |seven |eight |nine |ten |eleven |twelve |fifteen |twenty |thirty |forty |fifty |sixty |seventy |eighty |ninety |hundred |and )+)? ?(k|thousand|million|billion)? ?([a-z][a-zł ]{1,24}?)?';
const TO = '([a-z][a-zł ]{1,24}?)', END = '(?: (?:right now|today|now|worth|at the moment|currently|please))*';
const FORMS = [
  new RegExp(`^(?:how much (?:is|are|would|does)|what(?:'s| is| are)|convert|change|turn|exchange) ${SUM}(?: be)?(?: worth)? (?:in|into|to) ${TO}${END}$`, 'i'),
  new RegExp(`^${SUM} (?:in|into|to) ${TO}${END}$`, 'i'),
];
const HOW_MANY = new RegExp(`^how (?:many|much) ${TO} (?:is|are|do i get for|can i get for|would i get for|for|in) ${SUM}${END}$`, 'i');
const RATE = new RegExp(`^(?:what(?:'s| is) (?:the )?)?(?:current |today's )?(?:exchange )?rate (?:of |for |from |between )?(?:the )?${TO} (?:to|and|in|into) (?:the )?${TO}${END}$|^what(?:'s| is) (?:the )?${TO} (?:to|against|in) (?:the )?${TO} (?:exchange )?rate${END}$`, 'i');

const amount = (figure, times) => {
  const said = String(figure || '').trim(), n = !said || /^an?$/i.test(said) ? 1 : /^\d/.test(said) ? Number(said.replace(/,/g, '')) : number(said.replace(/^a (?=hundred|thousand|million)/i, 'one ').replace(/ and /g, ' '));
  return n > 0 ? n * (TIMES[String(times || '').toLowerCase()] || 1) : 0;
};

/** @returns { n, from: 'USD', to: 'EUR' } or null when it is not about two moneys */
function read(text) {
  const t = text.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.?!\s]+$/, '').replace(/^(?:(?:hey|ok(?:ay)?|please|bob|so|and|can you|could you|tell me|do you know)[,! ]+)+/i, '');
  if (t.length > 90) return null;
  const rate = RATE.exec(t);
  if (rate) return money(1, rate[1] || rate[3], rate[2] || rate[4]);
  const back = HOW_MANY.exec(t);
  for (const m of [...FORMS.map((re) => re.exec(t)), back && [t, ...back.slice(2), back[1]]]) {
    // Without a figure it has to have a sign or an "a": "euros in dollars" may be anything.
    const got = m && (m[1] || m[2] || m[3]) && money(amount(m[2], m[3]), m[1] ? SIGN[m[1]] : m[4], m[5]);
    if (got) return got;
  }
  return null;
}
/** "Pounds" are a weight too, so both have to be able to be money. */
function money(n, ...names) {
  const [from, to] = names.map((x) => unitsNamed(x || '').find((u) => u.group === 'money')?.sign);
  return n > 0 && from && to && from !== to ? { n, from, to } : null;
}

const NO_CENTS = /^(?:JPY|KRW)$/;
/** "85.47 euros", "1 US dollar" */
function said(n, sign, exact) {
  const digits = exact ? (Number.isInteger(n) ? 0 : 2) : NO_CENTS.test(sign) && n >= 10 ? 0 : n < 1 ? 4 : 2, name = signed(sign).name.replace(/^E/, 'e');
  const cents = !exact && digits === 2 ? { minimumFractionDigits: 2 } : {};
  return `${n.toLocaleString('en-US', { maximumFractionDigits: digits, ...cents })} ${n === 1 ? name.replace(/s$/, '') : name}`;
}

/** @param rates see ./units  @param wait so long the rates of today may take, before the others are asked */
function moneySkill({ rates, wait = 3000 }) {
  return {
    order: 8.7,
    brief: true,
    match(text, { running, wasAsked } = {}) {
      const w = wasAsked ? null : read(text);
      if (!w || (running && /^(?:convert|change|turn|exchange)\b/i.test(text.trim()))) return null; // may be about the figures of the job
      rates.fresh();
      return { care: 'now', reads: true, run: async () => {
        const got = await Promise.race([rates.fresh(), new Promise((r) => setTimeout(r, wait).unref?.())]) || rates.got, r = got?.rates;
        if (!r?.[w.from] || !r[w.to]) return null; // no internet yet, or a money the bank has no rate for
        const line = `${said(w.n, w.from, true)} is about ${said((w.n / r[w.from]) * r[w.to], w.to)}`;
        const day = new Date(`${got.day}T12:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
        return { answer: `${line}, at the European Central Bank’s rate of ${day}.`, voice: `${line}.` };
      } };
    },
  };
}

module.exports = { moneySkill, read };
