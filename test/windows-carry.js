'use strict';
// "Carry over" on a real Windows desktop: an invoice that lies open in Notepad goes into a closed list, what stands on one page
// goes into the boxes of another one, and both are taken back. Nothing is pressed on the page, so nothing can be sent.
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
const INVOICE = ['Harbour Print Ltd', 'Invoice number: HP-2041', 'Invoice date: 14 March 2026', 'Subtotal 165.50', 'VAT 20% 33.10', 'Total due 198.60', ''].join('\r\n');
const LIST = 'Date;Supplier;Invoice no.;Net;VAT;Total\r\n03.02.2026;Willow Garden Ltd;4502;90,00;18,00;108,00\r\n20.02.2026;Fern Stationery Ltd;5512;40,00;8,00;48,00\r\n';
const MEMBER = '<!doctype html><meta charset="utf-8"><title>Member details</title><h1>Member details</h1><p>First name: Dana</p><p>Last name: Fox</p><p>E-mail: dana.fox@example.com</p><p>Phone: 020 5550 1234</p>';
// The title tells what is in the boxes and whether the form was sent, so that the test need not ask the program that it tests.
const FORM = `<!doctype html><meta charset="utf-8"><title>Register</title><style>input{display:block;width:320px;height:28px;margin:8px 0}</style><h1>Register</h1>
<form onsubmit="window.sent='SENT';show();return false"><label>First name<input id="a"></label><label>Last name<input id="b"></label><label>E-mail<input id="c"></label><label>Phone<input id="d"></label><label>Card number<input id="e"></label><button>Submit</button></form>
<script>const show=()=>document.title='Register ['+[a,b,c,d,e].map(x=>x.value).join('|')+'] '+(window.sent||'');a.oninput=b.oninput=c.oninput=d.oninput=e.oninput=show;show()</script>`;

module.exports = async ({ app, socket, agent, talk, wake, input, eyes, settings, windows, browsers }) => {
  fs.mkdirSync(OUT, { recursive: true });
  let doing = 'start', turns = 0;
  const watchdog = setTimeout(() => (console.log(`FAIL  timed out while he did: ${doing}`), app.exit(1)), 150000), errors = [], captions = [], questions = [], children = [];
  for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (x) => errors.push(x?.stack || String(x)));
  socket.ready = async () => {};
  socket.prewarm = null;
  socket.create = async () => { turns++; throw new Error('no model in this test'); };
  talk.on('caption', (c) => ['done', 'error', 'ask', 'say'].includes(c.kind) && captions.push(c.text));
  talk.on('approval', (a) => { if (!a) return; questions.push(a.question); setTimeout(async () => { await photo(`card-${questions.length}`); agent.answer(!refuse.test(a.question)); }, 900); });
  let refuse = /^$/; // the questions that get a no
  const until = async (what, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) { const got = await what(); if (got) return got; } return null; };
  const photo = async (name) => fs.writeFileSync(path.join(OUT, `carry-${name}.png`), await eyes.full().catch(() => Buffer.alloc(0)));
  const say = async (text) => { doing = text; const n = captions.length; await talk.submit(text); await until(() => captions.length > n && !agent.running && !agent.approval, 20000); await sleep(400); return captions.slice(n).join(' / ') || 'nothing'; };
  const base = path.join(app.getPath('documents'), `Bob carry ${Date.now().toString(36)}`), list = path.join(base, 'Carrytest expenses.csv'), note = path.join(base, 'Harbour Print.txt');
  const profile = fs.mkdtempSync(path.join(require('os').tmpdir(), 'bob-carry-')); // not among the documents, where he looks for the list
  try {
    settings.set({ onboarded: true, check: 'off', learning: false, approval: 'risky' });
    windows().home?.close();
    for (const w of input.listWindows()) input.showForeground('minimize', w.id);
    await wake({ keyboard: true });
    fs.mkdirSync(base, { recursive: true });
    fs.writeFileSync(list, LIST);
    fs.writeFileSync(note, INVOICE);

    // --- a window into a closed list ---
    children.push(spawn('notepad.exe', [note], { stdio: 'ignore' }));
    const pad = await until(() => input.listWindows().find((w) => /^notepad$/i.test(w.exe) && /Harbour Print/.test(w.title)), 15000);
    if (!check('Notepad shows the invoice', pad)) throw new Error('cannot go on without it');
    await sleep(1200);
    let told = await say('put this invoice into my carrytest expenses sheet');
    const now = fs.readFileSync(list, 'utf8');
    check('the invoice is in the list, written as the list writes it', now === `${LIST}14.03.2026;Harbour Print Ltd;HP-2041;165,50;33,10;198,60\r\n`, `${JSON.stringify(now.slice(LIST.length))}; ${told}`);
    check('after one question', questions.length === 1, questions.join(' / '));
    // He asks whether it should go in once more. A yes would add it, and that is meant: this one gets a no.
    refuse = /already/;
    told = await say('put this invoice into my carrytest expenses sheet');
    check('a second time he says that it is there and asks', questions.length === 2 && /in row 4 already/.test(questions[1]), questions.slice(1).join(' / '));
    check('a second time it is left out', fs.readFileSync(list, 'utf8') === now && /already/.test(told), `${JSON.stringify(fs.readFileSync(list, 'utf8').slice(LIST.length))}; ${told}`);
    refuse = /^$/;
    told = await say('undo that');
    check('and taken out again, byte for byte', await until(() => fs.readFileSync(list, 'utf8') === LIST, 5000), `${JSON.stringify(fs.readFileSync(list, 'utf8').slice(LIST.length))}; ${told}`);
    check('without one more question', questions.length === 2, questions.slice(2).join(' / '));
    input.showForeground('minimize', pad.id);

    // --- a page into the boxes of another one ---
    await browsers.load?.();
    const chrome = browsers.find('chrome');
    if (!check('finds Chrome', chrome)) throw new Error('cannot go on without it');
    const url = (name, html) => { const file = path.join(base, `${name}.html`); fs.writeFileSync(file, html); return `file:///${file.replace(/\\/g, '/')}`; };
    const open = (address) => children.push(spawn(chrome.file, [`--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-search-engine-choice-screen', '--force-renderer-accessibility', '--new-window', address], { stdio: 'ignore' }));
    const win = (re) => input.listWindows().find((w) => w.exe === 'chrome' && re.test(w.title));
    open(url('member', MEMBER));
    await until(() => win(/^Member details/), 25000);
    open(url('form', FORM));
    check('both pages are open', await until(() => win(/^Register/) && win(/^Member details/), 15000), input.listWindows().map((w) => w.title).join(' / '));
    await sleep(2500);
    const asked = questions.length;
    told = await say('fill in this form with the details from member details page');
    check('the boxes hold what the other page says', await until(() => win(/^Register \[Dana\|Fox\|dana\.fox@example\.com\|020 5550 1234\|\]/), 6000), `${win(/^Register/)?.title}; ${told}`);
    check('after one question, and the form was not sent', questions.length === asked + 1 && !/SENT/.test(win(/^Register/)?.title || ''), questions.slice(asked).join(' / '));
    told = await say('undo that');
    check('the boxes are empty again', await until(() => win(/^Register \[\|\|\|\|\] *(?:-|$)/), 6000), `${win(/^Register/)?.title}; ${told}`);

    check('the model was not asked', turns === 0, turns);
    check('no errors', errors.length === 0, errors.join('\n').slice(0, 800));
  } catch (e) {
    check('it went through', false, e.stack);
  }
  clearTimeout(watchdog);
  // Only what was started here, each with the programs that it has started itself.
  for (const c of children) if (c.pid) try { execFileSync('taskkill', ['/pid', String(c.pid), '/t', '/f'], { stdio: 'ignore' }); } catch {}
  await sleep(800);
  for (const dir of [base, profile]) try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
  const bad = results.filter((r) => !r).length;
  console.log(bad ? `${bad} of ${results.length} failed` : `all ${results.length} passed`);
  app.exit(bad ? 1 : 0);
};
