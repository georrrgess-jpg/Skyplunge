'use strict';
// A circuit as a project for the free simulator wokwi.com, which can be tried in the browser before anything is bought:
// diagram.json with the parts and wires, the sketch, and the names of the libraries.
//
//   wokwi(circuit, { colors }) => { files: { 'diagram.json': text, 'sketch.ino': text, 'libraries.txt': text }, left: [ids of parts Wokwi does not have] }
//
// Sizes and places of the pins in the picture of each part, in pixels: [width, height, 'pin x y, …']. Without an entry a wire goes straight.
const LIBS = require('./libraries');

const PLACES = {
  'wokwi-resistor': [59, 11, '1 0 5.7, 2 58.8 5.7'],
  'wokwi-led': [40, 50, 'A 25 42, C 15 42'],
  'wokwi-rgb-led': [42, 73, 'R 8.5 44, COM 18 54, G 26.4 44, B 35.7 44'],
  'wokwi-potentiometer': [76, 76, 'GND 29 68.5, SIG 39 68.5, VCC 49 68.5'],
  'wokwi-pushbutton': [67, 45, '1.l 0 13, 2.l 0 32, 1.r 67 13, 2.r 67 32'],
  'wokwi-slide-switch': [32, 35, '1 6.5 34, 2 16 34, 3 25.5 34'],
  'wokwi-buzzer': [64, 76, '1 27 84, 2 37 84'],
  'wokwi-servo': [170, 120, 'GND 0 50, V+ 0 59.5, PWM 0 69'],
  'wokwi-hc-sr04': [170, 103, 'VCC 71.3 94.5, TRIG 81.3 94.5, ECHO 91.3 94.5, GND 101.3 94.5'],
  'wokwi-dht22': [57, 117, 'VCC 15 114.9, SDA 24.5 114.9, NC 34.1 114.9, GND 43.8 114.9'],
  'wokwi-ds18b20': [32, 51, 'GND 5.5 49.1, DQ 15.1 49.1, VCC 24.7 49.1'],
  'wokwi-lcd1602': [304, 139, 'VSS 32 131, VDD 41.5 131, V0 51.5 131, RS 60.5 131, RW 70.5 131, E 80 131, D0 89.5 131, D1 99.5 131, D2 109 131, D3 118.5 131, D4 128 131, D5 137.5 131, D6 147 131, D7 156.5 131, A 166.5 131, K 176 131'],
  'wokwi-lcd2004': [368, 182, 'VSS 32 174.4, VDD 41.5 174.4, V0 51.5 174.4, RS 60.5 174.4, RW 70.5 174.4, E 80 174.4, D0 89.5 174.4, D1 99.5 174.4, D2 109 174.4, D3 118.5 174.4, D4 128 174.4, D5 137.5 174.4, D6 147 174.4, D7 156.5 174.4, A 166.5 174.4, K 176 174.4'],
  'board-ssd1306': [105, 85, 'GND 38.2 6.5, VCC 47.6 6.5, SCL 57.1 6.5, SDA 66.9 6.5'],
  'wokwi-mpu6050': [82, 61, 'INT 7.3 5.8, AD0 16.9 5.8, XCL 26.4 5.8, XDA 36 5.8, SDA 45.6 5.8, SCL 55.2 5.8, GND 64.8 5.8, VCC 74.4 5.8'],
  'wokwi-ds1307': [98, 84, 'GND 9.5 15, 5V 9.5 25, SDA 9.5 34.5, SCL 9.5 44, SQW 9.5 54'],
  'wokwi-pir-motion-sensor': [91, 92, 'VCC 36.2 92, OUT 45.9 92, GND 55.6 92'],
  'wokwi-gas-sensor': [137, 63, 'AOUT 137 16.5, DOUT 137 26.4, GND 137 36.5, VCC 137 46.2'],
  'wokwi-analog-joystick': [103, 120, 'VCC 33 115.8, VERT 42.6 115.8, HORZ 52.2 115.8, SEL 61.8 115.8, GND 71.4 115.8'],
  'wokwi-ky-040': [116, 70, 'CLK 116 7.9, DT 116 17.4, SW 116 27, VCC 116 36.3, GND 116 45.5'],
  'wokwi-7segment': [51, 80, 'COM.1 23.7 71.8, COM.2 23.7 3.8, A 33.3 3.8, B 42.9 3.8, C 33.3 71.8, D 14.1 71.8, E 4.5 71.8, F 14.1 3.8, G 4.5 3.8, DP 42.9 71.8'],
  'wokwi-ir-receiver': [61, 89, 'GND 21 87.8, VCC 30.6 87.8, DAT 40.2 87.8'],
  'wokwi-stepper-motor': [132, 243, 'A- 95.1 235.5, A+ 104.7 235.5, B+ 114.3 235.5, B- 123.9 235.5'],
  'wokwi-membrane-keypad': [176, 346, 'R1 100 338, R2 110 338, R3 119.5 338, R4 129 338, C1 138.5 338, C2 148 338, C3 157.8 338, C4 167.5 338'],
  'wokwi-arduino-uno': [274, 202, '0 255.5 9, 1 246 9, 2 236.5 9, 3 227 9, 4 217.5 9, 5 208 9, 6 198.5 9, 7 189 9, 8 173 9, 9 163 9, 10 153.5 9, 11 144 9, 12 134.5 9, 13 125 9, A5.2 87 9, A4.2 97 9, AREF 106 9, GND.1 115.5 9, IOREF 131 191.5, RESET 140.5 191.5, 3.3V 150 191.5, 5V 160 191.5, GND.2 169.5 191.5, GND.3 179 191.5, VIN 188.5 191.5, A0 208 191.5, A1 217.5 191.5, A2 227 191.5, A3 236.5 191.5, A4 246 191.5, A5 255.5 191.5'],
  'wokwi-arduino-nano': [170, 67, '0 144.5 4.8, 1 154.1 4.8, 2 115.7 4.8, 3 106.1 4.8, 4 96.5 4.8, 5 86.9 4.8, 6 77.3 4.8, 7 67.7 4.8, 8 58.1 4.8, 9 48.5 4.8, 10 38.9 4.8, 11 29.3 4.8, 12 19.7 4.8, 13 19.7 62.4, GND.2 125.3 4.8, RESET.2 134.9 4.8, 3.3V 29.3 62.4, AREF 38.9 62.4, A0 48.5 62.4, A1 58.1 62.4, A2 67.7 62.4, A3 77.3 62.4, A4 86.9 62.4, A5 96.5 62.4, A6 106.1 62.4, A7 115.7 62.4, 5V 125.3 62.4, RESET 134.9 62.4, GND.1 144.5 62.4, VIN 154.1 62.4, 12.2 163.7 43.2, 5V.2 154.1 43.2, 13.2 163.7 33.6, 11.2 154.1 33.6, RESET.3 163.7 24, GND.3 154.1 24'],
  'wokwi-arduino-mega': [388, 192, '0 257.5 9, 1 247.5 9, 2 238 9, 3 228.5 9, 4 219 9, 5 209.5 9, 6 200 9, 7 190 9, 8 177 9, 9 167.5 9, 10 157.5 9, 11 148 9, 12 138 9, 13 129 9, 14 270.5 9, 15 280 9, 16 289.5 9, 17 299 9, 18 308.5 9, 19 318.5 9, 20 328 9, 21 337.5 9, 22 361 17.5, 23 371 17.5, 24 361 27.3, 25 371 27.3, 26 361 36.8, 27 371 36.8, 28 361 46.3, 29 371 46.3, 30 361 56, 31 371 56, 32 361 65.5, 33 371 65.5, 34 361 75, 35 371 75, 36 361 84.5, 37 371 84.5, 38 361 94.3, 39 371 94.3, 40 361 103.8, 41 371 103.8, 42 361 113.5, 43 371 113.5, 44 361 123, 45 371 123, 46 361 132.8, 47 371 132.8, 48 361 142.3, 49 371 142.3, 50 361 152, 51 371 152, 52 361 161.5, 53 371 161.5, SCL 90 9, SDA 100 9, AREF 109 9, GND.1 119 9, 5V.1 361 8, 5V.2 371 8, GND.4 361 171.3, GND.5 371 171.3, IOREF 136 184.5, RESET 145.5 184.5, 3.3V 155 184.5, 5V 164.5 184.5, GND.2 174.3 184.5, GND.3 183.8 184.5, VIN 193.5 184.5, A0 208.5 184.5, A1 218 184.5, A2 227.5 184.5, A3 237.3 184.5, A4 246.8 184.5, A5 256.3 184.5, A6 266 184.5, A7 275.5 184.5, A8 290.3 184.5, A9 300 184.5, A10 309.5 184.5, A11 319.3 184.5, A12 328.8 184.5, A13 338.5 184.5, A14 348 184.5, A15 357.8 184.5'],
  'board-esp32-devkit-c-v4': [105, 214, '0 100.8 153.6, 2 100.8 163.2, 4 100.8 144, 5 100.8 115.2, 12 4.6 144, 13 4.6 163.2, 14 4.6 134.4, 15 100.8 172.8, 16 100.8 134.4, 17 100.8 124.8, 18 100.8 105.6, 19 100.8 96, 21 100.8 76.8, 22 100.8 48, 23 100.8 38.4, 25 4.6 105.6, 26 4.6 115.2, 27 4.6 124.8, 32 4.6 86.4, 33 4.6 96, 34 4.6 67.2, 35 4.6 76.8, 3V3 4.6 28.8, EN 4.6 38.4, VP 4.6 48, VN 4.6 57.6, GND.1 4.6 153.6, D2 4.6 172.8, D3 4.6 182.4, CMD 4.6 192, 5V 4.6 201.6, GND.2 100.8 28.8, TX 100.8 57.6, RX 100.8 67.2, GND.3 100.8 86.4, D1 100.8 182.4, D0 100.8 192, CLK 100.8 201.6'],
  'board-pi-pico': [79, 199, 'GP0 6 12.9, GP1 6 22.5, GND.1 6 32.1, GP2 6 41.7, GP3 6 51.3, GP4 6 60.8, GP5 6 70.4, GND.2 6 80, GP6 6 89.6, GP7 6 99.2, GP8 6 108.8, GP9 6 118.4, GND.3 6 128, GP10 6 137.6, GP11 6 147.2, GP12 6 156.8, GP13 6 166.4, GND.4 6 176, GP14 6 185.6, GP15 6 195.2, GP16 72.9 195.2, GP17 72.9 185.6, GND.5 72.9 176, GP18 72.9 166.4, GP19 72.9 156.8, GP20 72.9 147.2, GP21 72.9 137.6, GND.6 72.9 128, GP22 72.9 118.4, RUN 72.9 108.8, GP26 72.9 99.2, GP27 72.9 89.6, GND.7 72.9 80, GP28 72.9 70.4, ADC_VREF 72.9 60.8, 3V3 72.9 51.3, 3V3_EN 72.9 41.7, GND.8 72.9 32.1, VSYS 72.9 22.5, VBUS 72.9 12.9'],
  'wokwi-relay-module': [270, 80, ''], 'wokwi-74hc595': [90, 50, ''], 'wokwi-led-strip': [300, 40, ''],
};
const at = (type, pin) => { const l = PLACES[type]?.[2].split(', ').find((x) => x.slice(0, x.indexOf(' ')) === pin); return l ? l.split(' ').slice(1).map(Number) : null; };

// Our name of a pin -> theirs, where they differ.
const PINS = {
  pot: { 1: 'GND', W: 'SIG', 3: 'VCC' }, button: { 1: '1.l', 2: '2.l' }, buzzer: { '+': '2', '-': '1' }, dht11: { DATA: 'SDA' }, dht22: { DATA: 'SDA' }, ds18b20: { DATA: 'DQ' }, rtc: { VCC: '5V' },
  joystick: { VRX: 'HORZ', VRY: 'VERT', SW: 'SEL' }, '7segment': { COM: 'COM.1', COM2: 'COM.2' }, neopixel: { GND: 'VSS', VCC: 'VDD' }, ir: { OUT: 'DAT' }, soil: { AO: 'AOUT', DO: 'DOUT' },
};
const COLORS = { teal: 'cyan', pink: 'magenta', lime: 'limegreen' };
const NONE = new Set(['stepper']); // theirs is a motor without the driver board

function attrs(p) {
  switch (p.type) {
    case 'resistor': return { value: String(p.value) };
    case 'led': return { color: p.color === 'warm' ? 'white' : p.color };
    case 'rgb': case '7segment': return { common: p.common };
    case 'pot': return { value: '0.5' };
    case 'lcd': case 'lcd2004': return { pins: 'i2c', ...(Number(p.address) !== 0x27 ? { i2cAddress: p.address } : {}) };
    case 'lcdpins': return { pins: 'full' };
    case 'neopixel': return { pixels: String(p.count) };
    case 'sonar': return { distance: '100' };
    default: return {};
  }
}

function wokwi(c, { colors = {} } = {}) {
  const has = c.parts.filter((p) => p.lib.wokwi && !NONE.has(p.type)), left = c.parts.filter((p) => !has.includes(p)).map((p) => p.id), b = c.board;
  if (!b || !has.length) return null;
  const parts = [], spot = new Map(), name = (id, pin) => (id === 'board' ? pin : PINS[c.byId.get(id.toLowerCase()).type]?.[pin] || pin);
  // The parts stand in a line above the board; each wire has its own lane in between.
  let x = 0;
  const tall = Math.max(...has.map((p) => PLACES[p.lib.wokwi]?.[1] || 60)), joints = [];
  for (const n of c.nets) { const list = n.pins.filter((r) => r.startsWith('board.') || has.some((p) => r.startsWith(`${p.id}.`))).filter((r, i, a) => !r.startsWith('board.') || a.findIndex((q) => q.startsWith('board.')) === i); for (let i = 1; i < list.length; i++) joints.push([list[i - 1], list[i], n]); }
  const boardAt = tall + 40 + joints.length * 8 + 30;
  for (const p of has) { const [w, h] = PLACES[p.lib.wokwi] || [80, 60]; spot.set(p.id, [x, tall - h, p.lib.wokwi]); parts.push({ type: p.lib.wokwi, id: p.id, top: Math.round((tall - h) * 10) / 10, left: Math.round(x * 10) / 10, attrs: attrs(p) }); x += w + 40; }
  const [bw] = PLACES[b.wokwi], bx = Math.max(0, (x - 40 - bw) / 2);
  spot.set('board', [bx, boardAt, b.wokwi]);
  parts.unshift({ type: b.wokwi, id: 'board', top: boardAt, left: Math.round(bx * 10) / 10, attrs: c.language === 'python' ? { env: 'micropython-20231227-v1.22.0' } : b.key === 'pico' ? { env: 'arduino-community' } : {} });
  const place = (r) => { const i = r.indexOf('.'), id = r.slice(0, i), pin = name(id, r.slice(i + 1)), [px, py, type] = spot.get(id), q = at(type, pin); return { ref: `${id}:${pin}`, id, q, x: q && px + q[0], y: q && py + q[1], size: PLACES[type] }; };
  const connections = joints.map(([a, z, n], i) => {
    const from = place(a), to = place(z), lane = tall + 30 + i * 8, color = colors[n.name] || 'green', route = [];
    if (from.q && to.q) {
      // Out of the part at its nearest edge, along the lane, and into the other one.
      const out = (e, k) => { const [w, h] = e.size, d = [e.q[0], w - e.q[0], e.q[1], h - e.q[1]], m = d.indexOf(Math.min(...d)); return m === 0 ? -(d[0] + 10 + k % 5 * 3) : m === 1 ? d[1] + 10 + k % 5 * 3 : m === 2 && e.id !== 'board' ? null : m === 3 && e.id === 'board' ? null : 0; };
      const side = (e, k) => { const o = out(e, k); if (o !== null) return { x: o, y: 0 }; const [w, h] = e.size; return { y: e.id === 'board' ? h - e.q[1] + 10 + k * 3 : -(e.q[1] + 10 + k * 3), x: e.q[0] < w / 2 ? -(e.q[0] + 12 + k % 5 * 3) : w - e.q[0] + 12 + k % 5 * 3 }; };
      const s = side(from, i), t = side(to, i), r = (v) => Math.round(v * 10) / 10;
      let cx = from.x, cy = from.y;
      if (s.y) { route.push(`v${r(s.y)}`); cy += s.y; } if (s.x) { route.push(`h${r(s.x)}`); cx += s.x; }
      route.push(`v${r(lane - cy)}`, `h${r(to.x + t.x - cx)}`, `v${r(to.y + t.y - lane)}`); if (t.x) route.push(`h${r(-t.x)}`);
    }
    return [from.ref, to.ref, COLORS[color] || color, route.filter((m) => !/^[hv]-?0$/.test(m))];
  });
  const heads = [...(c.sketch || '').matchAll(/^\s*#\s*include\s*[<"]([\w./]+)[>"]/gm)].map((m) => m[1]), get = Object.values(LIBS).filter((l) => l && l.get && heads.includes(l.head)).map((l) => l.get);
  const files = { 'diagram.json': `${JSON.stringify({ version: 1, author: 'Bob', editor: 'wokwi', parts, connections, dependencies: {} }, null, 2)}\n` };
  files[c.language === 'python' ? 'main.py' : 'sketch.ino'] = `${(c.parts.some((p) => p.type === 'dht11') ? c.sketch.replace(/\bDHT11\b/g, 'DHT22') : c.sketch).trim()}\n`; // Wokwi only has the DHT22
  if (get.length) files['libraries.txt'] = `# Wokwi installs these\n${[...new Set(get)].join('\n')}\n`;
  return { files, left };
}

module.exports = { wokwi, PLACES };
