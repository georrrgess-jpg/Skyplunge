'use strict';
// The parts that all pages of Bob's window are made of (src/renderer/home/kit.js), on the page that has every one of them
// (kit-page.js): can they be read, reached and heard, do they do what they say, and does no page build a second kind.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { playwright, look, nameless, faint } = require('./access-checks');
const { open } = require('./kit-page');

const skip = !playwright() && 'No local Chromium';
const dir = path.join(__dirname, '../src/renderer'), read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const shown = async (t, o) => {
  const it = await open(o);
  t.after(it.close);
  return it.page;
};

for (const [name, o] of Object.entries({ light: {}, dark: { look: 'dark' }, narrow: { width: 520 }, 'at 200 percent of a small window': { width: 380, look: 'dark' }, 'large words': { width: 900, ease: { text: 2 } }, 'high contrast': { look: 'dark', ease: { contrast: 'high' } } })) {
  test(`every part can be read, reached and named: ${name}`, { skip }, async (t) => {
    const page = await shown(t, o), reader = await page.context().browser().newPage();
    assert.deepEqual((await nameless(page)).bad, []);
    await page.addStyleTag({ content: '.k-desk { max-height: none !important; }' }); // half a line at its lower edge can't be measured
    const tall = await page.evaluate(() => document.getElementById('page').scrollHeight);
    await page.setViewportSize({ width: o.width || 1000, height: tall });
    await page.waitForTimeout(300);
    const seen = await page.evaluate(look);
    assert.ok(seen.can > 30, 'the page is there');
    assert.deepEqual(seen.small, []);
    assert.deepEqual(seen.cut, []);
    assert.ok(seen.wide <= 0, `${seen.wide} pixels too wide`);
    assert.deepEqual(await faint(page, reader, seen.words), []);
    const over = await page.evaluate(() => [...document.querySelectorAll('.row .title, .k-tool b, .k-drop b, .k-example b, .k-reader header b')].filter((e) => {
      const next = e.nextElementSibling?.getBoundingClientRect(), own = e.getBoundingClientRect();
      return next?.height && next.left < own.right && next.top < own.bottom - 1 && next.bottom > own.top;
    }).map((e) => e.textContent));
    assert.deepEqual(over, [], 'no line lies on the one below it');
  });
}

test('one button of a page is warm all over, and a question over it has a black one', { skip }, async (t) => {
  const page = await shown(t, { only: ['head', 'rows', 'form'] });
  const face = (at) => at.evaluate((b) => getComputedStyle(b).backgroundImage);
  const warm = await face(page.locator('.page-head .btn'));
  assert.match(warm, /gradient/);
  assert.equal(await face(page.locator('.row .btn.main')), 'none');
  assert.equal(await face(page.locator('.card .acts .btn.main').last()), 'none', 'beside it the main one of a form is only warm by a breath');
  await page.evaluate(() => document.querySelector('.page-head .btn').remove());
  assert.equal(await face(page.locator('.card .acts .btn.main').last()), warm, 'without it that one is the warm one');
  await page.evaluate(() => ui.dialog({ title: 'Delete the deck?', acts: (close) => ui.acts({ main: ui.button('Delete', close, 'main') }) }));
  const black = await face(page.locator('.dialog .btn.main'));
  assert.notEqual(black, warm);
  assert.match(black, /rgb\(51, 53, 61\)/);
});

test('a switch is switched by its words as well, and goes back when it could not be done', { skip }, async (t) => {
  const page = await shown(t, { only: ['switches'] }), first = page.getByRole('switch', { name: 'Read the cards to me' });
  await page.getByText('Read the cards to me').click();
  assert.equal(await first.getAttribute('aria-checked'), 'false');
  await first.press('Space');
  assert.equal(await first.getAttribute('aria-checked'), 'true');
  assert.deepEqual(await page.evaluate(() => said), [['read', false], ['read', true]]);
  assert.match(await first.evaluate((b) => document.getElementById(b.getAttribute('aria-describedby')).textContent), /costs nothing/);
  await page.evaluate(() => document.querySelector('.card').append(ui.switchRow({ title: 'Broken', on: false, change: async () => { throw Error('That did not work.'); } })));
  await page.getByText('Broken').click();
  await page.locator('#toast').getByText('That did not work.').waitFor(); // it is told to a reader as well
  assert.equal(await page.getByRole('switch', { name: 'Broken' }).getAttribute('aria-checked'), 'false');
});

test('a field says what is wrong at its place, goes there, and takes it back', { skip }, async (t) => {
  const page = await shown(t, { only: ['form'] }), exam = page.getByRole('textbox', { name: 'Exam' });
  await page.getByRole('button', { name: 'Make cards' }).click();
  assert.equal(await exam.getAttribute('aria-invalid'), 'true');
  assert.ok(await exam.evaluate((x) => x === document.activeElement));
  await page.locator('small', { hasText: 'I can’t find a day in “soon”' }).waitFor();
  await page.evaluate(() => day.wrong(''));
  assert.equal(await exam.getAttribute('aria-invalid'), null);
  await page.getByText('Leave it empty if there is none.').waitFor();
});

test('a drop-down opens in the look of Bob, goes by the keyboard, and gives the value as it was given', { skip }, async (t) => {
  const page = await shown(t, { only: ['form'] }), box = page.getByRole('combobox', { name: 'How hard' });
  assert.equal(await box.evaluate((s) => getComputedStyle(s).appearance), 'base-select');
  await box.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.deepEqual(await page.evaluate(() => said), [['hard', 'hard']]);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  assert.deepEqual(await page.evaluate(() => said.slice(1)), [['hard', 'usual'], ['hard', 'easy']], 'shut, it goes on by one with the arrows, as in Windows');
  assert.equal(await box.evaluate((s) => s.matches(':open')), false);
  const got = await page.evaluate(() => {
    let v;
    const s = ui.select('How long', [[7, 'A week'], [30, 'A month'], [null, 'For good']], 30, (x) => (v = x));
    const was = s.value;
    s.selectedIndex = 2;
    s.dispatchEvent(new Event('change'));
    return [was, v];
  });
  assert.deepEqual(got, ['30', null]);
  const tail = await page.evaluate(() => {
    const long = 'Microphone Array (Smart Sound Technology for Digital Microphones) and more', s = ui.select('Long', [['a', long, 'The one in the lid']], 'a', () => {});
    document.getElementById('view').append(s);
    const b = s.querySelector('selectedcontent'), c = getComputedStyle(b);
    return [c.textOverflow, b.scrollWidth > b.clientWidth, s.offsetHeight < 60, getComputedStyle(s).overflowX];
  });
  assert.deepEqual(tail, ['ellipsis', true, true, 'clip'], 'long words end before the arrow and stay on one line');
  assert.equal(await page.evaluate(() => { const s = document.createElement('select'); s.append(new Option('One')); document.getElementById('view').append(s); return getComputedStyle(s).backgroundImage.includes('chevron'); }), true, 'one without a class has its arrow, too');
});

test('files go in by dropping, and what does not fit is told with what does', { skip }, async (t) => {
  const page = await shown(t, { only: ['form'] }), at = page.locator('.k-drop');
  const give = (name, kind = 'drop', size = 3) => page.evaluate(([n, k, s]) => {
    const dt = new DataTransfer(), f = new File(['x'.repeat(3)], n);
    if (s > 3) Object.defineProperty(File.prototype, 'size', { value: s, configurable: true });
    dt.items.add(f);
    document.querySelector('.k-drop').dispatchEvent(new DragEvent(k, { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, [name, kind, size]);
  await give('notes.pdf', 'dragover');
  assert.match(await at.innerText(), /Let go, and I have it/);
  await give('song.mp3');
  assert.match(await at.innerText(), /can’t read \.mp3 here\. What works: pdf, docx, txt/);
  await give('Notes.PDF');
  assert.match(await at.innerText(), /Drop your notes here[^]*up to 20 MB/);
  assert.equal(await page.evaluate(() => said.length), 1);
  await give('book.pdf', 'drop', 60 * 1048576);
  assert.match(await at.innerText(), /book\.pdf is too large for me\. 20 MB is the most/);
  assert.equal(await page.evaluate(() => said.length), 1);
  await page.evaluate(() => { delete File.prototype.size; window.bad = ui.drop({ title: 'Other', take: async () => { throw Error('I could not open that one.'); } }); document.getElementById('view').append(bad); const dt = new DataTransfer(); dt.items.add(new File(['x'], 'a.txt')); bad.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, cancelable: true })); });
  await page.getByText('I could not open that one.').waitFor();
  assert.equal(await page.evaluate(() => bad.hasAttribute('aria-busy')), false);
});

test('tabs, steps and pins say where one is, by ear as well', { skip }, async (t) => {
  const page = await shown(t, { only: ['head', 'stages', 'cards'] });
  await page.getByRole('button', { name: 'Worksheets' }).click();
  assert.equal(await page.locator('.tabs [aria-current=page]').innerText(), 'Worksheets');
  assert.equal(await page.locator('.k-across [aria-current=step]').innerText(), 'Look it over');
  assert.equal(await page.locator('.k-across .k-done').count(), 2);
  assert.match(await page.locator('.k-across .k-done').first().textContent(), /\(done\)/);
  const pin = page.getByRole('button', { name: 'Keep in the list: Tutorials' });
  await pin.focus();
  await page.keyboard.press('Enter');
  assert.equal(await pin.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await page.evaluate(() => said), [['tab', 'sheets'], ['pin', true]]);
  const words = await page.evaluate(() => { const now = new Date(2026, 5, 17, 9).getTime(), day = 864e5; return [0, day, 3 * day, 40 * day].map((d) => ui.lately(now - d, now)).concat(ui.lately(0)); });
  assert.deepEqual(words, ['Used today', 'Used yesterday', 'Used Sunday', words[3], '']);
  assert.match(words[3], /May/);
});

test('a document finds words, goes from one to the next, and shows a place', { skip }, async (t) => {
  const page = await shown(t, { only: ['reader'] });
  assert.equal(await page.evaluate(() => doc.find('DAYS')), 2);
  assert.deepEqual(await page.evaluate(() => [doc.next(), doc.next(), doc.next(-1)]), [2, 1, 2]);
  assert.equal(await page.evaluate(() => CSS.highlights.get('kit-found').size), 2);
  assert.deepEqual(await page.evaluate(() => [doc.find(''), CSS.highlights.has('kit-found'), doc.next()]), [0, false, 0]);
  assert.deepEqual(await page.evaluate(() => [doc.go('notice'), doc.go('nowhere')]), [true, false]);
  await page.locator('.k-lit').getByText('45 days').waitFor();
});

test('every part that a page takes from the kit is there', () => {
  const kit = read('home/kit.js'), has = new Set([...kit.matchAll(/^export (?:const|(?:async )?function) (\w+)/gm)].map((m) => m[1]).concat([...kit.matchAll(/^export \{ ([^}]+) \}/gm)].flatMap((m) => m[1].split(', '))));
  for (const f of fs.readdirSync(path.join(dir, 'home')).filter((x) => x.endsWith('.js') && x !== 'kit.js')) {
    const js = read(`home/${f}`), wants = [...js.matchAll(/(?<![\w.])ui\.(\w+)/g)].map((m) => m[1]);
    for (const [, names] of js.matchAll(/const \{ ([^}]+) \} = ui\b/g)) wants.push(...names.split(',').map((x) => x.split(':')[0].trim()));
    for (const w of wants) assert.ok(!w || has.has(w), `${f} asks for ${w}`);
  }
});

// The one look: letters of one family, colors and corners from theme.css. What stood outside when this was written is counted below.
// A number may only fall. When pages have been dressed anew, BOB_COUNT_LOOK=1 with this file writes the lower ones down.
const OUTSIDE = require('./one-look.json');
const strays = (css) => {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, ''), all = (re) => (plain.match(re) || []).length;
  return {
    fonts: all(/(?:Georgia|Times New Roman|system-ui|Arial|Helvetica|(?<!'Onest', )'Segoe UI')/g),
    colors: all(/#[0-9a-f]{3,8}\b/gi),
    corners: [...plain.matchAll(/border-radius: ?([^;}]+)/g)].filter(([, v]) => /(?<![\d.])(?:[789]|1\d|2\d|[3-8]\d)(?:\.\d+)?px/.test(v)).length,
  };
};
test('no page gets letters, colors or corners of its own beyond those it had', () => {
  const now = {};
  for (const f of fs.readdirSync(path.join(dir, 'home')).filter((x) => x.endsWith('.css') && x !== 'kit.css')) {
    const had = OUTSIDE[f] || { fonts: 0, colors: 0, corners: 0 }, has = strays(read(`home/${f}`));
    if (has.fonts + has.colors + has.corners) now[f] = has;
    if (process.env.BOB_COUNT_LOOK) continue;
    for (const k of Object.keys(has)) assert.ok(has[k] <= had[k], `${f}: ${has[k]} ${k} outside theme.css, and ${had[k]} were allowed. Use --t-1 to --t-6, --r-1 to --r-4 and the colors of theme.css`);
  }
  if (process.env.BOB_COUNT_LOOK) fs.writeFileSync(path.join(__dirname, 'one-look.json'), `{\n${Object.entries(now).map(([f, v]) => `  ${JSON.stringify(f)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
});
