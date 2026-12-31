'use strict';
// The card of "Carry over" on the real bar, in Chromium without a network: six kinds of cards in four looks, narrow and at
// 200 %, by keyboard, with less motion, and that a correction is never a yes.
// BOB_CARRY_SHOTS=<folder> keeps a picture of each.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./ui-browser');
const { look, settle, faint, nameless } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { cards, put, recount } = require('./carry-over/cards');

let browser, reader;
test.before(async () => { browser = launch(); reader = await browser.page(); });
test.after(() => browser.close());

const QUESTION = { sure: 'I read an invoice from Harbour Print: 226.10 euros, 14 March. Shall I put it in Expenses, below row 5?', dates: 'There are three dates on the picture. Shall I put them in your calendar?', twin: 'This one is in row 5 already. Add it anyway?' };

async function open(t, { width = 620, height = 560, size = 100, theme = 'dark', motion = 'less' } = {}) {
  const p = await browser.page(t);
  const ease = easeOf({ textSize: size, motion, contrast: theme === 'high' ? 'high' : 'auto' });
  await p.open('island', width, height, (ease) => {
    const listeners = {};
    window.actions = [];
    window.tell = (channel, data) => (listeners[channel] || []).forEach((fn) => fn(data));
    window.bobApi = { ease, on(channel, fn) { (listeners[channel] ||= []).push(fn); }, send(channel, data) {
      if (channel === 'island:ready') window.ready = true;
      else if (channel === 'island:rect') window.area = data;
      else if (channel === 'island:keys') { actions.push([channel]); if (window.keyed) tell('mode', { ...mode, typing: (mode.typing = !mode.typing) }); }
      else if (channel !== 'island:shows') actions.push([channel, data]);
    } };
  }, ease);
  await p.evaluate(async (theme) => {
    window.by = (id) => document.getElementById(id);
    window.mode = { typing: false, voice: true, muted: false };
    tell('settings', { accent: '#FFB020', shortcut: 'Control+Shift+Space', look: theme === 'light' ? 'light' : 'dark', sessionSaver: true });
    tell('mode', mode);
    tell('state', { state: 'ready' });
    await document.fonts.ready;
  }, theme);
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}
async function ask(p, card, question = QUESTION.sure) {
  await p.evaluate(([card, question]) => {
    window.card = card;
    tell('approval', { id: 'a1', question, risk: { level: 'ok', kind: 'change', reason: '' }, at: Date.now() });
    tell('state', { state: 'asking' });
    tell('carry', card);
  }, [card, question]);
  await settle(p);
}
/** Nothing unnamed, too small, cut off or faint; both answers inside of the area that takes clicks. */
async function fine(p, name, least = 4.5) {
  await settle(p);
  assert.deepEqual((await nameless(p)).bad, [], name);
  const seen = await p.evaluate(look);
  assert.deepEqual([seen.small, seen.cut], [[], []], name);
  assert.deepEqual(await faint(p, reader, seen.words, least), [], name);
  assert.deepEqual(await p.evaluate(() => ['yes', 'no'].filter((id) => {
    const el = document.querySelector(`#approval .row .${id}`), r = el.getBoundingClientRect();
    return !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) || r.bottom > area.y + area.height || r.bottom > innerHeight || r.right > innerWidth;
  })), [], `${name}: the answers`);
  if (process.env.BOB_CARRY_SHOTS) fs.writeFileSync(path.join(process.env.BOB_CARRY_SHOTS, `bar-${name}.png`), await p.screenshot());
}
const words = (p, selector) => p.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent.trim()), selector);

for (const [look, least] of [['dark', 4.5], ['light', 4.5], ['high', 7]]) test(`every kind of card, ${look}`, async (t) => {
  const p = await open(t, { theme: look });
  for (const [name, card] of Object.entries(cards())) {
    if (name === 'wrong') continue;
    await ask(p, card, QUESTION[name] || QUESTION.sure);
    await fine(p, `${name}-${look}`, least);
  }
});

test('narrow, and with text at 200 %', async (t) => {
  for (const [how, more] of [['narrow', { width: 380 }], ['large', { width: 620, height: 760, size: 200 }]]) {
    const p = await open(t, more);
    for (const name of ['doubt', 'dates', 'long']) {
      await ask(p, cards()[name], QUESTION[name] || QUESTION.sure);
      await fine(p, `${name}-${how}`);
    }
  }
});

const sent = (p) => p.evaluate(() => actions.splice(0));
const press = (p, name) => p.evaluate((name) => {
  const el = [...document.querySelectorAll('#approval button, #approval input[type=checkbox]')].find((b) => (b.getAttribute('aria-label') || b.innerText || b.closest('label')?.textContent || '').trim().startsWith(name) || b.closest('label')?.textContent.startsWith(name));
  if (!el) throw Error('No button ' + name);
  el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); // as by a mouse: keys have to wait a second before they answer
}, name);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('a value is put right in its place, and only the main process is told', async (t) => {
  const p = await open(t);
  await p.evaluate(() => (window.keyed = true));
  const card = cards().sure;
  await ask(p, card);
  assert.equal(await p.evaluate(() => by('yes').innerText.trim()), 'Put them in');
  await press(p, 'Total: 226.10 EUR');
  await p.waitFor(() => document.activeElement?.matches('.cc-input'));
  await wait(120);
  assert.equal(await p.evaluate(() => document.activeElement.ariaLabel), 'Total', 'the text field of the bar did not take the keyboard back');
  assert.deepEqual(await sent(p), [['island:keys']], 'the keyboard is asked for once');
  assert.deepEqual(await p.evaluate(() => [getSelection().toString(), by('yes').innerText.trim()]), ['226.10 EUR', 'Put them in']);
  // Whatever comes meanwhile waits until the box is closed.
  put(card, 'VAT', { show: '36.00 EUR' });
  await p.evaluate((c) => tell('carry', c), card);
  assert.ok((await words(p, '.cc-show')).includes('36.10 EUR'));
  await p.type('228,10');
  assert.equal(await p.evaluate(() => by('yes').innerText.trim()), 'Keep it');
  await fine(p, 'edit-dark');
  // The yes keeps what is typed and does not answer.
  await press(p, 'Keep it');
  assert.deepEqual(await sent(p), [['island:carry', { act: 'set', key: 'c6', text: '228,10', id: 'r1' }]]);
  assert.deepEqual(await p.evaluate(() => [by('yes').innerText.trim(), document.querySelectorAll('.cc-input').length]), ['Put them in', 0]);
  put(card, 'Total', { show: '228.10 EUR', by: 'you', quote: '', where: '' });
  await p.evaluate((c) => tell('carry', c), card);
  await settle(p);
  assert.ok((await words(p, '.cc-show')).includes('228.10 EUR') && (await words(p, '.cc-show')).includes('36.00 EUR'));
  assert.ok((await words(p, '.cc-from')).includes('You set it'));
  await p.waitFor(() => actions.length);
  assert.deepEqual(await sent(p), [['island:keys']], 'and the keyboard is given back');
  await press(p, 'Put them in');
  assert.deepEqual((await sent(p)).map((a) => a[0]), ['island:answer'], 'now it is a yes');
});

test('Enter, Escape, an empty box, and what cannot be read', async (t) => {
  const p = await open(t), card = cards().sure;
  await p.evaluate(() => (window.keyed = true));
  await ask(p, card);
  const edit = async (name, text) => {
    await press(p, name);
    await p.waitFor(() => document.activeElement?.matches('.cc-input'));
    if (text === '') await p.evaluate(() => { document.activeElement.value = ''; document.activeElement.dispatchEvent(new Event('input', { bubbles: true })); });
    else if (text) await p.type(text);
    await sent(p);
  };
  await edit('Date', 'nonsense');
  await p.keyboard.press('Escape');
  assert.deepEqual([await sent(p), (await words(p, '.cc-show'))[0], await p.evaluate(() => !!by('approval').offsetParent)], [[], '14.03.2026', true], 'Escape closes the box and nothing else');
  await edit('Date', '');
  await p.keyboard.press('Enter');
  assert.deepEqual((await sent(p)).filter((a) => a[0] !== 'island:keys'), [['island:carry', { act: 'clear', key: 'c1', id: 'r1' }]]);
  await p.evaluate((c) => tell('carry', c), card);
  await wait(50);
  await edit('Date', 'next moonday');
  await p.keyboard.press('Enter');
  await p.evaluate((c) => tell('carry', { ...c, said: 'That is no date that I can read.' }), card);
  await p.waitFor(() => document.activeElement?.matches('.cc-input'));
  assert.deepEqual(await p.evaluate(() => [document.activeElement.value, document.activeElement.getAttribute('aria-invalid'), document.querySelector('.cc-no').textContent]), ['next moonday', 'true', 'That is no date that I can read.']);
  await fine(p, 'refused-dark');
  // Without any answer the box is there again as well.
  await p.keyboard.press('Enter');
  await wait(1700);
  assert.equal(await p.evaluate(() => document.querySelector('.cc-no')?.textContent), 'I can’t read that as a date.');
});

test('two readings of a date, a row that stays out, the other ways and the way to the page', async (t) => {
  const p = await open(t), all = cards();
  await ask(p, all.doubt);
  await press(p, '04.03.2026');
  assert.deepEqual(await sent(p), [['island:carry', { act: 'pick', key: 'c1', n: 2, id: 'r1' }]]);
  put(all.doubt, 'Date', { state: 'sure', show: '04.03.2026', options: [], why: '', by: 'you' });
  await p.evaluate((c) => tell('carry', c), recount(all.doubt));
  await settle(p);
  assert.equal(await p.evaluate(() => document.querySelectorAll('.cc-box[data-state=doubt]').length), 1);
  await press(p, '3 lines went to OpenAI');
  assert.deepEqual(await sent(p), [['island:home', 'carry-over']]);

  await ask(p, all.dates, QUESTION.dates);
  assert.deepEqual(await words(p, '.cc-line b'), ['Practice, hall 2', 'Home game against Northwick', 'Team dinner']);
  await press(p, 'Team dinner');
  assert.deepEqual(await sent(p), [['island:carry', { act: 'row', id: 'd2', on: false }]]);

  await ask(p, all.twin, QUESTION.twin);
  assert.equal(await p.evaluate(() => by('yes').innerText.trim()), 'Add it');
  assert.equal(await p.evaluate(() => by('no').innerText.trim()), 'Leave it out');
  assert.ok(await p.evaluate(() => document.querySelector('.cc-others').getBoundingClientRect().bottom <= document.querySelector('.cc-box').getBoundingClientRect().top), 'the row that it is about can be seen without scrolling');
  for (const [name, change] of [['Show row 5', { act: 'show', at: 5 }]]) {
    await press(p, name);
    assert.deepEqual(await sent(p), [['island:carry', change]]);
  }

  await ask(p, all.long);
  assert.equal((await words(p, '.cc-box')).length, 6);
  assert.deepEqual(await words(p, '.cc-more button'), ['and 2 more, all sure']);
  assert.deepEqual(await words(p, '.cc-rest > span'), ['Yours: Card number, Signature.', 'Empty: Purpose of the purchase.']);
  await press(p, 'and 2 more');
  assert.deepEqual(await sent(p), [['island:home', 'carry-over']]);
});

test('nothing in a card is read as markup, and it goes with its question', async (t) => {
  const p = await open(t), card = cards().sure, evil = '<img src=x onerror=boom()><b>1</b>';
  put(card, 'Total', { show: evil, quote: evil, label: evil });
  Object.assign(card, { title: `${evil} → ${evil}`, place: evil, note: evil });
  await ask(p, card);
  assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('.cc img, .cc-show b').length, document.querySelector('.cc').innerText.includes('<img src=x')]), [0, true]);
  await p.evaluate(() => { tell('approval', null); tell('carry', null); tell('state', { state: 'ready' }); });
  await wait(420);
  assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('.cc, .cc-yes').length, by('approval').className]), [0, 'approval']);
  // An ordinary question after it has its own words again.
  await p.evaluate(() => { tell('approval', { id: 'b', question: 'Shall I delete the draft?', at: Date.now() }); tell('state', { state: 'asking' }); });
  await settle(p);
  assert.doesNotMatch(await p.evaluate(() => by('yes').innerText), /Put them in|^\s*$/);
  // The next question may come in the same moment. It never stands over the card of the one before.
  await ask(p, cards().sure);
  assert.equal(await p.evaluate(() => {
    tell('approval', null);
    tell('approval', { id: 'c', question: 'Shall I send the mail?', at: Date.now() });
    return document.querySelectorAll('.cc, .cc-yes').length;
  }), 0);
  // The account changes: everything is gone at once.
  await ask(p, cards().sure);
  await p.evaluate(() => tell('account-changed'));
  assert.equal(await p.evaluate(() => document.querySelectorAll('.cc').length), 0);
});

test('with all motion: a press counts in the first frame, and nothing moves once it is still', async (t) => {
  const p = await open(t, { motion: 'full' }), card = cards().doubt;
  const got = await p.evaluate(async (card) => {
    tell('approval', { id: 'a1', question: 'Shall I put it in Expenses?', at: Date.now() });
    tell('state', { state: 'asking' });
    tell('carry', card);
    await new Promise(requestAnimationFrame);
    [...document.querySelectorAll('.cc-option')].find((b) => b.textContent === '03.04.2026').click();
    return actions.splice(0);
  }, card);
  assert.deepEqual(got, [['island:carry', { act: 'pick', key: 'c1', n: 1, id: 'r1' }]]);
  put(card, 'Date', { state: 'sure', show: '03.04.2026', options: [], why: '' });
  put(card, 'Category', { state: 'sure', show: 'Office', why: '', by: 'you' });
  await p.evaluate((c) => tell('carry', c), card);
  await settle(p);
  await wait(100);
  assert.deepEqual(await p.evaluate(() => document.querySelector('.cc').getAnimations({ subtree: true }).length), 0);
  assert.deepEqual((await words(p, '.cc-label')).slice(0, 3), ['Date', 'Supplier', 'Invoice no.'], 'in the order of the target, once nothing is open');
});

test('the card says that a value can be pressed or said again, with a field of its own', async (t) => {
  const p = await open(t, {}), tip = () => p.evaluate(() => { const e = document.querySelector('.cc-tip'); return e.hidden ? '' : e.textContent; });
  await ask(p, cards().sure, QUESTION.sure);
  assert.match(await tip(), /^Something wrong\? Press it, or say “the (net|total) is 230”\.$/);
  await ask(p, cards().dates, QUESTION.dates || QUESTION.sure);
  assert.equal(await tip(), '', 'a list has a line for each, and its values are on the page');
});
