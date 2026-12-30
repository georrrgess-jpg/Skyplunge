// What Bob sees as a private page, which controls he may press without asking, and the frame around it,
// on made-up pages in a disposable Chromium. Run it beside extension-63-ui.js.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { inPage } = require('../browser-extension/page');

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());

async function fixture(t, html, title = 'Page') {
  const page = await browser.page(t);
  await page.open('play', 1100, 760, ({ html, title }) => {
    if (location.hostname !== 'bob.invalid') return;
    window.stop();
    setTimeout(() => {
      const doc = new DOMParser().parseFromString('<!doctype html><title>' + title + '</title><body>' + html, 'text/html');
      document.replaceChildren(doc.documentElement);
      window.sent = [];
      window.browser = { runtime: { sendMessage: async (m) => sent.push(m) } };
      window.ready = true;
    }, 0);
  }, { html, title });
  const req = await page.evaluate(() => ({ origin: location.origin, url: location.href }));
  let n = 0;
  const read = (extra) => page.evaluate(inPage, { ...req, doc: 'read-' + ++n, op: 'read', ...extra });
  const act = (data) => page.evaluate(inPage, { ...req, doc: 'read-' + n, ...data });
  const find = async (name, extra) => (await read(extra)).elements.find((e) => e.name === name);
  t.after(() => assert.deepEqual(page.errors, []));
  return { page, read, act, find };
}

const filler = ('The council met on Tuesday evening to talk about the new bridge across the river. Several speakers said that the road there floods every spring, ' +
  'and that the ferry cannot carry lorries. A decision is expected before the summer. ').repeat(8);
const menu = '<header><nav><a href="/world">World</a> <a href="/business">Business</a> <a href="/health">Health</a> <a href="/money/banking">Banking</a> <a href="/games">Games</a></nav></header>';
const foot = '<footer><h3>Payment methods</h3><p>Visa, Mastercard, PayPal, Klarna. Credit card and debit card. Forgot your password?</p><a href="/privacy">Privacy</a></footer>';

test('Ordinary pages stay usable although their menus, adverts and hidden boxes name private things', async (t) => {
  const { page, read } = await fixture(t, '<div id="here"></div>');
  const pages = {
    newspaper: menu + '<main><h1>A new bridge for the old town</h1><p>' + filler + '</p><h2>Hospital opens a new wing</h2><p>The hospital said on Monday that patients can use it from June.</p></main>' + foot,
    shop: menu + '<main><h1>Walking shoes</h1><p>' + filler + '</p><p>£45.00</p><button type="button">Add to basket</button></main>' + foot +
      '<div style="display:none"><h2>Sign in</h2><form action="/signin"><input name="email"><input type="password" name="password"></form></div>' +
      '<iframe title="Payment helper" src="about:blank" style="width:1px;height:1px"></iframe>',
    report: menu + '<article><h1>Why the river floods every single spring now</h1><p>' + filler + ' Banks lent less this year. A bank said that its credit card business grew.</p></article>' +
      '<iframe src="https://www.google.com/recaptcha/api2/anchor" title="reCAPTCHA" style="width:256px;height:60px"></iframe>',
  };
  for (const [name, html] of Object.entries(pages)) {
    await page.evaluate((html) => { document.querySelector('#here').innerHTML = html; }, html);
    const report = await read();
    assert.equal(report.code, undefined, name);
    assert.match(report.text, /council met/, name);
    assert.equal(report.careful, undefined, name);
  }
  page.errors.length = 0; // the frame in the report asked for an address, which this browser does not have
});

test('Long pages of a bank, a clinic, a checkout and a safe for passwords stay out, wherever they are', async (t) => {
  const { page, read } = await fixture(t, '<div id="here"></div>');
  const bank = '<main><h1>Good morning</h1><p>' + filler + '</p><table><tr><td>Everyday</td><td>Account number 5511 8820</td></tr><tr><td>Available balance</td><td>$1,204.10</td></tr></table></main>';
  for (const [name, html, why = 'words'] of [
    ['bank', menu + bank + foot],
    ['bank in words', '<main><h2>Overview</h2><p>' + filler + '</p><p>Recent transactions</p><p>Make a wire transfer</p><p>Set up direct deposit</p></main>'],
    ['bank, German', '<main><h2>Guten Morgen</h2><p>' + filler + '</p><p>Kontostand 1.204,10 €</p></main>'],
    ['clinic', '<main><h1>Hello</h1><p>' + filler + '</p><h2>Your medications</h2><p>One tablet every morning</p></main>'],
    ['clinic, born', '<main><p>' + filler + '</p><p>Date of birth: 4 May 1980</p></main>'],
    ['checkout', '<main><h1>Nearly there</h1><p>' + filler + '</p><fieldset><legend>Billing address</legend><input name="street"></fieldset></main>'],
    // Far down and lazy, so that the browser never asks for them.
    ...['https://web.squarecdn.com/v1/single-card.html', 'https://assets.braintreegateway.com/web/3.97/html/hosted-fields-frame.html', 'https://js.authorize.net/v3/a.html', 'https://cdn.plaid.com/link/v2/stable/link.html'].map((src) =>
      ['a box of ' + new URL(src).hostname, '<main><p>' + filler + '</p><iframe loading="lazy" src="' + src + '" style="width:300px;height:60px;margin-top:30000px"></iframe></main>', 'field']),
    ['card in a frame', '<main><p>' + filler + '</p><iframe title="Secure payment input frame" style="width:300px;height:60px"></iframe></main>', 'field'],
    ['passwords', '<main><h1>Everything</h1><p>' + filler + '</p><h3>My password for the shed</h3></main>'],
    ['a code', '<main><p>' + filler + '</p><p>Your verification code is 482913</p></main>'],
    ['sign in', '<main><p>' + filler + '</p><form><input name="email"><input type="password"></form></main>', 'field'],
  ]) {
    await page.evaluate((html) => { document.querySelector('#here').innerHTML = html; }, html);
    const report = await read();
    assert.equal(report.code, 'BLOCKED', name);
    assert.equal(report.why, why, name);
    assert.equal(report.text, undefined);
  }
});

test('On a private site added by hand he works with care, and still never where a password, a card or a code is typed', async (t) => {
  const { page, read, act } = await fixture(t, '<main><h1>Account balance</h1><p>42</p><button type="button">Show more</button></main>');
  assert.equal((await read()).code, 'BLOCKED');
  assert.equal((await read({ hand: true })).careful, true);
  const press = { op: 'click', ref: 1, hand: true };
  assert.equal((await act({ ...press, approved: 'rule' })).code, 'BLOCKED');
  await read({ hand: true });
  assert.ok((await act({ ...press, approved: true })).ok);
  await page.evaluate(() => document.querySelector('main').insertAdjacentHTML('beforeend', '<input autocomplete="cc-number" aria-label="Number">'));
  assert.equal((await read({ hand: true })).code, 'BLOCKED');
});

test('What sends, switches or acts by its address is told apart, and never happens on a rule alone', async (t) => {
  const { page, read, act, find } = await fixture(t, '<main><p>Things</p><button type="button" id="more">Show more</button>' +
    '<form id="f"><label>City <input id="city"></label><button>Continue</button></form><button role="switch" aria-checked="false">Emails</button>' +
    '<a href="/item/7/delete">Seven</a><a href="/list?order=price">By price</a><a href="/news/why-you-should-buy-a-new-bicycle">Bicycles</a>' +
    '<label><input type="checkbox">Red ones</label></main>');
  await page.evaluate(() => {
    window.did = [];
    document.addEventListener('click', (e) => did.push(e.target.id || e.target.textContent), true);
    document.addEventListener('click', (e) => e.preventDefault());
  });
  const report = await read();
  assert.deepEqual(report.elements.map((e) => [e.name, e.act || '']), [['Show more', ''], ['City', ''], ['Continue', 'submit'],
    ['Emails', 'switch'], ['Seven', 'address'], ['By price', ''], ['Bicycles', ''], ['Red ones', '']]);
  for (const { ref, act: kind } of report.elements.filter((e) => e.act)) {
    await read();
    assert.equal((await act({ op: 'click', ref, approved: 'rule' })).code, 'BLOCKED', kind);
  }
  assert.deepEqual(await page.evaluate(() => did), []);
  await read();
  assert.deepEqual(await act({ op: 'click', ref: 1, approved: 'rule' }), { ok: true, name: 'Show more' });
  await read();
  assert.ok((await act({ op: 'fill', ref: 2, value: 'Oslo', approved: 'rule' })).ok);
  // A button that begins to send between the look and the press is a changed control.
  const more = await find('Show more');
  await page.evaluate(() => { const b = document.querySelector('#more'); b.type = 'submit'; b.setAttribute('form', 'f'); });
  assert.equal((await act({ op: 'click', ref: more.ref, approved: 'rule' })).code, 'STALE');
});

test('A link that leads nowhere is a button, and one that votes, cancels or deletes by its address or its framework is told apart', async (t) => {
  const { read, act } = await fixture(t, '<main><p>Things</p><h2 id="part">Part</h2><a href="#">Ship it</a><a href="#part">To the part</a><a href="#/settings">Settings</a><a href="#nowhere">Nowhere</a><span role="link" tabindex="0">Fake</span>' +
    '<a href="/vote?id=3&amp;how=up">Three</a><a href="/orders?action=cancel&amp;id=3">Four</a><a href="/friends/accept/9">Five</a><a href="/news/how-to-vote-in-may">Voting</a>' +
    '<a href="/item/6" data-method="delete">Six</a><a href="/item/7" data-method="get">Seven</a><button type="button" hx-post="/item/8">Eight</button>' +
    '<button type="button" aria-expanded="false">Bridges</button><details><summary>Rivers</summary>Long ones</details><button type="button">Boats</button>' +
    '<form action="/vote"><input type="search" aria-label="Find"><button>Look</button></form></main>');
  const report = await read();
  const told = Object.fromEntries(report.elements.map((e) => [e.name, [e.role, e.act || '', e.opens ? 'opens' : ''].join(' ').trim()]));
  assert.deepEqual(told, { 'Ship it': 'button', 'To the part': 'link', Settings: 'link', Nowhere: 'button', Fake: 'button', Three: 'link address', Four: 'link address', Five: 'link address', Voting: 'link',
    Six: 'link address', Seven: 'link', Eight: 'button submit', Bridges: 'button  opens', Rivers: 'button  opens', Boats: 'button', Find: 'textbox', Look: 'button submit' });
  for (const { ref } of report.elements.filter((e) => e.act)) {
    await read();
    assert.equal((await act({ op: 'click', ref, approved: 'rule' })).code, 'BLOCKED');
  }
});

test('A box that only searches can be sent off, and nothing else can', async (t) => {
  const { page, read, act, find } = await fixture(t, '<form id="s" role="search"><input type="search" aria-label="Search"><button>Go</button></form>' +
    '<form id="m"><input aria-label="Subject" name="subject"><textarea aria-label="Words"></textarea><button>Go on</button></form>');
  await page.evaluate(() => {
    window.sentOff = [];
    for (const f of document.forms) f.onsubmit = (e) => { e.preventDefault(); sentOff.push(f.id + ':' + f.elements[0].value); };
  });
  const box = await find('Search');
  assert.equal(box.act, 'search');
  assert.equal((await act({ op: 'enter', ref: box.ref, approved: 'rule' })).code, 'BLOCKED', 'an empty box');
  await read();
  assert.ok((await act({ op: 'fill', ref: box.ref, value: 'bridges', approved: 'rule' })).ok);
  await read();
  assert.ok((await act({ op: 'enter', ref: box.ref, approved: 'rule' })).ok);
  const go = await find('Go');
  assert.equal(go.act, undefined);
  assert.equal((await find('Go on')).act, 'submit');
  const subject = await find('Subject');
  assert.equal((await act({ op: 'enter', ref: subject.ref, approved: true })).code, 'BLOCKED');
  assert.deepEqual(await page.evaluate(() => sentOff), ['s:bridges']);
});

test('Links to other sites are only offered under All sites, and a link for a new tab opens in this one', async (t) => {
  const { page, read, act, find } = await fixture(t, '<a href="https://other.example.org/a" target="_blank">Other</a><a href="/there" target="_blank">There</a>' +
    '<a href="http://plain.example.org/">Plain</a><a href="https://other.example.org/login">Door</a>');
  assert.deepEqual((await read()).elements.map((e) => e.name), ['There']);
  const wide = await read({ wide: true });
  assert.deepEqual(wide.elements.map((e) => [e.name, e.to]), [['Other', 'https://other.example.org'], ['There', undefined]]);
  await page.evaluate(() => {
    window.aims = [];
    document.addEventListener('click', (e) => { e.preventDefault(); aims.push(e.target.target); });
  });
  const there = await find('There');
  assert.ok((await act({ op: 'click', ref: there.ref, approved: 'rule' })).ok);
  assert.deepEqual(await page.evaluate(() => [aims, document.querySelectorAll('a')[1].target]), [['_self'], '_blank']);
});

test('The frame shows Bob and Stop, leaves the rest of the page to the person, and ends with one press', async (t) => {
  const { page, read, act } = await fixture(t, '<main style="height:2000px"><button id="own" style="position:fixed;left:400px;top:300px">Own</button></main>');
  const cdp = page.context().newCDPSession();
  // Without motion the label is there at once. This browser draws no frames in which it could slide in.
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await read();
  const at = (x, y) => page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return el.id || el.tagName; }, [x, y]);
  assert.equal(await at(410, 308), 'own', 'the light around the page catches no clicks');
  assert.equal(await at(1, 400), 'DIV');
  for (const type of ['mousePressed', 'mouseReleased']) await cdp.send('Input.dispatchMouseEvent', { type, x: 1040, y: 14, button: 'left', clickCount: 1 });
  await page.waitFor(() => sent.length);
  assert.deepEqual(await page.evaluate(() => sent), [{ type: 'stop', doc: 'read-1' }]);
  assert.equal((await act({ op: 'scroll', direction: 'down' })).code, 'STALE');
});
