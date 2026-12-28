'use strict';
// node test/assistants-electron.js [--packaged]
// Exercise the real Home renderer, its sandboxed preload and the private parts
// without starting Bob, connecting to a service or looking at the desktop.
const { home: temp } = require('./own-home');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { pathToFileURL } = require('node:url');
const { setTimeout: delay } = require('node:timers/promises');
const profile = path.join(temp, 'assistants-profile');

if (!process.versions.electron) {
  const env = { ...process.env, BOB_CHECK_ASSISTANTS: process.argv.includes('--packaged') ? 'packaged' : 'source' };
  delete env.ELECTRON_RUN_AS_NODE;
  fs.mkdirSync(profile, { recursive: true });
  const result = require('node:child_process').spawnSync(require('electron'), [
    '--user-data-dir=' + profile, '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), __filename,
  ], { env, stdio: 'inherit', windowsHide: true, timeout: 65000 });
  if (result.error) throw result.error;
  if (result.status === 0) assert.ok(fs.existsSync(path.join(profile, 'passed')), 'Electron exited before the last check');
  process.exitCode = result.status ?? 1;
} else {
  const { app, protocol } = require('electron');
  const mode = process.env.BOB_CHECK_ASSISTANTS;
  if (!['source', 'packaged'].includes(mode) || app.commandLine.getSwitchValue('user-data-dir') !== profile) {
    console.error('Run this check with node test/assistants-electron.js');
    app.exit(1);
  } else {
    app.setPath('userData', profile);
    app.setPath('sessionData', profile);
    app.disableHardwareAcceleration();
    app.on('window-all-closed', () => {}); // no active window between independent fixtures
    app.on('session-created', (s) => s.setSpellCheckerLanguages([]));
    protocol.registerSchemesAsPrivileged([{ scheme: 'bob', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
    setTimeout(() => { console.error('Home check timed out.'); app.exit(1); }, 55000);
    app.whenReady().then(() => check(mode)).then(() => app.exit(0), (e) => { console.error(e); app.exit(1); });
  }
}

async function check(mode) {
  const { app, BrowserWindow, ipcMain, net, protocol, safeStorage, session } = require('electron');
  const ROOT = mode === 'packaged' ? path.resolve(__dirname, '..', process.env.BOB_TEST_DIST || 'dist', 'win-unpacked/resources/app.asar') : path.join(__dirname, '..');
  if (mode === 'packaged') assert.equal(require(path.join(ROOT, 'package.json')).version, require('../package.json').version, 'Build this version before testing the package.');
  const load = (name) => require(path.join(ROOT, 'src/main', name + '.js'));
  const privacy = load('private-view'), errors = [], protection = [], quit = [];
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_, done) => {
    errors.push('Unexpected network request');
    done({ cancel: true });
  });
  session.defaultSession.setPermissionRequestHandler((_, __, done) => done(false));
  protocol.handle('bob', (req) => {
    const { hostname, pathname } = new URL(req.url);
    if (!['window', 'app'].includes(hostname) || !/^\/(?:[\w-]+\/)*[\w.-]+$/.test(pathname)) return new Response('', { status: 404 });
    if (pathname.startsWith('/pdfjs/')) return net.fetch(pathToFileURL(path.join(ROOT, 'node_modules/pdfjs-dist', pathname.slice(7))).href);
    const base = pathname.startsWith('/assets/') ? ROOT : path.join(ROOT, 'src/renderer');
    return net.fetch(pathToFileURL(path.join(base, pathname)).href);
  });

  // Run the actual workers from the selected tree. A successful page mount
  // alone cannot tell us if an archive can load the worker and PDF modules.
  {
    const signal = new AbortController().signal;
    const docs = load('manuscript/documents'), reader = load('changes/read');
    const revisions = load('library/revisions'), { book, make } = load('rules/pages');
    const before = 'We may pay $750 by June 2, 2027.', after = 'We must pay $825 by June 8, 2027.';
    const earlier = path.join(profile, 'before.pdf'), newer = path.join(profile, 'after.docx');
    const tracked = path.join(profile, 'checked.docx');
    fs.writeFileSync(earlier, require('./pretend-docs').pdf([before]));
    const original = make(load('library/revision-package').fromText(Buffer.from(after)));
    fs.writeFileSync(newer, original);
    const parse = async (file) => reader.read(await reader.local(file, signal), { signal });
    const result = await reader.run({ before: await parse(earlier), after: await parse(newer) }, signal);
    assert.deepEqual(result.changes.map((r) => r.kind), ['meaning','money','date']);
    const source = await docs.open(newer, signal);
    assert.equal(source.map.ps[0].text, after);
    const report = await revisions.write(newer, tracked, [
      { id:'p1', text:before, kind:'amount', reason:'Restore the earlier offer.' },
    ], { signal, sourceHash:source.hash });
    assert.ok(report.verified && report.tracked === 1);
    assert.match(book(fs.readFileSync(tracked)).get('word/document.xml').toString(), /<w:ins\b/);
    assert.deepEqual(fs.readFileSync(newer), original);
    console.log('Verified the PDF and Word comparison, map worker and tracked Word copy.');
  }
  const isWin = process.platform === 'win32', prefs = { look: 'dark', accent: '#FFB020', motion: 'less', hasKey: false };
  ipcMain.handle('settings:get', () => prefs);
  const { Settings } = load('settings');
  ipcMain.handle('settings:set', (event, patch) => {
    assert.equal(event.sender, home.window().webContents);
    assert.deepEqual(Object.keys(patch).sort(), ['accent', 'styleKit']);
    const settings = new Settings();
    settings.set(patch);
    const reopened = new Settings();
    assert.deepEqual(reopened.get('styleKit'), patch.styleKit);
    assert.equal(reopened.get('accent'), patch.accent);
    Object.assign(prefs, patch);
    event.sender.send('settings', prefs);
    return { ok: true };
  });
  const send = (win, channel, data) => win?.webContents.send(channel, data);
  const area = {x:0,y:0,width:1200,height:880};
  const screen = { getPrimaryDisplay: () => ({workAreaSize:area, workArea:area}),getAllDisplays:() => [{workArea:area}] };
  function makeWindow(name, options) {
    assert.ok(['home', 'darkroom', 'translation', 'translation-bar', 'completion'].includes(name));
    const win = new BrowserWindow({ ...options, show: false, webPreferences: {
      preload: path.join(ROOT, 'src/preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false,
      additionalArguments: ['--bob-ease=' + JSON.stringify(load('ease').easeOf(prefs, {}, { zoomed: true }))],
    } });
    win.on('show', () => errors.push('The test window became visible'));
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    if (name !== 'home') {
      win.showInactive = () => {};
      win.loadURL('bob://app/' + name + '.html').catch((e) => errors.push(e.message));
      return win;
    }
    // Keep the native window hidden. Only the focus checks in the test
    // fixture believe that it is in front, so the card can be edited.
    win.show = win.focus = () => {};
    win.isVisible = win.isFocused = () => true;
    const set = win.setContentProtection.bind(win);
    win.setContentProtection = (on) => { protection.push(on); set(on); };
    return win;
  }
  function listen(get, channel, fn) {
    const handler = (event, value) => { if (get()?.webContents === event.sender) fn(value); };
    ipcMain.on(channel, handler);
    return () => ipcMain.removeListener(channel, handler);
  }
  const home = load('home').makeHome({ ipcMain, makeWindow, send, screen, ROOT, isWin });
  const spoken = [];
  let onlyToday = '';
  const ctx = {
    speaker: Object.assign(new EventEmitter(),{mode:() => 'windows',say:(text) => spoken.push(text),stop(){}}),
    app, home, ROOT, isWin, screen, send, electron: { safeStorage }, parts: {},
    settings: { key: () => '', get: (key) => prefs[key], set:(change) => Object.assign(prefs,change), today: () => onlyToday, forToday: (level) => (onlyToday = level === 'balanced' ? '' : level) },
    // Each mounted part subscribes once. Use the same limit as main.js.
    talk: Object.assign(new EventEmitter().setMaxListeners(40), { use() {}, active: false }),
    input: { listWindows: () => [] }, agent: new EventEmitter().setMaxListeners(40), windows: () => ({}), listen() {}, onQuit: (f) => quit.push(f),
  };
  for (const part of ['guard', 'paperwork', 'play', 'sidekick', 'translation', 'dinner', 'finish']) ctx.parts[part] = load('parts/' + part)(ctx);
  ctx.parts.paper = load('parts/paper')(ctx,{fetchFeed:async () => [{title:'Fixture news',summary:'Example',date:0,source:'news.example.org',link:'https://news.example.org/story'}]});
  ctx.parts.quick = load('parts/quick')(ctx);
  // The choices of the side panel stand in Settings, so those have to open too.
  home.page('settings', {});
  ctx.parts.lab = load('parts/lab')(ctx);
  // Test the real spending view, including IPC and settings updates, with
  // synthetic charges and no connection to the user's settings or account.
  const changes = [];
  ctx.onSettings = (f) => changes.push(f);
  ctx.broadcast = () => changes.forEach((f) => f());
  for (const name of ['calendar', 'writing', 'movies', 'browserlink', 'changes', 'programs', 'manuscript']) ctx.parts[name] = load('parts/' + name)(ctx);
  Object.assign(prefs, { pace: 'smart', budget: 3, voice: 'windows', listening: 'thrifty', conversation: 'quick' });
  const { Purse } = load('parts/start');
  const purse = new Purse(path.join(profile, 'spent.json'));
  purse.count(0.35);
  purse.note('think', 0.35);
  ctx.onQuit(() => clearTimeout(purse.timer));
  ctx.parts.start = { purse };
  ctx.parts.coach = load('parts/coach')(ctx);
  const say = (text) => ctx.talk.desktopCommand(text,'spoken').run();
  home.open('paperwork');
  const win = home.window(), wc = win.webContents;
  await win.loadURL('bob://window/home.html');
  const run = (code) => wc.executeJavaScript(code);
  const wait = async (code) => {
    for (const start = Date.now(); Date.now() - start < 9000; ) {
      assert.deepEqual(errors, []);
      if (await run(code)) return;
      await delay(25);
    }
    assert.fail('Home did not reach ' + code + '. ' + await run('document.querySelector("#view").innerText.slice(0, 280)'));
  };
  const page = (name) => wait(`!!document.querySelector('#side button[data-page="${name}"][aria-current="page"]') &&
    !!document.querySelector('${name === 'paperwork' ? '#view .k-drop[data-guide=open]' : `#view .${name}-home h1`}')`);
  const click = async (name) => {
    const button = '[...document.querySelectorAll("button")].find(b => !b.disabled && b.textContent.trim() === ' + JSON.stringify(name) + ')';
    await wait('!!' + button);
    await run(button + '.click()');
  };
  await page('paperwork');
  assert.ok(await run('!window.require && !window.process && typeof bobApi.invoke === "function"'));
  await run("document.querySelector('.customize').click()");
  await wait("!!document.querySelector('dialog.personalize[open]')");
  await click('Focus');
  await click('Apply');
  await wait("!document.querySelector('dialog.personalize')");
  assert.equal(prefs.styleKit.pointer, 'scope');
  assert.equal(prefs.styleKit.layout, 'compact');
  assert.equal(prefs.accent, '#77E1F3');
  assert.equal(await run('document.documentElement.dataset.tiles'), 'compact');
  console.log('Personalize applied through the sandbox. A new Settings instance read the saved layout, pointer and color.');
  assert.ok(privacy.active());
  if (isWin) assert.equal(win.isContentProtected(), true);
  const encrypted = await safeStorage.isAsyncEncryptionAvailable() && safeStorage.getSelectedStorageBackend?.() !== 'basic_text';
  if (isWin) assert.ok(encrypted, 'Windows encryption unavailable');
  if (encrypted) {
    await click('Tell me');
    await wait('[...document.querySelectorAll("#view label")].some((l) => l.textContent.startsWith("City"))');
    await run(`{
      const label = [...document.querySelectorAll("#view label")].find((l) => l.textContent.startsWith("City"));
      const field = label.control || label.querySelector("input");
      field.value = "Exampleton";
      field.dispatchEvent(new Event("input"));
    }`);
    await click('Save');
    await wait('document.querySelector("#view").innerText.includes("Kept. I put this into every form")');
    const saved = fs.readFileSync(path.join(profile, 'paperwork.json'), 'utf8');
    assert.ok(!saved.includes('Exampleton'));
    const bytes = Buffer.from(JSON.parse(saved).accounts[0].secret, 'base64');
    const { result } = await safeStorage.decryptStringAsync(bytes);
    assert.equal(JSON.parse(result).values.city, 'Exampleton');
  }
  for (const name of ['guard', 'translation', 'play']) {
    home.open(name);
    await page(name);
    assert.ok(await run('!document.body.innerText.includes("Exampleton")'));
    assert.equal(privacy.active(), name !== 'play', name);
    if (isWin) assert.equal(win.isContentProtected(), name !== 'play', name);
  }
  assert.deepEqual(protection, [true, false]);
  home.open('coach');
  await wait('/^35 cents today/.test(document.querySelector(".co-line")?.textContent)');
  const way = async (level) => {
    await run(`document.querySelector("[data-level=${level}]").click()`);
    await wait(`document.querySelector("[data-level=${level}]").getAttribute("aria-checked") === "true"`);
  };
  await way('cheapest');
  assert.equal(prefs.pace, 'saver');
  assert.equal(prefs.budget, 3);
  await way('balanced');
  assert.equal(prefs.pace, 'smart');
  const savedChoices = { ...prefs };
  await run('document.querySelector(".cost-page input[type=checkbox]").click()'); // only for today
  await way('cheapest');
  assert.equal(ctx.settings.today(), 'cheapest');
  assert.equal(ctx.talk.active, false);
  assert.deepEqual(prefs, savedChoices);
  await way('balanced');
  assert.equal(ctx.settings.today(), '');
  assert.deepEqual(prefs, savedChoices);
  console.log('Cost changed the way of working for good and only for today, and today left the saved choice alone.');
  const everyday = async (id) => {
    const named = { changes: 'Compare two versions', manuscript: 'Review a long text' }[id]; // these two share one frame, and go by their names
    await wait(named ? 'document.querySelector("#view h1")?.textContent === ' + JSON.stringify(named) : '!!document.querySelector("#view .'+id+'-page h1")');
    assert.ok(privacy.active());
  };
  await say('Open desktop tools');
  await wait('!!document.querySelector("#s-panel .switch")');
  await say('Open the side panel');
  await wait('document.body.classList.contains("toolbox")');
  assert.equal(win.getBounds().width,614);
  await say('Guide me through Fill in the rest');
  await wait('!!document.querySelector(".finish-page") && !!document.querySelector(".way-card")');
  await say('Next step');
  await wait('document.querySelector(".way-top small")?.textContent.startsWith("2 of")');
  await say('Stop the guide');
  await wait('!document.querySelector(".way-card")');
  // A real file on this disk: two rows are written, the rest is looked over, put in and taken out again.
  const guests = path.join(profile,'Guests.csv'), before = 'Name,City\r\nAna Ruiz,Madrid\r\nTom Berg,Oslo\r\nLea Kim,Seoul\r\nMia Rossi,Rome\r\n';
  fs.writeFileSync(guests,before);
  // As if it had been chosen in the window of Windows, so that the page has a file of this disk and asks the preload for its place.
  wc.debugger.attach();
  const {result} = await wc.debugger.sendCommand('Runtime.evaluate',{expression:'document.querySelector(".finish-page .k-drop input[type=file]")'});
  await wc.debugger.sendCommand('DOM.setFileInputFiles',{files:[guests],objectId:result.objectId});
  wc.debugger.detach();
  await wait('document.querySelectorAll(".fill-work tbody input").length === 4');
  const write = (row,text) => run(`{const field=document.querySelector('.fill-work tbody tr:nth-child(${row}) input');field.value=${JSON.stringify(text)};field.dispatchEvent(new Event('input',{bubbles:true}));}`);
  await write(1,'Ruiz, Ana');
  await write(2,'Berg, Tom');
  await wait('document.querySelector(".fill-work tbody tr:nth-child(4) input").value === "Rossi, Mia"');
  await say('Open the newspaper');
  await wait('!!document.querySelector(".paper-form")');
  await say('Open Fill in the rest');
  await wait('document.querySelector(".fill-work tbody tr:nth-child(4) input")?.value === "Rossi, Mia"');
  await say('Full window');
  await wait('!document.body.classList.contains("toolbox")');
  assert.ok(win.getBounds().width>614);
  await click('Put it into Guests.csv');
  await wait('!!document.querySelector("dialog[open]")');
  assert.equal(fs.readFileSync(guests,'utf8'),before);
  await click('Put them in');
  await wait('document.querySelector("#view").innerText.includes("4 cells are in Guests.csv now.")');
  assert.match(fs.readFileSync(guests,'utf8'),/Mia Rossi,Rome,"Rossi, Mia"/);
  await click('Undo');
  await wait('document.querySelector("#view").innerText.includes("as it was before")');
  assert.equal(fs.readFileSync(guests,'utf8'),before);
  if (encrypted) {
    assert.ok(!fs.readdirSync(profile).filter((f) => /^(?:finish|filling|list)[\w-]*\.json$/.test(f)).some((f) => fs.readFileSync(path.join(profile,f),'utf8').includes('Rossi')),'the list is kept encrypted');
    home.open('dinner');
    await everyday('dinner');
    await run('document.querySelector(".dinner-question input.input").value = "A household"');
    await click('Plan dinners');
    await wait('document.querySelectorAll(".dish").length === 5');
    const record = () => fs.readFileSync(path.join(profile,'dinner-private.json'),'utf8');
    const originalPlan = record();
    assert.ok(!originalPlan.includes('A household'));
    await click('Swap');
    await wait('!!document.querySelector("dialog[open] .dinner-preview")');
    assert.equal(await run('document.activeElement.textContent'), 'Cancel');
    assert.equal(record(), originalPlan);
    await click('Cancel');
    await wait('!document.querySelector("dialog[open]")');
    assert.equal(record(), originalPlan, 'discarding a meal preview never rewrites the saved plan');
    await click('Like');
    await wait('document.querySelector(".dinner-like")?.getAttribute("aria-pressed") === "true"');
    await say('What can I cook with what I have?');
    await wait('document.querySelectorAll(".pantry-match").length === 5');
    assert.ok(privacy.active());
    const ingredients = await run('document.querySelectorAll(".dinner-shopping input").length');
    assert.ok(ingredients > 0);
    await run('document.querySelector(".dinner-shopping input").click()');
    await wait('document.querySelector(".pantry-results").innerText.includes("1 checked off")');
    await click('View recipe');
    await wait('!document.querySelector(".dinner-pantry") && document.activeElement.classList.contains("dinner-recipe")');
    assert.equal(await run('document.querySelectorAll(".dinner-shopping input:checked").length'),1);
    await say('Cook Wednesday’s dinner');
    await wait('!!document.querySelector(".dinner-walk")');
    await say('Next step');
    await wait('document.querySelector(".dinner-walk progress")?.value === 2');
    await say('Pull up the newspaper');
    await wait('!!document.querySelector(".paper-form")');
    await click('Make my paper');
    await wait('!!document.querySelector(".folio article")');
    await say('Read this story');
    for (let i=0; i<100 && !spoken.some((s) => s.includes('Fixture news')); i++) await delay(25);
    assert.equal(spoken.filter((s) => s.includes('Fixture news')).length,1);
    const pdf = path.join(profile,'fixture.pdf');
    ctx.electron.dialog = {showSaveDialog:async () => ({filePath:pdf})};
    await click('Save as PDF');
    await wait('document.querySelector(".daily-note").innerText.includes("Saved to")');
    assert.equal(fs.readFileSync(pdf).subarray(0,4).toString(),'%PDF');
    home.open('dinner');
    await everyday('dinner');
    await wait('document.querySelector(".dinner-like")?.getAttribute("aria-pressed") === "true"');
    home.open('play');
  } else home.open('play');
  console.log('Everyday pages opened through Home. Verified a list file filled, looked over, written and undone' + (encrypted ? ', encrypted planner, paper and native PDF.' : '.'));
  await page('play');
  assert.equal(ctx.parts.guard.enabled(), false);
  assert.equal(ctx.parts.translation.active(), false);
  assert.deepEqual(ctx.parts.sidekick.list(), []);
  assert.equal(ctx.parts.play.view().active, false);
  assert.equal(BrowserWindow.getAllWindows().length, 1);
  if (encrypted) {
    home.open('paperwork');
    await page('paperwork');
    await click('Manage details');
    await wait('document.querySelector("#view").innerText.includes("Exampleton")');
    await click('Done');
    // Exercise the renderer, real canvas, worker and native PDF fields using
    // only a disposable document. The file pickers never open on the desktop.
    const { Darkroom } = load('toolkit/darkroom');
    const darkroom = new Darkroom({ makeWindow, send, listen });
    ctx.parts.toolkit = { inside: { darkroom } };
    const original = path.join(temp, 'Registration.pdf'), copy = path.join(temp, 'Reviewed.pdf');
    ctx.electron.dialog = {
      showOpenDialog: async () => ({ filePaths: [original] }),
      showSaveDialog: async () => ({ filePath: copy }),
    };
    const { PDFDocument } = require(path.join(ROOT, 'node_modules/pdf-lib/dist/pdf-lib.min.js'));
    const doc = await PDFDocument.create(), sheet = doc.addPage([400, 400]);
    for (const [label, y] of [['City', 300], ['Signature', 230]]) {
      sheet.drawText(label, { x: 27, y, size: 14 });
      doc.getForm().createTextField(label).addToPage(sheet, { x: 124, y: y - 6, width: 220, height: 24 });
    }
    const bytes = Buffer.from(await doc.save());
    fs.writeFileSync(original, bytes);
    try {
      await click('Choose a file');
      await wait('document.querySelectorAll(".pw-row").length === 2');
      assert.equal(await run('document.querySelectorAll(".pw-row .pw-check input").length'), 1);
      assert.ok(await run('document.querySelector(".pw-locked").innerText.includes("Signature")'));
      await run('document.querySelector(".pw-row .pw-check input").click()');
      await click('Review answers');
      assert.equal(fs.existsSync(copy), false);
      await click('Save a copy');
      await wait('document.querySelector("#view").innerText.includes("Saved a PDF copy")');
      assert.ok(fs.readFileSync(original).equals(bytes));
      const output = fs.readFileSync(copy);
      assert.ok(output.includes('%BobPrivateForm'));
      const saved = (await PDFDocument.load(output)).getForm();
      assert.equal(saved.getTextField('City').getText(), 'Exampleton');
      assert.ok(!saved.getTextField('Signature').getText());
      console.log('Verified PDF preview and reviewed copy. Signature blank and original unchanged.');
    } finally { darkroom.end(); }
  }
  // Open each new private tool from spoken text in the sandboxed Home.
  const request = (text) => load('daily/common').direct(ctx.talk,text,'spoken').run();
  await request('Bob, pick a movie.');
  await wait('!!document.querySelector(".mn-hero .mn-fan svg") && !!document.querySelector(".mn-form")');
  assert.ok(privacy.active());
  await request('Bring up the calendar.');
  await wait('!!document.querySelector(".cal-grid")');
  if (encrypted) {
    await request("Add my doctor's appointment for Tuesday at 3 p.m.");
    await wait('document.querySelector(".calendar-page")?.innerText.toLowerCase().includes("doctor")');
    assert.equal(ctx.parts.calendar.list().length,1);
    assert.doesNotMatch(fs.readFileSync(path.join(profile,'calendar-private.json'),'utf8'),/doctor/i);
  }
  for (const [words,page] of [['What did they change?', 'changes'], ['Open long documents', 'manuscript'],
    ['Open browser link', 'browserlink']]) {
    await request(words);
    await everyday(page);
  }
  await request('Open program guides'); // a side of Memory now, with nothing on it that has to be hidden from a recording
  await wait('document.querySelector("#view h1")?.textContent === "Programs I know"');
  console.log('Verified voice routing and protected views for comparison, long texts and browser link, and for the programs he knows.');
  await request('Open writing settings.');
  await wait('!!document.querySelector(".wr-hero")');
  assert.equal(BrowserWindow.getAllWindows().length,1);
  // Real completion surface with synthetic coordinates, no OS shortcut
  // registrations, no focus changes, and no access to a user's editor.
  const keys = new Set();
  const shortcut = { register(key) { keys.add(key); return true; }, unregister(key) { keys.delete(key); } };
  let strip, drawn = 0;
  const preview = load('writing/overlay').overlay({
    ...ctx, listen, makeWindow:(...args) => strip = makeWindow(...args), FLOATING:{focusable:false,skipTaskbar:true,frame:false},
    electron:{globalShortcut:shortcut}, toDip:(p) => p, screen:{getDisplayNearestPoint:() => ({workArea:area})},
  }, { painted:() => drawn++, refused:() => errors.push('unexpected refusal') });
  try {
    preview.show({caret:{x:300,y:200,h:19}},' a bright afternoon',() => true);
    await waitForStrip();
    assert.equal(await strip.webContents.executeJavaScript('document.querySelector("#words").textContent'),' a bright afternoon');
    assert.equal(strip.isFocusable(),false);
    assert.deepEqual([...keys],['Tab','Control+Right','Escape']);
  } finally { preview.close(); }
  assert.equal(keys.size,0);
  assert.equal(ipcMain.listenerCount('signs:painted'),0);
  assert.equal(ipcMain.listenerCount('signs:prepared'),0);
  async function waitForStrip() {
    for (let i=0; i<160 && !drawn && !errors.length; i++) await delay(25);
    assert.deepEqual(errors,[]);
    assert.equal(drawn,1,'The sandbox must acknowledge the offer through the preload.');
  }
  console.log('Verified Movie Night, Calendar, Writing and a completion through the real preload with synthetic input.');
  // Use real main handlers and the isolated renderer. Only speech I/O is stubbed.
  const lesson = async (text) => {
    // The page says a moment after it is drawn that the picture is there.
    for (let i = 0; i < 80; i++, await delay(25)) { const m = ctx.parts.lab.skill.match(text, { direct:'spoken' }); if (m) return m.run(); }
    assert.fail(`Nobody took “${text}”`);
  };
  await lesson('Teach me photosynthesis visually');
  await wait('!!document.querySelector(".lab-lesson:not([hidden]) .lab-way")');
  await lesson('Next step');
  await wait('document.querySelectorAll(".lab-way .was").length === 1');
  say('Where is guide me?');
  await wait('!!document.querySelector(".way-card")');
  say('Help more');
  await wait('!!document.querySelector(".way-focus")');
  assert.ok(await run('!!document.querySelector(".lab-stage canvas")'));
  say('End tour');
  await wait('!document.querySelector(".way-card")');
  await lesson('Quiz me');
  await wait('!!document.querySelector(".lab-options")');
  await lesson('Option B');
  await wait('!!document.querySelector(".lab-options .right")');
  say('Open your working ring settings');
  await wait('document.querySelector(".style-nav [aria-pressed=true]")?.textContent === "Working"');
  await run("document.querySelector('dialog.personalize').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
  if (await run("!!document.querySelector('dialog.personalize[open]')")) await click('Cancel');
  console.log('Lesson opened by voice, advanced, located a control, checked an answer and opened Working.');
  for (const stop of quit) stop();
  assert.equal(privacy.active(), false);
  win.destroy();
  await checkPanels({ load, ROOT, BrowserWindow, listen, send, makeWindow });
  assert.equal(privacy.active(), false);
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(profile, 'passed'), mode);
  console.log('Electron ' + mode + ' passed. Side panel, voice navigation, sandbox, privacy transitions and defaults. ' +
    (encrypted ? 'Verified encrypted My details write and readback.' : 'No OS encryption backend, skipped card write.'));
}

// Check the detached windows against the packaged preloads. No desktop or
// game is needed. Even a successful show request leaves the window hidden.
async function checkPanels({ load, ROOT, BrowserWindow, listen, send, makeWindow }) {
  const area = { x: 0, y: 0, w: 800, h: 500 }, bounds = { x: 0, y: 0, width: 1200, height: 850 };
  const screen = { screenToDipRect: (_, r) => r, getDisplayMatching: () => ({ workArea: bounds }), getDisplayNearestPoint: () => ({ bounds }) };
  async function until(read) {
    for (let i = 0; i < 125; i++) {
      if (await read()) return;
      await delay(40);
    }
    assert.fail('Detached panel did not respond');
  }
  const { Surface } = load('translation/windows'), events = [];
  const surface = new Surface({
    screen, makeWindow, listen, send, FLOATING: { transparent: true, frame: false, focusable: false, skipTaskbar: true },
  }, { stop: (reason) => events.push(reason || 'stop'), follow: (on) => events.push(on) });
  try {
    await surface.open({ area });
    assert.ok(!surface.bar.isVisible() && !surface.sheet.isVisible());
    const bar = (s) => surface.bar.webContents.executeJavaScript(s);
    const sheet = (s) => surface.sheet.webContents.executeJavaScript(s);
    surface.draw({ w: area.w, h: area.h, rows: [{ x: 20, y: 20, w: 180, h: 30, bg: '#fff', fg: '#222', weight: 600, size: 22, label: 'Next train' }] });
    surface.status({ language: 'English', following: true, usd: 0.00256 });
    await until(() => sheet('document.querySelector("#lines").textContent === "Next train"'));
    await until(() => bar('document.querySelector("#info").textContent.includes("$0.0026/min")'));
    assert.equal(await sheet(`{
      const line = document.querySelector("#lines div"), { x, y } = line.getBoundingClientRect();
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: x + 5, clientY: y + 5 }));
      getComputedStyle(line).pointerEvents === 'none' && line.style.opacity === '0';
    }`), true);
    await bar('document.querySelector("#follow").click(); document.querySelector("#stop").click()');
    await until(() => events.length >= 2);
    assert.deepEqual(events, [false, 'stop']);
  } finally { surface.close(); }

  const { Card } = load('sidekick/window');
  let shown = false, failed = false;
  class Hidden {
    constructor(options) {
      assert.equal(options.focusable, false);
      assert.ok(options.alwaysOnTop && !options.show);
      const win = new BrowserWindow(options);
      win.showInactive = () => { shown = true; };
      return win;
    }
  }
  const card = new Card({ ROOT, screen, electron: { BrowserWindow: Hidden }, toDip: (p) => p });
  try {
    const stop = () => { failed = true; };
    card.show(area, { game: 'Example', level: 'nudge', text: 'Look up.' }, () => true, stop, stop);
    await until(() => shown || failed);
    assert.ok(!failed && !card.win.isVisible());
    await until(() => card.win.webContents.executeJavaScript(`!window.bobApi && !window.require &&
      !document.querySelector('#clue').hidden && document.querySelector('#words').textContent === 'Look up.'`));
  } finally { card.hide(); }
  console.log('Verified translation text, hover, price, Pause and Stop, and a sandboxed one-way game clue.');
}
