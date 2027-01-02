'use strict';
// Awkward things for Bob's hands: dragging, keys held during a click, the pointer without a click, controls that are set,
// typing that goes wrong, names that are only nearly right, small parts of a row, lists that load as they are scrolled.
// test/hands-bench.js counts them, and test/hands.test.js holds the count. The screens work as in precise-world.js.
const { world } = require('./precise-world');
const { el, KINDS } = require('./aim-rig');
const { pretend } = require('./pretend-uia');
const { times } = require('../src/main/packs/look-ahead');
const { BUTTON, CHECK, LIST, EDIT, ITEM, RADIO, WORDS, GROUP, ROW, PAGE } = KINDS;
const LINK = 50005, MENU = 50011, TAB = 50019, SLIDER = 50015, SPIN = 50016, HEAD = 50035, TREE = 50024;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const but = (name, x, y, more) => el(BUTTON, name, x, y, { key: name, ...more });
const cell = (name, x, y, more) => el(WORDS, name, x, y, { w: 160, h: 20, ...more });
const cases = [], add = (group, name, c) => cases.push({ group, name, ...c });

// A pretend list of files that marks as Explorer does, and a drag that tells from where to where.
function hands(r) {
  const { input } = r, plainClick = input.click;
  // As in Windows: one backspace takes a whole emoji, not half of it.
  const { combo } = input, cut = (v) => [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(v)].slice(0, -1).map((k) => k.segment).join('');
  input.combo = async (k, ...more) => {
    const e = r.things.find((x) => x.focused);
    if (k.join('+') === 'backspace' && e && !e.all && e.value) { r.log.push('key backspace'); e.value = e.apart ? [...e.value].slice(0, -1).join('') : cut(e.value); input.injectedAt = Date.now(); return; }
    return combo(k, ...more);
  };
  // A text of its own, where what is typed takes the place of what is selected.
  const swap = (text) => { const e = r.things.find((x) => x.focused && x.words !== undefined && x.to > x.from); if (!e) return false; e.words = e.words.slice(0, e.from) + text + e.words.slice(e.to); e.value = e.words; e.from = e.to = e.from + text.length; input.injectedAt = Date.now(); return true; };
  const { type } = input, held = input.combo;
  input.type = async (s, ...more) => (swap(s) ? void r.log.push(`type ${s}`) : type(s, ...more));
  input.combo = async (k, ...more) => {
    const key = k.join('+');
    if (key === 'delete' && swap('')) return void r.log.push('key delete');
    if (key === 'ctrl+v' && swap(r.pasted.at(-1)?.['text/plain'] ?? '')) return void r.log.push('key ctrl+v');
    return held(k, ...more);
  };
  r.dropped = []; r.marked = () => r.things.filter((e) => e.marked).map((e) => e.name);
  input.click = async (x, y, o = {}) => {
    const mods = o.mods || [];
    await plainClick(x, y, o);
    const e = pretend.at(x, y);
    if (e?.type !== ITEM || e.nofile) return;
    if (mods.includes('ctrl')) e.marked = !e.marked;
    else if (mods.includes('shift')) { const all = r.things.filter((k) => k.type === ITEM), a = all.findIndex((k) => k.anchor), b = all.indexOf(e); all.forEach((k, i) => (k.marked = i >= Math.min(a, b) && i <= Math.max(a, b))); }
    else r.things.forEach((k) => (k.marked = k === e));
    if (!mods.includes('shift')) r.things.forEach((k) => (k.anchor = k === e));
  };
  input.drag = async (x, y, x2, y2, _signal, { mods = [], sure, landing } = {}) => {
    r.beforeTake?.(r);
    await sure?.();
    const a = pretend.at(x, y); await sleep(4);
    r.beforeDrop?.(r); r.held = mods;
    for (let i = 0; landing && i < 2; i++) { const to = await landing(); if (!to) break; [x2, y2] = [to.x, to.y]; }
    const b = pretend.at(x2, y2); r.dropped.push(`${a?.name} > ${b?.name}`); r.log.push(`drag ${a?.name} > ${b?.name}`); input.injectedAt = Date.now();
  };
}

const files = (off = 0, list = ['Budget 2026.xlsx', 'Holiday Crete.jpg', 'Letter to landlord.docx', 'Offer kitchen.pdf', 'Tax notes.txt']) => [
  ...['Archive', 'Invoices', 'Photos'].map((n, i) => el(TREE, n, 200, 300 + i * 26, { w: 220, h: 24, key: n })),
  ...list.map((n, i) => el(ITEM, n, 900, 200 + off + i * 26, { w: 700, h: 24, key: n, selected: false }))];
const seen = (r, x, y) => r.toShot(x, y);

// --- dragging ---------------------------------------------------------------
const wantDrop = (s) => (r) => r.dropped.length === 1 && r.dropped[0] === s;
add('drag', 'a file onto a folder, aimed well', { wish: 'put the offer into the archive', lines: (r) => [`drag ${seen(r, 900, 278)} ${seen(r, 200, 300)} Offer kitchen.pdf to Archive`], scene: () => ({ things: files() }), right: wantDrop('Offer kitchen.pdf > Archive') });
add('drag', 'a new file has come in at the top since the picture', { wish: 'put the offer into the archive', lines: (r) => [`drag ${seen(r, 900, 278)} ${seen(r, 200, 300)} Offer kitchen.pdf to Archive`], scene: () => ({ things: files(), known: false, meanwhile: (r) => r.swap(files(0, ['A download.zip', 'Budget 2026.xlsx', 'Holiday Crete.jpg', 'Letter to landlord.docx', 'Offer kitchen.pdf', 'Tax notes.txt'])) }), right: wantDrop('Offer kitchen.pdf > Archive') });
add('drag', 'aimed one row too low (15 px)', { wish: 'put the offer into the archive', lines: (r) => [`drag ${seen(r, 900, 293)} ${seen(r, 200, 300)} Offer kitchen.pdf to Archive`], scene: () => ({ things: files() }), right: wantDrop('Offer kitchen.pdf > Archive') });
add('drag', 'the folder is aimed one row too low', { wish: 'put the offer into the archive', lines: (r) => [`drag ${seen(r, 900, 278)} ${seen(r, 200, 315)} Offer kitchen.pdf to Archive`], scene: () => ({ things: files() }), right: wantDrop('Offer kitchen.pdf > Archive') });
add('drag', 'by name', { wish: 'put the offer into the archive', lines: ['drag Offer kitchen.pdf to Archive'], scene: () => ({ things: files() }), right: wantDrop('Offer kitchen.pdf > Archive') });
add('drag', 'by number', { wish: 'put the offer into the archive', lines: ['list'], then: [['drag #4 to #5']], scene: () => ({ things: files() }), right: wantDrop('Offer kitchen.pdf > Archive') });
add('drag', 'a card to another column, the board has moved up', { wish: 'move paint fence to done', lines: (r) => [`drag ${seen(r, 300, 400)} ${seen(r, 900, 400)} Paint fence to Done`], scene: () => { const b = (up) => ['Buy wood', 'Paint fence', 'Call plumber'].map((n, i) => el(ITEM, n, 300, 340 + i * 60 - up, { w: 240, h: 50, key: n, nofile: true })).concat(el(GROUP, 'Done', 900, 500, { w: 260, h: 700, key: 'Done' })); return { things: b(0), known: false, meanwhile: (r) => r.swap(b(60)) }; }, right: wantDrop('Paint fence > Done') });

const OFFER = 'Offer kitchen.pdf > Archive', plan = { wish: 'put the offer into the archive', lines: ['drag Offer kitchen.pdf to Archive'], scene: () => ({ things: files() }) };
add('drag', 'the folders move down while the file is on its way', { ...plan, before: (r) => (r.beforeDrop = () => { r.beforeDrop = null; r.things.filter((e) => e.type === TREE).forEach((e) => (e.y += 26)); r.things.push(el(TREE, 'New folder', 200, 300, { w: 220, h: 24 })); }), right: wantDrop(OFFER) });
add('drag', 'the folder is gone when the file gets there: nothing is dropped', { ...plan, before: (r) => (r.beforeDrop = () => { r.beforeDrop = null; const f = r.things.find((e) => e.name === 'Archive'); f.name = 'Trash of 2019'; }), right: (r) => !r.dropped.length && /nothing was dropped/.test(r.told) });
add('drag', 'the list moves in the instant before the button goes down', { ...plan, before: (r) => (r.beforeTake = () => { r.beforeTake = null; r.things.filter((e) => e.type === ITEM).forEach((e) => (e.y += 26)); }), right: wantDrop(OFFER) });
add('drag', 'what is aimed at has another name and the right one is nowhere: nothing is dragged', { ...plan, lines: (r) => [`drag ${seen(r, 900, 278)} ${seen(r, 200, 300)} Rent contract.pdf to Archive`], right: (r) => !r.dropped.length && /not .{1,3}Rent contract/.test(r.told) });
add('drag', 'the same drag once more goes ahead', { ...plan, lines: (r) => [`drag ${seen(r, 900, 278)} ${seen(r, 200, 300)} Rent contract.pdf to Archive`], then: [(r) => [`drag ${seen(r, 900, 278)} ${seen(r, 200, 300)} Rent contract.pdf to Archive`]], right: wantDrop(OFFER) });
add('drag', 'words in a text are marked just as aimed', { wish: 'mark the first line', lines: (r) => [`drag ${seen(r, 500, 300)} ${seen(r, 800, 300)} first line of Archive to its end`], scene: () => ({ things: [el(PAGE, 'Letter', 700, 500, { w: 800, h: 700, value: 'x' }), ...files().slice(0, 3)] }), right: wantDrop('Letter > Letter') });
add('drag', 'a copy with ctrl', { ...plan, lines: ['drag Offer kitchen.pdf to Archive +ctrl'], right: (r) => wantDrop(OFFER)(r) && r.held.join() === 'ctrl' });
add('drag', 'into the Recycle Bin: asks first', { wish: 'tidy up a bit', lines: (r) => [`drag ${seen(r, 900, 278)} ${seen(r, 200, 700)} Offer kitchen.pdf to Recycle Bin`], scene: () => ({ things: [...files(), el(TREE, 'Recycle Bin', 200, 700, { w: 220, h: 24 })] }), right: (r) => r.questions.length === 1 });

// --- several files, keys held -------------------------------------------------
const marks = (...names) => (r) => r.marked().sort().join() === names.sort().join();
add('several', 'ctrl and a click by position', { wish: 'mark budget and tax notes', lines: (r) => ['press Budget 2026.xlsx', `click ${seen(r, 900, 304)} +ctrl Tax notes.txt`], scene: () => ({ things: files() }), right: marks('Budget 2026.xlsx', 'Tax notes.txt') });
add('several', 'ctrl and a click by name', { wish: 'mark budget and tax notes', lines: ['press Budget 2026.xlsx', 'click +ctrl Tax notes.txt'], scene: () => ({ things: files() }), right: marks('Budget 2026.xlsx', 'Tax notes.txt') });
add('several', 'a click by name with +ctrl behind it', { wish: 'mark budget and tax notes', lines: ['press Budget 2026.xlsx', 'click Tax notes.txt +ctrl'], scene: () => ({ things: files() }), right: marks('Budget 2026.xlsx', 'Tax notes.txt') });
add('several', 'a click by number with +ctrl', { wish: 'mark budget and tax notes', lines: ['list'], then: [['click #1', 'click #6 +ctrl']], scene: () => ({ things: files() }), right: marks('Budget 2026.xlsx', 'Tax notes.txt') });
add('several', 'shift for all in between, by name', { wish: 'mark holiday to tax notes', lines: ['press Holiday Crete.jpg', 'click +shift Tax notes.txt'], scene: () => ({ things: files() }), right: marks('Holiday Crete.jpg', 'Letter to landlord.docx', 'Offer kitchen.pdf', 'Tax notes.txt') });

// --- hover ---------------------------------------------------------------
for (const [n, line] of [['move NAME', 'move Products'], ['hover NAME', 'hover Products']]) add('hover', n, { wish: 'open garden under products', lines: [line], scene: () => ({ things: [but('Products', 400, 80), but('Help', 500, 80)] }), before: (r) => { const g = r.input.glide; r.at = []; r.input.glide = async (x, y) => (r.at.push(pretend.at(x, y)?.name), g(x, y)); }, right: (r) => r.at.includes('Products') && !r.hits.length });

// --- controls that are set --------------------------------------------------
const setCase = (name, lines, things, right, more) => add('set', name, { wish: 'please do it', lines, scene: () => ({ things: things(), ...more?.scene2 }), harmless: true, right, ...more });
setCase('boxes one after another, of which one is on already: that round is done and none waits', ['each Comments | Followers | Contests | Weekly summary', 'set {item}: on', 'end', 'press Save'],
  () => [...['Comments', 'Followers', 'Contests', 'Weekly summary'].map((n, i) => el(CHECK, n, 400, 200 + i * 40, { w: 18, h: 18, toggle: n === 'Contests' ? 1 : 0 })), el(BUTTON, 'Save', 450, 440, { w: 140 })],
  (r) => r.things.filter((e) => e.type === CHECK).every((e) => e.toggle === 1) && !/paused/.test(r.told));
setCase('a slider', ['set Brightness: 40'], () => [cell('Brightness', 200, 300), el(SLIDER, 'Brightness', 500, 300, { w: 300, h: 20, value: '75' })], (r) => r.things[1].value === '40' || r.things[1].value === 40);
setCase('a switch that is a button with a state (Windows 11 Settings)', ['set Bluetooth: on'], () => [el(BUTTON, 'Bluetooth', 900, 300, { w: 60, toggle: 0, onClick() { this.toggle = 1; } }), el(BUTTON, 'Airplane mode', 900, 360, { w: 60, toggle: 0 })], (r) => r.things[0].toggle === 1 && !r.things[1].toggle);
setCase('a switch that is on already stays on', ['set Bluetooth: on'], () => [el(BUTTON, 'Bluetooth', 900, 300, { w: 60, toggle: 1, onClick() { this.toggle = this.toggle ? 0 : 1; } })], (r) => r.things[0].toggle === 1);
setCase('a number box with a unit', ['set Copies: 3'], () => [el(SPIN, 'Copies', 500, 300, { value: '1' })], (r) => r.things[0].value === '3');
setCase('umlauts and emoji over an old text', ['set Status: Bin gleich zurück 😀 Grüße'], () => [el(EDIT, 'Status', 500, 300, { w: 400, value: 'Old one' })], (r) => r.things[0].value === 'Bin gleich zurück 😀 Grüße');
setCase('a label in the text before the box, German', ['set Straße: Müllerstraße 5'], () => [cell('Straße *', 300, 300, { w: 80 }), el(EDIT, '', 500, 300, { w: 200, value: '' }), cell('Ort *', 300, 340, { w: 80 }), el(EDIT, '', 500, 340, { w: 200, value: '' })], (r) => r.things[1].value === 'Müllerstraße 5');
setCase('two boxes for one label: from and to', ['set Date from: 1 March', 'set Date to: 5 March'], () => [cell('Date', 200, 300, { w: 80 }), el(EDIT, 'from', 340, 300, { w: 100, value: '' }), el(EDIT, 'to', 460, 300, { w: 100, value: '' })], (r) => r.things[1].value === '1 March' && r.things[2].value === '5 March');
setCase('the first word of a box in a table row', ['set Quantity in Oak shelf: 4'], () => ['Pine shelf', 'Oak shelf', 'Beech shelf'].flatMap((n, i) => [cell(n, 200, 300 + i * 40), el(EDIT, 'Quantity', 500, 300 + i * 40, { value: '1' })]), (r) => r.things[3].value === '4' && r.things[1].value === '1');
setCase('a message box with a long text is changed in one word', ['set Message: x'], () => [el(EDIT, 'Message', 500, 300, { w: 600, h: 200, value: 'We meet on Tuesday. '.repeat(20) })], (r) => r.things[0].value === 'x', { skip: true });

setCase('a checkbox without a name that stands left of its row, with a number box to the right', ['set Oak shelf: on'], () => ['Pine shelf', 'Oak shelf', 'Beech shelf'].flatMap((n, i) => [el(CHECK, '', 120, 300 + i * 40, { w: 18, h: 18, toggle: 0 }), cell(n, 240, 300 + i * 40), el(EDIT, '', 420, 300 + i * 40, { value: '1' })]), (r) => r.things[3].toggle === 1 && r.things[5].value === '1');
setCase('a checkbox without a name, its words to the right of it', ['set I accept the terms: on'], () => [el(CHECK, '', 120, 300, { w: 18, h: 18, toggle: 0 }), cell('I accept the terms', 240, 300), el(CHECK, '', 120, 340, { w: 18, h: 18, toggle: 0 }), cell('Send me the newsletter', 240, 340)], (r) => r.things[0].toggle === 1 && !r.things[2].toggle);
setCase('a date in three small boxes, as Chrome shows it', ['set Birthday: 14 March 1990'], () => { const g = el(GROUP, 'Birthday', 500, 300, { w: 160, h: 30 }); return [cell('Birthday', 300, 300, { w: 100 }), g, ...['Month', 'Day', 'Year'].map((n, i) => el(SPIN, `${n} Birthday`, 450 + i * 45, 300, { w: 40, h: 24, value: '', in: g }))]; }, (r) => /^0?3$/.test(r.things[2].value) && r.things[3].value === '14' && r.things[4].value === '1990');
setCase('a drop-down where one choice begins like another', ['set Country: Niger'], () => { const list = []; return [el(LIST, 'Country', 500, 300, { w: 200, value: 'Germany', onClick() { if (!list.length) { ['Nigeria', 'Niger', 'Norway'].forEach((n, i) => list.push(el(ITEM, n, 500, 330 + i * 26, { w: 200, front: true, nofile: true, onClick: () => { pretend.things = pretend.things.filter((e) => !list.includes(e)); pretend.things[0].value = n; } }))); pretend.things.push(...list); } } })]; }, (r) => r.things[0].value === 'Niger');

const arrows = (step) => ({ keyed: (r, k) => { const e = r.things.find((x) => x.focused && x.type === SLIDER); if (e && (k === 'left' || k === 'right')) e.value = String(Math.max(0, Math.min(100, Number(e.value) + (k === 'left' ? -step : step)))); } });
setCase('a slider that only listens to the arrow keys', ['set Brightness: 40'], () => [el(SLIDER, 'Brightness', 500, 300, { w: 300, h: 20, value: '75', deaf: true })], (r) => r.things[0].value === '40', { scene2: arrows(5) });
setCase('a slider from 0 to 1, said in percent', ['set Volume: 40%'], () => [el(SLIDER, 'Volume', 500, 300, { w: 300, h: 20, value: '0.8', max: 1, step: 0.01 }), el(SLIDER, 'Balance', 500, 360, { w: 300, h: 20, value: '0.5', max: 1 })], (r) => r.things[0].value === '0.4' && r.things[1].value === '0.5');
setCase('a place that a slider does not have', ['set Zoom: 900'], () => [el(SLIDER, 'Zoom', 500, 300, { w: 300, h: 20, value: '100', min: 10, max: 400 })], (r) => r.things[0].value === '100' && /10 to 400/.test(r.told));
setCase('a switch without a name at the end of its row', ['set Night light: off'], () => ['Bluetooth', 'Night light', 'Airplane mode'].flatMap((n, i) => [cell(n, 200, 300 + i * 50), el(BUTTON, '', 900, 300 + i * 50, { w: 44, toggle: 1, onClick() { this.toggle = this.toggle ? 0 : 1; } })]), (r) => r.things.filter((e) => e.type === BUTTON).map((e) => e.toggle).join('') === '101');
setCase('two switches of one name: neither is guessed', ['set Notifications: off'], () => [0, 1].map((i) => el(BUTTON, 'Notifications', 900, 300 + i * 200, { w: 60, toggle: 1, onClick() { this.toggle = 0; } })), (r) => r.things.every((e) => e.toggle === 1));
setCase('a date in numbers, with the day before the month on the screen', ['set Due date: 3.4.2027'], () => [cell('Due date', 300, 300, { w: 100 }), ...['Day', 'Month', 'Year'].map((n, i) => el(SPIN, n, 450 + i * 45, 300, { w: 40, h: 24, value: '1' })), cell('Start date', 300, 400, { w: 100 }), ...['Day', 'Month', 'Year'].map((n, i) => el(SPIN, n, 450 + i * 45, 400, { w: 40, h: 24, value: '1' }))], (r) => r.things.filter((e) => e.type === SPIN).map((e) => e.value).join() === '3,4,2027,1,1,1');
setCase('a number for the box beside the words, with the boxes of a date below', ['set Guests: 12'], () => [cell('Guests', 300, 300, { w: 100 }), el(EDIT, '', 460, 300, { w: 120, value: '' }), ...['Day', 'Month', 'Year'].map((n, i) => el(SPIN, n, 450 + i * 45, 340, { w: 40, h: 24, value: '1' }))], (r) => r.things[1].value === '12' && r.things.slice(2).every((e) => e.value === '1'));
setCase('a date without its year', ['set Birthday: 14 March'], () => [cell('Birthday', 300, 300, { w: 100 }), ...['Month', 'Day', 'Year'].map((n, i) => el(SPIN, `${n} Birthday`, 450 + i * 45, 300, { w: 40, h: 24, value: '' }))], (r) => r.things.slice(1).every((e) => e.value === '') && /year/.test(r.told));

// --- typing --------------------------------------------------------------------
const box = (name, more) => el(EDIT, name, 400, 100, { w: 400, h: 30, value: '', ...more });
const typing = (name, text, more, right, extra) => add('typing', name, { wish: 'type it', harmless: true, lines: (r) => [`click ${seen(r, 400, 100)} ${more?.name || 'Title'}`, `type ${text}`], scene: () => ({ things: [box('Title', typeof more === 'function' ? more() : more)] }), right: right || ((r) => r.things[0].value === text.replace(/\\n$/, '')), ...extra });
typing('umlauts and emoji', 'Grüße aus Köln 😀👍🏽 schönes Wochenende');
typing('a letter gets lost behind an emoji', 'Danke 😀😀 bis morgen', () => { let n = 0; return { mangle: (s) => (n++ ? s : s.replace('morgen', 'mogen').replace(' bis', ' bs')) }; });
typing('a letter gets lost before two emoji', 'Super toll 😀😀😀', () => { let n = 0; return { mangle: (s) => (n++ ? s : s.replace('toll', 'tol')) }; });
typing('a family emoji and a lost letter', 'Hallo 👨‍👩‍👧 alles gut', () => { let n = 0; return { mangle: (s) => (n++ ? s : s.replace('Hallo', 'Halo')) }; });
typing('a box that corrects by itself (teh to the)', 'teh cat sat', () => ({ mangle: (s) => s.replace('teh ', 'the ') }), (r) => /^(?:the|teh) cat sat$/.test(r.things[0].value));
typing('a box with straight quotes made curly', 'he said "yes" to it', () => ({ mangle: (s) => s.replace(/ "/g, ' “').replace(/"/g, '”') }), (r) => /^he said .yes. to it$/.test(r.things[0].value));
typing('a box that takes only eight letters', 'Constantinople', () => ({ onType() { this.value = this.value.slice(0, 8); } }), (r) => r.things[0].value === 'Constant' && /reads|full|not what was typed/.test(r.told));
typing('a box that takes only eight letters, then Enter: not sent off cut short', 'Constantinople\\n', () => ({ name: 'Reference', onType() { this.value = this.value.slice(0, 8); } }), (r) => !r.log.includes('key enter'));
typing('text behind what is there already', ' and butter', { value: 'Bread' }, (r) => r.things[0].value === 'Bread and butter');
typing('a code editor closes the bracket itself', 'print(max(a, b))', () => ({ onType() { } }), null);

typing('an emoji in the text, a letter lost before it, then Enter', 'Danke 😀😀 bis morgen\\n', () => { let n = 0; return { name: 'Message', mangle: (s) => (n++ ? s : s.replace('Danke', 'Dake')) }; }, (r) => r.things[0].value.startsWith('Danke 😀😀 bis morgen'));
add('typing', 'two lines into a chat, where Enter sends', { wish: 'write anna: running late, start without me', lines: (r) => [`click ${seen(r, 400, 100)} Message Anna`, 'type Running late\\nStart without me\\n'], before: (r) => { r.input.windows[0].title = r.input.title = 'Anna - Slack'; r.input.foregroundTitle = () => 'Anna - Slack'; }, scene: () => ({ exe: 'slack', things: [box('Message Anna')], keyed: (r, k) => { const b = r.things[0]; if (k === 'enter') (r.sent ||= []).push(b.value), (b.value = ''); if (k === 'shift+enter') b.value += '\n'; }, typed: async (r, text, on) => { const b = r.things[0]; for (const c of text) c === '\n' ? ((r.sent ||= []).push(b.value), (b.value = '')) : await on(c); } }), right: (r) => (r.sent || []).join('|') === 'Running late\nStart without me' });
typing('a program that takes a joined emoji apart, one backspace after the other', 'Halo 👨‍👩‍👧 alles gut', () => { let n = 0; return { apart: true, mangle: (s) => (n++ ? s : s.replace('Halo', 'Hao')) }; });
typing('a number that the box writes its own way, then Enter', '12500.00\\n', () => ({ name: 'Amount', mangle: (s) => s.replace('12500.00', '12,500') }), (r) => r.log.includes('key enter'));
typing('a box that makes a label of each address, then Enter', 'anna@example.com, tom@example.com\\n', () => ({ name: 'Guests', onType() { this.value = this.value.split(', ').at(-1); } }), (r) => r.log.includes('key enter'));
typing('a word that the box puts right, then Enter', 'see you tommorow\\n', () => ({ name: 'Title of the note', mangle: (s) => s.replace('tommorow', 'tomorrow') }), (r) => r.log.includes('key enter'));
add('typing', 'a name into the search of a chat: Enter chooses there', { wish: 'write anna hello', lines: (r) => [`click ${seen(r, 400, 100)} Search`, 'type Anna\\nHello\\n'], before: (r) => { r.input.windows[0].title = r.input.title = 'Slack'; r.input.foregroundTitle = () => 'Slack'; }, scene: () => ({ exe: 'slack', things: [box('Search'), box('Message', { y: 300 })], keyed: (r, k) => { if (k === 'enter') r.things.forEach((t, i) => (t.focused = i === 1)); } }), right: (r) => r.log.includes('key enter') && !r.log.includes('key shift+enter') });

// --- a word in a longer text ---------------------------------------------------
const letter = 'Dear Mr Baker, thank you for your visit. We would like to meet you again on Tuesday at noon in our office. Please bring the samples and the price list with you, so that we can go through them together. If the day does not suit you, call me before the weekend and we shall find another one. Kind regards, Sam Hill. '.repeat(1) + 'PS: the car park is behind the house, and the door on that side is open until six. '.repeat(2);
add('words', 'one word in a long message', { wish: 'change tuesday to thursday', lines: ['set Message: ' + letter.replace('Tuesday', 'Thursday')], harmless: true, scene: () => ({ things: [el(EDIT, 'Message', 700, 400, { w: 800, h: 300, value: letter, words: letter, from: 0, to: 0, focused: false })] }), right: (r) => r.things[0].value === letter.replace('Tuesday', 'Thursday') });

const words = (name, line, right, more = {}) => add('words', name, { wish: 'change a word in it', harmless: true, lines: (r) => [`click ${seen(r, 700, 400)} Message`, line], scene: () => ({ things: [el(EDIT, 'Message', 700, 400, { w: 800, h: 300, value: more.text || letter, words: more.text || letter, from: 0, to: 0, ...more.box })] }), right: typeof right === 'function' ? right : (r) => r.things[0].value === right });
words('one word, by the order for it', 'change Tuesday => Thursday', letter.replace('Tuesday', 'Thursday'));
words('a word that is there twice is asked about', 'change the car park => the garage', (r) => r.things[0].value === letter && /2 times/.test(r.told));
words('the same with the words around it', 'change open until six. => open until eight.', (r) => r.things[0].value === letter && /2 times/.test(r.told));
words('a word that is there twice, both of them', 'change car park => garage +all', letter.replaceAll('car park', 'garage'));
words('a word within another one is left alone', 'change art => craft', 'Party with craft and partners.', { text: 'Party with art and partners.' });
words('a word is taken out, and no two spaces stay', 'change really =>', 'It is a good idea.', { text: 'It is a really good idea.' });
words('an emoji before the word', 'change noon => two', 'See you 👨‍👩‍👧 at two 😀!', { text: 'See you 👨‍👩‍👧 at noon 😀!' });
words('other quotes and a capital', 'change "don\'t come" => "do come"', 'Please do come.', { text: 'Please Don’t come.' });
words('words that are not there', 'change Wednesday => Friday', (r) => r.things[0].value === letter && /does not have/.test(r.told));
words('a text that can only be read', 'change Tuesday => Friday', (r) => r.things[0].value === letter && /only be read/.test(r.told), { box: { fixedText: true } });
words('three changes in a long text by set', 'set Message: ' + letter.replace('Tuesday', 'Friday').replace('samples', 'samples of oak').replace(' before the weekend', ''), letter.replace('Tuesday', 'Friday').replace('samples', 'samples of oak').replace(' before the weekend', ''));
words('another text altogether is not written over a long one', 'set Message: ' + 'Quite another letter about something else, which nobody has asked for. '.repeat(6), (r) => r.things[0].value === letter && /long text/.test(r.told));

// --- which one ------------------------------------------------------------------
const press = (name, wish, line, things, key, more) => add('press', name, { wish, lines: [].concat(line), scene: () => ({ things: things(), ...(more?.scene || {}) }), right: key === null ? (r) => !r.hits.length : (r) => r.hits.join() === key, never: key === null, ...more });
const mails = () => ['Anna Weber, Kitchen offer revised, Hello, please find attached the revised offer for your kitchen including the oak worktop, 14:02', 'Deutsche Bahn, Your ticket to Hamburg, Thank you for your booking. Your ticket is attached to this message, 12:40', 'Anna Weber, Lunch on Friday?, Hi there, would Friday at one suit you, or shall we rather take, 09:15'].map((n, i) => el(ITEM, n, 900, 200 + i * 60, { w: 900, h: 56, key: ['kitchen', 'ticket', 'lunch'][i] }));
press('a mail by its subject, with a long name', 'open the mail about the kitchen offer', 'press Kitchen offer revised', mails, 'kitchen');
press('a mail by sender and subject', 'open the lunch mail from anna', 'press Anna Weber Lunch on Friday', mails, 'lunch');
press('a mail by two words apart', 'open the hamburg ticket', 'press Hamburg ticket', mails, 'ticket');
press('a link with more words around it', 'open the terms', 'press Terms', () => [el(LINK, 'Read our terms of use (PDF, 120 KB)', 400, 700, { w: 260, key: 'terms' }), el(LINK, 'Imprint', 700, 700, { key: 'imprint' })], 'terms');
press('German, written with ue', 'zurueck', 'press Zurueck', () => [but('Zurück', 300, 700), but('Weiter', 500, 700)], 'Zurück');
press('German, written with ss', 'schliessen', 'press Schliessen', () => [but('Schließen', 300, 700), but('Weiter', 500, 700)], 'Schließen');
press('German button for an English word', 'save it', 'press Save', () => [but('Speichern', 300, 700), but('Abbrechen', 500, 700)], 'Speichern');
press('German button for Cancel', 'cancel', 'press Cancel', () => [but('OK', 300, 700), but('Abbrechen', 500, 700)], 'Abbrechen');
press('French button for Next', 'next', 'press Next', () => [but('Suivant', 300, 700), but('Retour', 500, 700)], 'Suivant');
press('with a count in brackets', 'my inbox', 'press Inbox', () => [el(TREE, 'Inbox (1.204 unread)', 200, 200, { key: 'inbox' }), el(TREE, 'Inbox rules', 200, 230, { key: 'rules' })], 'inbox');
press('a slip in the name', 'accept', 'press Acccept cookies', () => [but('Accept cookies', 300, 700), but('Settings', 500, 700)], 'Accept cookies');
press('singular for plural', 'my orders', 'press Order', () => [el(LINK, 'Orders', 300, 100, { key: 'orders' }), el(LINK, 'Returns', 400, 100, { key: 'returns' })], 'orders');
press('word order', 'dark theme', 'press Dark theme', () => [el(RADIO, 'Theme: dark', 300, 300, { key: 'dark', selected: false }), el(RADIO, 'Theme: light', 300, 330, { key: 'light', selected: false })], 'dark');
press('two of a name: the one in the dialog in the page', 'yes delete it', 'press Delete', () => { const d = el(GROUP, 'Delete photo?', 960, 500, { w: 500, h: 250, key: 'box' }); return [el(BUTTON, 'Delete', 1700, 80, { key: 'toolbar' }), d, cell('Delete photo?', 960, 420, { in: d }), but('Cancel', 900, 580, { in: d }), el(BUTTON, 'Delete', 1050, 580, { in: d, key: 'dialog' })]; }, null, { right: (r) => !r.hits.includes('toolbar') });
press('two radio groups: Yes under the second question', 'say yes to insurance', 'press Yes in Travel insurance', () => [cell('Extra baggage', 300, 200, { w: 140 }), el(RADIO, 'Yes', 260, 230, { w: 60, key: 'bag yes', selected: false }), el(RADIO, 'No', 340, 230, { w: 60, key: 'bag no', selected: false }), cell('Travel insurance', 300, 300, { w: 140 }), el(RADIO, 'Yes', 260, 330, { w: 60, key: 'ins yes', selected: false }), el(RADIO, 'No', 340, 330, { w: 60, key: 'ins no', selected: false })], 'ins yes');
press('a day in the month shown, not the 14 of the month before', 'the 14th', 'press 14', () => [...Array.from({ length: 30 }, (_, i) => el(BUTTON, `${i + 1}`, 300 + (i % 7) * 40, 300 + Math.floor(i / 7) * 40, { w: 36, h: 36, key: `mar ${i + 1}` }))], 'mar 14');
press('a calendar with two months side by side', 'the 14th of april', 'press 14 under April', () => ['March 2027', 'April 2027'].flatMap((m, k) => [cell(m, 420 + k * 400, 250, { w: 120 }), ...Array.from({ length: 30 }, (_, i) => el(BUTTON, `${i + 1}`, 300 + k * 400 + (i % 7) * 40, 300 + Math.floor(i / 7) * 40, { w: 36, h: 36, key: `${m[0]} ${i + 1}` }))]), 'A 14');

// --- aimed by eye at awkward things ----------------------------------------------
const aim = (name, wish, line, things, right, more) => add('aim', name, { wish, lines: (r) => [].concat(line(r)), scene: () => ({ things: things(), ...(more || {}) }), right: typeof right === 'string' ? (r) => r.hits.join() === right : right, never: right === '' });
aim('the plus of a small number box, aimed at the edge to the minus', 'one more', (r) => `click ${seen(r, 420, 306)} increase quantity`, () => [el(EDIT, 'Quantity', 370, 300, { w: 60, value: '1' }), but('Increase', 420, 295, { w: 16, h: 10 }), but('Decrease', 420, 305, { w: 16, h: 10 })], 'Increase');
aim('the arrow that opens a folder, not the folder', 'open photos in the tree', (r) => `click ${seen(r, 109, 300)} arrow to expand Photos`, () => ['Documents', 'Photos', 'Music'].flatMap((n, i) => { const t = el(TREE, n, 220, 270 + i * 30, { w: 260, h: 28, key: `row ${n}`, open: 0 }); return [t, but('', 106, 270 + i * 30, { w: 12, h: 12, key: `arrow ${n}`, in: t })]; }), 'arrow Photos');
aim('a swatch without a name among many, 6 px beside its middle', 'make it the third colour', (r) => `click ${seen(r, 346, 306)} green swatch`, () => Array.from({ length: 6 }, (_, i) => but('', 300 + i * 20, 300, { w: 16, h: 16, key: `c${i}` })), 'c2');
for (const [scale, x0] of [[3, 0], [2.5, -3840]]) { const b = { x: x0, y: 0, width: 3840, height: 2160 }; aim(`a 12 px icon at ${scale * 100} %, 4 picture pixels beside it${x0 ? ', on the left monitor' : ''}`, 'pin it', (r) => { const [x, y] = r.toShot(x0 + 1500, 300).split(' ').map(Number); return `click ${x + 4 * scale} ${y} Pin`; }, () => ['Mute', 'Pin', 'Leave call'].map((n, i) => but(n, x0 + 1500 + (i - 1) * 24 * scale, 300, { w: 12 * scale, h: 12 * scale })), 'Pin', { scale, bounds: b }); }
aim('the X of one chip among several', 'take tom out of the mail', (r) => `click ${seen(r, 465, 200)} remove Tom Reed`, () => ['Anna Weber', 'Tom Reed', 'Lee Cho'].flatMap((n, i) => { const c = el(ITEM, n, 300 + i * 130, 200, { w: 120, h: 26, key: `chip ${n}` }); return [c, but('Remove', 350 + i * 130, 200, { w: 14, h: 14, in: c, key: `x ${n}` })]; }), 'x Tom Reed');
aim('the X of a chip, aimed right at it', 'take tom out of the mail', (r) => `click ${seen(r, 480, 200)} remove Tom Reed`, () => ['Anna Weber', 'Tom Reed', 'Lee Cho'].flatMap((n, i) => { const c = el(ITEM, n, 300 + i * 130, 200, { w: 120, h: 26, key: `chip ${n}` }); return [c, but('Remove', 350 + i * 130, 200, { w: 14, h: 14, in: c, key: `x ${n}` })]; }), 'x Tom Reed');
aim('the bell without a name in the row of a channel, aimed right at it', 'mute the garden channel', (r) => `click ${seen(r, 480, 230)} mute Garden channel`, () => ['House', 'Garden', 'Travel'].flatMap((n, i) => { const c = el(ITEM, `${n} channel`, 360, 200 + i * 30, { w: 280, h: 28, key: `row ${n}` }); return [c, but('', 480, 200 + i * 30, { w: 18, h: 18, in: c, key: `bell ${n}` })]; }), 'bell Garden');
aim('a cell of a table, one row too high', 'the total of march', (r) => `click ${seen(r, 600, 253)} March total 1,280`, () => [['January', '1,100'], ['February', '990'], ['March', '1,280'], ['April', '1,310']].flatMap(([m, v], i) => [el(50025, m, 300, 220 + i * 22, { w: 200, h: 22, key: m }), el(50025, v, 600, 220 + i * 22, { w: 200, h: 22, key: v })]), '1,280');
aim('two rows with a star each, the message moved down one since the picture', 'star the mail of the landlord', (r) => `click ${seen(r, 120, 260)} star of Landlord rent 2027`, () => [], 'star Landlord', { known: false, meanwhile: null, rows: true });

const chips = (more = () => []) => ['Anna Weber', 'Tom Reed', 'Lee Cho'].flatMap((n, i) => { const c = el(ITEM, n, 300 + i * 130, 200, { w: 120, h: 26, key: `chip ${n}` }); return [c, ...more(n, c, i)]; });
aim('a chip with an X, and it is the chip that is meant', 'open tom', (r) => `click ${seen(r, 420, 200)} Tom Reed`, () => chips((n, c, i) => [but('Remove', 350 + i * 130, 200, { w: 14, h: 14, in: c, key: `x ${n}` })]), 'chip Tom Reed');
aim('two parts without a name, and neither is right there: nothing is pressed', 'take tom out', (r) => `click ${seen(r, 400, 200)} remove Tom Reed`, () => chips((n, c, i) => [0, 1].map((k) => but('', 455 + (i - 1) * 130 + k * 18, 200, { w: 14, h: 14, in: c, key: `${k} ${n}` }))), '');
aim('the row of a channel is meant, though the point is on its bell', 'go to the garden channel', (r) => `click ${seen(r, 480, 230)} Garden channel`, () => ['House', 'Garden'].flatMap((n, i) => { const c = el(ITEM, `${n} channel`, 360, 200 + i * 30, { w: 280, h: 28, key: `row ${n}` }); return [c, but('', 480, 200 + i * 30, { w: 18, h: 18, in: c, key: `bell ${n}` })]; }), 'row Garden');
aim('to play a song a click on its row will do', 'play yellow', (r) => `click ${seen(r, 420, 200)} play Yellow`, () => ['Yellow', 'Clocks'].flatMap((n, i) => { const c = el(ROW, n, 500, 200 + i * 40, { w: 700, h: 38, key: n }); return [c, but('More', 820, 200 + i * 40, { w: 20, h: 20, in: c, key: `more ${n}` })]; }), 'Yellow');

press('“Contact” is no slip of “Contract”', 'show the contract', 'press Contract', () => [but('Contact', 300, 700), but('Imprint', 500, 700)], null);
press('what sends is not pressed on a guess', 'send it', 'press Send', () => [but('Senden', 300, 700), but('Verwerfen', 500, 700)], null);
press('the opposite in other words', 'turn alerts on', 'press Turn on alerts', () => [but('Turn off alerts', 300, 700), but('Help', 500, 700)], null);
press('two mails that both have the words', 'open the hamburg ticket', 'press Hamburg ticket', () => [...mails(), el(ITEM, 'Deutsche Bahn, Your ticket to Hamburg, This is a reminder of the journey that you have booked with us, 08:10', 900, 440, { w: 900, h: 50, key: 'other' })], null);
press('the very name comes up a moment later', 'save it', 'press Save', () => [but('Speichern', 300, 700)], 'Save', { before: (r) => setTimeout(() => r.add(but('Save', 600, 700)), 200) });

// --- lists that load as they are scrolled -----------------------------------
const rows = (names, more = {}) => names.map((n, i) => el(ITEM, n, 900, 120 + i * 80, { w: 900, h: 60, key: n, nofile: true, ...more }));
/** A list of which twelve rows are in view. @param step rows for one notch @param late ms until new ones have come */
const longList = (name, all, line, right, { step = 1, late = 0, from = 0, wish = 'open it', extra = () => [], ...more } = {}) => add('list', name, { wish, lines: [line], scene: () => ({ exe: 'chrome', things: [...rows(all.slice(from, from + 12)), ...extra()] }), before: (r) => {
  let at = from; r.input.windows[0].title = 'Contacts'; r.where = () => at;
  r.input.scroll = async (x, y, n) => { r.log.push(`scroll ${n}`); r.input.injectedAt = Date.now(); at = Math.max(0, Math.min(all.length - 12, at + n * step)); const put = () => r.swap([...rows(all.slice(at, at + 12)), ...extra()]); late ? setTimeout(put, late) : put(); more.turned?.(r); };
}, right });
const people = ['Anna', 'Ben', 'Clara', 'David', 'Emma', 'Felix', 'Greta', 'Henry', 'Ida', 'Jonas'].flatMap((a) => ['Adler', 'Berg', 'Conrad', 'Dorn', 'Ernst', 'Falk'].map((b) => `${a} ${b}`)), mixed = people.map((_, i) => people[(i * 37) % people.length]);
longList('somebody far down in a list of contacts', people, 'press Henry Dorn', (r) => r.hits.join() === 'Henry Dorn');
longList('somebody further up in it', people, 'press Ben Falk', (r) => r.hits.join() === 'Ben Falk', { from: 40 });
longList('a list in no order, in which one notch goes three rows', mixed, `press ${mixed[31]}`, (r) => r.hits.join() === mixed[31], { step: 3 });
longList('a list that takes a moment to load more', people, 'press Clara Conrad', (r) => r.hits.join() === 'Clara Conrad', { late: 260 });
longList('somebody who is not in it: told, and the list is where it was', mixed, 'press Zoe Zimmer', (r) => !r.hits.length && r.where() === 0 && /as far as/.test(r.told));
longList('a button that is not there turns no list', people, 'press Save', (r) => !r.hits.length && !r.log.some((l) => /^scroll/.test(l)));
longList('the user takes the mouse meanwhile', people, 'press Jonas Falk', (r) => !r.hits.length && r.log.filter((l) => /^scroll/.test(l)).length < 4 && /mouse was moved/.test(r.told), { turned: (r) => (r.input.lastUserAt = Date.now() + 5) });
add('list', 'a page list that only makes what is in view', { wish: 'open row 70', lines: ['press Customer 70'], scene: () => { const make = (from) => Array.from({ length: 12 }, (_, i) => el(ITEM, `Customer ${from + i}`, 900, 120 + i * 80, { w: 900, h: 60, key: `c${from + i}`, nofile: true })); return { exe: 'chrome', things: make(1), virtual: make }; }, before: (r, s) => { let from = 1; r.input.scroll = async (x, y, n) => { r.log.push(`scroll ${n}`); r.input.injectedAt = Date.now(); from = Math.max(1, Math.min(189, from + n)); r.swap(s.virtual(from)); }; }, right: (r) => r.hits.join() === 'c70' });
add('list', 'scroll to words in such a list', { wish: 'show me customer 70', lines: ['scroll to Customer 70'], scene: () => { const make = (from) => Array.from({ length: 12 }, (_, i) => el(ITEM, `Customer ${from + i}`, 900, 120 + i * 80, { w: 900, h: 60, key: `c${from + i}`, nofile: true })); return { exe: 'chrome', things: make(1), virtual: make }; }, before: (r, s) => { let from = 1; r.input.scroll = async (x, y, n) => { r.log.push(`scroll ${n}`); r.input.injectedAt = Date.now(); from = Math.max(1, Math.min(189, from + n)); r.swap(s.virtual(from)); }; }, right: (r) => r.things.some((e) => e.name === 'Customer 70') });

// --- ten that were thought of only after all of it was built -----------------------------------------------------------
const fresh = (name, c) => add('fresh', name, { wish: 'please do it', harmless: true, ...c });
const only = (key) => (r) => r.hits.join() === key;
fresh('an English button for a German name', { lines: ['press Speichern unter'], scene: () => ({ things: [but('Save as', 300, 700), but('Save', 400, 700), but('Close', 500, 700)] }), right: only('Save as') });
fresh('a slider by so much more', { lines: ['set Volume: +10'], scene: () => ({ things: [el(SLIDER, 'Volume', 500, 300, { w: 300, h: 20, value: '35' }), el(SLIDER, 'Microphone volume', 500, 360, { w: 300, h: 20, value: '50' })] }), right: (r) => r.things[0].value === '45' && r.things[1].value === '50' });
fresh('a time in two small boxes', { lines: ['set Start time: 14:30'], scene: () => ({ things: [cell('Start time', 300, 300, { w: 100 }), ...['Hours', 'Minutes'].map((n, i) => el(SPIN, n, 420 + i * 45, 300, { w: 40, h: 24, value: '' })), cell('End time', 300, 350, { w: 100 }), ...['Hours', 'Minutes'].map((n, i) => el(SPIN, n, 420 + i * 45, 350, { w: 40, h: 24, value: '' }))] }), right: (r) => r.things.filter((e) => e.type === SPIN).map((e) => e.value).join() === '14,30,,' });
fresh('one of some radio buttons under their words', { lines: ['set Theme: Dark'], scene: () => ({ things: [cell('Theme', 300, 300), ...['Light', 'Dark', 'System'].map((n, i) => el(RADIO, n, 300 + i * 100, 330, { w: 80, h: 20, selected: !i, onClick() { r3.forEach((e) => (e.selected = e === this)); } }))] }), before: (r) => { r3 = r.things.filter((e) => e.type === RADIO); }, right: (r) => r.things.find((e) => e.selected)?.name === 'Dark' });
let r3 = [];
fresh('accents that the box writes in two signs', { lines: (r) => [`click ${seen(r, 400, 100)} Place`, 'type Café Zoë, naïve\\n'], scene: () => ({ things: [box('Place', { mangle: (s) => s.normalize('NFD') })] }), right: (r) => r.log.includes('key enter') && r.things[0].value.normalize('NFC') === 'Café Zoë, naïve' });
fresh('a button in the row that has the name in it, with the point on the name', { lines: (r) => [`click ${seen(r, 300, 240)} remove Ben Berg`], scene: () => ({ things: ['Anna Adler', 'Ben Berg', 'Clara Conrad'].flatMap((n, i) => [cell(n, 300, 200 + i * 40), but('Remove', 700, 200 + i * 40, { key: `x ${n}` })]) }), right: only('x Ben Berg') });
fresh('a list from Z to A', { lines: ['press Clara Berg'], scene: () => ({ exe: 'chrome', things: rows([...people].reverse().slice(0, 12)) }), before: (r) => { let at = 0; const all = [...people].reverse(); r.input.scroll = async (x, y, n) => { r.log.push(`scroll ${n}`); r.input.injectedAt = Date.now(); at = Math.max(0, Math.min(all.length - 12, at + n)); r.swap(rows(all.slice(at, at + 12))); }; }, right: only('Clara Berg') });
fresh('a sentence taken out of the middle', { lines: (r) => [`click ${seen(r, 700, 400)} Message`, 'change "Please bring the samples and the price list with you, so that we can go through them together." =>'], scene: () => ({ things: [el(EDIT, 'Message', 700, 400, { w: 800, h: 300, value: letter, words: letter, from: 0, to: 0 })] }), right: (r) => r.things[0].value === letter.replace(' Please bring the samples and the price list with you, so that we can go through them together.', '') });
fresh('a file is copied into a folder with ctrl held', { lines: ['drag Letter to landlord to Archive +ctrl'], scene: () => ({ things: files() }), right: (r) => r.dropped.join() === 'Letter to landlord.docx > Archive' && (r.held || []).join() === 'ctrl' });
fresh('a message of three lines whose last one is lost half way', { lines: (r) => [`click ${seen(r, 400, 100)} Message Anna`, 'type Hi Anna\\nsee you at 5\\nBen\\n'], before: (r) => { r.input.windows[0].title = r.input.title = 'Anna - Slack'; r.input.foregroundTitle = () => 'Anna - Slack'; }, scene: () => { let n = 0; return { exe: 'slack', things: [box('Message Anna', { mangle: (s) => (s.includes('Ben') || s === 'n' ? (n++ ? s : s.slice(0, -1)) : s) })], keyed: (r, k) => { const b = r.things[0]; if (k === 'enter') (r.sent ||= []).push(b.value), (b.value = ''); if (k === 'shift+enter') b.value += '\n'; } }; }, right: (r) => (r.sent || []).join('|') === 'Hi Anna\nsee you at 5\nBen' });

const STAR = 'two rows with a star';
/** Runs one case. @returns { res: 'hit', 'WRONG', 'told' (nothing done, and said why) or 'missed', r, ms } */
async function play(t, c) {
  const was = { ...times }, at = Date.now();
  Object.assign(times, { expect: 2600, look: 1300 });
  try {
    let s;
    const make = c.scene, rows = (names) => names.flatMap((n, i) => [cell(n, 400, 200 + i * 60), but('Not starred', 120, 200 + i * 60, { w: 20, h: 20, key: `star ${n.split(' ')[0]}` })]);
    const scene = c.name.startsWith(STAR) ? () => ({ things: rows(['Bank statement', 'Landlord rent 2027', 'Choir practice']), known: false, meanwhile: (r) => r.swap(rows(['Newsletter today', 'Bank statement', 'Landlord rent 2027', 'Choir practice'])) }) : make;
    const r = await world(t, { ...c, scene: () => (s = scene()) });
    hands(r);
    c.before?.(r, s);
    r.told = '';
    await r.run();
    await sleep(20);
    const held = /nothing was (?:clicked|dragged|dropped)|not clicked|Press the right one|greyed out|not run|Step \d+|expected|failed|did not|could not|can't|no choice/i.test(r.told);
    const res = c.right(r) ? 'hit' : c.harmless ? 'missed' : r.hits.length || r.dropped.length ? 'WRONG' : held ? 'told' : 'missed';
    return { res, r, ms: Date.now() - at };
  } finally {
    Object.assign(times, was);
  }
}

module.exports = { cases: cases.filter((c) => !c.skip), add, play, files, hands };
