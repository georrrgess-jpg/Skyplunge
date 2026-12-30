'use strict';
// A second look at a circuit as a strict electronics teacher. What is wrong was worked out while it was made, from the currents,
// the pins and the run of the sketch (../../craft/circuit/check.js); here it is held against the wish itself.
const BOARDS = [[/\besp[- ]?32\b/i, 'esp32', 'an ESP32'], [/\bpico\b/i, 'pico', 'a Raspberry Pi Pico'], [/\bmega\b/i, 'mega', 'an Arduino Mega'], [/\bnano\b/i, 'nano', 'an Arduino Nano'], [/\buno\b/i, 'uno', 'an Arduino Uno']];
const COUNT = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

function measure({ request = '', made, source = '' }) {
  const out = [...(made.found || [])], text = String(request), head = source.split(/^-{3,}\s*sketch/im)[0], board = (/^\s*board\s*:?\s+(\S+)/im.exec(head)?.[1] || 'none').toLowerCase();
  const said = BOARDS.filter(([re]) => re.test(text)); // two boards are named when one is to be replaced by the other
  if (said.length === 1 && !board.replace(/[^a-z\d]/g, '').includes(said[0][1])) out.push({ what: `they asked for ${said[0][2]}, and the circuit has ${board}`, fix: `Write: board ${said[0][1]}`, grave: true });
  const leds = /\b(two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\s+(?:(?:red|green|blue|yellow|white|orange|different|coloured|colored)\s+)?leds\b/i.exec(text), have = (head.match(/^\s*part\s+\S+\s+(?:led|rgb)\b/gim) || []).length;
  if (leds && !/strip|neopixel|ws28|add|more|another/i.test(text)) { const n = COUNT[leds[1].toLowerCase()] || Number(leds[1]); if (n <= 16 && have < n && !/^\s*part\s+\S+\s+(?:neopixel|7segment)/im.test(head)) out.push({ what: `they asked for ${n} LEDs, and there are ${have}`, fix: 'Add the missing ones, each with a resistor of its own', grave: true }); }
  const pin = /\b(?:on|to|use|with) (?:digital )?pin (?:number )?(a?\d{1,2})\b/i.exec(text)?.[1]?.toUpperCase();
  if (pin && board !== 'none' && !new RegExp(`\\bboard\\.(?:D|GP|GPIO|IO)?${pin}\\b`, 'i').test(head)) out.push({ what: `they asked for pin ${pin}, and nothing is connected to it`, fix: `Use board.${pin}, in the nets and in the sketch`, grave: true });
  return out;
}

const rubric = `Judge it as a strict electronics teacher who will hand it to a beginner. The first picture is the breadboard, the second the circuit diagram; both are drawn from the nets by Bob and agree with them, so do not count wires. Bob has checked currents, pins, polarity, shorts and has run the sketch: trust “Measured”.
1. Does it do what they asked, all of it? Go through using it: press, turn, come close, and follow the sketch in the simulated run (“seen”). Are thresholds, times and words on a display sensible?
2. Is it the right way to do it: a driver for a motor, a common ground, a sensor that measures what is wanted, a pull-up inside the chip instead of an extra resistor?
3. Is it as simple as it can be? No part without a reason.
4. The sketch: named pins at the top, short clear comments, no long delay where a button must be noticed at once, no float shown with ten digits, silly sensor values ignored.
5. Could a beginner build it: usual parts, plain names, one or two notes that say what matters?
7 works, 9 is what a good textbook would print.`;

module.exports = { measure, rubric };
