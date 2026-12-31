'use strict';
// What the scripts share that teach Bob on a real Windows and have him do it again: the user's hands as real key and mouse input,
// folders of its own, a stand-in for the model that counts and gives no help, numbered checks and the table at the end.
// His voice would knock at OpenAI with the key that is none. Everything that goes there ends on this PC instead.
process.env.BOB_API_BASE ||= 'ws://127.0.0.1:9';

const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const OUT = path.join(__dirname, '..', 'test-output');
const MOST_MS = 450000; // the workflow ends it after 480 s, and would leave no table
const ITEM = [50007, 50029], BUTTON = [50000], EDIT = [50004], COMBO = [50003], CHECK = [50002];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, ms = 8000, every = 80) => {
  for (const end = Date.now() + ms; ; await sleep(every)) {
    const got = await what();
    if (got) return got;
    if (Date.now() > end) return null;
  }
};
const short = (v, n = 400) => (typeof v === 'string' ? v : JSON.stringify(v) ?? String(v)).slice(0, n);

/** Teaches Bob and has him do it, by what is said to him. Knows nothing of Windows, so that it can be tried without. */
function lessons({ parts, talk, agent, home, note = () => {}, ready = async () => {}, settle = 1700 }) {
  const { teacher, recorder, store, master } = parts.skills, model = { calls: 0 }, said = [], questions = [], rules = { answer: () => true }; // what the user says when he asks
  talk.on('caption', (c) => ['done', 'ask', 'error'].includes(c.kind) && c.text && said.push(c.text));
  talk.on('approval', (a) => {
    if (!a || questions.at(-1)?.id === a.id) return;
    questions.push({ id: a.id, question: a.question });
    note(`he asks before he does it: ${a.question}`);
    setTimeout(() => agent.answer(rules.answer(a.question)), 150);
  });
  const pending = (kind) => (parts.skills.talk.pending?.kind === kind ? parts.skills.talk.pending : null);

  /** @param changes what the user typed that is another one each time  @returns { skill, acts, seconds, calls } */
  async function teach(name, show, { changes = [], named = true } = {}) {
    if (agent.running) throw new Error('he is still busy with the one before');
    const since = Date.now(), calls = model.calls, began = said.length;
    let acts = '';
    const over = (on) => { if (!on) acts = JSON.stringify(recorder.acts); }; // after the last look, and before he forgets it all
    teacher.on('watching', over);
    try {
      const seeing = ready();
      await talk.submit(named ? `watch how I do my ${name}` : 'let me teach you something');
      if (!teacher.watching) throw new Error(`he does not watch after being asked to: ${said.slice(began).join(' / ')}`);
      await seeing;
      await show();
      await sleep(settle); // for the last look at the window and at the folders
      await talk.submit("that's it");
      for (let n = 0; n < 8 && (await until(() => pending('draft'), n ? 300 : 1500, 30)); n++) {
        const open = teacher.open();
        if (!open) break;
        note(`he asks: ${open.text}`);
        await talk.submit(open.kind === 'name' ? name : 'it changes');
      }
    } finally {
      teacher.off('watching', over);
      if (teacher.watching) await teacher.cancel();
    }
    const skill = store.named(name);
    if (!skill) throw new Error(`nothing was learned: ${said.slice(began).join(' / ')}; seen: ${short(acts, 1500)}`);
    // On the page of the skill the user says of the rest what is another one each time.
    for (const p of [...skill.params]) if (!p.ask && !p.of && changes.includes(p.value)) await home.ask('skills', 'param', { id: skill.id, key: p.key, ask: true });
    const now = store.get(skill.id), m = now.master;
    note(`“${name}”: ${now.lines.join(' / ')}`);
    note(`values: ${now.params.map((p) => `${p.label}=${p.value}${p.ask ? ' (asks)' : p.of ? ` (from ${p.of}: ${p.like})` : ''}`).join(', ') || 'none'}`);
    note(m ? `${m.said.join(' ')} Straight: ${m.whole?.lines.join(' / ') || 'no'}` : 'NOT understood, only its steps are known');
    return { skill: now, acts, seconds: (Date.now() - since) / 1000, calls: model.calls - calls };
  }

  /** @param values what to answer: { what it was in the lesson: what it is now }  @returns { seconds, calls, said, last } */
  async function again(text, values = {}, { ms = 60000, skill } = {}) {
    const since = Date.now(), calls = model.calls, began = said.length;
    let last = since, stuck = '';
    await talk.submit(text);
    for (let n = 0; ;) {
      if (Date.now() - since > ms) { stuck = `still not done after ${ms / 1000} s`; talk.stopEverything(); await sleep(500); break; }
      const p = pending('value');
      if (p) {
        const value = values[p.missing.value];
        if (value === undefined || ++n > 6) { stuck = `he asks for “${p.missing.label}” (it was ${p.missing.value}), which nobody expected`; talk.stopEverything(); break; }
        note(`he asks for “${p.missing.label}”, answer: ${value}`);
        await talk.submit(value);
        last = Date.now();
      } else if (agent.running) last = Date.now();
      else if (Date.now() - last > 700) break;
      await sleep(40);
    }
    const kept = skill && store.get(skill.id)?.master?.runs?.filter((r) => r.at >= since).sort((a, b) => b.at - a.at)[0]; // what he himself holds of how it went
    return { seconds: (last - since) / 1000, calls: model.calls - calls, said: said.slice(began), stuck, kept };
  }

  /** The same skill without its short cuts, so that he has to use the mouse and the keyboard. */
  function byHand(skill) {
    const { whole, ...m } = store.get(skill.id).master;
    store.update(skill.id, { master: { ...m, stages: m.stages.map((s) => ({ ...s, ways: [] })) } });
    if (master.whole(store.get(skill.id))) throw new Error('the short cut is still in it');
  }
  return { teach, again, byHand, model, said, questions, rules };
}

/** @param how { name: of its folder, shots: of its pictures, programs: whose windows are closed after each case } */
function kit({ app, parts, home, settings, input, uia, socket, agent, talk, wake, eyes }, { name: called = 'Bob master', shots = 'master', programs = /^(?:notepad|mspaint)$/i } = {}) {
  fs.mkdirSync(OUT, { recursive: true });
  const { raw } = input, { teacher, recorder, watch, places } = parts.skills;
  const rows = [], started = [], note = (s) => console.log(`note  ${s}`);
  let failed = 0, ended = false;

  const row = (name, state, { seconds, calls, info = '' } = {}) => {
    if (state === 'FAIL') failed++;
    rows.push({ name, state, seconds, calls, info });
    console.log(`${state.padEnd(9)} ${name}${seconds === undefined ? '' : `, ${seconds.toFixed(1)} s, ${calls} calls of the model`}${info ? `  (${info})` : ''}`);
    return state === 'PASS';
  };
  const check = (name, ok, { want = '', saw = '', ...more } = {}) => row(name, ok ? 'PASS' : 'FAIL', { ...more, info: ok ? '' : `expected ${short(want)}; saw ${short(saw, 1200)}` });
  const table = () => {
    const wide = Math.max(...rows.map((r) => r.name.length), 4);
    console.log(`\n${'what'.padEnd(wide)}  result     seconds  model`);
    for (const r of rows) console.log(`${r.name.padEnd(wide)}  ${r.state.padEnd(9)}  ${(r.seconds === undefined ? '' : r.seconds.toFixed(1)).padStart(7)}  ${String(r.calls ?? '').padStart(5)}`);
    const n = (s) => rows.filter((r) => r.state === s).length;
    console.log(`\n${n('PASS')} passed, ${n('FAIL')} failed, ${n('not there')} not there`);
  };

  // --- folders, programs and windows of this test --------------------------------------------------------------------
  const root = path.join(app.getPath('home'), `${called} ${Date.now().toString(36)}`);
  const dirs = Object.fromEntries(['Desktop', 'Documents', 'Downloads', 'Pictures'].map((n) => [n, path.join(root, n)]));
  const at = (short_) => path.join(root, ...short_.split('/'));
  const put = (short_, what) => { fs.mkdirSync(path.dirname(at(short_)), { recursive: true }); fs.writeFileSync(at(short_), what); };
  const read = (f) => { try { return fs.readFileSync(f, 'utf8').replace(/^\ufeff/, ''); } catch { return null; } };
  const ls = (short_) => { try { return fs.readdirSync(at(short_)).sort(); } catch (e) { return [e.code]; } };
  const strays = []; // files that a dialog put into the real folders after all

  const before = new Set(input.listWindows().map((w) => String(w.id))), pidsBefore = new Set(input.listWindows().map((w) => raw.pidOf(w.id)));
  const mine = (exe) => input.listWindows().filter((w) => exe.test(w.exe) && !before.has(String(w.id)));
  const start = (exe, args = [], env = {}) => {
    const p = spawn(exe, args, { stdio: 'ignore', env: { ...process.env, ...env } });
    p.on('error', (e) => note(`${exe} did not start: ${e.message}`));
    started.push(p);
    return p;
  };
  /** Closes what this script has opened, and what Bob has opened in it. File Explorer is Windows itself: only its windows go. */
  const shut = async () => {
    for (const p of started.splice(0)) if (!/explorer/i.test(p.spawnfile)) p.kill();
    await sleep(200);
    for (const w of mine(programs)) {
      const pid = raw.pidOf(w.id);
      if (pid && !pidsBefore.has(pid)) try { execFileSync('taskkill', ['/F', '/PID', String(pid)], { stdio: 'ignore' }); } catch {}
    }
    for (const w of mine(/^explorer$/i)) if (w.title) input.closeWindow(w.id);
    await sleep(400);
  };
  const installed = (exe) => [...(process.env.PATH || '').split(path.delimiter), path.join(process.env.SystemRoot || 'C:\\Windows', 'System32'), path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps')].some((d) => { try { return !!d && !!fs.lstatSync(path.join(d, exe)); } catch { return false; } });
  const front = () => input.foregroundTitle();
  const titles = () => input.listWindows().map((w) => `${w.exe}: ${w.title}`).join(' | ');
  /** Waits for a window that was not there before and brings it to the front. */
  const bring = async (exe, title, ms = 20000) => {
    const w = await until(() => mine(exe).find((x) => title.test(x.title)), ms);
    if (!w) throw new Error(`expected a window ${title} of ${exe}; there are: ${titles()}`);
    if (!(await until(() => { if (String(input.foreground()) === String(w.id)) return true; input.focusWindow(w.id); return false; }, 5000, 250))) throw new Error(`“${w.title}” does not come to the front; that is “${front()}”`);
    await sleep(500);
    return w;
  };

  // --- the user's hands: not through Bob's own Input, which would mark it as his -----------------------------------------
  const press = async (k) => { raw.keyEvent(k, true); await sleep(25); raw.keyEvent(k, false); await sleep(40); };
  const hands = {
    async type(text) {
      for (const c of text) {
        const big = c !== c.toLowerCase();
        if (big) raw.keyEvent('shift', true);
        await press(c === ' ' ? 'space' : c.toLowerCase());
        if (big) raw.keyEvent('shift', false);
      }
      await sleep(650); // he looks what the box holds a moment after the last letter
    },
    async key(combo) {
      const keys = combo.split('+'), last = keys.pop();
      for (const k of keys) raw.keyEvent(k, true);
      await sleep(30);
      await press(last);
      for (const k of keys.reverse()) raw.keyEvent(k, false);
      await sleep(800);
    },
    async at(p, count = 1) {
      raw.moveTo(p.x, p.y);
      await sleep(260);
      for (let i = 0; i < count; i++) { raw.button('left', true); await sleep(35); raw.button('left', false); await sleep(60); }
      await sleep(800);
    },
    /** What stands there under one of these names, in the window in front. */
    async find(names, types) {
      let hit = null;
      if (await until(async () => (hit = await uia.find(input.foreground(), [names].flat(), { types: new Set(types) }))?.x !== undefined, 9000, 150)) return hit;
      const scene = await recorder.scene().catch(() => null);
      throw new Error(`the user finds no “${[names].flat().join('” or “')}” in “${front()}” (${short(hit)}); there is: ${(scene?.items || []).map((i) => `${i.name}:${i.type}`).join(' | ').slice(0, 900)}`);
    },
    click: async (names, types) => hands.at(await hands.find(names, types)),
    double: async (names, types) => hands.at(await hands.find(names, types), 2),
    async page() { const a = input.area(input.foreground()); await hands.at({ x: Math.round(a.x + a.w * 0.5), y: Math.round(a.y + a.h * 0.5) }); },
    async title(re, ms = 9000) { if (!(await until(() => re.test(front()), ms))) throw new Error(`expected a window ${re} in front; it is “${front()}”`); await sleep(500); },
  };

  const bob = lessons({
    parts, talk, agent, home, note,
    async ready() {
      const seeing = new Promise((r) => watch.once('ready', () => r(true)));
      if (!(await Promise.race([seeing, sleep(8000)]))) throw new Error('the watcher did not start within 8 s');
      if (!(await until(() => recorder.effects?.seen, 10000))) throw new Error('he has not looked at the folders within 10 s');
      await sleep(400);
    },
  });
  /** Bob's own page comes up after each lesson. The user closes it, and what they work in is in front again. */
  const away = async () => { home.window()?.close(); await sleep(300); };
  const did = (r, saw) => ({ ...r, saw: `${short(saw, 500)}; ${r.stuck ? `${r.stuck}; ` : ''}expected as well that he knows it worked; he said: ${r.said.join(' / ') || 'nothing'}; kept of it: ${short(r.kept || 'nothing', 300)}; in front: ${front()}` });
  const free = (r) => r.calls === 0;
  /** He has to know himself that it worked: one that was done and is called a failure is wrong as well. */
  const sure = (r) => !r.stuck && r.kept?.ok === true;

  /** One case. What goes wrong in it is told, and the next one begins from a clean desk. */
  const only = (process.env.BOB_ONLY || '').split(',').filter(Boolean);
  async function part(name, fn) {
    if (ended || (only.length && !only.some((o) => name.includes(o)))) return;
    console.log(`\n--- ${name} ---`);
    try {
      await away();
      await fn();
    } catch (e) {
      row(`${name}: it went on to the end`, 'FAIL', { info: e.stack });
      try { fs.writeFileSync(path.join(OUT, `${shots}-${name.replace(/\W+/g, '-')}.png`), await eyes.full()); } catch {}
    } finally {
      for (const k of ['ctrl', 'shift', 'alt']) try { raw.keyEvent(k, false); } catch {}
      if (agent.running) { talk.stopEverything(); await until(() => !agent.running, 5000); }
      await teacher.cancel();
      await shut();
    }
  }
  const finish = async () => {
    if (ended) return;
    ended = true;
    clearTimeout(watchdog);
    try { await teacher.cancel(); await shut(); } catch (e) { note(e.message); }
    for (const f of strays) try { fs.unlinkSync(f); } catch {}
    try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { note(`the folder stays: ${e.message}`); }
    if (!rows.some((r) => r.state === 'PASS')) row('at least one thing was proved', 'FAIL');
    table();
    app.exit(failed ? 1 : 0);
  };
  const watchdog = setTimeout(() => (row('it was done in time', 'FAIL', { info: `not after ${MOST_MS / 1000} s` }), finish(), setTimeout(() => app.exit(1), 12000)), MOST_MS);

  /** His folders are turned to those of the test, the stand-in for the model is put in, and he wakes up. */
  async function begin() {
    for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });
    // The parts are there before this script is, so his places are turned to the folders of the test here.
    places.folder = (name) => dirs[name] || '';
    settings.set({ onboarded: true, seen: true, learning: false });
    socket.ready = async () => {};
    socket.prewarm = null;
    socket.create = async (body, { onDelta } = {}) => {
      bob.model.calls++;
      const why = /The stage “[^]{0,700}/.exec(JSON.stringify(body.input ?? ''))?.[0];
      note(`the model was called: ${why || short(body.input?.at?.(-1) ?? '', 500)}`);
      onDelta?.('tool', 'ask I can’t get this done. What shall I do?\n');
      return { id: `r${Math.random()}`, usage: { input_tokens: 1, output_tokens: 1 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
    };
    await wake({ quiet: true });
    await sleep(1500);
    if (!talk.active) throw new Error('Bob did not wake up');
  }
  return { root, dirs, strays, rows, row, check, note, at, put, read, ls, mine, start, shut, installed, front, titles, bring, hands, bob, away, did, free, sure, part, finish, begin };
}

module.exports = { kit, lessons, sleep, until, short, OUT, ITEM, BUTTON, EDIT, COMBO, CHECK };
