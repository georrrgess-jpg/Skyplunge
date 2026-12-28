'use strict';
// "Mark the sentences that matter" over a window of another program, on a real Windows desktop: the text is read with what
// Windows has, the marks lie on their own see-through window, Down and Up go through them, scrolling moves them, and Escape
// takes them away and gives the keys back. Nothing in the other window may change. No model is asked.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { BrowserWindow } = require('electron');
const raw = require('../src/main/input/win32');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
const TEXT = `Lease of a workshop
The lease begins on March 1, 2027 and runs for two years. The workshop is on the ground floor and has a yard that both sides may use. The walls were painted last spring, and the floor is new.
The rent is 640 dollars a month and is due on the third working day. Water and heating are included. The tenant pays for electricity according to the meter in the hall.
The tenant must give notice three months before the end, or the lease renews for another year. Notice has to be given in writing. A message by phone is not enough.
The deposit is 1,280 dollars. The landlord returns it within 60 days after the keys were handed over. Damage that goes beyond ordinary wear is taken from it.
The landlord is not liable for tools that are stolen from the yard. The tenant should therefore insure them. Machines over two tons need a permission in writing.
Visitors may park in front of the gate in the evening. The yard is swept by turns. A plan of the weeks hangs beside the door, and both sides can swap their turns.
Repairs of the roof are up to the landlord. Small repairs up to 90 dollars are up to the tenant. Whoever sees damage first tells the other side within a week.`;
/** A window that only shows a text. It is a reader, so nobody can write in it. */
const READER = (file) => `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'Workshop lease'; $f.StartPosition = 'Manual'; $f.Left = 120; $f.Top = 90; $f.Width = 760; $f.Height = 460
$b = New-Object Windows.Forms.TextBox; $b.Multiline = $true; $b.ReadOnly = $true; $b.ScrollBars = 'Vertical'; $b.Dock = 'Fill'; $b.BackColor = [Drawing.Color]::White
$b.Font = New-Object Drawing.Font('Segoe UI', 13); $b.Text = [IO.File]::ReadAllText('${file}').Replace("\`n", "\`r\`n\`r\`n")
$f.Controls.Add($b); $f.Add_Shown({ $f.Activate(); $b.Select(0, 0) })
[Windows.Forms.Application]::Run($f)`;

module.exports = async ({ app, socket, agent, wake, parts, input, uia, settings, windows }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 150000);
  let asked = 0, reader = null;
  socket.ready = async () => {};
  socket.prewarm = null;
  socket.create = async () => { asked++; throw new Error('No model in this test'); };
  const until = async (what, ms = 10000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) {
      const got = await what();
      if (got) return got;
    }
    return null;
  };
  /** How many points of Bob's see-through windows are painted. */
  const painted = async () => {
    let n = 0;
    for (const w of BrowserWindow.getAllWindows()) {
      if (w.isDestroyed() || !w.isVisible() || !/onscreen/.test(w.webContents.getURL())) continue;
      const image = await w.webContents.capturePage(), data = image.toBitmap();
      for (let i = 3; i < data.length; i += 4) if (data[i] > 8) n++;
      if (n) fs.writeFileSync(path.join(OUT, 'marks-over.png'), image.toPNG());
    }
    return n;
  };
  try {
    settings.set({ onboarded: true, check: 'off', learning: false });
    windows().home?.close();
    for (const w of raw.listWindows()) input.showForeground('minimize', w.id);
    await wake({ quiet: true });
    settings.key = () => ''; // from here he chooses by himself
    const file = path.join(OUT, 'lease.txt');
    fs.writeFileSync(file, TEXT);
    reader = spawn('powershell.exe', ['-NoProfile', '-Command', READER(file.replace(/'/g, "''"))], { stdio: 'ignore', windowsHide: false });
    const win = await until(() => raw.listWindows().find((w) => w.title === 'Workshop lease'), 25000);
    if (!check('the text is open', win)) throw new Error('cannot go on without it');
    raw.focusWindow(win.id);
    const front = await until(() => String(raw.foreground()) === String(win.id));
    check('it is in front', front);
    const before = await until(() => uia.text(win.id).catch(() => ''), 20000);
    check('Windows tells its text', /three months before the end/.test(before || ''), (before || '').slice(0, 60));

    const from = Date.now(), got = await agent.marks.mark({ act: 'mark', purpose: '' });
    check('he marks', /^(?:I marked|Without)/.test(got.answer) && !got.failed, `${Date.now() - from} ms: ${got.answer}`);
    const { now, over } = parts.marks;
    check('never more than a tenth of the words', now && now.result.share('more') <= 0.1, now?.result.share('more'));
    check('no model was asked', asked === 0, asked);
    check('the marks can be seen', await until(async () => (await painted()) > 200), await painted());
    const list = now.result.views[now.view];

    raw.focusWindow(win.id);
    await input.combo(['down']);
    check('Down goes to a mark', await until(() => list.includes(over.at), 15000), over.at);
    const first = over.at;
    if (list.length > 1) {
      const back = first === list.at(-1);
      await sleep(300);
      await input.combo([back ? 'up' : 'down']);
      check('and again to the next', await until(() => list.includes(over.at) && over.at !== first, 20000), `${first}, then ${over.at}, of ${list.join(' ')}`);
    }
    // The wheel moves the text away under the marks: they go, and are back once it is still.
    await sleep(500);
    const area = raw.area(win.id);
    await input.scroll(Math.round(area.x + area.w / 2), Math.round(area.y + area.h / 2), 3);
    check('after scrolling they are there again', await until(async () => over.up && (await painted()) > 60, 15000), await painted());

    raw.focusWindow(win.id);
    await until(() => String(raw.foreground()) === String(win.id));
    await input.combo(['esc']);
    check('Escape takes them away', await until(() => !over.up, 6000));
    check('nothing is left on the screen', await until(async () => (await painted()) === 0, 6000), await painted());
    const { globalShortcut } = require('electron');
    check('and Down, Up and Escape are free again', ['Down', 'Up', 'Escape'].every((k) => !globalShortcut.isRegistered(k)));
    check('the text is as it was', (await uia.text(win.id)) === before);
    const again = await agent.marks.mark({ act: 'mark', purpose: '' });
    check('the second time they come from what is kept', parts.marks.now?.result.free === true, again.answer);
    parts.marks.over.close();
  } catch (e) {
    check('no errors', false, e.stack);
  }
  reader?.kill();
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} checks passed`);
  app.exit(results.every(Boolean) && results.length ? 0 : 1);
};
