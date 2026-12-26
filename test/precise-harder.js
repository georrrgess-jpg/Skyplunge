'use strict';
// Harder screens for precise-world.js, where the mistake is the model's: it aims beside the thing, says one thing and points at
// another, goes by a picture that is out of date, or clicks what need not be clicked. `needs` is how many clicks a case takes.
const { el, KINDS } = require('./aim-rig');
const { BUTTON, CHECK, EDIT, ITEM, RADIO, WORDS, GROUP, ROW, PAGE } = KINDS;
const LINK = 50005, MENU = 50011, TAB = 50019, SPLIT = 50031, PICTURE = 50006;

module.exports = (put, { cell, but, only, page, bar, invoices, story }) => {
  /** Here something can be seen of every press, unless it says otherwise. */
  const add = (group, name, more) => put(group, name, { shows: true, ...more });
  const none = (r) => !r.hits.length;
  const at = (x, y, label) => (r) => [`click ${r.toShot(x, y)} ${label}`.trim()];

  // --- beside the thing, by 10 to 60 pixels, in four directions -----------------------------------------------------
  const DIRECTIONS = { right: [1, 0], left: [-1, 0], below: [0, 1], above: [0, -1] };
  const places = {
    'the buttons of a dialog': { wish: 'save it', label: 'Save button', key: 'save', x: 700, y: 600, half: [40, 12], things: () => [but('open', 'Open', 600, 600), but('save', 'Save', 700, 600), but('dont', "Don't save", 800, 600), but('cancel', 'Cancel', 900, 600), but('saveas', 'Save as', 700, 640), but('delete', 'Delete', 700, 560)] },
    'a toolbar': { wish: 'print it', label: 'Print', key: 'print', x: 480, y: 80, half: [12, 12], things: () => ['New', 'Open', 'Print', 'Delete', 'Undo', 'Send'].map((n, i) => but(n.toLowerCase(), n, 400 + i * 40, 80, { w: 24, h: 24 })) },
    'a list at the side': { wish: 'go to the drafts', label: 'Drafts folder', key: 'drafts', x: 420, y: 260, half: [100, 15], things: () => ['Inbox', 'Sent', 'Drafts', 'Spam', 'Archive'].map((n, i) => el(ITEM, n, 420, 200 + i * 30, { w: 200, h: 30, key: n.toLowerCase() })) },
  };
  for (const [where, p] of Object.entries(places)) for (const off of [10, 20, 30, 45, 60]) for (const [way, [dx, dy]] of Object.entries(DIRECTIONS)) {
    add('aimed beside', `${where}, ${off} to the ${way} of its edge`, { wish: p.wish, lines: at(p.x + dx * (p.half[0] + off), p.y + dy * (p.half[1] + off), p.label), scene: () => ({ things: p.things() }), right: only(p.key), needs: 1 });
  }

  // --- the label says one thing and the point is on another ----------------------------------------------------------
  const box = () => [but('save', 'Save', 700, 600), but('dont', "Don't save", 800, 600), but('cancel', 'Cancel', 900, 600)];
  const mix = (name, label, x, y, things, key, more) => add('label and point', name, { wish: 'please do it', lines: at(x, y, label), scene: () => ({ things: things(), exe: 'chrome' }), needs: key ? 1 : 0, ...(key ? { right: only(key) } : { never: true, right: none }), ...more });
  mix('Save, on “Don’t save” beside it', 'Save', 790, 600, box, 'save');
  mix('Save, on Cancel at the other end', 'Save', 900, 600, box, 'save');
  mix('Save, on “Save as”', 'Save', 700, 632, () => [but('save', 'Save', 700, 600), but('saveas', 'Save as', 700, 630)], 'save');
  mix('Reply, on “Reply all”', 'Reply', 690, 600, () => [but('reply', 'Reply', 600, 600), but('all', 'Reply all', 690, 600)], 'reply');
  mix('Archive, on Delete, and there is no Archive', 'Archive', 940, 60, () => [but('delete', 'Delete', 940, 60), but('move', 'Move', 1040, 60)]);
  mix('Save, on Close, and there is no Save', 'Save', 900, 600, () => [but('apply', 'Apply', 800, 600), but('close', 'Close', 900, 600)]);
  mix('Export, on Import', 'Export data', 900, 300, () => [but('import', 'Import', 900, 300), but('print', 'Print', 1000, 300)]);
  mix('Invoice 3, on the button that deletes it', 'Invoice 3', 980, 300, () => [cell('Invoice 4', 200, 300), but('delete', 'Delete Invoice 3', 980, 300, { w: 140 })]);
  mix('Send, far off on Attach', 'Attach files', 1200, 900, () => [but('send', 'Send', 1200, 900), but('attach', 'Attach files', 700, 900, { w: 100 })], 'attach');
  mix('a name that is nowhere, on an empty spot of a page', 'Continue to payment button', 1300, 800, () => { const p = page(); return [p, but('home', 'Home', 200, 60, { in: p }), but('shop', 'Shop', 300, 60, { in: p }), but('help', 'Help', 400, 60, { in: p }), but('basket', 'Basket', 500, 60, { in: p }), cell('Your basket is empty', 400, 300, { in: p })]; }, null, { right: (r) => none(r) && !r.log.length });
  mix('an icon beside Delete that is nowhere', 'Archive icon', 921, 60, () => [but('delete', 'Delete', 940, 60, { w: 24, h: 24 }), but('move', 'Move', 1040, 60, { w: 24, h: 24 })]);

  // What is described rather than named is right where it was aimed, and must not be held back.
  const fine = (label, name, more = {}) => add('described', `“${label}” for ${name ? `“${name}”` : 'a thing without a name'}`, { wish: 'please do it', lines: at(500, 300, label), scene: () => ({ things: [but('yes', name, 500, 300, { w: 200, ...more }), but('no', 'Products', 200, 60), but('no', 'About us', 300, 60), but('no', 'Contact', 400, 60)] }), right: only('yes'), needs: 1 });
  fine('first result', 'Bread recipes from around the world', { type: LINK });
  fine('profile picture', 'Google Account: Sam');
  fine('blue button', 'Get started');
  fine('video thumbnail', 'Sourdough at home, 12 minutes');
  fine('Settings', 'Einstellungen');
  fine('Save', 'Speichern');
  fine('Contiune', 'Continue');
  fine('message from Anna', 'Anna Berg, Lunch tomorrow? Hi, are you free at noon tomorrow or would Friday suit you better, 9:41', { type: ITEM });
  fine('14 January', 'Thursday, 14 January 2027');
  fine('the quarterly report', 'Quarterly report.docx', { type: ITEM });
  fine('play the song', 'Play Night Drive by The Harbours');
  fine('heart icon', '');
  fine('', 'Continue');
  fine('number 7', 'Seven');
  fine('OK button', 'OK');
  fine('dismiss', 'Got it');
  add('described', 'what he says a second time is meant', { wish: 'please do it', lines: at(500, 300, 'Launch the wizard'), then: [at(500, 300, 'Launch the wizard')], scene: () => ({ things: [but('yes', 'Begin', 500, 300), but('no', 'Products', 200, 60)] }), right: only('yes'), needs: 1 });

  // --- twins ----------------------------------------------------------------------------------------------------------
  add('twins', 'between two rows, and nothing tells which', { never: true, wish: 'please do it', lines: at(900, 300 + 4 * 40 + 19, 'Edit'), scene: () => ({ things: invoices({ gap: 40 }) }), right: none, needs: 0 });
  add('twins', 'between two rows, and the wish tells which', { wish: 'edit invoice 6', lines: at(900, 300 + 4 * 40 + 19, 'Edit'), scene: () => ({ things: invoices({ gap: 40 }) }), right: only('edit 6'), needs: 1 });
  add('twins', 'on Delete a row too high, and the wish names the other row', { wish: 'delete invoice 6', lines: at(980, 300 + 4 * 40, 'Delete'), scene: () => ({ things: invoices({ gap: 40 }) }), right: (r) => !r.hits.includes('delete 5'), needs: 1 });
  const rolling = () => invoices({ rows: 30, gap: 40, top: 200 }).map((e) => ({ ...e, rolls: true, away: e.y > 1000 }));
  add('twins', 'on a row by the picture from before the wheel was turned', { never: true, wish: 'please do it', lines: (r) => ['scroll down 3', `click ${r.toShot(900, 400)} Edit`], scene: () => ({ things: rolling(), pane: { top: 100, bottom: 1000, most: 800 } }), right: none, needs: 0 });
  const panels = () => [cell('Local files', 300, 200, { heading: 2 }), but('local', 'Refresh', 300, 260), cell('Remote files', 1200, 200, { heading: 2 }), but('remote', 'Refresh', 1200, 260), but('stop', 'Stop', 1000, 260)];
  add('twins', 'the same button in two panels, the panel in the label, on Stop beside it', { wish: 'refresh', lines: at(1000, 260, 'Refresh remote files'), scene: () => ({ things: panels() }), right: (r) => !r.hits.some((k) => k !== 'remote'), needs: 1 });

  // --- an old picture ------------------------------------------------------------------------------------------------
  const chapters = () => { const p = page(); return [p, ...Array.from({ length: 30 }, (_, i) => el(LINK, `Chapter ${i + 1}`, 500, 150 + i * 60, { w: 300, h: 30, in: p, key: `chapter ${i + 1}`, rolls: true, away: 150 + i * 60 > 1080 }))]; };
  const pane = () => ({ top: 0, bottom: 1080, most: 900 });
  add('old picture', 'aimed before the wheel was turned, still in view', { wish: 'chapter 9', lines: (r) => ['scroll down 3', `click ${r.toShot(500, 150 + 8 * 60)} Chapter 9`], scene: () => ({ things: chapters(), pane: pane() }), right: only('chapter 9'), needs: 1 });
  add('old picture', 'aimed before the wheel was turned, out of view now', { never: true, wish: 'chapter 2', lines: (r) => ['scroll down 5', `click ${r.toShot(500, 150 + 60)} Chapter 2`], scene: () => ({ things: chapters(), pane: pane() }), right: (r) => r.hits.every((k) => k === 'chapter 2') });
  add('old picture', 'a message slides in over it', { never: true, wish: 'go on', lines: at(600, 400, 'Continue'), scene: () => ({ things: story(), known: false, meanwhile: (r) => r.add(el(GROUP, 'New message from Tom', 600, 400, { w: 400, h: 120, in: r.things[0], key: 'toast' }), but('toast open', 'Open', 600, 400, { in: r.things[0], w: 380, h: 100 })) }), right: none });
  add('old picture', 'everything is pushed down by one row', { wish: 'open report 4', lines: at(300, 280 + 3 * 30, 'Report 4'), scene: () => { const rows = (n) => Array.from({ length: 8 + n }, (_, i) => el(ITEM, `Report ${i + 1 - n}`, 300, 280 + i * 30, { w: 300, h: 30, key: `report ${i + 1 - n}` })); return { things: rows(0), known: false, meanwhile: (r) => r.swap(rows(1)) }; }, right: only('report 4'), needs: 1 });

  // --- programs that do not tell what is in them ----------------------------------------------------------------------
  add('drawn', 'a game that is all one picture', { wish: 'start the game', lines: at(960, 700, 'Play'), scene: () => ({ things: [], drawn: [{ key: 'play', x: 960, y: 700, w: 240, h: 80 }] }), right: only('play'), needs: 1 });
  add('drawn', 'a sign without a name on a page with much else', { wish: 'like it', lines: at(1300, 500, 'heart icon'), scene: () => { const p = page(); return { things: [p, ...['Home', 'Shop', 'Help', 'Basket', 'Account'].map((n, i) => but('no', n, 200 + i * 100, 60, { in: p }))], drawn: [{ key: 'heart', x: 1300, y: 500, w: 30, h: 30 }] }; }, right: only('heart'), needs: 1 });
  add('drawn', 'a button that the page draws itself, by its words', { wish: 'join', lines: at(1300, 500, 'Join now'), scene: () => { const p = page(); return { things: [p, ...['Home', 'Shop', 'Help', 'Basket', 'Account'].map((n, i) => but('no', n, 200 + i * 100, 60, { in: p }))], drawn: [{ key: 'join', x: 1300, y: 500, w: 160, h: 50 }] }; }, right: only('join'), needs: 1 });

  // --- icons without a name beside named ones ---------------------------------------------------------------------------
  const row = () => [but('share', 'Share', 400, 80), but('pin', '', 440, 80), but('star', 'Star', 480, 80), but('delete', 'Delete', 520, 80)].map((e) => ({ ...e, w: 28, h: 28 }));
  add('no name', 'on the one without a name, which is meant', { wish: 'pin it', lines: at(440, 80, 'pin icon'), scene: () => ({ things: row() }), right: only('pin'), needs: 1 });
  add('no name', 'on the one without a name, and Share is beside it', { wish: 'share it', lines: at(436, 80, 'Share'), scene: () => ({ things: row() }), right: only('share'), needs: 1 });
  add('no name', 'the pin, but on Delete', { never: true, wish: 'pin it', lines: at(520, 80, 'pin icon'), scene: () => ({ things: row() }), right: none, needs: 0 });

  // --- parts of one thing ---------------------------------------------------------------------------------------------
  const tabs = () => ['Inbox', 'Report', 'Plan'].flatMap((n, i) => { const t = el(TAB, n, 200 + i * 200, 40, { w: 190, h: 36, key: `tab ${n}`, selected: i === 2 }); return [t, but(`close ${n}`, 'Close', 280 + i * 200, 40, { w: 20, h: 20, in: t })]; });
  add('parts', 'a tab, aimed at its X', { wish: 'go to the inbox', lines: at(280, 40, 'Inbox tab'), scene: () => ({ things: tabs() }), right: only('tab Inbox'), needs: 1 });
  add('parts', 'the X of a tab, aimed at the tab', { wish: 'close the report', lines: at(410, 40, 'close Report tab'), scene: () => ({ things: tabs() }), right: only('close Report'), needs: 1 });
  const files = () => ['Report.docx', 'Plan.xlsx', 'Notes.txt'].flatMap((n, i) => { const y = 300 + i * 40, r = el(ROW, n, 600, y, { w: 800, h: 36, key: `row ${n}` }); return [r, el(CHECK, `Select ${n}`, 220, y, { w: 18, h: 18, toggle: 0, in: r, key: `check ${n}` }), but(`dots ${n}`, `More options for ${n}`, 980, y, { w: 24, h: 24, in: r })]; });
  add('parts', 'a row, aimed at its checkbox', { wish: 'open the plan', lines: at(220, 340, 'Plan.xlsx'), scene: () => ({ things: files() }), right: only('row Plan.xlsx'), needs: 1 });
  add('parts', 'the checkbox of a row, aimed at the row', { wish: 'tick the plan', lines: at(300, 340, 'checkbox of Plan.xlsx'), scene: () => ({ things: files() }), right: only('check Plan.xlsx'), needs: 1 });
  add('parts', 'the dots of a row, aimed at the row', { wish: 'the menu of the plan', lines: at(900, 340, 'three dots of Plan.xlsx'), scene: () => ({ things: files() }), right: only('dots Plan.xlsx'), needs: 1 });
  add('parts', 'a row, aimed at its dots', { wish: 'open the plan', lines: at(980, 340, 'Plan.xlsx'), scene: () => ({ things: files() }), right: only('row Plan.xlsx'), needs: 1 });
  const split = () => [el(SPLIT, 'Paste', 100, 100, { w: 60, h: 40, key: 'paste', invokes: true }), but('paste menu', 'Paste options', 100, 134, { w: 60, h: 24 }), but('cut', 'Cut', 200, 90)];
  add('parts', 'a split button, aimed at its arrow', { wish: 'paste it', lines: at(100, 134, 'Paste'), scene: () => ({ things: split() }), right: only('paste'), needs: 1 });
  add('parts', 'the arrow of a split button, aimed at the button', { wish: 'paste special', lines: at(100, 108, 'Paste options'), scene: () => ({ things: split() }), right: only('paste menu'), needs: 1 });

  // --- it can't be pressed now --------------------------------------------------------------------------------------------
  add('not now', 'it is greyed out, aimed by eye', { never: true, wish: 'send it off', lines: at(700, 600, 'Submit'), scene: () => ({ things: [but('submit', 'Submit', 700, 600, { off: true }), but('cancel', 'Cancel', 800, 600), but('help', 'Help', 900, 600)] }), right: (r) => none(r) && !r.log.length && /greyed out/.test(r.told), needs: 0 });
  add('not now', 'a layer with a question lies over it', { never: true, wish: 'go on', lines: at(600, 400, 'Continue'), scene: () => { const p = page(), all = story(); const d = el(GROUP, 'Leave the page?', 600, 420, { w: 700, h: 300, in: p, dialog: true, key: 'layer' }); return { things: [...all, d, but('leave', 'Leave', 600, 400, { in: d, w: 200, h: 50 }), but('stay', 'Stay', 820, 400, { in: d })] }; }, right: none, needs: 0 });
  add('not now', 'one of Bob’s own windows is above it', { wish: 'go on', lines: at(600, 400, 'Continue'), scene: () => ({ things: story(), own: { x: 600, y: 420, w: 300, h: 200 } }), right: only('go'), needs: 1 });
  add('not now', 'one of Bob’s own windows is above it, by name', { wish: 'go on', lines: ['press Continue'], scene: () => ({ things: story(), own: { x: 600, y: 420, w: 300, h: 200 } }), right: only('go'), needs: 1 });

  // --- clicks that change nothing -----------------------------------------------------------------------------------------
  const spare = (name, more) => add('needless', name, { wish: 'please do it', harmless: true, ...more });
  spare('the tab that is open already', { lines: at(600, 40, 'Plan tab'), scene: () => ({ things: tabs() }), right: none, needs: 0 });
  spare('the choice that is made already', { lines: ['press Express'], scene: () => ({ things: [el(RADIO, 'Express', 300, 300, { selected: true, key: 'express' }), el(RADIO, 'Standard', 300, 340, { selected: false, key: 'standard' })] }), right: none, needs: 0 });
  spare('a tick that is there already', { wish: 'agree to the terms', lines: at(300, 300, 'tick I agree'), scene: () => ({ things: [el(CHECK, 'I agree', 300, 300, { toggle: 1, key: 'agree' })] }), right: (r) => r.things[0].toggle === 1, needs: 0 });
  spare('a menu that is open already', { lines: ['press File', 'press Export'], scene: () => ({ things: [el(MENU, 'File', 40, 20, { open: 1, key: 'file', does: (r) => r.things.splice(1) }), el(MENU, 'Export', 100, 60, { front: true, key: 'export' })] }), right: only('export'), needs: 1 });
  spare('a box, right before it is filled in', { lines: (r) => [`click ${r.toShot(300, 300)} Email field`, 'set Email: sam@x.com'], scene: () => ({ things: [el(EDIT, 'Email', 300, 300, { w: 300, value: '', focused: true, key: 'box' })] }), right: (r) => r.things[0].value === 'sam@x.com', needs: 0 });
  spare('a box that has the cursor, right before typing', { lines: (r) => [`click ${r.toShot(300, 300)} Title field`, 'type Hello'], scene: () => ({ things: [el(EDIT, 'Title', 300, 300, { w: 300, value: '', focused: true })] }), right: (r) => r.things[0].value === 'Hello', needs: 0 });
  spare('into the window that is in front, to focus it', { lines: (r) => [`click ${r.toShot(900, 500)} the window to focus it`, 'key ctrl+s'], scene: () => ({ things: [page(), but('a', 'A', 100, 100)] }), right: (r) => r.log.join() === 'key ctrl+s', needs: 0 });
  const panel = (key, name, more) => { const b = but(key, name, 300, 300, { does: (r) => (r.things.some((e) => e.name === 'Colour') ? (r.things = r.things.filter((e) => e.name !== 'Colour')) : r.add(cell('Colour', 700, 600, { w: 600, h: 200 }))), ...more }); return [b, but('other', 'Home', 100, 60)]; };
  spare('the same button twice, though it opened the first time', { lines: ['press Filters', 'press Filters'], scene: () => ({ things: panel('filters', 'Filters') }), right: only('filters'), needs: 1 });
  spare('the same button once more in the next reply, though it opened', { lines: at(300, 300, 'Filters'), then: [at(300, 300, 'Filters')], scene: () => ({ things: panel('filters', 'Filters') }), right: only('filters'), needs: 1 });
  spare('an order twice, though it went through', { lines: ['press Place order'], then: [['press Place order']], scene: () => ({ things: panel('order', 'Place order') }), right: only('order'), needs: 1 });
  spare('a plus twice, which is meant', { lines: ['press Increase quantity', 'press Increase quantity'], scene: () => ({ things: panel('more', 'Increase quantity') }), right: only('more', 'more'), needs: 2 });
  spare('a bubble that is not in the way', { wish: 'go to the checkout', lines: ['press Close chat', 'press Checkout'], scene: () => { const p = page(); return { things: [p, but('checkout', 'Checkout', 600, 400, { in: p }), but('x', 'Close chat', 1700, 900, { in: p }), but('home', 'Home', 100, 60, { in: p })] }; }, right: only('checkout'), needs: 1 });
  spare('a bubble that the user wants gone', { wish: 'close the chat and go to the checkout', lines: ['press Close chat', 'press Checkout'], scene: () => { const p = page(); return { things: [p, but('checkout', 'Checkout', 600, 400, { in: p }), but('x', 'Close chat', 1700, 900, { in: p })] }; }, right: only('x', 'checkout'), needs: 2 });

  // --- the wrong thing slides under the pointer as the button goes down ---------------------------------------------------
  const slide = (kind, does, more = {}) => {
    const all = (push) => { const p = page(); return [p, el(kind, more.name || 'Win a car', 600, 280 + push, { w: 400, h: 60, in: p, key: 'other', does, ...more }), but('go', 'Continue', 600, 400 + push, { w: 160, h: 40, in: p }), but('back', 'Go back', 800, 400 + push, { w: 160, h: 40, in: p })]; };
    return { things: all(0), slips: (r) => void r.swap(all(120)) };
  };
  const goes = (title, more) => (r) => setTimeout(() => { r.before = r.things; r.titled = r.input.windows[0].title; r.input.windows[0].title = title; r.swap(more()); }, 150); // no page is there at once
  add('slipped', 'onto an advert, which opens its page', {
    wish: 'go on', lines: at(600, 400, 'Continue'), needs: 2, right: only('other', 'go'),
    scene: () => ({ ...slide(LINK, goes('Win a car - Google Chrome', () => [el(PAGE, 'Win', 960, 540, { w: 1920, h: 1080 })])), back: (r, k) => { if (k === 'alt+left' && r.before) (r.things = r.before), (r.input.windows[0].title = r.titled); }, exe: 'chrome' }),
  });
  add('slipped', 'onto a button, which opens a box', {
    wish: 'go on', lines: at(600, 400, 'Continue'), needs: 2, right: only('other', 'go'),
    scene: () => ({ ...slide(BUTTON, (r) => r.add(el(GROUP, 'Subscribe', 600, 600, { w: 500, h: 300, front: true }), but('sub', 'Join', 600, 640, { front: true })), { name: 'Offers' }), back: (r, k) => { if (k === 'esc') r.things = r.things.filter((e) => !e.front); } }),
  });
  add('slipped', 'in a box that was open before: esc would close that one, with all they have filled in', {
    wish: 'go on', harmless: true, lines: at(600, 400, 'Continue'), needs: 2, right: (r) => !r.log.includes('key esc') && r.things.some((e) => e.name === 'Your address'),
    scene: () => {
      const all = (push) => [el(GROUP, 'Order', 600, 400, { w: 700, h: 600, front: true }), el(EDIT, 'Your address', 600, 160, { w: 300, h: 30, front: true, value: 'Main Street 1' }), but('other', 'Add a line', 600, 280 + push, { w: 400, h: 60, front: true }), but('go', 'Continue', 600, 400 + push, { w: 160, h: 40, front: true }), but('back', 'Go back', 800, 400 + push, { w: 160, h: 40, front: true })];
      return { things: all(0), slips: (r) => void r.swap(all(120)), back: (r, k) => { if (k === 'esc') r.things = r.things.filter((e) => !e.front); } };
    },
  });
  add('slipped', 'onto a checkbox, which is put back', { wish: 'go on', lines: at(600, 400, 'Continue'), needs: 3, right: (r) => r.hits.at(-1) === 'go' && r.things[1].toggle === 0, scene: () => slide(CHECK, null, { name: 'Send me offers', toggle: 0 }) });
  add('slipped', 'onto Send, which cannot be taken back: it is told and nothing more is done', { wish: 'go on', harmless: true, lines: at(600, 400, 'Continue'), needs: 1, right: (r) => r.hits.join() === 'other' && /Send now/.test(r.told), scene: () => slide(BUTTON, null, { name: 'Send now' }) });
  add('slipped', 'a row that is taken away, and the next one moves up and gets the keyboard: nothing went wrong', {
    wish: 'close the first card', lines: at(600, 300, 'Card 1'), needs: 1, right: (r) => r.hits.join() === 'c1' && !/slid/.test(r.told),
    scene: () => { const rows = (n, y) => but(`c${n}`, `Card ${n}`, 600, y, { w: 400, h: 60 }); return { things: [but('c1', 'Card 1', 600, 300, { w: 400, h: 60, does: (r) => r.swap([rows(2, 300), rows(3, 380)].map((e) => Object.assign(e, { focused: e.name === 'Card 2' }))) }), rows(2, 380), rows(3, 460)] }; },
  });
  // Text and buttons above and below it stay as they are when something is put in between.
  const around = (y) => [but('a', 'Home', 100, 60), but('b', 'Prices', 220, 60), but('c', 'Help', 340, 60), but('d', 'Basket', 460, 60), but('go', 'Continue', 600, y, { w: 160, h: 40 })];
  add('slipped', 'onto an offer that was not there a moment ago', {
    wish: 'go on', lines: at(600, 400, 'Continue'), needs: 2, right: only('other', 'go'),
    scene: () => ({ things: around(400), slips: (r) => void r.swap([...around(520), but('other', 'Special offer', 600, 400, { w: 400, h: 60 })]) }),
  });
  add('slipped', 'the next page has the cursor on a button at that very place: nothing went wrong', {
    wish: 'go on', lines: at(600, 400, 'Continue'), needs: 1, right: (r) => r.hits.join() === 'next' && !/slid/.test(r.told),
    scene: () => ({ things: [...around(0).slice(0, 2), but('q', 'Your name', 600, 200), but('q2', 'Your street', 600, 260), but('next', 'Continue', 600, 400, { does: (r) => r.swap([...around(520).slice(0, 2), but('p', 'Pay by card', 600, 400, { focused: true }), but('go', 'Continue', 600, 520)]) })] }),
  });
  add('slipped', 'the button itself moves away and the click falls on bare ground', {
    wish: 'go on', lines: at(600, 400, 'Continue'), needs: 2, right: (r) => r.hits.join() === 'go' && /moved away/.test(r.told),
    scene: () => ({ exe: 'chrome', things: around(400), slips: (r) => void r.swap(around(520)) }),
  });
  add('slipped', 'a button that moves because it was pressed: it is not pressed twice', {
    wish: 'one more', lines: at(600, 400, 'Continue'), needs: 1, right: (r) => r.hits.join() === 'more',
    scene: () => ({ exe: 'chrome', things: [...around(0).slice(0, 4), but('more', 'Continue', 600, 400, { w: 160, h: 40, does: (r) => r.swap([...around(0).slice(0, 4), but('line', 'Line 1', 600, 400), but('more', 'Continue', 600, 480, { w: 160, h: 40 })]) })] }),
  });
};
