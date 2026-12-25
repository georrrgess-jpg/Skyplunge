// Puts encoded pictures and sound into a file: MP4 for H.264, WebM for VP9. The whole film is in memory by then, so the
// tables stand in front and it can be played and wound to and fro at once, wherever it is.
//   track: { codec, description, samples: [{ data, key, at, long }] } with times in microseconds

const te = new TextEncoder();
const size = (list) => list.reduce((n, b) => n + b.length, 0);
const join = (...list) => {
  const all = list.flat(), out = new Uint8Array(size(all));
  let at = 0;
  for (const b of all) out.set(b, at), (at += b.length);
  return out;
};
const u8 = (...n) => Uint8Array.from(n);
const u16 = (n) => u8(n >> 8 & 255, n & 255), u32 = (n) => u8(n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255);

/** The samples of all tracks in the order they are needed: half a second of each at a time. */
function interleaved(tracks) {
  const out = [];
  tracks.forEach((t, track) => t.samples.forEach((s) => {
    const part = Math.floor(s.at / 5e5), last = out.findLast((c) => c.track === track);
    if (last?.part === part) last.samples.push(s);
    else out.push({ track, part, samples: [s] });
  }));
  return out.sort((a, b) => a.part - b.part || a.track - b.track);
}

// --- MP4 ---------------------------------------------------------------------------------------------------
const box = (name, ...parts) => join(u32(8 + size(parts.flat())), te.encode(name), ...parts);
const full = (name, version, flags, ...parts) => box(name, u32((version << 24) | flags), ...parts);
const table = (rows) => [u32(rows.length), ...rows.map((r) => join(...r.map(u32)))];
const MATRIX = join(...[65536, 0, 0, 0, 65536, 0, 0, 0, 1073741824].map(u32));
/** The same value many times in a row is written once. */
const runs = (values) => values.reduce((out, v) => (out.at(-1)?.[1] === v ? out.at(-1)[0]++ : out.push([1, v]), out), []);

export function mp4({ width, height, long, video, audio, rate }) {
  const VIDEO = 90000, ms = Math.round(long / 1000);
  const tracks = [{ ...video, scale: VIDEO }, ...(audio ? [{ ...audio, scale: rate }] : [])], chunks = interleaved(tracks);
  const ftyp = box('ftyp', te.encode('isom'), u32(512), te.encode('isomiso2avc1mp41'));
  const desc = (tag, ...parts) => join(u8(tag, size(parts.flat())), ...parts);

  const moov = (offsets) => box('moov',
    full('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(ms), u32(65536), u16(256), new Uint8Array(10), MATRIX, new Uint8Array(24), u32(tracks.length + 1)),
    ...tracks.map((t, i) => {
      const isVideo = i === 0, ticks = (us) => Math.round((us * t.scale) / 1e6), own = chunks.map((c, n) => ({ ...c, offset: offsets[n] })).filter((c) => c.track === i);
      const times = t.samples.map((s, n) => ticks(t.samples[n + 1]?.at ?? s.at + s.long) - ticks(s.at));
      const entry = isVideo
        ? box('avc1', new Uint8Array(6), u16(1), new Uint8Array(16), u16(width), u16(height), u32(0x480000), u32(0x480000), u32(0), u16(1), new Uint8Array(32), u16(24), u16(65535), box('avcC', t.description))
        : box('mp4a', new Uint8Array(6), u16(1), new Uint8Array(8), u16(1), u16(16), u32(0), u32(rate * 65536 % 4294967296), full('esds', 0, 0,
          desc(3, u16(1), u8(0), desc(4, u8(0x40, 0x15, 0, 0, 0), u32(128000), u32(96000), desc(5, t.description)), desc(6, u8(2)))));
      return box('trak',
        full('tkhd', 0, 3, u32(0), u32(0), u32(i + 1), u32(0), u32(ms), new Uint8Array(8), u16(0), u16(0), u16(isVideo ? 0 : 256), u16(0), MATRIX, u32(isVideo ? width * 65536 : 0), u32(isVideo ? height * 65536 : 0)),
        box('mdia',
          full('mdhd', 0, 0, u32(0), u32(0), u32(t.scale), u32(times.reduce((a, b) => a + b, 0)), u16(0x15c7), u16(0)), // the language is English
          full('hdlr', 0, 0, u32(0), te.encode(isVideo ? 'vide' : 'soun'), new Uint8Array(12), te.encode('Bob\0')),
          box('minf', isVideo ? full('vmhd', 0, 1, new Uint8Array(8)) : full('smhd', 0, 0, new Uint8Array(4)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
            box('stbl',
              full('stsd', 0, 0, u32(1), entry), full('stts', 0, 0, ...table(runs(times))),
              ...(isVideo ? [full('stss', 0, 0, ...table(t.samples.flatMap((s, n) => (s.key ? [[n + 1]] : []))))] : []),
              full('stsc', 0, 0, ...table(own.map((c, n) => [n + 1, c.samples.length, 1]).filter((r, n, all) => r[1] !== all[n - 1]?.[1]))),
              full('stsz', 0, 0, u32(0), ...table(t.samples.map((s) => [s.data.length]))), full('stco', 0, 0, ...table(own.map((c) => [c.offset])))))));
    }));
  const before = ftyp.length + moov(chunks.map(() => 0)).length + 8, offsets = [];
  let at = before;
  for (const c of chunks) offsets.push(at), (at += size(c.samples.map((s) => s.data)));
  return [ftyp, moov(offsets), u32(at - before + 8), te.encode('mdat'), ...chunks.flatMap((c) => c.samples.map((s) => s.data))];
}

// --- WebM --------------------------------------------------------------------------------------------------
const number = (n) => {
  const out = [];
  do out.unshift(n % 256), (n = Math.floor(n / 256)); while (n > 0);
  return Uint8Array.from(out);
};
const fixed = (n) => join(u8(1), u8(0, 0, 0), u32(n)); // a size in eight bytes, good for four gigabytes
const float = (n) => new Uint8Array(new Float64Array([n]).buffer).reverse();
const el = (id, ...parts) => {
  const body = parts.flat().map((p) => (typeof p === 'number' ? number(p) : typeof p === 'string' ? te.encode(p) : p));
  return join(number(id), fixed(size(body)), ...body);
};
const eight = (n) => join(u32(Math.floor(n / 4294967296)), u32(n % 4294967296));

export function webm({ width, height, long, video, audio, rate }) {
  const tracks = [video, ...(audio ? [audio] : [])];
  const head = el(0x1a45dfa3, el(0x4286, 1), el(0x42f7, 1), el(0x42f2, 4), el(0x42f3, 8), el(0x4282, 'webm'), el(0x4287, 4), el(0x4285, 2));
  const info = el(0x1549a966, el(0x2ad7b1, 1e6), el(0x4489, float(long / 1000)), el(0x4d80, 'Bob'), el(0x5741, 'Bob'));
  const list = el(0x1654ae6b,
    el(0xae, el(0xd7, 1), el(0x73c5, 1), el(0x83, 1), el(0x9c, 0), el(0x86, 'V_VP9'), el(0xe0, el(0xb0, width), el(0xba, height))),
    ...(audio ? [el(0xae, el(0xd7, 2), el(0x73c5, 2), el(0x83, 2), el(0x9c, 0), el(0x86, 'A_OPUS'), el(0x56aa, 6500000), el(0x56bb, 80000000), el(0x63a2, audio.description), el(0xe1, el(0xb5, float(rate)), el(0x9f, 1)))] : []));
  // A cluster begins at every whole picture, which is where a player can go to.
  const starts = video.samples.filter((s) => s.key).map((s) => s.at), all = tracks.flatMap((t, i) => t.samples.map((s) => ({ ...s, track: i + 1 }))).sort((a, b) => a.at - b.at || a.track - b.track);
  const clusters = starts.map((from, i) => {
    const t0 = Math.round(from / 1000);
    const own = all.filter((s) => (i === 0 || s.at >= from) && s.at < (starts[i + 1] ?? Infinity));
    return { t0, data: el(0x1f43b675, el(0xe7, t0), ...own.map((s) => el(0xa3, u8(0x80 | s.track), u16(Math.round(s.at / 1000) - t0), u8(s.key || s.track === 2 ? 0x80 : 0), s.data))) };
  });
  const cues = (places) => el(0x1c53bb6b, ...clusters.map((c, i) => el(0xbb, el(0xb3, eight(c.t0)), el(0xb7, el(0xf7, 1), el(0xf1, eight(places[i]))))));
  let at = info.length + list.length + cues(clusters.map(() => 0)).length;
  const places = clusters.map((c) => ((at += c.data.length), at - c.data.length));
  return [head, number(0x18538067), fixed(at), info, list, cues(places), ...clusters.map((c) => c.data)];
}
