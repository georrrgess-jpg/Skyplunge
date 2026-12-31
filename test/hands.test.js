'use strict';
// Dragging, held keys, hovering, setting, typing and nearly right names on awkward screens. The screens are in hands-world.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { cases, play } = require('./hands-world');
const { parseLine } = require('../src/main/parser');

const DONE = ['drag', 'several', 'hover', 'press', 'aim', 'typing', 'set'];
for (const group of DONE) {
  test(`the hands: ${group}`, async (t) => {
    for (const c of cases.filter((k) => k.group === group)) {
      const { res, r } = await play(t, c);
      assert.equal(res, 'hit', `${c.name}: did [${r.log.join(', ')}], set off [${r.hits.join(', ')}], told ${r.told.slice(-900)}`);
    }
  });
}

test('a key that is held is never lost, wherever it is written, and a name with a plus stays a name', () => {
  for (const line of ['click #3 +ctrl', 'click +ctrl #3', 'press #3 +ctrl', 'click +ctrl a.docx', 'click a.docx +ctrl', 'click a.docx with ctrl held', 'click 10 20 +ctrl a.docx', 'click +ctrl 10 20 a.docx', 'drag a.docx to Archive +ctrl', 'drag 10 20 30 40 +ctrl a to b']) assert.deepEqual(parseLine(line).mods, ['ctrl'], line);
  assert.deepEqual(parseLine('double Report +ctrl +shift').mods, ['ctrl', 'shift']);
  for (const name of ['Google +1', 'C++', '+ Add file', 'Work with Windows']) assert.deepEqual(parseLine(`click ${name}`), { op: 'press', names: [name], how: 'click' }, name);
});

test('a drag has two ends, each by position, number or name', () => {
  assert.deepEqual(parseLine('drag 10 20 30 40 Card to Done'), { op: 'drag', x: 10, y: 20, x2: 30, y2: 40, label: 'Card to Done', mods: [] });
  assert.deepEqual(parseLine('drag Letter to landlord.docx to Archive').ways[0], { from: { name: 'Letter to landlord.docx' }, to: { name: 'Archive' } });
  assert.deepEqual(parseLine('drag #3 to #5').ways, [{ from: { id: 3, name: '#3' }, to: { id: 5, name: '#5' } }]);
  assert.deepEqual(parseLine('drag 10 20 to Archive').ways, [{ from: { x: 10, y: 20 }, to: { name: 'Archive' } }]);
  assert.equal(parseLine('drag Paint fence above Buy wood').ways[0].edge, 'above');
  assert.throws(() => parseLine('drag Offer.pdf'), /two ends/);
});

test('the wheel turns over what is named, and a plain direction is still the middle of the window', () => {
  const at = (line) => { const { names, id, amount } = parseLine(line); return [id || names?.[0], amount]; };
  assert.deepEqual(at('scroll in Messages 5'), ['Messages', 5]);
  assert.deepEqual(at('scroll down 5 in the Messages'), ['Messages', 5]);
  assert.deepEqual(at('scroll #4 up 3'), [4, -3]);
  assert.deepEqual(at('scroll down 5'), [undefined, 5]);
  assert.deepEqual(at('scroll in the page'), [undefined, 5]);
});

test('what a box makes of a text by itself is told from a text that is cut short', () => {
  const { asTyped } = require('../src/main/as-typed');
  for (const [value, want] of [['(555) 123-4567', '5551234567'], ['1,250', '1250.00'], ['14/03/1990', '14.3.1990'], ['the cat', 'teh cat'], ['I don’t', 'i dont'], ['', 'sam@example.com'], ['tom@example.com', 'anna@example.com, tom@example.com'], ['“Yes”', '"yes"'], ['Berlin Hbf', 'berlin']]) assert.ok(asTyped(value, want), `${want} -> ${value}`);
  for (const [value, want] of [['Constant', 'Constantinople'], ['Halo Anna', 'Hallo Anna'], ['99', '1000'], ['See you at 5', 'See you at 15'], ['transfer 100 to tom', 'transfer 1000 to tom'], ['Meet on', 'Meet on Tuesday at noon'], ['now', 'not now']]) assert.ok(!asTyped(value, want), `${want} -> ${value}`);
  assert.ok(asTyped('wait until noon', 'wait untill noon', { stood: true }));
});

test('a piece of a message never ends with its line break', () => {
  const { LineStream } = require('../src/main/parser');
  const lines = [], text = 'type Hello everybody and thanks for coming\\n and a second line that is rather long\\n';
  const s = new LineStream((l) => lines.push(l));
  for (const c of text) s.push(c);
  s.push('\n'); s.end?.();
  assert.ok(lines.length > 1 && lines.slice(0, -1).every((l) => !/\\n$/.test(l)), JSON.stringify(lines));
  assert.equal(lines.map((l) => l.replace(/^type /, '')).join(''), text.slice(5));
});

test('names that are nearly right, and those that are something else', () => {
  const { almost } = require('../src/main/almost');
  const find = (said, ...names) => almost(names.map((name, i) => ({ name, type: 50000, x: i * 100, y: 10, w: 50, h: 20 })), [said], { close: true });
  const hit = (r) => r?.name ?? r?.item?.name ?? r?.r?.name ?? null;
  assert.equal(hit(find('Contiune', 'Continue', 'Back')), 'Continue');
  for (const [said, name] of [['Contract', 'Contact'], ['Upload', 'Unload'], ['Delete', 'Löschen'], ['Send', 'Senden']]) assert.equal(hit(find(said, name, 'Help')), null, said);
});

test('a place on a slider, as people say it', () => {
  const { placeOf } = require('../src/main/slider');
  const pc = { value: 75, min: 0, max: 100 }, one = { value: 0.8, min: 0, max: 1 }, temp = { value: 0, min: -20, max: 20 };
  assert.deepEqual(['40', '40%', '40 percent', 'max', 'half', '+10', '-10', '400', 'loud'].map((t) => placeOf(t, pc)), [40, 40, 40, 100, 50, 85, 65, null, null]);
  assert.deepEqual(['40%', '40', '0.4', '1', 'min'].map((t) => placeOf(t, one)), [0.4, 0.4, 0.4, 1, 0]);
  assert.deepEqual(['-6', '6', '50%'].map((t) => placeOf(t, temp)), [-6, 6, 0]);
});

test('dates for boxes of their own', () => {
  const { readDate } = require('../src/main/form-parts');
  const say = (t, order = ['month', 'day', 'year']) => { const d = readDate(t, order); return d && `${d.day}.${d.month}.${d.year ?? ''}`; };
  assert.deepEqual(['14 March 1990', 'March 14, 1990', '14. März 1990', '1990-03-14', '3/14/1990', '14/3/1990', 'the 14th of March 1990', '3/4/1990'].map((t) => say(t)), [...Array(7).fill('14.3.1990'), '4.3.1990']);
  assert.equal(say('3/4/1990', ['day', 'month', 'year']), '3.4.1990');
  for (const t of ['tomorrow', '14', 'March', '45 March 1990', 'around 14 March 1990']) assert.equal(say(t), null, t);
});
