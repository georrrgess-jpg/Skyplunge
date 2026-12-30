'use strict';
// Files for other editing programs (src/main/craft/film/timelines.js) and the script for DaVinci Resolve (resolve.js). The numbers are checked here for
// every machine; where Python has OpenTimelineIO, its readers open the files as well, and where there is Lua, the script runs against test/resolve-pretend.lua.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const T = require('../src/main/craft/film/timelines');
const R = require('../src/main/craft/film/resolve');

const RATE = { 24: [24, 1], 25: [25, 1], 30: [30, 1], 50: [50, 1], 60: [60, 1], 23.976: [24000, 1001], 29.97: [30000, 1001], 59.94: [60000, 1001] };
const film = (id, name, fps, seconds, more) => ({ id, path: `C:\\Users\\Jörg Ä\\my films & more\\100% #1\\${name}`, name, kind: 'video', seconds, width: 1920, height: 1080, rate: RATE[fps], channels: 2, hz: 48000, tc: 0, ...more });
const clip = (media, from, at, frames, more) => ({ id: `v${at}`, media, from, at, frames, speed: 1, gain: 0, fit: 'fill', focus: [0.5, 0.5], zoom: [1, 1], cross: null, sound: null, look: null, note: '', ...more });
const cut = (title, fps, frames, media, more) => ({ title, width: 1920, height: 1080, fps, rate: RATE[fps], frames, media: Object.fromEntries(media.map((m) => [m.id, m])), video: [], over: [], titles: [], music: [], captions: [], markers: [], look: { brightness: 0, contrast: 1, saturation: 1, warmth: 0, lut: '' }, fadeIn: 0, fadeOut: 0, loudness: -14, ...more });
const cross = (frames, kind = 'dissolve') => ({ cross: { kind, frames } });
const SONG = { id: 'm1', path: '/home/me/Müsic/a & b #2 50%.mp3', name: 'a & b #2 50%.mp3', kind: 'audio', seconds: 200, channels: 2, hz: 44100, tc: 0 };
const MIC = { ...SONG, id: 'mic', path: 'E:\\rec\\mic.wav', name: 'mic.wav', hz: 48000 };
const STILL = { id: 's1', path: 'D:\\pics\\holiday photo.jpg', name: 'holiday photo.jpg', kind: 'image', width: 4000, height: 3000 };

const CUTS = {
  one: cut('One clip', 25, 100, [film('a', 'solo.mov', 25, 10)], { video: [clip('a', 1, 0, 100)] }),
  mixed: cut('Mixed <rates> & "more"', 29.97, 420, [film('a', 'A clip.mp4', 29.97, 20, { tc: 3600 }), film('b', 'B 25.mp4', 25, 20), film('c', 'C 60.mp4', 59.94, 20), film('d', 'D 24.mp4', 23.976, 20, { channels: 0 })],
    { video: [clip('a', 2, 0, 120), clip('b', 1.52, 105, 135, cross(15)), clip('c', 3, 240, 90), clip('d', 0.5, 320, 100, cross(10, 'wipe'))], markers: [{ at: 125, name: 'Best & <wave>', note: 'n', colour: 'red' }] }),
  speed: cut('Speed', 24, 300, [film('a', 'fast.mp4', 24, 30), film('b', 'slow 60.mp4', 60, 30, { tc: 100.5 })], { video: [clip('a', 2, 0, 100, { speed: 2 }), clip('b', 4, 80, 120, { speed: 0.5, ...cross(20) }), clip('a', 10, 200, 100, { speed: 1.25, gain: null })] }),
  full: cut('Beach day', 30, 900, [film('a', 'IMG 1.mp4', 30, 40), film('b', 'IMG 2.mp4', 25, 40), SONG, MIC], { fadeIn: 15, fadeOut: 30, look: { brightness: 0.02, contrast: 1.1, saturation: 1.2, warmth: 0.3, lut: 'C:\\luts\\warm.cube' },
    video: [clip('a', 1, 0, 300, { zoom: [1, 1.08], focus: [0.3, 0.6] }), clip('b', 2, 280, 320, { ...cross(20), gain: -3, sound: { media: 'mic', from: 5.4 } }), clip('a', 15, 599, 301, cross(1, 'dip'))],
    over: [clip('b', 20, 90, 100, { gain: null }), clip('a', 30, 250, 60, { gain: -10 }), clip('b', 25.02, 610, 90, { gain: null, speed: 0.5 })],
    titles: [{ text: 'Beach day & "sun"', sub: 'one <b>', at: 0, frames: 90, place: 'centre', colour: '#ffcc00' }, { text: 'Low', at: 60, frames: 60, place: 'lower' }],
    music: [{ media: 'm1', from: 3.3, at: 0, frames: 600, gain: -14, fadeIn: 15, fadeOut: 60, duck: true }, { media: 'm1', from: 60, at: 570, frames: 330, gain: -12, fadeIn: 30, fadeOut: 60, duck: true }],
    markers: [{ at: 0, name: 'Hello' }, { at: 330, name: 'Two', colour: 'green' }, { at: 660, name: 'Three' }], captions: [{ from: 3.2, to: 5, text: 'A --> <b> & c' }, { from: 1.2, to: 3.4, text: 'Two lines\n\nat most' }] }),
  tall: cut('Upright', 59.94, 1201, [film('a', 'tall.mp4', 59.94, 30, { width: 1080, height: 1920 }), film('b', 'wide.mp4', 50, 30), SONG], { width: 1080, height: 1920,
    video: [clip('a', 0, 0, 401), clip('b', 0.33, 370, 431, { ...cross(31), focus: [0.2, 0.5], zoom: [1.2, 1.2] }), clip('a', 9, 770, 431, cross(31))], music: [{ media: 'm1', from: 0, at: 0, frames: 1300, gain: -20, fadeIn: 0, fadeOut: 0 }] }),
  stills: cut('Stills', 50, 500, [STILL, film('a', 'x.mp4', 50, 20)], { video: [clip('s1', 0, 0, 200, { gain: null, zoom: [1, 1.2] }), clip('a', 5, 175, 175, cross(25)), clip('s1', 0, 325, 175, { gain: null, ...cross(25) })], over: [clip('s1', 0, 220, 50, { gain: null, fit: 'fit' })] }),
  drop: cut('Long', 29.97, 40000, [film('a', 'long.mp4', 29.97, 3000, { tc: 5400 + 7 / 29.97, df: true })], { video: Array.from({ length: 50 }, (_, i) => clip('a', i * 31.7, i * 800, i < 49 ? 813 : 800, i ? cross(13) : {})) }),
};
/** Where the clips of V1 stand in an editor. */
const places = (c) => { const at = c.video.map((v, i) => v.at + (i && v.cross ? Math.floor(v.cross.frames / 2) : 0)); return c.video.map((v, i) => ({ name: c.media[v.media].name, start: at[i], end: at[i + 1] ?? c.frames, v, m: c.media[v.media] })); };

// Reading what was written, with nothing but regexes and whole numbers: a rounded fraction would show.
const attrs = (s) => Object.fromEntries([...s.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#10;/g, '\n').replace(/&amp;/g, '&');
const time = (s) => { const m = /^(-?\d+)(?:\/(\d+))?s$/.exec(s); assert.ok(m, `“${s}” is a time`); return [BigInt(m[1]), BigInt(m[2] || 1)]; };
const frames = (s, [n, d]) => { const [a, b] = time(s), top = a * BigInt(n), low = b * BigInt(d); assert.equal(top % low, 0n, `${s} is on a frame`); return Number(top / low); };
/** Every tag is closed again, in order. */
function wellFormed(xml) {
  const open = [];
  for (const [, end, name, self] of xml.replace(/<[?!][^>]*>/g, '').matchAll(/<(\/?)([\w:-]+)(?:\s[^<>]*?)?(\/?)>/g)) { if (end) assert.equal(open.pop(), name); else if (!self) open.push(name); }
  assert.deepEqual(open, []);
  assert.ok(!/&(?!lt;|gt;|amp;|quot;|#\d+;)/.test(xml), 'a bare &');
}

test('files: addresses for Windows and Linux paths', () => {
  assert.equal(T.url('C:\\Users\\Jörg Ä\\a & b #1 50%.mp4'), 'file:///C:/Users/J%C3%B6rg%20%C3%84/a%20%26%20b%20%231%2050%25.mp4');
  assert.equal(T.url('C:\\x\\a.mp4', 'localhost'), 'file://localhost/C:/x/a.mp4');
  assert.equal(T.url('/home/me/Müsic/what?.mp3'), 'file:///home/me/M%C3%BCsic/what%3F.mp3');
  assert.equal(T.url('\\\\nas\\films\\it\'s (1).mov'), 'file://nas/films/it%27s%20%281%29.mov');
});

test('timecode: drop-frame leaves numbers out, not frames', () => {
  const r = T.rateOf(29.97);
  assert.deepEqual([1799, 1800, 17981, 17982, 107892].map((f) => T.timecode(f, r)), ['00:00:59;29', '00:01:00;02', '00:09:59;29', '00:10:00;00', '01:00:00;00']);
  assert.equal(T.timecode(3600, T.rateOf(59.94)), '00:01:00;04');
  assert.equal(T.timecode(1800, r, false), '00:01:00:00');
  assert.equal(T.timecode(1440, T.rateOf(23.976)), '00:01:00:00');
  for (const fps of [29.97, 59.94]) for (let f = 0; f < 40000; f += 7) { const n = T.timecode(f, T.rateOf(fps)).match(/\d+/g).map(Number); assert.equal(T.counted(n[0] * 3600 + n[1] * 60 + n[2] + n[3] / fps, T.rateOf(fps)), f); }
  assert.deepEqual([29.98, 29.97, 30.003, 23.976].map((f) => { const q = T.rateOf(f); return `${q.n}/${q.d}`; }), ['1499/50', '30000/1001', '30/1', '24000/1001']);
});

for (const [key, c] of Object.entries(CUTS)) {
  test(`FCPXML: ${key} adds up to the frame`, () => {
    const xml = T.fcpxml(c), want = places(c), low = xml.slice(xml.indexOf('<spine>'));
    wellFormed(xml);
    assert.equal(frames(attrs(/<sequence [^>]*>/.exec(xml)[0]).duration, c.rate), c.frames);
    const assets = Object.fromEntries([...xml.matchAll(/<asset ([^>]*)>\s*<media-rep [^>]*src="([^"]*)"/g)].map((m) => [attrs(m[1]).id, { ...attrs(m[1]), src: m[2] }]));
    const main = [...low.matchAll(/^ {12}<(asset-clip|video|transition) ([^>]*?)\/?>/gm)].map((m) => ({ tag: m[1], ...attrs(m[2]) })), clips = main.filter((m) => m.tag !== 'transition');
    let at = 0;
    assert.equal(clips.length, want.length);
    clips.forEach((x, i) => {
      const w = want[i];
      assert.equal(unescape(x.name), w.name);
      assert.deepEqual([frames(x.offset, c.rate), frames(x.duration, c.rate)], [at, w.end - w.start]);
      assert.equal(at, w.start);
      at = w.end;
      assert.equal(decodeURIComponent(assets[x.ref].src.replace('file:///', '')).replace(/\//g, '\\'), w.m.path);
      if (w.v.speed === 1 && w.m.kind === 'video') { // the picture is the right one, and on a frame of its own file
        const tc = T.counted(w.m.tc, T.rateOf(w.m.rate), !!w.m.df), src = w.v.from + (w.start - w.v.at) * c.rate[1] / c.rate[0];
        assert.ok(Math.abs(frames(x.start, w.m.rate) - tc - src * w.m.rate[0] / w.m.rate[1]) <= 1, `${w.name}: ${x.start}`);
      }
    });
    assert.equal(at, c.frames);
    const crosses = [...(c.fadeIn ? [[0, c.fadeIn]] : []), ...c.video.filter((v, i) => i && v.cross).map((v) => [v.at, v.cross.frames]), ...(c.fadeOut ? [[c.frames - c.fadeOut, c.fadeOut]] : [])];
    assert.deepEqual(main.filter((m) => m.tag === 'transition').map((m) => [frames(m.offset, c.rate), frames(m.duration, c.rate)]), crosses);
  });

  test(`Final Cut 7 XML: ${key} adds up to the frame`, () => {
    const xml = T.xmeml(c), want = places(c), n = (s, name) => Number(new RegExp(`<${name}>(-?\\d+)</${name}>`).exec(s)[1]);
    wellFormed(xml);
    const track = /<track>[^]*?<\/track>/.exec(xml.slice(xml.indexOf('<video>\n        <format>')))[0], items = [...track.matchAll(/<(clipitem|transitionitem)[^]*?<\/\1>/g)].map((m) => ({ tag: m[1], text: m[0], start: n(m[0], 'start'), end: n(m[0], 'end') }));
    let at = 0, i = 0;
    items.forEach((x, k) => {
      if (x.tag === 'transitionitem') return;
      const w = want[i++], a = x.start >= 0 ? x.start : items[k - 1].start, b = x.end >= 0 ? x.end : items[k + 1].end; // with a cross the frames below it count
      assert.equal(n(x.text, 'out') - n(x.text, 'in'), b - a, `${w.name}: as long in the file as on the timeline`);
      const middle = (t) => Math.floor((t.start + t.end) / 2), begin = x.start >= 0 ? x.start : /start-black/.test(items[k - 1].text) ? 0 : middle(items[k - 1]);
      assert.deepEqual([begin, w.start], [at, at]);
      at = w.end;
    });
    assert.deepEqual([i, at], [want.length, c.frames]);
  });

  test(`OpenTimelineIO: ${key} adds up to the frame`, () => {
    const t = JSON.parse(T.otio(c)), want = places(c);
    for (const track of t.tracks.children) {
      const long = track.children.filter((x) => x.source_range).reduce((s, x) => s + x.source_range.duration.value, 0);
      if (['V1', 'A1'].includes(track.name)) assert.equal(long, c.frames, track.name); else assert.ok(long <= c.frames, track.name);
    }
    assert.deepEqual(t.tracks.children[0].children.filter((x) => x.OTIO_SCHEMA === 'Clip.2').map((x) => [x.name, x.source_range.duration.value]), want.map((w) => [w.name, w.end - w.start]));
    t.tracks.children[0].children.filter((x) => x.OTIO_SCHEMA === 'Transition.1').forEach((x, i) => { const v = c.video.filter((q, k) => k && q.cross)[i - (c.fadeIn ? 1 : 0)]; if (v) assert.equal(x.in_offset.value + x.out_offset.value, v.cross.frames); });
  });

  test(`EDL: ${key} has no gap`, () => {
    const rows = [...T.edl(c).matchAll(/^(\d{3}) {2}(\S+) +V +(C|D|W001)(?: (\d{3}))? +(\S{11}) (\S{11}) (\S{11}) (\S{11})\r$/gm)].map((m) => m.slice(1)).filter((r) => r[6] !== r[7]), r = T.rateOf(c.rate);
    const f = (tc) => { const p = tc.match(/\d+/g).map(Number); return T.counted(p[0] * 3600 + p[1] * 60 + p[2] + p[3] / (Number(r.n) / Number(r.d)), r, tc.includes(';')); };
    rows.slice(1).forEach((row, i) => assert.equal(row[6], rows[i][7]));
    assert.equal(f(rows.at(-1)[7]) - f(rows[0][6]), c.frames);
    assert.match(rows[0][6], /^01:00:00[:;]00$/);
  });
}

test('FCPXML: connected things stand where they belong, also over a sped-up clip', () => {
  const c = CUTS.full, xml = T.fcpxml(c), hosts = xml.slice(xml.indexOf('<spine>')).split(/^ {12}<(?=asset-clip|video|transition)/m).slice(1), got = [];
  for (const h of hosts.filter((x) => !x.startsWith('transition'))) {
    const host = attrs(h.slice(0, h.indexOf('>'))), [a, b] = time(host.start);
    for (const m of h.matchAll(/^ {14}<(asset-clip|title|marker) ([^>]*?)\/?>/gm)) {
      const x = attrs(m[2]), [p, q] = time(x.offset || x.start), r = [p * b - a * q, q * b], on = frames(host.offset, c.rate) + Number(r[0] * BigInt(c.rate[0])) / Number(r[1] * BigInt(c.rate[1]));
      got.push([m[1], x.lane || '', on, m[1] === 'marker' ? 1 : frames(x.duration, c.rate), unescape(x.name || x.value), x.srcEnable || ''].join('|'));
    }
  }
  assert.deepEqual(got.sort(), ['asset-clip|1|90|100|IMG 2.mp4|video', 'asset-clip|1|250|60|IMG 1.mp4|', 'asset-clip|1|610|90|IMG 2.mp4|video', 'title|2|0|90|Beach day & "sun"|', 'title|3|60|60|Low|',
    'asset-clip|-1|280|320|mic.wav|', 'asset-clip|-2|0|600|a & b #2 50%.mp3|', 'asset-clip|-3|570|330|a & b #2 50%.mp3|', 'marker||0|1|Hello|', 'marker||330|1|Two|', 'marker||660|1|Three|'].sort());
  const mine = xml.slice(xml.lastIndexOf('<asset-clip', xml.indexOf('name="IMG 2.mp4"', xml.indexOf('offset="29/3s"'))));
  assert.match(mine, /srcEnable="video"[^]*?<adjust-volume amount="-96dB"\/>/, 'the camera is silent where a microphone stands in');
  assert.match(T.fcpxml(CUTS.speed), /<timept time="0s" value="0s" interp="linear"\/>\s*<timept time="15s" value="30s" interp="linear"\/>/);
});

test('names and texts can break no file, and characters that XML cannot hold are gone', () => {
  const nasty = '"><x a=\'1\'>&amp;\u0000\u0007]]>\ud800 -->\r\n<!--', c = structuredClone(CUTS.full);
  c.title = nasty; c.titles[0].text = nasty; c.titles[0].sub = nasty; c.markers[0].name = nasty; c.markers[0].note = nasty; c.media.a.name = nasty; c.media.a.path = `/tmp/${nasty}.mp4`; c.video[0].note = nasty;
  for (const f of ['fcpxml', 'xmeml']) { const xml = T[f](c); wellFormed(xml); assert.ok(!/<x /.test(xml)); assert.ok(!/[\u0000-\u0008]/.test(xml)); }
  JSON.parse(T.otio(c));
  for (const l of T.edl(c).split('\r\n')) assert.match(l, /^$|^(TITLE:|FCM:|\*|\d{3} |M2 )/);
});

test('where the picture stands: no bare edge, and the same as in the film', () => {
  const c = CUTS.tall, wide = T.picture(c, { ...c.video[1], focus: [0.5, 0.5], zoom: [1, 1] });
  assert.deepEqual([wide.size.toFixed(4), ...wide.at(1)], ['1.7778', 0, 0]);
  assert.equal(Math.round(T.picture(c, { ...c.video[1], focus: [0, 0.5] }).at(1)[0]), Math.round((1920 * 1920 / 1080 - 1080) / 2));
  const [x] = T.picture(c, { ...c.video[1], focus: [0.45, 0.5] }).at(1);
  assert.equal(x.toFixed(2), (0.05 * 1920 * 1920 / 1080).toFixed(2));
  assert.deepEqual(T.cdl(null, { brightness: 0.1, contrast: 1, saturation: 1, warmth: 0 }), { slope: [1, 1, 1], offset: [0.1, 0.1, 0.1], power: [1, 1, 1], saturation: 1 });
  assert.equal(T.cdl(null, CUTS.one.look), null);
});

test('subtitles and chapters', () => {
  assert.equal(T.srt(CUTS.full), '1\r\n00:00:01,200 --> 00:00:03,200\r\nTwo lines\r\nat most\r\n\r\n2\r\n00:00:03,200 --> 00:00:05,000\r\nA → <b> & c\r\n');
  assert.equal(T.vtt(CUTS.full), 'WEBVTT\n\n00:00:01.200 --> 00:00:03.200\nTwo lines\nat most\n\n00:00:03.200 --> 00:00:05.000\nA → &lt;b&gt; &amp; c\n');
  const c = CUTS.full, at = (...list) => T.chapters({ ...c, markers: list.map(([s, name]) => ({ at: s * 30, name })) });
  assert.equal(at([0, 'Hello'], [10, 'Two'], [20, 'Three']), '0:00 Hello\n0:10 Two\n0:20 Three\n');
  assert.equal(at([10, 'One'], [20, 'Two']), '0:00 Beach day\n0:10 One\n0:20 Two\n', 'the first one has to be at 0:00');
  assert.equal(at([0, 'A'], [5, 'B'], [20, 'C']), '', 'too short');
  assert.equal(at([0, 'A'], [15, 'B']), '', 'too few');
  assert.equal(T.chapters({ ...c, frames: 30 * 4000, markers: [0, 100, 3700].map((s) => ({ at: s * 30, name: `P${s}` })) }), '0:00:00 P0\n0:01:40 P100\n1:01:40 P3700\n');
});

// ----------------------------------------------------------------------------------------- read by somebody else's code

const READER = `
import sys, json, re
import opentimelineio as o
fps = float(sys.argv[2]); out = {}
for ext in ('otio', 'xml', 'edl'):
    if ext == 'edl': t = o.adapters.read_from_string(re.sub(r'^001  BL .*\\r\\n(001 .*)D \\d{3}', r'\\1C    ', open(sys.argv[1] + '.edl', newline='').read(), flags=re.M), 'cmx_3600', rate=fps)
    else: t = o.adapters.read_from_file(sys.argv[1] + '.' + ext)
    while not isinstance(t, o.schema.Timeline): t = t[0]
    rows = []
    for tr in t.tracks:
        for c in tr:
            if isinstance(c, o.schema.Clip) and not isinstance(c.media_reference, o.schema.GeneratorReference):
                r = tr.range_of_child(c); rows.append([tr.kind[0], c.name, round(r.start_time.to_seconds() * fps, 2), round(r.end_time_exclusive().to_seconds() * fps, 2), round(c.source_range.start_time.to_seconds(), 3)])
    out[ext] = rows
print(json.dumps(out))
`;
const python = ['python3', 'python'].find((p) => spawnSync(p, ['-I', '-c', 'import opentimelineio as o; assert {"cmx_3600", "fcp_xml"} <= set(o.adapters.available_adapter_names())'], { windowsHide: true }).status === 0);
test('OpenTimelineIO reads the same clips at the same places', { skip: python ? false : 'no Python with OpenTimelineIO and its adapters here' }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-lines-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [key, c] of Object.entries(CUTS)) {
    const base = path.join(dir, key), rate = c.rate[0] / c.rate[1];
    fs.writeFileSync(`${base}.otio`, T.otio(c)); fs.writeFileSync(`${base}.xml`, T.xmeml(c)); fs.writeFileSync(`${base}.edl`, T.edl({ ...c, fadeOut: 0 })); // its EDL reader knows no black
    const said = spawnSync(python, ['-I', '-c', READER, base, String(rate)], { encoding: 'utf8', windowsHide: true });
    assert.equal(said.status, 0, said.stderr);
    const got = JSON.parse(said.stdout), want = places(c), near = (a, b, what) => assert.ok(Math.abs(a - b) <= 1.01 / Math.min(rate, 24), `${key} ${what}: ${a} for ${b}`);
    const real = (m) => (m.kind === 'video' ? T.counted(m.tc, T.rateOf(m.rate), !!m.df) * m.rate[1] / m.rate[0] : 0);
    for (const ext of ['otio', 'xml', 'edl']) {
      const rows = got[ext].filter((r) => r[0] === 'V').slice(0, want.length);
      // in an EDL a dissolve counts from its first frame
      assert.deepEqual(rows.map((r) => r.slice(1, 4)), want.map((w, i) => (ext === 'edl' ? [w.name, w.v.at, c.video[i + 1]?.at ?? c.frames] : [w.name, w.start, w.end])), `${key}.${ext}`);
      rows.forEach((r, i) => { const w = want[i], src = w.m.kind === 'image' ? (ext === 'xml' ? (w.start - w.v.at) / rate : 0) : w.v.from + (ext === 'edl' ? 0 : (w.start - w.v.at) / rate * w.v.speed); near(r[4], real(w.m) + src / (ext === 'xml' ? w.v.speed : 1), `${ext} ${w.name}`); });
    }
    if (key === 'full') assert.equal(got.otio.filter((r) => r[1] === 'mic.wav').map(String).join(), `A,mic.wav,290,599,${(5.4 + 1 / 3).toFixed(3)}`);
    if (key === 'full') assert.equal(got.xml.filter((r) => r[1] === 'mic.wav' && r[2] === 290 && r[3] === 599).length, 2, 'left and right');
  }
});

// ------------------------------------------------------------------------------------------------------ DaVinci Resolve

const NASTY = ']] "; os.execute("x") --\\ \n]==] \' \u0000 \r $(x) `x` ü';
test('Resolve: what comes from the cut stays a value', () => {
  assert.equal(R.quote('a"b\\c\nd'), '"a\\034b\\092c\\010d"');
  assert.equal(R.quote('\u00001'), '"\\0001"', 'a digit after it does not join the number');
  assert.throws(() => R.lua({ 'a = os.exit() --': 1 }));
  assert.throws(() => R.lua(Infinity));
  const c = structuredClone(CUTS.full);
  c.title = NASTY; c.titles[0].text = NASTY; c.markers[0].name = NASTY; c.markers[0].note = NASTY; c.media.a.name = NASTY; c.media.a.path = `C:\\${NASTY}.mp4`;
  const code = R.script(c, { folder: `D:\\${NASTY}`, name: NASTY, captions: `D:\\${NASTY}.srt` }), bare = code.replace(/^--.*$/gm, '').replace(/"(?:\\.|[^"\\\n])*"/g, '""');
  assert.ok(!/execute|os\.|\]\]/.test(bare));
  assert.equal(code.slice(code.indexOf('local problems')), R.script(CUTS.one).slice(R.script(CUTS.one).indexOf('local problems')), 'the code is always the same');
  assert.throws(() => R.script(CUTS.one, { mode: 'import' }), /whole path/);
  assert.throws(() => R.script(CUTS.one, { folder: 'films' }), /whole path/);
  assert.ok(!/StartRendering/.test(R.script(CUTS.one).split('local problems')[0]) && /start = false/.test(R.script(CUTS.one)) && /start = true/.test(R.script(CUTS.one, { render: true })));
});

const luaBin = ['luajit', 'lua5.1'].find((p) => spawnSync(p, ['-v'], { windowsHide: true }).status === 0), lua = { skip: luaBin ? false : 'no Lua 5.1 here' };
/** Runs a script against the pretend Resolve. @returns { all: what it printed, saw: { kind: [[…]] } } */
function run(t, code, options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-lua-')), file = path.join(dir, 's.lua');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(file, code);
  const { stdout, stderr, status } = spawnSync(luaBin, [path.join(__dirname, 'resolve-pretend.lua'), file, ...Object.entries(options).map(([k, v]) => `${k}=${v}`)], { encoding: 'utf8', windowsHide: true });
  assert.equal(status, 0, stderr);
  const saw = {};
  for (const l of stdout.split('\n').filter((x) => x.startsWith('@'))) { const [k, ...v] = l.slice(1).split('\t'); (saw[k] ||= []).push(v); }
  return { all: stdout, saw };
}
/** Frames of each file for one of the timeline, so that the pretend one can reckon lengths. */
const pers = (c) => Object.values(c.media).filter((m) => m.kind === 'video').map((m) => `${m.name.replace(/[:|]/g, '')}:${(m.rate[0] / m.rate[1]) / (c.rate[0] / c.rate[1])}`).join('|');

for (const [key, c] of Object.entries(CUTS)) test(`Resolve: the script builds ${key} with documented functions only`, lua, (t) => {
  for (const more of [{}, { inclusive: 1 }]) { // whether the last frame counts as well is not written down, so both have to come out right
    const { all, saw } = run(t, R.script(c, { folder: 'D:\\out' }), { pers: pers(c), ...more }), want = places(c);
    assert.equal(saw.refused, undefined, all);
    assert.equal(saw.crash, undefined, all);
    assert.deepEqual(saw.video.filter((v) => v[0] === '1').map((v) => [Number(v[1]), Number(v[1]) + Number(v[2])]), want.map((w) => [w.start, w.end]));
    assert.deepEqual(saw.saved[0], ["Somebody's work"], 'first the open project is saved');
    assert.equal(saw.project.length, 1);
    const zero = Math.round(c.fps) * 3600;
    assert.deepEqual(saw.job[0].slice(0, 3), [String(zero), String(zero + c.frames - 1), 'D:\\out']);
    assert.equal(saw.rendering, undefined);
    assert.equal(saw.locked, undefined);
    assert.equal((saw.marker || []).filter((m) => m[1] !== 'Red' || !/^Bob/.test(m[2])).length, c.markers.length);
  }
});

test('Resolve: the look, the second track, the microphone, the music and the titles', lua, (t) => {
  const { all, saw } = run(t, R.script(CUTS.full, { folder: 'D:\\out', captions: 'D:\\out\\x.srt', render: true }), { pers: pers(CUTS.full) }), at = (kind, track) => (saw[kind] || []).filter((v) => v[0] === String(track));
  assert.match(at('video', 1)[0][5], /^CDL=1\.14125 1\.1 1\.05875;LUT=C:\\luts\\warm\.cube;/);
  assert.deepEqual(at('video', 2).map((v) => v.slice(1, 3).map(Number)), [[90, 100], [250, 60], [610, 90]]);
  assert.deepEqual(at('audio', 1).map((v) => [...v.slice(1, 4).map(Number), v[4].split('\\').pop()]), [[0, 290, 30, 'IMG 1.mp4'], [290, 309, 172, 'mic.wav'], [599, 301, 450, 'IMG 1.mp4']]);
  assert.deepEqual([at('audio', 2).length, at('audio', 3).length, at('audio', 4).length], [1, 1, 1]);
  assert.match(at('video', 3)[0][5], /StyledText=Beach day & "sun"\?one <b>/);
  assert.equal(saw.rendering.length, 1);
  assert.match(all, /cannot make transitions: 2 of them are hard cuts/);
  assert.match(all, /levels/);
  assert.match(all, /1 clip plays at normal speed/);
  assert.match(all, /drag them onto the timeline/);
});

test('Resolve: a timeline file is imported and gets the rest on top', lua, (t) => {
  const c = CUTS.full, { all, saw } = run(t, R.script(c, { fcpxml: 'D:\\out\\film.fcpxml', folder: 'D:\\out' }), { v1: places(c).map((w) => `${w.start}+${w.end - w.start}`).join(' ') });
  assert.deepEqual(saw.import, [['D:\\out\\film.fcpxml']]);
  assert.equal(saw.refused, undefined, all);
  assert.equal(saw.media, undefined, 'the file brings its media');
  assert.equal(saw.video.filter((v) => /CDL/.test(v[5])).length, 3);
  assert.match(all, /didn't find IMG 2\.mp4 again/, 'the pretend import has no second track, and that is said');
  assert.equal(saw.marker.filter((m) => m[1] === 'Red').length, 1);
  assert.doesNotMatch(all, /cannot make transitions/);
  assert.match(run(t, R.script(c, { fcpxml: 'D:\\out\\film.fcpxml' }), { import: 'no' }).all, /Stopped: Resolve could not import/);
});

test('Resolve: it stops before harm, and says why', lua, (t) => {
  const code = R.script(CUTS.one, { folder: 'D:\\out' }), go = (o) => run(t, code, o);
  let r = go({ unsaved: 1 });
  assert.match(r.all, /Stopped: I couldn't save the project that is open/);
  assert.equal(r.saw.project, undefined, 'nothing was made');
  assert.match(go({ app: 'none' }).all, /Stopped: this DaVinci Resolve does not let scripts in/);
  for (const app of ['function', 'bmd']) assert.equal(go({ app }).saw.project.length, 1);
  assert.deepEqual(go({ taken: 'One clip|One clip 2' }).saw.project, [['One clip 3']]);
  assert.match(go({ rate: 'no', v: 1 }).all, /Stopped: The project runs at 24 frames a second instead of 25/);
  r = go({ missing: 'solo' });
  assert.match(r.all, /could not open .*solo\.mov/);
  assert.equal(r.saw.crash, undefined);
  assert.match(go({ h264: 'no' }).all, /does not offer MP4/);
  assert.match(run(t, R.script(CUTS.one)).all, /There is no render job yet/);
  r = run(t, R.script(CUTS.full, { folder: 'D:\\out' }), { pers: pers(CUTS.full), lut: 'no' });
  assert.match(r.all, /LUT .* was not taken/);
});

test('Resolve: older versions lack functions, and the script goes on without them', lua, (t) => {
  const { all, saw } = run(t, R.script(CUTS.full, { folder: 'D:\\out' }), { pers: pers(CUTS.full), without: 'TimelineItem.GetNodeGraph Timeline.SetTrackLock Timeline.DeleteClips Project.SetCurrentRenderMode' });
  assert.equal(saw.crash, undefined, all);
  assert.equal(saw.refused, undefined, all);
  assert.match(saw.video[0][5], /LUT=/, 'the clip takes the LUT itself there');
  assert.deepEqual(saw.marker.filter((m) => m[1] === 'Cream').map((m) => m[2]).sort(), ['Title: Beach day & "sun"', 'Title: Low'], 'titles that cannot be placed safely become markers');
});

test('Resolve: nasty names run as names', lua, (t) => {
  const c = structuredClone(CUTS.full);
  c.title = NASTY; c.titles[0].text = NASTY; c.markers[0].name = NASTY; c.markers[0].note = NASTY; c.media.a.name = NASTY; c.media.a.path = `C:\\${NASTY}.mp4`;
  const { all, saw } = run(t, R.script(c, { folder: `D:\\${NASTY}`, name: NASTY }), {});
  assert.deepEqual([saw.refused, saw.crash], [undefined, undefined], all);
  assert.match(saw.project[0][0], /os\.execute\("x"\) --/);
});

test('Resolve: scripts are put in, listed and taken out again, and those of others stay', (t) => {
  assert.deepEqual(R.folders({ platform: 'win32', env: { APPDATA: 'C:\\Users\\me\\AppData\\Roaming' } }), ['C:\\Users\\me\\AppData\\Roaming\\Blackmagic Design\\DaVinci Resolve\\Support\\Fusion\\Scripts\\Utility']);
  assert.deepEqual(R.folders({ platform: 'win32', env: {} }), []);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-scripts-')), code = R.script(CUTS.one);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'Bob - Beach day.lua'), '-- mine');
  const a = R.install(code, 'Beach day', { dir }), b = R.install(code, '../..\\evil:name', { dir });
  assert.deepEqual([a.name, b.name], ['Bob - Beach day 2', 'Bob - evil name']);
  assert.equal(path.dirname(b.file), dir);
  assert.deepEqual(R.installed({ dir }).map((s) => s.name).sort(), ['Bob - Beach day 2', 'Bob - evil name']);
  assert.equal(R.remove('Bob - Beach day', { dir }), false, 'that one is not ours');
  assert.equal(R.remove('Bob - Beach day 2', { dir }), true);
  assert.equal(fs.readFileSync(path.join(dir, 'Bob - Beach day.lua'), 'utf8'), '-- mine');
  assert.throws(() => R.install('os.exit()', 'x', { dir }));
});

test('Resolve: which versions take scripts, and how the version is found', async () => {
  const yes = (version, studio) => R.scriptable({ version, studio }).yes;
  assert.deepEqual([yes('21.1.0.17', false), yes('21.1.2', null), yes('21.0.2.10', false), yes('18.6', null), yes('21.1.2', true), yes('', null), yes('', true), yes('16.2', true), yes('22.0', false)], [false, false, true, true, true, false, true, false, false]);
  assert.match(R.scriptable({ version: '21.1.1', studio: false }).why, /Import the timeline file/);
  const key = 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall', ask = async (args) => (args.includes('/s') ? `\r\n${key}\\{A}\r\n    DisplayName    REG_SZ    DaVinci Resolve Panels\r\n\r\n${key}\\{B}\r\n    DisplayName    REG_SZ    DaVinci Resolve\r\n\r\nEnd of search: 2 match(es) found.\r\n`
    : args[1].endsWith('{A}') ? '    DisplayName    REG_SZ    DaVinci Resolve Panels\r\n    DisplayVersion    REG_SZ    2.1.0\r\n' : '    DisplayName    REG_SZ    DaVinci Resolve\r\n    DisplayVersion    REG_SZ    21.0.2.10\r\n');
  assert.deepEqual(await R.version({ ask }), { version: '21.0.2.10', studio: null });
  assert.deepEqual(await R.version({ ask: async () => '' }), { version: '', studio: null });
});
