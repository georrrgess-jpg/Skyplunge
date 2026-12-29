'use strict';
// Only a filename from the picker can start a local search. Mail starts from
// a numbered message already in Bob's session, never a subject or inbox search.
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { call, Gmail } = require('../connect/google');
const { Outlook } = require('../connect/graph');
const { parts } = require('../connect/imap');
const { unpack } = require('../connect/mime');
const { kindOf } = require('../library/extract');
const { local, extensions, limit } = require('./read');
const { legible } = require('../outside');

const max = 10 * 1024 * 1024;
const usable = (name) => typeof name === 'string' && extensions.includes(kindOf(name)) &&
  name.length <= 220 && !/[\\/:*?"<>|\p{Cc}\p{Cf}]/u.test(name);
const recent = (x, y) => y.time - x.time;
const issue = () => Error('That conversation is no longer available. Open that mail in my window and try again.');

async function folders(ctx, source, signal) {
  const lib = ctx.parts.library?.library;
  const allowed = (file) => !!lib && ctx.settings.get('fileSearch') !== false && lib.includes(file);
  if (!lib || ctx.settings.get('fileSearch') === false) throw Error('Turn on search in Your files, or choose both files yourself.');
  const list = await lib.search(source.name, { most: 80, typing: true, itself: true, each: 1 });
  const result = [], seen = new Set();
  for (const p of list) {
    signal.throwIfAborted();
    if (p.away || !p.path || p.path === source.file || seen.has(p.path) ||
        path.basename(p.path).toLowerCase() !== source.name.toLowerCase() || !allowed(p.path)) continue;
    seen.add(p.path);
    const old = await local(p.path, signal).catch(() => null);
    if (!old || old.time >= source.time || old.stamp === source.stamp) continue;
    result.push({ ...old, allowed: () => allowed(old.file), folder: path.basename(path.dirname(old.file)) });
  }
  return result.sort(recent).slice(0, 20);
}

function threads(mail) {
  const list = new Map(), seen = new Set();
  if (!mail?.all) return list;
  for (const m of [...mail.all.values()].sort((a, b) => b.date - a.date)) {
    const key = m.account.id + ':' + (m.ref.thread || m.n);
    if (seen.has(key)) continue;
    seen.add(key);
    list.set(randomUUID(), m);
    if (list.size === 60) break;
  }
  return list;
}
function connected(mail, m) {
  return mail.all.get(m.n) === m && mail.accounts().some((a) => a.id === m.account.id && a.box === m.account.box);
}

// Only provider-issued IDs can reach these fixed endpoints. Nothing inside a
// mail, including a link or attachment name, can become a request URL.
function id(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_+=/-]{1,2048}$/.test(s)) throw issue();
  return encodeURIComponent(s);
}
const google = 'https://gmail.googleapis.com/gmail/v1/users/me';
const graph = 'https://graph.microsoft.com/v1.0/me/messages';
function leaves(part, visit) {
  if (part?.parts) for (const p of part.parts) leaves(p, visit);
  if (part?.filename && part.body) visit(part);
}
async function gmail(m, get, add) {
  const thread = m.ref.thread;
  let fields = 'partId,filename,body(attachmentId,size)';
  for (let i = 0; i < 5; i++) fields = 'partId,filename,body(attachmentId,size),parts(' + fields + ')';
  const data = await get(google + '/threads/' + id(thread) + '?format=full&fields=messages(id,threadId,internalDate,payload(' + fields + '))');
  if (!data.messages?.some((item) => item.id === m.ref.id && item.threadId === thread)) throw issue();
  for (const item of data.messages) {
    if (item.threadId !== thread) continue;
    leaves(item.payload, (p) => add(p.filename, Number(item.internalDate), p.body.size, async ({ get }) => {
      const root = google + '/messages/' + id(item.id);
      if (p.body.attachmentId) {
        const raw = await get(root + '/attachments/' + id(p.body.attachmentId));
        return Buffer.from(raw.data || '', 'base64url');
      }
      // Small Gmail attachments can live inline rather than have a download ID.
      const message = await get(root + '?format=full');
      let value;
      if (message.threadId === thread) leaves(message.payload, (v) => {
        if (v.partId === p.partId && v.filename === p.filename) value = v.body.data;
      });
      return Buffer.from(value || '', 'base64url');
    }));
  }
}
async function outlook(m, get, add) {
  const { conversationId } = await get(graph + '/' + id(m.ref.id) + '?$select=conversationId');
  id(conversationId);
  const filter = encodeURIComponent("conversationId eq '" + conversationId + "'");
  const result = await get(graph + '?$filter=' + filter + '&$select=id,conversationId,receivedDateTime,hasAttachments&$top=100');
  const messages = (result.value || []).filter((v) => v.conversationId === conversationId && v.hasAttachments)
    .sort((a, b) => Date.parse(b.receivedDateTime) - Date.parse(a.receivedDateTime));
  for (const item of messages.slice(0, 12)) {
    const root = graph + '/' + id(item.id) + '/attachments';
    const list = await get(root + '?$select=id,name,size,isInline');
    for (const p of list.value || []) if (!p.isInline && p['@odata.type'] === '#microsoft.graph.fileAttachment') {
      add(p.name, Date.parse(item.receivedDateTime), p.size, async ({ get }) => {
        const raw = await get(root + '/' + id(p.id));
        if (raw.name !== p.name || raw['@odata.type'] !== '#microsoft.graph.fileAttachment') throw issue();
        return Buffer.from(raw.contentBytes || '', 'base64');
      });
    }
  }
}
async function imap(mail, m, check, add) {
  const client = m.account.box.imap;
  await client.use(async () => {
    // A References header is evidence only for messages already numbered on
    // this account. Never interpolate a mail header into an IMAP command.
    const ids = new Set();
    const one = async (message) => {
      check();
      const { ref } = message;
      await client.go(ref);
      check();
      const [row] = await client.fetch([ref.uid], 'UID BODYSTRUCTURE BODY.PEEK[HEADER.FIELDS (REFERENCES IN-REPLY-TO)]');
      if (!row || Number(row.UID) !== ref.uid) return;
      if (message === m) {
        const header = Object.entries(row).find(([key]) => key.startsWith('BODY[HEADER'))?.[1];
        for (const mid of String(header || '').match(/<[^<>\s]+>/g) || []) ids.add(mid);
      }
      for (const p of parts(row.BODYSTRUCTURE)) if (p.attached && p.size <= max) {
        add(p.name, message.date, p.size, ({ check }) => client.use(async () => {
          check();
          await client.go(ref);
          check();
          const [raw] = await client.fetch([ref.uid], 'UID BODY.PEEK[' + p.at + ']<0.' + max + '>');
          if (+raw?.UID !== ref.uid) throw issue();
          const text = raw['BODY[' + p.at + ']'];
          return unpack(Buffer.isBuffer(text) ? text : Buffer.from(text || '', 'latin1'), p.encoding);
        }));
      }
    };
    await one(m);
    const older = [...mail.all.values()].filter((x) => x.account.id === m.account.id && x.account.box === m.account.box && x !== m && ids.has(x.id));
    for (const item of older.sort((a, b) => b.date - a.date).slice(0, 11)) await one(item);
  });
}

async function attachments(mail, message, before, signal, active) {
  if (!message) throw issue();
  const box = message.account.box, files = [];
  function requestScope(signal, active) {
    const check = () => {
      signal.throwIfAborted();
      active();
      if (!connected(mail, message)) throw issue();
    };
    const get = (url) => {
      check();
      return call(box.pass, url, { right: 'mailRead', signal, most: 15 * 1024 * 1024 });
    };
    return { check, get };
  }
  const { check, get } = requestScope(signal, active);
  function add(name, time, size, download) {
    if (!usable(name) || !Number.isFinite(time) || time >= before || !(size > 0 && size <= max)) return;
    files.push({ name, time, kind: kindOf(name), folder: 'Mail attachment', async retrieve(nextSignal, nextActive) {
      const scope = requestScope(nextSignal, nextActive);
      scope.check();
      const data = await download(scope);
      scope.check();
      if (!data.length || data.length > Math.min(limit(kindOf(name)), max)) throw Error('Choose a smaller attachment.');
      return data;
    } });
  }
  check();
  if (box instanceof Gmail) await gmail(message, get, add);
  else if (box instanceof Outlook) await outlook(message, get, add);
  else if (box.imap) await imap(mail, message, check, add);
  else throw issue();
  check();
  return files.sort(recent).slice(0, 24);
}
function describe(item) {
  return { name: legible(item.name), time: item.time, folder: item.folder ? legible(item.folder) : '' };
}
module.exports = { folders, threads, attachments, describe };
