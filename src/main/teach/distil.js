'use strict';
// Boils down what the user did to the few steps that matter, in Bob's own
// commands: by name and address, without the detours, and with gaps where
// something will be another one next time. No model is asked.
const { dates, inWords } = require('./dates');
const { escape, flat, opOf, TYPES } = require('./lines');
const { toUrl } = require('../apps');

const T = { button: 50000, check: 50002, drop: 50003, edit: 50004, link: 50005, item: 50007, radio: 50013, tab: 50019, words: 50020, tree: 50024, row: 50029, doc: 50030, bar: 50037 };
const LISTED = new Set([T.item, T.tree, T.row, 50035]);
const EMPTY = new Set([0, T.words, T.doc, 50006, 50025, 50026, 50032, 50033, T.bar]); // text, pictures, panes: pressing them mostly does nothing
const NAMED_BOX = new Set([T.edit, T.drop, 50016]);
const SHEETS = /^(?:excel|soffice\S*|calc|et)$/;
const FILES = /^explorer(?:\.exe)?$/i;
const plainly = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 80);
const ADDRESS_BOX = /\b(?:address and search|search or enter address|enter address|address bar|adress- und suchleiste|barre d.adresse|barra de direcciones)\b/i;
const TO_ADDRESS = /^(?:ctrl\+l|alt\+d|f6|ctrl\+t)$/;
const UNDO = /^(?:ctrl\+z|alt\+backspace)$/, LEAVE = /^(?:alt\+left|browserback|ctrl\+w|ctrl\+f4|alt\+f4)$/, BACK_NAME = /^(?:back|go back|close|cancel|close tab)$/i;
const SWITCH = /^(?:alt\+tab|alt\+shift\+tab|win(?:\+(?:\d|s|q|tab|d))?)$/;
const SEARCH_PAGE = /^https?:\/\/(?:www\.)?(?:google\.[a-z.]+|bing\.com|duckduckgo\.com|ecosia\.org)\/(?:search|\?)/i;

const CHANGES = /\b(?:chang\w*|differ\w*|varies|vary|each time|every time|depends?|(?:a )?new one|whoever|whichever|whatever|another one)\b/i;
const STAYS = /\b(?:always|same|never changes|stays|fixed|doesn'?t change|not change)\b/i;
const MONEY = /^(?:[$€£¥]|(?:usd|eur|cad|gbp|chf) ?)?\s?\d{1,3}(?:[,. ']?\d{3})*(?:[.,]\d{1,2})?\s?(?:[$€£¥]|usd|eur|cad|gbp|chf|h|hrs?|hours?)?$/i;
const FILE = /^[^\\/:*?"<>|]{1,120}\.(?:docx?|xlsx?|pptx?|pdf|txt|csv|png|jpe?g|zip|odt|ods|rtf|md)$/i;
const NAMES = /\b(?:name|customer|client|company|recipient|to|cc|contact|person|patient|student|project|subject|title|description|reference|ref|order|invoice|number|no|amount|price|total|hours|quantity|qty|date|city|address|email|e-mail|phone|message|note|topic|week|month)\b/i;
const MOST_QUESTIONS = 3;

const combo = (a) => (a?.k === 'key' ? a.combo.join('+') : '');
const enters = (a) => combo(a) === 'enter';
const sameBox = (a, b) => !!a && !!b && a.name === b.name && a.type === b.type;
const isAddress = (field) => !!field && ADDRESS_BOX.test(field.name || '');

/** First pass: takes out what came to nothing. @returns the acts that are left */
function tidy(all) {
  const out = [];
  let hints = [];
  const lastDone = () => out.findLastIndex((a) => a.k !== 'screen');
  for (const raw of all) {
    if (raw.k === 'hint') {
      hints.push(raw.text);
      continue;
    }
    const act = { ...raw };
    if (hints.length && act.k !== 'screen') [act.hints, hints] = [hints, []];
    const at = lastDone(), before = out[at], key = combo(act);
    if (UNDO.test(key)) { // and what it took back
      const i = out.findLastIndex((a) => ['text', 'paste', 'key', 'click'].includes(a.k) && !(a.k === 'click' && NAMED_BOX.has(a.type)));
      if (i >= 0 && !out.slice(i + 1).some((a) => a.k === 'screen' || a.k === 'checkpoint')) out.splice(i, 1);
      continue;
    }
    // A menu that was opened and left again.
    if (key === 'esc' && before?.k === 'click' && at === out.length - 1) {
      out.pop();
      continue;
    }
    // A new name for a file that was typed and given up with Esc never became one.
    if (/^esc\b/.test(key) && before?.k === 'text' && !before.secret && at === out.length - 1 && /\bf2$/.test(combo(out[at - 1]))) {
      out.pop();
      if (/\bf2$/.test(key)) continue; // straight on with the next try
      if (combo(out.at(-1)) === 'f2') out.pop(); else out.push(act);
      continue;
    }
    // Double-clicking what takes one click.
    if (act.k === 'click' && act.double && !LISTED.has(act.type) && !EMPTY.has(act.type)) act.double = false;
    if (act.k === 'text' && !act.secret && before?.k === 'text' && !before.secret && at === out.length - 1 && sameBox(before.field, act.field)) {
      out[at] = { ...act, text: act.whole || act.unsure ? act.text : before.text + act.text, whole: act.whole || before.whole, hints: [...(before.hints || []), ...(act.hints || [])] };
      continue;
    }
    // Typed once more in the same box after a click on it.
    if (act.k === 'text' && act.whole && act.field?.name && before?.k === 'click' && before.name === act.field.name) {
      const i = out.findLastIndex((a) => a.k === 'text');
      if (i >= 0 && !out[i].secret && sameBox(out[i].field, act.field) && !out.slice(i).some((a) => a.k === 'screen' || a.k === 'checkpoint')) act.hints = [...(out.splice(i, 1)[0].hints || []), ...(act.hints || [])];
    }
    out.push(act);
    // Went somewhere, did nothing there, and came back.
    if (act.k === 'screen') {
      const j = lastDone(), leaving = out[j];
      if (!leaving || !(LEAVE.test(combo(leaving)) || (leaving.k === 'click' && BACK_NAME.test(leaving.name)))) continue;
      const there = out.findLastIndex((a, i) => i < j && a.k === 'screen');
      const went = out.findLastIndex((a, i) => i < there && a.k !== 'screen');
      const from = out.findLastIndex((a, i) => i < there && a.k === 'screen');
      if (there > 0 && from >= 0 && out[from].title === act.title && !out.slice(from + 1, j).some((a) => a.k === 'checkpoint') && !out.slice(there + 1, j).some((a) => ['text', 'paste', 'copy'].includes(a.k))) {
        out[from].url ||= act.url;
        out.splice(went > from ? went : there);
      }
    }
  }
  // "This is the customer", said between two boxes, belongs to the one it names.
  const typed = out.filter((a) => ['text', 'paste'].includes(a.k));
  typed.forEach((a, i) => {
    const next = typed[i + 1], about = (field, h) => (field?.name || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).some((w) => w.length > 2 && h.toLowerCase().includes(w));
    const theirs = (a.hints || []).filter((h) => next && about(next.field, h) && !about(a.field, h));
    if (!theirs.length) return;
    a.hints = a.hints.filter((h) => !theirs.includes(h));
    next.hints = [...theirs, ...(next.hints || [])];
  });
  if (hints.length && out.length) (out.findLast((a) => a.k !== 'screen') || out.at(-1)).after = hints;
  return out;
}

/** The part of a title that will be there next time as well. */
function lasting(title) {
  const piece = title.split(/\s[-–—|·]\s/).map((s) => s.trim()).filter((s) => /\p{L}{3}/u.test(s));
  const plain = piece.find((s) => !/\d/.test(s));
  if (plain) return plain.slice(0, 50).trim();
  return (title.match(/[\p{L}][\p{L} '&]{3,}/gu) || []).map((s) => s.trim()).sort((a, b) => b.length - a.length)[0]?.slice(0, 50) || '';
}

/** Whether a name is one of many that look alike, such as the third row of a list with last week's date in it. */
const fleeting = (name) => dates(name).length > 0 || /\d{3,}/.test(name) || /\b\d{1,2}:\d{2}\b/.test(name) || name.length > 90;
const nameFor = (name) => flat(name).replace(/["“”]/g, '').slice(0, 60).trim();
/** The same button on another day: "Inbox (3)" and "Save as… (Ctrl+Shift+S)" are looked for by what stays, if they are not there as they were. */
function pressing(name) {
  const plain = name.replace(/\s*\((?:\d+|(?:ctrl|alt|shift|win)\+[^)]*)\)|[,:]?\s+\d+ (?:unread|new|items?|notifications?|messages?)\b.*$/giu, '').replace(/\s*(?:…|\.{3})$/u, '').trim();
  return plain !== name && /\p{L}{2}/u.test(plain) ? `press ${name} | ${plain}` : `press ${name}`;
}
const boxName = (name) => (/[:|]/.test(name) ? `"${flat(name).replace(/"/g, '')}"` : flat(name));

class Distiller {
  /** @param about { appName: (screen) => the installed program it belongs to or '', now, monthFirst, name: what the skill is called or was said about it } */
  constructor(about) {
    this.about = about;
    this.steps = []; // { line, text: the value in it, field, hints, copied, nav }
    this.seen = new Set(); // programs that this skill has opened by now
  }

  put(line, more = {}) {
    if (line) this.steps.push({ line, i: this.now ?? 0, exe: this.screen?.exe || '', screen: this.screen?.title || '', ...more });
  }

  run(acts) {
    this.acts = acts;
    let i = acts.findIndex((a) => a.k !== 'screen');
    if (i < 0) return this;
    const start = acts.slice(0, i).findLast((a) => !a.shell);
    this.screen = null;
    if (start) this.enter(start, i);
    while (i < acts.length) i = this.one((this.now = i));
    return this;
  }

  /** What comes after act i, without looking past another screen. */
  next(i) {
    return this.acts[i + 1];
  }

  /** The file in a window that no step has opened and that was clicked in a list just before, or ''. */
  unopened(s, i) {
    const file = s.browser ? '' : s.title.replace(/^[*●\s]+/, '').split(/\s[-–—]\s/)[0].trim();
    if (!FILE.test(file) || this.steps.some((x) => x.text === file || x.line === `file ${file}`)) return '';
    return this.acts.slice(0, i).some((a) => a.k === 'click' && a.name === file && LISTED.has(a.type)) ? file : '';
  }

  /** Gets to a screen that nothing within the last one led to. */
  enter(s, i) {
    const known = this.seen.has(s.exe);
    this.seen.add(s.exe);
    const app = this.about.appName?.(s) || '';
    if (s.browser && s.url && !(known && this.visited?.has(s.url))) {
      // An address says best where that is. A new, empty tab says nothing, and what is typed next will.
      this.put(SEARCH_PAGE.test(s.url) ? '' : `open ${s.url}`, { nav: true, url: s.url });
      (this.visited ||= new Set()).add(s.url);
    } else if (known && this.unopened(s, i)) {
      // A second file in a program that has one open: going to the program would write into the first.
      const file = this.unopened(s, i);
      this.put(`file ${flat(file)}`, { text: flat(file), kind: 'file', field: 'File' });
    } else if (known) this.put(`focus ${lasting(s.title) || app}`, {});
    else if (s.browser) this.put(this.typesAddress(i) ? '' : `open ${app || 'browser'}`, { nav: true });
    else if (app) this.put(`open ${app}`, { nav: true });
    else this.put(`focus ${lasting(s.title)}`, {});
    this.screen = s;
    if (this.steps.at(-1)?.line.startsWith('open ') && !this.typesAddress(i)) this.arrive(s, i); // a window that was there already needs no waiting
  }

  typesAddress(i) {
    return this.acts.slice(i, i + 4).some((a) => (['text', 'paste'].includes(a.k) && isAddress(a.field)) || TO_ADDRESS.test(combo(a)));
  }

  /** Waits for the screen, by its title or by what is used there next. */
  arrive(s, i) {
    const then = this.acts.slice(i).find((a) => a.k !== 'screen' && !(a.k === 'click' && EMPTY.has(a.type)));
    if (then?.k === 'checkpoint') return; // the explicit check replaces the inferred wait
    const used = !then ? '' : then.k === 'click' && !LISTED.has(then.type) && !then.shell && !fleeting(then.name) ? nameFor(then.name) : ['text', 'paste'].includes(then.k) && !isAddress(then.field) && then.field?.type !== T.doc ? nameFor(then.field?.name || '') : '';
    const names = [...new Set([lasting(s.title), used].filter((n) => n && n.length > 2))];
    if (!names.length || this.steps.at(-1)?.line.startsWith('expect ')) return;
    this.put(`expect ${names.join(' | ')}`, { wait: true, nav: true });
  }

  /** The screens right after act i: @returns { at: the last of them, screen } or null */
  leadsTo(i) {
    let at = i, screen = null;
    while (this.acts[at + 1]?.k === 'screen') if (!this.acts[++at].shell) screen = this.acts[at];
    return at > i ? { at, screen } : null;
  }

  /** Handles act i. @returns the number of the next one */
  one(i) {
    const a = this.acts[i], went = this.leadsTo(i);
    if (a.k === 'checkpoint') {
      this.put(`checkpoint ${a.name}`);
      return i + 1;
    }
    if (a.k === 'screen') { // came by itself, or by something outside of any window
      const { screen, at } = this.leadsTo(i - 1);
      if (screen && screen.exe !== this.screen?.exe) this.enter(screen, at + 1);
      else if (screen) {
        this.screen = screen;
        this.arrive(screen, at + 1);
      }
      return at + 1;
    }
    // The Start menu, the taskbar and alt+tab: only where they led counts.
    if (a.shell || SWITCH.test(combo(a)) || this.inShell) {
      if (!went) {
        this.inShell = a.shell || /^win/.test(combo(a)) || this.inShell;
        // Whatever else is done before another window comes belongs to it.
        return i + 1;
      }
      if (!went.screen) return (this.inShell = true), went.at + 1;
      this.inShell = false;
      if (went.screen.id !== this.screen?.id || went.screen.exe !== this.screen?.exe) this.enter(went.screen, went.at + 1);
      return went.at + 1;
    }
    const handled = this[a.k]?.(a, i, went) ?? i + 1;
    return this.after(handled, went);
  }

  /** Something done here led to another screen. */
  after(next, went) {
    if (!went) return next;
    const { screen, at } = went;
    if (screen && next <= at + 1) {
      const last = this.steps.at(-1);
      if (screen.exe && !this.seen.has(screen.exe)) this.seen.add(screen.exe);
      this.screen = screen;
      if (!last?.yours && !last?.eye) this.arrive(screen, at + 1);
      if (last?.link) this.shorten(screen);
    }
    return Math.max(next, at + 1);
  }

  /** From link to link to a page that has an address of its own: straight there. */
  shorten(screen) {
    const { url } = screen;
    if (!url || SEARCH_PAGE.test(url) || /[?#]/.test(url) || /\d{3,}|(?=[\w-]*\d)(?=[\w-]*[a-f])[\w-]{12,}/i.test(url.replace(/^https?:\/\/[^/]+/, ''))) return;
    const from = this.steps.findLastIndex((s) => s.nav && /^open https?:/.test(s.line));
    if (from < 0 || !this.steps.slice(from).every((s) => s.nav)) return;
    const wait = this.steps.at(-1).wait ? this.steps.pop() : null;
    this.steps.splice(from);
    this.put(`open ${url}`, { nav: true, url });
    if (wait) this.steps.push(wait);
  }

  click(a, i, went) {
    const count = this.steps.length, end = this.pressed(a, i, went), next = this.next(i);
    // What was said about a click that is no step of its own is about what follows.
    if (a.hints && this.steps.length === count && next && next.k !== 'screen') next.hints = [...a.hints, ...(next.hints || [])];
    return end;
  }

  pressed(a, i, went) {
    const next = this.next(i), name = nameFor(a.name);
    if (a.how === 'right' || a.mods?.length) return this.eye(`${a.how === 'right' ? 'Right-click' : `Click with ${a.mods.join('+')} held down on`} ${this.what(a)}`, a);
    // Into a box that is then filled in by its name, or into a page to write there.
    const typing = next && ['text', 'paste'].includes(next.k);
    if (typing && (NAMED_BOX.has(a.type) || EMPTY.has(a.type)) && (next.field?.name || EMPTY.has(a.type))) return i + 1;
    if (a.type === T.tab && this.screen?.browser) return this.toTab(a, i, went);
    if (SHEETS.test(this.screen?.exe || '') && /^["“]?\$?[a-z]{1,3}["”]? ?\$?\d{1,6}$/i.test(a.name)) return this.put(`cell ${a.name.replace(/["“”$ ]/g, '').toUpperCase()}`), i + 1;
    // Words on a page may be a button all the same. Pressing them again does no harm if they are not.
    const words = a.type === T.words && a.name && a.name.length <= 40 && !fleeting(a.name) && !a.double && next?.k !== 'copy';
    if (EMPTY.has(a.type) && !went && !words && (a.type !== 50006 || (next?.k === 'copy'))) return i + 1; // it did nothing
    if (NAMED_BOX.has(a.type) && a.type !== T.drop && !went) return i + 1;
    // A choice out of a drop-down.
    if (a.type === T.drop && name && next?.k === 'click' && next.name && !next.shell && (LISTED.has(next.type) || next.type === 50011)) {
      this.put(`set ${boxName(name)}: ${escape(nameFor(next.name))}`, { text: nameFor(next.name), field: name, choice: true, hints: [...(a.hints || []), ...(next.hints || [])] });
      return i + 2;
    }
    // The open list of a web page is a window of its own that says nothing. What stands in the box afterwards was chosen.
    const chosen = a.type === T.drop && name && this.chosen(a, i);
    if (chosen) {
      this.put(`set ${boxName(name)}: ${escape(chosen)}`, { text: chosen, field: name, choice: true, hints: a.hints || [] });
      let end = i + 1;
      while (this.acts[end] && ((this.acts[end].k === 'click' && (EMPTY.has(this.acts[end].type) || !this.acts[end].name)) || (this.acts[end].k === 'text' && !this.acts[end].whole && (!this.acts[end].field?.name || this.acts[end].field.name === a.name)) || /^(?:up|down|enter|home|end)$/.test(combo(this.acts[end])))) end++;
      return end;
    }
    if (!name) return this.eye(`Click ${this.what(a)}`, a);
    if ((a.type === T.check || a.type === T.radio) && a.on !== undefined && !(a.type === T.radio && a.on)) return this.put(`set ${boxName(name)}: ${a.on ? 'off' : 'on'}`), i + 1;
    if (a.double && LISTED.has(a.type)) {
      const title = went?.screen?.title || '';
      const file = FILE.test(a.name) ? a.name : FILE.test(title.split(/\s[-–—]\s/)[0]) && title.startsWith(a.name) ? title.split(/\s[-–—]\s/)[0] : '';
      if (file) return this.put(`file ${flat(file)}`, { text: flat(file), kind: 'file', field: 'File', hints: a.hints }), i + 1;
      this.put(`press ${name}`);
      this.put('key enter');
      return i + 1;
    }
    if (LISTED.has(a.type) && fleeting(a.name)) return this.eye(`Press the right one in the list${this.screen ? ` in “${lasting(this.screen.title)}”` : ''}; when it was shown, that was “${name}”`, a);
    this.put(pressing(name), { link: a.type === T.link, nav: a.type === T.link, hints: a.hints });
    return i + 1;
  }

  what(a) {
    return `${a.name ? `“${nameFor(a.name)}”` : 'what has no name'}${a.where ? `, ${a.where} of the window` : ''}${this.screen ? ` “${lasting(this.screen.title)}”` : ''}`;
  }

  /** What Bob can't name he must not do by himself: the model looks for it. */
  eye(what, a) {
    this.put(`byeye ${flat(what)}`, { eye: true, hints: a?.hints });
  }

  toTab(a, i, went) {
    const title = lasting(went?.screen?.title || a.name);
    const url = went?.screen?.url;
    if (url && !this.visited?.has(url) && !SEARCH_PAGE.test(url)) {
      this.put(`open ${url}`, { nav: true, url });
      (this.visited ||= new Set()).add(url);
    } else if (title) this.put(`tab ${title}`);
    else this.eye(`Go to the tab ${this.what(a)}`, a);
    return i + 1;
  }

  drag(a, i) {
    const next = this.next(i);
    if (a.type === T.bar || !next || next.k === 'click' || (EMPTY.has(a.type) && !['copy', 'text', 'paste', 'key'].includes(next.k))) return i + 1;
    if (next.k === 'copy') return i + 1; // see copy()
    this.eye(`${EMPTY.has(a.type) || a.type === T.edit ? 'Select the right part of the text by dragging,' : 'Drag'} ${this.what(a)}`, a);
    return i + 1;
  }

  /** What a drop-down shows after it was opened, if that is something else than before. */
  chosen(a, i) {
    const shows = (x) => x.was?.items?.find((it) => it.type === T.drop && plainly(it.name) === plainly(a.name))?.value?.trim(), before = shows(a);
    let now = '';
    for (const x of this.acts.slice(i + 1)) {
      if (x.k === 'screen' || (x.k === 'click' && x.type === T.drop && x.name === a.name)) break; // opened once more: the later one counts
      if (x.was) now = shows(x) || now;
    }
    return now && now !== before && now.length <= 80 ? now : '';
  }

  copy(a, i) {
    // What was selected for it goes along: it only matters if the text is wanted again, and then it is asked about.
    while (this.steps.at(-1) && /^key ctrl\+a$/.test(this.steps.at(-1).line)) this.steps.pop();
    // Files that are copied leave no words behind; the same two keys do it again.
    const files = !a.text && FILES.test(this.screen?.exe || '');
    if (a.cut || files) this.put(a.cut ? 'key ctrl+x' : 'key ctrl+c');
    if (files) this.carried = true;
    (this.copies ||= []).push({ text: a.text, title: this.screen?.title || '', at: this.steps.length });
    return i + 1;
  }

  paste(a, i, went) {
    if (a.secret) return this.yours(a, i);
    const from = (this.copies || []).findLast((c) => c.text && c.text === a.text);
    if (!a.text && this.carried && FILES.test(this.screen?.exe || '')) { this.put('key ctrl+v'); return i + 1; }
    if (!a.text) return this.eye(`Paste what belongs in ${a.field?.name ? `“${nameFor(a.field.name)}”` : 'there'}; what it was when it was shown can’t be told`, a);
    return this.text({ ...a, k: 'text', copied: from ? from.title || 'another window' : 'the clipboard' }, i, went);
  }

  text(a, i) {
    if (a.secret) return this.yours(a, i);
    if (a.unsure) return this.eye(`Type what belongs in ${a.field?.name ? `“${nameFor(a.field.name)}”` : 'there'}`, a);
    const next = this.next(i), sent = enters(next);
    if (isAddress(a.field) || (this.screen?.browser && TO_ADDRESS.test(combo(this.acts[i - 1])))) return this.address(a, i, sent);
    let { text } = a, end = sent ? i + 2 : i + 1;
    const more = { field: a.field?.name || '', hints: [...(a.hints || []), ...(a.after || [])], copied: a.copied };
    if (!text.trim() && !sent) return end;
    if (a.field?.name && NAMED_BOX.has(a.field.type) && !SHEETS.test(this.screen?.exe || '')) {
      // A letter can select a full choice in a combo box. Learn the
      // observed selection so replay can require the whole value.
      if (a.field.type === T.drop) {
        const choice = this.chosen(a.field, i);
        if (choice && plainly(choice).startsWith(plainly(text))) text = choice;
      }
      // The way to the next box by Tab isn't needed when that one has a name.
      if (combo(next) === 'tab') end++;
      this.put(`set ${boxName(a.field.name)}: ${escape(text)}${sent ? '\\n' : ''}`, { ...more, text });
      return end;
    }
    // From cell to cell in a spreadsheet, or in a program that names nothing: the keys are part of it.
    let rest = sent ? '\\n' : '';
    if (combo(next) === 'tab') [rest, end] = ['\\t', i + 2];
    const last = this.steps.at(-1);
    if (last?.cells && text.length < 60) {
      last.line += `${escape(text)}${rest}`;
      last.parts.push({ ...more, text });
      last.cells = !!rest;
      return end;
    }
    const long = text.length > 60 || text.includes('\n');
    this.put(`${long && !rest ? 'write' : 'type'} ${escape(text)}${rest}`, { ...more, text, cells: !!rest && !long, parts: [{ ...more, text }] });
    return end;
  }

  address(a, i, sent) {
    if (!sent) return i + 1;
    while (this.steps.at(-1) && TO_ADDRESS.test(this.steps.at(-1).line.replace(/^key /, ''))) this.steps.pop();
    const went = this.leadsTo(i + 1), url = went?.screen?.url || '';
    const typed = a.text.trim();
    if (toUrl(typed)) this.put(`open ${/^https?:/i.test(typed) ? typed : `https://${typed}`}`, { nav: true, url });
    else if (url && !SEARCH_PAGE.test(url)) this.put(`open ${url}`, { nav: true, url }); // completed by the browser
    else this.put(`open https://www.google.com/search?q=${encodeURIComponent(typed)}`, { text: typed, field: 'What to look for', hints: a.hints, search: true });
    if (url) (this.visited ||= new Set()).add(url);
    this.seen.add(this.screen?.exe);
    return this.after(i + 2, went);
  }

  /** The user does it, and Bob goes on when the next screen is there. */
  yours(a, i) {
    let at = i + 1;
    // Sending it off is part of it, as they are at the keyboard anyway.
    while (this.acts[at] && this.acts[at].k !== 'screen' && at < i + 3 && (enters(this.acts[at]) || (this.acts[at].k === 'click' && [T.button, T.check].includes(this.acts[at].type)))) at++;
    const went = this.leadsTo(at - 1), box = nameFor(a.field?.name || '');
    const what = a.unsure ? 'Type what belongs in the box where the cursor is' : `Type your ${box && !/^password$/i.test(box) ? `“${box}”` : 'password'}`;
    const until = [lasting(went?.screen?.title || '')].filter((s) => s.length > 2);
    this.put(`yours ${what}${at > i + 1 ? ' and send it off' : ''}${until.length ? ` | ${until.join(' | ')}` : ''}`, { yours: true });
    return went ? this.after(at, went) : at;
  }

  key(a, i) {
    const keys = combo(a);
    if (this.screen?.browser && TO_ADDRESS.test(keys) && ['text', 'paste'].includes(this.next(i)?.k)) return i + 1;
    if (/^(?:tab|shift\+tab)$/.test(keys) && ['text', 'paste', 'click'].includes(this.next(i)?.k) && (this.next(i).field?.name || this.next(i).k === 'click')) return i + 1;
    if (keys === 'printscreen' || !keys) return i + 1;
    const last = this.steps.at(-1);
    if (last?.keys && !this.leadsTo(i - 1)) last.line += ` ${keys}`;
    else this.put(`key ${keys}`, { keys: true, hints: a.hints });
    return i + 1;
  }
}

// --- what will be another one next time ---------------------------------------------------
/** "Customer name *" to "customer_name" */
const keyOf = (label, taken) => {
  const base = label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, 20) || 'text';
  let key = base;
  for (let n = 2; taken.has(key) || key === 'item' || key === 'n'; n++) key = `${base}_${n}`;
  taken.add(key);
  return key;
};
const labelFor = (field, kind) => field.replace(/["“”:*|{}[\]]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || { date: 'Date', month: 'Month', amount: 'Amount', file: 'File' }[kind] || 'Text';
const has = (text, value) => value.length > 1 && new RegExp(`(?<![\\p{L}\\p{N}])${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(text);

function gapsIn(steps, { now, monthFirst, said = '' }) {
  const found = new Map(), taken = new Set();
  const note = (value, more) => {
    const v = value.trim(), was = found.get(v);
    if (!v || v.length > 300) return;
    if (was) return void Object.assign(was, { score: Math.max(was.score, more.score), stays: was.stays || more.stays, changes: was.changes || more.changes });
    found.set(v, { value: v, ...more });
  };
  for (const s of steps) {
    for (const part of s.parts || (s.text ? [s] : [])) {
      const { text, field = '', hints = [], copied } = part, talk = hints.join('. ');
      const changes = CHANGES.test(talk) && !/\b(?:doesn'?t|never|not) (?:ever )?change/i.test(talk), stays = !changes && STAYS.test(talk);
      const days = dates(text, { monthFirst });
      for (const d of days) {
        const words = inWords(d, now);
        note(d.text, { field: text.trim() === d.text && field, kind: 'date', month: d.month, format: d.format, words, label: labelFor(text.trim() === d.text ? field : '', d.month ? 'month' : 'date'), score: words && /^(?:today|(?:this|last|next) month|yesterday|tomorrow)$/.test(words) ? 1 : 7, changes: changes && text.trim() === d.text, stays });
      }
      if (days.length && days[0].text.length > text.trim().length * 0.7) continue;
      const kind = s.kind || (s.choice ? 'choice' : 0) || (MONEY.test(text.trim()) && /\d/.test(text) ? 'amount' : FILE.test(text.trim()) ? 'file' : 'text');
      if (days.length && kind === 'file') continue; // its date is what changes about it
      const named = has(said, text.trim());
      const score = named ? 10 : s.choice ? 2 : copied ? 9 : text.length > 120 || days.length ? 3 : NAMES.test(field) ? 6 : kind === 'file' || kind === 'amount' ? 5 : s.search ? 4 : /\d{3,}/.test(text) ? 5 : 0;
      note(text, { field: field && field !== 'File' && !s.search, kind, label: labelFor(field, kind), score, copied, changes: changes || named, stays });
    }
  }
  const all = [...found.values()];
  for (const g of all) g.key = keyOf(g.label, taken);
  return all;
}

const shown = (v) => `“${v.length > 44 ? `${v.slice(0, 43)}…` : v}”`;
function questionFor(g) {
  const where = g.field ? ` in “${g.label}”` : '';
  if (g.kind === 'date') {
    return {
      text: g.words ? `The date ${g.value}${where}: is that ${g.words} every time, always that same date, or does it change?` : `The date ${g.value}${where}: is it always that same date, or does it change?`,
      choices: [...(g.words ? [{ id: 'words', text: g.words.charAt(0).toUpperCase() + g.words.slice(1) }] : []), { id: 'ask', text: 'It changes' }, { id: 'same', text: 'Always the same' }],
    };
  }
  return { text: `${g.copied ? 'You pasted' : 'You entered'} ${shown(g.value)}${where}: does that change, or is it always the same?`, choices: [{ id: 'ask', text: 'It changes' }, { id: 'same', text: 'Always the same' }] };
}

/** Puts a gap wherever the value stands, also in names and titles. */
function open(line, g) {
  const op = opOf(line);
  if (['key', 'cell', 'wait'].includes(op)) return line;
  const put = (s, v) => (v.length < 2 && !TYPES.has(op) ? s : s.replace(new RegExp(`(?<=^|\\\\[nt]|[^\\p{L}\\p{N}{])${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}}])`, 'gu'), () => `{${g.key}}`));
  if (op === 'open') return /^open https?:/i.test(line) ? put(line, encodeURIComponent(g.value)) : line;
  if (op === 'set') {
    const m = /^(set\s+(?:"[^"]+"|[^:]+?)\s*:\s?)([^]*)$/i.exec(line);
    return m ? m[1] + put(m[2], escape(g.value)) : line;
  }
  return put(line, TYPES.has(op) ? escape(g.value) : flat(g.value));
}

/**
 * @param acts what the recorder saw
 * @returns { lines, gaps, questions: [{ key, text, choices }] }; see settle()
 */
function distil(acts, about = {}) {
  const now = about.now || new Date();
  const left = tidy(acts), { steps } = new Distiller({ ...about, now }).run(left);
  while (steps.length && (steps.at(-1).wait || !steps.at(-1).line)) steps.pop();
  const gaps = gapsIn(steps, { now, monthFirst: about.monthFirst ?? true, said: about.said || '' });
  const asked = gaps.filter((g) => !g.changes && !g.stays && g.score >= 4).sort((a, b) => b.score - a.score).slice(0, MOST_QUESTIONS);
  return { lines: steps.map((s) => s.line), steps, acts: left, gaps, questions: asked.map((g) => ({ key: g.key, ...questionFor(g) })) };
}

/** What Bob takes a value for when he does not ask: one that surely differs is asked for each time, any other keeps its value until somebody says otherwise. */
const guess = (g) => (g.stays ? 'same' : g.kind === 'date' && g.words ? 'words' : g.kind !== 'date' && dates(g.value).length ? 'same' : g.score >= 6 ? 'ask' : 'keep');
/** "PNG" chosen for the format is no reason to open a gap in every other line with these letters. */
const isChoice = (line, g) => opOf(line) === 'set' && line.slice(line.lastIndexOf(':') + 1).trim() === escape(g.value);

/**
 * The skill with the answers in it.
 * @param answers { key: 'same' | 'ask' | 'words' }
 * @param soft what nobody was asked about stays as it was shown, but as a value with a name that can be another one next time
 * @returns { lines, params: [{ key, label, kind, value, ask, format }] }
 */
function settle({ lines, gaps }, answers = {}, { soft = false } = {}) {
  const params = [];
  // The longest first, so that "Miller & Sons" is not cut up by "Miller".
  for (const g of [...gaps].sort((a, b) => b.value.length - a.value.length)) {
    const said = answers[g.key] || (g.changes ? 'ask' : g.kind === 'date' && g.words && g.score < 4 && !g.stays ? 'words' : soft ? guess(g) : 'same');
    if (said === 'same') continue;
    const opened = lines.map((l) => (g.kind === 'choice' && !isChoice(l, g) ? l : open(l, g)));
    if (opened.every((l, i) => l === lines[i])) continue;
    lines = opened;
    params.push({ key: g.key, label: g.label, kind: g.kind, value: said === 'words' ? g.words : g.value, ask: said === 'ask', ...(g.format ? { format: g.format } : {}) });
  }
  const order = (p) => lines.findIndex((l) => l.includes(`{${p.key}}`));
  return { lines, params: params.sort((a, b) => order(a) - order(b)) };
}

module.exports = { questionFor, distil, settle, tidy, lasting, open, keyOf, labelFor };
