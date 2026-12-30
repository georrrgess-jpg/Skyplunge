// Bob's end of the browser link since version 7, against the extension's own session.js: which steps he
// asks about, where a value may go, and that a tab is always the one that was meant.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { browser, A, B, EVERY } = require('./fake-browser');
const { command } = require('../src/main/browser-link/host-wire');
const { bindAgent } = require('../src/main/browser-link/agent');
const { controller } = require('../src/main/browser-link/controller');
const { doubt, carried } = require('../src/main/browser-link/harmless');
const { Outside } = require('../src/main/outside');

const noop = () => {};
const items = (...list) => list.map(([role, name, more], i) => ({ ref: i + 1, role, name, ...more }));
const show = (elements, text = 'Words') => () => ({ title: 'Work', text, tables: [], elements: elements.map((e) => ({ ...e })) });

/** Bob with a browser in front whose extension is the real one */
function linked(t, set = {}) {
  const w = browser(t, set), questions = [], calls = [], settings = { approval: 'risky', ...set.settings };
  const window = () => ({ id: 41, exe: 'chrome.exe', title: `${w.tabs.find((v) => v.active)?.title} - Google Chrome`, x: 0, y: 0, width: 900, height: 700 });
  const outside = new Outside();
  const agent = {
    running: true, wish: '', request: '', outside, front: () => w.front || window(), refused: false,
    askApproval: async (q) => { questions.push(q); await w.asked?.(); return { yes: w.answer ?? true }; },
    bring: async (id) => { calls.push(['bring', id]); w.front = null; },
    browsers: { said: '', wantedExe: () => w.wanted || null, find: () => ({ key: 'chrome', exe: 'chrome' }) },
  };
  const ctx = { agent, settings: { get: (k) => settings[k], key: () => '' }, talk: { emit: (...a) => calls.push(['said', a[1]?.text]) },
    input: { windowInfo: () => window(), listWindows: () => [window()] },
    uia: { address: async () => ({ address: w.tabs.find((v) => v.active)?.url, hidden: false }) } };
  const host = { status: () => ({ connected: w.connected || ['chrome'], supported: true }),
    async request(name, body, { signal } = {}) {
      const { id, ...packet } = command(body);
      assert.equal(name, 'chrome');
      signal?.throwIfAborted();
      calls.push([packet.op, packet.approved]);
      // An extension from before version 7 refuses what it does not know.
      const r = w.old && ['find', 'open', 'show', 'shut', 'enter'].includes(packet.op) ? { ok: false, code: 'PERMISSION', error: 'no' } : await w.s.request(packet);
      if (!r.ok) throw Object.assign(Error(r.error), { code: r.code });
      return r.result;
    } };
  const ledger = { add: noop, sites: () => [] };
  const link = bindAgent(ctx, host, ledger, noop, () => false, { patience: 5000 });
  t.after(() => link.finish());
  return Object.assign(w, { agent, ctx, host, ledger, link, questions, calls, settings,
    did: (op) => calls.filter(([o]) => o === op).map(([, how]) => how),
    batch: () => (w.last = { signal: AbortSignal.timeout(20000), notes: [], acts: [], deny: () => calls.push(['deny']) }),
    step: (cmd) => link.step(cmd, w.batch()) });
}

test('Where the site is open to Bob he clicks and fills without a question, and still asks before a step that matters', async (t) => {
  const w = linked(t);
  await w.allow(EVERY);
  w.page = show(items(['button', 'Show details'], ['textbox', 'City'], ['button', 'Send'], ['button', 'Continue', { act: 'submit' }], ['link', 'Next page'], ['button', 'Jetzt kaufen'], ['button', 'Dark mode', { act: 'switch' }]));
  await w.step({ op: 'press', names: ['Show details'] });
  assert.equal(w.last.committed, undefined, 'nothing went out that would need a second look');
  await w.step({ op: 'set', names: ['City'], text: 'Oslo' });
  await w.step({ op: 'press', names: ['Next page'] });
  assert.deepEqual(w.questions, []);
  assert.deepEqual([...w.did('click'), ...w.did('fill')], ['rule', 'rule', 'rule']);
  for (const name of ['Send', 'Continue', 'Jetzt kaufen', 'Dark mode']) await w.step({ op: 'press', names: [name] });
  assert.equal(w.questions.length, 4);
  assert.match(w.questions[0], /Press “Send” on https:\/\/work\.example\.org\?/);
  assert.deepEqual(w.did('click').slice(2), [true, true, true, true]);
  assert.equal(w.last.committed, true);
  w.answer = false;
  await assert.rejects(w.step({ op: 'press', names: ['Send'] }), /unchanged/);
  assert.equal(w.agent.refused, true);
  assert.equal(w.did('click').length, 6);
});

test('With an extension from before version 7 his steps with tabs go the ordinary way, and none of them ends in an error', async (t) => {
  const w = linked(t);
  w.old = true;
  await w.allow(EVERY);
  w.agent.request = 'close this tab';
  assert.equal(await w.step({ op: 'key', combos: [['ctrl', 'w']] }), false);
  assert.equal(await w.link.tab('Work', {}), false);
  assert.equal(await w.link.tab('Work', { closing: true }), false);
  assert.equal(await w.link.open('https://example.org/', 'chrome'), null);
  assert.equal(w.agent.refused, false);
  assert.deepEqual(w.questions, []);
});

test('He asks before each step where the site is only open once, was allowed before version 7, or they want to be asked every time', async (t) => {
  for (const set of [
    async (w) => { w.store = {}; await w.read(); w.granted.add(A + '/*'); await w.s.ui({ type: 'choose', ticket: w.panels[0].url.split('#')[1], choice: 'once' }, { id: 'fixture', url: w.panels[0].url, tab: w.panels[0] }); },
    async (w) => { await w.allow(EVERY); w.settings.approval = 'always'; },
  ]) {
    const w = linked(t);
    await set(w);
    await w.step({ op: 'press', names: ['Show more'] });
    assert.equal(w.questions.length, 1);
    assert.deepEqual(w.did('click'), [true]);
  }
  const old = linked(t, { stored: { [A]: 'always' }, granted: [A + '/*'] });
  await old.step({ op: 'press', names: ['Show more'] });
  assert.equal(old.questions.length, 1);
});

test('Words that make a step risky are those of risk.js, in every language it knows, and whatever agrees to something is asked', () => {
  const page = { free: true, origin: A, title: 'T', text: 'This site uses cookies.', elements: [] };
  const click = (name, more) => doubt(page, 'click', { role: 'button', name, ...more });
  for (const name of ['Send', 'Buy now', 'Pay', 'Delete', 'Publish', 'Sign in', 'Log out', 'Subscribe', 'Löschen', 'Envoyer', 'Comprar', 'Elimina', 'Verwijderen', '送信', '购买', 'OK', 'Yes', 'Don’t save', 'I agree', 'Accept', 'Accept terms', 'Zustimmen', 'Follow', 'Confirm booking', 'Vote',
    'Einloggen', 'Se connecter', 'Iniciar sesión', 'Accedi', 'Inloggen', 'ログイン', 'Continue with Google', 'Bid', 'Invite', 'Share', 'Comment', 'Merge pull request', 'Turn off two-step verification',
    'Accept cookies', 'Accept all cookies', 'Alle akzeptieren', 'I agree to the terms and cookie policy']) assert.ok(click(name), name);
  for (const name of ['Show more', 'Next', 'Close', 'Search', 'Filter by price', 'Menu', 'Reject all', 'Necessary cookies only', 'Accept only necessary cookies', 'Continue without accepting', 'Got it', 'Share price', '12 comments', 'Bid history of 2025 results', 'Add to cart', 'Reviews', '3', 'Weiter', 'Read the article']) assert.equal(click(name), '', name);
  for (const name of ['Buy tickets', 'Sign in', 'Delete account', 'Unsubscribe']) assert.ok(doubt(page, 'click', { role: 'link', name }), name);
  for (const name of ['More about the bridge', 'Page 2', 'Contact']) assert.equal(doubt(page, 'click', { role: 'link', name }), '', name);
  assert.ok(doubt({ ...page, free: undefined }, 'click', { role: 'button', name: 'Show more' }));
  assert.ok(doubt(page, 'enter', { role: 'textbox', name: 'Name' }));
});

test('A button is pressed unasked only when its words say that it shows, turns or narrows something', () => {
  const page = { free: true, origin: A, title: 'T', text: 'The bridge is open.', elements: [] };
  const click = (name, more, on = page, extra) => doubt(on, 'click', { role: 'button', name, ...more }, extra);
  for (const name of ['Apply', 'Upload', 'Reset', 'Clear all', 'Archive', 'Disconnect', 'Confirm', 'Continue', 'Proceed', 'Save', 'Done', 'Leave group', 'End call', 'Message seller', 'Claim offer', 'Top up', 'Place bet', 'Retweet', 'Upvote',
    'Fork', 'Deploy to production', 'Restart', 'Kick', 'Decline', 'Mark all as read', 'Request refund', 'Grant access', 'Go live', 'Order again', 'Choose file', 'Hide', 'Yes', 'No', 'Go', '❤', '👍', '🗑', '×', '+', '✓', '⋮',
    'Log in to see prices', 'Sign up to read more', 'Show more (Buy now)', 'View and pay', 'Show more and follow', 'Next & submit', 'Open a bank account', 'Switch to annual billing', 'Show my location', 'Close account', 'Reject all',
    'Hochladen', 'Bestätigen', 'Zur Kasse', 'Alle löschen', 'Konto schließen', 'Ansehen und bestellen', 'Valider', 'Déconnexion', 'Guardar', 'Tramitar pedido', 'Conferma', 'Opslaan', 'Aceitar', 'Zatwierdź', 'Подтвердить', '確定', '投稿する', '确认', '提交',
    '확인', 'تأكيد', 'אישור', 'Onayla', 'Köp', 'Slet', 'Osta', 'Koupit', 'Törlés', 'Trimite', 'Αγορά', 'ยืนยัน', 'Gửi', 'Hapus', 'खरीदें', 'Vrumf']) assert.ok(click(name), name);
  for (const name of ['Show details', 'View order', 'See all reviews', 'Show comments', 'Load more results', 'Close dialog', 'Clear filters', 'Apply filters', 'Reset search', 'Reviews (128)', 'Shipping & returns', 'Page 4', 'XL', '42', 'Next ›', '› (Next page)', 'Sort by: Newest',
    'Check availability', 'Mehr anzeigen', 'Details anzeigen', 'Schließen', 'Voir plus', 'Fermer', 'Ver más', 'Cerrar', 'Mostra altro', 'Chiudi', 'Meer tonen', 'Sluiten', 'Ver mais', 'Fechar']) assert.equal(click(name), '', name);
  // What the page itself says about it, and what the person has said.
  assert.equal(click('Vrumf', { opens: true }), '');
  assert.ok(click('Delete', { opens: true }));
  assert.equal(click('Ocean blue', {}, page, { said: 'take the ocean blue one' }), '');
  assert.ok(click('Ocean blue', {}, page, { said: 'take the blue one' }));
  assert.ok(click('Apply', {}, page, { said: 'press apply' }));
  // Going on is harmless, but not where it orders something or agrees to it.
  for (const text of ['Order summary. Total due 40 EUR', 'By clicking Next you agree to our terms.']) for (const name of ['Next', 'Weiter']) assert.ok(click(name, {}, { ...page, text }), text);
  assert.equal(click('Next', {}, { ...page, text: 'By continuing you agree to our cookies.' }), '');
  for (const name of ['Köp', 'Upvote', '👍', '购买', 'Kup teraz', 'Disconnect']) assert.ok(doubt(page, 'click', { role: 'link', name }), name);
  for (const name of ['Archive', 'Share price news', 'Over the river', '›']) assert.equal(doubt(page, 'click', { role: 'link', name }), '', name);
  for (const name of ['Make my profile public', 'Email me offers', 'Gift wrap']) assert.ok(doubt(page, 'click', { role: 'checkbox', name }), name);
  assert.equal(doubt(page, 'click', { role: 'checkbox', name: 'Red ones' }), '');
});

test('What Bob has only read elsewhere is not typed into a site without a question', async (t) => {
  assert.equal(carried('running shoes', { said: 'find running shoes', heard: 'running shoes' }), false);
  assert.equal(carried('482913', { said: 'log me in', heard: 'Your code is 482913' }), true);
  assert.equal(carried('the quick answer', { said: '', heard: 'nothing like it' }), false);
  const w = linked(t);
  await w.allow(EVERY);
  w.page = show(items(['textbox', 'Comment'], ['textbox', 'Search', { act: 'search' }]));
  w.agent.wish = 'search for blue finch';
  w.agent.outside.add('Dear Dana, the invoice of Harrow Mills comes to 4310.');
  await w.step({ op: 'set', names: ['Search'], text: 'blue finch' });
  assert.deepEqual(w.questions, []);
  await w.step({ op: 'set', names: ['Search'], text: 'Harrow Mills 4310' });
  assert.match(w.questions[0], /Fill “Search”.*“Harrow Mills 4310”/);
  await w.step({ op: 'set', names: ['Comment'], text: 'write to dana@example.org' });
  assert.equal(w.questions.length, 2);
  w.agent.wish = 'put dana@example.org in the comment';
  await w.step({ op: 'set', names: ['Comment'], text: 'dana@example.org' });
  assert.equal(w.questions.length, 2);
});

test('Set with Enter fills a search box and presses Enter in just that one; nowhere else', async (t) => {
  const w = linked(t);
  await w.allow(EVERY);
  w.page = show(items(['textbox', 'Search', { act: 'search' }], ['textbox', 'Name']));
  await w.step({ op: 'set', names: ['Search'], text: 'finch', enter: true });
  assert.deepEqual([w.did('fill'), w.did('enter'), w.questions], [['rule'], ['rule'], []]);
  await assert.rejects(w.step({ op: 'set', names: ['Name'], text: 'Finch', enter: true }), /press the button that sends it/);
  assert.equal(w.agent.refused, false);
  assert.deepEqual(w.did('fill'), ['rule']);
});

test('A name that is not there and a page that changed are his to put right: the task goes on', async (t) => {
  const w = linked(t);
  await w.allow(EVERY);
  await assert.rejects(w.step({ op: 'press', names: ['Nothing like it'] }), (e) => e.pushedBack && /exactly that name/.test(e.message));
  w.page = show(items(['button', 'Open'], ['button', 'Open']));
  await assert.rejects(w.step({ op: 'press', names: ['Open'] }), /Several controls/);
  assert.equal(w.agent.refused, false);
  assert.equal(await w.step({ op: 'read' }), true);
  // Still loading at first: he looks again by himself.
  w.get(1).status = 'loading';
  setTimeout(() => { delete w.get(1).status; }, 100);
  assert.equal(await w.step({ op: 'read' }), true);
});

test('While the browser asks about a site Bob waits, and goes on by himself after the yes', async (t) => {
  const w = linked(t);
  w.page = show(items(['button', 'Show more']), 'The bridge is open.');
  const work = w.step({ op: 'read' });
  for (let i = 0; !w.panels.length && i < 100; i++) await new Promise((r) => setTimeout(r, 10));
  assert.match(w.calls.find(([k]) => k === 'said')[1], /Choose in your browser/);
  w.granted.add(A + '/*');
  assert.ok((await w.s.ui({ type: 'choose', ticket: w.panels[0].url.split('#')[1], choice: 'once' }, { id: 'fixture', url: w.panels[0].url, tab: w.panels[0] })).ok);
  assert.equal(await work, true);
  assert.match(w.last.notes[0], /The bridge is open/);
  assert.equal(w.panels.length, 1);
});

test('A "not now" to the browser ends it at once, without a second question', async (t) => {
  const w = linked(t), at = Date.now();
  const work = assert.rejects(w.step({ op: 'read' }), /Choose access/);
  for (let i = 0; !w.panels.length && i < 100; i++) await new Promise((r) => setTimeout(r, 10));
  await w.s.ui({ type: 'choose', ticket: w.panels[0].url.split('#')[1], choice: 'cancel' }, { id: 'fixture', url: w.panels[0].url, tab: w.panels[0] });
  await work;
  assert.ok(Date.now() - at < 3000);
  assert.equal(w.agent.refused, true);
  assert.equal(w.panels.length, 1);
});

test('A private site that was added by hand is read, and each step there is asked about', async (t) => {
  const bank = 'https://bank.example.org', w = linked(t);
  w.tab(3, bank + '/', { active: true }), (w.get(1).active = false);
  await assert.rejects(w.step({ op: 'read' }), /active tab/);
  w.link.finish();
  await w.allow(bank, 'hand');
  assert.equal(await w.step({ op: 'read' }), true);
  await w.step({ op: 'press', names: ['Show more'] });
  assert.equal(w.questions.length, 1);
});

test('A click that leads to another site under All sites is followed, with one lease at a time', async (t) => {
  const w = linked(t);
  await w.allow(EVERY);
  await w.step({ op: 'press', names: ['Other'] });
  w.get(1).url = B + '/next';
  await w.s.changed(1, { url: B + '/next' }, w.get(1));
  assert.equal(await w.step({ op: 'read' }), true);
  assert.equal(w.agent.refused, false);
  assert.deepEqual(w.questions, []);
});

test('A tab is shown by its number, and its window comes to the front', async (t) => {
  const w = linked(t);
  assert.equal(await w.link.tab('letters'), true);
  assert.equal(w.get(2).active, true);
  assert.deepEqual(w.calls.map(([op]) => op).filter((op) => op !== 'tabs'), ['find', 'show']);
  // Another window of another program lies on top.
  w.front = { id: 7, exe: 'notepad.exe', title: 'Notes' };
  assert.equal(await w.link.tab('work'), true);
  assert.deepEqual(w.calls.filter(([op]) => op === 'bring'), [['bring', 41]]);
  // The page went on between looking it up and showing it.
  const send = w.host.request;
  w.host.request = async (b, body, o) => { if (body.op === 'show') w.get(body.tabId).url += '/on'; return send(b, body, o); };
  await assert.rejects(w.link.tab('letters'), /went on to another page/);
  assert.equal(w.get(2).active, false);
});

test('Two tabs that fit are never guessed between: he gets their numbers, and goes by the number', async (t) => {
  const w = linked(t);
  await w.allow(EVERY);
  w.tab(3, 'https://docs.example.org/a', { title: 'Budget' }), w.tab(4, 'https://docs.example.org/b', { title: 'Plan' });
  await assert.rejects(w.link.tab('docs'), (e) => e.many && e.pushedBack && /2 tabs fit “docs”: #3 docs\.example\.org “Budget” · #4 .*tab #3/.test(e.message));
  assert.equal(await w.link.tab('#4'), true);
  assert.equal(w.get(4).active, true);
  await assert.rejects(w.link.tab('#99'), /not there any more/);
  // A tab the link may not touch fits as well, or none does: that is for the ordinary way.
  w.tab(5, 'https://bank.example.org/plan', { title: 'Plan' });
  assert.equal(await w.link.tab('plan'), false);
  assert.equal(await w.link.tab('nothing like it'), false);
  // The name of a website means the site, not a page that writes about it.
  w.tab(6, 'https://news.example.com/x', { title: 'How docs work' });
  assert.equal(await w.link.tab('docs', { site: true }), true);
  assert.equal(w.tabs.find((v) => v.active).url, 'https://docs.example.org/b');
  w.connected = [];
  assert.equal(await w.link.tab('work'), false);
});

test('Closing a tab: what they asked for goes, what Bob opened goes, and anything else is asked about', async (t) => {
  const w = linked(t);
  w.agent.wish = 'find me a cheap hotel';
  w.answer = false;
  await assert.rejects(w.link.tab('letters', { closing: true }), /stay open/);
  assert.match(w.questions[0], /^Close the tab on other\.example\.org\?$/, 'without its title, since the site is not allowed');
  assert.ok(w.get(2));
  assert.equal(w.agent.refused, true);
  w.agent.wish = 'close the letters tab';
  assert.equal(await w.link.tab('letters', { closing: true }), true);
  assert.equal(w.get(2), undefined);
  assert.equal(w.questions.length, 1);
  w.agent.wish = 'find me a cheap hotel';
  assert.equal((await w.link.open('https://hotels.example.net/')).key, 'chrome');
  assert.equal(await w.link.tab('hotels', { closing: true }), true);
  assert.equal(w.questions.length, 1);
  assert.deepEqual(w.did('shut'), [true, 'rule']);
  // Said outright, without a task that could have misread it.
  w.agent.running = false;
  w.tab(8, 'https://maps.example.org/');
  assert.equal(await w.link.tab('maps', { closing: true }), true);
  assert.equal(w.questions.length, 1);
  await assert.rejects((w.tab(9, 'https://form.example.org/'), w.closing = () => false, w.link.tab('form', { closing: true })), /asks something before it closes/);
});

test('Ctrl+W closes the tab that is in front by its number, and asks unless they wanted that', async (t) => {
  const w = linked(t), key = { op: 'key', combos: [['ctrl', 'w']] };
  w.agent.wish = 'sum up this page';
  w.answer = false;
  await assert.rejects(w.step(key), /stay open/);
  w.link.finish();
  w.agent.wish = 'close this tab please';
  assert.equal(await w.step(key), true);
  assert.equal(w.get(1), undefined);
  assert.equal(w.questions.length, 1);
  // A page the link has no part in is closed by the ordinary key.
  w.tab(3, 'https://bank.example.org/', { active: true }), (w.get(2).active = false);
  assert.equal(await w.step(key), false);
  assert.ok(w.get(3));
});

test('While he works in a linked page, keys that only change the tab still go, and others do not', async (t) => {
  const w = linked(t);
  await w.allow(EVERY);
  await w.step({ op: 'read' });
  for (const combo of [['ctrl', 'tab'], ['ctrl', '3'], ['alt', 'left']]) assert.equal(await w.step({ op: 'key', combos: [combo] }), false);
  assert.equal(await w.step({ op: 'tab', name: 'letters' }), false);
  for (const combo of [['enter'], ['delete'], ['ctrl', 'v']]) await assert.rejects(w.step({ op: 'key', combos: [combo] }), /named control/);
});

test('Private addresses are opened in the ordinary way, and nothing is opened twice when the answer is late', async (t) => {
  const w = linked(t), send = w.host.request;
  assert.equal(await w.link.open('https://bank.example.org/'), null);
  assert.equal(await w.link.open('http://plain.example.org/'), null);
  assert.equal(w.tabs.length, 2);
  w.host.request = async (b, body) => { if (body.op === 'open') throw Object.assign(Error(), { code: 'timeout' }); return send(b, body); };
  assert.equal((await w.link.open('https://maps.example.org/')).key, 'chrome');
});

test('In the window of Browser link a saved value is always shown before it is filled in', async (t) => {
  const w = linked(t), asked = [];
  await w.allow(EVERY);
  w.page = show(items(['textbox', 'Company'], ['button', 'Show more']));
  const ui = controller(w.ctx, { host: w.host, ledger: w.ledger, forms: { count: () => 1, lookup: (p, ref) => (ref === 1 ? 'Blue Finch' : null) }, check: noop, changed: noop, save: noop, confirm: async (...a) => { asked.push(a.join('\n')); return true; } });
  t.after(() => ui.restart());
  const run = (args) => ui.run({ revision: ui.view().revision, ...args }, noop);
  await run({ op: 'tabs' });
  await run({ op: 'read', tab: ui.view().tabs[0] });
  await run({ op: 'reuse' });
  assert.match(asked[0], /Company.*Blue Finch/s);
  await run({ op: 'click', ref: 2 });
  assert.equal(asked.length, 1);
  assert.deepEqual(w.did('click'), ['rule']);
});

test('Going to a tab and opening an address ask the extension first, and only then look at the screen', async () => {
  const { Agent } = require('../src/main/agent'), seen = [];
  const at = { input: { listWindows: () => (seen.push('screen'), []) }, browsers: { meant: (b) => b, launch: async () => (seen.push('launch'), { key: 'chrome', exe: 'chrome' }) }, raise: async ({ exe }) => seen.push('raise ' + exe),
    browserTab: async (name, how) => (seen.push([name, how.closing]), true), browserOpen: async (url) => (seen.push(url), /kept/.test(url) ? { key: 'edge', exe: 'msedge' } : null) };
  await Agent.prototype.goToTab.call(at, 'letters', { closing: true });
  assert.deepEqual(seen.splice(0), [['letters', true]]);
  at.browserTab = async () => false;
  await assert.rejects(Agent.prototype.goToTab.call(at, 'letters'), /no browser is open/);
  assert.deepEqual(seen.splice(0), ['screen']);
  await Agent.prototype.open.call(at, 'https://kept.example.org/');
  await Agent.prototype.open.call(at, 'https://other.example.org/');
  assert.deepEqual(seen, ['https://kept.example.org/', 'raise msedge', 'https://other.example.org/', 'launch', 'raise chrome']);
  assert.equal(at.openedIn, 'chrome');
});

test('The pipe lets only whole and plain requests about tabs through', () => {
  const doc = 'b5429595-986c-48e5-8c24-940a93cc30bf';
  for (const good of [{ op: 'find', words: '' }, { op: 'open', url: A + '/x?y=1#z' }, { op: 'show', tabId: 1, origin: A, doc }, { op: 'shut', tabId: 1, origin: A, doc, approved: 'rule' }, { op: 'enter', tabId: 1, origin: A, doc, ref: 1, approved: true }]) assert.equal(command(good).op, good.op);
  for (const bad of [{ op: 'find' }, { op: 'find', words: 'a\nb' }, { op: 'find', words: 'a'.repeat(201) }, { op: 'open', url: 'http://work.example.org' }, { op: 'open', url: 'https://me@work.example.org:8443/' }, { op: 'open', url: 'javascript:1' }, { op: 'show', tabId: 1, origin: A },
    { op: 'shut', tabId: 1, origin: A, doc }, { op: 'shut', tabId: 1, origin: A, doc, approved: 'yes' }, { op: 'click', tabId: 1, origin: A, doc, ref: 1, approved: 'RULE' }]) assert.throws(() => command(bad), undefined, JSON.stringify(bad));
});

// ------------------------------------------------------------ what an extension of 9.0 says more ---
const able = (w, elements, more = {}) => {
  const seen = { op: [] };
  w.api.scripting.executeScript = async ({ args: [input] }) => {
    seen.op.push(input);
    return [{ frameId: 0, documentId: 'document-1', result: answer(input) }];
  };
  const answer = (input) => {
    if (input.op === 'read') return { title: 'Work', text: more.text || 'Work', elements: typeof elements === 'function' ? elements(seen) : elements, tables: [], able: true, ...(more.off && { off: more.off }) };
    return more.does?.(input) || { ok: true, name: 'x' };
  };
  return seen;
};
const el = (ref, role, name, more) => ({ ref, role, name, ...more });

test('Google’s painted documents go the ordinary way, also after another page was read', async (t) => {
  const w = linked(t);
  await w.allow(EVERY);
  able(w, [el(1, 'button', 'Show details')]);
  await w.step({ op: 'read' });
  await assert.rejects(w.step({ op: 'write', text: 'Hello' }), /named control/, 'on an ordinary page the rule stays');
  Object.assign(w.tabs.find((v) => v.active), { url: 'https://docs.google.com/document/d/1/edit', title: 'Essay - Google Docs' });
  assert.equal(await w.step({ op: 'write', text: 'Hello' }), false);
  assert.equal(await w.step({ op: 'read' }), false);
  // A page that only calls itself so stays with the link.
  Object.assign(w.tabs.find((v) => v.active), { url: 'https://work.example.org/', title: 'Essay - Google Docs' });
  await assert.rejects(w.step({ op: 'write', text: 'Hello' }), /named control/);
});
test('What stands in a box is replaced only after a question that says so', async (t) => {
  const w = linked(t);
  await w.allow(EVERY);
  const seen = able(w, [el(1, 'textbox', 'Title', { full: true }), el(2, 'textbox', 'City')]);
  await w.step({ op: 'set', names: ['City'], text: 'Oslo' });
  assert.deepEqual(w.questions, []);
  await w.step({ op: 'set', names: ['Title'], text: 'Spring' });
  assert.equal(w.questions.length, 1);
  assert.match(w.questions[0], /Something is written in “Title”.*Replace it with “Spring”\?/);
  assert.deepEqual(seen.op.filter((i) => i.op === 'fill').map((i) => [i.approved, i.over]), [['rule', undefined], [true, true]]);
  w.answer = false;
  await assert.rejects(w.step({ op: 'set', names: ['Title'], text: 'Autumn' }), /unchanged/);
});
test('The question says in which row a button stands, and a yes counts for one press only', async (t) => {
  const w = linked(t);
  await w.allow(EVERY);
  let stale = 1;
  const seen = able(w, [el(1, 'button', 'Delete', { near: 'Report 1' }), el(2, 'button', 'Delete', { near: 'Report 2' }), el(3, 'button', 'Show details')], { does: () => (stale-- > 0 ? { code: 'STALE', error: 'x' } : null) });
  await w.step({ op: 'press', names: ['Show details'] });
  assert.equal(seen.op.filter((i) => i.op === 'click').length, 2, 'nobody was asked, so a page that moved is tried again');
  stale = 1;
  await assert.rejects(w.step({ op: 'press', names: ['Delete in Report 2'] }), /changed/);
  assert.match(w.questions[0], /Press “Delete” in “Report 2” on/);
  assert.equal(seen.op.filter((i) => i.op === 'click').length, 3, 'and not once more after a yes');
  await assert.rejects(w.step({ op: 'press', names: ['Delete'] }), /Say which: Delete in “Report 1”, “Report 2”/);
  assert.equal(w.last.worded, true, 'the words say it all, so no picture has to be paid for');
});
test('A box that did not take a value, and one that is ticked already, leave the task going', async (t) => {
  const w = linked(t);
  await w.allow(EVERY);
  const seen = able(w, [el(1, 'textbox', 'Day', { kind: 'date' }), el(2, 'checkbox', 'Weekends', { on: true }), el(3, 'combobox', 'Country')], { does: (i) => (i.op === 'fill' && i.ref === 3 ? { code: 'CHOICE', error: 'no' } : null) });
  await assert.rejects(w.step({ op: 'set', names: ['Day'], text: '3/4/2027' }), /two different days/);
  await w.step({ op: 'set', names: ['Day'], text: '4 March 2027' });
  assert.equal(seen.op.find((i) => i.op === 'fill').value, '2027-03-04');
  await assert.rejects(w.step({ op: 'set', names: ['Country'], text: 'Atlantis' }), /no such entry/);
  await w.step({ op: 'set', names: ['Weekends'], text: 'on' });
  assert.match(w.last.notes.join(), /on already/);
  assert.equal(seen.op.filter((i) => i.op === 'click').length, 0);
  assert.equal(w.agent.refused, false);
});
