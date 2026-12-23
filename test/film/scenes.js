'use strict';
// The scenes: real programs, real pages, real files. Only what the model would answer is written down here.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, execFileSync } = require('child_process');

const HOME = os.homedir(), DOCS = path.join(HOME, 'Documents'), DOWN = path.join(HOME, 'Downloads');
const OFFICE = 'C:\\Program Files\\LibreOffice\\program\\soffice.exe';
const go = (file, ...args) => spawn(file, args, { detached: true, stdio: 'ignore' }).unref();

/** LibreOffice without its greetings, and with documents made from plain pages. */
function office(k) {
  const user = path.join(process.env.APPDATA, 'LibreOffice', '4', 'user');
  fs.mkdirSync(user, { recursive: true });
  const set = (p, n, v) => `<item oor:path="${p}"><prop oor:name="${n}" oor:op="fuse"><value>${v}</value></prop></item>`;
  fs.writeFileSync(path.join(user, 'registrymodifications.xcu'), `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
${set('/org.openoffice.Office.Common/Misc', 'ShowTipOfTheDay', 'false')}${set('/org.openoffice.Office.Common/Misc', 'FirstRun', 'false')}
${set('/org.openoffice.Setup/Product', 'ooSetupLastVersion', '99.9')}${set('/org.openoffice.Setup/Product', 'WhatsNew', 'false')}${set('/org.openoffice.Setup/Product', 'WhatsNewDialog', 'false')}
${set('/org.openoffice.Office.Writer/Layout/Zoom', 'Value', '150')}${set('/org.openoffice.Office.Writer/Layout/Zoom', 'Type', '0')}${set('/org.openoffice.Office.Calc/Layout/Zoom', 'Value', '150')}${set('/org.openoffice.Office.Calc/Layout/Zoom', 'Type', '0')}
</oor:items>`);
  k.convert = (name, html, to, filter = '') => {
    const src = path.join(k.OUT, `${name}.html`);
    fs.writeFileSync(src, html);
    try {
      execFileSync(OFFICE, ['--headless', '--convert-to', to + filter, '--outdir', DOCS, src], { timeout: 90000, stdio: 'ignore' });
    } catch (e) {
      console.log('NOTE  convert', e.message.slice(0, 200));
    }
    const out = path.join(DOCS, `${name}.${to.split(':')[0]}`);
    // Larger letters: the zoom is part of the document.
    if (/docx$/.test(out)) console.log('view zoom', k.ps(`Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::Open('${out}','Update'); $e=$z.GetEntry('word/settings.xml'); $r=New-Object IO.StreamReader $e.Open(); $t=$r.ReadToEnd(); $r.Close(); $n=$t -replace '<w:zoom [^>]*/>','<w:zoom w:percent="150"/>'; $e.Delete(); $w=New-Object IO.StreamWriter $z.CreateEntry('word/settings.xml').Open(); $w.Write($n); $w.Close(); $z.Dispose(); [regex]::Match($n,'<w:zoom[^>]*>').Value`));
    return out;
  };
}
const chromeExe = () => ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].find(fs.existsSync);
const chrome = (...urls) => go(chromeExe(), '--no-first-run', '--no-default-browser-check', '--disable-search-engine-choice-screen', '--hide-crash-restore-bubble', ...(urls.join().includes('wikipedia') ? ['--host-resolver-rules=MAP meta.wikimedia.org 127.0.0.1'] : []), '--new-window', ...urls);

/** A window onto its place, in the points of the screen. */
async function put(k, re, x, y, w, h, state = 'normal') {
  const win = await k.until(() => k.find(re), 40000);
  if (!win) return console.log('NOTE  open are', JSON.stringify(k.raw.listWindows().map((q) => q.title)));
  const W = k.W, H = k.H;
  await k.input.putWindow(win.id, { state, x: Math.round(x * W), y: Math.round(y * H), w: Math.round(w * W), h: Math.round(h * H) });
  return win;
}

const PAPER = (body) => `<!doctype html><meta charset="utf-8"><style>body{font-family:Georgia;font-size:12pt;color:#222}h1{font-family:'Segoe UI';font-size:24pt;color:#111}p{line-height:150%}b{color:#111}</style>${body}`;

exports.homework = {
  name: 'homework', choco: ['libreoffice-fresh'], tail: 1500,
  async setup(k) {
    office(k);
    const doc = k.convert('History homework', PAPER(`<h1>History homework</h1><p>Mr. Alvarez, period 4. <b>Due tomorrow, 8:00 AM.</b></p><p>Write one page: <b>Why was Apollo 11 a turning point?</b></p><ul><li>Give at least three reasons.</li><li>Use facts and dates.</li><li>Name two sources.</li></ul><p>&nbsp;</p>`), 'docx', ':MS Word 2007 XML');
    // The pages once before, so that they come as quickly as from a home line.
    chrome('https://en.wikipedia.org/wiki/Main_Page', 'https://en.wikipedia.org/wiki/Apollo_11', 'https://www.nasa.gov/mission/apollo-11/');
    const web = await put(k, /chrome/i, 0.03, 0.05, 0.94, 0.89);
    await k.sleep(4000);
    k.input.focusWindow(web.id);
    for (const n of ['2', '3']) { await k.input.combo(['ctrl', n]); await k.sleep(6000); }
    for (let i = 0; i < 2; i++) { await k.input.combo(['ctrl', 'w']); await k.sleep(600); }
    go(OFFICE, '--writer', '--nologo', doc);
    await put(k, /History homework.*Writer/i, 0.0, 0.0, 1, 0.944);
    await k.sleep(4000);
  },
  async play(k) {
    await k.job('Do my homework', [
      { think: 700, text: 'say On it. Let me see what they want.\nplan Read the assignment | Research Apollo 11 | Write the essay | Check it\nread\n' },
      { think: 900, text: 'step 2\nopen https://en.wikipedia.org/wiki/Apollo_11 in chrome\nexpect Apollo 11\nlook\n' },
      { think: 500, text: 'scroll 900 600 4\nwait 400\nscroll 900 600 5\nwait 400\nscroll 900 600 6\nwait 500\nread for lunar material | million\n' },
      { think: 900, text: 'note Landed July 20, 1969. 21.5 kg of samples.\nopen https://www.nasa.gov/mission/apollo-11/ in chrome\nexpect Apollo 11\nlook\n' },
      { think: 500, text: 'scroll 900 600 5\nwait 500\nscroll 900 600 6\nwait 600\nread for Armstrong\n' },
      { think: 900, text: `step 3
focus History homework
key ctrl+end
write \\n# One Small Step, One Giant Turn\\nOn July 20, 1969, two people walked on another world for the first time. Apollo 11 did more than win a race. It changed what people believed was possible.
wait 500
write \\n## 1. It ended the space race\\nThe Soviet Union had launched the first satellite and the first human. When Neil Armstrong and Buzz Aldrin landed in the Sea of Tranquility, the United States met the goal President Kennedy had set in 1961, **with five months to spare**.
wait 500
write \\n## 2. It changed science\\nThe crew brought home **21.5 kilograms** of rock and soil. Those samples are still studied today, and they helped show how the Moon was formed.
wait 500
write \\n## 3. It brought the world together\\nAround **650 million people** watched the same moment, live. The plaque they left behind reads: *We came in peace for all mankind.*
wait 500
write \\n## Sources\\n- NASA, "Apollo 11", nasa.gov\\n- Wikipedia, "Apollo 11", en.wikipedia.org\\n
wait 400
step 4
read
` },
      { think: 900, text: 'key ctrl+home\nwait 500\ndone Your draft is ready, with both sources. Want me to teach it to you?\n' },
    ]);
  },
};

exports.tidy = {
  name: 'tidy', choco: ['libreoffice-fresh'], tail: 1200,
  async setup(k) {
    office(k);
    fs.mkdirSync(DOWN, { recursive: true });
    const pics = k.ps("Get-ChildItem C:\\Windows\\Web -Recurse -File -Include *.jpg | ? { $_.Length -gt 60kb } | select -Expand FullName").split(/\r?\n/).filter(Boolean);
    const names = ['IMG_2041', 'IMG_2042', 'IMG_2047', 'beach sunset', 'IMG_2053', 'mountains', 'IMG_2060', 'screenshot (14)', 'IMG_2071', 'lake house', 'IMG_2078', 'IMG_2080', 'road trip', 'IMG_2091', 'wallpaper final'];
    names.forEach((n, i) => fs.copyFileSync(pics[(i * 3) % pics.length], path.join(DOWN, `${n}.jpg`)));
    const page = (t) => PAPER(`<h1>${t}</h1><p>${'Page one. '.repeat(60)}</p>`);
    const one = k.convert('paper', page('Statement'), 'pdf'), word = k.convert('letter', page('Letter'), 'docx', ':MS Word 2007 XML');
    ['Lease 2026', 'invoice_8841', 'boarding pass', 'invoice_8850', 'dishwasher manual', 'bank statement Nov', 'tax form', 'concert tickets', 'menu', 'insurance card'].forEach((n) => fs.copyFileSync(one, path.join(DOWN, `${n}.pdf`)));
    ['Resume v3', 'Resume v4 FINAL', 'cover letter', 'Biology notes', 'party list', 'meeting notes'].forEach((n) => fs.copyFileSync(word, path.join(DOWN, `${n}.docx`)));
    const tone = (n, ext) => execFileSync('C:\\ProgramData\\chocolatey\\bin\\ffmpeg.exe', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=440:d=3', path.join(DOWN, `${n}.${ext}`)]);
    ['voice memo 12', 'podcast ep 41', 'guitar idea', 'lecture 7'].forEach((n) => tone(n, 'mp3'));
    k.ps(`cd '${DOWN}'; foreach($n in 'photos (1)','fonts','project files','backup old'){ Compress-Archive -Path 'menu.pdf' -DestinationPath "$n.zip" -Force }`);
    go('explorer.exe', DOWN);
    await put(k, /Downloads/, 0.09, 0.09, 0.82, 0.8);
    await k.sleep(1500);
    console.log('view', k.ps(`$s=New-Object -ComObject Shell.Application; $s.Windows() | % { $_.Document.GroupBy='System.Null'; $_.Document.CurrentViewMode=1; $_.Document.IconSize=96; $_.Document.SortColumns='prop:System.Size;' ; $_.LocationURL }`));
    await k.sleep(2500);
  },
  async play(k) {
    await k.job('Tidy my downloads', [
      { think: 500, text: `say Sure. Sorting everything.
disk move ${DOWN}\\*.jpg => ${DOWN}\\Photos
wait 450
disk move ${DOWN}\\*.pdf => ${DOWN}\\PDFs
wait 450
disk move ${DOWN}\\*.docx => ${DOWN}\\Documents
wait 450
disk move ${DOWN}\\*.mp3 => ${DOWN}\\Audio
wait 450
disk move ${DOWN}\\*.zip => ${DOWN}\\Archives
done All sorted into five folders.
` },
    ]);
    await k.sleep(2200);
    k.mark('undo');
    await k.job('Undo that', []);
    await k.sleep(2500);
  },
};

exports.ask = {
  name: 'ask', tail: 2200, choco: ['libreoffice-fresh'],
  async setup(k) {
    await exports.tidy.setup(k);
  },
  async play(k) {
    await k.job('Throw out the old archives', [{ think: 500, text: `disk bin ${DOWN}\\*.zip\ndone Gone. They are in the bin if you miss them.\n` }]);
  },
};

exports.sheet = {
  name: 'sheet', choco: ['libreoffice-fresh'], tail: 1500,
  async setup(k) {
    office(k);
    const rows = [['Month', 'Income', 'Rent', 'Food', 'Fun', 'Saved'], ['January', 2850, 1100, 412, 260, ''], ['February', 2850, 1100, 388, 310, ''], ['March', 3100, 1100, 440, 295, ''], ['April', 2850, 1100, 371, 180, ''], ['May', 3240, 1150, 402, 350, ''], ['June', 3240, 1150, 455, 520, '']];
    const cell = (c, i, j) => (typeof c === 'number' ? `<table:table-cell table:style-name="n" office:value-type="float" office:value="${c}"><text:p>${c}</text:p></table:table-cell>` : `<table:table-cell table:style-name="${i ? 't' : 'h'}" office:value-type="string"><text:p>${c}</text:p></table:table-cell>`);
    const text = 'style:font-name="Segoe UI" fo:font-family="Segoe UI" fo:font-size="12pt"', pad = 'fo:padding="0.06in"';
    const doc = path.join(DOCS, 'Budget.fods');
    fs.writeFileSync(doc, `<?xml version="1.0" encoding="UTF-8"?>
<office:document xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.spreadsheet">
<office:automatic-styles><style:style style:name="c" style:family="table-column"><style:table-column-properties style:column-width="1.25in"/></style:style><style:style style:name="r" style:family="table-row"><style:table-row-properties style:row-height="0.32in" style:use-optimal-row-height="false"/></style:style>
<style:style style:name="h" style:family="table-cell"><style:table-cell-properties fo:background-color="#1f6f54" ${pad} style:vertical-align="middle"/><style:text-properties ${text} fo:color="#ffffff" fo:font-weight="bold"/></style:style><style:style style:name="t" style:family="table-cell"><style:table-cell-properties ${pad} style:vertical-align="middle"/><style:text-properties ${text}/></style:style><style:style style:name="n" style:family="table-cell"><style:table-cell-properties ${pad} style:vertical-align="middle"/><style:text-properties ${text}/></style:style></office:automatic-styles>
<office:body><office:spreadsheet><table:table table:name="2026"><table:table-column table:style-name="c" table:number-columns-repeated="6" table:default-cell-style-name="t"/>${rows.map((r, i) => `<table:table-row table:style-name="r">${r.map((c) => cell(c, i)).join('')}</table:table-row>`).join('')}</table:table></office:spreadsheet></office:body></office:document>`);
    go(OFFICE, '--calc', '--nologo', doc);
    const sheet = await put(k, /Budget.*Calc/i, 0, 0, 1, 0.944);
    await k.sleep(4000);
    k.input.focusWindow(sheet.id);
    await k.sleep(500);
    const at = async (what) => console.log('view focus', what, JSON.stringify(await k.agent.uia.focused({ value: true })));
    await at('cell');
    for (const c of [['ctrl', 'shift', 't'], ['f5']]) { await k.input.combo(c); await k.sleep(400); await at(c.join('+')); await k.input.combo(['esc']); await k.sleep(300); await at('esc'); }
    if (k.find(/Navigator/i)) await k.input.combo(['f5']);
  },
  async play(k) {
    await k.job('Work out what I saved each month and make a chart', [
      { think: 600, text: `say Sure, doing the maths.\nkey ctrl+home\nkey right\nkey right\nkey right\nkey right\nkey right\nfill =B2-C2-D2-E2\\n=B3-C3-D3-E3\\n=B4-C4-D4-E4\\n=B5-C5-D5-E5\\n=B6-C6-D6-E6\\n=B7-C7-D7-E7\nkey home\nfill Total\\t=SUM(B2:B7)\\t=SUM(C2:C7)\\t=SUM(D2:D7)\\t=SUM(E2:E7)\\t=SUM(F2:F7)\nwait 300\nkey ctrl+home\n${'key shift+right\n'.repeat(5)}${'key shift+down\n'.repeat(6)}wait 400\npress Insert Chart\nwait 1800\nlook\n` },
      { think: 700, text: 'press Finish\nwait 4200\nkey escape\ndone You saved the most in March.\n' },
    ]);
  },
};

exports.close = {
  name: 'close', scale: 1, tail: 900,
  async setup(k) {
    go('notepad.exe');
    await put(k, /notepad/i, 0.05, 0.1, 0.42, 0.5);
    go('explorer.exe', DOCS);
    await put(k, /Documents/, 0.3, 0.06, 0.5, 0.6);
    go('mspaint.exe');
    await put(k, /paint/i, 0.46, 0.22, 0.5, 0.66);
    chrome('https://science.nasa.gov/moon/');
    await put(k, /chrome/i, 0.12, 0.3, 0.52, 0.6);
    go('calc.exe');
    await put(k, /calculator/i, 0.66, 0.12, 0.22, 0.55);
    fs.writeFileSync(path.join(DOCS, 'Lecture notes.txt'), 'The Moon');
    spawn('powershell', ['-NoProfile', '-Command', `$s=New-Object -ComObject Shell.Application; $s.NameSpace('${DOCS}').ParseName('Lecture notes.txt').InvokeVerb('Properties'); Start-Sleep 90`], { stdio: 'ignore', windowsHide: true });
    await put(k, /properties/i, 0.36, 0.2, 0.24, 0.55);
    await k.sleep(2500);
    const box = k.find(/properties/i);
    if (box) k.input.focusWindow(box.id);
    await k.sleep(600);
    console.log('open', JSON.stringify(k.raw.listWindows().map((w) => w.title)));
  },
  async play(k) {
    await k.job('Press cancel', [{ think: 300, text: 'press Cancel\ndone Closed.\n' }]);
    await k.sleep(900);
    await k.job('Now close everything', [{ think: 400, text: 'close Calculator\nwait 420\nclose Chrome\nwait 420\nclose Paint\nwait 420\nclose Documents\nwait 420\nclose Notepad\ndone All closed.\n' }]);
  },
};

exports.dark = {
  name: 'dark', wallpaper: 'C:\\Windows\\Web\\Wallpaper\\Windows\\img0.jpg', light: true, tail: 1800,
  async setup(k) {
    go('explorer.exe', 'C:\\Windows\\Web\\Wallpaper');
    await put(k, /Wallpaper/, 0.03, 0.12, 0.4, 0.66);
    go('explorer.exe', 'ms-settings:colors');
    await put(k, /^settings$/i, 0.46, 0.08, 0.5, 0.8);
    await k.sleep(2500);
  },
  async play(k) {
    await k.job('Turn on dark mode', [{ think: 400, text: 'focus Settings\nset Choose your mode: Dark\nwait 900\ndone Dark mode is on.\n' }]);
  },
};

exports.paint = {
  name: 'paint', fps: 30, tail: 1500,
  async setup(k) {
    go('mspaint.exe');
    await put(k, /paint/i, 0, 0, 1, 0.944);
    await k.sleep(2500);
    const { eyes, parts, input } = k, easel = parts.art?.easel || parts.art?.inside?.easel;
    const shot = await eyes.grab(), px = await easel.read({ src: shot.dataUrl, most: 4096 });
    const white = (x, y) => { const i = (y * px.width + x) * 4; return px.data[i] > 249 && px.data[i + 1] > 249 && px.data[i + 2] > 249; };
    const row = Math.round(px.height * 0.55);
    let left = 0, right = 0;
    for (let i = 0, from = 0; i < px.width; i++) if (!white(i, row)) from = i + 1; else if (i - from > right - left) (left = from), (right = i);
    let top = row, bottom = row;
    const mid = (left + right) >> 1;
    while (top > 0 && white(mid, top - 1)) top--;
    while (bottom < px.height - 1 && white(mid, bottom + 1)) bottom++;
    k.box = [left + 10, top + 10, right - 10, bottom - 10];
    console.log('view canvas', k.box.join());
  },
  async play(k) {
    await k.job('Draw me an orange cat in Paint', [{ think: 400, text: `canvas ${k.box.join(' ')} draw an orange cat +free\ndone One cat, as ordered.\n` }]);
  },
};

exports.work = {
  name: 'work', tail: 1500,
  async setup(k) {
    fs.writeFileSync(path.join(DOCS, 'Lecture notes.txt'), 'Lecture 7: How the Moon was formed\r\n\r\n- Giant impact, about 4.5 billion years ago\r\n- A body the size of Mars hit the young Earth\r\n- The debris became the Moon\r\n- Apollo samples: same oxygen as on Earth\r\n\r\nQuestions for Thursday\r\n- Why is there so little iron?\r\n- How long did it take to cool down?\r\n');
    fs.mkdirSync(path.join(DOCS, 'Astronomy'), { recursive: true });
    ['Week 1', 'Week 2', 'Week 3', 'Slides', 'Lab reports'].forEach((d) => fs.mkdirSync(path.join(DOCS, 'Astronomy', d), { recursive: true }));
    go('notepad.exe', path.join(DOCS, 'Lecture notes.txt'));
    await put(k, /Lecture notes/, 0.6, 0, 0.4, 0.5);
    go('explorer.exe', path.join(DOCS, 'Astronomy'));
    await put(k, /Astronomy/, 0.6, 0.5, 0.4, 0.444);
    chrome('https://science.nasa.gov/moon/');
    await put(k, /chrome/i, 0, 0, 0.6, 0.944);
    await k.sleep(12000); // Chrome writes its pages down every ten seconds
    let told = '';
    k.talk.on('caption', (c) => c.text && c.kind !== 'stream' && (told = c.text));
    await k.talk.submit('Save this as my study setup');
    await k.until(() => /saved/i.test(told), 15000);
    console.log('view', told);
    for (const re of [/Lecture notes/, /Astronomy/, /chrome/i]) { const w = k.find(re); if (w) k.input.closeWindow(w.id); }
    await k.sleep(2500);
  },
  async play(k) {
    await k.job('Open my study setup', []);
    await k.until(() => k.find(/Lecture notes/) && k.find(/Astronomy/) && k.find(/chrome/i), 25000);
    await k.sleep(4500);
  },
};

exports.desk = {
  name: 'desk', look: true, choco: ['libreoffice-fresh'],
  async setup(k) {
    office(k);
    k.still('desk-dark.jpg');
    k.ps("Set-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize' SystemUsesLightTheme 1 -Type DWord");
    k.paper('C:\\Windows\\Web\\Wallpaper\\Windows\\img0.jpg');
    await k.sleep(2500);
    k.still('desk-light.jpg');
    k.ps("Get-ChildItem C:\\Windows\\Web -Recurse -File | select -Expand FullName").split(/\r?\n/).forEach((f) => console.log('view', f));
  },
};
