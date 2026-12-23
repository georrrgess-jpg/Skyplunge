'use strict';
// Sheets of all of Bob's faces, to be looked at:  electron test/faces.js FOLDER [only,these]
// The same page is there to be opened with ?look=light&kind=motion&accent=62BDFF&calm.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const [folder, only] = process.argv.slice(process.argv.findIndex((a) => /faces\.js$/.test(a)) + 1);
const SHEETS = { 'faces-dark': { look: 'dark' }, 'faces-light': { look: 'light' }, 'faces-motion': { look: 'dark', kind: 'motion' }, 'faces-still': { look: 'light', calm: '1' }, 'faces-sky': { look: 'dark', accent: '62BDFF' } };

app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  for (const [name, query] of Object.entries(SHEETS)) {
    const win = new BrowserWindow({ show: false, width: 1600, height: 1000, webPreferences: { offscreen: true } });
    win.webContents.on('console-message', (e) => e.level === 'error' && console.log(name, e.message));
    await win.loadFile(path.join(__dirname, 'faces.html'), { query: { ...query, ...(only ? { only } : {}) } });
    for (let i = 0; i < 300 && win.getTitle() !== 'ready'; i++) await new Promise((r) => setTimeout(r, 100));
    const [w, h] = await win.webContents.executeJavaScript('[document.body.scrollWidth, document.body.scrollHeight]');
    win.setContentSize(w, h);
    await new Promise((r) => setTimeout(r, 700));
    fs.writeFileSync(path.join(folder, `${name}.png`), (await win.webContents.capturePage()).toPNG());
    console.log(name, w, h);
    win.destroy();
  }
  app.exit(0);
});
app.on('window-all-closed', () => {});
