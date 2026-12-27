'use strict';
// A few common Paint requests name the entire picture in one shape. Use
// the same scene and brushes as other drawings, with room around the edges.
const { read, apart } = require('./colour');
const { compose } = require('./compose');

const BACK = / (?:on|with|against) (?:an? )?(?:(?:plain|solid) )?((?:(?:light|dark) )?[a-z]+) background$/i;
const SIMPLE = /^(?:draw|sketch|paint|doodle) (?:me )?(?:(?:a |an )?(?:picture|drawing) of )?(?:an? |the )?(?:simple |plain |solid |filled |straight |cute )*((?:(?:light|dark) )?[a-z]+ )??(circle|square|rectangle|triangle|oval|ellipse|ring|line|smiley(?: face)?|smily face|happy face|smiling face|stick ?(?:man|figure)|(?:(?:happy|smiling) )?sun)$/i;
function simpleSubject(text) {
  const background = BACK.exec(text)?.[1];
  if (background && !read(background) && !/^transparent$/i.test(background)) return null;
  const [, tint, kind] = SIMPLE.exec(text.replace(BACK, '')) || [];
  if (!kind || (tint && !read(tint))) return null;
  return { kind: kind.toLowerCase(), tint: read(tint) };
}

function simpleScene({ kind, tint }, ratio, back) {
  const colour = (normal) => tint || (back && apart(normal, back) < 0.15 ? '#fcf9eb' : normal);
  const ink = colour('#2c3552'), fill = colour('#3f7fdc');
  const k = Math.min(1, ratio), at = (u) => +(50 + (u * k) / ratio).toFixed(2), down = (v) => +(50 + v * k).toFixed(2);
  const line = (width, coords, colour = ink) => `line ${width * k} ${coords.map((v, i) => (i % 2 ? down(v) : at(v))).join(' ')} ${colour}`;
  if (kind === 'circle') return [`circle 50 50 ${32 * k} ${fill} flat noline`];
  if (kind === 'ring') return [`ring 50 50 ${30 * k} ${4 * k} ${fill}`];
  if (kind === 'oval' || kind === 'ellipse') return [`oval 50 50 ${37 * k} ${24 * k} ${fill} flat noline`];
  if (kind === 'line') return [line(2, [-38, 0, 38, 0])];
  if (kind === 'square' || kind === 'rectangle') {
    const w = kind === 'square' ? 30 : 40, h = kind === 'square' ? 30 : 23;
    return [`box ${at(-w)} ${down(-h)} ${2 * w * k / ratio} ${2 * h * k} ${fill} flat noline`];
  }
  if (kind === 'triangle') return [`poly 50 ${down(-33)} ${at(36)} ${down(29)} ${at(-36)} ${down(29)} ${fill} flat noline`];
  if (kind.startsWith('stick')) return [
    `ring 50 ${down(-25)} ${11 * k} ${3 * k} ${ink}`,
    line(3, [0, -13, 0, 11]), line(3, [-18, 4, 0, -6, 15, -12, 21, -21]),
    line(3, [-15, 36, 0, 11, 15, 36]) + ' straight',
    `circle ${at(-4)} ${down(-27)} ${1.2 * k} ${ink} flat noline`, `circle ${at(4)} ${down(-27)} ${1.2 * k} ${ink} flat noline`,
    line(1.3, [-4, -23, 0, -21, 4, -23]),
  ];
  const sun = kind.endsWith('sun'), face = [], yellow = tint || '#ffd348', r = sun ? 26 : 36;
  if (sun) for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, x = Math.cos(a), y = Math.sin(a);
    face.push(line(3.6, [32 * x, 32 * y, 40 * x, 40 * y], tint || '#ffac2b'));
  }
  face.push(`circle 50 50 ${r * k} ${yellow} noline`);
  if (kind === 'sun') return face;
  const scale = r / 36, dot = (x, y, w, h, c) => `oval ${at(x * scale)} ${down(y * scale)} ${w * k * scale} ${h * k * scale} ${c} flat noline`;
  for (const side of [-1, 1]) {
    face.push(dot(19 * side, 5, 5.5, 3.4, '#ff9874'), dot(12 * side, -7, 3.6, 5.8, '#292238'), dot(12 * side - 0.7, -9, 1.1, 1.4, '#ffffff'));
  }
  face.push(line(3.2 * scale, [-15, 9, -9, 15, 0, 17, 9, 15, 15, 9].map((v) => v * scale), '#39233a'));
  return face;
}

function paintIdea(c, ratio, alone = false) {
  const simple = simpleSubject(c.wish), subject = c.use === 'card' ? c.wish : c.subject || c.wish;
  const name = BACK.exec(simple ? c.wish : subject)?.[1]?.toLowerCase();
  const back = name === 'white' ? '#ffffff' : name === 'black' ? '#000000' : read(name);
  if (simple) return {
    sure: true, script: ['clear', ...simpleScene(simple, ratio, back)].join(' | '),
    back: back || (c.background === 'transparent' ? null : simple.tint === read('white') ? '#36496a' : '#ffffff'),
  };
  const known = compose(back ? subject.replace(BACK, '') : subject, { ratio, say: c.say, seed: c.wish, alone: alone || !!back || c.background === 'transparent' });
  return back && known ? { ...known, back } : known;
}

module.exports = { simpleSubject, paintIdea };
