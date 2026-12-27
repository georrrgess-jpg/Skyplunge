'use strict';
// New drawings go to Paint as finished PNGs. No clipboard, canvas resizing,
// palette dialogs, or input into a possibly unrelated foreground window.
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { setTimeout: pause } = require('node:timers/promises');
const { saveNew } = require('../save-once');

const PNG = 'data:image/png;base64,';
const SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');

// A fresh name also distinguishes this request from an older drawing still
// open in Paint. No part of the request can name a directory or an executable.
async function saveDrawing(folder, title, image, signal) {
  signal.throwIfAborted();
  if (!image?.startsWith(PNG) || image.length > 56 * 1024 * 1024) throw new Error('Invalid drawing');
  const bytes = Buffer.from(image.slice(PNG.length), 'base64');
  if (!bytes.subarray(0, 8).equals(SIGNATURE)) throw new Error('Invalid PNG');
  const subject = String(title || '').replace(/[^\p{L}\p{N} ()_-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 52).trim();
  const leaf = (subject || 'Drawing') + ' - ' + randomBytes(5).toString('hex') + '.png';
  const { file } = await saveNew(path.join(folder, 'Bob', leaf), bytes, { check: () => signal.throwIfAborted() });
  return file;
}

// Windows versions differ on showing extensions. Do not accept a file name
// shown in Explorer, a web page named "Paint", or a still-launching splash.
function showsFile(w, file) {
  if (!/^mspaint(?:\.exe)?$/i.test(w.exe || '') || w.minimized) return false;
  const title = String(w.title || '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/^[*●•]\s*/, '').trim().toLowerCase();
  const { base, name } = path.parse(file.toLowerCase());
  return [base, name].some((part) => title === part || (title.startsWith(part) && /^ [-–—] /.test(title.slice(part.length))));
}

async function openDrawing(agent, file, signal, { wait = pause, attempts = 50 } = {}) {
  signal.throwIfAborted();
  await agent.open('Paint', { name: 'Paint', cmd: ['mspaint.exe', file] }, signal);
  // A process starting is not evidence the drawing opened. Check for a
  // stable, responsive window. Never force focus if the user has moved on.
  let last = null;
  for (let i = 0; i < attempts; i++) {
    signal.throwIfAborted();
    const found = agent.input.listWindows().find((w) => showsFile(w, file));
    if (found?.id && last === found.id && (agent.input.raw?.responsive?.(found.id) ?? true)) return true;
    last = found?.id;
    await wait(160, undefined, { signal });
  }
  return false;
}

module.exports = { saveDrawing, openDrawing, showsFile };
