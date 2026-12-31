'use strict';
// Real renderer and font files, with synthetic steps over a blank offline surface.
// Capture card text in drawing coordinates to check wrapping without a golden font.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');

function bridge() {
  const handlers = {};
  window.emit = (name, data) => handlers[name]?.forEach((fn) => fn(data));
  window.sent = [];
  window.bobApi = {
    ease: { motion: 'less', text: 1 },
    on: (name, fn) => (handlers[name] ||= []).push(fn),
    send(name, data) {
      if (name === 'overlay:ready' || name === 'canvas:ready') window.ready = true;
      if (name === 'canvas:play') window.sent.push(data);
    },
  };
}

async function open(t, file, w, h) {
  const browser = launch();
  const page = await browser.page(t);
  t.after(() => browser.close());
  await page.open(file, w, h, bridge);
  await page.evaluate(() => emit('settings', { accent: '#FFB020', look: 'light', inkSize: 21 }));
  return page;
}

test('Here wraps long identifiers, announces the full text and only offers keys that were registered', async (t) => {
  const page = await open(t, 'overlay', 385, 576);
  const result = await page.evaluate(async () => {
    emit('ease', { text: 2, typeface: 'easy', contrast: 'high' });
    const text = 'The file CustomerNotificationCompressionStrategyConfigurationBuilder sets a limit on how many messages can be sent every minute so alerts stay readable.';
    const data = { op: 'here', n: 2, total: 8, mode: 'why', text, box: { x: 60, y: 42, w: 140, h: 42 },
      mark: 'ring', also: [], keys: ['Left', 'Right', 'Up', 'Down', 'Escape'] };
    emit('draw', data);
    await document.fonts.ready;
    const canvas = document.querySelector('#here'), before = canvas.getAttribute('aria-label');
    const rows = [], original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (words, x, y, limit) {
      const point = this.getTransform().transformPoint({ x, y }), width = this.measureText(words).width;
      const left = this.textAlign === 'center' ? point.x - width / 2 : point.x;
      rows.push({ words, left, right: left + width, y: point.y, stretched: limit != null });
      return original.call(this, words, x, y);
    };
    // The subject moved. Only its placement should change.
    emit('draw', { ...data, box: { ...data.box, x: 102 } });
    const clipped = rows.filter((row) => row.left < 0 || row.right > innerWidth || row.y < 0 || row.y > innerHeight || row.stretched);
    const spoken = rows.slice(1, rows.findIndex((r) => r.words === '←')).map((row) => row.words).join('');
    rows.length = 0;
    emit('draw', { ...data, mode: 'simpler', keys: ['Right'] });
    return { before, after: canvas.getAttribute('aria-label'), clipped, text, spoken, hints: rows.map((r) => r.words),
      animations: canvas.getAnimations().length, pointer: getComputedStyle(canvas).pointerEvents };
  });
  assert.deepEqual(result.clipped, []);
  assert.equal(result.spoken.replace(/\s/g, ''), result.text.replace(/\s/g, ''));
  assert.ok(result.before.includes(result.text));
  assert.match(result.before, /Escape for Clear/);
  assert.match(result.after, /Simpler.+Say/);
  assert.ok(result.hints.some((s) => s.startsWith('Say ')));
  assert.ok(!result.hints.includes('Esc'));
  assert.equal(result.animations, 0);
  assert.equal(result.pointer, 'none');
  assert.deepEqual(page.errors, []);
});

test('Show Me keeps a keyboard chord on screen at 200% and stops the pointer on a live motion change', async (t) => {
  const page = await open(t, 'overlay', 385, 576);
  const result = await page.evaluate(async () => {
    const guide = (data) => emit('draw', { op: 'spot', ...data });
    emit('ease', { motion: 'auto' });
    guide({ n: 1, total: 4, act: 'click', label: 'Open search', x: 30, y: 92, w: 120, h: 36 });
    guide({ n: 2, total: 4, act: 'click', label: 'Open search', x: 166, y: 123, w: 120, h: 36 });
    emit('ease', { motion: 'less', contrast: 'high', typeface: 'easy', text: 2 });
    const note = document.querySelector('#note'), spot = document.querySelector('#spot');
    const animations = [...document.querySelectorAll('.guide')].flatMap((e) => e.getAnimations({ subtree: true })).length;
    const target = spot.getBoundingClientRect();
    guide({ n: 3, total: 4, act: 'press', keys: ['ctrl', 'shift', 'enter'], label: 'Open the search box' });
    await document.fonts.ready;
    const box = note.getBoundingClientRect(), chord = [...note.querySelectorAll('kbd')].map((k) => k.textContent);
    const steps = [...note.querySelectorAll('.road i')].map((i) => i.className.replace('ground', '').trim());
    const visible = box.top >= 0 && box.left >= 0 && box.bottom <= innerHeight && box.right <= innerWidth;
    const quiet = document.querySelectorAll('.guide.veil').length === 0 && getComputedStyle(note).pointerEvents === 'none';
    const status = note.getAttribute('role'), side = note.dataset.side;
    guide({ off: true });
    return { chord, steps, side, visible, quiet, animations, status, hidden: note.getAttribute('aria-hidden'),
      target: [target.x + target.width / 2, target.y + target.height / 2] };
  });
  assert.deepEqual(result, { chord: ['Ctrl', 'Shift', 'Enter'], steps: ['past', 'past', 'now', ''], side: 'alone', visible: true,
    quiet: true, animations: 0, status: 'status', hidden: 'true', target: [226, 141] });
  assert.deepEqual(page.errors, []);
});

test('the board names each step, updates the active one and keeps keyboard navigation in the step menu', async (t) => {
  const page = await open(t, 'canvas', 1150, 690);
  const result = await page.evaluate(async () => {
    emit('canvas:show', { id: 'demo', kind: 'diagram', title: 'Solar power', room: {}, actions: [], talks: true,
      waiting: { title: 'Following the sunlight', size: [960, 420] } });
    const s = { id: 'demo', n: 4, title: 'Solar power', titles: ['The sun', 'The cell', 'Power for the home', 'Storage'],
      level: 2, live: true, text: 'The inverter changes direct current into alternating current.', terms: [{ of: 'inverter', text: 'A converter.' }],
      speed: 1, playing: false, at: 2200, ms: 6000 };
    emit('canvas:talk', { ...s, i: 1 });
    emit('canvas:talk', { ...s, i: 2 });
    await document.fonts.ready;
    const buttons = [...document.querySelectorAll('.beads [aria-current=step]')];
    document.querySelector('button.where').click();
    return [buttons.map((button) => button.getAttribute('aria-label')), document.activeElement.textContent,
      getComputedStyle(document.querySelector('.said')).scrollBehavior];
  });
  assert.deepEqual(result, [['Step 3: Power for the home'], '3Power for the home', 'auto']);
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), '4Storage');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.matches('.where[aria-expanded=false]')), true);
  assert.deepEqual(page.errors, []);
});
