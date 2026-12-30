'use strict';
// Reads date, total, number and sender off an invoice or a receipt, in several languages and layouts, without the
// model. What can be read in two ways is left out: then somebody has to look who can think.
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
// Their names and short forms in the languages that such papers come in: one line for each month.
const NAMES = new Map(`jan january januar janvier enero ene gennaio gen januari styczeń
feb february februar février fév fevrier febrero febbraio februari
mar march märz mär maerz mars marzo maart mrt
apr april avril avr abril abr aprile
may mai mayo maggio mag mei
jun june juni juin junio giugno giu
jul july juli juillet juil julio luglio lug
aug august août aout agosto ago augustus
sep sept september septembre septiembre setiembre settembre set
oct october oktober okt octobre octubre ottobre ott
nov november novembre noviembre
dec december dezember dez décembre déc decembre diciembre dic dicembre`.split('\n').flatMap((l, i) => l.split(' ').map((w) => [w, i + 1])));
const month = (word) => NAMES.get(word.toLowerCase()) || 0;
const NAMED = '(\\p{L}{3,10})\\.?';

const two = (n) => String(n).padStart(2, '0');
/** A day as 2026-12-05, or '' when there is no such day. */
function day(y, m, d) {
  const year = Number(y) < 100 ? 2000 + Number(y) : Number(y), at = new Date(year, Number(m) - 1, Number(d));
  return m > 0 && at.getMonth() === Number(m) - 1 && year > 1970 && year < 2100 ? `${year}-${two(m)}-${two(d)}` : '';
}

const DATE = new RegExp(`(?<!\\d)(\\d{4})[-/.](\\d\\d?)[-/.](\\d\\d?)(?!\\d)|(?<![\\p{L}\\p{N}])${NAMED} (\\d\\d?)(?:st|nd|rd|th)?,? (\\d{4})(?!\\d)|(?<!\\d)(\\d\\d?)(?:st|nd|rd|th|er|º)?\\.?[ -](?:de |of )?${NAMED},?[ -](?:de |del )?(\\d{4}|\\d\\d)(?!\\d)|(?<![\\d.,/-])(\\d\\d?)([./-])(\\d\\d?)\\11(\\d{4}|\\d\\d)(?![\\d]|[./-]\\d)`, 'giu');
/** All days in a text: [{ day, at, end }]. @param order 'day' or 'month', where it is known which comes first in 03/04/2026 */
function datesIn(text, order = '') {
  const out = [];
  for (const m of text.matchAll(DATE)) {
    let d = '';
    if (m[1]) d = day(m[1], m[2], m[3]);
    else if (m[4]) d = day(m[6], month(m[4]), m[5]);
    else if (m[8]) d = m[9].length === 4 || /^2\d$|^3[0-5]$/.test(m[9]) ? day(m[9], month(m[8]), m[7]) : '';
    else if (m[13].length === 4 || /^2\d$|^3[0-5]$/.test(m[13])) {
      const [a, b] = [Number(m[10]), Number(m[12])], first = m[11] === '.' || a > 12 || a === b ? 'day' : b > 12 ? 'month' : order;
      d = first === 'day' ? day(m[13], b, a) : first === 'month' ? day(m[13], a, b) : '';
    }
    out.push({ day: d, at: m.index, end: m.index + m[0].length });
  }
  return out;
}
/** A date that can only be read in one way. "03/04/2026" can be read in two, so it is left to the model. */
const dateIn = (text, order = '') => datesIn(String(text), order).find((x) => x.day)?.day || '';

// Which first three digits the postal codes of each state have. A country code before a number of five digits, such as DE 10115, is no address in Delaware.
const STATES = `AL350-369 AK995-999 AZ850-865 AR716-729 CA900-961 CO800-816 CT060-069 DE197-199 DC200-205 FL320-349 GA300-319 GA398-399 HI967-968 ID832-838 IL600-629 IN460-479 IA500-528 KS660-679 KY400-427 LA700-714
ME039-049 MD206-219 MA010-027 MI480-499 MN550-567 MS386-397 MO630-658 MT590-599 NE680-693 NV889-898 NH030-038 NJ070-089 NM870-884 NY100-149 NC270-289 ND580-588 OH430-459 OK730-749 OR970-979 PA150-196 RI028-029 SC290-299
SD570-577 TN370-385 TX750-799 UT840-847 VT050-059 VA201-201 VA220-246 WA980-994 WV247-268 WI530-549 WY820-831`.split(/\s+/).map((s) => [s.slice(0, 2), Number(s.slice(2, 5)), Number(s.slice(6))]);
const american = (text) => [...text.matchAll(/(?<=[\p{L}.],? )([A-Z]{2}),? (\d{3})\d\d(?:-\d{4})?(?![\d.,]?\d)/gu)].some(([, state, zip]) => STATES.some(([s, from, to]) => s === state && zip >= from && zip <= to));

/** Whether day or month comes first here, by another date in it, or by the country. */
function orderOf(text) {
  const pairs = [...text.matchAll(/(?<![\d./-])(\d\d?)[/-](\d\d?)[/-](?:\d{4}|\d\d)(?!\d)/g)], day1 = pairs.some((m) => m[1] > 12), month1 = pairs.some((m) => m[2] > 12);
  if (day1 !== month1) return day1 ? 'day' : 'month';
  if (day1) return '';
  const us = /\bsales tax\b/i.test(text) || american(text);
  const old = /[€£]|\b(?:EUR|GBP|CHF|VAT|IVA|TVA|BTW|MwSt|ABN|NIF|GSTIN|AUD|INR)\b/.test(text);
  return us === old ? '' : us ? 'month' : 'day';
}

const NO_DATE = '(?:due|delivery|expiry|payment due|order|ship(?:ping|ped)?|travel|service|birth|check-?in|check-?out|start|end|renewal|return|next|of service|of birth)';
const LABELS = [
  /\b(?:invoice date|date of invoice|date of issue|issue date|date issued|issued(?: on)?|bill(?:ing)? date|statement date|receipt date|date paid|paid on|purchased on|purchase date|date of purchase|transaction date|rechnungsdatum|belegdatum|ausstellungsdatum|date de (?:la )?factur(?:e|ation)|date d[’' ][ée]mission|fecha de (?:emisi[óo]n|factura|expedici[óo]n)|data (?:fattura|di emissione|emissione|documento)|factuurdatum)\b/giu,
  new RegExp(`(?<!${NO_DATE}[ -])(?<![\\p{L}])(?:dated?|datum|fecha|data)(?! of (?:service|birth))(?![\\p{L}])`, 'giu'),
  /\border(?:ed)? (?:date|on)\b/gi,
];
const WAITS = /\b(?:due|until|till|by|before|period|valid|pay(?:able|ment)?|travel|service|next|delivery|deliver(?:ed)?|expires?|from|to|stay|check-?(?:in|out)|arrival|departure|return|bis|an-?reise|ab-?reise|zahlbar|f[äa]llig|vom|zeitraum|leistungs\w*|[ée]ch[ée]ance|vencimiento|scadenza|verval\w*|jusqu)\b/iu;

function dateOf(text, order, paper) {
  const lines = text.split('\n');
  for (const re of LABELS) {
    for (const m of text.matchAll(re)) {
      const [here = '', next = ''] = text.slice(m.index + m[0].length).split('\n'), same = datesIn(here.slice(0, 60), order)[0];
      if (same && /^[\s:|.-]*(?:\p{L}+,? )?$/u.test(here.slice(0, same.at))) {
        if (same.day) return same.day;
        return ''; // it stands there, and can be read in two ways
      }
      if (/\d/.test(here)) continue;
      // The headings of a table: the days below stand in the order of the headings that are about days.
      const row = text.slice(text.lastIndexOf('\n', m.index) + 1).split('\n')[0], before = row.slice(0, m.index - text.lastIndexOf('\n', m.index) - 1), nth = (before.match(/\b(?:date|due|datum|fecha|data|period)\b/gi) || []).length, below = datesIn(next, order);
      if (below[nth]?.day) return below[nth].day;
    }
  }
  if (!paper) return '';
  const free = lines.flatMap((l, i) => datesIn(l, order).filter((x) => x.day && !WAITS.test(l.slice(0, x.at))).map((x) => ({ ...x, i })));
  const days = new Set(free.map((x) => x.day));
  return days.size === 1 || (free[0] && free[0].i < 6) ? free[0]?.day || '' : '';
}

// --- money ---------------------------------------------------------------------------------------
const SUM = "(?:\\d{1,2}(?:,\\d{2})+,\\d{3}(?:\\.\\d{1,2})?|\\d{1,3}(?:([ .,'’\\u00a0\\u202f])\\d{3}(?:\\1\\d{3})*)?(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)(?![\\d%]| ?%)";
const COIN = '(?:[$€£¥₹₺₩₽]|[A-Z]{2,3}\\$|\\b(?:USD|EUR|GBP|CHF|JPY|INR|AUD|CAD|NZD|SEK|NOK|DKK|PLN|CZK|HUF|ZAR|SGD|HKD|Fr|Rs|kr|zł)\\b\\.?)';

/** "$1,299.50" and "1.299,50 EUR" as 1299.50, or ''. */
function money(text) {
  const m = new RegExp(`(?<![\\d.,])${SUM}`).exec(String(text));
  if (!m) return '';
  let n = m[0].replace(/['’ \u00a0\u202f]/g, '');
  const cents = /[.,](\d{1,2})$/.exec(n);
  n = cents ? `${n.slice(0, -cents[0].length).replace(/[.,]/g, '')}.${cents[1].padEnd(2, '0')}` : `${n.replace(/[.,]/g, '')}.00`;
  return /^\d{1,12}\.\d\d$/.test(n) ? n : '';
}

const PAY = /(?<![\p{L}-])(?:grand total|(?:grand |sub ?)?total (?:amount )?due|amount due|total amount(?: due)?|amount payable|amount paid|total (?:to pay|payable|charged|paid|fare|cost|price|ttc|fattura|documento|da pagare|a pagar|factura|to be paid)|(?:invoice|order|bill|receipt) total|rechnungsbetrag|gesamtbetrag|gesamtsumme|endbetrag|endsumme|zahlbetrag|zu zahlen(?:der betrag)?|net [àa] payer|montant (?:total|d[ûu])|importe total|totale (?:fattura|documento|da pagare)|(?:totaal )?te betalen|totaalbedrag|do zap[łl]aty)(?![\p{L}])/giu;
const REST = /(?<![\p{L}-])(?:balance due|remaining balance|outstanding(?: balance| amount)?|restbetrag|reste [àa] payer)(?![\p{L}])/giu;
const PLAIN = /(?<![\p{L}-])(?<!sub[ -]?)(?<!net )(?:total|summe|totaal|totale|gesamt|合計)(?! (?:tax|vat|gst|discount|savings?|saved|items?|qty|quantity|hours?|before|excl|ex\b|net\b|netto|ht\b|h\.t|weight|number|pages|points|miles|km|due))(?![\p{L}])/giu;

const ELSE = /(?:^|[^\p{L}])(?:page|p\.|pages|seite|see|siehe|item|no|nr|number|for|over|of|ref|note|sheet)[\s.:#]*$/iu; // "Total: see page 2" is no sum
/** The sums behind such a label: on its line, or at the beginning of the next. */
function sumsBehind(text, label) {
  const out = [];
  for (const m of text.matchAll(label)) {
    let [here = '', next = ''] = text.slice(m.index + m[0].length).split('\n');
    if (/^\s*(?:ht|netto?|net of|excl|before)\b/i.test(here)) continue;
    for (const d of datesIn(here, 'day').reverse()) here = `${here.slice(0, d.at)} ${here.slice(d.end)}`;
    const read = (line) => [...line.matchAll(new RegExp(`(${COIN}\\s?)?(?<![\\d.,])(${SUM})(\\s?${COIN})?`, 'gu'))].map((x) => ({ at: x.index, value: money(x[2]), sure: !!x[1] || !!x[4] || /[.,]\d\d$/.test(x[2]), less: /[-\u2212]\s?$/.test(line.slice(0, x.index)), told: ELSE.test(line.slice(0, x.index)) || /^\s?(?:items?|pages?|pcs|pieces?|units?|hours?|st[üu]ck)\b/i.test(line.slice(x.index + x[0].length)) })).filter((x) => x.value && (x.sure || !x.told));
    const cut = (line, list) => list.filter((x, i) => !i || !/\b(?:incl|inkl|of which|davon|dont|vat|mwst|tax|gst|iva|tva|btw)\b/i.test(line.slice(list[0].at, x.at)));
    const mine = cut(here, read(here)), all = mine.length ? mine : /^\s*(?:[A-Z]{3}|[$€£¥₹]|\d)/.test(next) && !/\p{L}{4,}/u.test(next) ? read(next).slice(0, 1) : [], sure = all.filter((x) => x.sure);
    const got = (sure.length ? sure : all.slice(0, 1)).at(-1);
    if (got) out.push(got.less ? '' : got.value); // money that comes back is no total to pay
  }
  return out;
}
function amountOf(text) {
  const real = (list) => { const some = list.filter((v) => Number(v) > 0); return [...new Set(some.length ? some : list)]; };
  const back = [PAY, PLAIN].some((l) => sumsBehind(text, l).includes(''));
  if (back) return '';
  const pay = real(sumsBehind(text, PAY)), rest = real(sumsBehind(text, REST)), plain = real(sumsBehind(text, PLAIN));
  // Two totals go together when what lies between them stands there too, as tax or a tip. Else somebody has to read which one is meant.
  const there = new Set([...text.matchAll(new RegExp(`(?<![\\d.,])${SUM}`, 'gu'))].map((m) => money(m[0])));
  const all = [...plain, ...pay, ...rest.filter((v) => Number(v) > 0)].map(Number), best = Math.max(...all);
  if (!all.length) return rest[0] || '';
  const more = (list) => list.findLast((v) => Number(v) > 0); // nothing is left to pay on a paid one, and it still has its total
  const last = Number(more(pay) || more(plain) || more(rest) || 0);
  if (last !== best || all.some((v) => v !== best && !there.has((best - v).toFixed(2)))) return '';
  return rest.some((v) => Number(v) > 0 && Number(v) !== best) ? '' : best.toFixed(2);
}

// --- number and sender ---------------------------------------------------------------------------
const NUMBERS = [
  /\b(?:invoice|receipt|bill|rechnungs?|order|factu(?:re|ra|ur)|fattura)(?:s?nummer|nr)?\s*(?:number|no\.?|nr\.?|n[°º]\.?|n\.|#|id)?\s*[:#|]\s*#?([A-Z0-9][A-Z0-9./-]{2,24})(?![\p{L}\p{N}])/iu,
  /\b(?:invoice|receipt|bill|rechnung|facture|factura|factuur|fattura)(?:snummer|nummer)?\s*(?:number|no\.?|nr\.?|n[°º]\.?|n\.)?\s+#?((?=[A-Z0-9./-]*\d)[A-Z0-9][A-Z0-9./-]{1,24})(?![\p{L}\p{N}])/iu,
  /\bn[uú]mero de factura\s*:?\s*([A-Z0-9][A-Z0-9./-]{1,24})/iu,
];
function numberOf(text) {
  for (const re of NUMBERS) {
    const no = re.exec(text)?.[1].replace(/[./-]+$/, '');
    if (no && /\d/.test(no) && !dateIn(no, 'day')) return no;
  }
  return '';
}

const FIRM = /[,\s]+(?:(?:co\.?,?\s*)?(?:inc|llc|l\.l\.c|ltd|limited|corp|corporation|plc|llp)|gmbh(?: & co\.? ?kg(?:aa)?)?|ag|kg|ug(?: \(haftungsbeschr[äa]nkt\))?|ohg|e\.? ?k|sarl|s\.a\.r\.l|sas|s\.a\.s|s\.a|sa|s\.l(?:\.u)?|slu?|s\.r\.l|srl|s\.p\.a|spa|b\.v|bv|n\.v|nv|oyj?|ab|a\/s|aps|asa?|(?:pty|pvt)\.? ltd|sp\. ?z o\.? ?o)\.?$/iu;
const SENDER = /^\s*(?:from|seller|sold by|vendor|merchant|supplier|issued by|(?:make checks )?payable to|pay to|verk[äa]ufer|lieferant|vendeur|[ée]metteur|vendedor|fornitore|verkoper)\s*(:|\s)\s*(\S.*)$/i;
const THANKS = /\b(?:(?:receipt|invoice|purchase|order) from|(?:thank you|thanks) for (?:shopping|dining|staying|eating|your (?:purchase|order|visit|business)) (?:at|with|from|to)|vielen dank f[üu]r ihren (?:einkauf|besuch) (?:bei|im|in)|merci de votre (?:visite|achat) (?:chez|[àa]))\s+(\S.*)$/i;
const READER = /^\s*(?:bill(?:ed|ing)?(?: address)?|ship(?:ped)?(?: to)?|sold to|deliver(?:ed)? to|to|customer|client|buyer|attn|invoice to|invoiced to|kunde|an|rechnung an|rechnungsempf[äa]nger|lieferadresse|factur[ée] [àa]|destinataire|cliente|destinatario|aan|klant)(?: to)?\b\s*(:?)\s*(.*)$/i;
const TITLE = /^(?:tax |pro ?forma |sales |deposit |cash |quarterly |monthly )*(?:invoice|receipt|bill|statement|rechnung|quittung|kassenbon|beleg|facture|factura|fattura|factuur|bon|order summary|e-?ticket receipt|領収書)\b/i;
const OTHER = /\b(?:bank|iban|bic|swift code|stripe|paypal|visa|mastercard|klarna|powered by|hosted by|page \d|tel|phone|fax|www\.|https?:|vat|ust|account)\b/i;

/** The everyday name: without its legal form, and not in capitals. */
function shortName(text) {
  let n = String(text).replace(/\s+/g, ' ').replace(/\s*[|·].*$/, '').replace(/[\s,;:.!-]+$/, (m) => (m.includes('.') ? '.' : '')).trim();
  for (let i = 0; i < 2; i++) n = n.replace(FIRM, '');
  n = n.replace(/[\s,;:.!-]+$/, '').trim();
  return /\p{Ll}/u.test(n) || n.length < 5 ? n : n.toLowerCase().replace(/(?<![\p{L}'’])\p{L}/gu, (x) => x.toUpperCase());
}
const plainName = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const good = (n) => n.length >= 2 && n.length <= 50 && /^[\p{Lu}\p{N}]/u.test(n) && /\p{L}/u.test(n) && !dateIn(n, 'day') && n.split(' ').length <= 6;

function vendorOf(text) {
  const lines = text.split('\n').map((l) => l.trim()), names = [], heads = [];
  let skip = 0, seen = 0, next = false;
  for (const line of lines) {
    if (!line) { skip = 0; continue; }
    seen++;
    if (next || /^(?:from|seller|sold by|vendor|merchant|supplier|issued by)\s*:?$/i.test(line)) {
      if (next && good(shortName(line))) names.push(shortName(line));
      [next, skip] = [!next, 0];
      continue;
    }
    const from = SENDER.exec(line), thanks = THANKS.exec(line), reader = !from && !thanks && READER.exec(line);
    if (from && (from[1] === ':' || !/^from$/i.test(line.split(/\s/)[0]))) { good(shortName(from[2])) && names.push(shortName(from[2])); skip = 0; continue; }
    if (thanks) { good(shortName(thanks[1])) && names.push(shortName(thanks[1])); continue; }
    if (reader && (reader[1] || !reader[2] || FIRM.test(line))) { skip = reader[2] ? 0 : 4; continue; }
    if (skip-- > 0) continue;
    if (OTHER.test(line) || line.length > 60) continue;
    if (FIRM.test(line) && seen <= 10 && good(shortName(line))) names.push(shortName(line));
    else if (!names.length && seen <= 4 && !TITLE.test(line) && !/\d|:/.test(line) && good(shortName(line))) heads.push(shortName(line));
  }
  // What stands at the top alone may be a slogan, so something else has to speak for it: the address of its site, for one.
  const sites = [...text.matchAll(/(?:www\.|https?:\/\/|@)([\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*)\.\p{L}{2,}/giu)].map((m) => plainName(m[1].split('.').at(-1)));
  if (!names.length) names.push(...heads.filter((h) => sites.includes(plainName(h))));
  const different = new Map(names.map((n) => [plainName(n), n]));
  if (different.size > 1) return '';
  const [name = ''] = different.values();
  // Another name above it that is not the same firm: one of the two may only be the one who takes the money.
  return name && heads.length && !heads.some((h) => plainName(h).includes(plainName(name)) || plainName(name).includes(plainName(h))) && !lines.some((l) => SENDER.test(l) || THANKS.test(l)) && !sites.includes(plainName(name)) ? '' : name;
}

const MAKES_PAPER = /\b(?:invoice|receipt|rechnung|quittung|kassenbon|facture|factura|fattura|factuur|bill|order|total|summe|amount|betrag)\b/i;
/** What the words of a document say for certain: { date, amount, number, vendor }, each only when it does. */
function read(text) {
  const all = String(text).replace(/\r\n?/g, '\n').replace(/[\u00a0\u202f\t]/g, ' '), order = orderOf(all), amount = amountOf(all), paper = !!amount && MAKES_PAPER.test(all);
  const out = { date: dateOf(all, order, paper), amount, number: numberOf(all), vendor: paper || numberOf(all) ? vendorOf(all) : '' };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v));
}

module.exports = { read, dateIn, datesIn, money, day, orderOf, vendorOf, shortName, MONTHS };
