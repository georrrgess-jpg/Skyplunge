'use strict';
// Fifty lists as they stand on real sites, built here with a known truth: shops, clubs, results, job offers, timetables and
// more. Names, prices and places are invented; what is copied is the STRUCTURE: tables with and without a head, cards with
// speaking, hashed, utility and no class names, <dl>, heads with loose paragraphs, lists by day, "next", numbers only,
// "load more", endless scrolling, pages that change by script, and values that only stand on the page of the entry.
// 20 are there to tune on, 30 are held out. The two groups share no template.
const http = require('node:http');

const mix = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const TOWNS = ['Aldermoor', 'Brackwell', 'Corsley', 'Dunhaven', 'Eastmere', 'Fernhill', 'Glenbrook', 'Harwick', 'Inverley', 'Kestwick', 'Larkfield', 'Merrow', 'Northby', 'Oakhurst'];
const A = ['Amber', 'Birch', 'Copper', 'Dune', 'Ember', 'Fjord', 'Granite', 'Harbor', 'Indigo', 'Juniper', 'Koala', 'Linden', 'Maple', 'Nimbus', 'Opal', 'Pebble', 'Quartz', 'River', 'Slate', 'Tundra'];
const B = { shop: ['Lamp', 'Kettle', 'Backpack', 'Chair', 'Blanket', 'Speaker', 'Notebook', 'Mug'], club: ['Rowing Club', 'Chess Circle', 'Tennis Club', 'Choir', 'Cycling Union'], result: ['Rovers', 'United', 'Athletic', 'Wanderers', 'Stars'], job: ['Baker', 'Data Analyst', 'Bus Driver', 'Carpenter', 'Nurse', 'Web Developer'], time: ['Central', 'Harbour', 'Airport', 'University', 'Old Town'], book: ['Garden', 'Letters', 'Winter', 'Island', 'Clockmaker'], event: ['Night Market', 'Jazz Evening', 'Book Fair', 'Open Studio'], course: ['Pottery', 'Spanish', 'First Aid', 'Photography'], flat: ['Studio', 'Loft', 'Garden Flat', 'Townhouse'] };
const FIRMS = ['Norvik Foods', 'Tallow & Pine', 'Brightwater Ltd', 'Halden Systems', 'Cobalt Rail', 'Mosswood Care'];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** n invented entries of a kind. Every value differs from page to page as real ones do; some are missing. */
function entries(kind, n, seed) {
  const r = mix(seed), of = (list) => list[Math.floor(r() * list.length)], names = new Set(), out = [];
  const name = () => { for (;;) { const s = `${of(A)} ${of(B[kind] || B.shop)}${names.size > 60 || r() > 0.8 ? ' ' + (2 + Math.floor(r() * 900)) : ''}`; if (!names.has(s)) return names.add(s), s; } };
  let points = 90;
  for (let i = 0; i < n; i++) {
    const day = 1 + Math.floor(r() * 28), month = Math.floor(r() * 12), date = `${day} ${MONTHS[month]} 2027`, iso = `2027-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`, minutes = 300 + i * 11 + Math.floor(r() * 9), hm = `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    const all = { name: name(), price: `${(3 + r() * 240).toFixed(2)} €`, rating: `${(2.5 + r() * 2.5).toFixed(1)}`, stock: r() > 0.3 ? 'In stock' : 'Sold out', brand: of(FIRMS), town: of(TOWNS), sport: of(['Indoor', 'Outdoor', 'Youth', 'Seniors']), phone: `0${100 + Math.floor(r() * 800)} 55${String(Math.floor(r() * 1e4)).padStart(4, '0')}`, company: of(FIRMS), date, iso, time: hm, line: of(['12', '7A', 'S4', '301', 'N2']), platform: String(1 + Math.floor(r() * 9)), rank: String(i + 1), points: String(points -= Math.floor(r() * 3)), wins: String(Math.floor(r() * 30)), author: `${of(A)} Press`, year: String(1950 + Math.floor(r() * 75)), rooms: `${1 + Math.floor(r() * 5)} rooms`, size: `${25 + Math.floor(r() * 130)} m²`, about: `A ${of(['quiet', 'sturdy', 'friendly', 'plain', 'bright'])} choice for ${of(['small', 'busy', 'old', 'new'])} places near ${of(TOWNS)}, and ${of(['easy to reach', 'made to last', 'open to all', 'worth a visit'])}.`, note: r() > 0.6 ? of(['Last places', 'New', 'Ends soon']) : '' };
    out.push({ ...all, id: `${kind}-${i + 1}-${all.name.toLowerCase().replace(/[^a-z\d]+/g, '-')}` });
  }
  return out;
}

// --- the frame round a list: menu, filters, footer, what else a page is full of -----------------------------------------
const frame = (site, body, more = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(site.title)}</title><style>
body{font:15px/1.5 sans-serif;margin:0;color:#223}header,footer{padding:12px 24px;background:#eef}nav a{margin-right:14px}.layout{display:flex;gap:24px;padding:20px 24px}aside{width:180px}main{flex:1}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.g>*{border:1px solid #ccd;padding:12px}td,th{padding:5px 14px;text-align:left}ul{padding-left:18px}</style>${more}</head><body>
<header><nav><a href="/">Home</a><a href="/about">About us</a><a href="/news">News</a><a href="/help">Help</a><a href="/contact">Contact</a><a href="/cart">Cart</a></nav></header>
<div class="layout"><aside><h4>Filter</h4><ul><li><a href="?f=1">All (${site.n})</a></li><li><a href="?f=2">New this week</a></li><li><a href="?f=3">Near you</a></li><li><a href="?f=4">Open now</a></li></ul></aside><main><h1>${esc(site.title)}</h1>${body}</main></div>
<footer><ul><li><a href="/terms">Terms of use</a></li><li><a href="/privacy">Privacy</a></li><li><a href="/jobs">Careers</a></li><li><a href="/press">Press</a></li></ul><p>Say hello: we are here from Monday to Friday.</p></footer></body></html>`;
const a = (e, k = 'name', cls = '') => `<a${cls && ` class="${cls}"`} href="/entry/${e.id}">${esc(e[k])}</a>`;
const table = (head, row, attrs = '') => (list) => `<table${attrs}>${head ? `<thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead>` : ''}<tbody>${list.map((e, i) => `<tr>${row(e, i).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const each = (open, one, close) => (list, at = 0) => `${open}${list.map((e, i) => one(e, at + i)).join('')}${close}`;
const group = (key, wrap) => (list, at) => [...Map.groupBy(list, (e) => e[key] || '')].map(([k, l]) => wrap(k, l, at)).join('');
const hash = (i, s) => `css-${((i + 7) * 7919 * s).toString(36)}`;

// name, kind, entries, a page, how to go on, the list, the fields that the truth holds (page field -> true field)
const LISTS = [
  // --- to tune on
  ['shop cards', 'shop', 48, 12, 'link', each('<div class="g products">', (e) => `<div class="product-card"><img src="/i/${e.id}.png" alt=""><h3 class="product-title">${a(e)}</h3><span class="price">${e.price}</span><span class="stock">${e.stock}</span><button>Add to cart</button></div>`, '</div>'), 'name price stock'],
  ['shop table', 'shop', 40, 40, 'none', table(['Article', 'Price', 'Brand', 'Availability'], (e) => [a(e), e.price, e.brand, e.stock]), 'name price brand stock'],
  ['shop utility classes', 'shop', 60, 20, 'more', each('<div class="grid grid-cols-3 gap-4 g">', (e) => `<div class="flex p-4 rounded"><div class="w-full">${a(e, 'name', 'text-lg font-bold')}<p class="text-sm">${e.about}</p><div class="flex mt-2"><span class="font-bold">${e.price}</span></div></div></div>`, '</div>'), 'name about price'],
  ['shop hashed classes', 'shop', 36, 12, 'numbers', each('<div class="g css-1q8r">', (e, i) => `<article class="${hash(i, 3)}"><div class="${hash(1, 5)}">${a(e)}</div><div class="${hash(2, 5)}">${e.price}</div><div class="${hash(3, 5)}">${e.rating} out of 5</div></article>`, '</div>'), 'name price rating'],
  ['clubs with labels', 'club', 30, 30, 'none', each('<div class="clubs">', (e) => `<div class="club"><h2>${esc(e.name)}</h2><p><strong>Town:</strong> ${e.town}</p><p><strong>Phone:</strong> ${e.phone}</p><p><strong>Group:</strong> ${e.sport}</p></div>`, '</div>'), 'name town phone sport'],
  ['clubs by letter', 'club', 45, 45, 'none', group('town', (k, l) => `<h3>${k}</h3><ul class="club-list">${l.map((e) => `<li>${a(e)} <span class="tel">${e.phone}</span></li>`).join('')}</ul>`), 'name phone town'],
  ['clubs plain list', 'club', 25, 25, 'none', each('<ul>', (e) => `<li><a href="/entry/${e.id}">${esc(e.name)}</a> – ${e.town}</li>`, '</ul>'), 'name'],
  ['clubs with details', 'club', 24, 12, 'link', each('<div class="results">', (e) => `<div class="result"><h3>${a(e)}</h3><p class="teaser">${e.about}</p></div>`, '</div>'), 'name about', 'town phone'],
  ['league table', 'result', 20, 20, 'none', table(['Pos', 'Team', 'Won', 'Points'], (e) => [e.rank, a(e), e.wins, e.points], ' class="standings"'), 'rank name wins points'],
  ['results without a head', 'result', 30, 30, 'none', table(null, (e) => [e.rank, esc(e.name), e.points]), 'rank name points'],
  ['results in divs', 'result', 32, 32, 'none', each('<div class="tbl">', (e, i) => `<div class="line ${i % 2 ? 'odd' : 'even'}"><span class="pos">${e.rank}</span><span class="team">${esc(e.name)}</span><span class="pts">${e.points}</span></div>`, '</div>'), 'rank name points'],
  ['jobs with itemprop', 'job', 50, 10, 'link', each('<div>', (e) => `<div itemscope itemtype="https://schema.org/JobPosting"><h2 itemprop="title">${a(e)}</h2><span itemprop="hiringOrganization">${e.company}</span>, <span itemprop="jobLocation">${e.town}</span> <time itemprop="datePosted" datetime="${e.iso}">${e.date}</time></div>`, '</div>'), 'name company town date'],
  ['jobs endless', 'job', 60, 15, 'scroll', each('<div class="feed" id="feed">', (e) => `<div class="job"><a class="job__title" href="/entry/${e.id}">${esc(e.name)}</a><div class="job__company">${e.company}</div><div class="job__place">${e.town}</div></div>`, '</div>'), 'name company town'],
  ['jobs with details', 'job', 20, 20, 'none', each('<ol class="openings">', (e) => `<li>${a(e)}<br><small>${e.town}</small></li>`, '</ol>'), 'name town', 'company date'],
  ['departures', 'time', 60, 60, 'none', table(['Time', 'Line', 'Destination', 'Platform'], (e) => [e.time, e.line, esc(e.name), e.platform]), 'time line name platform'],
  ['timetable by day', 'time', 50, 50, 'none', (list) => DAYS.map((d, i) => `<h3>${d}</h3><table><tr><th>Time</th><th>Stop</th><th>Line</th></tr>${list.slice(i * 10, i * 10 + 10).map((e) => `<tr><td>${e.time}</td><td>${esc(e.name)}</td><td>${e.line}</td></tr>`).join('')}</table>`).join(''), 'time name line'],
  ['books as heads and paragraphs', 'book', 24, 24, 'none', each('<div class="content">', (e) => `<h3>${a(e)}</h3><p class="by">by ${e.author}</p><p>${e.about}</p>`, '</div>'), 'name author about'],
  ['events as a list of pairs', 'event', 18, 18, 'none', each('<div>', (e) => `<dl class="ev"><dt>Event</dt><dd>${a(e)}</dd><dt>Date</dt><dd>${e.date}</dd><dt>Place</dt><dd>${e.town}</dd></dl>`, '</div>'), 'name date town'],
  ['courses by script', 'course', 40, 10, 'press', each('<div class="rows">', (e) => `<div class="course-row"><b class="course-name">${esc(e.name)}</b><span class="course-date">${e.date}</span><span class="course-fee">${e.price}</span></div>`, '</div>'), 'name date price'],
  ['flats with ads between', 'flat', 30, 30, 'none', each('<div class="list">', (e, i) => `${i % 8 === 5 ? '<div class="advert"><a href="/ad">Need a loan? Talk to us today.</a></div>' : ''}<section class="flat"><h3>${a(e)}</h3><ul class="facts"><li class="rooms">${e.rooms}</li><li class="size">${e.size}</li></ul><div class="rent">${e.price}</div></section>`, '</div>'), 'name rooms size price'],
  // --- held out
  ['shop with BEM and a badge', 'shop', 45, 15, 'link', each('<ul class="catalog g">', (e) => `<li class="catalog__item"><a class="catalog__link" href="/entry/${e.id}"><span class="catalog__name">${esc(e.name)}</span></a>${e.note ? `<em class="catalog__badge">${e.note}</em>` : ''}<div class="catalog__price"><span class="amount">${e.price}</span></div></li>`, '</ul>'), 'name price note'],
  ['shop where the card is a link', 'shop', 40, 20, 'more', each('<div class="g">', (e) => `<a class="tile" href="/entry/${e.id}"><h4>${esc(e.name)}</h4><div>${e.brand}</div><div>${e.price}</div></a>`, '</div>'), 'name brand price'],
  ['shop with microdata', 'shop', 30, 30, 'none', each('<div class="g">', (e) => `<div itemscope itemtype="https://schema.org/Product"><span itemprop="name">${esc(e.name)}</span><meta itemprop="sku" content="${e.id}"><div itemprop="offers"><span itemprop="price">${e.price}</span></div><div itemprop="ratingValue">${e.rating}</div></div>`, '</div>'), 'name price rating'],
  ['shop table with a picture and a button', 'shop', 50, 25, 'numbers', table(['', 'Product', 'Price', ''], (e) => ['<img src="/x.png" alt="">', a(e), e.price, '<button>Buy</button>']), 'name price'],
  ['shop endless, no classes', 'shop', 48, 12, 'scroll', each('<div id="feed">', (e) => `<div><div><a href="/entry/${e.id}">${esc(e.name)}</a></div><div>${e.price}</div></div>`, '</div>'), 'name price'],
  ['shop with stars in words', 'shop', 24, 24, 'none', each('<ol class="hits">', (e) => `<li class="hit"><p class="hit-name">${a(e)}</p><span class="stars" role="img" aria-label="${e.rating} out of 5 stars"></span><p class="hit-price">from ${e.price}</p></li>`, '</ol>'), 'name price rating'],
  ['shop in two sections', 'shop', 36, 36, 'none', (list) => ['Kitchen', 'Outdoors'].map((d, i) => `<section class="range"><h2>${d}</h2><div class="g">${list.slice(i * 18, i * 18 + 18).map((e) => `<figure class="thing"><figcaption>${esc(e.name)}</figcaption><p class="cost">${e.price}</p></figure>`).join('')}</div></section>`).join(''), 'name price'],
  ['clubs in a table with wide rows', 'club', 42, 42, 'none', (list) => `<table><tr><th>Club</th><th>Town</th><th>Phone</th></tr>${[...Map.groupBy(list, (e) => e.sport)].map(([k, l]) => `<tr><td colspan="3"><b>${k}</b></td></tr>${l.map((e) => `<tr><td>${esc(e.name)}</td><td>${e.town}</td><td>${e.phone}</td></tr>`).join('')}`).join('')}</table>`, 'name town phone'],
  ['clubs with an address block', 'club', 28, 14, 'link', each('<div class="directory">', (e) => `<div class="vcard"><div class="fn org">${a(e)}</div><div class="adr"><span class="locality">${e.town}</span></div><div class="tel">${e.phone}</div></div>`, '</div>'), 'name town phone'],
  ['clubs, one paragraph each', 'club', 22, 22, 'none', each('<div class="text">', (e) => `<p class="entry"><strong>${esc(e.name)}</strong><br>${e.town}<br>Phone: ${e.phone}</p>`, '</div>'), 'name'],
  ['clubs, more on their pages', 'club', 21, 7, 'numbers', each('<ul class="cl">', (e) => `<li class="cl-i"><h3><a href="/entry/${e.id}">${esc(e.name)}</a></h3></li>`, '</ul>'), 'name', 'town phone sport'],
  ['match results in cards', 'result', 30, 10, 'press', each('<div class="matches">', (e) => `<div class="match"><time datetime="${e.iso}">${e.date}</time><div class="home">${esc(e.name)}</div><div class="score">${e.wins}:${e.platform}</div></div>`, '</div>'), 'date name'],
  ['ranking with links and notes', 'result', 50, 50, 'none', table(['#', 'Team', 'Town', 'Pts', 'Note'], (e) => [e.rank, a(e), e.town, e.points, e.note]), 'rank name town points note'],
  ['ranking as an ordered list', 'result', 25, 25, 'none', each('<ol class="ranking">', (e) => `<li><span>${esc(e.name)}</span> <span>${e.points}</span></li>`, '</ol>'), 'name points'],
  ['race times, row heads', 'result', 24, 24, 'none', (list) => `<table class="t"><tbody>${list.map((e) => `<tr><th scope="row">${esc(e.name)}</th><td>${e.time}</td><td>${e.town}</td></tr>`).join('')}</tbody></table>`, 'time town'],
  ['jobs as cards with chips', 'job', 45, 15, 'more', each('<section class="vacancies">', (e) => `<article class="vacancy"><header><h2 class="vacancy-title">${a(e)}</h2></header><ul class="chips"><li>${e.company}</li><li>${e.town}</li></ul><footer class="posted">${e.date}</footer></article>`, '</section>'), 'name company town date'],
  ['jobs as a table, dates in words', 'job', 60, 20, 'link', table(['Position', 'Employer', 'Location', 'Posted'], (e) => [a(e), e.company, e.town, e.date], ' class="jobs"'), 'name company town date'],
  ['jobs as links with loose text', 'job', 26, 26, 'none', each('<div class="board">', (e) => `<div class="posting">${a(e)}<span class="employer">${e.company}</span> · <span class="where">${e.town}</span></div>`, '</div>'), 'name company town'],
  ['jobs in hashed boxes', 'job', 40, 20, 'link', each('<div class="sc-a1b2">', (e, i) => `<div class="${hash(i, 11)} sc-9d8f7"><div class="sc-11aa22"><h3 class="sc-33bb44">${a(e)}</h3><div class="sc-55cc66"><span class="sc-77dd88">${e.company}</span><span class="sc-99ee00">${e.town}</span></div></div></div>`, '</div>'), 'name company town'],
  ['jobs, the firm on the next page', 'job', 16, 16, 'none', each('<table class="plain"><tbody>', (e) => `<tr><td>${a(e)}</td><td>${e.date}</td></tr>`, '</tbody></table>'), 'name date', 'company town'],
  ['bus times without a head', 'time', 40, 40, 'none', table(null, (e) => [e.time, e.line, esc(e.name)]), 'time line name'],
  ['trains as cards', 'time', 36, 12, 'more', each('<div class="trips">', (e) => `<div class="trip"><span class="trip-departure">${e.time}</span><span class="trip-line">${e.line}</span><span class="trip-destination">${esc(e.name)}</span><span class="trip-platform">Platform ${e.platform}</span></div>`, '</div>'), 'time line name platform'],
  ['ferry times by day', 'time', 40, 40, 'none', (list) => DAYS.slice(0, 4).map((d, i) => `<div class="day"><h4>${d}</h4><ul>${list.slice(i * 10, i * 10 + 10).map((e) => `<li><time>${e.time}</time> <span>${esc(e.name)}</span></li>`).join('')}</ul></div>`).join(''), 'time name'],
  ['timetable in a dl', 'time', 30, 30, 'none', each('<dl class="departures">', (e, i) => `<dt>${e.time}</dt><dd>${esc(e.name)} ${i + 1}</dd>`, '</dl>'), 'time'],
  ['books in a grid with authors', 'book', 40, 20, 'link', each('<div class="g shelf">', (e) => `<div class="book"><div class="cover"></div><div class="meta"><a class="book-title" href="/entry/${e.id}">${esc(e.name)}</a><div class="author">${e.author}</div><div class="year">${e.year}</div></div></div>`, '</div>'), 'name author year'],
  ['books as definition list', 'book', 20, 20, 'none', each('<dl>', (e) => `<dt>${a(e)}</dt><dd>${e.author}, ${e.year}</dd>`, '</dl>'), 'name'],
  ['events with a date box', 'event', 27, 9, 'link', each('<div class="agenda">', (e) => `<div class="event"><div class="event-date">${e.date}</div><div class="event-body"><h3 class="event-name">${a(e)}</h3><p class="event-venue">${e.town}</p><p class="event-summary">${e.about}</p></div></div>`, '</div>'), 'date name town about'],
  ['events by script, bare', 'event', 30, 10, 'press', each('<ul class="evs">', (e) => `<li><h4>${esc(e.name)}</h4><time datetime="${e.iso}">${e.date}</time><p>${e.town}</p></li>`, '</ul>'), 'name date town'],
  ['courses in a striped table', 'course', 35, 35, 'none', (list) => `<div class="wrap"><table class="striped"><thead><tr><th>Course</th><th>Starts</th><th>Fee</th><th>Places</th></tr></thead><tbody>${list.map((e, i) => `<tr class="${i % 2 ? 'odd' : 'even'}"><td data-label="Course">${esc(e.name)}</td><td data-label="Starts">${e.date}</td><td data-label="Fee">${e.price}</td><td data-label="Places">${e.note || '–'}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="4">All fees with tax</td></tr></tfoot></table></div>`, 'name date price'],
  ['flats with labels in spans', 'flat', 32, 16, 'numbers', each('<div class="offers">', (e) => `<div class="offer"><div class="offer-head">${a(e)}</div><div class="kv"><span class="label">Rent</span><span class="v-rent">${e.price}</span></div><div class="kv"><span class="label">Size</span><span class="v-size">${e.size}</span></div></div>`, '</div>'), 'name price size'],
].map(([title, kind, n, per, next, list, fields, detail = ''], i) => ({ id: 'l' + (i + 1), title, kind, n, per, next, list, fields: fields.split(' '), detail: detail.split(' ').filter(Boolean), held: i >= 20, rows: entries(kind, n, 1000 + i * 17).map((e) => ({ ...e, id: `${i + 1}-${e.id}` })) }));

/** One page of a list. @param o.changed the site has a new look  @param o.rows other entries than at first */
function page(site, at = 1, { changed, rows = site.rows } = {}) {
  const { per, n, next } = site, pages = Math.ceil(rows.length / per), part = rows.slice((at - 1) * per, at * per), base = `/${site.id}`;
  let html = site.list(part, (at - 1) * per);
  if (changed) html = html.replace(/<(\/?)(?:li|article|section|tr|td)\b/g, '<$1div').replace(/class="[^"]*"/g, 'class="fresh"').replace(/<\/?(?:table|tbody|thead)[^>]*>/g, '');
  const say = `<p class="summary">${per < rows.length ? `${(at - 1) * per + 1}–${Math.min(at * per, rows.length)} of ${rows.length} results` : `${rows.length} entries`}</p>`;
  const bar = { link: at < pages ? `<div class="pagination">${at > 1 ? `<a href="${base}?page=${at - 1}">Previous</a> ` : ''}<a href="${base}?page=${at + 1}">Next »</a></div>` : '',
    numbers: `<div class="pages">${Array.from({ length: pages }, (_, i) => (i + 1 === at ? `<span class="current">${at}</span>` : `<a href="${base}?page=${i + 1}">${i + 1}</a>`)).join(' ')}</div>`,
    more: '<button id="more">Load more</button>', press: '<button id="next" aria-label="Next page">›</button>', scroll: '<p id="wait">Loading …</p>', none: '' }[next];
  const all = next === 'more' || next === 'scroll' || next === 'press' ? JSON.stringify(Array.from({ length: pages }, (_, i) => site.list(rows.slice(i * per, i * per + per), i * per))).replace(/</g, '\\u003c') : '';
  const script = all && `<script>addEventListener('DOMContentLoaded',()=>{const all=${all};let at=0;const box=document.getElementById('box');const add=()=>{const t=document.createElement('template');t.innerHTML=all[++at];box.firstElementChild.append(...t.content.firstElementChild.childNodes)};
const more=document.getElementById('more');if(more)more.onclick=()=>{more.disabled=true;setTimeout(()=>{add();more.disabled=false;if(at>=all.length-1)more.remove()},60)};
const next=document.getElementById('next');if(next)next.onclick=()=>{setTimeout(()=>{box.innerHTML=all[++at];if(at>=all.length-1)next.disabled=true},60)};
const wait=document.getElementById('wait');let busy=false;if(wait)addEventListener('scroll',()=>{if(busy||at>=all.length-1||innerHeight+scrollY<document.documentElement.scrollHeight-80)return;busy=true;setTimeout(()=>{add();busy=false;if(at>=all.length-1)wait.remove()},60)})})</script>`;
  return frame(site, `${say}<div id="box">${html}</div>${bar}`, script);
}
const LABELS = { town: 'Town', phone: 'Phone', sport: 'Group', company: 'Employer', date: 'Posted' };
function entry(site, id, rows = site.rows) {
  const e = rows.find((x) => x.id === id);
  if (!e) return null;
  const list = (site.detail.length ? site.detail : ['town']).map((k) => [LABELS[k] || k, e[k]]), style = Number(site.id.slice(1)) % 3;
  return frame({ ...site, title: e.name }, `<p>${e.about}</p>${style === 0 ? `<dl>${list.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : style === 1 ? `<table>${list.map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('')}</table>` : list.map(([k, v]) => `<p><b>${k}:</b> ${esc(v)}</p>`).join('')}`);
}

/** Serves all lists. `world` may be changed while it runs: { robots, terms, changed: page from which a new look applies, rows, wall } */
function serve(world = {}) {
  const asked = [], server = http.createServer((q, r) => {
    const url = new URL(q.url, 'http://x'), [, id, sub] = url.pathname.split('/');
    asked.push({ at: Date.now(), path: q.url });
    const html = (body, status = 200, type = 'text/html') => { r.writeHead(status, { 'content-type': type + '; charset=utf-8' }); r.end(body); };
    if (url.pathname === '/robots.txt') return world.robots === undefined ? html('', 404) : html(world.robots, 200, 'text/plain');
    if (url.pathname === '/terms') return html(`<title>Terms</title><main><h1>Terms of use</h1><p>${world.terms || 'You may look at this site and share links to it. Prices may change.'}</p></main>`);
    if (id === 'entry') { for (const s of world.site ? [world.site] : LISTS) { const e = entry(s, sub, world.site ? world.rows : undefined); if (e) return html(e); } return html('gone', 404); }
    if (world.head?.[id]) for (const [k, v] of Object.entries(world.head[id])) r.setHeader(k, v); // what the server says of a page
    if (world.pages?.[id]?.to) { r.writeHead(302, { location: world.pages[id].to }); return r.end(); }
    if (world.pages?.[id]) return html(`<!doctype html>${world.pages[id]}`); // one that a test writes itself
    const site = LISTS.find((l) => l.id === id);
    if (!site) return html('nothing here', 404);
    if (world.wall) return html(world.wall);
    const at = Number(url.searchParams.get('page')) || 1;
    html(page(site, at, { changed: world.changed && at >= world.changed, rows: world.rows }));
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done({ url: `http://127.0.0.1:${server.address().port}`, asked, world, close: () => { server.closeAllConnections(); server.close(); } })));
}

module.exports = { LISTS, serve, page, entries };
