'use strict';
// Bob's Blender tool with the real Blender on a real Windows: found by itself, the ways out shut, wishes made, files read back, a
// film, a visible Blender with the live link. Pictures go into test-output, to be looked at. This PC has no graphics card, which
// is the hardest case: the quick engine must fail without harm.
const fs = require('fs');
const path = require('path');
const { Finder } = require('../../src/main/craft/find');
const { run } = require('../../src/main/craft/run');
const { source, temp, wish, direct, tool } = require('./blender-rig');

const OUT = path.join(process.cwd(), 'test-output');
fs.mkdirSync(OUT, { recursive: true });
let bad = 0;
const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}${more ? `: ${more}` : ''}`); };
const step = async (what, f) => { const from = Date.now(); try { await f(); } catch (e) { ok(what, false, `${e.message}\n${e.trace || ''}`); } console.log(`     (${what}: ${Math.round((Date.now() - from) / 1000)} s)`); };
const keep = (file, name) => fs.copyFileSync(file, path.join(OUT, name));

(async () => {
  const found = await new Finder({}).where(tool);
  ok('Blender is found', !!found, found?.file);
  if (!found) process.exit(1);
  const file = found.file;

  await step('ways out', async () => {
    const kit = await tool.kitTo(temp());
    const r = await run(file, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', path.join(__dirname, 'blender_guard.py'), '--', kit, path.join(__dirname, 'blender-escapes.json')], { ms: 5 * 60e3 });
    const said = JSON.parse(/^GUARD (.*)$/m.exec(r.out)?.[1] || '{"wrong":["no answer"]}');
    ok('all ways out are shut, honest sources run', !said.wrong.length && said.refused >= 30, JSON.stringify(said).slice(0, 600));
  });

  Object.assign(tool.QUICK, { size: [480, 360], samples: 12 });
  Object.assign(tool.FINE, { size: [960, 720], samples: 32, seconds: 60 });
  await step('a crate for a game', async () => {
    const r = await wish({ file, request: 'make a sci-fi crate for my game in Unity as fbx and glb with 5000 faces', replies: [`title: Crate\n\`\`\`python\n${source('crate')}\n\`\`\``] });
    ok('crate', ['.blend', '.fbx', '.glb', '.png'].every((e) => r.files.some((f) => f.path.endsWith(e))), `${r.files.map((f) => path.basename(f.path)).join(', ')} ${JSON.stringify(r.facts)} ${r.notes.join(' ')}`);
    keep(r.pictures[0], 'crate.png');
    const look = await direct(file, { mode: 'look', file: r.files.find((f) => f.path.endsWith('.fbx')).path });
    ok('the fbx can be read again', look.objects?.length >= 1, JSON.stringify(look).slice(0, 500));
  });
  await step('a stand to print', async () => {
    const r = await wish({ file, request: 'make a phone stand I can 3D print', replies: [`title: Stand\n\`\`\`python\n${source('stand')}\n\`\`\``] });
    ok('stand', r.files.some((f) => f.path.endsWith('.stl')) && r.files.some((f) => f.path.endsWith('.3mf')) && r.facts['open edges'] === 0, JSON.stringify(r.facts));
    keep(r.pictures[0], 'stand.png');
  });
  for (const name of ['fox', 'island', 'fruit']) await step(name, async () => {
    const r = await direct(file, { source: source(name), size: [640, 480], samples: 16 });
    ok(name, !r.error && !r.crashed, r.error || r.crashed || JSON.stringify(r.facts).slice(0, 300));
    if (r.pictures?.[0]) keep(r.pictures[0], `${name}.png`);
  });
  await step('a film', async () => {
    for (const engine of ['eevee', 'cycles']) {
      const r = await direct(file, { mode: 'film', engine, source: 'import bob\na = bob.gear(0.5, 12, 0.2, mat="brass")\nbob.spin(a, 1)\nbob.studio("dark")\nbob.camera("high")', film_size: [480, 270], samples: 6, seconds: 150 });
      const film = r.files?.[0]?.path;
      if (engine === 'cycles') ok('film', film && fs.statSync(film).size > 5000, r.error || r.crashed || film);
      else console.log(`     the quick engine here: ${film ? 'works' : (r.error || r.crashed).slice(-300)}`);
      if (film) keep(film, `film-${engine}.mp4`);
    }
  });
  await step('the live link in a visible Blender', async () => {
    try {
      await tool.live.open(file, {});
    } catch (e) {
      return console.log(`     no window on this PC (${e.message}); the script itself is tried out of sight`);
    }
    const a = await tool.live.show({ source: source('dog'), name: 'dog' });
    ok('live', a.ok, JSON.stringify(a));
    const b = await tool.live.show({ source: 'import bob\nimport os', name: 'bad' });
    ok('the live link refuses what is not allowed', !!b.error, JSON.stringify(b));
    const c = await tool.live.show({ source: source('mug'), name: 'mug' });
    ok('it goes on afterwards', c.ok, JSON.stringify(c));
    const shot = path.join(OUT, 'live.png');
    await run('powershell.exe', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; Start-Sleep 3; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0,0,0,0,$b.Size); $i.Save('${shot}')`], { ms: 60000 }).catch(() => {});
    const { child } = tool.live;
    tool.live.leave();
    child?.kill();
  });
  await step('the live script out of sight', async () => {
    const d = temp(), kit = await tool.kitTo(d), jobs = path.join(d, 'jobs');
    fs.mkdirSync(jobs);
    fs.writeFileSync(path.join(d, 'word'), 'w');
    fs.writeFileSync(path.join(jobs, '1.json'), JSON.stringify({ name: 'x', word: 'w', source: source('mug') }));
    const r = await run(file, ['--background', '--factory-startup', '--python', path.join(kit, 'live.py'), '--', d], { ms: 120000 });
    ok('live script', fs.existsSync(path.join(jobs, '1.done')) && JSON.parse(fs.readFileSync(path.join(jobs, '1.done'), 'utf8')).ok, r.err.slice(-300));
  });
  console.log(bad ? `${bad} failed` : 'All is well.');
  process.exit(bad ? 1 : 0);
})();
