'use strict';
// What Bob has put into a form and nobody has taken yet. A form looks finished once it is filled in, and nothing on the screen
// tells it from a saved one, so three things are seen to here, all without the model:
//   before the press that sends it off   every box still holds what was put in; some programs reset one box when another changes
//   before "done"                        the button that takes it all is there and was never pressed, or one of several was left out
//   for the second look                  what stands in the boxes, and that it has not been taken
// It holds the words only for as long as the job runs, and speaks up once about each thing: a page may well save by itself.
const { short, plain } = require('./outline');
const { appOf } = require('./guides');
const { sleep } = require('./input');

const BUTTON = 50000, CHECK = 50002, LIST = 50003, EDIT = 50004, SPINNER = 50016, RADIO = 50013, ROW = 50007;
const BOXES = new Set([CHECK, LIST, EDIT, SPINNER, RADIO]), CHOICES = new Set([CHECK, LIST, RADIO, ROW]);
const PROGRAMS = new Set(['word', 'excel', 'powerpoint', 'lowriter', 'localc', 'gdocs', 'gsheets', 'gslides', 'excelweb', 'notepad', 'terminal', 'vscode']); // their Save lies in a bar and has nothing to do with a box
const ARRIVES_MS = 2500; // as long as the next page of a form is waited for
const LONG = 160; // a longer text is a letter, and what became of that is checked in office/landed.js

// A press on one of these takes the form, whatever comes of it.
const TAKEN = /^(?:save|apply|update|submit|confirm|create|add|publish|send|post|continue|next|pause|print|export|finish|done|ok|register|sign ?up|book|place|order|pay|buy|reserve|yes|speichern|senden|weiter|buchen|bestellen|übernehmen|bestätigen|anlegen|enregistrer|envoyer|valider|guardar|enviar|salva|invia|opslaan|verzenden|salvar)\b/i;
const OFF = /^(?:cancel|discard|close|clear|reset|back|abbrechen|annuler|cancelar|annulla|annuleren)\b/i;
// And these are the ones that a filled form cannot do without. “Create” takes one, “Create widget” begins another.
const TAKES = /^(?:save|apply|update|submit|confirm)\b|^yes\b|^(?:create|add|publish|pause|finish|continue|done|ok|set|speichern|buchen|übernehmen|bestätigen|anlegen|enregistrer|valider|guardar|salva|opslaan|salvar)(?: now)?$/i;
const PLAINLY = /^(?:save|confirm|apply|submit|update|yes)\b/i; // enough after a mere choice, where there is no box to go by
const SENDS = /^(send|post|publish|order|place (?:your |my |the )?order|book|pay|buy|reserve|print)\b/i; // only when they asked for just that
// A search takes what was filled in as well, and nobody sees from its results that the day had gone back to today.
const ASKS = /^(?:search|find|show|look up|check|compare|calculate|see|go|suchen?|finden|anzeigen|berechnen|chercher|rechercher|trouver|buscar|encontrar|calcular|cerca|trova|mostra|calcola|zoeken|vind|procurar|pesquisar)\b/i;
const ASIDE = /\b(?:draft|template|as\b.*\bcopy|as\b.*\bpdf|later|search|filter|for next time)\b/i;
const SEEKS = /^(?:search|find|filter)\b|\b(?:search|filter)$/i;

// A page that ends in one of these waits for it, whatever led there.
const LAST = /^(?:confirm\b|yes\b(?=.* )|apply (?:changes|now)$)/i;

// What it is called most often, and what its name holds at least.
const WHOLE = ['Save', 'Save changes', 'Apply', 'Apply changes', 'Update', 'Submit', 'Confirm', 'Speichern', 'Änderungen speichern', 'Enregistrer', 'Guardar', 'Guardar cambios', 'Salva', 'Opslaan', 'Salvar'], ROOTS = ['Save', 'Apply', 'Update', 'Submit', 'Confirm'];

// They want to do the last step themselves, or it is not to be done at all.
const HOLDS = /\b(?:do(?:n'?t| not) (?:\w+ )?(?:send|submit|save|post|publish|order|pay|book|buy|place|print|check ?out|confirm)|stop before|without (?:sending|saving|submitting|ordering|paying|booking)|leave .{1,30} to me|up to the|(?:just|only) fill|i(?:'ll| will| want to| would like to|'d like to)\b.{0,40}\b(?:myself|send|submit|save|place|order|pay|check|look)|(?:write|make|prepare)\b.{0,12}\bdraft|have it ready|get it ready)\b/i;
// Of these the ones that only keep him from paying. Up to that page he is to go.
const PAYS = /\b(?:do(?:n'?t| not) (?:pay|check ?out|order|buy|book)|(?:stop|not) before (?:pay|the pay|order|buy|check)\w*|up to the (?:pay|check|order|last step)\w*|leave (?:the )?(?:pay\w*|order\w*|check\w*) to me|without (?:paying|ordering))\b/i, ONWARD = /^(?:continue|next|weiter|continuer|continuar|avanti)$/i;
const GOES_ON = /^(?:(?:save and )?continue|next(?: step)?|proceed|review|weiter|fortfahren|continuer|suivant|continuar|siguiente|avanti|volgende|verder)\b.{0,20}$/iu;
// Words with which he owns up to it himself.
const OPEN = /\b(?:wait(?:s|ing)?|ready (?:to|for)|check it|for you to|before (?:you|it|i)\b|not (?:been )?(?:sent|saved|submitted|ordered|booked|placed|yet)|still (?:has|have|need)|haven't|hasn't|could ?n.t|could not|cannot|can.t|did ?n.t|stopped)\b/i;
const CLAIMS = /\b(?:changed|saved|updated|set|done|applied|stored|sent|submitted|booked|ordered|registered|added|entered|is (?:now|at|on)|are (?:now|at|on))\b/i;
const SEVERAL = /\b(?:all|both|every\w*|each|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\b/i, BUT = /\b(?:except|but not|apart from|besides|other than|leave out|unless|if)\b/i;
const DEEDS = /^(?:renew|add|delete|remove|accept|approve|archive|download|follow|unfollow|reserve|mark|enable|disable|install|update|save|cancel|unsubscribe|confirm|extend|share|upload|mute|unmute|clear|send|pin|book|import|export|restore|repeat|reorder|decline|dismiss|return|claim|print)$/; // “Page 3” is no deed
const NUMBERS = { both: 2, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

const bare = (v) => String(v ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const groups = (v) => (String(v).match(/\d+/g) || []).map(Number);
/** 24 hours in minutes, or null: "1:30 PM" and "13:30" are one time. */
const minutes = (v) => {
  const m = /^\s*(\d{1,2})[:.](\d{2})\s*([ap])?\.?m?\.?\s*$/i.exec(v);
  return m ? ((+m[1] % 12) + (m[3] ? (/p/i.test(m[3]) ? 12 : 0) : +m[1] >= 12 ? 12 : 0)) * 60 + +m[2] : null;
};
/** The day of the year, whatever the year: "May 5" says none. */
const day = (v) => {
  const t = /[a-z]{3}/i.test(v) || /\d[/.-]\d/.test(v) ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? null : `${new Date(t).getMonth()}/${new Date(t).getDate()}`;
};

/** How many letters of a long text a box has kept, when it holds only the beginning of it. 0 when it does not look like that. */
function kept(now, text, more) {
  const a = String(now ?? '').replace(/\s+/g, ' ').trim(), b = String(text).replace(/\s+/g, ' ').trim();
  return !more && a.length > 20 && b.length - a.length > 3 && b.startsWith(a) ? a.length : 0;
}

/** "3.5", "3,50" and "€ 3.50" as 3.5; null for what is no plain amount. */
const amount = (v) => {
  const m = /^[^\d\p{L}-]*(-?\d{1,3}(?:[.,' ]\d{3})+|-?\d+)(?:[.,](\d{1,2}))?[^\d\p{L}]*(?:\p{L}{1,4})?$/u.exec(String(v ?? '').trim());
  return m ? { n: Number(`${m[1].replace(/[.,' ]/g, '')}.${m[2] || 0}`), cents: !!m[2] } : null;
};

/** Whether a box holds what was put in, though it may have written it its own way: spaces, a currency, a date the other way round. */
function holds(now, text) {
  const a = bare(now), b = bare(text), [is, was] = [amount(now), amount(text)];
  if (is && was && is.n === was.n) return true;
  if (is && was?.cents && !is.cents) return false; // 3.5 hours have become 35
  // “Ottawa, Ontario” holds Ottawa, and “120” does not hold 12.
  const whole = !/\d/.test(b) || b.replace(/\D/g, '').length > 6 || groups(text).every((n) => groups(now).includes(n));
  if (a === b || (b.length > 1 && whole && a.includes(b))) return true;
  if (!a || !b) return false;
  const [x, y] = [groups(now), groups(text)];
  if (y.length > 1 && !/\p{L}{3}/u.test(text) && y.every((n) => x.includes(n))) return true;
  if (y.length && Number.parseFloat(String(now).replace(/[^\d.-]/g, '')) === Number.parseFloat(String(text).replace(/[^\d.-]/g, '')) && !/\p{L}{3}/u.test(`${now}${text}`)) return true;
  return (minutes(now) !== null && minutes(now) === minutes(text)) || (day(now) !== null && day(now) === day(text));
}

const said = (names, button) => `${names.slice(0, 4).map((n) => `“${short(n, 30)}”`).join(', ')} ${names.length > 1 ? 'were' : 'was'} filled in, and “${short(button, 40)}” is there and has not been pressed since`;

class Unsaved {
  constructor() {
    this.clear();
    this.told = new Set();
    this.warned = new Set();
    this.takers = new Set(); // buttons that have taken a form in this job
    this.used = new Set(); // whatever has been pressed in it
    this.pressed = []; // { verb, rest, window }: "Renew A", "Renew B"
  }

  clear() {
    this.fields = [];
    this.picks = [];
  }

  /** A box has been filled in or ticked. @param name what Windows calls it */
  set(bob, name, cmd) {
    if (cmd.enter || !name || SEEKS.test(name)) return;
    const window = String(bob.input.foreground());
    this.fields = [...this.fields.filter((f) => f.name !== name || f.window !== window), { name, text: cmd.text, cmd, window, at: Date.now() }].slice(-40);
  }

  /** After a command that worked. @param hit what was pressed, when that is known */
  did(bob, cmd, hit) {
    if (cmd.op === 'set') return void (cmd.enter && this.clear());
    if (cmd.op === 'key') return void (cmd.combos.some((c) => /^(?:enter|ctrl\+s|ctrl\+enter|esc)$/.test(c.join('+'))) && this.clear());
    if (cmd.op === 'type') return void (/\n$/.test(cmd.text) && this.clear());
    if (cmd.op !== 'press' && cmd.op !== 'click') return;
    const name = hit?.name || cmd.names?.[0] || cmd.label || '', m = /^(\S+) (.+)$/.exec(plain(name)), window = String(bob.input.foreground());
    if (m) this.pressed = [...this.pressed.slice(-30), { verb: m[1], rest: m[2], window }];
    this.used.add(plain(name));
    if (TAKEN.test(name) || OFF.test(name)) {
      if (this.fields.length && !OFF.test(name)) this.takers.add(plain(name)), (this.sent = this.fields);
      if (GOES_ON.test(name.trim())) this.led = this.onward = window; // and the page after it may end in a “Confirm change” of its own
      return this.clear();
    }
    this.led = window;
    if (name && CHOICES.has(hit?.type)) this.picks = [...this.picks.slice(-20), { name, window }];
  }

  /** The last press has come to nothing, as the page had signed them out: what was in the boxes is open again, and so goes in again before the next one. */
  untaken() {
    if (this.sent && !this.fields.length) this.fields = this.sent.map((f) => ({ ...f, at: Date.now(), lost: true }));
    this.sent = null;
  }

  /**
   * Before the press that sends it all off: which boxes no longer hold what was put in.
   * @returns [{ name, text, cmd, now }]; what the user has touched since is theirs
   */
  async changed(bob) {
    const id = String(bob.input.foreground()), hands = Date.now() - (bob.input.userIdleFor?.() ?? Infinity);
    const mine = this.fields.filter((f) => f.window === id && (f.lost || !(hands > f.at))); // to sign in they have typed something themselves
    if (!mine.length) return [];
    const list = await Promise.resolve(bob.uia.outline?.(bob.input.foreground(), { patience: 500 })).catch(() => null), out = [];
    for (const f of mine) {
      const same = (list?.items || []).filter((r) => BOXES.has(r.type) && !r.password && plain(r.name) === plain(f.name));
      if (same.length !== 1) continue; // gone with its page, or nobody knows which of them it was
      const [r] = same, ticks = r.type === CHECK || r.type === RADIO, now = ticks ? r.on : r.value ?? (f.lost && !r.more ? '' : undefined);
      if (f.lost && !ticks && now && hands > f.at) continue; // it is not empty, so that is theirs
      if (now === undefined || now === null) continue;
      // Of a long text only this much is certain: whether the box has cut it short.
      const first = ticks ? 0 : kept(now, f.text, r.more);
      if (first) out.push({ ...f, now, cut: `“${short(f.name, 40)}” has taken only the first ${first} of ${f.text.length} letters and ends with “…${now.trim().slice(-30)}”` });
      if (first || f.text.length > LONG) continue;
      if (ticks ? now === !/^(?:off|no|false|unchecked)$/i.test(f.text.trim()) : holds(now, f.text)) continue;
      out.push({ ...f, now: ticks ? (now ? 'on' : 'off') : now });
    }
    return out;
  }

  /**
   * The same, and puts right what has changed. Where a box will not keep it, nothing is pressed and he is told, once: a box
   * may write things in a way that nobody here knows.
   * @param fill (cmd) fills in one box
   */
  async readBack(bob, batch, name, fill) {
    if (this.busy || !(TAKEN.test(name) || ASKS.test(name)) || !this.fields.length) return;
    const odd = (await this.changed(bob)).filter((f) => !this.warned.has(`${f.name}=${f.now}`));
    if (!odd.length) return;
    this.busy = true;
    try {
      for (const f of odd) if (!f.cut) await fill(f.cmd);
    } finally {
      this.busy = false;
    }
    const left = await this.changed(bob), says = (f) => f.cut ? `${f.cut}, so the rest of it is missing: put in a shorter one that is complete` : `“${short(f.name, 40)}” reads “${short(f.now || 'nothing', 60)}” and not “${short(f.text || 'nothing', 60)}”`;
    if (left.length) {
      left.forEach((f) => this.warned.add(`${f.name}=${f.now}`));
      throw Object.assign(new Error(`“${short(name, 40)}” was not pressed: ${left.map(says).join(', ')}${left.every((f) => f.cut) ? '.' : ', although that was put in. If that means the same, press it again; otherwise put it right first.'}`), { pushedBack: true });
    }
    batch.notes.push(`${odd.map((f) => `“${short(f.name, 40)}” had gone back to “${short(f.now || 'nothing', 60)}”`).join(' and ')}, so I put in ${odd.map((f) => `“${short(f.text, 60)}”`).join(' and ')} again before “${short(name, 40)}”.`);
  }

  /** A long text of which a box has kept the beginning only, before "done". @returns a sentence without a full stop, or '' */
  async cut(bob, words) {
    if (!this.fields.some((f) => f.text.length > 60) || this.told.has('cut') || /\b(?:cut|shorte\w*|first \d+|limit|room|too long)\b/i.test(words)) return '';
    const [f] = (await this.changed(bob)).filter((x) => x.cut && !this.warned.has(`${x.name}=${x.now}`));
    if (!f) return '';
    this.told.add('cut');
    this.warned.add(`${f.name}=${f.now}`);
    return f.cut;
  }

  /** Which of the boxes that he has been told of still read something else than what was put in. */
  async odd(bob) {
    return this.warned.size ? (await this.changed(bob)).filter((f) => this.warned.has(`${f.name}=${f.now}`)) : [];
  }

  /**
   * Before "done": what plainly has not been taken.
   * @param words what he is about to say  @param wish what they asked for, in all their words
   * @returns a sentence without a full stop, or ''
   */
  async open(bob, words, wish) {
    const id = String(bob.input.foreground()), here = (l) => l.filter((f) => f.window === id);
    const fields = here(this.fields), picks = here(this.picks), pressed = here(this.pressed);
    const says = words.replace(/[‘’]/g, "'"), asked = wish.replace(/[‘’]/g, "'");
    const onlyPays = PAYS.test(asked) && fields.length > 0; // "it waits at the payment page for you", and he is still two pages before that
    const owns = OPEN.test(says) && !onlyPays; // of a form it says enough; of three books it may be about just one
    this.still = ''; // told before, and it is so yet: a box with a “Cancel” does not take anything by itself as a page may, so that goes to the user with his “done”
    if ((owns && pressed.length < 2) || this.told.size > 2 || !(fields.length || picks.length || pressed.length > 1 || this.led === id)) return '';
    // After a mere press there is seldom anything to find, and a page with thousands of things must not hold up the "done" for it.
    const patience = fields.length || picks.length || pressed.length > 1 || this.onward === id ? 500 : 180;
    const outline = () => Promise.resolve(bob.uia.outline?.(bob.input.foreground(), { patience })).catch(() => null), names = (l) => (l?.items || []).map((r) => r.name).join('\n');
    let list = await outline();
    // “Continue” has only just been pressed: the page after it is the one that counts, and that takes a moment to come.
    // A lone “Next” belongs to a slide show as often as to a form, and there nobody should wait for a page that is there already.
    const p = bob.pressed, form = fields.length || picks.length || pressed.length > 1, was = form && this.onward === id && p && GOES_ON.test(p.hit?.name || '') ? names(p.list) : '';
    while (was && list && names(list) === was && Date.now() - p.at < ARRIVES_MS) {
      await sleep(150);
      list = await outline();
    }
    const items = list?.items || [], lies = items.some((r) => r.front), top = items.filter((r) => !lies || r.front), program = PROGRAMS.has(appOf(bob.front()));
    const there = (n) => top.some((r) => plain(r.name) === plain(n));
    const inBox = () => lies && top.some((r) => r.type === BUTTON && OFF.test(r.name));
    const sure = fields.length > 0 && CLAIMS.test(says) && !OPEN.test(says); // told of the button, he says once more that it is changed
    const once = (key, text, firm = false) => (this.told.has(key) ? ((inBox() || sure || firm) && (this.still = text), '') : (this.told.add(key), text));
    const mine = [...new Set(fields.filter((f) => there(f.name)).map((f) => f.name))], chosen = picks.filter((p) => there(p.name));
    if (owns) return this.leftOver(pressed, top, says, asked, once);
    const holds = HOLDS.test(asked), going = this.led === id && !program;
    if (holds && onlyPays && mine.length) {
      const on = top.find((r) => r.type === BUTTON && !r.off && ONWARD.test(r.name)), text = on && once(`button ${on.name}`, said(mine, on.name));
      if (text) return text;
    }
    // A box with a "Cancel" in which something was put in or chosen, and still there: whatever its other button is called, it takes that.
    const cancel = inBox(), other = cancel && top.filter((r) => r.type === BUTTON && !r.off && !OFF.test(r.name) && !ASIDE.test(r.name) && !this.used.has(plain(r.name)));
    if (!holds && other.length === 1 && (mine.length || chosen.length)) {
      const text = once(`button ${other[0].name}`, mine.length ? said(mine, other[0].name) : `“${short(chosen.at(-1).name, 40)}” was chosen, and “${short(other[0].name, 40)}” is there and has not been pressed`);
      if (text) return text;
    }
    if (!holds && (!program || lies) && (mine.length || chosen.length || going)) {
      const verb = (n) => SENDS.exec(n)?.[1].toLowerCase().split(' ').at(-1);
      const takes = (r) => (mine.length ? TAKES.test(r.name) || this.takers.has(plain(r.name)) : chosen.length ? PLAINLY.test(r.name) : LAST.test(r.name) && !this.used.has(plain(r.name))), sends = (r) => verb(r.name) && new RegExp(`\\b${verb(r.name)}`, 'i').test(asked) && !/\bdraft\b/i.test(`${asked} ${says}`);
      const b = top.find((r) => r.type === BUTTON && !r.off && !ASIDE.test(r.name) && (takes(r) || ((mine.length || chosen.length) && sends(r))));
      const text = b && once(`button ${b.name}`, mine.length ? said(mine, b.name) : `${chosen.length ? `“${short(chosen.at(-1).name, 40)}” was chosen, and ` : ''}“${short(b.name, 40)}” is there and has not been pressed`, !mine.length && !chosen.length && this.onward === id);
      if (text) return text;
    }
    // A long form has its Save at the end, and what is out of view is in no list.
    if (!holds && !program && !lies && fields.length) {
      const b = await this.further(bob), all = [...new Set(fields.map((f) => f.name))], text = b && once(`button ${b.name}`, said(all, b.name).replace('is there and', 'is further down and'));
      if (text) return text;
    }
    return this.leftOver(pressed, top, says, asked, once);
  }

  /** The button that takes the form, where one has to scroll to get to it. */
  async further(bob) {
    for (const names of [WHOLE, ROOTS]) {
      const hit = await Promise.resolve(bob.uia.find?.(bob.input.foreground(), names, { exact: names === WHOLE, types: new Set([BUTTON]) })).catch(() => null);
      if (hit?.name && !hit.off && hit.grey !== true && TAKES.test(hit.name) && !ASIDE.test(hit.name) && !this.used.has(plain(hit.name))) return hit;
    }
    return null;
  }

  /** "Renew all three": two of the same buttons were pressed and a third is still there. */
  leftOver(pressed, items, words, wish, once) {
    const verb = pressed.at(-1)?.verb, own = pressed.filter((p) => p.verb === verb), many = SEVERAL.exec(wish)?.[0].toLowerCase();
    const times = new Set(own.map((p) => p.rest));
    if (!DEEDS.test(verb || '') || times.size < 2 || !many || BUT.test(wish) || times.size >= (NUMBERS[many] || Number(many) || Infinity)) return '';
    // “Circe could not be renewed” says so itself. “Circe is renewed” does not, when nobody has pressed for it.
    const owned = (n) => words.toLowerCase().split(/[.;!?](?:\s|$)|, (?:but|and|while) /).some((s) => s.includes(n) && (OPEN.test(s) || /\b(?:not|no|left (?:out|as)|only|except|already)\b/.test(s)));
    const left = items.filter((r) => r.type === BUTTON && !r.off).map((r) => [r.name, /^(\S+) (.+)$/.exec(plain(r.name))]).filter(([, m]) => m && m[1] === verb && !times.has(m[2])).filter(([, m]) => !owned(m[2]));
    if (!left.length || left.length > 3) return ''; // with many of them it is a list that he was to choose from
    return once(`left ${left.map(([n]) => n).join()}`, `${[...times].length} of these were pressed, and ${left.map(([n]) => `“${short(n, 40)}”`).join(' and ')} ${left.length > 1 ? 'are' : 'is'} still there`);
  }

  /** For somebody who looks over the work: what stands in the boxes and has not been taken. */
  facts(bob) {
    const mine = this.fields.filter((f) => f.window === String(bob.input.foreground()));
    return mine.length ? `Filled in and not saved or sent since, as far as is known: ${mine.slice(-10).map((f) => `“${short(f.name, 30)}”`).join(', ')}` : '';
  }
}

module.exports = { Unsaved, amount, holds, CHOICES, DEEDS };
