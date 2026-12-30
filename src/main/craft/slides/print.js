'use strict';
// Turns the pages of ./page.js into a PDF and into pictures, in a window that nobody sees. Within Bob that is a window of
// Electron; the tests put a browser of their own in its place.
const fs = require('fs');
const path = require('path');

const WAIT_MS = 45e3;
/** For tests: { pdf(file, to, { w, h }), png(file, to, { w, h }) } instead of a window */
const set = { printer: null };

function electron() {
  const { BrowserWindow } = process.versions.electron ? require('electron') : {};
  if (!BrowserWindow) return null;
  const within = async (file, size, work) => {
    const win = new BrowserWindow({ show: false, width: Math.min(4000, size.w), height: Math.min(4000, size.h), useContentSize: true, webPreferences: { sandbox: true, javascript: false, partition: 'slides', offscreen: true } });
    let timer;
    try {
      return await Promise.race([(async () => { await win.loadFile(file); return work(win.webContents); })(), new Promise((_, no) => { timer = setTimeout(() => no(new Error('printing took too long')), WAIT_MS); })]);
    } finally {
      clearTimeout(timer);
      if (!win.isDestroyed()) win.destroy();
    }
  };
  return {
    pdf: (file, to, size) => within(file, size, async (wc) => fs.writeFileSync(to, await wc.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } }))),
    // Asked of the page itself, as a picture of the window would end where the screen does.
    png: (file, to, size) => within(file, size, async (wc) => {
      wc.debugger.attach('1.3');
      try {
        const { data } = await wc.debugger.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: size.w, height: size.h, scale: size.scale || 1 } });
        fs.writeFileSync(to, Buffer.from(data, 'base64'));
      } finally { wc.debugger.detach(); }
    }),
  };
}

const printer = () => set.printer || electron();

/** @param html the page  @returns the file, or '' where nothing can print */
async function print(kind, html, to, size) {
  const by = printer();
  if (!by) return '';
  const from = `${to}.html`;
  fs.writeFileSync(from, html);
  try {
    await by[kind](path.resolve(from), to, size);
    return to;
  } finally {
    fs.rmSync(from, { force: true });
  }
}

module.exports = { print, set, can: () => !!printer() };
