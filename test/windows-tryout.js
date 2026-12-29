'use strict';
// For a day only: which way of telling Windows about "Ask Bob" holds for more than a hundred files, and which for "Send to".
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync, spawnSync, spawn } = require('child_process');
const { shell } = require('electron');
const { helper } = require('../windows-menu/build');
const { Verbs, CLASS, CLASSES } = require('../src/main/right-click/verbs');
const { Inbox } = require('../src/main/right-click/inbox');
const { windowsRegistry, tell } = require('../src/main/right-click/registry');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = async ({ app }) => {
  setTimeout(() => app.exit(1), 400000);
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ask-bob-'))), tools = path.join(dir, 'tools'), files = path.join(dir, 'Files'), orders = [];
  const sendTo = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'SendTo');
  const registry = windowsRegistry(), verbs = new Verbs({ registry, changed: () => tell() }), inbox = new Inbox(path.join(dir, 'inbox'), (o) => orders.push(o));
  const csc = path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'), list = path.join(dir, 'names.txt');
  try {
    for (const d of [tools, files]) fs.mkdirSync(d, { recursive: true });
    helper(tools);
    execFileSync(csc, ['/nologo', '/target:exe', '/platform:x64', `/out:${path.join(tools, 'MenuProbe.exe')}`, '/reference:System.Windows.Forms.dll', path.join(__dirname, 'windows-menu-probe.cs')], { stdio: 'inherit' });
    const many = Array.from({ length: 500 }, (_, i) => { const f = path.join(files, `Picture ${i} from a long summer by the sea.jpg`); fs.writeFileSync(f, 'x'); return f; });
    const probe = (how, names) => {
      fs.writeFileSync(list, names.join('\r\n'), 'utf8');
      const got = spawnSync(path.join(tools, 'MenuProbe.exe'), [...how, list], { encoding: 'utf8', timeout: 12000 });
      return `${(got.stdout || '').split(/\r?\n/).filter((l) => /^(?:line Ask|line Try|under|done|dropped)/.test(l)).join(', ')} ${got.stderr || ''}${got.error?.code || ''}`.slice(0, 500);
    };
    const arrives = async (ms = 5000) => { for (let i = 0; i < ms / 25 && !orders.length; i++) await sleep(25); const o = orders.splice(0)[0]; return o ? `${o.files.length} files, ${o.id}, ${o.from}` : 'nothing'; };
    verbs.add({ helper: path.join(tools, 'BobFiles.exe'), program: path.join(tools, 'MenuProbe.exe'), inbox: inbox.dir }, {});
    inbox.open();
    const at = `${CLASSES}\\SystemFileAssociations\\.jpg\\shell\\AskBob`, two = `${CLASSES}\\SystemFileAssociations\\.jpg\\shell\\TryPlain`;
    const see = async (what) => { tell(); await sleep(700); for (const n of [1, 100, 500]) console.log(`TRY   ${what}, ${n} files: ${probe(['list'], many.slice(0, n))}`); };
    registry.write(two, 'MUIVerb', 'Try plain'); registry.write(two, 'MultiSelectModel', 'Player'); registry.write(`${two}\\command`, 'DelegateExecute', CLASS);
    await see('a plain line beside it');
    console.log(`TRY   plain do: ${probe(['do', 'Try plain'], many)} -> ${await arrives()}`);
    registry.write(at, 'AppliesTo', 'System.FileExtension:=".jpg"');
    registry.write(`${at}\\command`, 'DelegateExecute', CLASS);
    await see('the parent with a command of its own');
    console.log(`TRY   parent do: ${probe(['do', 'Ask Bob'], many)} -> ${await arrives()}`);
    for (const v of ['1smaller', '4else']) registry.write(`${CLASSES}\\Bob.Menu.picture\\shell\\${v}`, 'MultiSelectModel', 'Document');
    await see('two of the lines as Document');

    // --- Send to ---
    const exe = path.join(tools, 'BobFiles.exe'), link = path.join(sendTo, 'Bob test.lnk'), odd = path.join(sendTo, 'Bob test.bobsend');
    shell.writeShortcutLink(link, 'create', { target: exe });
    registry.write(`${CLASSES}\\Applications\\BobFiles.exe\\shell\\open\\DropTarget`, 'Clsid', CLASS);
    tell(); await sleep(700);
    console.log(`TRY   Applications DropTarget: ${probe(['send', link], many)} -> ${await arrives()}`);
    registry.write(`${CLASSES}\\.bobsend`, '', 'Bob.Send');
    registry.write(`${CLASSES}\\Bob.Send`, '', 'Bob');
    registry.write(`${CLASSES}\\Bob.Send\\shellex\\DropHandler`, '', CLASS);
    fs.writeFileSync(odd, '');
    tell(); await sleep(700);
    console.log(`TRY   DropHandler, 2: ${probe(['send', odd], many.slice(0, 2))} -> ${await arrives()}`);
    console.log(`TRY   DropHandler, 500: ${probe(['send', odd], many)} -> ${await arrives()}`);
    fs.rmSync(odd, { force: true }); fs.rmSync(link, { force: true });
  } catch (e) { console.log(`TRY   failed ${e.stack}`); }
  app.exit(0);
};
