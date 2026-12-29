'use strict';
// "Ask Bob" in the right-click menu of a real Windows: whether Windows shows the line and what stands under it, whether every
// name arrives, for one file, 500, a path of the network and one that is marked as not being on this PC, and whether all of it goes again.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawn, spawnSync } = require('child_process');
const { shell } = require('electron');
const { helper } = require('../windows-menu/build');
const { Verbs } = require('../src/main/right-click/verbs');
const { still } = require('../src/main/right-click/menu');
const { Inbox } = require('../src/main/right-click/inbox');
const { windowsRegistry, tell } = require('../src/main/right-click/registry');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const check = (name, ok, info = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};

module.exports = async ({ app }) => {
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 170000);
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ask-bob-'))), tools = path.join(dir, 'tools'), files = path.join(dir, 'Files'), orders = [];
  const link = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'SendTo', 'Bob test.lnk'), marker = path.join(dir, 'started.txt');
  const registry = windowsRegistry(), verbs = new Verbs({ registry, changed: () => tell() }), inbox = new Inbox(path.join(dir, 'inbox'), (o) => orders.push(o));
  const csc = path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  const probe = (how, names) => {
    const list = path.join(dir, 'names.txt');
    fs.writeFileSync(list, names.join('\r\n'), 'utf8');
    const got = spawnSync(path.join(tools, 'MenuProbe.exe'), [...how, list], { encoding: 'utf8', windowsHide: true, timeout: 40000 });
    if (got.status !== 0) console.log(`      ${got.stderr || got.error || ''} | ${(got.stdout || '').slice(-300)} | windows: ${require('../src/main/input/win32').listWindows().map((w) => w.title).join(', ')}`.slice(0, 1200));
    const lines = (got.stdout || '').split(/\r?\n/), of = (re) => lines.filter((l) => re.test(l)).map((l) => l.replace(re, ''));
    return { top: of(/^line /), under: of(/^under (?!ms )/), ms: Number(of(/^ms /)[0]), open: Number(of(/^under ms /)[0]), done: lines.includes('done') };
  };
  const arrives = async (n = 1) => { for (let i = 0; i < 400 && orders.length < n; i++) await sleep(25); return orders.splice(0)[0]; };
  const same = (a = [], b = []) => a.length === b.length && new Set([...a, ...b].map((x) => x.toLowerCase())).size === a.length;
  try {
    for (const d of [tools, files, path.join(files, 'Papers')]) fs.mkdirSync(d, { recursive: true });
    helper(tools);
    execFileSync(csc, ['/nologo', '/target:exe', '/platform:x64', `/out:${path.join(tools, 'MenuProbe.exe')}`, '/reference:System.Windows.Forms.dll', path.join(__dirname, 'windows-menu-probe.cs')], { stdio: 'inherit' });
    fs.writeFileSync(path.join(tools, 'Marker.cs'), `static class M { static void Main(string[] a) { System.IO.File.WriteAllText(@"${marker}", string.Join(" ", a)); } }`);
    execFileSync(csc, ['/nologo', '/target:winexe', `/out:${path.join(tools, 'Marker.exe')}`, path.join(tools, 'Marker.cs')], { stdio: 'inherit' });
    const put = (name) => { const f = path.join(files, name); fs.writeFileSync(f, 'x'); return f; };
    const photo = put('Boat & Söhne.jpg'), report = put('Report.docx'), odd = put('data.xyz'), folder = path.join(files, 'Papers'), many = Array.from({ length: 500 }, (_, i) => put(`Picture ${i} from a long summer by the sea.jpg`));

    probe(['list'], [photo]); // the first one wakes up the shell
    const before = [1, 2, 3].map(() => probe(['list'], [photo]).ms).sort((a, b) => a - b)[1], beforeMany = probe(['list'], many).ms;
    verbs.add({ helper: path.join(tools, 'BobFiles.exe'), program: path.join(tools, 'Marker.exe'), inbox: inbox.dir }, {});
    inbox.open();
    await sleep(500);

    const one = probe(['list'], [photo]);
    check('the line is there, once', one.top.filter((x) => x === 'Ask Bob').length === 1, one.top.join(' | '));
    check('with what fits a picture under it', one.under.join('|') === still('picture').map((l) => l.t).join('|'), one.under.join(' | '));
    for (const [what, f] of [['a document', report], ['a file of an unknown kind', odd], ['a folder', folder]]) {
      const got = probe(['list'], [f]);
      check(`${what} has it once, with at most four lines`, got.top.filter((x) => x === 'Ask Bob').length === 1 && got.under.length >= 2 && got.under.length <= 4, got.under.join(' | '));
    }
    const after = [1, 2, 3].map(() => probe(['list'], [photo]).ms).sort((a, b) => a - b)[1], afterMany = probe(['list'], many);
    console.log(`BENCH the menu of one file: ${before} ms before, ${after} ms with the line; of 500 files: ${beforeMany} ms before, ${afterMany.ms} ms with it, ${afterMany.open} ms to open it`);
    check('the menu opens as fast as before', after < before + 30, `${before} ms, then ${after} ms`);

    probe(['do', one.under[0]], [photo]);
    let o = await arrives();
    check('one file arrives', o?.id === 'smaller' && same(o.files, [photo]), JSON.stringify(o));
    probe(['do', 'Something else…'], [folder]);
    o = await arrives();
    check('a folder arrives', o?.id === 'else' && same(o.files, [folder]), JSON.stringify(o));

    for (const n of [2, 15, 16, 17, 100, 101]) { const got = probe(['list'], many.slice(0, n)); console.log(`      ${n} files: ${got.top.includes('Ask Bob') ? 'there' : 'missing'}, under it ${got.under.length}`); }
    console.log(`      500 files: ${afterMany.top.join(' | ')}`);
    const from = Date.now();
    probe(['do', afterMany.under.at(-1)], many);
    o = await arrives();
    check('500 files arrive in one order', same(o?.files, many), `${o?.files.length} of 500, ${Date.now() - from} ms with the menu`);

    // A path of the network, which here leads back to this PC, and a file that is marked as not being here.
    const far = photo.replace(/^([A-Za-z]):/, '\\\\localhost\\$1$');
    if (fs.existsSync(far)) {
      probe(['do', one.under[0]], [far]);
      o = await arrives();
      check('a path of the network arrives as it is', same(o?.files, [far]), JSON.stringify(o));
    } else console.log('NOTE  no network share here to try');
    execFileSync('attrib', ['+O', report]);
    const away = probe(['list'], [report]);
    probe(['do', 'Something else…'], [report]);
    o = await arrives();
    check('a file that is only marked as here gets the same menu, and its name arrives', away.under.length >= 2 && same(o?.files, [report]), JSON.stringify(o));

    shell.writeShortcutLink(link, 'create', { target: path.join(tools, 'BobFiles.exe'), description: 'Give these files to Bob' });
    probe(['send', link], many.slice(0, 2));
    o = await arrives();
    check('“Send to” hands over two files', o?.from === 'send' && same(o.files, many.slice(0, 2)), JSON.stringify(o));
    // Not waited for, so that whatever Windows puts up meanwhile can be told.
    fs.writeFileSync(path.join(dir, 'names.txt'), many.join('\r\n'), 'utf8');
    const { listWindows } = require('../src/main/input/win32'), old = new Set(listWindows().map((w) => w.id)), sends = spawn(path.join(tools, 'MenuProbe.exe'), ['send', link, path.join(dir, 'names.txt')], { stdio: 'inherit' });
    await sleep(4000);
    for (const w of listWindows().filter((x) => !old.has(x.id))) console.log(`      a window came: ${w.title}`);
    setTimeout(() => sends.kill(), 9000);
    o = await arrives();
    check('“Send to” hands over 500 files as well', o?.from === 'send' && same(o.files, many), `${o?.files.length} of 500`);

    inbox.close();
    probe(['do', one.under[0]], [photo]);
    for (let i = 0; i < 200 && !fs.existsSync(marker); i++) await sleep(25);
    check('Bob is started quietly when he isn’t there', fs.existsSync(marker) && fs.readFileSync(marker, 'utf8') === '--from-windows');
    inbox.look();
    check('and finds the order when he is up', same(orders.splice(0)[0]?.files, [photo]));

    verbs.remove();
    await sleep(400);
    check('one switch, and the line is gone', !probe(['list'], [photo]).top.includes('Ask Bob') && !probe(['list'], [folder]).top.includes('Ask Bob'));
  } catch (e) {
    check('it ran to its end', false, e.stack);
  } finally {
    try { verbs.remove(); } catch {}
    inbox.close();
    fs.rmSync(link, { force: true });
    clearTimeout(watchdog);
    console.log(bad ? `${bad} FAILED` : 'ALL PASSED');
    app.exit(bad ? 1 : 0);
  }
};
