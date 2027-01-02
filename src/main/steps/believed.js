'use strict';
// "It is saved", and the PC knows better, or at least knows that nobody can tell. Seen to here before "done", without the model:
//   hushed      “Saving…” has gone again, and no word came that it was saved
//   signed out  after the press the page asks to sign in, so nothing was taken
//   no Enter    a box in a program was filled in, the cursor is in it yet, and nothing has taken what stands there
//   cell        the sheet shows something else than what was typed into the cell
//   again       "Did it take it?" is answered from a fresh look, and never from what was said before
// He is sent back once with exactly that. If he says it again and it is still so, they hear of it with his words.
const { short, plain } = require('../outline');
const { appOf } = require('../guides');
const { isBrowser } = require('../apps');
const { ownsUp } = require('../aftermath');
const { claims, NOT_YET } = require('../long/truth');
const { holds } = require('../unsaved');

const EDIT = 50004, SPINNER = 50016;
const FRESH_MS = 90e3, CELLS_MS = 900;
const SHEETS = new Set(['excel', 'excelweb', 'gsheets', 'localc']), PAPERS = new Set(['word', 'powerpoint', 'lowriter', 'notepad', 'terminal', 'vscode', ...SHEETS]);
// A word that it has worked. “Saved 3 minutes ago” stood there before and does not count.
const SUCCESS = /\b(?:saved|sent|submitted|published|posted|updated|uploaded|changed|stored|success\w*|completed?|confirmed|added|created|booked|placed|deleted|removed|moved|exported|printed|synced|up to date|all set|done|thank you|thanks|gespeichert|gesendet|übernommen|aktualisiert|erfolgreich|enregistrée?s?|envoyée?s?|guardad[oa]s?|enviad[oa]s?|salvat[oi]|inviat[oi]|opgeslagen|verzonden|salv[oa]s?)\b|[✓✔]/iu;
const SIGN_IN = /\b(?:(?:sign|log)(?:ged)? ?(?:in|on)\b|(?:signed|logged) ?out|session (?:has |is )?(?:ended|expired|timed out|over)|anmelden|einloggen|sitzung (?:ist )?abgelaufen|se connecter|session expirée|iniciar sesión|accedi|inloggen|entrar)/iu, PASSWORD = /^(?:your |current )?(?:password|passcode|passwort|kennwort|mot de passe|contraseña|wachtwoord|senha)\b/iu;
const ABOUT_IT = /\b(?:sign|log)(?:ged|ing|ed)? ?(?:in|out|on)\b|\bsession\b|\bpassword\b/i;
const IS_SET = /\b(?:is|are|'s|now|set|changed|put|at|entered|updated|filled)\b/i, ONLY_TYPES = /\b(?:type|fill|write|enter|draft)\b(?! (?:it )?to\b)|\b(?:don't|do not|without) (?:press|hit|confirm|enter)\b/i;
const saysSo = (words) => claims(words) || IS_SET.test(words.replace(/[‘’]/g, "'"));
const LOOKS = new Set(['read', 'look', 'zoom', 'list', 'expect', 'until', 'browse']);
// “Did it take it?”, “did that go through?”, “is it saved now?”, “has it really changed?”
const TOOK = /^(?:(?:so|and|but|ok(?:ay)?|hey|bob|wait|hm+)[\s,]+)*(?:(?:did|has|have|is|are|was|were) (?:it|that|this|they|those|everything|the (?:\w+ ){1,3}?)(?: (?:really|actually|all|now|definitely))* ?(?:take|taken|took|work(?:ed)?|go(?:ne)? (?:through|in|out)|went through|save|saved|stick|stuck|accept(?:ed)?|sen[dt]|arrived?|register(?:ed)?|change|changed|update|updated|in|there|done)\b.{0,24}|(?:are you|you) sure(?: (?:it|that|about).{0,30})?|(?:can|could) you check(?: (?:if|whether|that) (?:it|that).{0,30})?)\?*$/i;

const lines = (list) => [...(list?.notes || []), ...(list?.headings || [])].map((n) => (n.name || '').trim()).filter(Boolean);
const within = (ms, promise) => {
  let timer;
  return Promise.race([Promise.resolve(promise).catch(() => null), new Promise((r) => (timer = setTimeout(r, ms, null)))]).finally(() => clearTimeout(timer));
};
const letters = (s) => [...s.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0), column = (n) => (n > 0 ? column(Math.floor((n - 1) / 26)) + String.fromCharCode(65 + ((n - 1) % 26)) : '');

class Believed {
  constructor() {
    Object.assign(this, { cells: [], at: null, looked: false, last: '', hushed: null, lost: null });
  }

  /** After a command that worked. */
  did(bob, cmd) {
    if (LOOKS.has(cmd.op) || (cmd.op === 'key' && cmd.combos.some((c) => /^(?:f5|ctrl\+r)$/.test(c.join('+'))))) this.looked = true;
    else if (['press', 'click', 'set', 'type', 'key'].includes(cmd.op)) this.looked = false; // what he had seen was before that
    if (!['say', 'note', 'wait', 'plan', 'step', 'expect', 'until', 'read', 'look', 'list', 'zoom'].includes(cmd.op)) this.last = cmd.op;
    if (cmd.op === 'cell') {
      const m = /^\$?([a-z]{1,3})\$?(\d{1,7})$/i.exec(String(cmd.range || '').trim());
      this.at = m && { c: letters(m[1]), r: +m[2] };
    } else if (cmd.op === 'type' && this.at && SHEETS.has(appOf(bob.front()))) this.typed(cmd.text);
    else if (!LOOKS.has(cmd.op) && !['say', 'note', 'wait', 'step'].includes(cmd.op)) this.at = null;
  }

  /** What is typed goes on to the right with a tab and down with an Enter. */
  typed(text) {
    const first = this.at.c;
    for (const [i, row] of text.replace(/\r/g, '').split('\n').entries()) {
      if (i) this.at = { c: first, r: this.at.r + 1 };
      for (const [k, value] of row.split('\t').entries()) {
        if (k) this.at = { ...this.at, c: this.at.c + 1 };
        const cell = `${column(this.at.c)}${this.at.r}`;
        // A piece that goes on in the same cell was cut by the one who wrote it down. Nobody knows then what it will read.
        if (value.trim()) this.cells = [...this.cells.filter((x) => x.cell !== cell), { cell, value: value.trim(), c: this.at.c, r: this.at.r, more: !i && !k && this.cells.at(-1)?.open && this.cells.at(-1).cell === cell, open: true }].slice(-40);
      }
    }
    if (/\n$/.test(text)) for (const x of this.cells) x.open = false;
  }

  /** “Saving…” was there after the press and has gone. @param list the window as it is now */
  async gone(bob, line, list) {
    const p = bob.pressed, old = new Set(lines(p?.list)), id = bob.input.foreground();
    this.hushed = null;
    if (!line || !p || !list || String(id) !== String(p.hwnd) || bob.input.foregroundTitle() !== p.title) return; // the next page is an answer too
    if (!(list.items || []).some((r) => plain(r.name || '') === plain(p.hit?.name || '')) || lines(list).some((l) => !old.has(l) && l.length <= 140 && SUCCESS.test(l))) return;
    this.hushed = { line, name: p.hit.name, title: p.title, hwnd: String(id), at: p.at };
  }

  /** Whether he says that a page has taken what he filled in there, which it may take a moment to answer. */
  waits(bob, words) {
    return !!bob.unsaved?.sent && !bob.unsaved.fields.length && isBrowser(bob.front() || {}) && !ownsUp(words) && saysSo(words);
  }

  /** @returns [{ about, tell, says }] what speaks against saying this, for him and for them */
  async against(bob, words, { asked = '', list = null } = {}) {
    if (!words || ownsUp(words) || /\?\s*$/.test(words)) return [];
    const out = [], here = String(bob.input.foreground()), p = bob.pressed, { hushed } = this;
    const look = async () => (list ??= (await within(700, bob.uia.outline?.(bob.input.foreground(), { patience: 600 }))) || { items: [] });
    const says = saysSo(words);

    if (hushed && this.looked) this.hushed = null; // he has seen for himself how it is
    else if (hushed && says && hushed.hwnd === here && hushed.title === bob.input.foregroundTitle()) {
      const now = lines(await look()).find((l) => SUCCESS.test(l) && !lines(p?.list).includes(l));
      if (now) this.hushed = null;
      else out.push({
        about: `“${short(hushed.line, 30)}” went away without a word`, tell: `“${short(hushed.line, 30)}” has gone after “${short(hushed.name, 40)}”, and nothing says that it was taken. Look at the page before you say so: a part of it that is folded away may want something, and a box shows only what was typed into it`,
        says: `But the page never said that it was ${/sen/i.test(hushed.line) ? 'sent' : 'saved'}, so please check.`,
      });
    }

    if (this.lost && p && p.at > this.lost.at && plain(p.hit?.name || '') === plain(this.lost.name)) this.lost = null;
    const { lost } = this, pressed = p && Date.now() - p.at < FRESH_MS && p.hit?.name && !SIGN_IN.test(p.hit.name) ? p : null;
    if (!out.length && says && pressed && isBrowser(bob.front() || {}) && !ABOUT_IT.test(words) && !ABOUT_IT.test(asked) && bob.input.foregroundTitle() !== pressed.title) {
      const now = await look(), box = (now.items || []).some((r) => r.password || ((r.type === EDIT || r.type === undefined) && PASSWORD.test(r.name || ''))), line = [bob.input.foregroundTitle(), ...lines(now)].find((l) => l.length <= 140 && SIGN_IN.test(l));
      if (box && line) {
        this.lost = { name: pressed.hit.name, at: pressed.at };
        bob.unsaved?.untaken?.(); // what was filled in goes in again before the next press that takes it
        out.push({
          about: `signed out after ${pressed.hit.name}`, tell: `after “${short(pressed.hit.name, 40)}” the page asks to sign in (“${short(line, 60)}”), so it was most likely not taken, and what was filled in may be gone. Tell them, or do it again once they are signed in, and look at what comes of it`,
          says: `But after “${short(pressed.hit.name, 40)}” the page asks to sign in, so it was most likely not taken.`,
        });
      }
    }

    if (!out.length && lost && says && !ABOUT_IT.test(words)) out.push({
      about: `${lost.name} not repeated`, tell: `“${short(lost.name, 40)}” came to nothing, as the page had signed them out, and it has not been pressed since. Look whether what was filled in is still there, and press it again`,
      says: `But you had been signed out, and “${short(lost.name, 40)}” has not been pressed again since.`,
    });

    const f = bob.unsaved?.fields?.at(-1);
    if (!out.length && says && f && this.last === 'set' && f.window === here && !bob.unsaved.told.size && !isBrowser(bob.front() || {}) && !PAPERS.has(appOf(bob.front())) && !ONLY_TYPES.test(asked) && !NOT_YET.test(words)) {
      const same = ((await look()).items || []).filter((r) => plain(r.name || '') === plain(f.name));
      if (same.length === 1 && [EDIT, SPINNER].includes(same[0].type) && !(f.cmd?.text || '').includes('\n') && f.text.length <= 60) out.push({
        about: `${f.name} without Enter`, tell: `“${short(f.text, 40)}” was put into “${short(f.name, 40)}” without Enter, and the cursor has not left that box, so the program may not have taken it. Press Enter there, or look whether it has changed`,
        says: `But I only put it into “${short(f.name, 40)}” and never pressed Enter, so please look whether it has been taken.`,
      });
    }

    const odd = !out.length && says ? await this.cellsOff(bob) : [];
    if (odd.length) out.push({
      about: odd.map((x) => `${x.cell}=${x.now ?? ''}`).join(' '), tell: `${odd.slice(0, 4).map((x) => (x.now === undefined ? `“${short(x.value, 40)}” was typed into ${x.cell}, and the sheet shows it nowhere` : `${x.cell} reads “${short(x.now || 'nothing', 40)}” and not “${short(x.value, 40)}”`)).join(', ')}. Put it right, or say so`,
      says: `But ${odd.slice(0, 2).map((x) => (x.now === undefined ? `I can’t see “${short(x.value, 40)}” in the sheet` : `${x.cell} reads “${short(x.now || 'nothing', 40)}”`)).join(' and ')}, so please check.`,
    });

    if (!out.length && !this.looked && TOOK.test(asked.trim()) && (p || bob.history?.length > 1) && !bob.trail?.acts) out.push({
      about: 'asked whether it was taken', tell: 'they ask whether it was taken, and you have not looked since. What stands in a box is only what was typed there. Load the page again or read what it says now, and answer from that', says: '', once: true,
    });
    return out;
  }

  /** Which cells read something else than what was typed into them. Excel says so itself; elsewhere only what the window tells of its sheet. */
  async cellsOff(bob) {
    const app = appOf(bob.front()), mine = this.cells.filter((x) => !x.more && !/^=/.test(x.value) && x.value.length <= 120);
    if (!mine.length || !SHEETS.has(app)) return [];
    const [left, top, right, bottom] = [Math.min(...mine.map((x) => x.c)), Math.min(...mine.map((x) => x.r)), Math.max(...mine.map((x) => x.c)), Math.max(...mine.map((x) => x.r))];
    const got = app === 'excel' && bob.cells && (right - left + 1) * (bottom - top + 1) <= 400 ? await within(CELLS_MS, bob.cells(`${column(left)}${top}:${column(right)}${bottom}`)) : null;
    // A day or a time is a number inside, and may come back written another way.
    if (got) return mine.map((x) => ({ ...x, now: got.get(x.cell) ?? '' })).filter((x) => !holds(x.now, x.value) && !(x.now && /\d/.test(x.value) && /\d/.test(x.now)));
    const text = await within(CELLS_MS, bob.uia.text?.(bob.input.foreground())), seen = typeof text === 'string' ? text : text?.text || '', read = bob.ledger?.known?.read || '';
    // Only where the window tells its cells at all: three words of the sheet that he has read before are in it.
    const tells = new Set((seen.match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => read.includes(w))).size >= 3, flat = plain(seen), last = mine.at(-1);
    return tells && last && !/\d/.test(last.value) && !flat.includes(plain(last.value)) ? [last] : [];
  }
}

module.exports = { Believed, TOOK };
