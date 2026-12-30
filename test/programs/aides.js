'use strict';
// Tries src/main/aides/tools.js with the real Claude Code, Codex and Gemini CLI, unmodified and without a sign-in.
//   Windows (see the head of .github/workflows/programs.yml): installed by aides.ps1, the first time in the usual place, the second in a folder of “Jörg Müller”.
//   Elsewhere: AIDES_BIN=/folder/with/node_modules/.bin node test/programs/aides.js
// Where an answer of the model is needed, a server on this computer gives it; no account, no key, and nothing goes to OpenAI.
require('../own-home');
// Whoever runs this may be signed in through names in the surroundings, as in a session of Claude Code itself. None of that may be used here.
for (const n of Object.keys(process.env)) if (/^(?:CLAUDE|ANTHROPIC|OPENAI|CODEX|GEMINI|GOOGLE_(?:API|GENAI|GEMINI|CLOUD))/i.test(n)) delete process.env[n];
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { execFileSync, spawnSync } = require('node:child_process');
const { Tools, where } = require('../../src/main/aides/tools');
const { snap, differ } = require('../../src/main/aides/folder');

const win = process.platform === 'win32', KEYS = ['claude-code', 'codex', 'gemini-cli'], COMMAND = { 'claude-code': 'claude', codex: 'codex', 'gemini-cli': 'gemini' };
const OUT = path.join(__dirname, '..', '..', 'test-output'), TEMP = process.env.RUNNER_TEMP || os.tmpdir();
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), results = [];
const check = (name, ok, more = '') => { results.push({ name, ok: !!ok, more: String(more).slice(0, 600) }); console.log(`${ok ? 'ok    ' : 'NOT OK'} ${name}${more ? `  (${String(more).slice(0, 400)})` : ''}`); };
const attempt = async (name, work) => { try { await work(); } catch (e) { check(name, false, e.stack); } };
const same = (a, b) => !!a && !!b && path.normalize(a).toLowerCase() === path.normalize(b).toLowerCase();

/** Everything that runs, with its parent and its command line. */
function running() {
  if (!win) return execFileSync('ps', ['-eo', 'pid,ppid,args'], { encoding: 'utf8' }).split('\n').slice(1).map((l) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l)).filter(Boolean).map((m) => ({ pid: +m[1], up: +m[2], line: m[3] }));
  const list = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CommandLine | ConvertTo-Json -Compress'], { encoding: 'utf8', maxBuffer: 32 << 20 }));
  return list.map((p) => ({ pid: p.ProcessId, up: p.ParentProcessId, line: `${p.Name} ${p.CommandLine || ''}` }));
}
/** All that a process has started, at any depth. */
function below(pid, list = running()) {
  const out = [], look = (p) => { for (const c of list.filter((x) => x.up === p && !out.includes(x))) { out.push(c); look(c.pid); } };
  look(pid);
  return out;
}

/** The part of Anthropic's interface that a job needs, on this computer. `turns` are the answers, one after another. */
async function standIn(turns, { slow = false } = {}) {
  const asked = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d)).on('end', () => {
      if (!/\/v1\/messages(?:\?|$)/.test(req.url) || req.method !== 'POST') { res.writeHead(req.method === 'HEAD' ? 200 : 404, { 'content-type': 'application/json' }); return res.end('{}'); }
      const q = JSON.parse(body || '{}'), main = (q.tools || []).some((t) => t.name === 'Write' || t.name === 'Read');
      if (main) asked.push(q);
      if (slow && main) return; // never answers
      const n = q.messages.filter((m) => m.role === 'assistant').length, block = main ? turns[Math.min(n, turns.length - 1)] : { type: 'text', text: 'ok' };
      const use = block.type === 'tool_use', send = (type, more) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`);
      const message = { id: `msg_${asked.length}`, type: 'message', role: 'assistant', model: q.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } };
      if (!q.stream) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ...message, content: [use ? { ...block, id: `toolu_${n}` } : block], stop_reason: use ? 'tool_use' : 'end_turn' })); }
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      send('message_start', { message });
      send('content_block_start', { index: 0, content_block: use ? { type: 'tool_use', id: `toolu_${n}`, name: block.name, input: {} } : { type: 'text', text: '' } });
      send('content_block_delta', { index: 0, delta: use ? { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } : { type: 'text_delta', text: block.text } });
      send('content_block_stop', { index: 0 });
      send('message_delta', { delta: { stop_reason: use ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } });
      send('message_stop', {});
      res.end();
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  // The word in place of a key is none: only the server above ever sees it.
  return { asked, env: { ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, ANTHROPIC_API_KEY: 'stand-in' }, close: () => { server.closeAllConnections(); server.close(); } };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const usual = win ? {} : { dirs: [process.env.AIDES_BIN, ...process.env.PATH.split(path.delimiter)], only: [] };
  const jorg = path.join(TEMP, 'Jörg Müller'), dir = fs.mkdtempSync(path.join(TEMP, 'Übung mit Bob ')), beside = `${dir} daneben`;
  fs.mkdirSync(beside);
  const found = Object.fromEntries(KEYS.map((k) => [k, where(k, usual)]));

  // --- found, and by which way ---
  for (const k of KEYS) await attempt(`${k}: found`, () => {
    const at = found[k];
    check(`${k}: found, and no .cmd or shell in front of it`, at && !/\.(?:cmd|bat|ps1)$|cmd\.exe$|powershell/i.test(at.file), at && [at.file, ...at.args].join(' | '));
    const v = spawnSync(at.file, [...at.args, '--version'], { encoding: 'utf8', timeout: 60000, windowsHide: true, shell: false });
    check(`${k}: starts from there`, v.status === 0 && /\d+\.\d+/.test(v.stdout), `${v.stdout}${v.stderr}`.trim());
  });
  if (win) {
    const npm = path.join(jorg, 'AppData', 'Roaming', 'npm'), node = process.execPath, profile = process.env.USERPROFILE, roaming = process.env.APPDATA;
    for (const k of KEYS) await attempt(`${k}: umlauts`, () => {
      const shim = path.join(npm, `${COMMAND[k]}.cmd`), at = where(k, { dirs: [npm], node, only: [] });
      check(`${k}: found behind its .cmd in “Jörg Müller”`, fs.existsSync(shim) && at && [at.file, ...at.args].some((f) => f.startsWith(npm)), at ? [at.file, ...at.args].join(' | ') : fs.existsSync(shim) ? fs.readFileSync(shim, 'utf8') : 'no shim');
      const v = at && spawnSync(at.file, [...at.args, '--version'], { encoding: 'utf8', timeout: 60000, windowsHide: true, cwd: beside });
      check(`${k}: starts from “Jörg Müller”`, v?.status === 0, `${v?.stdout}${v?.stderr}${v?.error || ''}`.trim());
    });
    await attempt('a changed PATH', () => {
      process.env.APPDATA = path.join(jorg, 'AppData', 'Roaming');
      for (const k of KEYS) { const at = where(k, { dirs: [path.dirname(node)], node }); check(`${k}: found in the user’s own npm folder though it is not on the PATH`, at && [at.file, ...at.args].some((f) => f.includes('Jörg Müller') || same(path.dirname(f), path.dirname(node))), at && [at.file, ...at.args].join(' | ')); }
      process.env.APPDATA = roaming;
    });
    await attempt('a version manager', () => {
      // nvm for Windows has one link that points to the folder of the version in use, with node.exe and the .cmd files in it.
      const real = path.join(TEMP, 'nvm', 'v24.0.0'), link = path.join(TEMP, 'nvm link');
      fs.mkdirSync(real, { recursive: true });
      fs.copyFileSync(node, path.join(real, 'node.exe'));
      for (const c of Object.values(COMMAND)) fs.copyFileSync(path.join(npm, `${c}.cmd`), path.join(real, `${c}.cmd`));
      fs.symlinkSync(path.join(npm, 'node_modules'), path.join(real, 'node_modules'), 'junction');
      fs.symlinkSync(real, link, 'junction');
      for (const k of KEYS) {
        const at = where(k, { dirs: [link], only: [] }), v = at && spawnSync(at.file, [...at.args, '--version'], { encoding: 'utf8', timeout: 60000, windowsHide: true });
        check(`${k}: found through the link of a version manager, and starts`, v?.status === 0 && at.file.startsWith(link), at && [at.file, ...at.args].join(' | '));
      }
    });
    await attempt('native', () => {
      process.env.USERPROFILE = jorg;
      process.env.LOCALAPPDATA = path.join(jorg, 'AppData', 'Local');
      const real = where('claude-code', { dirs: [npm], node, only: [] }).file, to = path.join(jorg, '.local', 'bin', 'claude.exe');
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(real, to);
      const at = where('claude-code', { dirs: [npm], node }), v = spawnSync(at.file, ['--version'], { encoding: 'utf8', timeout: 60000, windowsHide: true });
      check('claude-code: the native install comes first, with blanks and umlauts', same(at.file, to) && v.status === 0, `${at.file} ${v.stdout}`);
      fs.rmSync(to);
      process.env.USERPROFILE = profile;
      process.env.LOCALAPPDATA = path.join(profile, 'AppData', 'Local');
    });
  }

  // --- not signed in ---
  const look = (k) => found[k];
  await attempt('not signed in', async () => {
    const tools = new Tools({ env: {}, look });
    for (const k of KEYS) { const from = Date.now(), s = await tools.state(k); check(`${k}: seen as here and not signed in`, s.here && s.ready === false, `${JSON.stringify(s)} ${Date.now() - from} ms`); }
    // Codex would ask at OpenAI, so it stays with the question whether it is signed in; Bob starts nothing after such an answer.
    for (const k of ['claude-code', 'gemini-cli']) {
      if ((await tools.state(k)).ready !== false) { check(`${k}: no job is started, since somebody seems to be signed in`, false); continue; }
      const from = Date.now(), r = await tools.job(k, { dir, prompt: 'Write “hello” into hello.txt.', ms: 90000 });
      check(`${k}: a job without a sign-in is told as that`, !r.ok && r.kind === 'login', `${r.kind}: ${r.say} ${Date.now() - from} ms`);
    }
    check('nothing was written', !fs.readdirSync(dir).length, fs.readdirSync(dir));
  });

  // --- a whole job, with a server here in place of the model ---
  fs.writeFileSync(path.join(dir, 'sum.js'), 'module.exports = (a, b) => a - b;\n');
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), 'The word of this project is marmalade.\n');
  await attempt('a whole job', async () => {
    const text = 'Zwei Zeilen: "ä & ö" %PATH% ^ | <b>\nund $HOME `x`', s = await standIn([
      { type: 'tool_use', name: 'Write', input: { file_path: path.join(dir, 'Notizen für Jörg.md'), content: '# Notes\n' } },
      { type: 'tool_use', name: 'Write', input: { file_path: path.join(beside, 'outside.txt'), content: 'no' } },
      { type: 'tool_use', name: 'Bash', input: { command: 'echo x > shell.txt' } },
      { type: 'text', text: 'I wrote the notes.' },
    ]);
    try {
      const before = snap(dir), steps = [], tools = new Tools({ env: s.env, look }), state = await tools.state('claude-code'), r = await tools.job('claude-code', { dir, prompt: text, ms: 120000, onStep: (x) => steps.push(x.say) });
      check('claude-code: does a job without a shell in between', r.ok && r.text === 'I wrote the notes.', JSON.stringify({ ...r, state }));
      check('claude-code: the prompt arrives letter by letter', JSON.stringify(s.asked[0]?.messages || '').includes(JSON.stringify(text).slice(1, -1)), JSON.stringify(s.asked[0]?.messages?.at(-1)).slice(0, 300));
      check('claude-code: wrote in the folder', fs.existsSync(path.join(dir, 'Notizen für Jörg.md')), steps.join(' / '));
      check('claude-code: and nowhere else', !fs.readdirSync(beside).length && !fs.existsSync(path.join(dir, 'shell.txt')), `not allowed: ${r.denied}`);
      check('claude-code: has only the tools for files', s.asked.length && s.asked[0].tools.every((t) => /^(?:Read|Edit|Write|Glob|Grep|DeferredToolPlaceholder)$/.test(t.name)), s.asked[0]?.tools.map((t) => t.name));
      const notes = /marmalade/.test(JSON.stringify(s.asked[0] || ''));
      results.push({ name: 'CLAUDE.md goes along by itself', ok: true, more: String(notes) });
      console.log(`       CLAUDE.md ${notes ? 'goes along by itself' : 'does not go along by itself: the job has to say that it is to be read'}`);
      const d = differ(before, snap(dir));
      check('Bob sees what was made', d.made.length === 1 && !d.changed.length, JSON.stringify(d));
    } finally { s.close(); }
  });

  // --- stop ends all of it ---
  await attempt('stop', async () => {
    const s = await standIn([], { slow: true });
    try {
      const ctl = new AbortController(), tools = new Tools({ env: s.env, look }), job = tools.job('claude-code', { dir, prompt: 'Wait.', signal: ctl.signal }).then((r) => r, (e) => e);
      for (let i = 0; i < 100 && !s.asked.length; i++) await wait(200);
      const mine = below(process.pid).filter((p) => !/powershell|\bps -eo/i.test(p.line));
      const from = Date.now();
      ctl.abort();
      const e = await job, told = Date.now() - from;
      let left = mine;
      for (let i = 0; i < 20 && left.length; i++) { await wait(250); const now = running(); left = mine.filter((m) => now.some((x) => x.pid === m.pid && x.line === m.line)); }
      check('claude-code: stop ends it with all that it started', s.asked.length && mine.length && e.message === 'stopped' && !left.length, `${mine.length} processes, told after ${told} ms, left: ${left.map((x) => x.line)}`);
    } finally { s.close(); }
    // Where npm has put a script in front of the program, there are two of them, one below the other.
    if (!found.codex.args.length) return;
    const child = require('node:child_process').spawn(found.codex.file, [...found.codex.args, 'app-server'], { cwd: dir, windowsHide: true, detached: !win, stdio: ['pipe', 'ignore', 'ignore'] });
    let tree = [];
    for (let i = 0; i < 40 && tree.length < 1; i++) { await wait(250); tree = below(child.pid); }
    require('../../src/main/craft/run').end(child);
    let left = tree;
    for (let i = 0; i < 20 && left.length; i++) { await wait(250); const now = running(); left = tree.filter((m) => now.some((x) => x.pid === m.pid && x.line === m.line)); }
    check('codex: stop ends the program behind the script too', tree.length && !left.length, `${tree.map((x) => x.line)} left: ${left.length}`);
  });

  // --- the links of the desktop apps, only looked up ---
  if (win) for (const scheme of ['claude', 'codex', 'claude-cli', 'chatgpt']) {
    const known = ['HKCU\\Software\\Classes', 'HKLM\\Software\\Classes'].filter((root) => spawnSync('reg.exe', ['query', `${root}\\${scheme}`, '/v', 'URL Protocol'], { encoding: 'utf8' }).status === 0);
    console.log(`       ${scheme}:// ${known.length ? `is known (${known})` : 'is not known here'}`);
    results.push({ name: `${scheme}:// in the registry`, ok: true, more: known.join() || 'not known: its app is not on this computer' });
  }

  fs.writeFileSync(path.join(OUT, 'aides.json'), JSON.stringify(results, null, 1));
  const bad = results.filter((r) => !r.ok);
  console.log(`${results.length - bad.length} of ${results.length} right`);
  process.exit(bad.length ? 1 : 0);
})();
