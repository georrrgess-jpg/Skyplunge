'use strict';
// One list that is being filled in: what they typed, what follows from it for the other rows, and what is still open. Nothing
// is asked of anybody and nothing is written here; see ../parts/finish.js for the files, Excel and the page.
const { infer, validate } = require('./pattern');
const { headed, gaps, letters } = require('./list-file');
const { secretText, secretColumn } = require('../evidence/sensitive');

/** The first row where the rules that fit say different things. One that has nothing to say there leaves the row open. */
function asked(options) {
  for (let i=0;i<options[0].results.length;i++) {
    const choices = [...new Set(options.map((o) => o.results[i]).filter(Boolean))];
    if (choices.length > 1) return { i, choices:choices.slice(0,4) };
  }
  return null;
}
/** Of several ways to read the days of a column, the one that can read them all: 13/02 is no day in America. Other rules leave a row open where one of them has nothing to say. */
function widest(options) {
  if (options.some((o) => o.rule?.op !== 'date')) return;
  const all = options[0].results.map((_,i) => options.find((o) => o.results[i])?.results[i]);
  return options.find((o) => o.results.every((v,i) => (v || undefined) === (all[i] || undefined)));
}
/** A column that begins some days with the day and others with the month, such as 13/02 and 12/25. @returns one of each, or null */
function mixed(rows,rule) {
  if (rule?.op !== 'date') return null;
  let day, month;
  for (const row of rows) {
    const s = (row[rule.col] || '').trim(), [, a, b] = /^(\d{1,2})[-./](\d{1,2})[-./]\d{2,4}$/.exec(s) || [];
    if (a > 12 && b <= 12) day ??= s;
    if (b > 12 && a <= 12) month ??= s;
  }
  return day && month ? [day,month] : null;
}
class Filling {
  /** @param s { rows, heads?: is the first row the headings, target, name, typed: [[row, text]], ... } what else comes along is kept */
  constructor({ rows, heads, target, name = '', typed = [], rule = null, ...from }) {
    Object.assign(this,{ all:rows, from, rule, name });
    this.typed = new Map(typed);
    this.headings(heads ?? headed(rows),target);
  }
  /** Whether the first row is a heading. Rows are counted without it. */
  headings(on,target) {
    const was = this.heads;
    if (was !== undefined && was !== !!on) this.typed.clear();
    this.heads = !!on;
    this.rows = on ? this.all.slice(1) : this.all;
    this.names = this.all[0].map((s,i) => (on && s) || 'Column ' + letters(i + (this.from.left || 0)));
    this.open = gaps(this.all,on);
    // A list where somebody has filled in the first rows of a column and stopped has told already what is wanted.
    const begun = target === undefined && this.open.find((g) => g.begun);
    this.aim(target ?? (begun ? begun.col : this.open.find((g) => !g.have)?.col ?? this.names.length));
  }
  aim(col) {
    if (col !== this.names.length && !this.open.some((g) => g.col === col)) throw Error('Choose a new column or one with gaps.');
    if (this.target !== undefined && this.target !== col) this.typed.clear();
    this.target = col;
    this.rule = null;
  }
  /** What stands there already belongs to the examples, and stays. */
  had(i) { return this.rows[i]?.[this.target] || ''; }
  type(changes) {
    const next = new Map();
    if (!Array.isArray(changes) || changes.length > this.rows.length) throw Error('Check what you typed.');
    for (const { i,after } of changes) {
      if (!Number.isInteger(i) || !this.rows[i] || next.has(i) || typeof after !== 'string' || after.length > 1000 || /[\t\r\n]/.test(after)) throw Error('Check what you typed in row ' + (Number(i) + 1) + '.');
      if (this.had(i)) continue;
      if (after.trim()) next.set(i,after.trim());
    }
    this.typed = next;
    this.rule = null;
  }
  examples() {
    const out = [...this.typed].map(([i,after]) => ({ i,after }));
    for (let i=0;i<this.rows.length && out.length<40;i++) if (this.had(i)) out.push({ i,after:this.had(i) });
    return out.sort((a,b) => a.i-b.i);
  }
  /** Rules see the other columns only; a result must not follow from itself. */
  sight() { return this.rows.map((r) => r.map((s,j) => (j === this.target ? '' : s))); }
  options(edits) {
    const rows = this.sight(), fits = (list) => infer(rows,list,false,this.rule,this.names);
    if (edits.length < 2) return { options:[] };
    let options = fits(edits), alone = [];
    // One row that is written another way than the rest is theirs. With two of them it is the rule that is wrong.
    if (!options.length && edits.length > 2 && edits.length < 16) for (let k=edits.length-1;k>=0 && !options.length;k--) {
      const rest = edits.filter((_,j) => j !== k);
      options = fits(rest);
      if (options.length) alone = [edits[k].i];
    }
    return { options, alone };
  }
  /** @returns { cells: what stands in each row, by: 'typed' | 'had' | 'guess' | '', label, question, unknown, left: rows without a result } */
  look() {
    const edits = this.examples(), { options, alone = [] } = this.options(edits);
    const question = options.length > 1 ? asked(options) : null, one = !question && options.length > 1 && widest(options), told = one ? [one] : options, first = told[0];
    const cells = this.rows.map((_,i) => {
      if (this.had(i)) return [this.had(i),'had'];
      if (this.typed.has(i)) return [this.typed.get(i),'typed'];
      // Where two rules say different things, neither is shown before they have chosen.
      const v = first && told.every((o) => o.results[i] === first.results[i]) ? first.results[i] : '';
      return v ? [v,'guess'] : ['',''];
    });
    const left = first && !question ? cells.flatMap(([v],i) => (v ? [] : [i])) : [];
    const count = cells.filter(([,by]) => by === 'guess').length;
    return { cells, count, left, label:first && !question ? first.label : '', alone, mixed:left.length ? mixed(this.rows,first.rule) : null, examples:edits.length,
      question, unknown:edits.length > 1 && !first, helped:!!this.rule };
  }
  /** The examples as they would go to OpenAI, or null when something in them is private. */
  share() {
    const list = this.examples().slice(0,6).map(({ i,after }) => ({ row:this.sight()[i],answer:after }));
    const secret = this.names.some(secretColumn) || list.some(({ row,answer }) => secretText([...row,answer].join('\t')) || row.some(secretColumn));
    return !secret && list.length > 1 && JSON.stringify(list).length < 8000 ? list : null;
  }
  /** A rule that the model has found counts only if it gives exactly what they typed. */
  help(rule) {
    const good = validate(rule,this.names.length);
    this.rule = good && infer(this.sight(),this.examples(),false,good,this.names).length ? good : null;
    return !!this.rule;
  }
  /** What is to be written: Map of row → text, without what stood there before */
  result() {
    const out = new Map();
    this.look().cells.forEach(([v,by],i) => { if (v && by !== 'had') out.set(i,v); });
    return out;
  }
  title() { return this.heads ? (this.target < this.names.length ? this.names[this.target] : this.name.trim() || 'New column') : ''; }
  save() { return { rows:this.all, heads:this.heads, target:this.target, name:this.name, typed:[...this.typed], rule:this.rule, ...this.from }; }
}
module.exports = { Filling };
