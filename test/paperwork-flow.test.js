'use strict';
// Exercise the real Home calls with synthetic readers, windows and native dialogs.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const install = require('../src/main/parts/paperwork');
const { protect, isProtected } = require('../src/main/private-view');
const { form, review } = require('../src/main/paperwork/form');
const { saveNew } = require('../src/main/save-once');
const { encode } = require('../src/main/ocr/pixels');
const { PDFDocument } = require('pdf-lib/dist/pdf-lib.min.js');

const image = 'data:image/png;base64,AA==';
function paper(web = false) {
  const page = { width: 640, height: 480, ...(web ? {} : { image }), extra: 'private metadata' };
  const field = (id, label, more) => ({ id, label, page: 0, x: 150, y: 22, w: 200, h: 24, kind: 'text', ...more });
  return { pages: [page], site: web ? 'forms.example.org' : '', fields: [
    field('a-xyz', 'First name', { previous: 'ignored' }), field('b', 'Contact details', { guess: true }),
    field('c', 'Email', { kind: 'checkbox' }), field('d', 'Signature'), field('e', 'I agree'),
    field('f', 'SSN'), field('g', 'Address', { blocked: 'Already filled.' }), field('h', 'Yes', { kind: 'checkbox' }),
  ] };
}
const pick = (id = 1, key = 'firstName', value = 'Marin') => ({ id, key, value, confirmed: true });
function rig() {
  const state = { front: true, protection: [], opened: [], events: [], sent: [], saved: [], filled: [], closed: 0, picks: 0 };
  const dir = state.dir = fs.mkdtempSync(path.join(home, 'paperwork-'));
  const file = state.file = path.join(dir, 'source.pdf');
  fs.writeFileSync(file, 'original');
  state.destination = file;
  const talk = state.talk = Object.assign(new EventEmitter(), { use: (skill) => { state.skill = skill; }, addCost() {} });
  const win = state.win = Object.assign(new EventEmitter(), {
    webContents: new EventEmitter(), isFocused: () => state.front, isVisible: () => true, isDestroyed: () => false,
    setContentProtection: (v) => state.protection.push(v), getNativeWindowHandle: () => Buffer.from([35, 0, 0, 0]),
    show() {}, focus() {},
  });
  const secrets = new Map();
  const ctx = state.ctx = {
    home: { page: (name, api) => { assert.equal(name, 'paperwork'); state.api = api; }, window: () => win,
      open: (page) => state.opened.push(page), tell: (_, event) => state.events.push(event) },
    app: { getPath: () => dir }, talk, settings: { key: () => 'offline-test' }, onQuit: (fn) => { state.quit = fn; },
    agent: {
      spent: 0, limit: 1, socket: { once: async (body) => {
        state.sent.push(body);
        return { output: [{ type: 'message', content: [{ text: '["email"]' }] }] };
      } }, thrift: { pick: () => ({ model: 'fixture' }), cost: () => 0 },
    },
    electron: {
      dialog: {
        showOpenDialog: async (w, options) => {
          assert.equal(w, win);
          assert.ok(options.properties.includes('openFile'));
          state.picks++;
          return state.pick || { filePaths: [file] };
        },
        showSaveDialog: async (w, options) => {
          assert.equal(w, win);
          assert.equal(options.defaultPath, 'source-filled.pdf');
          return state.destination ? { filePath: state.destination } : { canceled: true };
        },
      },
      safeStorage: {
        isEncryptionAvailable: () => true,
        encryptString(text) { const id = String(secrets.size); secrets.set(id, text); return Buffer.from(id); },
        decryptString: (bytes) => secrets.get(String(bytes)),
      },
    },
    paperwork: {
      documents: {
        extensions: ['pdf', 'png', 'jpg', 'jpeg', 'webp'],
        async openDocument(name, { signal, ctx: supplied }) {
          assert.equal(name, file);
          assert.equal(supplied, ctx);
          assert.equal(signal.aborted, false);
          return { ...paper(), close: () => state.closed++,
            render: async (values) => { state.saved.push(values); return Buffer.from('filled'); } };
        },
      },
      web: { openWeb: async () => ({ ...paper(true), close: () => state.closed++,
        fill: async (values) => { state.filled.push(values); return { filled: Object.keys(values).length, skipped: 0 }; } }) },
    },
  };
  state.part = install(ctx);
  state.enter = () => {
    const result = state.api.enter();
    state.session = result.session;
    return result;
  };
  state.call = async (what, data = {}) => structuredClone(await state.api[what]({ session: state.session, ...data }));
  return state;
}

test('voice only opens the page. Front-window sessions enforce card consent and protect the preview through a crash or quit', async () => {
  const r = rig();
  for (const text of ['Open paperwork', 'Show my details', 'Help me fill out this form', 'Fill this PDF form']) {
    assert.equal(r.skill.match(text, { practice: true }), null);
    assert.equal(r.skill.match(text, { wasAsked: true }), null);
    assert.ok(r.skill.match(text)?.run().answer);
  }
  assert.deepEqual(r.opened, Array(4).fill('paperwork'));
  for (const text of ['Send the form', 'Fill in my password', 'Write a form letter', 'I hate paperwork']) assert.equal(r.skill.match(text), null);
  assert.equal(r.picks, 0);
  const { session } = r.enter();
  assert.equal(isProtected(35), true);
  const save = { key: 'firstName', value: 'Marin' };
  await assert.rejects(r.call('change', save), /Confirm/);
  assert.deepEqual(await r.call('details'), {});
  await r.call('change', { ...save, confirmed: true });
  await assert.rejects(r.call('clear'), /Confirm/);
  r.front = false;
  await assert.rejects(r.call('details'), /front/);
  await assert.rejects(r.call('choose'), /front/);
  assert.equal(r.picks, 0);
  const next = r.enter();
  assert.doesNotMatch(JSON.stringify(next), /Marin/);
  r.api.leave(session);
  r.front = true;
  assert.equal(isProtected(35), true);
  await assert.rejects(r.call('details', { session }), /front/);
  assert.deepEqual(await r.call('details'), { firstName: 'Marin' });
  const other = protect(r.win);
  await r.call('choose');
  r.win.webContents.emit('render-process-gone');
  assert.equal(r.closed, 1);
  assert.deepEqual(r.protection, [true]);
  other();
  assert.deepEqual(r.protection, [true, false]);
  r.enter();
  await r.call('clear', { confirmed: true });
  r.quit();
  assert.deepEqual(r.protection, [true, false, true, false]);
  assert.deepEqual(fs.readdirSync(r.dir), ['source.pdf']);
});

test('early private routing opens Paperwork without sending, echoing or keeping spoken details', async () => {
  const r = rig();
  const texts = [
    'Fill this form with My details', 'Use my details to fill in this form', 'Read my details aloud',
    'Open My details and save my phone number 202-555-0148', 'Add my email private@example.org to My details',
    'Bob, please fill out the online application form for me', 'Auto-fill this scanned PDF', 'Complete the permit form',
    'Help me fill out an application', 'Add my phone number to the web form', 'Hey Bob, open Paperwork please',
    'Please save my ID number 123-45-6789 in my details card', 'Clear my details', 'Sign this form',
  ];
  for (const text of texts) {
    const hit = r.talk.paperwork.match(text);
    assert.ok(hit, text);
    assert.equal(hit.run(), true);
    assert.doesNotMatch(JSON.stringify(hit), /@|202|private|123-45/);
  }
  assert.deepEqual(r.opened, texts.map(() => 'paperwork'));
  assert.equal(r.picks, 0);
  assert.deepEqual(r.sent, []);
  assert.deepEqual(r.filled, []);
  assert.deepEqual(r.saved, []);
  assert.equal(r.enter().hasCard, false);
  assert.deepEqual(await r.call('details'), {});
  r.quit();
});

test('main ignores forged paths, excludes hidden metadata and raw file paths, gates label help and saves only the last reviewed answers', async () => {
  const r = rig();
  r.enter();
  await r.call('change', { key: 'firstName', value: 'Marin', confirmed: true });
  r.pick = { canceled: true };
  assert.equal(await r.call('choose'), null);
  for (const name of ['relative.pdf', '\\\\server\\share\\file.pdf', path.join(r.dir, 'bad.exe')]) {
    r.pick = { filePaths: [name] };
    await assert.rejects(r.call('choose'));
  }
  r.pick = null;
  const opened = await r.call('choose', { file: 'not-a-file.pdf' }), { id } = opened;
  assert.equal(opened.fields[0].key, 'firstName');
  assert.doesNotMatch(JSON.stringify(opened), /paperwork-|private metadata|ignored|a-xyz/);
  await assert.rejects(r.call('change', { key: 'city', value: 'Albany', confirmed: true }), /was closed/);
  await assert.rejects(r.call('save', { id, values: { forbidden: true } }), /once more/);
  const preview = await r.call('labels', { id, labels: ['unexpected'] });
  assert.deepEqual(preview.labels, ['contact details']);
  await r.call('cancel', { token: preview.token });
  await assert.rejects(r.call('ask', { id, token: preview.token, selected: [0] }), /once more/);
  assert.equal(r.sent.length, 0);
  const { token } = await r.call('labels', { id });
  const results = await r.call('ask', { id, token, selected: [0], labels: ['arbitrary label'], values: ['Marin'] });
  assert.deepEqual(results, [{ id: 2, key: 'email', guess: true }]);
  assert.doesNotMatch(JSON.stringify(r.sent), /arbitrary|Marin|source\.pdf|forms\.example|a-xyz/);
  await assert.rejects(r.call('ask', { id, token, selected: [0] }));
  assert.equal(r.sent.length, 1);
  const old = await r.call('review', { id, picks: [pick()] });
  assert.equal(r.saved.length, 0);
  await r.call('review', { id, picks: [pick(2, 'city', 'Albany')] });
  await assert.rejects(r.call('save', { id, token: old.token }), /once more/);
  const picks = [pick(1, 'firstName', 'Robin'), pick(3, '', true)];
  const final = await r.call('review', { id, picks });
  assert.deepEqual(final.rows, [{ id: 1, value: 'Robin' }, { id: 3, value: true }]);
  const result = await r.call('save', { id, token: final.token, filePath: 'other.pdf', values: { 'a-xyz': 'Tampered' } });
  assert.deepEqual([result.name, result.reused, result.fresh.map((x) => x.value)], ['source (2).pdf', false, ['Robin']]);
  assert.deepEqual(r.saved, [{ 'a-xyz': 'Robin', c: true }]);
  assert.equal(fs.readFileSync(r.file, 'utf8'), 'original');
  assert.equal(fs.readFileSync(path.join(r.dir, result.name), 'utf8'), 'filled');
  await assert.rejects(r.call('save', { id, token: final.token }), /once more/);
  await r.call('discard');
  assert.deepEqual(await r.call('details'), { firstName: 'Marin' });
  assert.equal(r.closed, 1);
  assert.deepEqual(r.events, []);
  r.quit();
});

test('copy guard rejects a linked ancestor and a missing folder before rendering, then rechecks after rendering', async () => {
  const r = rig();
  r.enter();
  const alias = path.join(r.dir, 'alias'), target = path.join(r.dir, 'private'), child = path.join(target, 'chosen');
  fs.mkdirSync(child, { recursive: true });
  const link = (a, b) => fs.symlinkSync(b, a, process.platform === 'win32' ? 'junction' : 'dir');
  link(alias, target);
  const open = r.ctx.paperwork.documents.openDocument;
  let renders = 0;
  r.ctx.paperwork.documents.openDocument = async (...args) => ({ ...await open(...args), render: async () => {
    renders++;
    fs.rmdirSync(path.join(r.dir, 'local'));
    link(path.join(r.dir, 'local'), target);
    return Buffer.from('private copy');
  } });
  const { id } = await r.call('choose');
  const save = async (destination) => {
    r.destination = destination;
    const { token } = await r.call('review', { id, picks: [pick()] });
    return r.call('save', { id, token });
  };
  await assert.rejects(save(path.join(alias, 'chosen', 'copy.pdf')), /linked/);
  await assert.rejects(save(path.join(r.dir, 'missing', 'copy.pdf')));
  await assert.rejects(save('\\\\example.invalid\\share\\copy.pdf'), /local file/);
  assert.equal(fs.existsSync(path.join(r.dir, 'missing')), false);
  assert.equal(renders, 0);
  fs.mkdirSync(path.join(r.dir, 'local'));
  await assert.rejects(save(path.join(r.dir, 'local', 'copy.pdf')), /linked/);
  assert.equal(renders, 1);
  assert.deepEqual(fs.readdirSync(target), ['chosen']);
  assert.deepEqual(fs.readdirSync(child), []);
  r.quit();
});

test('a Windows destination rejects mapped drives and cloud folders without touching them', async (t) => {
  const Module = require('node:module'), load = Module._load;
  const platform = Object.getOwnPropertyDescriptor(process, 'platform');
  const file = require.resolve('../src/main/evidence/local'), original = require.cache[file];
  t.after(() => {
    Object.defineProperty(process, 'platform', platform);
    require.cache[file] = original;
  });
  delete require.cache[file];
  const { safeParent } = require(file);
  let drive = 4, flags = 0x10;
  const calls = [];
  const kernel = { func(signature) {
    return { async(name, done) {
      calls.push(name);
      done(null, signature.includes('GetDriveTypeW') ? drive : flags);
    } };
  } };
  t.mock.method(Module, '_load', function (name, ...args) {
    if (name === 'koffi') return { load: () => kernel };
    return load.call(this, name, ...args);
  });
  Object.defineProperty(process, 'platform', { ...platform, value: 'win32' });
  const destination = 'Z:/docs/forms/filled.pdf';
  await assert.rejects(safeParent(destination), /local file/);
  assert.deepEqual(calls.splice(0), ['Z:\\']);
  drive = 3;
  for (flags of [0x410, 0x1010, 0x40010, 0x400010]) {
    await assert.rejects(safeParent(destination), /local copy/);
    assert.deepEqual(calls.splice(0), ['Z:\\', '\\\\?\\Z:\\docs']);
  }
  flags = 0x10;
  await safeParent(destination);
  assert.deepEqual(calls.splice(0), ['Z:\\', '\\\\?\\Z:\\docs', '\\\\?\\Z:\\docs\\forms']);
  drive = 4;
  await assert.rejects(safeParent(destination), /local file/);
  assert.deepEqual(calls, ['Z:\\']);
});

test('a changed copy destination stops both temporary staging and final publication, cleaning up on failure', async () => {
  const r = rig(), file = path.join(r.dir, 'new.pdf');
  for (const phase of ['staging', 'publishing']) {
    let staged;
    await assert.rejects(saveNew(file, Buffer.from('private copy'), {
      async checkDestination(name) {
        if (path.basename(name) === 'save.part') {
          staged = name;
          assert.equal(fs.existsSync(name), false);
          if (phase === 'staging') throw new Error('refuse staging');
        } else if (staged) {
          assert.equal(fs.readFileSync(staged, 'utf8'), 'private copy');
          throw new Error('refuse publishing');
        }
      },
    }), new RegExp('refuse ' + phase));
    assert.deepEqual(fs.readdirSync(r.dir), ['source.pdf']);
  }
});

test('web and PDF tickets are single purpose. Cancellation, loss of focus and concurrent replays cannot fill a page', async () => {
  const r = rig();
  r.enter();
  const doc = await r.call('choose'), review = (id) => r.call('review', { id, picks: [pick()] });
  const ticket = await review(doc.id);
  await assert.rejects(r.call('fill', { id: doc.id, token: ticket.token }), /once more/);
  r.destination = null;
  assert.equal(await r.call('save', { id: doc.id, token: (await review(doc.id)).token }), null);
  assert.equal(r.saved.length, 0);
  await r.call('discard');
  const { id, site } = await r.call('web');
  assert.equal(site, 'forms.example.org');
  await assert.rejects(r.call('review', { id: doc.id, picks: [pick()] }));
  const { token } = await review(id);
  r.front = false;
  await assert.rejects(r.call('fill', { id, token }), /front/);
  assert.equal(r.filled.length, 0);
  r.front = true;
  const done = r.call('fill', { id, token, values: { d: 'signature' } });
  await assert.rejects(r.call('fill', { id, token }));
  const filled = await done;
  assert.deepEqual([filled.filled, filled.skipped, filled.fresh.map((x) => x.key)], [1, 0, ['firstName']]);
  assert.deepEqual(r.filled, [{ 'a-xyz': 'Marin' }]);
  await assert.rejects(r.call('fill', { id, token }));
  assert.equal(r.closed, 2);
  r.quit();
});

test('unknown, blocked, malformed, duplicated, unconfirmed or sensitive picks fail the whole review', () => {
  const draft = form(paper(), 'file.pdf', {}, false);
  for (const bad of [
    {}, pick(-1), pick('2'), pick(85), pick(4), pick(5), pick(6), pick(7), pick(8, '', true),
    { ...pick(), confirmed: 'yes' }, { ...pick(), confirmed: false }, pick(2, 'SSN', 'data'), pick(2, 'email', 'secret'),
    pick(2, 'phone', '4111111111111111'), pick(2, 'company', '123-45-6789'), pick(2, 'postalCode', {}), pick(3, '', 'true'),
  ]) {
    assert.throws(() => review(draft, [bad]));
    assert.throws(() => review(draft, [pick(), bad]));
  }
  assert.throws(() => review(draft, [pick(), pick()]));
  assert.throws(() => review(draft, []));
  for (const patch of [{ id: '__proto__' }, { id: 'b' }, { x: -90 }, { page: 4 }, { kind: 'submit' }]) {
    const source = paper();
    Object.assign(source.fields[0], patch);
    assert.throws(() => form(source, 'file.pdf', {}, false));
  }
  const source = paper();
  source.pages[0].image = 'https://untrusted.example/image.jpg';
  assert.throws(() => form(source, 'file.pdf', {}, false));
});

test('expired reviews cannot send, save or fill. Aborting a label request leaves the current form usable', async (t) => {
  const r = rig();
  r.enter();
  const { id } = await r.call('web');
  const now = Date.now();
  let time = now;
  t.mock.method(Date, 'now', () => time);
  const picks = [pick()];
  const old = await r.call('review', { id, picks });
  time += 181000;
  await assert.rejects(r.call('fill', { id, token: old.token }), /once more/);
  const label = await r.call('labels', { id });
  time += 181000;
  await assert.rejects(r.call('ask', { id, token: label.token, selected: [0] }), /once more/);
  await assert.rejects(r.call('labels', { id, omit: [2] }), /nothing unclear/);
  assert.deepEqual(r.filled, []);
  assert.deepEqual(r.sent, []);
  const current = await r.call('labels', { id });
  const events = new EventEmitter();
  r.ctx.agent.socket.once = async (_, { signal }) => {
    events.emit('started');
    await once(signal, 'abort');
    signal.throwIfAborted();
  };
  const started = once(events, 'started');
  const checking = r.call('ask', { id, token: current.token, selected: [0] });
  await started;
  await r.call('cancel', { token: current.token });
  await assert.rejects(checking, { name: 'AbortError' });
  assert.equal(r.closed, 0);
  assert.throws(() => r.api.review({ session: r.session, id, picks: [pick(1, 'email', 'private@example.org')] }), /First name/);
  const retry = await r.call('review', { id, picks });
  await r.call('fill', { id, token: retry.token });
  assert.deepEqual(r.filled, [{ 'a-xyz': 'Marin' }]);
  const pdf = await r.call('choose');
  const copy = await r.call('review', { id: pdf.id, picks });
  time += 181000;
  await assert.rejects(r.call('save', { id: pdf.id, token: copy.token }), /once more/);
  assert.deepEqual(r.saved, []);
  r.quit();
});

test('provider errors do not expose native handles, paths or answers. A failed page is retired', async () => {
  const r = rig();
  r.enter();
  const fail = async () => { throw new Error('private value test@example.org'); };
  const safe = (e) => !/private value|@/.test(e.message);
  r.ctx.paperwork.documents.openDocument = fail;
  await assert.rejects(r.call('choose'), safe);
  r.ctx.paperwork.web.openWeb = async () => ({ ...paper(true), fill: fail });
  const { id } = await r.call('web'), { token } = await r.call('review', { id, picks: [pick()] });
  const result = await r.call('fill', { id, token });
  assert.ok(result.error && !result.error.includes('@'));
  await assert.rejects(r.call('fill', { id, token }));
  assert.deepEqual(await r.call('details'), {});
  r.quit();
});

test('leaving during a late read and stopping during export discard the job before any publication', async () => {
  const r = rig();
  r.enter();
  const started = new EventEmitter();
  const open = r.ctx.paperwork.documents.openDocument;
  r.ctx.paperwork.documents.openDocument = async (...args) => {
    const source = await open(...args);
    started.emit('read');
    await once(started, 'resolve');
    return source;
  };
  const waitRead = once(started, 'read');
  const pending = r.call('choose');
  await waitRead;
  r.api.leave(r.session);
  started.emit('resolve');
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(r.closed, 1);
  r.enter();
  r.ctx.paperwork.documents.openDocument = async (...args) => ({ ...await open(...args), render: async (_, { signal }) => {
    started.emit('save');
    await once(signal, 'abort');
    return Buffer.from('should not be written');
  } });
  const { id } = await r.call('choose'), { token } = await r.call('review', { id, picks: [pick()] });
  const waitSave = once(started, 'save');
  const saving = r.call('save', { id, token });
  await waitSave;
  r.talk.emit('stopped');
  await assert.rejects(saving, { name: 'AbortError' });
  assert.deepEqual(r.events, [{ stopped: true }]);
  assert.equal(r.closed, 2);
  assert.deepEqual(fs.readdirSync(r.dir), ['source.pdf']);
  r.quit();
});

test('a real local PDF passes from the native chooser through widget discovery, matching, review and the copy writer', async () => {
  const r = rig();
  r.enter();
  delete r.ctx.paperwork.documents;
  const doc = await PDFDocument.create(), page = doc.addPage([240, 160]);
  doc.getForm().createTextField('firstName').addToPage(page, { x: 35, y: 105, width: 140, height: 25 });
  doc.getForm().createTextField('Signature').addToPage(page, { x: 35, y: 40, width: 140, height: 25 });
  fs.writeFileSync(r.file, await doc.save());
  r.ctx.parts = { toolkit: { inside: { darkroom: {
    pdfopen: async () => ({ pages: 1 }), pdfclose: async () => {}, pdfwords: async () => [],
    pdfpage: async () => ({ bytes: encode({ w: 600, h: 400, gray: Buffer.alloc(600 * 400, 255) }), w: 600, h: 400 }),
  } } } };
  await r.call('change', { key: 'firstName', value: 'Marin', confirmed: true });
  const { id, fields, values } = await r.call('choose');
  assert.equal(values[fields[0].key], 'Marin');
  assert.ok(fields[1].blocked);
  const { token } = await r.call('review', { id, picks: [pick()] });
  const { name } = await r.call('save', { id, token });
  const saved = await PDFDocument.load(fs.readFileSync(path.join(r.dir, name)));
  assert.equal(saved.getForm().getTextField('firstName').getText(), 'Marin');
  assert.equal(saved.getForm().getTextField('Signature').getText(), undefined);
  assert.equal((await PDFDocument.load(fs.readFileSync(r.file))).getForm().getTextField('firstName').getText(), undefined);
  r.quit();
});

test('their own details belong to the paperwork, a copied list of others does not', () => {
  const state = rig();
  for (const text of ['fill in this form', 'put my address into the form']) assert.ok(state.skill.match(text), text);
  for (const text of ['put each of these addresses into the form', 'enter all of these names in the form']) {
    assert.equal(state.skill.match(text), null, text);
    assert.equal(state.talk.paperwork.match(text), null, text);
  }
});

test('“About me” is saved as one form, with fields of their own names, all of it or nothing', async () => {
  const r = rig();
  r.enter();
  await assert.rejects(r.call('about', { values: { city: 'Albany' } }), /Confirm/);
  assert.deepEqual(await r.call('about', { confirmed: true, values: { firstName: 'Marin', city: 'Albany', phone: 'call me' } }),
    { wrong: { key: 'phone', message: 'With the area code and dashes or spaces, like 202-555-0112.' } });
  assert.deepEqual(await r.call('details'), {}, 'nothing is kept while one of them is wrong');
  const key = await r.call('name', { name: ' Emergency contact: ' });
  assert.equal(key, 'own:Emergency contact');
  for (const name of ['', 'SSN', 'Password', 'Signature', 'Card number', 'Passport', '<b>', 'I agree', 'x'.repeat(60), 'Answer']) await assert.rejects(r.call('name', { name }), /short name/, name);
  const { values } = await r.call('about', { confirmed: true, values: { firstName: 'Marin', city: 'Albany', [key]: 'Aster Vale, 202-555-0148' } });
  assert.deepEqual(values, { firstName: 'Marin', city: 'Albany', [key]: 'Aster Vale, 202-555-0148' });
  for (const bad of ['4111 1111 1111 1111', '123-45-6789', 'Member ID 4321', 'my password is blue', 'DE89 3704 0044 0532 0130 00', 'AB12345']) {
    assert.ok((await r.call('about', { confirmed: true, values: { [key]: bad } })).wrong, bad);
  }
  for (const [name, value] of [['Allergies', 'Peanuts and cats'], ['T-shirt size', 'M'], ['Doctor', '(202) 555-0148'], ['Work email', 'marin@example.org']]) {
    const own = await r.call('name', { name });
    assert.equal((await r.call('about', { confirmed: true, values: { [own]: value } })).values[own], value, name);
  }
  assert.deepEqual((await r.call('about', { confirmed: true, values: { city: null } })).values.city, undefined);
  assert.equal(r.part.known().firstName, 'Marin', '“type my first name here” reads the same card');
});

test('a form asks for something new: it goes in, and is kept for next time only after a yes', async () => {
  const r = rig(), reader = r.ctx.paperwork.documents.openDocument;
  r.enter();
  await r.call('about', { confirmed: true, values: { firstName: 'Marin', city: 'Albany' } });
  r.ctx.paperwork.documents.openDocument = async (...args) => {
    const source = await reader(...args);
    source.fields = [{ ...source.fields[0], id: 'one', label: 'First name' }, { ...source.fields[0], id: 'two', label: 'Emergency contact:' }, { ...source.fields[0], id: 'three', label: 'City' },
      { ...source.fields[0], id: 'four', label: 'Please say in your own words what brings you here today, and why' }];
    return source;
  };
  let form = await r.call('choose');
  assert.deepEqual(form.fields.map((f) => [f.key, f.own]), [['firstName', ''], ['', 'own:Emergency contact'], ['city', ''], ['', '']]);
  const pick = (id, key, value) => ({ id, key, value, confirmed: true });
  const first = await r.call('review', { id: form.id, picks: [pick(1, 'firstName', 'Marin'), pick(2, 'own:Emergency contact', 'Aster Vale'), pick(3, 'city', 'Troy'), pick(4, 'own:Answer', 'A friend told me')] });
  r.destination = path.join(r.dir, 'filled.pdf');
  const saved = await r.call('save', { id: form.id, token: first.token });
  assert.deepEqual(saved.fresh.map((x) => [x.title, x.value, x.was]), [['Emergency contact', 'Aster Vale', ''], ['City', 'Troy', 'Albany']]);
  assert.deepEqual(r.part.known(), { firstName: 'Marin', city: 'Albany' }, 'nothing is kept without a yes');
  await assert.rejects(r.call('keep', { keys: ['own:Emergency contact'] }), /Choose/);
  await assert.rejects(r.call('keep', { keys: ['own:Something else'], confirmed: true }), /Choose/);
  assert.deepEqual(await r.call('keep', { keys: ['own:Emergency contact'], confirmed: true }), { kept: 1 });
  assert.deepEqual(r.part.known(), { firstName: 'Marin', city: 'Albany', 'own:Emergency contact': 'Aster Vale' });
  await assert.rejects(r.call('keep', { keys: ['city'], confirmed: true }), /Choose/, 'one question, one answer');
  await r.call('discard');
  form = await r.call('choose');
  assert.deepEqual([form.fields[1].key, form.fields[1].guess, form.values['own:Emergency contact']], ['own:Emergency contact', false, 'Aster Vale'], 'the next form gets it by itself');
});

test('a date of birth stands as the form wants it, and what belongs to one form only is not offered to keep', async () => {
  const r = rig(), reader = r.ctx.paperwork.documents.openDocument;
  r.enter();
  await r.call('about', { confirmed: true, values: { birthDate: '1990-04-23' } });
  const labels = ['Date of birth (MM/DD/YYYY)', 'Date of birth DD.MM.YYYY', 'Date of birth', 'Date', 'Message', 'School'];
  r.ctx.paperwork.documents.openDocument = async (...args) => {
    const source = await reader(...args);
    source.fields = labels.map((label, i) => ({ ...source.fields[0], id: 'n' + i, label }));
    return source;
  };
  const form = await r.call('choose');
  assert.deepEqual(form.fields.map((f) => f.key), ['birthDate', 'birthDate', 'birthDate', '', '', '']);
  assert.deepEqual(form.fields.slice(0, 3).map((f) => f.value || form.values[f.key]), ['04/23/1990', '23.04.1990', '1990-04-23']);
  assert.deepEqual(form.fields.slice(3).map((f) => f.own), ['', '', 'own:School']);
});

test('a form from the door of Documents opens without a chooser, and is one of the last documents', async () => {
  const r = rig(), used = [];
  r.ctx.parts = { documents: { used: (x) => used.push(x) } };
  r.part.give([r.file]);
  assert.equal(r.enter().given, true);
  const form = await r.call('given');
  assert.equal(form.name, 'source.pdf');
  assert.equal(r.picks, 0);
  assert.deepEqual(used, [{ tool: 'paperwork', name: 'source.pdf', files: [r.file] }]);
  await r.call('discard');
  await r.call('given');
  assert.equal(r.picks, 1, 'the second time there is nothing waiting, so Windows asks');
});
