'use strict';
// Local evidence tables, using small real documents and disposable files in the tests' own home.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { getEventListeners } = require('node:events');
const { Worker } = require('node:worker_threads');
const { docx, pptx, xlsx, pdf, put, zip } = require('./pretend-docs');
const { readDocument, extensions } = require('../src/main/evidence/reader');
const { localCells } = require('../src/main/evidence/match');
const { prepare } = require('../src/main/evidence/answers');
const { csv } = require('../src/main/evidence/tables');

function files(documents) {
  const dir = fs.mkdtempSync(path.join(home, 'evidence-'));
  put(dir, documents);
  return (name) => path.join(dir, name);
}

function check({ passages, cells }, expected) {
  assert.deepEqual(cells.map((c) => c && c.value), expected);
  for (const cell of cells.filter(Boolean)) {
    assert.ok(cell.value.length <= 220 && cell.quote.length <= 500 && cell.where);
    assert.ok(cell.quote.includes(cell.value));
    assert.ok(passages.some((p) => p.where === cell.where && p.text.includes(cell.quote)), cell.quote);
  }
}

test('plain invoices preserve amounts and signs, and skip unrelated labels, prose and missing values', () => {
  const passages = [{ where: 'page 2', text: [
    'Vendor ID: 45', 'Supplier: Total Print & Supply LLC', 'Invoice #AB-0107', 'Date issued: 15 Sep 2026',
    'Payment due by: October 1st, 2026', 'Subtotal $45.00', 'Tax: $5.00', 'Total paid: $75.00',
    'Grand Total -$25.00', 'Balance Due: $0.00', 'Project (ID) = N/3', 'Status: Paid',
    'The bank says a notice period might apply.', 'Unrelated date: 2026-02-01',
  ].join('\n') }];
  const fields = ['Vendor', 'Total', 'Due date', 'Invoice number', 'Invoice date', 'Notice period', 'Project (ID)', 'Status', 'Date'];
  const cells = localCells(passages, fields);
  check({ cells, passages }, ['Total Print & Supply LLC', '-$25.00', 'October 1st, 2026', 'AB-0107', '15 Sep 2026', null, 'N/3', 'Paid', null]);
  assert.ok(cells.every((c) => !c?.conflict));
  const decoys = 'Previous total: $30\nSub total: $34\nTotal tax: $2\nTotal quantity: 7\nVendor:\nTotal paid: $300\nDue: $30\nNotice: other conditions apply.';
  assert.deepEqual(localCells([{ where: 'p', text: decoys }], ['Total', 'Vendor', 'Due date', 'Notice period']), [null, null, null, null]);
});

test('an exact label wins, with a review flag for competing values and none for repetitions', () => {
  const passages = [
    { where: 'page 1', text: 'Supplier: Northwind\nAmount due: USD 420.00\nNotice period: 15 days' },
    { where: 'page 3', text: 'Vendor: Pine Mill\nAmount due: USD 420.00\nRequired notice: 30 days' },
  ];
  const cells = localCells(passages, ['Total', 'Vendor', 'Notice period', 'PO number']);
  check({ cells, passages }, ['USD 420.00', 'Pine Mill', '15 days', null]);
  assert.deepEqual(cells.map((c) => !!c?.conflict), [false, true, true, false]);
  assert.equal(cells[1].where, 'page 3');
});

test('invoice, contract and job-offer labels work even on a single line', () => {
  const cases = [
    ['Supplier · Paper Mill\nPayment due by Mar 18\nInvoice total including tax · $175.00',
      ['Vendor', 'Due date', 'Total'], ['Paper Mill', 'Mar 18', '$175.00']],
    ['Invoice: INV-1548 Vendor: Total Systems Inc. Project: Stationery Total (USD): 35.00 Due: 1/1/27.',
      ['Invoice number', 'Vendor', 'Total', 'Due date'], ['INV-1548', 'Total Systems Inc.', '35.00', '1/1/27']],
    ['Payment due on Friday', ['Due date'], ['Friday']],
    ['Effective date: March 1, 2027\nExpires on 28 February 2028\nThe notice period is 30 days.\nService fee: $150 per month',
      ['Start date', 'End date', 'Notice period', 'Fee'], ['March 1, 2027', '28 February 2028', '30 days', '$150 per month']],
    ['Job offer Position: Studio Manager Work location: Portland Annual base salary: $70,000 Start date: 2027-01-01',
      ['Role', 'Location', 'Salary', 'Start date'], ['Studio Manager', 'Portland', '$70,000', '2027-01-01']],
  ];
  for (const [text, fields, values] of cases) {
    const passages = [{ text, where: 'page 1' }];
    check({ cells: localCells(passages, fields), passages }, values);
  }
});

test('citations never bridge passages, clip an overlong answer or treat a column name as a regular expression', () => {
  const passages = [{ where: 'p1', text: 'Other: 2\nMemo: ' + 'a'.repeat(221) + '\nVendor:' },
    { where: 'p2', text: 'Northwind\nDue date:\n2027-01-15\nA+B [1]: ready\nNotice period: ' + 'x'.repeat(220) }];
  check({ passages, cells: localCells(passages, ['.*', 'Memo', 'Vendor', 'Due date', 'A+B [1]', 'Notice period']) },
    [null, null, null, '2027-01-15', 'ready', 'x'.repeat(220)]);
});

test('a PDF can put multiple labels on a single line, and a possible scan gets an explicit warning', async () => {
  const at = files({
    'bill.PDF': pdf(['Tax Invoice', 'Vendor: North Ridge, Inc.', 'Invoice #: INV-22', 'Invoice date: January 4, 2027',
      'Due Date: February 4, 2027', 'Subtotal: $1,000.00', 'Tax: $20.50', 'Total: $1,020.50'], [], ['Terms', 'Notice period: 30 days']),
    'scan.pdf': pdf([]), 'numbered.pdf': pdf(['Page 1'], ['2 of 2']), 'short.pdf': pdf(['Total: $5']),
  });
  const read = await readDocument(at('bill.PDF'), ['Invoice no.', 'Vendor', 'Due date', 'Total', 'Notice period']);
  check(read, ['INV-22', 'North Ridge, Inc.', 'February 4, 2027', '$1,020.50', '30 days']);
  assert.equal(read.cells[3].where, 'page 1');
  assert.equal(read.cells[4].where, 'page 3');
  assert.match(read.warning, /scan.*page 2.*skipped/i);
  await assert.rejects(readDocument(at('scan.pdf'), ['Total']), /scan/i);
  await assert.rejects(readDocument(at('numbered.pdf'), ['Total']), /scan/i);
  check(await readDocument(at('short.pdf'), ['Total']), ['$5']);
});

test('Word headings, spreadsheet rows and presentation slides retain their source locations', async () => {
  const at = files({
    'lease.docx': docx('#Lease terms', 'Merchant: North & Lake', '#Notice period', '30 calendar days'),
    'policy.pptx': pptx(['Parties', 'Seller: Pine Mill'], ['Conditions', 'Termination notice: 60 days']),
    'ledger.xlsx': xlsx('June', [['Vendor', 'Total', 'Date due'], ['Elm Ltd.', 124.75, '2026-06-15'], ['Elm Ltd.', 312.25, '2026-06-16']]),
    'memo.rtf': '{\\rtf1\\ansi Vendor: Bluebird\\par Amount due: 90.00}',
  });
  const terms = ['Vendor', 'Notice period'];
  check(await readDocument(at('lease.docx'), terms), ['North & Lake', '30 calendar days']);
  const slides = await readDocument(at('policy.pptx'), terms);
  check(slides, ['Pine Mill', '60 days']);
  assert.deepEqual(slides.cells.map((c) => c.where), ['slide 1', 'slide 2']);
  const ledger = await readDocument(at('ledger.xlsx'), ['Vendor', 'Total', 'Due date']);
  check(ledger, ['Elm Ltd.', '124.75', '2026-06-15']);
  assert.deepEqual(ledger.cells.map((c) => !!c.conflict), [false, true, true]);
  assert.ok(ledger.cells.every((c) => c.where === 'sheet June'));
  check(await readDocument(at('memo.rtf'), ['Vendor', 'Total']), ['Bluebird', '90.00']);
});

test('Markdown, delimited and plain text tables support both headings and vertical forms', async () => {
  const at = files({
    'table.md': '# Bill\n| Vendor | Total | Due date |\n|:---|---:|---|\n| Pine Mill | $64.12 | 2027-01-05 |',
    'bill.csv': 'Vendor,Total,Date due\r\n"Shore, Inc.","$1,125.00",2027-01-05\r\n',
    'terms.tsv': 'Field\tValue\nVendor\tShore\nTotal\t$8.40\nDue date\t12/18/26',
    'form.csv': 'Vendor,Elm Corp\nTotal,290.18\nDue date,2027-02-01',
    'other.csv': 'Vendor,Region\nElm Corp,North',
    'plain.txt': 'Supplier\tOak\nInvoice total\t£38.75\nPay by\t1 March 2027',
    'terms.markdown': '- **Supplier**: Δelta\n- **Total**: €1.234,00\n- **Due date**: 27.03.2027',
  });
  const read = (name) => readDocument(at(name), ['Vendor', 'Total', 'Due date']);
  check(await read('table.md'), ['Pine Mill', '$64.12', '2027-01-05']);
  check(await read('bill.csv'), ['Shore, Inc.', '$1,125.00', '2027-01-05']);
  check(await read('terms.tsv'), ['Shore', '$8.40', '12/18/26']);
  check(await read('form.csv'), ['Elm Corp', '290.18', '2027-02-01']);
  const other = await read('other.csv');
  check(other, ['Elm Corp', null, null]);
  assert.ok(!other.cells[0].conflict, 'Region is a column heading, not another vendor');
  check(await read('plain.txt'), ['Oak', '£38.75', '1 March 2027']);
  check(await read('terms.markdown'), ['Δelta', '€1.234,00', '27.03.2027']);
});

test('sparse spreadsheet cells stay under their own headings, even when only one is populated', async () => {
  const at = files({
    'last.csv': 'Vendor,Region\nNorth,\n',
    'custom.csv': 'Supplier,Service area\nOak,\n',
    'untitled.csv': 'Vendor,\nOak,West\n',
    'first.csv': 'Vendor,Region\n,North\n',
    'only.csv': 'Vendor,Region\n,\n',
    'middle.tsv': 'Vendor\tTotal\tDue date\tRegion\nOak\t\t2027-05-03\t\n\t\t\tWest',
    'quoted.tsv': 'Invoice\nVendor\t"City, state, country"\tRegion\nPine\t\tWest',
    'blank.csv': ',Vendor,,Total\nEast,Oak,Unlabelled,',
    'book.xlsx': xlsx('June', [['Vendor', 'Region', 'Total', 'Due date'], ['Pine'], [, 'West'], [,, 0], ['Pine', , , '2027-05-03']]),
    'conflict.csv': 'Vendor,Region\nOak,\n,South\nPine,',
  });
  const read = (name) => readDocument(at(name), ['Vendor', 'Region', 'Total', 'Due date']);
  const first = await readDocument(at('last.csv'), ['Vendor']);
  check(first, ['North']);
  assert.equal(first.cells[0].quote, 'Vendor: North');
  assert.ok(!first.cells[0].conflict);
  check(await readDocument(at('custom.csv'), ['Vendor']), ['Oak']);
  check(await read('untitled.csv'), ['Oak', null, null, null]);
  check(await read('first.csv'), [null, 'North', null, null]);
  check(await read('only.csv'), [null, null, null, null]);
  check(await read('middle.tsv'), ['Oak', 'West', null, '2027-05-03']);
  check(await read('quoted.tsv'), ['Pine', 'West', null, null]);
  check(await read('blank.csv'), ['Oak', null, null, null]);
  const book = await read('book.xlsx');
  check(book, ['Pine', 'West', '0', '2027-05-03']);
  assert.ok(book.cells.every((c) => !c.conflict && c.where === 'sheet June'));
  const conflict = await read('conflict.csv');
  check(conflict, ['Oak', 'South', null, null]);
  assert.ok(conflict.cells[0].conflict);
  assert.ok(!conflict.cells[1].conflict);
});

test('an empty typed Excel cell never becomes a shared string or a negative answer', async () => {
  const at = files({ 'empty.xlsx': zip({
    'xl/workbook.xml': '<workbook><sheets><sheet name="June" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/sharedStrings.xml': '<sst><si><t>Unrelated</t></si><si><t>Vendor</t></si><si><t>Paid</t></si><si><t>Total</t></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData>' +
      '<row><c r="A1" t="s"><v>1</v></c><c r="B1" t="s"><v>2</v></c><c r="C1" t="s"><v>3</v></c></row>' +
      '<row><c r="A2" t="s"/><c r="B2" t="b"/><c r="C2"><v>7</v></c></row></sheetData></worksheet>',
  }) });
  const doc = await readDocument(at('empty.xlsx'), ['Vendor', 'Paid', 'Total']);
  check(doc, [null, null, '7']);
  assert.doesNotMatch(JSON.stringify(doc.passages), /Unrelated/);
});

test('form labels stay with their own values and data cells cannot introduce extra labels', async () => {
  const at = files({
    'pairs.csv': 'Vendor,Oak\nTotal,\nDue date,2027-05-03',
    'last-blank.csv': 'Vendor,Oak\nTotal,\n',
    'duplicates.tsv': 'Vendor\tOak\nVendor\tPine\n',
    'form.xlsx': xlsx('Summary', [['Field', 'Value'], ['Vendor'], ['Total', 12.4], ['Due date', '2027-05-03']]),
    'literal.csv': 'Vendor,Notes,Region\n"North | South; Ltd.","Vendor: Wrong | Total: 25",West',
    'headers.csv': 'Vendor,Region\n',
    'later.csv': 'Vendor,Notes,Total\n,"' + 'x'.repeat(750) + '",\nElm,,42\n',
  });
  const read = (name) => readDocument(at(name), ['Vendor', 'Total', 'Due date']);
  check(await read('pairs.csv'), ['Oak', null, '2027-05-03']);
  check(await read('last-blank.csv'), ['Oak', null, null]);
  const repeated = await read('duplicates.tsv');
  check(repeated, ['Oak', null, null]);
  assert.ok(repeated.cells[0].conflict);
  check(await read('form.xlsx'), [null, '12.4', '2027-05-03']);
  const literal = await read('literal.csv');
  check(literal, ['North | South; Ltd.', null, null]);
  assert.ok(!literal.cells[0].conflict);
  check(await read('headers.csv'), [null, null, null]);
  check(await read('later.csv'), ['Elm', '42', null]);
});

test('a local table citation does not copy other columns or preceding rows', async () => {
  const at = files({
    'ledger.md': '| Vendor | PIN |\n| --- | --- |\n| | earlier |\n| Pine Mill | unrelated |',
    'ledger.csv': 'PIN,Vendor,Notes\nunrelated,Pine Mill,earlier',
    'forms.txt': 'Vendor | Pine Mill | PIN | unrelated',
    'fields.xlsx': xlsx('Summary', [['Field', 'Value'], ['Vendor', 'Pine Mill'], ['PIN', 'unrelated']]),
  });
  for (const name of ['ledger.md', 'ledger.csv', 'forms.txt', 'fields.xlsx']) {
    const doc = await readDocument(at(name), ['Vendor']);
    check(doc, ['Pine Mill']);
    assert.doesNotMatch(doc.cells[0].quote, /pin\b|unrelated|earlier/i);
    assert.ok(!doc.cells[0].conflict);
  }
});

test('a sparse first record resembling a field cannot turn headings into answers', async () => {
  const at = files({
    'jobs.csv': 'Role,Shift\nVendor,\nTechnician,Night',
    'jobs.tsv': 'Role\tWork hours\nVendor\t\nTechnician\tNight',
    'jobs.xlsx': xlsx('Jobs', [['Role', 'Rotation'], ['Vendor'], ['Technician', 'Night']]),
    'jobs.md': '| Role | Shift |\n|---|---|\n| Vendor | |\n| Technician | Night |',
  });
  for (const name of ['jobs.csv', 'jobs.tsv', 'jobs.xlsx', 'jobs.md']) {
    const doc = await readDocument(at(name), ['Role', 'Location', 'Salary', 'Start date']);
    check(doc, ['Vendor', null, null, null]);
    assert.equal(doc.cells[0].conflict, true);
    const text = doc.passages.map((p) => p.text).join('\n');
    assert.match(text, /Role: Vendor/);
    assert.match(text, /Role: Technician/);
    assert.doesNotMatch(text, /Role: (?:Shift|Work hours|Rotation)/);
  }
});

test('private columns are removed before passages, citations, previews and exports are assembled', async () => {
  const rows = Array.from({ length: 60 }, () => ['Staff', 'placeholder']);
  const grid = [['Role', 'PIN'], ...rows, ['Vendor', '0000']];
  const at = files({
    'staff.md': '| Role | PIN |\n| --- | --- |\n' + '| Staff | placeholder |\n'.repeat(60) + '| Vendor | 0000 |',
    'staff.txt': grid.map((r) => r.join('\t')).join('\n'),
    'staff.csv': grid.map((r) => r.join(',')).join('\n'),
    'staff.tsv': grid.map((r) => r.join('\t')).join('\n'),
    'staff.xlsx': xlsx('Roles', grid),
    'staff.docx': docx(...grid.map((r) => r.join(' | '))),
  });
  const fields = ['Vendor', 'Fee', 'Role'];
  for (const file of ['staff.md', 'staff.txt', 'staff.csv', 'staff.tsv', 'staff.xlsx', 'staff.docx']) {
    const doc = await readDocument(at(file), fields);
    check(doc, [null, null, 'Staff']);
    assert.equal(doc.cells[2].conflict, true);
    assert.ok(doc.passages.length > 1);
    assert.match(doc.passages.at(-1).text, /Role: Vendor/);
    const preview = prepare(doc.passages, ['Fee']);
    const exported = csv({ fields, rows: [{ file, cells: doc.cells, state: 'ready' }] });
    assert.doesNotMatch(JSON.stringify({ doc, preview, exported }), /0000|placeholder|\bPIN\b/i);
  }
});

test('safe cells survive past the first passage and retain the page on which the value appears', async () => {
  const at = files({
    'late.md': '| PIN | Vendor | Notes |\n| --- | --- | --- |\n' + '| 0000 | | blue sky |\n'.repeat(60) + '| 0000 | Elm | |',
    'late.pdf': pdf(['Vendor | PIN | Notes', 'Oak | 0000 | Verify'], ['Elm | 0000 | Check again']),
    'forms.csv': 'Field,Value\nPIN,0000\nVendor,Elm',
    'forms.txt': 'Vendor | Elm | PIN | 0000',
    'forms.xlsx': xlsx('Sheet', [['Entry code', '0000'], ['Vendor', 'Elm']]),
  });
  for (const file of ['late.md', 'late.pdf', 'forms.csv', 'forms.txt', 'forms.xlsx']) {
    const doc = await readDocument(at(file), ['Vendor', 'PIN']);
    check(doc, [file === 'late.pdf' ? 'Oak' : 'Elm', null]);
    assert.doesNotMatch(JSON.stringify(doc), /0000|\bPIN\b|entry code/i);
    if (file === 'late.md') assert.notEqual(doc.cells[0].where, 'passage 1');
    if (file === 'late.pdf') {
      assert.equal(doc.cells[0].conflict, true);
      assert.equal(doc.passages.at(-1).where, 'page 2');
      assert.match(doc.passages.at(-1).text, /Vendor: Elm/);
    }
  }
});

test('an empty first cell in a native table cannot shift a private value into a safe column', async () => {
  const rows = [['Vendor', 'PIN'], ['', '0000'], ['Elm', '0000']];
  const xml = (ns) => rows.map((row) => '<' + ns + ':tr>' + row.map((s) =>
    '<' + ns + ':tc><' + ns + ':p><' + ns + ':t>' + s + '</' + ns + ':t></' + ns + ':p></' + ns + ':tc>'
  ).join('') + '</' + ns + ':tr>').join('');
  const at = files({
    'blank.txt': rows.map((r) => r.join('\t')).join('\n'),
    'blank.docx': zip({ 'word/document.xml': '<w:document><w:body><w:tbl>' + xml('w') + '</w:tbl></w:body></w:document>' }),
    'blank.pptx': zip({
      'ppt/presentation.xml': '<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>',
      'ppt/_rels/presentation.xml.rels': '<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/></Relationships>',
      'ppt/slides/slide1.xml': '<p:sld><a:tbl>' + xml('a') + '</a:tbl></p:sld>',
    }),
  });
  for (const file of ['blank.txt', 'blank.docx', 'blank.pptx']) {
    const doc = await readDocument(at(file), ['Vendor']);
    check(doc, ['Elm']);
    assert.ok(!doc.cells[0].conflict);
    assert.doesNotMatch(JSON.stringify(doc), /0000|\bPIN\b/i);
  }
});

test('unknown labels in a vertical form still keep private answers out of source passages', async () => {
  const at = files({
    'codes.csv': 'Label text,Details\nPIN,0000\nCustom column,Public',
    'codes.tsv': 'PIN\t0000\nCustom column\tPublic\nOther\tInformation',
  });
  for (const file of ['codes.csv', 'codes.tsv']) {
    const doc = await readDocument(at(file), ['Vendor']);
    check(doc, [null]);
    assert.doesNotMatch(JSON.stringify(doc), /0000|\bPIN\b/i);
  }
});

test('empty, damaged, unsupported, nonlocal and linked files fail without leaking their paths', async () => {
  assert.ok(extensions.every((ext) => /^[a-z]+$/.test(ext)));
  const at = files({ 'empty.txt': '', 'spaces.txt': '  \n ', 'binary.txt': 'Hello\0', 'broken.docx': 'damaged', 'folder.txt/source.txt': 'Total: $5' });
  fs.symlinkSync(at('folder.txt'), at('shortcut.txt'), 'junction');
  const cases = [
    ['empty.txt', /empty/i], ['spaces.txt', /no readable text/i], ['binary.txt', /binary/i], ['broken.docx', /could not be read/i],
    ['missing.txt', /not be found/i], ['script.js', /can’t read that kind of file/i], ['folder.txt', /regular/i],
    ['shortcut.txt', /link/i], ['shortcut.txt/source.txt', /link/i],
  ];
  if (process.platform !== 'win32') {
    fs.symlinkSync(at('folder.txt/source.txt'), at('link.txt'));
    cases.push(['link.txt', /link/i]);
  }
  for (const [name, problem] of cases) {
    await assert.rejects(readDocument(at(name), ['Total']), (e) => problem.test(e.message) && !e.message.includes(at(name)), name);
  }
  for (const source of ['https://example.invalid/file.pdf', '\\\\example.invalid\\share\\file.txt', '//example.invalid/file.txt']) {
    await assert.rejects(readDocument(source, ['Total']), /local file/i);
  }
});

test('hard limits reject excess bytes and characters while library cutoffs produce an explicit warning', async () => {
  const at = files({
    'large.pdf': 'x', 'long.txt': 'x'.repeat(500001), 'complete.txt': 'x'.repeat(499994),
    'many.txt': 'Vendor: Pine Mill\n\n' + ('x'.repeat(400) + '\n\n').repeat(1020) + 'Total: $150',
    'wide.csv': Array.from({ length: 18 }, (_, i) => 'Column ' + i).join(',') + '\n' + '1,'.repeat(17) + '7',
  });
  fs.truncateSync(at('large.pdf'), (30 << 20) + 1);
  await assert.rejects(readDocument(at('large.pdf'), []), /too large/i);
  await assert.rejects(readDocument(at('long.txt'), []), /too long/i);
  const complete = await readDocument(at('complete.txt'), []);
  assert.equal(complete.warning, undefined);
  assert.equal(complete.passages[0].text.length, 499994);
  const doc = await readDocument(at('many.txt'), ['Vendor', 'Total']);
  check(doc, ['Pine Mill', null]);
  assert.ok(doc.passages.reduce((sum, p) => sum + p.text.length, 0) <= 500000);
  assert.match(doc.warning, /limit/i);
  assert.match((await readDocument(at('wide.csv'), ['Column 17'])).warning, /column limit/i);
});

test('a long invoice keeps complete decimal amounts and an unbroken row cannot manufacture a clipped value', async () => {
  const at = files({
    'invoice.txt': 'Vendor: Pine Company\nTotal: $1,325.09\n' + 'Line item: office supplies and paper.\n'.repeat(50),
    'row.txt': 'Vendor: ' + 'unusually long name '.repeat(50) + 'Invoice total: $45.50',
  });
  check(await readDocument(at('invoice.txt'), ['Vendor', 'Total']), ['Pine Company', '$1,325.09']);
  check(await readDocument(at('row.txt'), ['Vendor', 'Total']), [null, '$45.50']);
});

test('abort before and during reading, timeout, success and failure clean up workers and listeners', async (t) => {
  const at = files({ 'small.txt': 'Vendor: Pine Mill', 'blank.txt': ' ', 'bill.pdf': pdf(['Vendor: Pine Mill']) });
  const stop = new AbortController(), live = new AbortController();
  const terminate = t.mock.method(Worker.prototype, 'terminate');
  const pending = readDocument(at('bill.pdf'), ['Vendor'], { signal: stop.signal });
  stop.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  await assert.rejects(readDocument(at('small.txt'), [], { signal: stop.signal }), { name: 'AbortError' });
  assert.equal(terminate.mock.callCount(), 1, 'a pre-aborted request does not start another thread');
  assert.equal(getEventListeners(stop.signal, 'abort').length, 0);
  check(await readDocument(at('small.txt'), ['Vendor'], { signal: live.signal }), ['Pine Mill']);
  await assert.rejects(readDocument(at('blank.txt'), [], { signal: live.signal }), /readable text/i);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const timeout = readDocument(at('bill.pdf'), [], { signal: live.signal });
  t.mock.timers.tick(30001);
  await assert.rejects(timeout, /too long/i);
  assert.equal(getEventListeners(live.signal, 'abort').length, 0);
  assert.equal(terminate.mock.callCount(), 4);
  await Promise.all(terminate.mock.calls.map(({ result }) => result));
});
