'use strict';
// Where the holes of a breadboard and the pins of an Uno lie, measured in hole distances (2.54 mm). x runs along the
// numbers and y from row a up to row j, as the board lies in Tinkercad: 1 on the left, j at the top.
// The breadboards agree with the part files of Fritzing, the Uno with the footprint of KiCad.

const ROWS = { a: 0, b: 1, c: 2, d: 3, e: 4, f: 7, g: 8, h: 9, i: 10, j: 11 }; // the gap for chips is three wide
const BOARDS = {
  small: { cols: 30, rail: 25, first: 1.5, called: 'Breadboard Small' }, // where its rails begin differs from maker to maker, so it is only a guess
  mini: { cols: 17, rail: 0, called: 'Breadboard Mini' },
  full: { cols: 63, rail: 50, first: 3, called: 'Breadboard' },
};
const RAIL_ROWS = { t: [14, 15], b: [-3, -4] }; // the row nearer to the holes first

const railStep = (n) => n - 1 + Math.floor((n - 1) / 5); // holes in fives, then one left out

/** The pins of an Uno with the USB plug on the left and the digital pins at the top, from the first pin beside the power socket. */
const MM = 1 / 2.54;
const UNO = {};
['nc', 'ioref', 'reset', '3v3', '5v', 'gnd2', 'gnd3', 'vin'].forEach((p, i) => (UNO[p] = [i, 0]));
['a0', 'a1', 'a2', 'a3', 'a4', 'a5'].forEach((p, i) => (UNO[p] = [9 + i, 0]));
for (let p = 0; p <= 7; p++) UNO[p] = [14 - p, 19];
// Between 7 and 8 the distance is 4.06 mm, on every Uno since the first one.
['8', '9', '10', '11', '12', '13', 'gnd1', 'aref', 'sda', 'scl'].forEach((p, i) => (UNO[p] = [(13.72 - 2.54 * i) * MM, 19]));
const ALIAS = { gnd: 'gnd2', '3.3v': '3v3', '3v': '3v3', '33v': '3v3', rst: 'reset', 'gnd.1': 'gnd1', 'gnd.2': 'gnd2', 'gnd.3': 'gnd3', tx: '1', rx: '0', '+5v': '5v' };

const COLUMNS = Object.fromEntries(Object.entries(BOARDS).map(([k, b]) => [k, b.cols]));

/**
 * What a name means: 'a12', '+t3' (also 't+3', '+top3': third hole of the plus rail at the top), 'uno.13', 'uno.D13', 'uno.GND'.
 * @returns { part: 'board', at: [x, y] } | { part: 'board', rail: { side, sign, n } } | { part: 'uno', at } ; null when there is no such hole
 */
function hole(name, board = 'small') {
  const s = String(name).trim().toLowerCase().replace(/−|–/g, '-').replace(/\s+/g, '');
  const kind = BOARDS[board], uno = /^(?:uno|arduino)[.:](.+)$/.exec(s);
  if (uno) {
    const pin = uno[1].replace(/^(?:d|~|pin)+(?=\d)/, '').replace(/~$/, ''), key = ALIAS[pin] || pin;
    return Object.hasOwn(UNO, key) && key !== 'nc' ? { part: 'uno', at: UNO[key], name: `uno.${key}` } : null;
  }
  const cell = /^([a-j])(\d{1,2})$/.exec(s) || /^(\d{1,2})([a-j])$/.exec(s)?.slice().map((v, i, all) => (i === 1 ? all[2] : i === 2 ? all[1] : v));
  if (cell) {
    const col = Number(cell[2]);
    return col >= 1 && col <= kind.cols ? { part: 'board', at: [col - 1, ROWS[cell[1]]], name: `${cell[1]}${col}` } : null;
  }
  const wokwi = /^([tb])([pn])\.?(\d{1,2})$/.exec(s); // tp.3 is what Wokwi calls the third hole of the plus rail at the top
  if (wokwi) return hole(`${wokwi[2] === 'p' ? '+' : '-'}${wokwi[1]}${wokwi[3]}`, board);
  const r = /^([+-])(t|b)(?:op|ottom)?(\d{1,2})$/.exec(s) || /^(t|b)(?:op|ottom)?([+-])(\d{1,2})$/.exec(s);
  if (!r) return null;
  const [sign, side] = /[+-]/.test(r[1]) ? [r[1], r[2]] : [r[2], r[1]], n = Number(r[3]);
  return n >= 1 && n <= kind.rail ? { part: 'board', rail: { side, sign, n }, name: `${sign}${side}${n}` } : null;
}

/** Every hole of a board, without the rails: [name, x, y] */
const holes = (board) => Object.entries(ROWS).flatMap(([row, y]) => Array.from({ length: BOARDS[board].cols }, (_, i) => [`${row}${i + 1}`, i, y]));

module.exports = { ROWS, BOARDS, COLUMNS, RAIL_ROWS, UNO, railStep, hole, holes };
