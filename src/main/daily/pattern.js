'use strict';
// A closed set of operations. The example log, lookup maps and resulting
// functions belong to this view only. No evaluator or model-generated code.
const separators = [' ', ', ', ',', ' / ', '/', '-', '_', '.', ':', ' | ', '|', ';', '@', ' – ', ' - ', ''];
const letters = (n) => String.fromCharCode(65 + n);
const ext = (s) => s?.match(/[^.]\.([a-z0-9]{1,12})$/i)?.[1]?.toLowerCase();
const cases = {
  upper:(s) => s.toUpperCase(), lower:(s) => s.toLowerCase(),
  title:(s) => s.toLowerCase().replace(/(^|[^\p{L}])\p{L}/gu,(c) => c.toUpperCase()),
  trim:(s) => s.trim().replace(/\s+/g,' '),
  initials:(s) => s.trim().split(/\s+/).map((w) => [...w][0]).join('').toUpperCase(),
};
function dateOf(s, from, to, sep) {
  const fields = s.trim().split(/[-./]/);
  if (fields.length !== 3 || !fields.every((n,i) => (from[i] === 'Y' ? /^\d{4}$/ : /^\d{1,2}$/).test(n))) return;
  const [y,m,d] = [...'YMD'].map((c) => +fields[from.indexOf(c)]);
  const value = new Date(Date.UTC(y,m-1,d));
  if (value.getUTCFullYear() !== y || value.getUTCMonth()+1 !== m || value.getUTCDate() !== d) return;
  return [...to].map((k) => fields[from.indexOf(k)].padStart(2,'0')).join(sep);
}
function compile(r, rows) {
  const index = new Map();
  if (r.op === 'lookup') for (const row of rows) {
    const k = row[r.key]?.trim().toLowerCase();
    if (k) index.set(k,index.has(k) && index.get(k) !== row[r.value] ? undefined : row[r.value]);
  }
  return (i) => {
    const row = rows[i], s = row?.[r.col];
    if (r.op === 'number') {
      const n = r.start + i*r.step;
      return n >= 0 ? r.prefix + String(n).padStart(r.pad,'0') + r.suffix : undefined;
    }
    if (r.op === 'move') return r.types[ext(row[0])];
    if (r.op === 'pieces') {
      let out = '';
      for (const p of r.list) {
        const v = p.text ?? piece(row[p.col],p);
        if (!v) return;
        out += v;
      }
      return out;
    }
    if (r.op === 'sum') return sum(r,row);
    if (!s?.trim() && r.op !== 'join') return;
    switch (r.op) {
      case 'case': return cases[r.mode](s);
      case 'join': return r.cols.every((n) => row[n]?.trim()) ? r.cols.map((n) => row[n].trim()).join(r.sep) : undefined;
      case 'split': return s.trim().includes(r.sep) ? s.trim().split(r.sep).at(r.part)?.trim() : undefined;
      case 'date': return dateOf(s,r.from,r.to,r.sep);
      case 'lookup': return index.get(s.trim().toLowerCase());
      case 'replace': return s.includes(r.find) ? s.replaceAll(r.find,() => r.text) : undefined;
      case 'slice': return s.length >= r.start + r.length ? s.slice(r.start,r.start+r.length) : undefined;
      case 'wrap': return r.prefix + s + r.suffix;
    }
  };
}
// --- results put together from pieces, and sums -----------------------------------------------------------------------
const NTH = ['first','second','third','fourth'], WORDS = /[\p{L}\p{N}’']+/gu, split = new Map();
/** The words of a cell. The same cell is asked for by each rule that is tried, so they are kept for a while. */
function wordsOf(v) {
  let all = split.get(v);
  if (!all) {
    if (split.size > 20000) split.clear();
    split.set(v,all = v.match(WORDS) || []);
  }
  return all;
}
/** One piece of a cell: all of it, one of its words, or the beginning of one. */
function piece(cell,{ word, first, how }) {
  let v = String(cell ?? '').trim();
  if (word !== undefined) {
    const all = wordsOf(v);
    v = all.at(word) || '';
    // The third word from the front is not also the first from the back of a row with two.
    if (word >= 0 ? all.length <= word : all.length < -word) return '';
  }
  if (first) v = [...v].slice(0,first).join('');
  return how ? cases[how](v) : v;
}
/** All that could stand at this place of the result, the plainest first. */
function piecesOf(row) {
  const out = [];
  row.forEach((cell,col) => {
    const v = String(cell ?? '').trim(), many = wordsOf(v).length;
    if (!v) return;
    const wheres = [{}];
    if (many > 1) for (let i=0;i<Math.min(many,4);i++) wheres.push({ word:i });
    if (many > 1) wheres.push({ word:-1 },...(many > 2 ? [{ word:-2 }] : []));
    for (const w of wheres) for (const first of [0,1,2,3]) for (const how of ['','lower','upper']) {
      const whole = [...piece(v,{ col, ...w })];
      // "Tom" is most likely the word, and only then the first three letters of "Tom Berg".
      const chance = first > 1 && (whole.length <= first || !/[\p{L}\p{N}]/u.test(whole[first])) ? 3 : 0;
      if (first === 1 && whole.length === 1) continue;
      const p = { col, ...w, ...(first && { first }), ...(how && { how }) }, s = piece(v,p);
      if (s && (s.length > 1 || first === 1 || /\d/.test(s))) out.push({ p, s, cost:chance + (first ? 3 : 1) + (w.word === undefined ? 0 : 1) + (how ? 1 : 0) + (w.word < 0 ? .5 : 0) });
    }
  });
  return out.sort((a,b) => a.cost-b.cost);
}
const KEPT = 80;
/** Ways to put `goal` together from the row, with what is typed between. The cheapest first. */
function builds(row,goal) {
  // From left to right, and at each place only the best ways to get there go on.
  const all = piecesOf(row), at = Array.from({ length:goal.length + 1 },() => []);
  if (goal.length > 160) return [];
  at[0].push({ list:[], cost:0, taken:0 });
  for (let i=0;i<goal.length;i++) {
    const letter = /[\p{L}\p{N}]/u.test(goal[i]), here = all.filter(({ s }) => goal.startsWith(s,i));
    for (const { list,cost,taken } of at[i].sort((a,b) => a.cost-b.cost).slice(0,KEPT)) {
      if (list.length < 9) for (const { p,s,cost:c } of here) at[i + s.length].push({ list:[...list,p], cost:cost + c, taken:taken + 1 });
      // Letters that stand in no cell are always the same ones, as in "@example.com".
      const last = list.at(-1);
      if (last?.text) at[i+1].push({ list:[...list.slice(0,-1),{ text:last.text + goal[i] }], cost:cost + (letter ? 1 : .2), taken });
      else at[i+1].push({ list:[...list,{ text:goal[i] }], cost:cost + (letter ? 1.6 : .4), taken });
    }
    at[i] = null;
  }
  return at[goal.length].filter((x) => x.taken).sort((a,b) => a.cost-b.cost);
}
/** "$1,204.50" as { n, before, after, digits, thousands }, or nothing when it is no plain number. */
function figure(s) {
  const m = /^\s*(-?)([$€£]?)\s?(-?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s?(%|[$€£])?\s*$/.exec(s || '');
  if (!m) return;
  const n = Number(m[1] + m[3] + m[4].replace(/,/g,'') + (m[5] || ''));
  return { n, before:m[2], after:m[6] || '', digits:m[5] ? m[5].length-1 : 0, thousands:m[4].includes(',') };
}
const SUMS = { '×':(a,b) => a*b, '+':(a,b) => a+b, '−':(a,b) => a-b, '÷':(a,b) => (b ? a/b : NaN) };
/**
 * How much a per cent sign on either side weighs: 10% of 200 is 20, and 50 out of 200 is 25%. Without one, or where both
 * sides have it and cancel each other out, it is 1. @param a, b, out whether there is one behind each
 */
function weight(sign,a,b,out) {
  if (sign === '×') return (a ? .01 : 1) * (b ? .01 : 1) * (out && (a || b) ? 100 : 1);
  if (sign === '÷') return (a ? .01 : 1) * (b ? 100 : 1) * (out ? 100 : 1);
  return 1;
}
function sum(r,row) {
  const x = figure(row[r.a]), y = r.b === undefined ? { n:r.by } : figure(row[r.b]), a = x?.n, b = y?.n;
  if (a === undefined || b === undefined) return;
  const part = (f) => f.after === '%', out = r.after === '%';
  // "200 + 19%" is 19% of the 200 more.
  const n = (r.sign === '+' || r.sign === '−') && part(y) && !part(x) && !out ? SUMS[r.sign](a,a*b/100) : SUMS[r.sign](a,b) * weight(r.sign,part(x),part(y),out);
  if (!Number.isFinite(n) || Math.abs(n) > 1e12) return;
  // 2.675 is a hair less in the computer, and nobody rounds it down on paper.
  const text = (Math.round((Math.abs(n) + Number.EPSILON * Math.abs(n)) * 10**r.digits) / 10**r.digits).toFixed(r.digits);
  const [whole,rest] = text.split('.');
  return (n < 0 && Number(text) ? '-' : '') + r.before + (r.thousands ? whole.replace(/\B(?=(\d{3})+$)/g,',') : whole) + (rest ? '.' + rest : '') + r.after;
}
function* sums(rows,edits) {
  const out = edits.map((e) => figure(e.after));
  if (out.some((x) => !x)) return;
  const look = { digits:Math.max(...out.map((x) => x.digits)), before:out[0].before, after:out[0].after, thousands:out.some((x) => x.thousands) };
  const cols = rows[0].map((_,i) => i).filter((i) => edits.every((e) => figure(rows[e.i][i])));
  for (const a of cols) {
    for (const b of cols) if (a !== b) for (const sign of Object.keys(SUMS)) if (a < b || sign === '−' || sign === '÷') yield { op:'sum',col:a,a,b,sign,...look };
    // The same number for every row, as a tax or a fee: it shows best on the largest row.
    const best = edits.map((e,i) => ({ x:figure(rows[e.i][a]).n, y:out[i].n })).sort((p,q) => Math.abs(q.x)-Math.abs(p.x))[0];
    if (!best.x) continue;
    const scale = weight('×',figure(rows[edits[0].i][a]).after === '%',false,look.after === '%');
    for (const places of [2,3,4]) { const by = Number((best.y/best.x/scale).toFixed(places)); if (by && by !== 1) yield { op:'sum',col:a,a,by,sign:'×',...look }; }
    const by = Number((best.y-best.x).toFixed(4));
    if (by) yield { op:'sum',col:a,a,by:Math.abs(by),sign:by > 0 ? '+' : '−',...look };
  }
}
/** What the rule does, in words, with the headings of the list where it has some. */
function describe(r,names) {
  const name = (i) => names?.[i] || (r.op === 'move' ? '' : 'column ' + letters(i)), c = name(r.col), sep = (s) => (s === ' ' ? 'a space' : s === ', ' ? 'a comma' : s ? '“'+s.trim()+'”' : 'nothing');
  switch (r.op) {
    case 'case': return ({upper:c+' in capitals',lower:c+' in small letters',title:c+' with capital first letters',trim:c+' without extra spaces',initials:'the initials of '+c})[r.mode];
    case 'join': return r.cols.map(name).join(' and ') + ' with ' + sep(r.sep) + ' between';
    case 'split': return 'the ' + (r.part === -1 ? 'last' : NTH[r.part] || (r.part+1)+'th') + ' part of ' + c;
    case 'date': return c + ' as ' + [...r.to].map((k) => ({Y:'year',M:'month',D:'day'})[k]).join(r.sep || ' ');
    case 'lookup': return name(r.value) + ' of the row whose ' + name(r.key) + ' is ' + c;
    case 'number': return 'a number that goes ' + (r.step > 0 ? 'up' : 'down') + ' by ' + Math.abs(r.step);
    case 'move': return Object.entries(r.types).map(([k,v]) => '.' + k + ' → ' + v).join(' · ');
    case 'replace': return c + (r.text ? ' with “' + r.text + '” for “' + r.find + '”' : ' without “' + r.find.trim() + '”').replace('“”','spaces');
    case 'slice': return r.length + ' letters of ' + c + (r.start ? ' from the ' + (r.start + 1) + 'th on' : ' from the start');
    case 'wrap': return (r.prefix ? '“' + r.prefix + '” and ' : '') + c + (r.suffix ? ' and “' + r.suffix + '”' : '');
    case 'sum': return name(r.a) + ' ' + r.sign + ' ' + (r.b === undefined ? r.by : name(r.b));
    case 'pieces': return r.list.map((p) => (p.text ? '“' + p.text + '”' : (p.first ? (p.first === 1 ? 'the first letter' : p.first + ' letters') + ' of ' : '') +
      (p.word === undefined ? '' : 'the ' + (p.word === -1 ? 'last' : p.word === -2 ? 'last but one' : NTH[p.word]) + ' word of ') + name(p.col) + (p.how === 'lower' ? ' in small letters' : p.how === 'upper' ? ' in capitals' : ''))).join(' + ');
  }
}
function* guesses(rows, edits, folder) {
  if (folder) {
    const types = Object.create(null);
    for (const e of edits) {
      const k = ext(rows[e.i][0]);
      if (!k || (types[k] && types[k] !== e.after)) return;
      types[k] = e.after;
    }
    return yield {op:'move',types};
  }
  const [a,b] = edits, first = rows[a.i], cols = first.map((_,i) => i);
  for (const col of cols) {
    if (!first[col]?.trim()) continue;
    for (const mode of Object.keys(cases)) yield {op:'case',col,mode};
    const at = a.after.indexOf(first[col]);
    if (at >= 0 && a.after.length > first[col].length && a.after.length <= first[col].length + 24)
      yield {op:'wrap',col,prefix:a.after.slice(0,at),suffix:a.after.slice(at+first[col].length)};
    for (const sep of separators) if (sep && first[col].includes(sep)) {
      for (const part of [0,-1,1,2,3,4]) yield {op:'split',col,sep,part};
      if (!/^\d{4}[-./]\d{2}[-./]\d{2}$/.test(first[col])) yield {op:'replace',col,find:sep,text:''};
    }
    if (/^\d{1,4}[-./]\d{1,2}[-./]\d{1,4}$/.test(first[col].trim()))
      for (const from of ['MDY','DMY','YMD']) for (const to of ['YMD','DMY','MDY']) for (const sep of ['-','/','.',''])
        yield {op:'date',col,from,to,sep};
    for (const other of cols) if (other !== col && first[other]?.trim()) {
      for (const sep of separators) {
        if (first[col].trim().length + sep.length + first[other].trim().length === a.after.length) yield {op:'join',cols:[col,other],sep};
        if (cols.length <= 6) for (const n of cols) if (n !== col && n !== other && first[n] &&
          first[col].trim().length + first[other].trim().length + first[n].trim().length + sep.length*2 === a.after.length)
          yield {op:'join',cols:[col,other,n],sep};
      }
    }
  }
  for (const col of cols) for (const key of cols) if (col !== key && first[col]?.trim()) {
    const found = rows.find((row) => row[key]?.trim().toLowerCase() === first[col].trim().toLowerCase());
    if (found) for (const value of cols) if (value !== col && value !== key && found[value] === a.after) yield {op:'lookup',col,key,value};
  }
  const n = /^(\D*)(\d{1,9})(\D*)$/.exec(a.after), m = /^(\D*)(\d{1,9})(\D*)$/.exec(b.after);
  if (n && m) {
    const step = (+m[2] - +n[2]) / (b.i - a.i);
    // Two unrelated numeric strings always define a line. Require a third
    // example for large jumps, and prefer an observed reformat over guessing.
    if (step && Number.isInteger(step) && (edits.length >= 3 || Math.abs(step) <= 50))
      yield {op:'number',prefix:n[1],suffix:n[3],pad:/^0\d/.test(n[2]) ? n[2].length : 1,start:+n[2]-step*a.i,step};
  }
}
const prompt = 'Infer a single rule from the example edits. Return only {"rule":null} or {"rule":{...}}. Zero-based col. Allowed rules are {"op":"slice","col":0,"start":0,"length":3}, {"op":"replace","col":0,"find":"x","text":"y"}, {"op":"wrap","col":0,"prefix":"","suffix":""}. Use short literals. No code, patterns or individual answers.';
function validate(r,width) {
  if (!r || !Number.isInteger(r.col) || r.col < 0 || r.col >= width || Object.keys(r).sort().join() !==
    ({replace:'col,find,op,text',slice:'col,length,op,start',wrap:'col,op,prefix,suffix'})[r.op]) return;
  const short = (s) => typeof s === 'string' && !/[\x00-\x1f]/.test(s) && s.length <= 32;
  if (r.op === 'slice' && [r.start,r.length].every((n) => Number.isInteger(n) && n >= 0 && n <= 250) && r.length) return r;
  if (r.op === 'replace' && short(r.text) && short(r.find) && r.find) return r;
  if (r.op === 'wrap' && short(r.prefix) && short(r.suffix)) return r;
}
const MOST_RULES = 32, MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** @param names the headings, for what is said about a rule */
function infer(rows,edits,folder=false,model,names) {
  if (edits.length < 2) return [];
  const out = [];
  function* all() {
    if (model) return yield model;
    yield* guesses(rows,edits,folder);
    if (folder) return;
    yield* sums(rows,edits);
    // Only when nothing plainer explains it. A piece that is only a letter fits by chance too easily.
    if (out.length) return;
    let best = Infinity;
    for (const { list,cost } of builds(rows[edits[0].i],edits[0].after)) {
      // What is much more roundabout than the first way that fits is no other meaning, only another way to say it.
      if (cost > best + 2.5 || out.length > 5) return;
      yield { op:'pieces',col:0,list };
      if (out.length) best = Math.min(best,cost);
    }
  }
  for (const rule of all()) {
    const calc = compile(rule,rows);
    if (!edits.every((e) => calc(e.i) === e.after)) continue;
    const mail = edits.every((e) => MAIL.test(e.after));
    const results = rows.map((_,i) => {
      const s = calc(i);
      // "jo ann.de vries@example.com" is no address: that one is theirs to write.
      if (mail && !MAIL.test(s || '')) return null;
      return typeof s === 'string' && s.trim() && s.length <= 1000 && !/[\r\n\t]/.test(s) ? s : null;
    });
    if (out.some((o) => o.results.every((v,i) => v === results[i]))) continue;
    out.push({rule,results,label:describe(rule,names)});
    if (out.length > MOST_RULES) throw Error('Too many possible rules. Add another example or use fewer columns.');
  }
  return out;
}
function difference(options) {
  const i = options[0]?.results.findIndex((v,i) => options.some((o) => o.results[i] !== v)) ?? -1;
  if (i < 0) return;
  const choices = new Map();
  for (const o of options) if (!choices.has(o.results[i])) choices.set(o.results[i],o.label);
  return {i,choices:[...choices].map(([value,label]) => ({value,label}))};
}
// One physical line is one example. Refuse multiline cells instead of
// changing row numbers behind the preview.
function csvRow(line) {
  const row = [];
  let s = '', quoted = false, closed = false;
  const invalid = () => Error('Use CSV with one record per line and balanced quotes.');
  for (let i=0; i<line.length; i++) {
    const c = line[i];
    if (c === '\t') throw invalid();
    if (quoted) {
      if (c !== '"') s += c;
      else if (line[i+1] === '"') { s += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ',') {
      row.push(s); s = ''; closed = false;
    } else if (closed || (c === '"' && s)) throw invalid();
    else if (c === '"') quoted = true;
    else s += c;
  }
  if (quoted) throw invalid();
  row.push(s);
  return row;
}
const ROWS = 5000, COLUMNS = 26;
function check(rows) {
  if (rows.length < 3) throw Error('That list is too short. I need at least three rows.');
  if (rows.length > ROWS || rows.some((r) => r.length > COLUMNS)) throw Error('That list is too large for me. Up to 5,000 rows and 26 columns work.');
  if (rows.some((r) => r.some((v) => v.length > 1000))) throw Error('One cell has more than 1,000 letters. I can’t work with that.');
}
function table(text,csv=false) {
  if (typeof text !== 'string' || !text.trim() || text.length > 500000 || text.includes('\0')) throw Error('Paste a list first. Up to 500,000 letters work.');
  const rows = text.replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n').map((s) => csv ? csvRow(s) : s.split('\t'));
  check(rows);
  const width = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => Array.from({length:width},(_,i) => r[i] || ''));
}
module.exports = { table, check, infer, difference, compile, validate, prompt, ext, figure };
