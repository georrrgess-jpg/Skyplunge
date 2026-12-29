'use strict';
// For a day only: what an older .NET program tells of a window that it has put up, by how its menu was pressed.
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync, spawn } = require('child_process');
const raw = require('../src/main/input/win32');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EDITOR = `using System; using System.Windows.Forms;
public static class P {
  static int n = 0;
  static ToolStripMenuItem Item(string t, params ToolStripItem[] kids) { var m = new ToolStripMenuItem(t); m.DropDownItems.AddRange(kids); return m; }
  [STAThread] public static void Main() {
    var f = new Form { Text = "harbor.png - Pixelroom", StartPosition = FormStartPosition.Manual, Left = 120, Top = 120, Width = 620, Height = 420 };
    var crop = Item("Crop to Content...");
    crop.Click += delegate {
      var d = new Form { Text = "Crop", StartPosition = FormStartPosition.CenterParent, Width = 340, Height = 200 };
      var w = new TextBox { AccessibleName = "Width", Text = "640", Left = 100, Top = 30, Width = 160 };
      d.Controls.Add(new Label { Text = "Width", Left = 20, Top = 34, Width = 70 });
      d.Controls.Add(w);
      d.Controls.Add(new Button { Text = "Apply", Left = 100, Top = 90, Width = 90, Height = 32, DialogResult = DialogResult.OK });
      if (d.ShowDialog(f) == DialogResult.OK) { n++; f.Text = "harbor " + w.Text + " x" + n + ".png - Pixelroom"; }
    };
    var bar = new MenuStrip();
    bar.Items.Add(Item("&File", Item("Open..."), Item("Export As...")));
    bar.Items.Add(Item("&Image", Item("Canvas Size..."), crop, Item("Rotate"), Item("Flip")));
    f.MainMenuStrip = bar; f.Controls.Add(bar);
    f.Shown += delegate { f.Activate(); }; Application.Run(f);
  }
}`;

module.exports = async ({ app, agent, uia, input, windows, settings }) => {
  setTimeout(() => app.exit(1), 200000);
  settings.set({ onboarded: true, check: 'off', learning: false }); windows().home?.close();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-video-')), source = path.join(dir, 'p.cs'), exe = path.join(dir, 'pixelroom.exe');
  fs.writeFileSync(source, EDITOR);
  execFileSync('powershell.exe', ['-NoProfile', '-Command', `Add-Type -TypeDefinition (Get-Content -Raw '${source}') -ReferencedAssemblies System.Windows.Forms,System.Drawing -OutputAssembly '${exe}' -OutputType WindowsApplication`], { timeout: 60000 });
  const { walk } = require('../src/main/menus/walk');
  const click = async (x, y) => { raw.moveTo(x, y); await sleep(150); await input.click(x, y, {}); };
  const walks = async () => {
    const b = { signal: new AbortController().signal, notes: [], steps: [] }, log = [], { act, pressIn } = uia, inputClick = input.click;
    uia.act = async function (...a) { const t = Date.now(), r = await act.apply(this, a); log.push(`act ${a[2]} ${a[1].name} ${JSON.stringify(r)} ${Date.now() - t}`); return r; };
    uia.pressIn = async function (...a) { const r = await pressIn.apply(this, a); log.push(`pressIn ${a[1].name} ${JSON.stringify(r)}`); return r; };
    input.click = async function (x, y, o) { log.push(`click ${x},${y}`); return inputClick.call(this, x, y, o); };
    const got = await walk(agent, { path: [['Image'], ['Crop to Content']], explicit: true }, b).catch((e) => e.message);
    delete uia.act; delete uia.pressIn; delete input.click;
    console.log('TRY  ', JSON.stringify(got), log.join('; '), 'class seen', agent.input.raw?.classOf?.(raw.foreground()));
  };
  const ways = {
    'mouse, nothing asked before': async () => { await click(197, 163); await sleep(700); await click(230, 163 + 11 + 4 + 33); },
    'mouse, asked before': async (w) => { await uia.level(w.id, { far: true }); await click(197, 163); await sleep(700); const all = await uia.level(w.id, { far: true }); const it = all?.find((r) => /^Crop/.test(r.name)); console.log('TRY   item', JSON.stringify(it)); if (it) await click(it.x, it.y); },
    'walk': walks,
  };
  for (const [name, go] of Object.entries(ways)) {
    const p = spawn(exe, [], { stdio: 'ignore' });
    try {
      let w = null;
      for (let i = 0; i < 100 && !(w = raw.listWindows().find((x) => / - Pixelroom$/.test(x.title))); i++) await sleep(100);
      await sleep(800); raw.focusWindow(w.id); await sleep(400);
      console.log('TRY  ', name, 'class', raw.classOf(w.id), 'dpi', JSON.stringify(input.windowInfo(w.id)));
      await go(w);
      for (const ms of [600, 2500]) {
        await sleep(ms);
        const f = raw.foreground();
        for (const k of ['scout', 'lister']) { const t = Date.now(), got = await uia[k].ask({ kind: 'level', hwnd: Number(f), popups: [], over: false, far: true }, 3000); console.log('TRY  ', name, raw.foregroundTitle(), k, Date.now() - t, 'ms', JSON.stringify(got)?.slice(0, 500)); }
        const t = Date.now(), all = await uia.scout.ask({ kind: 'raw', hwnds: [Number(f)] }, 3000);
        console.log('TRY  ', name, 'raw', Date.now() - t, 'ms', JSON.stringify(all?.[0]?.all?.map((r) => `${r.type} ${r.name}`) || all)?.slice(0, 500), 'popups', JSON.stringify(uia.layers(f).map(Number)), Number(f), 'sees', await uia.sees(f, ['Width']));
      }
    } catch (e) { console.log('TRY   failed', e.stack); }
    p.kill(); await sleep(800);
  }
  app.exit(0);
};
