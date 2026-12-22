'use strict';
// Teaching by showing on a real Windows desktop: real keys and clicks, the names
// Windows gives, a password box, and a skill done again without the model.
// Runs inside the app. Alone: BOB_TEST=test/windows-skills.js with electron; or
// from windows-smoke.js, which hands over its own `check`. Takes about a minute.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { sleep } = require('../src/main/input');

const OUT = path.join(__dirname, '..', 'test-output');
const FORM = `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'Bob lesson'; $f.StartPosition = 'Manual'; $f.Left = 90; $f.Top = 130; $f.Width = 460; $f.Height = 340; $f.TopMost = $true
function box($name, $top, $secret) { $l = New-Object Windows.Forms.Label; $l.Text = $name; $l.Left = 20; $l.Top = $top; $l.Width = 90; $t = New-Object Windows.Forms.TextBox; $t.AccessibleName = $name; $t.UseSystemPasswordChar = $secret; $t.Left = 120; $t.Top = $top; $t.Width = 280; $f.Controls.Add($l); $f.Controls.Add($t); $t }
$c = box 'Customer' 20 $false; $d = box 'Date' 70 $false; $p = box 'Password' 120 $true
$b = New-Object Windows.Forms.Button; $b.Text = 'Keep it'; $b.Left = 20; $b.Top = 190; $b.Width = 200; $b.Height = 50
$b.Add_Click({ $f.Text = 'Bob kept ' + $c.Text + ' ' + $d.Text; $c.Text = ''; $d.Text = ''; $p.Text = '' })
$f.Controls.Add($b); $f.Add_Shown({ $f.Activate(); $c.Focus() })
[Windows.Forms.Application]::Run($f)`;

async function run({ eyes: ctxEyes, check, parts, input, uia, talk, agent, backend }) {
  const { teacher, recorder, store, watch } = parts.skills;
  const form = spawn('powershell.exe', ['-NoProfile', '-STA', '-EncodedCommand', Buffer.from(FORM, 'utf16le').toString('base64')], { stdio: 'ignore' });
  const title = () => input.foregroundTitle();
  const until = async (test, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) if (await test()) return true;
    return false;
  };
  const kept = store.items.length;
  try {
    check('skills: the form is there', await until(() => /Bob lesson/.test(title()), 15000), title());
    await sleep(700);
    const id = input.foreground(), at = async (name) => {
      let hit = null; // the first look at a new window can take its time
      await until(async () => (hit = await uia.find(id, [name], { types: new Set([50004, 50000]) }))?.x !== undefined, 8000);
      return hit;
    };
    const [customer, date, password, keep] = [await at('Customer'), await at('Date'), await at('Password'), await at('Keep it')];
    check('skills: boxes are found by name', customer && date && password && keep, JSON.stringify([customer, date, password, keep]).slice(0, 500));
    if (!customer) {
      fs.mkdirSync(OUT, { recursive: true });
      fs.writeFileSync(path.join(OUT, 'lesson.png'), await ctxEyes.full());
      console.log(`note  at a point: ${await uia.nameAt(90 + 8 + 20 + 100, 130 + 31 + 190 + 25)}, ${JSON.stringify(await uia.ask({ kind: 'focus' }))}`);
      const from = Date.now(), raw = await uia.scout.ask({ kind: 'named', hwnds: uia.layers(id), names: ['Customer'], partly: true }, 9000);
      console.log(`note  ready ${uia.ready}/${uia.scout.ready}/${uia.lister.ready}, ${uia.layers(id).length} layers, ${Date.now() - from} ms: ${JSON.stringify(raw)?.slice(0, 600)}`);
      const list = await uia.outline(id, { patience: 9000 }).catch((e) => e.message);
      console.log(`note  the list: ${JSON.stringify(list?.items || list)?.slice(0, 900)}`);
    }

    const ready = new Promise((r) => watch.once('ready', () => r(true)));
    teacher.start({ name: 'test lesson' });
    check('skills: the watcher starts', await Promise.race([ready, sleep(4000).then(() => false)]));
    // Not through Bob's own Input, which would mark it as his; these are plain key presses.
    const press = async (vk) => { backend.keyEvent(vk, true); await sleep(25); backend.keyEvent(vk, false); await sleep(35); };
    const click = async (p) => { backend.moveTo(p.x, p.y); await sleep(160); backend.button('left', true); await sleep(30); backend.button('left', false); await sleep(420); };
    await click(customer);
    backend.keyEvent('shift', true); await press('m'); backend.keyEvent('shift', false);
    for (const k of 'illerx') await press(k);
    await press('backspace');
    await sleep(500);
    await click(date);
    const now = new Date(), day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    for (const k of day) await press(k);
    await sleep(500);
    await click(password);
    for (const k of 'hush') await press(k);
    await sleep(500);
    await click(keep);
    await sleep(700);
    const seen = JSON.stringify(recorder.acts);
    check('skills: typing is read letter by letter, capitals and backspace too', /"Miller"/.test(seen), seen.slice(0, 700));
    check('skills: today’s date is read', seen.includes(day));
    check('skills: a password is not kept', !/hush/.test(seen) && /"secret":true/.test(seen));
    check('skills: the sign is on the screen and not in Bob’s pictures', parts.skills.panel.win?.isVisible());
    const draft = await teacher.finish();
    check('skills: the lesson comes down to its steps', draft?.lines.includes('set Customer: Miller') && draft.lines.some((l) => /^yours /.test(l)), draft?.lines.join(' / '));
    watch.stop();

    // Again, by himself. The password is the user's part, so it is left out here.
    const skill = store.add({ name: 'test lesson', lines: ['focus Bob kept', 'set Customer: {customer}', 'set Date: {date}', 'press Keep it'], params: [{ key: 'customer', label: 'Customer', kind: 'text', value: 'Miller', ask: true }, { key: 'date', label: 'Date', kind: 'date', value: 'today', format: 'YYYY-MM-DD', ask: false }] });
    if (!talk.active) await talk.start({ voice: false });
    const spent = agent.spent;
    await talk.submit('do my test lesson for Baker');
    check('skills: “do my test lesson for Baker” does it', await until(() => title() === `Bob kept Baker ${day}`, 12000), title());
    check('skills: without the model', agent.spent === spent);
    store.remove(skill.id);

    // The address of a page, if a browser is open. Its name for the box depends on the language of Windows.
    const { ADDRESS } = require('../src/main/teach/recorder');
    const browser = input.listWindows().find((w) => /^(?:chrome|msedge|firefox)$/.test(w.exe));
    if (browser) check('skills: the address of a page can be read', (await uia.find(browser.id, ADDRESS, { types: new Set([50004]) }))?.value !== undefined);
  } catch (e) {
    check('skills', false, e.stack);
  } finally {
    await teacher.cancel();
    while (store.items.length > kept) store.remove(store.items[0].id);
    form.kill();
  }
}

module.exports = async (ctx) => {
  if (ctx.check) return run(ctx);
  let failed = 0;
  const { app } = ctx;
  setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 200000);
  const check = (name, ok, info = '') => {
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? `  (${info})` : ''}`);
  };
  await run({ ...ctx, check, backend: require('../src/main/input/win32') });
  app.exit(failed ? 1 : 0);
};
