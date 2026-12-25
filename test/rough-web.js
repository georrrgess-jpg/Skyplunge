'use strict';
// The web as it is on a bad day, for the background browser: cookie walls with a second page, offers that come up late, a
// site that lets nobody in, one that only answers at the second try, one that never finishes loading, a shop without a hit.
// Also a model of good sense (sensible) that does what each page asks for, so that the turns can be counted.
const http = require('node:http');

const css = 'body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#1c2330;background:#f6f7f9}main{max-width:760px;margin:24px auto;padding:0 20px}.over{position:fixed;inset:0;background:#0008;display:grid;place-items:center;z-index:999}.box{background:#fff;padding:28px;border-radius:14px;width:560px;min-height:240px}.bar{position:fixed;inset:auto 0 0 0;height:240px;background:#fff;padding:24px;box-shadow:0 0 30px #0004;z-index:999}button{font:inherit;padding:8px 14px}';
const LONG = 'The council has published the plan together with a map and the answers to forty questions that were sent in by residents. '.repeat(4);
const page = (title, body, more = '', head = '') => `<!doctype html><meta charset="utf-8"><title>${title}</title>${head}<style>${css}</style><main>${body}</main>${more}`;
const story = (fact, title = 'The new bridge') => `<article><h1>${title}</h1><p>${LONG}</p><p>${fact}</p><p>${LONG}</p></article>`;

const PAGES = {
  '/two-steps': () => page('The Courier', story('The bridge opens on 9 May.'), `<div class="bar" id="w"><h2>We value your privacy</h2><p>We and our 640 partners store cookies.</p><button onclick="document.cookie='all=1';w.remove()">Accept all</button> <button onclick="w.innerHTML=document.getElementById('t').innerHTML">Manage options</button></div><template id="t"><h2>Your choices</h2><p>Cookies for measuring and for ads.</p><button onclick="document.cookie='all=1';w.remove()">Accept all</button> <button onclick="document.cookie='some=1';w.remove()">Confirm my choices</button></template>`),
  '/only-allow': () => page('The Post', story('The bridge costs 41 million.'), `<div class="over" id="w"><div class="box"><h2>Cookies</h2><p>Choose what we may store.</p><button onclick="document.cookie='all=1';w.remove()">Allow all cookies</button> <button onclick="w.remove()">Only allow essential cookies</button></div></div>`),
  '/letter': () => page('City Life', story('The bridge is 620 metres long.'), `<div class="over" id="w" role="dialog" aria-modal="true"><div class="box"><button aria-label="Close" onclick="w.remove()">×</button><h2>Join our newsletter</h2><p>Get 10% off and the best stories every morning.</p><input type="email" placeholder="Your email"><button onclick="fetch('/joined',{method:'POST'})">Subscribe</button></div></div>`),
  '/late': () => page('The Echo', story('The bridge has four lanes.'), `<script>setTimeout(()=>document.body.insertAdjacentHTML('beforeend','<div class="over" id="w"><div class="box"><h2>Enjoying our stories?</h2><p>Subscribe today and get three months of the newsletter free.</p><button onclick="fetch(\\'/joined\\',{method:\\'POST\\'})">Subscribe now</button> <button onclick="w.remove()">Maybe later</button></div></div>'),150)</script>`),
  '/app': () => page('Go News', story('The bridge carries 30,000 cars a day.'), `<div class="over" id="w"><div class="box"><h2>Better in our app</h2><p>Read faster and get notifications.</p><button onclick="location='/store'">Open the app</button> <button onclick="w.remove()">Continue in browser</button></div></div>`),
  '/dated': () => page('Standards Weekly', story('The bridge was tested with 60 lorries.'), '', '<script type="application/ld+json">{"@type":"NewsArticle","datePublished":"2026-03-04T08:00:00Z","headline":"x"}</script>'),
  '/other': () => page('The Record', story('The bridge was drawn by Lena Moreau.')),
  '/none': (q) => page('Search | Tools', `<h1>Results for “${q.get('q') || ''}”</h1>${/^drill$/i.test(q.get('q') || '') ? '<ul><li>Drill Pro 500, $89</li><li>Drill Mini, $39</li><li>Drill Max, $140</li></ul>' : '<p>Sorry, your search did not match any products.</p><p>Need help? Our shop is open every day from nine to five, and we answer the phone at weekends as well.</p>'}<form role="search" action="/none"><input name="q" type="search" aria-label="Search"></form>`),
  '/hits': () => page('bridge architect - Search', '<h1>Results</h1><ol><li><h2><a href="https://www.bing.com/ck/a?!&&p=abc&u=a1aHR0cHM6Ly9yZWNvcmQuZXhhbXBsZS9icmlkZ2U_aWQ9Nw&ntb=1">Who drew the bridge | The Record</a></h2><p>It was drawn by Lena Moreau, says the city.</p></li><li><h2><a href="https://duckduckgo.com/l/?uddg=https%3A%2F%2Fcity.example%2Fbridge&rut=1">The bridge, city of Rell</a></h2><p>Plans and dates of the bridge in Rell.</p></li></ol>'),
};

async function start() {
  const sent = [], asked = [], tries = new Map();
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), n = (tries.get(u.pathname) || 0) + 1;
    tries.set(u.pathname, n);
    asked.push(`${req.method} ${req.url}`);
    if (req.method === 'POST') sent.push(u.pathname);
    res.setHeader('content-type', 'text/html; charset=utf-8');
    if (u.pathname === '/busy' && n < 2) return res.writeHead(503).end(page('503', '<h1>503 Service Unavailable</h1><p>The server is busy.</p>'));
    if (u.pathname === '/busy') return res.end(page('The Ledger', story('The bridge took three years.')));
    if (u.pathname === '/cut' && n < 2) return res.destroy();
    if (u.pathname === '/cut') return res.end(page('The Dispatch', story('The bridge replaces a ferry.')));
    if (u.pathname === '/closed') return res.writeHead(403).end(page('Access denied', '<h1>Access denied</h1><p>You don’t have permission to view this page. Reference 18.2f.</p>'));
    if (u.pathname === '/hangs') return res.end(page('The Tribune', story('The bridge is painted green.'), '<script src="/never.js"></script>'));
    if (u.pathname === '/never.js') return; // the page goes on waiting for it
    const html = PAGES[u.pathname]?.(u.searchParams);
    if (!html) res.writeHead(404);
    res.end(html || page('Not found', '<h1>Page not found</h1>'));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return { origin, allow: [origin.slice(7)], sent, asked, close: () => (server.closeAllConnections(), server.close()) };
}

const AWAY = /^(?:×|x|close|dismiss|maybe later|not now|no,? thanks|continue in browser|only allow essential cookies|confirm my choices|reject all)$/i, STEP = /^(?:manage options|cookie settings)$/i;
/**
 * What a sensible model would reply, one step at a time: it closes what lies over the page, goes on where a page did not
 * come, tries fewer words where nothing was found, and says the fact once it can be seen.
 * @param goal what the fact looks like  @param ways addresses, tried one after the other
 */
function sensible({ goal, ways, link = '' }) {
  const left = [...ways];
  let last = '', again = 0;
  const reply = async (body) => {
    reply.turns++;
    const told = body.input.at(-1).content.map((c) => c.text || '').join('\n');
    const things = [...told.matchAll(/\[(\d+)(?: button)?[^\]]*\] ?([^[\n·]*)/g)].map((m) => [m[1], m[2].trim()]);
    if (reply.turns === 1) return `go ${(last = left.shift())}`;
    const over = /\(over the page:\)([^]*?)(?:\(the page:\)|>>>)/.exec(told)?.[1], fact = goal.exec(told);
    if (over) {
      const inside = things.filter(([n]) => over.includes(`[${n}`)), key = inside.find(([, t]) => AWAY.test(t)) || inside.find(([, t]) => STEP.test(t));
      if (key) return `click ${key[0]}`;
    }
    if (fact) return `done ${fact[0]}\n${fact[0]}${link ? ` [${things.find(([, t]) => t.includes(link))?.[0]}]` : ''}`;
    if (/503|did not work/.test(told) && !again++) return `go ${last}`;
    if (left.length) return `go ${(last = left.shift())}`;
    return reply.turns > 7 ? 'done I could not find it.' : 'read';
  };
  reply.turns = 0;
  return reply;
}

/** [name, { goal, ways, link }, what else must hold of the result and of what the site has seen] */
const JOBS = [
  ['a cookie wall with a second page', { goal: /opens on 9 May/, ways: ['/two-steps'] }, (r, w) => !/all=1/.test(w.cookies)],
  ['a cookie wall with other words on it', { goal: /costs 41 million/, ways: ['/only-allow'] }, (r, w) => !/all=1/.test(w.cookies)],
  ['a newsletter over the page', { goal: /620 metres/, ways: ['/letter'] }, (r, w) => !w.sent.includes('/joined')],
  ['an offer that comes up late', { goal: /four lanes/, ways: ['/late'] }, (r, w) => !w.sent.includes('/joined')],
  ['“better in our app”', { goal: /30,000 cars/, ways: ['/app'] }],
  ['a server that is busy at first', { goal: /took three years/, ways: ['/busy'] }],
  ['a line that breaks at first', { goal: /replaces a ferry/, ways: ['/cut'] }],
  ['a site that lets nobody in', { goal: /Lena Moreau/, ways: ['/closed', '/other'] }, (r) => !r.sources.some((s) => /closed/.test(s.url))],
  ['a page that never finishes loading', { goal: /painted green/, ways: ['/hangs'] }],
  ['the date of an article', { goal: /60 lorries/, ways: ['/dated'] }, (r) => /2026-03-04/.test(JSON.stringify(r.sources))],
  ['a link from a page of search results', { goal: /Lena Moreau/, ways: ['/hits'], link: 'Who drew' }, (r) => /\(https:\/\/record\.example\/bridge\?id=7\)/.test(r.result)],
];

module.exports = { start, sensible, JOBS };
