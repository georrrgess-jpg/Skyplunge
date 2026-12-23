// The faces of planets, painted here from noise and a rough map of the world. No pictures are loaded.
import * as T from '/three/three.module.min.js';

function hash(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const ease = (t) => t * t * (3 - 2 * t);
function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = ease(x - X), v = ease(y - Y), w = ease(z - Z);
  const mix = (a, b, t) => a + (b - a) * t, c = (i, j, k) => hash(X + i, Y + j, Z + k);
  return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v), mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
function cloudy(x, y, z, times = 5) {
  let sum = 0, amp = 0.5;
  for (let i = 0; i < times; i++) (sum += noise(x, y, z) * amp), (x *= 2.03), (y *= 2.03), (z *= 2.03), (amp *= 0.5);
  return sum / (1 - 0.5 ** times);
}

// Coasts, coarsely: longitude and latitude
const LAND = [
  [-168, 66, -156, 71, -128, 70, -110, 73, -95, 72, -82, 73, -78, 62, -94, 60, -92, 55, -82, 53, -79, 62, -70, 60, -56, 53, -66, 50, -60, 46, -70, 43, -75, 36, -81, 31, -80, 25, -84, 30, -97, 28, -97, 21, -90, 21, -87, 16, -83, 9, -77, 8, -85, 9, -95, 15, -105, 20, -113, 31, -110, 23, -118, 34, -124, 42, -124, 49, -135, 58, -152, 59, -165, 54, -158, 58, -166, 62],
  [-73, 78, -60, 82, -30, 83, -18, 76, -24, 70, -42, 60, -52, 64, -55, 72],
  [-78, 8, -72, 12, -60, 9, -50, 1, -35, -6, -39, -16, -48, -27, -58, -35, -65, -42, -68, -54, -74, -50, -72, -30, -71, -18, -81, -5],
  [-17, 21, -9, 32, -5, 36, 10, 37, 20, 31, 33, 31, 38, 18, 43, 11, 51, 12, 42, -1, 40, -14, 35, -24, 28, -33, 18, -34, 12, -17, 13, -5, 9, 4, -7, 5, -17, 14],
  [-9, 37, -9, 43, -1, 44, -4, 48, 4, 52, 9, 55, 11, 59, 5, 61, 14, 68, 27, 71, 42, 67, 60, 69, 73, 73, 90, 75, 105, 78, 115, 74, 140, 73, 160, 70, 180, 69, 178, 63, 163, 60, 157, 51, 155, 59, 142, 59, 140, 54, 130, 43, 127, 35, 122, 40, 122, 31, 110, 21, 107, 11, 101, 13, 104, 2, 98, 9, 94, 17, 87, 21, 80, 14, 77, 8, 72, 20, 66, 25, 57, 26, 50, 30, 57, 24, 59, 22, 52, 16, 43, 13, 34, 28, 36, 36, 27, 37, 26, 41, 40, 42, 30, 46, 22, 37, 13, 45, 18, 40, 15, 38, 8, 44, 0, 39],
  [114, -22, 122, -18, 131, -12, 137, -12, 140, -17, 142, -11, 146, -19, 153, -26, 150, -37, 140, -38, 131, -31, 115, -34], [131, -1, 141, -3, 150, -10, 139, -8], [109, 1, 117, 7, 118, 1, 115, -4, 110, -3], [95, 5, 104, -3, 105, -6, 98, 1], [105, -6, 114, -8, 106, -8], [44, -25, 50, -15, 47, -25], [-5, 50, 1, 52, -3, 58, -6, 57], [-10, 52, -6, 55, -6, 52], [131, 33, 140, 36, 142, 40, 145, 44, 140, 42, 136, 35], [167, -46, 174, -41, 178, -38, 173, -35, 172, -42], [-24, 65, -14, 66, -18, 63], [-85, 22, -75, 20, -80, 23], [120, 18, 126, 7, 122, 12], [120, 0, 125, 1, 121, -5], [80, 9, 82, 7, 80, 6],
];

/** A mask of the land, w by h */
function world(w, h) {
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  for (const p of LAND) {
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](((p[i] + 180) / 360) * w, ((90 - p[i + 1]) / 180) * h);
    g.fill();
  }
  g.fillRect(0, h * 0.905, w, h);
  return g.getImageData(0, 0, w, h).data;
}

const rgb = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
/** A colour between several, t from 0 to 1 */
function ramp(list, t) {
  const k = Math.min(0.9999, Math.max(0, t)) * (list.length - 1), i = Math.floor(k), a = list[i], b = list[i + 1];
  return [0, 1, 2].map((c) => a[c] + (b[c] - a[c]) * (k - i));
}
const R = (...c) => c.map(rgb);

/** Stripes of a gas giant, stirred a little */
const gas = (colours, { n = 9, stir = 0.12, spot } = {}) => (x, y, z, lon, lat) => {
  const s = (cloudy(x * 2, y * 9, z * 2, 4) - 0.5) * stir, v = lat / Math.PI + 0.5 + s, k = 0.5 + 0.5 * Math.sin(v * n * Math.PI) * 0.75 + (noise(1, v * 26, 3) - 0.5) * 0.5;
  let c = ramp(colours, k);
  if (spot) {
    const d = Math.hypot((lon - 1) / 0.34, (lat + 0.38) / 0.17);
    if (d < 1.25) c = ramp([rgb('#c4502f'), rgb('#e28a5c'), c], Math.max(0, d - 0.1) / 1.15);
  }
  return c;
};
/** Rock with craters */
const rock = (colours, craters = 0) => {
  const holes = Array.from({ length: craters }, (_, i) => { const y = 1 - 2 * hash(i, 1, 7), a = hash(i, 2, 7) * 6.283, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q, y, Math.sin(a) * q, 0.02 + 0.11 * hash(i, 3, 7) ** 3.2]; });
  return (x, y, z) => {
    let k = cloudy(x * 2.1 + 5, y * 2.1, z * 2.1, 6) * 1.5 - 0.25;
    for (const [a, b, c, r] of holes) {
      const d = Math.hypot(x - a, y - b, z - c) / r;
      if (d < 1.35) k += d < 0.85 ? -0.13 : 0.2 * (1 - Math.abs(d - 1) / 0.35);
    }
    return ramp(colours, k);
  };
};

const SKINS = {
  sun: () => (x, y, z) => ramp(R('#d8430a', '#ff7a12', '#ffb52e', '#ffe27a', '#fff6cf'), cloudy(x * 5, y * 5, z * 5, 5) * 1.5 - 0.22),
  earth: (w, h) => {
    const map = world(w, h), dry = R('#2f7a3c', '#5f9446', '#b59a5c', '#d8bf85'), sea = R('#0b3a78', '#1259a5', '#1f77c4');
    return (x, y, z, lon, lat) => {
      const wob = 0.045 * (h / 512) * 512 * 0.06, u = ((lon / (2 * Math.PI) + 0.5) * w + (cloudy(x * 9, y * 9, z * 9, 3) - 0.5) * wob * 8 + w) % w, v = Math.min(h - 1, Math.max(0, (0.5 - lat / Math.PI) * h + (cloudy(x * 9 + 4, y * 9, z * 9, 3) - 0.5) * wob * 8));
      const land = map[(Math.floor(v) * w + Math.floor(u)) * 4 + 3] > 100, deg = Math.abs(lat) * 57.3, n = cloudy(x * 4, y * 4, z * 4, 5);
      let c = land ? ramp(dry, 1 - Math.abs(deg - 24) / 22 + (n - 0.5) * 1.6) : ramp(sea, n * 1.3 - 0.1);
      if (land && deg > 50) c = ramp([c, rgb('#7d8f6a'), rgb('#eef3f6')], (deg - 50) / 20 + (n - 0.5) * 0.7);
      if (!land && deg > 74) c = ramp([c, rgb('#eef4f8')].concat([rgb('#eef4f8')]), (deg - 74) / 8 + n - 0.4);
      const sky = cloudy(x * 3 + 9, y * 6, z * 3, 6);
      return sky > 0.56 ? ramp([c, rgb('#ffffff')], Math.min(0.85, (sky - 0.56) * 6)).map(Number) : c;
    };
  },
  moon: () => {
    const base = rock(R('#6d6f76', '#9b9da3', '#c3c4c8', '#dddee1'), 190), sea = [[0.3, 0.45, 0.84, 0.34], [-0.35, 0.5, 0.79, 0.4], [0.5, 0.15, 0.85, 0.3], [-0.55, 0.1, 0.83, 0.42], [0.1, 0.1, 0.99, 0.18], [0.82, 0.25, 0.5, 0.17], [-0.2, -0.3, 0.93, 0.25]];
    return (x, y, z) => {
      const dark = Math.max(0, ...sea.map(([a, b, c, r]) => 1 - Math.hypot(x - a, y - b, z - c) / r + (cloudy(x * 6, y * 6, z * 6, 4) - 0.5) * 0.9));
      return base(x, y, z).map((v) => v * (1 - 0.4 * Math.min(1, dark * 2.2)));
    };
  },
  mars: () => { const b = rock(R('#6e2c17', '#a8451f', '#cf6a37', '#e39a63'), 60); return (x, y, z, lon, lat) => (Math.abs(lat) > 1.36 + (noise(x * 6, y, z * 6) - 0.5) * 0.12 ? [240, 238, 235] : b(x, y, z)); },
  venus: () => gas(R('#b9803a', '#dcae62', '#f0d79a'), { n: 5, stir: 0.5 }),
  mercury: () => rock(R('#5b534d', '#8a8078', '#b3a89d'), 150),
  jupiter: () => gas(R('#8e5a3a', '#c58f62', '#e9d3b0', '#f6ecdb'), { n: 13, stir: 0.075, spot: true }),
  saturn: () => gas(R('#b8955c', '#d9bd86', '#efdfb8'), { n: 11, stir: 0.03 }),
  uranus: () => gas(R('#86cfd6', '#a5e2e5', '#bdeeee'), { n: 3, stir: 0.03 }),
  neptune: () => gas(R('#1d3fae', '#2f63d9', '#5d92f2'), { n: 6, stir: 0.12 }),
  rock: () => rock(R('#5a524b', '#8c8278', '#b9aea1'), 24),
  marble: () => (x, y, z) => ramp(R('#8d8f98', '#e8e8ec', '#ffffff'), Math.abs(Math.sin((x + y * 1.6) * 4 + cloudy(x * 3, y * 3, z * 3, 5) * 9)) + 0.1),
  lavaflow: () => (x, y, z) => ramp(R('#1d1512', '#3a1b12', '#c2330a', '#ff8a1f', '#ffe08a'), cloudy(x * 4, y * 4, z * 4, 5) * 1.7 - 0.35),
  stripes: () => (x, y, z, lon) => (Math.floor((lon / Math.PI) * 8) % 2 ? [235, 236, 240] : [90, 96, 110]),
  windows: () => (x, y, z, lon, lat) => (Math.sin(lon * 40) > 0.1 && Math.sin(lat * 50) > 0.1 ? [255, 226, 150] : [70, 78, 92]),
};

const done = new Map();
/** @param r how large it will be, which says how fine it has to be */
export function skin(name, r) {
  const w = r > 1.2 ? 1024 : r > 0.6 ? 512 : 256, key = `${name}${w}`;
  if (done.has(key)) return done.get(key);
  const h = w / 2, c = new OffscreenCanvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), of = (SKINS[name] || SKINS.rock)(w, h);
  for (let v = 0, i = 0; v < h; v++) {
    const lat = (0.5 - (v + 0.5) / h) * Math.PI, y = Math.sin(lat), q = Math.cos(lat);
    for (let u = 0; u < w; u++, i += 4) {
      const lon = ((u + 0.5) / w - 0.5) * 2 * Math.PI, p = of(Math.sin(lon) * q, y, Math.cos(lon) * q, lon, lat);
      img.data[i] = p[0];
      img.data[i + 1] = p[1];
      img.data[i + 2] = p[2];
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = T.RepeatWrapping;
  done.set(key, t);
  return t;
}
