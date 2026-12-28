'use strict';
// Holograms on a real desktop: they come up from one sentence without the model, take the mouse
// only where they are, turn under the user's hand, come apart, open, and are saved as a picture.
// One that Bob does not know is built from what the model writes, part by part. A build plan for a bookshelf stands there too.
const fs = require('fs');
const path = require('path');
const { nativeImage, screen } = require('electron');
const windows = process.platform === 'win32', backend = windows ? require('../src/main/input/win32') : null;

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};
const DUCK = `hologram Rubber duck
| about: It helps programmers find mistakes, just by listening.
| Body: blob 0 0 0 1.3, 0 0.1 -1 0.8, 0 0.5 -1.6 0.4 yellow shiny - Hollow, so that it floats
| Head: ball 0.8 at 0 1.6 0.7 yellow shiny - Turned to whoever has a problem
| Beak: slab -0.4 0, 0 0.45, 0.4 0 at 0 1.5 1.5 turned 90 0 0 orange - Says nothing, on purpose
| Eye: ball 0.12 at 0.32 1.85 1.35 black shiny x2 along -0.64 0 0
| nonsense
| Water: disc 3 0.1 at 0 -0.8 0 water - Its home
end
done`;
const TOASTER = `hologram Toaster
| about: Bread turns brown at 140 degrees, and not before.
| Base: box 4 0.3 2 at 0 -1.2 0 black - Keeps the heat off the table
| Shell: box 4 2.2 0.1 at 0 0 1 silver shiny - Stays cool enough to touch
| (Back): box 4 2.2 0.1 at 0 0 -1 silver shiny
| Bread: box 2.6 1.8 0.4 at 0 0.6 0 tan rough - What it is all for
| Heating wires: path 0.05 -1.4 -0.8 0.45, 1.4 -0.5 0.45, -1.4 -0.2 0.45, 1.4 0.1 0.45, -1.4 0.4 0.45 orange glow - Glow red hot
| (Wires): path 0.05 -1.4 -0.8 -0.45, 1.4 -0.5 -0.45, -1.4 -0.2 -0.45, 1.4 0.1 -0.45, -1.4 0.4 -0.45 orange glow
| Spring: helix 0.2 1.6 8 0.04 at -1.7 0 0 steel - Throws the toast up
| Lever: box 0.4 0.15 0.5 at 2.2 0.2 0 black - Pushes the bread down
| Magnet: box 0.4 0.4 0.4 at 1.6 -0.8 0 red - Holds the lever until time is up
| Dial: disc 0.3 0.1 at 2.05 -0.6 0.6 turned 0 0 90 white - Sets how long
| (Slot): box 2.8 0.05 0.6 at 0 1.1 0 dark
| (Foot): ball 0.15 at -1.7 -1.4 0.7 black x2 along 3.4 0 0
| (Foot2): ball 0.15 at -1.7 -1.4 -0.7 black x2 along 3.4 0 0
| Cord: path 0.06 -2 -1 -0.8, -3 -1.3 -1, -3.6 -1.3 -0.4 black - Carries as much power as a kettle
end`;

module.exports = async ({ app, settings, socket, talk, agent, wake, parts, input, windows: wins }) => {
  fs.mkdirSync(OUT, { recursive: true });
  require('./stuck').watch();
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 360000);
  settings.set({ voice: 'off' }); // nobody answers for the voice here, so he goes by the time it takes to read
  const said = [];
  talk.on('caption', (c) => c.text && said.push(`${c.kind}: ${c.text.slice(0, 80)}`));
  let asked = 0, pace = 60, reply = DUCK;
  socket.ready = async () => {};
  socket.create = async (body, { onDelta }) => {
    asked++;
    for (const line of reply.split('\n')) onDelta('tool', `${line}\n`), await sleep(pace);
    return { id: 'r', usage: { input_tokens: 1, output_tokens: 1 }, output: [{ type: 'custom_tool_call', call_id: `c${asked}` }] };
  };
  // The page answers between two pictures, and without a graphics card one of those takes over a second: a single look has taken
  // 25 seconds here. What it brings is then as old as that, so when the time is up there is one more look before it is a no.
  const until = async (what, ms = 8000) => {
    for (const end = Date.now() + ms; ; await sleep(20)) {
      const last = Date.now() >= end;
      if (await what()) return true;
      if (last) return false;
    }
  };
  const { BrowserWindow } = require('electron');
  const win = () => BrowserWindow.getAllWindows().find((w) => /holo\.html/.test(w.webContents.getURL()));
  const page = (code) => win().webContents.executeJavaScript(code);
  const look = async (name) => fs.writeFileSync(path.join(OUT, `${name}.png`), (await win().webContents.capturePage()).toPNG());
  const say = async (text) => {
    const from = performance.now();
    await talk.submit(text);
    return Math.round(performance.now() - from);
  };
  const signs = () => page(`[...document.querySelectorAll('#signs button:not(.off) span')].map((e) => e.textContent)`);
  // What the page did meanwhile, for when a name comes too late: whether its pictures came late, took long, or stopped. It only
  // listens in on the pictures that the page asks for itself, since one of ours would keep it awake.
  const listen = () => page(`(() => {
    const w = (window.watched = { asked: 0, drawn: 0, wait: 0, took: 0, from: performance.now(), last: 0, seen: [document.visibilityState], late: [] }), next = window.requestAnimationFrame.bind(window);
    document.addEventListener('visibilitychange', () => w.seen.push(document.visibilityState + '@' + Math.round(performance.now() - w.from)));
    window.requestAnimationFrame = (f) => {
      const at = performance.now();
      w.asked++;
      return next((t) => {
        const begun = performance.now();
        f(t);
        const end = performance.now(), wait = Math.round(begun - at), took = Math.round(end - begun);
        w.drawn++, (w.last = end), (w.wait = Math.max(w.wait, wait)), (w.took = Math.max(w.took, took));
        if ((wait > 1000 || took > 1000) && w.late.length < 20) w.late.push({ at: Math.round(begun - w.from), wait, took });
      });
    };
    const gl = document.createElement('canvas').getContext('webgl'), d = gl?.getExtension('WEBGL_debug_renderer_info');
    return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'no name';
  })()`);
  // And how long this side was held up at a time, which is the other thing that a late answer can come from.
  const loop = require('perf_hooks').monitorEventLoopDelay({ resolution: 20 });
  loop.enable();
  const held = () => { const ms = Math.round(loop.max / 1e6); loop.reset(); return ms; };
  const heard = async (step, polls) => console.log(`      ${step}: held up ${held()} ms ${JSON.stringify(polls)} ${await page(`(() => {
    const w = window.watched, now = performance.now(), told = JSON.stringify({ ...w, from: undefined, last: Math.round(now - w.last), over: Math.round(now - w.from) });
    Object.assign(w, { asked: 0, drawn: 0, wait: 0, took: 0, from: now, seen: [document.visibilityState], late: [] });
    return told;
  })()`)}`);
  /** `until`, and how often it could look and how long the longest look took. */
  const timed = async (what, ms) => {
    const polls = { looks: 0, longest: 0, ms: Date.now() };
    const ok = await until(async () => {
      const at = Date.now(), is = await what();
      polls.looks++;
      polls.longest = Math.max(polls.longest, Date.now() - at);
      return is;
    }, ms);
    polls.ms = Date.now() - polls.ms;
    return { ok, polls };
  };
  try {
    wins().home?.minimize();
    await wake();
    await sleep(1500);
    const before = input.foreground(), holo = parts.holo;
    const first = await say('Show me a hologram of the Earth');
    check('a hologram comes from one sentence', holo.current()?.title === 'Inside the Earth' && asked === 0, `${first} ms`);
    check('its window is up', await until(() => win()?.isVisible()));
    check('the page draws it', await until(() => page(`document.getElementById('holo').classList.contains('on')`)));
    await until(async () => (await signs()).length > 0, 12000);
    check('it takes the keyboard from nobody', input.foreground() === before);
    await look('holo-1-earth');
    console.log(`      drawn by ${await listen()} on ${require('os').cpus()[0].model.trim()}`);
    await say('Cut it open');
    const cut = await timed(async () => (await signs()).length >= 3, 15000);
    check('cut open, the layers have their names', cut.ok, (await signs()).join(', '));
    await heard('cut open', cut.polls);
    await look('holo-2-open');
    await say("What's the mantle?");
    const { picked } = holo.state(), sign = () => page(`document.querySelector('#signs button.on')?.textContent || ''`);
    const told = await timed(async () => /creeps/.test(await sign()), 12000);
    check('a part tells what it is', picked === 'Mantle' && told.ok, `${picked}, “${await sign()}”`);
    await heard('a part', told.polls);
    await look('holo-3-part');
    await say('Take it apart');
    check('taking it apart closes the cut', holo.state().apart === 1 && holo.state().open === 0);
    await sleep(4000);
    await look('holo-4-apart');
    await say('Make it a blueprint');
    await sleep(2500);
    await look('holo-5-blueprint');
    await say('Make it real');
    if (backend) {
      const b = win().getBounds(), go = async (x, y) => {
        const p = screen.dipToScreenPoint({ x: Math.round(b.x + x), y: Math.round(b.y + y) });
        backend.moveTo(p.x, p.y);
        await sleep(300);
      };
      const box = await page(`(() => { const r = document.getElementById('space').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      await go(box.x, box.y);
      check('on the hologram the mouse is for it', holo.attention().fresh);
      await go(8, b.height - 20);
      await sleep(200);
    }
    const file = await holo.save();
    const size = nativeImage.createFromPath(file).getSize();
    check('it is saved as a picture', size.width >= 1600 && size.height === 1600, `${size.width} x ${size.height}`);
    fs.copyFileSync(file, path.join(OUT, 'holo-6-saved.png'));
    await say('Close the hologram');
    check('it goes away', await until(() => !win()?.isVisible()));

    await say('Show me a hologram of a rubber duck');
    check('another is built by the model', await until(() => holo.current()?.title === 'Rubber duck' && !holo.writing(), 15000) && asked >= 1, asked);
    check('...with all of its parts but the bad line', holo.current()?.parts.length === 5, holo.current()?.parts.map((p) => p.name).join(', '));
    await until(async () => (await signs()).length >= 3, 12000);
    await look('holo-7-duck');
    check('...and its names are on it', (await signs()).includes('Head'), (await signs()).join(', '));
    await say('Close it');
    await until(() => page(`!document.querySelector('#signs button')`));

    // Slowly, as a real model writes: it is one thing that grows, and not one that begins again with each part.
    pace = 450;
    const sofar = asked;
    reply = TOASTER;
    await page(`(() => {
      const seen = (window.seen = { gone: 0, entrances: 0, small: 0 }), title = document.getElementById('name');
      new MutationObserver((all) => all.forEach((m) => (seen.gone += m.removedNodes.length))).observe(document.getElementById('signs'), { childList: true });
      new MutationObserver(() => seen.entrances++).observe(title, { childList: true });
    })()`);
    await say('Give me a 3D explanation of a toaster');
    await until(async () => (await signs()).length >= 3, 6000);
    await look('holo-8-growing');
    check('one written slowly is built as well', await until(() => holo.current()?.title === 'Toaster' && !holo.writing(), 20000));
    await sleep(700);
    const seen = await page('window.seen');
    check('...in one go: it comes up once and no name blinks', seen.entrances === 1 && seen.gone === 0, JSON.stringify(seen));
    check('...with one request', asked === sofar + 1, asked - sofar);
    check('...and is then explained, part by part', await until(() => holo.state().touring, 5000));
    check('...with the part that he is at lit up', await until(() => page(`!!document.querySelector('#signs button.on:not(.off) p')?.textContent`), 15000));
    await sleep(600);
    await look('holo-9-explained');
    const begun = holo.state().picked;
    await say('Next');
    check('...and goes on to the next one when told', holo.state().touring && holo.state().picked !== begun, `${begun} → ${holo.state().picked}`);
    await say('Stop');
    check('...and is quiet after stop, with the model still there', !holo.state().touring && holo.current()?.title === 'Toaster');
    // Turning by itself, no two names lie on each other, and none crosses the model.
    const marred = await page(`(async () => {
      const wide = document.getElementById('space').getBoundingClientRect(), mid = wide.x + wide.width / 2;
      let bad = 0, all = 0;
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 200));
        const on = [...document.querySelectorAll('#signs button:not(.off)')].map((e) => e.getBoundingClientRect());
        all += on.length;
        bad += on.filter((r) => r.x < mid && r.right > mid).length;
      }
      return { bad, all };
    })()`);
    check('...no name wanders across it as it turns', marred.all > 60 && marred.bad === 0, JSON.stringify(marred));
    await look('holo-10-turning');
    // By its name: a bare "it" is only this for a minute, and the sixty looks above take longer where each picture takes over a
    // second. It went to the model then, and what that wrote came up a little later, in place of the build plan below.
    const shutting = asked;
    await say('Close the hologram');
    check('...and goes away for nothing', await until(() => !win()?.isVisible()) && asked === shutting, asked - shutting);

    // A build plan stands in the same window. All of it is worked out on this PC.
    const paid = asked, plans = parts.buildplan, panel = () => page(`document.getElementById('plan')?.textContent || ''`);
    // What stands there instead, when something is not as it should be
    const step = async (name, ok, info = '') => {
      check(name, ok, info);
      if (!ok) console.log(`      ${JSON.stringify({ plan: plans.now(), hologram: holo.current()?.title, ...holo.attention(), front: input.listWindows().find((w) => w.front)?.title, working: agent.running, questions: asked - paid, said: said.slice(-3), panel: (await panel().catch(() => '')).slice(0, 120) })}`);
    };
    const files = (re) => { try { return fs.readdirSync(path.join(app.getPath('documents'), 'Bob'), { recursive: true }).filter((n) => re.test(n)); } catch { return []; } };
    await say('Help me build a bookshelf, 80 cm wide');
    await step('a build plan comes from one sentence', !!plans.now(), plans.now()?.title);
    await step('...with its size on it', await until(async () => /How large/.test(await panel()) && /80 cm/.test(await panel()), 15000));
    await sleep(3500);
    await look('holo-11-plan');
    await say('Next');
    await step('...and goes step by step', await until(async () => /Step 1 of/.test(await panel()), 8000));
    await say('Next');
    await say('Show me that joint');
    await step('...with the joint from close by', await until(async () => /from close by/.test(await panel()), 8000));
    await sleep(3500);
    await look('holo-12-joint');
    await say('Make it 20 cm wider');
    await say('Show me the finished thing');
    await step('...it is worked out again when it gets wider', await until(async () => /100 cm/.test(await panel()), 8000));
    await sleep(2500);
    await look('holo-13-wider');
    await say('Save it as a PDF');
    await step('...saved as a PDF', await until(() => files(/shelf.*\.pdf$/i).length > 0, 20000), files(/\.pdf$/i).join(', '));
    await say('Save it as a 3D file');
    await step('...and as a 3D file', await until(() => files(/shelf.*\.(stl|glb)$/i).length > 0, 20000), files(/\.(stl|glb)$/i).join(', '));
    await step('...without one question to the model', asked === paid, asked - paid);
    await say('Close it');
    await step('...and goes away', await until(() => !win()?.isVisible()));
  } catch (e) {
    check('no error', false, e.stack);
  }
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
