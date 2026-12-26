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
function describe(r) {
  const c = letters(r.col);
  switch (r.op) {
    case 'case': return ({upper:'Uppercase',lower:'Lowercase',title:'Title case',trim:'Clean spaces',initials:'Initials'})[r.mode] + ' · ' + c;
    case 'join': return 'Join ' + r.cols.map(letters).join(' + ') + ' with ' + (r.sep === ' ' ? 'a space' : r.sep ? '“'+r.sep+'”' : 'no separator');
    case 'split': return 'Split ' + c + ' at ' + (r.sep === ' ' ? 'spaces' : '“' + r.sep + '”') + ' · take ' + (r.part === -1 ? 'last' : 'part ' + (r.part + 1));
    case 'date': return c + ' · ' + r.from + ' → ' + [...r.to].join(r.sep);
    case 'lookup': return 'Find ' + c + ' in ' + letters(r.key) + ' · return ' + letters(r.value);
    case 'number': return 'Number by ' + r.step + ' · start at ' + r.start;
    case 'move': return Object.entries(r.types).map(([k,v]) => '.' + k + ' → ' + v).join(' · ');
    case 'replace': return 'Replace “' + r.find + '” with “' + r.text + '” in ' + c;
    case 'slice': return 'Take ' + r.length + ' characters from ' + c + ' starting at ' + (r.start + 1);
    case 'wrap': return r.prefix + '[' + c + ']' + r.suffix;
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
function infer(rows,edits,folder=false,model) {
  if (edits.length < 2) return [];
  const out = [];
  for (const rule of model ? [model] : guesses(rows,edits,folder)) {
    const calc = compile(rule,rows);
    if (!edits.every((e) => calc(e.i) === e.after)) continue;
    const results = rows.map((_,i) => {
      const s = calc(i);
      return typeof s === 'string' && s.trim() && s.length <= 1000 && !/[\r\n\t]/.test(s) ? s : null;
    });
    if (out.some((o) => o.results.every((v,i) => v === results[i]))) continue;
    out.push({rule,results,label:describe(rule)});
    if (out.length > 32) throw Error('Too many possible rules. Add another example or use fewer columns.');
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
function table(text,csv=false) {
  if (typeof text !== 'string' || !text.trim() || text.length > 500000 || text.includes('\0')) throw Error('Paste up to 500,000 characters of plain text.');
  const rows = text.replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n').map((s) => csv ? csvRow(s) : s.split('\t'));
  if (rows.length < 3 || rows.length > 2000 || rows.some((r) => r.length > 12 || r.some((v) => v.length > 1000))) throw Error('Use 3 to 2,000 rows, up to 12 columns and 1,000 characters per cell.');
  const width = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => Array.from({length:width},(_,i) => r[i] || ''));
}
module.exports = { table, infer, difference, compile, validate, prompt, ext };
