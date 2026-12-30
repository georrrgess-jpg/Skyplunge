'use strict';
// Captions of a video as one plain list, whatever shape the page has them in: [{ at, to, text }] in seconds, each word
// once. YouTube's automatic ones roll: every line comes again with the next one under it, which would make a search
// find everything twice. From the list come the passages, which are what is looked through and what the model gets.

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '', rlm: '' };
const unescaped = (s) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, d, x, n) => (d || x ? String.fromCodePoint(Math.min(0x10ffff, d ? Number(d) : parseInt(x, 16))) : NAMED[n.toLowerCase()] ?? all));
/** What is said: without markup, stage directions and music signs. "[Applause]" is nobody's words. */
const said = (s) => unescaped(unescaped(String(s ?? '')).replace(/<[^>]*>/g, ' ')).replace(/[\u200b-\u200f\u2028-\u202e\ufeff\p{Cc}]+/gu, ' ')
  .replace(/^\s*(?:>>+|-)\s*/, '').replace(/[[(（](?:music|applause|laughter|laughs|silence|inaudible|cheering|__+|♪+|no audio|background noise|musik|musique|música)[^\])）]{0,20}[\])）]/gi, ' ').replace(/[♪♫]+/g, ' ').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
/** "01:02:03.500", "2:03,5" or "3723.5s", in seconds. */
function clock(s) {
  const m = /^\s*(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,:](\d{1,3}))?\s*$/.exec(s);
  if (m) return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(`0.${m[4] || 0}`);
  const n = /^\s*(\d+(?:\.\d+)?)\s*(ms|s)?\s*$/.exec(s);
  return n ? Number(n[1]) / (n[2] === 'ms' ? 1000 : 1) : NaN;
}

const STAMP = '(?:\\d+:)?\\d{1,2}:\\d{1,2}(?:[.,]\\d{1,3})?';
/** WebVTT, SubRip and YouTube's .sbv: a line with two times, then words until an empty line. */
function fromLines(text) {
  const out = [], line = new RegExp(`^\\s*(${STAMP})\\s*(?:-->|,)\\s*(${STAMP})(?:\\s.*)?$`);
  const parts = [];
  let now = null;
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const m = line.exec(raw), head = /^PART ([\d.]+) ([\d.]+)$/.exec(raw);
    if (head) { parts.push({ at: Number(head[1]), long: Number(head[2]), first: out.length, clock: null }); now = null; continue; }
    if (parts.length && !now && raw.startsWith('X-TIMESTAMP-MAP=')) { parts.at(-1).clock = clockOfPart(raw); continue; }
    if (m) { now = [clock(m[1]), clock(m[2]), '']; out.push(now); continue; }
    if (!raw.trim()) { now = null; continue; }
    if (now) now[2] += `${now[2] ? '\n' : ''}${raw}`;
  }
  return parts.length ? joined(out, parts) : out;
}
/** Which moment on the clock of the film a piece means by 0:00. @returns seconds, on a clock that begins anywhere */
function clockOfPart(raw) {
  const ts = /MPEGTS:(\d+)/.exec(raw), local = /LOCAL:([\d:.]+)/.exec(raw), at = local ? clock(local[1]) : 0;
  return ts && Number.isFinite(at) ? Number(ts[1]) / 90000 - at : null;
}
const ROUND = 2 ** 33 / 90000; // after so many seconds that clock begins again
/** Captions that came in pieces (see in-page.js): all times on one clock, and what stands in two pieces once. */
function joined(rows, parts) {
  const out = [], had = new Set(), start = parts.find((p) => p.clock !== null)?.clock ?? 0;
  let round = 0, last = start;
  for (const [i, p] of parts.entries()) {
    const mine = rows.slice(p.first, parts[i + 1]?.first ?? rows.length), end = mine.at(-1)?.[1] ?? 0;
    let add = 0;
    if (p.clock !== null) {
      if (p.clock + round < last - ROUND / 2) round += ROUND;
      last = p.clock + round;
      add = last - start;
    }
    // Some count from the beginning of each piece and do not say so.
    if (!add && p.at > p.long + 1 && end <= p.long + 1) add = p.at;
    for (const [a, b, words] of mine) {
      const row = [Math.round((a + add) * 1000) / 1000, Math.round((b + add) * 1000) / 1000, words], k = JSON.stringify(row);
      if (!had.has(k)) { had.add(k); out.push(row); }
    }
  }
  return out;
}
/** YouTube's own json3, which its player loads. */
function fromJson(text) {
  const data = JSON.parse(text);
  if (Array.isArray(data.events)) return data.events.filter((e) => e.segs).map((e) => [e.tStartMs / 1000, (e.tStartMs + (e.dDurationMs || 0)) / 1000, e.segs.map((s) => s.utf8 || '').join('')]);
  const list = Array.isArray(data) ? data : data.cues || data.captions || data.segments || data.transcript || [];
  return list.map((c) => [Number(c.start ?? c.startTime ?? c.from ?? c.offset), Number(c.end ?? c.endTime ?? c.to ?? NaN), c.text ?? c.content ?? c.body ?? '']);
}
/** <text start dur>, <p t d> and TTML's <p begin end>. */
function fromXml(text) {
  const out = [];
  for (const [, tag, head, body] of text.matchAll(/<(text|p)\b([^>]*)>([^]*?)<\/\1>/g)) {
    const of = (n) => new RegExp(`\\b${n}="([^"]*)"`).exec(head)?.[1], ms = tag === 'p' && of('t') !== undefined;
    const at = ms ? Number(of('t')) / 1000 : clock(of('start') ?? of('begin') ?? ''), long = ms ? Number(of('d')) / 1000 : clock(of('dur') ?? '');
    out.push([at, Number.isFinite(long) ? at + long : clock(of('end') ?? ''), body.replace(/<br\s*\/?>/g, ' ')]);
  }
  return out;
}
/** @returns rows [from, to, words] of a caption file, or [] for one of an unknown kind */
function rowsOf(text) {
  text = String(text || '').replace(/^\ufeff/, '').trim();
  try {
    if (/^[[{]/.test(text)) return fromJson(text);
    if (/^<\??\w/.test(text)) return fromXml(text);
    return fromLines(text);
  } catch { return []; }
}

const words = (s) => s.split(' ');
const bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
/** How many words at the start of `next` are the end of `last`: rolling captions say them again. */
function again(last, next) {
  const a = last.map(bare), b = next.map(bare);
  for (let n = Math.min(a.length, b.length); n > 0; n--) if (b.slice(0, n).every((w, i) => w === a[a.length - n + i])) return n;
  return 0;
}
/**
 * One clean list out of rows. @param length of the video in seconds, for the end of the last one
 * @returns [{ at, to, text }]
 */
function cuesOf(rows, { length = 0 } = {}) {
  const out = [];
  const list = rows.map(([at, to, text]) => ({ at: Number(at), to: Number(to), raw: String(text ?? '') })).filter((c) => Number.isFinite(c.at) && c.at >= 0).sort((a, b) => a.at - b.at);
  for (const [i, c] of list.entries()) {
    let text = said(c.raw);
    if (!text) continue;
    const next = list[i + 1]?.at ?? (length || c.at + 5);
    const to = Number.isFinite(c.to) && c.to > c.at ? c.to : Math.max(c.at + 0.5, next), last = out.at(-1);
    if (last && c.at - last.to < 1.2) {
      const tail = words(out.slice(-3).map((x) => x.text).join(' ')).slice(-40), now = words(text), n = again(tail, now);
      // One word that comes twice is somebody who says it twice; a whole line that does is a rolling caption.
      if (n >= Math.min(3, now.length) && (n > 1 || now.length === 1 && c.at - last.at < 0.6)) { text = now.slice(n).join(' '); if (!text) { last.to = Math.max(last.to, to); continue; } }
    }
    out.push({ at: c.at, to, text });
  }
  for (const [i, c] of out.entries()) if (out[i + 1] && c.to > out[i + 1].at) c.to = Math.max(c.at + 0.2, out[i + 1].at);
  return out;
}

const ENDS = /[.!?…]["”')\]]?$/, PASSAGE = { words: 55, seconds: 28, most: 90 };
/**
 * Joins the cues into passages of a few sentences, each with the second it begins. A pause, the end of a sentence and a
 * new chapter are good places to cut. @returns [{ id, at, to, text, cues: [from, to), chapter }]
 */
function passagesOf(cues, chapters = []) {
  const out = [];
  let now = null, count = 0;
  const chapterAt = (at) => chapters.findLast((c) => c.at <= at + 0.5) || null;
  for (const [i, c] of cues.entries()) {
    const here = chapterAt(c.at), pause = i ? c.at - cues[i - 1].to : 0;
    const full = now && (count >= PASSAGE.most || c.to - now.at > PASSAGE.seconds * 1.6 || here !== now.of || pause > 2.5 || ((count >= PASSAGE.words || c.to - now.at > PASSAGE.seconds) && (ENDS.test(cues[i - 1].text) || pause > 0.7)));
    if (!now || full) { now = { id: out.length + 1, at: c.at, to: c.to, text: '', cues: [i, i], of: here }; out.push(now); count = 0; }
    now.text += `${now.text ? ' ' : ''}${c.text}`;
    now.to = c.to;
    now.cues[1] = i + 1;
    count += words(c.text).length;
  }
  return out.map(({ of, ...p }) => ({ ...p, chapter: of?.title || '' }));
}

/** "4:12" or "1:04:12" */
const timeOf = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, two = (n) => String(n).padStart(2, '0'); return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; };
/** "4 minutes 12", as it is said out loud */
function spokenTime(s) {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = s % 60, of = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  return [h && of(h, 'hour'), m && of(m, 'minute'), (r || (!h && !m)) && !h && (m ? String(r) : of(r, 'second'))].filter(Boolean).join(' ');
}

module.exports = { rowsOf, cuesOf, passagesOf, clock, said, bare, timeOf, spokenTime };
