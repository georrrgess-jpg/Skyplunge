'use strict';
// What is known of boards and parts: their real pins, what each pin can do and bear, and how a part sits on a breadboard, looks
// in a schematic and is called in Wokwi. Everything else in this folder asks here, so a part is added in one place.
//
//   BOARDS[key] = { name, volts, rails: { pin: volts }, gnd: [pins], top: [pins from left to right], bottom: [...], pins: { name: pin }, … }
//       pin: { n, gpio, does: Set of pwm adc adc2 i2c sda scl spi rx tx dac, inputOnly, avoid: why, warn: why }
//   PARTS[key] = { key, name, is: [other words], pins: [{ n, is: [], role }], board: how it sits, … }
//       role: '+' and '-' for its supply, 'in' an input that reads a voltage, 'out' something that drives, 'io', 'leg' for the rest
//       sits: { as: 'two', span } | { as: 'row', pins } | { as: 'dip', pins, rows } | { as: 'button' } | { as: 'beside' }

const span = (a, b) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => a + (b > a ? i : -i));
const words = (s) => s.trim().split(/\s+/);

// ---------- boards ----------

function board(o) {
  const pins = {};
  for (const n of [...o.top, ...o.bottom]) if (n) pins[n] ||= { n, gpio: o.gpio.includes(n), does: new Set() };
  for (const [what, list] of Object.entries(o.does)) for (const n of words(list)) (pins[n] || (() => { throw new Error(`${o.name} has no ${n}`); })()).does.add(what);
  for (const [n, why] of Object.entries(o.avoid || {})) pins[n].avoid = why;
  for (const [n, why] of Object.entries(o.warn || {})) pins[n].warn = why;
  for (const n of o.inputOnly || []) pins[n].inputOnly = true;
  const alias = {};
  for (const [a, n] of Object.entries(o.alias || {})) alias[a.toLowerCase()] = n;
  return { ...o, pins, alias, does: undefined };
}

const UNO_IO = [...span(0, 13).map(String), ...span(0, 5).map((n) => `A${n}`)];
const SERIAL = 'is used by USB for uploading and for Serial';
const D = (list) => Object.fromEntries(list.filter((n) => /^\d+$/.test(n)).map((n) => [`D${n}`, n]));

const BOARDS = {
  uno: board({
    key: 'uno', name: 'Arduino Uno', cpu: 'avr', volts: 5, bears: 5.5, fqbn: 'arduino:avr:uno', wokwi: 'wokwi-arduino-uno', gpio: UNO_IO,
    // Seen from above with the USB socket on the left: the digital side on top, power and analog below.
    top: ['SCL', 'SDA', 'AREF', 'GND.1', '13', '12', '11', '10', '9', '8', '', '7', '6', '5', '4', '3', '2', '1', '0'],
    bottom: ['IOREF', 'RESET', '3.3V', '5V', 'GND.2', 'GND.3', 'VIN', '', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'],
    rails: { '5V': 5, '3.3V': 3.3, VIN: 9 }, railMa: { '5V': 450, '3.3V': 50 }, gnd: ['GND.1', 'GND.2', 'GND.3'],
    does: { pwm: '3 5 6 9 10 11', adc: 'A0 A1 A2 A3 A4 A5', sda: 'A4', scl: 'A5', int: '2 3', rx: '0', tx: '1', mosi: '11', miso: '12', sck: '13', ss: '10' },
    warn: { 0: SERIAL, 1: SERIAL }, joined: [['SDA', 'A4'], ['SCL', 'A5']], alias: { ...D(UNO_IO), '3V3': '3.3V', GND: 'GND.1', RST: 'RESET', D14: 'A0', 14: 'A0', 15: 'A1', 16: 'A2', 17: 'A3', 18: 'A4', 19: 'A5', RX: '0', TX: '1' },
    pinMa: 20, pinMax: 40, allMa: 200, ohm: 25, pull: 35e3, adcMax: 1023, own: 45, led: '13', size: [27, 21], look: '#0c7c86',
  }),
  nano: board({
    key: 'nano', name: 'Arduino Nano', cpu: 'avr', volts: 5, bears: 5.5, fqbn: 'arduino:avr:nano', wokwi: 'wokwi-arduino-nano', gpio: [...UNO_IO, 'A6', 'A7'],
    top: ['12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', 'GND.2', 'RESET.2', '0', '1'],
    bottom: ['13', '3.3V', 'AREF', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V', 'RESET', 'GND.1', 'VIN'],
    rails: { '5V': 5, '3.3V': 3.3, VIN: 9 }, railMa: { '5V': 450, '3.3V': 50 }, gnd: ['GND.1', 'GND.2'],
    does: { pwm: '3 5 6 9 10 11', adc: 'A0 A1 A2 A3 A4 A5 A6 A7', sda: 'A4', scl: 'A5', int: '2 3', rx: '0', tx: '1', mosi: '11', miso: '12', sck: '13', ss: '10' },
    warn: { 0: SERIAL, 1: SERIAL }, inputOnly: ['A6', 'A7'], analogOnly: ['A6', 'A7'], alias: { ...D(UNO_IO), '3V3': '3.3V', GND: 'GND.1', RST: 'RESET', 14: 'A0', 15: 'A1', 16: 'A2', 17: 'A3', 18: 'A4', 19: 'A5', 20: 'A6', 21: 'A7', SDA: 'A4', SCL: 'A5', RX0: '0', TX1: '1', RX: '0', TX: '1' },
    pinMa: 20, pinMax: 40, allMa: 200, ohm: 25, pull: 35e3, adcMax: 1023, own: 25, led: '13', size: [17, 7], look: '#0b6fa4',
  }),
  mega: board({
    key: 'mega', name: 'Arduino Mega 2560', cpu: 'avr', volts: 5, bears: 5.5, fqbn: 'arduino:avr:mega', wokwi: 'wokwi-arduino-mega', gpio: [...span(0, 53).map(String), ...span(0, 15).map((n) => `A${n}`)],
    // The double row at the right end is drawn at the end of the upper side.
    top: ['SCL', 'SDA', 'AREF', 'GND.1', ...span(13, 8).map(String), '', ...span(7, 0).map(String), '', ...span(14, 21).map(String), '', ...span(22, 37).map(String)],
    bottom: ['IOREF', 'RESET', '3.3V', '5V', 'GND.2', 'GND.3', 'VIN', '', ...span(0, 7).map((n) => `A${n}`), '', ...span(8, 15).map((n) => `A${n}`), '', ...span(38, 53).map(String), 'GND.4'],
    rails: { '5V': 5, '3.3V': 3.3, VIN: 9 }, railMa: { '5V': 450, '3.3V': 50 }, gnd: ['GND.1', 'GND.2', 'GND.3', 'GND.4'],
    does: { pwm: [...span(2, 13), 44, 45, 46].join(' '), adc: span(0, 15).map((n) => `A${n}`).join(' '), sda: '20', scl: '21', int: '2 3 18 19 20 21', rx: '0 19 17 15', tx: '1 18 16 14', mosi: '51', miso: '50', sck: '52', ss: '53' },
    warn: { 0: SERIAL, 1: SERIAL }, joined: [['SDA', '20'], ['SCL', '21']], alias: { ...D(span(0, 53).map(String)), '3V3': '3.3V', GND: 'GND.1', RST: 'RESET', RX: '0', TX: '1', ...Object.fromEntries(span(0, 15).map((n) => [String(54 + n), `A${n}`])) },
    pinMa: 20, pinMax: 40, allMa: 200, ohm: 25, pull: 35e3, adcMax: 1023, own: 70, led: '13', size: [54, 21], look: '#0c7c86',
  }),
  esp32: board({
    key: 'esp32', name: 'ESP32 DevKitC', cpu: 'esp32', volts: 3.3, bears: 3.6, fqbn: 'esp32:esp32:esp32', wokwi: 'board-esp32-devkit-c-v4', gpio: words('0 2 4 5 12 13 14 15 16 17 18 19 21 22 23 25 26 27 32 33 34 35 VP VN TX RX'),
    // The 38-pin DevKitC lying on its side, the USB socket on the right.
    top: ['GND.2', '23', '22', 'TX', 'RX', '21', 'GND.3', '19', '18', '5', '17', '16', '4', '0', '2', '15', 'D1', 'D0', 'CLK'],
    bottom: ['3V3', 'EN', 'VP', 'VN', '34', '35', '32', '33', '25', '26', '27', '14', '12', 'GND.1', '13', 'D2', 'D3', 'CMD', '5V'],
    rails: { '5V': 5, '3V3': 3.3 }, railMa: { '5V': 450, '3V3': 400 }, gnd: ['GND.1', 'GND.2', 'GND.3'],
    does: { pwm: '0 2 4 5 12 13 14 15 16 17 18 19 21 22 23 25 26 27 32 33', adc: 'VP VN 32 33 34 35', adc2: '0 2 4 12 13 14 15 25 26 27', dac: '25 26', sda: '21', scl: '22', int: '0 2 4 5 12 13 14 15 16 17 18 19 21 22 23 25 26 27 32 33 34 35 VP VN', rx: 'RX 16', tx: 'TX 17', mosi: '23', miso: '19', sck: '18', ss: '5' },
    inputOnly: ['34', '35', 'VP', 'VN'], anyI2c: true,
    avoid: Object.fromEntries(['D0', 'D1', 'D2', 'D3', 'CLK', 'CMD'].map((n) => [n, 'belongs to the flash memory of the ESP32; the board crashes when it is used'])),
    warn: { 0: 'decides at the start whether the board boots', 2: 'has to be low or open while the board boots', 12: 'has to be low while the board boots, or it does not start', 15: 'is a boot pin and gives a signal at the start', 5: 'is a boot pin and gives a signal at the start', TX: SERIAL, RX: SERIAL },
    alias: { ...D(words('0 2 4 5 12 13 14 15 16 17 18 19 21 22 23 25 26 27 32 33 34 35')), ...Object.fromEntries(words('0 2 4 5 12 13 14 15 16 17 18 19 21 22 23 25 26 27 32 33 34 35').flatMap((n) => [[`GPIO${n}`, n], [`IO${n}`, n], [`G${n}`, n]])), 36: 'VP', 39: 'VN', GPIO36: 'VP', GPIO39: 'VN', 1: 'TX', 3: 'RX', GPIO1: 'TX', GPIO3: 'RX', TX0: 'TX', RX0: 'RX', TX2: '17', RX2: '16', SVP: 'VP', SVN: 'VN', '3.3V': '3V3', VIN: '5V', VUSB: '5V', GND: 'GND.1', SDA: '21', SCL: '22', GPIO6: 'CLK', GPIO7: 'D0', GPIO8: 'D1', GPIO9: 'D2', GPIO10: 'D3', GPIO11: 'CMD', 6: 'CLK', 7: 'D0', 8: 'D1', 9: 'D2', 10: 'D3', 11: 'CMD' },
    pinMa: 20, pinMax: 40, allMa: 400, ohm: 30, pull: 45e3, adcMax: 4095, own: 80, led: '', size: [22, 11], look: '#23272e',
  }),
  pico: board({
    key: 'pico', name: 'Raspberry Pi Pico', cpu: 'rp2040', volts: 3.3, bears: 3.6, fqbn: 'rp2040:rp2040:rpipico', wokwi: 'board-pi-pico', gpio: [...span(0, 22), 26, 27, 28].map((n) => `GP${n}`),
    // Lying on its side with the USB socket on the left.
    top: words('VBUS VSYS GND.8 3V3_EN 3V3 ADC_VREF GP28 GND.7 GP27 GP26 RUN GP22 GND.6 GP21 GP20 GP19 GP18 GND.5 GP17 GP16'),
    bottom: words('GP0 GP1 GND.1 GP2 GP3 GP4 GP5 GND.2 GP6 GP7 GP8 GP9 GND.3 GP10 GP11 GP12 GP13 GND.4 GP14 GP15'),
    rails: { VBUS: 5, VSYS: 5, '3V3': 3.3 }, railMa: { VBUS: 450, VSYS: 450, '3V3': 300 }, gnd: span(1, 8).map((n) => `GND.${n}`),
    does: { pwm: [...span(0, 22), 26, 27, 28].map((n) => `GP${n}`).join(' '), adc: 'GP26 GP27 GP28', sda: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 26].map((n) => `GP${n}`).join(' '), scl: [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 27].map((n) => `GP${n}`).join(' '), int: [...span(0, 22), 26, 27, 28].map((n) => `GP${n}`).join(' '), rx: 'GP1 GP5 GP9 GP13 GP17', tx: 'GP0 GP4 GP8 GP12 GP16' },
    alias: { ...Object.fromEntries([...span(0, 22), 26, 27, 28].flatMap((n) => [[String(n), `GP${n}`], [`GPIO${n}`, `GP${n}`], [`D${n}`, `GP${n}`]])), A0: 'GP26', A1: 'GP27', A2: 'GP28', '3.3V': '3V3', '5V': 'VBUS', VIN: 'VSYS', GND: 'GND.1', SDA: 'GP4', SCL: 'GP5' },
    pinMa: 12, pinMax: 16, allMa: 50, ohm: 40, pull: 55e3, adcMax: 1023, own: 30, led: '25', size: [21, 8.3], look: '#1f8a4c',
  }),
};
const BOARD_WORDS = { arduino: 'uno', 'arduino-uno': 'uno', uno_r3: 'uno', 'arduino-nano': 'nano', 'arduino-mega': 'mega', mega2560: 'mega', 'esp32-devkit': 'esp32', esp32dev: 'esp32', devkit: 'esp32', 'raspberry-pi-pico': 'pico', rp2040: 'pico', 'pi-pico': 'pico', none: 'none' };

// ---------- parts ----------

// Forward voltage at 20 mA (white and blue ones are InGaN, about 3.2 V), and the colour they are drawn in.
const LEDS = { red: [2.0, '#e5342b'], orange: [2.05, '#f5822a'], yellow: [2.1, '#f2c21a'], green: [2.2, '#2fae4a'], 'pure-green': [3.1, '#17b75a'], blue: [3.2, '#2f6fe0'], white: [3.2, '#e9eef5'], warm: [3.1, '#f8e3b0'], pink: [3.2, '#ee6fa8'], purple: [3.2, '#8d4fd0'], ultraviolet: [3.4, '#7a3fd0'], infrared: [1.3, '#6b5a5a'] };

const P = (n, role = 'leg', ...is) => ({ n, role, is });
const two = (more) => ({ sits: { as: 'two', span: 4 }, ...more });
const beside = (w, h, more) => ({ sits: { as: 'beside', w, h }, ...more });
const VCC = (...is) => P('VCC', '+', 'V+', '+', 'VDD', '5V', 'VIN', 'POWER', ...is), GND = (...is) => P('GND', '-', 'G', '-', 'VSS', 'GROUND', ...is);

const PARTS = Object.fromEntries(Object.entries({
  resistor: two({ name: 'Resistor', is: ['r', 'res'], letter: 'R', unit: 'ohm', needs: 'a value, such as 220, 4.7k or 1M', pins: [P('1', 'leg', 'a', 'left'), P('2', 'leg', 'b', 'right')], wokwi: 'wokwi-resistor' }),
  led: { name: 'LED', is: ['light'], letter: 'D', sits: { as: 'led' }, choice: { color: Object.keys(LEDS), first: 'red' }, pins: [P('A', 'leg', 'anode', '+', 'long', '2'), P('C', 'leg', 'cathode', 'K', '-', 'short', '1')], wokwi: 'wokwi-led' },
  rgb: { name: 'RGB LED', is: ['rgb-led', 'rgbled', 'led-rgb'], letter: 'D', sits: { as: 'row' }, choice: { common: ['cathode', 'anode'], first: 'cathode' }, pins: [P('R', 'leg', 'red'), P('COM', 'leg', 'common', 'C', 'K', 'GND', 'CATHODE', 'ANODE', 'A'), P('G', 'leg', 'green'), P('B', 'leg', 'blue')], wokwi: 'wokwi-rgb-led' },
  pot: { name: 'Potentiometer', is: ['potentiometer', 'trimmer', 'trimpot'], letter: 'RV', unit: 'ohm', value: 10e3, sits: { as: 'row' }, pins: [P('1', 'leg', 'GND', 'left', 'A', '-'), P('W', 'leg', 'SIG', 'wiper', 'OUT', '2', 'middle', 'S'), P('3', 'leg', 'VCC', 'right', 'B', '+')], wokwi: 'wokwi-potentiometer' },
  button: { name: 'Push button', is: ['pushbutton', 'push-button', 'switch-button', 'tactile', 'tact'], letter: 'SW', sits: { as: 'button' }, pins: [P('1', 'leg', '1.l', '1.r', '1a', '1b', 'A'), P('2', 'leg', '2.l', '2.r', '2a', '2b', 'B')], wokwi: 'wokwi-pushbutton' },
  switch: { name: 'Slide switch', is: ['slide-switch', 'slideswitch', 'toggle', 'spdt'], letter: 'SW', sits: { as: 'row' }, pins: [P('1', 'leg', 'L', 'left'), P('2', 'leg', 'COM', 'C', 'middle'), P('3', 'leg', 'R', 'right')], wokwi: 'wokwi-slide-switch' },
  capacitor: two({ name: 'Capacitor', is: ['cap', 'ceramic', 'c'], letter: 'C', unit: 'farad', needs: 'a value, such as 100nF or 100uF', pins: [P('+', 'leg', '1', 'P', 'plus', 'A'), P('-', 'leg', '2', 'N', 'minus', 'B', 'K')] }),
  diode: two({ name: 'Diode', is: ['1n4007', '1n4001', '1n4148', '1n5819', 'schottky', 'rectifier', 'flyback'], letter: 'D', named: '1N4007', pins: [P('A', 'leg', 'anode', '+', '1'), P('K', 'leg', 'cathode', 'C', '-', '2', 'stripe')] }),
  npn: { name: 'NPN transistor', is: ['transistor', '2n2222', 'pn2222', 'bc547', 'bc337', '2n3904', 'tip120', 'tip31', 'bjt'], letter: 'Q', named: '2N2222', sits: { as: 'row' }, pins: [P('E', 'leg', 'emitter'), P('B', 'leg', 'base'), P('C', 'leg', 'collector')] },
  mosfet: { name: 'N-channel MOSFET', is: ['nmos', 'n-mosfet', 'irlz44n', 'irl540n', 'irlb8721', 'irf520', 'irf540n', 'irf3205', '2n7000', 'fqp30n06l'], letter: 'Q', named: 'IRLZ44N', sits: { as: 'row' }, pins: [P('G', 'leg', 'gate'), P('D', 'leg', 'drain'), P('S', 'leg', 'source')] },
  ldr: two({ name: 'Light sensor (LDR)', is: ['photoresistor', 'light-sensor', 'lightsensor', 'photocell'], letter: 'R', pins: [P('1', 'leg', 'a'), P('2', 'leg', 'b')] }),
  thermistor: two({ name: 'Thermistor 10 k (NTC)', is: ['ntc'], letter: 'TH', pins: [P('1', 'leg', 'a'), P('2', 'leg', 'b')] }),
  tmp36: { name: 'Temperature sensor TMP36', is: ['lm35', 'tmp35'], letter: 'U', named: 'TMP36', sits: { as: 'row' }, mA: 1, pins: [VCC('1'), P('OUT', 'out', 'VOUT', 'SIG', 'S', '2'), GND('3')] },
  buzzer: { name: 'Buzzer', is: ['piezo', 'speaker', 'passive-buzzer', 'active-buzzer'], letter: 'LS', choice: { kind: ['passive', 'active'], first: 'passive' }, sits: { as: 'two', span: 3, flat: true }, pins: [P('+', 'leg', '2', 'P', 'S', 'SIG', 'VCC', 'A', 'positive'), P('-', 'leg', '1', 'N', 'GND', 'K', 'negative')], wokwi: 'wokwi-buzzer' },
  servo: beside(10, 7, { name: 'Servo SG90', is: ['sg90', 'mg90s', 'micro-servo', 'mg996r', 'servomotor'], letter: 'M', named: 'SG90', mA: 160, peak: 650, volts: [4.8, 6], pins: [GND('BROWN', 'BLACK'), P('V+', '+', 'VCC', '+', 'RED', '5V', 'VDD', 'POWER'), P('PWM', 'in', 'SIG', 'S', 'SIGNAL', 'ORANGE', 'YELLOW', 'DATA', 'CONTROL')], wokwi: 'wokwi-servo' }),
  motor: beside(7, 5, { name: 'DC motor', is: ['dc-motor', 'dcmotor', 'fan'], letter: 'M', ohm: 30, mA: 200, peak: 800, coil: true, pins: [P('1', 'leg', '+', 'A', 'M1'), P('2', 'leg', '-', 'B', 'M2')] }),
  pump: beside(7, 5, { name: 'Small water pump', is: ['water-pump', 'waterpump', 'solenoid', 'valve'], letter: 'M', ohm: 25, mA: 220, peak: 800, coil: true, pins: [P('1', 'leg', '+', 'A'), P('2', 'leg', '-', 'B')] }),
  l293d: { name: 'Motor driver L293D', is: ['l293', 'sn754410'], letter: 'U', named: 'L293D', sits: { as: 'dip' }, mA: 24, pins: [P('EN1', 'in', 'ENABLE1', '1,2EN', '1'), P('IN1', 'in', '1A', '2'), P('OUT1', 'out', '1Y', '3'), P('GND1', '-', 'GND', '-', 'GROUND', '4'), P('GND2', '-', '5'), P('OUT2', 'out', '2Y', '6'), P('IN2', 'in', '2A', '7'), P('VS', '+', 'VCC2', 'VMOTOR', 'VM', '8'), P('EN2', 'in', 'ENABLE2', '3,4EN', '9'), P('IN3', 'in', '3A', '10'), P('OUT3', 'out', '3Y', '11'), P('GND3', '-', '12'), P('GND4', '-', '13'), P('OUT4', 'out', '4Y', '14'), P('IN4', 'in', '4A', '15'), P('VCC', '+', 'VCC1', 'VSS', '5V', '16')] },
  l298n: beside(17, 13, { name: 'Motor driver module L298N', is: ['l298', 'motor-driver', 'h-bridge'], letter: 'U', named: 'L298N', mA: 36, pins: [P('OUT1', 'out'), P('OUT2', 'out'), P('12V', '+', 'VS', 'VM', 'VMOTOR', 'VIN', '+12V'), GND(), P('5V', 'io', '+5V', 'VSS', 'VCC'), P('ENA', 'in', 'EN1', 'ENABLEA'), P('IN1', 'in'), P('IN2', 'in'), P('IN3', 'in'), P('IN4', 'in'), P('ENB', 'in', 'EN2', 'ENABLEB'), P('OUT3', 'out'), P('OUT4', 'out')], open: ['ENA', 'ENB'] }),
  relay: beside(11, 8, { name: 'Relay module 5 V', is: ['relay-module', 'relaymodule'], letter: 'K', mA: 75, peak: 90, pins: [VCC(), GND(), P('IN', 'in', 'S', 'SIG', 'IN1'), P('NO', 'leg'), P('COM', 'leg', 'C'), P('NC', 'leg')], wokwi: 'wokwi-relay-module' }),
  relaycoil: beside(8, 6, { name: 'Bare relay 5 V', is: ['bare-relay', 'relay-coil', 'songle'], letter: 'K', ohm: 70, mA: 72, coil: true, pins: [P('COIL1', 'leg', 'A1', '+', '1'), P('COIL2', 'leg', 'A2', '-', '2'), P('NO', 'leg'), P('COM', 'leg'), P('NC', 'leg')], coils: ['COIL1', 'COIL2'], open: ['NO', 'NC'] }),
  sonar: beside(18, 9, { name: 'Distance sensor HC-SR04', is: ['hc-sr04', 'hcsr04', 'ultrasonic', 'distance-sensor', 'ultrasonic-sensor'], letter: 'U', named: 'HC-SR04', mA: 15, gives: 5, volts: [4.5, 5.5], pins: [VCC(), P('TRIG', 'in', 'TRIGGER', 'T'), P('ECHO', 'out', 'E'), GND()], wokwi: 'wokwi-hc-sr04' }),
  dht11: beside(7, 9, { name: 'Temperature and humidity sensor DHT11', is: ['dht'], letter: 'U', named: 'DHT11', mA: 2.5, pullup: true, pins: [VCC(), P('DATA', 'io', 'SDA', 'OUT', 'SIG', 'S', 'DAT'), GND()], wokwi: 'wokwi-dht22' }),
  dht22: beside(7, 9, { name: 'Temperature and humidity sensor DHT22', is: ['am2302'], letter: 'U', named: 'DHT22', mA: 2.5, pullup: true, pins: [VCC(), P('DATA', 'io', 'SDA', 'OUT', 'SIG', 'S', 'DAT'), GND()], wokwi: 'wokwi-dht22' }),
  ds18b20: { name: 'Temperature sensor DS18B20', is: ['dallas'], letter: 'U', named: 'DS18B20', sits: { as: 'row' }, mA: 1.5, wantsPull: 'DATA', pins: [GND('1'), P('DATA', 'io', 'DQ', 'SIG', 'OUT', '2'), VCC('3')], wokwi: 'wokwi-ds18b20' },
  lcd: beside(24, 9, { name: 'LCD 16x2 with I2C', is: ['lcd1602', 'lcd-i2c', 'lcd1602-i2c', 'i2c-lcd', 'lcd1602i2c', 'lcd16x2'], letter: 'DS', named: 'LCD1602 I2C', mA: 25, i2c: '0x27', holds5: true, volts: [4.7, 5.3], pins: [GND(), VCC(), P('SDA', 'io'), P('SCL', 'in')], wokwi: 'wokwi-lcd1602' }),
  lcd2004: beside(26, 11, { name: 'LCD 20x4 with I2C', is: ['lcd20x4'], letter: 'DS', named: 'LCD2004 I2C', mA: 35, i2c: '0x27', holds5: true, volts: [4.7, 5.3], pins: [GND(), VCC(), P('SDA', 'io'), P('SCL', 'in')], wokwi: 'wokwi-lcd2004' }),
  lcdpins: beside(24, 9, { name: 'LCD 16x2 without I2C (HD44780)', is: ['lcd-parallel', 'hd44780'], letter: 'DS', named: 'LCD1602', mA: 2, volts: [4.7, 5.3], pins: [P('VSS', '-', 'GND'), P('VDD', '+', 'VCC', '5V'), P('V0', 'leg', 'VO', 'VEE', 'CONTRAST'), P('RS', 'in'), P('RW', 'in'), P('E', 'in', 'EN'), ...span(0, 7).map((n) => P(`D${n}`, 'in')), P('A', 'leg', 'LED+', 'BLA'), P('K', 'leg', 'LED-', 'BLK')], open: ['D0', 'D1', 'D2', 'D3'], wokwi: 'wokwi-lcd1602' }),
  oled: beside(11, 10, { name: 'OLED display SSD1306, 128x64', is: ['ssd1306', 'oled-display', 'display'], letter: 'DS', named: 'SSD1306', mA: 20, i2c: '0x3C', pins: [GND(), VCC('3V3'), P('SCL', 'in', 'SCK', 'CLK'), P('SDA', 'io', 'DATA')], wokwi: 'board-ssd1306' }),
  mpu6050: beside(9, 7, { name: 'Motion sensor MPU-6050', is: ['mpu', 'gyro', 'accelerometer', 'gy-521'], letter: 'U', named: 'MPU-6050', mA: 4, i2c: '0x68', pins: [VCC(), GND(), P('SCL', 'in'), P('SDA', 'io'), P('XDA', 'leg'), P('XCL', 'leg'), P('AD0', 'in'), P('INT', 'out')], open: ['XDA', 'XCL', 'AD0', 'INT'], wokwi: 'wokwi-mpu6050' }),
  rtc: beside(10, 8, { name: 'Clock module DS1307', is: ['ds1307', 'ds3231', 'clock'], letter: 'U', named: 'DS1307', mA: 2, i2c: '0x68', pins: [GND(), VCC('5V'), P('SDA', 'io'), P('SCL', 'in'), P('SQW', 'out')], open: ['SQW'], wokwi: 'wokwi-ds1307' }),
  pir: beside(9, 9, { name: 'Motion detector PIR HC-SR501', is: ['hc-sr501', 'motion', 'motion-sensor', 'pir-sensor'], letter: 'U', named: 'HC-SR501', mA: 1, gives: 3.3, volts: [4.5, 20], pins: [VCC(), P('OUT', 'out', 'SIG', 'S', 'DATA'), GND()], wokwi: 'wokwi-pir-motion-sensor' }),
  soil: beside(8, 9, { name: 'Soil moisture sensor', is: ['soil-moisture', 'moisture', 'analog-sensor', 'gas', 'mq2', 'sound-sensor', 'water-level', 'flame'], letter: 'U', mA: 10, pins: [VCC(), GND(), P('AO', 'out', 'AOUT', 'SIG', 'S', 'A0', 'OUT'), P('DO', 'out', 'DOUT', 'D0')], open: ['AO', 'DO'], wokwi: 'wokwi-gas-sensor' }),
  joystick: beside(10, 12, { name: 'Joystick module', is: ['analog-joystick', 'ky-023'], letter: 'U', mA: 1, pins: [GND(), VCC(), P('VRX', 'out', 'HORZ', 'X'), P('VRY', 'out', 'VERT', 'Y'), P('SW', 'out', 'SEL', 'BUTTON')], open: ['SW'], wokwi: 'wokwi-analog-joystick' }),
  encoder: beside(9, 8, { name: 'Rotary encoder KY-040', is: ['rotary', 'ky-040', 'rotary-encoder'], letter: 'SW', named: 'KY-040', mA: 1, pins: [P('CLK', 'out', 'A'), P('DT', 'out', 'B'), P('SW', 'out'), VCC(), GND()], open: ['SW'], wokwi: 'wokwi-ky-040' }),
  '7segment': { name: '7-segment display', is: ['sevenseg', 'seven-segment', '7seg', '7-segment', 'sevensegment'], letter: 'DS', sits: { as: 'dip', high: 6 }, choice: { common: ['cathode', 'anode'], first: 'cathode' }, pins: [P('E', 'leg', '1'), P('D', 'leg', '2'), P('COM', 'leg', 'COM.1', 'COM1', 'GND', 'COMMON', '3'), P('C', 'leg', '4'), P('DP', 'leg', 'P', 'H', '5'), P('B', 'leg', '6'), P('A', 'leg', '7'), P('COM2', 'leg', 'COM.2', '8'), P('F', 'leg', '9'), P('G', 'leg', '10')], same: [['COM', 'COM2']], open: ['DP', 'COM', 'COM2'], wokwi: 'wokwi-7segment' },
  '74hc595': { name: 'Shift register 74HC595', is: ['hc595', '595', 'shift-register', 'shiftregister', 'sn74hc595'], letter: 'U', named: '74HC595', sits: { as: 'dip' }, mA: 1, pins: [P('Q1', 'out', 'QB', '1'), P('Q2', 'out', 'QC', '2'), P('Q3', 'out', 'QD', '3'), P('Q4', 'out', 'QE', '4'), P('Q5', 'out', 'QF', '5'), P('Q6', 'out', 'QG', '6'), P('Q7', 'out', 'QH', '7'), GND('8'), P('Q7S', 'out', 'QH\'', 'Q7\'', 'SQH', '9'), P('MR', 'in', 'SRCLR', 'CLR', 'RESET', '10'), P('SHCP', 'in', 'SRCLK', 'CLOCK', 'CLK', 'SH_CP', '11'), P('STCP', 'in', 'RCLK', 'LATCH', 'ST_CP', '12'), P('OE', 'in', 'ENABLE', '13'), P('DS', 'in', 'SER', 'DATA', '14'), P('Q0', 'out', 'QA', '15'), VCC('16')], open: ['Q0', 'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q7S'], wokwi: 'wokwi-74hc595' },
  neopixel: beside(16, 4, { name: 'NeoPixel strip WS2812B', is: ['neopixels', 'ws2812', 'ws2812b', 'led-strip', 'pixel', 'led-ring', 'neopixel-ring'], letter: 'D', named: 'WS2812B', count: 8, volts: [4.5, 5.5], pins: [GND(), P('DIN', 'in', 'DATA', 'IN', 'DI', 'SIG'), VCC('5V')], wokwi: 'wokwi-led-strip' }),
  ir: { name: 'Infrared receiver', is: ['ir-receiver', 'irreceiver', 'tsop', 'vs1838b', 'tsop38238', 'tsop4838'], letter: 'U', named: 'VS1838B', sits: { as: 'row' }, mA: 1.5, pins: [P('OUT', 'out', 'DAT', 'SIG', 'S', 'DATA', '1'), GND('2'), VCC('3')], wokwi: 'wokwi-ir-receiver' },
  stepper: beside(14, 10, { name: 'Stepper motor 28BYJ-48 with driver ULN2003', is: ['28byj-48', '28byj', 'uln2003', 'stepper-motor'], letter: 'M', named: '28BYJ-48 + ULN2003', mA: 240, peak: 320, volts: [4.8, 6], pins: [P('IN1', 'in'), P('IN2', 'in'), P('IN3', 'in'), P('IN4', 'in'), GND(), VCC('5V')], wokwi: 'wokwi-stepper-motor' }),
  keypad: beside(12, 13, { name: 'Keypad 4x4', is: ['keypad4x4', 'membrane-keypad', 'matrix-keypad', 'membrane'], letter: 'SW', pins: [...span(1, 4).map((n) => P(`R${n}`, 'leg', `ROW${n}`)), ...span(1, 4).map((n) => P(`C${n}`, 'leg', `COL${n}`))], open: ['C4'], wokwi: 'wokwi-membrane-keypad' }),
  battery: beside(9, 6, { name: 'Battery', is: ['9v', 'battery-9v', 'aa', 'aa-pack', 'battery-pack', 'lipo', 'batteries', 'cell', 'power-supply', 'supply', 'adapter'], letter: 'BT', unit: 'volt', value: 9, source: true, pins: [P('+', 'leg', 'VCC', 'V+', 'POS', 'P', 'PLUS'), P('-', 'leg', 'GND', 'V-', 'NEG', 'N', 'MINUS')] }),
}).map(([key, p]) => [key, { key, mA: 0, open: [], ...p }]));

// Words that a part's own type says about it: "part q1 bc547" is an NPN transistor called BC547.
const NAMED = { npn: words('2N2222 PN2222 BC547 BC337 2N3904 TIP120 TIP31'), mosfet: words('IRLZ44N IRL540N IRLB8721 IRF520 IRF540N IRF3205 2N7000 FQP30N06L'), diode: words('1N4007 1N4001 1N4148 1N5819'), tmp36: words('TMP36 LM35'), rtc: words('DS1307 DS3231'), servo: words('SG90 MG90S MG996R'), ir: words('VS1838B TSOP38238 TSOP4838') };
// The order of the legs from left to right, seen from the side with the writing. It is not the same for all of them.
const LEGS = { BC547: 'C B E', BC337: 'C B E', TIP120: 'B C E', TIP31: 'B C E', '2N7000': 'S G D' };
// What a transistor may switch, in mA, with its gain, and the gate voltage a MOSFET needs to be fully on.
const NPN = { '2N2222': [600, 100], PN2222: [600, 100], BC547: [100, 200], BC337: [800, 160], '2N3904': [200, 100], TIP120: [5000, 1000], TIP31: [3000, 25] };
const FET = { IRLZ44N: [2, 4.5, 47e3], IRL540N: [2, 4.5, 28e3], IRLB8721: [2.3, 4.5, 62e3], IRF520: [4, 10, 9e3], IRF540N: [4, 10, 33e3], IRF3205: [4, 10, 110e3], '2N7000': [2, 4.5, 200], FQP30N06L: [2, 4.5, 32e3] };

const key = (s) => String(s).toLowerCase().replace(/[\s_]+/g, '-');
const PART_WORDS = new Map();
for (const p of Object.values(PARTS)) for (const w of [p.key, ...p.is || []]) PART_WORDS.set(key(w), p);

const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82], E24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];
/** The next value that can be bought, at least as large as asked for. */
function buy(ohms, row = E12) {
  if (!(ohms > 0)) return 10;
  const p = 10 ** Math.floor(Math.log10(ohms) - 1 + 1e-9);
  return Math.round((row.find((v) => v * p >= ohms * 0.999) || row[0] * 10) * p * 100) / 100;
}
const inRow = (v, row = E24) => { const p = 10 ** (Math.floor(Math.log10(v)) - 1); return row.some((x) => Math.abs(x * p - v) < v * 0.006); };

const trim = (n) => String(Number(n.toPrecision(3)));
const ohms = (v) => (v >= 1e6 ? `${trim(v / 1e6)} MΩ` : v >= 1e3 ? `${trim(v / 1e3)} kΩ` : `${trim(v)} Ω`);
const farads = (v) => (v >= 1e-6 ? `${trim(v * 1e6)} µF` : v >= 1e-9 ? `${trim(v * 1e9)} nF` : `${trim(v * 1e12)} pF`);
const milli = (a) => (Math.abs(a) >= 1 ? `${trim(a)} A` : Math.abs(a) >= 0.0095 ? `${(a * 1e3).toFixed(0)} mA` : `${(a * 1e3).toFixed(1)} mA`);

const STRIPES = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];
/** The four rings by which a resistor of 5 % is told apart. */
function rings(v) {
  let e = Math.floor(Math.log10(v)) - 1, two2 = Math.round(v / 10 ** e);
  if (two2 >= 100) { two2 /= 10; e++; }
  return [STRIPES[Math.floor(two2 / 10)], STRIPES[Math.round(two2) % 10], e === -1 ? 'gold' : e === -2 ? 'silver' : STRIPES[e], 'gold'];
}

module.exports = { BOARDS, BOARD_WORDS, PARTS, PART_WORDS, NAMED, LEGS, NPN, FET, LEDS, key, E12, E24, buy, inRow, ohms, farads, milli, rings };
