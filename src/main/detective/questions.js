'use strict';
const { norm } = require('./catalog');
const { codeColumn, heldBack } = require('../evidence/sensitive');

const fieldsOf = (s) => s.tables.flatMap((t) => t.fields);
const tableOf = (id) => id.split('c')[0];
const clean = (s) => norm(s).replace(/[?.!]+$/, '').replace(/^(?:please )?(?:what(?: is| was|['’]s) (?:the )?|show (?:me )?(?:the )?|calculate (?:the )?)/, '').trim();
const fieldName = (f) => f.label || f.name;
const one = (xs) => xs.length === 1 && xs[0];

function suggestions(report) {
  const fields = fieldsOf(report), number = fields.find((f) => f.kind === 'number' && !f.unsaved && f.unit !== 'mixed' && f.unit !== '%' && !/^(?:year|units?)$/.test(f.label)) ||
    fields.find((f) => f.kind === 'number' && !f.unsaved && f.unit !== 'mixed');
  const from = number ? tableOf(number.id) : report.tables[0].id;
  const group = (f) => f.kind === 'text' && !f.unsaved && !codeColumn(f.name);
  const match = report.links.find((l) => l.unique && tableOf(l.left) === from);
  const by = (match && fields.find((f) => tableOf(f.id) === tableOf(match.right) && group(f))) ||
    fields.find((f) => tableOf(f.id) === from && group(f));
  const when = fields.find((f) => f.kind === 'date' && tableOf(f.id) === from);
  const main = number ? (number.unit === '%' ? 'Average ' : 'Total ') + fieldName(number) : 'Count rows';
  return [by && main + ' by ' + fieldName(by), when && main + (when.vague ? ' by year' : ' by month'), main, number && 'Average ' + fieldName(number),
    by && 'Count distinct ' + fieldName(by)].filter((s, i, a) => s && a.indexOf(s) === i).slice(0, 4);
}

function findField(fields, name) {
  return one(fields.filter((f) => norm(f.name) === name)) || one(fields.filter((f) => f.label === name));
}

function follow(report, plan, input) {
  const text = clean(input);
  const fields = fieldsOf(report).filter((f) => tableOf(f.id) === plan.from);
  const filters = plan.filters || [];
  if (/^(?:(?:clear|remove) (?:the |all )?filters|all years and returns)$/.test(text)) return { ...plan, filters: [] };
  const year = /^(?:only |in |just |for )?((?:19|20|21)\d{2})(?: only)?$/.exec(text)?.[1];
  if (year) {
    const f = one(fields.filter((x) => x.kind === 'date')) || one(fields.filter((x) => x.label === 'year'));
    if (!f) throw Error('Choose a single date or Year column before filtering by year.');
    const next = { field: f.id, op: f.kind === 'date' ? 'year' : 'eq', value: f.kind === 'number' ? +year : year };
    return { ...plan, filters: [...filters.filter((x) => x.field !== f.id || x.op !== next.op), next] };
  }
  if (/^(?:without|exclude|excluding|no|leave out) (?:the )?returns?$/.test(text)) {
    const f = one(fields.filter((x) => /^(?:returns?|returned|is returned|is return)$/.test(x.label) && ['flag', 'number'].includes(x.kind))) ||
      one(fields.filter((x) => /^(?:type|order type|transaction type|status|category|kind|action)$/.test(x.label) && x.kind === 'text'));
    if (!f) throw Error('I need a Type, Status or Returned column to identify returns without guessing.');
    return { ...plan, filters: [...filters.filter((x) => x.field !== f.id || x.op !== 'returns'), { field: f.id, op: 'returns' }] };
  }
  if (/^(?:by|group by|break down by) /.test(text)) {
    const name = text.replace(/^(?:by|group by|break down by) /, '');
    const bucket = /^(month|year|day)$/.test(name) ? name : null;
    const f = bucket ? one(fields.filter((x) => x.kind === 'date')) || findField(fields, name) : findField(fields, name) || findField(fieldsOf(report), name);
    if (!f) return;
    return { ...plan, group: f.id, bucket: f.kind === 'date' ? bucket : null };
  }
}

// Only complete, unambiguous local phrases qualify. A part of a question
// we do not understand must not be silently discarded.
function local(report, input, previous) {
  let s = clean(input);
  const fields = fieldsOf(report);
  if (previous) {
    const refined = follow(report, previous, s);
    if (refined) return refined;
  }
  const ranking = /^which (.+?) (?:had|has) the (highest|lowest|most|least) (.+?)( (?:in|for) \d{4})?$/.exec(s);
  if (ranking) {
    const [, by, rank, name, year] = ranking;
    const measure = findField(fields, name) || (name === 'sales' && findField(fields, 'amount'));
    if (!measure || measure.kind !== 'number') return;
    s = (/^(?:highest|most)$/.test(rank) ? 'top' : 'bottom') + ' 1 total ' + measure.label + ' by ' + by + (year || '');
  }
  const parts = s.split(/\s+(?=(?:(?:in|for|only) \d{4}|without returns?|excluding returns?)(?: |$))/);
  const head = /^(?:(top|bottom) (\d{1,3}) )?(sum|total|average|avg|mean|minimum|min|lowest|maximum|max|highest|count distinct|count unique|how many different|count|how many)(?: of)?\s+(.+?)(?: by (.+))?$/.exec(parts.shift());
  if (!head) return;
  const [, direction, limit, operation, name, grouping] = head;
  const op = ({ sum: 'sum', total: 'sum', average: 'avg', avg: 'avg', mean: 'avg', minimum: 'min', min: 'min', lowest: 'min', maximum: 'max', max: 'max', highest: 'max', count: 'count', 'how many': 'count' })[operation] || 'distinct';
  let plan;
  const main = report.tables.length === 1 ? report.tables[0] :
    one(report.tables.filter((t) => report.links.some((l) => l.unique && tableOf(l.left) === t.id) && !report.links.some((l) => l.unique && tableOf(l.right) === t.id)));
  if (op === 'count') {
    if (!/^(?:rows?|records?|entries)$/.test(name)) return;
    if (!main) return;
    plan = { from: main.id, op };
  } else {
    // A key appearing in both the orders and the directory is counted where
    // the transactions happened. The evidence names that source.
    const f = findField(fields, name) || (op === 'distinct' && main && findField(main.fields, name));
    if (!f) return;
    plan = { from: tableOf(f.id), op, value: f.id };
  }
  if (grouping) plan = follow(report, plan, 'by ' + grouping);
  if (!plan || (direction && !grouping)) return;
  if (direction) Object.assign(plan, { limit: +limit, order: direction === 'top' ? 'desc' : 'asc' });
  for (const filter of parts) {
    plan = follow(report, plan, filter);
    if (!plan) return;
  }
  return plan;
}

const instructions = [
  'Write ONE query as a JSON object, never SQL. Use only these keys.',
  'from is the base table id. op is sum, avg, min, max, count (rows), or distinct (count distinct).',
  'value is the field id from the base table, required except for count, where it is omitted.',
  'Optional group is a field id. Optional bucket for date grouping is year, month or day. Optional order is asc, desc or label. For limit use a masked token from the question for the requested count.',
  'Optional filters are an array of objects with field (field id), op (eq, ne, gt, lt, gte, lte, year) and value (exact masked token such as @0 from the question).',
  'Masked tokens side by side are mostly one name. Write them as one value in the same order, such as @0 @1.',
  'For without returns, use the status or returned field with op returns and no value.',
  'I resolve relationships locally. Synthetic sample rows give types only, never use them as filter values.',
  'Do not omit a requested condition. If ambiguous or impossible, return {}.',
].join(' ');

const grammar = new Set(('a an all are as at average avg across and bottom by compare count count distinct day did do does each entries excluding for from get give greater grouped grouping highest how in include is least less list low lowest many max maximum me mean min minimum month monthly most number of on only or order over per please quarter records return returns rows same show sold sales spent sum than the their to top total under unique values was what when where which with without year yearly').split(' '));
const examples = { text: 'Example', date: '2000-01-01', number: 12.5, flag: 'Yes', identifier: 'ID-001', empty: null, ambiguous: null };

function packet(report, input) {
  const tokens = [], held = [], safe = new Set(grammar);
  const tables = report.tables.map((t) => {
    const fields = t.fields.map(({ id, name, kind }) => {
      const why = heldBack(name);
      if (why) held.push({ id, name, why });
      const heading = why || !/^[\p{L}\p{M}][\p{L}\p{M}\s()._%/-]{0,63}$/u.test(name) ? id : name;
      for (const word of heading.toLowerCase().match(/[\p{L}\p{M}]+/gu) || []) safe.add(word);
      return { id, heading, kind };
    });
    return { id: t.id, fields, example: fields.map((f) => examples[f.kind]) };
  });
  // What stands between two masked words. An unquoted name such as New York is two of them, and only here is it known what they say.
  const glue = [];
  let end = -1;
  const question = [...input.matchAll(/"[^"]+"|“[^”]+”|[\p{L}\p{M}\p{N}_@.+-]+|[<>=%]+/gu)].map(({ 0: token, index }) => {
    if (safe.has(token.toLowerCase()) || /^[<>=%]+$/.test(token)) return token.toLowerCase();
    const between = end < 0 ? '' : input.slice(end, index);
    glue.push(/^[ '’&/-]{1,3}$/.test(between) && !/["“”]/.test(token + input[end - 1]) ? between : null);
    end = index + token.length;
    return '@' + (tokens.push(token.replace(/^["“]|["”]$/g, '')) - 1);
  }).join(' ');
  const kinds = Object.fromEntries(tokens.map((v, i) => ['@' + i, /^\d{4}$/.test(v) ? 'year or number' : Number.isFinite(+v) ? 'number' : 'text']));
  const body = { question, kinds, tables };
  if (JSON.stringify(body).length > 18000) throw Error('There are too many headings to send. Choose fewer files, or use a local question.');
  return { body, tokens, held, glue };
}

/** Tokens from one to another as they stood in the question, or '' when something else stood between them. */
function joined(tokens, glue, from, to) {
  let s = tokens[from];
  for (let i = from + 1; i <= to; i++) { if (!glue[i] || !tokens[i]) return ''; s += glue[i] + tokens[i]; }
  return s;
}

function unpack(plan, tokens, report, glue = []) {
  if (!plan || typeof plan !== 'object' || Array.isArray(plan) || !Object.keys(plan).length) throw Error('I’m missing a column or instruction. Try naming the amount and the group.');
  const fields = fieldsOf(report), used = new Set();
  const marks = (v) => (typeof v === 'string' && /^@\d+(?: @\d+){0,5}$/.test(v) ? v.split(' ').map((s) => +s.slice(1)) : []);
  function token(v) {
    const list = marks(v), text = list.length && list.every((n, i) => !i || n === list[i - 1] + 1) && joined(tokens, glue, list[0], list.at(-1));
    if (!text) throw Error('I couldn’t verify a filter against your question. Try a simpler question.');
    list.forEach((n) => used.add(n));
    return text;
  }
  /** Longer names around a value, the longest first. The table on this PC tells which one it has. */
  function longer(v) {
    const list = marks(v), out = [];
    for (let from = Math.max(0, list[0] - 3); from <= list[0]; from++) for (let to = Math.min(tokens.length - 1, list.at(-1) + 3); to >= list.at(-1); to--) {
      const s = (from < list[0] || to > list.at(-1)) && joined(tokens, glue, from, to);
      if (s && s.length <= 200) out.push(s);
    }
    return out.sort((a, b) => b.length - a.length);
  }
  if (typeof plan.limit === 'string') plan.limit = +token(plan.limit);
  if (Array.isArray(plan.filters)) for (const f of plan.filters) {
    if (f?.op === 'returns' && f.value == null) continue;
    if (!f || typeof f !== 'object') throw Error('I couldn’t understand the filters.');
    const kind = fields.find((x) => x.id === f.field)?.kind, more = ['text', 'identifier'].includes(kind) && ['eq', 'ne'].includes(f.op) ? longer(f.value) : [], v = token(f.value);
    f.value = kind === 'number' ? Number(v) : v;
    if (more.length) f.longer = more; else delete f.longer;
  }
  if (tokens.some((s, i) => /\d/.test(s) && !used.has(i) && !(plan.limit && String(plan.limit) === s))) {
    throw Error('The query left out a number in your question. Please rephrase it.');
  }
  return plan;
}

module.exports = { local, suggestions, packet, unpack, instructions };
