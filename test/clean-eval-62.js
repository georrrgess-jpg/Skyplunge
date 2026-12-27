'use strict';
// node test/clean-eval-62.js [--details]
// Separately authored after the development set. The targets are fictional
// editorial judgements. No microphone, editor, credentials or model needed.
const assert = require('node:assert/strict');
const { prepare, validate } = require('../src/main/writing/clean');
const older = [...require('./corpus/clean-62'), ...require('./corpus/clean-62-holdout')];
const a = require('./corpus/clean-eval-a'), b = require('./corpus/clean-eval-b');
const examples = [...a, ...b];
const fields = ['chat','mail','document','search','comment'];
const tokens = (s) => (s.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []).join(' ');
const counts = () => ({ samples:0, exact:0, formatting:0, wording:0, eligible:0 });
const groups = Object.fromEntries(fields.map((name) => [name,counts()]));
const total = counts();
const seen = new Set(older.map((s) => tokens(s.raw)));
for (const set of [a,b]) {
  assert.equal(set.length,75);
  for (const field of fields) assert.equal(set.filter((s) => s.field === field).length,15);
}
for (const [index,s] of examples.entries()) {
  assert.ok(s.raw?.trim() && s.target?.trim());
  assert.ok(!seen.has(tokens(s.raw)), 'Duplicate transcript at ' + (index + 1));
  seen.add(tokens(s.raw));
  const prepared = prepare(s.raw, { field:s.field });
  const draft = prepared.plain;
  assert.ok(validate(prepared, draft), 'Local integrity check failed at ' + (index + 1));
  const result = draft === s.target ? 'exact' : tokens(draft) === tokens(s.target) ? 'formatting' : 'wording';
  for (const row of [total, groups[s.field]]) {
    row.samples++;
    row[result]++;
    if (prepared.needsModel) row.eligible++;
  }
  if (process.argv.includes('--details') && result !== 'exact')
    console.log(JSON.stringify({ sample:index + 1, result, raw:s.raw, draft, target:s.target }));
}
console.table({ ...groups, total });
const edits = total.samples - total.exact;
console.log('Exact edit proxy ' + edits + '/' + total.samples + ' (' + (100 * edits / total.samples).toFixed(1) + '%).');
console.log('Formatting differences ignore case and compare ordered sequences of letters and digits.');
console.log('The proxy scores the immediate local draft before any optional model call. No actual user edits were observed.');
