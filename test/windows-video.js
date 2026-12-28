'use strict';
// Videos on a real Windows desktop: a page with a film in Bob's own browser, a question about it that he checks and jumps
// to, and then what the film shows, done twice in a real window with real menus, where one thing is called otherwise than
// in the film. The page is on this PC (video-world.js) and the model is a stand-in.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const raw = require('../src/main/input/win32');
const { start } = require('./video-world');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
/** The photo editor of the film in a later version. What was done to the photo stands in its title. */
const EDITOR = `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'harbor.png - Pixelroom'; $f.StartPosition = 'Manual'; $f.Left = 120; $f.Top = 120; $f.Width = 620; $f.Height = 420
function Item($t, $kids) { $m = New-Object Windows.Forms.ToolStripMenuItem $t; if ($kids) { $m.DropDownItems.AddRange([Windows.Forms.ToolStripItem[]]$kids) }; $m }
$crop = Item 'Crop to Content...'
$crop.add_Click({
  $d = New-Object Windows.Forms.Form; $d.Text = 'Crop'; $d.StartPosition = 'CenterParent'; $d.Width = 340; $d.Height = 200
  $l = New-Object Windows.Forms.Label; $l.Text = 'Width'; $l.Left = 20; $l.Top = 34; $l.Width = 70
  $w = New-Object Windows.Forms.TextBox; $w.AccessibleName = 'Width'; $w.Text = '640'; $w.Left = 100; $w.Top = 30; $w.Width = 160
  $a = New-Object Windows.Forms.Button; $a.Text = 'Apply'; $a.Left = 100; $a.Top = 90; $a.Width = 90; $a.Height = 32; $a.DialogResult = 'OK'
  $d.Controls.AddRange(@($l, $w, $a))
  if ($d.ShowDialog($f) -eq 'OK') { $script:n++; $f.Text = 'harbor ' + $w.Text + ' x' + $script:n + '.png - Pixelroom' }
})
$bar = New-Object Windows.Forms.MenuStrip
$bar.Items.AddRange([Windows.Forms.ToolStripItem[]]@((Item 'File' @((Item 'Open...'), (Item 'Export As...'))), (Item 'Image' @((Item 'Canvas Size...'), $crop, (Item 'Rotate'), (Item 'Flip')))))
$f.MainMenuStrip = $bar; $f.Controls.Add($bar); $f.Add_Shown({ $f.Activate() })
[Windows.Forms.Application]::Run($f)`;
const STEPS = { title: 'Crop a photo', program: 'Pixelroom', version: '2.8', web: false, file: '', steps: [
  { at: 9, does: 'menu', path: ['Image', 'Crop to Selection'], label: 'Crop to Selection', words: 'Open the crop window', meaning: 'cuts the photo', changes: 'the crop window opens', see: ['Width'] },
  { at: 18, does: 'set', label: 'Width', value: '1200', words: 'Make it 1200 wide', see: [] },
  { at: 23, does: 'press', label: 'Apply', words: 'Apply the crop', see: [] },
] };

module.exports = async ({ app, socket, agent, talk, parts, input, eyes, settings, windows }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 170000);
  const asked = [], captions = [], web = await start();
  let editor = null;
  process.env.BOB_WEB_ALLOW = `127.0.0.1:${web.port}`; // read when his browser starts, which it has not yet
  socket.ready = async () => {};
  socket.prewarm = null;
  socket.once = async (body) => {
    const parts = body.input[0].content, text = parts.map((c) => c.text || '').join('\n'), about = body.instructions;
    const kind = /list of steps/.test(about) ? 'steps' : /nothing goes by that name/.test(about) ? 'name' : 'question';
    asked.push({ kind, stills: parts.filter((c) => c.type === 'input_image').length });
    const data = kind === 'steps' ? STEPS : kind === 'name' ? { pick: Number(/(\d+) Image > Crop to Content/.exec(text)?.[1] || 0), sure: true }
      : { found: true, answer: 'He makes it 1200 pixels wide.', at: 1, quote: 'I set the width to 1200 pixels, that is good for the web', value: '', kind: '', others: [] };
    return { usage: { input_tokens: 100, output_tokens: 20 }, output: [{ type: 'message', content: [{ text: JSON.stringify(data) }] }] };
  };
  talk.on('caption', (c) => c.text && captions.push(c.text));
  const until = async (what, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) {
      const got = await what();
      if (got) return got;
    }
    return null;
  };
  const photo = () => raw.listWindows().find((w) => / - Pixelroom$/.test(w.title)), lately = () => captions.slice(-6).join(' | ');
  try {
    settings.set({ onboarded: true, check: 'off', learning: false });
    windows().home?.close();
    const { session, lesson } = parts.video.inside.core(), link = `http://127.0.0.1:${web.port}/course`;

    // --- a question ---
    const said = await session.question('how wide does he make the photo', { link });
    check('he answers with the place', /1200/.test(said?.answer || '') && /0:18/.test(said?.answer || ''), said?.answer);
    const at = await until(async () => { const s = await session.player.state(); return s.at >= 12.5 && s.at < 24 && s; }, 6000);
    check('the film goes on from five seconds before it', at, JSON.stringify(await session.player.state()).slice(0, 300));
    const still = await session.player.still(20);
    check('a still comes out of the film', /^data:image\/\w+;base64,.{2000}/.test(still?.image || ''), `${still?.image?.length} letters`);
    await session.player.pause();

    // --- the tutorial ---
    editor = spawn('powershell.exe', ['-NoProfile', '-Command', EDITOR], { stdio: 'ignore', windowsHide: false });
    if (!check('the editor is open', await until(photo, 25000), raw.listWindows().map((w) => w.title).join(' | '))) throw new Error('cannot go on without it');
    const list = await parts.video.inside.run((signal) => parts.video.inside.act({ act: 'follow', link }, signal), 'do what this video does');
    check('he lays out the steps', lesson.phase === 'list' && lesson.how.steps.length === 3, `${lesson.phase}: ${lesson.note || JSON.stringify(list)?.slice(0, 200)}; ${lately()}`);
    const seen = asked.find((a) => a.kind === 'steps');
    check('from the words and a few stills', seen?.stills > 0 && seen.stills <= 40, `${seen?.stills} stills`);
    await sleep(600);
    fs.writeFileSync(path.join(OUT, 'video-steps.png'), await eyes.full().catch(() => Buffer.alloc(0)));
    let from = Date.now();
    talk.submit('start');
    const first = await until(() => lesson.phase === 'done' || lesson.waiting || lesson.phase === 'stopped', 60000);
    fs.writeFileSync(path.join(OUT, 'video-first.png'), await eyes.full().catch(() => Buffer.alloc(0)));
    check('he goes through all of it, and finds the new name', first && lesson.phase === 'done' && asked.some((a) => a.kind === 'name'), `${lesson.phase} after ${Date.now() - from} ms, ${lesson.waiting?.words || ''}; ${lately()}`);
    check('the photo is as in the film', /^harbor 1200 x1\.png/.test(photo()?.title || ''), photo()?.title);
    check('the pictures are gone', lesson.stills.size === 0);
    if (lesson.phase !== 'done') throw new Error('the second run needs the first');

    // --- and once more, as a skill ---
    await until(() => !agent.running, 8000);
    const skill = lesson.keep('crop my harbor'), before = asked.length;
    check('the way that worked is kept', JSON.stringify(skill.how.steps[0].ways) === '[["Image","Crop to Content"]]', JSON.stringify(skill.how.steps[0].ways));
    from = Date.now();
    talk.submit('crop my harbor');
    await until(() => /x2\.png/.test(photo()?.title || '') || lesson.waiting, 40000);
    check('the second time goes through', /^harbor 1200 x2\.png/.test(photo()?.title || ''), `${photo()?.title}, ${Date.now() - from} ms, ${lesson.waiting?.words || ''}; ${lately()}`);
    check('and asks the model nothing', asked.length === before, asked.slice(before).map((a) => a.kind).join(' '));
    await until(() => !agent.running, 8000);
  } catch (e) {
    check('no errors', false, `${e.stack}; ${lately()}`);
  }
  editor?.kill();
  web.close();
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} checks passed`);
  app.exit(results.every(Boolean) && results.length ? 0 : 1);
};
