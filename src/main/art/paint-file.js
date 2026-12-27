'use strict';
// New drawings go to Paint as finished PNGs. No clipboard, canvas resizing,
// palette dialogs, or input into a possibly unrelated foreground window.
const path = require('node:path');
const fs = require('node:fs/promises');
const { randomBytes } = require('node:crypto');
const { setTimeout: pause } = require('node:timers/promises');
const { saveNew } = require('../save-once');
const { untilStopped } = require('./pending');

const PNG = 'data:image/png;base64,';
const HEADER = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const END = Buffer.from('0000000049454e44ae426082', 'hex');
const LIMIT = 40 << 20;

// Only the PNG encoded and checked by the easel can become a file. Reject a
// partial reply here, before a damaged image can be handed to another app.
function pngBytes(image) {
  let bytes;
  if (image instanceof Uint8Array && image.byteLength <= LIMIT) bytes = Buffer.from(image.buffer, image.byteOffset, image.byteLength);
  else if (typeof image === 'string' && image.startsWith(PNG) && image.length <= (56 << 20)) bytes = Buffer.from(image.slice(PNG.length), 'base64');
  if (!bytes || bytes.length < 57 || bytes.length > LIMIT || !bytes.subarray(0, 16).equals(HEADER) || !bytes.subarray(-12).equals(END)
    || [bytes.readUInt32BE(16), bytes.readUInt32BE(20)].some((n) => !n || n > 4096)) throw new Error('The drawing didn’t come through as a complete PNG.');
  return bytes;
}

// A fresh name also distinguishes this request from an older drawing still
// open in Paint. No part of the request can name a directory or an executable.
async function saveDrawing(folder, title, image, signal) {
  signal.throwIfAborted();
  const bytes = pngBytes(image);
  if (!path.isAbsolute(folder)) throw new Error('Pictures is unavailable.');
  const subject = [...String(title || '').replace(/[^\p{L}\p{N} ()_-]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, 52).join('').trim();
  const leaf = (subject || 'Drawing') + ' - ' + randomBytes(5).toString('hex') + '.png';
  const dir = path.join(folder, 'Bob');
  await fs.mkdir(dir, { recursive: true });
  // Pictures can be redirected by Windows. A link inside it must not send a
  // drawing somewhere else, including while another export is ahead of it.
  const checkDestination = async () => {
    signal.throwIfAborted();
    if (!(await fs.lstat(dir)).isDirectory()) throw new Error('The drawing folder isn’t available.');
  };
  const { file } = await saveNew(path.join(dir, leaf), bytes, { checkDestination, check: () => signal.throwIfAborted() });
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

// A splash can show the file name and answer once before Paint hangs. Check
// the same document in the same process several times before releasing a job
// that depends on it. Once found, the Windows helper can check just that HWND.
async function confirmDrawing(input, file, signal, { wait = pause, attempts = 50, interval = 160 } = {}) {
  let last = null, replies = 0;
  for (let i = 0; i < attempts; i++) {
    signal.throwIfAborted();
    const front = last && input.lookup ? input.lookup(last.id) : input.front?.();
    const found = front && showsFile(front, file) ? front : input.listWindows().find((w) => showsFile(w, file));
    if (!found?.id || String(last?.id) !== String(found.id) || last?.pid !== found.pid) replies = 0;
    if (found?.id && (input.raw?.responsive?.(found.id) ?? true)) {
      if (++replies === 3) return found;
    } else replies = 0;
    last = found;
    if (i + 1 < attempts) await untilStopped(signal, () => wait(interval, undefined, { signal }));
  }
  return null;
}

async function openDrawing(agent, file, signal, { timeout = 10000, ...options } = {}) {
  // For adapters without the Windows shell helper. Include the launch itself
  // in the wait. A late launch is never retried.
  const until = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
  await untilStopped(until, () => agent.open('Paint', { name: 'Paint', cmd: ['mspaint.exe', file] }, until));
  return !!(await confirmDrawing(agent.input, file, until, options));
}

module.exports = { saveDrawing, openDrawing, confirmDrawing, showsFile, pngBytes };
