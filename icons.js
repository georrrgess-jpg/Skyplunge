// Makes the extension's small icons out of Bob's large one while it is built. Plain Node: the
// picture is unpacked, averaged down and packed again, so there is no picture library to trust.
'use strict';
const zlib = require('node:zlib');

/** @returns { width, height, data } with straight RGBA bytes. Reads what assets/icon.png is: 8 bits, with alpha, not interlaced. */
function unpack(file) {
  let at = 8, head;
  const parts = [];
  while (at < file.length) {
    const size = file.readUInt32BE(at), type = file.toString('latin1', at + 4, at + 8), body = file.subarray(at + 8, at + 8 + size);
    if (type === 'IHDR') head = body;
    if (type === 'IDAT') parts.push(body);
    at += size + 12;
  }
  const width = head.readUInt32BE(0), height = head.readUInt32BE(4);
  if (head[8] !== 8 || head[9] !== 6 || head[12] !== 0) throw new Error('The icon has to be a plain 8 bit RGBA picture.');
  const raw = zlib.inflateSync(Buffer.concat(parts)), row = width * 4, data = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const left = x >= 4 ? data[y * row + x - 4] : 0, up = y ? data[(y - 1) * row + x] : 0, corner = x >= 4 && y ? data[(y - 1) * row + x - 4] : 0;
      const guess = left + up - corner, a = Math.abs(guess - left), b = Math.abs(guess - up), c = Math.abs(guess - corner);
      data[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, left, up, (left + up) >> 1, a <= b && a <= c ? left : b <= c ? up : corner][filter];
    }
  }
  return { width, height, data };
}

function pack({ width, height, data }) {
  const chunk = (type, body) => {
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length);
    out.write(type, 4, 'latin1');
    body.copy(out, 8);
    out.writeUInt32BE(zlib.crc32(out.subarray(4, body.length + 8)), body.length + 8);
    return out;
  };
  const head = Buffer.alloc(13), rows = [];
  head.writeUInt32BE(width);
  head.writeUInt32BE(height, 4);
  head.set([8, 6], 8);
  for (let y = 0; y < height; y++) rows.push(Buffer.from([0]), data.subarray(y * width * 4, (y + 1) * width * 4));
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows), { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Each small point is the mean of all the large ones under it, weighed by how much they cover. `resting` is Bob without his colours. */
function shrink({ width, height, data }, size, resting = false) {
  const out = Buffer.alloc(size * size * 4), step = width / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, cover = 0, count = 0;
    for (let v = Math.floor(y * step); v < Math.min(height, Math.ceil((y + 1) * step)); v++) {
      for (let u = Math.floor(x * step); u < Math.min(width, Math.ceil((x + 1) * step)); u++) {
        const i = (v * width + u) * 4, alpha = data[i + 3];
        r += data[i] * alpha;
        g += data[i + 1] * alpha;
        b += data[i + 2] * alpha;
        cover += alpha;
        count++;
      }
    }
    const i = (y * size + x) * 4;
    if (!cover) continue;
    let rgb = [r / cover, g / cover, b / cover];
    if (resting) {
      const grey = rgb[0] * 0.3 + rgb[1] * 0.55 + rgb[2] * 0.15;
      rgb = rgb.map((c) => 26 + (grey * 0.86 + c * 0.14) * 0.86);
    }
    rgb.forEach((c, n) => { out[i + n] = Math.min(255, Math.round(c)); });
    out[i + 3] = Math.round(cover / count);
  }
  return { width: size, height: size, data: out };
}

/** @returns { name: bytes } for every icon the manifest and the background script name */
function icons(file) {
  const picture = unpack(file), made = {};
  for (const size of [16, 32, 48, 128]) made['icon-' + size + '.png'] = pack(shrink(picture, size));
  for (const size of [16, 32]) made['resting-' + size + '.png'] = pack(shrink(picture, size, true));
  return made;
}

module.exports = { icons, unpack };
