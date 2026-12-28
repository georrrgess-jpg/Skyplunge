'use strict';
// The recipe of a list, in plain data: what one entry is, where each value is, by what an entry is known again, and how the
// next page is reached. Bob's PC finds the candidates; the model is asked once and only chooses among them by number and
// gives them names, so that nothing it writes ever becomes a selector or an address.

const MOST_COLUMNS = 12;
const clip = (s, n) => (s = String(s ?? '').replace(/\s+/g, ' ').trim(), s.length > n ? s.slice(0, n - 1) + '…' : s);
const plainName = (s) => clip(String(s ?? '').replace(/[\u0000-\u001f<>|=]/g, ' '), 40);

/** Names must differ, or "drop the price" would not say which. */
function unlike(columns) {
  const used = new Set(['source', 'date read']);
  for (const c of columns) {
    let name = c.name || 'Text', n = 2;
    while (used.has(name.toLowerCase())) name = `${c.name || 'Text'} ${n++}`;
    used.add((c.name = name).toLowerCase());
  }
  return columns;
}

/** Every column that could be had: [{ id: 'c1' | 'f1' | 's', name, samples, … }] */
function candidates(found, at = 0) {
  const list = found.lists[at];
  if (!list) return [];
  return [...(list.section ? [{ id: 's', name: 'Section', section: true, take: 'text', samples: list.section, fill: 1, unique: 0 }] : []),
    ...list.columns.map((c, i) => ({ id: 'c' + (i + 1), ...c })),
    ...(found.fields || []).filter((f) => !list.columns.some((c) => c.name.toLowerCase() === f.name.toLowerCase() || c.samples[0] === f.value)).map((f, i) => ({ id: 'f' + (i + 1), name: f.name, detail: f.at, take: 'text', samples: [f.value], fill: 1, unique: 0 }))];
}

/** By what is an entry known again? Its own link, else the fewest columns that tell all of them apart. */
function keyOf(columns) {
  const link = columns.find((c) => c.take === 'link' && c.unique > 0.95 && c.fill > 0.95);
  if (link) return [link.name];
  const own = columns.filter((c) => !c.detail), one = own.filter((c) => c.take === 'text' && c.fill > 0.95 && c.unique > 0.98 && !/^(?:price|rating|points|date|time|description|rank|stock|availability)\b/i.test(c.name));
  if (one.length) return [one[0].name];
  const some = own.filter((c) => !/^(?:price|rating|points|description|reviews|stock|availability|rank)\b/i.test(c.name) && c.take !== 'image').sort((a, b) => b.unique * b.fill - a.unique * a.fill).slice(0, 3);
  return (some.length ? some : own.slice(0, 1)).map((c) => c.name);
}

/** What he suggests by himself, without the model. */
function draft(found, at = 0, { fields = false } = {}) {
  const all = candidates(found, at);
  let pick = all.filter((c) => c.section || (!c.detail && c.take !== 'image' && c.fill >= 0.15) || (fields && c.detail));
  if (pick.length > 8) pick = [...pick].sort((a, b) => (b.take === 'link') - (a.take === 'link') || b.fill * (0.4 + b.unique) - a.fill * (0.4 + a.unique)).slice(0, 8).sort((a, b) => all.indexOf(a) - all.indexOf(b));
  // What one wants to read comes first, the address of it last.
  return make(found, at, pick.sort((a, b) => (a.take === 'link') - (b.take === 'link') || !!a.detail - !!b.detail));
}
const column = (c) => ({ name: plainName(c.name) || 'Text', ...(c.section ? { section: true } : c.detail ? { detail: c.detail } : { at: c.at, take: c.take, ...(c.strip && { strip: c.strip }) }), fill: c.fill, unique: c.unique, sample: clip(c.samples[0], 90) });
function make(found, at, picked, key) {
  const list = found.lists[at], columns = unlike(picked.slice(0, MOST_COLUMNS).map(column)), lead = list.columns.find((c) => c.take === 'link');
  return { v: 1, entry: list.entry, ...(list.usual && { usual: list.usual }), columns, key: key?.length ? key : keyOf(columns), next: { how: found.next.how }, ...(lead && { open: { at: lead.at, take: 'link' } }) };
}

const TEXT = 'You set up a table from a list on a web page. A program has found the repeating entries and gives candidates. Choose the list that the page is about and the columns that a person would want, with short everyday names in the language of the user. Do not choose buttons, badges that never change, pictures, or the same value twice. Use candidates with "f" only when they add something that the entries lack. "key" are the columns by which one entry is known again next week: never a price or a rating. "people" is true when the entries are private persons (members, profiles, contacts), not companies, clubs, products or events. Return {"list":number,"columns":[{"c":"c1","name":"…"}],"key":["c1"],"people":boolean}.';
/** The one question to the model: short examples, no addresses, no whole page. */
function question(found, { wish = '' } = {}) {
  return { instructions: TEXT, payload: {
    title: clip(found.site.title, 120), heading: clip(found.site.heading, 120), ...(wish && { wish: clip(wish, 300) }),
    lists: found.lists.slice(0, 3).map((l, i) => ({ list: i + 1, entries: l.count, candidates: candidates(i ? { ...found, fields: [] } : found, i).slice(0, 26).map((c) => ({ c: c.id, name: c.name, filled: c.fill, examples: c.take === 'link' ? ['(a link)'] : c.take === 'image' ? ['(a picture)'] : c.samples.slice(0, 3).map((s) => clip(s, 70)) })) })),
  } };
}
/** Checks what came back, on the PC. @returns { recipe, at, people } or null when it cannot be used */
function answered(found, said) {
  if (!said || typeof said !== 'object') return null;
  if (said.people === true) return { people: true };
  const at = Number(said.list) - 1;
  if (!found.lists[at] || !Array.isArray(said.columns)) return null;
  const all = candidates(at ? { ...found, fields: [] } : found, at), by = new Map(all.map((c) => [c.id, c])), seen = new Set();
  const picked = said.columns.filter((c) => by.has(c?.c) && !seen.has(c.c) && seen.add(c.c)).map((c) => ({ ...by.get(c.c), id: c.c, name: plainName(c.name) || by.get(c.c).name })).filter((c) => c.take !== 'image');
  if (!picked.some((c) => !c.detail && !c.section)) return null;
  const recipe = make(found, at, picked), key = (Array.isArray(said.key) ? said.key : []).map((id) => picked.findIndex((p) => p.id === id)).filter((i) => i >= 0).map((i) => recipe.columns[i]);
  // Its key only counts where it really tells the entries apart.
  if (key.length && !key.some((c) => c.detail) && (key.length > 1 || key[0].unique > 0.95)) recipe.key = key.map((c) => c.name);
  return { recipe, at, people: false };
}

/** A name as it is said, to a column: "the price", "prices", "phone number". */
function named(columns, said) {
  const plain = (s) => String(s).toLowerCase().replace(/^(?:the|a|an|my|their|its)\s+/, '').replace(/\s+(?:column|field|values?|too|also|as well)$/, '').replace(/[^\p{L}\d]+/gu, ' ').trim(), want = plain(said), stem = (s) => s.replace(/(?:ies)$/, 'y').replace(/s$/, '');
  const LIKE = { cost: 'price', rent: 'price', fee: 'price', telephone: 'phone', 'phone number': 'phone', number: 'phone', city: 'place', town: 'place', location: 'place', where: 'place', employer: 'company', firm: 'company', url: 'link', address: 'address', email: 'mail', 'e mail': 'mail', stars: 'rating', score: 'rating', day: 'date', when: 'date', summary: 'description', text: 'description', stock: 'availability' };
  const tries = [(n) => n === want, (n) => stem(n) === stem(want), (n) => LIKE[want] === n || LIKE[n] === want || (LIKE[n] && LIKE[n] === LIKE[want]), (n) => want.length > 2 && (n.split(' ').includes(want) || want.split(' ').includes(n)), (n) => want.length > 3 && n.startsWith(want)];
  for (const fits of tries) { const hit = columns.find((c) => fits(plain(c.name))); if (hit) return hit; }
  const nth = /^(?:column )?(first|second|third|fourth|fifth|sixth|seventh|eighth|last|\d+)(?:st|nd|rd|th)?(?: column| one)?$/.exec(want);
  if (nth) return nth[1] === 'last' ? columns.at(-1) : columns[(Number(nth[1]) || 'first second third fourth fifth sixth seventh eighth'.split(' ').indexOf(nth[1]) + 1) - 1];
  return null;
}
function add(recipe, found, at, said) {
  const have = new Set(recipe.columns.map((c) => JSON.stringify([c.at, c.take, c.detail, c.section]))), left = candidates(found, at).filter((c) => c.take !== 'image' && !have.has(JSON.stringify([c.at, c.section ? undefined : c.detail ? undefined : c.take, c.detail, c.section])));
  const hit = named(left, said);
  if (!hit || recipe.columns.length >= MOST_COLUMNS) return null;
  recipe.columns = unlike([...recipe.columns, column(hit)]);
  return recipe.columns.at(-1);
}
function drop(recipe, said) {
  const hit = named(recipe.columns, said);
  if (!hit || recipe.columns.length < 2) return null;
  recipe.columns = recipe.columns.filter((c) => c !== hit);
  if (recipe.key.includes(hit.name)) recipe.key = keyOf(recipe.columns);
  return hit;
}
function rename(recipe, said, to) {
  const hit = named(recipe.columns, said), name = plainName(to);
  if (!hit || !name) return null;
  const was = hit.name;
  hit.name = name[0].toUpperCase() + name.slice(1);
  unlike(recipe.columns);
  recipe.key = recipe.key.map((k) => (k === was ? hit.name : k));
  return { was, now: hit.name };
}

// --- mending ---------------------------------------------------------------------------------------------------
const shape = (s) => String(s).replace(/\p{Lu}/gu, 'A').replace(/\p{Ll}+/gu, 'a').replace(/\d+/g, '9').slice(0, 40);
/** The page has a new look: the same columns, looked for in what is found now. What the old rows held helps most.
 *  @param rows those that are there already @returns { recipe, lost: [names] } or null */
function mend(recipe, found, rows = []) {
  let best = null;
  for (let at = 0; at < found.lists.length; at++) {
    const all = candidates(found, at).filter((c) => !c.detail), used = new Set(), lost = [];
    let points = 0;
    const columns = recipe.columns.map((old, i) => {
      if (old.detail) return old;
      const was = rows.map((r) => r[i]).filter(Boolean), kinds = new Map();
      for (const v of was) kinds.set(shape(v), (kinds.get(shape(v)) || 0) + 1);
      const ranked = all.filter((c) => !used.has(c) && !!c.section === !!old.section && (old.section || c.take === old.take)).map((c) => {
        const same = c.samples.filter((s) => was.includes(s)).length / c.samples.length, like = c.samples.reduce((n, s) => n + (kinds.get(shape(s)) || 0), 0) / c.samples.length / Math.max(1, was.length);
        return { c, points: same * 4 + Math.min(1, like * 3) * 1.6 + (c.name.toLowerCase() === old.name.toLowerCase() ? 1.4 : 0) + (c.name === 'Link' && old.take === 'link' ? 2 : 0) };
      }).sort((a, b) => b.points - a.points)[0];
      if (!ranked || ranked.points < 0.7) { lost.push(old.name); return null; }
      used.add(ranked.c);
      points += ranked.points;
      return { ...old, ...(ranked.c.section ? {} : { at: ranked.c.at, take: ranked.c.take, strip: ranked.c.strip }), fill: ranked.c.fill, unique: ranked.c.unique, sample: clip(ranked.c.samples[0], 90) };
    });
    const list = found.lists[at], lead = list.columns.find((c) => c.take === 'link');
    // Every column keeps its place, a lost one stays empty, so that the rows go on fitting.
    if (points && (!best || points > best.points) && lost.length < recipe.columns.length / 2) best = { points, lost, recipe: { ...recipe, entry: list.entry, usual: list.usual, columns: columns.map((c, i) => c || { ...recipe.columns[i], gone: true }), next: { how: found.next.how }, ...(lead && { open: { at: lead.at, take: 'link' } }) } };
  }
  return best && { recipe: JSON.parse(JSON.stringify(best.recipe)), lost: best.lost };
}

/** A recipe from a file is only taken when it is one. */
const sound = (r) => !!r && r.v === 1 && typeof r.entry?.css === 'string' && r.entry.css.length < 600 && Array.isArray(r.columns) && r.columns.length > 0 && r.columns.length <= MOST_COLUMNS && r.columns.every((c) => typeof c?.name === 'string' && (c.section || c.at || c.detail)) && Array.isArray(r.key) && ['link', 'press', 'more', 'scroll', 'none'].includes(r.next?.how);

module.exports = { candidates, draft, question, answered, named, add, drop, rename, mend, keyOf, sound, MOST_COLUMNS, clip };
