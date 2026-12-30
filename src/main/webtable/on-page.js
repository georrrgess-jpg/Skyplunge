'use strict';
// Runs inside a page of the background browser, apart from the page's own scripts: finds the list on it, says which values
// one entry has, and reads the entries by a recipe. It looks, scrolls and presses "next" or "show more", and nothing else.
// The whole function travels into the page, so it uses nothing from outside itself.

function listOnPage(req) {
  const clean = (s) => String(s ?? '').replace(/[\u00ad\u200b-\u200f\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  const STATE = /^(?:odd|even|first|last|active|selected|current|hover|focus|open|closed|visible|show|hidden|new|sale|featured|promo|highlight(?:ed)?|sponsored|js-.*|is-.*|has-.*|ng-.*|v-.*|col-.*|row-.*|w-\d.*|h-\d.*|p[xytrbl]?-\d.*|m[xytrbl]?-\d.*|css-.*|sc-.*)$/i;
  const wild = (c) => STATE.test(c) || /\d{3,}|^[a-z]{1,2}\d|[A-Za-z]\d[A-Za-z]\d|__[A-Za-z\d]{5,}$|[^\w-]/.test(c) || c.length > 40;
  const classes = (el) => [...el.classList].filter((c) => !wild(c));
  const seen = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (!el.checkVisibility || el.checkVisibility({ checkVisibilityCSS: true })); };
  const SKIP = 'script,style,template,noscript,svg,iframe,select,option,input,textarea,canvas,video,audio';
  const step = (el) => el.tagName.toLowerCase() + classes(el).slice(0, 2).map((c) => '.' + CSS.escape(c)).join('');
  // Inside an entry a <p> without a class is not the <p class=by> beside it.
  const bare = (el) => step(el) + (el.hasAttribute('class') ? '' : ':not([class])');
  /** @param most so many letters are enough: a long list is looked at again and again while it grows */
  const textOf = (el, most = Infinity) => {
    if (!el) return '';
    if (el.nodeType === Node.TEXT_NODE) return clean(el.data);
    let out = '';
    const add = (t) => (out += out && !out.endsWith(' ') ? t : t.trimStart());
    const walk = (n) => {
      for (const c of n.childNodes) {
        if (out.length > most) return;
        if (c.nodeType === Node.TEXT_NODE) add(c.data.replace(/\s+/g, ' '));
        else if (c.nodeType === Node.ELEMENT_NODE && !c.matches(SKIP) && !c.hidden && c.getAttribute('aria-hidden') !== 'true') {
          const apart = c.matches('br,p,div,li,dd,dt,td,th,h1,h2,h3,h4,h5,h6,tr');
          if (apart) add(' ');
          walk(c);
          if (apart) add(' ');
        }
      }
    };
    walk(el);
    return clean(out);
  };
  const href = (el) => { if (!el?.hasAttribute('href')) return ''; try { const u = new URL(el.getAttribute('href'), location.href); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
  const all = (css, root = document) => { try { return [...root.querySelectorAll(css)]; } catch { return []; } };

  // --- one entry -----------------------------------------------------------------------------------------------
  // An entry is one element, or a head with what follows it up to the next head: then it is a list of elements.
  const partsOf = (entry) => (Array.isArray(entry) ? entry : [entry]);
  function entriesOf({ css, until, skip }) {
    const heads = all(css);
    if (!until) return heads.filter((el) => (!skip || !el.matches(skip)) && textOf(el, 0));
    return heads.map((head) => { const list = [head]; for (let n = head.nextElementSibling; n && !n.matches(css.split(' > ').pop()) && !n.matches('h1,h2') ; n = n.nextElementSibling) list.push(n); return list; });
  }
  const inside = (entry, css) => {
    if (css === ':scope') return partsOf(entry).slice(0, 1);
    if (!Array.isArray(entry)) return all(':scope > ' + css, entry);
    // Several elements in a row: the first step is one of them, the rest stands inside it.
    const [first, ...rest] = css.split(' > ');
    return entry.filter((el) => el.matches(first)).flatMap((el) => (rest.length ? all(':scope > ' + rest.join(' > '), el) : [el]));
  };
  const LABEL = /^([\p{L}][\p{L}\d .&/'’-]{1,28}?)\s?[:：]\s+?(\S.*)$|^([\p{L}][\p{L}\d .&/'’-]{1,28}?)[:：]\s*(\S.*)$/u;
  /** "Price: 12 €" and "<b>Price</b> 12 €": the name and the value. */
  function labelled(el) {
    const text = textOf(el), first = [...el.childNodes].find((n) => n.nodeType === Node.ELEMENT_NODE || clean(n.data));
    if (first?.nodeType === Node.ELEMENT_NODE && first.matches('b,strong,dt,th,label,[class*=label],[class*=key],[class*=caption]')) {
      const name = textOf(first).replace(/\s*[:：]$/, ''), rest = clean(text.slice(textOf(first).length)).replace(/^[:：]\s*/, '');
      if (name && rest && name.length < 32 && el.childElementCount < 6) return [name, rest];
    }
    const m = LABEL.exec(text);
    if (!m || /^\d+$/.test(m[1] || m[3]) || /^https?$/i.test(m[1] || m[3]) || (el.childElementCount > 5)) return null;
    return [m[1] || m[3], m[2] || m[4]];
  }

  /** The words that stand loose beside the elements, without the dash or dot between them. */
  const loose = (nodes) => clean(nodes.filter((c) => c.nodeType === Node.TEXT_NODE).map((c) => c.data).join(' ')).replace(/^[\s–—\-·•|,:/]+|[\s–—\-·•|,:/]+$/g, '');
  /** Every value in one entry: Map key -> { at, take, value, tag, words }. The key is the same in all entries. */
  function cells(entry) {
    const out = new Map(), roots = partsOf(entry);
    const put = (key, one) => { if (!out.has(key)) out.set(key, one); };
    function visit(el, path, root) {
      if (el.matches(SKIP) || el.hidden) return;
      const css = el === root && !Array.isArray(entry) ? '' : path ? `${path} > ${bare(el)}` : bare(el);
      const kids = [...el.children].filter((c) => !c.matches(SKIP) && !c.hidden), own = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && clean(n.data));
      const alone = el !== root && el.parentElement !== root && el.parentElement?.childElementCount === 1 ? el.parentElement : null; // <h3 class=title><a>: the name is on the outside
      const words = [...(alone ? [alone.getAttribute('itemprop'), ...alone.classList] : []), el.getAttribute('itemprop'), ...el.classList, el.getAttribute('data-label'), el.getAttribute('data-title'), el.getAttribute('aria-label')].filter(Boolean).join(' ');
      const n = css ? Math.max(0, inside(entry, css).indexOf(el)) : 0, at = css ? { css, n } : { css: ':scope', n: 0 };
      if (el.matches('a[href]') && href(el) && !/^(?:#|mailto:|tel:)/.test(el.getAttribute('href'))) put(`${css}|${n}|link`, { at, take: 'link', value: href(el), tag: 'a', words, near: textOf(el) });
      if (el.matches('time[datetime]')) put(`${css}|${n}|date`, { at, take: 'date', value: el.getAttribute('datetime'), tag: 'time', words });
      if (el.matches('img')) {
        const alt = clean(el.alt);
        if (alt) put(`${css}|${n}|alt`, { at, take: 'alt', value: alt, tag: 'img', words });
        if (el.currentSrc || el.src) put(`${css}|${n}|image`, { at, take: 'image', value: el.currentSrc || el.src, tag: 'img', words });
        return;
      }
      // Stars say how many they are in their name.
      const said = !textOf(el) && clean(el.getAttribute('aria-label') || el.title);
      if (said) put(`${css}|${n}|said`, { at, take: 'said', value: said, tag: el.tagName.toLowerCase(), words });
      const label = el !== root || Array.isArray(entry) ? labelled(el) : null;
      if (label && !el.matches('td,th,h1,h2,h3,h4') && !kids.some((k) => labelled(k))) return put(`${css}|=${label[0].toLowerCase()}`, { at: { css, label: label[0] }, take: 'text', value: label[1], label: label[0], tag: el.tagName.toLowerCase(), words });
      const flat = own || !kids.length || kids.every((k) => k.matches('b,i,em,strong,span,sup,sub,small,br,wbr,mark,abbr,u') && !k.children.length && !k.classList.length);
      if (flat && el !== root || (flat && !kids.length)) { const text = textOf(el); if (text) put(`${css}|${n}|text`, { at, take: 'text', value: text, tag: (alone && /^H\d$/.test(alone.tagName) ? alone : el).tagName.toLowerCase(), words, index: el.matches('td,th') ? el.cellIndex : undefined }); if (!kids.some((k) => k.matches('a,time,img,[itemprop]') || k.querySelector('a,time,img,[itemprop]'))) return; }
      kids.forEach((k, i) => {
        // <dt>Price</dt><dd>12</dd>, <th>Price</th><td>12</td>
        if (k.matches('dt,th[scope=row]') && kids[i + 1]?.matches('dd,td')) {
          const name = textOf(k).replace(/\s*[:：]$/, ''), v = kids[i + 1];
          if (name) return put(`pair|=${name.toLowerCase()}`, { at: { pair: name }, take: 'text', value: textOf(v), label: name, tag: 'dd', words: v.className });
        }
        if (k.matches('dd') && kids[i - 1]?.matches('dt')) return;
        visit(k, css, root);
      });
      if (own && el === root && kids.length) { // words beside elements, directly in the entry
        const text = loose([...el.childNodes]);
        if (text && /[\p{L}\d]/u.test(text)) put('|own', { at: { css: ':scope', own: true }, take: 'text', value: text, tag: 'own', words: '' });
      }
    }
    for (const el of roots) visit(el, '', el);
    return out;
  }

  /** One value by the recipe. */
  function value(entry, { at, take, strip }) {
    let el;
    if (at.pair) {
      const dt = partsOf(entry).flatMap((p) => [...(p.matches('dt,th') ? [p] : []), ...all('dt,th', p)]).find((d) => textOf(d).replace(/\s*[:：]$/, '').toLowerCase() === at.pair.toLowerCase());
      return dt ? textOf(dt.nextElementSibling) : '';
    }
    if (at.label !== undefined) {
      for (const p of inside(entry, at.css)) { const l = labelled(p); if (l && l[0].toLowerCase() === at.label.toLowerCase()) return l[1]; }
      return '';
    }
    if (at.own) return loose([...partsOf(entry)[0].childNodes]);
    if (at.cell !== undefined) el = entry.cells && across(entry)[at.cell];
    else el = inside(entry, at.css)[at.n || 0];
    if (!el) return '';
    const out = take === 'link' ? (el.matches('a[href]') ? href(el) : href(el.querySelector('a[href]') || document.createElement('a'))) : take === 'date' ? clean(el.getAttribute('datetime')) : take === 'image' ? el.currentSrc || el.src || '' : take === 'alt' ? clean(el.alt) : take === 'said' ? clean(el.getAttribute('aria-label') || el.title) : textOf(el);
    return strip && out.toLowerCase().startsWith(strip.toLowerCase()) ? clean(out.slice(strip.length)) : out;
  }

  // --- which list ----------------------------------------------------------------------------------------------
  /** A selector for this element that needs no numbers: up to an id, or as far as classes help. */
  function pathOf(el) {
    const parts = [];
    for (let e = el; e && e !== document.body && e !== document.documentElement && parts.length < 5; e = e.parentElement) {
      if (e.id && !/\d{2,}|[^\w-]/.test(e.id)) { parts.unshift('#' + CSS.escape(e.id)); break; }
      parts.unshift(step(e));
    }
    return parts.join(' > ');
  }
  const away = (el) => !!el.closest('nav,footer,[role=navigation],[role=contentinfo],[role=menu],[role=tablist],[role=dialog],.breadcrumb,.breadcrumbs,.pagination,.pager,[class*=pagination],[class*=cookie],[class*=consent]') || (!!el.closest('aside,[role=complementary],header') && !el.closest('main,article,[role=main]'));

  /** "Name, price, stock" in each card: what stands first is always of one kind, what stands second of another. */
  function partsOnly(homes) {
    const some = homes.filter((h) => h.length > 1).slice(0, 40), wide = Math.max(...some.map((h) => h.length));
    if (homes.length > 1 && homes.flat().length < homes.length * 1.5) return true;
    if (some.length < 3 || wide > 12) return false;
    const sign = (e) => { const t = textOf(e); return [e.querySelector('a') ? 'a' : '', /[$€£¥₹]/.test(t) ? '$' : '', /^[^:]{2,24}:\s/.test(t) ? t.split(':')[0] : '', /^\d/.test(t) ? '9' : /\d/.test(t) ? 'x9' : 'x', /^h[1-6]$/i.test(e.tagName) ? 'h' : ''].join(''); };
    const top = (list) => { const n = new Map(); for (const s of list) n.set(s, (n.get(s) || 0) + 1); return Math.max(...n.values()) / list.length; };
    const all_ = top(some.flat().map(sign)), places = Array.from({ length: wide }, (_, i) => some.map((h) => h[i]).filter(Boolean).map(sign));
    return places.reduce((n, p) => n + top(p) * p.length, 0) / some.flat().length - all_ > 0.2;
  }

  // A date that goes across three matches stands in the first of the three rows only. Laid out as one sees it, each row has all of its values.
  const laid = new Map();
  /** The cell at each place of a row, also one that began further up or further left. */
  function across(row) {
    const table = row.closest('table');
    if (!laid.has(table)) {
      const map = new Map(), open = [], rows = [...table.rows];
      rows.forEach((r, y) => {
        const line = [];
        for (let x = 0; x < open.length; x++) if (open[x]?.left > 0 && open[x].part === r.parentElement) line[x] = open[x].cell, open[x].left--; else open[x] = null;
        let x = 0;
        for (const cell of r.cells) {
          while (line[x]) x++;
          const wide = Math.min(cell.colSpan || 1, 200), high = cell.rowSpan === 0 ? rows.length : Math.min(cell.rowSpan || 1, rows.length - y);
          for (let k = 0; k < wide; k++) (line[x + k] = cell), (open[x + k] = high > 1 ? { cell, left: high - 1, part: r.parentElement } : null);
          x += wide;
        }
        map.set(r, line);
      });
      laid.set(table, map);
    }
    return laid.get(table).get(row) || [];
  }
  const several = (r) => new Set(across(r)).size;
  /** As wide as the others, and not one cell across all of them. */
  const fits = (r, usual) => across(r).length === usual && several(r) > usual / 2;
  /** The names of the columns. Two rows of them, "Population" over "2010" and "2020", are put together. */
  function headsOf(table, usual) {
    const rows = [...table.rows], top = [], one = (r) => r.cells.length && [...r.cells].every((c) => c.tagName === 'TH');
    for (const r of rows) { if (r.closest('tfoot') || !textOf(r)) continue; if (!(one(r) || r.closest('thead'))) break; if (several(r) > 1) top.push(r); }
    if (!top.length) { const r = rows.find((x) => one(x) && x.cells.length > 1 && !x.closest('tfoot')); if (r) top.push(r); }
    return Array.from({ length: usual }, (_, i) => {
      const cells_ = [...new Set(top.map((r) => across(r)[i]).filter(Boolean))], last = cells_.at(-1);
      // Under a heading that goes over several columns and has nothing below it, only the first one is sure to be meant.
      if (!last || (last.colSpan > 1 && across(last.parentElement)[i - 1] === last)) return '';
      return cells_.map(textOf).filter(Boolean).join(' ');
    });
  }
  function groups() {
    const out = [], tables = new Set();
    for (const table of all('table')) {
      if (away(table) || !seen(table) || table.querySelector('table')) continue;
      // One table for each day, all built alike, is one list.
      const css = `${pathOf(table)} ${table.tBodies.length ? '> tbody ' : ''}> tr`;
      if (tables.has(css)) continue;
      tables.add(css);
      const body = all(css).filter((r) => r.querySelector('td') && several(r) > 1 && textOf(r)), usual = body.map((r) => across(r).length).sort((a, b) => a - b)[body.length >> 1];
      const good = body.filter((r) => fits(r, usual));
      if (good.length < 3 || usual < 2) continue;
      out.push({ kind: 'table', css: `${css}:has(> td)`, entries: good, table, names: headsOf(table, usual), usual });
    }
    const known = new Set();
    for (const parent of all('body *')) {
      if (parent.childElementCount < 2 || parent.matches('tbody,thead,table,tr,dl,select,p,' + SKIP) || away(parent)) continue;
      const kinds = new Map();
      for (const c of parent.children) {
        if (c.matches(SKIP + ',br,hr')) continue;
        const key = step(c);
        (kinds.get(key) || kinds.set(key, []).get(key)).push(c);
      }
      for (const [key, list] of kinds) {
        const css = `${pathOf(parent)} > ${key}`;
        if (known.has(css)) continue;
        known.add(css);
        // The same list may go on under several heads: all that this selector finds belongs together.
        const every = all(css).filter((e) => !away(e) && seen(e) && textOf(e));
        if (every.length < 3) continue;
        const homes = Map.groupBy(every, (e) => e.parentElement);
        // One in each card is a part of the card. So are several that differ by their place in it.
        if (partsOnly([...homes.values()])) continue;
        if ((list.length >= 3 && list[0].matches('h2,h3,h4,h5,h6,dt')) || (list.length < parent.childElementCount * 0.6 && list[0].matches('div,p,a') && parent.childElementCount >= list.length * 2 && list.length >= 3)) {
          const flat = entriesOf({ css, until: true });
          if (flat.every((e) => e.length > 1)) { out.push({ kind: 'flat', css, until: true, entries: flat }); continue; }
        }
        out.push({ kind: 'cards', css, entries: every });
      }
      // Classes that differ from entry to entry: the tag alone.
      const tags = Map.groupBy([...parent.children].filter((c) => !c.matches(SKIP + ',br,hr')), (c) => c.tagName.toLowerCase());
      for (const [tag, list] of tags) {
        const css = `${pathOf(parent)} > ${tag}`;
        if (known.has(css) || list.length < 3 || new Set(list.map(step)).size < 2) continue;
        known.add(css);
        const every = all(css).filter((e) => !away(e) && seen(e) && textOf(e));
        if (every.length >= 3 && !partsOnly([...Map.groupBy(every, (e) => e.parentElement).values()])) out.push({ kind: 'cards', css, entries: every, loose: true });
      }
    }
    for (const dl of all('dl')) {
      if (away(dl) || !seen(dl)) continue;
      const css = `${pathOf(dl)} > dt`, dts = all(':scope > dt', dl);
      if (dts.length >= 3 && new Set(dts.map(textOf)).size === dts.length && all(pathOf(dl)).length < 3) out.push({ kind: 'flat', css, until: true, entries: entriesOf({ css, until: true }) });
    }
    return out;
  }

  const PRICE = /(?:[$€£¥₹]|\b(?:USD|EUR|GBP|CHF|kr|zł)\b)\s?\d[\d.,']*|\d[\d.,']*\s?(?:[$€£¥₹]|\b(?:USD|EUR|GBP|CHF|kr|zł)\b)/i;
  const MONTH = '(?:jan|feb|mar|mär|apr|may|mai|jun|jul|aug|sep|oct|okt|nov|dec|dez)[a-zä]*';
  const DATE = new RegExp(`\\b\\d{4}-\\d\\d-\\d\\d\\b|\\b\\d{1,2}[./]\\d{1,2}[./]\\d{2,4}\\b|\\b\\d{1,2}(?:st|nd|rd|th|\\.)? ${MONTH}\\b|\\b${MONTH}\\.? \\d{1,2}\\b`, 'i');
  const TIME = /^\s*\d{1,2}[:.]\d{2}(?:\s?(?:am|pm|uhr|h))?(?:\s?[-–]\s?\d{1,2}[:.]\d{2}(?:\s?(?:am|pm|uhr|h))?)?\s*$/i;
  const NAMES = [[/(?:^|[\s_-])(?:price|preis|cost|fee|amount|betrag)(?:$|[\s_-])/i, 'Price'], [/(?:^|[\s_-])(?:title|headline|heading)(?:$|[\s_-])/i, 'Title'], [/(?:^|[\s_-])name(?:$|[\s_-])/i, 'Name'], [/(?:^|[\s_-])(?:date|datum|published|posted|datePublished|startDate)(?:$|[\s_-])/i, 'Date'], [/(?:^|[\s_-])(?:time|zeit|departure|abfahrt)(?:$|[\s_-])/i, 'Time'],
    [/(?:^|[\s_-])(?:author|byline|by|autor|creator)(?:$|[\s_-])/i, 'Author'], [/(?:^|[\s_-])(?:company|employer|firma|hiringOrganization|org(?:anization)?)(?:$|[\s_-])/i, 'Company'], [/(?:^|[\s_-])(?:location|place|city|ort|venue|jobLocation|town)(?:$|[\s_-])/i, 'Place'], [/(?:^|[\s_-])(?:address|adresse|street)(?:$|[\s_-])/i, 'Address'], [/(?:^|[\s_-])(?:phone|tel|telephone|telefon)(?:$|[\s_-])/i, 'Phone'], [/(?:^|[\s_-])(?:e-?mail)(?:$|[\s_-])/i, 'Mail'],
    [/(?:^|[\s_-])(?:rating|stars?|score|bewertung|ratingValue)(?:$|[\s_-])/i, 'Rating'], [/(?:^|[\s_-])(?:reviews?|reviewCount)(?:$|[\s_-])/i, 'Reviews'], [/(?:^|[\s_-])(?:category|kategorie|genre|type|tag|topic)(?:$|[\s_-])/i, 'Category'], [/(?:^|[\s_-])(?:desc(?:ription)?|summary|teaser|excerpt|abstract|snippet|beschreibung)(?:$|[\s_-])/i, 'Description'], [/(?:^|[\s_-])(?:stock|availability|avail|verfügbar\w*)(?:$|[\s_-])/i, 'Availability'],
    [/(?:^|[\s_-])(?:brand|marke|manufacturer)(?:$|[\s_-])/i, 'Brand'], [/(?:^|[\s_-])(?:sku|article|artikel|isbn|model)(?:$|[\s_-])/i, 'Number'], [/(?:^|[\s_-])(?:status|state)(?:$|[\s_-])/i, 'Status'], [/(?:^|[\s_-])(?:salary|gehalt|wage|pay)(?:$|[\s_-])/i, 'Salary'], [/(?:^|[\s_-])(?:team|club|verein)(?:$|[\s_-])/i, 'Team'], [/(?:^|[\s_-])(?:rank|pos(?:ition)?|platz)(?:$|[\s_-])/i, 'Rank'], [/(?:^|[\s_-])(?:line|linie|route)(?:$|[\s_-])/i, 'Line'], [/(?:^|[\s_-])(?:platform|gleis|track)(?:$|[\s_-])/i, 'Platform'], [/(?:^|[\s_-])(?:size|größe)(?:$|[\s_-])/i, 'Size'], [/(?:^|[\s_-])(?:duration|dauer|length)(?:$|[\s_-])/i, 'Duration'], [/(?:^|[\s_-])(?:version)(?:$|[\s_-])/i, 'Version'], [/(?:^|[\s_-])(?:destination|ziel|direction)(?:$|[\s_-])/i, 'Destination'], [/(?:^|[\s_-])(?:level|difficulty)(?:$|[\s_-])/i, 'Level'], [/(?:^|[\s_-])(?:license|licence)(?:$|[\s_-])/i, 'License'], [/(?:^|[\s_-])(?:year|jahr)(?:$|[\s_-])/i, 'Year']];
  const title = (s) => { const t = clean(s).replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s*[:：]$/, ''); return t && t.length < 40 ? t[0].toUpperCase() + t.slice(1) : ''; };
  function named(col, i, first) {
    const { label, words = '', samples, tag, take } = col, most = (re) => samples.filter((s) => re.test(s)).length > samples.length * 0.6;
    if (label) return title(label);
    if (take === 'link') return 'Link';
    if (take === 'image') return 'Picture';
    // The last class says it best: "card__price" more than "card".
    const said = words.replace(/__|--/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2'), hit = NAMES.find(([re]) => re.test(said.split(' ').at(-1)) ) || NAMES.find(([re]) => re.test(said));
    if (hit) return hit[1];
    if (most(PRICE)) return 'Price';
    if (most(TIME)) return 'Time';
    if (take === 'date' || most(DATE) && samples.every((s) => s.length < 40)) return 'Date';
    if (most(/^\d(?:[.,]\d)?\s?(?:\/\s?\d+|out of \d+|stars?|★)/i) || most(/^[★☆⭐]+$/)) return 'Rating';
    if (/^h[1-6]$|^dt$/.test(tag)) return 'Title';
    if (samples.length > 2 && samples.every((s, n) => Number(s.replace(/[.)#]/g, '')) === n + 1)) return 'Rank';
    if (most(/^[-+]?\d+(?:[.,]\d+)?$/)) return 'Number';
    if (most(/^\+?[\d ()/-]{7,18}$/)) return 'Phone';
    const own = clean(said).split(' ').filter((w) => /^[a-z]{3,18}$/i.test(w) && !/^(?:text|label|item|info|content|value|cell|field|wrap(?:per)?|inner|box|left|right|small|big|bold|link|btn|button|span|div|col|main|muted|meta|data)$/i.test(w)).at(-1);
    return own ? title(own) : first ? 'Name' : samples.reduce((n, s) => n + s.length, 0) > samples.length * 60 ? 'Description' : 'Text';
  }

  /** The columns of a list: what each entry has, without what is the same in all of them. */
  function columnsOf(group) {
    const some = group.entries.length > 60 ? group.entries.filter((_, i) => i % Math.ceil(group.entries.length / 60) === 0) : group.entries, by = new Map();
    some.forEach((entry, row) => { for (const [key, c] of cells(entry)) { const it = by.get(key) || by.set(key, { ...c, key, values: [] }).get(key); it.values[row] = c.value; } });
    let list = [...by.values()], n = some.length;
    if (group.kind === 'table') list = Array.from({ length: group.usual }, (_, i) => {
      const values = some.map((r) => textOf(across(r)[i])), link = some.filter((r) => { const a = across(r)[i]?.querySelector('a[href]'); return a && href(a) && !/^#/.test(a.getAttribute('href')); }).length;
      const box = across(some[0])[i];
      return [{ at: { css: 'td', cell: i }, take: 'text', values, tag: 'td', words: `${box?.className || ''} ${box?.dataset.label || ''}`, label: group.names[i] || box?.dataset.label || '', key: 't' + i },
        link > n * 0.5 && { at: { css: 'td', cell: i }, take: 'link', values: some.map((r) => href(across(r)[i]?.querySelector('a[href]') || document.createElement('a'))), tag: 'a', words: '', key: 'l' + i }];
    }).flat().filter(Boolean);
    const out = [];
    for (const c of list) {
      const values = Array.from({ length: n }, (_, i) => c.values[i] || ''), have = values.filter(Boolean), kinds = new Set(have);
      if (!have.length || (kinds.size === 1 && n > 2 && (have.length === n || c.take !== 'text' || have.length < 2) && group.kind !== 'table')) continue; // "Add to cart"
      if (have.length < Math.max(2, n * 0.08) && !c.label) continue;
      if (c.take === 'text' && have.every((v) => !/[\p{L}\d★☆⭐✓✔✗–-]/u.test(v))) continue;
      // The same as another, one level up or down.
      const twin = out.find((o) => (o.take === c.take || c.take === 'alt' || c.take === 'said') && o.values.every((v, i) => v === values[i]));
      if (twin) continue;
      let strip = '';
      if (c.take === 'text' && !c.label && n > 3) { // "from 12 €", "by A. Weber": the words that all of them begin with
        const p = have.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); }), cut = p.match(/^(?:(?:from|by|only|starting (?:at|from)|as low as|since|until|posted(?: on)?|published(?: on)?|platform|line|track|gleis|linie|ab|von|nur|bis|seit|par|dès|desde|por|da|di)[:.]?\s+)+/i)?.[0] || '';
        if (cut && have.every((v) => v.length > cut.length)) strip = cut.trim();
      }
      const shown = strip ? values.map((v) => v && clean(v.slice(strip.length))) : values;
      out.push({ at: c.at, take: c.take, tag: c.tag, words: `${c.words} ${strip}`, label: c.label, values, samples: shown.filter(Boolean).slice(0, 5), fill: have.length / n, unique: kinds.size / have.length, ...(strip && { strip }) });
    }
    // Of several links the first one that differs from entry to entry leads to the entry itself.
    const links = out.filter((c) => c.take === 'link').sort((a, b) => b.unique * b.fill - a.unique * a.fill || 0), lead = links.find((c) => c.unique > 0.9 && c.fill > 0.8) || links[0];
    const used = new Set(), good = out.filter((c) => c.take !== 'link' || c === lead).filter((c) => c.take !== 'date' || !out.some((o) => o.take === 'text' && o.tag === 'time'));
    return good.map((c, i) => {
      let name = named(c, i, c === good.find((o) => o.take === 'text' && !o.label && o.samples.every((v) => /\p{L}{2}/u.test(v)))), k = 2;
      const base = name;
      while (used.has(name.toLowerCase())) name = `${base} ${k++}`;
      used.add(name.toLowerCase());
      return { name, at: c.at, take: c.take, ...(c.strip && { strip: c.strip }), samples: c.samples.map((s) => s.slice(0, 160)), fill: Math.round(c.fill * 100) / 100, unique: Math.round(c.unique * 100) / 100, plain: c.take === 'text' || c.take === 'link' || c.take === 'date' || c.take === 'said' || c.take === 'alt' };
    });
  }

  function find() {
    const main = document.querySelector('main,[role=main],article,#content,#main'), page = Math.max(1, textOf(document.body).length);
    const scored = groups().map((g) => {
      const letters = g.entries.reduce((n, e) => n + partsOf(e).reduce((m, p) => m + p.textContent.length, 0), 0), count = g.entries.length, first = partsOf(g.entries[0])[0];
      const area = g.entries.slice(0, 40).reduce((n, e) => n + partsOf(e).reduce((m, p) => { const r = p.getBoundingClientRect(); return m + r.width * r.height; }, 0), 0);
      return { ...g, letters, rough: Math.log2(count + 1) * Math.sqrt(letters / page) * Math.log10(area + 10) * (main && !main.contains(first) ? 0.5 : 1) * (g.loose ? 0.9 : 1) };
    }).sort((a, b) => b.rough - a.rough).slice(0, 14);
    const lists = [];
    for (const g of scored) {
      const columns = columnsOf(g).filter((c) => c.samples.length);
      const text = columns.filter((c) => c.take === 'text' || c.take === 'said');
      if (!text.length) continue;
      const solid = text.filter((c) => c.fill > 0.5).length, unique = Math.max(...columns.map((c) => c.unique * c.fill));
      // An entry has several values and is not itself a page full of entries.
      g.score = g.rough * (0.5 + Math.min(6, solid) / 4) * (0.4 + unique * 0.6) * (g.kind === 'table' ? 1.25 : 1);
      lists.push({ ...g, columns });
    }
    // A row of a list beats a part of that row, and beats the box round several of them.
    lists.sort((a, b) => b.score - a.score);
    const best = lists[0];
    if (best) {
      const flat = (g) => g.entries.map((e) => partsOf(e)[0]), boxes = best.entries.flatMap(partsOf);
      const deeper = lists.find((g) => g !== best && g.entries.length >= best.entries.length * 2.5 && g.columns.filter((c) => c.take === 'text' && c.fill > 0.6).length >= 2 && flat(g).filter((e) => boxes.some((b) => b !== e && b.contains(e))).length > g.entries.length * 0.9 && g.letters > best.letters * 0.55);
      if (deeper) lists.splice(lists.indexOf(deeper), 1), lists.unshift(deeper);
      else {
        const wider = lists.find((g) => g !== best && g.entries.length === best.entries.length && g.columns.length > best.columns.length && flat(best).every((e, i) => partsOf(g.entries[i]).some((b) => b !== e && b.contains(e))));
        if (wider) lists.splice(lists.indexOf(wider), 1), lists.unshift(wider);
      }
    }
    return lists.slice(0, 4).map(({ kind, css, until, entries, columns, usual }) => ({ kind, entry: { css, ...(until && { until }) }, count: entries.length, columns, ...(usual && { usual }), section: sections(entries) }));
  }
  /** The head above each entry, when there are several: "Monday", "Tuesday". */
  function headOf(el) {
    for (let e = el; e && e !== document.body; e = e.parentElement) for (let p = e.previousElementSibling; p; p = p.previousElementSibling) {
      if (p.tagName === 'TR' && e === el && p.cells.length === 1 && p.cells[0].colSpan > 1) return textOf(p).slice(0, 80); // a row across the table
      if (p.matches('h2,h3,h4,h5,caption,[role=heading]')) return textOf(p).slice(0, 80);
      if (p.matches('h1') || p.querySelector('h1')) return '';
    }
    return '';
  }
  function sections(entries) {
    const names = entries.slice(0, 200).map((e) => headOf(partsOf(e)[0])), kinds = new Set(names.filter(Boolean));
    return kinds.size > 1 && kinds.size <= entries.length / 2 && names.filter(Boolean).length > names.length * 0.8 ? [...kinds].slice(0, 5) : null;
  }

  // --- the next page, and how many there are ---------------------------------------------------------------------
  const NEXT = /^(?:next(?: page| results?)?|older(?: posts| entries)?|forward|weiter|nächste(?: seite)?|vor|suivante?|page suivante|siguiente|próxima?|successiva?|avanti|volgende|nästa|neste)?\s*(?:[»›→>]|⟩|&raquo;)*$/i;
  const MORE = /^(?:(?:load|show|view|see|get) (?:\d+ )?more(?: [\w ]{1,24})?|more (?:results|entries|items|products|jobs|events)|mehr(?: \w+)? (?:laden|anzeigen)|weitere \w+(?: anzeigen| laden)?|voir plus|afficher plus|cargar más|ver más|carica altri)\s*(?:[»›→>↓+▾]|\(\d+\))*$/i;
  const usable = (el) => seen(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true' && !el.closest('[aria-disabled=true],.disabled,[inert]') && !el.closest('form [type=submit]');
  const nameOf = (el) => clean(el.getAttribute('aria-label') || textOf(el, 200) || el.title);
  function next() {
    const rel = document.querySelector('a[rel~=next][href]') || document.querySelector('link[rel~=next][href]');
    if (rel && href(rel) && href(rel) !== location.href && (rel.tagName === 'LINK' || usable(rel))) return { how: 'link', url: href(rel) };
    // What it is called first, and only then whether it can be seen: a long list has thousands of links.
    const called = (el) => { const n = nameOf(el), t = textOf(el, 200); return (n && NEXT.test(n)) || (t && NEXT.test(t)); };
    const pressable = all('a,button,[role=button]').filter((el) => (MORE.test(nameOf(el)) || called(el)) && usable(el)), more = pressable.find((el) => MORE.test(nameOf(el)) && !el.closest('article,li,tr,[class*=card]'));
    const on = pressable.filter(called).filter((el) => !el.closest('[class*=carousel],[class*=slider],[class*=gallery]')).at(-1);
    if (on) {
      const url = on.matches('a[href]') && !/^(?:#|javascript:)/i.test(on.getAttribute('href')) ? href(on) : '';
      if (url && url.split('#')[0] !== location.href.split('#')[0] && new URL(url).origin === location.origin) return { how: 'link', url };
      if (!url) return { how: 'press', name: nameOf(on) };
    }
    if (more) {
      const url = more.matches('a[href]') && !/^(?:#|javascript:)/i.test(more.getAttribute('href')) ? href(more) : '';
      return url && url.split('#')[0] !== location.href.split('#')[0] ? { how: 'link', url } : { how: 'more', name: nameOf(more) };
    }
    // Numbers only: the one after the page that is open.
    for (const bar of all('nav,ul,ol,div,p').filter((b) => b.childElementCount > 1 && b.childElementCount < 25 && [...b.children].filter((c) => /^\d{1,4}$/.test(textOf(c, 20))).length >= 2)) {
      const items = [...bar.children].filter((c) => /^\d{1,4}$/.test(textOf(c))), at = items.findIndex((c) => c.matches('[aria-current],.active,.current,.selected') || c.querySelector('[aria-current],.active,.current,.selected') || !(c.matches('a,button') || c.querySelector('a,button')));
      const to = at >= 0 && items[at + 1]?.matches('a,button') ? items[at + 1] : at >= 0 && items[at + 1]?.querySelector('a,button');
      if (to && usable(to) && Number(textOf(items[at + 1])) === Number(textOf(items[at])) + 1) {
        const url = to.matches('a[href]') && !/^(?:#|javascript:)/i.test(to.getAttribute('href')) ? href(to) : '';
        return url ? { how: 'link', url } : { how: 'press', name: nameOf(to) };
      }
    }
    return { how: 'none' };
  }
  /** "1–20 of 143 results", "143 jobs found": what the page says. */
  function claim(least = 0) {
    const N = '(\\d{1,3}(?:[., ]\\d{3})+|\\d+)', NOUN = '(?:results?|entries|items|products?|jobs?|offers?|listings?|matches|events?|clubs?|members|records?|articles?|books?|recipes?|courses?|vacancies|positions|flats?|trips?|treffer|ergebnisse|einträge|artikel|angebote|stellen|résultats|resultados|risultati)';
    const text = textOf(document.querySelector('main,[role=main]') || document.body, 60000).slice(0, 60000), all_ = textOf(document.body, 80000).slice(0, 80000), num = (s) => Number(s.replace(/[., ]/g, ''));
    for (const t of [text, all_]) for (const re of [new RegExp(`\\b\\d[\\d.,]*\\s?(?:-|–|—|to|bis)\\s?\\d[\\d.,]*\\s(?:of|von|de|di|out of)\\s(?:about |over )?${N}`, 'i'), new RegExp(`\\b(?:of|von|total(?: of)?:?|insgesamt|showing all|all)\\s${N}\\s${NOUN}\\b`, 'i'), new RegExp(`\\b${N}\\s(?:[a-z]+ )?${NOUN}\\b(?!\\s(?:per|each|a) )`, 'i'), new RegExp(`\\b${NOUN}\\s?(?:found)?[:(]\\s?${N}\\b`, 'i')]) {
      const m = re.exec(t), n = m && num(m[1]);
      if (n && n >= least && n < 1e7 && !/(?:19|20)\d\d$/.test(m[1])) return { n, said: clean(m[0]).slice(0, 80) };
    }
    return null;
  }

  // --- what the site is and wants ------------------------------------------------------------------------------------
  const walls = () => {
    const body = textOf(document.body, 6000).slice(0, 6000), short = body.length < 1500;
    if (document.querySelector('iframe[src*="recaptcha/api2/bframe"],iframe[src*="hcaptcha.com/captcha"],#challenge-form,#cf-challenge-running,.cf-turnstile,.g-recaptcha,.h-captcha') && short || (short && /\b(?:verify (?:that )?you are (?:a )?human|are you a robot|checking your browser|unusual traffic|ich bin kein roboter|press (?:and|&) hold)\b/i.test(body))) return 'robot';
    if ([...document.querySelectorAll('input[type=password]')].some(seen) && (short || !document.querySelector('main li, main tr, main article'))) return 'login';
    if (short && /\b(?:(?:log|sign) in to (?:continue|see|view)|please (?:log|sign) in|members only|anmelden, um)\b/i.test(body)) return 'login';
    if (/\b(?:subscribe to (?:continue|read|unlock)|this (?:content|article) is for subscribers|start your subscription|jetzt abonnieren und weiterlesen|remaining free articles)\b/i.test(body) && (short || document.querySelector('[class*=paywall],[id*=paywall]'))) return 'paywall';
    return '';
  };
  /** What the page itself asks of programs. "ROBOTS" is the same name as "robots". */
  function asked() {
    const named_ = (...names) => all('meta[name]').filter((m) => names.includes(clean(m.getAttribute('name')).toLowerCase())).map((m) => clean(m.content));
    return { robots: named_('robots', 'googlebot').join(',').toLowerCase(), tdm: named_('tdm-reservation').join(',') };
  }
  function site() {
    const links = all('a[href]').map((a) => ({ text: textOf(a) || clean(a.getAttribute('aria-label')), url: href(a), file: a.hasAttribute('download') })).filter((l) => l.url);
    const terms = links.filter((l) => /^(?:terms(?: (?:of|and|&) .{2,30})?|(?:general )?(?:terms|conditions) .{0,30}|conditions of use|legal(?: notice)?|user agreement|nutzungsbedingungen|agb|allgemeine geschäftsbedingungen|mentions légales|conditions .{0,30}|aviso legal|condizioni .{0,30})$/i.test(l.text) && new URL(l.url).hostname.split('.').slice(-2).join('.') === location.hostname.split('.').slice(-2).join('.'))
      .sort((a, b) => /legal|agb/i.test(a.text) - /legal|agb/i.test(b.text));
    const offers = [], put = (what, url, text) => { if (!offers.some((o) => o.url === url)) offers.push({ what, url, text: clean(text).slice(0, 80) }); };
    for (const l of links) {
      if (/\.(?:csv|xlsx?|ods|tsv|json|ics)(?:[?#]|$)/i.test(l.url) || /[?&](?:format|output|export)=(?:csv|xlsx?|json|ics)\b/i.test(l.url)) put(/\.ics|=ics/i.test(l.url) ? 'calendar' : 'file', l.url, l.text);
      else if (/^(?:(?:download|export)(?: (?:as|to|the|all|data|list|results|csv|excel|table).{0,30})?|download (?:data|csv|excel)|daten (?:herunterladen|exportieren)|open data)$/i.test(l.text)) put('export', l.url, l.text);
      else if (/^(?:(?:public |rest |developer )?api(?: docs| documentation)?|for developers|developers?)$/i.test(l.text)) put('api', l.url, l.text);
    }
    for (const l of all('link[rel~=alternate][type][href]')) if (/rss|atom|json|csv|calendar/.test(l.type) && !/oembed/.test(l.type)) put(/rss|atom/.test(l.type) ? 'feed' : 'file', href(l), l.title || l.type);
    return { terms: terms[0]?.url || '', offers: offers.slice(0, 8), ...asked(), title: clean(document.title).slice(0, 200), heading: textOf(document.querySelector('h1')).slice(0, 200) };
  }

  /** What stands on the page of one entry: names with values, and what the page says of itself. */
  function fields() {
    const out = [], put = (name, value_, at) => { const n = title(name), v = clean(value_); if (n && v && v.length < 400 && !out.some((f) => f.name.toLowerCase() === n.toLowerCase())) out.push({ name: n, value: v, at }); };
    const body = document.querySelector('main,[role=main],article') || document.body;
    for (const dt of all('dt', body)) if (dt.nextElementSibling?.matches('dd') && !away(dt)) put(textOf(dt), textOf(dt.nextElementSibling), { pair: textOf(dt).replace(/\s*[:：]$/, '') });
    for (const tr of all('tr', body)) if (tr.cells.length === 2 && !away(tr)) put(textOf(tr.cells[0]), textOf(tr.cells[1]), { row: textOf(tr.cells[0]).replace(/\s*[:：]$/, '') });
    for (const el of all('[itemprop]', body)) if (!away(el)) put(el.getAttribute('itemprop'), el.getAttribute('content') || textOf(el), { prop: el.getAttribute('itemprop') });
    for (const el of all('li,p,div,span', body)) { if (out.length > 40) break; if (el.childElementCount > 4 || away(el)) continue; const l = textOf(el).length < 240 && labelled(el); if (l) put(l[0], l[1], { label: l[0] }); }
    for (const el of all('[class*=description],[class*=address],[class*=phone],[class*=price]', body)) if (!away(el) && textOf(el).length < 400) { const hit = NAMES.find(([re]) => re.test(' ' + [...el.classList].join(' ') + ' ')); if (hit && classes(el)[0]) put(hit[1], textOf(el), { css: step(el) }); }
    return out.slice(0, 30);
  }
  function field(at) {
    const norm = (el) => textOf(el).replace(/\s*[:：]$/, '').toLowerCase();
    if (at.pair) { const dt = all('dt').find((d) => norm(d) === at.pair.toLowerCase()); return dt ? textOf(dt.nextElementSibling) : ''; }
    if (at.row) { const tr = all('tr').find((r) => r.cells.length === 2 && norm(r.cells[0]) === at.row.toLowerCase()); return tr ? textOf(tr.cells[1]) : ''; }
    if (at.prop) { const el = document.querySelector(`[itemprop="${CSS.escape(at.prop)}"]`); return el ? clean(el.getAttribute('content') || textOf(el)) : ''; }
    if (at.label) { for (const el of all('li,p,div,span')) { if (el.childElementCount > 4) continue; const l = textOf(el).length < 240 && labelled(el); if (l && l[0].toLowerCase() === at.label.toLowerCase()) return l[1]; } return ''; }
    return at.css ? textOf(document.querySelector(at.css)) : '';
  }

  /** The entries that a recipe means. Reading and counting go by the same ones, or a list seems to have grown that has not. */
  function rowsOf(recipe) {
    const entries = entriesOf(recipe.entry).filter((e) => !away(partsOf(e)[0]));
    return { entries, good: recipe.usual ? entries.filter((r) => r.cells && fits(r, recipe.usual)) : entries };
  }

  const { op } = req, lang = (document.documentElement.lang || '').toLowerCase().slice(0, 2);
  if (op === 'find') return { url: location.href, wall: walls(), lists: find(), next: next(), claim: claim(3), site: site(), lang };
  if (op === 'site') return { url: location.href, wall: walls(), site: site(), text: textOf(document.body).slice(0, 120000) };
  if (op === 'fields') return { url: location.href, wall: walls(), asked: asked(), fields: fields() };
  if (op === 'field') return { url: location.href, wall: walls(), asked: asked(), values: req.at.map(field) };
  if (op === 'read') {
    const { recipe, from = 0, most = 2100, claimed = false } = req, { entries, good } = rowsOf(recipe);
    const rows = good.slice(from, from + most).map((e) => recipe.columns.map((c) => (c.detail ? '' : c.section ? headOf(partsOf(e)[0]) : value(e, c).slice(0, 2000))));
    if (req.brief) return { url: location.href, rows, entries: good.length };
    return { url: location.href, wall: walls(), asked: asked(), rows, entries: good.length, odd: entries.length - good.length - entries.filter((r) => recipe.usual && r.cells && several(r) < 2).length, lang, links: recipe.open ? good.slice(from, from + most).map((e) => value(e, recipe.open)) : [], next: next(), claim: claimed ? null : claim(3) };
  }
  if (op === 'count') return { url: location.href, entries: rowsOf(req.recipe).good.length };
  if (op === 'scroll') { const box = entriesOf(req.entry).at(-1); partsOf(box || document.body).at(-1).scrollIntoView({ block: 'end' }); window.scrollTo(0, document.documentElement.scrollHeight); return { url: location.href }; }
  if (op === 'press') {
    // Only what is still called "next" or "show more" is pressed, and never a button that sends a form.
    const el = all('a,button,[role=button]').filter((b) => nameOf(b) === req.name && (NEXT.test(req.name) || NEXT.test(textOf(b)) || MORE.test(req.name) || /^\d{1,4}$/.test(textOf(b))) && usable(b)).at(-1);
    if (!el) return { url: location.href, pressed: false };
    el.scrollIntoView({ block: 'center' });
    el.click();
    return { url: location.href, pressed: true };
  }
  if (op === 'mark') {
    document.getElementById('bob-one-entry')?.remove();
    const entry = entriesOf(req.entry)[req.n || 0];
    if (!entry) return { ok: false };
    partsOf(entry)[0].scrollIntoView({ block: 'center' });
    const boxes = partsOf(entry).map((p) => p.getBoundingClientRect()).filter((r) => r.width && r.height), x = Math.min(...boxes.map((b) => b.left)), y = Math.min(...boxes.map((b) => b.top)), r = Math.max(...boxes.map((b) => b.right)), b = Math.max(...boxes.map((q) => q.bottom));
    const host = document.createElement('div');
    host.id = 'bob-one-entry';
    host.style.cssText = `all:initial;position:fixed;z-index:2147483647;pointer-events:none;left:${x - 5}px;top:${y - 5}px;width:${r - x + 10}px;height:${b - y + 10}px;border:3px solid #ff9a3d;border-radius:9px;box-sizing:border-box;box-shadow:0 0 0 200vmax rgba(10,14,28,.34)`;
    document.documentElement.append(host);
    return { ok: true, box: { x: x - 5, y: y - 5, w: r - x + 10, h: b - y + 10 }, view: { w: innerWidth, h: innerHeight } };
  }
  if (op === 'unmark') { document.getElementById('bob-one-entry')?.remove(); return { ok: true }; }
  return { error: 'unknown' };
}

/** What is sent into the page: the function and the question, as one expression. */
const code = (request) => `(${listOnPage.toString()})(${JSON.stringify(request).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')})`;

module.exports = { listOnPage, code };
