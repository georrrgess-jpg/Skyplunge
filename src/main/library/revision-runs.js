'use strict';
// Word tracks text runs and paragraph marks separately. Deleting only the runs
// would leave a blank line after acceptance, and the reverse on rejection.
const { child, raw, inner, wrap, escape, words, check } = require('./revision-xml');

const tokens = (s) => s.match(/[\p{L}\p{M}\p{N}_]+|\s+|./gu) || [];

// Match words, punctuation and whitespace independently, with a bounded table.
// A long replacement still preserves the matching ends without quadratic cost.
function diff(before, after, budget) {
  if (before === after) return [['keep', before]];
  const a = tokens(before), b = tokens(after), edits = [];
  let i = 0, j = 0, n = a.length, m = b.length;
  const add = (op, s) => {
    if (!s) return;
    if (edits.at(-1)?.[0] === op) edits.at(-1)[1] += s;
    else edits.push([op, s]);
  };
  while (i < n && j < m && a[i] === b[j]) i++, j++;
  add('keep', a.slice(0, i).join(''));
  while (i < n && j < m && a[n - 1] === b[m - 1]) n--, m--;
  const width = m - j + 1, cells = width * (n - i + 1);
  if (i === n || j === m || cells > 200000 || cells > budget.left) {
    add('del', a.slice(i, n).join(''));
    add('ins', b.slice(j, m).join(''));
  } else {
    budget.left -= cells;
    const lengths = new Uint32Array(cells), at = (x, y) => (n - x) * width + m - y;
    for (let x = n - 1; x >= i; x--) {
      for (let y = m - 1; y >= j; y--) {
        const k = at(x, y);
        lengths[k] = a[x] === b[y] ? lengths[k - width - 1] + 1 : Math.max(lengths[k - 1], lengths[k - width]);
      }
    }
    while (i < n || j < m) {
      if (i < n && j < m && a[i] === b[j]) add('keep', a[i++]), j++;
      else if (i < n && (j === m || lengths[at(i + 1, j)] >= lengths[at(i, j + 1)])) add('del', a[i++]);
      else add('ins', b[j++]);
    }
  }
  add('keep', a.slice(n).join(''));
  return edits;
}

function runs(xml, node) {
  const result = [];
  let start = 0;
  for (const r of node.children) {
    if (r.name !== 'w:r') continue;
    const value = r.children.map((c) => {
      if (c.name === 'w:t') return c.text;
      if (c.name === 'w:tab') return '\t';
      if (c.name === 'w:cr' || c.name === 'w:br') return '\n';
      return '';
    }).join('');
    const format = raw(xml, child(r, 'w:rPr'));
    result.push({ start, end: start + value.length, node: r, format });
    start += value.length;
  }
  return result;
}

function formatted(xml, run, value, deleted) {
  const s = words(value, deleted);
  return run ? wrap(xml, run.node, run.format + s) : '<w:r>' + s + '</w:r>';
}

function marked(xml, props, mark) {
  if (!mark) return raw(xml, props);
  const format = child(props, 'w:rPr');
  const end = format ? wrap(xml, format, inner(xml, format) + mark) : '<w:rPr>' + mark + '</w:rPr>';
  if (!props) return '<w:pPr>' + end + '</w:pPr>';
  if (!format) return wrap(xml, props, inner(xml, props) + end);
  return xml.slice(props.start, format.start) + end + xml.slice(format.end, props.end);
}

// An explicit outline level works with plain-text imports too, where no
// Heading1 style exists. Keep the paragraph mark revision inside the same pPr.
function addedProps(change, mark = '') {
  const level = change.heading ? '<w:outlineLvl w:val="' + (change.heading - 1) + '"/>' : '';
  const revision = mark ? '<w:rPr>' + mark + '</w:rPr>' : '';
  return level || revision ? '<w:pPr>' + level + revision + '</w:pPr>' : '';
}

class Writer {
  constructor(doc) {
    this.xml = doc.xml;
    this.id = doc.maxId;
    this.date = new Date().toISOString().slice(0, 19) + 'Z';
    this.comments = [];
    this.commentBytes = 0;
    this.budget = { left: 8000000 };
  }

  // Word's reviewer filter can select a whole kind. The comment gives the
  // individual reason without changing the manuscript text.
  attrs(change) {
    check(++this.id < 2147483647);
    return `w:id="${this.id}" w:author="Bob [${escape(change.kind)}]" w:date="${this.date}"`;
  }

  note(change, body) {
    const attrs = this.attrs(change), id = this.id;
    const text = words(`[${change.kind}] ${change.reason}`);
    const comment = `<w:comment ${attrs}><w:p><w:r>${text}</w:r></w:p></w:comment>`;
    this.commentBytes += Buffer.byteLength(comment);
    check(this.commentBytes <= 16 << 20, 'These changes would need too many Word comments.');
    this.comments.push(comment);
    return `<w:commentRangeStart w:id="${id}"/>${body}<w:commentRangeEnd w:id="${id}"/><w:r><w:commentReference w:id="${id}"/></w:r>`;
  }

  // Walk runs once. Entire unchanged runs are copied as written. Insertions take
  // their formatting from the replaced text, including at a style boundary.
  rewrite(row, change, track, deleting = false) {
    const { xml } = this, { info, node } = row;
    const source = runs(xml, node), result = [];
    let index = 0, offset = 0, replaced;
    const script = diff(info.text, change?.text ?? info.text, this.budget);
    for (const [op, value] of script) {
      let piece = '';
      if (op === 'ins') {
        piece = formatted(xml, replaced || source[index] || source.at(-1), value, deleting);
      } else {
        const stop = offset + value.length;
        replaced = op === 'del' ? source[index] : undefined;
        while (offset < stop) {
          const r = source[index];
          check(r, 'This paragraph could not be matched to its Word formatting.');
          const end = Math.min(stop, r.end);
          if (op === 'keep' && !deleting && offset === r.start && end === r.end) piece += raw(xml, r.node);
          else if (end > offset && (track || op === 'keep')) piece += formatted(xml, r, info.text.slice(offset, end), deleting || op === 'del');
          offset = end;
          if (offset === r.end) index++;
        }
      }
      if (track && op !== 'keep') piece = `<w:${op} ${this.attrs(change)}>${piece}</w:${op}>`;
      result.push(piece);
    }
    return result.join('');
  }

  edit(row, change) {
    const { xml } = this;
    if (!change) return raw(xml, row.node);
    if (!change.text) return change.accepted ? '' : this.whole(row, 'del', change);
    const result = this.rewrite(row, change, !change.accepted);
    return wrap(xml, row.node, raw(xml, child(row.node, 'w:pPr')) + (change.accepted ? result : this.note(change, result)));
  }

  // A move is a paired paragraph deletion and insertion. Both sides have
  // independent revision IDs and the same reason and reviewer.
  whole(row, op, change, replacement) {
    const { xml } = this, node = row?.node, deleted = op === 'del';
    const mark = `<w:${op} ${this.attrs(change)}/>`;
    const props = node ? marked(xml, child(node, 'w:pPr'), mark) : addedProps(replacement || change, mark);
    const value = row ? this.rewrite(row, replacement, false, deleted)
      : `<w:r>${words(replacement?.text ?? change.text, deleted)}</w:r>`;
    let body = value ? `<w:${op} ${this.attrs(change)}>${value}</w:${op}>` : '';
    if (!deleted && replacement && !replacement.accepted) body = this.note(replacement, body);
    body = props + this.note(change, body);
    if (!node) return `<w:p>${body}</w:p>`;
    const paragraph = wrap(xml, node, body);
    if (deleted) return paragraph;
    // The original is still present in the review copy, so its paragraph ID
    // cannot occur a second time. Word assigns fresh IDs when it next saves.
    return paragraph.replace(/^<w:p\b[^>]*>/, (tag) => tag.replace(/\s+[\w.-]+:(?:paraId|textId)\s*=\s*(?:"[^"]*"|'[^']*')/g, ''));
  }

  insert(change) {
    return change.accepted ? `<w:p>${addedProps(change)}<w:r>${words(change.text)}</w:r></w:p>` : this.whole(null, 'ins', change);
  }
}

module.exports = { Writer, diff };
