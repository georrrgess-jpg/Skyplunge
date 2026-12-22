'use strict';
// What only a real Windows can prove about the connections: that Windows encrypts what is kept,
// that programs which are scripts there (as npx is) start, get their words as written and end
// with all they started, and that a sign-in finds its way back. Everything stays on this computer.
//   BOB_TEST=test/windows-connect.js  (as in .github/workflows/windows.yml)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const OUT = path.join(__dirname, '..', 'test-output');
const PASS = 'abcdabcdabcdabcd';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async ({ app, settings, parts, home, windows, talk }) => {
  let failed = 0;
  const check = (what, ok, more = '') => {
    if (!ok) failed++;
    console.log(`${ok ? 'ok   ' : 'FAIL '} ${what}${more ? ` (${more})` : ''}`);
  };
  setTimeout(() => (console.log('FAIL  it took too long'), app.exit(1)), 200000);
  const servers = [], added = [];
  try {
    const { net, safeStorage } = require('electron');
    const { certificate, fakeImap, fakeSmtp } = require('./connect/servers');
    const { StdioLink, Mcp } = require('../src/main/connect/mcp');
    const { signIn } = require('../src/main/connect/oauth');
    const { vault, view } = parts.connections, win = process.platform === 'win32';
    const already = new Set(vault.all.map((a) => a.id)); // whoever runs this may have connections of their own
    if (!win) safeStorage.setUsePlainTextEncryption?.(true); // to try this script out elsewhere
    check('Windows can encrypt what is kept', safeStorage.isEncryptionAvailable());

    // --- the page, with mail and a calendar ---
    const made = certificate(), account = { user: 'me@example.org', pass: PASS, tlsOptions: made };
    const now = new Date(), date = `${now.getUTCDate()}-${now.toUTCString().slice(8, 11)}-${now.getUTCFullYear()} ${now.toISOString().slice(11, 19)} +0000`;
    const imap = await fakeImap({ ...account, mails: [{ uid: 5, from: ['Dana Smith', 'dana@example.com'], to: ['Me', 'me@example.org'], subject: 'Lunch', date, id: '<a@b>', parts: { 1: 'At noon?' } }] }), smtp = await fakeSmtp(account);
    servers.push(imap, smtp);
    const tls = require('tls'), real = tls.connect, through = net.fetch.bind(net);
    tls.connect = (o) => real(o.host === 'localhost' ? { ...o, ca: made.cert, port: o.port === 993 ? imap.port : smtp.port } : o);
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 15).toISOString().replace(/[-:]|\.\d+/g, '');
    net.fetch = (url, o) => (String(url).startsWith('https://calendar.google.com/') ? Promise.resolve(new Response(`BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Dentist\r\nDTSTART:${day}\r\nDURATION:PT1H\r\nEND:VEVENT\r\nEND:VCALENDAR`)) : through(url, o));
    settings.set({ onboarded: true });
    await sleep(2500);
    windows().home?.close(); // it has the introduction in it
    await sleep(400);
    home.open('connections');
    for (let i = 0; i < 200 && !(windows().home && !windows().home.webContents.isLoading()); i++) await sleep(50);
    const page = windows().home.webContents, js = (s) => page.executeJavaScript(s);
    await sleep(1200);
    const pressed = (card, label) => js(`(() => { const g = [...document.querySelectorAll('.group')].find((x) => x.querySelector('h2')?.textContent === ${JSON.stringify(card)}); const all = [...g.querySelectorAll('button')].filter((b) => b.textContent.trim() === ${JSON.stringify(label)}); (all.find((b) => b.classList.contains('main')) || all[0]).click(); })()`);
    // The page draws itself again after each answer, on a slow machine some time later.
    const patient = async (go) => {
      for (let n = 0; ; n++) {
        try {
          return await go();
        } catch (e) {
          if (n > 150) throw new Error(`${e.message} The page says: ${await js('document.body.innerText').catch(() => '?')}`.slice(0, 900));
          await sleep(100);
        }
      }
    };
    const press = (card, label) => patient(() => pressed(card, label));
    const fill = (label, v) => patient(() => js(`document.querySelector('input[aria-label=${JSON.stringify(label)}]').value = ${JSON.stringify(v)}; 0`));
    const until = async (what, ms = 15000) => {
      for (const end = Date.now() + ms; Date.now() < end && !what();) await sleep(50);
      return !!what();
    };
    const fresh = (kind) => vault.list(kind).filter((a) => !already.has(a.id));
    await press('Mail', 'Connect');
    await press('Mail', 'Another provider');
    for (const [k, v] of Object.entries({ 'Your mail address': 'me@example.org', 'IMAP server': 'localhost', 'SMTP server': 'localhost', 'App password': PASS })) await fill(k, v);
    await press('Mail', 'Connect');
    check('mail connects from the page', await until(() => fresh('mail').length));
    await press('Calendar', 'Connect');
    await press('Calendar', 'Google Calendar');
    await fill('Address of the calendar', 'https://calendar.google.com/calendar/ical/x/private-5ecret/basic.ics');
    await press('Calendar', 'Connect');
    check('a calendar connects from the page', await until(() => fresh('ical').length));
    const kept = fs.readFileSync(path.join(app.getPath('userData'), 'connections.json'), 'utf8');
    check('neither password nor private address can be read in the file', !/abcdabcd|5ecret/.test(kept) && (!win || JSON.parse(kept).accounts.every((a) => !/abcdabcd|5ecret/.test(Buffer.from(a.secret, 'base64').toString('latin1')))));
    check('and Windows opens them again', vault.secret(fresh('mail')[0].id).pass === PASS);

    // --- asked in words ---
    await talk.start();
    const said = async (text) => {
      let got = '';
      const hear = (c) => c.kind === 'done' && (got = c.text);
      talk.on('caption', hear);
      const start = Date.now();
      talk.onFinal(text);
      await until(() => got, 8000);
      talk.off('caption', hear);
      console.log(`note  “${text}” after ${Date.now() - start} ms: ${got}`);
      return got;
    };
    if (!already.size) {
      check('new mail is told without the model', /Dana Smith about “Lunch”/.test(await said('Any new mail?')));
      check('tomorrow is told without the model', /Tomorrow: .*Dentist/.test(await said('What’s on tomorrow?')));
    }

    // --- a program that is a script, as npx is ---
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob connect & co-')), node = win ? execFileSync('where', ['node'], { encoding: 'utf8' }).split(/\r?\n/)[0] : process.env.BOB_TEST_NODE || 'node';
    const file = path.join(dir, win ? 'pages.cmd' : 'pages'), server = path.join(__dirname, 'connect', 'mcp-server.js');
    fs.writeFileSync(file, win ? `@echo off\r\n"${node}" "${server}" %*\r\n` : `#!/bin/sh\nexec ${node} "${server}" "$@"\n`, { mode: 0o755 });
    const mcp = new Mcp(new StdioLink({ command: `"${file.replace(/\.cmd$/, '')}" "a b" "c&d" "100%"`, who: 'Pages' }));
    check('a script starts and tells its tools', (await mcp.open()).tools.length === 4);
    const seen = JSON.parse((await mcp.call('surroundings', {})).content[0].text);
    check('its words arrive as they were written', JSON.stringify(seen.args) === '["a b","c&d","100%"]', JSON.stringify(seen.args));
    check('it does not get what is Bob’s', !Object.keys(seen.env).some((k) => /^BOB_/.test(k)));
    const { pid } = mcp.link.child;
    mcp.close(true);
    await sleep(1500);
    let alive = true;
    try {
      process.kill(pid, 0);
    } catch {
      alive = false;
    }
    const left = win ? execFileSync('powershell', ['-NoProfile', '-Command', "@(Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*mcp-server.js*' }).Count"], { encoding: 'utf8' }).trim() : '0';
    check('nothing of it is left when Bob closes', !alive && left === '0', left);
    if (win) check('npx is found as a person writes it', /npx\.cmd/i.test(require('../src/main/connect/mcp').forWindows('npx', ['-y', 'x']).args.join(' ')));

    // --- the way back of a sign-in, past the firewall ---
    for (const host of ['127.0.0.1', 'localhost']) {
      const about = { who: 'Test', host, local: true, authorize: 'http://127.0.0.1:1/', token: 'http://127.0.0.1:1/token', scope: '', extra: {}, client: { id: 'x' } };
      const trade = async () => new Response('{"access_token":"t","expires_in":60}', { status: 200 });
      const { pass } = await signIn({ fetch: trade, about, wait: 10000, open: (u) => {
        const q = new URL(u).searchParams;
        through(`${q.get('redirect_uri')}/?code=c&state=${q.get('state')}`).catch((e) => console.log('note ', e.message));
      } });
      check(`a sign-in comes back over ${host}`, pass.access === 't');
    }
    fs.mkdirSync(OUT, { recursive: true });
    page.executeJavaScript('scrollTo(0, 0)');
    await sleep(300);
    fs.writeFileSync(path.join(OUT, 'connections.png'), (await page.capturePage()).toPNG());
    check('the window knows no secret', !/abcdabcd|5ecret/.test(JSON.stringify(view()) + (await js('document.documentElement.outerHTML'))));
    added.push(...fresh().map((a) => a.id));
    for (const id of added) vault.remove(id);
  } catch (e) {
    check('it ran to the end', false, e.stack);
  }
  servers.forEach((s) => s.close());
  console.log(failed ? `${failed} FAILED` : 'all ok');
  app.exit(failed ? 1 : 0);
};
