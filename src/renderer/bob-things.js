// The things Bob has with him while he works: a pencil, a magnifying glass, a folder. See bob-kit.js for what they are made of.
// Each takes a kit and draws itself as it is at that moment. Nothing in here remembers anything, so every moment can be drawn
// by itself: that is what the still pictures for reduced motion and the sheets of the tests are.
import { TAU, WHITE, mix, css, clamp, glide, round, hump } from './bob-kit.js';

const PI = Math.PI;

// ---------------------------------------------------------------- work ---
const FIGURES = ['7', '3', '9', '4', '8', '2', '5'], SIGNS = ['+', '×', '−', '÷', '='];
export const orbitAt = (t, i = 0) => t * 1.5 + 0.9 + (i / 5) * TAU;
/** Figures and signs go round him like moons. One that passes behind him comes back as another. */
export function sums(K, behind) {
  const solved = K.value.answer ? glide(K.s, 0.55, 0.85) : 0;
  if (solved < 1) {
    K.fade(1 - solved, () => {
      for (let i = 0; i < 5; i++) {
        const p = orbitAt(K.t * (K.value.answer ? 2.4 : 1), i), deep = Math.sin(p);
        if (deep < 0 !== behind) continue;
        const turns = Math.floor((p + PI / 2) / TAU), pull = 1 - solved * 0.6;
        K.sign(i % 2 ? SIGNS[(turns * 2 + i) % 5] : FIGURES[(turns * 3 + i / 2) % 7], Math.cos(p) * 1.12 * pull, 0.52 + deep * 0.46 - Math.cos(p) * 0.16, 0.46 + deep * 0.13, i % 2 ? K.a : K.pale, { turn: Math.sin(p * 2) * 0.12 });
      }
    });
  }
  if (behind || !solved) return;
  // Solved: the answer stands under him in a drop of light.
  const text = String(K.value.answer), w = clamp(0.42 + text.length * 0.24, 0.72, 1.9), pop = solved * (1 + 0.16 * hump((K.s - 0.75) / 0.35));
  K.at(0, 0.96, 0, pop, () => {
    K.box(-w / 2, -0.28, w, 0.56, 0.28, K.pale);
    K.sign(text, 0, 0, 0.5, K.ink, { edge: 0, wide: w - 0.24 });
  });
  const spark = hump((K.s - 0.7) / 0.9);
  K.twinkle(w / 2 + 0.12, 0.62, 0.24 * spark, K.a);
  K.twinkle(-w / 2 - 0.08, 0.76, 0.15 * spark, K.c);
}

const LINES = [0.56, 0.6, 0.38]; // how long they are written
/** Where the pencil is: a line at a time, with the small movements of a hand. */
export function nib(t) {
  const k = round(t, 4.2) * 3.5, line = Math.min(2, Math.floor(k)), on = clamp((k - line) / 0.86, 0, 1), done = k >= 3;
  return { line, on: done ? 1 : on, done, x: -0.32 + LINES[line] * (done ? 1 : on), y: -0.17 + line * 0.18, up: k - line > 0.86 || done ? 0.05 : Math.sin(t * 24) * 0.018 };
}
export function pencil(K, x, y, turn, size = 1) {
  K.at(x, y, turn, size, () => {
    const w = 0.095;
    K.shape([[0, 0], [0.24, -w], [0.94, -w], [0.94, w], [0.24, w]], K.a);
    K.shape([[0, 0], [0.24, -w], [0.24, w]], K.pale, 0);
    K.shape([[0, 0], [0.1, -w * 0.42], [0.1, w * 0.42]], K.ink, 0);
    K.box(0.78, -w, 0.08, w * 2, 0, K.pale, 0);
    K.box(0.86, -w, 0.14, w * 2, 0.05, K.c, 0);
    K.line([[0.28, 0.035], [0.76, 0.035]], 0.045, 'rgba(0,0,0,0.16)');
  });
}
export function paper(K) {
  const n = nib(K.t);
  K.at(0.2, 0.92, -0.07, 1, () => {
    K.box(-0.46, -0.35, 0.96, 0.7, 0.09, K.pale);
    for (let i = 0; i <= n.line; i++) {
      const long = LINES[i] * (i < n.line ? 1 : n.on);
      if (long > 0.03) K.line([[-0.32, -0.17 + i * 0.18], [-0.32 + long, -0.17 + i * 0.18]], 0.07, [K.b, K.c, K.b][i]);
    }
    pencil(K, n.x + 0.03, n.y - 0.02 - n.up, -0.86, 0.94);
  });
}

/** Glasses sit where his eyes are and turn with him. */
export function glasses(K, eyes) {
  const [l, r] = eyes, rim = 0.285;
  for (const e of [l, r]) {
    const { ctx } = K;
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + 0.015, rim * e.k, rim, 0, 0, TAU);
    ctx.fillStyle = css(WHITE, 0.09);
    ctx.fill();
    ctx.lineWidth = 0.075 + K.edge;
    ctx.strokeStyle = K.ink;
    ctx.stroke();
    ctx.lineWidth = 0.075;
    ctx.strokeStyle = K.a;
    ctx.stroke();
  }
  K.line((p) => {
    p.moveTo(l.x + rim * l.k, l.y - 0.02);
    p.quadraticCurveTo((l.x + r.x) / 2, l.y - 0.13, r.x - rim * r.k, r.y - 0.02);
  }, 0.075, K.a);
}
/** An open book on his knees. Now and then a page goes over. */
export function book(K) {
  const page = (w, lift = 0) => (p) => {
    p.moveTo(0, 0.24);
    p.lineTo(0, -0.17);
    p.bezierCurveTo(w * 0.25, -0.31 - lift, w * 0.7, -0.29 - lift, w, -0.17 - lift);
    p.lineTo(w, 0.2 - lift);
    p.bezierCurveTo(w * 0.7, 0.1 - lift, w * 0.25, 0.1, 0, 0.24);
    p.closePath();
  };
  K.at(0, 0.96, 0, 1, () => {
    K.box(-0.76, -0.17, 1.52, 0.45, 0.09, K.b);
    K.piece(page(-0.68));
    K.piece(page(0.68));
    for (const side of [-1, 1]) for (const [i, long] of [0.42, 0.46, 0.3].entries()) {
      if (i === 2 && side === 1) continue;
      const from = side < 0 ? -0.58 : 0.13, y = -0.13 + i * 0.105;
      K.line([[from, y], [from + long, y - 0.015 * side]], 0.045, K.soft);
    }
    const turn = clamp((round(K.t, 3.4) - 0.72) / 0.28, 0, 1);
    if (turn > 0 && turn < 1) K.piece(page(0.68 * Math.cos(turn * PI), hump(turn) * 0.2));
  });
}

/** Lines of longitude: the globe he is turns as he looks across the web. */
export function meridians(K) {
  const { ctx } = K;
  ctx.lineWidth = Math.max(0.035, 1 / K.R);
  ctx.strokeStyle = css(mix(K.rgb.a, WHITE, 0.45), 0.42);
  for (let i = 0; i < 4; i++) {
    const w = Math.cos(round(K.t, 5.2) * PI + (i / 4) * PI);
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.abs(w) * 0.95, 0.95, 0, w > 0 ? -PI / 2 : PI / 2, w > 0 ? PI / 2 : PI * 1.5);
    ctx.stroke();
  }
  for (const y of [-0.5, 0.5]) {
    ctx.beginPath();
    ctx.ellipse(0, y * 0.94, Math.sqrt(1 - y * y) * 0.95, 0.13, 0, 0, PI);
    ctx.stroke();
  }
}
/** The glass is held to his right eye, which is seen big through it. */
export function lens(K, eyes) {
  const e = eyes[1], { ctx } = K, x = e.x + 0.03, y = e.y + 0.02, r = 0.4;
  K.pop(x, y, () => {
    K.line([[x + r * 0.78, y + r * 0.78], [x + r * 1.5, y + r * 1.5]], 0.17, K.b, K.edge);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = css(mix(K.rgb.a, WHITE, 0.4), 0.16);
    ctx.fill();
    K.line((p) => p.arc(x, y, r, 0, TAU), 0.1, K.pale, K.edge);
    K.line((p) => p.arc(x, y, r * 0.72, -2.7, -1.95), 0.05, css(WHITE, 0.8));
  });
}

/** He sits behind a small computer. What he types shows on its lid. */
export function laptop(K) {
  const typed = round(K.t, 2.8) * 5, all = '</>', { ctx } = K;
  K.glow(0, 0.62, 0.62, K.rgb.a, 0.5 + 0.08 * Math.sin(K.t * 9));
  K.at(0, 0.93 + (K.t ? Math.abs(Math.sin(K.t * 11)) * 0.012 : 0), 0, 1, () => {
    K.box(-0.7, -0.34, 1.4, 0.68, 0.12, css(mix(K.rgb.b, [18, 12, 26], 0.72)), K.edge);
    ctx.lineWidth = Math.max(0.035, 1 / K.R);
    ctx.strokeStyle = K.soft;
    ctx.beginPath();
    ctx.roundRect(-0.68, -0.32, 1.36, 0.64, 0.1);
    ctx.stroke();
    K.box(-0.82, 0.27, 1.64, 0.13, 0.065, K.pale);
    [...all].forEach((letter, i) => typed > i + 0.4 && K.sign(letter, (i - 1) * 0.3, -0.03, 0.48, i === 1 ? K.a : K.pale, { edge: 0 }));
    if (round(K.t, 0.8) < 0.5 && typed < 3.4) K.box((Math.floor(typed + 0.6) - 1) * 0.3 - 0.1, 0.12, 0.2, 0.055, 0.02, K.a, 0);
  });
}

export function envelope(K) {
  const out = glide(hump(round(K.t, 2.8)), 0.25, 0.85);
  K.at(0.62, 0.92, -0.09, 0.84, () => {
    K.box(-0.52, -0.32, 1.04, 0.68, 0.09, K.b);
    // the flap, open while the letter is out
    K.shape([[-0.48, -0.29], [0, -0.29 - out * 0.3], [0.48, -0.29]], K.b, out > 0.05 ? K.edge : 0);
    if (out > 0.02) K.at(0, -0.36 * out, 0, 1, () => {
      K.box(-0.41, -0.26, 0.82, 0.5, 0.05, K.pale);
      K.line([[-0.26, -0.1], [0.26, -0.1]], 0.06, K.c);
      K.line([[-0.26, 0.05], [0.12, 0.05]], 0.06, K.soft);
    });
    K.shape([[-0.52, -0.24], [-0.02, 0.1], [0.02, 0.1], [0.52, -0.24], [0.52, 0.27], [0.43, 0.36], [-0.43, 0.36], [-0.52, 0.27]], K.pale);
    if (out < 0.98) K.at(0, -0.27, 0, [1, 1 - out], () => K.shape([[-0.5, -0.02], [0.5, -0.02], [0.05, 0.36], [-0.05, 0.36]], K.pale));
    if (out < 0.2) K.disc(0, 0.06, 0.1, K.c, 0);
  });
}

const DAY = 1.9;
/** A block of days. A sheet is lifted off, and there is the next one. */
export function calendar(K) {
  // Today and the three days after it, by the days that this month really has.
  const now = new Date(), first = K.value.day || now.getDate(), last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const n = Math.floor(K.t / DAY), k = glide(round(K.t, DAY), 0.62, 1), day = (i) => String(((first - 1 + (i % 4)) % Math.max(last, first)) + 1);
  K.at(0.68, 0.84, 0.07, 0.86, () => {
    K.box(-0.44, -0.4, 0.88, 0.86, 0.12, K.pale);
    K.sign(day(k > 0 ? n + 1 : n), 0, 0.15, 0.5, K.ink, { edge: 0, wide: 0.6 });
    if (k > 0 && k < 1) K.fade(1.3 - k, () => K.at(0, -0.16, 0, [1, 1 - k * 1.5], () => {
      K.box(-0.42, 0, 0.84, 0.58, 0.08, K.pale);
      K.sign(day(n), 0, 0.31, 0.5, K.ink, { edge: 0, wide: 0.6 });
    }));
    K.piece((p) => p.roundRect(-0.44, -0.4, 0.88, 0.25, [0.12, 0.12, 0, 0]), K.b, 0);
    for (const x of [-0.2, 0.2]) K.line([[x, -0.5], [x, -0.32]], 0.09, K.pale, K.edge);
  });
}

export function bell(K) {
  const ring = K.t ? Math.sin(K.t * 13) * (0.35 + 0.65 * hump(round(K.t, 1.6))) : 0;
  K.at(0.72, 0.5, ring * 0.24, 0.9, () => {
    K.disc(0, 0.62 - Math.abs(ring) * 0.02, 0.11, K.c);
    K.line([[0, -0.06], [0, 0.04]], 0.12, K.a, K.edge);
    K.piece((p) => {
      p.moveTo(-0.44, 0.53);
      p.bezierCurveTo(-0.26, 0.4, -0.34, 0.02, 0, 0.02);
      p.bezierCurveTo(0.34, 0.02, 0.26, 0.4, 0.44, 0.53);
      p.quadraticCurveTo(0.44, 0.6, 0.36, 0.6);
      p.lineTo(-0.36, 0.6);
      p.quadraticCurveTo(-0.44, 0.6, -0.44, 0.53);
      p.closePath();
    }, K.a);
    K.line((p) => p.arc(0.02, 0.32, 0.17, PI * 1.02, PI * 1.35), 0.055, css(WHITE, 0.75));
  });
  const loud = 0.35 + 0.65 * Math.abs(ring);
  K.fade(loud, () => {
    K.line((p) => p.arc(0.72, 0.8, 0.54, -0.5, 0.3), 0.06, K.pale, K.edge);
    K.line((p) => p.arc(0.72, 0.8, 0.54, PI - 0.3, PI + 0.5), 0.06, K.pale, K.edge);
  });
}

export const handAt = (t) => {
  const s = t * 1.25, whole = Math.floor(s); // it goes in steps, as a clock does, only quicker
  return -PI / 2 + ((whole + glide(s - whole, 0, 0.55)) / 12) * TAU;
};
/** He is the watch himself: a crown on top, marks round his edge, and a hand of light that goes round. */
export function watchCase(K) {
  K.at(0, 0, 0, 1, () => {
    K.box(-0.11, -1.25, 0.22, 0.24, 0.04, K.soft);
    K.box(-0.2, -1.32, 0.4, 0.15, 0.07, K.pale);
    K.at(0, 0, 0.72, 1, () => K.box(-0.08, -1.22, 0.16, 0.2, 0.05, K.pale));
  });
}
export function watchFace(K) {
  const { ctx } = K, hand = handAt(K.t), left = clamp(K.value.left ?? 1, 0, 1);
  K.line((p) => p.arc(0, 0, 1.03, 0, TAU), 0.085, K.pale, K.edge * 0.7);
  const wake = ctx.createConicGradient(hand - TAU, 0, 0);
  wake.addColorStop(0, css(K.rgb.a, 0));
  wake.addColorStop(0.55, css(K.rgb.a, 0.05));
  wake.addColorStop(1, css(mix(K.rgb.a, WHITE, 0.25), 0.85));
  ctx.beginPath();
  ctx.arc(0, 0, 0.88, hand - TAU * 0.6 * left, hand);
  ctx.lineCap = 'butt';
  ctx.lineWidth = 0.2;
  ctx.strokeStyle = wake;
  ctx.stroke();
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, from = i % 3 ? 0.88 : 0.82;
    K.line([[Math.cos(a) * from, Math.sin(a) * from], [Math.cos(a) * 0.94, Math.sin(a) * 0.94]], i % 3 ? 0.045 : 0.075, css(WHITE, 0.85));
  }
  K.at(0, 0, hand, 1, () => {
    K.line([[0.72, 0], [1.03, 0]], 0.1, K.pale, K.edge);
    K.disc(1.03, 0, 0.12, K.c);
  });
}

export function headphones(K) {
  K.line((p) => p.arc(0, 0, 1.07, PI * 1.08, PI * 1.92), 0.14, K.pale, K.edge);
  for (const side of [-1, 1]) K.at(side * 1.05, 0, side * 0.06, 1, () => {
    K.box(-0.17, -0.34, 0.34, 0.68, 0.16, K.b);
    K.box(side > 0 ? -0.2 : 0.06, -0.27, 0.14, 0.54, 0.07, K.ink, 0);
    K.line([[side * 0.07, -0.16], [side * 0.07, 0.04]], 0.05, css(WHITE, 0.6));
  });
}
/** Notes rise beside him and sway. */
export function notes(K, count = 2) {
  for (let i = 0; i < count; i++) {
    const k = round(K.t, 2.6, i * 1.3), side = i % 2 ? -1 : 1;
    K.fade(hump(k) * 1.8, () => K.at(side * (0.9 + 0.2 * Math.sin(k * 7)), -0.35 - k * 0.78, Math.sin(k * 8) * 0.2, 0.62 + 0.25 * hump(k), () => note(K, i % 2)));
  }
}
function note(K, pair) {
  const fill = pair ? K.c : K.a, body = (edge) => {
    K.line([[0.12, 0.12], [0.12, -0.34]], 0.08, fill, edge);
    if (pair) K.line([[-0.24, 0.18], [-0.24, -0.27], [0.12, -0.36], [0.12, -0.2], [-0.24, -0.12]], 0.08, fill, edge);
    else K.line((p) => (p.moveTo(0.12, -0.34), p.quadraticCurveTo(0.16, -0.18, 0.32, -0.12)), 0.09, fill, edge);
    for (const x of pair ? [-0.32, 0.04] : [0.02]) K.piece((p) => p.ellipse(x, pair && x < 0 ? 0.2 : 0.14, 0.145, 0.11, -0.35, 0, TAU), fill, edge);
  };
  body(K.edge * 1.2);
  body(0);
}

export function beret(K) {
  K.at(-0.12, -0.82, -0.17, 1, () => {
    K.line([[0.05, -0.3], [0.1, -0.42]], 0.09, K.c, K.edge);
    K.piece((p) => {
      p.moveTo(-0.56, 0.12);
      p.bezierCurveTo(-0.95, 0.02, -0.82, -0.32, 0, -0.33);
      p.bezierCurveTo(0.7, -0.33, 0.84, 0, 0.56, 0.12);
      p.quadraticCurveTo(0, -0.04, -0.56, 0.12);
      p.closePath();
    }, K.c);
    K.line((p) => (p.moveTo(-0.55, -0.06), p.quadraticCurveTo(-0.4, -0.21, -0.1, -0.23)), 0.07, css(WHITE, 0.45));
  });
}
export const brushAt = (t) => ({ x: 0.12 + Math.cos(t * 3) * 0.46, y: 0.95 + Math.sin(t * 6) * 0.1 });
/** The brush swings, and what it leaves has all his colours in it. */
export function brush(K) {
  const now = brushAt(K.t);
  for (let i = 15; i > 0; i--) {
    const p = brushAt(K.t - i * 0.075), q = brushAt(K.t - (i - 1) * 0.075), tone = [K.c, K.b, K.a][Math.min(2, Math.floor(i / 5.3))];
    if (i > 13) continue;
    K.line([[p.x, p.y], [q.x, q.y]], 0.2 * (1 - i / 19), tone, i > 11 ? 0 : 0);
  }
  K.at(now.x, now.y, -0.95 + Math.cos(K.t * 3) * 0.1, 1, () => {
    K.box(0.34, -0.06, 0.66, 0.12, 0.06, K.pale);
    K.box(0.24, -0.09, 0.17, 0.18, 0.02, K.soft);
    K.piece((p) => {
      p.moveTo(-0.03, 0.02);
      p.quadraticCurveTo(0.06, -0.15, 0.26, -0.085);
      p.lineTo(0.26, 0.085);
      p.quadraticCurveTo(0.08, 0.13, -0.03, 0.02);
      p.closePath();
    }, K.c);
  });
}

/** The corners of a picture close round him while a line of light goes over what he sees. */
export function finder(K) {
  const at = 1.02 + 0.05 * Math.sin(K.t * 2.4), arm = 0.32;
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    K.line((p) => {
      p.moveTo(x * at, y * (at - arm));
      p.lineTo(x * at, y * (at - 0.12));
      p.quadraticCurveTo(x * at, y * at, x * (at - 0.12), y * at);
      p.lineTo(x * (at - arm), y * at);
    }, 0.115, K.pale, K.edge);
  }
}
export const scanAt = (t) => -Math.cos(t * 1.9) * 0.8;
export function scan(K) {
  const y = scanAt(K.t), w = Math.sqrt(Math.max(0, 0.93 - y * y)), { ctx } = K, up = Math.sin(K.t * 1.9) > 0 ? -1 : 1;
  const g = ctx.createLinearGradient(0, y, 0, y + up * 0.42);
  g.addColorStop(0, css(mix(K.rgb.a, WHITE, 0.3), 0.42));
  g.addColorStop(1, css(K.rgb.a, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-w, Math.min(y, y + up * 0.42), w * 2, 0.42);
  K.line([[-w, y], [w, y]], 0.05, css(mix(K.rgb.a, WHITE, 0.7), 0.9));
}

function pane(K, x, y, w, h, head) {
  K.box(x - w / 2, y - h / 2, w, h, 0.08, K.pale);
  K.piece((p) => p.roundRect(x - w / 2, y - h / 2, w, 0.16, [0.08, 0.08, 0, 0]), head, 0);
}
/** Two windows that lie across each other are laid side by side. */
export function panes(K) {
  const k = round(K.t, 2.6), beside = glide(k, 0.16, 0.42) * (1 - glide(k, 0.88, 1)), snap = hump((k - 0.4) / 0.16);
  K.at(0, 0.88, 0, 1, () => {
    pane(K, -0.16 - beside * 0.2, 0.05 * (1 - beside) - 0.03, 0.66, 0.6, K.b);
    pane(K, 0.18 + beside * 0.18, 0.1 * (1 - beside) - 0.03, 0.66, 0.6, K.c);
    if (k > 0.4 && k < 0.56) for (const [x, y] of [[0, -0.46], [-0.12, -0.43], [0.12, -0.43]]) K.line([[x, y], [x * 1.7, y - 0.16 * snap]], 0.055, K.pale, K.edge);
  });
}
/** A window that opens out of a point */
export function opening(K) {
  const k = round(K.t, 1.9), size = glide(k, 0.05, 0.3), up = size * (1 + 0.1 * hump((k - 0.26) / 0.2)) * (1 - glide(k, 0.9, 1));
  if (up < 0.02) return;
  K.at(0, 1.2, 0, up * 0.94, () => {
    pane(K, 0, -0.32, 1.06, 0.72, K.b);
    for (const [i, c] of [K.pale, K.a].entries()) K.disc(-0.41 + i * 0.13, -0.6, 0.038, c, 0);
    K.at(0, -0.22, 0, 1, () => {
      K.line([[-0.15, 0.13], [0.13, -0.13]], 0.09, K.c);
      K.line([[-0.06, -0.15], [0.15, -0.15], [0.15, 0.06]], 0.09, K.c);
    });
  });
}

/** Papers hop into a folder. */
export function folder(K) {
  K.at(0.56, 0.94, 0.04, 0.84, () => {
    K.piece((p) => {
      p.moveTo(-0.56, 0.36);
      p.lineTo(-0.56, -0.28);
      p.quadraticCurveTo(-0.56, -0.38, -0.46, -0.38);
      p.lineTo(-0.2, -0.38);
      p.lineTo(-0.08, -0.26);
      p.lineTo(0.46, -0.26);
      p.quadraticCurveTo(0.54, -0.26, 0.54, -0.18);
      p.lineTo(0.54, 0.36);
      p.closePath();
    }, K.b);
    for (const i of [0, 1]) {
      const k = round(K.t, 2, i), in_ = glide(k, 0.1, 0.62), up = hump(clamp(k / 0.62, 0, 1)) * 0.26;
      if (k > 0.96) continue;
      K.fade(glide(k, 0, 0.14), () => K.at(-0.12 + 0.26 * i + (1 - in_) * 0.34, -0.72 + in_ * 0.62 - up, (1 - in_) * 0.5 - 0.06, 1, () => {
        K.box(-0.2, -0.22, 0.42, 0.52, 0.05, K.pale);
        K.line([[-0.1, -0.09], [0.1, -0.09]], 0.05, K.soft);
        K.line([[-0.1, 0.03], [0.04, 0.03]], 0.05, K.soft);
      }));
    }
    K.piece((p) => {
      p.moveTo(-0.6, -0.04);
      p.lineTo(0.58, -0.04);
      p.quadraticCurveTo(0.63, -0.04, 0.62, 0.04);
      p.lineTo(0.55, 0.33);
      p.quadraticCurveTo(0.53, 0.4, 0.46, 0.4);
      p.lineTo(-0.48, 0.4);
      p.quadraticCurveTo(-0.55, 0.4, -0.57, 0.33);
      p.lineTo(-0.64, 0.04);
      p.quadraticCurveTo(-0.65, -0.04, -0.6, -0.04);
      p.closePath();
    }, K.a);
  });
}

/** A bag with a price on it */
export function bag(K) {
  const swing = Math.sin(K.t * 4.2) * 0.22, hop = Math.abs(Math.sin(K.t * 2.1)) * 0.03;
  K.at(0.7, 0.88 - hop, 0.05, 0.86, () => {
    K.line((p) => (p.moveTo(-0.17, -0.2), p.bezierCurveTo(-0.17, -0.62, 0.17, -0.62, 0.17, -0.2)), 0.075, K.pale, K.edge);
    K.shape([[-0.37, -0.26], [0.37, -0.26], [0.44, 0.42], [-0.44, 0.42]], K.b);
    K.line([[-0.32, -0.18], [0.32, -0.18]], 0.05, css(WHITE, 0.4));
    K.at(-0.17, -0.22, swing, 1, () => {
      K.line([[0, 0], [0, 0.14]], 0.045, K.pale);
      K.shape([[0, 0.08], [0.19, 0.22], [0.19, 0.56], [-0.19, 0.56], [-0.19, 0.22]], K.pale);
      K.disc(0, 0.215, 0.04, K.ink, 0);
      K.line([[-0.09, 0.35], [0.09, 0.35]], 0.055, K.c);
      K.line([[-0.09, 0.46], [0.03, 0.46]], 0.055, K.c);
    });
  });
}

/** A light comes along and goes into his head. */
export const moteAt = (t) => {
  const k = round(t, 2.3), on = glide(k, 0.02, 0.56), a = 0.55 - on * 2.12;
  return { k, on, x: Math.cos(a) * (1.18 - 0.05 * on), y: Math.sin(a) * 1.18 + glide(on, 0.86, 1) * 0.5, in: glide(k, 0.52, 0.6) };
};
export function mote(K) {
  const m = moteAt(K.t);
  if (m.in < 1) {
    for (let i = 7; i > 0; i--) {
      const p = moteAt(Math.max(0, K.t - i * 0.05));
      if (p.on <= m.on) K.disc(p.x, p.y, 0.1 * (1 - i / 8), css(K.rgb.a, 0.7 * (1 - i / 8)), 0);
    }
    K.fade(1 - m.in, () => {
      K.glow(m.x, m.y, 0.42, K.rgb.a, 0.8);
      K.twinkle(m.x, m.y, 0.25, K.pale);
    });
  }
}
export function thought(K) {
  const m = moteAt(K.t), lit = m.in * (1 - glide(m.k, 0.78, 1));
  if (lit < 0.02) return;
  K.fade(lit, () => {
    K.glow(0, -0.62, 0.75, K.rgb.a, 0.95);
    const open = glide(m.k, 0.56, 0.9);
    K.line((p) => p.arc(0, -0.62, 0.12 + open * 0.42, 0, TAU), 0.05 * (1.2 - open), css(WHITE, 0.8 * (1 - open)));
    K.twinkle(0, -0.64, 0.17, css(WHITE, 0.95), 0);
  });
}

/** The cap of a teacher, with a tassel that swings */
export function cap(K) {
  const swing = Math.sin(K.t * 2.6) * 0.16;
  K.at(0.02, -0.8, -0.05, 1, () => {
    K.piece((p) => {
      p.moveTo(-0.5, -0.06);
      p.lineTo(-0.52, 0.2);
      p.quadraticCurveTo(0, 0.02, 0.52, 0.2);
      p.lineTo(0.5, -0.06);
      p.closePath();
    }, K.b);
    K.shape([[-0.95, -0.12], [0, -0.41], [0.95, -0.12], [0, 0.13]], K.a);
    K.at(0, -0.14, 0, 1, () => {
      K.line((p) => (p.moveTo(0, 0), p.quadraticCurveTo(0.42, -0.02, 0.7, 0.06), p.lineTo(0.7 + swing * 0.7, 0.38)), 0.055, K.pale, K.edge * 0.8);
      K.at(0.7 + swing * 0.7, 0.36, -swing, 1, () => K.box(-0.07, 0, 0.14, 0.2, 0.05, K.c));
      K.disc(0, 0, 0.06, K.pale, 0);
    });
  });
}
/** What he points with. The tip taps where it matters. */
export function pointer(K) {
  const tap = hump(clamp(round(K.t, 1.5) / 0.3, 0, 1)) * 0.12;
  K.line([[1.16, 1.02], [0.74 - tap, 0.28 + tap]], 0.085, K.pale, K.edge);
  K.glow(0.74 - tap, 0.28 + tap, 0.26, K.rgb.a, 0.8);
  K.disc(0.74 - tap, 0.28 + tap, 0.1, K.c);
}

/** Sand runs through. When it has, the glass is turned over. */
export function hourglass(K) {
  const k = round(K.t, 3.6), run = clamp(k / 0.82, 0, 1), turn = glide(k, 0.84, 1) * PI, { ctx } = K;
  K.at(0.68, 0.7, turn, 1, () => {
    const bulb = (p) => {
      p.moveTo(-0.24, -0.36);
      p.bezierCurveTo(-0.24, -0.08, -0.05, -0.1, -0.05, 0);
      p.bezierCurveTo(-0.05, 0.1, -0.24, 0.08, -0.24, 0.36);
      p.lineTo(0.24, 0.36);
      p.bezierCurveTo(0.24, 0.08, 0.05, 0.1, 0.05, 0);
      p.bezierCurveTo(0.05, -0.1, 0.24, -0.08, 0.24, -0.36);
      p.closePath();
    };
    K.piece(bulb, css(mix(K.rgb.b, [18, 12, 26], 0.7)));
    ctx.save();
    ctx.beginPath();
    bulb(ctx);
    ctx.clip();
    ctx.fillStyle = K.a;
    ctx.fillRect(-0.3, -0.33 + run * 0.3, 0.6, 0.31 - run * 0.3);
    ctx.fillRect(-0.3, 0.36 - run * 0.28, 0.6, 0.3);
    if (run < 0.98) ctx.fillRect(-0.025, -0.05, 0.05, 0.4);
    ctx.restore();
    K.line(bulb, 0.045, K.pale);
    for (const y of [-0.42, 0.42]) K.box(-0.34, y - 0.065, 0.68, 0.13, 0.065, K.b);
  });
}

/** An arrow that turns back on itself: once more, another way. */
export function around(K) {
  const s = K.t / 1.1, turn = (Math.floor(s) + glide(s - Math.floor(s), 0.1, 0.7)) * PI;
  K.at(0.74, 0.78, turn, 0.92, () => {
    const r = 0.3, body = (edge) => {
      for (const a of [0, PI]) {
        K.line((p) => p.arc(0, 0, r, a + 0.35, a + PI - 0.62), 0.12, a ? K.a : K.pale, edge);
        const e = a + PI - 0.5;
        K.at(Math.cos(e) * r, Math.sin(e) * r, e + PI / 2, 1, () => K.shape([[-0.1, -0.2], [0.2, 0], [-0.1, 0.2]], a ? K.a : K.pale, edge));
      }
    };
    body(K.edge);
    body(0);
  });
}
/** One arrow that goes back the way it came */
export function backwards(K) {
  const k = round(K.t, 1.9), spin = -glide(k, 0.1, 0.6) * TAU;
  K.at(0.7, 0.8, spin, 1, () => {
    const r = 0.31, from = -PI * 0.72, to = PI * 0.72;
    const body = (edge) => {
      K.line((p) => p.arc(0, 0, r, from, to), 0.14, K.a, edge);
      K.at(Math.cos(from) * r, Math.sin(from) * r, from - PI / 2, 1, () => K.shape([[-0.06, -0.24], [0.27, 0], [-0.06, 0.24]], K.a, edge));
    };
    body(K.edge);
    body(0);
  });
}
export function sweat(K) {
  const k = round(K.t, 1.9), y = -0.62 + glide(k, 0.1, 1) * 0.5;
  K.fade(hump(k) * 2, () => K.at(-0.78, y, 0.12, 0.7 + 0.3 * glide(k, 0, 0.3), () => drop(K, 0.17, css(mix([120, 200, 255], WHITE, 0.45)))));
}
export function drop(K, r, fill) {
  K.piece((p) => {
    p.moveTo(0, -r * 1.5);
    p.bezierCurveTo(r * 0.5, -r * 0.6, r, -r * 0.2, r, r * 0.25);
    p.arc(0, r * 0.25, r, 0, PI);
    p.bezierCurveTo(-r, -r * 0.2, -r * 0.5, -r * 0.6, 0, -r * 1.5);
    p.closePath();
  }, fill);
}

/** Tied on when a job takes long. The ends of it wave. */
export function headband(K) {
  const wave = Math.sin(K.t * 5) * 0.06;
  K.at(0.9, -0.52, 0, 1, () => {
    for (const [i, turn] of [-0.35, 0.3].entries()) K.at(0, 0, turn + wave * (i ? 1 : -1), 1, () => K.piece((p) => {
      p.moveTo(-0.04, -0.07);
      p.quadraticCurveTo(0.15, -0.16 + wave, 0.3, -0.13 - wave);
      p.lineTo(0.27, 0.09 - wave);
      p.quadraticCurveTo(0.13, 0.02 + wave, -0.04, 0.08);
      p.closePath();
    }, i ? K.b : K.c));
  });
  K.piece((p) => {
    p.moveTo(-0.885, -0.5);
    p.quadraticCurveTo(0, -0.86, 0.885, -0.5);
    p.quadraticCurveTo(0.84, -0.62, 0.76, -0.68);
    p.quadraticCurveTo(0, -1.06, -0.76, -0.68);
    p.quadraticCurveTo(-0.84, -0.62, -0.885, -0.5);
    p.closePath();
  }, K.c);
  K.line((p) => (p.moveTo(-0.7, -0.66), p.quadraticCurveTo(-0.3, -0.81, 0, -0.83)), 0.05, css(WHITE, 0.45));
  K.disc(0.9, -0.52, 0.09, K.c);
}
/** One piece of the ring for each step of the plan. The one he is at fills up. */
export function ring(K, { at, of }) {
  const gap = of > 1 ? 0.13 : 0, each = TAU / of;
  for (let i = 0; i < of; i++) {
    const from = -PI / 2 + i * each + gap / 2, to = from + each - gap;
    const arc = (a, b, w, c, e) => K.line((p) => p.arc(0, 0, 1.17, a, Math.max(a + 0.001, b)), w, c, e);
    arc(from, to, 0.08, css(mix(K.rgb.b, [128, 118, 132], 0.5), 0.42), 0);
    if (i + 1 < at) arc(from, to, 0.1, K.a, 0);
    if (i + 1 === at) arc(from, from + (to - from) * (0.5 + 0.12 * Math.sin(K.t * 3)), 0.1, K.c, 0);
  }
}

// ------------------------------------------------------------- weather ---
function cloud(K, x, y, size, fill = K.pale) {
  K.at(x, y, 0, size, () => K.piece((p) => {
    p.moveTo(-0.5, 0.2);
    p.arc(-0.42, 0.02, 0.2, PI * 0.6, PI * 1.45);
    p.arc(-0.08, -0.14, 0.29, PI * 1.1, PI * 1.82);
    p.arc(0.34, -0.02, 0.23, PI * 1.45, PI * 0.45);
    p.closePath();
  }, fill, K.edge / size));
}
function sun(K, x, y, r) {
  K.at(x, y, K.t * 0.35, 1, () => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU, far = r * (1.62 + 0.1 * Math.sin(K.t * 3 + i * 2));
      K.line([[Math.cos(a) * r * 1.34, Math.sin(a) * r * 1.34], [Math.cos(a) * far, Math.sin(a) * far]], 0.09, css([255, 196, 64]), K.edge);
    }
    K.disc(0, 0, r, css([255, 206, 84]));
  });
}
/** What is behind him: the sun, the moon, a far cloud */
export function skyBehind(K) {
  const { kind = 'partly', night } = K.value;
  if (night && ['clear', 'partly'].includes(kind)) {
    K.glow(0.76, -0.76, 0.62, [255, 232, 170], 0.45);
    K.at(0.74, -0.76, -0.6, 1, () => K.piece((p) => {
      p.arc(0, 0, 0.42, -1.05, 1.05);
      p.arc(-0.12, 0, 0.36 * 1.03, 1.32, -1.32, true);
      p.closePath();
    }, css([255, 236, 180])));
    for (const [i, [x, y]] of [[-0.86, -0.92], [-1.12, -0.42], [0.1, -1.22]].entries()) K.twinkle(x, y, 0.13 + 0.05 * Math.sin(K.t * 3 + i * 2), css([255, 244, 214]));
  } else if (['clear', 'partly'].includes(kind)) sun(K, 0.7, -0.72, kind === 'clear' ? 0.38 : 0.36);
  if (kind === 'fog') cloud(K, 0.5 + 0.06 * Math.sin(K.t), -0.86, 1.1, K.soft);
  if (kind === 'cloud') cloud(K, 0.62 + 0.05 * Math.sin(K.t * 0.9), -0.88, 0.95, K.soft);
}
const FALL = [[-1.12, 0], [-0.72, 0.42], [1.14, 0.25], [0.74, 0.72], [-0.98, 0.7], [1, 0.95]];
/** What is before him: what falls, what it is kept off with, and the fog */
export function skyBefore(K) {
  const { kind = 'partly' } = K.value, wet = kind === 'rain' || kind === 'storm';
  if (kind === 'partly') cloud(K, 0.78 + 0.05 * Math.sin(K.t * 0.9), -0.5, 0.72);
  if (kind === 'cloud') cloud(K, -0.32 + 0.06 * Math.sin(K.t * 1.1), -0.95, 1.05);
  if (kind === 'fog') for (const [i, y] of [0.62, 0.84, 1.06].entries()) {
    const x = Math.sin(K.t * 0.9 + i * 2) * 0.16;
    K.line([[-0.8 + i * 0.14 + x, y], [0.86 - i * 0.12 + x, y]], 0.115, css(mix(K.rgb.a, WHITE, 0.85), 0.92), K.edge);
  }
  if (wet || kind === 'snow') for (const [x, start] of FALL) {
    const k = round(K.t * (wet ? 1 : 0.32), 1, start), y = (wet ? -0.5 : -1.05) + k * (wet ? 1.7 : 2.2);
    K.fade(hump(k) * 2.4, () => (wet ? K.line([[x + 0.03, y - 0.1], [x - 0.03, y + 0.1]], 0.085, css([140, 205, 255]), K.edge) : flake(K, x * 0.98 + Math.sin(k * 9 + start * 9) * 0.07, y, 0.13, k * 3)));
  }
  if (wet) umbrella(K);
  if (kind === 'snow') woolly(K);
  if (kind === 'storm') {
    const flash = [0.05, 0.16].some((at) => Math.abs(round(K.t, 2.2) - at) < 0.05) || !K.t;
    K.at(0.86, 0.62, 0.1, flash ? 1.1 : 1, () => K.shape([[0.1, -0.44], [-0.2, 0.06], [-0.02, 0.06], [-0.1, 0.46], [0.24, -0.08], [0.04, -0.08], [0.2, -0.44]], css(flash ? [255, 250, 220] : [255, 206, 84])));
  }
}
function flake(K, x, y, r, turn) {
  K.at(x, y, turn, 1, () => {
    for (const [w, c] of [[0.05 + K.edge * 2, K.ink], [0.055, css(WHITE)]]) for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI;
      K.line([[Math.cos(a) * r, Math.sin(a) * r], [-Math.cos(a) * r, -Math.sin(a) * r]], w, c);
    }
  });
}
function umbrella(K) {
  K.at(0, -0.5, Math.sin(K.t * 1.7) * 0.04, 1, () => {
    K.line([[0, -0.72], [0, -0.82]], 0.09, K.pale, K.edge);
    const rim = [-1.18, -0.59, 0, 0.59, 1.18];
    K.piece((p) => {
      p.moveTo(-1.18, -0.02);
      p.bezierCurveTo(-1.02, -0.52, -0.52, -0.72, 0, -0.72);
      p.bezierCurveTo(0.52, -0.72, 1.02, -0.52, 1.18, -0.02);
      for (let i = 3; i >= 0; i--) p.quadraticCurveTo((rim[i] + rim[i + 1]) / 2, -0.2, rim[i], -0.02);
      p.closePath();
    }, K.b);
    for (const s of [-1, 1]) K.piece((p) => {
      p.moveTo(0, -0.72);
      p.bezierCurveTo(s * 0.32, -0.62, s * 0.55, -0.36, s * 0.59, -0.02);
      p.quadraticCurveTo(s * 0.3, -0.2, 0, -0.02);
      p.closePath();
    }, s < 0 ? K.pale : K.a, 0);
  });
}
function woolly(K) {
  K.at(0, -0.72, 0, 1, () => {
    K.disc(0, -0.48, 0.17, K.pale);
    K.piece((p) => {
      p.moveTo(-0.66, 0.02);
      p.bezierCurveTo(-0.62, -0.56, 0.62, -0.56, 0.66, 0.02);
      p.closePath();
    }, K.b);
    for (const x of [-0.3, 0, 0.3]) K.line([[x, -0.2], [x * 0.92, -0.32]], 0.07, css(WHITE, 0.4));
    K.piece((p) => {
      p.moveTo(-0.72, 0.12);
      p.quadraticCurveTo(0, -0.2, 0.72, 0.12);
      p.lineTo(0.7, -0.08);
      p.quadraticCurveTo(0, -0.42, -0.7, -0.08);
      p.closePath();
    }, K.pale);
  });
}

// --------------------------------------------------- small jobs of a moment ---
/** Two words for one thing */
export function words(K) {
  const k = round(K.t, 2.4), one = 1 + 0.12 * hump(k / 0.4), two = 1 + 0.12 * hump((k - 0.5) / 0.4);
  const bubble = (side, fill, sign, ink) => {
    K.piece((p) => {
      p.roundRect(-0.36, -0.29, 0.72, 0.56, 0.2);
      p.moveTo(side * 0.02, 0.2);
      p.lineTo(side * 0.24, 0.42);
      p.lineTo(side * 0.24, 0.16);
      p.closePath();
    }, fill);
    K.sign(sign, 0, -0.01, 0.46, ink, { edge: 0 });
  };
  K.at(-0.62, 0.82, 0, one, () => bubble(1, K.b, 'A', css(WHITE)));
  K.at(0.62, 0.76, 0, two, () => bubble(-1, K.pale, '文', K.ink));
}

export function camera(K) {
  const k = round(K.t, 2), flash = K.t ? hump((k - 0.3) / 0.14) : 0;
  K.at(0, 0.9, 0, 1 - 0.05 * hump((k - 0.24) / 0.16), () => {
    K.box(-0.24, -0.44, 0.46, 0.2, 0.06, K.b);
    K.box(-0.56, -0.32, 1.12, 0.68, 0.14, K.pale);
    K.disc(0, 0.02, 0.25, K.ink, 0);
    K.disc(0, 0.02, 0.17, K.b, 0);
    K.disc(-0.05, -0.04, 0.05, css(WHITE, 0.9), 0);
    K.disc(0.4, -0.18, 0.055, K.c, 0);
  });
  if (flash > 0.01) {
    K.fade(flash, () => K.glow(0.36, 0.62, 1, [255, 255, 255], 0.95));
    K.twinkle(0.4, 0.62, 0.4 * flash, css(WHITE), 0);
  }
}

/** Ticks come one after the other. */
export function checklist(K) {
  const k = round(K.t, 3.2) * 4.4;
  K.at(0.7, 0.8, 0.06, 0.84, () => {
    K.box(-0.42, -0.44, 0.84, 0.94, 0.1, K.pale);
    K.box(-0.18, -0.54, 0.36, 0.17, 0.06, K.b);
    for (let i = 0; i < 3; i++) {
      const y = -0.17 + i * 0.24, on = glide(k - i, 0.2, 0.7);
      K.line([[0.0, y], [0.26, y]], 0.065, K.soft);
      if (on < 1) K.disc(-0.22, y, 0.07, K.soft, 0);
      if (on > 0) K.at(-0.22, y, 0, on, () => K.line([[-0.1, 0], [-0.02, 0.08], [0.12, -0.1]], 0.085, K.c));
    }
  });
}

/** A block of light, turning */
export function cube(K) {
  const turn = K.t * 0.9 + 0.5, r = 0.36, top = [], y = 0.32;
  for (let i = 0; i < 4; i++) top.push([Math.cos(turn + (i * PI) / 2) * r * 1.28, Math.sin(turn + (i * PI) / 2) * r * 0.5]);
  K.at(0.7, 0.84, 0, 0.9, () => {
    const sides = top.map((p, i) => [p, top[(i + 1) % 4]]).filter(([p, q]) => (p[1] + q[1]) / 2 > 0).sort((m, n) => m[0][1] + m[1][1] - n[0][1] - n[1][1]);
    K.glow(0, 0, 0.8, K.rgb.c, 0.5);
    for (const [p, q] of sides) K.shape([[p[0], p[1] - y], [q[0], q[1] - y], [q[0], q[1] + y], [p[0], p[1] + y]], p[0] + q[0] > 0 ? K.b : K.c);
    K.shape(top.map(([x, h]) => [x, h - y]), K.pale);
  });
}

export function bars(K) {
  K.at(0.68, 1.16, 0, 0.9, () => {
    K.box(-0.5, -0.78, 1, 0.9, 0.12, K.pale);
    for (const [i, h] of [0.26, 0.42, 0.6].entries()) {
      const up = h * (0.35 + 0.65 * glide(round(K.t, 2.6) * 2.6, i * 0.25, 0.6 + i * 0.25));
      K.box(-0.37 + i * 0.27, -up, 0.2, up, 0.05, [K.a, K.b, K.c][i], 0);
    }
  });
}

/** How loud it is */
export function speaker(K) {
  K.at(0.66, 0.84, 0, 0.92, () => {
    K.piece((p) => {
      p.moveTo(-0.36, -0.15);
      p.lineTo(-0.16, -0.15);
      p.lineTo(0.1, -0.38);
      p.lineTo(0.1, 0.38);
      p.lineTo(-0.16, 0.15);
      p.lineTo(-0.36, 0.15);
      p.closePath();
    });
    for (let i = 0; i < 2; i++) K.fade(0.35 + 0.65 * hump(round(K.t, 1.2, 1.2 - i * 0.3)), () => K.line((p) => p.arc(0.08, 0, 0.26 + i * 0.22, -0.75, 0.75), 0.095, i ? K.c : K.a, K.edge));
  });
}

export function ball(K) {
  const k = round(K.t, 0.9), y = 0.9 - hump(k) * 0.62, flat = K.t ? 1 - 0.18 * (1 - glide(Math.min(k, 1 - k), 0, 0.1)) : 1;
  K.at(0.8, y, 0, [2 - flat, flat], () => {
    const { ctx } = K;
    K.disc(0, 0, 0.32, css([255, 150, 60]));
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 0.32, 0, TAU);
    ctx.clip();
    ctx.rotate(K.t * 2.4);
    K.line([[-0.4, 0], [0.4, 0]], 0.045, K.ink);
    for (const s of [-1, 1]) K.line((p) => p.arc(s * 0.42, 0, 0.3, 0, TAU), 0.045, K.ink);
    ctx.restore();
  });
}

// ------------------------------------------------------------- feelings ---
export function question(K) {
  K.at(0.88, -0.74 + 0.04 * Math.sin(K.t * 3), 0.2 + 0.12 * Math.sin(K.t * 2.4), 1, () => K.sign('?', 0, 0, 0.86, K.a));
}
/** Struck by something: short lines stand off his head. */
export function strokes(K) {
  const out = 0.09 * glide(K.s, 0, 0.18) + 0.02 * Math.sin(K.t * 9);
  for (const a of [-2.25, -1.86, -1.28, -0.89]) K.line([[Math.cos(a) * (1.06 + out), Math.sin(a) * (1.06 + out)], [Math.cos(a) * (1.2 + out), Math.sin(a) * (1.2 + out)]], 0.11, K.a, K.edge);
}
export function star(K) {
  const turn = Math.sin(K.t * 2.2) * 0.14, five = (r) => Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * TAU - PI / 2, d = i % 2 ? r * 0.52 : r;
    return [Math.cos(a) * d, Math.sin(a) * d];
  });
  K.at(0.72, 0.8, turn, 0.95, () => {
    K.glow(0, 0, 0.8, [255, 206, 84], 0.55);
    K.shape(five(0.46), css([255, 206, 84]));
    K.shape(five(0.24), css([255, 236, 170]), 0);
  });
  const k = round(K.t, 1.7);
  K.twinkle(1.02, 0.36, 0.2 * hump(k * 1.6), K.pale);
}
export function tears(K, eyes) {
  for (const [i, e] of eyes.entries()) {
    const k = round(K.t, 0.7, i * 0.35), s = i ? 1 : -1;
    K.fade(hump(k) * 2, () => K.at(e.x + s * (0.2 + k * 0.26), e.y + 0.02 - hump(k) * 0.14 + k * 0.2, -s * 0.9, 1, () => drop(K, 0.09, css([170, 222, 255]))));
  }
}
/** The sound comes to him from one side. */
export function hark(K) {
  const loud = clamp(K.value.loud || 0, 0, 1);
  if (loud < 0.03) return;
  for (let i = 0; i < 3; i++) {
    const near = round(K.t, 1.5, i * 0.5), size = 0.46 - near * 0.24;
    K.fade(hump(near) * Math.sqrt(loud) * 1.45, () => K.line((p) => p.arc(0.84, -0.12, size, -0.85, 0.85), 0.085, i % 2 ? K.a : K.c));
  }
}
const NIGHT = [84, 86, 176];
export function nightcap(K) {
  K.at(-0.02, -0.68, -0.06, 1, () => {
    const star = css([255, 214, 110]);
    const silk = K.ctx.createLinearGradient(-0.36, -0.54, 0.33, 0.22);
    silk.addColorStop(0, css(mix(NIGHT, WHITE, 0.27)));
    silk.addColorStop(0.48, css(NIGHT));
    silk.addColorStop(1, css(mix(NIGHT, K.rgb.c, 0.28)));
    K.piece((p) => {
      p.moveTo(-0.7, 0.08);
      p.bezierCurveTo(-0.6, -0.42, -0.06, -0.62, 0.34, -0.52);
      p.bezierCurveTo(0.86, -0.42, 1.12, -0.08, 1.1, 0.34);
      p.quadraticCurveTo(0.96, 0.02, 0.7, 0.08);
      p.quadraticCurveTo(0, -0.22, -0.7, 0.08);
      p.closePath();
    }, silk);
    K.line((p) => (p.moveTo(-0.62, -0.02), p.quadraticCurveTo(0, -0.31, 0.64, -0.03)), 0.075, css(mix(NIGHT, WHITE, 0.42)));
    K.twinkle(-0.16, -0.36, 0.11, star, 0);
    K.twinkle(0.3, -0.32, 0.13, star, 0);
    K.twinkle(0.72, -0.2, 0.09, star, 0);
    K.at(1.09, 0.4, 0.3, 1, () => K.twinkle(0, 0, 0.23, star));
  });
}
/** He breathes out a small z. */
export function zed(K) {
  for (let i = 0; i < 2; i++) {
    const k = clamp((K.s - i * 0.8) / 1.9, 0, 1);
    K.fade(hump(k) * 1.6, () => K.sign('z', 0.62 + k * 0.44 + 0.05 * Math.sin(k * 9), -0.56 - k * 0.66, 0.38 + k * 0.2, i ? K.a : K.pale));
  }
}
export function firefly(K) {
  const p = flyAt(K.s);
  K.fade(hump(K.s / 3.2) * 3, () => {
    K.glow(p.x, p.y, 0.36, K.rgb.a, 0.8);
    K.disc(p.x, p.y, 0.075, K.pale);
  });
}
export const flyAt = (s) => ({ x: Math.cos(s * 2 - 2.6) * 1.14, y: Math.sin(s * 2 - 2.6) * 0.8 - 0.22 + Math.sin(s * 7) * 0.05 });
