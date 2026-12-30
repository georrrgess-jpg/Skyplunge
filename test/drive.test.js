'use strict';
// Google APIs are simulated. The Picker listener runs on a real loopback port.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const drive = require('../src/main/library/drive');
const { choose } = require('../src/main/connect/picker');
const doc = { id: 'f4', name: 'Minutes', mimeType: 'application/vnd.google-apps.document', version: '15',
  isAppAuthorized: true, shared: false, ownedByMe: true, capabilities: { canEdit: true, canComment: true } };
const sheet = { ...doc, mimeType: 'application/vnd.google-apps.spreadsheet' };
const paragraph = (text, startIndex = 1, extra = {}) => ({ paragraph: { elements: [{ startIndex, endIndex: startIndex + text.length + 1, textRun: { content: text + '\n', ...extra } }] } });
// As the Docs API v1 gives a tab: its name and number are in tabProperties, never on the tab itself.
const tab = (tabId, title, content, childTabs) => ({ tabProperties: { tabId, title, index: 0 }, documentTab: { body: { content } }, ...(childTabs && { childTabs }) });
const document = { revisionId: 'old', tabs: [tab('one', 'One', [paragraph('A new idea')])] };
function mock(...responses) {
  return {
    calls: [], grants: [],
    ensure(right) { this.grants.push(right); },
    async request(url, { method, body, right, redirect }) {
      assert.equal(redirect, 'error');
      this.calls.push({ url: new URL(url), method, body: body && JSON.parse(body), right });
      assert.ok(responses.length, 'unexpected request');
      const value = responses.shift();
      if (value instanceof Error) throw value;
      return { status: value.status || 200, ok: !value.status, json: () => value };
    },
  };
}
const yes = async () => true, check = () => {};
test('Drive search never sends local text in the background, escapes names and keeps metadata-only files out of the picked list', async () => {
  const other = { ...doc, isAppAuthorized: false };
  const pass = mock({ files: [other], nextPageToken: 'next' }, { files: [doc] }, { files: [other] });
  const found = await drive.search(pass, "a'b\\c");
  assert.equal(found.files.length, 1);
  assert.equal(pass.calls[0].url.searchParams.get('q'), "trashed = false and name contains 'a\\'b\\\\c'");
  assert.equal(pass.calls[1].url.searchParams.get('pageToken'), 'next');
  assert.equal((await drive.search(pass, 'test', true)).files[0].picked, false);
  assert.deepEqual(pass.calls.map((c) => c.right), ['driveFile', 'driveFile', 'driveMetadata']);
  await assert.rejects(drive.read(mock(other), doc.id), /Picker/);
  await assert.rejects(drive.read(mock(), '../fake'), /Picker/);
  await assert.rejects(drive.read(mock({ status: 403 }), doc.id), /Picker/);
  await assert.rejects(drive.read(mock(Error('offline')), doc.id), /offline/);
});

for (const shared of [true, false]) test('Google Docs preserves tab and revision, shared=' + shared, async () => {
  const item = { ...doc, shared };
  const p = mock(item, document, item, { documentId: item.id, replies: [{}, {}] });
  const view = await drive.read(p, doc.id);
  assert.equal(await drive.write(p, view, 0, 'Another idea', () => false, check), '');
  assert.equal(p.calls.length, 2);
  await drive.write(p, view, 0, 'Another idea', yes, check);
  const { body, url } = p.calls.at(-1);
  assert.equal(url.hostname, 'docs.googleapis.com');
  assert.equal(body.writeControl.writeMode, shared ? 'SUGGEST' : undefined);
  assert.equal(body.writeControl.requiredRevisionId, 'old');
  assert.equal(body.requests[0].deleteContentRange.range.tabId, 'one');
  assert.equal(body.requests[1].insertText.location.index, 1);
});

test('ambiguous ownership, shared drives and concurrent edits cannot trigger an unreviewed direct edit', async () => {
  for (const file of [{ ...doc, shared: undefined }, { ...doc, ownedByMe: false }, { ...doc, driveId: 'team' }]) {
    assert.equal((await drive.metadata(mock(file), doc.id)).shared, true);
  }
  for (const patch of [{ shared: true }, { version: '16' }, { name: 'Different' }]) {
    const p = mock(doc, document, { ...doc, ...patch });
    const view = await drive.read(p, doc.id);
    await assert.rejects(drive.write(p, view, 0, 'New', yes, check), /changed/);
    assert.ok(p.calls.every((c) => c.method === 'GET'));
  }
  const rows = drive.paragraphs([tab('two', 'Two', [paragraph('🙂'), paragraph('Unresolved', 6, { suggestedInsertionIds: ['s'] })])]);
  assert.equal(rows[0].range.endIndex, 3);
  assert.equal(rows[1].range, null);
});

test('An edit of a later tab, or of a tab inside a tab, goes to that tab and not to the first one', async () => {
  const several = { ...document, tabs: [tab('one', 'One', [paragraph('First')]), tab('two', 'Two', [paragraph('Second')], [tab('deep', 'Notes', [paragraph('Third')])])] };
  for (const [index, tabId, title] of [[1, 'two', 'Two'], [2, 'deep', 'Notes']]) {
    const p = mock(doc, several, doc, { documentId: doc.id, replies: [{}, {}] }), view = await drive.read(p, doc.id);
    assert.equal(view.rows[index].title, title);
    let asked;
    await drive.write(p, view, index, 'New words', (q) => { asked = q; return true; }, check);
    assert.match(asked, new RegExp(title));
    const [cut, put] = p.calls.at(-1).body.requests;
    assert.equal(cut.deleteContentRange.range.tabId, tabId);
    assert.equal(put.insertText.location.tabId, tabId);
  }
});

test('A document with several tabs is only read when Google does not say which tab is which', async () => {
  const nameless = { documentTab: { body: { content: [paragraph('Where am I')] } } };
  const p = mock(doc, { ...document, tabs: [tab('one', 'One', [paragraph('First')]), nameless] }), view = await drive.read(p, doc.id);
  assert.ok(view.rows[0].range);
  assert.equal(view.rows[1].text, 'Where am I');
  assert.equal(view.rows[1].range, null);
  await assert.rejects(drive.write(p, view, 1, 'New', yes, check), /editable/);
  assert.equal(p.calls.length, 2);
  // With one tab there is nothing to mix up, and an empty tabId is not sent along.
  const [row] = drive.paragraphs([nameless]);
  assert.deepEqual(row.range, { startIndex: 1, endIndex: 11 });
});

test('A number in a sheet stays a number that sums can use, and everything else stays text', async () => {
  const edit = async (old, draft, saved) => {
    const p = mock(sheet, { sheets: [{ properties: { title: 'Costs' } }] }, { values: [[old]] }, sheet, { updatedCells: 1, updatedData: { values: [[saved]] } });
    const view = await drive.read(p, doc.id), answer = await drive.write(p, view, 0, draft, yes, check);
    return [p.calls.at(-1).body.values[0][0], answer, p.calls.at(-1).url.searchParams.get('responseValueRenderOption')];
  };
  assert.deepEqual(await edit(42, '43.5', 43.5), [43.5, 'Cell updated.', 'FORMULA']);
  assert.equal((await edit(42, '-7', -7))[0], -7);
  for (const [old, draft] of [[42, 'about 43'], [42, '=1+2'], [42, '007'], [42, '1e5'], [42, '12345678901234567890'], ['01234', '56789'], ['=SUM(A1:A3)', '12']]) {
    const [sent, answer] = await edit(old, draft, draft);
    assert.equal(sent, draft);
    assert.equal(answer, 'Cell updated as plain text.');
  }
});

for (const shared of [true, false]) test('Sheets quotes the tab, writes literal text or suggests by comment, shared=' + shared, async () => {
  const item = { ...sheet, shared };
  const p = mock(item, { sheets: [{ properties: { title: "Q3's" } }] }, { values: [['old']] }, item,
    shared ? { id: 'comment' } : { updatedCells: 1, updatedData: { values: [['=3+4']] } });
  const view = await drive.read(p, doc.id, { cell: 'c21' });
  assert.equal(view.rows[0].title, "'Q3''s'!C21");
  await drive.write(p, view, 0, '=3+4', yes, check);
  const { url, method, body } = p.calls.at(-1);
  if (shared) {
    assert.equal(method, 'POST');
    assert.match(url.pathname, /\/comments$/);
    assert.match(body.content, /C21\n=3\+4/);
    assert.ok(p.calls.every((c) => c.method !== 'PUT'));
  } else {
    assert.equal(method, 'PUT');
    assert.equal(url.searchParams.get('valueInputOption'), 'RAW');
    assert.deepEqual(body.values, [['=3+4']]);
  }
});

test('cancelling a Drive visit during metadata refresh stops the final write', async () => {
  const p = mock(doc, document, doc), ctl = new AbortController();
  const view = await drive.read(p, doc.id);
  const request = p.request.bind(p);
  p.request = async (url, options) => {
    assert.equal(options.signal, ctl.signal);
    const result = await request(url, options);
    ctl.abort();
    return result;
  };
  await assert.rejects(drive.write(p, view, 0, 'New', yes, check, ctl.signal), { name: 'AbortError' });
  assert.ok(p.calls.every((c) => c.method === 'GET'));
});

test('Picker uses a one-use ticket, an origin check and no token in HTML or URL', async () => {
  let verified = false, issue;
  const chosen = await choose({ config: { projectNumber: '123', pickKey: 'local' }, wait: 5000, signal: new AbortController().signal,
    pass: { ensure() {}, require() {}, get: () => 'sample-access' },
    async open(url) {
      try {
        const { origin, hash } = new URL(url);
        assert.doesNotMatch(url, /sample-access/);
        const html = await (await fetch(origin)).text();
        assert.doesNotMatch(html, /sample-access/);
        const post = (route, value, site = origin) => fetch(origin + route, { method: 'POST', headers: { origin: site, 'x-bob-picker': hash.slice(1) }, body: value });
        assert.equal((await post('/grant', '', 'https://example.invalid')).status, 403);
        assert.equal((await (await post('/grant')).json()).token, 'sample-access');
        assert.equal((await post('/grant')).status, 400);
        assert.equal((await post('/finish', '../escape')).status, 400);
        verified = true;
        await post('/finish', doc.id);
      } catch (e) { issue = e; throw e; }
    },
  });
  assert.ifError(issue);
  assert.equal(verified, true);
  assert.equal(chosen, doc.id);
});

test('Drive visit ties edits to the selected account, file and displayed draft, even across approvals', async () => {
  const a = mock({ files: [doc] }, doc, document), b = mock({ files: [doc] });
  let pages, skill;
  const win = Object.assign(new EventEmitter(), { isVisible: yes, isFocused: yes, isDestroyed: () => false });
  const ctx = { parts: { connections: { accounts: (kind) => { assert.equal(kind, 'drive'); return [{ id: 1, pass: a }, { id: 2, pass: b }]; } } },
    home: { page: (name, acts) => { pages = acts; }, window: () => win, tell() {}, open() {} },
    talk: Object.assign(new EventEmitter(), { use: (s) => { skill = s; } }), agent: {} };
  require('../src/main/parts/drive')(ctx);
  const id = pages.enter();
  const call = (action, data) => pages[action]({ id, data });
  assert.ok(skill.match('find Minutes in Google Drive', { direct: 'spoken' }));
  assert.equal(skill.match('find Minutes in Google Drive', { direct: false }), null);
  assert.deepEqual(a.calls, []);
  const { files: [item] } = await call('search', { id: 1, text: 'min' });
  const { version } = await call('read', { key: item.key });
  assert.equal(b.calls.length, 0);
  const draft = { key: item.key, version, index: 0, draft: 'new words' };
  await assert.rejects(call('write', { ...draft, version: 'stale' }), /Reopen/);
  ctx.agent.consent = () => { pages.leave(id); return { yes: true }; };
  await assert.rejects(call('write', draft), /Return to this page/);
  assert.equal(a.calls.length, 3);
});
