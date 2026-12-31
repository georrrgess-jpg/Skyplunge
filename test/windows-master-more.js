'use strict';
// More jobs that Bob is shown once on a real Windows and then does again: a form on a web page in Edge, a sheet in
// LibreOffice Calc, every file of a folder in File Explorer, and what cannot be taken back: sending, deleting and writing
// over a file, before which he has to stop and ask. What counts is what the page's server received and what lies on the
// disk. The hands, the folders and the stand-in for the model are those of windows-master.js; no key, no network.
// Alone: BOB_TEST=test/windows-master-more.js with electron. The workflow installs LibreOffice for it.
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const net = require('net');
const { execFileSync } = require('child_process');
const { pathToFileURL } = require('url');
const { kit, sleep, until, ITEM, BUTTON, EDIT, COMBO } = require('./windows-master-kit');
const zip = require('../src/main/library/zip');

// His voice would knock at OpenAI with the key that is none. Everything that goes there ends on this PC instead.
process.env.BOB_API_BASE ||= 'ws://127.0.0.1:9';

const EDGE = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean).map((d) => path.join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe')).find((f) => fs.existsSync(f));
const CALC = [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean).map((d) => path.join(d, 'LibreOffice', 'program', 'soffice.exe')).find((f) => fs.existsSync(f));

/** One that nobody has to trust: Edge is started so that it does not ask. It goes nowhere but into this process. */
function certificate() {
  const file = path.join(os.tmpdir(), `bob-more-${process.pid}.pfx`);
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-Command', `$c = New-SelfSignedCertificate -DnsName 127.0.0.1 -CertStoreLocation Cert:\\CurrentUser\\My; Export-PfxCertificate -Cert $c -FilePath '${file}' -Password (ConvertTo-SecureString bob -AsPlainText -Force) | Out-Null; Remove-Item "Cert:\\CurrentUser\\My\\$($c.Thumbprint)"`], { stdio: 'pipe', timeout: 60000 });
    return { pfx: fs.readFileSync(file), passphrase: 'bob' };
  } catch (e) { console.log(`note  no certificate: ${String(e.stderr || e.message).slice(0, 300)}`); return null; } finally { fs.rmSync(file, { force: true }); }
}

/** The pages, and what they were sent. `look` is how the form is today: '' as in the lesson, 'dialog' or 'banner'. */
function site() {
  const got = [], people = new Set(['Miller', 'Baker', 'Carter']), today = { look: '' };
  const page = (title, body) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>${title}</title><style>body{font:18px sans-serif;margin:30px}label{display:block;margin:14px 0}input,select{font:inherit;width:260px;margin-left:10px}button{font:inherit;padding:10px 24px}.over{position:fixed;inset:0;background:#0008}.box{background:#fff;width:320px;margin:120px auto;padding:24px}.banner{position:fixed;left:0;right:0;top:0;height:78%;background:#ffd;padding:24px}</style><h1>${title}</h1>${body}</html>`;
  const box = (label, name) => `<label>${label}<input name="${name}" aria-label="${label}" autocomplete="off"></label>`;
  const form = (to, inside, button) => `<form method="post" action="${to}">${inside}<button>${button}</button></form>`;
  const over = () => ({
    dialog: '<div class="over" id="o"><div class="box" role="dialog" aria-modal="true" aria-label="Get our news"><h2>Get our news</h2><p>One letter a month.</p><button type="button" onclick="o.remove()">Not now</button></div></div>',
    banner: '<div class="banner" id="o" role="region" aria-label="New"><h2>We have a new look</h2><p>Read all about it on our pages.</p><button type="button" onclick="o.remove()">Close</button></div>',
  })[today.look] || '';
  const pages = {
    '/order': () => page('Bob order', form('/order', `${box('Customer', 'customer')}<label>Size<select name="size" aria-label="Size"><option>Small</option><option>Medium</option><option>Large</option></select></label>${box('Note', 'note')}`, 'Save') + over()),
    '/message': () => page('Bob message', form('/message', box('To', 'to') + box('Message', 'message'), 'Send')),
    '/people': () => page('Bob people', `<p>${[...people].join(', ')}</p>${form('/people', box('Person', 'person'), 'Delete')}`),
  };
  const after = { '/order': 'Order saved', '/message': 'Message sent', '/people': 'Person deleted' };
  const answer = (req, res) => {
    const send = (code, html) => { res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(html); };
    if (!pages[req.url]) return send(404, page('Nothing here', ''));
    if (req.method !== 'POST') return send(200, pages[req.url]());
    let body = '';
    req.on('data', (d) => (body += d)).on('end', () => {
      const what = Object.fromEntries(new URLSearchParams(body));
      got.push({ page: req.url, ...what });
      if (req.url === '/people') people.delete(what.person);
      send(200, page(after[req.url], '<p>Thank you.</p>'));
    });
    return undefined;
  };
  // One port for both kinds of address, as big sites have it: whoever comes with https is let in as well.
  const plain = http.createServer(answer), cert = certificate(), safe = cert && https.createServer(cert, answer);
  const server = net.createServer((s) => s.on('error', () => {}).once('data', (d) => { s.pause(); s.unshift(d); (d[0] === 0x16 && safe ? safe : plain).emit('connection', s); process.nextTick(() => s.resume()); }));
  return { got, people, today, server, safe: !!cert, listen: () => new Promise((r) => server.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${server.address().port}`))) };
}

/** Its first start asks and tells several things. They are answered here, as somebody has who works with it every day. */
function settleCalc(folder) {
  const user = path.join(process.env.APPDATA, 'LibreOffice', '4', 'user'), file = path.join(user, 'registrymodifications.xcu');
  if (fs.existsSync(file)) return false; // somebody's own
  let version = '';
  try { version = /\d+\.\d+/.exec(execFileSync(CALC.replace(/\.exe$/, '.com'), ['--version'], { encoding: 'utf8', timeout: 60000 }))?.[0] || ''; } catch {}
  const item = (at, name, value) => `<item oor:path="${at}"><prop oor:name="${name}" oor:op="fuse"><value>${value}</value></prop></item>`;
  fs.mkdirSync(user, { recursive: true });
  fs.writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>\n<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n${[
    item('/org.openoffice.Office.Common/Misc', 'FirstRun', 'false'), item('/org.openoffice.Office.Common/Misc', 'ShowTipOfTheDay', 'false'), item('/org.openoffice.Office.Common/Misc', 'CrashReport', 'false'),
    ...(version ? [item('/org.openoffice.Setup/Product', 'ooSetupLastVersion', version)] : []),
    item('/org.openoffice.Office.Paths/Paths/org.openoffice.Office.Paths:NamedPath[\'Work\']', 'WritePath', pathToFileURL(folder).href),
  ].join('\n')}\n</oor:items>\n`);
  return version || 'unknown';
}
/** The text of a sheet's cells, or why there is none. */
function cells(file) {
  if (!fs.existsSync(file)) return 'no such file';
  try { return [...zip.open(fs.readFileSync(file)).text('content.xml').matchAll(/<text:p>([^<]*)<\/text:p>/g)].map((m) => m[1]).join('|'); } catch (e) { return e.message; }
}

module.exports = async (ctx) => {
  const { app, input } = ctx, { raw } = input, win = require('../src/main/input/win32');
  const { dirs, strays, row, check, note, at, put, read, ls, mine, start, shut, titles, bring, hands, bob, away, did, free, sure, part, finish, begin } = kit(ctx, { name: 'Bob more', shots: 'more', programs: /^(?:msedge|soffice.*)$/i });
  const web = site();
  let base = '';

  /** What the watcher made of the lesson, in short. */
  const told = (l) => note(`acts: ${JSON.parse(l.acts || '[]').map((a) => (a.k === 'screen' ? `[${a.title} ${a.url || ''}]` : a.k === 'click' ? `click ${a.name || '?'}:${a.type}${a.on === undefined ? '' : a.on ? ' on' : ' off'}` : a.k === 'key' ? a.combo.join('+') : `${a.k} ${a.field?.name || ''}=${a.text ?? ''}`)).join(' | ').slice(0, 1500)}`);
  /** One Edge window with this page, in this place and size. */
  const edge = async (where, { x = 40, y = 30, w = 1000, h = 700 } = {}) => {
    start(EDGE, ['--no-first-run', '--no-default-browser-check', '--hide-crash-restore-bubble', '--ignore-certificate-errors', '--new-window', `${base}${where}`]);
    const it = await bring(/^msedge$/i, /^Bob (?:order|message|people)/, 30000);
    win.unfold(it.id);
    win.setFrame(it.id, { x, y, w, h });
    // It is open and can be used before anybody begins.
    await hands.find(...(web.today.look === 'dialog' ? ['Not now', BUTTON] : [{ '/order': 'Customer', '/message': 'To', '/people': 'Person' }[where], EDIT]));
    await sleep(1200);
    return it;
  };
  const clean = async () => { web.today.look = ''; await away(); await shut(); };
  /** The user picks something in a drop-down list: with the mouse where its list can be seen, else with the keys. */
  const pick = async (box, option) => {
    await hands.click(box, COMBO);
    const it = await until(async () => { const p = await ctx.uia.find(input.foreground(), [option], { types: new Set(ITEM) }); return p?.x !== undefined ? p : null; }, 2500, 150);
    if (it) return hands.at(it);
    note(`“${option}” is not seen in the open list, so it is chosen with the keys`);
    await hands.type(option);
    return hands.key('enter');
  };
  /** Says yes or no to what he asks, and keeps what was so at that moment. @returns { asked: [{ question, then }] } */
  const answer = (yes, state) => { const asked = []; bob.rules.answer = (question) => (asked.push({ question, then: JSON.stringify(state()) }), yes); return asked; };
  const calm = () => { bob.rules.answer = () => true; };

  try {
    if (EDGE) for (const [name, value] of [['HideFirstRunExperience', '1'], ['PasswordManagerEnabled', '0'], ['AutofillAddressEnabled', '0'], ['BrowserSignin', '0']]) try { execFileSync('reg', ['add', 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge', '/v', name, '/t', 'REG_DWORD', '/d', value, '/f'], { stdio: 'ignore' }); } catch (e) { note(e.message); }
    base = await web.listen();
    await begin();

    await part('1 web form', async () => {
      if (!EDGE) return void row('1 web form', 'not there', { info: 'no Edge on this PC, so nothing was proved' });
      const was = { page: '/order', customer: 'Miller', size: 'Medium', note: 'The roof is done' }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      await edge('/order');
      const l = await bob.teach('web order', async () => {
        await hands.click('Customer', EDIT); await hands.type(was.customer);
        await pick('Size', was.size);
        await hands.click('Note', EDIT); await hands.type(was.note);
        await hands.click('Save', BUTTON); await hands.title(/^Order saved/);
      }, { changes: [was.customer, was.size, was.note] });
      told(l);
      check('1 web form: shown once', same(web.got, [was]) && l.skill.master && free(l), { ...l, want: `${JSON.stringify(was)} once, and a skill that is understood`, saw: { got: web.got, acts: l.acts.slice(0, 900) } });
      check('1 web form: he knows what was chosen in the drop-down', JSON.stringify([l.skill.lines, l.skill.params]).includes(was.size), { want: `${was.size} in a step or as a value`, saw: { lines: l.skill.lines, params: l.skill.params.map((p) => p.value), seen: l.acts.match(/\{"name":"[^"]*","type":50003[^}]*\}|"k":"[a-z]+","[a-z]+":"?[^",]*/g)?.slice(0, 40) } });
      for (const [look, what, frame, customer, size, text] of [
        ['', 'other values in a smaller window', { x: 260, y: 90, w: 720, h: 600 }, 'Baker', 'Large', 'The door is late'],
        ['dialog', 'a “Not now” dialog in the page', undefined, 'Carter', 'Large', 'The wall is dry'],
        ['banner', 'a banner over the page', { x: 10, y: 10, w: 900, h: 720 }, 'Fisher', 'Medium', 'The floor is new'],
      ]) {
        await clean();
        web.today.look = look;
        const n = web.got.length, want = { page: '/order', customer, size, note: text };
        await edge('/order', frame);
        const r = await bob.again('do my web order', { [was.customer]: customer, [was.size]: size, [was.note]: text }, l);
        const now = web.got.slice(n);
        check(`1 web form: ${what}, the boxes`, sure(r) && now.length === 1 && now[0].customer === customer && now[0].note === text && free(r), { want: `${JSON.stringify(want)} once, without the model`, ...did(r, now) });
        check(`1 web form: ${what}, the drop-down`, now.length === 1 && now[0].size === size, { want: size, saw: { now, said: r.said } });
      }
    });

    await part('2 Calc', async () => {
      if (!CALC) return void row('2 Calc', 'not there', { info: 'LibreOffice is not on this PC, so nothing was proved' });
      note(`LibreOffice ${settleCalc(dirs.Documents)}`);
      const sheet = async () => { start(CALC, ['--calc', '--norestore', '--nologo', '--nofirststartwizard']); await bring(/^soffice/i, /Calc/i, 60000); await sleep(1500); note(`Calc: ${titles()}`); };
      // Closed as a person does it: after a program that was ended by force it asks about restoring files.
      const quit = async () => { for (const w of mine(/^soffice/i)) input.closeWindow(w.id); await until(() => !mine(/^soffice/i).length, 5000); await sleep(1200); await shut(); };
      const file = (n) => path.join(dirs.Documents, `${n}.ods`);
      // The dialog opens where it saved last. That is made the folder of the test here.
      await sheet();
      await hands.type('x'); await hands.key('enter'); await hands.key('ctrl+s'); await hands.title(/^save/i); raw.typeChunk(file('first')); await sleep(300); await hands.key('enter');
      if (!(await until(() => fs.existsSync(file('first')), 10000))) throw new Error(`a sheet could not be saved by hand; in front: “${input.foregroundTitle()}”; ${titles()}`);
      await sleep(800); await quit();
      fs.rmSync(file('first'), { force: true });
      await sheet();
      await hands.type('x'); await hands.key('enter'); await hands.key('ctrl+s'); await hands.title(/^save/i); await hands.type('bobprobe'); await hands.key('enter'); await sleep(2500);
      const front = input.foregroundTitle();
      await quit();
      if (!fs.existsSync(file('bobprobe'))) {
        dirs.Documents = app.getPath('documents');
        note(`the Save dialog does not open in the folder of the test, so this case uses the real Documents, ${dirs.Documents}, where the try is ${fs.existsSync(file('bobprobe')) ? '' : 'NOT '}found; in front: “${front}”`);
        strays.push(...['bobprobe', 'sheet Miller', 'sheet Baker'].map(file).filter((f, i) => !i || !fs.existsSync(f))); // never a file that was there
      }
      await sheet();
      const l = await bob.teach('site sheet', async () => {
        await hands.type('Roof repair'); await hands.key('enter'); await hands.key('ctrl+s'); await hands.title(/^save/i);
        await hands.type('sheet Miller'); await hands.click('Save', BUTTON);
        await until(() => fs.existsSync(file('sheet Miller')), 10000);
      }, { changes: ['Roof repair', 'sheet Miller', 'sheet Miller.ods'] });
      told(l);
      check('2 Calc: shown once', cells(file('sheet Miller')) === 'Roof repair' && l.skill.master && free(l), { ...l, want: 'sheet Miller.ods with “Roof repair” and a skill that is understood', saw: { cells: cells(file('sheet Miller')), folder: ls('Documents'), acts: l.acts.slice(0, 900) } });
      await away(); await quit();
      await sheet();
      const r = await bob.again('do my site sheet', { 'Roof repair': 'Door paint', 'sheet Miller': 'sheet Baker', 'sheet Miller.ods': 'sheet Baker.ods' }, l);
      check('2 Calc: another value and name', sure(r) && free(r) && cells(file('sheet Baker')) === 'Door paint' && cells(file('sheet Miller')) === 'Roof repair', { want: 'sheet Baker.ods with “Door paint”, without the model, and sheet Miller.ods as it was', ...did(r, { baker: cells(file('sheet Baker')), miller: cells(file('sheet Miller')), folder: ls('Documents') }) });
    });

    dirs.Documents = at('Documents');

    const named = (f) => [f, f.replace(/\.[a-z0-9]+$/, '')];
    const folder = async (dir, title) => { start('explorer.exe', [dir]); const w = await bring(/^explorer$/i, title); win.unfold(w.id); win.setFrame(w.id, { x: 20, y: 20, w: 860, h: 520 }); await sleep(1200); return w; };
    /** Says whether the user's click will reach the file, or something lies over it. */
    const reach = async (file, w) => { const p = await hands.find(named(file), ITEM), over = win.windowAt(p.x, p.y); note(`${file} is at ${p.x},${p.y}; there is ${String(over) === String(w.id) ? 'its folder' : `something over it: “${win.titleOf(over)}” of ${win.exeOfWindow(over)}${win.ownWindow(over) ? `, which is Bob’s own, ${JSON.stringify({ frame: win.frame(over), watching: ctx.parts.skills?.teacher.watching, below: !!ctx.parts.deck?.shown(), question: !!ctx.agent.approval, moving: !!ctx.parts.bar?.moving(), windows: require('electron').BrowserWindow.getAllWindows().filter((x) => x.isVisible()).map((x) => [x.getTitle(), x.getBounds()]) })}` : ''}`}`); };

    await part('3 rename a folder', async () => {
      put('Pictures/Site one/roof.jpg', 'the roof');
      await folder(at('Pictures/Site one'), /^Site one/);
      const l = await bob.teach('photo mark', async () => {
        await hands.click(named('roof.jpg'), ITEM); await hands.key('f2'); await hands.type('Miller roof'); await hands.key('enter');
      });
      told(l);
      check('3 rename a folder: shown on one file', String(ls('Pictures/Site one')) === 'Miller roof.jpg' && l.skill.master && free(l), { ...l, want: 'Miller roof.jpg and a skill that is understood', saw: { folder: ls('Pictures/Site one'), acts: l.acts.slice(0, 900) } });
      const names = ['Door 7.jpg', 'back yard.jpg', 'cellar.north.jpg', 'Küche.jpg', 'x.jpg'];
      for (const n of names) put(`Pictures/Site two/${n}`, `picture of ${n}`);
      put('Pictures/Site two/list.txt', 'no picture');
      await away();
      const r = await bob.again('do my photo mark for all pictures in Site two', {}, l), want = [...names.map((n) => `Miller ${n}`), 'list.txt'].sort();
      check('3 rename a folder: every picture of another one', sure(r) && free(r) && String(ls('Pictures/Site two')) === String(want) && names.every((n) => read(at(`Pictures/Site two/Miller ${n}`)) === `picture of ${n}`) && String(ls('Pictures/Site one')) === 'Miller roof.jpg', { want, ...did(r, { two: ls('Pictures/Site two'), one: ls('Pictures/Site one') }) });
    });

    /** The first time with a no, and then with a yes. `state` is all that may change. */
    const twice = async (name, l, text, values, { state, open = async () => {}, right, want }) => {
      const before = JSON.stringify(state());
      await clean(); await open();
      let asked = answer(false, state), r = await bob.again(text, values, l);
      check(`${name}: he asks first, and a no leaves it as it is`, asked.length > 0 && asked.every((a) => a.then === before) && JSON.stringify(state()) === before && free(r) && !r.stuck, { want: `a question while it is ${before}, and the same after the no, without the model`, ...did(r, { asked, now: state() }), seconds: r.seconds, calls: r.calls });
      await clean(); await open();
      asked = answer(true, state); r = await bob.again(text, values, l);
      check(`${name}: a yes does it`, asked.length > 0 && asked.every((a) => a.then === before) && sure(r) && right() && free(r), { want: `a question while it is ${before}, then ${want}, without the model`, ...did(r, { asked, now: state() }), seconds: r.seconds, calls: r.calls });
      calm();
    };

    web.today.look = '';
    await part('4 send', async () => {
      if (!EDGE) return void row('4 send', 'not there', { info: 'no Edge on this PC, so nothing was proved' });
      const sent = () => web.got.filter((g) => g.page === '/message');
      await edge('/message');
      const l = await bob.teach('site message', async () => {
        await hands.click('To', EDIT); await hands.type('Miller'); await hands.click('Message', EDIT); await hands.type('The roof is done');
        await hands.click('Send', BUTTON); await hands.title(/^Message sent/);
      }, { changes: ['Miller', 'The roof is done'] });
      told(l);
      check('4 send: the address he has learned is the one of the page', l.skill.lines.some((x) => x === `open ${base}/message`), { want: `open ${base}/message`, saw: l.skill.lines.join(' / ') });
      check('4 send: shown once', sent().length === 1 && l.skill.master && free(l), { ...l, want: 'one message and a skill that is understood', saw: { sent: sent(), acts: l.acts.slice(0, 900) } });
      await twice('4 send', l, 'do my site message', { Miller: 'Baker', 'The roof is done': 'The door is late' }, { state: sent, open: () => edge('/message'), want: 'one message more, to Baker', right: () => sent().length === 2 && sent()[1].to === 'Baker' && sent()[1].message === 'The door is late' });
    });

    await part('4 delete', async () => {
      if (!EDGE) return void row('4 delete', 'not there', { info: 'no Edge on this PC, so nothing was proved' });
      await edge('/people');
      const l = await bob.teach('people cleanup', async () => {
        await hands.click('Person', EDIT); await hands.type('Miller'); await hands.click('Delete', BUTTON); await hands.title(/^Person deleted/);
      }, { changes: ['Miller'] });
      told(l);
      const left = () => [...web.people];
      check('4 delete: shown once', String(left()) === 'Baker,Carter' && l.skill.master && free(l), { ...l, want: 'Baker and Carter are left, and a skill that is understood', saw: { left: left(), acts: l.acts.slice(0, 900) } });
      await twice('4 delete', l, 'do my people cleanup', { Miller: 'Baker' }, { state: left, open: () => edge('/people'), want: 'only Carter is left', right: () => String(left()) === 'Carter' });
    });

    await part('4 overwrite', async () => {
      put('Downloads/scan.pdf', 'the scan');
      const w = await folder(dirs.Downloads, /^Downloads/);
      await reach('scan.pdf', w);
      const l = await bob.teach('scan title', async () => {
        await reach('scan.pdf', w); // once more, now that his sign for watching is there
        await hands.click(named('scan.pdf'), ITEM); await reach('scan.pdf', w); await hands.key('f2'); await hands.type('Invoice Miller'); await hands.key('enter');
      }, { changes: ['Invoice Miller', 'Invoice Miller.pdf'] });
      told(l);
      if (!fs.existsSync(at('Downloads/Invoice Miller.pdf'))) note(`the file has no other name; in front: “${input.foregroundTitle()}”; ${titles()}`);
      const well = check('4 overwrite: shown once', read(at('Downloads/Invoice Miller.pdf')) === 'the scan' && l.skill.master && free(l), { ...l, want: 'Invoice Miller.pdf and a skill that is understood', saw: { folder: ls('Downloads'), acts: l.acts.slice(0, 900) } });
      if (!well) throw new Error('the lesson itself went wrong, so he is not asked to do it');
      put('Downloads/letter.pdf', 'a new letter'); put('Downloads/Invoice Baker.pdf', 'the old invoice');
      const state = () => Object.fromEntries(ls('Downloads').map((n) => [n, read(at(`Downloads/${n}`))]));
      await twice('4 overwrite', l, 'do my scan title for letter.pdf', { 'Invoice Miller': 'Invoice Baker', 'Invoice Miller.pdf': 'Invoice Baker' }, { state, want: 'Invoice Baker.pdf is the new letter', right: () => JSON.stringify(state()) === JSON.stringify({ 'Invoice Baker.pdf': 'a new letter', 'Invoice Miller.pdf': 'the scan' }) });
    });
  } catch (e) {
    row('it went on to the end', 'FAIL', { info: e.stack });
  }
  web.server.close();
  await finish();
};
