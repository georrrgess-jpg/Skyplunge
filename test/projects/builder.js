'use strict';
// A pretend web shop with some forty files, a real history and real tests, and a small Python project beside it, in a folder
// that goes away again. Whoever tests ../../src/main/code works on these as on a user's own projects.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const FAKE = `sk-${'pretend0key0'.repeat(3)}`; // looks like a key and is none
const NAMES = ['products', 'orders', 'users', 'reviews', 'coupons', 'shipping'];

const SHOP = {
  'package.json': JSON.stringify({ name: 'corner-shop', version: '1.3.0', description: 'A small web shop: cart, orders and accounts.', main: 'src/server.js', scripts: { start: 'node src/server.js', test: 'node --test', lint: 'node tools/lint.js' }, dependencies: {} }, null, 2) + '\n',
  'README.md': '# Corner Shop\n\nA small web shop: cart, orders and accounts.\n\nRun it with `npm start`, test it with `npm test`.\n',
  '.gitignore': 'node_modules/\n.env\ncoverage/\n',
  '.env': `SHOP_API_KEY=${FAKE}\nDATABASE_URL=postgres://shop:hunter2secret@localhost:5432/shop\n`,
  '.env.example': 'SHOP_API_KEY=\nDATABASE_URL=\n',
  'src/server.js': `'use strict';
const http = require('node:http');
const { routes } = require('./routes');
const { log } = require('./lib/log');

const port = Number(process.env.PORT || 3000);

function handle(req, res) {
  const route = routes[\`\${req.method} \${req.url.split('?')[0]}\`];
  if (!route) {
    res.writeHead(404);
    return res.end('Not found');
  }
  return route(req, res);
}

if (require.main === module) {
  http.createServer(handle).listen(port, () => log(\`Listening on \${port}\`));
}

module.exports = { handle };
`,
  'src/routes/index.js': `'use strict';
const auth = require('../auth/login');
${NAMES.map((n) => `const ${n} = require('./${n}');`).join('\n')}

const routes = {
  'POST /login': auth.login,
  'POST /logout': auth.logout,
${NAMES.map((n) => `  'GET /${n}': ${n}.list,`).join('\n')}
};

module.exports = { routes };
`,
  ...Object.fromEntries(NAMES.flatMap((n) => [
    [`src/routes/${n}.js`, `'use strict';\nconst store = require('../models/${n}');\nconst { json } = require('../lib/reply');\n\nfunction list(req, res) {\n  return json(res, store.all());\n}\n\nmodule.exports = { list };\n`],
    [`src/models/${n}.js`, `'use strict';\nconst rows = [];\n\nconst all = () => rows.slice();\nfunction add(row) {\n  rows.push({ id: rows.length + 1, ...row });\n  return rows.at(-1);\n}\n\nmodule.exports = { all, add };\n`],
  ])),
  'src/auth/login.js': `'use strict';
const { check } = require('./password');
const { start, end } = require('./session');
const { json } = require('../lib/reply');

const people = new Map();

/** Signs somebody in and gives them a session. */
function signIn(name, password) {
  const person = people.get(name);
  if (!person || !check(password, person.hash)) return null;
  return start(person);
}

function login(req, res) {
  const { name, password } = req.body;
  const session = signIn(name, password);
  if (!session) return json(res, { error: 'Wrong name or password' }, 401);
  return json(res, { session: session.id });
}

function logout(req, res) {
  end(req.session);
  return json(res, { ok: true });
}

module.exports = { login, logout, signIn, people };
`,
  'src/auth/password.js': `'use strict';
const { scryptSync, timingSafeEqual } = require('node:crypto');

const hash = (password, salt = 'pepper') => scryptSync(password, salt, 32).toString('hex');
const check = (password, known) => timingSafeEqual(Buffer.from(hash(password)), Buffer.from(known));

module.exports = { hash, check };
`,
  'src/auth/session.js': `'use strict';
const sessions = new Map();
let next = 1;

function start(person) {
  const session = { id: String(next++), person: person.name, at: Date.now() };
  sessions.set(session.id, session);
  return session;
}

const end = (id) => sessions.delete(id);

module.exports = { start, end, sessions };
`,
  'src/cart/total.js': `'use strict';
const TAX = 0.2;

/** The sum of all lines, in cents. */
function subtotal(items) {
  return items.reduce((sum, item) => sum + item.price * item.count, 0);
}

function total(items, coupon = null) {
  const sum = subtotal(items);
  const off = coupon ? discount(sum, coupon) : 0;
  return Math.round((sum - off) * (1 + TAX));
}

function discount(sum, coupon) {
  return Math.round(sum * coupon.percent / 100);
}

module.exports = { subtotal, total, discount, TAX };
`,
  'src/cart/cart.js': `'use strict';
const { total } = require('./total');

class Cart {
  constructor() {
    this.items = [];
  }

  add(item, count = 1) {
    const there = this.items.find((x) => x.id === item.id);
    if (there) there.count += count;
    else this.items.push({ ...item, count });
  }

  remove(id) {
    this.items = this.items.filter((x) => x.id !== id);
  }

  total(coupon) {
    return total(this.items, coupon);
  }
}

module.exports = { Cart };
`,
  'src/lib/log.js': `'use strict';\nconst log = (...words) => console.log(new Date().toISOString(), ...words);\n\nmodule.exports = { log };\n`,
  'src/lib/reply.js': `'use strict';\nfunction json(res, data, code = 200) {\n  res.writeHead(code, { 'content-type': 'application/json' });\n  res.end(JSON.stringify(data));\n}\n\nmodule.exports = { json };\n`,
  'src/lib/money.js': "'use strict';\r\n/** 1250 to \"12.50\" */\r\nfunction money(cents) {\r\n  return (cents / 100).toFixed(2);\r\n}\r\n\r\nmodule.exports = { money };\r\n",
  'src/mail/receipt.js': `'use strict';\nconst { money } = require('../lib/money');\n\nfunction receipt(order) {\n  return \`Thank you, \${order.name}. You paid \${money(order.total)}.\`;\n}\n\nmodule.exports = { receipt };\n`,
  'tools/lint.js': `'use strict';\nconsole.log('looks fine');\n`,
  'public/index.html': '<!doctype html>\n<title>Corner Shop</title>\n<script src="app.js"></script>\n',
  'public/app.js': `document.title = 'Corner Shop';\n`,
  'public/style.css': 'body { font: 16px system-ui; }\n',
  'docs/api.md': '# API\n\nPOST /login signs in, POST /logout signs out.\n',
  'test/cart.test.js': `'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Cart } = require('../src/cart/cart');

test('two of the same are one line', () => {
  const cart = new Cart();
  cart.add({ id: 1, price: 500 });
  cart.add({ id: 1, price: 500 });
  assert.equal(cart.items.length, 1);
  assert.equal(cart.items[0].count, 2);
});

test('the total has tax and the coupon in it', () => {
  const cart = new Cart();
  cart.add({ id: 1, price: 1000 }, 2);
  assert.equal(cart.total(), 2400);
  assert.equal(cart.total({ percent: 50 }), 1200);
});
`,
  'test/login.test.js': `'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { signIn, people } = require('../src/auth/login');
const { hash } = require('../src/auth/password');

test('the right password signs in, another does not', () => {
  people.set('ada', { name: 'ada', hash: hash('lovelace') });
  assert.ok(signIn('ada', 'lovelace'));
  assert.equal(signIn('ada', 'byron'), null);
});
`,
  'test/receipt.test.js': `'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { receipt } = require('../src/mail/receipt');

test('a receipt names the sum', () => {
  assert.match(receipt({ name: 'Ada', total: 1250 }), /12\\.50/);
});
`,
};
/** The fault that somebody made some commits ago: the coupon is taken off in the wrong unit. */
const BROKEN = ['return Math.round(sum * coupon.percent / 100);', 'return Math.round(sum * coupon.percent / 10);'];

const WEATHER = {
  'pyproject.toml': '[project]\nname = "weather-log"\nversion = "0.1.0"\ndescription = "Reads a weather station and keeps its numbers."\n',
  'weather/__init__.py': '',
  'weather/readings.py': `"""Numbers of the weather station."""


def average(values):
    return sum(values) / len(values)


def hottest(days):
    return max(days, key=lambda d: d["temp"])["day"]
`,
  'weather/report.py': `from weather.readings import average, hottest


def report(days):
    temps = [d["temp"] for d in days]
    return f"Average {average(temps):.1f}, hottest on {hottest(days)}"
`,
  'main.py': `from weather.report import report

print(report([{"day": "Mon", "temp": 20}, {"day": "Tue", "temp": 24}]))
`,
  'tests/__init__.py': '',
  'tests/test_report.py': `import unittest

from weather.report import report


class ReportTest(unittest.TestCase):
    def test_two_days(self):
        self.assertEqual(report([{"day": "Mon", "temp": 20}, {"day": "Tue", "temp": 24}]), "Average 22.0, hottest on Tue")

    def test_no_days(self):
        self.assertEqual(report([]), "No readings yet")


if __name__ == "__main__":
    unittest.main()
`,
};

const write = (dir, files) => { for (const [f, text] of Object.entries(files)) { const at = path.join(dir, f); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, text); } };

/**
 * @returns { home, shop, weather, git(dir, ...args), put(file, text), read(file), gone() }
 * shop: on main, whose tests fail since five commits, with a branch "login" that is merged easily and "summer" that is not
 */
function build() {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-projects-'))), shop = path.join(home, 'dev', 'corner-shop'), weather = path.join(home, 'dev', 'weather-log');
  let at = Math.floor(Date.now() / 1000) - 12 * 86400;
  const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: path.join(home, 'nothing'), GIT_CONFIG_SYSTEM: path.join(home, 'nothing'), GIT_AUTHOR_DATE: `${at} +0000`, GIT_COMMITTER_DATE: `${at} +0000`, GIT_EDITOR: 'true' }, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const commit = (dir, words) => { at += 40000; git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', words); return git(dir, 'rev-parse', '--short', 'HEAD'); };
  const begin = (dir) => { fs.mkdirSync(dir, { recursive: true }); git(dir, 'init', '-q', '-b', 'main'); for (const [k, v] of [['user.name', 'Sam Pretend'], ['user.email', 'sam@example.com'], ['core.autocrlf', 'false'], ['commit.gpgsign', 'false']]) git(dir, 'config', k, v); };
  const change = (dir, f, ...pairs) => { const file = path.join(dir, f); let t = fs.readFileSync(file, 'utf8'); for (const [a, b] of pairs) { if (!t.includes(a)) throw new Error(`not in ${f}: ${a}`); t = t.replace(a, b); } fs.writeFileSync(file, t); };

  begin(shop);
  const { 'src/mail/receipt.js': receipt, 'test/receipt.test.js': receiptTest, 'docs/api.md': api, ...first } = SHOP;
  write(shop, first);
  commit(shop, 'First version of the shop');
  write(shop, { 'src/mail/receipt.js': receipt, 'test/receipt.test.js': receiptTest });
  commit(shop, 'Send a receipt by mail');
  git(shop, 'branch', 'login');
  write(shop, { 'docs/api.md': api });
  const good = commit(shop, 'Describe the API');
  change(shop, 'README.md', ['test it with `npm test`.', 'test it with `npm test`. Node 20 or newer.']);
  commit(shop, 'Say which Node is needed');
  change(shop, 'src/cart/total.js', BROKEN);
  const bad = commit(shop, 'Tidy up the coupons');
  for (const [f, a, b, words] of [['public/style.css', '16px', '17px', 'Larger letters'], ['public/index.html', '<title>', '<meta charset="utf-8">\n<title>', 'Say the character set'], ['src/lib/log.js', 'console.log', 'console.info', 'Log as information']]) { change(shop, f, [a, b]); commit(shop, words); }
  git(shop, 'checkout', '-q', '-b', 'summer');
  change(shop, 'src/cart/total.js', ['const TAX = 0.2;', 'const TAX = 0.19; // lower in summer'], ['  const sum = subtotal(items);', '  const sum = subtotal(items.filter((item) => item.count > 0));']);
  commit(shop, 'Lower tax for the summer');
  git(shop, 'checkout', '-q', 'main');
  change(shop, 'src/cart/total.js', ['const TAX = 0.2;', 'const TAX = Number(process.env.TAX || 0.2);']);
  commit(shop, 'Take the tax from the settings');
  git(shop, 'checkout', '-q', 'login');
  change(shop, 'src/auth/session.js', ['at: Date.now() }', 'at: Date.now(), days: 14 }']);
  commit(shop, 'Sessions last two weeks');
  git(shop, 'checkout', '-q', 'main');

  begin(weather);
  write(weather, WEATHER);
  commit(weather, 'Read the weather station');
  return {
    home, shop, weather, git, commit, change, good, bad, places: [path.join(home, 'dev')],
    put: (f, text) => write(shop, { [f]: text }), read: (f) => fs.readFileSync(path.join(shop, f), 'utf8'),
    /** A server for the shop, in a folder. */
    server() { const at = path.join(home, 'server.git'); git(home, 'init', '-q', '--bare', '-b', 'main', at); git(shop, 'remote', 'add', 'origin', at); git(shop, 'push', '-q', '-u', 'origin', 'main'); return at; },
    gone: () => fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }),
  };
}

module.exports = { build, SHOP, FAKE, BROKEN };
