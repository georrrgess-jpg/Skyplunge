'use strict';
// Online library, separate from the local index. A Drive result can be opened with
// metadata alone. Reading or changing its contents requires the Google file grant.
const { Trouble } = require('../connect/net');
const API = 'https://www.googleapis.com/drive/v3/files';
const DOCS = 'https://docs.googleapis.com/v1/documents/';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets/';
const FIELDS = 'id,name,mimeType,shared,driveId,ownedByMe,version,modifiedTime,trashed,isAppAuthorized,capabilities(canEdit,canComment)';
const valid = (s) => typeof s === 'string' && /^[\w-]{1,256}$/.test(s);
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const changed = () => new Trouble('This file or its sharing settings changed. Read it again before saving.');
const blocked = () => new Trouble('Choose this file in Google Picker with the same account, then try again.', 'refused');

function describe(f) {
  if (!valid(f?.id) || f.trashed) throw new Trouble('This file is no longer available.', 'gone');
  const kind = ({ 'application/vnd.google-apps.document': 'Doc', 'application/vnd.google-apps.spreadsheet': 'Sheet' })[f.mimeType] || 'File';
  return {
    id: f.id, name: String(f.name || 'Untitled').slice(0, 300), kind, at: f.modifiedTime,
    version: f.version, shared: f.shared !== false || !!f.driveId || f.ownedByMe !== true,
    edit: !!f.capabilities?.canEdit, comment: !!f.capabilities?.canComment, picked: f.isAppAuthorized === true,
  };
}

async function json(pass, url, method = 'GET', body, right = 'driveFile', signal) {
  signal?.throwIfAborted();
  const r = await pass.request(url, { method, right, signal, redirect: 'error', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  if (r.status === 403 || r.status === 404) throw blocked();
  if ([409, 412].includes(r.status)) throw changed();
  if (r.status === 429 || r.status >= 500) throw new Trouble('Google is busy. Check the file before trying again.', 'slow');
  if (!r.ok) throw new Trouble('Google could not complete this step. Check the selection and reopen the file.');
  return r.json();
}

async function search(pass, text, all = false, signal) {
  const words = String(text || '').trim().slice(0, 260);
  await pass.ensure(all ? 'driveMetadata' : 'driveFile');
  const q = ['trashed = false', ...(words ? ["name contains '" + esc(words) + "'"] : [])];
  const p = new URLSearchParams({ q: q.join(' and '), fields: 'files(' + FIELDS + '),nextPageToken', pageSize: 50,
    orderBy: 'modifiedTime desc', supportsAllDrives: true, includeItemsFromAllDrives: true });
  const found = [];
  let more;
  for (let i = 0; i < 8; i++) {
    const { files, nextPageToken } = await json(pass, API + '?' + p, 'GET', null, all ? 'driveMetadata' : 'driveFile', signal);
    found.push(...(files || []).filter((f) => !f.trashed && valid(f.id) && (all || f.isAppAuthorized === true)).map(describe));
    more = !!nextPageToken || found.length > 50;
    if (!nextPageToken || found.length >= 50) break;
    p.set('pageToken', nextPageToken);
  }
  return { files: found.slice(0, 50), more };
}

async function metadata(pass, id, signal) {
  if (!valid(id)) throw blocked();
  await pass.ensure('driveFile');
  const f = describe(await json(pass, API + '/' + id + '?supportsAllDrives=true&fields=' + encodeURIComponent(FIELDS), 'GET', null, 'driveFile', signal));
  if (f.id !== id || !f.picked) throw blocked();
  return f;
}

// Use Docs indexes, which are UTF-16 offsets. Never span drawings, fields, existing
// suggestions or table boundaries. A range without a tab means the first tab to
// Google, so in a document with several a paragraph of an unnamed tab is only read.
function paragraphs(tabs, out = [], several = tabs?.length > 1 || !!tabs?.[0]?.childTabs?.length) {
  for (const t of tabs || []) {
    const { tabId, title } = t.tabProperties || {};
    for (const p of t.documentTab?.body?.content || []) {
      if (out.length >= 400) return out;
      const runs = p.paragraph?.elements;
      if (!runs?.length) continue;
      const text = runs.map((e) => e.textRun?.content ?? '…').join('').replace(/\n$/, '');
      if (!text.trim()) continue;
      const intact = runs.every((e) => e.textRun && !e.textRun.suggestedDeletionIds?.length && !e.textRun.suggestedInsertionIds?.length);
      const startIndex = runs[0].startIndex, endIndex = startIndex + text.length;
      const safe = intact && Number.isInteger(startIndex) && startIndex >= 1 && (tabId || !several) && runs.at(-1).endIndex === endIndex + 1 && text.length <= 8000;
      out.push({ title: title || 'Document', text: text.slice(0, 8000), range: safe ? { ...(tabId && { tabId }), startIndex, endIndex } : null });
    }
    paragraphs(t.childTabs, out, several);
  }
  return out;
}

const address = (s) => {
  const cell = String(s || 'A1').toUpperCase();
  if (!/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(cell)) throw new Trouble('Enter one cell, such as B12.');
  return cell;
};
const a1 = (name, cell) => "'" + name.replace(/'/g, "''") + "'!" + address(cell);
async function read(pass, id, { tab, cell, signal } = {}) {
  const file = await metadata(pass, id, signal);
  const get = (url) => json(pass, url, 'GET', null, 'driveFile', signal);
  if (file.kind === 'Doc') {
    const doc = await get(DOCS + id + '?includeTabsContent=true&suggestionsViewMode=SUGGESTIONS_INLINE');
    return { file, rows: paragraphs(doc.tabs), revision: doc.revisionId };
  }
  if (file.kind !== 'Sheet') throw new Trouble('Choose a Google Doc or Sheet to read here.');
  const sheets = await get(SHEETS + id + '?fields=sheets(properties(title,sheetId))');
  const names = sheets.sheets.map((s) => s.properties.title);
  const name = tab ?? names[0];
  if (!names.includes(name)) throw changed();
  const range = a1(name, cell);
  const value = await get(SHEETS + id + '/values/' + encodeURIComponent(range) + '?valueRenderOption=FORMULA');
  const held = value.values?.[0]?.[0], text = String(held ?? '');
  return { file, names, tab: name, cell: address(cell), rows: [{ title: range, text: text.slice(0, 8000), range: text.length <= 8000 ? range : null, ...(typeof held === 'number' && { number: true }) }] };
}

function plan(view, index, draft) {
  const { file } = view, row = view.rows[index];
  if (!Number.isInteger(index) || !row?.range || !file.version) throw new Trouble('Choose one editable paragraph or cell.');
  const text = String(draft ?? '').replace(/\r\n?/g, '\n');
  if (!text.trim() || text === row.text || text.length > 8000 || /[\0-\x08\x0b-\x1f\ue000-\uf8ff]/.test(text)) throw new Trouble('Enter different text, up to 8,000 characters.');
  const doc = file.kind === 'Doc';
  if (!file.edit && !(file.shared && file.comment)) throw new Trouble('This account cannot make that change.', 'refused');
  if (doc && !view.revision) throw new Trouble('Google didn’t provide a revision for this document. Open it in your browser.');
  const action = !file.shared ? 'Update' : doc ? 'Suggest an edit to' : 'Post a suggestion as a comment on';
  return { text, row, action };
}

async function write(pass, view, index, draft, confirm, check, signal) {
  const { text, row, action } = plan(view, index, draft);
  const { file: f } = view;
  if (!await confirm(action + ' “' + f.name + '” (' + row.title + ')?')) return '';
  check();
  const current = await metadata(pass, f.id, signal);
  if (['kind', 'version', 'shared', 'edit', 'comment', 'name'].some((key) => f[key] !== current[key])) throw changed();
  check();
  if (f.kind === 'Doc') {
    const { tabId, startIndex } = row.range;
    const result = await json(pass, DOCS + f.id + ':batchUpdate', 'POST', {
      writeControl: { requiredRevisionId: view.revision, ...(f.shared ? { writeMode: 'SUGGEST' } : {}) },
      requests: [{ deleteContentRange: { range: row.range } }, { insertText: { location: { ...(tabId && { tabId }), index: startIndex }, text } }],
    }, 'driveFile', signal);
    if (result.documentId !== f.id || result.replies?.length !== 2) throw changed();
    return f.shared ? 'Suggestion sent for review.' : 'Paragraph updated.';
  }
  if (f.shared) {
    const result = await json(pass, API + '/' + f.id + '/comments?fields=id', 'POST', { content: 'Suggested value for ' + row.range + '\n' + text }, 'driveFile', signal);
    if (!result.id) throw changed();
    return 'Comment posted. The cell is unchanged.';
  }
  // RAW keeps text beginning with =, + or @ from silently becoming an executable formula. A number in the
  // place of a number goes as one, or the sums over it would leave it out. A code such as 007 is no number.
  const number = row.number && /^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,10})?$/.test(text.trim()), content = number ? Number(text) : text;
  const result = await json(pass, SHEETS + f.id + '/values/' + encodeURIComponent(row.range) + '?valueInputOption=RAW&includeValuesInResponse=true' + (number ? '&responseValueRenderOption=FORMULA' : ''), 'PUT', { values: [[content]] }, 'driveFile', signal);
  if (result.updatedCells !== 1 || result.updatedData?.values?.[0]?.[0] !== content) throw changed();
  return number ? 'Cell updated.' : 'Cell updated as plain text.';
}

module.exports = { metadata, search, read, plan, write, paragraphs, valid };
