'use strict';
// The page "Mark what matters", and the marks over the window of another program, in Chromium: light, dark, narrow and wide.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { open, clean, skip, tool } = require('./documents-home');
const { faint, look } = require('./access-checks');
const { make } = require('../src/main/rules/pages');

const TEXT = ['Lease of a workshop', 'The landlord lets the workshop at 4 Mill Lane to the tenant from 1 May. The rent is 640 crowns a month and is due on the third working day. The parties have looked at the rooms together, and both think that they are in good order.',
  'The lease runs for two years. It renews by itself for another year unless one party gives notice three months before the end. The walls are white, and the floor is made of oak, which was laid in the spring of last year by a local firm.',
  'The tenant pays for repairs up to 300 crowns each. The landlord is not liable for tools that are stolen from the yard. In the yard there is room for two cars, and there is a tap that everybody in the house may use for watering the plants.',
  'Keys are handed over on the first day. There are three of them, and each has a number. The house was built long ago, and a small brook runs behind it, where the children of the neighbors like to play on warm days in the summer.',
  ...Array.from({ length: 6 }, (_, i) => `In the ${['kitchen', 'hall', 'cellar', 'attic', 'garden', 'office'][i]} there is an old table that nobody has moved for years. It stands beside the window, and in the evening the light falls on it from the street. Somebody once wrote a name on the wood, which can still be read when it is wet.`)];
const lease = () => { const file = path.join(fs.mkdtempSync(path.join(home, 'marks-ui-')), 'Lease of a workshop.docx'); fs.writeFileSync(file, make({ 'word/document.xml': `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${TEXT.map((x, i) => `<w:p>${i ? '' : '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>'}<w:r><w:t>${x}</w:t></w:r></w:p>`).join('')}</w:body></w:document>` })); return file; };
const once = (body) => {
  const { sentences, purpose } = JSON.parse(body.input[0].content[0].text), n = (re, kind) => [parseInt(sentences.find((s) => re.test(s)), 10), kind];
  return { output: [{ type: 'message', content: [{ text: JSON.stringify({ marks: [n(/three months/, purpose ? 'answer' : 'main'), n(/not liable/, 'against'), n(/640/, 'number'), n(/Keys are/, 'main'), n(/two years/, 'main'), n(/repairs/, 'number')] }) }] }] };
};

for (const [width, theme] of [[1180, 'dark'], [1180, 'light'], [460, 'dark'], [460, 'light']]) test(`The page at ${width} px, ${theme}`, { skip }, async (t) => {
  const r = await open(t, { page: 'marks', also: ['marks'], width, theme, once, height: 900 }), { p } = r;
  await clean(r, `marks-empty-${width}-${theme}`);
  assert.equal(await p.getByRole('button', { name: 'Mark what I was reading' }).count(), 0, 'only where there are windows to look at');
  await p.getByLabel('What do you want to know?').fill('How do I get out of it?');
  r.state.picked = [lease()];
  await r.press('Choose a file');
  await p.getByRole('heading', { name: 'Lease of a workshop.docx' }).waitFor();
  assert.match(await p.locator('.mw-now header').innerText(), /% of \d+ words · chosen for [\s\S]*For: How do I get out of it\?/);
  assert.match(await p.locator('.mw-list').innerText(), /three months before the end\.\s+Answer/);
  await clean(r, `marks-now-${width}-${theme}`);
  await p.getByRole('radio', { name: 'More' }).click();
  await p.waitForFunction(() => /640/.test(document.querySelector('.mw-list').textContent));
  await p.getByRole('button', { name: /^Speaks against it/ }).click();
  await p.waitForFunction(() => document.querySelectorAll('.mw-list li').length === 1);
  assert.match(await p.locator('.mw-list').innerText(), /not liable/);
  assert.equal(r.state.sent.length, 1, 'asked once, whatever is looked at afterwards');
  await r.press('Save a marked copy');
  await p.getByText('beside the original').first().waitFor();
  assert.ok(fs.existsSync(r.state.picked[0].replace('.docx', ' - marked.docx')));
  await r.press('Take the marks away');
  await p.getByRole('heading', { name: 'Marked before' }).waitFor();
  await clean(r, `marks-kept-${width}-${theme}`);
  await p.locator('.mw .row .btn').click();
  await p.waitForFunction(() => !/Marked before/.test(document.body.innerText));
});

for (const night of [false, true]) test(`Marks over a ${night ? 'dark' : 'light'} window: two colors, signs, and the counter at the edge`, { skip }, async (t) => {
  const browser = await tool.chromium.launch(), root = path.join(__dirname, '../src/renderer');
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width: 900, height: 620 } });
  await p.route('**/*', (route) => { const f = path.join(root, new URL(route.request().url()).pathname); return fs.existsSync(f) && fs.statSync(f).isFile() ? route.fulfill({ path: f }) : route.fulfill({ status: 404 }); });
  await p.addInitScript(() => { const heard = {}; window.tell = (n, d) => (heard[n] || []).forEach((fn) => fn(d)); window.bobApi = { ease: {}, on: (n, fn) => (heard[n] ||= []).push(fn), send() {} }; });
  await p.goto('https://bob.invalid/onscreen.html');
  const boxes = await p.evaluate(({ TEXT, night }) => {
    document.documentElement.style.background = document.body.style.background = night ? '#1d1f27' : '#ffffff';
    const page = document.createElement('div');
    page.style.cssText = `position:absolute;left:110px;top:34px;width:620px;font:17px/1.6 Georgia,serif;color:${night ? '#e8e8ec' : '#1c1c20'}`;
    page.innerHTML = TEXT.slice(0, 5).map((x, i) => (i ? `<p>${x.replace(/[^.]+\./g, (s) => `<span>${s}</span>`)}</p>` : `<h1 style="font-size:26px">${x}</h1>`)).join('');
    document.body.prepend(page);
    const of = (re) => [...[...page.querySelectorAll('span')].find((s) => re.test(s.textContent)).getClientRects()].map((r) => ({ x: r.x, y: r.y + 4, w: r.width, h: r.height - 6 }));
    return [of(/640/), of(/three months/), of(/not liable/), of(/Keys are/)];
  }, { TEXT, night });
  const data = (at) => ({ marks: boxes.map((b, i) => ({ kind: [1, 2, 3, 0][i], night, now: i === at - 1, left: 110, boxes: b })), count: { at, of: 14, x: 899, y: 310, night } });
  await p.waitForFunction(() => window.tell);
  await p.evaluate((d) => tell('signs:marks', d), data(3));
  assert.equal(await p.locator('.mk-count').innerText().then((s) => s.replace(/\s+/g, ' ')), '3 of 14 ↑ ↓ Esc');
  const colors = await p.evaluate(() => [...new Set([...document.querySelectorAll('.mk-words')].map((e) => getComputedStyle(e).backgroundColor))]);
  assert.equal(colors.length, 2);
  assert.equal(await p.locator('.mk-sign').count(), 4);
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.marks-light')).pointerEvents), 'none');
  assert.equal(await p.evaluate(() => document.querySelector('.marks-light').getAttribute('aria-hidden')), 'true');
  if (process.env.BOB_DOCUMENTS_SHOTS) await p.waitForTimeout(400), await p.screenshot({ path: path.join(process.env.BOB_DOCUMENTS_SHOTS, `marks-over-${night ? 'dark' : 'light'}.png`) });
  // The counter keeps clear of the edge, and its words can be read.
  const box = await p.locator('.mk-count').boundingBox();
  assert.ok(box.x + box.width <= 880 && box.x > 780);
  const reader = await browser.newPage(), seen = await p.evaluate(look);
  assert.deepEqual(await faint(p, reader, seen.words.filter((w) => w.x > 780), 4.5), []);
  await p.evaluate(() => tell('signs:clear', 'marks'));
  assert.equal(await p.locator('.marks-light').count(), 0);
});
