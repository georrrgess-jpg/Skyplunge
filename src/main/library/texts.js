'use strict';
// The words in plain text, Markdown, tables with commas, web pages, rich text and saved mails.
const { table } = require('./office');

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', euro: '€', pound: '£', yen: '¥', copy: '©', reg: '®', trade: '™', bull: '•', middot: '·', deg: '°', laquo: '«', raquo: '»', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', aacute: 'á', acirc: 'â', ccedil: 'ç', ntilde: 'ñ', oacute: 'ó', iacute: 'í', uacute: 'ú' };
const entities = (s) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, d, x, n) => (n ? NAMED[n] ?? all : String.fromCodePoint(Math.min(0x10ffff, parseInt(d || x, d ? 10 : 16)) || 32)));

/** Bytes to text, whatever program wrote them. */
function decode(buf, charset = '') {
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
  if (charset && !/^utf-?8$/i.test(charset)) {
    try {
      return new TextDecoder(charset).decode(buf);
    } catch {}
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    // A text that was cut short in the middle of a letter is still UTF-8.
    const loose = new TextDecoder('utf-8').decode(buf);
    return (loose.match(/\ufffd/g) || []).length <= 1 ? loose : new TextDecoder('windows-1252').decode(buf);
  }
}

function text(s, out) {
  if (/\0/.test(s.slice(0, 2000))) throw new Error('this is no text');
  for (const p of s.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) out.para(p);
}

function markdown(s, out) {
  let para = [];
  const end = () => (out.para(para.join('\n')), (para = []));
  for (const line of s.replace(/\r\n?/g, '\n').replace(/^---\n[^]*?\n---\n/, '').split('\n')) {
    const h = /^#{1,6}\s+(.+?)\s*#*$/.exec(line);
    if (h) end(), out.head(h[1].replace(/[*_`]/g, ''));
    else if (!line.trim()) end();
    else para.push(line.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|__|`/g, ''));
  }
  end();
}

function csv(s, out) {
  const lines = s.slice(0, 5000).split('\n');
  // A quoted column name can contain more commas than a TSV header has tabs.
  const first = out.table ? lines.map((line) => line.replace(/"[^"]*"/g, '')).find((line) => /[\t;,|]/.test(line)) || '' : lines[0];
  const mark = ['\t', ';', ',', '|'].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < s.length && rows.length < 20000; i++) {
    const c = s[i];
    if (quoted) c !== '"' ? (cell += c) : s[i + 1] === '"' ? (cell += '"', i++) : (quoted = false);
    else if (c === '"' && !cell) quoted = true;
    else if (c === mark || c === '\n') {
      row.push(cell.trim());
      cell = '';
      if (c === '\n') rows.push(row), (row = []);
    } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) rows.push([...row, cell.trim()]);
  table(rows, out);
}

function html(s, out) {
  out.title ||= entities(/<title[^>]*>([^<]*)/i.exec(s)?.[1] || '').replace(/\s+/g, ' ').trim();
  const body = s.replace(/<!--[^]*?-->|<(script|style|noscript|svg|template|head|nav)\b[^]*?<\/\1\s*>/gi, ' ').replace(/\s+/g, ' ')
    .replace(/<\/t[dh]\s*>/gi, ' | ').replace(/<h[1-6]\b[^>]*>/gi, '\n\u0001').replace(/<(?:\/h[1-6]|\/?(?:p|div|li|tr|table|section|article|ul|ol|blockquote|pre|header|footer|dt|dd)|br|hr)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, '');
  let para = [];
  const end = () => (out.para(para.join('\n')), (para = []));
  for (const line of entities(body).split('\n')) {
    const t = line.replace(/(?<![\s|])[\s|]+$/, '').trim();
    if (t.startsWith('\u0001')) end(), out.head(t.slice(1));
    else if (t) para.push(t), para.join('\n').length > 400 && end();
  }
  end();
}

const HIDDEN = /^(?:fonttbl|colortbl|stylesheet|info|pict|object|themedata|colorschememapping|datastore|latentstyles|listtable|listoverridetable|rsidtbl|generator|xmlnstbl|header|footer|headerl|headerr|footerl|footerr|fldinst)$/;
function rtf(buf, out) {
  const s = buf.toString('latin1');
  if (!s.startsWith('{\\rtf')) throw new Error('not a rich text document');
  const page = new TextDecoder(`windows-${/\\ansicpg(\d+)/.exec(s)?.[1] || 1252}`);
  let said = '', skip = 0, bytes = [];
  const stack = [];
  const flush = () => bytes.length && (said += page.decode(Uint8Array.from(bytes)), (bytes = []));
  let hidden = false, uc = 1;
  const re = /\\([a-z]+)(-?\d+)? ?|\\'([\da-f]{2})|\\([^a-z])|([{}])|([^\\{}\r\n]+)/gi;
  for (let m; (m = re.exec(s)); ) {
    const [, word, num, hex, sign, brace, plain] = m;
    if (hex) {
      if (skip > 0) skip--;
      else if (!hidden) bytes.push(parseInt(hex, 16));
      continue;
    }
    flush();
    if (brace === '{') stack.push({ hidden, uc });
    else if (brace === '}') ({ hidden, uc } = stack.pop() || { hidden: false, uc: 1 });
    else if (sign === '*') hidden = true;
    else if (hidden) continue;
    else if (word) {
      if (HIDDEN.test(word)) hidden = true;
      else if (word === 'par' || word === 'sect' || word === 'page') said += '\n\n';
      else if (word === 'line' || word === 'row') said += '\n';
      else if (word === 'tab' || word === 'cell') said += word === 'cell' ? ' | ' : ' ';
      else if (word === 'uc') uc = Number(num);
      else if (word === 'u') (said += String.fromCharCode((Number(num) + 65536) % 65536)), (skip = uc);
      else if (word === 'emdash') said += '—';
      else if (word === 'endash') said += '–';
      else if (/^[lr]dblquote$/.test(word)) said += '"';
      else if (/^[lr]quote$/.test(word)) said += '’';
      else if (word === 'bullet') said += '•';
    } else if (sign) said += sign === '~' ? ' ' : /[\\{}]/.test(sign) ? sign : '';
    else if (plain) {
      const kept = plain.slice(skip);
      skip = Math.max(0, skip - plain.length);
      said += kept;
    }
  }
  flush();
  text(said, out);
}

// --- mails -----------------------------------------------------------------------------------
const quoted = (s) => Buffer.from(s.replace(/=\r?\n/g, '').replace(/=([\da-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1');
/** "=?utf-8?Q?R=C3=A9ponse?=" in the subject and the names */
const unfold = (s) => s.replace(/(=\?[^?]+\?[bq]\?[^?]*\?=)\s+(?==\?)/gi, '$1').replace(/=\?([^?*]+)[^?]*\?([bq])\?([^?]*)\?=/gi, (_, set, how, body) => decode(/b/i.test(how) ? Buffer.from(body, 'base64') : quoted(body.replace(/_/g, ' ')), set));

/** One part of a mail: its headers and what is in it, with the parts inside that. */
function mime(s, depth = 0) {
  const cut = /\r?\n\r?\n/.exec(s), top = cut ? s.slice(0, cut.index) : s, body = cut ? s.slice(cut.index + cut[0].length) : '';
  const headers = {};
  for (const line of top.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) headers[line.slice(0, i).toLowerCase()] ??= line.slice(i + 1).trim();
  }
  const type = headers['content-type'] || 'text/plain', named = (k) => new RegExp(`${k}\\*?="?([^";]+)`, 'i').exec(`${type};${headers['content-disposition'] || ''}`)?.[1];
  const edge = named('boundary');
  if (/^multipart\//i.test(type) && edge && depth < 6) return { headers, parts: body.split(`--${edge}`).slice(1).filter((p) => !p.startsWith('--')).map((p) => mime(p.replace(/^\r?\n/, ''), depth + 1)) };
  const how = headers['content-transfer-encoding'] || '';
  const file = named('filename') || (/^(?!text\/|multipart\/)/i.test(type) && named('name'));
  if (file) return { headers, file: unfold(file) };
  return { headers, type, text: decode(/base64/i.test(how) ? Buffer.from(body, 'base64') : /quoted/i.test(how) ? quoted(body) : Buffer.from(body, 'latin1'), named('charset')) };
}

function eml(buf, out) {
  const mail = mime(buf.toString('latin1')), flat = [];
  const each = (p) => (p.parts ? p.parts.forEach(each) : flat.push(p));
  each(mail);
  // Letters outside of ASCII stand in the headers as they are in newer mails.
  const line = (k) => unfold(decode(Buffer.from(mail.headers[k] || '', 'latin1'))).replace(/\s+/g, ' ').trim();
  if (!line('from') && !line('subject')) throw new Error('this is no mail');
  out.title = line('subject');
  const files = flat.filter((p) => p.file).map((p) => p.file);
  out.section = [line('from') && `From ${line('from')}`, line('date').replace(/ [+-]\d{4}.*$/, '')].filter(Boolean).join(', ').slice(0, 140);
  out.para([`From: ${line('from')}`, `To: ${line('to')}`, `Date: ${line('date')}`, `Subject: ${line('subject')}`, files.length && `Attached: ${files.join(', ')}`].filter(Boolean).join('\n'));
  const said = flat.filter((p) => p.text && /^text\/plain/i.test(p.type));
  if (said.some((p) => p.text.trim())) said.forEach((p) => text(p.text, out));
  else flat.filter((p) => p.text && /^text\/html/i.test(p.type)).forEach((p) => {
    const { title } = out;
    html(p.text, out);
    out.title = title;
  });
}

module.exports = { decode, text, markdown, csv, html, rtf, eml };
