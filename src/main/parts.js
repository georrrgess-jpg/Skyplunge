'use strict';
// Parts of the app with a window or a life of their own. Every file in ./parts
// exports (ctx) => api and is called once at start-up. The api can be reached
// by the others as ctx.parts[file name].
//
// ctx: app, screen, clipboard, ClipboardItem, shell, settings, input, eyes, apps, uia, agent, talk, speaker, socket, files, clip,
//      ROOT, isWin, FLOATING (options for a see-through window on top), makeWindow(page, options),
//      windows() the app's own windows, send(win, channel, data), toDip(point),
//      wake({ quiet }) gets Bob up, quiet for something nobody asked for just now; rest(),
//      home: a page in Bob's own window, see home.js,
//      note(text) into bob.log, keys(again) whether the wake shortcut is his, tried again if need be,
//      listen(getWindow, channel, fn) messages from that window only, onSettings(fn), onQuit(fn), parts
const fs = require('fs');
const path = require('path');

function loadParts(ctx) {
  const dir = path.join(__dirname, 'parts');
  ctx.parts = {};
  for (const f of (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((x) => x.endsWith('.js')).sort()) {
    try {
      ctx.parts[path.basename(f, '.js')] = require(path.join(dir, f))(ctx) || {};
    } catch (e) {
      (ctx.note || console.error)(`Part ${f} did not start: ${e?.stack || e}`); // the rest of Bob still works
      (ctx.lame ||= []).push(path.basename(f, '.js')); // and parts/trouble.js says what does not
    }
  }
  return ctx.parts;
}

module.exports = { loadParts };
