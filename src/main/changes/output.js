'use strict';
// Apply choices to the captured versions. No renderer or model text is ever
// accepted as an edit, destination, recipient or new instruction.
const path = require('node:path');
const fs = require('node:fs/promises');
const { make } = require('../rules/pages');
const { publish, saveNew } = require('../save-once');
const { safeStat, safeParent } = require('../evidence/local');
const { current } = require('./read');
const { legible } = require('../outside');
const { secretText } = require('../evidence/sensitive');

function selected(result, omit) {
  if (!Array.isArray(omit) || omit.length > result.changes.length ||
      omit.some((n) => !Number.isInteger(n) || !result.changes[n - 1])) throw Error('Something changed. Look at the changes once more.');
  return new Set(omit);
}

function decide(result, omit) {
  const skipped = selected(result, omit), order = [], restore = [];
  for (const row of result.rows) {
    const keep = row.parts.some((p) => skipped.has(p.n));
    const included = row.a && row.b || (row.a ? keep : !keep);
    const text = row.parts.map((p) => skipped.has(p.n) ? p.a : p.b).join('');
    const item = { row, text, included: !!included, skipped };
    if (row.move && skipped.has(row.move.n)) restore.push(item);
    else order.push(item);
  }
  // A declined move belongs back beside its original neighbours. Accepting a
  // wording change in that same paragraph remains an independent decision.
  for (const item of restore.sort((a, b) => a.row.a.index - b.row.a.index)) {
    const at = order.findIndex(({ row }) => row.a?.index > item.row.a.index && !row.moved);
    order.splice(at < 0 ? order.length : at, 0, item);
  }
  return order;
}

const short = (s, n = 110) => {
  const cleaned = legible(s).replace(/\s+/g, ' ').trim();
  return cleaned.length > n ? cleaned.slice(0, n - 1).trim() + '…' : cleaned;
};
function draft(result, omit) {
  const skipped = selected(result, omit);
  const focus = skipped.size ? result.changes.filter((c) => skipped.has(c.n)) : result.changes;
  const lines = focus.slice(0, 5).map((c) => {
    const loc = short(c.where, 80) + (c.column ? ' · ' + short(c.column, 40) : '');
    const row = result.rows[c.row];
    if (row.a?.sensitive || row.b?.sensitive || secretText(loc) || secretText((row.a?.text || '') + '\n' + (row.b?.text || ''))) {
      const line = (row.b || row.a).sheetRow;
      return 'Could we review change ' + c.n + (line ? ' in row ' + line : '') + ' together?';
    }
    const a = short(c.a), b = short(c.b);
    const question = c.doubt ? 'Could you confirm the original wording? The scan is unclear.' :
      c.kind === 'moved' ? 'Was moving this from ' + a + ' intentional?' :
      c.kind === 'layout' ? 'Could you confirm the formatting change?' :
      !a ? 'Could you clarify the addition of “' + b + '”?' :
      !b ? 'Could you clarify why “' + a + '” was removed?' :
      'Could you clarify the change from “' + a + '” to “' + b + '”?';
    return loc + ' — ' + question;
  });
  return 'Subject: A question about the revised version\n\nHello,\n\nThank you for sending the update. I’ve compared the two versions and would appreciate your help with ' +
    (lines.length === 1 ? 'one detail.' : 'a few details.') + '\n\n' +
    lines.map((s) => '• ' + s).join('\n') + (skipped.size ? '\n\nCould we keep the earlier version of ' +
      (skipped.size === 1 ? 'that point' : 'those points') + ' for now?' : '') + '\n\nThanks for taking a look.\n\nBest regards,';
}

// A portable reading copy for scans, tables and other formats where the Word
// engine cannot preserve the source. Only literal runs, no fields or links.
const escape = (s) => s.replace(/[\p{Cc}\p{Cs}\ufffe\uffff]/gu, ' ').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const run = (text, props = '') => '<w:r><w:rPr>' + props + '</w:rPr>' +
  text.split('\n').map((s) => '<w:t xml:space="preserve">' + escape(s) + '</w:t>').join('<w:br/>') + '</w:r>';
const para = (xml) => '<w:p>' + xml + '</w:p>';
const heading = (s) => para(run(s, '<w:b/><w:sz w:val="32"/><w:color w:val="234876"/>'));
function marked(result, omit) {
  const skip = selected(result, omit);
  const body = [heading('The new version with your decisions'), para(run('A copy to read, with the changes marked. It does not look like the original. The numbers belong to the list at the end.'))];
  for (const { row, included } of decide(result, omit)) {
    if (!included) continue;
    const references = [row.move, ...row.parts].filter((p) => p?.n).map((p) => p.n);
    const note = [references.length ? '[' + references.join(', ') + ']' : '', (row.a?.doubt || row.b?.doubt) ? 'Hard to read in the scan' : ''].filter(Boolean).join(' ');
    body.push(para((note ? run(note + '  ', '<w:b/><w:color w:val="6054AC"/>') : '') +
      row.parts.map((p) => run(skip.has(p.n) ? p.a : p.b, p.n ? '<w:shd w:fill="' + (skip.has(p.n) ? 'FFE4B6' : 'CBF1E1') + '"/>' : '')).join('')));
  }
  body.push(heading('Every change, one by one'));
  for (const c of result.changes) {
    const title = [c.n + '. ' + (skip.has(c.n) ? 'Kept as it was' : 'Taken over'), c.label, c.where, c.column, c.doubt && 'Hard to read in the scan'].filter(Boolean);
    body.push(para(run(title.join(' · ') + '\n', '<w:b/>') + run(c.a || '∅', '<w:color w:val="9D304B"/>') + run(' → ') + run(c.b || '∅', '<w:color w:val="10644B"/>')));
  }
  return make({
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body.join('') + '</w:body></w:document>',
  });
}

const unsupported = () => { throw Error('I can’t put these changes into the original without spoiling it. Take the copy to read instead.'); };
function operations(doc, result, omit) {
  const paragraphs = doc.paragraphs.filter((p) => p.text.trim());
  const order = [], edits = [];
  // The search reader gives a table row a single line, while Word gives
  // every cell paragraph its own ID. Match the exact sequence before editing
  // anything. Footnotes live outside the body and have no body paragraph ID.
  const byIndex = new Map(), clean = (s) => s.replace(/\s+/g, ' ').trim();
  let at = 0;
  for (const p of result.rows.map((r) => r.a).filter(Boolean).sort((a,b) => a.index - b.index)) {
    if (p.where === 'Footnotes') continue;
    if (p.tableRow) {
      const target = clean(p.text.replace(/\|/g, ' ')), cells = [];
      let joined = '';
      while (joined.length < target.length && paragraphs[at]?.protection === 'table') {
        const cell = paragraphs[at++];
        cells.push(cell);
        joined += (joined ? ' ' : '') + clean(cell.text);
      }
      if (joined !== target || !cells.length) unsupported();
      byIndex.set(p.index, cells);
    } else {
      const paragraph = paragraphs[at++];
      if (!paragraph || paragraph.text !== p.text) unsupported();
      byIndex.set(p.index, [paragraph]);
    }
  }
  if (at !== paragraphs.length) unsupported();
  let anchor;
  for (const { row, text, included, skipped } of decide(result, omit)) {
    const accepted = row.parts.filter((p) => p.n && !skipped.has(p.n));
    if (row.a?.where === 'Footnotes' || row.b?.where === 'Footnotes') {
      if (accepted.length || row.moved || !row.a || !row.b) unsupported();
      continue;
    }
    const kind = accepted[0]?.kind || 'words';
    const reason = 'Two versions compared · ' + accepted.map((p) => '#' + p.n + ' ' + result.changes[p.n - 1].label).join(', ').slice(0, 180);
    if (!row.a) {
      if (included && (anchor?.protected || row.b.tableRow)) unsupported();
      if (included) edits.push({ afterId: anchor?.id ?? null, text, kind, reason });
      continue;
    }
    const group = byIndex.get(row.a.index), original = group[0];
    for (const p of group) order.push(p.id);
    anchor = group.at(-1);
    if (row.a.tableRow || row.b?.tableRow) {
      if (accepted.length || row.moved || !included) unsupported();
      continue;
    }
    if (accepted.some((p) => p.kind === 'layout' && p.a === p.b)) unsupported();
    if (included && text === original.text) continue;
    if (!accepted.length || original.protected || (!text && original.numbered)) unsupported();
    edits.push({ id: original.id, text: included ? text : '', kind, reason });
  }
  if (order.length !== paragraphs.length || new Set(order).size !== order.length) unsupported();
  const moved = order.some((id, i) => id !== paragraphs[i].id);
  if (moved) {
    if (paragraphs.some((p) => p.protected || p.numbered)) unsupported();
    let i = 0;
    return { edits, order: doc.paragraphs.map((p) => p.text.trim() ? order[i++] : p.id) };
  }
  return { edits };
}

async function save({ result, sources, hash }, destination, { tracked, omit, check, signal }) {
  selected(result, omit);
  const source = sources[0];
  const verify = async () => {
    for (const s of sources) await current(s, signal);
    signal.throwIfAborted();
    check(true);
  };
  const checkDestination = async (file, exists) => {
    if (sources.some((s) => s.file?.toLowerCase() === file.toLowerCase())) throw Error('Choose another name, so that neither of your two files is written over.');
    if (exists) await safeStat(file, signal);
    else await safeParent(file, signal);
  };
  await checkDestination(destination);
  await verify();
  const options = { checkDestination, check: () => { signal.throwIfAborted(); check(true); } };
  if (!tracked) return saveNew(destination, marked(result, omit), options);
  if (!source.file || !['docx', 'txt'].includes(source.kind)) unsupported();
  const revisions = require('../library/revisions');
  const doc = await revisions.read(source.file);
  if (doc.sourceHash !== hash) throw Error('The earlier file was changed. Compare the two again.');
  const { edits, order } = operations(doc, result, omit);
  if (!edits.length && !order) throw Error('You kept everything as it was, so there is nothing to mark in the original. Take the copy to read instead.');
  await verify();
  const temp = await fs.mkdtemp(path.join(path.dirname(destination), '.bob-'));
  const file = path.join(temp, 'review.docx');
  try {
    const written = await revisions.write(source.file, file, edits, { sourceHash: hash, allowProtected: false, order, signal });
    if (!written.verified) unsupported();
    await verify();
    return await publish(destination, file, options);
  } finally {
    await fs.unlink(file).catch(() => {});
    await fs.rmdir(temp).catch(() => {});
  }
}
module.exports = { selected, decide, draft, marked, operations, save };
