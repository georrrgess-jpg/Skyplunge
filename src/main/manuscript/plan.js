'use strict';
// Scope each assignment before calculating price. A chapter can be many
// thousands of words, or even one long paragraph pasted from another program.
const { cut, count, numbers, refs, qualifiers, sameValues } = require('./map');
const { secretText } = require('../evidence/sensitive');

const TASKS = {
  consistent: 'Unify names, definitions, spelling, heading conventions and tone. Use the dominant usage in the map.',
  terminology: 'Use a single term for each concept, preserving distinct meanings. Follow the glossary and the requested choice.',
  spelling: 'Fix spelling, respecting names and the dominant regional spelling.',
  headings: 'Make only heading text and capitalization consistent. Keep section labels and numbering intact.',
  tone: 'Match the dominant style and voice in this manuscript.',
  shorten: 'Condense to the assigned total word count, keeping every fact, qualification and citation. Remove repetition first.',
  fact: 'Incorporate only the supplied fact everywhere relevant, replacing superseded statements. Do not add it in unrelated places.',
  contradictions: 'Compare statements for conflicting facts, scope, dates, definitions or obligations. Report both locations. Do not assume which is right.',
  order: 'Identify prerequisites and a better chapter sequence. Keep all original content.',
  chapter: 'Collect facts, constraints and stylistic cues for the requested missing chapter.',
  brief: 'Extract the evidence, decisions, risks and actions a manager needs. Keep the most important figures and their qualifications.',
};
const KINDS = ['terminology','spelling','headings','tone'];
const ANALYSIS = new Set(['contradictions','brief','chapter','order']);
const SIZE = 8400;
const safe = (s) => typeof s === 'string' && !secretText(s);
const editable = (p, spec) => !p.hard && (!p.lock || (spec.allowProtected && /^(?:legal text|quotation|formula|table)$/i.test(p.lock)));
const canEdit = (p, spec) => editable(p, spec) && !ANALYSIS.has(spec.job) && (spec.job !== 'headings' || p.level > 0);

function settings(map, options = {}) {
  const { job, request = '', target, anchor } = options;
  if (!Object.hasOwn(TASKS, job)) throw Error('Choose a job first.');
  if (!safe(request) || request.length > 1200) throw Error('Use a short instruction without private values.');
  if (['fact','chapter'].includes(job) && !request.trim()) throw Error('Describe what you want to add.');
  const spec = { job, request: request.trim(), allowProtected: options.allowProtected === true };
  if (job === 'shorten') {
    const locked = map.ps.reduce((n,p) => n + (editable(p, spec) ? 0 : p.n), 0);
    if (!Number.isInteger(target) || target < 1 || target >= map.summary.words || target <= locked)
      throw Error('Choose a length above the ' + locked.toLocaleString() + ' protected words and below the current total.');
    spec.target = target;
    spec.ratio = (target - locked) / (map.summary.words - locked);
  }
  if (job === 'chapter') {
    if (!Number.isInteger(anchor) || anchor < -1 || anchor >= map.chapters.length) throw Error('Choose a place for the chapter.');
    let i = map.chapters[anchor]?.end ?? -1;
    while (i >= 0 && i > map.chapters[anchor].i && !map.ps[i].text.trim()) i--;
    if (i !== -1 && !editable(map.ps[i],spec)) throw Error('That chapter ends in protected content. Choose a different insertion point.');
    spec.after = i;
    spec.anchor = anchor;
  }
  if (job === 'order') {
    if (map.chapters.length < 2) throw Error('I need two or more sections to suggest a different order.');
    // A move cannot cross a protected section. Check for at least one
    // adjacent pair that can change places before estimating a paid job.
    const movable = map.chapters.map((ch) => map.ps.slice(ch.i, ch.end + 1).every((p) => !p.numbered && editable(p, spec)));
    if (!movable.some((yes, i) => yes && movable[i + 1])) throw Error('Protected sections prevent every move. No request was sent.');
  }
  return spec;
}

function split(map, spec) {
  const tasks = [];
  let task;
  for (const p of map.ps) {
    if (!p.text.trim()) continue;
    let from = 0;
    while (from < p.text.length) {
      let end = Math.min(p.text.length, from + SIZE);
      if (end < p.text.length) {
        const space = p.text.lastIndexOf(' ', end - 1);
        if (space > from + SIZE * 0.7) end = space + 1;
        else if (/[\ud800-\udbff]/.test(p.text[end - 1])) end--;
      }
      if (!task || task.chapter !== p.chapter || task.rows.length >= 72 || task.chars + end - from > SIZE) {
        task = { chapter: p.chapter, rows: [], chars: 0, locked: 0, words: 0 };
        tasks.push(task);
      }
      const part = p.text.slice(from, end), n = count(part);
      const id = from || end !== p.text.length ? p.id + '@' + from : p.id;
      task.rows.push({ id, i: p.i, from, end });
      task.chars += part.length;
      task.words += n;
      if (!editable(p, spec)) task.locked += n;
      from = end;
    }
  }
  let left = 0, assigned = 0;
  if (spec.job === 'shorten') {
    for (const t of tasks) {
      left += t.words - t.locked;
      t.target = t.locked + Math.round(left * spec.ratio) - assigned;
      assigned += t.target - t.locked;
    }
  }
  return tasks;
}

const visible = (p) => !p || p.lock === 'Private value' ? '' : p.text;
const summary = (map, near) => {
  const chosen = (rows, n) => rows.length <= n ? rows : [...rows.slice(0, n / 2), ...rows.slice(-n / 2)];
  const titles = chosen(map.chapters, 18).map((c) => [map.ps[c.i].chapter, cut(visible(map.ps[c.i]) ? c.label : '', 65)]);
  const nearRows = (rows) => rows.filter((r) => near.has(r.i) || near.has(r.j));
  const hits = [...new Set([...nearRows(map.conflicts), ...map.conflicts.slice(0, 4)])].slice(0, 8);
  return {
    outline: titles, style: map.style,
    terms: map.terms.slice(0, 15).map((r) => [r.label, cut(r.meaning, 75)]),
    recurring: map.numbers.filter((r) => r.locations.length > 1).slice(0, 12).map((r) => [r.label, r.locations.slice(0, 3).map((i) => map.ps[i].id)]),
    conflicts: hits.map((r) => [map.ps[r.i].id, cut(r.left, 110), map.ps[r.j].id, cut(r.right, 110)]),
    claims: chosen(map.claims, 6).map((r) => [map.ps[r.i].id, cut(r.label, 90)]),
    references: chosen(map.references, 4).map((r) => cut(r.label, 55)),
    figures: chosen(map.figures, 4).map((r) => cut(r.label, 55)),
  };
};

function neighbor(map, row, step) {
  let i = row.i, out = '', p = map.ps[i];
  const start = step < 0;
  const take = (s) => start ? s.slice(-680) : s.slice(0, 680);
  out = take(start ? visible(p).slice(0,row.from) : visible(p).slice(row.end));
  for (let n = 0; n < 10 && out.length < 620; n++) {
    p = map.ps[i += step];
    if (!p || Math.abs(p.page - map.ps[row.i].page) > 1 || Math.abs(p.chapter - map.ps[row.i].chapter) > 1) break;
    const text = take(visible(p).trim());
    if (text) out = take(start ? text + '\n' + out : out + '\n' + text);
  }
  return out.trim();
}

function packet(map, task, spec) {
  const rows = task.rows.map((r) => {
    const p = map.ps[r.i];
    return { id: r.id, heading: p.level, editable: !!canEdit(p,spec), text: visible(p).slice(r.from,r.end) };
  });
  return {
    chapter: task.chapter, targetWords: task.target, map: summary(map, new Set(task.rows.map((r) => r.i))),
    before: neighbor(map, task.rows[0], -1), rows, after: neighbor(map, task.rows.at(-1), 1),
  };
}

// An edit can address an assigned range only. Verify the source facts in
// addition to asking the model to check them, including "may" versus "must".
function validChange(before, text, spec) {
  if (!safe(text) || !text.trim() || text.length > Math.max(1200, before.length * 3) || /[\r\n\t]/.test(before + text)) return false;
  if (!sameValues(refs(before), refs(text))) return false;
  if (!sameValues(qualifiers(before),qualifiers(text))) {
    // A price update alone cannot remove a prohibition. Require the new
    // qualification and its predicate in the user's supplied fact.
    const supplied = spec.request?.toLowerCase() || '';
    const clauses = text.toLowerCase().match(/\b(?:not|never|no|only|except|unless|must|may|shall|cannot|at least|at most|more than|less than)\s+(?:not\s+)?[\p{L}\p{N}]+/gu) || [];
    if (spec.job !== 'fact' || !clauses.length || !clauses.every((s) => supplied.includes(s))) return false;
  }
  if (spec.job === 'fact') {
    const prior = numbers(before), next = numbers(text), supplied = new Set(numbers(spec.request));
    const added = next.filter((v) => !prior.includes(v));
    const removed = prior.filter((v) => !next.includes(v));
    return added.every((v) => supplied.has(v)) && removed.length <= added.length;
  }
  return sameValues(numbers(before), numbers(text)) && (spec.job !== 'shorten' || count(text) <= count(before));
}

function notes(map, result) {
  const list = [];
  for (const item of Array.isArray(result.issues) ? result.issues.slice(0, 24) : []) {
    if (!safe(item?.reason) || !item.reason.trim()) continue;
    const index = (id) => {
      if (typeof id !== 'string') return -1;
      const plain = id.split('@')[0];
      const i = Number(plain.slice(1)) - 1;
      return map.ps[i]?.id === plain ? i : map.ps.findIndex((p) => p.id === plain);
    };
    const i = index(item.id), j = index(item.other);
    if (i >= 0) list.push({ i, ...(j >= 0 && j !== i ? { j } : {}), reason: cut(item.reason, 460) });
  }
  return list;
}

function checked(map, task, spec, result) {
  if (!safe(result?.summary) || !result.summary.trim() || (!ANALYSIS.has(spec.job) && !Array.isArray(result.edits))) throw Error('The chapter reply was incomplete. Resume to retry this part.');
  const edits = [], seen = new Set(), issues = notes(map, result);
  let skipped = 0;
  for (const change of Array.isArray(result.edits) ? result.edits : []) {
    const row = task.rows.find((r) => r.id === change?.id), p = row && map.ps[row.i];
    if (!row || seen.has(row.id) || !canEdit(p,spec) || !safe(change.reason) || !change.reason.trim()) { skipped++; continue; }
    const before = p.text.slice(row.from,row.end);
    if (before === change.text) continue;
    if (!validChange(before, change.text, spec)) {
      skipped++;
      issues.push({ i: row.i, reason: 'I left this suggestion out. Check the facts, references and length here.' });
      continue;
    }
    const kind = spec.job === 'consistent' && KINDS.includes(change.kind) ? change.kind : spec.job;
    seen.add(row.id);
    edits.push({ ...row, kind, text: change.text, reason: cut(change.reason, 360) });
  }
  return { summary: cut(result.summary.trim(), 440), edits, issues, skipped };
}

function merge(map, parts) {
  const byId = new Map();
  for (const { edits } of parts) for (const e of edits) {
    const p = map.ps[e.i];
    if (!byId.has(p.id)) byId.set(p.id, { id: p.id, i: e.i, kind: e.kind, reason: e.reason, ranges: [] });
    byId.get(p.id).ranges.push(e);
  }
  return [...byId.values()].map(({ ranges, ...edit }) => {
    const original = map.ps[edit.i].text, offsets = [];
    let text = '', at = 0;
    for (const e of ranges.sort((a,b) => a.from - b.from)) {
      const space = e.end < original.length && /\s/.test(original[e.end - 1]) && !/\s$/.test(e.text) ? ' ' : '';
      text += original.slice(at,e.from) + e.text + space;
      at = e.end;
      offsets.push({ end:at, revised:text.length });
    }
    // Word accepts one paragraph replacement at a time. A spelling decision
    // must not silently accept a tone change in a second slice of that row.
    if (ranges.length > 1) {
      if (ranges.some((r) => r.kind !== edit.kind)) edit.kind = 'mixed';
      const room = Math.floor(4096 / ranges.length) - 3;
      edit.reason = ranges.map((r) => cut(r.kind + ' — ' + r.reason,room)).join(' · ');
    }
    return { ...edit, text: text + original.slice(at), offsets };
  });
}

function finish(map, spec, parts, result) {
  const edits = merge(map, parts);
  if (!safe(result?.summary) || !result.summary.trim()) throw Error('The final review was incomplete. Resume to finish it.');
  const reason = cut(result.summary, 480);
  if (spec.job === 'chapter' || spec.job === 'brief') {
    if (!safe(result.draft) || !result.draft.trim() || result.draft.length > 20000) throw Error('The draft was incomplete. Resume to finish it.');
    const i = spec.job === 'brief' ? -1 : spec.after;
    edits.push({ i, afterId: map.ps[i]?.id ?? null, text: result.draft.trim(), reason, kind: spec.job });
  }
  if (spec.job === 'order') {
    const order = result.order;
    if (!Array.isArray(order) || order.length !== map.chapters.length || new Set(order).size !== order.length ||
        order.some((k) => !Number.isInteger(k) || !map.chapters[k])) throw Error('The order omitted or repeated a chapter. Resume to try again.');
    const next = order.flatMap((k) => map.ps.slice(map.chapters[k].i, map.chapters[k].end + 1));
    if (next.some((p, i) => p.i !== i)) {
      let far = -1;
      const blocked = order.some((k,i) => {
        far = Math.max(far,k);
        return (far > i || i !== k) && map.ps.slice(map.chapters[i].i, map.chapters[i].end + 1).some((p) => p.numbered || !editable(p,spec));
      });
      if (blocked) {
        return { edits, summary: 'I left the order unchanged because the proposed move includes protected passages.', issues: notes(map,result) };
      }
      edits.push({ kind: 'order', order, reason, text: order.map((k) => map.chapters[k].label).join('\n') });
    }
  }
  return { edits, summary: reason, issues: notes(map,result) };
}

function revision(map, edits) {
  const changes = [], ids = [];
  for (const edit of edits) {
    const { id, kind, text, reason, afterId, order } = edit;
    if (kind === 'order') {
      for (const k of order) for (let i = map.chapters[k].i; i <= map.chapters[k].end; i++) ids.push(map.ps[i].id);
    } else if (id) changes.push({ id, kind, text, reason });
    else {
      const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      lines.forEach((line,i) => changes.push({ afterId, kind, text:line, reason, heading:i === 0 ? 1 : 0 }));
    }
  }
  return { changes, order: ids.length ? ids : undefined };
}

function projected(map, edits) {
  const { changes, order } = revision(map, edits);
  const byId = new Map(map.ps.map((p) => [p.id, { id: p.id, page: map.summary.estimated ? 1 : p.page,
    heading: p.level, hard: p.hard, numbered: p.numbered, text: p.text, protection: p.lock }]));
  const insertions = new Map();
  let n = 0;
  for (const e of changes) {
    if (e.id) byId.get(e.id).text = e.text;
    else {
      if (!insertions.has(e.afterId)) insertions.set(e.afterId, []);
      insertions.get(e.afterId).push({ id: 'new' + (++n), page: byId.get(e.afterId)?.page || 1, text: e.text, heading:e.heading });
    }
  }
  return [null, ...(order || byId.keys())].flatMap((id) => [...(id ? [byId.get(id)] : []), ...(insertions.get(id) || [])]);
}

module.exports = { TASKS, ANALYSIS, editable, settings, split, summary, packet, checked, notes, merge, finish, revision, projected, visible };
