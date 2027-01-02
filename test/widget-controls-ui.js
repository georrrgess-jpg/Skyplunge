// Widget keyboard mode on a synthetic desktop. No system keyboard hooks or user notes.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { COLOURS, FONTS, WINDOWS } = require('../src/main/widgets/look');

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());

async function open(t) {
  const p = await browser.page(t);
  await p.open('widgets', 1100, 720, (themes) => {
    const events = {};
    window.sent = [];
    window.emit = (key, data) => events['widgets:' + key](data);
    window.bobApi = {
      ease: { text: 2, motion: 'less', contrast: 'high' },
      on: (name, fn) => { events[name] = fn; },
      send(name, data) {
        if (name === 'widgets:ready') {
          emit('env', { themes, h12: true });
          window.ready = true;
        }
        if (name === 'widgets:act' || name === 'widgets:type') sent.push(data);
      },
    };
    window.show = (font = '') => emit('list', { items: [{
      id: 'a', title: 'Travel', kind: 'note', folded: false, data: { text: 'Leave at noon' }, fit: { width: 208 },
      look: { size: 'm', colour: '#115599', paper: '', font }, place: { x: 16, y: 16, h: 'l', v: 't' },
    }] });
  }, { colours: COLOURS, fonts: FONTS, windows: WINDOWS });
  await p.evaluate(() => { show(); emit('keys'); });
  await p.waitFor(() => document.activeElement.matches('.w-head') && !document.querySelector('.coming'));
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}

test('F2 renames the focused widget, Escape cancels, and the hidden Undo button is skipped', async (t) => {
  const p = await open(t);
  await p.keyboard.press('F2');
  assert.equal(await p.evaluate(() => document.activeElement.matches('input.w-title')), true);
  await p.type('Draft');
  await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(() => [document.activeElement.matches('.w-head'), sent.filter((d) => d.act)]), [true, []]);
  await p.keyboard.press('F2');
  await p.type('Itinerary');
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => sent.filter((d) => d.act)), [{ act: 'title', id: 'a', title: 'Itinerary' }]);
  await p.evaluate(() => document.querySelector('#back button').focus());
  assert.equal(await p.evaluate(() => document.activeElement.matches('.w-head')), true);
});

test('Custom colours and Windows fonts remain keyboard reachable, with Escape back to the opener', async (t) => {
  const p = await open(t);
  await p.keyboard.press('Tab');
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => document.querySelectorAll('.w-swatches [tabindex="0"]').length), 1);
  await p.evaluate(() => [...document.querySelectorAll('.w-look button')].find((b) => b.textContent === 'More fonts').focus());
  await p.keyboard.press('Enter');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.matches('.w-more button')), true);
  await p.keyboard.press('ArrowDown');
  assert.equal(await p.evaluate(() => sent.at(-1)?.look?.font), 'own:' + WINDOWS[1]);
  await p.evaluate((font) => show('own:' + font), WINDOWS[1]);
  assert.equal(await p.evaluate(() => document.querySelectorAll('.w-fonts:not(.w-more) [tabindex="0"]').length), 1);
  await p.keyboard.press('Escape');
  // What is on its way out is a copy in a layer of its own, and not the sheet.
  assert.deepEqual(await p.evaluate(() => [!!document.querySelector('.w > .w-look'), document.activeElement.matches('.w-paint'), sent.some((d) => d.on === false)]), [false, true, false]);
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => sent.at(-1).on), false);
});

test('The appearance controls fit a narrow widget at 200% and remain visible when the pointer leaves', async (t) => {
  const p = await open(t);
  await p.keyboard.press('Tab');
  await p.evaluate(() => emit('hover', false));
  assert.equal(await p.evaluate(() => document.activeElement.matches('.w-paint') && document.activeElement.checkVisibility()), true);
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => {
    const sheet = document.querySelector('.w-look');
    return [sheet.checkVisibility(), sheet.scrollWidth <= sheet.clientWidth + 1, sheet.getBoundingClientRect().bottom <= innerHeight];
  }), [true, true, true]);
});

test('dragged by its head a widget stays where it was let go, and a click moves nothing', async (t) => {
  const p = await open(t), cdp = await p.context().newCDPSession(p);
  const mouse = (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  await p.evaluate(() => { const { send } = bobApi; window.moves = []; bobApi.send = (name, data) => { if (/:(?:grab|drop|let)$/.test(name)) moves.push([name.slice(8), data]); return send(name, data); }; });
  const drag = async (select, dx, dy) => {
    const [x, y] = await p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, select);
    await mouse('mousePressed', x, y);
    for (let i = 1; i <= 6; i++) await mouse('mouseMoved', x + (dx * i) / 6, y + (dy * i) / 6);
    await mouse('mouseReleased', x + dx, y + dy);
  };
  const at = () => p.evaluate(() => { const r = document.querySelector('.w').getBoundingClientRect(); return [r.x, r.y]; }), was = await at();
  await drag('.w-title', 300, 180);
  await p.waitFor(() => moves.length > 1);
  const [, [name, put]] = await p.evaluate(() => moves);
  assert.equal(name, 'drop', 'its place is told, or the next change would bring it back');
  assert.ok(put.x > was[0] + 200 && put.y > was[1] + 100, JSON.stringify(put));
  assert.equal(put.id, 'a');
  await p.evaluate(() => { moves.length = 0; });
  await drag('.w-title', 1, 1);
  await p.waitFor(() => moves.length > 1);
  assert.deepEqual(await p.evaluate(() => moves.map((m) => m[0])), ['grab', 'let'], 'a click has moved nothing');
});
