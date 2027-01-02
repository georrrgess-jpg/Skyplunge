'use strict';
// The words that somebody has selected in any program: gets them, puts others in their place, and
// puts yet others there when that was not right. It looks before every key it presses, and where it
// cannot be sure that a text may be written over, it says so and leaves it alone.
const { appOf, pageTitle } = require('../guides');
const { isBrowser } = require('../apps');
const { isPrivate } = require('../hearing');
const privateView = require('../private-view');
const { toMarks, squash, unmarked } = require('./marks');

const COPY_MS = 600; // a program that has something to copy has done so by then
const LEAST_MS = 240, SEEN = 3; // no shorter, and only for a program that has copied so often: then two and a half times its slowest is enough
const SURE_MS = 1500; // the same where Windows has said that something is selected
const LANDED_MS = 700; // so long a program may take to show what was pasted
const WAKE_MS = 100; // between two looks at what has yet to come up
const STILL_MS = 700; // so long they have touched nothing before what they had selected is selected once more
const BACK_MS = 700; // and to fetch it, before the clipboard of the user comes back

const SHEETS = new Set(['excel', 'excelweb', 'gsheets', 'localc']);
const VAULT = /\b(?:1password|bitwarden|keepass(?:xc)?|lastpass|dashlane|nordpass|proton ?pass|roboform|enpass|keeper(?:password manager| security)?|password manager|passwords?\.google|credential manager)\b/i;
const VAULT_EXE = /^(?:1password|bitwarden|keepass(?:xc)?|lastpass|dashlane|nordpass|proton ?pass|roboform|enpass|keeper\w*|passwordsafe|pwsafe|credwiz|buttercup|padloc|sticky ?password)$/i;
// What lets somebody in, holds their money or asks for a password on behalf of Windows itself.
const KEYS_EXE = /^(?:credentialui(?:broker)?|credui\w*|logonui|lockapp|consent|userverification\w*|authy(?: desktop)?|winauth|2fas\w*|ente ?auth|(?:proton|microsoft|yubico) ?authenticator|yubikey manager|ykman-gui|ledger (?:live|wallet)|trezor ?suite|exodus|electrum|atomic ?wallet|metamask|bitcoin-qt|wasabi ?wallet|sparrow|monero-wallet-gui|guarda|coinomi)$/i;
const KEYS_TITLE = /^(?:windows security|windows-sicherheit|sicurezza di windows|seguridad de windows|s[ée]curit[ée] windows|authy|(?:microsoft|proton|yubico) authenticator|ledger live|trezor suite)$/i;
// The page on which a browser shows what it has saved.
const SAVED = /(?:^|[-–—|] ?)(?:(?:saved |manage )?passwords?(?: (?:and|&) (?:autofill|passkeys))?|logins? (?:&|and) passwords|(?:autofill|auto-?fill) and passwords|(?:gespeicherte )?passw[öo]rter(?: und automatisches ausf[üu]llen)?|zugangsdaten (?:&|und) passw[öo]rter|mots de passe|contrase[ñn]as|password salvate|wachtwoorden|senhas)(?= ?[-–—|]|$)/i;
const TERMINAL_EXE = /^(?:putty|kitty|tabby|hyper|terminus|securecrt|mobaxterm|conemu(?:64)?|cmder|warp|xterm|gnome-terminal.*|konsole|mstsc|vmconnect)$/i; // ctrl+c stops what runs there
const NOT_TEXT = new Set(['explorer', 'terminal', 'photoshop', 'figma', 'canva', 'paint', 'photos', 'snip', 'vlc', 'spotify', 'obs', 'calculator', 'windows']);
const CODE = new Set(['vscode', 'visualstudio', 'jetbrains']);
const CODE_EXE = /^(?:notepad\+\+|sublime_text|atom|zed|webstorm|eclipse|devenv)$/i; // ctrl+c takes the whole line when nothing is selected
/** They draw their text themselves, so Windows is told of an empty box. */
const PAINTED = new Set(['gdocs', 'gslides', 'gsheets', 'excelweb']);
const READERS = new Set(['pdf']);
/** Where what is in front can be written in, unless its title says otherwise. */
const WRITES = new Set(['word', 'gdocs', 'notepad']);
const LOCKED = /\[?\b(?:read[- ]only|protected view|view only|schreibgeschützt)\b\]?/i;
const EDIT = 50004;
const DOCUMENT = 50030;
const FOCUS = ['name', 'type', 'window', 'x', 'y', 'w', 'h'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const same = (a, b) => squash(a) === squash(b);
const plain = (t) => String(t || '').replace(/\r\n?|\v/g, '\n');

/** Whether a window is none of his business: a password manager or a private one. */
const offLimits = (w) => VAULT_EXE.test(w.exe || '') || KEYS_EXE.test(w.exe || '') || KEYS_TITLE.test((w.title || '').trim()) || (isBrowser(w) && (VAULT.test(pageTitle(w.title)) || SAVED.test(pageTitle(w.title)))) || isPrivate(w.title);

class Selected {
  /** @param deps { input, uia, clip, clipboard, agent, own: () => whether the pointer is on Bob's own card, times } */
  constructor(deps) {
    Object.assign(this, deps);
    this.times = { copy: COPY_MS, sure: SURE_MS, landed: LANDED_MS, back: BACK_MS, wake: WAKE_MS, still: STILL_MS, ...deps.times };
    this.took = {}; // for each program, how long its copies have taken
    this.pressed = 0; // when the user last pressed something in the program in front
    this.activity = 0; // changes even when two presses fall in the same millisecond
    // What is pressed on his own card or typed to him changes nothing there.
    this.input.on('user', (p) => {
      if (!p?.pressed || this.own?.() || !this.front()) return;
      this.pressed = Date.now();
      this.activity++;
    });
  }

  front() {
    return this.agent.front() || null;
  }

  /** What kind of window this is, or why nothing is taken from it. */
  look(w = this.front()) {
    if (!w) return { no: 'window' };
    const exe = (w.exe || '').toLowerCase(), app = appOf(w), title = pageTitle(w.title);
    if (VAULT_EXE.test(exe) || (isBrowser(w) && VAULT.test(title))) return { no: 'vault' };
    if (isPrivate(w.title)) return { no: 'private' };
    const terminal = app === 'terminal' || TERMINAL_EXE.test(exe);
    if (!terminal && NOT_TEXT.has(app)) return { no: 'kind' };
    return { win: { id: w.id, title: w.title, exe }, app, terminal, code: CODE.has(app) || CODE_EXE.test(exe), sheet: SHEETS.has(app), locked: LOCKED.test(w.title) || READERS.has(app) || /\.pdf$/i.test(title) };
  }

  async ask(id) {
    return (await Promise.resolve(this.uia.selection?.(id)).catch(() => null)) || null;
  }

  /** What Windows says about it. A browser that has only just been asked needs a moment. */
  async seen(at) {
    let r = await this.ask(at.win.id);
    for (let i = 0; i < 3 && isBrowser(at.win) && this.uia.selection && !r?.known && !r?.password; i++) {
      await sleep(this.times.wake);
      r = await this.ask(at.win.id);
    }
    return r;
  }

  /**
   * The text that is selected in front.
   * @param write whether something is to be put in its place, so its formatting matters
   * @param exact require a verified selection and never press a key to obtain it
   * @returns null when there is none; { no } when it is none of his business ('private', 'vault', 'password');
   *          or { text, marks, font, rich, win, app, editable, told, cell, terminal, raw }: `editable` is null when nobody knows,
   *          `told` when Windows can tell what is selected there, `marks` the text with its bold and lists, `rich` when the program takes such
   */
  async take({ write = false, exact = false, signal } = {}) {
    // What was typed to Bob had the keyboard until just now.
    for (let i = 0; i < 8 && !this.front() && !signal?.aborted; i++) await sleep(this.times.wake);
    const at = this.look();
    if (at.no) return ['private', 'vault'].includes(at.no) ? at : null;
    const version = privateView.version(), activity = this.activity;
    if (privateView.isProtected(at.win.id)) return { no: 'private' };
    if (at.sheet && !write) return null; // a cell is always selected, which says nothing
    const seen = await this.seen(at);
    if (signal?.aborted || this.changed(at.win)) return null;
    if (privateView.isProtected(at.win.id, version)) return { no: 'private' };
    if (seen ? seen.password : await this.uia.focusedIsPassword?.()) return { no: 'password' };
    if (seen && (isPrivate(seen.window) || VAULT.test(isBrowser(at.win) ? seen.window || '' : ''))) return { no: 'private' };
    if (/^terminal\b/i.test(seen?.name || '') && at.code) at.terminal = true; // the one inside an editor
    const knows = !!seen?.known && !PAINTED.has(at.app) && !at.sheet;
    // `seen` is the text in the words of Windows; what is copied may have bullets or breaks that it does not tell of.
    const s = { ...at, text: seen?.text || '', seen: seen?.text || '', told: knows && !!seen.text?.trim(), editable: this.writable(at, seen) };
    if (exact) {
      // Preview never presses Ctrl+C. Rich editors, browsers and readers may supply
      // words here but replacing them with a plain list could strip their formatting.
      if (!s.told || at.terminal || seen.password !== false || activity !== this.activity) return null;
      s.editable = at.app === 'notepad' && at.win.exe === 'notepad' && !!at.win.id && !s.locked && seen.readonly === false && [EDIT, DOCUMENT].includes(seen.type);
      s.proof = { version, activity, focus: FOCUS.map((key) => seen[key]) };
      return this.samePlace(s) ? s : null;
    }
    if (at.terminal) return s.text.trim() ? { ...s, editable: false } : null; // there ctrl+c means something else
    if (!s.text.trim() && knows && !at.code) return null;
    if (!seen && at.code) return null; // the cursor may be in its terminal
    if (s.text.trim() && !write) return s;
    const copied = await this.copy({ html: write, looks: at.app === 'notepad' ? 1 : 2, signal, patience: s.text.trim() ? this.times.sure : this.patience(at), of: at.app });
    if (copied.no) return copied;
    if (this.changed(at.win)) return null;
    const text = plain(copied.text);
    if (!text.trim()) return s.text.trim() ? { ...s, raw: s.text } : null;
    if (at.code && !s.text.trim() && /^[^\n]*\n$/.test(text)) return null; // the line it copies when nothing is selected
    if (at.sheet) return this.cell(s, copied);
    s.text = text;
    s.raw = copied.text;
    if (copied.html && !at.code) {
      const m = toMarks(copied.html);
      Object.assign(s, { rich: true, font: m.font, pictures: m.pictures });
      // Where the text has such marks of its own, nobody could tell them apart any more.
      if (m.marked && !/[*`]|\]\(|<\/?u>|~~/.test(text) && squash(unmarked(m.text)).replace(/^(?:-|\d+\.)/, '').length >= squash(text).length * 0.9) s.marks = m.text;
    }
    return s;
  }

  /** Only for an explicit clipboard request. Never read an in-flight paste or a private clipboard. */
  async copiedLines(signal) {
    for (let i = 0; i < 8 && !this.front() && !signal.aborted; i++) await sleep(this.times.wake);
    const { clip } = this, version = privateView.version(), front = this.front();
    if (!front) return null;
    const blocked = () => signal.aborted || this.changed(front) || offLimits(this.front()) ||
      privateView.isProtected(front.id, version) || !!(clip.saved || clip.giving);
    if (blocked() || await this.uia.focusedIsPassword?.() || await clip.isSecret() || blocked()) return { no: 'private' };
    const text = await this.clipboard.readText();
    if (blocked() || await clip.isSecret() || blocked()) return { no: 'private' };
    return text?.trim() ? { text, editable: false } : null;
  }

  /** A preview is tied to one exact selection. Never find the same words elsewhere or ignore spaces. */
  samePlace(s) {
    const at = this.look();
    return !at.no && at.app === s.app && String(at.win.id) === String(s.win.id) && at.win.exe === s.win.exe &&
      at.win.title === s.win.title && this.activity === s.proof.activity && !privateView.isProtected(s.win.id, s.proof.version);
  }

  async verified(s) {
    if (!s.editable || !this.samePlace(s)) return false;
    const now = await this.ask(s.win.id);
    return now?.known === true && now.password === false && now.readonly === false && now.text === s.seen &&
      FOCUS.every((key, i) => now[key] === s.proof.focus[i]) && this.samePlace(s);
  }

  /** The person chose Replace. Check again after borrowing the clipboard, immediately before the key. */
  async replaceLines(s, text, live) {
    const { clip, input, agent } = this;
    if (!live() || !(await this.verified(s))) return false;
    if (await clip.isSecret() || clip.saved || clip.giving) return 'clipboard';
    if (!live()) return false;
    await clip.borrow();
    if (clip.lost || !live() || !this.samePlace(s)) {
      const lost = clip.lost;
      clip.keep();
      clip.lost = false; // nothing was written, so the user's clipboard was never lost
      return lost ? 'clipboard' : false;
    }
    try {
      try {
        await clip.put({ text });
      } catch (error) {
        if (error.missing) return 'clipboard';
        throw error;
      }
      if (!live() || !(await this.verified(s))) return false;
      const ready = await this.clipboard.readText().catch(() => null);
      if (ready === null || plain(ready) !== plain(text)) return 'clipboard';
      if (!live() || !this.samePlace(s)) return false;
      try {
        await input.combo(['ctrl', 'v']);
      } catch {
        // The editor may already have received the key before the bridge failed.
        return 'unconfirmed';
      } finally {
        clip.pasted();
      }
      agent.typed = (agent.typed || '') + '(reviewed text)';
    } finally {
      await clip.giveBack();
    }
    // A paste was dispatched. If Windows can't confirm it, never try the same key again.
    const left = () => !live() || this.changed(s.win) || this.look().no || privateView.isProtected(s.win.id, s.proof.version);
    if (left()) return 'unconfirmed';
    const after = await this.ask(s.win.id);
    if (!after?.known || after.password !== false || after.text === s.seen || left()) return 'unconfirmed';
    const found = after.text === text || (await Promise.resolve(this.uia.before?.(text)).catch(() => null)) === true;
    return found && !left() ? true : 'unconfirmed';
  }

  /** One cell with words in it is a text; a table, a number or a formula is not. */
  cell(s, { text }) {
    const t = plain(text), ended = /\n$/.test(t);
    let core = t.replace(/\n$/, '');
    if (/^"[^]*"$/.test(core) && /\n|""/.test(core)) core = core.slice(1, -1).replace(/""/g, '"');
    else if (/[\t\n]/.test(core)) return null;
    if (!/\p{L}{2,}.*\s.*\p{L}{2,}/su.test(core) || /^[=+@]/.test(core)) return null;
    return { ...s, text: core, raw: core, cell: s.app !== 'excel' || ended, editable: !s.locked };
  }

  writable({ app, locked, terminal }, seen) {
    if (terminal || READERS.has(app)) return false;
    if (typeof seen?.readonly === 'boolean') return !seen.readonly;
    if (locked) return false;
    if (seen?.type === EDIT) return true;
    return WRITES.has(app) ? true : null;
  }

  /**
   * How long to wait for a copy that may never come, as nothing is selected. Google Docs and others do not say so, and there it was
   * more than half a second each time. What a program has needed until now tells better; a number for each is kept with the habits.
   */
  patience({ app }) {
    const most = this.times.copy, { goesOn } = this.agent.thrift || {}, mine = app && this.took[app];
    const slowest = mine?.length >= SEEN ? Math.max(...mine) : app && goesOn?.[`copy ${app}`] * 1000;
    return slowest > 0 ? Math.min(most, Math.max(LEAST_MS, slowest * 2.5)) : most;
  }

  learns(app, ms) {
    if (!app || !(ms >= 0)) return;
    const mine = (this.took[app] = [...(this.took[app] || []), ms].slice(-6)), { goesOn } = this.agent.thrift || {};
    if (goesOn && mine.length >= SEEN) goesOn[`copy ${app}`] = Math.max(...mine, 10) / 1000;
  }

  async copy({ html, looks = 2, signal, patience, of }) {
    const { clip, input } = this;
    try {
      this.agent.nearly?.(); // if nothing comes, the model is asked next, and what it needs is ready by then
      const text = await clip.take(() => input.combo(['ctrl', 'c']), { patience, signal });
      if (!text) return { text: '' };
      this.learns(of, clip.took);
      if (await clip.isSecret()) return { no: 'private' };
      let rich = '';
      // The formatting can be a moment behind the words.
      for (let i = 0; html && !rich && i < looks; i++) {
        if (i) await sleep(60);
        const [item] = await this.clipboard.read().catch(() => []);
        if (item?.types.includes('text/html')) {
          const blob = await item.getType('text/html').catch(() => '');
          rich = typeof blob === 'string' ? blob : await blob.text();
        }
      }
      return { text, html: rich };
    } finally {
      this.agent.ownUp?.();
      await clip.giveBack();
    }
  }

  /** Whether another window has come to the front. */
  changed(win) {
    return String(this.front()?.id) !== String(win.id);
  }

  /** Whether they have pressed a key or a button there since. */
  touchedSince(time) {
    return this.pressed >= time;
  }

  // ------------------------------------------------------------- putting it back ---
  /**
   * Puts something in the place of what is selected.
   * @param since when it was looked at
   * @returns true, or false when nothing was changed as it could not be sure
   */
  async replace(s, put, { since, signal } = {}) {
    if (!s.editable || this.changed(s.win) || signal?.aborted) return false;
    let now = s.told ? await this.ask(s.win.id) : null;
    if (s.told && now && !now.password && !same(now.text, s.seen)) now = await this.reselect(s, signal);
    if (s.told ? !now || now.password || !same(now.text, s.seen) : this.touchedSince(since)) return false;
    if (signal?.aborted || (!now && (await this.uia.focusedIsPassword?.()))) return false; // where Windows tells, it has just said so
    if (!(await this.paste(s, put, signal))) return false;
    if (!s.told || same(put.text, s.seen)) return true;
    // Still selected and still the old words: the program did not take it.
    for (const end = Date.now() + this.times.landed; ; await sleep(40)) {
      const after = await this.ask(s.win.id);
      if (!after || !same(after.text, s.seen)) return true;
      if (Date.now() > end) return false;
    }
  }

  /** They have clicked elsewhere in the same text meanwhile. It is still clear what was meant, unless it stands there twice or they are typing. */
  async reselect(s, signal) {
    if (!this.uia.again || Date.now() - this.pressed < this.times.still) return null;
    const done = await Promise.resolve(this.uia.again(s.seen)).catch(() => false);
    return done && !signal?.aborted && !this.changed(s.win) ? this.ask(s.win.id) : null;
  }

  async paste(s, { text, html }, signal) {
    const { clip, input, agent } = this;
    await clip.put({ text, html });
    agent.ownUp?.();
    try {
      if (signal?.aborted || this.changed(s.win)) return false;
      await input.combo(['ctrl', 'v']);
      clip.pasted();
      agent.typed = `${agent.typed || ''}${text}`;
      return true;
    } finally {
      clearTimeout(this.giving);
      this.giving = setTimeout(() => agent.running || clip.giveBack(), this.times.back);
    }
  }

  /**
   * Whether what he put there is still the last thing that was written there.
   * @param last { win, now, at, told, s: what was taken }
   */
  async still(last) {
    if (this.changed(last.win) || last.undone) return false;
    const there = last.told ? await Promise.resolve(this.uia.before?.(last.now)).catch(() => null) : null;
    return there === true || !this.touchedSince(last.at); // a program may count its bullets otherwise, or correct a word itself
  }

  /** ctrl+z, and a look whether the old words are back and selected. @returns true, or false once it is as it was before this */
  async undo(last, signal) {
    const { input, uia } = this;
    if (!(await this.still(last)) || signal?.aborted) return false;
    await input.combo(['ctrl', 'z']);
    let sees = last.told;
    for (const end = Date.now() + this.times.landed; sees && Date.now() < end; ) {
      await sleep(50);
      const now = await this.ask(last.win.id);
      if (!now?.known) sees = false;
      else if (same(now.text, last.s.seen)) return true;
    }
    // Back, but not selected: in some programs only the cursor stands behind it.
    if (sees && (await Promise.resolve(uia.before?.(last.s.seen, { select: true })).catch(() => null))) return true;
    if (!sees) {
      const { text = '', no } = await this.copy({ patience: this.times.sure, signal });
      if (!no && same(text.replace(/^"|"$/g, ''), last.old.replace(/^"|"$/g, ''))) return true;
    }
    if (!this.changed(last.win)) await input.combo(['ctrl', 'y']);
    return false;
  }
}

module.exports = { Selected, SHEETS, offLimits };
