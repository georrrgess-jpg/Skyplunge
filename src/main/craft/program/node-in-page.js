'use strict';
// Runs the tests of a small JavaScript tool in a page instead of in Node: there they have no files, no network and no other
// programs, whatever is in them, and nobody has to have Node on their PC. What such tools use of Node is made anew here,
// in memory. This function is sent into the page as text and can only use what is in it.
const { posix } = require('path');
const CAN = ['assert', 'assert/strict', 'test', 'path', 'path/posix', 'fs', 'fs/promises', 'events', 'util', 'os', 'url', 'querystring', 'string_decoder', 'timers', 'timers/promises', 'perf_hooks', 'process', 'buffer'];

/** Only what the tests lead to: a command line beside it that asks questions does not matter to them. */
function reached(files, from) {
  const all = new Map(files), out = new Set(), next = [...from];
  while (next.length) {
    const name = next.pop();
    if (!all.has(name) || out.has(name)) continue;
    out.add(name);
    for (const [, to] of all.get(name).matchAll(/\brequire\(\s*['"](\.[^'"]*)['"]\s*\)/g)) {
      const p = posix.join(posix.dirname(name), to);
      next.push(p, `${p}.js`, `${p}.cjs`, `${p}.json`, `${p}/index.js`);
    }
  }
  return files.filter(([n]) => out.has(n));
}

/** @returns the parts of Node that these files want and that are not here */
function lacks(files) {
  const out = new Set();
  for (const [name, text] of files) if (/\bBuffer\b/.test(text) && /\.c?js$/.test(name)) out.add('Buffer');
  for (const [name, text] of files) if (/\.c?js$/.test(name)) for (const m of text.matchAll(/\brequire\(\s*['"]([^'"./][^'"]*)['"]\s*\)/g)) if (!CAN.includes(m[1].replace(/^node:/, ''))) out.add(m[1]);
  return [...out];
}

/** @param files { name: text }  @param run names of the tests  @returns { ok, failed, skipped, lines: ['…'] } */
async function tests({ files, run, main }) {
  const lines = [], count = { ok: 0, failed: 0, skipped: 0 };
  const show = (v, deep = 0) => {
    if (typeof v === 'string') return deep ? JSON.stringify(v) : v;
    if (typeof v === 'function') return `[Function ${v.name}]`;
    if (v instanceof Error) return `${v.name}: ${v.message}`;
    if (v instanceof Date) return v.toISOString();
    if (typeof v === 'bigint') return `${v}n`;
    if (v instanceof Map) return `Map(${v.size}) ${show([...v], deep + 1)}`;
    if (v instanceof Set) return `Set(${v.size}) ${show([...v], deep + 1)}`;
    if (v && typeof v === 'object') {
      if (deep > 4) return '…';
      const all = Array.isArray(v) ? v.slice(0, 40).map((x) => show(x, deep + 1)) : Object.entries(v).slice(0, 40).map(([k, x]) => `${k}: ${show(x, deep + 1)}`);
      return Array.isArray(v) ? `[ ${all.join(', ')} ]` : `{ ${all.join(', ')} }`;
    }
    return Object.is(v, -0) ? '-0' : String(v);
  };
  const said = (...a) => { if (lines.length < 200) lines.push(a.map((x) => show(x)).join(' ').slice(0, 500)); };

  // --- assert ---
  class AssertionError extends Error { constructor(o) { super(o.message); Object.assign(this, { name: 'AssertionError', code: 'ERR_ASSERTION', actual: o.actual, expected: o.expected }); } }
  const same = (a, b, strict, seen = new Map()) => {
    if (strict ? Object.is(a, b) : a == b || (a !== a && b !== b)) return true; // eslint-disable-line eqeqeq
    if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
    if (strict && Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
    if (seen.get(a) === b) return true;
    seen.set(a, b);
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
    if (a instanceof RegExp && b instanceof RegExp) return String(a) === String(b);
    if (a instanceof Error && b instanceof Error && (a.message !== b.message || a.name !== b.name)) return false;
    if (a instanceof Map && b instanceof Map) return a.size === b.size && [...a].every(([k, v]) => b.has(k) && same(v, b.get(k), strict, seen));
    if (a instanceof Set && b instanceof Set) return a.size === b.size && [...a].every((x) => b.has(x) || [...b].some((y) => same(x, y, strict, seen)));
    const ka = Reflect.ownKeys(a).filter((k) => Object.prototype.propertyIsEnumerable.call(a, k)), kb = Reflect.ownKeys(b).filter((k) => Object.prototype.propertyIsEnumerable.call(b, k));
    return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && same(a[k], b[k], strict, seen));
  };
  const make = (strict) => {
    const fail = (message, how, actual, expected) => { throw message instanceof Error ? message : new AssertionError({ message: message || how, actual, expected }); };
    const fits = (e, want) => {
      if (!want || typeof want === 'string') return true;
      if (want instanceof RegExp) return want.test(String(e));
      if (typeof want === 'function') return want.prototype !== undefined && e instanceof want ? true : Error.isPrototypeOf(want) || want === Error ? false : want.call({}, e) === true;
      return Object.entries(want).every(([k, v]) => (v instanceof RegExp && typeof e[k] === 'string' ? v.test(e[k]) : same(e[k], v, true)));
    };
    const caught = (e, want, m) => { if (!fits(e, want)) { if (typeof want === 'function' || !(e instanceof Error)) throw e; fail(m, `the error does not match ${show(want, 1)}: ${show(e)}`, e, want); } };
    const eq = (a, b, m) => (strict ? Object.is(a, b) : a == b || (a !== a && b !== b)) || fail(m, `Expected ${show(b, 1)} but got ${show(a, 1)}`, a, b); // eslint-disable-line eqeqeq
    const deep = (a, b, m) => same(a, b, strict) || fail(m, `Expected ${show(b, 1)} but got ${show(a, 1)}`, a, b);
    const ok = (v, m) => { v || fail(m, `Expected something true but got ${show(v, 1)}`, v, true); };
    const strictly = (a, b, m) => Object.is(a, b) || fail(m, `Expected ${show(b, 1)} but got ${show(a, 1)}`, a, b);
    return Object.assign((v, m) => ok(v, m), {
      ok, AssertionError, fail: (m) => fail(m, 'Failed'), equal: eq, strictEqual: strictly, deepEqual: deep,
      deepStrictEqual: (a, b, m) => same(a, b, true) || fail(m, `Expected ${show(b, 1)} but got ${show(a, 1)}`, a, b),
      notEqual: (a, b, m) => { if (strict ? Object.is(a, b) : a == b) fail(m, `Expected something other than ${show(a, 1)}`); }, // eslint-disable-line eqeqeq
      notStrictEqual: (a, b, m) => { if (Object.is(a, b)) fail(m, `Expected something other than ${show(a, 1)}`); },
      notDeepEqual: (a, b, m) => { if (same(a, b, strict)) fail(m, `Expected something other than ${show(a, 1)}`); },
      notDeepStrictEqual: (a, b, m) => { if (same(a, b, true)) fail(m, `Expected something other than ${show(a, 1)}`); },
      match: (s, re, m) => re.test(s) || fail(m, `${show(s, 1)} does not match ${re}`, s, re), doesNotMatch: (s, re, m) => { if (re.test(s)) fail(m, `${show(s, 1)} should not match ${re}`); },
      throws(fn, want, m) { let e, threw = false; try { fn(); } catch (x) { e = x; threw = true; } if (!threw) fail(typeof want === 'string' ? want : m, 'Expected it to throw, but it did not'); caught(e, want, m); },
      doesNotThrow(fn, m) { try { fn(); } catch (e) { fail(typeof m === 'string' ? m : '', `It threw: ${show(e)}`); } },
      async rejects(p, want, m) { let e, threw = false; try { await (typeof p === 'function' ? p() : p); } catch (x) { e = x; threw = true; } if (!threw) fail(typeof want === 'string' ? want : m, 'Expected it to reject, but it did not'); caught(e, want, m); },
      async doesNotReject(p, m) { try { await (typeof p === 'function' ? p() : p); } catch (e) { fail(typeof m === 'string' ? m : '', `It rejected: ${show(e)}`); } },
      ifError: (e) => { if (e !== null && e !== undefined) throw e; },
    });
  };
  const strict = make(true), loose = make(false);
  strict.strict = loose.strict = strict;

  // --- test ---
  const root = { name: '', kids: [], before: [], after: [], beforeEach: [], afterEach: [] };
  let at = root;
  const taken = (a) => { const fn = a.find((x) => typeof x === 'function'), o = a.find((x) => x && typeof x === 'object') || {}; return { name: typeof a[0] === 'string' ? a[0] : fn?.name || 'test', fn, o }; };
  const adds = (more = {}) => (...a) => { const { name, fn, o } = taken(a); at.kids.push({ name, fn, ...o, ...more }); return Promise.resolve(); };
  const test = adds();
  const describe = (...a) => { const { name, fn, o } = taken(a), was = at, d = { name, kids: [], before: [], after: [], beforeEach: [], afterEach: [], group: true, ...o }; at.kids.push(d); at = d; try { fn?.(); } finally { at = was; } };
  const hook = (k) => (fn) => at[k].push(fn);
  const spy = (fn = () => {}) => { const calls = [], f = function (...a) { const c = { arguments: a, this: this }; calls.push(c); try { return (c.result = fn.apply(this, a)); } catch (e) { c.error = e; throw e; } }; f.mock = { calls, callCount: () => calls.length, resetCalls: () => (calls.length = 0), restore() {}, mockImplementation: (g) => (fn = g) }; return f; };
  const mock = { fn: spy, method(o, k, g) { const real = o[k], f = spy(g || real); o[k] = f; f.mock.restore = () => (o[k] = real); mock.all.push(f); return f; }, all: [], restoreAll() { mock.all.splice(0).forEach((f) => f.mock.restore()); }, reset() { mock.restoreAll(); } };
  for (const f of [test, describe]) Object.assign(f, { skip: (...a) => at.kids.push({ name: taken(a).name, skip: true }), todo: (...a) => at.kids.push({ name: taken(a).name, skip: true }), only: f });
  Object.assign(test, { test, it: test, describe, suite: describe, before: hook('before'), after: hook('after'), beforeEach: hook('beforeEach'), afterEach: hook('afterEach'), mock, default: test });

  // --- files in memory, and the rest that small tools like to use ---
  const disk = new Map(Object.entries(files).map(([k, v]) => [`/project/${k}`, v]));
  const flat = (p) => { const out = []; for (const s of (String(p).startsWith('/') ? String(p) : `/project/${p}`).split('/')) if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); return `/${out.join('/')}`; };
  const none = (p) => Object.assign(new Error(`ENOENT: no such file or directory, open '${p}'`), { code: 'ENOENT' });
  const isDir = (p) => p === '/' || [...disk.keys()].some((k) => k.startsWith(`${p}/`));
  const fs = {
    existsSync: (p) => disk.has(flat(p)) || isDir(flat(p)),
    readFileSync: (p, enc) => { if (!disk.has(flat(p))) throw none(p); const t = disk.get(flat(p)); return enc ? t : Object.assign(new TextEncoder().encode(t), { toString: () => t }); },
    writeFileSync: (p, t) => { disk.set(flat(p), String(t)); }, appendFileSync: (p, t) => { disk.set(flat(p), (disk.get(flat(p)) || '') + t); },
    unlinkSync: (p) => { if (!disk.delete(flat(p))) throw none(p); }, rmSync: (p) => { for (const k of [...disk.keys()]) if (k === flat(p) || k.startsWith(`${flat(p)}/`)) disk.delete(k); },
    renameSync: (a, b) => { if (!disk.has(flat(a))) throw none(a); disk.set(flat(b), disk.get(flat(a))); disk.delete(flat(a)); }, copyFileSync: (a, b) => { if (!disk.has(flat(a))) throw none(a); disk.set(flat(b), disk.get(flat(a))); },
    mkdirSync: (p) => { disk.set(`${flat(p)}/.dir`, ''); }, mkdtempSync: (p) => { const d = `${flat(p)}${disk.size}`; disk.set(`${d}/.dir`, ''); return d; },
    readdirSync: (p, o) => { const d = flat(p); if (!isDir(d)) throw none(p); const names = [...new Set([...disk.keys()].filter((k) => k.startsWith(`${d}/`)).map((k) => k.slice(d.length + 1).split('/')[0]))].filter((n) => n !== '.dir').sort(); return o?.withFileTypes ? names.map((name) => ({ name, isFile: () => disk.has(`${d}/${name}`), isDirectory: () => !disk.has(`${d}/${name}`) })) : names; },
    statSync: (p) => { const f = flat(p); if (!disk.has(f) && !isDir(f)) throw none(p); return { size: (disk.get(f) || '').length, isFile: () => disk.has(f), isDirectory: () => !disk.has(f), mtimeMs: 0, mtime: new Date(0) }; },
  };
  fs.promises = Object.fromEntries(Object.entries(fs).filter(([k]) => k.endsWith('Sync')).map(([k, f]) => [k.replace('Sync', ''), async (...a) => f(...a)]));
  fs.promises.access = async (p) => { if (!fs.existsSync(p)) throw none(p); };
  const path = {
    sep: '/', delimiter: ':', normalize: (p) => (p.startsWith('/') ? flat(p) : flat(`/${p}`).slice(1) || '.'), join: (...a) => path.normalize(a.filter(Boolean).join('/')), resolve: (...a) => a.reduce((d, p) => (p.startsWith('/') ? flat(p) : flat(`${d}/${p}`)), '/project'),
    basename: (p, e = '') => { const b = p.replace(/\/+$/, '').split('/').pop(); return e && b.endsWith(e) ? b.slice(0, -e.length) : b; }, dirname: (p) => p.replace(/\/[^/]*\/?$/, '') || (p.startsWith('/') ? '/' : '.'), extname: (p) => /[^/.](\.[^./]*)$/.exec(p)?.[1] || '',
    isAbsolute: (p) => p.startsWith('/'), relative: (a, b) => { const x = flat(a).split('/'), y = flat(b).split('/'); while (x.length && y.length && x[0] === y[0]) x.shift(), y.shift(); return [...x.map(() => '..'), ...y].join('/'); }, parse: (p) => { const base = path.basename(p), ext = path.extname(p); return { root: p.startsWith('/') ? '/' : '', dir: path.dirname(p), base, ext, name: base.slice(0, base.length - ext.length) }; },
  };
  path.posix = path;
  class Emitter { on(k, f) { ((this._l ||= {})[k] ||= []).push(f); return this; } addListener(k, f) { return this.on(k, f); } once(k, f) { const g = (...a) => { this.off(k, g); f(...a); }; return this.on(k, g); } off(k, f) { if (this._l?.[k]) this._l[k] = this._l[k].filter((x) => x !== f); return this; } removeListener(k, f) { return this.off(k, f); } emit(k, ...a) { const l = this._l?.[k] || []; l.slice().forEach((f) => f.apply(this, a)); return l.length > 0; } listenerCount(k) { return this._l?.[k]?.length || 0; } }
  Emitter.EventEmitter = Emitter;
  class Exit extends Error {}
  const process = { argv: ['node', `/project/${main || 'index.js'}`], env: {}, platform: 'linux', cwd: () => '/project', exitCode: 0, exit: (n = 0) => { throw new Exit(`process.exit(${n})`); }, stdout: { write: (s) => (said(String(s).replace(/\n$/, '')), true), isTTY: false }, stderr: { write: (s) => (said(String(s).replace(/\n$/, '')), true) }, stdin: { isTTY: true, on() {}, setEncoding() {} }, on() {}, nextTick: (f, ...a) => queueMicrotask(() => f(...a)), hrtime: Object.assign(() => [0, 0], { bigint: () => 0n }), uptime: () => 1, memoryUsage: () => ({ heapUsed: 0 }), version: 'v24.0.0', versions: { node: '24.0.0' } };
  const util = { inspect: (v) => show(v, 1), format: (...a) => { let i = 1; return [String(a[0]).replace(/%[sdifjoO]/g, () => show(a[i++])), ...a.slice(i).map((x) => show(x))].join(' '); }, isDeepStrictEqual: (a, b) => same(a, b, true), promisify: (f) => (...a) => new Promise((y, n) => f(...a, (e, v) => (e ? n(e) : y(v)))), types: {} };
  const timers = { setTimeout: (...a) => setTimeout(...a), clearTimeout: (n) => clearTimeout(n), setInterval: (...a) => setInterval(...a), clearInterval: (n) => clearInterval(n), setImmediate: (f, ...a) => setTimeout(f, 0, ...a) };
  const MODULES = {
    assert: loose, 'assert/strict': strict, test, path, 'path/posix': path, fs, 'fs/promises': fs.promises, events: Emitter, util, process, timers, 'timers/promises': { setTimeout: (ms, v) => new Promise((y) => setTimeout(y, ms, v)) }, os: { EOL: '\n', tmpdir: () => '/tmp', homedir: () => '/home', platform: () => 'linux', cpus: () => [{}] },
    url: { URL, URLSearchParams, fileURLToPath: (u) => decodeURIComponent(String(u).replace(/^file:\/\//, '')), pathToFileURL: (p) => new URL(`file://${flat(p)}`) }, querystring: { parse: (s) => Object.fromEntries(new URLSearchParams(s)), stringify: (o) => String(new URLSearchParams(o)) }, perf_hooks: { performance }, buffer: { Buffer: undefined }, string_decoder: {},
  };

  // --- require ---
  const loaded = new Map();
  const need = (from) => {
    const require = (id) => {
      const plain = id.replace(/^node:/, '');
      if (!/^[./]/.test(id)) { if (Object.prototype.hasOwnProperty.call(MODULES, plain)) return MODULES[plain]; throw new Error(`Cannot find module '${id}'. Only what Node has by itself can be used.`); }
      const base = flat(`${from}/${id}`), name = [base, `${base}.js`, `${base}.cjs`, `${base}.json`, `${base}/index.js`].find((n) => disk.has(n));
      if (!name) throw new Error(`Cannot find module '${id}' from ${from.replace('/project', '.') || '.'}`);
      return load(name).exports;
    };
    require.main = null;
    require.resolve = (id) => id;
    return require;
  };
  const load = (name) => {
    if (loaded.has(name)) return loaded.get(name);
    const module = { exports: {}, filename: name, id: name, children: [] };
    loaded.set(name, module);
    if (name.endsWith('.json')) { module.exports = JSON.parse(disk.get(name)); return module; }
    const dir = path.dirname(name), body = disk.get(name).replace(/^#!.*/, '');
    const quiet = { log: said, info: said, warn: said, error: said, debug: said, table: said, dir: said, group: said, groupEnd() {}, time() {}, timeEnd() {}, assert() {} };
    new Function('module', 'exports', 'require', '__filename', '__dirname', 'process', 'console', 'global', 'setImmediate', `${body}\n//# sourceURL=${name.replace('/project/', '')}`)(module, module.exports, need(dir), name, dir, process, quiet, globalThis, timers.setImmediate);
    return module;
  };
  const where = (e) => (String(e?.stack || '').match(/[\w./-]+\.c?js:\d+(?=:\d+)/g) || []).filter((x) => !/^(?:tests?\.js:1$)/.test(x))[0] || '';
  const told = (e) => `${e?.name && e.name !== 'Error' && e.name !== 'AssertionError' ? `${e.name}: ` : ''}${e?.message ?? show(e)}${where(e) ? ` (${where(e)})` : ''}`;

  const each = async (list, t) => { for (const f of list) await f(t); };
  const walk = async (group, trail, befores, afters) => {
    await each(group.before);
    const b = [...befores, ...group.beforeEach], a = [...group.afterEach, ...afters];
    for (const k of group.kids) {
      const name = [...trail, k.name].join(' › ');
      if (k.skip || k.todo) { count.skipped++; continue; }
      if (k.group) { try { await walk(k, [...trail, k.name], b, a); } catch (e) { count.failed++; lines.push(`not ok ${name}: ${told(e)}`); } continue; }
      const inner = { ...root, kids: [], before: [], after: [], beforeEach: [], afterEach: [] }, own = [];
      const t = { name: k.name, mock, assert: strict, diagnostic: said, skip() {}, todo() {}, plan() {}, after: (f) => own.push(f), before: (f) => f(), beforeEach: (f) => inner.beforeEach.push(f), afterEach: (f) => inner.afterEach.push(f), signal: new AbortController().signal,
        test: async (...x) => { const s = taken(x); await each(inner.beforeEach, t); try { await s.fn?.(t); count.ok++; } catch (e) { count.failed++; lines.push(`not ok ${name} › ${s.name}: ${told(e)}`); } await each(inner.afterEach, t); } };
      t.it = t.test;
      try {
        await each(b, t);
        const r = Promise.resolve(k.fn?.(t));
        await Promise.race([r, new Promise((_, no) => setTimeout(() => no(new Error('This test did not finish within 5 seconds.')), 5000))]);
        count.ok++;
      } catch (e) { count.failed++; lines.push(`not ok ${name}: ${told(e)}`); }
      try { await each([...own, ...a], t); } catch (e) { lines.push(`# after ${name}: ${told(e)}`); }
      mock.restoreAll();
    }
    await each(group.after);
  };
  for (const name of run) {
    try { load(`/project/${name}`); } catch (e) { if (!(e instanceof Exit)) { count.failed++; lines.push(`not ok ${name} could not be loaded: ${told(e)}`); } }
  }
  await walk(root, [], [], []);
  return { ...count, lines };
}

module.exports = { tests, reached, lacks, CAN };
