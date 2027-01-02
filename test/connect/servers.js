'use strict';
// Pretend mail servers on this computer, with real encryption, so that the whole way is tested.
const net = require('node:net');
const tls = require('node:tls');
const { generateKeyPairSync, sign, randomBytes } = require('node:crypto');

// --- a certificate for "localhost", made afresh, so that no key lies in the repository. Node looks at it by the real
// clock, whatever time a test gives itself: so it holds on any day ---
const der = (tag, ...parts) => {
  const body = Buffer.concat(parts.map((p) => (Buffer.isBuffer(p) ? p : Buffer.from(p))));
  const n = body.length, size = n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255];
  return Buffer.concat([Buffer.from([tag, ...size]), body]);
};
const oid = (...bytes) => der(6, bytes);
function certificate(name = 'localhost') {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const how = der(0x30, oid(0x2a, 0x86, 0x48, 0xce, 0x3d, 4, 3, 2)); // ecdsa with SHA-256
  const who = der(0x30, der(0x31, der(0x30, oid(0x55, 4, 3), der(0x0c, name))));
  const time = (ms) => der(0x17, new Date(ms).toISOString().replace(/[-:T]|\.\d+/g, '').slice(2));
  const extension = (id, critical, value) => der(0x30, oid(0x55, 0x1d, id), ...(critical ? [der(1, [255])] : []), der(4, value));
  const body = der(0x30, der(0xa0, der(2, [2])), der(2, Buffer.concat([Buffer.from([1]), randomBytes(8)])), how, who, der(0x30, time(Date.UTC(2000, 0)), time(Date.UTC(2049, 0))), who, publicKey.export({ type: 'spki', format: 'der' }),
    der(0xa3, der(0x30, extension(19, true, der(0x30, der(1, [255]))), extension(17, false, der(0x30, der(0x82, name))))));
  const cert = der(0x30, body, how, der(3, [0], sign('sha256', body, privateKey)));
  return { key: privateKey.export({ type: 'pkcs8', format: 'pem' }), cert: `-----BEGIN CERTIFICATE-----\n${cert.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n` };
}

const listen = (server) => new Promise((r) => server.listen(0, '127.0.0.1', () => r(server.address().port)));

/** Reads lines and raw pieces from a socket. */
function reader(socket) {
  let held = Buffer.alloc(0), look = () => {};
  const add = (d) => {
    held = Buffer.concat([held, d]);
    look();
  };
  socket.on('data', add);
  const until = (cut) => new Promise((resolve) => {
    look = () => {
      const got = cut();
      if (got) {
        look = () => {};
        held = held.subarray(got[1]);
        resolve(got[0]);
      }
    };
    look();
  });
  return {
    line: () => until(() => (held.indexOf('\r\n') >= 0 ? [held.subarray(0, held.indexOf('\r\n')).toString('utf8'), held.indexOf('\r\n') + 2] : null)),
    bytes: (n) => until(() => (held.length >= n ? [Buffer.from(held.subarray(0, n)), n] : null)),
    leave: () => socket.off('data', add),
  };
}

const q = (s) => (s === null || s === undefined ? 'NIL' : `"${String(s).replace(/[\\"]/g, '\\$&')}"`);
const person = (p) => (p ? `((${q(p[0])} NIL ${p[1].split('@').map(q).join(' ')}))` : 'NIL');

/**
 * @param mails { uid, from: [name, address], to, subject, date: '20-Dec-2026 09:14:00 +0000', seen, id, structure, parts: { '1': bytes }, box }
 *   Once one of them names its box, each lies in one only; before that every box holds them all.
 */
async function fakeImap({ user, pass, mails, can = 'IMAP4rev1 MOVE UIDPLUS', folders, tlsOptions, gmail = false }) {
  const log = [], kept = [], moved = [], sockets = new Set();
  const state = { valid: 77, drop: false, silent: false };
  const boxes = folders || ['(\\HasNoChildren) "/" "INBOX"', '(\\HasNoChildren \\Archive) "/" "Archive"', '(\\HasNoChildren \\Drafts) "/" "Drafts"', '(\\HasNoChildren \\Sent) "/" "Sent Items"'];
  const server = tls.createServer(tlsOptions, async (socket) => {
    sockets.add(socket);
    socket.on('error', () => {});
    const read = reader(socket), say = (s) => socket.write(s);
    if (state.silent) return;
    say('* OK ready\r\n');
    let here = mails;
    for (;;) {
      let line = await read.line();
      const literals = [];
      for (let m; (m = /\{(\d+)\}$/.exec(line)); ) {
        say('+ go on\r\n');
        literals.push(await read.bytes(Number(m[1])));
        line = `${line.slice(0, m.index)}<${literals.length - 1}>${await read.line()}`;
      }
      const [, tag, command, rest = ''] = /^(\S+) ((?:UID )?\S+) ?(.*)$/.exec(line);
      log.push(`${command} ${rest.replace(/<(\d)>/g, (_, i) => (literals[i].length < 200 ? literals[i].toString() : '...'))}`.trim());
      const ok = () => say(`${tag} OK done\r\n`);
      if (state.drop && command !== 'LOGIN' && command !== 'CAPABILITY') {
        state.drop = false;
        return socket.destroy();
      }
      const uids = () => rest.split(' ')[0].split(',').map(Number);
      if (command === 'LOGIN') rest === `${q(user)} ${q(pass)}` ? ok() : say(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials\r\n`);
      else if (command === 'CAPABILITY') say(`* CAPABILITY ${can}${gmail ? ' X-GM-EXT-1' : ''}\r\n`), ok();
      else if (command === 'LIST') say(boxes.map((b) => `* LIST ${b}\r\n`).join('')), ok();
      else if (command === 'EXAMINE' || command === 'SELECT') {
        const box = rest.replace(/^"|"$/g, '');
        here = mails.some((m) => m.box) ? mails.filter((m) => (m.box || 'INBOX') === box) : mails;
        say(`* ${mails.length} EXISTS\r\n* OK [UIDVALIDITY ${state.valid}] UIDs valid\r\n`), ok();
      } else if (command === 'UID SEARCH') {
        const want = rest.replace(/<(\d)>/g, (_, i) => `"${literals[i]}"`);
        const has = (key) => new RegExp(`${key} "([^"]*)"`).exec(want)?.[1]?.toLowerCase();
        const from = has('FROM') || /from:(\S+)/.exec(has('X-GM-RAW') || '')?.[1], id = has('MESSAGE-ID');
        const hit = here.filter((m) => (!/UNSEEN|is:unread/.test(want) || !m.seen) && (!from || m.from.join(' ').toLowerCase().includes(from)) && (!has('SUBJECT') || m.subject.toLowerCase().includes(has('SUBJECT'))) && (!id || m.id.toLowerCase() === id));
        say(`* SEARCH${hit.map((m) => ` ${m.uid}`).join('')}\r\n`), ok();
      } else if (command === 'UID FETCH') {
        for (const m of here.filter((x) => uids().includes(x.uid))) {
          const out = [`* ${m.uid} FETCH (UID ${m.uid}`];
          if (rest.includes('FLAGS')) out.push(` FLAGS (${m.seen ? '\\Seen' : ''})`);
          if (rest.includes('INTERNALDATE')) out.push(` INTERNALDATE "${m.date}"`);
          if (rest.includes('ENVELOPE')) out.push(` ENVELOPE ("x" ${/["\\]/.test(m.subject) || m.literal ? `{${Buffer.byteLength(m.subject)}}\r\n${m.subject}` : q(m.subject)} ${person(m.from)} ${person(m.from)} ${person(m.reply || m.from)} ${person(m.to)} ${person(m.cc)} NIL NIL ${q(m.id)})`);
          if (rest.includes('BODYSTRUCTURE')) out.push(` BODYSTRUCTURE ${m.structure || '("TEXT" "PLAIN" ("CHARSET" "utf-8") NIL NIL "8BIT" 10 1 NIL NIL NIL)'}`);
          if (rest.includes('REFERENCES')) {
            const head = m.references ? `References: ${m.references}\r\n\r\n` : '\r\n';
            out.push(` BODY[HEADER.FIELDS (REFERENCES)] {${head.length}}\r\n${head}`);
          }
          for (const [, at] of rest.matchAll(/BODY\.PEEK\[([\d.]+)\]/g)) {
            const body = Buffer.from(m.parts[at]);
            out.push(` BODY[${at}]<0> {${body.length}}\r\n`, body);
          }
          out.push(')\r\n');
          socket.write(Buffer.concat(out.map((x) => Buffer.from(x))));
        }
        ok();
      } else if (command === 'UID MOVE') moved.push([uids(), rest.split(' ').slice(1).join(' ')]), ok();
      else if (command === 'APPEND') kept.push([rest.split(' ')[0], literals[0].toString()]), ok();
      else if (command === 'NOOP' || command === 'UID COPY' || command === 'UID STORE' || command === 'UID EXPUNGE') ok();
      else say(`${tag} BAD what?\r\n`);
    }
  });
  server.on('tlsClientError', () => {});
  const port = await listen(server);
  return { port, log, kept, moved, state, mails, close: () => (sockets.forEach((s) => s.destroy()), server.close()) };
}

/** @param refuse an address that is turned down  @param lose the connection breaks once the mail is in */
async function fakeSmtp({ user, pass, tlsOptions, direct = true, offers = true, refuse = '', lose = false }) {
  const got = [], log = [], sockets = new Set();
  const state = { refuse, lose };
  const talk = async (socket, secure) => {
    sockets.add(socket);
    socket.on('error', () => {});
    let read = reader(socket), mail = null, asked = [];
    const say = (s) => socket.write(`${s}\r\n`);
    if (secure === direct) say('220 ready');
    for (;;) {
      const line = await read.line();
      log.push(line);
      if (/^EHLO/.test(line)) say(`250-hello\r\n${!secure && offers ? '250-STARTTLS\r\n' : ''}250 AUTH LOGIN PLAIN`);
      else if (line === 'STARTTLS') {
        say('220 go ahead');
        read.leave();
        const safe = new tls.TLSSocket(socket, { isServer: true, ...tlsOptions });
        return talk(safe, true);
      } else if (/^AUTH PLAIN/.test(line)) say(Buffer.from(line.slice(11), 'base64').toString() === `\0${user}\0${pass}` ? '235 fine' : '535 5.7.8 no');
      else if (/^MAIL FROM:/.test(line)) (mail = { from: line.slice(10), to: [] }), say('250 ok');
      else if (/^RCPT TO:/.test(line)) state.refuse && line.includes(state.refuse) ? say('550 5.1.1 no such user') : (mail.to.push(line.slice(9, -1)), say('250 ok'));
      else if (line === 'DATA') {
        say('354 go');
        asked = [];
        for (let l; (l = await read.line()) !== '.'; ) asked.push(l.replace(/^\./, ''));
        if (state.lose) return socket.destroy();
        got.push({ ...mail, raw: asked.join('\r\n') });
        say('250 2.0.0 queued');
      } else if (line === 'QUIT') return socket.end();
      else say('500 what?');
    }
  };
  const server = direct ? tls.createServer(tlsOptions, (s) => talk(s, true)) : net.createServer((s) => talk(s, false));
  server.on('tlsClientError', () => {});
  const port = await listen(server);
  return { port, got, log, state, close: () => (sockets.forEach((s) => s.destroy()), server.close()) };
}

/** Electron's safeStorage, as far as it goes: unreadable, and only here. */
const safe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from([...Buffer.from(s)].map((b) => b ^ 90)), decryptString: (b) => Buffer.from([...b].map((x) => x ^ 90)).toString() };

module.exports = { certificate, fakeImap, fakeSmtp, listen, safe };
