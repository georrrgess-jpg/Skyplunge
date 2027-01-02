'use strict';
// Sliders by name: `set Brightness: 40`. Windows moves most of them without the mouse. One that only listens to the keyboard
// is moved with the arrow keys, as far as it says itself, since dragging the handle rarely stops where it should.
const { Aborted, sleep } = require('./input');

const PRESSES = 60, MOST_MS = 5000; // of the arrow keys, for one slider

const PERCENT = /\b(?:zoom|scal(?:e|ing)|magnification|vergrößerung|skalierung|échelle|escala|ingrandimento)\b|%|\bper ?cent\b/i; // its own numbers are percents already

/**
 * What is meant by "40", "40%", "max", "half" or "+10". @param s { value, min, max }  @param name what it is called
 * @returns a number on its own scale, null when it has no such place, or { either } when it may be one of two that lie far apart
 */
function placeOf(text, { value, min, max }, name = '') {
  const t = text.trim().toLowerCase().replace(/\s*(?:percent|per cent|prozent)$/, '%'), span = max - min;
  if (/^(?:max(?:imum)?|full|highest|all the way(?: up)?)$/.test(t)) return max;
  if (/^(?:min(?:imum)?|lowest|zero|off|mute|all the way down)$/.test(t)) return min;
  if (/^(?:half|halfway|middle|cent(?:er|re))$/.test(t)) return min + span / 2;
  const m = /^([+-]?)\s*(\d+(?:[.,]\d+)?)\s*(%?)(?:\s*[a-z°]{0,4})$/.exec(t);
  if (!m) return null;
  const n = Number(m[2].replace(',', '.')), share = span * (n / 100);
  const minus = m[1] === '-' && min < 0 && !m[3]; // "-6" is a place on one that goes below nothing
  if (m[3] && PERCENT.test(name) && max <= 10 && max > 1) return !m[1] && n / 100 >= min && n / 100 <= max ? n / 100 : null; // 1.5 is 150% there
  if (m[3] && PERCENT.test(name) && max > 1) return m[1] ? clamp(value + (m[1] === '-' ? -n : n), min, max) : n >= min && n <= max ? n : null;
  if (m[1] && !minus) return clamp(value + (m[1] === '-' ? -1 : 1) * (m[3] || span <= 1 ? share : n), min, max);
  // From 10 to 500 a half may be 50 as well as 255. From nought on it can only be a share of the whole.
  if (m[3] && min > 0 && max > 100 && n >= min && Math.abs(min + share - n) > span / 20) return n <= 100 ? { either: [n, min + share] } : n <= max ? n : null;
  if (m[3]) return n <= 100 ? min + share : null;
  const at = minus ? -n : n;
  if (at >= min && at <= max && !(span <= 1 && at > 0 && Number.isInteger(at) && at !== max)) return at;
  return span <= 1 && n <= 100 ? min + share : null; // from 0 to 1, and said in percent
}
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const tidy = (n) => String(Math.round(n * 100) / 100);

/**
 * @param box of the slider  @param focus () => gives it the keyboard  @param allow () => asks what has to be asked
 * @returns { value, was, exact }  what it says now
 */
async function setSlider(bob, hwnd, box, text, { signal, allow, focus }) {
  const { uia, input } = bob, tell = (to) => Promise.resolve(uia.slider?.(hwnd, box, to)).catch(() => null);
  const first = await tell();
  if (!first) throw Object.assign(new Error('this slider does not tell where it stands; click it once and use the arrow keys, home and end'), { missing: true, waited: true });
  const name = box.name || box.wanted || 'the slider', goal = placeOf(text, first, `${box.name || ''} ${box.wanted || ''} ${box.value || ''}`);
  if (goal === null) throw Object.assign(new Error(`“${name}” goes from ${tidy(first.min)} to ${tidy(first.max)}, so “${text.trim().slice(0, 30)}” is no place on it`), { missing: true, waited: true });
  if (goal.either) throw Object.assign(new Error(`“${name}” goes from ${tidy(first.min)} to ${tidy(first.max)}, so “${text.trim().slice(0, 30)}” may be ${goal.either.map(tidy).join(' or ')}. Nothing was moved: say the number that it is to stand at`), { missing: true, waited: true });
  if (first.fixed) throw Object.assign(new Error(`“${name}” can’t be moved now`), { missing: true, waited: true });
  const near = Math.max(first.step || 0, (first.max - first.min) / 200) / 2 + 1e-6, there = (s) => !!s && Math.abs(s.value - goal) <= near;
  if (there(first)) return { value: tidy(first.value), was: tidy(first.value), exact: true };
  await allow();
  if (signal.aborted) throw new Aborted();
  let now = await tell(goal);
  input.mark?.();
  uia.seen = null;
  if (!there(now) && Math.abs((now?.value ?? first.value) - first.value) <= near) {
    // It did not move from the inside, so by hand, looking after each few steps.
    await focus();
    now = (await tell()) || first;
    let step = 0;
    for (let i = 0, end = Date.now() + MOST_MS; i < PRESSES && !there(now) && Date.now() < end; ) {
      const far = goal - now.value, times = step ? clamp(Math.floor(Math.abs(far) / step), 1, 8) : 1, was = now.value;
      await input.taps(far > 0 ? 'right' : 'left', times, signal);
      i += times;
      await sleep(40);
      now = (await tell()) || now;
      if (signal.aborted) throw new Aborted();
      const moved = Math.abs(now.value - was);
      if (!moved) break;
      step = moved / times;
      if (Math.sign(goal - now.value) !== Math.sign(far) && step >= Math.abs(goal - now.value)) break; // a step takes it past
    }
  }
  return { value: tidy(now?.value ?? first.value), was: tidy(first.value), exact: there(now) };
}

module.exports = { setSlider, placeOf };
