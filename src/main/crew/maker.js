'use strict';
// "Put them in a sheet", "make a Word document of it", "save it as a PDF": the rows and the words are there already, so the
// file is written on this PC at once, without the model, without Excel and without a chance of a slip in the copying. Only
// where the words ask for nothing else. A chart, a sum over two currencies or a sheet of theirs goes to the hand that
// works in the programs. A picture that was made for a text is laid into it the same way.
const { amount } = require('../web/result');
const { aloud } = require('../tasks/words');
const { brought } = require('./given');

const THEM = '(?:them|it|that|those|these|both|everything|all(?: of (?:them|it|that|those|these))?|(?:both|all|each)(?: of)? (?:the|these|those) [\\w-]+(?: [\\w-]+)?|the (?:two|three|four|five|six)|(?:the|these|those) (?:[\\w-]+ ){0,3}?[\\w-]+)';
const KIND = '(?:(?:ms |microsoft )?(?:excel|word)(?: (?:sheet|spreadsheet|file|workbook|document|doc|table))?|spread ?sheet|sheet|workbook|csv(?: file)?|pdf(?: (?:file|document))?|document|doc)';
const ONE = '(?:an?|one|the same|a single) (?:(?:new|single|small|short|simple|neat|nice|clean) ){0,2}';
const COLUMNS = '(?:the |their |its |all )?(?:names?|prices?|costs?|links?|ratings?|stars?|address(?:es)?|phone numbers?|numbers?|dates?|times?|sources?|details)';
const WITH = `(?:,? (?:with|including|and) ${COLUMNS}(?:(?:,| and|, and) ${COLUMNS})*)?`;
const TOTAL = '( with (?:a |the )?(?:total|sum)(?: (?:at the (?:end|bottom)|price|cost))?)?';
const NAME = '(?:,? (?:called|named|titled) ["“]?([^"”]{2,60}?)["”]?)?';
const WHERE = '(?:,? (?:in|to|on) my (documents|desktop)(?: folder)?)?';
const END = `${TOTAL}${WITH}${TOTAL}${NAME}${WHERE}`;
const FORMS = [
  new RegExp(`^(?:put|save|combine|compare|collect|export|turn|enter|write|gather|merge|store|list|convert) (?:me )?${THEM} (?:in|into|to|as|on) (?:${ONE})?(${KIND})${END}$`, 'i'),
  new RegExp(`^(?:make|create|prepare|write)(?: me)? (?:${ONE})?(${KIND}) (?:of|from|with|out of) ${THEM}(?: that (?:were|was|you) found)?${END}$`, 'i'),
];
const TABLE = new RegExp(`^(?:make|create|prepare|put together)(?: me)? ${ONE}table(?: (?:of|from|with) ${THEM})?${WITH} and (?:save|store|export|put) (?:it|that|this|them) (?:(?:in|to|on) my (documents|desktop)(?: folder)?|(?:in|into|to|as) (?:${ONE})?(${KIND}))$`, 'i');

const kindOf = (words) => (/pdf/i.test(words) ? 'pdf' : /csv/i.test(words) ? 'csv' : /excel|sheet|workbook/i.test(words) ? 'xlsx' : 'docx');

/** "Find three hotels in Rome" is what was asked; a file and a column are better called "Three hotels in Rome". */
function titled(job) {
  const title = String((/…$/.test(job.title || '') ? job.text : job.title) || '').split('\n')[0]; // a file has room for the whole of it
  const t = aloud(title.replace(/,? and (?:make|write|give|tell|show|compare|put|pick)\b.*$/i, ''), 60).replace(/^(?:please )?(?:find(?: out)?|look (?:up|for|into)|search for|research|get|compare|check|collect|make|write|draft|create)(?: me| us)? (?:(?:an?|the) )?/i, '').trim();
  return t.length > 2 ? t.charAt(0).toUpperCase() + t.slice(1) : title;
}

/** @returns { as, name, total, where: 'documents' | 'desktop' }, or null when more is asked for than to write down what is there */
function wanted(text) {
  const t = String(text).trim().replace(/[‘’]/g, "'").replace(/[.!\s]+$/, '').replace(/^(?:please|then|and|also)[, ]+/i, '').replace(/\s+/g, ' ');
  const table = TABLE.exec(t);
  if (table) return { as: table[2] ? kindOf(table[2]) : 'xlsx', name: '', total: false, where: (table[1] || 'documents').toLowerCase() };
  const m = FORMS.map((re) => re.exec(t)).find(Boolean);
  return m ? { as: kindOf(m[1]), name: (m[4] || '').trim(), total: !!(m[2] || m[3]), where: (m[5] || 'documents').toLowerCase() } : null;
}

const same = (a, b) => a.length === b.length && a.every((h, i) => h.trim().toLowerCase() === b[i].trim().toLowerCase());
/** The rows of several jobs as one table, each with what it belongs to. */
function joined(list) {
  if (list.length === 1) return list[0].table;
  const [{ table: first }] = list, alike = list.every((x) => same(x.table.head, first.head));
  const heads = alike ? first.head : [...new Map(list.flatMap((x) => x.table.head).map((h) => [h.trim().toLowerCase(), h])).values()];
  if (!alike && list.some((x) => x.table.head.some((h) => !h.trim()))) return null; // columns without a name can't be told apart
  return { head: ['For', ...heads], rows: list.flatMap((x) => x.table.rows.map((r) => ({ href: r.href, cells: [x.title, ...(alike ? r.cells : heads.map((h) => r.cells[x.table.head.findIndex((y) => y.trim().toLowerCase() === h.trim().toLowerCase())] || ''))] }))) };
}

const MONEY = /\b(?:price|cost|total|fare|rent|fee|amount)\b/i, SIGN = /[$€£¥₹]|\b(?:usd|eur|gbp|cad|aud|chf|dollars?|euros?|pounds?)\b/i;
/** With the sum in a last row, or null when the figures can't be added up for certain. */
function summed(table) {
  const col = table.head.findIndex((h) => MONEY.test(h));
  if (col < 0) return null;
  const cells = table.rows.map((r) => String(r.cells[col] || '')), values = cells.map(amount);
  if (values.some((v) => !Number.isFinite(v)) || cells.some((c) => /\d\s*(?:-|–|to)\s*\d/.test(c)) || new Set(cells.map((c) => SIGN.exec(c)?.[0].toLowerCase() || '')).size > 1) return null;
  const sum = Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100, sign = SIGN.exec(cells[0])?.[0] || '';
  const words = Number.isInteger(sum) ? String(sum) : sum.toFixed(2), last = table.head.map((_, n) => (n === col ? (/^\W$/.test(sign) ? `${sign}${words}` : `${words}${sign ? ` ${sign}` : ''}`) : n ? '' : 'Total'));
  return { head: table.head, rows: [...table.rows, { cells: last, href: '' }] };
}

const PICTURE = /\.(?:png|jpe?g|gif)$/i;
/** "Put a render of it into the essay". Whatever is asked for beside that, a size or a frame, is for somebody who can do it. */
const LAY = /^(?:then )?(?:put|insert|include|embed|place|paste|add|use|lay) (?!.*\b(?:resize|rotate|crop|border|frame|wrap|smaller|larger|bigger)\b).{2,90}? (?:in|into|to|onto|on|at the (?:end|top|start|beginning|bottom) of) .{2,80}?(?:,? and save (?:it|that) as an? (pdf|word document|document))?(?:,? (?:in|to|on) my (documents|desktop)(?: folder)?)?$/i;
/** What others have made as a picture: the files themselves, or else the picture that was taken of it. */
const picturesOf = (j) => { const own = (j.data?.files || []).filter((f) => PICTURE.test(f)); return own.length ? own : j.data?.picture && PICTURE.test(j.data.picture) ? [j.data.picture] : []; };

/** A text with the pictures that were made for it. null when there is not exactly one text, or no picture. */
function illustrated(job) {
  const m = LAY.exec(String(job.text).trim().replace(/[.!\s]+$/, ''));
  if (!m) return null;
  const drawn = job.after.filter((j) => picturesOf(j).length), texts = job.after.filter((j) => !drawn.includes(j)).map((j) => ({ title: titled(j), ...brought(j) }));
  const alone = drawn.length > 0 && !texts.length && /\binto a new document\b/i.test(job.text); // nothing but the picture on a page
  if (!alone && (!drawn.length || texts.length !== 1 || (texts[0].text.length <= 60 && !texts[0].table))) return null;
  const at = /\bat the (?:top|start|beginning) of\b/i.test(job.text) ? 'top' : /\bat the (?:end|bottom) of\b/i.test(job.text) ? 'end' : '';
  // "Put a render of it": one, and not the views from all sides.
  const many = /\b(?:renders|pictures|images|photos|charts|all|both|them|those|these)\b/i.test(job.text), { whole } = require('./save');
  const pictures = drawn.flatMap((j) => picturesOf(j).slice(0, many ? 6 : 1).map((file) => ({ file, caption: j.data.title || titled(j), at })));
  return { as: /pdf/i.test(m[1] || '') ? 'pdf' : 'docx', name: '', total: false, where: (m[2] || 'documents').toLowerCase(), title: alone ? titled(drawn[0]) : texts[0].title, line: '', text: alone ? '' : whole(texts[0]), sources: alone ? [] : texts[0].sources, pictures };
}

/**
 * What is to be written, from what the jobs before it brought.
 * @returns what crew/save.js takes, with `as` and `where`, or null when it is not all there in the form that is asked for
 */
function paper(job) {
  const want = job.after?.length ? wanted(job.text) : null;
  if (!want) return job.after?.length ? illustrated(job) : null;
  const list = job.after.map((j) => ({ title: titled(j), ...brought(j) }));
  const title = want.name || list.map((x) => x.title).join(', ').slice(0, 70);
  const sources = [...new Map(list.flatMap((x) => x.sources).map((s) => [s.url, s])).values()].slice(0, 30);
  if (['xlsx', 'csv'].includes(want.as)) {
    if (!list.every((x) => x.table)) return null;
    let table = joined(list);
    if (want.total) table &&= summed(table);
    return table && { ...want, title, table, sources, rows: table.rows.length - Number(want.total) };
  }
  // A document of nothing but a sentence is not what anybody wants to have.
  if (!list.every((x) => x.table || x.text.length > 60)) return null;
  const { whole } = require('./save');
  const pictures = job.after.flatMap((j) => (j.data?.tool ? picturesOf(j).slice(0, 2).map((file) => ({ file, caption: j.data.title || titled(j) })) : []));
  if (list.length === 1) return { ...want, title, line: '', text: whole(list[0]), sources, pictures };
  return { ...want, title, line: '', text: list.map((x) => `## ${x.title}\n${x.line ? `${x.line}\n\n` : ''}${whole(x).replace(/^(#{1,4})(?= )/gm, '#$1')}`).join('\n\n'), sources, pictures };
}

module.exports = { wanted, paper, illustrated, picturesOf, joined, summed, titled };
