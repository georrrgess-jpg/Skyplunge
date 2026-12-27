'use strict';
// Validate the full request before writing. Paragraph IDs are positions in one
// source snapshot, even when that snapshot contains identical sentences.
const { check, escape } = require('./revision-xml');
const { Writer } = require('./revision-runs');

const badId = 'A paragraph was missing or used twice. Read the source again.';
const badOrder = 'The new order must contain every original paragraph ID exactly once.';
const protectedText = 'This paragraph is protected and cannot be changed safely.';
const unsafeMove = 'The new order crosses a protected paragraph, list or layout boundary.';

// A longest increasing subsequence is the set we can leave in place. Swapping
// two chapters should not result in a revision of every paragraph that follows.
function retained(sequence) {
  const ends = [], previous = new Map();
  for (const row of sequence) {
    let low = 0, high = ends.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (ends[middle].index < row.index) low = middle + 1;
      else high = middle;
    }
    previous.set(row, ends[low - 1]);
    ends[low] = row;
  }
  const keep = new Set();
  for (let row = ends.at(-1); row; row = previous.get(row)) keep.add(row);
  return keep;
}

function plan(rows, edits, options) {
  check(Array.isArray(edits) && edits.length <= 50000, 'A list of paragraph edits is required.');
  const byId = new Map(rows.map((p) => [p.info.id, p])), revised = new Map(), added = new Map();
  const groups = options.acceptKinds ?? [];
  check(Array.isArray(groups) && groups.every((g) => typeof g === 'string'), 'Choose the groups of changes to accept.');
  const kinds = new Set(groups), override = options.allowProtected === true;
  const editable = (p) => !p.hard && (!p.info.protected || override);
  let accepted = 0, changes = 0, length = 0;
  function change(kind, reason, text) {
    check(typeof kind === 'string' && kind.trim() && kind.length <= 128 && !/[\r\n\t]/.test(kind) &&
      typeof reason === 'string' && reason.trim() && reason.length <= 4096, 'Each change needs a short group and reason.');
    escape(kind);
    escape(reason);
    length += reason.length + kind.length + (text?.length || 0);
    check(length <= 4 << 20, 'These edits are too large for one review copy.');
    const approved = kinds.has(kind);
    changes++;
    if (approved) accepted++;
    return { kind, reason: reason.replace(/\r\n?/g, '\n'), text, accepted: approved };
  }

  const seen = new Set();
  for (const e of edits) {
    check(e && typeof e.text === 'string' && e.text.length <= 250000, 'Each edit needs the new paragraph text.');
    const text = e.text.replace(/\r\n?/g, '\n');
    escape(text);
    if (Object.hasOwn(e, 'afterId')) {
      const anchor = e.afterId === null ? null : byId.get(e.afterId);
      check(anchor !== undefined && e.id == null && text, badId);
      check(!anchor || (editable(anchor) && !anchor.openRange), protectedText);
      if (!added.has(anchor)) added.set(anchor, []);
      const heading = e.heading ?? 0;
      check(Number.isInteger(heading) && heading >= 0 && heading <= 9, 'Choose a valid Word heading level.');
      added.get(anchor).push({ ...change(e.kind ?? 'addition', e.reason ?? 'Add a paragraph.', text), heading });
    } else {
      const row = byId.get(e.id);
      check(row && !seen.has(row), badId);
      seen.add(row);
      check(editable(row), protectedText);
      if (text === row.info.text && text) continue;
      check(text || !row.numbered, 'Removing a numbered paragraph could change later references.');
      revised.set(row, change(e.kind ?? (text ? 'edit' : 'removal'), e.reason ?? (text ? 'Revise the wording.' : 'Remove a paragraph.'), text));
    }
  }

  const order = options.order ?? rows.map((r) => r.info.id);
  check(Array.isArray(order) && order.length === rows.length && new Set(order).size === rows.length && order.every((id) => byId.has(id)), badOrder);
  const target = order.map((id) => byId.get(id)), rank = new Map(rows.map((p, i) => [p, i]));
  const blocks = [];
  let move;
  for (let i = 0; i < rows.length; i++) {
    if (target[i] === rows[i]) continue;
    move ||= change(options.orderKind ?? 'order', options.orderReason ?? 'Move this paragraph into the requested reading order.');
    // Even a paragraph that stays at its index can be a boundary. Check every
    // position in each permutation, including section breaks with no text.
    let end = i;
    for (let k = i; k <= end; k++) {
      const p = rows[k];
      check(editable(p) && !p.numbered && p.index === rows[i].index + k - i, unsafeMove);
      end = Math.max(end, rank.get(target[k]));
      check(end < rows.length, unsafeMove);
    }
    blocks.push([i, end]);
    i = end;
  }

  // Calculate both expected views independently of XML generation. A revision
  // that looks right but cannot be rejected back to the original must fail.
  function expected(final) {
    const visible = (c) => final || c.accepted;
    const result = [];
    const additions = (p) => {
      for (const c of added.get(p) || []) if (visible(c)) result.push({ text: c.text, heading: c.heading });
    };
    additions(null);
    for (const row of move && visible(move) ? target : rows) {
      const e = revised.get(row);
      if (!e || !visible(e)) result.push({ row, text: row.info.text });
      else if (e.text) result.push({ row, text: e.text });
      additions(row);
    }
    return result;
  }
  return { rows, revised, added, target, blocks, move, changes, accepted, expected };
}

function render(doc, plan) {
  const { rows, revised, added, target, blocks, move } = plan, writer = new Writer(doc);
  const insertions = (p) => (added.get(p) || []).map((c) => writer.insert(c)).join('');
  const normal = (p) => writer.edit(p, revised.get(p)) + insertions(p);
  const moved = (p, op) => {
    const before = op === 'del', edit = revised.get(p);
    let s = '';
    if (edit?.text === '') s = before ? writer.edit(p, edit) : '';
    else s = writer.whole(p, op, move, before && !edit?.accepted ? undefined : edit);
    for (const c of added.get(p) || []) {
      if (c.accepted) s += writer.whole(null, op, move, c);
      else if (!before) s += writer.insert(c);
    }
    return s;
  };
  const slots = new Map();
  for (const [start, end] of blocks) {
    if (move.accepted) {
      for (let i = start; i <= end; i++) slots.set(rows[i], normal(target[i]));
      continue;
    }
    const keep = retained(target.slice(start, end + 1));
    let next = start;
    for (let i = start; i <= end; i++) {
      let piece = '';
      if (!keep.has(rows[i])) piece = moved(rows[i], 'del');
      else {
        while (target[next] !== rows[i]) piece += moved(target[next++], 'ins');
        piece += normal(target[next++]);
      }
      if (i === end) while (next <= end) piece += moved(target[next++], 'ins');
      slots.set(rows[i], piece);
    }
  }
  const { xml, body } = doc;
  check(!body.self, 'This document has no editable body.');
  const pieces = [xml.slice(0, body.from), insertions(null)];
  let at = body.from, size = 0;
  for (const row of rows) {
    if (!slots.has(row) && !revised.has(row) && !added.has(row)) continue;
    const piece = slots.get(row) ?? normal(row);
    size += piece.length;
    check(size <= 16 << 20, 'These revisions are too large for one Word copy.');
    pieces.push(xml.slice(at, row.node.start), piece);
    at = row.node.end;
  }
  pieces.push(xml.slice(at));
  return { xml: pieces.join(''), comments: writer.comments };
}

module.exports = { plan, render };
