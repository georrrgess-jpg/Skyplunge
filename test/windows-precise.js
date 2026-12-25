'use strict';
// Awkward screens on a real Windows, in a page and in a window: the same name in every row, icons by what they
// show, a button half under a bar, one that moves as the pointer comes, one that hears nothing at first, boxes
// that lose letters or the cursor, and an Enter that only closes the suggestions.
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const raw = require('../src/main/input/win32');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};

// The title tells what was set off last, and how often anything was.
const LEDGER = `
Add-Type -AssemblyName System.Windows.Forms
$script:n = 0; $script:lost = $false
$f = New-Object Windows.Forms.Form; $f.Text = 'Ledger 0 none'; $f.StartPosition = 'Manual'; $f.Left = 40; $f.Top = 60; $f.Width = 620; $f.Height = 480
foreach ($i in 1..8) {
  $l = New-Object Windows.Forms.Label; $l.Text = "Invoice $i"; $l.Left = 20; $l.Top = 14 + $i * 32; $l.Width = 140; $f.Controls.Add($l)
  $b = New-Object Windows.Forms.Button; $b.Text = 'Delete'; $b.Left = 420; $b.Top = 10 + $i * 32; $b.Width = 80; $b.Tag = "$i"
  $b.Add_Click({ $script:n++; $f.Text = "Ledger $($script:n) deleted $($this.Tag)" }); $f.Controls.Add($b)
}
$t = New-Object Windows.Forms.TextBox; $t.AccessibleName = 'Title'; $t.Left = 20; $t.Top = 340; $t.Width = 400
$t.Add_KeyPress({ if (-not $script:lost -and $_.KeyChar -eq 'e') { $script:lost = $true; $_.Handled = $true } }); $f.Controls.Add($t)
$f.Add_Shown({ $f.Activate() })
[Windows.Forms.Application]::Run($f)`;

const PAGE = `<!doctype html><meta charset="utf-8"><title>Hard 0 none</title>
<style>body{margin:0;font:16px sans-serif;height:3400px}.r{position:absolute;left:40px;width:640px;height:26px}.r button{position:absolute;right:0}button,input{font:15px sans-serif;height:26px}#go{position:absolute;left:760px;top:60px}
#late{position:absolute;left:760px;top:120px}#gear{position:absolute;left:760px;top:180px;width:28px}#bar{position:fixed;left:0;right:0;bottom:0;height:90px;background:#ddd}#half{position:fixed;left:300px;bottom:78px;width:160px;height:40px}
#name{position:absolute;left:760px;top:240px;width:300px}#other{position:absolute;left:760px;top:290px;width:300px}#q{position:absolute;left:760px;top:340px;width:300px}#list{position:absolute;left:760px;top:372px;width:300px;background:#fff;border:1px solid #999;padding:6px;height:90px}#far{position:absolute;left:760px;top:2600px}</style>
<div id="rows"></div><button id="go">Continue</button><button id="late">Filters</button><button id="gear" aria-label="Settings">&#9881;</button>
<input id="name" aria-label="Full name"><input id="other" aria-label="Notes"><input id="q" aria-label="Search" value="dogs"><div id="list" hidden>cats and dogs<br>cats musical</div>
<button id="half">Accept terms</button><div id="bar">A bar that is always there</div><button id="far">Read more</button>
<script>
let n=0;const did=w=>document.title='Hard '+(++n)+' '+w,$=id=>document.getElementById(id);
rows.innerHTML=[1,2,3,4,5,6,7,8].map(i=>'<div class="r" style="top:'+(30+i*34)+'px"><span>Order '+(100+i)+'</span><button data-i="'+i+'">Edit</button></div>').join('');
rows.onclick=e=>e.target.dataset.i&&did('edit '+e.target.dataset.i);
let moved=false;document.addEventListener('mousemove',e=>{if(!moved&&Math.hypot(e.clientX-800,e.clientY-73)<200){moved=true;go.style.left='1000px'}});
go.onclick=()=>did('continue');gear.onclick=()=>did('settings');half.onclick=()=>did('accept');far.onclick=()=>did('more');bar.onclick=()=>did('bar');
let deaf=1;late.onclick=()=>{if(deaf){deaf=0;return}did('filters');const p=document.createElement('p');p.textContent='Pick a colour';p.style='position:absolute;left:1000px;top:120px';document.body.append(p)};
let once=true;name_=$('name');name_.oninput=()=>{if(once&&name_.value.length>9){once=false;other.focus()}};
q.oninput=()=>{list.hidden=false};q.onkeydown=e=>{if(e.key!=='Enter')return;if(!list.hidden){list.hidden=true;return}did('search '+q.value)};
</script>`;

module.exports = async ({ app, socket, agent, talk, wake, input, eyes, settings, windows, uia, browsers }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 150000);
  const script = [], questions = [];
  let told = ''; // what he was told after the last commands
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  socket.create = async (body, { onDelta, signal }) => {
    told = JSON.stringify(body.input || '');
    const text = script.length ? script.shift() : 'done ok\n';
    for (const part of text.match(/[\s\S]{1,9}/g)) {
      if (signal.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      onDelta('tool', part);
      await sleep(2);
    }
    return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  };
  talk.on('approval', (a) => a && (questions.push(a.question || JSON.stringify(a)), setTimeout(() => agent.answer(true), 100)));
  const until = async (what, ms = 6000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) {
      const got = await what();
      if (got) return got;
    }
    return null;
  };
  const find = (re) => raw.listWindows().find((w) => re.test(w.title));
  const run = async (...lines) => {
    script.push(`${lines.join('\n')}\n`, 'done ok\n');
    const t = Date.now();
    talk.submit('scripted test request');
    await sleep(40);
    while (agent.running) await sleep(10);
    script.length = 0;
    return `${Date.now() - t} ms, ${agent.lastReport || 'no report'}`;
  };
  const photo = async (name) => fs.writeFileSync(path.join(OUT, `${name}.png`), await eyes.full().catch(() => Buffer.alloc(0)));
  const procs = [];
  try {
    settings.set({ onboarded: true, check: 'off', learning: false });
    windows().home?.close();
    for (const w of raw.listWindows()) input.showForeground('minimize', w.id);
    await wake({ keyboard: true });
    await sleep(300);

    // --- a window ---
    procs.push(spawn('powershell.exe', ['-NoProfile', '-Command', LEDGER], { stdio: 'ignore', windowsHide: false }));
    const ledger = await until(() => find(/^Ledger/), 25000);
    if (check('the ledger is open', ledger)) {
      input.focusWindow(ledger.id);
      await until(async () => (await uia.outline(ledger.id, { patience: 1500 }))?.items.length > 7, 5000);
      let took = await run('press Delete in Invoice 5');
      check('of eight buttons with one name the one in the row that was named is pressed', await until(() => find(/^Ledger 1 deleted 5$/), 1500), `${find(/^Ledger/)?.title}; ${took}`);
      check('the question says which one it is', /Invoice 5/.test(questions.at(-1) || ''), questions.at(-1));
      await run('set Title: first', 'press Title');
      await run('key ctrl+a', 'key delete');
      took = await run('press Title', 'type the sea is green today');
      const box = await uia.focused({ value: true });
      check('a letter that got lost is put right', box?.value === 'the sea is green today', `${JSON.stringify(box?.value)}; ${took}`);
      await photo('ledger');
    }

    // --- a page ---
    await browsers.load?.();
    const chrome = browsers.find('chrome');
    if (check('finds Chrome', chrome)) {
      const file = path.join(OUT, 'hard.html');
      fs.writeFileSync(file, PAGE);
      spawn(chrome.file, [`--user-data-dir=${path.join(app.getPath('temp'), 'bob-precise-chrome')}`, '--no-first-run', '--no-default-browser-check', '--start-maximized', `file:///${file.replace(/\\/g, '/')}`], { detached: true, stdio: 'ignore' }).unref();
      const one = await until(() => find(/^Hard/), 25000), title = () => find(/^Hard/)?.title || '';
      input.focusWindow(one.id);
      await until(async () => (await uia.outline(one.id, { patience: 2000 }))?.items.some((r) => r.name === 'Continue'), 10000);
      const all = await uia.surroundings(one.id);
      check('the texts of a page stand beside its buttons', all?.notes.some((r) => r.name === 'Order 103') && all.items.filter((r) => r.name === 'Edit').length === 8, `${all?.items.length} things, ${all?.notes.length} texts`);
      const comes = async (name, lines, re) => {
        const took = await run(...lines);
        check(name, await until(() => re.test(title()), 1500), `${title()}; ${took}`);
      };
      const go = all.items.find((r) => r.name === 'Continue'), shot = await eyes.grab(), at = (v, from, size, n) => Math.round(((v - from) / size) * n);
      if (go) await comes('a button that moves away as the pointer comes', [`click ${at(go.x, shot.bounds.x, shot.bounds.width, shot.w)} ${at(go.y, shot.bounds.y, shot.bounds.height, shot.h)} Continue`], /continue/);
      await comes('the Edit of one order out of eight', ['press Edit in Order 103'], /edit 3 /);
      await comes('an icon by what it shows', ['press gear icon'], /settings/);
      await comes('a button that lies half under a bar', ['press Accept terms'], /accept/);
      await comes('a button that hears nothing the first time', ['press Filters', 'expect Pick a colour'], /filters/);
      await comes('something far down the page', ['press Read more'], /more/);
      await run('key ctrl+end');
      await sleep(500);
      await run('scroll down 5');
      check('at the end of a page he is told that there is nothing more', /at the end already/.test(told), told.slice(-400));
      await run('scroll to Order 103');
      check('and he scrolls to words that are written further up', /Order 103.{0,3} is in view now/.test(told), told.slice(-400));
      await run('key ctrl+home');
      await sleep(300);
      const took = await run('press Full name', 'type Ada of the long name');
      await sleep(200);
      const boxes = (await uia.outline(one.id, { patience: 2000 }))?.items || [], value = (n) => boxes.find((r) => r.name === n)?.value;
      check('a text goes on where it belongs after the cursor was taken away', value('Full name') === 'Ada of the long name' && !value('Notes'), `${value('Full name')} | ${value('Notes')}; ${took}`);
      await comes('an old search makes way, and Enter searches though it only closed the suggestions at first', ['press Search', 'type cats\\n'], /search cats /);
      await photo('hard');
    }
  } catch (e) {
    check('no exceptions', false, e.stack);
    await photo('failed');
  }
  for (const p of procs) try { execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  clearTimeout(watchdog);
  const failed = results.filter((r) => !r).length;
  console.log(failed ? `${failed} of ${results.length} failed` : `All ${results.length} passed`);
  app.exit(failed ? 1 : 0);
};
