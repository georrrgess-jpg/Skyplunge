// Real private page and main process with a synthetic model, in isolated Chromium.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, clean, skip } = require('./documents-home');
const { playwright } = require('./access-checks');
const { inPage } = require('../browser-extension/page');
const { prepare, verify, display } = require('../src/main/compare-tabs/table');

test('25 pairs of rendered tabs, multilingual offers, small print and unavailable stock', { skip, timeout: 90000 }, async (t) => {
  const browser = await playwright().chromium.launch();
  t.after(() => browser.close());
  const window = await browser.newContext();
  // The DOM reader and the local verifier run unchanged. Only the website
  // and the extraction model are fixtures. No seller receives a request.
  await window.route('**/*', (route) => route.fulfill({ contentType: 'text/html', body: '<title>Offer</title><body></body>' }));
  const tabs = await Promise.all([window.newPage(), window.newPage()]);
  const languages = [['Price', 'Sold out'], ['Precio', 'Agotado'], ['Prix', 'Épuisé'], ['Preis', 'Ausverkauft']];
  for (let n = 0; n < 25; n++) {
    const [heading, sold] = languages[n % languages.length];
    const costs = ['€' + (10 + n), '€' + (36 + n)];
    const unavailable = n % 5 === 2, extra = n % 5 === 4;
    const items = await Promise.all(tabs.map(async (p, i) => {
      const url = 'https://offers.invalid/item/' + n + '/' + i;
      await p.goto(url);
      await p.evaluate(({ title, price, detail }) => {
        document.title = title;
        document.body.innerHTML = '<main><h1></h1><p></p><button>Buy now</button><small style="display:block;margin-top:2300px"></small></main>';
        document.querySelector('h1').textContent = title;
        document.querySelector('p').textContent = price + '.';
        document.querySelector('small').textContent = detail;
        window.pressed = 0;
        document.addEventListener('click', () => window.pressed++);
      }, { title: (i ? 'Elm ' : 'Oak ') + n, price: heading + ' ' + costs[i],
        detail: i ? '' : unavailable ? sold : extra ? 'Required monthly fee: €8.' : '' });
      const page = await p.evaluate(inPage, { op: 'read', doc: 'sample-' + i, url, origin: new URL(url).origin });
      assert.equal(page.code, undefined);
      assert.deepEqual(await p.evaluate(() => [window.pressed, scrollY]), [0, 0]);
      return { id: String(i), title: page.title, kind: 'tab', text: page.text };
    }));
    const packet = prepare(items);
    const evidence = costs.map((v, i) => [packet.input[i].findIndex((s) => s.includes(v)), v, 'seller']);
    // The model omitted the monthly fee and stock status, and invented a return policy.
    const table = verify(items, packet, { rows: [['Price', evidence], ['Returns', [[0, '90 days'], null]]] });
    const shown = display({ ...table, priority: { label: 'Total', direction: 'low' } });
    assert.equal(shown.best, extra || unavailable ? '1' : '0', 'offer ' + n);
    assert.ok(shown.columns.every((c) => !c.cells.Returns && c.cells.Price.quote.includes(c.cells.Price.value)));
  }
});

for (const [width, theme] of [[460, 'light'], [1180, 'dark']]) test('Comparison from preview through save at ' + width, { skip }, async (t) => {
  const once = () => ({ output: [{ type: 'message', content: [{ text: JSON.stringify({ rows: [
    ['Price', [[0, '$20'], [0, '$10']]], ['Name', [[0, 'Oak'], [0, 'Pine']]], ['Size', [[0, '20 cm'], [0, '200 mm']]],
  ] }) }] }] });
  const r = await open(t, { page: 'compare-tabs', also: ['compare-tabs'], width, theme, once }), { p, state } = r;
  await p.getByLabel('Links or options, one per line').fill('Oak $20 20 cm\nPine $10 200 mm\nExcluded $9');
  await r.press('Add to preview');
  await p.getByRole('checkbox', { name: /Excluded/ }).uncheck();
  await clean(r, 'compare-preview-' + width);
  await r.press('Compare', { exact: true });
  const priority = p.getByLabel('What matters most to you?');
  await priority.selectOption({ label: 'Lowest total' });
  await p.getByText('Top choice').waitFor();
  assert.equal(await p.locator('thead th').nth(1).locator('span').innerText(), 'Pine');
  assert.equal(await p.locator('tbody th').getByText('Size').count(), 0);
  await r.press('Show matching');
  await p.locator('tbody th').getByText('Size').waitFor();
  await p.locator('summary').first().click();
  await clean(r, 'compare-table-' + width);
  await r.press('Save table');
  await r.press('Start over');
  await r.press('Comparison · 2 options');
  await p.getByText('Top choice').waitFor();
  assert.equal(state.sent.length, 1);
  assert.doesNotMatch(JSON.stringify(state.sent), /Excluded/);
  r.fine();
});

test('Manual rates and duration change the recommendation offline and persist with the saved table', { skip }, async (t) => {
  const once = () => ({ output: [{ type: 'message', content: [{ text: JSON.stringify({ rows: [
    ['Price', [[0, '€12/month'], [0, 'USD 60']]], ['Name', [[0, 'Oak'], [0, 'Pine']]],
  ] }) }] }] });
  const r = await open(t, { page: 'compare-tabs', also: ['compare-tabs'], width: 460, theme: 'light', once }), { p, state } = r;
  await p.getByLabel('Links or options, one per line').fill('Oak €12/month\nPine USD 60');
  await r.press('Add to preview');
  await r.press('Compare', { exact: true });
  await p.getByLabel('What matters most to you?').selectOption({ label: 'Lowest total' });
  await p.getByText('No clear choice').waitFor();
  await p.locator('.ct-rates summary').click();
  await p.getByLabel('Comparison currency').selectOption('USD');
  const rate = p.getByLabel('Rate from EUR to USD');
  await rate.fill('0');
  await r.press('Apply rates');
  await p.getByText(/Enter a positive rate/).first().waitFor();
  await rate.fill('1.25');
  await clean(r, 'compare-manual-rates');
  await r.press('Apply rates');
  await p.getByText('Top choice').waitFor();
  assert.equal(await p.locator('thead th').nth(1).locator('span').innerText(), 'Pine');
  const months = p.getByLabel('Months for the total');
  await months.fill('3');
  await months.blur();
  await p.getByText('Total · 3 mo').waitFor();
  assert.equal(await p.locator('thead th').nth(1).locator('span').innerText(), 'Oak');
  await p.getByText('Original · EUR 12.00/month').click();
  await p.locator('.ct-cell[open] p').getByText('Oak €12/month').waitFor();
  await r.press('Save table');
  await r.press('Start over');
  await r.press('Comparison · 2 options');
  await p.getByText('Total · 3 mo').waitFor();
  await p.getByText('Your rates · 1 EUR = 1.25 USD').click();
  await r.press('Use original currencies');
  await p.getByText('No clear choice').waitFor();
  assert.equal(state.sent.length, 1);
  r.fine();
});
