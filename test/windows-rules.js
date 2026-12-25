'use strict';
// "When this, do that" on a real Windows desktop: a rule from one sentence, its test run, a file that lands like
// a download does, a sheet that Excel or another program holds open, a program that opens, and the way back.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { book } = require('../src/main/rules/pages');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};
const until = async (ok, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (await ok()) return true;
  return false;
};
const paper = (vendor, total) => `INVOICE\r\n${vendor}\r\nInvoice number: A-1042\r\nInvoice date: December 5, 2026\r\nTotal due: $${total}\r\n`;

module.exports = async ({ app, settings, talk, agent, socket, parts, wake }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 58000);
  const script = [], captions = [], errors = [];
  for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (x) => errors.push(x?.stack || String(x)));
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  socket.create = async (body, { onDelta } = {}) => {
    const custom = (body.tools || []).some((t) => t.type === 'custom');
    if (custom) onDelta?.('tool', script.length ? script.shift() : 'done ok\n');
    else onDelta?.('text', JSON.stringify({ fits: true, vendor: /Northside/.test(JSON.stringify(body.input)) ? 'Northside Print' : 'Harbor Lamps' }));
    await sleep(20);
    return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: custom ? [{ type: 'custom_tool_call', call_id: 'c1' }] : [] };
  };
  talk.on('caption', (c) => captions.push(c.text));
  const base = path.join(app.getPath('documents'), `Bob rules ${Date.now().toString(36)}`), at = (...p) => path.join(base, ...p);
  try {
    settings.set({ onboarded: true, check: 'off', learning: false, budget: 50, approval: 'risky' });
    await wake({ keyboard: true });
    const { store, rules } = parts.rules, sheet = at('Invoices.xlsx'), last = () => store.runs.at(-1);
    fs.mkdirSync(at('In'), { recursive: true });
    fs.writeFileSync(at('In', 'scan.txt'), paper('Harbor Lamps', '129.00'));
    const rel = path.relative(app.getPath('documents'), base);
    script.push(`rule Invoices ; when file in Documents\\${rel}\\In about invoice ; rename {date} {vendor} {amount} ; move Documents\\${rel}\\{year} ; row Documents\\${rel}\\Invoices.xlsx: Date={date} | Vendor={vendor} | Amount={amount}\nend\n`, 'done This is what it would do. Shall I switch it on?\n');
    talk.submit('when an invoice lands in that folder, rename it, file it and add it to my sheet');
    check('one sentence makes a rule', await until(() => store.rules.length && !agent.running));
    const rule = store.rules[0], shown = rules.tests.get(rule?.id)?.examples[0];
    check('the test run shows the new name', shown?.to === '2026-12-05 Harbor Lamps 129.00.txt', shown?.to || shown?.problem || 'nothing');
    check('and touches nothing', !rule.on && fs.existsSync(at('In', 'scan.txt')) && !fs.existsSync(sheet));
    talk.submit('yes, switch it on');
    check('their yes switches it on', await until(() => rule.on));

    // The way that a browser puts a file there
    const part = at('In', 'new.txt.crdownload');
    fs.writeFileSync(part, paper('Northside Print', '64.50').slice(0, 20));
    await sleep(1500);
    check('half a download is left alone', store.runs.length === 0);
    fs.writeFileSync(part, paper('Northside Print', '64.50'));
    fs.renameSync(part, at('In', 'new.txt'));
    const began = Date.now(), filed = at('2026', '2026-12-05 Northside Print 64.50.txt');
    check('the invoice is renamed and filed', (await until(() => last()?.state === 'done', 12000)) && fs.existsSync(filed), `${Date.now() - began} ms${last()?.why ? `, ${last().why}` : ''}`);
    const row = fs.existsSync(sheet) ? book(fs.readFileSync(sheet)).get('xl/worksheets/sheet1.xml') : '';
    check('its row is in the new sheet', /Northside Print/.test(row) && /<v>64\.50<\/v>/.test(row));
    check('the file from before stays', fs.existsSync(at('In', 'scan.txt')));

    // Held the way Excel holds it: others may read it, nobody may write
    const hold = spawn('powershell.exe', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${sheet.replace(/'/g, "''")}','Open','Read','Read'); 'held'; [Console]::In.ReadLine() | Out-Null; $f.Close()`], { stdio: ['pipe', 'pipe', 'ignore'] });
    let held = false;
    hold.stdout.on('data', () => (held = true));
    await until(() => held, 10000);
    rules.again = 1000;
    fs.writeFileSync(at('In', 'second.txt'), paper('Harbor Lamps', '12.00'));
    check('a sheet that is open is waited for', held && (await until(() => last()?.state === 'waiting', 10000)), last()?.why || last()?.state);
    hold.stdin.end('\n');
    check('and gets its row once it is closed', await until(() => last()?.state === 'done', 8000));

    talk.submit('undo that rule run');
    check('it is taken back', (await until(() => last()?.state === 'undone')) && fs.existsSync(at('In', 'second.txt')) && !/<v>12\.00<\/v>/.test(book(fs.readFileSync(sheet)).get('xl/worksheets/sheet1.xml')), last()?.why);
    await sleep(2500);
    check('and not taken up again', store.runs.length === 2, `${store.runs.length} runs`);

    // A file that its own program still has open: it cannot be moved, and is taken up once it can
    const third = at('In', 'third.txt'), ps = (x) => x.replace(/'/g, "''");
    const grip = spawn('powershell.exe', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${ps(third)}','Create','ReadWrite','Read'); $b=[Convert]::FromBase64String('${Buffer.from(paper('Harbor Lamps', '77.00')).toString('base64')}'); $f.Write($b,0,$b.Length); $f.Flush(); 'held'; [Console]::In.ReadLine() | Out-Null; $f.Close()`], { stdio: ['pipe', 'pipe', 'ignore'] });
    let gripped = false;
    grip.stdout.on('data', () => (gripped = true));
    const waited = await until(() => store.runs.length === 3 && ['waiting', 'done'].includes(last().state), 12000);
    check('a file that is in use waits', gripped && waited && last().state === 'waiting', last()?.why || last()?.state);
    grip.stdin.end('\n');
    check('and is filed once it is free', (await until(() => last()?.state === 'done', 8000)) && !fs.existsSync(third), last()?.why || last()?.state);

    // A program that opens
    const made = await rules.define(require('../src/main/rules/rule').parse('Pad ; when app opens Notepad ; tell The pad is open'));
    await rules.switch(made.rule.id, true);
    spawn('notepad.exe', [filed], { stdio: 'ignore' });
    check('a program that opens starts its rule', await until(() => captions.some((c) => /The pad is open/.test(c || '')) || store.runs.some((r) => r.rule === made.rule.id && r.state === 'done'), 10000));
    talk.submit('pause the invoice rule');
    check('it is paused by a word', await until(() => !rule.on));
    store.close();
    check('all of it is on the disk', JSON.parse(fs.readFileSync(store.file, 'utf8')).rules.length === 2);
    check('no errors', errors.length === 0, errors[0] || '');
  } catch (e) {
    check('no error', false, e.stack);
  }
  clearTimeout(watchdog);
  const failed = results.filter((r) => !r).length;
  console.log(`${failed} of ${results.length} failed`);
  app.exit(failed ? 1 : 0);
};
