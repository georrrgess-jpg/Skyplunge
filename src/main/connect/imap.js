'use strict';
// Reading a mailbox the way every mail program does (IMAP). Only what is needed:
// find mails, read their words without fetching attachments, archive, keep a draft.
// Nothing here marks a mail as read or deletes one.
const { Wire, Trouble } = require('./net');
const mime = require('./mime');

const IDLE_MS = 4 * 60e3; // a connection is kept this long, so that the next question is quick
const TEXT_BYTES = 200000; // of one mail

// ------------------------------------------------------------------- answers ---
/** An answer of the server, in lines and raw pieces, to nested lists. Text comes as Buffers, words of the protocol as strings. */
function read(pieces) {
  const root = [], open = [root];
  const add = (v) => open.at(-1).push(v);
  for (const piece of pieces) {
    if (Buffer.isBuffer(piece)) {
      add(piece);
      continue;
    }
    for (let i = 0; i < piece.length; ) {
      const c = piece[i];
      if (c === ' ') i++;
      else if (c === '(') {
        const list = [];
        add(list);
        open.push(list);
        i++;
      } else if (c === ')') {
        if (open.length > 1) open.pop();
        i++;
      } else if (c === '"') {
        let s = '';
        for (i++; i < piece.length && piece[i] !== '"'; i++) s += piece[i] === '\\' ? piece[++i] : piece[i];
        i++;
        add(Buffer.from(s, 'latin1'));
      } else {
        const start = i;
        // BODY[HEADER.FIELDS (SUBJECT)] is one word, spaces and all.
        for (let deep = 0; i < piece.length && (deep || !/[ ()"]/.test(piece[i])); i++) {
          if (piece[i] === '[') deep++;
          else if (piece[i] === ']') deep--;
        }
        const word = piece.slice(start, i);
        if (word) add(word.toUpperCase() === 'NIL' ? null : word);
        else i++;
      }
    }
  }
  return root;
}

const text = (v) => (v === null || v === undefined || Array.isArray(v) ? '' : Buffer.isBuffer(v) ? mime.guess(v) : v);
/** A line break would end the command, and what follows it would be one of its own. */
const quote = (s) => {
  if (/[\r\n\0]/.test(s)) throw new Trouble('There is a line break in the address, the password or the name of a folder, so I sent nothing. Copy it again without it.', 'odd');
  return `"${s.replace(/[\\"]/g, '\\$&')}"`;
};

/** "a, b (c d)" pairs of a FETCH to { UID: 5, FLAGS: [...] } */
function pairs(list) {
  const out = {};
  for (let i = 0; i + 1 < list.length; i += 2) out[text(list[i]).toUpperCase().replace(/<\d+>$/, '')] = list[i + 1];
  return out;
}

const people = (list) => (Array.isArray(list) ? list : []).filter((a) => Array.isArray(a) && a[2] && a[3]).map((a) => ({ name: mime.words(text(a[0])), address: `${text(a[2])}@${text(a[3])}` }));

/** All the parts of a mail that hold something: { at: '1.2', type, sub, charset, encoding, name, attached } */
function parts(structure, at = '') {
  if (!Array.isArray(structure)) return [];
  if (Array.isArray(structure[0])) {
    const kids = structure.filter((x, i) => Array.isArray(x) && structure.slice(0, i).every(Array.isArray));
    return kids.flatMap((k, i) => parts(k, at ? `${at}.${i + 1}` : String(i + 1)));
  }
  const given = (list) => (Array.isArray(list) ? Object.fromEntries(list.reduce((all, v, i) => (i % 2 ? all : [...all, [text(v).toLowerCase(), text(list[i + 1])]]), [])) : {});
  const [type, sub, params, , , encoding, size] = structure;
  const placed = structure.slice(7).find((x) => Array.isArray(x) && Buffer.isBuffer(x[0]) && /^(?:attachment|inline)$/i.test(text(x[0])));
  const p = given(params), d = given(placed?.[1]);
  const name = mime.words(d.filename || p.name || '');
  return [{ at: at || '1', type: text(type).toLowerCase(), sub: text(sub).toLowerCase(), charset: p.charset || '', encoding: text(encoding), size: Number(text(size)) || 0, name, apart: /^attachment$/i.test(text(placed?.[0])), attached: /^attachment$/i.test(text(placed?.[0])) || !!name }];
}

// -------------------------------------------------------------------- client ---
class Imap {
  /** @param about { host, port, user, pass, who, extra } */
  constructor(about) {
    Object.assign(this, about);
    this.turn = Promise.resolve();
    this.count = 0;
  }

  /** One thing after the other, on a connection that is opened when needed and once more if it had died meanwhile. */
  use(fn) {
    const job = this.turn.then(async () => {
      clearTimeout(this.rest);
      const old = !!this.wire && !this.wire.failed;
      try {
        if (!old) await this.open();
        return await fn(this);
      } catch (e) {
        if (!old || !['offline', 'slow'].includes(e.code) || e.once) throw e;
        await this.open();
        return await fn(this);
      } finally {
        this.rest = setTimeout(() => this.close(), IDLE_MS);
        this.rest.unref?.();
      }
    });
    this.turn = job.catch(() => {});
    return job;
  }

  async open() {
    this.wire?.close();
    this.box = null;
    const wire = (this.wire = await new Wire(this).open());
    const hello = await this.answer();
    if (!/^\* (?:OK|PREAUTH)/i.test(hello[0])) throw new Trouble(`${this.who} is not taking connections right now. Try again later.`, 'offline');
    try {
      await this.run('LOGIN', [quote(this.user), quote(this.pass)]);
    } catch (e) {
      wire.close();
      if (e.code !== 'no') throw e;
      throw new Trouble(`${this.who} did not accept the address and the app password.`, 'auth');
    }
    this.can = new Set((await this.run('CAPABILITY')).flatMap((r) => (/^CAPABILITY$/i.test(text(r[1])) ? r.slice(2).map((c) => text(c).toUpperCase()) : [])));
  }

  /** One answer of the server: a line, with the raw pieces that it announces. */
  async answer() {
    const pieces = [];
    for (;;) {
      const line = (await this.wire.line()).toString('latin1');
      const m = /\{(\d+)\}$/.exec(line);
      pieces.push(m ? line.slice(0, m.index) : line);
      if (!m) return pieces;
      pieces.push(await this.wire.bytes(Number(m[1])));
    }
  }

  /** @param args strings as they go over the wire; a Buffer goes as a raw piece of announced length */
  async run(command, args = []) {
    const tag = `b${++this.count}`, all = [];
    let line = `${tag} ${command}`;
    const collect = async () => {
      const a = await this.answer();
      if (a[0].startsWith(`${tag} `)) {
        const [, how, words] = /^\S+ (\S+) ?(.*)$/.exec(a[0]) || [];
        if (/^OK$/i.test(how)) return 'done';
        throw new Trouble(`${this.who} said no: ${(words || '').replace(/^\[[^\]]*\] ?/, '').slice(0, 160) || 'without a reason'}.`, 'no');
      }
      if (a[0].startsWith('+')) return 'more';
      if (/^\* BYE/i.test(a[0]) && command !== 'LOGOUT') throw new Trouble(`${this.who} ended the connection. Try again in a moment.`, 'offline');
      all.push(read(a));
      return '';
    };
    for (const arg of args) {
      if (!Buffer.isBuffer(arg)) {
        line += ` ${arg}`;
        continue;
      }
      this.wire.send(`${line} {${arg.length}}\r\n`);
      for (let got = ''; got !== 'more'; ) if ((got = await collect()) === 'done') throw new Trouble(`${this.who} answered in a way I do not understand.`);
      this.wire.send(arg);
      line = '';
    }
    this.wire.send(`${line}\r\n`);
    while ((await collect()) !== 'done');
    return all;
  }

  /** The folder for archived mail, drafts or sent mail, by what the server says it is for, or else by its usual name. */
  async folder(use) {
    if (!this.folders) {
      const found = (await this.run('LIST', ['""', '"*"'])).filter((r) => /^LIST$/i.test(text(r[1])));
      this.folders = found.map((r) => ({ flags: (r[2] || []).map((f) => text(f).toLowerCase()), name: text(r[4]) }));
    }
    const named = { archive: /^(?:inbox[./])?archives?$/i, drafts: /^(?:inbox[./])?drafts?$/i, sent: /^(?:inbox[./])?sent(?: (?:items|messages|mail))?$/i }[use];
    // In Gmail a mail is archived by being only in "All mail".
    const flags = use === 'archive' ? ['\\archive', '\\all'] : [`\\${use}`];
    return (flags.map((f) => this.folders.find((x) => x.flags.includes(f))).find(Boolean) || this.folders.find((f) => named.test(f.name)))?.name || null;
  }

  async select(name = 'INBOX', { writing = false } = {}) {
    if (this.box?.name === name && (this.box.writing || !writing)) return void (await this.run('NOOP')); // so that new mail is seen
    this.box = null;
    const got = await this.run(writing ? 'SELECT' : 'EXAMINE', [quote(name)]);
    const valid = got.map((r) => r.map(text).join(' ')).find((l) => /UIDVALIDITY/i.test(l));
    this.box = { name, writing, valid: /UIDVALIDITY (\d+)/i.exec(valid || '')?.[1] || '' };
  }

  /** @param q { unread, from, to, subject, words, since, before } as in mail.js */
  async search(q) {
    if (this.can.has('X-GM-EXT-1') && (q.words || q.from || q.to || q.subject)) return this.lookUp(['X-GM-RAW', Buffer.from(gmailQuery(q))]);
    const day = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/^(\d+) (\w{3})\w* /, '$1-$2-');
    const args = [];
    for (const [key, value] of [['FROM', q.from], ['TO', q.to], ['SUBJECT', q.subject], ...(q.words || '').split(/\s+/).map((w) => ['TEXT', w])]) if (value) args.push(key, Buffer.from(value));
    if (q.unread) args.push('UNSEEN');
    if (q.since) args.push('SINCE', day(q.since));
    if (q.before) args.push('BEFORE', day(q.before));
    return this.lookUp(args.length ? args : ['ALL']);
  }

  /** @param args what the user gave as Buffers, which go as they are only when they are more than plain letters */
  async lookUp(args) {
    const plain = args.every((a) => !Buffer.isBuffer(a) || /^[\x20-\x7e]*$/.test(a));
    return this.found(await this.run('UID SEARCH', [...(plain ? [] : ['CHARSET', 'UTF-8']), ...args.map((a) => (Buffer.isBuffer(a) && plain ? quote(a.toString()) : a))]));
  }

  found(answers) {
    return answers.filter((r) => /^SEARCH$/i.test(text(r[1]))).flatMap((r) => r.slice(2).map(Number)).filter(Boolean).sort((a, b) => b - a); // newest first
  }

  async fetch(uids, what) {
    if (!uids.length) return [];
    return (await this.run('UID FETCH', [uids.join(','), `(${what})`])).filter((r) => /^FETCH$/i.test(text(r[2])) && Array.isArray(r[3])).map((r) => pairs(r[3]));
  }

  // --- what mail.js asks for ------------------------------------------------
  list(q, count) {
    return this.use(async () => {
      await this.select(q.folder ? (await this.folder(q.folder)) || 'INBOX' : 'INBOX');
      const uids = (await this.search(q)).slice(0, count), { name, valid } = this.box;
      const got = await this.fetch(uids, 'UID FLAGS INTERNALDATE ENVELOPE');
      return got.filter((m) => m.UID && m.ENVELOPE).map((m) => {
        const [date, subject, from, , reply, to, cc, , , id] = m.ENVELOPE;
        return {
          ref: { box: name, valid, uid: Number(m.UID) }, from: people(from)[0] || { name: '', address: '' }, reply: people(reply), to: people(to), cc: people(cc),
          subject: mime.words(text(subject)), date: Date.parse(text(m.INTERNALDATE).trim().replace(/^(\d+)-(\w+)-/, '$1 $2 ')) || Date.parse(text(date)) || 0,
          unread: !(m.FLAGS || []).some((f) => /^\\seen$/i.test(text(f))), id: text(id),
        };
      }).sort((a, b) => b.date - a.date);
    });
  }

  /** @returns { text, files, references, id } */
  read(ref, inspectHtml) {
    return this.use(async () => {
      await this.go(ref);
      const [m] = await this.fetch([ref.uid], 'UID BODYSTRUCTURE BODY.PEEK[HEADER.FIELDS (REFERENCES)]');
      if (!m) throw new Trouble('That mail is no longer there. It may have been moved or deleted.', 'gone');
      const all = parts(m.BODYSTRUCTURE), nameless = all.filter((p) => p.type === 'text' && !p.attached);
      // Exchange gives the words of a mail a file name at times. They count as such when there are no others.
      const words = nameless.length ? nameless : all.filter((p) => p.type === 'text' && /^(?:plain|html)$/.test(p.sub) && !p.apart).slice(0, 2);
      // The plain version if there is one, or else the one with looks. A mail can have several pieces of either.
      const plain = words.filter((p) => p.sub === 'plain'), chosen = (plain.length ? plain : words.filter((p) => p.sub === 'html')).slice(0, 6);
      const inspect = inspectHtml && plain.length ? words.filter((p) => p.sub === 'html').slice(0, 2) : [];
      const requested = chosen.concat(inspect);
      const got = requested.length ? (await this.fetch([ref.uid], `UID ${requested.map((p) => `BODY.PEEK[${p.at}]<0.${TEXT_BYTES}>`).join(' ')}`))[0] || {} : {};
      const body = requested.map((p) => {
        const raw = got[`BODY[${p.at}]`];
        const s = raw ? mime.decode(mime.unpack(Buffer.isBuffer(raw) ? raw : Buffer.from(raw, 'latin1'), p.encoding), p.charset || 'utf-8') : '';
        if (p.sub === 'html') inspectHtml?.(s);
        return p.sub === 'html' ? mime.fromHtml(s, { strict: true }) : s;
      }).slice(0, chosen.length).join('\n');
      const head = Object.entries(m).find(([k]) => k.startsWith('BODY[HEADER'))?.[1];
      return { text: mime.tidy(body), files: all.filter((p) => p.attached && p.name && !words.includes(p)).map((p) => p.name), references: text(head).replace(/^references:/i, '').replace(/\s+/g, ' ').trim() };
    });
  }

  /** Back to the folder where a mail was seen. When the server has numbered it anew since, the number means another mail. */
  async go(ref, options) {
    await this.select(ref.box, options);
    if (this.box.valid !== ref.valid) throw new Trouble('The mailbox has changed since I looked, so I need to look again first.', 'gone');
  }

  archive(refs) {
    return this.use(async () => {
      const to = await this.folder('archive');
      if (!to) throw new Trouble(`${this.who} has no archive folder.`, 'odd');
      await this.go(refs[0], { writing: true });
      const uids = refs.filter((r) => r.box === refs[0].box).map((r) => r.uid).join(',');
      if (this.can.has('MOVE')) await this.run('UID MOVE', [uids, quote(to)]);
      else if (this.can.has('UIDPLUS')) {
        await this.run('UID COPY', [uids, quote(to)]); // when this fails, nothing is taken away
        await this.run('UID STORE', [uids, '+FLAGS.SILENT', '(\\Deleted)']);
        await this.run('UID EXPUNGE', [uids]);
      } else throw new Trouble(`${this.who} cannot move mails for other programs.`, 'odd');
    });
  }

  /** Puts a finished mail into a folder. */
  keep(use, raw) {
    return this.use(async () => {
      const box = await this.folder(use);
      if (!box) throw new Trouble(`${this.who} has no folder for ${use === 'sent' ? 'sent mail' : use}.`, 'odd');
      try {
        await this.run('APPEND', [quote(box), use === 'drafts' ? '(\\Draft)' : '(\\Seen)', Buffer.from(raw)]);
      } catch (e) {
        throw Object.assign(e, { once: true }); // it may be there already, so it is not tried twice
      }
    });
  }

  has(use, id) {
    return this.use(async () => {
      const box = await this.folder(use);
      if (!box) return true; // nowhere to put it
      await this.select(box);
      return this.found(await this.run('UID SEARCH', ['HEADER', 'MESSAGE-ID', quote(id)])).length > 0;
    });
  }

  close() {
    clearTimeout(this.rest);
    this.wire?.close();
    this.wire = this.folders = null;
  }
}

/** The same search in the words of Gmail's own search box. */
function gmailQuery(q) {
  const day = (ms) => new Date(ms).toLocaleDateString('sv').replace(/-/g, '/');
  const said = (s) => (/\s/.test(s) ? `"${s.replace(/"/g, '')}"` : s.replace(/"/g, ''));
  return [q.from && `from:${said(q.from)}`, q.to && `to:${said(q.to)}`, q.subject && `subject:${said(q.subject)}`, q.words, q.unread && 'is:unread', q.since && `after:${day(q.since)}`, q.before && `before:${day(q.before)}`].filter(Boolean).join(' ');
}

module.exports = { Imap, read, parts, gmailQuery };
