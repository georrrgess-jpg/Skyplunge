'use strict';
// MCP, the common way for apps to offer what they can do to an assistant. A server is
// somewhere on the web (streamable HTTP) or a program on this PC that Bob starts (stdio).
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { Trouble, request } = require('./net');
const { straight } = require('./mcp-auth');

const VERSION = '2025-06-18', KNOWN = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const CALL_MS = 60000, START_MS = 90000; // the first start of a local one may have to download it
const MOST_TOOLS = 400;

/** The messages in a stream of server-sent events, whole ones only. */
function messages(stream) {
  const end = Math.max(stream.lastIndexOf('\n\n'), stream.lastIndexOf('\r\n\r\n'));
  if (end < 0) return [];
  return stream.slice(0, end + 4).split(/\r?\n\r?\n/).map((e) => e.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).replace(/^ /, '')).join('\n')).filter(Boolean).flatMap((data) => {
    try {
      return [JSON.parse(data)].flat();
    } catch {
      return [];
    }
  });
}

/** What Bob says to the few things that a server may ask of him. */
const reply = (m) => ({ jsonrpc: '2.0', id: m.id, ...(m.method === 'ping' ? { result: {} } : { error: { code: -32601, message: 'Not supported' } }) });
const asksUs = (m) => m && m.method && m.id !== undefined;

class HttpLink {
  /** @param pass gives the sign-in, where one is needed: get({ again }) */
  constructor({ fetch, url, who, pass = null, token = '' }) {
    Object.assign(this, { fetch: straight(fetch, who), url, who, pass, token });
  }

  async open() {}

  async post(message, { signal, wait = CALL_MS } = {}) {
    const wanted = message.id, seen = new Set();
    for (const again of [false, true]) {
      const key = this.pass ? await this.pass.get({ again }) : this.token;
      let answer = null;
      const look = (text) => {
        for (const m of messages(text)) {
          if (m.id === wanted && !m.method) answer = m;
          else if (asksUs(m) && !seen.has(m.id)) {
            seen.add(m.id);
            this.post(reply(m)).catch(() => {});
          }
        }
        return !!answer;
      };
      const r = await this.send({
        method: 'POST', who: this.who, wait, signal, body: JSON.stringify(message),
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(this.session ? { 'Mcp-Session-Id': this.session } : {}), ...(this.version ? { 'MCP-Protocol-Version': this.version } : {}), ...(key ? { Authorization: `Bearer ${key}` } : {}) },
        enough: (text, headers) => wanted !== undefined && /event-stream/.test(headers.get('content-type') || '') && look(text),
      });
      if (r.status === 401) {
        if (this.pass && !again && this.pass.pass.refresh) continue;
        throw Object.assign(new Trouble(this.pass ? `Your sign-in with ${this.who} has ended. Sign in again under Connections.` : `${this.who} wants you to sign in first.`, 'auth'), { challenge: r.headers.get('www-authenticate') || '', signIn: true });
      }
      if (r.status === 404 && this.session) throw Object.assign(new Trouble(`${this.who} has forgotten this conversation.`, 'gone'), { over: true });
      if (r.status === 403) throw new Trouble(`${this.who} does not allow that with this sign-in.`, 'auth');
      if (!r.ok && r.status < 500 && !/json/.test(r.headers.get('content-type') || '')) throw new Trouble(`${this.who} does not speak MCP at this address.`, 'odd');
      if (r.status >= 500) throw new Trouble(`${this.who} has a problem of its own right now. Try again later.`, 'offline');
      this.session = r.headers.get('mcp-session-id') || this.session;
      if (wanted === undefined) return null;
      if (!answer && /json/.test(r.headers.get('content-type') || '')) answer = [r.json()].flat().find((m) => m.id === wanted || (m.error && m.id == null));
      if (!answer) throw new Trouble(`${this.who} did not answer.`, 'odd');
      return answer;
    }
  }

  /**
   * A request may carry what the user said, so it never follows where the server points. Many servers only want
   * the slash at the end of their own address, or none, and that much is found without trusting anybody.
   */
  async send(options) {
    try {
      return await request(this.fetch, this.url, options);
    } catch (e) {
      if (!e.moved || this.session || this.turned) throw e;
      this.turned = true;
      const u = new URL(this.url);
      u.pathname = u.pathname.endsWith('/') ? u.pathname.slice(0, -1) : `${u.pathname}/`;
      const r = await request(this.fetch, u.href, options);
      this.url = u.href;
      return r;
    }
  }

  close() {
    // Only a courtesy: the other side forgets by itself.
    if (this.session) request(this.fetch, this.url, { method: 'DELETE', wait: 3000, headers: { 'Mcp-Session-Id': this.session, ...(this.pass?.pass.access || this.token ? { Authorization: `Bearer ${this.pass?.pass.access || this.token}` } : {}) } }).catch(() => {});
    this.session = null;
  }
}

// ------------------------------------------------------------- programs on this PC ---
/** `KEY=value npx -y "my server"` to { env, file, args } */
function readCommand(line) {
  const words = [...String(line).matchAll(/((?:[^\s"']|"[^"]*"|'[^']*')+)/g)].map((m) => m[1].replace(/"([^"]*)"|'([^']*)'/g, (_, a, b) => a ?? b));
  const env = {};
  while (/^[A-Za-z_]\w*=/.test(words[0] || '')) {
    const [k, ...v] = words.shift().split('=');
    env[k] = v.join('=');
  }
  if (!words.length) throw new Trouble('Enter the command that starts the program, such as npx -y some-server.');
  return { env, file: words[0], args: words.slice(1) };
}

// Such a program is somebody else's. It gets what it needs to run, and none of what else is in Bob's surroundings.
const SHARED = ['PATH', 'Path', 'PATHEXT', 'HOME', 'USER', 'LANG', 'SHELL', 'TERM', 'TMPDIR', 'TEMP', 'TMP', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'USERNAME', 'HOMEDRIVE', 'HOMEPATH', 'SYSTEMROOT', 'SystemRoot', 'SYSTEMDRIVE', 'SystemDrive', 'WINDIR', 'windir', 'COMSPEC', 'ComSpec', 'PROGRAMFILES', 'ProgramFiles', 'ProgramFiles(x86)', 'ProgramData', 'PROCESSOR_ARCHITECTURE'];

/** npx and the like are scripts on Windows, which only its own shell can start; every part is quoted for that. */
function forWindows(file, args, env = process.env) {
  const ends = (env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';');
  const has = /\.\w+$/.test(file) ? [''] : ends;
  const places = /[\\/]/.test(file) ? [''] : (env.Path || env.PATH || '').split(';');
  let found = file;
  search: for (const dir of places) {
    for (const end of has) {
      const full = path.win32.join(dir || '', file + end);
      if (fs.existsSync(full)) {
        found = full;
        break search;
      }
    }
  }
  if (!/\.(?:cmd|bat)$/i.test(found)) return { file: found, args, options: {} };
  // The shell reads a new line as the next command, and no quoting changes that.
  if ([found, ...args].some((x) => /[\r\n\0]/.test(x))) throw new Trouble('The command that starts this program has a line break in it. Enter it again in one line.', 'refused');
  // As the module cross-spawn does it: quoted for the program itself, then for the shell. The scripts
  // that npm puts into .bin hand their words on once more.
  const shell = (x) => x.replace(/([()\][%!^"`<>&|;, *?])/g, '^$1'), twice = /node_modules[\\/]\.bin[\\/][^\\/]+$/i.test(found);
  const quoted = (x) => shell(`"${x.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, '$1$1')}"`);
  // Other scripts read their words a second time as well, where a quotation mark inside one ends the quotes.
  if (!twice && args.some((x) => /"/.test(x) && /[&|<>^]/.test(x))) throw new Trouble('Windows would take part of that command for a command of its own. Leave out the quotation marks or the & | < > ^ in it.', 'refused');
  const line = [shell(path.win32.normalize(found)), ...args.map((x) => (twice ? shell(quoted(x)) : quoted(x)))].join(' ');
  return { file: env.ComSpec || env.COMSPEC || 'cmd.exe', args: ['/d', '/s', '/c', `"${line}"`], options: { windowsVerbatimArguments: true } };
}

class StdioLink {
  constructor({ command, who }) {
    Object.assign(this, { command, who, waiting: new Map(), said: '' });
  }

  async open() {
    const { env, file, args } = readCommand(this.command);
    const own = Object.fromEntries(SHARED.filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
    const how = process.platform === 'win32' ? forWindows(file, args) : { file, args, options: {} };
    const child = (this.child = spawn(how.file, how.args, { ...how.options, env: { ...own, ...env }, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }));
    let rest = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      const lines = (rest + d).split('\n');
      rest = lines.pop();
      if (rest.length > 20e6) return this.end(new Trouble(`${this.who} sent more than I can take in at once.`));
      for (const l of lines) this.hear(l);
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => (this.said = (this.said + d).slice(-2000)));
    child.stdin.on('error', () => {});
    child.on('error', (e) => this.end(new Trouble(e.code === 'ENOENT' ? `I found no program called “${file}” on this PC. Install it first, or enter its full path.` : `I could not start ${this.who}.`, 'gone')));
    child.on('exit', () => {
      const why = this.said.trim().split('\n').filter((l) => /\S/.test(l)).at(-1);
      this.end(new Trouble(`${this.who} stopped by itself${why ? `: ${why.trim().slice(0, 160)}` : ''}.`, 'offline'));
    });
  }

  hear(line) {
    let all;
    try {
      all = [JSON.parse(line)].flat();
    } catch {
      return; // some print a greeting there
    }
    for (const m of all) {
      if (asksUs(m)) this.write(reply(m));
      else if (this.waiting.has(m?.id)) this.waiting.get(m.id)(m);
    }
  }

  write(message) {
    this.child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  end(e) {
    this.over = this.over || e;
    for (const fn of [...this.waiting.values()]) fn(null);
  }

  post(message, { signal, wait = CALL_MS } = {}) {
    if (this.over) return Promise.reject(this.over);
    this.write(message);
    if (message.id === undefined) return Promise.resolve(null);
    return new Promise((resolve, reject) => {
      const done = (fn, v) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', stop);
        this.waiting.delete(message.id);
        fn(v);
      };
      const stop = () => done(reject, Object.assign(new Trouble('Stopped.', 'stopped'), { name: 'Aborted' }));
      const timer = setTimeout(() => done(reject, new Trouble(`${this.who} did not answer in time. Try again in a moment.`, 'slow')), wait);
      signal?.addEventListener('abort', stop, { once: true });
      this.waiting.set(message.id, (m) => (m ? done(resolve, m) : done(reject, this.over)));
    });
  }

  /** @param now there is no time to wait for it to finish, as Bob is closing */
  close(now = false) {
    const { child } = this;
    this.end(new Trouble(`${this.who} is closed.`, 'offline'));
    if (!child || child.exitCode !== null || !child.pid) return;
    child.stdin.end(); // which is how they are asked to finish
    const kill = () => {
      if (child.exitCode !== null || child.signalCode) return;
      if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, timeout: 3000 }); // with what it started itself
      else child.kill();
    };
    if (now) return kill();
    setTimeout(kill, 1500).unref();
  }
}

// ------------------------------------------------------------------ one server ---
class Mcp {
  constructor(link) {
    Object.assign(this, { link, count: 0, ready: null });
  }

  async ask(method, params, options) {
    const id = ++this.count;
    const stop = () => this.link.post({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: id, reason: 'The user stopped it' } }).catch(() => {});
    options?.signal?.addEventListener('abort', stop, { once: true });
    try {
      const m = await this.link.post({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) }, options);
      if (m.error) throw new Trouble(`${this.link.who} said: ${String(m.error.message || 'something went wrong').slice(0, 300)}`, 'refused');
      return m.result || {};
    } finally {
      options?.signal?.removeEventListener('abort', stop);
    }
  }

  /** @returns { title, tools } */
  open() {
    this.ready ||= this.start().catch((e) => {
      this.ready = null;
      this.link.close();
      throw e;
    });
    return this.ready;
  }

  async start() {
    await this.link.open();
    const hello = await this.ask('initialize', { protocolVersion: VERSION, capabilities: {}, clientInfo: { name: 'Bob', version: require('../../../package.json').version } }, { wait: START_MS });
    if (!KNOWN.includes(hello.protocolVersion)) throw new Trouble(`${this.link.who} speaks a version of MCP that I do not know.`, 'odd');
    this.link.version = hello.protocolVersion;
    await this.link.post({ jsonrpc: '2.0', method: 'notifications/initialized' });
    const tools = [];
    for (let cursor; tools.length < MOST_TOOLS; ) {
      const r = hello.capabilities?.tools ? await this.ask('tools/list', cursor ? { cursor } : {}) : {};
      tools.push(...(r.tools || []).filter((t) => typeof t.name === 'string'));
      if (!r.nextCursor || r.nextCursor === cursor) break;
      cursor = r.nextCursor;
    }
    return { title: String(hello.serverInfo?.title || hello.serverInfo?.name || '').slice(0, 60), tools };
  }

  async call(name, args, { signal } = {}) {
    await this.open();
    const run = () => this.ask('tools/call', { name, arguments: args }, { signal });
    try {
      return await run();
    } catch (e) {
      // It never began, so it can be sent once more. After any other failure nobody knows, and doing it twice is worse.
      if (!e.over) throw e;
      this.link.session = this.ready = null;
      await this.open();
      return run();
    }
  }

  close(now) {
    this.link.close(now);
    this.ready = null;
  }
}

module.exports = { Mcp, HttpLink, StdioLink, readCommand, forWindows, messages };
