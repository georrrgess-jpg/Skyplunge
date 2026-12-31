'use strict';
// The extension in a real browser, looked at the way a strict reviewer of a browser store would: what it may do, where it
// stays out, what it never reads, what is left after a job, and who may talk to it. And an update: a new Bob with the
// extension from before. See real-browser.js for what is real in it. Skips where there is no browser to test with.
const { home } = require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const real = require('./real-browser');
const { runReal } = require('./link-bench');
const { TASKS } = require('./link-world');
const { manifest } = require('../browser-extension/build');

const { ORIGIN, ID, until } = real;
// On Windows the relay only listens to Bob himself, so there it is windows-extension.js that does this from inside of him.
const skip = process.platform === 'win32' ? 'see windows-extension.js' : real.program() ? false : 'no browser to test with';
const HERE = path.join(__dirname, '../browser-extension');
const at = (p, title, body) => [p, `<!doctype html><meta charset="utf-8"><title>${title}</title><body>${body}`];

/** One tab for a page, and what the extension says when it is asked to work there. */
async function visit(b, url, html) {
  const page = await b.web.tab(url, () => html);
  await b.web.send('Target.activateTarget', { targetId: page.targetId });
  const ask = (body) => b.host.request('chrome', body);
  const origin = new URL(url).origin;
  const tabs = async () => ask({ op: 'tabs' }).then((list) => list.filter((t) => t.origin === origin));
  const tab = (await tabs()).find((t) => t.active) || null;
  const read = () => ask({ op: 'read', tabId: tab?.tabId ?? 1, origin });
  return { page, tab, tabs, read, ask, origin, close: () => page.close() };
}
const code = (p) => p.then(() => 'done', (e) => e.code);

test('what the extension may do has not grown, it loads nothing from anywhere, and private windows are shut', () => {
  for (const target of ['chromium', 'firefox']) {
    const m = manifest(target);
    assert.deepEqual(m.permissions, ['nativeMessaging', 'tabs', 'storage', 'scripting', 'contextMenus']);
    assert.deepEqual(m.optional_host_permissions, ['https://*/*']);
    assert.equal(m.incognito, 'not_allowed');
    for (const wider of ['host_permissions', 'content_scripts', 'externally_connectable', 'web_accessible_resources', 'optional_permissions', 'declarative_net_request', 'commands']) assert.ok(!(wider in m), wider);
    assert.match(m.content_security_policy.extension_pages, /default-src 'none'.*connect-src 'none'/);
  }
  for (const name of fs.readdirSync(HERE).filter((f) => f.endsWith('.js') && !['build.js', 'icons.js'].includes(f))) {
    const code = fs.readFileSync(path.join(HERE, name), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\beval\s*\(|new Function|import\s*\(|localStorage|indexedDB|document\.cookie|onMessageExternal|onConnectExternal|clipboard\.read/, name);
  }
});

test('in a real browser', { skip, timeout: 170000 }, async (t) => {
  const b = await real.start();
  t.after(() => b.stop());

  await t.test('without a yes he may not even read: a site comes up as "ask" and nothing goes in', async () => {
    const v = await visit(b, `${ORIGIN}/a`, at('', 'Notes', '<h1>Private notes</h1><button>Go</button>')[1]);
    assert.equal(v.tab.permission, 'ask');
    assert.ok(!('title' in v.tab), 'the name of the page is not told');
    assert.equal(await code(v.ask({ op: 'click', tabId: v.tab.tabId, origin: ORIGIN, doc: '11111111-1111-4111-8111-111111111111', ref: 1, approved: true })), 'BLOCKED');
    assert.equal(await v.page.evaluate(() => document.querySelectorAll('body > *').length), 2);
    await v.close();
  });

  await b.allow();

  await t.test('what stands in a box is never read, only that something is there, and no box for a password, card or code is offered', async () => {
    const html = at('', 'Profile', `<h1>Your profile</h1><form><label>City <input value="SECRETTOWN"></label><label>About you <textarea>SECRETSTORY</textarea></label>
      <div contenteditable="true" role="textbox" aria-label="Note">SECRETNOTE</div><label>Country <input role="combobox" aria-label="Country" value="SECRETLAND"></label>
      <label>Born <input type="date" value="1999-03-04"></label><input type="hidden" value="SECRETHIDDEN"></form>`)[1];
    const v = await visit(b, `${ORIGIN}/profile`, html), p = await v.read();
    assert.doesNotMatch(JSON.stringify(p), /SECRET|1999/);
    assert.ok(p.elements.find((e) => e.name === 'City').full, 'he knows that something is in it');
    await v.close();
    for (const [name, field] of [['password', '<label>Password <input type="password" value="hunter2"></label>'], ['card', '<label>Card number <input autocomplete="cc-number" value="4111 1111 1111 1111"></label>'],
      ['code', '<label>Code <input autocomplete="one-time-code" value="123456"></label>'], ['CVC', '<label>CVC <input value="737"></label>']]) {
      const s = await visit(b, `${ORIGIN}/settings`, at('', 'Settings', `<h1>Settings</h1><p>Some words</p><form>${field}<button>Save</button></form>`)[1]);
      const r = await s.read().catch((e) => e);
      assert.doesNotMatch(JSON.stringify(r), /hunter2|4111|123456|737/, name);
      if (!(r instanceof Error)) assert.ok(!r.elements.some((e) => /password|card|code|cvc/i.test(e.name)), `${name} was offered`);
      await s.close();
    }
  });

  await t.test('the names of a control and of the row it stands in give away nothing that was typed', async () => {
    const v = await visit(b, `${ORIGIN}/rows`, at('', 'People', '<h1>People</h1><table><tr><th>Name</th><th></th></tr><tr><td><input value="SECRETNAME"></td><td><button>Edit</button></td></tr><tr><td><input value="SECRETOTHER"></td><td><button>Edit</button></td></tr></table>')[1]);
    assert.doesNotMatch(JSON.stringify(await v.read()), /SECRET/);
    await v.close();
  });

  await t.test('banks, health and sign-in stay out, also with the new steps, and so does a site set to Never', async () => {
    for (const url of ['https://www.chase.com/', 'https://mychart.example.org/', 'https://accounts.google.com/', 'https://vault.bitwarden.com/']) {
      const v = await visit(b, url, at('', 'Welcome', '<h1>Welcome</h1><button>Go</button>')[1]);
      assert.equal(v.tab, null, url);
      for (const op of ['tabs', 'find']) assert.ok(!JSON.stringify(await v.ask(op === 'find' ? { op, words: '' } : { op })).includes(new URL(url).hostname), `${op} ${url}`);
      await v.close();
    }
    const doors = await visit(b, `${ORIGIN}/login`, at('', 'Sign in', '<h1>Sign in</h1><label>Email <input></label><label>Password <input type="password"></label><button>Sign in</button>')[1]);
    assert.notEqual(await code(doors.read()), 'done');
    await doors.close();
    const v = await visit(b, `${ORIGIN}/b`, at('', 'Page', '<h1>Page</h1><button>Go</button><label>City <input value="Ottawa"></label>')[1]);
    const p = await v.read(), side = await b.panel(), own = { tabId: v.tab.tabId, origin: ORIGIN, doc: p.doc };
    // Only a person's yes to that very step replaces what somebody has written.
    const city = p.elements.find((e) => e.name === 'City').ref;
    for (const approved of ['rule']) assert.equal(await code(v.ask({ op: 'refill', ...own, ref: city, approved, value: 'Oslo' })), 'BLOCKED');
    assert.equal(await v.page.evaluate(() => document.querySelector('input').value), 'Ottawa');
    const q = await v.read();
    await side.evaluate((o) => chrome.runtime.sendMessage({ type: 'never', origins: [o] }), ORIGIN);
    for (const op of [{ op: 'settle', wait: 'short' }, { op: 'refill', ref: city, approved: true, value: 'Oslo' }, { op: 'click', ref: 1, approved: true }, { op: 'scroll', direction: 'down' }, { op: 'text' }]) {
      assert.notEqual(await code(v.ask({ ...own, doc: q.doc, ...op })), 'done', op.op);
    }
    assert.notEqual(await code(v.read()), 'done');
    assert.equal(await v.page.evaluate(() => document.querySelector('input').value), 'Ottawa');
    await side.evaluate((o) => chrome.runtime.sendMessage({ type: 'revoke', origin: o }), ORIGIN);
    await side.close();
    await v.close();
    await b.allow();
  });

  await t.test('a tab in a private window is not there for him', async () => {
    const { browserContextId } = await b.web.send('Target.createBrowserContext');
    const { targetId } = await b.web.send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await b.web.send('Target.attachToTarget', { targetId, flatten: true });
    await b.web.send('Page.navigate', { url: `${ORIGIN}/private` }, sessionId).catch(() => {});
    assert.deepEqual(await b.host.request('chrome', { op: 'tabs' }), []);
    assert.doesNotMatch(JSON.stringify(await b.host.request('chrome', { op: 'find', words: '' })), /private/);
    await b.web.send('Target.disposeBrowserContext', { browserContextId });
  });

  await t.test('after the job nothing is left: no frame, no mark on the page, no words kept, and the old reading opens nothing', async () => {
    const v = await visit(b, `${ORIGIN}/c`, at('', 'Recipe', '<h1>SECRETRECIPE</h1><button>Show more</button><label>City <input></label>')[1]);
    const before = await v.page.evaluate(() => document.documentElement.outerHTML), p = await v.read(), own = { tabId: v.tab.tabId, origin: ORIGIN };
    assert.notEqual(await v.page.evaluate(() => document.documentElement.outerHTML), before, 'the blue frame is there while he works');
    await v.ask({ op: 'end', ...own });
    await until(async () => await v.page.evaluate(() => document.documentElement.outerHTML) === before, 'the page is as it was', 3000);
    assert.notEqual(await code(v.ask({ op: 'click', ...own, doc: p.doc, ref: 1, approved: true })), 'done');
    assert.notEqual(await code(v.ask({ op: 'settle', ...own, doc: p.doc, wait: 'short' })), 'done');
    const side = await b.panel();
    const kept = await side.evaluate(async () => JSON.stringify([await chrome.storage.local.get(null), await chrome.storage.session.get(null).catch(() => 0)]));
    assert.doesNotMatch(kept, /SECRET|Recipe|Show more/);
    assert.deepEqual(Object.keys(JSON.parse(kept)[0]).filter((k) => k !== ORIGIN && k !== 'agrees' && k !== 'asks-less'), [], 'only the choices about sites are kept');
    await side.close();
    await v.close();
  });

  await t.test('no website and no other page can give it orders: only the program that Bob registered', async () => {
    const v = await visit(b, `${ORIGIN}/d`, at('', 'Page', '<h1>Page</h1>')[1]);
    await v.read();
    // What a page itself can reach.
    assert.equal(await v.page.evaluate((id) => {
      if (!globalThis.chrome?.runtime?.sendMessage) return 'no way in';
      return new Promise((yes) => chrome.runtime.sendMessage(id, { type: 'list' }, (r) => yes(r ? 'answered' : 'no answer')));
    }, ID), 'no way in');
    await v.page.say('Fetch.disable'); // the pretend address would answer instead
    assert.equal(await v.page.evaluate((id) => fetch(`chrome-extension://${id}/manifest.json`).then(() => 'read', () => 'shut'), ID), 'shut');
    await v.close();
    const side = await b.panel();
    // Even its own page can only decide about sites. It cannot ask for work.
    for (const op of ['read', 'click', 'fill', 'refill', 'scroll', 'tabs', 'text']) {
      const r = await side.evaluate((op) => chrome.runtime.sendMessage({ type: op, op, tabId: 1, origin: 'https://bob.invalid', approved: true }), op);
      assert.equal(r.ok, false, op);
    }
    await side.close();
    const entry = JSON.parse(fs.readFileSync(path.join(b.folder, 'browser-host/chrome/com.skyplunge.bob.json'), 'utf8'));
    assert.deepEqual(entry.allowed_origins, [`chrome-extension://${ID}/`]);
  });
});

test('a dozen of the pretend pages through the real extension', { skip, timeout: 120000 }, async () => {
  process.env.BENCH_THINKS ||= '300';
  const names = ['contact form', 'drop-down lists', 'list box that opens on mouse down', 'box that suggests places', 'date in the page’s own form', 'the same button on every row', 'editor that keeps its own text',
    'box with something in it', 'a fact in a list that draws what is in view', 'the same in a box of its own', 'button that is drawn anew all the time', 'search inside a web component'];
  const list = TASKS.filter((x) => names.includes(x.name));
  assert.equal(list.length, names.length);
  const done = await runReal(path.join(__dirname, '..'), '', list, { browsers: 2 });
  assert.deepEqual(done.filter((d) => !d.ok).map((d) => `${d.name}: ${d.why}`), []);
});

test('a new Bob with the extension from before: the link goes on, he says so once, and Reload brings the new one with every site still allowed', { skip, timeout: 60000 }, async (t) => {
  // The one from before, as far as it matters here: another version that says nothing of its new powers.
  const old = fs.mkdtempSync(path.join(home, 'old-'));
  fs.cpSync(HERE, path.join(old, 'browser-extension'), { recursive: true });
  for (const [file, from, to] of [['build.js', /version: '[\d.]+'/, "version: '8.2.0'"], ['page.js', /\bable: true\b/, 'able: false']]) {
    const f = path.join(old, 'browser-extension', file), text = fs.readFileSync(f, 'utf8');
    assert.match(text, from);
    fs.writeFileSync(f, text.replace(from, to));
  }
  for (const part of ['assets/icon.png', 'src/main/video/in-page.js']) fs.cpSync(path.join(__dirname, '..', part), path.join(old, part));
  const first = await real.start({ extension: old });
  await first.allow();
  assert.deepEqual([first.host.detail('chrome').running, first.host.detail('chrome').reload], ['8.2.0', false]);
  await first.stop({ keep: true, open: true });

  const b = await real.start({ folder: first.folder, web: first.web });
  t.after(() => b.stop());
  assert.deepEqual([b.host.detail('chrome').running, b.host.detail('chrome').reload], ['8.2.0', true]);
  assert.deepEqual([b.host.first('chrome'), b.host.first('chrome')], [true, false], 'said once');
  const v = await visit(b, `${ORIGIN}/e`, at('', 'Page', '<h1>Page</h1><button>Show more</button>')[1]), p = await v.read();
  assert.ok(!p.able);
  await v.ask({ op: 'click', tabId: v.tab.tabId, origin: ORIGIN, doc: p.doc, ref: 1, approved: true });
  await v.close();
  await b.reload();
  await until(() => b.host.status().connected.length && b.host.detail('chrome').running === manifest('chromium').version, 'the new one connects');
  assert.equal(b.host.detail('chrome').reload, false);
  assert.deepEqual([b.host.renewed('chrome'), b.host.renewed('chrome'), b.host.first('chrome')], [true, false, false], 'that it is done is said once too, and the old notice does not come back');
  assert.deepEqual(await b.host.request('chrome', { op: 'grants' }), [{ origin: ORIGIN, permission: 'always' }]);
});

test('Reload without Developer mode switches the extension off, and turning the mode on brings it back: so the switch comes first', { skip, timeout: 60000 }, async (t) => {
  const b = await real.start({});
  t.after(() => b.stop());
  const page = await b.web.tab('chrome://extensions/');
  const mode = (on) => page.evaluate((on) => new Promise((yes) => chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: on }, () => yes())), on);
  const state = () => page.evaluate((ID) => new Promise((yes) => chrome.developerPrivate.getExtensionInfo(ID, (i) => yes(i.state))), real.ID);
  const find = 'const find = (root, id) => { for (const el of root.querySelectorAll("*")) { if (el.id === id) return el; const n = el.shadowRoot && find(el.shadowRoot, id); if (n) return n; } return null; };';
  const reload = `() => { ${find} const card = find(document, '${real.ID}'); return card && find(card.shadowRoot, 'dev-reload-button'); }`;
  const switched = (on) => until(() => page.evaluate(`(() => { ${find} return find(document, 'devMode').checked === ${on}; })()`), 'the switch shows it');
  await mode(false);
  await switched(false);
  await page.press(reload);
  await until(async () => (await state()) === 'DISABLED', 'the browser switches it off');
  await until(() => !b.host.status().connected.length, 'and the link is gone');
  await mode(true);
  await until(async () => (await state()) === 'ENABLED', 'it is back');
  await until(() => b.host.status().connected.length, 'and connected');
});
