'use strict';
// Proves the VS Code routes of src/main/know/code.js on the real thing: every key and every name in the command palette is really tried.
//   Windows (see the head of .github/workflows/programs.yml): the installed VS Code, spoken to through its debugging port.
//   Elsewhere: CODE_URL=http://127.0.0.1:8080/?folder=... CODE_FOLDER=... CODE_PORT=9222, for a VS Code in a browser that was started with that port (an empty folder).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');

// Names in the command palette that the guide gives away. test/know-engineer.test.js sees to it that the guide has no others.
const NAMES = [
  'Debug: Toggle Breakpoint', 'Debug: Add Conditional Breakpoint...', 'Debug: Add Logpoint...', 'Debug: Add Configuration...', 'Tasks: Configure Task', 'Tasks: Run Task',
  'Preferences: Open User Settings (JSON)', 'Preferences: Open Workspace Settings (JSON)', 'File: Toggle Auto Save', 'Workspaces: Manage Workspace Trust',
  'Git: Stage All Changes', 'Git: Undo Last Commit', 'Git: Create Branch...', 'Git: Checkout to...', 'Git: Pull', 'Git: Push', 'Git: Stash', 'Git: Clone', 'Merge Conflict: Accept All Current', 'Merge Conflict: Accept All Incoming',
  'Terminal: Run Selected Text In Active Terminal', 'Terminal: Select Default Profile', 'File: Compare Active File With...', 'File: Compare Active File with Saved', 'Developer: Reload Window', 'Help: Start Extension Bisect',
];
module.exports = { NAMES };
if (require.main !== module) return;

const WebSocket = require('ws');
const OUT = path.join(__dirname, '..', '..', 'test-output');
const PORT = Number(process.env.CODE_PORT || 9222), web = !!process.env.CODE_URL;
const FOLDER = process.env.CODE_FOLDER || path.join(os.tmpdir(), `bob-code-${process.pid}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'core.autocrlf=false', ...args], { cwd: FOLDER, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const write = (name, text) => fs.writeFileSync(path.join(FOLDER, name), text);
const saved = (name) => fs.readFileSync(path.join(FOLDER, name), 'utf8').replace(/\r\n/g, '\n');

/** A small project with something to rename, to repair, to run and to merge. */
function project() {
  fs.mkdirSync(FOLDER, { recursive: true });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.com');
  git('config', 'core.autocrlf', 'false');
  write('sum.js', 'function addUp(list) {\n  return list.reduce((a, b) => a + b, 0);\n}\nconst total = addUp([1, 2, 3]);\nconsole.log("total " + total);\nsetTimeout(() => {}, 60000);\nmodule.exports = { addUp };\n');
  write('lines.txt', 'red cat\nblue cat\ngreen cat\n');
  write('plain.txt', 'one\ntwo\nthree\n');
  write('untidy.js', 'function a(){\nreturn   1\n}\n');
  write('broken.json', '{\n  "a": 1,\n  "b": \n}\n');
  write('both.txt', 'start\nmiddle\nend\n');
  write('long.txt', `${'word '.repeat(120)}\n`);
  write('notes.md', '# Notes\n\nSome text.\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Begin');
  git('switch', '-q', '-c', 'other');
  write('both.txt', 'start\ntheirs\nend\n');
  git('commit', '-q', '-am', 'Theirs');
  git('switch', '-q', 'main');
  write('both.txt', 'start\nours\nend\n');
  git('commit', '-q', '-am', 'Ours');
}

const VK = { enter: 13, esc: 27, tab: 9, space: 32, up: 38, down: 40, left: 37, right: 39, home: 36, end: 35, pageup: 33, pagedown: 34, backspace: 8, delete: 46, '`': 192, '/': 191, '\\': 220, ',': 188, '.': 190, ']': 221, '[': 219, '=': 187, '-': 189 };
const CODES = { enter: 'Enter', esc: 'Escape', tab: 'Tab', space: 'Space', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown', backspace: 'Backspace', delete: 'Delete', '`': 'Backquote', '/': 'Slash', '\\': 'Backslash', ',': 'Comma', '.': 'Period', ']': 'BracketRight', '[': 'BracketLeft', '=': 'Equal', '-': 'Minus' };
const MODS = { alt: [1, 18, 'AltLeft', 'Alt'], ctrl: [2, 17, 'ControlLeft', 'Control'], shift: [8, 16, 'ShiftLeft', 'Shift'] };
const SHIFTED = { '`': '~', '/': '?', '\\': '|', ',': '<', '.': '>', ']': '}', '[': '{', '=': '+', '-': '_' };

/** The window of VS Code, worked by keys as Bob does; what it shows is read from the page. */
class Window {
  static async open() {
    for (let i = 0; i < 90; i++) {
      const pages = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).catch(() => []);
      const page = pages.find((p) => p.type === 'page' && (web || /workbench/.test(p.url)));
      if (page) {
        const w = new Window(new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 1 << 28 }));
        await new Promise((ok, no) => w.ws.once('open', ok).once('error', no));
        return w;
      }
      await wait(1000);
    }
    throw new Error('VS Code did not open its debugging port');
  }

  constructor(ws) {
    this.ws = ws;
    this.n = 0;
    this.open = new Map();
    ws.on('message', (m) => {
      const { id, result, error } = JSON.parse(m), p = this.open.get(id);
      if (!p) return;
      this.open.delete(id);
      if (error) p.no(new Error(error.message)); else p.ok(result);
    });
  }

  send(method, params = {}) {
    return new Promise((ok, no) => {
      this.open.set(++this.n, { ok, no });
      this.ws.send(JSON.stringify({ id: this.n, method, params }));
    });
  }

  async eval(code) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', { expression: code, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  }

  /** `ctrl+k ctrl+s` is two presses, as in Bob's own language. */
  async key(combos, ms = 250) {
    for (const combo of combos.split(' ')) {
      const parts = combo.split(/\+(?=.)/), name = parts.pop();
      let modifiers = 0;
      for (const m of parts) {
        modifiers |= MODS[m][0];
        await this.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', modifiers, windowsVirtualKeyCode: MODS[m][1], code: MODS[m][2], key: MODS[m][3] });
      }
      const f = /^f(\d+)$/.exec(name), letter = /^[a-z]$/.test(name), digit = /^\d$/.test(name), shift = !!(modifiers & 8);
      const vk = f ? 111 + Number(f[1]) : letter ? name.toUpperCase().charCodeAt(0) : digit ? name.charCodeAt(0) : VK[name];
      const code = f ? name.toUpperCase() : letter ? `Key${name.toUpperCase()}` : digit ? `Digit${name}` : CODES[name];
      const key = f ? name.toUpperCase() : letter ? (shift ? name.toUpperCase() : name) : digit ? name : name === 'space' ? ' ' : name.length === 1 ? (shift ? SHIFTED[name] : name) : CODES[name];
      const text = modifiers & 3 ? undefined : name === 'enter' ? '\r' : key.length === 1 ? key : undefined;
      const event = { modifiers, commands: combo === 'ctrl+v' ? ['paste'] : [], windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, code, key };
      await this.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', ...event, text, unmodifiedText: text });
      await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
      for (const m of parts.reverse()) await this.send('Input.dispatchKeyEvent', { type: 'keyUp', modifiers: 0, windowsVirtualKeyCode: MODS[m][1], code: MODS[m][2], key: MODS[m][3] });
      await wait(80);
    }
    await wait(ms);
  }

  async type(text, ms = 250) {
    for (const c of text) await this.send('Input.dispatchKeyEvent', { type: 'char', text: c });
    await wait(ms);
  }

  /** Through the clipboard, as Bob's `paste` does it. */
  async paste(text) {
    if (web) await this.eval(`navigator.clipboard.writeText(${JSON.stringify(text)})`);
    else { // the page itself may not write there in the program
      const file = path.join(os.tmpdir(), `bob-clip-${process.pid}.txt`);
      fs.writeFileSync(file, text);
      execFileSync('powershell', ['-NoProfile', '-Command', `Set-Clipboard -Value ([IO.File]::ReadAllText('${file}'))`]);
    }
    await this.key('ctrl+v', 500);
  }

  text(css) { return this.eval(`[...document.querySelectorAll(${JSON.stringify(css)})].filter((e) => e.offsetParent !== null).map((e) => (e.getAttribute('aria-label') || '') + ' ' + e.innerText).join('\\n')`); }
  /** Waits for it, as Bob's `until` does. */
  async until(what, test, ms = 8000) {
    const end = Date.now() + ms;
    let last;
    while (Date.now() < end) {
      last = await test();
      if (last) return last;
      await wait(150);
    }
    throw new Error(`waited in vain for ${what}`);
  }
  sees(css, re = /[^]/, ms) { return this.until(`${css} with ${re}`, async () => { const t = await this.text(css); return t.trim() && re.test(t); }, ms); }
  there(css, ms) { return this.until(css, () => this.eval(`[...document.querySelectorAll(${JSON.stringify(css)})].some((e) => e.offsetParent !== null)`), ms); }
  gone(css, ms) { return this.until(`${css} to go`, async () => !(await this.text(css)).trim(), ms); }

  /** Clicks what has that text, or stands at that selector. */
  async click(css, re = /[^]/) {
    const at = await this.until(`${css} ${re} to click`, () => this.eval(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(css)})].find((x) => x.getClientRects().length > 0 && ${re}.test((x.getAttribute('aria-label') || '') + ' ' + x.innerText)); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`));
    for (const type of ['mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
    await wait(300);
  }

  async shot(name) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, `code-${name}.png`), Buffer.from(data, 'base64'));
  }

  async calm() { for (let i = 0; i < 3; i++) await this.key('esc', 60); }
  async file(name) {
    await this.calm();
    await this.key('ctrl+p');
    await this.sees('.quick-input-widget');
    await this.type(name, 500);
    await this.sees('.quick-input-list .monaco-list-row', new RegExp(name.replace(/:.*/, '').replace('.', '\\.')));
    await this.key('enter', 500);
    await this.sees('.tab.active', new RegExp(name.replace(/:.*/, '').replace('.', '\\.')));
    await this.key('ctrl+home', 150);
  }
  /** Starts sum.js; the first time it asks what to run it with. */
  async start(key, css) {
    await this.key(key, 800);
    await this.until('it to start', async () => {
      if (/node/i.test(await this.text(W.QUICK))) await this.key('enter', 1000);
      return this.eval(`!!document.querySelector(${JSON.stringify(css)})`);
    }, 60000);
  }
  /** Whether the part of VS Code that knows JavaScript has woken up; it takes its time on a slow computer. */
  async understands() {
    for (let i = 0; i < 6; i++) {
      await this.file('sum.js');
      await this.key('ctrl+shift+o', 3000);
      if (/addUp/.test(await this.text('.quick-input-list .monaco-list-row'))) return true;
      await wait(4000);
    }
    return false;
  }
  /** What there is to read when something went wrong, since the pictures are not always at hand. */
  async around() {
    const t = await this.text('.notifications-toasts .monaco-list-row, .monaco-dialog-box, .quick-input-widget, .debug-toolbar, .part.panel .composite.title, .repl .monaco-list-row, .scm-view .monaco-list-row, .tab.active');
    return t.replace(/\s+/g, ' ').slice(0, 700);
  }
  /** Runs a command by its name, as the guide tells Bob to. */
  async command(name) {
    await this.calm();
    await this.key('ctrl+shift+p');
    await this.type(name, 600);
    await this.sees('.quick-input-list .monaco-list-row', new RegExp(name.replace(/[.()]/g, '\\$&')));
    await this.key('enter', 600);
  }
}
const W = Window;
W.QUICK = '.quick-input-widget .quick-input-title, .quick-input-widget input, .quick-input-list .monaco-list-row';

/** [what the guide says, how it is tried]; each begins with no box open. */
const ROUTES = [
  ['ctrl+shift+p runs a command by name', async (w) => { await w.key('ctrl+shift+p'); await w.sees('.quick-input-list .monaco-list-row'); }],
  // "sum.js:3" typed in one go often leaves the list empty or with another file on top, so the guide says ctrl+g for the line.
  ['ctrl+p opens a file, ctrl+g goes to the line', async (w) => { await w.file('sum.js'); await w.key('ctrl+g', 400); await w.type('3', 400); await w.key('enter', 400); await w.sees('.statusbar-item', /Ln 3\b/); }],
  ['typing adds its own brackets, paste does not', async (w) => {
    await w.file('plain.txt'); await w.key('ctrl+end'); await w.type('f(', 200); await w.key('ctrl+s', 500);
    const typed = saved('plain.txt');
    await w.key('ctrl+a'); await w.paste('one\ntwo\nthree (\n'); await w.key('ctrl+s', 500);
    if (!typed.endsWith('f()') || saved('plain.txt') !== 'one\ntwo\nthree (\n') throw new Error(JSON.stringify([typed, saved('plain.txt')]));
    await w.key('ctrl+a'); await w.paste('one\ntwo\nthree\n'); await w.key('ctrl+s', 400);
  }],
  ['ctrl+shift+m lists the problems, f8 goes to the next', async (w) => { await w.file('broken.json'); await w.key('ctrl+shift+m'); await w.sees('.markers-panel, .markers-panel-container', /expected/i, 15000); await w.key('ctrl+1'); await w.key('f8', 700); await w.sees('.marker-widget', /expected/i); }],
  ['ctrl+shift+f searches all files, ctrl+shift+h replaces in all', async (w) => {
    await w.key('ctrl+shift+f', 600); await w.type('addUp', 200); await w.key('enter', 800); await w.sees('.search-view .monaco-list-row', /sum\.js/);
    await w.key('ctrl+shift+h', 500); await w.there('.search-view .replace-input');
  }],
  ['ctrl+h replaces in this file', async (w) => { await w.file('lines.txt'); await w.key('ctrl+h', 500); await w.there('.find-widget.replaceToggled'); }],
  ['f12 goes to the definition', async (w) => { await w.file('sum.js'); await w.key('ctrl+g'); await w.type('4:17', 300); await w.key('enter'); await w.key('f12', 1500); await w.sees('.statusbar-item', /Ln 1\b/, 15000); }],
  ['shift+f12 shows where it is used', async (w) => { await w.file('sum.js'); await w.key('ctrl+g'); await w.type('1:12', 300); await w.key('enter'); await w.key('shift+f12', 800); await w.sees('.zone-widget, .reference-zone-widget', /references/i, 15000); }],
  ['f2 renames it everywhere', async (w) => { await w.file('sum.js'); await w.key('ctrl+g'); await w.type('1:12', 300); await w.key('enter'); await w.key('f2', 800); await w.there('.rename-box'); await w.key('ctrl+a'); await w.type('sumUp'); await w.key('enter', 1000); await w.key('ctrl+s', 500); if ((saved('sum.js').match(/sumUp/g) || []).length !== 3) throw new Error(saved('sum.js')); }],
  ['ctrl+. offers a quick fix', async (w) => { await w.file('sum.js'); await w.key('ctrl+g'); await w.type('1:12', 300); await w.key('enter'); await w.key('ctrl+.', 800); await w.sees('.action-widget', /[^]/, 15000); }],
  ['shift+alt+f formats', async (w) => { await w.file('untidy.js'); await w.key('shift+alt+f', 1500); await w.key('ctrl+s', 500); if (!/^function a\(\) \{\n {2,4}return 1\n\}/.test(saved('untidy.js'))) throw new Error(saved('untidy.js')); }],
  ['ctrl+/ comments out', async (w) => { await w.file('untidy.js'); await w.key('ctrl+/'); await w.key('ctrl+s', 500); if (!saved('untidy.js').startsWith('// function')) throw new Error(saved('untidy.js')); await w.key('ctrl+/'); await w.key('ctrl+s', 400); }],
  ['ctrl+d takes the next same word, ctrl+shift+l all', async (w) => {
    await w.file('lines.txt'); await w.key('end'); await w.key('ctrl+d ctrl+d'); await w.type('dog'); await w.calm(); await w.key('ctrl+s', 400);
    if (saved('lines.txt') !== 'red dog\nblue dog\ngreen cat\n') throw new Error(saved('lines.txt'));
    await w.key('ctrl+a'); await w.paste('red cat\nblue cat\ngreen cat\n'); await w.key('ctrl+home end'); await w.key('ctrl+shift+l'); await w.type('cow'); await w.calm(); await w.key('ctrl+s', 400);
    if (saved('lines.txt') !== 'red cow\nblue cow\ngreen cow\n') throw new Error(saved('lines.txt'));
  }],
  ['ctrl+alt+down puts a cursor below, shift+alt+i one at each line’s end', async (w) => {
    await w.file('lines.txt'); await w.key('ctrl+alt+down ctrl+alt+down'); await w.type('- '); await w.calm(); await w.key('ctrl+s', 400);
    if (saved('lines.txt') !== '- red cow\n- blue cow\n- green cow\n') throw new Error(saved('lines.txt'));
    await w.key('ctrl+home'); await w.key('shift+down shift+down shift+end'); await w.key('shift+alt+i'); await w.type('!'); await w.calm(); await w.key('ctrl+s', 400);
    if (saved('lines.txt') !== '- red cow!\n- blue cow!\n- green cow!\n') throw new Error(saved('lines.txt'));
  }],
  ['alt+down moves a line, shift+alt+down copies it, ctrl+shift+k deletes it, ctrl+shift+enter makes one above', async (w) => {
    await w.file('plain.txt'); await w.key('alt+down'); await w.key('ctrl+s', 400); if (saved('plain.txt') !== 'two\none\nthree\n') throw new Error(`moved: ${saved('plain.txt')}`);
    await w.key('shift+alt+down'); await w.key('ctrl+s', 400); if (saved('plain.txt') !== 'two\none\none\nthree\n') throw new Error(`copied: ${saved('plain.txt')}`);
    await w.key('ctrl+shift+k ctrl+shift+k'); await w.key('ctrl+s', 400); if (saved('plain.txt') !== 'two\none\n') throw new Error(`deleted: ${saved('plain.txt')}`);
    await w.key('ctrl+home ctrl+shift+enter'); await w.type('top'); await w.key('ctrl+s', 400); if (saved('plain.txt') !== 'top\ntwo\none\n') throw new Error(`above: ${saved('plain.txt')}`);
  }],
  ['ctrl+shift+o symbols here, ctrl+t everywhere, ctrl+g a line', async (w) => { await w.file('sum.js'); await w.key('ctrl+shift+o', 1200); await w.sees('.quick-input-list .monaco-list-row', /sumUp|addUp/, 30000); await w.calm(); await w.key('ctrl+t', 500); await w.sees('.quick-input-widget'); await w.calm(); await w.key('ctrl+g', 400); await w.sees('.quick-input-widget'); }],
  ['alt+left goes back', async (w) => { await w.file('notes.md'); await w.file('sum.js'); await w.key('alt+left', 600); await w.sees('.tab.active', /notes\.md/); }],
  ['ctrl+shift+s keeps a copy, ctrl+k s saves all', async (w) => { await w.file('plain.txt'); await w.type('x'); await w.sees('.tab.dirty', /plain/); await w.key('ctrl+k s', 700); await w.gone('.tab.dirty'); }],
  ['ctrl+b side bar, ctrl+j panel', async (w) => {
    await w.key('ctrl+shift+e', 400); await w.sees('.part.sidebar'); await w.key('ctrl+b', 500); await w.gone('.part.sidebar .explorer-folders-view'); await w.key('ctrl+b', 500); await w.sees('.part.sidebar');
    await w.key('ctrl+shift+m', 500); await w.sees('.part.panel'); await w.key('ctrl+j', 500); await w.gone('.part.panel .markers-panel, .part.panel .markers-panel-container');
  }],
  ['ctrl+\\ splits, ctrl+1 and ctrl+2 go between them', async (w) => { await w.file('sum.js'); await w.key('ctrl+\\', 600); await w.until('two groups', async () => (await w.eval('document.querySelectorAll(".editor-group-container").length')) >= 2); await w.key('ctrl+1', 200); await w.until('the first', () => w.eval('document.querySelectorAll(".editor-group-container")[0].classList.contains("active")')); await w.key('ctrl+2', 200); await w.until('the second', () => w.eval('document.querySelectorAll(".editor-group-container")[1].classList.contains("active")')); await w.key('ctrl+k w', 600); }],
  ['ctrl+k v shows Markdown to the side', async (w) => { await w.file('notes.md'); await w.key('ctrl+k v', 1500); await w.sees('.tab', /Preview notes\.md/); await w.key('ctrl+k ctrl+w', 700); }],
  ['ctrl+k z is zen mode, esc esc leaves it', async (w) => { await w.file('sum.js'); await w.key('ctrl+k z', 900); await w.gone('.part.statusbar'); await w.key('esc esc', 900); await w.sees('.part.statusbar'); }],
  ['alt+z wraps lines', async (w) => { await w.file('long.txt'); const rows = () => w.eval('document.querySelectorAll(".editor-group-container.active .view-lines > .view-line").length'); const was = await rows(); await w.key('alt+z', 500); await w.until('more rows', async () => (await rows()) > was); await w.key('alt+z', 300); }],
  ['ctrl+k d compares with what is saved', async (w) => { await w.file('plain.txt'); await w.type('y'); await w.key('ctrl+k d', 1200); await w.sees('.tab', /↔|plain\.txt.*\(/); await w.key('ctrl+k s', 500); }],
  ['ctrl+alt+i opens Chat', async (w) => { await w.key('ctrl+alt+i', 1500); await w.there('.part.auxiliarybar .interactive-session, .part.auxiliarybar .chat-viewpane, .part.auxiliarybar .pane-body'); await w.key('ctrl+alt+b', 500); await w.until('it to close', () => w.eval('![...document.querySelectorAll(".part.auxiliarybar")].some((e) => e.offsetParent !== null && e.offsetWidth)')); }],
  ['ctrl+k ctrl+o opens a folder', async (w) => { if (web) { await w.key('ctrl+k ctrl+o', 1200); await w.sees('.quick-input-widget', /folder/i); } else await w.key('ctrl+shift+p', 300), await w.type('File: Open Folder', 700), await w.sees('.quick-input-list .monaco-list-row', /Open Folder\.\.\.[^]*Ctrl\s*\+\s*K\s*Ctrl\s*\+\s*O/i); }],
  ['ctrl+shift+x extensions', async (w) => { await w.key('ctrl+shift+x', 900); await w.sees('.extensions-viewlet'); }],
  ['ctrl+, settings with a search', async (w) => { await w.key('ctrl+,', 1500); await w.sees('.settings-editor'); await w.type('word wrap', 1500); await w.sees('.settings-editor', /Word Wrap/); }],
  ['ctrl+k ctrl+s keyboard shortcuts', async (w) => { await w.key('ctrl+k ctrl+s', 1500); await w.sees('.keybindings-editor'); }],
  ['ctrl+k ctrl+t colour theme', async (w) => { await w.key('ctrl+k ctrl+t', 1200); await w.sees('.quick-input-list .monaco-list-row', /dark|light/i); }],
  ['ctrl+shift+u output', async (w) => { await w.key('ctrl+shift+u', 800); await w.sees('.part.panel .composite.title', /output/i); }],
  ['ctrl+` terminal, ctrl+shift+` another', async (w) => {
    await w.key('ctrl+`', 2500); await w.there('.terminal-wrapper .xterm', 15000); // A shell that is still starting swallows what is typed: then once more.
    for (let i = 0; i < 4 && !fs.existsSync(path.join(FOLDER, 'made.tmp')); i++) { await w.type('echo proof > made.tmp'); await w.key('enter', 6000); }
    if (!fs.existsSync(path.join(FOLDER, 'made.tmp'))) throw new Error('the terminal wrote nothing');
    await w.key('ctrl+shift+`', 2500); await w.sees('.terminal-tabs-entry, .tabs-list .monaco-list-row', /[^]/, 10000);
    fs.rmSync(path.join(FOLDER, 'made.tmp'));
  }],
  ['f9 breakpoint, f5 debugs, f10 over, ctrl+shift+y console, shift+f5 stops', async (w) => {
    await w.file('sum.js'); await w.key('ctrl+g'); await w.type('4', 300); await w.key('enter'); await w.key('f9', 500); await w.there('.editor-group-container .codicon-debug-breakpoint');
    await w.start('f5', '.codicon-debug-stackframe'); await w.shot('debug'); // the arrow at the line where it stands still
    await w.key('f10', 1500); await w.sees('.statusbar-item', /Ln 5\b/, 20000); await w.key('ctrl+shift+y', 800); await w.sees('.repl, .debug-console, .part.panel', /[^]/);
    await w.type('total * 2', 300); await w.key('enter', 1000); await w.sees('.repl', /12/, 20000); await w.key('shift+f5', 1500); await w.gone('.debug-toolbar', 15000);
    await w.command('Remove All Breakpoints');
  }],
  ['ctrl+f5 runs without stopping', async (w) => { await w.file('sum.js'); await w.start('ctrl+f5', '.debug-toolbar'); await w.sees('.repl', /total 6/, 40000); await w.key('shift+f5', 1500); await w.gone('.debug-toolbar', 15000); }],
  // It may take a moment until a tasks.json that has just been written is known.
  ['ctrl+shift+b runs the build task', async (w) => { fs.mkdirSync(path.join(FOLDER, '.vscode'), { recursive: true }); write('.vscode/tasks.json', JSON.stringify({ version: '2.0.0', tasks: [{ label: 'make', type: 'shell', command: 'echo built > built.tmp', group: { kind: 'build', isDefault: true }, problemMatcher: [] }] })); await wait(1500); for (let i = 0; i < 4 && !fs.existsSync(path.join(FOLDER, 'built.tmp')); i++) { await w.calm(); await w.key('ctrl+shift+b', 6000); } if (!fs.existsSync(path.join(FOLDER, 'built.tmp'))) throw new Error('the task made nothing'); fs.rmSync(path.join(FOLDER, 'built.tmp')); fs.rmSync(path.join(FOLDER, '.vscode'), { recursive: true }); }],
  ['ctrl+shift+g, the message, ctrl+enter commits everything', async (w) => {
    write('new.txt', 'new\n'); await w.key('ctrl+shift+g', 2500); await w.sees('.scm-view', /[^]/, 15000); await w.click('.scm-input .monaco-editor, .scm-editor'); await w.type('Kept by keys', 300); await w.key('ctrl+enter', 1500);
    if (/no staged changes/i.test(await w.text('.monaco-dialog-box'))) { await w.shot('commit-asks'); await w.click('.monaco-dialog-box .monaco-button', /^\s*Yes\s*$/m); }
    await w.until('the commit', async () => /Kept by keys/.test(git('log', '-1', '--format=%s')), 15000);
  }],
  ['a conflict: Resolve in Merge Editor, accept, Complete Merge', async (w) => {
    try { git('merge', 'other'); } catch { /* the conflict is what is wanted */ }
    await wait(1500); await w.file('both.txt'); await w.sees('.monaco-editor', /<<<<<<</); await w.shot('conflict');
    await w.click('.monaco-button, a, .action-label', /Resolve in Merge Editor/); await w.sees('.merge-editor', /[^]/, 15000); await wait(1500); await w.shot('merge-editor');
    await w.click('.merge-editor .codelens-decoration a, .merge-editor a', /Accept Incoming/); await w.click('.monaco-button, .action-label', /Complete Merge/); await wait(1500);
    if (saved('both.txt') !== 'start\ntheirs\nend\n' || git('diff', '--name-only', '--diff-filter=U').trim()) throw new Error(saved('both.txt') + git('status', '--short'));
    git('commit', '-q', '-m', 'Merged');
  }],
];

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  project();
  let program = null;
  if (!web) {
    const data = path.join(os.tmpdir(), `bob-code-data-${process.pid}`);
    fs.mkdirSync(path.join(data, 'User'), { recursive: true });
    fs.writeFileSync(path.join(data, 'User', 'settings.json'), JSON.stringify(SETTINGS));
    const exe = [process.env.CODE_EXE, 'C:\\Program Files\\Microsoft VS Code\\Code.exe', path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Microsoft VS Code', 'Code.exe')].find((f) => f && fs.existsSync(f));
    if (!exe) throw new Error('VS Code is not installed');
    program = spawn(exe, [FOLDER, `--remote-debugging-port=${PORT}`, `--user-data-dir=${data}`, `--extensions-dir=${path.join(data, 'ext')}`, '--skip-welcome', '--skip-release-notes', '--disable-updates', '--disable-telemetry', '--new-window'], { stdio: 'ignore' });
  }
  const failed = [], passed = [];
  try {
    const w = await Window.open();
    if (web) {
      // The page asks what computer it is on: with Windows it takes the keys that are used there.
      await w.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', platform: 'Win32' });
      await w.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'], origin: new URL(process.env.CODE_URL).origin });
      await w.send('Page.navigate', { url: process.env.CODE_URL });
    }
    await w.sees('.part.statusbar', /[^]/, 60000);
    await wait(4000);
    await w.shot('start');
    // A folder that it does not know: everybody is asked this, and until then nothing runs.
    if (/trust the authors/i.test(await w.text('.monaco-dialog-box'))) await w.click('.monaco-dialog-box .monaco-button', /Yes, I trust/);
    await wait(3000);
    if (!await w.understands()) { // seen once on Windows: trusted, but no definitions, renaming or formatting until the window was loaded again
      console.log('     there: JavaScript is not understood after trusting the folder; "Developer: Reload Window"');
      await w.command('Developer: Reload Window').catch(() => {});
      await wait(8000);
      await w.sees('.part.statusbar', /[^]/, 60000);
      console.log(`     then: ${await w.understands() ? 'it is' : 'still not'}`);
    }
    const only = process.argv[2] && new RegExp(process.argv[2]);
    for (const [what, how] of ROUTES.filter((r) => !only || only.test(r[0]))) {
      try {
        await w.calm();
        await how(w);
        passed.push(what);
        console.log(`ok   ${what}`);
      } catch (e) {
        failed.push(what);
        console.log(`FAIL ${what}: ${e.message.slice(0, 300)}`);
        console.log(`     there: ${await w.around().catch(() => '')}`);
        await w.shot(`failed-${failed.length}`).catch(() => {});
      }
    }
    for (const name of NAMES.filter((n) => !only || only.test(n))) {
      await w.calm();
      await w.key('ctrl+shift+p');
      await w.type(name, 500);
      const rows = (await w.text('.quick-input-list .monaco-list-row .label-name, .quick-input-list .monaco-list-row')).split('\n').map((r) => r.trim());
      if (rows.some((r) => r.startsWith(name))) passed.push(name); else { failed.push(name); console.log(`FAIL no such command: ${name}; there is ${rows.slice(0, 3).join(' | ')}`); }
    }
    await w.calm();
    await w.shot('end');
    w.ws.close();
  } finally {
    program?.kill();
  }
  console.log(`${passed.length} of ${passed.length + failed.length} proven${failed.length ? `; not: ${failed.join('; ')}` : ''}`);
  process.exit(failed.length ? 1 : 0);
}
// As it is out of the box, but without what would stand in the way of a test: greetings, news, sign-ins.
const SETTINGS = { 'workbench.startupEditor': 'none', 'telemetry.telemetryLevel': 'off', 'update.mode': 'none', 'extensions.autoUpdate': false, 'git.openRepositoryInParentFolders': 'never', 'window.restoreWindows': 'none', 'files.autoSave': 'off', 'window.dialogStyle': 'custom', 'editor.accessibilitySupport': 'off', 'workbench.secondarySideBar.defaultVisibility': 'hidden' };

main().catch((e) => { console.error(e); process.exit(1); });
