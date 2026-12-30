'use strict';
// One demonstration on a real Windows, and then Bob does it again: Notepad with its Save dialog, File Explorer, Paint and a
// form that has other names, another size and something on top by then. The user's hands are real key and mouse input, which
// the watcher sees; what counts is what lies on the disk afterwards. No key, no network: a call of the model is counted and
// gets no help. Works in folders of its own in the home folder, which File Explorer really shows.
// Alone: BOB_TEST=test/windows-master.js with electron. Takes about five minutes.
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const OUT = path.join(__dirname, '..', 'test-output');
// What is typed into the password box, and must be nowhere afterwards. In pieces, as Bob keeps compiled scripts in his profile, with their words.
const SECRET = ['zq', 'hush', 'kw7'].join('');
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

// 'shown' is how it looked in the lesson, 'other' has other names, places and another size, 'update' has something on top,
// 'member' has a password box, and 'plain' is the same window without one.
const FORM = `
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$kind = $env:BOB_FORM; $other = $kind -eq 'other'; $member = $kind -eq 'member' -or $kind -eq 'plain'
$f = New-Object Windows.Forms.Form; $f.Text = $(if ($member) { 'Bob member' } else { 'Bob order' }); $f.StartPosition = 'Manual'; $f.TopMost = $true
$f.Left = $(if ($other) { 300 } else { 90 }); $f.Top = $(if ($other) { 190 } else { 130 }); $f.Width = $(if ($other) { 660 } else { 460 }); $f.Height = $(if ($other) { 480 } else { 340 })
function box($name, $top, $secret) { $l = New-Object Windows.Forms.Label; $l.Text = $name; $l.Left = 20; $l.Top = $top; $l.Width = 90; $t = New-Object Windows.Forms.TextBox; $t.AccessibleName = $name; $t.UseSystemPasswordChar = $secret; $t.Left = 120; $t.Top = $top; $t.Width = 280; $f.Controls.Add($l); $f.Controls.Add($t); $t }
function button($text, $left, $top) { $b = New-Object Windows.Forms.Button; $b.Text = $text; $b.Left = $left; $b.Top = $top; $b.Width = 170; $b.Height = 44; $f.Controls.Add($b); $b }
$a = box 'Customer' $(if ($other) { 50 } else { 20 }) $false
$second = $(if ($kind -eq 'member') { 'Password' } else { 'City' })
$b = box $second $(if ($other) { 120 } else { 70 }) ($kind -eq 'member')
$c = New-Object Windows.Forms.CheckBox; $c.Text = 'Express'; $c.Left = 120; $c.Top = $(if ($other) { 190 } else { 120 }); $c.Width = 160; if (-not $member) { $f.Controls.Add($c) }
$save = button $(if ($other) { 'Store' } else { 'Save' }) $(if ($other) { 420 } else { 20 }) $(if ($other) { 330 } else { 190 })
$help = button $(if ($other) { 'Support' } else { 'Help' }) $(if ($other) { 60 } else { 230 }) $(if ($other) { 330 } else { 190 })
$s = New-Object Windows.Forms.Label; $s.Left = 20; $s.Top = $(if ($other) { 280 } else { 160 }); $s.Width = 200; $f.Controls.Add($s)
$save.Add_Click({ $line = $a.Text + '|' + $(if ($kind -eq 'member') { $b.Text.Length } else { $b.Text }) + '|' + $c.Checked; [IO.File]::WriteAllText($env:BOB_FORM_FILE, $line); $a.Text = ''; $b.Text = ''; $c.Checked = $false; $s.Text = 'Saved' })
if ($kind -eq 'update') {
  $p = New-Object Windows.Forms.Panel; $p.Left = 0; $p.Top = 0; $p.Width = 460; $p.Height = 340; $p.BackColor = [Drawing.Color]::LightYellow
  $t = New-Object Windows.Forms.Label; $t.Text = 'Update available'; $t.Left = 30; $t.Top = 40; $t.Width = 300; $p.Controls.Add($t)
  $n = New-Object Windows.Forms.Button; $n.Text = 'Not now'; $n.Left = 30; $n.Top = 120; $n.Width = 130; $n.Height = 40; $n.Add_Click({ $p.Visible = $false }); $p.Controls.Add($n)
  $f.Controls.Add($p); $p.BringToFront()
}
$f.Add_Shown({ $f.Activate(); if ($kind -ne 'update') { $a.Focus() } })
[Windows.Forms.Application]::Run($f)`;

/** Teaches Bob and has him do it, by what is said to him. Knows nothing of Windows, so that it can be tried without. */
function lessons({ parts, talk, agent, home, note = () => {}, ready = async () => {}, settle = 1700 }) {
  const { teacher, recorder, store, master } = parts.skills, model = { calls: 0 }, said = [], questions = [];
  talk.on('caption', (c) => ['done', 'ask', 'error'].includes(c.kind) && c.text && said.push(c.text));
  talk.on('approval', (a) => {
    if (!a || questions.at(-1)?.id === a.id) return;
    questions.push({ id: a.id, question: a.question });
    note(`he asks before he does it: ${a.question}`);
    setTimeout(() => agent.answer(true), 150);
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
  return { teach, again, byHand, model, said, questions };
}

module.exports = async ({ app, parts, home, settings, input, uia, socket, agent, talk, wake, eyes }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const { raw } = input, { skills } = parts, { store, teacher, recorder, watch, places } = skills;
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
  const root = path.join(app.getPath('home'), `Bob master ${Date.now().toString(36)}`);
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
    for (const w of mine(/^(?:notepad|mspaint)$/i)) {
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
      try { fs.writeFileSync(path.join(OUT, `master-${name.replace(/\W+/g, '-')}.png`), await eyes.full()); } catch {}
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

  try {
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

    await part('1 Notepad', async () => {
      if (!installed('notepad.exe')) return void row('1 Notepad', 'not there');
      const pad = async () => { const had = new Set(mine(/^notepad$/i).map((w) => String(w.id))); start('notepad.exe'); await until(() => mine(/^notepad$/i).some((w) => !had.has(String(w.id))), 20000); const w = mine(/^notepad$/i).find((x) => !had.has(String(x.id))); if (!w) throw new Error(`Notepad did not open: ${titles()}`); return bring(/^notepad$/i, new RegExp(w.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))); };
      const save = async (name, chunk) => { await hands.page(); await hands.type('x'); await hands.key('ctrl+s'); await hands.title(/save as/i); if (chunk) raw.typeChunk(name); else await hands.type(name); await sleep(300); await hands.key('enter'); await sleep(700); };
      // The dialog opens where Notepad saved last. That is made the folder of the test, and looked at with a second one.
      await pad(); await save(at('Documents/first.txt'), true); await shut();
      if (!(await until(() => fs.existsSync(at('Documents/first.txt')), 4000))) throw new Error(`a text could not be saved in ${dirs.Documents} by hand; in front: “${front()}”`);
      await pad(); await save('bobprobe'); await shut();
      if (!fs.existsSync(at('Documents/bobprobe.txt'))) {
        dirs.Documents = app.getPath('documents');
        note(`the Save dialog does not open in the folder of the test, so this case uses the real Documents, ${dirs.Documents}`);
        strays.push(path.join(dirs.Documents, 'bobprobe.txt'), ...['Miller call', 'Baker call', 'Carter call'].map((n) => path.join(dirs.Documents, `${n}.txt`)).filter((f) => !fs.existsSync(f))); // never a file that was there
      }
      const file = (n) => path.join(dirs.Documents, `${n}.txt`), lesson = { text: 'The roof is done', name: 'Miller call' };
      await pad();
      const l = await bob.teach('call note', async () => {
        await hands.page(); await hands.type(lesson.text); await hands.key('ctrl+s'); await hands.title(/save as/i);
        await hands.type(lesson.name); await hands.click('Save', BUTTON);
      }, { changes: [lesson.text, lesson.name] });
      check('1 Notepad: shown once', read(file(lesson.name))?.trim() === lesson.text && l.skill.master && free(l), { ...l, want: `“${lesson.text}” in ${lesson.name}.txt and a skill that is understood`, saw: { file: read(file(lesson.name)), acts: l.acts.slice(0, 900) } });
      await away(); await shut();
      let r = await bob.again('do my call note', { [lesson.text]: 'The door is late', [lesson.name]: 'Baker call' }, l);
      check('1 Notepad: another text and name', sure(r) && read(file('Baker call'))?.trim() === 'The door is late', { want: 'Baker call.txt with “The door is late”', ...did(r, { file: read(file('Baker call')), folder: ls('Documents') }) });
      // The short way needs no window. This is whether he can work the real dialog as well.
      bob.byHand(l.skill);
      await pad();
      r = await bob.again('do my call note', { [lesson.text]: 'The wall is dry', [lesson.name]: 'Carter call' }, l);
      check('1 Notepad: again with the mouse and the Save dialog', sure(r) && read(file('Carter call'))?.trim() === 'The wall is dry', { want: 'Carter call.txt with “The wall is dry”', ...did(r, { file: read(file('Carter call')), folder: ls('Documents') }) });
    });
    dirs.Documents = at('Documents');

    // File Explorer may leave the endings away.
    const named = (f) => [f, f.replace(/\.[a-z0-9]+$/, '')];
    const folder = async () => { start('explorer.exe', [dirs.Downloads]); return bring(/^explorer$/i, /^Downloads/); };
    const scans = () => { fs.rmSync(dirs.Downloads, { recursive: true, force: true }); put('Downloads/scan.pdf', 'the scan'); put('Downloads/letter.pdf', 'a longer letter'); };

    await part('2 rename', async () => {
      scans();
      await folder();
      const l = await bob.teach('scan title', async () => {
        await hands.click(named('scan.pdf'), ITEM); await hands.key('f2'); await hands.type('Invoice Miller'); await hands.key('enter');
      }, { changes: ['Invoice Miller', 'Invoice Miller.pdf'] });
      check('2 rename: shown once', read(at('Downloads/Invoice Miller.pdf')) === 'the scan' && l.skill.master && free(l), { ...l, want: 'Invoice Miller.pdf and a skill that is understood', saw: { folder: ls('Downloads'), acts: l.acts.slice(0, 900) } });
      await away();
      const r = await bob.again('do my scan title for letter.pdf', { 'Invoice Miller': 'Invoice Baker', 'Invoice Miller.pdf': 'Invoice Baker' }, l);
      check('2 rename: another file', sure(r) && read(at('Downloads/Invoice Baker.pdf')) === 'a longer letter' && !fs.existsSync(at('Downloads/letter.pdf')) && read(at('Downloads/Invoice Miller.pdf')) === 'the scan', { want: 'letter.pdf is Invoice Baker.pdf now, and Invoice Miller.pdf as it was', ...did(r, ls('Downloads')) });
    });

    await part('2 rename all', async () => {
      scans();
      await folder();
      const l = await bob.teach('done mark', async () => {
        await hands.click(named('scan.pdf'), ITEM); await hands.key('f2'); await hands.type('scan done'); await hands.key('enter');
      });
      check('2 rename all: shown on one', read(at('Downloads/scan done.pdf')) === 'the scan' && l.skill.master && free(l), { ...l, want: 'scan done.pdf and a skill that is understood', saw: { folder: ls('Downloads'), acts: l.acts.slice(0, 900) } });
      fs.unlinkSync(at('Downloads/scan done.pdf'));
      for (const [i, n] of ['alpha.pdf', 'beta.pdf', 'gamma.txt'].entries()) put(`Downloads/${n}`, `number ${i}`);
      await away();
      const r = await bob.again('do my done mark for all pdfs in Downloads', {}, l), want = ['alpha done.pdf', 'beta done.pdf', 'gamma.txt', 'letter done.pdf'];
      check('2 rename all: all PDFs in Downloads', sure(r) && String(ls('Downloads')) === String(want) && read(at('Downloads/beta done.pdf')) === 'number 1', { want, ...did(r, ls('Downloads')) });
    });

    await part('3 filing', async () => {
      scans();
      put('Downloads/Miller/a.txt', 'Miller'); put('Downloads/Baker/a.txt', 'Baker');
      await folder();
      const l = await bob.teach('scan filing', async () => {
        await hands.click(named('scan.pdf'), ITEM); await hands.key('ctrl+x'); await hands.double('Miller', ITEM); await hands.title(/^Miller/); await hands.key('ctrl+v');
        await until(() => fs.existsSync(at('Downloads/Miller/scan.pdf')), 5000);
      }, { changes: ['Miller'] });
      check('3 filing: shown once', read(at('Downloads/Miller/scan.pdf')) === 'the scan' && !fs.existsSync(at('Downloads/scan.pdf')) && l.skill.master && free(l), { ...l, want: 'scan.pdf in Miller and a skill that is understood', saw: { folder: ls('Downloads'), miller: ls('Downloads/Miller'), acts: l.acts.slice(0, 900) } });
      await away();
      const r = await bob.again('do my scan filing for letter.pdf', { Miller: 'Baker' }, l);
      check('3 filing: another file into another folder', sure(r) && read(at('Downloads/Baker/letter.pdf')) === 'a longer letter' && !fs.existsSync(at('Downloads/letter.pdf')), { want: 'letter.pdf in Baker, and no longer in Downloads', ...did(r, { folder: ls('Downloads'), miller: ls('Downloads/Miller'), baker: ls('Downloads/Baker') }) });
    });

    await part('4 Paint', async () => {
      if (!installed('mspaint.exe')) return void row('4 Paint: a picture under another name', 'not there', { info: 'mspaint.exe is not on this PC, so nothing was proved' });
      const { nativeImage } = require('electron');
      const png = (w, h, blue) => { const b = Buffer.alloc(w * h * 4, 255); for (let i = 0; i < b.length; i += 4) { b[i] = blue; b[i + 1] = i % 251; } return nativeImage.createFromBitmap(b, { width: w, height: h }).toPNG(); };
      const jpg = (f) => { try { const b = fs.readFileSync(f); if (b[0] !== 0xff || b[1] !== 0xd8) return `no JPG, begins with ${b.subarray(0, 4).toString('hex')}`; const s = nativeImage.createFromBuffer(b).getSize(); return `${s.width}x${s.height}`; } catch (e) { return e.code; } };
      put('Pictures/harbor.png', png(320, 200, 40)); put('Pictures/beach.png', png(280, 160, 200));
      start('mspaint.exe', [at('Pictures/harbor.png')]);
      // Its dialog opens where it saved last. That is made the folder of the test, as with Notepad.
      await bring(/^mspaint$/i, /harbor/i, 30000);
      await hands.key('f12'); await hands.title(/save as/i); raw.typeChunk(at('Pictures/first.png')); await sleep(300); await hands.key('enter');
      if (!(await until(() => fs.existsSync(at('Pictures/first.png')), 5000))) note(`Paint did not save by hand; in front: “${front()}”`);
      await shut();
      fs.rmSync(at('Pictures/first.png'), { force: true });
      start('mspaint.exe', [at('Pictures/harbor.png')]);
      await bring(/^mspaint$/i, /harbor/i, 30000);
      const l = await bob.teach('picture copy', async () => {
        await hands.key('f12'); await hands.title(/save as/i); await hands.type('harbor Miller');
        note(`Paint’s dialog: ${front()}`);
        await hands.click(['Save as type:', 'Save as type'], COMBO); await hands.click(['JPEG (*.jpg;*.jpeg;*.jpe;*.jfif)', 'JPEG'], ITEM);
        await hands.click('Save', BUTTON);
        if (!(await until(() => fs.existsSync(at('Pictures/harbor Miller.jpg')), 5000))) note(`not in Pictures; in front: “${front()}”; elsewhere: ${[dirs.Documents, require('os').homedir(), path.join(require('os').homedir(), 'Pictures'), path.join(require('os').homedir(), 'Documents')].filter((d) => { try { return fs.readdirSync(d).some((n) => /^harbor Miller/.test(n)); } catch { return false; } })}`);
      });
      check('4 Paint: shown once', jpg(at('Pictures/harbor Miller.jpg')) === '320x200' && l.skill.master && free(l), { ...l, want: 'harbor Miller.jpg, 320x200, and a skill that is understood', saw: { file: jpg(at('Pictures/harbor Miller.jpg')), folder: ls('Pictures'), acts: l.acts.slice(0, 900) } });
      await away(); await shut();
      const r = await bob.again('do my picture copy for beach.png', { 'harbor Miller': 'beach Miller', 'harbor Miller.jpg': 'beach Miller.jpg' }, l);
      check('4 Paint: another picture', sure(r) && jpg(at('Pictures/beach Miller.jpg')) === '280x160' && String(ls('Pictures')) === 'beach Miller.jpg,beach.png,harbor Miller.jpg,harbor.png', { want: 'beach Miller.jpg, 280x160, and nothing else new', ...did(r, { file: jpg(at('Pictures/beach Miller.jpg')), folder: ls('Pictures') }) });
    });

    // Not in one of his places: here only the window tells him whether it has worked.
    const form = async (kind, file) => {
      start('powershell.exe', ['-NoProfile', '-STA', '-EncodedCommand', Buffer.from(FORM, 'utf16le').toString('base64')], { BOB_FORM: kind, BOB_FORM_FILE: file });
      return bring(/^powershell$/i, /^Bob (?:order|member)/, 30000);
    };
    await part('5 form', async () => {
      const shown = at('shown.txt');
      await form('shown', shown);
      const l = await bob.teach('order entry', async () => {
        await hands.click('Customer', EDIT); await hands.type('Miller'); await hands.click('City', EDIT); await hands.type('Toronto');
        await hands.click('Express', CHECK); await hands.click('Save', BUTTON);
      }, { changes: ['Miller', 'Toronto'], named: false });
      check('5 form: shown once', read(shown) === 'Miller|Toronto|True' && l.skill.master && free(l), { ...l, want: 'Miller|Toronto|True and a skill that is understood', saw: { file: read(shown), acts: l.acts.slice(0, 900) } });
      const pics = l.skill.master?.stages.filter((s) => s.pic).length;
      check('6 pictures: a window without secrets has one in the skill', pics > 0, { want: 'a stage with a picture', saw: `${pics} of ${l.skill.master?.stages.length} stages have one` });
      for (const [kind, what, a, b] of [['other', 'other names, places and size', 'Baker', 'Ottawa'], ['update', '“Update available” on top', 'Carter', 'Calgary']]) {
        await away(); await shut();
        const file = at(`${kind}.txt`);
        await form(kind, file);
        const r = await bob.again('do my order entry', { Miller: a, Toronto: b }, l);
        check(`5 form: ${what}`, sure(r) && read(file) === `${a}|${b}|True` && free(r), { want: `${a}|${b}|True, without the model`, ...did(r, read(file)) });
      }
    });

    await part('6 password', async () => {
      const look = async () => { const scene = await recorder.scene(); return { boxes: (scene?.items || []).map((i) => i.name), secrets: await uia.passwords(input.foreground()), pic: scene ? await recorder.picture(scene) : 'he sees nothing of the window' }; };
      await form('plain', at('plain.txt'));
      const plain = await look();
      check('6 pictures: a plain window has one', /^data:image\/jpeg;base64,.{400}/.test(plain.pic || ''), { want: 'a JPG', saw: { ...plain, pic: plain.pic?.slice?.(0, 40) ?? null } });
      await shut();
      const file = at('member.txt');
      await form('member', file);
      const safe = await look();
      check('6 pictures: none where there is a password box', safe.pic === null && safe.boxes.includes('Password'), { want: 'no picture, and a box called Password that he sees', saw: { ...safe, pic: safe.pic?.slice?.(0, 40) ?? null } });
      const l = await bob.teach('member entry', async () => {
        await hands.click('Customer', EDIT); await hands.type('Miller'); await hands.click('Password', EDIT); await hands.type(SECRET); await hands.click('Save', BUTTON);
      });
      // Without this the checks below would say nothing.
      check('6 password: it was really typed, and seen as a secret', read(file) === `Miller|${SECRET.length}|False` && /"secret":true/.test(l.acts) && /Miller/.test(l.acts), { ...l, want: `Miller|${SECRET.length}|False and an act that is secret`, saw: { file: read(file), acts: l.acts.slice(0, 1200) } });
      check('6 password: no picture in the acts or the skill', !/data:image/.test(l.acts) && !/data:image/.test(JSON.stringify(l.skill)), { want: 'none', saw: 'there is one' });
      const has = (text) => text.toLowerCase().includes(SECRET);
      check('6 password: not in the acts', !has(l.acts), { want: 'no trace of it', saw: 'it is there' });
      check('6 password: not in the skill', !has(JSON.stringify(l.skill)), { want: 'no trace of it', saw: 'it is there' });
      await sleep(2500); // what is written a moment later counts as well
      const profile = app.getPath('userData'), wants = [Buffer.from(SECRET), Buffer.from(SECRET, 'utf16le')], found = [], closed = [];
      let files = 0;
      const walk = (dir) => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
          const f = path.join(dir, e.name);
          try {
            if (e.isDirectory()) walk(f);
            else if (e.isFile()) { const b = fs.readFileSync(f); files++; if (wants.some((w) => b.includes(w))) found.push(path.relative(profile, f)); }
          } catch { closed.push(path.relative(profile, f)); }
        }
      };
      walk(profile);
      note(`${files} files of the profile were read, ${closed.length} could not be: ${closed.join(', ').slice(0, 400) || 'none'}`);
      const own = path.relative(profile, store.file);
      check('6 password: in no file of the profile', !found.length && files > 3 && !closed.includes(own) && fs.existsSync(store.file), { want: 'no file with it, and the file of the skills among those read', saw: { found, files, closed: closed.slice(0, 8) } });
    });
  } catch (e) {
    row('it went on to the end', 'FAIL', { info: e.stack });
  }
  await finish();
};
Object.assign(module.exports, { lessons });
