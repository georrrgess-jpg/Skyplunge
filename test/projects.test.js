'use strict';
// The user's own projects (src/main/code): reading, finding, explaining, changing and running, on a pretend web shop with real git and real node.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build, FAKE } = require('./projects/builder');
const { Finder } = require('../src/main/craft/find');
const { run } = require('../src/main/craft/run');
const { Git } = require('../src/main/code/git');
const { Commands } = require('../src/main/code/commands');
const { Engineer } = require('../src/main/code/engineer');
const { Which, seenIn } = require('../src/main/code/which');
const { list, place, open, bytes } = require('../src/main/code/files');
const { digest, commands } = require('../src/main/code/read');
const { find, around } = require('../src/main/code/search');
const { explain } = require('../src/main/code/trace');
const { hide, secretFile, GONE } = require('../src/main/code/hidden');
const patch = require('../src/main/code/patch');
const { Store } = require('../src/main/parts/projects');

const finder = new Finder(), git = new Git({ finder });
const change = (file, ...pairs) => `file: ${file}\n\`\`\`change\n${pairs.map(([a, b]) => `<<<<\n${a}\n====\n${b}\n>>>>`).join('\n')}\n\`\`\``;
/** @returns the pretend projects and somebody who works on them, with `answers` as what the model says and `asked` as what the user was asked */
function desk(t, { yes = () => true, answers = [] } = {}) {
  const b = build(), asked = [], prompts = [], shown = [], store = new Store(path.join(b.home, 'projects.json')), commands_ = new Commands({ finder, start: run });
  t.after(b.gone);
  const e = new Engineer({ git, commands: commands_, which: null, store, start: run });
  const how = { dir: b.shop, name: 'corner-shop', ask: async (q, h = {}) => { if (h.small) return true; asked.push(q); return yes(q, h); }, think: async (m) => { prompts.push(m); const a = answers.shift(); assert.ok(a !== undefined, 'the model was asked once too often'); return a; }, step() {}, show: (s) => shown.push(s) };
  return { ...b, e, how, asked, prompts, shown, answers, store, act: (wish, more) => e.run(wish, { ...how, ...more }) };
}

test('a project is read at once and told in under 700 tokens', async (t) => {
  const b = desk(t), files = await list(b.shop, git), d = await digest(b.shop, files, git);
  assert.ok(files.length >= 35 && files.length < 50, `${files.length}`);
  assert.ok(!files.includes('.env'), 'what git leaves out is left out');
  assert.deepEqual([d.languages[0], d.begins[0], d.commands.test.what, d.commands.start.does], ['JavaScript', 'src/server.js', 'npm run test', 'node src/server.js']);
  assert.ok(d.digest.length < 2700, `${d.digest.length}`);
  assert.match(d.digest, /Take the tax from the settings/);
  assert.doesNotMatch(d.digest, new RegExp(FAKE));
  // Without git, folders of others are passed over.
  fs.mkdirSync(path.join(b.weather, 'node_modules/x'), { recursive: true });
  fs.writeFileSync(path.join(b.weather, 'node_modules/x/a.js'), '');
  assert.ok(!(await list(b.weather)).some((f) => /node_modules/.test(f)));
  assert.equal((await digest(b.weather, await list(b.weather))).commands.test.what, 'python -m unittest');
});

test('how other kinds of projects are run is seen from their files', (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-kinds-')), put = (f, s = '') => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), s); };
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  const of = (...files) => Object.fromEntries(Object.values(commands(d, files)).map((c) => [c.name, c.what]));
  put('Makefile', 'build:\n\tgcc -o a a.c\ntest: build\n\t./a --check\n');
  assert.deepEqual(of('Makefile', 'a.c'), { test: 'make test', build: 'make build' });
  assert.equal(of('Cargo.toml', 'src/main.rs').test, 'cargo test');
  assert.equal(of('go.mod', 'main.go').test, 'go test ./...');
  assert.equal(of('Shop.sln', 'Shop/Shop.csproj').test, 'dotnet test');
  assert.equal(of('gradle/wrapper/gradle-wrapper.jar', 'build.gradle').test, 'gradlew test');
  put('manage.py');
  assert.equal(of('manage.py').test, 'python manage.py test');
  put('package.json', JSON.stringify({ scripts: { pretest: 'tsc', test: 'jest', bad: 7, 'x; rm': 'y' } }));
  const one = commands(d, ['package.json']).test;
  assert.equal(one.does, 'tsc && jest', 'what npm runs before it is told as well');
  put('package.json', JSON.stringify({ scripts: { pretest: 'tsc', test: 'jest --fix' } }));
  assert.notEqual(commands(d, ['package.json']).test.stamp, one.stamp);
});

test('the project is known by its name, by the window in front, or it is asked for', (t) => {
  const b = build();
  t.after(b.gone);
  let front = null;
  const w = new Which({ home: b.home, windows: () => (front ? [front] : []) });
  assert.equal(w.pick('what changed in my corner shop project').dir, b.shop);
  assert.match(w.pick('what changed').ask, /Which project do you mean/);
  front = { exe: 'Code', title: '● total.js - corner-shop - Visual Studio Code' };
  assert.deepEqual([w.pick('what changed').dir, w.pick('').file, w.coding()], [b.shop, 'total.js', true]);
  front = { exe: 'WindowsTerminal', title: `npm - ${b.weather}` };
  if (process.platform !== 'win32') front.title = `sam@pc: ${b.weather}`;
  assert.equal(w.pick('').dir, b.weather);
  front = { exe: 'winword', title: 'corner-shop - Word' };
  assert.equal(w.coding(), false);
  assert.equal(w.named('open the corner of the shop').length, 0);
  assert.deepEqual(seenIn({ exe: 'idea64', title: 'corner-shop – Total.java [corner-shop.main]' }).name, 'corner-shop');
  assert.deepEqual(seenIn({ exe: 'cmd', title: 'Administrator: C:\\dev\\shop' }), { at: 'C:\\dev\\shop' });
  // The home folder itself is no project, even when somebody keeps it with git.
  fs.mkdirSync(path.join(b.home, '.git'));
  assert.equal(w.pick(`in ${path.join(b.home, 'dev')}`).how === 'named', false);
});

test('where something is: the place that makes it comes before those that use it', async (t) => {
  const b = build(), files = await list(b.shop, git);
  t.after(b.gone);
  const first = async (q) => { const [h] = await find(b.shop, files, q); return h && `${h.file}:${h.name || h.line}`; };
  assert.match(await first('the login'), /^src\/auth\/login\.js:/);
  assert.equal(await first('signIn'), 'src/auth/login.js:signIn');
  assert.equal(await first('where is the discount calculated'), 'src/cart/total.js:discount');
  assert.equal(await first('Cart class'), 'src/cart/cart.js:Cart');
  assert.deepEqual(await find(b.shop, files, 'zebra'), []);
  assert.deepEqual(around('a\n\nfunction f() {\n  one\n  two\n}\nb', 5), { from: 3, to: 6 });
  assert.ok(!JSON.stringify(await find(b.shop, [...files, '.env'], 'SHOP_API_KEY')).includes(FAKE));
});

test('files of keys and keys in files stay on the PC', async (t) => {
  for (const f of ['.env', '.env.local', '.env.', 'a/id_rsa', 'cert.pem', 'credentials.json', '.npmrc', 'prod.tfvars']) assert.ok(secretFile(f), f);
  for (const f of ['.env.example', 'environment.js', 'src/secret-santa.js', 'keys.js', 'token.ts']) assert.ok(!secretFile(f), f);
  const code = `const password = req.body.password;\nconst apiKey = "a81fbc99e02d";\nconst url = 'postgres://sam:hunter22@db/x';\nif (token === 'token') next();\nconst k = '${FAKE}';\nconst passwordField = 'password-field';`, h = hide(code);
  assert.match(h, /password = req\.body\.password/);
  assert.match(h, /passwordField = 'password-field'/);
  assert.equal(h.split(GONE).length - 1, 3);
  assert.doesNotMatch(h, /a81f|hunter22|pretend0/);
  assert.equal(hide(`-----BEGIN PRIVATE KEY-----\nabc\ndef\n-----END PRIVATE KEY-----`).split('\n').length, 4, 'the lines keep their numbers');
  const b = build();
  t.after(b.gone);
  const no = (f, re) => assert.rejects(place(b.shop, f, { fresh: true }), re, f);
  await no('.env', /keys or passwords/);
  await no('../weather-log/main.py', /outside/);
  await no('/etc/passwd', /outside/);
  await no('.git/hooks/pre-commit', /git’s own/);
  await no('.GIT/config', /git’s own/);
  await no('a.js:stream', /no name/);
  if (process.platform !== 'win32') {
    fs.symlinkSync(b.weather, path.join(b.shop, 'link'));
    fs.symlinkSync(path.join(b.shop, '.env'), path.join(b.shop, 'settings.txt'));
    await no('link/main.py', /link to somewhere outside/);
    await no('settings.txt', /keys/);
  }
});

const TRACES = [
  ['node', `/p/src/cart/total.js:7\n  return items.reduce((sum, item) => sum + item.price, 0);\n               ^\n\nTypeError: Cannot read properties of undefined (reading 'reduce')\n    at subtotal (/p/src/cart/total.js:7:16)\n    at total (/p/src/cart/total.js:11:15)\n    at Object.<anonymous> (/p/test/cart.test.js:5:3)\n    at Module._compile (node:internal/modules/cjs/loader:1554:14)`, 'src/cart/total.js', 7, /Cannot read properties/],
  ['python', `Traceback (most recent call last):\n  File "/p/main.py", line 3, in <module>\n    print(report([]))\n  File "/p/weather/readings.py", line 5, in average\n    return sum(values) / len(values)\nZeroDivisionError: division by zero`, 'weather/readings.py', 5, /division by zero/],
  ['java', `Exception in thread "main" java.lang.NullPointerException: name is null\n\tat java.base/java.util.Objects.requireNonNull(Objects.java:233)\n\tat com.shop.Cart.add(Cart.java:42)\n\tat com.shop.Main.main(Main.java:9)`, 'src/main/java/com/shop/Cart.java', 42, /name is null/],
  ['c#', `Unhandled exception. System.IndexOutOfRangeException: Index was outside the bounds of the array.\n   at Shop.Cart.Get(Int32 i) in /p/Shop/Cart.cs:line 12\n   at Program.<Main>$(String[] args) in /p/Shop/Program.cs:line 3`, 'Shop/Cart.cs', 12, /outside the bounds/],
  ['go', `panic: runtime error: index out of range [3] with length 3\n\ngoroutine 1 [running]:\nmain.pick(...)\n\t/p/cmd/pick.go:14\nmain.main()\n\t/p/main.go:8 +0x1d\nexit status 2`, 'cmd/pick.go', 14, /index out of range/],
  ['rust', `thread 'main' panicked at src/main.rs:4:22:\ncalled \`Option::unwrap()\` on a \`None\` value\nnote: run with RUST_BACKTRACE=1`, 'src/main.rs', 4, /unwrap/],
  ['rustc', `error[E0308]: mismatched types\n --> src/main.rs:9:18\n  |\n9 |     let x: i32 = "a";`, 'src/main.rs', 9, /mismatched types/],
  ['gcc', `src/main.c: In function 'main':\nsrc/main.c:12:5: error: 'x' undeclared (first use in this function)`, 'src/main.c', 12, /undeclared/],
  ['tsc', `src/app.ts(21,7): error TS2322: Type 'string' is not assignable to type 'number'.`, 'src/app.ts', 21, /not assignable/],
  ['eslint', `\n/p/src/app.ts\n   3:7   error  'a' is assigned a value but never used  no-unused-vars\n\n✖ 1 problem`, 'src/app.ts', 3, /never used/],
  ['pytest', `    def test_none():\n>       assert add(1) == 3\nE       assert 2 == 3\n\ntests/test_add.py:5: AssertionError\n=== short test summary info ===\nFAILED tests/test_add.py::test_none - assert 2 == 3\n1 failed, 2 passed in 0.03s`, 'tests/test_add.py', 5, /assert 2 == 3/],
  ['jest', ` FAIL  test/cart.test.js\n  ● cart › adds tax\n\n    expect(received).toBe(expected)\n\n      at Object.<anonymous> (test/cart.test.js:9:24)\n\nTests:       1 failed, 3 passed, 4 total`, 'test/cart.test.js', 9, /./],
];
test('traces of eleven kinds lead to the user’s own line', () => {
  const files = [...new Set(TRACES.map((x) => x[2])), 'main.py', 'main.go', 'test/cart.test.js', 'Shop/Program.cs', 'src/main/java/com/shop/Main.java'];
  for (const [name, text, file, line, words] of TRACES) {
    const e = explain(text, { files, dir: '/p' });
    assert.deepEqual([e.own?.file, e.own?.line], [file, line], name);
    if (name !== 'jest') assert.match(e.message, words, name);
  }
  assert.deepEqual(explain(TRACES.at(-1)[1], { files }).tests, ['cart › adds tax']);
  assert.deepEqual(explain(TRACES.at(-2)[1], { files }).counts, { passed: 2, failed: 1 });
  const win = explain('TypeError: x\n    at a (C:\\dev\\shop\\src\\a.js:3:1)\n    at b (file:///C:/dev/shop/src/b.js:4:1)', { files: ['src/a.js', 'src/b.js'], dir: 'C:\\dev\\shop' });
  assert.deepEqual(win.places.map((p) => p.file), ['src/a.js', 'src/b.js']);
});

test('what everybody meets is answered without a model', () => {
  const says = (text, files = []) => explain(text, { files, dir: '/p' }).known?.say || '';
  assert.match(says('Error: listen EADDRINUSE: address already in use :::3000'), /Port 3000 is taken/);
  assert.match(says("ModuleNotFoundError: No module named 'cv2'"), /opencv-python/);
  assert.match(says("ModuleNotFoundError: No module named 'weather'", ['weather/__init__.py']), /in your own project/);
  assert.match(says("Error: Cannot find module 'express'"), /express isn’t installed/);
  assert.equal(says("Error: Cannot find module './cart'"), '');
  assert.match(says('connect ECONNREFUSED 127.0.0.1:5432'), /PostgreSQL/);
  assert.match(says("'npm' is not recognized as an internal or external command"), /npm isn’t installed/);
  assert.equal(says('TypeError: x is not a function'), '');
});

test('a change fits in one place, keeps line ends and the mark at the beginning, and is refused otherwise', async (t) => {
  const b = desk(t), files = await list(b.shop, git), plan = (a) => patch.plan(a, { dir: b.shop, files });
  let p = await plan(change('src/lib/money.js', ['  return (cents / 100).toFixed(2);', '  const sum = cents / 100;\n  return sum.toFixed(2);']));
  await patch.write(p, { dir: b.shop });
  assert.equal(b.read('src/lib/money.js').replace(/[^\n]*\r\n/g, ''), '', 'every line still ends as on Windows');
  assert.match(b.read('src/lib/money.js'), /const sum = cents \/ 100;\r\n {2}return sum/);
  assert.match(b.git(b.shop, 'diff', '--stat'), /1 file changed, 2 insertions\(\+\), 1 deletion/);
  // Mixed ends and a mark at the beginning, and no end of line at the end.
  b.put('mixed.txt', '\ufeffone\r\ntwo\nthree\r\nfour');
  p = await plan(change('mixed.txt', ['three', 'drei']));
  assert.equal(p.parts[0].data.toString(), '\ufeffone\r\ntwo\ndrei\r\nfour');
  assert.match(p.diff, /@@ -1,4 \+1,4 @@\n \S*one\n two\n-three\n\+drei\n four/);
  const no = (a, re) => assert.rejects(plan(a), re);
  await no(change('src/cart/total.js', ['nothing like it', 'x']), (e) => e.mend && /not in the file/.test(e.message));
  await no(change('src/cart/total.js', ['}', 'x']), (e) => e.mend && /more than once/.test(e.message));
  await no(change('src/cart/total.js', ['TAX', 'VAT']), (e) => e.mend);
  await no(change('src/cart/total.js', ['function subtotal(items) {', 'function subtotal(items) {{']), /would be broken/);
  await no(change('package.json', ['  "version": "1.3.0",', '  "version": "1.3.0"']), /no valid JSON/);
  await no(change('.env', ['a', 'b']), /keys/);
  await no(change('../weather-log/main.py', ['a', 'b']), /outside/);
  await no('file: src/server.js\n```js\nnew\n```', (e) => e.mend && /there already/.test(e.message));
  await no('Just do it.', (e) => e.mend);
  // Lines that a poor model has moved to the left are taken for what they are.
  p = await plan(change('src/cart/cart.js', ['const there = this.items.find((x) => x.id === item.id);\nif (there) there.count += count;', 'const there = this.items.find((x) => x.id === item.id);\nif (there) {\n  there.count += count;\n}']).replace('}\n>>>>', '}\n>>>>'));
  assert.match(p.parts[0].text, /\n {4}if \(there\) \{\n {6}there\.count \+= count;\n {4}\}/);
});

test('what was changed in between is not written over, and half a change is taken back', async (t) => {
  const b = desk(t), files = await list(b.shop, git), two = `${change('src/lib/log.js', ['module.exports = { log };', 'module.exports = { log, note: log };'])}\n${change('src/lib/reply.js', ['module.exports = { json };', 'module.exports = { json, send: json };'])}`;
  let p = await patch.plan(two, { dir: b.shop, files });
  fs.appendFileSync(path.join(b.shop, 'src/lib/reply.js'), '// mine\n');
  await assert.rejects(patch.write(p, { dir: b.shop }), /has been changed in the meantime/);
  assert.doesNotMatch(b.read('src/lib/log.js'), /note/);
  p = await patch.plan(two, { dir: b.shop, files });
  let n = 0;
  await assert.rejects(patch.write(p, { dir: b.shop, book: { before: async () => { if (n++) throw new Error('disk'); }, after: async () => {}, failed() {} } }), /disk/);
  assert.doesNotMatch(b.read('src/lib/log.js'), /note/, 'the first one is back as it was');
  assert.equal(b.git(b.shop, 'status', '--porcelain'), 'M src/lib/reply.js');
});

test('the tests are run after one yes, which counts for that very command', async (t) => {
  const b = desk(t), first = await b.act({ do: 'run', name: 'test' });
  assert.equal(b.asked.length, 1);
  assert.match(b.asked[0], /Run “npm run test” in .*corner-shop\? It starts: node --test\./);
  assert.equal(first.ok, false);
  assert.match(first.said, /^One test fails: “the total has tax and the coupon in it”/);
  await b.act({ do: 'run', name: 'test' });
  assert.equal(b.asked.length, 1, 'not asked again');
  const again = new Store(path.join(b.home, 'projects.json'));
  assert.equal(again.items[0].ok.length, 1);
  b.change(b.shop, 'package.json', ['"test": "node --test"', '"test": "node --test test/"']);
  await b.act({ do: 'run', name: 'test' }, { ask: async (q) => (b.asked.push(q), false) });
  assert.equal(b.asked.length, 2, 'another text under the same name is asked for');
  await assert.rejects(b.act({ do: 'run', name: 'start' }), /runs until it’s stopped/);
  await assert.rejects(b.act({ do: 'run', name: 'deploy' }), /no command called deploy/);
});

test('a change that breaks a file of a known kind is sent back, an old fault is not held against it', async (t) => {
  const b = desk(t), files = async () => list(b.shop, git), plan = async (a) => patch.plan(a, { dir: b.shop, files: await files() }), fresh = (f, text) => `file: ${f}\n\`\`\`\n${text}\n\`\`\``;
  const bad = (a, re) => assert.rejects(plan(a), (e) => e.mend && re.test(e.message));
  const ci = (at) => `on: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n${at}run: npm test`;
  await bad(fresh('.github/workflows/ci.yml', ci('      ')), /\.github\/workflows\/ci\.yml, line \d+/);
  await plan(fresh('.github/workflows/ci.yml', ci('      - ')));
  await bad(fresh('Dockerfile', 'FROM node:22\nWORKDIR /app\nCOPY nowhere.txt .\nCMD ["node", "src/server.js"]'), /nowhere\.txt/);
  // What a build makes later, what git leaves out but is there, and what comes with the same change is not missing.
  await plan(fresh('Dockerfile', 'FROM node:22\nWORKDIR /app\nCOPY dist ./dist\nCMD ["node", "dist/server.js"]'));
  fs.mkdirSync(path.join(b.shop, 'coverage'));
  fs.writeFileSync(path.join(b.shop, 'coverage/sum.txt'), 'x');
  await plan(fresh('Dockerfile', 'FROM node:22\nWORKDIR /app\nCOPY coverage/sum.txt .\nCMD ["node", "a.js"]'));
  await plan(`${fresh('Dockerfile', 'FROM node:22\nWORKDIR /app\nCOPY nowhere.txt .\nCMD ["node", "a.js"]')}\n${fresh('nowhere.txt', 'here now')}`);
  // Comments are allowed where the program allows them.
  await plan(fresh('.vscode/launch.json', '{\n  // how to start it\n  "version": "0.2.0",\n  "configurations": [{ "type": "node", "request": "launch", "name": "Shop", "program": "${workspaceFolder}/src/server.js" }]\n}'));
  await bad(fresh('.vscode/launch.json', '{\n  "version": "0.2.0",\n  "configurations": [{ "type": "node", "request": "lunch", "name": "Shop" }]\n}'), /launch\.json/);
  // A file that was wrong before may still be changed elsewhere.
  b.put('Dockerfile', 'FROM node:22\nWORKDIR /app\nCOPY nowhere.txt .\nCMD ["node", "src/server.js"]\n');
  await plan(change('Dockerfile', ['FROM node:22', '# the shop\nFROM node:24']));
  await bad(change('Dockerfile', ['WORKDIR /app', 'WORKDIR /app\nCOPY other.txt .']), /other\.txt/);
});

test('the specialist mends what the check found before the user is asked', async (t) => {
  const file = (run_) => `file: .github/workflows/ci.yml\n\`\`\`\non: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n${run_}run: npm test\n\`\`\`\ntell The tests now run on every push.`;
  const b = desk(t, { answers: [file('      '), file('      - ')] }), got = await b.act({ do: 'fix', wish: 'add a workflow that runs the tests on every push' });
  assert.equal(b.asked.length, 1);
  assert.match(b.asked[0], /ci\.yml \(new, 7 lines\)/);
  assert.match(JSON.stringify(b.prompts[1]), /That can't be used: .*ci\.yml, line/);
  assert.match(got.said, /^The tests now run on every push\./);
});

test('“check my Dockerfile”, and what a cron line or a pattern means', async (t) => {
  const b = desk(t);
  await assert.rejects(b.act({ do: 'check', kind: 'Dockerfile' }), /I find no Dockerfile/);
  b.put('Dockerfile', 'FROM node:22\nWORKDIR /app\nCOPY nowhere.txt .\nCMD ["node", "src/server.js"]\n');
  assert.match((await b.act({ do: 'check', kind: 'Dockerfile' })).said, /One thing in Dockerfile: in line 3, .*nowhere\.txt/);
  assert.equal((await b.act({ do: 'check', kind: 'package.json' })).said, 'I find nothing wrong in package.json.');
  assert.equal((await b.act({ do: 'check', file: 'cart.js' })).said, 'I find nothing wrong in cart.js.');
  await assert.rejects(b.act({ do: 'check', file: '.env' }), /keys/);
  b.e.now = () => new Date(2027, 0, 2, 12).getTime(); // a Saturday
  assert.match((await b.act({ do: 'check', cron: '0 9 * * 1-5' }, { dir: '' })).said, /^At 09:00, Monday to Friday\. Next on Monday 4 January at 09:00\.$/);
  assert.match((await b.act({ do: 'check', cron: '61 9 * * *' }, { dir: '' })).said, /no valid cron line/);
  assert.match((await b.act({ do: 'check', regex: '^\\d{3}$' }, { dir: '' })).said, /exactly 3 digits/);
  assert.match((await b.act({ do: 'check', regex: '(a+)+$' }, { dir: '' })).said, /can hang/);
});
