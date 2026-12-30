'use strict';
// The text that Photoshop is given to run: the fixed functions in ./script, and behind them one call with what is to be done
// as plain data. Everything in that data that is no simple letter goes in as an escape, so there is no name, no path and no
// sentence that could end a string and begin a command.
const fs = require('fs');
const path = require('path');

const FILES = ['core.jsx', 'steps.jsx', 'light.jsx', 'main.jsx'];
let text = '';
const source = () => (text ||= FILES.map((f) => fs.readFileSync(path.join(__dirname, 'script', f), 'utf8')).join('\n'));

const string = (s) => `"${[...Array(s.length).keys()].map((i) => (/[A-Za-z0-9 _.,:;=+()-]/.test(s[i]) ? s[i] : `\\u${s.charCodeAt(i).toString(16).padStart(4, '0')}`)).join('')}"`;

/** A value as a literal of plain ASCII letters. */
function literal(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') { if (!Number.isFinite(v)) throw new TypeError('no such number'); return v < 0 ? `(${v})` : String(v); }
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'string') return string(v);
  if (Array.isArray(v)) return `[${v.map(literal).join(',')}]`;
  if (Object.getPrototypeOf(v) === Object.prototype) return `{${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${string(k)}:${literal(x)}`).join(',')}}`;
  throw new TypeError('that can’t be handed over');
}

/** @param job see ./script/main.jsx */
const codeFor = (job) => `${source()}\nBobPs.main(${literal(job)});`;

module.exports = { codeFor, literal, source, FILES };
