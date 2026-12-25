'use strict';
// The file tools on a real Windows: what is selected in File Explorer, the hidden page that draws pictures and pages of
// PDFs, pictures that only Windows can open, the mark of files from the internet, and the Recycle Bin for what is
// taken back. No model is asked for any of it. Off Windows the parts that need Explorer are left out.
const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');

const OUT = path.join(__dirname, '..', 'test-output');
const isWin = process.platform === 'win32';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
const kb = (n) => `${Math.round(n / 1024)} KB`;

/** A TIFF of plain dots, half red and half blue, which no browser opens. */
function tiff(w, h) {
  const dots = Buffer.alloc(w * h * 3), tags = [[256, 3, 1, w], [257, 3, 1, h], [258, 3, 3, 8 + dots.length], [259, 3, 1, 1], [262, 3, 1, 2], [273, 4, 1, 8], [277, 3, 1, 3], [278, 3, 1, h], [279, 4, 1, dots.length]];
  for (let i = 0; i < w * h; i++) dots[i * 3 + (i % w < w / 2 ? 0 : 2)] = 220;
  const head = Buffer.from([0x49, 0x49, 42, 0, 0, 0, 0, 0]), bits = Buffer.from([8, 0, 8, 0, 8, 0]), dir = Buffer.alloc(2 + tags.length * 12 + 4);
  head.writeUInt32LE(8 + dots.length + bits.length, 4);
  dir.writeUInt16LE(tags.length, 0);
  tags.forEach(([tag, type, n, v], i) => (dir.writeUInt16LE(tag, 2 + i * 12), dir.writeUInt16LE(type, 4 + i * 12), dir.writeUInt32LE(n, 6 + i * 12), type === 3 && n === 1 ? dir.writeUInt16LE(v, 10 + i * 12) : dir.writeUInt32LE(v, 10 + i * 12)));
  return Buffer.concat([head, dots, bits, dir]);
}

const powershell = (script, env) => new Promise((resolve) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { env: { ...process.env, ...env }, windowsHide: true, timeout: 20000 }, (e, out, err) => resolve(e ? `${err || e.message}` : String(out))));

module.exports = async ({ app, socket, talk, wake, parts, eyes, settings, windows, input }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 100000);
  let asked = 0;
  socket.ready = async () => {};
  socket.create = async (body, { onDelta }) => (asked++, onDelta('tool', 'done ok\n'), { id: 'r', usage: { input_tokens: 1, output_tokens: 1 }, output: [] });
  const until = async (what, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (what()) return true;
    return false;
  };
  let heard = null;
  talk.on('caption', (c) => (c.kind === 'done' || c.kind === 'error') && c.text && (heard = c));
  const say = async (text, ms = 25000) => {
    heard = null;
    const from = Date.now();
    talk.submit(text);
    await until(() => heard, ms);
    console.log(`      ${text}: ${heard?.text || 'nothing said'}  [${Date.now() - from} ms]`);
    return { ...heard, ms: Date.now() - from };
  };
  const dir = path.join(app.getPath('documents'), `Bob file tools ${process.pid}`), at = (n) => path.join(dir, n), size = (n) => (fs.existsSync(at(n)) ? fs.statSync(at(n)).size : 0);
  const pdf = require('../src/main/toolkit/pdf');
  let shown = null, darkroom, found;
  /** Selects these files in File Explorer, as a hand would. */
  const select = async (...names) => {
    if (!isWin) return void (found.explorer = async () => [{ id: '1', name: '', folder: dir, files: names.map(at) }]);
    if (!shown) {
      spawn('explorer.exe', [dir], { detached: true });
      await until(() => (shown = input.listWindows().find((w) => w.exe === 'explorer' && w.title.includes('Bob file tools'))), 12000);
      await sleep(1200);
    }
    input.focusWindow?.(shown.id);
    // File Explorer shows a new file only a moment later, and marks nothing that it does not show yet.
    const said = await powershell(`$w = (New-Object -ComObject Shell.Application).Windows() | Where-Object { $_.LocationName -like 'Bob file tools*' } | Select-Object -First 1; $want = $env:NAMES.Split('|'); for ($n = 0; $n -lt 12; $n++) { $i = 0; foreach ($f in $want) { $w.Document.SelectItem($w.Document.Folder.ParseName($f), $(if ($i++) { 1 } else { 5 })) }; Start-Sleep -Milliseconds 120; $now = @($w.Document.SelectedItems() | ForEach-Object { [IO.Path]::GetFileName($_.Path) }); if ($now.Count -eq $want.Count -and -not ($want | Where-Object { $now -notcontains $_ })) { break } }; Write-Output ($now -join ', ')`, { NAMES: names.join('|') });
    console.log(`      selected ${String(said).trim()} in File Explorer`);
    await sleep(300);
  };
  /** The bar as it is drawn now. */
  const picture = async (name) => fs.writeFileSync(path.join(OUT, name), (await windows().island.webContents.capturePage()).toPNG());
  /** Lets go of files over the bar, as a hand would that has dragged them there. */
  const drop = async (...names) => {
    const { debugger: hand } = windows().island.webContents, [w, h] = windows().island.getContentSize(), data = { items: [], files: names.map(at), dragOperationsMask: 1 };
    hand.attach('1.3');
    for (const type of ['dragEnter', 'dragOver', 'drop']) await hand.sendCommand('Input.dispatchDragEvent', { type, x: Math.round(w / 2), y: Math.round(h / 2), data });
    hand.detach();
  };
  try {
    ({ darkroom, found } = parts.toolkit.inside);
    settings.set({ look: 'dark', onboarded: true, voice: 'off', approval: 'risky' });
    windows().home?.close();
    fs.mkdirSync(dir, { recursive: true });
    const { PDFDocument, StandardFonts } = pdf.pdfLib();
    const paper = async (n, name) => {
      const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
      for (let i = 1; i <= n; i++) {
        const page = doc.addPage([420, 595]);
        page.drawText(`${name}, page ${i}`, { x: 40, y: 530, size: 20, font });
        [['Item', 'Amount', 'Day'], ['Paper', '12.50', '2026-01-04'], ['Ink', '31.00', '2026-01-09'], ['Stamps', '8.75', '2026-02-11']].forEach((row, r) => row.forEach((s, c) => page.drawText(s, { x: 40 + c * 120, y: 470 - r * 22, size: 11, font })));
      }
      fs.writeFileSync(at(`${name}.pdf`), await doc.save());
    };
    await paper(3, 'Lease');
    await paper(2, 'Invoice');
    fs.writeFileSync(at('Scan.tif'), tiff(600, 400));
    fs.writeFileSync(at('notes.csv'), 'Name,Amount\r\nPaper,12.5\r\n');

    // --- the hidden page
    const from = Date.now(), drawn = await darkroom.picture({ bytes: new Uint8Array(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1600"><defs><linearGradient id="a"><stop stop-color="#ffb020"/><stop offset="1" stop-color="#ff3d9a"/></linearGradient><filter id="n"><feTurbulence baseFrequency="0.4" numOctaves="3"/></filter></defs><rect width="2400" height="1600" fill="url(#a)"/><rect width="2400" height="1600" filter="url(#n)" opacity="0.6"/></svg>')), to: 'jpg', quality: 0.95 });
    check('the hidden page starts and draws a picture', drawn.bytes.length > 50000 && drawn.w === 2400, `${kb(drawn.bytes.length)}, ${Date.now() - from} ms`);
    fs.writeFileSync(at('Photo.jpg'), drawn.bytes);
    await wake({ quiet: true });
    await until(() => talk.active, 5000);

    // --- PDFs
    await select('Lease.pdf', 'Invoice.pdf');
    let got = await say('Combine these PDFs');
    const both = fs.existsSync(at('Invoice combined.pdf')) ? await pdf.open(new Uint8Array(fs.readFileSync(at('Invoice combined.pdf')))) : null;
    check('"combine these PDFs" takes the two that are selected in File Explorer', both?.getPageCount() === 5, `${both?.getPageCount()} pages, ${got.ms} ms`);
    check('it is shown on a card with Open, Show in folder and Undo', got.card?.type === 'files' && ['Open', 'Show in folder', 'Undo'].every((l) => got.acts?.some((a) => a.label === l)), got.acts?.map((a) => a.label).join(', '));
    await sleep(900);
    if (isWin) fs.writeFileSync(path.join(OUT, 'toolkit-combined.png'), await eyes.full().catch(() => Buffer.alloc(0)));
    await picture('toolkit-card.png');
    got = await say('Undo that');
    check('"undo that" puts the new file in the Recycle Bin', !fs.existsSync(at('Invoice combined.pdf')) && fs.existsSync(at('Lease.pdf')), got.text);
    await select('Lease.pdf');
    await say('Convert this PDF to pictures');
    check('each page becomes a picture', [1, 2, 3].every((n) => size(`Lease pictures/Lease ${n}.png`) > 3000), fs.existsSync(at('Lease pictures')) ? fs.readdirSync(at('Lease pictures')).join(', ') : '');
    await say('Get the tables out of this PDF');
    check('its tables become an Excel file', size('Lease tables.xlsx') > 1500 || size('Lease table.xlsx') > 1500, heard?.text);
    await select('Photo.jpg');
    await say('Convert this photo to PDF');
    check('a photo becomes a PDF', size('Photo.pdf') > 50000, kb(size('Photo.pdf')));
    await select('Photo.pdf');
    await say('Compress this PDF');
    check('a PDF with a photo gets smaller', size('Photo smaller.pdf') > 5000 && size('Photo smaller.pdf') < size('Photo.pdf') * 0.8, `${kb(size('Photo.pdf'))} to ${kb(size('Photo smaller.pdf'))}`);

    // --- pictures
    await select('Photo.jpg');
    await say('Get this photo under 200 KB');
    check('a photo fits into what was asked', size('Photo smaller.jpg') > 40000 && size('Photo smaller.jpg') <= 200 * 1024, kb(size('Photo smaller.jpg')));
    if (isWin) {
      await select('Scan.tif');
      await say('Convert this picture to JPG');
      check('a TIFF is opened through Windows', size('Scan.jpg') > 1000, kb(size('Scan.jpg')));

      fs.writeFileSync(at('Letter.docx'), 'no letter');
      const began = Date.now(), [said] = await require('../src/main/toolkit/letters').asPdf([at('Letter.docx')]);
      check('the script for Office runs, and says plainly that there is none here or that this is no letter', said instanceof Error && (said.office || /could not open/.test(said.message)), `${said.message} ${said.detail || ''} ${Date.now() - began} ms`);
    }
    await select('Lease.pdf');
    await say('Add page numbers to this PDF');
    check('the pages get numbers', size('Lease numbered.pdf') > 1000);

    // --- spreadsheets, zips
    await select('notes.csv');
    await say('Convert this CSV to Excel');
    check('a CSV becomes an Excel file', size('notes.xlsx') > 1000);
    await select('notes.csv', 'Lease.pdf');
    await say('Zip these files');
    check('files are zipped', size('Files.zip') > 500);
    if (isWin) fs.writeFileSync(`${at('Files.zip')}:Zone.Identifier`, '[ZoneTransfer]\r\nZoneId=3\r\n');
    await select('Files.zip');
    await say('Unzip this');
    check('and unpacked again', fs.existsSync(at('Files/notes.csv')) && fs.readFileSync(at('Files/notes.csv'), 'utf8') === fs.readFileSync(at('notes.csv'), 'utf8'));
    if (isWin) check('what comes out keeps the mark of the internet', /ZoneId=3/.test(fs.existsSync(at('Files/notes.csv')) ? fs.readFileSync(`${at('Files/notes.csv')}:Zone.Identifier`, 'utf8') : ''));
    heard = null;
    await drop('Lease.pdf', 'Invoice.pdf');
    await until(() => heard, 5000);
    await sleep(900);
    await picture('toolkit-dropped.png');
    const button = heard?.acts?.find((a) => a.label === 'Make one PDF');
    check('files that are dropped on the bar are "these", with buttons for what can be done', !!button, heard?.text);
    await select('Photo.jpg');
    await say(button?.data || 'Combine these PDFs into one PDF');
    check('and a button does it with them, whatever is selected', size('Invoice combined.pdf') > 1000 || size('Lease combined.pdf') > 1000);
    got = await say(`Find duplicate files in the ${path.basename(dir)} folder`);
    check('duplicates are found', /there more than once/.test(got.text || ''), got.text);
    got = await say('How big is my documents folder?');
    check('and what takes up the room', got.card?.rows?.length > 0, got.ms + ' ms');
    await select('Lease.pdf');
    await say('Convert page 2 of this PDF to a picture');
    check('one page becomes one picture', size('Lease 2.png') > 3000);
    got = await say('How many pages does this PDF have?');
    check('he knows how many pages it has', / has 3 pages /.test(got.text || ''), got.text);
    fs.mkdirSync(at('Mess'));
    for (const n of ['a.pdf', 'b.docx', 'c.jpg', 'd.jpg', 'odd.xyz']) fs.writeFileSync(at(`Mess/${n}`), n);
    const yes = setInterval(() => parts.toolkit.inside.skill.agent.answer?.(true), 400);
    got = await say(`Tidy the Mess folder by kind`);
    clearInterval(yes);
    await sleep(900);
    await picture('toolkit-tidy.png');
    check('a messy folder is sorted into folders after a yes', fs.existsSync(at('Mess/Pictures/c.jpg')) && fs.existsSync(at('Mess/Documents/b.docx')) && fs.existsSync(at('Mess/odd.xyz')), got.text);
    got = await say('Undo that');
    check('and one undo puts all of it back', fs.existsSync(at('Mess/c.jpg')) && !fs.existsSync(at('Mess/Pictures')), got.text);
    check('no model was asked', asked === 0, asked);
  } catch (e) {
    check('no error', false, e.stack);
  } finally {
    clearTimeout(watchdog);
    if (shown) input.closeWindow(shown.id);
    await sleep(500);
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    } catch (e) {
      console.log(`INFO  File Explorer still holds the folder: ${e.message}`);
    }
    const failed = results.filter((r) => !r).length;
    console.log(`${results.length - failed} of ${results.length} passed`);
    app.exit(failed ? 1 : 0);
  }
};
