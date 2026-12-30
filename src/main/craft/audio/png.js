'use strict';
// Small pictures without any program: a PNG from pixels, with letters. For the model and the critic, and for the shelf.
const zlib = require('zlib');
const fs = require('fs');

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const part = (kind, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(kind, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };

// 5 by 7 dots each, a letter as seven numbers of base 32
const GLYPHS = Object.fromEntries('0:ehjlphe 1:4c4444e 2:eh1248v 3:v2421he 4:26aiv22 5:vgu11he 6:68guhhe 7:v124888 8:ehhehhe 9:ehhf12c A:ehhvhhh B:uhhuhhu C:ehggghe D:sihhhis E:vgguggv F:vgguggg G:ehgnhhf H:hhhvhhh I:e44444e J:72222ic K:hikokih L:ggggggv M:hrllhhh N:hhpljhh O:ehhhhhe P:uhhuggg Q:ehhhlid R:uhhukih S:fgge11u T:v444444 U:hhhhhhe V:hhhhha4 W:hhhlllA X:hha4ahh Y:hhha444 Z:v1248gv -:000v000 .:00000cc +:044v440 /:0012480 %:op248j3 ::0cc0cc0 (:2488842 ):8422248 #:aavavaa _:000000v'.split(' ').map((g) => [g[0], [...g.slice(2)].map((c) => parseInt(c, 32))]));
GLYPHS.W[6] = 10;

class Sheet {
  constructor(width, height, back = [18, 20, 26]) { Object.assign(this, { width, height, px: Buffer.alloc(width * height * 3) }); this.box(0, 0, width, height, back); }
  box(x, y, w, h, c) { for (let j = Math.max(0, y | 0); j < Math.min(this.height, (y + h) | 0); j++) for (let i = Math.max(0, x | 0); i < Math.min(this.width, (x + w) | 0); i++) { const p = (j * this.width + i) * 3; this.px[p] = c[0]; this.px[p + 1] = c[1]; this.px[p + 2] = c[2]; } return this; }
  text(x, y, s, c = [235, 235, 235], size = 2) { for (const ch of String(s).toUpperCase()) { const g = GLYPHS[ch]; if (g) g.forEach((row, j) => { for (let i = 0; i < 5; i++) if (row & (16 >> i)) this.box(x + i * size, y + j * size, size, size, c); }); x += 6 * size; } return this; }
  /** Raw RGB of its own size. */
  picture(x, y, w, h, rgb) { for (let j = 0; j < h && y + j < this.height; j++) rgb.copy(this.px, ((y + j) * this.width + x) * 3, j * w * 3, (j * w + Math.min(w, this.width - x)) * 3); return this; }
  save(file) {
    const raw = Buffer.alloc((this.width * 3 + 1) * this.height), h = Buffer.alloc(13);
    for (let j = 0; j < this.height; j++) this.px.copy(raw, j * (this.width * 3 + 1) + 1, j * this.width * 3, (j + 1) * this.width * 3);
    h.writeUInt32BE(this.width); h.writeUInt32BE(this.height, 4); h[8] = 8; h[9] = 2;
    fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', h), part('IDAT', zlib.deflateSync(raw, { level: 6 })), part('IEND', Buffer.alloc(0))]));
    return file;
  }
}

module.exports = { Sheet };
