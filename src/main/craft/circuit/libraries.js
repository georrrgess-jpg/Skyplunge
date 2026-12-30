'use strict';
// The Arduino libraries that ./simulate.js can stand in for: what they show or measure, not how. Whatever is missing here is
// said to be missing; a sketch that uses it is not simulated.
//
//   name: { pins: [[which argument, how it is used]], make(rt, args) => object, methods: { name: { gives, pin, does(object, rt, ...args) } }, get: 'the library to install', head }

const say = (f, gives) => ({ gives, does: f });
const near = (x, a, b) => Math.min(b, Math.max(a, x));

// ----- displays -----

function screen(rt, part, rows, cols) { return { part, rows, cols, x: 0, y: 0, lit: Array.from({ length: rows }, () => ' '.repeat(cols)), on: false }; }
function show(o, rt) {
  if (!o.part) return;
  const list = (rt.log.screens[o.part.id] ||= []), text = o.lit.join('\n');
  if (list.length && list[list.length - 1][1] === text) return;
  if (list.length && rt.now / 1e6 - list[list.length - 1][0] < 0.05) list.pop();
  if (list.length < 400) list.push([Math.round(rt.now / 1e3) / 1e3, text]);
}
function put(o, rt, text) { for (const c of String(text).replace(/[\r\n]/g, '').replace(/\xdf/g, '°')) { // 223 is the degree sign of these displays
  if (o.y < o.rows && o.x < o.cols) o.lit[o.y] = o.lit[o.y].slice(0, o.x) + c + o.lit[o.y].slice(o.x + 1); o.x++; rt.pass(o.slow); } show(o, rt); }
const wipe = (o, rt) => { o.lit = o.lit.map(() => ' '.repeat(o.cols)); o.x = o.y = 0; rt.pass(2000); show(o, rt); };
const NOTHING = say(() => {});
const LCD = {
  init: say((o) => { o.on = true; }), begin: say((o, rt, c, r) => { o.on = true; if (c && r && o.free) { o.cols = c; o.rows = r; o.lit = Array.from({ length: r }, () => ' '.repeat(c)); } }), backlight: NOTHING, noBacklight: NOTHING, setBacklight: NOTHING, display: NOTHING, noDisplay: NOTHING, cursor: NOTHING, noCursor: NOTHING, blink: NOTHING, noBlink: NOTHING, createChar: NOTHING,
  clear: say(wipe), home: say((o) => { o.x = o.y = 0; }), setCursor: say((o, rt, x, y) => { o.x = x; o.y = y; rt.pass(o.slow); }),
  print: say((o, rt, text) => put(o, rt, text)), println: say((o, rt, text) => put(o, rt, text)), write: say((o, rt, c) => put(o, rt, typeof c === 'string' ? c : c < 8 ? '•' : String.fromCharCode(c))),
};
/** The display with this address on the wires for I2C, if it has power and hangs on the right pins. */
function onWire(rt, address, types) {
  const [sda, scl] = rt.i2c?.[0] !== undefined ? rt.i2c.map((n) => rt.name(n)) : { uno: ['A4', 'A5'], nano: ['A4', 'A5'], mega: ['20', '21'], esp32: ['21', '22'], pico: ['GP4', 'GP5'] }[rt.b.key];
  rt.use(sda, 'sda'); rt.use(scl, 'scl');
  const same = (a, b) => rt.c.netOf.get(a) && rt.c.netOf.get(a) === rt.c.netOf.get(b);
  const there = rt.c.parts.filter((p) => types.test(p.type) && same(`${p.id}.SDA`, `board.${sda}`) && same(`${p.id}.SCL`, `board.${scl}`));
  (rt.wanted ||= []).push({ address: address === null ? null : `0x${Number(address).toString(16).padStart(2, '0')}`, types, sda, scl });
  return there.find((p) => address === null || Number(p.address) === Number(address)) || null;
}

const OLED = {
  begin: { gives: 'bool', does: (o, rt, how, address) => { o.part = onWire(rt, address ?? 0x3c, /^oled$/); return o.part ? 1 : 0; } },
  clearDisplay: say((o) => { o.lit = o.lit.map(() => ' '.repeat(o.cols)); o.x = o.y = 0; }), display: say((o, rt) => { rt.pass(25000); show(o, rt); }),
  setTextSize: say((o, rt, n) => { o.size = n; }), setTextColor: NOTHING, setTextWrap: NOTHING, setRotation: NOTHING, cp437: NOTHING, dim: NOTHING, invertDisplay: NOTHING,
  setCursor: say((o, rt, x, y) => { o.x = Math.floor(x / 6); o.y = Math.floor(y / 8); }),
  print: say((o, rt, text) => ink(o, text)), println: say((o, rt, text) => { ink(o, text); o.x = 0; o.y += o.size; }), write: say((o, rt, c) => ink(o, typeof c === 'string' ? c : String.fromCharCode(c))),
  ...Object.fromEntries('drawPixel drawLine drawRect fillRect drawCircle fillCircle drawRoundRect fillRoundRect drawTriangle fillTriangle drawFastHLine drawFastVLine fillScreen'.split(' ').map((n) => [n, NOTHING])),
  width: { gives: 'int', does: () => 128 }, height: { gives: 'int', does: (o) => o.rows * 8 },
};
function ink(o, text) { for (const c of String(text)) { if (c === '\n') { o.x = 0; o.y += o.size; continue; } if (c === '\r') continue; if (o.x + o.size > o.cols) { o.x = 0; o.y += o.size; } if (o.y < o.rows) o.lit[o.y] = o.lit[o.y].slice(0, o.x) + c + o.lit[o.y].slice(o.x + 1); o.x += o.size; } }

// ----- what moves -----

const turn = (o, rt, degrees) => {
  o.at = degrees;
  if (o.pin === undefined) return;
  rt.pass(5);
  const p = rt.partAt(o.pin, /^servo$/, 'PWM') || rt.c.parts.find((x) => x.type === 'servo' && rt.follows(`${x.id}.PWM`, o.pin));
  if (p && rt.powered(p)) { const list = (rt.log.servo[p.id] ||= []); if (!list.length || list[list.length - 1][1] !== degrees) if (list.length < 2000) list.push([rt.now / 1e6, degrees]); }
};
const attach = say((o, rt, pin) => { o.pin = pin; const n = rt.use(pin, 'servo'); if (n) rt.set(n, { mode: 'out', drive: rt.b.volts, duty: 0.075, hertz: 0 }); turn(o, rt, o.at ?? 90); });
attach.pin = 'servo';
const SERVO = { attach, write: say((o, rt, v) => turn(o, rt, v > 543 ? Math.round((v - 544) * 180 / 1856) : near(v, 0, 180))), writeMicroseconds: say((o, rt, us) => turn(o, rt, near(Math.round((us - 544) * 180 / 1856), 0, 180))), read: say((o) => Math.round(o.at ?? 90), 'int'), attached: say((o) => (o.pin !== undefined ? 1 : 0), 'bool'), detach: say((o, rt) => { const n = rt.name(o.pin); if (n) rt.set(n, { drive: 0, duty: 0 }); o.pin = undefined; }), setPeriodHertz: NOTHING };

const STEP = {
  setSpeed: say((o, rt, rpm) => { o.rpm = rpm; }),
  step: say((o, rt, n) => { const each = 60e6 / (o.rpm || 10) / o.per, dir = Math.sign(n); for (let i = 0; i < Math.abs(n); i++) { o.at = (o.at + dir + 4) % 4; [[1, 0, 1, 0], [0, 1, 1, 0], [0, 1, 0, 1], [1, 0, 0, 1]][o.at].forEach((v, k) => rt.write(o.pins[k], v)); rt.pass(each); } }),
};

// ----- what measures -----

const dhtOf = (o, rt) => { const p = rt.partAt(o.pin, /^dht/, 'DATA'); return p && rt.powered(p) && p.type === (o.type === 11 ? 'dht11' : 'dht22') ? p : null; };
const DHT = {
  begin: NOTHING,
  readTemperature: say((o, rt, f) => { rt.pass(5000); const p = dhtOf(o, rt); if (!p) return NaN; const t = rt.inputs[p.id]?.degrees ?? 24; return f ? t * 9 / 5 + 32 : t; }, 'float'),
  readHumidity: say((o, rt) => { rt.pass(5000); const p = dhtOf(o, rt); return p ? rt.inputs[p.id]?.damp ?? 50 : NaN; }, 'float'),
  computeHeatIndex: say((o, rt, t, h, f = 1) => { const F = f ? t : t * 9 / 5 + 32; let x = 0.5 * (F + 61 + (F - 68) * 1.2 + h * 0.094); if (x > 79) x = -42.379 + 2.04901523 * F + 10.14333127 * h - 0.22475541 * F * h - 0.00683783 * F * F - 0.05481717 * h * h + 0.00122874 * F * F * h + 0.00085282 * F * h * h - 0.00000199 * F * F * h * h; return f ? x : (x - 32) * 5 / 9; }, 'float'),
};
const pingOf = (o, rt, wait = 3e4) => { rt.write(o.trig, 1); rt.fire(o.trig); rt.pass(12); rt.write(o.trig, 0); return rt.pulse(o.echo, 1, wait); };
const PING = { ping: say((o, rt) => pingOf(o, rt), 'int'), ping_cm: say((o, rt) => { const us = pingOf(o, rt); return us > o.most * 58 ? 0 : Math.round(us / 57); }, 'int'), convert_cm: say((o, rt, us) => Math.round(us / 57), 'int'), ping_median: say((o, rt) => pingOf(o, rt), 'int') };

const colour = (r, g, b) => ((r & 255) << 16 | (g & 255) << 8 | b & 255) >>> 0;
const PIXELS = {
  begin: say((o, rt) => { const n = rt.use(o.pin, 'write'); if (n) rt.set(n, { mode: 'out', drive: 0 }); }), setBrightness: say((o, rt, n) => { o.bright = n; }), numPixels: say((o) => o.n, 'int'), clear: say((o) => o.px.fill(0)),
  Color: { gives: 'u32', does: (o, rt, r, g, b) => colour(r, g, b) }, getPixelColor: { gives: 'u32', does: (o, rt, i) => o.px[i] || 0 },
  ColorHSV: { gives: 'u32', does: (o, rt, h, s = 255, v = 255) => { const x = h / 65536 * 6, i = Math.floor(x), f = x - i, w = [[1, f, 0], [1 - f, 1, 0], [0, 1, f], [0, 1 - f, 1], [f, 0, 1], [1, 0, 1 - f]][i % 6].map((c) => Math.round((c * s / 255 + 1 - s / 255) * v)); return colour(...w); } }, gamma32: { gives: 'u32', does: (o, rt, c) => c },
  setPixelColor: say((o, rt, i, r, g, b) => { if (i >= 0 && i < o.n) o.px[i] = g === undefined ? r >>> 0 : colour(r, g, b); }), fill: say((o, rt, c = 0, from = 0, n = 0) => { for (let i = from; i < (n ? from + n : o.n) && i < o.n; i++) o.px[i] = c >>> 0; }),
  show: say((o, rt) => {
    rt.pass(o.n * 30 + 60);
    const p = rt.partAt(o.pin, /^neopixel$/, 'DIN') || rt.c.parts.find((x) => x.type === 'neopixel' && rt.follows(`${x.id}.DIN`, o.pin));
    if (!p) return;
    const list = (rt.log.pixels[p.id] ||= []), lit = o.px.map((c) => [c >> 16 & 255, c >> 8 & 255, c & 255].map((v) => Math.round(v * o.bright / 255)));
    if (list.length < 1500) list.push([rt.now / 1e6, lit.slice(0, p.count)]);
    const mA = Math.round(lit.flat().reduce((n, v) => n + v / 255 * 20, 0));
    if (rt.inputs[p.id]?.mA !== mA) { rt.inputs = { ...rt.inputs, [p.id]: { ...rt.inputs[p.id], mA } }; rt.changed(); rt.keep(); }
  }),
};

const twoPins = [[0, 'out'], [1, 'read']];
module.exports = {
  Servo: { get: 'Servo', head: 'Servo.h', make: () => ({}), methods: SERVO },
  LiquidCrystal_I2C: { get: 'LiquidCrystal I2C', head: 'LiquidCrystal_I2C.h', make: (rt, [a, c = 16, r = 2]) => { const o = screen(rt, onWire(rt, a, /^lcd(?:2004)?$/), r, c); o.slow = 1300; return o; }, methods: LCD },
  LiquidCrystal: { get: 'LiquidCrystal', head: 'LiquidCrystal.h', pins: [0, 1, 2, 3, 4, 5].map((i) => [i, 'out']), make: (rt, pins) => { const p = rt.c.parts.find((x) => x.type === 'lcdpins'), o = screen(rt, null, 2, 16); Object.assign(o, { slow: 100, free: true }); pins.forEach((n) => rt.use(n, 'out')); const want = pins.length === 6 ? ['RS', 'E', 'D4', 'D5', 'D6', 'D7'] : null; if (p && want && want.every((w, i) => rt.partAt(pins[i], /^lcdpins$/, w) === p)) o.part = p; return o; }, methods: LCD },
  DHT: { get: 'DHT sensor library', head: 'DHT.h', pins: [[0, 'dht']], make: (rt, [pin, type]) => { rt.use(pin, 'dht'); return { pin, type }; }, methods: DHT },
  Adafruit_SSD1306: { get: 'Adafruit SSD1306', head: 'Adafruit_SSD1306.h', make: (rt, [w = 128, h = 64]) => Object.assign(screen(rt, null, Math.floor(h / 8), Math.floor(w / 6)), { size: 1 }), methods: OLED },
  Adafruit_NeoPixel: { get: 'Adafruit NeoPixel', head: 'Adafruit_NeoPixel.h', pins: [[1, 'out']], make: (rt, [n, pin]) => ({ n, pin, px: Array(n).fill(0), bright: 255 }), methods: PIXELS },
  Stepper: { get: 'Stepper', head: 'Stepper.h', pins: [1, 2, 3, 4].map((i) => [i, 'out']), make: (rt, [per, ...pins]) => { pins.forEach((p) => rt.mode(p, 'OUTPUT')); return { per, pins, at: 0 }; }, methods: STEP },
  NewPing: { get: 'NewPing', head: 'NewPing.h', pins: twoPins, make: (rt, [trig, echo, most = 500]) => { rt.mode(trig, 'OUTPUT'); rt.mode(echo, 'INPUT'); return { trig, echo, most }; }, methods: PING },
};
