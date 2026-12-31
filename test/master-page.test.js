'use strict';
// The page of taught jobs with their recipes, drawn from pretend data in a real browser: what an old skill, a new one, a
// draft and one from a file look like, and what each press asks of the other side. BOB_SHOTS=<folder> keeps pictures of it.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { playwright, look, nameless, faint, settle, walk } = require('./access-checks');
const { STEPS } = require('../src/main/teach/edit');
const tool = playwright(), skip = !tool && 'No local Chromium';

const EVIL = '<img src=x onerror="window.hurt=1"><b>bold</b>';
const step = (text, more = {}) => ({ kind: 'press', text, value: text, ...more });
const oldSkill = () => ({ id: 'old', name: 'weekly report', about: '', wordings: [], from: 'shown', runs: 2, last: Date.now() - 9e8, params: [{ key: 'topic', label: 'Topic', kind: 'text', value: 'Sales', ask: false, today: null }], steps: [step('Open Notepad'), step('Type “[Topic]”')], changed: false, better: null });
const stage = (id, name, from, to, more = {}) => ({ id, name, from, to, way: { by: 'disk', text: 'straight on the file, without a window' }, proof: [], risky: false, skip: false, ask: false, pic: null, ...more });
const master = (pic) => ({
  grade: 'practised', gradeText: 'Practised: 3 good runs in a row', next: 'Two more good runs and I’ve mastered it', streak: 3,
  said: ['You take a picture, make it 1200 wide and save it as a smaller file in Pictures.', 'Then you send it to one person.'],
  stages: [
    stage('s1', 'Open {File}', 0, 1, { way: { by: 'shown', text: 'the way you showed me' }, pic, proof: ['The picture stands in the window'] }),
    stage('s2', 'Export the picture as {Name}', 1, 4, { proof: ['There is a new file “beach.png” in Pictures', 'It is smaller than the one before'], pic }),
    stage('s3', 'Close the program', 4, 5, { way: { by: 'keys', text: 'with Alt+F4' }, skip: true, pic: 'data:image/jpeg;base64,AAAA' }),
    stage('s4', 'Send it to {To}', 5, 6, { way: { by: 'menu', text: 'in the menu, Share, then Mail' }, risky: true, ask: true, proof: ['The mail lies in Sent'] }),
  ],
  left: ['You opened “Filter” and left it again', EVIL],
  runs: [
    { at: Date.now() - 60e3, ok: true, ms: 2100, count: 1, what: 'beach.jpg', helped: '', why: '' },
    { at: Date.now() - 864e5, ok: true, ms: 9400, count: 3, trial: true, what: 'boat.jpg', helped: 'found “Save picture” instead of “Export”', why: '' },
    { at: Date.now() - 3 * 864e5, ok: false, ms: 31000, count: 1, what: 'dog.jpg', helped: 'asked the model', why: 'the window asked for a password' },
    ...[4, 5, 6, 7].map((d) => ({ at: Date.now() - d * 864e5, ok: true, ms: 900, count: 1, what: `day${d}.jpg`, helped: '', why: '' })),
  ],
  beside: true, pictures: 2,
});
const params = () => [
  { key: 'file', label: 'File', kind: 'file', value: 'beach.jpg', ask: true, today: null },
  { key: 'name', label: 'Name', kind: 'text', value: 'beach', ask: false, of: 'file', today: null },
  { key: 'size', label: 'Size', kind: 'choice', options: ['Small', 'Medium', 'Large'], value: 'Medium', ask: false, today: null },
  { key: 'to', label: 'To', kind: 'text', value: 'Ada', ask: false, today: null },
];
const newSkill = (pic) => ({ id: 'new', name: 'picture for the web', about: 'Makes a picture smaller and sends it.', wordings: [], from: 'shown', runs: 7, last: Date.now(), params: params(), changed: false, better: null, master: master(pic),
  steps: [step('Open [File]'), step('Press “File”'), step('Press “Export”'), step(`Type “${EVIL}”`), step('Press Alt+F4'), step('Press “Send”', { risky: true })] });
const base = () => ({ skills: [], kinds: STEPS, ready: [], watching: false, missed: false, draft: null, incoming: null, canWatch: true, file: '' });

async function opened(t, state, { width = 1030, theme = 'dark', real = null } = {}) {
  const browser = await tool.chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width, height: 860 }, reducedMotion: 'reduce' }), reader = await browser.newPage(), errors = [], calls = [];
  // Something to look at in the place of a picture of the screen
  await reader.setContent('<body style="margin:0;background:#dfe7f2;font:20px sans-serif"><div style="background:#2b4a7a;color:#fff;padding:12px">Photos</div><div style="margin:30px;height:260px;background:linear-gradient(#8fd0ff,#ffe2a8 60%,#d9a860)"></div>');
  const pic = `data:image/jpeg;base64,${(await reader.screenshot({ type: 'jpeg', clip: { x: 0, y: 0, width: 640, height: 400 } })).toString('base64')}`;
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => errors.push(e.message));
  let now = state(pic);
  await page.exposeFunction('request', (name, data) => {
    if (name === 'list') return real ? real.view() : now;
    calls.push([name, data]);
    if (real) return Promise.resolve(real.pages[name](data)).then((r) => r ?? null);
    return name === 'rehearse' ? { steps: now.skills[0].steps.map((s) => ({ ...s, hint: 'x' })), version: '1', strict: false } : name === 'save' ? now.draft.name : null;
  });
  const root = path.resolve(__dirname, '../src/renderer'), assets = path.resolve(__dirname, '../assets');
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'data:') return route.continue();
    if (url.origin !== 'https://skills.test') return route.abort();
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en" data-look="${theme}"><head><meta charset="utf-8"><title>Skills</title>
      <link rel="stylesheet" href="theme.css"><link rel="stylesheet" href="panel.css"><link rel="stylesheet" href="home/kit.css"><link rel="stylesheet" href="home.css">
      </head><body data-page="skills"><main id="page"><div id="view"><div data-area="skills"></div></div></main><div id="toast" class="toast" hidden></div></body></html>` });
    const from = url.pathname.startsWith('/assets/') ? assets : root, file = path.resolve(from, `.${url.pathname.replace(/^\/assets\//, '/')}`);
    return file.startsWith(from + path.sep) ? route.fulfill({ path: file }) : route.abort();
  });
  await page.goto('https://skills.test/');
  await page.evaluate(async () => {
    const ui = await import('./home/kit.js'), { mount } = await import('./home/skills.js');
    await mount(document.querySelector('[data-area]'), { ui, call: (name, data) => window.request(name, data), on: (fn) => (window.told = fn) });
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  return {
    page, reader, errors, calls, button,
    last: () => calls.at(-1),
    /** What the main side would tell after a change. */
    tell: (next) => page.evaluate((s) => window.told(s), (now = next(now))),
    async sound() {
      await settle(page);
      const { words, wide, cut, small } = await page.evaluate(look);
      assert.ok(wide <= 1, `Overflow ${wide}`);
      assert.deepEqual([cut, small, await faint(page, reader, words), (await nameless(page)).bad], [[], [], [], []]);
      assert.equal(await page.evaluate(() => window.hurt), undefined);
      assert.equal(await page.locator('b:text-is("bold")').count(), 0);
      assert.deepEqual(errors, []);
    },
    async shot(name) {
      if (!process.env.BOB_SHOTS) return;
      await settle(page);
      const high = await page.evaluate(() => document.getElementById('page').scrollHeight), was = page.viewportSize();
      await page.setViewportSize({ width: was.width, height: Math.max(500, high) });
      await page.screenshot({ path: path.join(process.env.BOB_SHOTS, `page-${name}.png`) });
      await page.setViewportSize(was);
    },
  };
}

test('an old skill is shown as before, a new one as a recipe, and all of it stays text', { skip }, async (t) => {
  const p = await opened(t, (pic) => ({ ...base(), skills: [newSkill(pic), oldSkill()] })), { page, button } = p;
  assert.match(await page.locator('.sk-card').first().innerText(), /Practised: 3 good runs.*Last done today/s);
  assert.equal(await page.locator('.sk-card').nth(1).locator('.sk-grade').count(), 0);
  await p.sound();
  await p.shot('list-dark');
  await button('View: Weekly report').click();
  assert.equal(await page.locator('.sk-recipe').count(), 0);
  assert.match(await page.locator('.sk-card').nth(1).locator('.steps-in').innerText(), /Open Notepad/);
  for (const name of ['Rehearse: Weekly report', 'Do it: Weekly report', 'Edit', 'Save as a file', 'Delete']) assert.equal(await button(name).count(), 1, name);
  await button('Close: Weekly report').click();

  await button('View: Picture for the web').click();
  const parts = page.locator('.sk-stages > li');
  assert.equal(await parts.count(), 4);
  assert.match(await parts.nth(1).innerText(), /Export the picture as\s*Name.*Straight on the file, without a window.*There is a new file “beach.png”/s);
  // One picture for each of the first two; the torn one and the missing one leave nothing behind
  await page.waitForFunction(() => document.querySelectorAll('.sk-stages .sk-pic').length === 2);
  assert.deepEqual(await page.locator('.sk-stages .sk-pic').first().evaluate((x) => [x.offsetWidth, x.offsetHeight]), [136, 86]);
  assert.match(await parts.nth(3).innerText(), /Careful.*Asks you first/s);
  assert.match(await parts.nth(2).innerText(), /Left out/);
  assert.ok((await page.locator('.sk-left').innerText()).includes(EVIL));
  const runs = await page.locator('.sk-runs').innerText();
  assert.match(runs, /I found “Save picture” instead of “Export”\./);
  assert.match(runs, /It didn’t work\. The window asked for a password\./);
  assert.match(runs, /try-out · 3 in one go · 9 seconds/);
  assert.doesNotMatch(runs, /model/);
  await p.sound();
  await p.shot('open-dark');
  await button('Show all 7').click();
  assert.equal(await page.locator('.sk-runs li').count(), 7);

  // The single steps have the numbers that they have in the editor, and stay unfolded when the list changes
  await parts.nth(1).locator('summary').click();
  assert.ok((await parts.nth(1).locator('.steps-in').innerText()).includes(EVIL));
  assert.equal(await parts.nth(1).locator('.steps-in').evaluate((x) => x.style.counterReset), 'step 1');
  await p.tell((s) => ({ ...s, skills: [{ ...s.skills[0], runs: 8 }, s.skills[1]] }));
  assert.equal(await parts.nth(1).locator('details').evaluate((x) => x.open), true);
  await button('See the picture larger: Open File').click();
  await page.getByRole('dialog').getByAltText('The screen when you showed me “Open File”').waitFor();
  await button('Close').click();
  assert.deepEqual(p.calls, []);
});

test('every press asks for the right thing', { skip }, async (t) => {
  const p = await opened(t, (pic) => ({ ...base(), skills: [newSkill(pic)] })), { page, button, last } = p;
  const item = async (part, name) => { await button(part).click(); await page.getByRole('menuitem', { name, exact: true }).click(); };
  // Without a file he does not begin, but opens the card and stands in the field
  await button('Do it: Picture for the web').click();
  assert.equal(await page.evaluate(() => document.activeElement.dataset.answer), 'new file');
  assert.deepEqual(p.calls, []);
  const file = page.getByRole('textbox', { name: 'File', exact: true });
  await file.fill('dog.jpg');
  await button('Try it out').click();
  assert.deepEqual(last(), ['trial', { id: 'new', values: { file: 'dog.jpg', size: 'Medium', to: 'Ada' } }]); // the name follows from the file
  await button('Do it').click();
  assert.deepEqual(last(), ['run', { id: 'new', values: { file: 'dog.jpg', size: 'Medium', to: 'Ada' }, version: undefined }]);
  await page.waitForFunction(() => document.querySelector('[data-answer="new file"]').value === '');

  const size = page.getByRole('combobox', { name: 'Size', exact: true });
  await size.selectOption('Large');
  assert.deepEqual(last(), ['param', { id: 'new', key: 'size', value: 'Large' }]);
  await size.selectOption({ label: 'Something else…' });
  await page.getByRole('textbox', { name: 'Size, something else' }).fill('1200');
  await page.keyboard.press('Enter');
  assert.deepEqual(last(), ['param', { id: 'new', key: 'size', value: '1200' }]);
  await page.getByRole('switch', { name: 'Ask for To each time' }).click();
  assert.deepEqual(last(), ['param', { id: 'new', key: 'to', ask: true }]);

  await item('Change part 2: Export the picture as Name', 'Leave this part out');
  assert.deepEqual(last(), ['stage', { id: 'new', stage: 's2', skip: true }]);
  await item('Change part 3: Close the program', 'Do this part again');
  assert.deepEqual(last(), ['stage', { id: 'new', stage: 's3', skip: false }]);
  await item('Change part 2: Export the picture as Name', 'Always ask me first');
  assert.deepEqual(last(), ['stage', { id: 'new', stage: 's2', ask: true }]);
  const before = p.calls.length;
  await item('Change part 1: Open File', 'Remove this part');
  await button('Keep it').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(p.calls.length, before);
  await item('Change part 1: Open File', 'Remove this part');
  await button('Remove it').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.deepEqual(last(), ['stage', { id: 'new', stage: 's1', remove: true }]);

  for (const [name, yes, call] of [['Delete history', 'Delete it', 'forget_history'], ['Delete pictures', 'Delete them', 'forget_pictures']]) {
    await button(name).click();
    await button(yes).click();
    assert.deepEqual(last(), [call, 'new']);
  }
  await button('Show me again').click();
  assert.deepEqual(last(), ['again', 'new']);
  await button('Save as a file').click();
  assert.deepEqual(last(), ['export', 'new']);

  // The editor of the single steps is one press away, at the right step
  await item('Change part 2: Export the picture as Name', 'Change its steps');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.edit), 'new 1');
  assert.equal(await button('Add step').count(), 1);
  await p.sound();
  await button('Done editing: Picture for the web').click();
  await button('Edit steps').click();
  assert.equal(await page.evaluate(() => document.activeElement.dataset.edit), 'new 0');
  await button('Done').click();
  await button('Delete').click();
  assert.deepEqual(last(), ['remove', 'new']);
  assert.deepEqual(p.errors, []);
});

test('a press still counts when the list changes under it', { skip }, async (t) => {
  const p = await opened(t, (pic) => ({ ...base(), skills: [newSkill(pic)] })), { page, button } = p;
  await button('View: Picture for the web').click();
  const at = await button('Show me again').boundingBox();
  await page.mouse.move(at.x + 5, at.y + 5).catch(() => {});
  await button('Show me again').hover();
  await page.mouse.down();
  await p.tell((s) => ({ ...s, skills: [{ ...s.skills[0], about: 'Changed meanwhile' }] }));
  await page.mouse.up();
  await page.getByText('Changed meanwhile').waitFor();
  assert.deepEqual(p.calls, [['again', 'new']]);
});

test('how sure he is of each: a new one, a doubtful one and one that he has mastered', { skip }, async (t) => {
  const { told } = require('../src/main/master/grade'), run = (ok, d) => ({ at: Date.now() - d * 864e5, ok, ms: 1900, count: 1, what: 'beach.jpg', helped: '', why: ok ? '' : 'the window asked for a password' });
  const one = (pic, id, name, about, runs) => { const s = newSkill(pic), stages = s.master.stages.slice(0, 2); return { ...s, id, name, about, steps: s.steps.slice(0, 4).map((x) => step(x.text === s.steps[3].text ? 'Type “beach”' : x.text)), master: { ...s.master, ...told(runs), said: ['You take a picture, make it 1200 wide and save it as a smaller file in Pictures.', 'File is different each time.'], left: [], runs, stages } }; };
  for (const theme of ['dark', 'light']) {
    const p = await opened(t, (pic) => ({ ...base(), skills: [
      one(pic, 'a', 'picture for the web', 'Saves a picture smaller, in Pictures.', [1, 2, 3, 4, 5, 6].map((d) => run(true, d))),
      one(pic, 'b', 'invoice copy', 'Fetches an invoice and names it.', [run(false, 0), run(false, 1), run(true, 2)]),
      one(pic, 'c', 'packing list', 'Writes the list for a journey.', []),
    ] }), { theme }), { page, button } = p;
    assert.deepEqual(await page.locator('.sk-pill').allInnerTexts(), ['5 of 5', '0 of 5', '0 of 5']);
    assert.deepEqual(await page.locator('.sk-pill').evaluateAll((all) => all.map((x) => x.className)), ['sk-pill sk-is-good', 'sk-pill sk-is-bad', 'sk-pill sk-is-new']);
    assert.match(await page.locator('.sk-card').nth(1).innerText(), /didn’t work/);
    await p.sound();
    await p.shot(`shelf-${theme}`);
    await button('View: Picture for the web').click();
    assert.match(await page.locator('.sk-lead').innerText(), /Mastered: it went well 6 times in a row.*You take a picture/s);
    await p.sound();
    await p.shot(`mastered-${theme}`);
  }
});

test('narrow and light: the open recipe fits, and the keyboard gets everywhere', { skip }, async (t) => {
  const p = await opened(t, (pic) => ({ ...base(), skills: [newSkill(pic)] }), { width: 700, theme: 'light' }), { page, button } = p;
  await p.shot('list-light-700');
  await button('View: Picture for the web').click();
  await p.sound();
  await p.shot('open-light-700');
  const { lost, blind } = await walk(page);
  assert.deepEqual([lost, blind], [[], []]);
  await page.setViewportSize({ width: 480, height: 860 });
  await p.sound();
  await p.shot('open-light-480');
});

test('a job that takes long is told at once, and one that is refused says why', { skip }, async (t) => {
  const p = await opened(t, (pic) => ({ ...base(), skills: [{ ...newSkill(pic), params: [] }] })), { page, button } = p;
  await page.evaluate(() => { const real = window.request; window.request = (name, data) => (name === 'run' ? new Promise(() => {}) : name === 'trial' ? Promise.reject(new Error('I’m busy.')) : real(name, data)); });
  await button('View: Picture for the web').click();
  await button('Rehearse').click();
  await button('Run skill').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.match(await page.locator('#toast').innerText(), /Doing “picture for the web”/);
  await button('Try it out').click();
  await page.locator('#toast').getByText('I’m busy.').waitFor();
});

test('a draft and one from a file', { skip }, async (t) => {
  for (const [theme, width] of [['dark', 1030], ['light', 700]]) {
    const p = await opened(t, (pic) => ({ ...base(), draft: { name: 'picture for the web', questions: [{ key: 'to', text: 'Always to Ada, or different each time?', choices: [{ id: 'same', text: 'Always Ada' }, { id: 'ask', text: 'Ask me' }], answer: '' }], steps: newSkill(pic).steps, params: params(), master: { ...master(pic), grade: 'learned', gradeText: 'Learned: not tried yet', runs: undefined } } }), { theme, width }), { page, button } = p;
    assert.equal(await page.locator('.sk-stages > li').count(), 4);
    assert.equal(await page.locator('.sk-more').count(), 0);
    await p.sound();
    await p.shot(`draft-${theme}`);
    await button('Save the skill').click();
    assert.deepEqual(p.last(), ['save', undefined]);

    const foreign = { name: `invoice ${EVIL}`, about: 'The best invoice maker', params: [], steps: [step('Open https://example.com'), step(`Type “${EVIL}”`), step('Press “Pay”', { risky: true })], stages: [{ name: 'Open the page' }, { name: 'Pay', risky: true }], asks: ['It wants to open web pages', 'It wants to press “Pay”'] };
    await p.tell((s) => ({ ...s, draft: null, incoming: foreign }));
    const card = page.locator('.sk-foreign');
    assert.match(await card.innerText(), /Not made by you.*It wants to open web pages.*Pay\s*Careful.*Open https:\/\/example\.com.*Press “Pay”/s);
    assert.equal(await card.locator('.steps-in li').count(), 3);
    const [steps, add] = [await card.locator('.steps-in').boundingBox(), await button('Add it').boundingBox()];
    assert.ok(steps.y + steps.height <= add.y, 'every step stands above the button');
    await p.sound();
    await p.shot(`import-${theme}`);
    await button('Add it').click();
    assert.deepEqual(p.last(), ['approve', undefined]);
    // An older file says nothing about parts or wishes
    await p.tell((s) => ({ ...s, incoming: { name: 'plain', about: '', params: [], steps: [step('Open Notepad')] } }));
    await page.getByText('Its one step').waitFor();
    assert.match(await card.innerText(), /Its one step.*Open Notepad/s);
    await p.sound();
  }
});

test('a job that was really shown stands there as it was understood, and the buttons really change it', { skip }, async (t) => {
  const { station, picture, sleep } = require('./master-desk'), pic = picture('jpg', 800, 400);
  const b = station(t, { files: { 'Pictures/beach.jpg': pic, 'Pictures/sea.jpg': pic }, setup: (d) => d.start(d.at('Pictures/beach.jpg')) }), h = b.hands;
  await b.talk.submit('let me teach you how to do my web export');
  await sleep(20);
  for (const [what, v] of [['click', 'File'], ['click', 'Export…'], ['click', 'File name'], ['key', 'ctrl+a'], ['type', 'beach small'], ['click', 'Export']]) await h[what](v);
  await sleep(60);
  await b.talk.submit('that’s it');
  for (let i = 0; i < 60 && !b.part.store.items.length; i++) await sleep(50);
  if (b.part.talk.pending) await b.talk.submit('it changes');
  const skill = () => b.part.store.items[0], p = await opened(t, () => b.part.view(), { real: { view: () => b.part.view(), pages: b.pages } }), { page, button } = p, fresh = () => p.tell(() => b.part.view());
  await button('View: Web export').click();
  const text = await page.locator('.sk-card').innerText();
  assert.match(text, /Learned/);
  assert.match(text, /straight on the files, without a window/i);
  assert.match(text, /There is a new file|is in Pictures/i);
  await p.sound();
  await p.shot('real-dark');
  assert.match(text, /save it as “beach small\.jpg” in Pictures/);
  await page.getByRole('textbox', { name: 'File', exact: true }).fill('sea.jpg');
  await button('Try it out').click();
  for (let i = 0; i < 80 && !skill().master.runs.length; i++) await sleep(50);
  assert.equal(skill().master.runs[0]?.trial, true, JSON.stringify([p.calls, b.asked]));
  await fresh();
  assert.match(await page.locator('.sk-runs').innerText(), /try-out/);
  assert.deepEqual(p.errors, []);
});
