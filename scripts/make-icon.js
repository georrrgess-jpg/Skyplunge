'use strict';
// Renders the app icon from Bob's own drawing code: npm run icons
const { app, BrowserWindow, protocol, net } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const ROOT = path.join(__dirname, '..');

protocol.registerSchemesAsPrivileged([{ scheme: 'bob', privileges: { standard: true, secure: true } }]);
app.whenReady().then(async () => {
  protocol.handle('bob', (r) => {
    const p = new URL(r.url).pathname;
    return p === '/blank' ? new Response('<!doctype html><canvas id=c></canvas>', { headers: { 'content-type': 'text/html' } }) : net.fetch(pathToFileURL(path.join(ROOT, 'src/renderer', p)).toString());
  });
  const win = new BrowserWindow({ show: false });
  await win.loadURL('bob://app/blank');
  const url = await win.webContents.executeJavaScript(`import('/bob.js').then(({ Bob }) => {
    const b = new Bob(document.getElementById('c'), { size: 356, still: true });
    b.blink = 0; b.draw(0);
    const out = new OffscreenCanvas(512, 512);
    out.getContext('2d').drawImage(b.canvas, 0, 0, b.canvas.width, b.canvas.height, -100, -100, 712, 712);
    return out.convertToBlob({ type: 'image/png' }).then((x) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(x); }));
  })`);
  fs.writeFileSync(path.join(ROOT, 'assets', 'icon.png'), Buffer.from(url.split(',')[1], 'base64'));
  app.quit();
});
