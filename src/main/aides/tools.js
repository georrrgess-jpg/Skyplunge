'use strict';
// The three AI programs for the command line that take whole jobs: where they are on this PC, how they are started, and what
// their streams of lines mean. Each is started as its maker publishes it, with the user's own sign-in, in one folder, without
// a shell of ours and with the narrowest set of permissions that still lets it edit files. The facts are from the makers'
// documentation and from runs of the real programs on 30 December 2026 (see reports/90-aides.md).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { matching, exists } = require('../craft/find');
const { run: runIt } = require('../craft/run');

/**
 * Which kinds of sign-in Bob may use by himself. The one place to change when the makers' terms change:
 *   plan  the user's own subscription    key  a key of the user's own that is paid per use
 * Only what the makers' own pages allow is on. What is off is not lost: Bob then prepares the job and the user starts it.
 */
const TERMS = {
  'claude-code': { plan: true, key: true, page: 'https://code.claude.com/docs/en/legal-and-compliance' },
  codex: { plan: false, key: true, page: 'https://github.com/openai/codex' },
  'gemini-cli': { plan: false, key: true, page: 'https://github.com/google-gemini/gemini-cli/blob/main/docs/resources/tos-privacy.md' },
};
/** Switches that take the brakes off. Whatever else changes here, none of them is ever passed on. */
const NEVER = /^(?:--dangerously\S*|--allow-dangerously\S*|--yolo|-y|--not-so-yolo|--approve-for-me|--trust|--skip-trust|--full-auto|--accept-raw-output-risk|--bare)$|^(?:bypassPermissions|danger-full-access|yolo|auto)$|sandbox_mode\s*=|^(?:Bash|PowerShell)$|(?:^|,)(?:Bash|PowerShell)(?:,|$)/i;

const cut = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
const base = (f) => String(f || '').split(/[\\/]/).pop();
const json = (line) => { try { const o = JSON.parse(line); return o && typeof o === 'object' ? o : null; } catch { return null; } };

/** What an error means for the user, whichever program it came from. */
const TROUBLE = [
  ['login', /not logged in|please run \/login|codex login|set an auth method|oauth session expired|failed to authenticate|authentication_(?:error|failed)|invalid api key|401 unauthorized|sign(?:ed)? in again/i],
  ['money', /credit balance|out of credits|spend cap|billing_error|credits_required/i],
  ['limit', /hit your .{0,30}limit|usage limit|quota|rate.?limit|\b429\b/i],
  ['busy', /overloaded|high demand|at capacity|\b529\b|\b503\b/i],
  ['turns', /max(?:imum number of)? (?:session )?turns|max_turns/i],
  ['folder', /not running in a trusted|trusted directory/i],
  ['net', /ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|network error|getaddrinfo|stream disconnected|unable to connect|connection error/i],
];
const kindOf = (text) => TROUBLE.find(([, re]) => re.test(text))?.[0] || '';
/** When it goes on again, as the program has said it: "resets 3:45pm", "try again at 10:38 PM". */
const when = (text) => /(?:resets?(?: at)?|try again (?:at|in)) ([A-Z][a-z]{2} )?(\d{1,2}(?::\d{2})? ?(?:[ap]m)?(?: ?(?:minutes?|hours?))?)/i.exec(String(text))?.slice(1).filter(Boolean).join('').trim() || '';

/** A stream of lines -> what happened. `give({ say, file, command, text, denied })` is told every step. */
class Stream {
  constructor(give = () => {}) { Object.assign(this, { give, session: '', text: '', error: '', turns: 0, usd: null, denied: [], done: false, key: null, files: [], strange: 0 }); }
  file(name, how = 'changes') { if (name) { this.files.push(name); this.give({ say: `${how} ${base(name)}`, file: name }); } }
  command(c) { this.give({ say: `runs ${cut(c, 60)}`, command: cut(c, 200) }); }
  says(t) { if (String(t || '').trim()) { this.text = String(t).trim(); this.give({ say: cut(this.text.split('\n').find((l) => l.trim()) || '', 110), text: this.text }); } }
  no(what) { if (what && !this.denied.includes(what)) { this.denied.push(what); this.give({ say: `was not allowed: ${what}`, denied: what }); } }
  line(raw, of = 'out') {
    if (of === 'err') return;
    const e = json(raw);
    if (!e) return void (this.strange += raw.trim() ? 1 : 0);
    try { this.event(e); } catch { this.strange++; } // a line that is not as it should be must not take Bob down with it
  }
}
/** Its own name for the conversation goes back to it among the arguments, so it must be a name and no switch. */
const nameOf = (s) => (/^\w[\w.-]{0,99}$/.test(s) ? s : '');
const CLAUDE_DOES = { Read: 'reads', NotebookRead: 'reads', Edit: 'changes', MultiEdit: 'changes', Write: 'writes', NotebookEdit: 'changes' };
class ClaudeStream extends Stream {
  event(e) {
    if (e.type === 'system') {
      if (e.subtype === 'init') Object.assign(this, { session: e.session_id || '', key: !!e.apiKeySource && e.apiKeySource !== 'none' });
      else if (e.subtype === 'permission_denied') this.no(e.tool_name);
      else if (e.subtype === 'api_retry') this.give({ say: `waits and tries again (${e.attempt} of ${e.max_retries})`, waits: true });
    } else if (e.type === 'assistant') {
      const wrong = e.error || e.message?.model === '<synthetic>';
      for (const c of e.message?.content || []) {
        if (c.type === 'text') { if (wrong) this.error = c.text; else this.says(c.text); }
        if (c.type !== 'tool_use') continue;
        const does = CLAUDE_DOES[c.name], f = c.input?.file_path || c.input?.notebook_path;
        if (does === 'reads') this.give({ say: `reads ${base(f)}` });
        else if (does) this.file(f, does);
        else if (c.input?.command) this.command(c.input.command);
        else if (/^(?:Glob|Grep)$/.test(c.name)) this.give({ say: `looks for ${cut(c.input?.pattern, 50)}` });
        else this.give({ say: `uses ${c.name}` });
      }
    } else if (e.type === 'rate_limit_event') {
      if (e.rate_limit_info?.status === 'rejected') this.error ||= 'You’ve hit your usage limit';
      else if (e.rate_limit_info?.status === 'allowed_warning') this.near = true;
    } else if (e.type === 'result') {
      this.done = true;
      this.turns = e.num_turns || this.turns;
      this.usd = typeof e.total_cost_usd === 'number' ? e.total_cost_usd : this.usd;
      this.session ||= e.session_id || '';
      for (const d of e.permission_denials || []) this.no(d.tool_name);
      // The subtype says "success" even where the sign-in has failed: only is_error counts.
      if (e.is_error || /^error/.test(e.subtype || '')) this.error = (e.errors || []).join(' ') || e.result || this.error || e.subtype;
      else { this.error = ''; if (e.result) this.text = String(e.result).trim(); }
    }
  }
}
class CodexStream extends Stream {
  event(e) {
    const it = e.item || {};
    if (e.type === 'thread.started') this.session = e.thread_id || '';
    else if (e.type === 'turn.started') this.turns++;
    else if (e.type === 'item.started' && it.type === 'command_execution') this.command(this.plain(it.command));
    else if (e.type === 'item.completed') {
      if (it.type === 'agent_message') this.says(it.text);
      else if (it.type === 'file_change') for (const c of it.changes || []) this.file(c.path, { add: 'writes', delete: 'deletes' }[c.kind] || 'changes');
      else if (it.type === 'command_execution' && (it.status === 'declined' || /denied by sandbox/i.test(it.aggregated_output || ''))) this.no(cut(this.plain(it.command), 60));
      else if (it.type === 'web_search') this.give({ say: 'looks on the web' });
    } else if (e.type === 'turn.completed') { this.done = true; this.error = ''; } // an "item" of type error is a warning only
    else if (e.type === 'error') this.error = e.message || 'error';
    else if (e.type === 'turn.failed') { this.done = true; this.error = e.error?.message || this.error || 'error'; }
  }
  plain(c) { return String(Array.isArray(c) ? c.join(' ') : c || '').replace(/^\S*(?:bash|sh|powershell(?:\.exe)?|pwsh(?:\.exe)?)["']? (?:-\w+ )+/i, '').replace(/^(['"])([\s\S]*)\1$/, '$2'); }
}
class GeminiStream extends Stream {
  constructor(give) { super(give); this.open = ''; this.tools = new Map(); }
  close() { const t = this.open; this.open = ''; this.says(t); }
  event(e) {
    if (e.type === 'message' && e.role === 'assistant') { this.open += e.content || ''; if (!e.delta) this.close(); return; }
    if (this.open) this.close();
    if (e.type === 'init') this.session = e.session_id || '';
    else if (e.type === 'tool_use') {
      const p = e.parameters || {}, n = e.tool_name;
      this.tools.set(e.tool_id, { n, f: p.file_path, c: p.command });
      if (/^(?:write_file|replace|edit)$/.test(n)) this.file(p.file_path, n === 'write_file' ? 'writes' : 'changes');
      else if (n === 'run_shell_command') this.command(p.command);
      else if (/read/.test(n)) this.give({ say: `reads ${base(p.file_path || p.path || 'files')}` });
      else this.give({ say: `uses ${String(n).replace(/_/g, ' ')}` });
    } else if (e.type === 'tool_result' && e.status === 'error' && /not_registered|denied|policy|not allowed/i.test(`${e.error?.type} ${e.error?.message}`)) this.no(this.tools.get(e.tool_id)?.n || 'a tool');
    else if (e.type === 'error' && e.severity === 'error') this.error = e.message;
    else if (e.type === 'result') {
      this.done = true;
      this.turns = e.stats?.tool_calls || this.turns;
      this.error = e.status === 'error' ? e.error?.message || this.error || 'error' : '';
    }
  }
}

const HOME = () => os.homedir();
/** Which names of the user's own surroundings say who pays. They are passed on as they are, since leaving them out in silence would change that;
 *  so is the address that a key is for, or a key for a company's own server would go to the maker's. */
const PAYS = { 'claude-code': ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN', 'ANTHROPIC_BASE_URL'], codex: ['CODEX_API_KEY'], 'gemini-cli': ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GEMINI_BASE_URL'] };
const TOOLS = {
  'claude-code': {
    name: 'Claude Code', command: 'claude', pkg: '@anthropic-ai/claude-code', entry: ['bin/claude.exe', 'bin/claude', 'cli.js'],
    win: ['%USERPROFILE%\\.local\\bin\\claude.exe', '%LOCALAPPDATA%\\Microsoft\\WinGet\\Links\\claude.exe'], linux: ['/usr/local/bin/claude'],
    get: 'https://code.claude.com/docs/en/setup', login: 'claude', stream: ClaudeStream,
    // No shell among its tools: it may read, look and edit, and Bob runs the tests. Settings, hooks and servers that lie in
    // the project are not loaded, as -p would run them even in a folder which nobody has ever looked at.
    args: ({ turns = 40, resume, look }) => ['-p', '--output-format', 'stream-json', '--verbose', '--tools', look ? 'Read,Glob,Grep' : 'Read,Edit,Write,Glob,Grep', '--permission-mode', look ? 'dontAsk' : 'acceptEdits', '--permission-prompts', 'none', '--setting-sources', '', '--strict-mcp-config', '--max-turns', String(turns), ...(resume ? ['--resume', resume] : [])],
    status: { args: ['auth', 'status'], read: ({ code, out }) => { const s = json(out) || {}; return { ready: code === 0 && s.loggedIn !== false, pay: /key/i.test(s.authMethod || '') || (s.authMethod === 'third_party') ? 'key' : 'plan' }; } },
    may: 'read and change files in that folder, but run no commands',
  },
  codex: {
    name: 'Codex', command: 'codex', pkg: '@openai/codex', entry: ['bin/codex.js'],
    win: ['%LOCALAPPDATA%\\Programs\\OpenAI\\Codex\\bin\\codex.exe'], linux: ['/usr/local/bin/codex'],
    get: 'https://github.com/openai/codex', login: 'codex login', stream: CodexStream,
    args: ({ dir, resume, look }) => ['exec', ...(resume ? ['resume', resume] : []), '--json', '--skip-git-repo-check', '--ignore-user-config', '--ignore-rules', '-c', 'approval_policy=never', ...(resume ? [] : ['-s', look ? 'read-only' : 'workspace-write', '-C', dir]), '-'],
    status: { args: ['login', 'status'], read: ({ code, out, err }) => ({ ready: code === 0, pay: /api key/i.test(out + err) ? 'key' : 'plan' }) },
    may: 'change files in that folder and run commands there, inside its sandbox',
  },
  'gemini-cli': {
    name: 'Gemini CLI', command: 'gemini', pkg: '@google/gemini-cli', entry: ['bundle/gemini.js', 'dist/index.js'], win: [], linux: ['/usr/local/bin/gemini'],
    get: 'https://github.com/google-gemini/gemini-cli', login: 'gemini', stream: GeminiStream,
    args: ({ resume, look }) => ['-p', 'Do the job that is described above.', '-o', 'stream-json', '--approval-mode', look ? 'plan' : 'auto_edit', '-e', 'none', ...(resume ? ['-r', resume] : [])],
    // It has no command for this. Its settings name the kind of sign-in, not the sign-in itself.
    status: { read: () => {
      let type = '';
      try { type = JSON.parse(fs.readFileSync(path.join(HOME(), '.gemini', 'settings.json'), 'utf8').replace(/^\s*\/\/.*$/gm, '')).security?.auth?.selectedType || ''; } catch {}
      const key = !!process.env.GEMINI_API_KEY || !!process.env.GOOGLE_API_KEY;
      return { ready: !!type || key, pay: /api-key|vertex/i.test(type) || (!type && key) ? 'key' : 'plan' };
    } },
    may: 'read and change files in that folder, but run no commands',
  },
};

/**
 * Where a tool is, and how to start it without a shell.
 * npm puts a .cmd (Windows) or a link (elsewhere) on the PATH. Windows can only start a .cmd through its shell, where signs in
 * the arguments have a meaning of their own, so the program behind it is looked up instead.
 * @param o { node: path of node.exe, dirs: folders in place of the PATH, only: places in place of the usual ones }
 * @returns { file, args: what goes in front } or null
 */
function where(key, { node = '', dirs = (process.env.PATH || '').split(path.delimiter), win = process.platform === 'win32', only = null } = {}) {
  dirs = dirs.filter((d) => path.isAbsolute(d)); // “.” or an empty one would mean the folder that Bob happens to be in
  const t = TOOLS[key], start = (f) => {
    if (!/\.[cm]?js$/i.test(f)) return { file: f, args: [] };
    const n = node || dirs.map((d) => path.join(d, win ? 'node.exe' : 'node')).find(exists) || (win ? matching('%ProgramFiles%\\nodejs\\node.exe')[0] : '');
    return n ? { file: n, args: [f] } : null;
  };
  const inPackage = (modules) => { for (const e of t.entry) { const f = path.join(modules, ...t.pkg.split('/'), ...e.split('/')); if (exists(f)) return start(f); } return null; };
  for (const place of only || (win ? t.win : t.linux)) { const f = matching(place)[0]; if (f) return start(f); }
  for (const d of [...dirs, ...(win && process.env.APPDATA && !only ? [path.join(process.env.APPDATA, 'npm')] : [])]) {
    if (!d) continue;
    if (win && exists(path.join(d, `${t.command}.exe`))) return { file: path.join(d, `${t.command}.exe`), args: [] };
    const shim = path.join(d, win ? `${t.command}.cmd` : t.command);
    if (!exists(shim)) continue;
    if (!win) return start(fs.realpathSync(shim));
    const hit = inPackage(path.join(d, 'node_modules')) || fromShim(shim);
    if (hit) return hit.file ? hit : start(hit);
  }
  return null;
}
/** The line of an npm shim that names the script: "%_prog%"  "%dp0%\node_modules\@openai\codex\bin\codex.js" %* */
function fromShim(shim) {
  try {
    const m = /"%(?:~?dp0|dp0)%?\\?([^"%]+\.(?:[cm]?js|exe))"\s+%\*/i.exec(fs.readFileSync(shim, 'utf8')), f = m && path.resolve(path.dirname(shim), ...m[1].split('\\'));
    return f && exists(f) ? f : null;
  } catch { return null; }
}

/** What Bob says when it went wrong. @returns { kind, say } */
function trouble(key, { error = '', err = '', late, code }) {
  const t = TOOLS[key], all = `${error}\n${err}`, at = when(all), kind = late ? 'late' : { 41: 'login', 53: 'turns', 55: 'folder' }[key === 'gemini-cli' ? code : 0] || kindOf(all) || 'other';
  const say = {
    late: `${t.name} took too long or stopped answering, so I ended it.`,
    login: `${t.name} isn’t signed in. Open a terminal, type “${t.login}” and sign in there yourself. After that I can hand it the job.`,
    money: `${t.name} says that its credits are used up. What to do about it is your decision; I buy nothing.`,
    limit: `Your limit for ${t.name} is reached${at ? `. It goes on ${/minute|hour/.test(at) ? 'in' : 'at'} ${at}` : ' for now'}.`,
    busy: `${t.name} is overloaded at the moment. That usually passes soon.`,
    turns: `${t.name} used up its number of steps before it was done.`,
    folder: `${t.name} doesn’t trust that folder yet. Start it there once yourself and say yes to its question, if you do trust the folder.`,
    net: `${t.name} got no connection to the internet.`,
    other: `${t.name} stopped with an error${error || err ? `: ${cut(error || err.trim().split('\n').pop(), 160)}` : '.'}`,
  }[kind];
  return { kind, say, at };
}

class Tools {
  /** @param o { run, where: for tests, env } */
  constructor({ run = runIt, look = where, env = process.env, now = Date.now } = {}) { Object.assign(this, { run, look, env, now }); this.seen = new Map(); }
  /** The user's own names for who pays, handed on; none of Bob's. */
  own(key) { return Object.fromEntries(PAYS[key].filter((n) => this.env[n] && !this.env[`BOB_${n}`]).map((n) => [n, this.env[n]])); }
  /** @returns { key, name, here, ready, pay: 'plan' | 'key', allowed } */
  async state(key, { fresh, signal } = {}) {
    const had = this.seen.get(key);
    if (had && !fresh && this.now() - had.at < 60e3) return had.state;
    const t = TOOLS[key], at = this.look(key), state = { key, name: t.name, here: !!at, ready: false, pay: 'plan', allowed: false, get: t.get };
    if (at) {
      try {
        const said = t.status.args ? await this.run(at.file, [...at.args, ...t.status.args], { ms: 20000, signal, env: this.own(key), input: '' }) : {};
        Object.assign(state, t.status.read(said));
      } catch (e) { if (signal?.aborted) throw e; state.ready = null; } // not known: the job itself will tell
      if (Object.keys(this.own(key)).some((n) => /API_KEY/.test(n))) state.pay = 'key';
      state.allowed = !!TERMS[key][state.pay];
    }
    this.seen.set(key, { at: this.now(), state });
    return state;
  }
  all(o) { return Promise.all(Object.keys(TOOLS).map((k) => this.state(k, o))); }

  /**
   * One job, start to end.
   * @param o { dir, prompt, signal, ms, quiet, turns, resume, look: only read, onStep }
   * @returns { ok, text, session, turns, usd, denied, files, kind, say, near } and never throws except when it is stopped
   */
  async job(key, { dir, prompt, signal, ms = 30 * 60e3, quiet = 6 * 60e3, turns = 40, resume = '', look = false, onStep }) {
    const t = TOOLS[key], at = this.look(key);
    if (!at) return { ok: false, kind: 'missing', say: `${t.name} isn’t on this PC.` };
    const args = t.args({ dir, turns, resume, look }), bad = args.find((a) => NEVER.test(a));
    if (bad) throw new Error(`not started: ${bad}`);
    const s = new t.stream(onStep);
    let end = {}, late = false;
    try {
      end = await this.run(at.file, [...at.args, ...args], { cwd: dir, signal, ms, quiet, env: this.own(key), input: prompt, onLine: (l, of) => s.line(l, of) });
    } catch (e) {
      if (signal?.aborted || e.message === 'stopped') throw e;
      end = { code: -1, err: e.late ? e.err : e.message };
      late = !!e.late;
    }
    if (s.open) s.close();
    const ok = end.code === 0 && !s.error && !late && s.done, more = { session: nameOf(s.session), turns: s.turns, usd: s.usd, denied: s.denied, files: s.files, text: s.text, near: !!s.near, key: s.key };
    if (ok) return { ok, ...more };
    this.seen.delete(key);
    return { ok, ...more, ...trouble(key, { error: s.error || (end.code === 0 ? 'it ended without a result' : ''), err: end.err, late, code: end.code }) };
  }
}

module.exports = { Tools, TOOLS, TERMS, NEVER, ClaudeStream, CodexStream, GeminiStream, where, fromShim, trouble };
