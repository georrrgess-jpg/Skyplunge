'use strict';
// Turns a cut (see README.md) into the files that editing programs open: FCPXML for DaVinci Resolve and Final Cut, the older Final Cut 7 XML
// for Premiere Pro, OpenTimelineIO, an EDL, and subtitles and chapters. Nothing is read or written here: a cut goes in, a text comes out.
//
// How a cross is carried over: in the cut two clips overlap by cross.frames. Editors keep one cut in the middle of the overlap and borrow the
// rest of both clips as handles. So the picture track is the same clips, each trimmed to its cut points, and always sums up to cut.frames.
//
// Checked with other people's readers (OpenTimelineIO and its three adapters) and Apple's DTD. NOT tried in DaVinci Resolve, Premiere or
// Final Cut themselves, as none of them can run here; what they are known or likely to leave out stands at each format.

// Exact numbers as fractions of whole numbers, as 1001/30000 of a second added up as decimals is a frame off sooner or later.
const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a < 0n ? -a : a; };
const frac = (n, d = 1) => { let a = BigInt(n), b = BigInt(d); if (b < 0n) { a = -a; b = -b; } const g = gcd(a, b) || 1n; return { n: a / g, d: b / g }; };
const add = (a, b) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a, b) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a, b) => frac(a.n * b.n, a.d * b.d);
const div = (a, b) => frac(a.n * b.d, a.d * b.n);
const num = (a) => Number(a.n) / Number(a.d);
const round = (a) => { const n = 2n * a.n + a.d, d = 2n * a.d; return Number((n - ((n % d) + d) % d) / d); }; // half goes up, also below 0
const ZERO = frac(0), secs = (a) => (a.d === 1n ? `${a.n}s` : `${a.n}/${a.d}s`);

const RATES = [[24000, 1001], [24, 1], [25, 1], [30000, 1001], [30, 1], [48000, 1001], [48, 1], [50, 1], [60000, 1001], [60, 1], [120000, 1001], [120, 1]];
/** The frame rate as a fraction. Phones write 29.98 or 30.003 where they mean a usual rate, and odd fractions would not fit into the files. */
function rateOf(rate) {
  const fps = Array.isArray(rate) ? rate[0] / rate[1] : Number(rate);
  if (!(fps > 0) || !Number.isFinite(fps)) return null;
  const usual = RATES.find(([n, d]) => Math.abs(n / d - fps) < 0.006);
  return usual ? frac(...usual) : frac(Math.round(fps * 1000), 1000);
}
const whole = (rate) => Math.round(num(rate)); // 30 for 29.97: what timecode counts to
const ntsc = (rate) => rate.d === 1001n;
const drops = (rate) => ntsc(rate) && whole(rate) % 30 === 0; // only 29.97 and 59.94 have a drop-frame count

/** Frames as timecode. Drop-frame leaves out the first numbers of each minute but the tenth, so that the clock stays right. */
function timecode(frames, rate, df = drops(rate)) {
  const f = whole(rate), skip = f / 15, per10 = f * 600 - skip * 9;
  let n = Math.max(0, Math.round(frames));
  if (df) { const tens = Math.floor(n / per10), rest = n % per10; n += tens * skip * 9 + (rest < f * 60 ? 0 : skip * (1 + Math.floor((rest - f * 60) / (f * 60 - skip)))); }
  const two = (v) => String(v).padStart(2, '0');
  return `${two(Math.floor(n / f / 3600) % 24)}:${two(Math.floor(n / f / 60) % 60)}:${two(Math.floor(n / f) % 60)}${df ? ';' : ':'}${two(n % f)}`;
}
/** The other way: which frame a timecode names. Here it comes as seconds, “01:00:00:12” as 3600 and 12 frames, as the cut has it in `tc`. */
function counted(tc, rate, df = drops(rate)) {
  const f = whole(rate), s = Math.floor((tc || 0) + 1e-6), m = Math.floor(s / 60);
  return s * f + Math.min(f - 1, Math.max(0, Math.round(((tc || 0) - s) * num(rate)))) - (df ? (f / 15) * (m - Math.floor(m / 10)) : 0);
}

// Characters that XML has no way to write are left out, or the whole file would not open.
// eslint-disable-next-line no-control-regex
const clean = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
const esc = (s) => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\r?\n|\r/g, '&#10;');
const line = (s) => clean(s).replace(/\s+/g, ' ').trim();

/** The address of a file, for a Windows path as well as for one on Linux, wherever this runs. @param host 'localhost' as Final Cut 7 wrote it */
function url(file, host = '') {
  const part = (s) => encodeURIComponent(clean(s)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const win = /^([a-z]:)[\\/]/i.exec(file), share = /^\\\\([^\\/]+)[\\/]/.exec(file);
  if (win) return `file://${host}/${win[1]}/${file.slice(3).split(/[\\/]+/).map(part).join('/')}`;
  if (share) return `file://${part(share[1])}/${file.slice(share[0].length).split(/[\\/]+/).map(part).join('/')}`;
  return `file://${host}${file.startsWith('/') ? '' : '/'}${file.split('/').map(part).join('/')}`;
}

// ---------------------------------------------------------------------------------------------------------------- what all formats need

/** A clip's place in its file. `src(k)`: seconds from the start of the file at k frames of the timeline after the clip begins. */
function source(cut, clip, { exact = false } = {}) {
  const fps = rateOf(cut.rate || cut.fps), media = cut.media[clip.media];
  if (!media) throw new Error(`The cut has no media “${clip.media}”.`);
  const still = media.kind === 'image', sound = media.kind === 'audio';
  const rate = still ? fps : sound ? (exact ? frac(Math.round(media.hz || 48000)) : fps) : rateOf(media.rate) || fps;
  const speed = still || !(clip.speed > 0) ? frac(1) : frac(Math.round(clip.speed * 1000) || 1, 1000);
  const total = still ? 0 : Math.max(1, Math.round((media.seconds || 0) * num(rate))), need = Math.ceil(num(mul(div(frac(clip.frames), fps), mul(speed, rate))) - 1e-9);
  let first = still ? 0 : Math.max(0, Math.round((clip.from || 0) * num(rate)));
  // Rounding must not ask for a frame after the last one: editors show such a clip as “media offline”. More than that is not ours to hide.
  if (!still && first + need > total && first + need - total <= Math.ceil(num(rate) / num(fps)) + 1) first = Math.max(0, total - need);
  // A file may count drop-frame (`df`, a ; in its timecode) or not: after an hour that is 108 frames apart, and the clip would be offline.
  const df = Boolean(media.df) && drops(rate), zero = still || sound ? 0 : counted(media.tc, rate, df), tc = div(frac(zero), rate);
  const src = (k) => add(div(frac(first), rate), mul(div(frac(k), fps), speed));
  /** The same on a frame of the source. */
  const frame = (k) => (still ? 0 : round(mul(src(k), rate)));
  return { media, still, sound, rate, speed, total, first, zero, tc, df, src, frame };
}

/** V1 trimmed to its cut points: { clip, i, start, end, head, tail, cross } with head and tail the frames that lie under the crosses. */
function spine(cut) {
  const list = cut.video || [], at = (i) => (list[i].cross && i ? list[i].at + Math.floor(list[i].cross.frames / 2) : list[i].at);
  return list.map((clip, i) => {
    const start = at(i), end = i + 1 < list.length ? at(i + 1) : cut.frames;
    return { clip, i, start, end, frames: end - start, head: start - clip.at, tail: clip.at + clip.frames - end, cross: i && clip.cross?.frames > 0 ? { kind: 'dissolve', ...clip.cross, at: clip.at } : null };
  });
}
/** Nothing may hang out over the end, as the whole would get longer than the film. */
const inside = (cut, list) => (list || []).map((c) => { const at = Math.max(0, c.at); return { ...c, at, frames: Math.min(c.frames, cut.frames - at) }; }).filter((c) => c.frames > 0).sort((a, b) => a.at - b.at);
/** Things that overlap go to tracks above each other. */
function tracks(list) {
  const out = [];
  for (const c of list) { const free = out.find((t) => t.at(-1).at + t.at(-1).frames <= c.at); free ? free.push(c) : out.push([c]); }
  return out;
}
const loud = (clip) => clip.gain !== null && clip.gain !== undefined;
/** Whether a clip is heard with the sound of its own file. */
const audible = (cut, clip) => loud(clip) && !clip.sound && cut.media[clip.media]?.kind === 'video' && cut.media[clip.media].channels !== 0;
/** What is heard with a clip: itself, the piece of another file that stands in for its sound (a separate microphone), or null. */
const voice = (cut, clip) => (audible(cut, clip) ? clip : loud(clip) && clip.sound && cut.media[clip.sound.media] ? { id: clip.id, media: clip.sound.media, from: clip.sound.from || 0, at: clip.at, frames: clip.frames, speed: clip.speed, gain: clip.gain, cross: clip.cross, apart: true } : null);

/**
 * Where the picture stands, reckoned as render.js does it. `size`: times its own pixels to fill the frame (or fit into it); at(zoom) gives the place of
 * its middle in pixels from the middle of the frame (right and down count up). The focus comes to the middle as far as the picture reaches, so no edge is ever bare.
 */
function picture(cut, clip) {
  const m = cut.media[clip.media], w = m.width || cut.width, h = m.height || cut.height, fill = (clip.fit || 'fill') === 'fill';
  const size = (fill ? Math.max : Math.min)(cut.width / w, cut.height / h), focus = clip.focus || [0.5, 0.5], [a, b] = clip.zoom || [1, 1];
  const off = (k, long, room, z) => { const reach = Math.max(0, long - room) / 2, still = fill ? Math.max(-reach, Math.min(reach, (0.5 - focus[k]) * long)) : 0; return still * z + (0.5 - (fill ? [0.5, 0.42][k] : focus[k])) * (z - 1) * room + 0; };
  return { w, h, size, fill, zoom: [a, b], at: (z) => [off(0, w * size, cut.width, z), off(1, h * size, cut.height, z)] };
}

/** Looks as slope, offset, power and saturation (ASC CDL), which grading programs share. The clip’s own first, then the whole film’s, as in render.js; the warmth is measured from what ffmpeg’s colorbalance does there to a mid grey. */
function cdl(...looks) {
  const slope = [1, 1, 1], offset = [0, 0, 0], got = looks.filter(Boolean);
  let sat = 1, any = false;
  for (const l of got) {
    const c = l.contrast ?? 1, b = l.brightness ?? 0, warm = Math.max(-1, Math.min(1, l.warmth ?? 0)) * 0.125;
    if (c !== 1 || b || warm || (l.saturation ?? 1) !== 1) any = true;
    [1 + warm, 1, 1 - warm].forEach((w, i) => { const s = c * w, o = (1 - c) / 2 + b; slope[i] *= s; offset[i] = offset[i] * s + o; });
    sat *= l.saturation ?? 1;
  }
  const r = (v) => Math.round(v * 1e5) / 1e5 + 0;
  return any ? { slope: slope.map((v) => Math.max(0, r(v))), offset: offset.map(r), power: [1, 1, 1], saturation: Math.max(0, r(sat)) } : null;
}
const lutOf = (cut, clip) => clip.look?.lut || cut.look?.lut || '';
const db = (gain) => `${Math.max(-96, Math.min(12, Math.round((gain || 0) * 100) / 100))}dB`;
const rgb = (colour) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(colour || '') || [0, 'ff', 'ff', 'ff']; return m.slice(1, 4).map((v) => parseInt(v, 16)); };
const el = (name, attrs, kids = []) => {
  const a = Object.entries(attrs || {}).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => ` ${k}="${esc(v)}"`).join(''), body = (Array.isArray(kids) ? kids : [kids]).filter(Boolean);
  return body.length ? `<${name}${a}>${body.join('')}</${name}>` : `<${name}${a}/>`;
};
/** One element to a line, to read it and to compare two of them. Text stays as it is. */
function indent(xml) {
  let deep = 0;
  return xml.replace(/<text>.*?<\/text>|></g, (m) => (m === '><' ? '>\n<' : m)).split('\n').map((l) => { // inside <text> a new line would be seen in the film
    if (/^<\//.test(l)) deep--;
    const out = '  '.repeat(Math.max(0, deep)) + l;
    if (/^<[^/!?][^>]*[^/]>$|^<[^/!?]>$/.test(l)) deep++;
    return out;
  }).join('\n');
}

// ------------------------------------------------------------------------------------------------------------------------------- FCPXML
// Version 1.9: Resolve reads it from 17.4 on, 1.10 only from 18 on, and nothing here needs what came later.
// Resolve is known to keep cuts, places, constant speed, cross dissolves and text. Dips and wipes may arrive as plain dissolves, moving zooms and
// sound fades may be left out, and markers have no colours in this format. The look is not in it at all: resolve.js, or the EDL’s CDL lines.

const FORMATS = { '1920x1080': 'FFVideoFormat1080p', '1280x720': 'FFVideoFormat720p', '3840x2160': 'FFVideoFormat3840x2160p' };
const NAMED = { 23.976: '2398', 24: '24', 25: '25', 29.97: '2997', 30: '30', 50: '50', 59.94: '5994', 60: '60' };
const short = (rate) => Math.round(num(rate) * 1000) / 1000;
const CONFORM = { 23.976: '23.98', 24: '24', 25: '25', 29.97: '29.97', 30: '30', 47.952: '47.95', 48: '48', 50: '50', 59.94: '59.94', 60: '60' };
const CROSS = { dissolve: 'Cross Dissolve', dip: 'Fade To Color', wipe: 'Wipe' };
const EFFECTS = {
  dissolve: ['Cross Dissolve', 'FxPlug:4731E73A-8DAC-4113-9A30-AE85B1761265'], sound: ['Audio Crossfade', 'FFAudioTransition'],
  title: ['Basic Title', '.../Titles.localized/Bumper:Opener.localized/Basic Title.localized/Basic Title.moti'],
};

function fcpxml(cut) {
  const fps = rateOf(cut.rate || cut.fps), T = (frames) => div(frac(frames), fps), s = (frames) => secs(T(frames));
  const formats = new Map(), assets = new Map(), effects = new Map(), resources = [];
  const id = () => `r${resources.length + 1}`;
  const format = (w, h, rate) => {
    const key = `${w}x${h}@${rate ? secs(rate) : 0}`;
    if (!formats.has(key)) {
      const usual = rate && FORMATS[`${w}x${h}`] && NAMED[short(rate)], me = id();
      formats.set(key, me);
      resources.push(el('format', { id: me, name: rate ? (usual ? FORMATS[`${w}x${h}`] + usual : undefined) : 'FFVideoFormatRateUndefined', frameDuration: rate ? secs(div(frac(1), rate)) : undefined, width: w, height: h, colorSpace: rate ? '1-1-1 (Rec. 709)' : undefined }));
    }
    return formats.get(key);
  };
  const effect = (key) => {
    if (!effects.has(key)) { effects.set(key, id()); resources.push(el('effect', { id: effects.get(key), name: EFFECTS[key][0], uid: EFFECTS[key][1] })); }
    return effects.get(key);
  };
  const whole1 = format(cut.width, cut.height, fps);
  const asset = (at) => {
    const m = at.media, key = clean(m.path);
    if (!assets.has(key)) {
      const looks = m.kind === 'audio' ? undefined : format(m.width || cut.width, m.height || cut.height, at.still ? null : at.rate), me = id(), sound = m.kind === 'audio' || (m.kind === 'video' && m.channels !== 0);
      assets.set(key, me);
      resources.push(el('asset', {
        id: me, name: m.name, start: secs(at.tc), duration: secs(div(frac(at.total), at.rate)), hasVideo: m.kind === 'audio' ? undefined : 1, format: looks, videoSources: m.kind === 'audio' ? undefined : 1,
        hasAudio: sound ? 1 : undefined, audioSources: sound ? 1 : undefined, audioChannels: sound ? m.channels || 2 : undefined, audioRate: sound ? m.hz || 48000 : undefined,
      }, el('media-rep', { kind: 'original-media', src: url(m.path) })));
    }
    return assets.get(key);
  };

  /** Everything that is moved or scaled. Times of keyframes count on the clip’s own clock, from the start of the untrimmed clip to its end. */
  const placed = (clip, local) => {
    const p = picture(cut, clip), [a, b] = p.zoom, spot = (z) => p.at(z).map((v, i) => +((i ? -v : v) / cut.height * 100).toFixed(4) + 0).join(' '), size = (z) => `${+z.toFixed(5)} ${+z.toFixed(5)}`;
    const moves = a !== b, from = spot(a), to = spot(b), keys = (name, x, y) => el('param', { name }, el('keyframeAnimation', {}, [[0, x], [clip.frames, y]].map(([k, value]) => el('keyframe', { time: secs(local(k)), value, curve: 'linear' }))));
    return [el('adjust-conform', { type: p.fill ? 'fill' : 'fit' }),
      moves || a !== 1 || from !== '0 0' ? el('adjust-transform', { position: from, scale: size(a), anchor: '0 0' }, moves ? [from !== to && keys('position', from, to), keys('scale', size(a), size(b))] : []) : ''];
  };
  const volume = (clip, sound) => {
    if (!sound) return '';
    const fades = [clip.fadeIn > 0 && el('fadeIn', { type: 'linear', duration: s(clip.fadeIn) }), clip.fadeOut > 0 && el('fadeOut', { type: 'linear', duration: s(clip.fadeOut) })].filter(Boolean);
    return clip.gain || fades.length ? el('adjust-volume', { amount: db(clip.gain) }, fades.length ? el('param', { name: 'amount', value: db(clip.gain) }, fades) : []) : '';
  };
  /** One clip on the timeline. @param more what hangs on it: a function of its clock, as connected clips are placed in the time of their host */
  function put(clip, { offset, frames, head = 0, lane, role = 'music', more = () => [] }) {
    const at = source(cut, clip, { exact: true }), ref = asset(at), plain = at.speed.n === at.speed.d;
    // The clip's clock: the source's timecode, stretched when the speed is another. It begins on a frame of the source.
    const begin = at.still ? ZERO : add(at.tc, div(div(frac(at.frame(head)), at.rate), at.speed)), local = (k) => add(begin, T(k - head));
    const common = { ref, lane, offset: secs(offset), name: at.media.name, start: secs(begin), duration: s(frames) };
    if (at.still) return el('video', common, [...placed(clip, local), ...more(local)]);
    const only = at.sound || clip.apart, heard = only ? loud(clip) : audible(cut, clip), length = div(frac(at.total), at.rate);
    return el('asset-clip', { ...common, srcEnable: at.sound ? undefined : clip.apart ? 'audio' : !heard && at.media.channels !== 0 ? 'video' : undefined, format: at.sound ? undefined : format(at.media.width || cut.width, at.media.height || cut.height, at.rate), tcFormat: at.sound ? undefined : at.df ? 'DF' : 'NDF', audioRole: heard ? (only ? role : 'dialogue') : undefined }, [
      !at.sound && secs(at.rate) !== secs(fps) ? el('conform-rate', { scaleEnabled: 0, srcFrameRate: CONFORM[short(at.rate)] }) : '',
      plain ? '' : el('timeMap', {}, [[at.tc, at.tc], [add(at.tc, div(length, at.speed)), add(at.tc, length)]].map(([time, value]) => el('timept', { time: secs(time), value: secs(value), interp: 'linear' }))),
      ...(only ? [] : placed(clip, local)),
      // A program that does not know srcEnable must not play what is meant to be silent.
      !heard && at.media.channels !== 0 ? el('adjust-volume', { amount: '-96dB' }) : volume(clip, heard), ...more(local)]);
  }

  const over = tracks(inside(cut, cut.over)), titles = tracks(inside(cut, cut.titles)), music = tracks(inside(cut, cut.music)), line1 = spine(cut);
  // Sound from another file hangs below its clip at full length and fades where the pictures cross, as the cross itself only blends what is in the clips.
  const voices = tracks(inside(cut, [...line1.map((i, n) => ({ ...voice(cut, i.clip), fadeIn: i.cross?.frames || (n ? 0 : cut.fadeIn), fadeOut: line1[n + 1]?.cross?.frames || (line1[n + 1] ? 0 : cut.fadeOut) })), ...(cut.over || []).map((c) => ({ ...voice(cut, c) }))].filter((v) => v.apart)));
  const hosts = (at, item) => at >= item.start && at < item.end;
  let styles = 0;
  const title = (t, offset, lane) => {
    const name = `ts${++styles}`, small = `ts${++styles}`, big = Math.round(Math.min(cut.width, cut.height) * 0.08), colour = `${rgb(t.colour).map((v) => +(v / 255).toFixed(4)).join(' ')} 1`, y = { lower: -0.32, top: 0.32 }[t.place] || 0;
    const style = (me, size) => el('text-style-def', { id: me }, el('text-style', { font: 'Open Sans', fontSize: size, fontFace: 'Bold', fontColor: colour, bold: 1, alignment: 'center' }));
    return el('title', { ref: effect('title'), lane, offset: secs(offset), name: line(t.text).slice(0, 60) || 'Title', start: '0s', duration: s(t.frames) }, [
      el('param', { name: 'Position', key: '9999/999166631/999166633/1/100/101', value: `0 ${Math.round(y * cut.height)}` }),
      `<text>${el('text-style', { ref: name }, esc(t.text || ' '))}${t.sub ? el('text-style', { ref: small }, `&#10;${esc(t.sub)}`) : ''}</text>`, style(name, big), t.sub ? style(small, Math.round(big * 0.55)) : '']);
  };
  const connected = (item) => (local) => {
    const at = (p) => local(p - item.clip.at), mine = (list) => list.filter((c) => hosts(c.at, item));
    return [
      ...over.flatMap((t, i) => mine(t).map((c) => put(c, { offset: at(c.at), frames: c.frames, lane: i + 1 }))),
      ...titles.flatMap((t, i) => mine(t).map((c) => title(c, at(c.at), over.length + i + 1))),
      ...voices.flatMap((t, i) => mine(t).map((c) => put(c, { offset: at(c.at), frames: c.frames, lane: -1 - i, role: 'dialogue' }))),
      ...music.flatMap((t, i) => mine(t).map((c) => put(c, { offset: at(c.at), frames: c.frames, lane: -1 - voices.length - i }))),
      ...mine((cut.markers || []).filter((m) => m.at >= 0 && m.at < cut.frames)).map((m) => el('marker', { start: secs(at(m.at)), duration: s(1), value: line(m.name) || 'Marker', note: line(m.note) })),
    ];
  };
  const blend = (kind, at, frames) => el('transition', { name: CROSS[kind] || CROSS.dissolve, offset: s(at), duration: s(frames) }, [
    (CROSS[kind] ? kind : 'dissolve') === 'dissolve' ? el('filter-video', { ref: effect('dissolve'), name: EFFECTS.dissolve[0] }) : '', el('filter-audio', { ref: effect('sound'), name: EFFECTS.sound[0] })]);
  const story = line1.flatMap((item) => [item.cross ? blend(item.cross.kind, item.cross.at, item.cross.frames) : '',
    put(item.clip, { offset: T(item.start), frames: item.frames, head: item.head, more: connected(item) })]);
  if (cut.fadeIn > 0) story.unshift(blend('dissolve', 0, cut.fadeIn)); // a dissolve at an open end comes from black
  if (cut.fadeOut > 0) story.push(blend('dissolve', cut.frames - cut.fadeOut, cut.fadeOut));
  const name = line(cut.title) || 'Film', tcFormat = drops(fps) ? 'DF' : 'NDF';
  const sequence = el('sequence', { format: whole1, duration: s(cut.frames), tcStart: '0s', tcFormat, audioLayout: 'stereo', audioRate: '48k' }, el('spine', {}, story));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE fcpxml>\n${indent(el('fcpxml', { version: '1.9' }, [el('resources', {}, resources), el('library', {}, el('event', { name }, el('project', { name }, sequence)))]))}\n`;
}

// ------------------------------------------------------------------------------------------------------------------------ Final Cut 7 XML
// What Premiere Pro opens by itself (File > Import); Resolve reads it too. Places of clips count in frames of the timeline, whatever the file has.
// Premiere is known to keep cuts, dissolves, levels, scale and place. It cannot be told: ducking, the look, colours of markers. Its newer versions
// may turn the Final Cut text generator into a plain title or leave it out.

const BLEND = {
  dissolve: ['Cross Dissolve', 'Cross Dissolve', 'Dissolve'], dip: ['Dip to Color Dissolve', 'Dip to Color Dissolve', 'Dissolve'], wipe: ['Edge Wipe', 'Edge Wipe', 'Wipe'],
};
const t = (name, text) => `<${name}>${esc(text)}</${name}>`, box = (name, xml) => `<${name}>${xml}</${name}>`; // text from the cut goes through t, never through box

function xmeml(cut) {
  const fps = rateOf(cut.rate || cut.fps), rateXml = (r) => box('rate', t('timebase', whole(r)) + t('ntsc', ntsc(r) ? 'TRUE' : 'FALSE')), rate = rateXml(fps);
  const files = new Map(), ids = { clip: 0 };
  const toFrames = (time) => round(mul(time, fps));
  const file = (at) => {
    const m = at.media, key = clean(m.path);
    if (files.has(key)) return `<file id="${files.get(key)}"/>`;
    files.set(key, `file-${files.size + 1}`);
    const own = at.sound ? fps : at.rate, sound = m.kind === 'audio' || (m.kind === 'video' && m.channels !== 0);
    return `<file id="${files.get(key)}">${t('name', line(m.name))}${t('pathurl', url(m.path, 'localhost'))}${rateXml(own)}${t('duration', at.still ? cut.frames : at.total)}${
      at.still || at.sound ? '' : box('timecode', rateXml(own) + t('string', timecode(at.zero, at.rate, at.df)) + t('frame', at.zero) + t('displayformat', at.df ? 'DF' : 'NDF'))}${
      box('media', `${m.kind === 'audio' ? '' : box('video', box('samplecharacteristics', rateXml(own) + t('width', m.width || cut.width) + t('height', m.height || cut.height) + t('anamorphic', 'FALSE') + t('pixelaspectratio', 'square') + t('fielddominance', 'none')))}${
        sound ? box('audio', box('samplecharacteristics', t('depth', 16) + t('samplerate', m.hz || 48000)) + t('channelcount', m.channels || 2)) : ''}`)}</file>`;
  };
  const param = (id, name, value, keys = '') => box('parameter', t('parameterid', id) + t('name', name) + box('value', value) + keys);
  const effect = (name, id, category, type, media, params) => box('effect', t('name', name) + t('effectid', id) + t('effectcategory', category) + t('effecttype', type) + t('mediatype', media) + params);
  const keys = (list) => list.map(([when, value]) => box('keyframe', t('when', when) + box('value', value))).join('');
  const point = ([x, y]) => t('horiz', +x.toFixed(6) + 0) + t('vert', +y.toFixed(6) + 0);
  /** Scale counts in per cent of the picture’s own pixels, the place in shares of its size. @param into the frame at which the clip begins in its own count */
  const motion = (clip, into) => {
    const p = picture(cut, clip), [a, b] = p.zoom, spot = (z) => point(p.at(z).map((v, i) => v / (i ? p.h : p.w))), size = (z) => +(p.size * z * 100).toFixed(4);
    const two = (f) => (a !== b ? keys([[into, f(a)], [into + clip.frames, f(b)]]) : '');
    return box('filter', effect('Basic Motion', 'basic', 'motion', 'motion', 'video', param('scale', 'Scale', size(a), two(size)) + param('center', 'Center', spot(a), spot(a) !== spot(b) ? two(spot) : '')));
  };
  const speeds = (at) => box('filter', effect('Time Remap', 'timeremap', 'motion', 'motion', 'video', param('variablespeed', 'variablespeed', 0) + param('speed', 'speed', +(num(at.speed) * 100).toFixed(3)) + param('reverse', 'reverse', 'FALSE') + param('frameblending', 'frameblending', 'FALSE')));
  const levels = (clip, into) => {
    const full = +(10 ** (Math.max(-96, Math.min(12, clip.gain || 0)) / 20)).toFixed(6), k = [];
    if (clip.fadeIn > 0) k.push([into, 0], [into + clip.fadeIn, full]);
    if (clip.fadeOut > 0) k.push([into + clip.frames - clip.fadeOut, full], [into + clip.frames, 0]);
    return full === 1 && !k.length ? '' : box('filter', effect('Audio Levels', 'audiolevels', 'audiolevels', 'audiolevels', 'audio', box('parameter', t('parameterid', 'level') + t('name', 'Level') + t('valuemin', 0) + t('valuemax', 3.98107) + t('value', full) + keys(k))));
  };

  /** A clip on a track. `item`: { start, end, head, tail, crossIn, crossOut }. With a cross its edge is -1 and in/out hold the frames below it as well. */
  const place = (clip, item, kind, channel, ref) => {
    const at = source(cut, clip), into = toFrames(div(at.src(0), at.speed)), a = into + (item.crossIn ? 0 : item.head), b = into + clip.frames - (item.crossOut ? 0 : item.tail);
    const length = Math.max(b, at.still ? 0 : toFrames(div(div(frac(at.total), at.rate), at.speed)));
    return `<clipitem id="${ref.id}">${t('name', line(at.media.name))}${t('enabled', 'TRUE')}${t('duration', length)}${rate}${t('start', item.crossIn ? -1 : item.start)}${t('end', item.crossOut ? -1 : item.end)}${t('in', a)}${t('out', b)}${file(at)}${
      kind === 'audio' ? box('sourcetrack', t('mediatype', 'audio') + t('trackindex', Math.min(channel, at.media.channels || 2))) : ''}${
      kind === 'video' ? motion(clip, into) : levels(clip, into)}${at.speed.n === at.speed.d ? '' : speeds(at)}${ref.links}${clip.note && kind === 'video' ? box('comments', t('mastercomment1', line(clip.note))) : ''}</clipitem>`;
  };
  const cross = (kind, start, end, alignment, media) => {
    const [name, id, category] = BLEND[kind] || BLEND.dissolve;
    return `<transitionitem>${rate}${t('start', start)}${t('end', end)}${t('alignment', alignment)}${media === 'audio' ? effect('Cross Fade (+3dB)', 'KGAudioTransCrossFade3dB', 'Audio Transitions', 'transition', 'audio', '')
      : effect(name, id, category, 'transition', 'video', t('wipecode', kind === 'wipe' ? 1 : 0) + t('wipeaccuracy', 100) + t('startratio', 0) + t('endratio', 1) + t('reverse', 'FALSE'))}</transitionitem>`;
  };

  const v1 = spine(cut), over = tracks(inside(cut, cut.over)), music = tracks(inside(cut, cut.music)), titles = tracks(inside(cut, cut.titles));
  const free = (c) => ({ start: c.at, end: c.at + c.frames, head: 0, tail: 0 });
  // First where everything goes, as picture and sound of one clip name each other. Each stereo sound lies on two tracks, as Final Cut had them.
  const rows = [{ items: v1.map((i) => ({ clip: i.clip, at: i })), main: true }, ...over.map((row) => ({ items: row.map((c) => ({ clip: c, at: free(c) })) }))];
  const sounds = [];
  rows.forEach((row, r) => {
    row.items.forEach((x, n) => { x.id = `clipitem-${++ids.clip}`; x.where = ['video', r + 1, n + 1]; });
    const heard = row.items.filter((x) => (x.voice = voice(cut, x.clip)));
    if (heard.length) sounds.push({ items: heard, main: row.main });
  });
  music.forEach((row) => sounds.push({ items: row.map((c) => ({ clip: c, at: free(c) })) }));
  sounds.forEach((row, r) => { row.pair = [1, 2].map((ch) => row.items.map((x, n) => ({ x, id: `clipitem-${++ids.clip}`, where: ['audio', r * 2 + ch, n + 1] }))); row.items.forEach((x, n) => { x.sound = row.pair.map((p) => p[n]); }); });
  const links = (x) => { const all = [x.id ? x : null, ...(x.sound || [])].filter(Boolean); return all.length < 2 ? '' : all.map((l) => box('link', t('linkclipref', l.id) + t('mediatype', l.where[0]) + t('trackindex', l.where[1]) + t('clipindex', l.where[2]) + (l.where[0] === 'audio' ? t('groupindex', 1) : ''))).join(''); };
  /** The items of one track with the crosses between them. A cross needs both neighbours on the track: with one of them silent it is a cut. */
  const track = (row, media, list) => {
    const out = [], on = new Map(row.items.map((x, n) => [x.at, n]));
    row.items.forEach((x, n) => {
      const i = x.at, before = row.main && i.cross && on.has(v1[i.i - 1]), after = row.main && v1[i.i + 1]?.cross && on.has(v1[i.i + 1]);
      const first = row.main && i.i === 0 && cut.fadeIn > 0, last = row.main && i.i === v1.length - 1 && cut.fadeOut > 0;
      if (before) out.push(cross(i.cross.kind, i.cross.at, i.cross.at + i.cross.frames, 'center', media));
      if (first) out.push(cross('dissolve', 0, cut.fadeIn, 'start-black', media));
      out.push(place(media === 'audio' && x.voice ? x.voice : x.clip, { ...i, crossIn: before || first, crossOut: after || last }, media, list?.channel, { id: media === 'video' ? x.id : list.row[n].id, links: links(x) }));
      if (last) out.push(cross('dissolve', cut.frames - cut.fadeOut, cut.frames, 'end-black', media));
    });
    return out.join('');
  };
  const text = (c) => {
    const [r, g, b] = rgb(c.colour), y = { lower: 0.32, top: -0.32 }[c.place] || 0, words = [c.text, c.sub].filter(Boolean).map(clean).join('\r');
    return `<generatoritem id="title-${++ids.clip}">${t('name', line(c.text) || 'Title')}${t('enabled', 'TRUE')}${t('duration', c.frames)}${rate}${t('start', c.at)}${t('end', c.at + c.frames)}${t('in', 0)}${t('out', c.frames)}${t('anamorphic', 'FALSE')}${t('alphatype', 'black')}${
      effect('Text', 'Text', 'Text', 'generator', 'video', param('str', 'Text', esc(words)) + param('fontname', 'Font', 'Arial') + param('fontsize', 'Size', Math.round(Math.min(cut.width, cut.height) * 0.06)) + param('fontstyle', 'Style', 2) + param('fontalign', 'Alignment', 2)
        + param('fontcolor', 'Font Color', t('alpha', 255) + t('red', r) + t('green', g) + t('blue', b)) + param('origin', 'Origin', point([0, y])))}</generatoritem>`;
  };
  const tail = t('enabled', 'TRUE') + t('locked', 'FALSE');
  const video = box('format', box('samplecharacteristics', rate + t('width', cut.width) + t('height', cut.height) + t('anamorphic', 'FALSE') + t('pixelaspectratio', 'square') + t('fielddominance', 'none')))
    + rows.map((row) => box('track', track(row, 'video') + tail)).join('') + titles.map((row) => box('track', row.map(text).join('') + tail)).join('');
  const audio = t('numOutputChannels', 2) + box('format', box('samplecharacteristics', t('depth', 16) + t('samplerate', 48000))) + box('outputs', [1, 2].map((i) => box('group', t('index', i) + t('numchannels', 1) + t('downmix', 0) + box('channel', t('index', i)))).join(''))
    + sounds.flatMap((row) => row.pair.map((list, c) => box('track', track(row, 'audio', { channel: c + 1, row: list }) + tail + t('outputchannelindex', c + 1)))).join('');
  const markers = (cut.markers || []).filter((m) => m.at >= 0 && m.at < cut.frames).map((m) => box('marker', t('comment', line(m.note)) + t('name', line(m.name) || 'Marker') + t('in', m.at) + t('out', -1))).join('');
  const sequence = `<sequence id="sequence-1">${t('name', line(cut.title) || 'Film')}${t('duration', cut.frames)}${rate}${box('timecode', rate + t('string', timecode(0, fps)) + t('frame', 0) + t('displayformat', drops(fps) ? 'DF' : 'NDF'))}${markers}${box('media', box('video', video) + box('audio', audio))}</sequence>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n${indent(`<xmeml version="5">${sequence}</xmeml>`)}\n`;
}

// -------------------------------------------------------------------------------------------------------------------------- OpenTimelineIO
// The format has cuts, crosses and speed, but no agreed place for levels, zoom and text: those stand under metadata.bob and as markers.

function otio(cut) {
  const fps = rateOf(cut.rate || cut.fps), time = (value, rate = fps) => ({ OTIO_SCHEMA: 'RationalTime.1', rate: num(rate), value }), range = (start, length) => ({ OTIO_SCHEMA: 'TimeRange.1', start_time: start, duration: length });
  const item = (schema, more) => ({ OTIO_SCHEMA: schema, metadata: {}, name: '', ...more });
  const gap = (frames) => item('Gap.1', { source_range: range(time(0), time(frames)), effects: [], markers: [], enabled: true });
  // Source places count on the file’s own timecode: Resolve finds nothing at all when they do not.
  const clip = (c, head, frames) => {
    const at = source(cut, c), { zero } = at;
    return item('Clip.2', {
      name: line(at.media.name), enabled: true, markers: [], active_media_reference_key: 'DEFAULT_MEDIA',
      effects: at.speed.n === at.speed.d ? [] : [item('LinearTimeWarp.1', { name: 'Speed', effect_name: 'LinearTimeWarp', time_scalar: num(at.speed) })],
      source_range: range(time(zero + at.frame(head), at.rate), time(frames)),
      media_references: { DEFAULT_MEDIA: item('ExternalReference.1', { name: line(at.media.name), target_url: url(at.media.path), available_range: at.still ? null : range(time(zero, at.rate), time(at.total, at.rate)), available_image_bounds: null }) },
      metadata: { bob: { gain: c.gain ?? null, fit: c.fit, focus: c.focus, zoom: c.zoom, look: c.look || undefined, fadeIn: c.fadeIn, fadeOut: c.fadeOut, duck: c.duck, note: c.note || undefined } },
    });
  };
  const cross = (kind, before, after) => item('Transition.1', { name: CROSS[kind] || CROSS.dissolve, transition_type: kind === 'dissolve' ? 'SMPTE_Dissolve' : 'Custom_Transition', in_offset: time(before), out_offset: time(after) });
  const track = (kind, name, children) => item('Track.1', { kind, name, children, source_range: null, effects: [], markers: [], enabled: true });
  const free = (row) => { let at = 0; const out = []; for (const c of row) { if (c.at > at) out.push(gap(c.at - at)); out.push(clip(c, 0, c.frames)); at = c.at + c.frames; } return out; };
  const v1 = spine(cut), main = (kept) => v1.flatMap((i, n) => {
    const here = kept(i.clip), both = here && i.cross && kept(v1[n - 1].clip), half = i.head; // `kept` gives what lies on this track for a clip, or nothing
    return [both && cross(i.cross.kind, half, i.cross.frames - half), !n && here && cut.fadeIn > 0 && cross('dissolve', 0, cut.fadeIn), here ? clip(here, i.head, i.frames) : gap(i.frames), n === v1.length - 1 && here && cut.fadeOut > 0 && cross('dissolve', cut.fadeOut, 0)].filter(Boolean);
  });
  const heard = (c) => voice(cut, c), over = tracks(inside(cut, cut.over)), music = tracks(inside(cut, cut.music));
  const list = [track('Video', 'V1', main((c) => c)), ...over.map((row, i) => track('Video', `V${i + 2}`, free(row)))];
  if (v1.some((i) => heard(i.clip))) list.push(track('Audio', 'A1', main(heard)));
  over.forEach((row, i) => { const some = row.map(heard).filter(Boolean); if (some.length) list.push(track('Audio', `Sound of V${i + 2}`, free(some))); });
  music.forEach((row, i) => list.push(track('Audio', i ? `Music ${i + 1}` : 'Music', free(row))));
  const marker = (at, frames, name, colour, note) => item('Marker.2', { name, color: colour, comment: note, marked_range: range(time(at), time(frames)) });
  const markers = [...inside(cut, cut.titles).map((x) => marker(x.at, x.frames, `Title: ${line([x.text, x.sub].filter(Boolean).join(' / '))}`, 'WHITE', '')),
    ...(cut.markers || []).filter((m) => m.at >= 0 && m.at < cut.frames).map((m) => marker(m.at, 1, line(m.name), (m.colour || 'blue').toUpperCase(), line(m.note)))];
  return `${JSON.stringify(item('Timeline.1', { name: line(cut.title) || 'Film', global_start_time: null, metadata: { bob: { width: cut.width, height: cut.height, look: cut.look, titles: cut.titles } },
    tracks: item('Stack.1', { name: 'tracks', source_range: null, effects: [], markers, enabled: true, children: list }) }), null, 2)}\n`;
}

// ------------------------------------------------------------------------------------------------------------------------------------- EDL
// CMX3600: one picture track with cuts, dissolves and speed. No sound, no titles, no second track; the file says so itself.
// All times are in the timeline’s rate, as an EDL knows only one: with files of another rate the places are right in seconds, not in their own frames.
// The file’s own timecode decides whether a source time counts drop-frame (;) or not (:), as an editor finds the picture by that very number.

function edl(cut) {
  const fps = rateOf(cut.rate || cut.fps), hour = counted(3600, fps), rec = (frames) => timecode(hour + frames, fps), v1 = spine(cut), out = [], reels = new Map();
  const reel = (m) => {
    const key = clean(m.path);
    if (!reels.has(key)) { const base = m.name.replace(/\.\w+$/, '').normalize('NFKD').replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 8) || 'CLIP'; let name = base; for (let i = 2; [...reels.values()].includes(name) || /^(BL|BLACK|BARS)$/.test(name); i++) name = base.slice(0, 8 - String(i).length) + i; reels.set(key, name); }
    return reels.get(key);
  };
  const row = (no, name, how, times) => `${String(no).padStart(3, '0')}  ${name.padEnd(8)} V     ${how.padEnd(8)} ${times.join(' ')}`;
  const own = (at) => (at.media.tc > 0 ? at.df : drops(fps)), start = (at) => (at.still || at.sound ? 0 : counted(at.media.tc, fps, own(at)));
  const src = (at, k) => timecode(start(at) + round(mul(at.src(k), fps)), fps, own(at));
  const zero = timecode(0, fps), last = v1.length - 1, fades = { in: cut.fadeIn > 0 ? cut.fadeIn : 0, out: cut.fadeOut > 0 ? cut.fadeOut : 0 };
  const loc = (from, to) => (cut.markers || []).filter((m) => m.at >= from && m.at < to).forEach((m) => out.push(`* LOC: ${rec(m.at)} ${(m.colour || 'blue').toUpperCase().padEnd(7)} ${line(m.name)}`));
  let no = 0;
  v1.forEach((item, n) => {
    // In an EDL a dissolve is counted from where it begins, so the clip before runs only up to there.
    const at = source(cut, item.clip), begin = item.clip.at, end = n < last ? (v1[n + 1].cross ? v1[n + 1].clip.at : v1[n + 1].start) : cut.frames - fades.out, before = item.cross && source(cut, v1[n - 1].clip), m = at.media;
    const how = item.cross ? `${item.cross.kind === 'wipe' ? 'W001' : 'D'} ${String(item.cross.frames).padStart(3, '0')}` : fades.in && !n ? `D ${String(fades.in).padStart(3, '0')}` : 'C', speed = num(at.speed);
    no++;
    if (before) { const p = v1[n - 1].clip, stop = src(before, begin - p.at); out.push(row(no, reel(before.media), 'C', [stop, stop, rec(begin), rec(begin)])); }
    else if (how !== 'C') out.push(row(no, 'BL', 'C', [zero, zero, rec(0), rec(0)]));
    // The end is the start plus the length, not rounded by itself, or a reader finds one frame too much.
    const a = start(at) + round(mul(at.src(0), fps)), label = (f) => timecode(f, fps, own(at));
    out.push(row(no, reel(m), how, [label(a), label(a + Math.round((end - begin) * speed)), rec(begin), rec(end)]));
    if (speed !== 1) out.push(`M2   ${reel(m).padEnd(8)}       ${(num(fps) * speed).toFixed(1).padStart(5, '0')}                ${label(a)}`);
    out.push(`* FROM CLIP NAME: ${line((before || at).media.name)}`);
    if (before) out.push(`* TO CLIP NAME: ${line(m.name)}`);
    const c = cdl(item.clip.look, cut.look), v = (list) => `(${list.map((x) => x.toFixed(4)).join(' ')})`;
    if (c) out.push(`* ASC_SOP ${v(c.slope)}${v(c.offset)}${v(c.power)}`, `* ASC_SAT ${c.saturation.toFixed(4)}`);
    loc(begin, n === last ? cut.frames : end);
    if (n === last && fades.out) {
      const stop = src(at, end - begin);
      no++;
      out.push(row(no, reel(m), 'C', [stop, stop, rec(end), rec(end)]), row(no, 'BL', `D ${String(fades.out).padStart(3, '0')}`, [zero, timecode(fades.out, fps), rec(end), rec(cut.frames)]), `* FROM CLIP NAME: ${line(m.name)}`);
    }
  });
  const missing = [cut.over?.length && 'pictures over it', cut.titles?.length && 'titles', cut.music?.length && 'music'].filter(Boolean);
  if (missing.length) out.push(`* NOTE: An EDL has one picture track. Not in this file: ${missing.join(', ')}, and the sound.`);
  return `TITLE: ${line(cut.title).slice(0, 70) || 'Film'}\r\nFCM: ${drops(fps) ? 'DROP FRAME' : 'NON-DROP FRAME'}\r\n\r\n${out.join('\r\n')}\r\n`;
}

// -------------------------------------------------------------------------------------------------------------- subtitles and chapters

const clock = (ms, mark) => { const two = (v, n = 2) => String(v).padStart(n, '0'); return `${two(Math.floor(ms / 3600e3))}:${two(Math.floor(ms / 60e3) % 60)}:${two(Math.floor(ms / 1e3) % 60)}${mark}${two(ms % 1000, 3)}`; };
/** In order, inside the film, never two at once, without empty lines: an empty line would end a subtitle in its middle. */
function cues(cut) {
  const end = Math.round(cut.frames / num(rateOf(cut.rate || cut.fps)) * 1000);
  const list = (cut.captions || []).map((c) => ({ from: Math.max(0, Math.round(c.from * 1000)), to: Math.min(end, Math.round(c.to * 1000)), text: clean(c.text).split(/\r?\n|\r/).map((l) => l.trim()).filter(Boolean).join('\n').replace(/-->/g, '→') }))
    .filter((c) => c.text && c.to > c.from).sort((a, b) => a.from - b.from);
  return list.map((c, i) => ({ ...c, to: list[i + 1] ? Math.min(c.to, Math.max(c.from + 1, list[i + 1].from)) : c.to }));
}
const srt = (cut) => cues(cut).map((c, i) => `${i + 1}\r\n${clock(c.from, ',')} --> ${clock(c.to, ',')}\r\n${c.text.replace(/\n/g, '\r\n')}\r\n`).join('\r\n');
const vtt = (cut) => `WEBVTT\n${cues(cut).map((c) => `\n${clock(c.from, '.')} --> ${clock(c.to, '.')}\n${c.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}\n`).join('')}`;

/** Lines for the description of a video on YouTube, or '' when it would not take them: it wants three or more, the first at 0:00, each 10 seconds or longer. */
function chapters(cut) {
  const fps = num(rateOf(cut.rate || cut.fps)), length = cut.frames / fps;
  const list = (cut.markers || []).filter((m) => m.at >= 0 && m.at < cut.frames && line(m.name)).map((m) => ({ at: Math.floor(m.at / fps + 1e-6), name: line(m.name) })).sort((a, b) => a.at - b.at);
  if (list[0] && list[0].at < 10) list[0].at = 0; else if (list[0]) list.unshift({ at: 0, name: line(cut.title) || 'Start' });
  if (list.length < 3 || list.some((c, i) => (list[i + 1]?.at ?? length) - c.at < 10)) return '';
  const two = (v) => String(v).padStart(2, '0'), say = (s) => (length >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)) + `:${two(s % 60)}`;
  return `${list.map((c) => `${say(c.at)} ${c.name}`).join('\n')}\n`;
}

module.exports = { fcpxml, xmeml, otio, edl, srt, vtt, chapters, url, timecode, counted, rateOf, source, spine, inside, tracks, audible, voice, picture, cdl, lutOf, line };
