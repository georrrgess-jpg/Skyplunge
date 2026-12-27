'use strict';
// Run with node test/evidence-electron.js [--packaged]. Load the actual reader
// in Electron with a disposable home, without launching Bob or contacting a model.
const { home } = require('./own-home');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { once } = require('node:events');
const { docx, xlsx, pdf, put } = require('./pretend-docs');
const profile = path.join(home, 'reader-profile');
if (!process.versions.electron) {
  const env = { ...process.env, BOB_CHECK_READER: process.argv.includes('--packaged') ? 'packaged' : 'source' };
  delete env.ELECTRON_RUN_AS_NODE;
  fs.mkdirSync(profile, { recursive: true });
  const result = require('node:child_process').spawnSync(require('electron'), [
    '--user-data-dir=' + profile, '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND', __filename,
  ], { env, stdio: 'inherit', windowsHide: true, timeout: 55000 });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} else {
  const { app } = require('electron');
  const mode = process.env.BOB_CHECK_READER;
  if (!mode || app.commandLine.getSwitchValue('user-data-dir') !== profile) {
    console.error('Run this check with node test/evidence-electron.js');
    app.exit(1);
  } else {
    app.setPath('userData', profile);
    app.setPath('sessionData', profile);
    app.disableHardwareAcceleration();
    setTimeout(() => { console.error('The document comparison timed out.'); app.exit(1); }, 45000);
    app.whenReady().then(async () => {
      const root = mode === 'packaged' ? path.resolve(__dirname, '..', process.env.BOB_TEST_DIST || 'dist', 'win-unpacked/resources/app.asar') : path.join(__dirname, '..');
      if (mode === 'packaged') assert.equal(require(path.join(root, 'package.json')).version, require('../package.json').version, 'Build this version before testing the package.');
      const install = require(path.join(root, 'src/main/parts/evidence.js'));
      const docs = {
        'Quote.pdf': pdf(['Vendor: Paper Mill', 'Total: $42.00']),
        'Offer.docx': docx('Vendor: Stationery Store', 'Total: $29.00'),
        'Figures.xlsx': xlsx('Budget', [['Vendor', 'Total'], ['Bindery', 21.5]]),
        'Notes.txt': 'Vendor: Studio Ink\nTotal: $11.00',
      };
      put(home, docs);
      const filePaths = Object.keys(docs).map((name) => path.join(home, name));
      const { EventEmitter } = require('node:events');
      const talk = Object.assign(new EventEmitter(), { use() {} });
      const win = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => true, isDestroyed: () => false });
      let page;
      const ctx = {
        app, talk, settings: { key: () => false },
        home: { page: (_, api) => { page = api; }, window: () => win, tell: (_, event) => { if (event.finished) talk.emit('done'); } },
        electron: { dialog: { showOpenDialog: async () => ({ filePaths }) } },
      };
      install(ctx);
      const { session } = await page.enter(), choices = await page.choose({ session }), done = once(talk, 'done');
      const { table: { id } } = await page.start({ session, ids: choices.map((c) => c.id), name: 'Quotes', fields: ['Vendor', 'Total'] });
      await done;
      const { table } = await page.view({ session, id });
      assert.equal(table.failed, 0, JSON.stringify(table.rows.map((r) => r.warning)));
      assert.deepEqual(table.rows.map((r) => r.cells[0]?.value), ['Paper Mill', 'Stationery Store', 'Bindery', 'Studio Ink']);
      assert.ok(table.rows.every((r) => r.cells.every((c) => c?.quote.includes(c.value))));
      page.leave(session);
      const again = install(ctx);
      assert.equal(again.list()[0].done, 4);
      await again.drop(id);
      assert.ok(filePaths.every((f) => fs.existsSync(f)));
      console.log('Electron ' + mode + ' passed. Verified four document formats, quoted values, restart and removal.');
    }).then(() => app.exit(0), (e) => { console.error(e); app.exit(1); });
  }
}
