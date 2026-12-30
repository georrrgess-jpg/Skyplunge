'use strict';
// What the places of the ring do. Most run here at once; those that Bob has words for already go the way of a typed line, so
// that they ask, are written down and can be undone as ever. What was under the pointer is content and never an instruction.
const { dateOf, dateSaid, amountOf, colourOf, rgbOf, shades } = require('./values');

const no = (message) => Object.assign(new Error(message), { said: true });
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
/** Into a line of his own, where a quote would end it too early. */
const line = (s, n = 200) => cut(flat(s).replace(/["“”<>|]/g, ''), n);
const SIGNS = { USD: '$', EUR: '€', GBP: '£', INR: '₹', JPY: '¥' };
/** 1234.5 as money of that kind, in the way one writes it in this country. */
const money = (n, code, locale) => { try { return new Intl.NumberFormat(locale, code ? { style: 'currency', currency: code } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n); } catch { return `${SIGNS[code] || ''}${n.toFixed(2)}`; } };
const mailTo = ({ to = '', subject = '', body = '' }) => `mailto:${encodeURIComponent(to).replace('%40', '@')}?${[subject && `subject=${encodeURIComponent(subject)}`, body && `body=${encodeURIComponent(cut(body, 1500))}`].filter(Boolean).join('&')}`;
const web = (s) => { const u = /^[a-z][a-z\d+.-]*:/i.test(s) ? s : `https://${s}`; try { const { protocol } = new URL(u); return /^(?:https?|mailto):$/.test(protocol) ? u : ''; } catch { return ''; } };
const mailOf = (s) => /^(?:mailto:)?([^\s@?]+@[^\s@?]+\.[^\s@?]+)/i.exec(s)?.[1] || '';

const TELL = {
  translate: ['Translate the text. If it is already in the language called "into", translate it to "otherwise". Keep its lines. Answer {"text": "..."}.', 900],
  explain: ['Explain the text in plain words, for somebody who is not an expert: what it means and why it matters, in at most 4 sentences. Answer {"text": "..."}.', 500],
  shorter: ['Say the text in at most half as many words, in its own language, and keep every fact that matters. Answer {"text": "..."}.', 700],
  sumtable: ['Tell what this table shows in at most 4 short sentences: what it is about, what stands out, and totals only if they stand there. Answer {"text": "..."}.', 500],
  sumpage: ['Sum up this web page for a busy person in at most 5 short sentences. If it says nothing, say so. Answer {"text": "..."}.', 600],
};

/** Below zero, as banks and bookkeepers write it: "-50", "$-50", "($50)", "($50) USD", "(50) €" */
const owed = (s) => /^[^\d]*[-−(]/.test(s);
/** The numbers in the columns of a table added up. @returns [{ name, sum, n }] */
function totals(rows) {
  const head = rows[0] || [], numeric = (s) => /^[\s$€£¥₹+(−-]*\d[\d.,'’\s]*\)?\s*(?:%|[A-Z]{3}|[$€£¥₹])?\s*\)?$/.test(String(s || '')) && !/%/.test(s);
  const out = [], titled = head.length > 0 && !head.some(numeric);
  for (let c = 0; c < Math.max(0, ...rows.map((r) => r.length)); c++) {
    const cells = rows.slice(titled ? 1 : 0).filter((r) => !/^(?:grand )?(?:total|sum|gesamt|summe|subtotal)\b/i.test(flat(r[0]))).map((r) => flat(r[c])).filter(Boolean), nums = cells.filter(numeric);
    if (nums.length < 2 || nums.length < cells.length * 0.7) continue;
    // Years and numbers that only count up are no amounts.
    const values = nums.map((s) => amountOf(s) || { n: 0, code: '' }), plain = values.map((v, i) => (owed(nums[i]) ? -1 : 1) * Math.abs(v.n));
    if (plain.every((n) => Number.isInteger(n) && n >= 1900 && n <= 2100) || plain.every((n, i) => n === i + 1)) continue;
    const codes = new Set(values.map((v) => v.code).filter(Boolean));
    if (codes.size > 1) continue;
    out.push({ name: titled ? flat(head[c]) : '', sum: Math.round(plain.reduce((a, n) => a + n, 0) * 100) / 100, n: nums.length, code: [...codes][0] || '' });
  }
  return out;
}

class Acts {
  /**
   * @param deps
   *   copy(text, html), aloud(text), think(instructions, payload, max) => JSON, open(url), submit(text) a typed line, draft(text) opens his line with it,
   *   about(thing) opens his line about it, deed(id, files) of ../right-click/deeds.js, files(thing) => paths, snap(thing) => a picture file of what is there,
   *   copyPicture(file), table(thing) => rows, save(rows) => what is to be told of the new Excel file, show(file) opens it, page(url) => { title, text }, approve(question) => whether, front(win),
   *   accent(hex) => how it is taken back, rate({ n, code }, to) => what is to be told, note(text), wordsIn(file), locale, country, languages, now
   */
  constructor(deps) {
    Object.assign(this, deps);
  }

  /**
   * @param thing what the eye saw
   * @returns { word } a word for the middle of the ring, { answer, acts: [{ label, run }] } for a card at the mouse, or {} when it is all to be seen anyway
   */
  async run(id, thing) {
    const fn = this[`do_${id}`];
    if (!fn) throw no('I don’t know that one');
    return (await fn.call(this, thing)) || {};
  }

  /** The words that a step is about. */
  text(t) {
    const s = t.kind === 'text' ? t.text : t.value || t.text || t.name;
    if (!flat(s)) throw no('There are no words there');
    return s;
  }
  told = (text) => ({ answer: text, acts: [{ label: 'Copy', run: async () => (await this.copy(text), 'Copied') }] });
  async thought(what, payload) {
    const [say, max] = TELL[what], got = await this.think(say, payload, max), text = typeof got?.text === 'string' ? got.text.trim().slice(0, 6000) : '';
    if (!text) throw no('I got no answer to that. Try again in a moment');
    return this.told(text);
  }

  // --- words ------------------------------------------------------------------------------------------
  async do_copy(t) { await this.copy(t.kind === 'link' ? t.value.replace(/^mailto:/i, '').replace(/\?.*$/, (q) => (/^mailto:/i.test(t.value) ? '' : q)) : t.kind === 'colour' ? colourOf(t.value) || t.value : this.text(t)); return { word: 'Copied' }; }
  async do_aloud(t) { await this.aloud(cut(this.text(t), 8000)); return {}; }
  do_translate(t) {
    const names = new Intl.DisplayNames(['en'], { type: 'language' }), mine = [...new Set((this.languages?.() || ['en-US']).map((l) => names.of(l.split('-')[0])))], into = mine[0] || 'English';
    return this.thought('translate', { text: cut(this.text(t), 12000), into, otherwise: mine[1] || (into === 'English' ? 'Spanish' : 'English') });
  }
  do_explain(t) { return this.thought('explain', { text: cut(this.text(t), 6000), ...(t.text && t.text !== t.value && { around: cut(t.text, 1000) }) }); }
  do_shorter(t) { return this.thought('shorter', { text: cut(this.text(t), 12000) }); }
  async do_search(t) { await this.open(`https://www.google.com/search?q=${encodeURIComponent(cut(flat(this.text(t)), 300))}`); return {}; }
  async do_note(t) { await this.note(cut(t.kind === 'text' ? t.text.trim() : [t.value, t.text !== t.value && t.text].filter(Boolean).map(flat).join('\n'), 2000)); return { word: 'Noted' }; }
  async do_ask(t) { await this.about(t); return {}; }
  async do_mail(t) {
    // A new mail in their own mail program, with nobody in it yet. They send it, or don't.
    const rows = t.kind === 'table' && (await this.table(t)), body = rows ? rows.map((r) => r.join('\t')).join('\n') : t.kind === 'link' ? `${t.text && t.text !== t.value ? `${t.text}\n` : ''}${t.value}` : t.kind === 'phone' ? [t.text, t.text?.includes(t.value) ? '' : t.value].filter(Boolean).join('\n') : this.text(t);
    await this.open(mailTo({ to: t.kind === 'link' ? mailOf(t.value) : '', body: mailOf(t.value || '') ? '' : body }));
    return {};
  }

  // --- pictures and files -------------------------------------------------------------------------------
  async paths(t) {
    const files = await this.files(t);
    if (files?.length) return files;
    if (t.kind === 'picture') return [await this.snap(t)];
    throw no('I couldn’t find out which file that is. Click on it once and try again');
  }
  async deeds(id, t) { await this.deed(id, await this.paths(t)); return {}; }
  do_smaller(t) { return this.deeds('smaller', t); }
  do_cutout(t) { return this.deeds('cutout', t); }
  do_pdf(t) { return this.deeds('onepdf', t); }
  do_name(t) { return this.deeds('name', t); }
  do_sum(t) { return this.deeds('sum', t); }
  do_zip(t) { return this.deeds('zip', t); }
  async do_words(t) {
    const [file] = await this.paths(t), text = (await this.wordsIn(file)).trim();
    if (!text) return { answer: 'I see no text in that picture.' };
    await this.copy(text);
    return { answer: `Copied the text: “${cut(flat(text), 200)}”` };
  }
  async do_sendfile(t) { await this.about({ ...t, files: await this.paths(t) }, 'Email this file to '); return {}; }
  async do_copypicture(t) { await this.copyPicture(await this.snap(t)); return { word: 'Copied' }; }

  // --- links ----------------------------------------------------------------------------------------------
  link(t) {
    const u = web(t.value);
    if (!u) throw no('I only open web and mail addresses from here, and that is something else');
    return u;
  }
  async do_open(t) { await this.open(mailOf(t.value) ? mailTo({ to: mailOf(t.value) }).replace(/\?$/, '') : this.link(t)); return {}; }
  async do_sumpage(t) {
    if (mailOf(t.value)) throw no('That is a mail address, so there is no page behind it');
    const { title, text } = await this.page(this.link(t));
    if (flat(text).length < 80) throw no('That page gives me no words to read. Open it, and ask me there');
    return this.thought('sumpage', { title, text: cut(text, 30000) });
  }

  // --- dates ----------------------------------------------------------------------------------------------
  date(t) {
    const d = dateOf(t.value, { country: this.country, now: this.now?.() || new Date() });
    if (!d) throw no('I can’t tell which day that is');
    return d;
  }
  /** What the day is about, from the words around it. */
  about_(t) { return line(flat(t.text).replace(t.value, ' ').replace(/^(?:on|at|by|due|until|from|the|am|um)\b|\b(?:on|at|by|due|until|from|the|before|after|am|um|bis)[\s:,.-]*$/gi, ' ').replace(/^[\s:,.;–-]+|[\s:,.;–-]+$/g, ''), 60); }
  async do_calendar(t) {
    const d = this.date(t);
    // Which day “03/04” is depends on the country, so a doubtful one is only written into his line.
    const said = `Add “${this.about_(t) || 'Appointment'}” to my calendar on ${dateSaid(d)}`;
    await (d.unsure ? this.draft(said) : this.submit(said));
    return {};
  }
  async do_remind(t) { const d = this.date(t); await this.draft(`Remind me on ${dateSaid({ ...d, h: d.h ?? 9, min: d.min || 0 })} to `); return {}; }
  days(d) { const n = this.now?.() || new Date(); return Math.round((Date.UTC(d.y, d.m - 1, d.d) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5); }
  weekday(d) { return new Date(Date.UTC(d.y, d.m - 1, d.d)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }); }
  do_until(t) {
    const d = this.date(t), n = this.days(d), said = dateSaid(d, { time: false }), many = (k) => `${k.toLocaleString('en-US')} day${k === 1 ? '' : 's'}`;
    return { answer: n === 0 ? `${said} is today.` : n > 0 ? `${many(n)} until ${said}, a ${this.weekday(d)}.` : `${said} was ${many(-n)} ago, a ${this.weekday(d)}.` };
  }
  do_weekday(t) { const d = this.date(t); return { answer: `${dateSaid(d, { time: false })} ${this.days(d) < 0 ? 'was' : 'is'} a ${this.weekday(d)}.` }; }

  // --- places, numbers ---------------------------------------------------------------------------------------
  async do_map(t) { await this.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(flat(t.value))}`); return {}; }
  async do_route(t) { await this.open(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(flat(t.value))}`); return {}; }
  async do_weather(t) {
    // The town is what stands behind the last comma, without the numbers and the code of the state.
    const parts = flat(t.value).split(/,\s*/), town = parts.slice(1).map((p) => p.replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b|\b\d{4,5}(?:-\d{4})?\b|\b[A-Z]{2}\b(?=\s*$|\s*\d)/g, '').trim()).find((p) => /\p{L}{3}/u.test(p));
    if (!town) throw no('There is no town in that address');
    await this.submit(`Weather in ${line(town, 60)}`);
    return {};
  }
  async do_call(t) {
    const number = flat(t.value).replace(/^00/, '+').replace(/\(0\)/, '').replace(/[^\d+*#]/g, '').replace(/(?!^)\+/g, '');
    if (!(await this.approve(`Call ${line(t.value, 40)} with your phone program?`))) return { answer: 'Okay, I won’t call.' };
    await this.open(`tel:${number}`);
    return {};
  }
  amount(t) {
    const a = amountOf(t.value);
    if (!a) throw no('I can’t read that amount');
    return a;
  }
  async do_convert(t) {
    const a = this.amount(t);
    if (!a.code) return void (await this.draft(`Convert ${a.n} `));
    const home = this.money || 'USD';
    return this.rate(a, a.code === home ? (home === 'USD' ? 'EUR' : 'USD') : home);
  }
  do_percent(t) { const { n, code } = this.amount(t), m = (x) => money(x, code, this.locale); return this.told([10, 15, 20].map((p) => `${p}% of ${m(n)} is ${m((n * p) / 100)}`).join('\n')); }
  do_share(t) { const { n, code } = this.amount(t), m = (x) => money(x, code, this.locale); return this.told([2, 3, 4].map((k) => `${m(n)} between ${k} is ${m(n / k)} each`).join('\n')); }

  // --- tables ----------------------------------------------------------------------------------------------------
  async rows(t) {
    const rows = await this.table(t);
    if (!rows?.length) throw no('I couldn’t make out the rows of that table');
    return rows;
  }
  async do_copytable(t) {
    const rows = await this.rows(t);
    await this.copy(rows.map((r) => r.join('\t')).join('\n'), require('../ocr/find').grid(rows));
    return { answer: `Copied the table: ${rows.length} rows and ${Math.max(...rows.map((r) => r.length))} columns.` };
  }
  async do_excel(t) { return this.save(await this.rows(t)); }
  async do_addup(t) {
    const all = totals(await this.rows(t));
    if (!all.length) return { answer: 'There is no column of numbers in that table.' };
    return this.told(all.map((c) => `${c.name || 'The column'}: ${c.code ? money(c.sum, c.code, this.locale) : c.sum.toLocaleString(this.locale)}`).join('\n'));
  }
  async do_sumtable(t) { return this.thought('sumtable', { table: cut((await this.rows(t)).map((r) => r.join(' | ')).join('\n'), 12000) }); }

  // --- colours -----------------------------------------------------------------------------------------------------
  hex(t) {
    const h = colourOf(t.value);
    if (!h) throw no('I can’t tell which color that is');
    return h;
  }
  async do_rgb(t) { const s = `rgb(${rgbOf(this.hex(t)).join(', ')})`; await this.copy(s); return { word: s }; }
  async do_shades(t) { const all = shades(this.hex(t)).join('\n'); await this.copy(all); return { answer: `Copied five shades: ${all.split('\n').join(', ')}` }; }
  async do_mine(t) { const back = await this.accent(this.hex(t)); return { answer: 'I like it. That’s my color now.', acts: [{ label: 'Back to the old one', run: async () => (await back(), 'As before') }] }; }

  // --- windows and empty space ----------------------------------------------------------------------------------------
  async window(t, said) {
    if (!t.win?.id) throw no('There is no window there');
    if (!(await this.front(t.win))) throw no('Windows didn’t let me take that window');
    await this.submit(said);
    return {};
  }
  do_left(t) { return this.window(t, 'Put this window on the left half'); }
  do_right(t) { return this.window(t, 'Put this window on the right half'); }
  do_other(t) { return this.window(t, 'Move this window to the other screen'); }
  do_top(t) { return this.window(t, 'Keep this window on top'); }
  do_small(t) { return this.window(t, 'Minimize this window'); }
  async do_shot(t) { const file = await this.snap({ ...t, box: null, whole: true }); await this.copyPicture(file); return { answer: 'Took a picture of the window. It’s on your clipboard, and in your Pictures, in “Bob”.', acts: [{ label: 'Open', run: () => this.show(file) }] }; }
  async do_screen() { await this.submit('Take a screenshot'); return {}; }
  async do_desktop() { await this.submit('Show the desktop'); return {}; }
  async do_arrange() { await this.submit('Arrange my windows'); return {}; }
  async do_jot() { await this.draft('Make a note: '); return {}; }
  async do_timer() { await this.draft('Set a timer for '); return {}; }
}

module.exports = { Acts, totals, money, mailTo };
