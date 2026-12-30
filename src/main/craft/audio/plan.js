'use strict';
// The list that the model writes for a recording: what it may say, what holds when it says nothing, and what of it makes no sense.
const { parse, clean, byName, stamp } = require('../film/list');
const { LONGEST } = require('../film/ffmpeg');

const PLAN = {
  kind: ['one', ['voice', 'music', 'as it is'], 'voice'],
  use: ['many', { file: ['text', 260], from: ['time', 0], to: ['time', null], cross: ['num', 0, 10, 0] }, 60],
  cut: ['many', { file: ['text', 260, ''], from: ['time'], to: ['time'], why: ['text', 200, ''] }, 400],
  fillers: ['yes', false],
  clean: ['some', { hum: ['num', 50, 60, 'auto', ['auto', false, 0]], noise: ['num', 0, 24, 'auto', ['auto', false]], gate: ['num', 0, 24, 'auto', ['auto', false]], from: ['time', null], to: ['time', null] }],
  voice: ['some', { high: ['num', 20, 600, 80, [0, false]], low: ['num', 1000, 20000, 0, [0, false]], eq: ['many', { hz: ['num', 30, 18000], gain: ['num', -12, 12], q: ['num', 0.2, 12, 1], kind: ['one', ['peak', 'lowshelf', 'highshelf'], 'peak'] }, 8], deess: ['num', 0, 15, 'auto', ['auto', false]], compress: ['one', ['none', 'gentle', 'medium', 'firm'], 'medium'], level: ['yes', true] }],
  pauses: ['some', { longer: ['num', 0.3, 30, 1.2], keep: ['num', 0.1, 5, 0.6] }],
  music: ['many', { file: ['text', 260], at: ['time', 0], to: ['time', null], from: ['time', 0], gain: ['num', -40, 6, -8], duck: ['num', 0, 30, 12], loop: ['yes', false], fadeIn: ['num', 0, 20, 1], fadeOut: ['num', 0, 30, 3] }, 12],
  lead: ['num', 0, 60, 0], tail: ['num', 0, 60, 0], fadeIn: ['num', 0, 20, 0], fadeOut: ['num', 0, 30, 0],
  chapters: ['many', { file: ['text', 260, ''], at: ['time'], title: ['text', 80] }, 100],
  split: ['yes', false], each: ['yes', false],
  out: ['some', { lufs: ['num', -31, -6, null, ['keep']], ceiling: ['num', -9, -0.1, -1], channels: ['one', ['auto', 'mono', 'stereo'], 'auto'], formats: ['words'], kbps: ['num', 32, 320, null], bits: ['one', [16, 24], 16] }],
  tags: ['some', { title: ['text', 120, ''], artist: ['text', 120, ''], album: ['text', 120, ''], year: ['text', 10, ''], genre: ['text', 40, ''], comment: ['text', 400, ''], track: ['text', 10, ''] }],
};
const FORMATS = ['wav', 'mp3', 'm4a', 'flac', 'srt', 'txt'];
const VOICE_EQ = [{ hz: 240, gain: -2, q: 0.9, kind: 'peak' }, { hz: 3600, gain: 2, q: 0.8, kind: 'peak' }];

/** @param seen { media: { a1: { seconds, … } }, words: { a1: […] } }  @returns { plan, bad: [] } */
function read(source, seen) {
  const bad = [], raw = parse(source);
  if (typeof raw.out === 'string' || Array.isArray(raw.out)) raw.out = { formats: raw.out };
  const formats = typeof raw.out?.formats === 'string' ? raw.out.formats.split(/[\s,]+/) : raw.out?.formats;
  if (raw.out && typeof raw.out === 'object') { raw.out = { ...raw.out }; delete raw.out.formats; }
  const { out: [, outs], ...rest } = PLAN, { formats: _, ...known } = outs, p = clean(raw, { ...rest, out: ['some', known] }, bad), media = seen?.media || {}, first = Object.keys(media)[0];
  byName([p.use, p.cut, p.music, p.chapters], media);
  const has = (id, where) => { if (!Object.hasOwn(media, id)) { bad.push(`${where}: there is no file “${id}”, only ${Object.keys(media).join(', ')}`); return false; } return true; };
  p.out ||= { lufs: null, ceiling: -1, channels: 'auto', kbps: null, bits: 16 };
  p.out.formats = Array.isArray(formats) ? [...new Set(formats.map((f) => String(f).toLowerCase()))] : [];
  for (const f of p.out.formats) if (!FORMATS.includes(f)) bad.push(`out.formats: “${f}” is none of ${FORMATS.join(', ')}`);
  if (!p.use.length && first) p.use = [{ file: first, from: 0, to: null, cross: 0 }];
  p.use.forEach((u, i) => { if (!has(u.file, `use[${i}]`)) return; const end = media[u.file].seconds; if (u.from >= end) bad.push(`use[${i}] begins at ${u.from} s, but ${u.file} ends at ${end.toFixed(1)} s`); if (u.to !== null && u.to <= u.from) bad.push(`use[${i}] ends before it begins`); });
  for (const [k, list] of [['cut', p.cut], ['chapters', p.chapters]]) list.forEach((c, i) => { c.file ||= p.use[0]?.file || first; if (has(c.file, `${k}[${i}]`) && (c.at ?? c.from) > media[c.file].seconds) bad.push(`${k}[${i}] is behind the end of ${c.file}, which is ${media[c.file].seconds.toFixed(1)} s long`); if (k === 'cut' && c.to <= c.from) bad.push(`cut[${i}] ends before it begins`); });
  p.music.forEach((m, i) => { if (has(m.file, `music[${i}]`) && m.from >= media[m.file].seconds) bad.push(`music[${i}] begins behind the end of ${m.file}`); });
  const long = p.each ? 0 : p.use.reduce((n, u) => n + (Object.hasOwn(media, u.file) ? Math.max(0, Math.min(u.to ?? Infinity, media[u.file].seconds) - u.from) : 0), 0);
  if (long > LONGEST) bad.push(`use would be ${stamp(long)} long together, but at most ${LONGEST / 3600} hours are possible`);
  p.music.forEach((m, i) => { if (m.loop && Object.hasOwn(media, m.file) && media[m.file].seconds - m.from < 1) bad.push(`music[${i}] is too short to be played again and again: it needs at least a second`); });
  if (p.music.some((m) => p.use.some((u) => u.file === m.file)) && p.kind === 'voice') bad.push('The same file is the voice and the music under it');
  if (p.clean?.from != null && !(p.clean.to > p.clean.from)) bad.push('clean.from and clean.to have to name a stretch with nothing but noise');
  if (p.each && (p.split || p.music.length || new Set(p.use.map((u) => u.file)).size < p.use.length)) bad.push('each works on every file by itself: no split, no music, and each file once in use');
  if (p.split && p.chapters.length < 2) bad.push('split needs at least two chapters: that is where it is cut');
  if (p.fillers && !Object.values(seen?.words || {}).some((w) => w.length)) bad.push('fillers needs to know what is said, and that is not known here. Leave it out');
  if (p.kind === 'voice') { const on = p.voice === null && raw.voice === false; p.voice = on ? { high: 0, eq: [], deess: false, compress: 'none', level: false } : p.voice || { high: 80, eq: VOICE_EQ, deess: 'auto', compress: 'medium', level: true }; if (!on && !raw.voice?.eq) p.voice.eq = VOICE_EQ; p.clean = raw.clean === false ? { hum: 0, noise: 0, gate: 0 } : p.clean || { hum: 'auto', noise: 'auto', gate: 'auto' }; }
  else p.voice = raw.voice ? { ...p.voice, high: raw.voice.high ? p.voice.high : 0, compress: raw.voice.compress ? p.voice.compress : 'none' } : null; // a song is not treated like a voice unless they say so
  return { plan: p, bad };
}

/** What it says of a recording to the model. */
function about(id, m) {
  const list = (a, most, f) => (a.length ? `${a.slice(0, most).map(f).join(', ')}${a.length > most ? ` and ${a.length - most} more` : ''}` : 'none');
  return `${id}: “${m.name}”, ${stamp(m.seconds, 1)} (${m.seconds.toFixed(1)} s), ${m.twin ? 'stereo with the same on both sides' : m.channels === 1 ? 'mono' : 'stereo'}, ${m.hz} Hz. Loudness ${m.lufs} LUFS, range ${m.range} LU, true peak ${m.truePeak} dB${m.clipped ? `, clipped in ${m.clipped} places` : ''}. Quiet moments ${m.noise} dB, voice ${m.voice} dB, so ${m.snr} dB apart${m.snr < 26 ? ' (noisy)' : ''}. ${m.hum ? `Hum of the mains at ${m.hum.hz} Hz. ` : ''}${m.harsh > -13 ? 'Sharp s-sounds. ' : ''}Pauses of a second and more: ${list(m.pauses, 40, ([a, b]) => `${a.toFixed(1)}-${b.toFixed(1)}`)}. Louder or quieter passages from: ${list(m.jumps, 12, (j) => `${j.at} s (${j.by > 0 ? '+' : ''}${j.by} dB)`)}.`;
}

module.exports = { read, about, FORMATS };
