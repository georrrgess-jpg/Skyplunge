'use strict';
// The boxes of a page or a program. They are filled from the inside, one by one, and read back; what does not take a text
// that way is left and named. Nothing is ever pressed here, so nothing can be sent: this file knows no click and no key.
const { blockedReason } = require('../../paperwork/security');
const { infoOf, typeOf } = require('../match');
const { formOf, back, same } = require('../shape');
const { fold } = require('../labels');
const { offLimits } = require('../../text/selected');
const { isProtected } = require('../../private-view');
const { LIMITS, Trouble } = require('../types');
const { clear, fits, hashOf, shown, noted, struck } = require('./common');

const EDIT = 50004, COMBO = 50003, SPIN = 50016, PAGE = 50030, BOXES = new Set([EDIT, COMBO, SPIN]), WORDS = 50020;
const BROWSER = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc|chromium|iexplore)$/i;
const NOT = /^(?:excel|winword|powerpnt|outlook|olk|onenote\w*|acrord32|acrobat|notepad\w*|wordpad|code|devenv|explorer|cmd|powershell|pwsh|windowsterminal|wt|bob|searchhost|slack|teams|ms-teams|discord|whatsapp\w*|telegram|signal)$/i;
const SEARCH = /^(?:search|find|filter|suchen?|finden|rechercher|chercher|buscar|cerca|zoeken|sok|address and search bar|ask |message)/, PASTED = /captcha|verification code|one.?time|\botp\b|2fa/;
// On an invoice these are ordinary. They still are looked at by the user before they go in.
const ORDINARY = /^(?:(?:your |our )?(?:customer|client|policy|reference|ref) (?:number|no|nr|num|ref|code)|(?:customer|client) (?:ref|reference))$/;
// The same words that a signature or a tax office needs, but here they are an amount or the number of an order.
const PLAIN = /^(?:(?:sales |total )?(?:tax|vat)(?: (?:amount|total))?|(?:purchase )?order (?:number|no|nr|num|date|id)|po (?:number|no|nr))$/;
const OPTIONAL = /\s*\((?:optional|required|pflichtfeld|obligatoire|facultatif|opcional|obligatorio)\)|\s*[*:•]+\s*$/gi, NEED = /\*|\((?:required|pflichtfeld|obligatoire|obligatorio)\)|\brequired\b/i;
const HINT = /^(?:e\.? ?g\.?|z\. ?b\.|ex\.?|for example|example|enter|type|please|bitte)\b|^[dmyjta]{1,4}[./ -][dmyjtag]{1,4}[./ -][dmyjta]{1,4}$|^\W*[\d.,]+\W*$/i;
const MASK = /^\W*[dmyjta]{1,4}\W{1,3}[dmyjtag]{1,4}\W{1,3}[dmyjta]{1,4}\W*$|^[\W_]*$/i; // what a page shows in an empty date box
const ASIDE = 4000, wait = (ms) => new Promise((r) => setTimeout(r, ms));

const key = (label) => fold(clear(label)).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Why a box is only the user's, '' when it is not, and whether it is one to look at twice. */
function whose(label, near = '') {
  const k = key(label);
  if (PASTED.test(k)) return { yours: 'This one is yours to fill in.' };
  if (ORDINARY.test(k)) return { yours: '', doubt: 'Check this number before it goes in.' };
  if (PLAIN.test(k)) return { yours: '' };
  const why = blockedReason(clear(label).slice(0, 1000)) || (/\b(?:card|bank|sign|signature|declaration|payment method|karte|unterschrift)\b/.test(key(near)) ? blockedReason(clear(near).slice(0, 200)) : '');
  return { yours: why ? (/sign/i.test(why) ? 'Only you can sign or declare this.' : 'This one is yours to fill in.') : '' };
}

/** What is written beside or above a box that has no name of its own. */
function beside(box, texts) {
  const left = box.x - box.w / 2, top = box.y - box.h / 2;
  const by = (t) => {
    const right = t.x + t.w / 2, bottom = t.y + t.h / 2, dx = left - right, dy = top - bottom;
    if (Math.abs(t.y - box.y) <= Math.max(6, box.h / 2) && dx > -4 && dx < 320) return dx;
    if (dy > -4 && dy < 44 && t.x - t.w / 2 < box.x + box.w / 2 && right > left - 6) return 40 + dy * 4;
    return Infinity;
  };
  return texts.map((t) => [t, by(t)]).filter(([t, d]) => d < Infinity && clear(t.name).length < 80).sort((a, b) => a[1] - b[1])[0]?.[0].name || '';
}

/** The boxes of an outline as fields: { fields, boxes: Map(key → where it is) } */
function boxesOf(o) {
  const texts = [...(o.notes || []), ...(o.headings || [])].filter((t) => t.name && t.type === WORDS), out = [], boxes = new Map(), names = new Map();
  const mine = o.items.filter((i) => BOXES.has(i.type) && !i.frame && !(i.w < 12 || i.h < 8));
  // The text part of a drop-down list is told as a box of its own inside of it.
  const list = mine.filter((i) => !(i.type === EDIT && mine.some((c) => c !== i && c.type !== EDIT && Math.abs(c.x - i.x) * 2 <= c.w && Math.abs(c.y - i.y) * 2 <= c.h)));
  const label = (i) => { const own = clear(i.name), said = own && !HINT.test(own) ? own : ''; return said || clear(i.rowLabel) || clear(beside(i, texts)) || own; };
  for (const i of list) names.set(key(label(i)), (names.get(key(label(i))) || 0) + 1);
  list.slice(0, LIMITS.fields * 2).forEach((i) => {
    const near = (o.headings || []).filter((h) => h.y < i.y).sort((a, b) => b.y - a.y)[0]?.name || '', first = label(i), said = clear(first.replace(OPTIONAL, ' ')).slice(0, 80);
    if (!said || SEARCH.test(key(said))) return;
    const text = names.get(key(first)) > 1 && near && !key(said).includes(key(near)) ? `${clear(near).slice(0, 40)} ${said}` : said, box = `f${hashOf([key(text), i.type, [...boxes.values()].filter((b) => b.text === text).length]).slice(0, 8)}`;
    boxes.set(box, { text, target: i });
    const { yours, doubt } = i.password ? { yours: 'This one is yours to fill in.' } : whose(text, near), info = infoOf(text), hint = HINT.test(clear(i.name)) ? i.name : '', was = i.password || yours ? '' : clear(i.value);
    const field = typeOf({ key: box, label: text, type: info.type || '', yours, was: was && !MASK.test(was) && was !== first ? was : '', need: NEED.test(first) }, []);
    const inside = /\(([^)]{6,12})\)/.exec(first)?.[1] || '';
    out.push({ ...field, form: { ...field.form, ...formOf([hint, inside, MASK.test(was) ? was : '', field.was].filter(Boolean), field.type) }, ...(doubt && { doubt }) });
  });
  return { fields: out.slice(0, LIMITS.fields), boxes };
}

/** The box that was meant, as it is now: by its name, and among several of that name by its place. */
async function again(uia, hwnd, target) {
  const near = (list) => list.filter((i) => i.type === target.type && (!target.name || clear(i.name) === clear(target.name)) && Math.abs(i.x - target.x) < 12 && Math.abs(i.y - target.y) < 12)[0];
  const one = target.name ? await uia.find(hwnd, [target.name], { exact: true, types: new Set([target.type]) }) : null;
  if (one && !one.many) return one;
  if (one?.many && uia.called) { const hit = near(await uia.called(hwnd, [target.name])); if (hit) return hit; }
  return near((await uia.outline(hwnd, { max: 300, patience: ASIDE, words: true }))?.items || []) || null;
}

module.exports = (ctx) => {
  const { uia, input } = ctx, open = new Map(); // target id → { hwnd, exe, title, boxes }
  const windowOf = (id) => (input.listWindows() || []).find((w) => String(w.id) === String(id)) || null;
  const mayRead = (w) => w && w.title && !w.min && !offLimits(w) && !isProtected(w.id) && !NOT.test(w.exe || '') && !input.ownWindow?.(w.id) && !w.own;
  const nameOf = (w) => clear(BROWSER.test(w.exe || '') ? w.title.replace(/ [-–—] [^-–—]*(?:Chrome|Edge|Firefox|Brave|Opera|Vivaldi|Arc|Chromium|Explorer).*$/i, '').replace(/^\(\d+\) /, '') : w.title).slice(0, 80) || 'the form';
  /** What the window shows, without what comes and goes in its title: "(3)" for new messages and a star for "not saved". */
  const pageOf = (w) => nameOf(w).replace(/^[\s*•●]+|[\s*•●]+$/g, '');
  const addressOf = (page) => clear(page?.value || '').replace(/[?#].*$/, '');
  const look = async (w, patience = ASIDE) => { const o = await uia.outline(w.id, { max: 300, patience, words: true }); return o?.items ? { ...boxesOf(o), page: o.items.find((i) => i.type === PAGE) } : null; };

  /** Whether there is something to fill in. One lonely box is a chat or a search. */
  const isForm = async (w) => { const got = mayRead(w) ? await look(w, 1500).catch(() => null) : null; return !!got && got.fields.filter((f) => !f.yours).length >= 2; };
  async function find(wish, { signal } = {}) {
    const said = wish.to?.name || '', all = (input.listWindows() || []).filter(mayRead).sort((a, b) => !!b.front - !!a.front);
    const named = said ? all.filter((w) => fits(said, nameOf(w))) : [], list = named.length ? named : all, hits = [];
    for (const w of list.slice(0, 6)) {
      signal?.throwIfAborted();
      if (await isForm(w)) hits.push({ id: `form:${w.id}`, kind: 'form', name: nameOf(w) });
      if (hits.length && w.front && !said) break; // the one in front is the one they mean
    }
    return hits;
  }

  async function read(ref) {
    const w = windowOf(ref.id.replace(/^form:/, ''));
    if (!w) throw new Trouble(`“${ref.name}” is closed.`, 'closed');
    if (!mayRead(w)) throw new Trouble('That window is private, so I leave it alone.', 'no-target');
    const got = await look(w);
    if (!got) throw new Trouble('That window doesn’t tell me its boxes at the moment. Try it once more.', 'locked');
    if (!got.fields.length) throw new Trouble('I see no boxes to fill in there.', 'no-target');
    return { w, ...got, stamp: hashOf([String(w.id), w.exe || '', pageOf(w), addressOf(got.page), got.fields.map((f) => [f.key, f.label, !!f.yours])]) };
  }
  async function target(ref) {
    const { w, fields, boxes, stamp } = await read(ref);
    open.set(ref.id, { hwnd: w.id, exe: w.exe || '', title: w.title, page: pageOf(w), boxes, wrote: [] });
    return { id: ref.id, kind: 'form', name: pageOf(w) || ref.name, place: '', key: `form|${(w.exe || '').toLowerCase()}|${key(nameOf(w)).replace(/\d+/g, '#')}|${hashOf(fields.map((f) => key(f.label))).slice(0, 10)}`, many: false, fields, known: [], stamp, note: 'I don’t press Send. That stays with you.' };
  }

  async function write(t, rows, { signal } = {}) {
    const now = await read({ id: t.id, name: t.name }), it = open.get(t.id);
    // What stands in a box is looked at below; here it is whether it is still the same form.
    if (!it || now.stamp !== t.stamp) throw new Trouble(`“${t.name}” has changed in the meantime.`, 'changed');
    const done = [], left = [];
    let gone = false;
    it.wrote = [];
    const [r] = rows, { hwnd } = it;
    // A page may put it another way, or take it out again a moment later.
    const good = ({ c, field }, value) => clear(value) === clear(c.put) || same(back(value, field), c.value, field.type) || (c.put.length >= 300 && clear(c.put).startsWith(clear(value).slice(0, 280)));
    // The same boxes stand on the next record too. What was agreed is for the one on the card.
    const there = async () => {
      const w = windowOf(hwnd), page = w && pageOf({ ...w, exe: w.exe || it.exe });
      if (!w || page === it.page) return !!w;
      // Many a page puts what is typed into its title, "New contact" becomes "Dana Fox", and is the same one all the same. That
      // counts only when something of his stands in that title and in its box as well, and when every other box still says what he
      // or they have put there. One that has not taken its text says what it said before.
      const named = (x) => clear(w.title).toLowerCase().includes(clear(x.c.put).toLowerCase()), mine = new Map(it.wrote.map((x) => [x.key, x]));
      if (!it.wrote.some(named)) return false;
      for (let i = 0; i < 3; i++) {
        if (i) await wait(150 * i);
        const seen = await look({ id: hwnd, title: w.title }).catch(() => null), says = (key) => seen.boxes.get(key)?.target?.value;
        if (!seen || addressOf(seen.page) !== addressOf(now.page) || seen.fields.length !== now.fields.length) continue;
        const kept = now.fields.every((f) => seen.boxes.has(f.key) && ((mine.has(f.key) && good(mine.get(f.key), says(f.key))) || clear(seen.fields.find((x) => x.key === f.key)?.was) === clear(f.was)));
        if (kept && it.wrote.some((x) => named(x) && good(x, says(x.key)))) { it.page = page; return true; }
      }
      return false;
    };
    it.there = there;
    for (const c of r.cells) {
      if (signal?.aborted) break;
      if (!(await there())) { left.push({ key: c.key, wanted: c.put, found: '' }); continue; }
      const box = now.boxes.get(c.key)?.target, field = t.fields.find((f) => f.key === c.key), was = clear(now.fields.find((f) => f.key === c.key)?.was);
      const missed = (found = '') => left.push({ key: c.key, wanted: c.put, found });
      if (!box || !field || field.yours || field.formula) { missed(); continue; }
      // Somebody has typed there since the card was made.
      if (was !== clear(field.was) && !same(back(was, field), c.value, field.type)) { missed(was); continue; }
      const got = await uia.setIn(hwnd, box, c.put);
      if (!got?.quiet) { missed(got?.password ? '' : was); continue; }
      const step = { op: 'field', win: String(hwnd), exe: it.exe, title: it.title, target: { name: box.name, type: box.type, x: box.x, y: box.y }, before: got.was ?? '', after: c.put };
      noted(ctx, step);
      it.wrote.push({ key: c.key, box, step, c, field });
    }
    for (let i = 0, open_ = [...it.wrote]; i < 3 && open_.length; i++) {
      await wait(i ? 220 : 120);
      // What is in front now is another record: nothing of it is read or put back.
      if (!(await there())) { gone = true; left.push(...open_.map((w) => ({ key: w.key, wanted: w.c.put, found: '' }))); break; }
      const seen = await look({ id: hwnd, title: it.title }).catch(() => null), still = [];
      for (const w of open_) {
        const box = seen?.boxes.get(w.key)?.target || (await again(uia, hwnd, w.box).catch(() => null));
        w.found = clear(box?.value);
        if (good(w, w.found)) {
          done.push(w);
          // The page writes it in its own way, and "undo" compares with what stands there.
          if (box.value !== w.step.after && w.step.after.length < 300) { w.step.after = box.value; struck(ctx, (s) => s === w.step, { after: box.value }); }
        } else still.push(w);
      }
      open_ = still;
      if (i === 2 || !still.length) for (const w of still) {
        left.push({ key: w.key, wanted: w.c.put, found: shown(w.found) });
        // A half that is wrong is worse than an empty box.
        const box = await again(uia, hwnd, w.box).catch(() => null), back_ = box && await uia.setIn(hwnd, box, w.step.before);
        if (back_?.quiet) struck(ctx, (s) => s === w.step);
      }
    }
    it.wrote = done;
    signal?.throwIfAborted();
    const out = [];
    if (done.length) out.push({ id: r.id, at: '', ok: true, wrong: [] });
    if (left.length || !done.length) out.push({ id: r.id, at: '', ok: false, wrong: left });
    const names = left.map((x) => t.fields.find((f) => f.key === x.key)?.label).filter(Boolean);
    return { rows: out, by: 'boxes', ...(gone && { stuck: true }), said: names.length ? `Left for you: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` and ${names.length - 4} more` : ''}.` : '' };
  }

  const has = async () => new Set();
  /** Every box that he filled gets back what stood there before. */
  async function takeOut(t) {
    const it = open.get(t.id);
    if (it?.wrote?.length && !(await it.there())) throw new Trouble('Another page is in front there now.', 'closed');
    for (const w of [...(it?.wrote || [])].reverse()) {
      const box = await again(uia, it.hwnd, w.box);
      if (!box || clear(box.value) !== clear(w.step.after).slice(0, 300)) continue;
      if ((await uia.setIn(it.hwnd, box, w.step.before))?.quiet) struck(ctx, (s) => s === w.step);
    }
    if (it) it.wrote = [];
  }
  const show = async (t) => { const it = open.get(t.id); if (it) await ctx.agent.bring(it.hwnd); };
  return { find, open: target, write, has, takeOut, show, isForm };
};
Object.assign(module.exports, { boxesOf, whose, again });
