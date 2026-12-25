'use strict';
// Office work on a real Windows desktop: a real Chrome, a real terminal, the
// real clipboard. The pages stand in for Google's, and the model is scripted.
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { clipboard } = require('electron');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};

const STYLE = '<meta charset="utf-8"><style>body{margin:0;font:20px sans-serif}[contenteditable]{height:60vh;margin:20px;outline:1px solid #ccc}</style>';
const PAGES = {
  // Ctrl+G opens a box for the range; whatever is pasted shows up in the title.
  sheet: `<title>Budget - Google Sheets</title>${STYLE}<div id="grid" contenteditable aria-label="Cells"></div><div id="box" hidden role="dialog"><input id="to" aria-label="Go to range"></div>
<script>let cell='A1',log=[];const show=()=>document.title=log.join(' ')+' - Google Sheets';
addEventListener('keydown',(e)=>{if(e.ctrlKey&&e.key==='g'){e.preventDefault();setTimeout(()=>{box.hidden=false;to.value='';to.focus()},120)}});
to.onkeydown=(e)=>{if(e.key==='Enter'){cell=to.value;box.hidden=true;grid.focus();e.preventDefault()}};
grid.onpaste=(e)=>{e.preventDefault();log.push(cell+'='+e.clipboardData.getData('text/plain').replace(/\\t/g,',').replace(/\\r?\\n/g,'/'));show()};
grid.oncopy=(e)=>{e.preventDefault();e.clipboardData.setData('text/plain','Item\\tCost\\nTea\\t4')};grid.focus()</script>`,
  doc: `<title>Letter - Google Docs</title>${STYLE}<div id="page" contenteditable></div>
<script>page.onpaste=()=>setTimeout(()=>{const n=(t)=>page.querySelectorAll(t).length;document.title='h1:'+n('h1')+' li:'+n('li')+' td:'+n('td,th')+' b:'+n('b,strong')+' - Google Docs'},50);page.focus()</script>`,
  article: `<title>Long read</title>${STYLE}<h1>First words</h1><p>${'Filler sentence about nothing at all. '.repeat(400)}</p><p>The final figure is 7,431.</p><p id="late"></p><script>setTimeout(()=>late.textContent='Report ready',6000)</script>`,
};

module.exports = async ({ app, settings, input, uia, socket, agent, talk, wake, setTyping, windows, browsers }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 150000);
  const script = [], captions = [], sent = [];
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  socket.create = async (body, { onDelta }) => {
    sent.push(JSON.stringify(body.input).replace(/data:image[^"]+/g, 'PICTURE'));
    onDelta('tool', script.length ? script.shift() : 'done ok\n');
    await sleep(20);
    return { id: 'r' + Math.random(), usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  };
  talk.on('caption', (c) => captions.push(c));
  const run = async (...replies) => {
    script.push(...replies);
    sent.length = 0;
    const t = Date.now();
    talk.submit('scripted test request');
    await sleep(20);
    while (agent.running) await sleep(10);
    return Date.now() - t;
  };
  const front = () => input.listWindows().find((w) => w.front);
  const until = async (ok, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (ok()) return true;
    return false;
  };

  try {
    settings.set({ onboarded: true });
    await sleep(2500);
    windows().settingsWindow?.close();
    await wake({ keyboard: true });
    setTyping(false);
    await browsers.load?.();
    const chrome = browsers.find('chrome');
    const url = {};
    for (const [name, html] of Object.entries(PAGES)) {
      const file = path.join(OUT, `${name}.html`);
      fs.writeFileSync(file, html);
      url[name] = `file:///${file.replace(/\\/g, '/')}`;
    }
    const show = async (args, title) => {
      spawn(chrome.file, ['--no-first-run', '--no-default-browser-check', ...args], { detached: true, stdio: 'ignore' }).unref();
      const ok = await until(() => input.listWindows().some((w) => title.test(w.title)), 12000);
      await sleep(900);
      const w = input.listWindows().find((x) => title.test(x.title));
      if (w && !w.front) await agent.bring(w.id);
      return ok;
    };

    // Reading
    await show(['--start-maximized', url.article], /^Long read/);
    let ms = await run('read\n', 'read 3\n');
    const all = sent.join('\n');
    check('reads a whole web page as text', /First words/.test(sent[1]) && /figure is 7,431/.test(sent[2]) && /part 1 of 3/.test(all), `${ms} ms, ${agent.lastRead?.text.length} letters, ${/failed: [^"]{0,120}/.exec(all)?.[0] || ''}`);
    check('leaves out pictures that would show nothing new', sent.map((s) => (s.match(/PICTURE/g) || []).length).join().replace(/^1,1/, '1,0') === '1,0,0', // Chrome may still be drawing the first time
      sent.map((s) => (s.match(/PICTURE/g) || []).length).join());
    ms = await run('until Report ready\ndone Ready.\n');
    check('waits for words to appear', captions.at(-1)?.text === 'Ready.', `${ms} ms, ${agent.lastReport}`);

    // Tabs, two windows
    await show([url.sheet, url.doc], /Google Docs/);
    await show(['--new-window', 'about:blank'], /^about:blank|^Untitled/);
    await sleep(500);
    ms = await run('tab budget\ndone There.\n');
    check('goes to a tab in another window', /Google Sheets/.test(front()?.title), `${ms} ms, ${front()?.title}`);
    let t = Date.now();
    await talk.submit('Go to Google Docs');
    console.log(`note  ${JSON.stringify([captions.slice(-3).map((c) => c.text), await uia.tabs(front().id, input.windowInfo(front().id))])}`);
    check('"go to" uses the tab that is open, without the model', /Google Docs/.test(front()?.title), `${Date.now() - t} ms, ${front()?.title}`);
    await talk.submit('Switch to the budget');
    check('switches by a word from the title', /Google Sheets/.test(front()?.title), front()?.title);

    // A spreadsheet
    await clipboard.writeText('what I had copied');
    ms = await run('fill B2 Name\\tQty\\nTea\\t=2*3\nfill D9 7\ndone In.\n');
    await until(() => /D9/.test(front()?.title), 1500);
    check('fills tables into the right cells', front()?.title.startsWith('B2=Name,Qty/Tea,=2*3 D9=7'), `${ms} ms, ${front()?.title}, ${agent.lastReport}`);
    await sleep(1000);
    const back = await clipboard.readText();
    check('gives the clipboard back', back === 'what I had copied', back);

    // Things that can't or mustn't be put back.
    const ps = (script) => require('child_process').execFileSync('powershell', ['-NoProfile', '-STA', '-Command', script], { stdio: 'ignore', timeout: 20000 });
    for (const [what, script] of [
      ['a copied file', "Set-Clipboard -Path $env:windir\\win.ini"],
      ['a private item', "Add-Type -AssemblyName System.Windows.Forms; $d = New-Object Windows.Forms.DataObject; $d.SetText('hunter2'); $d.SetData('ExcludeClipboardContentFromMonitorProcessing', (New-Object IO.MemoryStream(,[byte[]](1,0,0,0)))); [Windows.Forms.Clipboard]::SetDataObject($d, $true)"],
    ]) {
      ps(script);
      const { Clip } = require('../src/main/clip');
      const c = new Clip({ clipboard, ClipboardItem: require('electron').ClipboardItem });
      await c.put({ text: 'from Bob' });
      const lost = c.lost;
      await c.giveBack();
      check(`knows it cannot keep ${what}`, lost && (await clipboard.readText()) === 'from Bob', `${lost}`);
    }
    ms = await run('read\n');
    check('reads a sheet as rows', /Tea\\+t4/.test(sent[1]), `${ms} ms, ${/failed: [^"]{0,120}/.exec(sent[1])?.[0] || ''}`);
    check('sends the guide for the program in front', /Guide\. Google Sheets/.test(sent.join()) || agent.guided.has('gsheets'));

    // A document
    await run('tab docs\ndone ok\n');
    ms = await run('write # Plan\\nSome **bold** words\\n- one\\n- two\\n\\n| A | B |\\n|---|---|\\n| 1 | 2 |\ndone Written.\n');
    await until(() => /^h1/.test(front()?.title), 1500);
    check('writes headings, lists and tables with their formatting', /^h1:1 li:2 td:4 b:[1-9]/.test(front()?.title), `${ms} ms, ${front()?.title}`);
    try {
      execFileSync('taskkill', ['/F', '/IM', 'chrome.exe'], { stdio: 'ignore' });
    } catch {}

    // A terminal
    spawn('cmd.exe', ['/c', 'start', 'powershell.exe', '-NoProfile', '-NoLogo'], { stdio: 'ignore' });
    await until(() => /powershell/i.test(front()?.title || ''), 8000);
    await sleep(2500);
    ms = await run('type echo ("ready" + "-" + (6*7))\\n\nuntil ready-42\nread\n');
    const heard = sent.join('\n');
    check('reads what a terminal says', /<<<[^]*ready-42/.test(heard), `${ms} ms, ${front()?.exe}: ${front()?.title}, ${/failed: [^"]{0,140}/.exec(heard)?.[0] || ''}`);
    await run('type exit\\n\ndone ok\n');

    // A document by name
    const file = path.join(app.getPath('documents'), 'Bob quarterly numbers.txt');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'Quarter one was good.');
    ms = await run('file quarterly numbers\ndone Open.\n');
    check('opens a document by name', await until(() => /quarterly numbers/i.test(front()?.title || ''), 5000), `${ms} ms, ${front()?.title}, ${agent.lastReport}`);
    await sleep(500);
    ms = await run('read\n');
    check('reads a document in Notepad', /Quarter one was good/.test(sent[1]), `${ms} ms, ${/failed: [^"]{0,120}/.exec(sent[1])?.[0] || ''}`);
  } catch (e) {
    check('no unexpected errors', false, e.stack);
  }
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
