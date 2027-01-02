'use strict';
// Seeing and working what a real page holds, by name and by number. Called by
// windows-web.js, with a real Chrome on a real Windows desktop.
const fs = require('fs');
const path = require('path');

const FORM = `<title>Form</title><style>body{margin:0;font:18px sans-serif;padding:16px}label,p{display:block;margin:8px 0}button,input,select{font:inherit}.nest{position:relative;width:260px;height:44px}.nest>*{position:absolute;inset:0}.over{background:#fe9;z-index:2}.wide{position:relative;width:700px;height:70px}.wide>*{position:absolute;left:300px;top:15px}.wide>.over{inset:0}#low{margin-top:2600px}</style>
<label>Full name <input id="who" value="Old name"></label><label>Secret <input id="secret" type="password"></label>
<label>Country <select id="where"><option>Canada<option>France<option>Germany<option>Japan</select></label><label><input type="checkbox" id="news"> Send me news</label>
<p>Anna <button onclick="say('Edit Anna')">Edit</button></p><p>Tom <button onclick="say('Edit Tom')">Edit</button></p>
<button onclick="say(['Saved',who.value,where.value,news.checked,secret.value.length].join('/'))">Save draft</button>
<div class="nest"><button onclick="say('Under')">Hidden away</button><div class="over" onclick="say('Cover')">Cookies cover this</div></div>
<div class="nest"><button onclick="say('Gone')">Delete everything</button><div class="over" onclick="say('Cover')">Cookies cover this too</div></div>
<div class="wide"><button onclick="say('Went on')">Carry on</button><div class="over" role="region" aria-label="Cookie banner" onclick="say('Cover')">We use cookies</div></div>
<button onclick="say('Lost')">Don't keep</button><label>Remarks <input id="rem" value="keep me"></label><label>Year <select id="year"><script>for(let y=1950;y<2030;y++)document.write('<option>'+y)</script></select></label>
<button id="low" onclick="say('Low')">Down below</button><label>Postcode <input id="post"></label><button onclick="say(['Post',post.value,rem.value,who.value,year.value].join('/'))">Send details</button><script>const say=(t)=>document.title='Form '+t</script>`;
const BIG = `<title>Big</title><body style="font:15px sans-serif;columns:5"><script>for(let i=0;i<3000;i++){const p=document.createElement('p');p.innerHTML='<a href="#'+i+'">Link number '+i+'</a> <button onclick="document.title=\\'Big went '+i+'\\'">Go '+i+'</button>';document.body.append(p)}</script>`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async ({ check, run, until, front, bare, agent, input, uia, eyes, questions, OUT }) => {
  const page = async (name, html, title) => {
    const file = path.join(OUT, `${name}.html`);
    fs.writeFileSync(file, html);
    bare('--profile-directory=Default', `file:///${file.replace(/\\/g, '/')}`);
    return until(() => title.test(front()?.title || ''), 8000);
  };
  const title = () => front()?.title || '';
  const becomes = (re, ms = 2500) => until(() => re.test(title()), ms);
  const timed = async (job) => {
    const t = performance.now(), value = await job();
    return [value, Math.round(performance.now() - t)];
  };
  const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

  await page('form', FORM, /^Form/);
  // The first question wakes the page up; the next ones have to be answered in no time.
  const [first, waking] = await timed(async () => {
    let o = null;
    await until(() => (uia.outline(input.foreground(), { patience: 1500 }).then((x) => (o = o || x)), o), 6000);
    return o;
  });
  const took = [];
  let list = first;
  for (let i = 0; i < 9; i++) {
    const [o, ms] = await timed(() => uia.outline(input.foreground(), { patience: 1500 }));
    list = o || list;
    took.push(ms);
  }
  const names = (list?.items || []).map((r) => r.name);
  const wanted = ['Full name', 'Secret', 'Country', 'Send me news', 'Edit', 'Save draft'];
  check('lists what a page holds', wanted.every((n) => names.includes(n)), `${names.length} things: ${names.slice(0, 40).join('; ')}`);
  check('the list comes at once', list && middle(took) <= 250, `ready after ${waking} ms, then ${took.join(', ')} ms`);
  const shot = await eyes.grab(), text = list?.text(shot) || '';
  check('the list is short', text && text.length < 2400, `${text.length} letters:\n${text}`);
  const secret = list?.items.find((r) => r.name === 'Secret');
  check('a password box is known as one, and what is in it is not told', secret?.password && !secret.value, JSON.stringify(secret));

  // In place: the middle of a listed button is where a click has to go.
  const save = list?.items.find((r) => r.name === 'Save draft');
  const there = save && (await uia.at(save.x, save.y));
  check('things are where the list says', there && /save draft/i.test(`${there.name} ${there.button}`), JSON.stringify({ save, there }));

  const tom = list?.items.filter((r) => r.name === 'Edit').at(-1);
  list?.text(shot); // these numbers now count
  await run(`press #${tom?.id}\ndone ok\n`);
  check('presses the second of two buttons by its number', await becomes(/^Form Edit Tom/), `${title()}, ${agent.lastReport}`);

  let [, ms] = await timed(() => run('set Full name: Ada Lovelace\nset Country: Germany\nset Send me news: on\npress Save draft\ndone ok\n'));
  check('fills in a form by the names of its boxes', await becomes(/^Form Saved\/Ada Lovelace\/Germany\/true\/0/, 3000), `${ms} ms, ${title()}, ${agent.lastReport}`);
  await run('set Send me news: on\nset Country: Japan\nset Full name: Zoë 5\npress Save draft\ndone ok\n');
  check('does it again over what was there', await becomes(/^Form Saved\/Zoë 5\/Japan\/true\/0/, 3000), `${title()}, ${agent.lastReport}`);
  await run('set Secret: hunter2\n', 'press Save draft\ndone ok\n');
  check('never types into a password box', (await becomes(/^Form Saved\/.*\/0/)) && !/hunter2|\/7/.test(title()), `${title()}, ${agent.lastReport}`);

  await run('press Hidden away\ndone ok\n');
  check('presses a button that lies under something else', await becomes(/^Form Under/), `${title()}, ${agent.lastReport}`);
  const asked = questions.length;
  await run('press Delete everything\ndone ok\n');
  check('and still asks first when it is a risky one', (await becomes(/^Form Gone/)) && questions.slice(asked).some((q) => /Delete everything/.test(q)), `${questions.slice(asked).join(' | ')}, ${title()}, ${agent.lastReport}`);
  // Chrome is said to guess when it is first asked about a point. Bob goes by its second answer.
  const carry = await uia.find(input.foreground(), ['Carry on'], { exact: true }), quick = carry && (await uia.at(carry.x, carry.y, carry));
  const real = carry && (await uia.lookAt(carry.x, carry.y, carry));
  check('knows what really lies on top of a button', real && real.mine === false, `first answer ${JSON.stringify(quick)}, the one that counts ${JSON.stringify(real)}`);
  await run('press Carry on\ndone ok\n');
  check('and one that lies under a banner larger than itself', await becomes(/^Form Went on/), `${title()}, ${agent.lastReport}`);
  const was = title();
  await run('press keep\ndone ok\n');
  check('"keep" never presses "Don\'t keep"', title() === was && /nothing called/.test(run.told), `${title()}, ${run.told}`);
  [, ms] = await timed(() => run('press Down below\ndone ok\n'));
  check('scrolls to a button that is out of view and presses it', await becomes(/^Form Low/), `${ms} ms, ${title()}, ${agent.lastReport}`);

  // The click on Remarks is still under way when the next box is filled in.
  const remarks = await uia.find(input.foreground(), ['Remarks'], { types: new Set([50004]) });
  if (remarks?.away) await uia.act(input.foreground(), remarks, 'scroll');
  await sleep(400);
  const place = await uia.find(input.foreground(), ['Remarks'], { types: new Set([50004]) }), now = await eyes.grab();
  const px = (n, from, size, dots) => Math.round(((n - from) / size) * dots);
  await run(`click ${px(place?.x, now.bounds.x, now.bounds.width, now.w)} ${px(place?.y, now.bounds.y, now.bounds.height, now.h)} remarks\nset Full name: Grace\nset Year: 2019\nset Postcode: 0150\npress Send details\ndone ok\n`);
  check('fills in the right box after a click elsewhere, a long list and a box out of view', await becomes(/^Form Post\/0150\/keep me\/Grace\/2019/, 5000), `${title()}, ${JSON.stringify([remarks, place])}, ${run.told}`);

  // Setting it to what it is must not undo it, and another year is only a step away.
  await run('set Year: 2019\nset Country: Canada\npress Send details\ndone ok\n');
  check('a choice that is made already stays', await becomes(/^Form Post\/0150\/keep me\/Grace\/2019/, 5000), `${title()}, ${run.told}`);
  await run('set Year: 2021\npress Send details\ndone ok\n');
  check('another choice of the long list', await becomes(/^Form Post\/0150\/keep me\/Grace\/2021/, 5000), `${title()}, ${run.told}`);

  // A page with thousands of things must not hold anything up.
  await page('big', BIG, /^Big/);
  const waits = [];
  for (let i = 0; i < 4; i++) waits.push((await timed(() => uia.outline(input.foreground())))[1]);
  check('a huge page does not hold anything up', Math.max(...waits) < 450, `${waits.join(', ')} ms`);
  await sleep(4000);
  const [found, alone] = await timed(() => uia.find(input.foreground(), ['Go 7'], { exact: true }));
  uia.heavy = null;
  // On a slow machine this has to be known when the next check fails.
  const asks = [], began = Date.now();
  for (const [who, worker] of Object.entries({ list: uia.lister, search: uia.scout })) {
    const { ask } = worker;
    worker.ask = async (m, most) => {
      const by = ['address', 'text', 'outline'].includes(m.kind) ? ` for ${new Error().stack.match(/main[\\/](?!uia)[\w\\/-]+\.js:\d+/)?.[0]}` : '';
      const from = Date.now(), r = await ask.call(worker, m, most);
      asks.push(`${who} ${m.kind}${by} from ${from - began} for ${Date.now() - from} of ${most} ms${r === null ? ', no answer' : ''}`);
      return r;
    };
  }
  // What he does after the press takes its time as well, and none of it is a question to the page.
  const { settle } = agent.screen;
  agent.screen.settle = async (how) => {
    const from = Date.now(), r = await settle.call(agent.screen, how);
    asks.push(`waited for the screen from ${from - began} for ${Date.now() - from} of ${how?.max} ms`);
    return r;
  };
  const turned = () => asks.push(`the model is asked at ${Date.now() - began}`);
  agent.on('turned', turned);
  uia.outline(input.foreground());
  await sleep(30);
  [, ms] = await timed(() => run('press Go 7\n'));
  asks.push(`the press is over at ${Date.now() - began}`);
  check('pressing by name does not wait for the list of a huge page', found && (await becomes(/^Big went 7\b/)) && ms < alone + 1900 /* the slower one of the two kinds of machine that test here takes 1500 */, `${ms} ms, the search alone ${alone} ms, ${title()}, ${agent.lastReport}`);
  uia.heavy = null;
  uia.outline(input.foreground());
  [, ms] = await timed(() => run('read\n'));
  console.log(`note  ${require('os').cpus()[0].model}, ${require('os').cpus().length} cores: ${asks.join('; ')}`);
  delete uia.lister.ask;
  delete uia.scout.ask;
  agent.screen.settle = settle;
  agent.off('turned', turned);
  check('nor does reading it', /Link number/.test(JSON.stringify(agent.lastRead || '')) || /Link number/.test(agent.lastReport), `${ms} ms, ${String(agent.lastReport).slice(0, 120)}`);

  await run('open chrome://version\ndone ok\n');
  check('opens a page of the browser itself', await becomes(/version/i, 5000), `${title()}, ${agent.lastReport}`);
  await run('open ms-settings:display\ndone ok\n');
  const open = await until(() => input.listWindows().some((w) => /^Settings/.test(w.title)), 9000);
  check('opens a page of Windows settings', open, `${title()}, ${input.listWindows().map((w) => `${w.exe}: ${w.title}`).join('; ')}`);
  const settings = input.listWindows().find((w) => /^Settings/.test(w.title));
  if (settings) input.closeWindow(settings.id);
};
