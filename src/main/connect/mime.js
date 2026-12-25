'use strict';
// Mails as they travel: reading the words out of one, and writing a new one.
const { randomUUID } = require('crypto');
const { Trouble } = require('./net');

const LINE = 76;

// ------------------------------------------------------------------- reading ---
function decode(bytes, charset = 'utf-8') {
  try {
    return new TextDecoder(charset.replace(/^["']|["']$/g, '').trim() || 'utf-8').decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Bytes without a charset: nearly always UTF-8, otherwise the old Western one. */
function guess(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function fromQuoted(text) {
  const s = text.replace(/[ \t]+$/gm, '').replace(/=\r?\n/g, '');
  const out = [];
  for (let i = 0; i < s.length; i++) {
    const hex = s[i] === '=' && /^[\da-f]{2}$/i.test(s.slice(i + 1, i + 3));
    out.push(hex ? parseInt(s.slice(i + 1, i + 3), 16) : s.charCodeAt(i) & 255);
    if (hex) i += 2;
  }
  return Buffer.from(out);
}

const unpack = (bytes, encoding = '') =>
  /^base64$/i.test(encoding.trim()) ? Buffer.from(bytes.toString('latin1'), 'base64') : /^quoted-printable$/i.test(encoding.trim()) ? fromQuoted(bytes.toString('latin1')) : bytes;

/** "=?utf-8?B?...?=" in a subject or a name to what it says. */
function words(text = '') {
  // Pieces in a row belong together, and a letter may be cut in two between them.
  return text.replace(/(?:=\?[^?\s]+\?[bq]\?[^?]*\?=\s*)+/gi, (run) => {
    const pieces = [...run.matchAll(/=\?([^?*\s]+)(?:\*[^?\s]*)?\?([bq])\?([^?]*)\?=/gi)].map(([, charset, how, data]) => ({
      charset: charset.toLowerCase(), bytes: /b/i.test(how) ? Buffer.from(data, 'base64') : fromQuoted(data.replace(/_/g, '=20')),
    }));
    const joined = [];
    for (const p of pieces) {
      const last = joined.at(-1);
      if (last?.charset === p.charset) last.bytes = Buffer.concat([last.bytes, p.bytes]);
      else joined.push(p);
    }
    return joined.map((p) => decode(p.bytes, p.charset)).join('') + (/\s$/.test(run) ? ' ' : '');
  }).replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', euro: '€', pound: '£', copy: '©', bull: '•', middot: '·', zwnj: '', zwj: '', shy: '', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', ntilde: 'ñ' };

/** The words of a web page or mail, without its looks. */
function fromHtml(html) {
  return html
    .replace(/<!--[^]*?-->/g, '')
    .replace(/<(style|script|head|title)\b[^]*?<\/\1\s*>/gi, '')
    // What the sender hid from the reader is nobody's text, and a favourite place for tricks.
    .replace(/<(\w+)[^>]*(?:display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?![.\d]))[^>]*>[^]*?<\/\1\s*>/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/t[dh]>/gi, ' ')
    .replace(/<br\b[^>]*>/gi, '\n')
    .replace(/<\/?(?:p|div|tr|table|ul|ol|h[1-6]|blockquote|section|article|header|footer)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
      if (name) return ENTITIES[name] ?? all;
      const n = hex ? parseInt(hex, 16) : Number(dec);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    });
}

/** Tidy lines, and none of the letters that cannot be seen. */
const tidy = (text) => text.replace(/\r\n?/g, '\n').replace(/(?![\n\t])[\p{Cc}\p{DI}\u034f]/gu, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

const WROTE = /^(?:on\b.{8,200}\bwrote:|am\b.{8,200}\bschrieb.{0,80}:|le\b.{8,200}\ba écrit ?:|-{2,} ?original message ?-{2,}|_{20,})$/i;

/** Leaves out the older mails that are quoted under an answer. @returns { text, cut } */
function withoutQuotes(text) {
  const lines = text.split('\n');
  let end = lines.findIndex((l, i) => {
    if (WROTE.test(l.trim()) || WROTE.test(`${l} ${lines[i + 1] || ''}`.trim())) return true;
    return /^(?:from|von|de|da) ?: .+/i.test(l) && lines.slice(i + 1, i + 5).filter((x) => /^(?:sent|to|subject|date|cc|gesendet|datum|an|betreff|envoyé|à|objet|enviado(?: el)?|para|asunto|fecha|inviato|a|oggetto|data) ?: /i.test(x)).length >= 2;
  });
  if (end < 0) {
    end = lines.length;
    while (end && /^(?:>.*|\s*)$/.test(lines[end - 1])) end--;
    if (!lines.slice(end).some((l) => l.startsWith('>'))) return { text, cut: false };
  }
  const kept = lines.slice(0, end).filter((l) => !l.startsWith('>')).join('\n').trim();
  return kept ? { text: kept, cut: true } : { text, cut: false }; // a mail that is nothing but a quote is shown
}

/** "Dana Smith" <dana@example.com>, ann@example.com  to [{ name, address }] */
function addresses(text = '') {
  const parts = text.match(/(?:"(?:[^"\\]|\\.)*"|<[^>]*>|[^,;"<])+/g) || [];
  return parts.map((p) => {
    const m = /^\s*([^]*?)\s*<([^<>\s]+)>\s*$/.exec(p);
    const address = (m ? m[2] : p).trim();
    return { name: m ? words(m[1].replace(/^"|"$/g, '').replace(/\\(.)/g, '$1')) : '', address };
  }).filter((a) => a.address);
}

const ADDRESS = /^[^\s@<>",;:\\()[\]]+@[^\s@<>",;:\\()[\]]+\.[^\s@<>",;:\\()[\].]+$/;
const isAddress = (s) => ADDRESS.test(s);

// ------------------------------------------------------------------- writing ---
const PLAIN = /^[\x20-\x7e]*$/;

/** Text in a header line, in pieces that never cut a letter in two. */
function encodeWords(text) {
  const clean = text.replace(/[\r\n\t]+/g, ' ').trim(); // a line break here would begin a header of its own
  if (PLAIN.test(clean) && !clean.includes('=?')) return clean;
  const pieces = [''];
  for (const c of clean) {
    if (Buffer.byteLength(pieces.at(-1) + c) > 42) pieces.push('');
    pieces[pieces.length - 1] += c;
  }
  return pieces.map((p) => `=?UTF-8?B?${Buffer.from(p).toString('base64')}?=`).join('\r\n ');
}

function encodeAddress({ name, address }) {
  if (!isAddress(address) || !PLAIN.test(address)) throw new Trouble(`“${address}” is not a mail address that I can send to.`, 'odd');
  const n = (name || '').replace(/[\r\n\t]+/g, ' ').trim();
  if (!n) return address;
  return `${PLAIN.test(n) ? `"${n.replace(/["\\]/g, '\\$&')}"` : encodeWords(n)} <${address}>`;
}

/**
 * A finished mail in plain text.
 * @param draft { to, cc, bcc: [{ name, address }], subject, text, answers: { id, references } }
 * @param keepBcc for a draft, which has to remember them; never in what goes out
 */
function compose(draft, from, { date = new Date(), keepBcc = false, id = `<${randomUUID()}@${from.address.split('@')[1]}>` } = {}) {
  const list = (all) => all.map(encodeAddress).join(',\r\n ');
  const ids = (s) => (String(s || '').match(/<[^<>\s]+>/g) || []);
  const answered = ids(draft.answers?.id).slice(0, 1), chain = [...new Set([...ids(draft.answers?.references), ...answered])].slice(-20);
  const head = [
    `From: ${encodeAddress(from)}`,
    draft.to?.length && `To: ${list(draft.to)}`,
    draft.cc?.length && `Cc: ${list(draft.cc)}`,
    keepBcc && draft.bcc?.length && `Bcc: ${list(draft.bcc)}`,
    `Subject: ${encodeWords(draft.subject || '')}`,
    `Date: ${date.toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: ${id}`,
    answered.length && `In-Reply-To: ${answered[0]}`,
    chain.length && `References: ${chain.join('\r\n ')}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
  ].filter(Boolean);
  const body = Buffer.from((draft.text || '').replace(/\r?\n/g, '\r\n')).toString('base64').match(new RegExp(`.{1,${LINE}}`, 'g')) || [];
  return { id, raw: `${head.join('\r\n')}\r\n\r\n${body.join('\r\n')}\r\n` };
}

/** The subject of an answer. */
const re = (subject = '') => (/^re:/i.test(subject.trim()) ? subject.trim() : `Re: ${subject.trim()}`.trim());

module.exports = { decode, guess, unpack, words, fromHtml, tidy, withoutQuotes, addresses, isAddress, compose, re };
