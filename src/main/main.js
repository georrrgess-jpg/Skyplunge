'use strict';
require('./pattern-flags'); // before everything else
const { app, BrowserWindow, Tray, Menu, dialog, globalShortcut, ipcMain, screen, session: electronSession, protocol, net, shell, clipboard, ClipboardItem, nativeImage, nativeTheme, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const modules = require('module');

if (process.env.BOB_USER_DATA) app.setPath('userData', process.env.BOB_USER_DATA);
if (!app.requestSingleInstanceLock()) app.exit(0); // at once: the one that is up is told, and needs no second one half started beside him
// His 200 files are compiled once and kept, not at every start.
modules.enableCompileCache?.(path.join(app.getPath('userData'), 'compiled'));

const { Settings, DEFAULTS } = require('./settings');
const { Input } = require('./input');
const { Reach } = require('./reach');
const { letGo, onLeft } = require('./input/own');
const { Screen } = require('./screen');
const { Apps } = require('./apps');
const { Uia } = require('./uia');
const { ResponsesSocket, checkKey, CREDIT } = require('./openai');
const { Agent } = require('./agent');
const { Session } = require('./session');
const { Voice } = require('./voice');
const { Browsers } = require('./browsers');
const { Weather, townFromZone } = require('./weather');
const { Chat } = require('./chat');
const { Sources } = require('./live/sources');
const { Clip } = require('./clip');
const { busyMap, wordsAt } = require('./busy');
const { Files } = require('./files');
const { appOf, IDEAS } = require('./guides');
const { loadParts } = require('./parts');
const { warm, betweenKeys } = require('./talk/warm');
const { makeHome } = require('./home');
const { trayTip, trayMenu, barMenu } = require('./tray');
const { barBounds } = require('./bar-place');
const { easeOf, textFactor, grown } = require('./ease');
const { revive } = require('./revive');
const { parting, farewell, askAll } = require('./leave');

const ROOT = path.join(__dirname, '..', '..');
const ISLAND = { width: 620, height: 560 };
const isWin = process.platform === 'win32';

if (app.isPackaged) delete process.env.BOB_API_BASE; // only tests may talk to anything but OpenAI
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion'); // keep the hidden capture page awake
app.commandLine.appendSwitch('enable-unsafe-swiftshader'); // holograms on a PC whose graphics card can't; every page here is Bob's own

// Otherwise Chromium fetches word lists from Google by itself, in every session.
app.on('session-created', (s) => s.setSpellCheckerLanguages([])); // switching the checker off comes too late

protocol.registerSchemesAsPrivileged([{ scheme: 'bob', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

let settings, input, reach, eyes, apps, uia, socket, agent, talk, tray, speaker;
let island, overlay, capture;
let islandRect = null, hovering = false, felt = false /* it takes the mouse */, typing = false, voice = true, alone = false;
let previousFocus = null, typingInGame = false, typingInMatch = false, quitting = false, loggedOff = false;
let parts = {}, home;
const settingsHeard = [], quitHeard = [];

const send = (win, channel, data) => win && !win.isDestroyed() && win.webContents.send(channel, data);

// ---------------------------------------------------------------- windows ---
function serveFiles() {
  const mounts = { ort: path.join(ROOT, 'node_modules', 'onnxruntime-web', 'dist'), three: path.join(ROOT, 'node_modules', 'three', 'build'), pdfjs: path.join(ROOT, 'node_modules', 'pdfjs-dist'), assets: path.join(ROOT, 'assets') };
  protocol.handle('bob', (req) => {
    const parts = decodeURIComponent(new URL(req.url).pathname).split('/').filter(Boolean);
    const mount = mounts[parts[0]];
    const base = mount || path.join(ROOT, 'src', 'renderer');
    const file = path.normalize(path.join(base, ...(mount ? parts.slice(1) : parts)));
    if (!file.startsWith(base + path.sep)) return new Response('Not found', { status: 404 });
    if (!mount && parts.length === 1 && parts[0] === 'home.html') return require('./home-sheet')(file).catch(() => net.fetch(pathToFileURL(file).toString()));
    return net.fetch(pathToFileURL(file).toString());
  });
}

/** What makes him easier to see and use goes to every window that there is, see ease.js. His own window is enlarged as a whole. */
const easy = new Map(), system = {}; // system: { textScale } once Windows has been asked
const easeFor = (page) => easeOf(settings.view(), system, { zoomed: page === 'home' });
function putEase(win, page) {
  if (win.isDestroyed()) return;
  if (page === 'home') win.webContents.setZoomFactor(textFactor(settings.view(), system));
  send(win, 'ease', easeFor(page));
}

function makeWindow(page, options) {
  const win = new BrowserWindow({
    show: false,
    ...options,
    webPreferences: { additionalArguments: [`--bob-ease=${JSON.stringify(easeFor(page))}`], preload: path.join(ROOT, 'src', 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // Minimized or behind a full-screen game his window has nothing to draw: a moving picture in it kept half a processor core
  // busy there. Only from when it is first shown, as it loads unseen; the small windows have to measure themselves while hidden.
  if (page === 'home') win.once('show', () => win.isDestroyed() || win.webContents.setBackgroundThrottling(true));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  if (process.env.BOB_DEBUG) win.webContents.on('console-message', (e) => console.log(`[${page}]`, e.message));
  if (options.focusable === false) {
    input.takeClicks(win);
    win.webContents.on('before-input-event', (e, k) => reach.key(win, k) && e.preventDefault());
    win.on('blur', () => reach.lost(win));
  }
  const url = `bob://${page === 'home' ? 'window' : 'app'}/${page}.html`; // his window has a host of its own: Chromium enlarges all windows of one host alike
  revive(win, page, { url, note, off: () => quitting, lost: () => lost(win), hopeless: (p) => parts.trouble?.hopeless(p) });
  win.webContents.on('did-finish-load', () => putEase(win, page)); // also after it was loaded again
  easy.set(win, page);
  win.once('closed', () => easy.delete(win));
  win.loadURL(url).catch(() => {}); // see revive.js
  return win;
}

/** What that page was in the middle of is over, whoever waited for it. */
function lost(win) {
  if (win === capture) {
    eyes.lost();
    if (talk?.compose?.on) talk.discardTurn();
    else if (talk?.speaking) talk.speechEnd(false);
  } else if (win === island) {
    // The new page knows nothing of all this, and would take the mouse and the keyboard for one that is gone.
    setTyping(false);
    hovering = felt = false;
    islandRect = lookedAt = null;
    if (!island.isDestroyed()) island.setIgnoreMouseEvents(true);
    speaker?.heardPlaying(false);
    send(capture, 'duck', '');
  }
}

const FLOATING = { frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, hasShadow: false, focusable: false, alwaysOnTop: true, backgroundColor: '#00000000' };

/** Magnifier, remote help and recordings see no more than Bob's own eyes, unless they want them to. */
const protect = (win) => win && !win.isDestroyed() && win.setContentProtection(!settings.get('seen'));

function createIsland() {
  island = makeWindow('island', { ...FLOATING, ...ISLAND, title: 'Bob' });
  island.setAlwaysOnTop(true, 'screen-saver', 2);
  protect(island); // invisible to screen capture, so Bob never sees himself
  island.setIgnoreMouseEvents(true);
  placeIsland();
  // Alt+F4 in the text box should close the box, not Bob.
  island.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    setTyping(false);
  });
  // Windows is being closed and ends everybody. Nothing here may hold it up, and no page is loaded again that it ends first.
  island.on('session-end', () => {
    loggedOff = quitting = true;
    askAll();
  });
  onLeft(input, island, () => typing && !agent.running && setTyping(false, { refocus: false }));
}

function createOverlay() {
  const d = eyes.current();
  overlay = makeWindow('overlay', { ...FLOATING, ...overlayBounds(d), title: 'Bob overlay' });
  overlay.setAlwaysOnTop(true, 'screen-saver', 1);
  protect(overlay);
  overlay.setIgnoreMouseEvents(true);
}

// One pixel short of full screen, so Windows doesn't treat it as a full-screen app.
const overlayBounds = (d) => ({ x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height - 1 });

/** How large words are just now, 1 to 2. The windows that hold them grow with them. */
const large = () => textFactor(settings.view(), system);
/** How long something stays that would stay for `ms`: Infinity when they close it themselves. */
const stays = (ms) => ms * (easeOf(settings.view(), system).stay || Infinity);

function placeIsland() {
  const { bounds } = parts.bar?.seat() || eyes.current();
  if (!parts.bar?.moving()) island.setBounds(barBounds(bounds, grown(ISLAND, large(), bounds), settings.get('barAt')));
}

function placeAll() {
  if (!island || island.isDestroyed()) return;
  placeIsland();
  if (overlay && !overlay.isDestroyed()) overlay.setBounds(overlayBounds(eyes.current()));
}

/** The settings are a page of Bob's own window. The first time there is his introduction instead, which asks for the key. */
const openSettings = () => home.open(settings.key() && settings.get('onboarded') ? 'settings' : 'welcome');

/** Every window goes by what Chromium says is preferred, and that is set here. */
const applyLook = () => (nativeTheme.themeSource = { dark: 'dark', light: 'light' }[settings.get('look')] || 'system');

// ------------------------------------------------------------- pointer hit ---
let lookedAt = null; // where his eyes were sent last
// The island window is larger than what you see. It only accepts the mouse
// while the user's own pointer is on the visible part; Bob's clicks pass through.
function trackPointer() {
  if (!islandRect || !island || island.isDestroyed()) return;
  const p = screen.getCursorScreenPoint();
  const b = island.getBounds();
  const x = p.x - b.x, y = p.y - b.y;
  // Somebody who shows him a job clicks what lies below his card. Until the lesson is over only the bar itself takes the mouse; the lesson's own sign has its buttons.
  const watching = !!parts.skills?.teacher?.watching && !typing && !agent.approval;
  const on = x >= islandRect.x && x <= islandRect.x + islandRect.width && y >= islandRect.y && y <= islandRect.y + (watching ? Math.min(40, islandRect.height) : islandRect.height);
  // If Bob put the pointer there, it isn't you reaching for his bar.
  const mine = input.bobMovedLast && !agent.approval;
  const next = (on && !mine) || !!parts.bar?.moving();
  if (next !== hovering) {
    hovering = next;
    if (next) offerIdeas();
    if (next) island.moveTop(); // a card that was typed in, or came later, may lie over it and would take the click
    send(island, 'hover', next);
  }
  // Its last few pixels to the right and below are air, and keep the bar open for a pointer that is near. A click there is meant for what lies beside it.
  const air = islandRect.height > 40 ? 6 : 0, takes = next && (!on || (x <= islandRect.x + islandRect.width - air && y <= islandRect.y + islandRect.height - air));
  const deck = !!parts.deck?.felt(mine || watching ? -1 : x, y); // what hangs below the bar, see parts/deck.js
  if ((takes || deck) !== felt) island.setIgnoreMouseEvents(!(felt = takes || deck));
  if (talk.active) {
    const d = (parts.bar?.seat() || eyes.current()).bounds;
    const look = { x: ((p.x - (b.x + b.width / 2)) / d.width) * 2.4, y: ((p.y - d.y) / d.height) * 1.5 - 0.15 };
    if (look.x === lookedAt?.x && look.y === lookedAt.y) return; // a pointer that lies still is told once, not twenty times a second
    send(island, 'look', (lookedAt = look));
  }
}

function nearBar() {
  if (!island || island.isDestroyed()) return false;
  const p = screen.getCursorScreenPoint(), b = island.getBounds();
  return p.x > b.x - 200 && p.x < b.x + b.width + 200 && p.y < b.y + 400;
}

// ---------------------------------------------------------------- session ---
let mutedBefore = false;
const sendMode = () => {
  send(island, 'mode', { typing, voice, muted: talk.muted, next: (typing && reach.next(island)?.name) || '' });
  if (talk.muted && !mutedBefore) parts.signals?.muted();
  mutedBefore = talk.muted;
  tellTray();
};
const doing = { state: 'off', detail: '', plan: null, jobs: null };
const trayNow = () => ({ ...doing, question: agent.approval?.question, muted: talk.muted || !voice, dozing: talk.dozing, shortcut: settings.get('shortcut') });
let told = '';
function tellTray() {
  const words = trayTip(trayNow());
  if (!tray || words === told) return;
  tray.setToolTip((told = words));
}
let writingMic, drainingSpeech = false;
const updateMic = () => send(capture, 'mic', {
  on: talk.active && voice && !talk.muted && !talk.dozing && !drainingSpeech,
  deviceId: settings.get('micId'), generation: talk.micGeneration,
});

function switchMic(keep) {
  if (talk.dozing || keep === true) return talk.emit('stir', keep); // “Keep listening” may be pressed when he is up again already
  if (!voice) voice = true;
  else talk.muted = !talk.muted;
  if (!talk.muted) talk.setVoice(true);
  updateMic();
  sendMode();
}

/** Suggestions on the bar that suit the program in front. */
const offerIdeas = () => send(island, 'ideas', IDEAS[appOf(input.listWindows().find((w) => w.front))] || null);

function setTyping(on, { refocus = true } = {}) {
  if (typing === on || !island || island.isDestroyed()) return;
  typing = on;
  alone = false; // somebody is here, so what they type is answered as quietly as ever
  if (on) {
    previousFocus = input.raw?.foreground?.() || input.foreground();
    typingInGame = !!parts.sidekick?.isGame();
    typingInMatch = typingInGame && parts.sidekick.competitive();
    talk.comes({ typing: true });
    offerIdeas();
    parts.translation?.composer?.(true, island);
    parts.lens?.composer?.(true, island);
    island.setFocusable(true);
    input.focusOwn(island);
  } else {
    letGo(input, island, refocus ? previousFocus : null);
    parts.translation?.composer?.(false, island);
    parts.lens?.composer?.(false, island);
    previousFocus = null;
    typingInGame = typingInMatch = false;
  }
  island.setAlwaysOnTop(true, 'screen-saver', 2); // changing focusability can drop this
  sendMode();
}

/** @param quiet up for a task of the user's list: he speaks, but nobody asked him to listen */
async function wake({ keyboard = false, quiet = false } = {}) {
  if (!settings.key()) return quiet ? false : openSettings();
  if (talk.active) return;
  eyes.followCursor();
  placeAll();
  talk.muted = false;
  voice = !keyboard && !quiet;
  alone = quiet;
  const started = talk.start({ voice });
  sendMode();
  updateMic();
  if (keyboard) setTyping(true);
  await started;
  if (!quiet) room();
}

/** With a full disk he goes on, but forgets it all when he is closed. Better they know before they count on a reminder. */
const ROOM_BYTES = 20e6, REMIND_MS = 60 * 60e3;
let warnedAt = 0;
async function room() {
  const { bavail, bsize } = await fs.promises.statfs(app.getPath('userData')).catch(() => ({}));
  if (!(bavail * bsize < ROOM_BYTES) || Date.now() - warnedAt < REMIND_MS || !talk.active) return;
  warnedAt = Date.now();
  talk.emit('caption', { kind: 'say', text: 'Your disk is full. Until there’s room again, I can’t keep new tasks, reminders or settings.' });
}

function rest() {
  setTyping(false);
  alone = false;
  talk.end();
  updateMic();
  sendMode();
}

// Dozing he comes back first, and while he waits for a yes or a no the keys open the question: it could not be answered from the keyboard otherwise.
const toggle = () => (talk.dozing ? talk.emit('stir') : agent.approval && !typing ? setTyping(true) : talk.active ? rest() : wake());

async function saveScreenshot() {
  const png = await eyes.full();
  await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]);
  const stamp = new Date().toLocaleString('sv').replace(/[: ]/g, '-');
  const file = path.join(app.getPath('pictures'), 'Bob', `Screenshot ${stamp}.png`);
  // It can be pasted already, so saving the file must not hold anything up.
  fs.promises
    .mkdir(path.dirname(file), { recursive: true })
    .then(() => fs.promises.writeFile(file, png))
    .catch((e) => {
      note(`Could not save the screenshot: ${e.message}`);
      talk.emit('caption', { kind: 'error', text: `The screenshot is on your clipboard, ready to paste, but I could not save it in Pictures${e.code === 'ENOSPC' ? ': your disk is full' : ''}.` });
    });
  talk.emit('made', { file });
  return file;
}

function toDip(p) {
  if (isWin) return screen.screenToDipPoint({ x: Math.round(p.x), y: Math.round(p.y) });
  const k = eyes.current().scaleFactor;
  return { x: Math.round(p.x / k), y: Math.round(p.y / k) };
}

function toOverlay(p) {
  const d = toDip(p);
  const b = overlay.getBounds();
  return { x: d.x - b.x, y: d.y - b.y };
}

const TROUBLE = new Set(['network', 'auth', 'quota', 'rate', 'busy', 'model_not_found', 'permission', 'region']);

function wire() {
  const aloud = (text, how) => {
    if (speaker.muted?.()) return;
    if (talk.localTask()) {
      if (speaker.mode() !== 'off') speaker.say(text, { ...how, as: 'windows' });
      return;
    }
    return talk.live?.says(text, how) || speaker.say(text, how);
  };
  talk.on('state', (s) => {
    send(island, 'state', s);
    send(overlay, 'state', { state: s.state });
    send(overlay, 'working', ['acting', 'thinking', 'yielding', 'looking', 'drawing'].includes(s.state));
    Object.assign(doing, { state: s.state, detail: s.detail }, s.state === 'off' && { plan: null });
    tellTray();
  });
  for (const ch of ['plan', 'jobs', 'approval']) talk.on(ch, (v) => (ch in doing && (doing[ch] = v), tellTray()));
  for (const ch of ['hearing', 'transcript', 'approval', 'plan', 'jobs', 'asked']) talk.on(ch, (v) => send(island, ch, v));
  talk.on('caption', (c) => {
    send(island, 'caption', c);
    const line = c.voice ?? (['done', 'ask', 'say'].includes(c.kind) ? c.text : '');
    // What he tells of his work along the way is for the ear only if they want it. Answers, questions and trouble always are.
    if (line && !(c.along && !settings.get('narrate'))) aloud(line, { stock: c.stock, more: c.more, kind: c.kind });
    // Whoever talks to him may not be looking. His own voice comes from OpenAI too, so for this it is that of Windows.
    if (c.kind === 'error' && TROUBLE.has(c.code) && speaker.mode() !== 'off' && !talk.live?.line) speaker.say(c.text, { as: 'windows' });
  });
  talk.on('speak', ({ text, more, stock }) => aloud(text, { more, stock, kind: 'speak' }));
  talk.on('deaf', () => sendMode()); // the microphone was shut by a word, and the bar shows it
  talk.on('prefer', (patch) => {
    settings.set(patch);
    settled(patch);
  });
  // Screen labels are transient. Keep them out of conversation history,
  // the "repeat" command, and the paid speech and live conversation paths.
  talk.on('local-caption', ({ kind, text, read, acts }) => {
    send(island, 'caption', { kind, text, voice: '', local: true, acts });
    if (read && speaker.mode() !== 'off' && !talk.live?.line) speaker.say(text, { as: 'windows' });
  });
  talk.on('approval', (a) => {
    if (!a) return;
    if (!a.local && !talk.localTask()) speaker.say(a.question, { urgent: true });
    else if (speaker.mode() !== 'off' && !talk.live?.line) speaker.say(a.question, { urgent: true, as: 'windows' });
  });
  speaker.on('audio', ({ id, pcm }) => send(island, 'voice', { op: 'audio', id, pcm }));
  speaker.on('end', (id) => send(island, 'voice', { op: 'end', id }));
  speaker.on('silence', () => send(island, 'voice', { op: 'silence' }));
  speaker.on('windows', (text, more, rate) => send(island, 'voice', { op: 'windows', text, more, rate }));
  speaker.session = () => agent.thrift.session;
  speaker.on('cost', (usd, session) => talk.addCost(usd, true, null, 'speak', session)); // the bill of a sentence can come after he has gone to rest and woken again
  talk.on('clear', () => send(overlay, 'clear'));
  talk.on('style', (s) => send(overlay, 'style', s));
  talk.on('draw', (d) => {
    if (overlay.isDestroyed()) return;
    const display = screen.getAllDisplays().find((x) => x.id === d.shot.displayId) || eyes.current();
    if (overlay.getBounds().x !== display.bounds.x || overlay.getBounds().y !== display.bounds.y) overlay.setBounds(overlayBounds(display));
    const kx = display.bounds.width / d.shot.w, ky = display.bounds.height / d.shot.h;
    const { op, label, color, size, fill, thick, image, svg, strokes } = d;
    // A bubble and an arrow stop at the edge of the words that they are about.
    const on = op === 'bubble' ? wordsAt(d.shot.look, d.x / d.shot.w, d.y / d.shot.h) : op === 'arrow' ? wordsAt(d.shot.look, d.x2 / d.shot.w, d.y2 / d.shot.h) : null;
    const words = on && { x: on.x * display.bounds.width, y: on.y * display.bounds.height, w: on.w * display.bounds.width, h: on.h * display.bounds.height };
    if (op === 'arrow' && isWin && screen.dipToScreenPoint) {
      const x = d.x2 * kx, y = d.y2 * ky;
      if ([x, y].every(Number.isFinite)) {
        const tip = screen.dipToScreenPoint({ x: display.bounds.x + Math.round(x), y: display.bounds.y + Math.round(y) });
        parts.lens?.point?.(tip.x, tip.y, words?.w, words?.h);
      }
    }
    send(overlay, 'draw', { op, label, color, size, fill, thick, image, svg, strokes, words, x: d.x * kx, y: d.y * ky, x2: d.x2 * kx, y2: d.y2 * ky, w: d.w * kx, h: d.h * ky, r: d.r * kx, points: d.points?.map((p) => ({ x: p.x * kx, y: p.y * ky })), busy: label ? busyMap(d.shot.look) : null });
  });
  input.on('glide', (g) => {
    if (island.isDestroyed() || overlay.isDestroyed()) return;
    if (hovering) {
      hovering = false;
      send(island, 'hover', false);
    }
    island.setIgnoreMouseEvents(!(felt = false)); // Bob may need to click something underneath his own bar
    send(overlay, 'glide', { ...toOverlay(g), ms: g.ms });
  });
  input.on('click', (c) => !overlay.isDestroyed() && send(overlay, 'click', toOverlay(c)));

  const from = (win, fn) => (e, data) => win() && !win().isDestroyed() && e.sender === win().webContents && fn(data);
  const onIsland = (ch, fn) => ipcMain.on(`island:${ch}`, from(() => island, fn));
  const onCapture = (ch, fn) => ipcMain.on(`mic:${ch}`, from(() => capture, fn));

  onIsland('ready', () => {
    lookedAt = null;
    send(island, 'settings', settings.view());
    send(island, 'state', { state: talk.state && talk.active ? talk.state : 'off', detail: '' });
    sendMode();
    if (agent.approval) send(island, 'approval', { id: agent.approval.id, question: agent.approval.question, ...(agent.approval.local && { local: true }) });
    island.showInactive();
  });
  onIsland('rect', (r) => (islandRect = r));
  onIsland('face', () => (talk.dozing ? talk.emit('stir') : !talk.active && wake()));
  onIsland('end', rest);
  onIsland('stop', () => talk.stopEverything());
  onIsland('settings', openSettings);
  onIsland('tasks', () => parts.tasks?.toggle?.());
  onIsland('home', (page) => {
    if (parts.quick && ['quick','paper','dinner','finish'].includes(page)) return parts.quick.show(page);
    home.open(typeof page === 'string' ? page : '');
  });
  onIsland('dropjob', (id) => talk.dropJob?.(id));
  onIsland('answer', ({ id, yes }) => {
    if (!parts.accessibility?.answer?.(Number(id), yes === true)) agent.answer(yes === true, '', Number(id));
  });
  onIsland('speaking', (kind) => {
    speaker.heardPlaying(!!kind);
    send(capture, 'duck', kind);
  });
  onIsland('mic', switchMic);
  onIsland('keys', () => setTyping(!typing));
  onIsland('submit', (text) => {
    // Give the keyboard back to the user's app before Bob starts using it.
    const anchor = previousFocus;
    if (anchor) input.focusWindow(anchor);
    setTyping(false);
    // Action chips, the palette and previous answers have no authority to take
    // a game picture or bring Bob onto the desktop. Only the composer sets this.
    const typed = text?.direct === 'typed' && typeof text.text === 'string';
    const words = typeof text?.text === 'string' ? text.text : typeof text === 'string' ? text : '', wish = text?.ahead === true && parts.review ? parts.review.ahead(words) : words;
    if (words.trim()) talk.submit(wish.slice(0, 4000), typed ? { direct: 'typed', ...(anchor && parts.lens?.recognizes(words) && { anchor }) } : {});
  });

  ipcMain.on('capture:ready', from(() => capture, updateMic)); // a reloaded capture page also needs the current turn number
  talk.on('discard-mic', updateMic);
  onCapture('audio', (pcm) => talk.audio(pcm));
  onCapture('voice', (on) => talk.voiced(on));
  onCapture('start', (generation) => voice && talk.speechStart(generation));
  onCapture('how', (how) => talk.sounded(how));
  onCapture('stirs', () => talk.stirs());
  onCapture('end', (valid) => talk.speechEnd(valid));
  onCapture('flushed', (id) => talk.emit('compose-flushed', id));
  talk.on('compose-start', ({ mic }) => {
    if (!mic) return;
    writingMic = { voice, muted: talk.muted };
    if (!voice || talk.muted) {
      voice = true;
      talk.muted = false;
      talk.setVoice(true);
      updateMic();
      sendMode();
    }
  });
  talk.on('compose-end', () => {
    if (!writingMic) return;
    const before = writingMic;
    writingMic = null;
    drainingSpeech = false;
    voice = before.voice;
    // A mute pressed by the user during dictation always wins.
    if (before.muted) talk.muted = true;
    if (!voice && talk.active) talk.setVoice(false);
    updateMic();
    sendMode();
  });
  onCapture('level', (l) => {
    send(island, 'level', l);
    send(home?.window(), 'level', l);
  });
  onCapture('error', (message) => {
    if (talk.compose?.on) talk.discardTurn();
    if (talk.active && !parts.trouble) send(island, 'caption', { kind: 'error', text: message });
  }); // see parts/trouble.js
  ipcMain.on('overlay:ready', from(() => overlay, () => {
    send(overlay, 'settings', { ...settings.view(), visible: !isWin });
    overlay.showInactive();
  }));
}

// --------------------------------------------------------------- settings ---
let wakes = ''; // the others are kept by parts/easier.js
function registerShortcut(accel) {
  if (wakes) globalShortcut.unregister(wakes);
  wakes = '';
  try {
    return globalShortcut.register(accel, toggle) && ((wakes = accel), true);
  } catch {
    return false;
  }
}

function broadcastSettings() {
  applyLook();
  easy.forEach((page, win) => putEase(win, page));
  if (island && !island.isDestroyed()) placeIsland();
  const view = settings.view();
  for (const w of [island, overlay, home?.window()]) send(w, 'settings', { ...view, visible: !isWin });
  [island, overlay].forEach(protect);
  settingsHeard.forEach((fn) => fn({ ...view }));
}

/** What a new value brings with it, whoever has set it: the settings page, a word, or a job. */
function settled(patch) {
  input.speed = settings.get('mouse');
  if ('budget' in patch) agent.newBudget();
  if ('launchAtLogin' in patch && app.isPackaged) app.setLoginItemSettings({ openAtLogin: settings.get('launchAtLogin') });
  if ('micId' in patch) updateMic();
  if ('voice' in patch) {
    speaker.rest();
    if (talk.active) speaker.warm();
  }
  broadcastSettings();
}

function wireSettings() {
  let keyRequest = 0;
  const retireAccount = () => {
    socket.close();
    talk.accountChanged();
    speaker.rest();
    for (const win of [island, home?.window()]) send(win, 'account-changed');
  };
  const handle = (name, fn) =>
    ipcMain.handle(`settings:${name}`, (e, data) => {
      if (e.sender !== home?.window()?.webContents) throw new Error('not allowed');
      return fn(data);
    });
  handle('get', () => ({ ...settings.view(), usual: DEFAULTS, version: app.getVersion(), guessedTown: townFromZone().town, browsers: agent.browsers.installed() }));
  handle('set', (patch) => {
    const previous = settings.get('shortcut');
    const changingShortcut = patch.shortcut && patch.shortcut !== previous;
    if (changingShortcut && !registerShortcut(patch.shortcut)) {
      registerShortcut(previous);
      return { error: 'Another app already uses that shortcut.' };
    }
    try {
      settings.set(patch, { strict: true });
    } catch {
      if (changingShortcut) registerShortcut(previous);
      return { error: 'I couldn’t save that change. Check the available disk space and try again.' };
    }
    settled(patch);
    return { ok: true };
  });
  handle('key', async (key) => {
    const ticket = ++keyRequest, win = home.window();
    const had = settings.key(), value = String(key || '').trim() || had; // nothing typed: is the saved one all right now?
    if (!/^sk-[\w-]{20,}$/.test(value)) return { ok: false, message: 'That doesn’t look like an OpenAI key. It starts with “sk-”.' };
    const result = await checkKey(value);
    if (ticket !== keyRequest || settings.key() !== had || win !== home.window() || win.isDestroyed()) {
      return { ok: false, message: 'This check was superseded. Review the current key before trying again.' };
    }
    // Right, but nothing to pay with: it is kept if there is no other, as OpenAI shows a key only once.
    if (!result.ok && (result.code !== 'quota' || had)) return had && value !== had ? { ...result, message: `${result.message} Until then I use the old one.` } : result;
    try {
      if (value !== had) settings.setKey(value);
    } catch (e) {
      return { ok: false, message: e.message };
    }
    if (value !== had) {
      // The first successful setup can resume an ordinary, unsent draft
      // in the same window. Replacing a key ends the previous request.
      if (had) retireAccount();
      else socket.close();
      talk.keyChanged(voice);
    }
    broadcastSettings();
    return result.ok ? result : { ...result, saved: true };
  });
  handle('clearKey', () => {
    keyRequest++;
    settings.clearKey();
    retireAccount();
    rest();
    broadcastSettings();
  });
  handle('wake', () => {
    settings.set({ onboarded: true }, { strict: true });
    home.window()?.close();
    return wake();
  });
  handle('weatherPage', () => shell.openExternal('https://open-meteo.com/'));
  handle('creditPage', () => shell.openExternal(CREDIT));
  handle('keysPage', () => shell.openExternal('https://platform.openai.com/api-keys'));
}

// ------------------------------------------------------------------- boot ---
// A stray error must not freeze Bob behind a system dialog. Log it, let go of
// the mouse and keyboard, and tell the user in his own bar.
// What went wrong may quote what was being read, so keys are left out of the log.
function note(what) {
  const line = `${new Date().toISOString()} ${require('./aides/private').bare(what)}\n`, file = path.join(app.getPath('userData'), 'bob.log');
  console.error(line);
  try {
    if (fs.statSync(file, { throwIfNoEntry: false })?.size > LOG_BYTES) fs.renameSync(file, `${file}.old`);
    fs.appendFileSync(file, line);
  } catch {} // a full disk is no reason to say nothing at all
}
let toldAt = 0;
/** @param loose a promise that nobody waited for: one thing that did not work. The job in hand has its own, and goes on */
function onCrash(e, loose = false) {
  note(e?.stack || e);
  try {
    if (quitting || (loose && agent?.running)) return;
    if (agent?.running) talk.stopEverything();
    if (Date.now() - toldAt < 60e3 && talk?.state === 'ready') return; // the same again, and nobody waits for anything
    toldAt = Date.now();
    send(island, 'caption', { kind: 'error', text: 'Something went wrong on my side. Please try that again.' });
    if (['thinking', 'acting'].includes(talk?.state)) talk.setState('ready'); // or he would seem to be at it for ever
  } catch {}
}
const LOG_BYTES = 1e6;
process.on('uncaughtException', (e) => onCrash(e));
process.on('unhandledRejection', (e) => onCrash(e, true));

// Files that were chosen in File Explorer only wake him for what they want of him, see parts/right-click.js.
const quietly = (args) => args.includes('--from-windows') && !!settings?.key();
app.on('second-instance', (_e, args) => (quietly(args) ? parts?.['right-click']?.look() : settings?.key() ? wake() : openSettings()));
app.on('window-all-closed', () => {});
let saidBye = false, letGoOf = false;
/** Lets go of the microphone, screen and sockets. One thing that does not want to must not keep the others, or him. */
function sayBye() {
  if (saidBye) return;
  saidBye = quitting = true;
  for (const fn of [...quitHeard, () => talk?.end(), () => uia?.close?.()]) {
    try {
      fn();
    } catch (e) {
      note(`While closing: ${e?.stack || e}`);
    }
  }
}
function freeKeys() {
  if (letGoOf) return;
  letGoOf = true;
  globalShortcut.unregisterAll();
  input?.releaseAll();
}
/** The last step. A thread that hangs within Windows would hold up an ordinary end for as long as it hangs, or take it down with an error. */
function end(hung, code = 0) {
  try {
    freeKeys();
    tray?.destroy(); // or his icon would stay by the clock
  } catch {}
  if (hung) note(`${hung} of my threads did not come back from Windows, so I closed without them`);
  if (hung && isWin) process.kill(process.pid, 'SIGKILL');
  app.exit(code);
}
const part = parting({ end, over: () => loggedOff });
app.on('before-quit', (event) => {
  sayBye();
  part(event);
});
app.on('will-quit', freeKeys);

/** Half started he would be a program without a face that keeps the next one from starting. */
function failed(e) {
  note(`Bob did not start: ${e?.stack || e}`);
  quitting = true; // no page of his is loaded again
  try {
    app.releaseSingleInstanceLock();
    if (!process.env.BOB_TEST) dialog.showErrorBox('Bob could not start', `Something went wrong while I was starting. Please start me again. If it stays like this, restart the PC, or install me again: your settings are kept.\n\n${e?.message || e}`);
  } catch {}
  sayBye();
  return farewell().then((hung) => end(hung, 1));
}

app.whenReady().then(async () => {
  app.setAppUserModelId('com.skyplunge.bob');
  serveFiles();
  require('./camera/access').mediaAccess(electronSession.defaultSession, {
    capture: () => capture, home: () => home?.window(), camera: () => parts.camera,
  });

  settings = new Settings();
  applyLook();
  input = new Input();
  reach = new Reach(input);
  reach.add({ name: 'the bar', win: () => island, shown: () => talk.active, take: (on, how = {}) => setTyping(on, { refocus: how.back !== false }), before: (id) => (id ? (previousFocus = id) : previousFocus) });
  eyes = new Screen();
  apps = new Apps();
  uia = new Uia();
  socket = new ResponsesSocket(() => settings.key());
  eyes.busy = () => typing || agent.running || talk.speaking || talk.busy > 0 || !!agent.approval;
  input.sameScreen = (a, b) => screen.getDisplayNearestPoint(toDip(a)).id === screen.getDisplayNearestPoint(toDip(b)).id;
  const composer = { focused: () => typing && island.isFocused(), close: () => setTyping(false) };
  const browsers = new Browsers();
  browsers.load();
  const folder = (name) => {
    try {
      return app.getPath(name);
    } catch {
      return null;
    }
  };
  const files = new Files(() => [...['desktop', 'documents', 'downloads', 'pictures'].map(folder), process.env.OneDrive, process.env.OneDriveCommercial].filter(Boolean));
  const openPath = async (p) => {
    const problem = await shell.openPath(p);
    if (problem) throw new Error(problem);
  };
  files.open = openPath;
  const openFolder = (name) => openPath(folder(name));
  const clip = new Clip({ clipboard, ClipboardItem });
  // Every page goes to their browser. Windows opens what is no page, and all of it when that browser can't be started.
  const openLink = async (u) => (/^https?:/i.test(u) && (await browsers.launch(null, u).catch(() => null))) || shell.openExternal(u);
  agent = new Agent({ clip, files, downloads: () => folder('downloads'), openFolder, browsers, composer, socket, input, screen: eyes, apps, uia, settings, saveScreenshot, openUrl: openLink });
  agent.setMaxListeners(80); // every part listens for the end of a job
  // With the sound of the PC off nobody hears him, so nothing is said, or paid for. It is asked in the background
  // when they begin to speak and when he does something; an answer that is a minute old counts for nothing.
  const sound = { asked: 0, at: 0, off: false };
  const hark = async () => {
    if (Date.now() - sound.asked < 1000) return;
    sound.asked = Date.now();
    const v = await uia.sound();
    Object.assign(sound, { at: Date.now(), off: !!v && (v.muted || v.level === 0) });
  };
  const unheard = () => (hark(), sound.off && Date.now() - sound.at < 60e3);
  agent.on('state', hark);
  speaker = new Voice({
    getKey: () => settings.key(),
    mode: () => {
      if (!(voice || alone || !talk.active) || unheard()) return 'off';
      const choice = settings.get('voice');
      return talk.active && settings.sessionSaver && choice === 'natural' ? 'windows' : choice;
    },
    dir: path.join(app.getPath('userData'), 'voice'),
  });
  const near = () => (settings.get('town') ? { town: settings.get('town') } : townFromZone());
  const weather = new Weather({ fetch: (url, options) => net.fetch(url, options), home: near, fahrenheit: () => (settings.get('units') === 'auto' ? /^(US|LR|BS|BZ|KY|PW)$/.test(app.getLocaleCountryCode()) : settings.get('units') === 'f') });
  const chat = new Chat({ sources: new Sources({ fetch: (url, options) => net.fetch(url, options) }), socket, settings, thrift: agent.thrift, history: () => agent.history, place: () => ({ city: near().town, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
  talk = new Session({ chat, weather, agent, socket, screen: eyes, input, apps, uia, settings, saveScreenshot, voice: speaker });
  socket.retired = () => talk.fromPreviousAccount() || talk.localTask();
  // A handshake or reconnect can outlast the remaining session allowance.
  socket.checkBudget = () => agent.checkBudget();
  speaker.withinBudget = () => agent.spent < agent.limit && !talk.localTask();
  talk.languages = () => app.getPreferredSystemLanguages(); // what comes back in another alphabet than theirs, nobody said
  for (const now of ['hearing', 'state']) talk.on(now, hark);

  talk.setMaxListeners(80);
  powerMonitor.setMaxListeners(30);

  wire();
  wireSettings();
  capture = makeWindow('capture', { width: 320, height: 200, skipTaskbar: true, focusable: false });
  eyes.attach(capture);
  createIsland();
  createOverlay();
  home = makeHome({ ipcMain, makeWindow, send, screen, ROOT, isWin, look: () => (nativeTheme.shouldUseDarkColors ? 'dark' : 'light'), left: { get: () => settings.get('homeAt'), set: (homeAt) => settings.set({ homeAt }) } });
  nativeTheme.on('updated', () => {
    home.restyle();
    for (const w of [island, overlay]) send(w, 'settings', { ...settings.view(), visible: !isWin }); // they may be asleep
  });
  parts = loadParts({
    home,
    openLink, app, screen, clipboard, ClipboardItem, shell, settings, input, eyes, apps, uia, agent, talk, speaker, socket, files, clip,
    ROOT, isWin, FLOATING, large, stays, reach, makeWindow, send, toDip, wake, rest, mic: updateMic, note, placeBar: placeIsland,
    electron: require('electron'), system, broadcast: broadcastSettings, switchMic: () => switchMic(), textFactor: () => textFactor(settings.view(), system),
    keys: (again) => globalShortcut.isRegistered(settings.get('shortcut')) || (again && registerShortcut(settings.get('shortcut'))),
    type: () => talk.active && setTyping(true), // the bar, to write in it
    /** The same with something in it already, which they finish. He wakes up for it. @returns whether he could */
    write: async (text = '') => {
      if (!settings.key()) return openSettings(), false;
      if (talk.dozing) talk.emit('stir');
      if (!talk.active) await wake({ keyboard: true });
      setTyping(true);
      if (text) send(island, 'draft', text);
      return true;
    },
    windows: () => ({ island, overlay, capture, settingsWindow: home.window(), home: home.window() }),
    listen: (win, channel, fn) => {
      const handler = (e, data) => {
        const target = win();
        if (target && !target.isDestroyed() && e.sender === target.webContents) fn(data);
      };
      ipcMain.on(channel, handler);
      return () => ipcMain.removeListener(channel, handler);
    },
    finishSpeech: (id) => {
      if (!capture || capture.isDestroyed() || !capture.webContents || capture.webContents.isDestroyed()) return false;
      drainingSpeech = true;
      send(capture, 'mic', { finish: id, on: false, generation: talk.micGeneration, deviceId: settings.get('micId') });
      return true;
    },
    onSettings: (fn) => settingsHeard.push(fn),
    onQuit: (fn) => quitHeard.push(fn),
  });
  // Guard the real foreground as well as the window Bob is working in. Never
  // keep a desktop feed open for a game or read unrelated replies over a match.
  if (isWin && parts.sidekick) {
    input.protectedGame = (id) => !!id && parts.sidekick.isGame({ id, exe: input.raw.exeOfWindow(id), title: input.raw.titleOf(id) });
    eyes.blocked = () => typingInGame || parts.sidekick.isGame();
    eyes.covered = require('./game-display').gameDisplay(input.raw, (w) => parts.sidekick.isGame(w));
    speaker.muted = () => typingInMatch || (parts.sidekick.isGame() && parts.sidekick.competitive());
  }
  setTimeout(() => void warm(talk, { still: betweenKeys(input.raw, () => powerMonitor.getSystemIdleTime() >= 1), due: () => !!parts.templates?.inside?.ears?.due }), 1500); // when the windows are up, and before they wake him with the first sentence
  let nextFocusCheck = 0;
  // Less often while he rests and the pointer is far from his bar, as this is all that goes on then.
  const track = () => {
    trackPointer();
    if (eyes.blocked && Date.now() >= nextFocusCheck) {
      nextFocusCheck = Date.now() + 250;
      if ((eyes.live != null || eyes.opening) && eyes.restricted()) void eyes.release();
      if ((talk.live?.line || talk.live?.ringing) && eyes.blocked()) talk.live.hangUp();
      if ((speaker.talking() || speaker.current || speaker.queue.length) && speaker.muted()) speaker.stop();
    }
    setTimeout(track, talk.active || hovering || nearBar() ? 50 : 200);
  };
  track();
  powerMonitor.on('resume', () => {
    for (const line of [socket, talk.stt, speaker]) line.renew();
    eyes.live = null;
  });
  powerMonitor.on('unlock-screen', () => (eyes.live = null)); // behind the lock the live picture stands still, and may stay so
  for (const change of ['display-metrics-changed', 'display-removed', 'display-added']) {
    screen.on(change, () => {
      eyes.live = null; // a monitor that comes back may have the same number, and its old picture is dead
      placeAll();
    });
  }

  const icon = nativeImage.createFromPath(path.join(ROOT, 'assets', 'icon.png')).resize({ width: 32, height: 32 });
  tray = new Tray(icon);
  tellTray();
  const does = {
    toggle, settings: openSettings, mic: () => switchMic(), stop: () => talk.stopEverything(), quit: () => app.quit(),
    type: () => (talk.active ? setTyping(true) : wake({ keyboard: true })),
    tasks: parts.tasks?.toggle && (() => parts.tasks.toggle()),
    home: () => (settings.key() ? home.open('start') : openSettings()),
    pages: () => settings.get('onboarded') && settings.key() ? home.pages() : [],
    openPage: (page) => {
      if (parts.quick?.show && (page === 'quick' || page === 'dinner')) return parts.quick.show(page);
      home.open(page);
    },
  };
  const menuNow = () => {
    const { keys, refused } = parts.easier?.view?.() || {};
    const bound = (name) => keys?.[name] && !refused?.[name] && globalShortcut.isRegistered(keys[name]) ? keys[name] : '';
    const now = trayNow();
    // Once the answer box is open, the wake shortcut ends the session.
    if ((now.question && typing) || (isWin && wakes !== now.shortcut)) now.shortcut = '';
    return { ...now, tasksOpen: parts.tasks?.isOpen?.(), stopKey: bound('stop'), muteKey: bound('mute') };
  };
  const menu = () => Menu.buildFromTemplate(trayMenu(menuNow(), does));
  if (isWin) tray.on('right-click', () => tray.popUpContextMenu(menu())); // made when it is opened, so it is never behind
  else tray.setContextMenu(menu());
  tray.on('click', toggle);
  ipcMain.on('island:menu', (e, { writing, x, y } = {}) => {
    if (island.isDestroyed() || e.sender !== island.webContents) return;
    const at = Number.isFinite(x) && Number.isFinite(y) ? { x: Math.round(x), y: Math.round(y) } : {};
    Menu.buildFromTemplate(barMenu(menuNow(), { ...does, place: parts.bar?.put }, { at: settings.get('barAt'), writing: !!writing })).popup({ window: island, ...at });
  });

  registerShortcut(settings.get('shortcut'));
  apps.load();
  // What makes the next start quick is written down early, as Windows may end him without a goodbye. That stops everything
  // for up to a second, in which no key of theirs would be noticed, so it waits until nobody is at the PC and he has nothing to do.
  const calm = setInterval(() => {
    if (powerMonitor.getSystemIdleTime() < 60 || agent.running || talk.speaking || speaker.talking?.()) return;
    clearInterval(calm);
    modules.flushCompileCache?.();
  }, 20e3);
  calm.unref?.();
  if (!settings.key() || !settings.get('onboarded')) openSettings();
  if (process.env.BOB_TEST && !app.isPackaged) {
    // The welcome comes up by itself. On a slow PC that is after a script has begun, and it would lie on top of what the script works in.
    const from = Date.now();
    while (home.window() && !home.window().isVisible() && Date.now() - from < 15000) await new Promise((r) => setTimeout(r, 25));
    console.log(`note  the welcome took ${Date.now() - from} ms`);
  }
  if (process.env.BOB_TEST && !app.isPackaged) {
    // The scripts end him with app.exit(). That lets go of nothing by itself, so it goes the way that quitting goes.
    const exit = app.exit?.bind?.(app);
    app.exit = (code = 0) => (sayBye(), void farewell().then(() => exit(code)));
  }
  if (process.env.BOB_TEST && !app.isPackaged) require(path.resolve(process.env.BOB_TEST))({ parts, home, clip, files, app, settings, input, eyes, apps, uia, socket, agent, talk, speaker, weather, chat, browsers, wake, rest, setTyping, openSettings, windows: () => ({ island, overlay, capture, settingsWindow: home.window(), home: home.window() }) });
}).catch(failed);
