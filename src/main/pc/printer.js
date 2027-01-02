'use strict';
// Puts a finished file on paper: on the default printer, by the program that Windows prints such files with. He says that it is
// printed once the printer's own list has shown it, and otherwise what stands in the way.
const path = require('path');
const { execFile } = require('child_process');

const KINDS = ['.pdf', '.docx', '.doc', '.rtf', '.odt', '.xlsx', '.xls', '.pptx', '.ppt', '.txt', '.png', '.jpg', '.jpeg'];
const TAKES_MS = 45000; // Word has to start first

/** The one of these files that is for paper: where the same thing lies there twice, its PDF. */
const printable = (files = []) => KINDS.map((k) => files.find((f) => path.extname(String(f)).toLowerCase() === k)).find(Boolean) || '';

// A small job may have come and gone between two looks, so the count of pages that the printer has done is looked at as well.
const SCRIPT = (file) => `$ErrorActionPreference='SilentlyContinue'
$p = Get-CimInstance Win32_Printer -Filter 'Default=True' | Select-Object -First 1
if (-not $p) { 'none'; exit }
if ($p.Name -match 'print to pdf|xps|onenote|fax') { "file|$($p.Name)"; exit }
if ($p.WorkOffline -or $p.PrinterStatus -eq 7) { "off|$($p.Name)"; exit }
$before = @(Get-PrintJob -PrinterName $p.Name | % Id)
$seen = { [int](Get-CimInstance Win32_PerfRawData_Spooler_PrintQueue -Filter "Name='$($p.Name.Replace("'","''"))'").TotalJobsPrinted }
$count = & $seen
try { Start-Process -FilePath '${file.replace(/'/g, "''")}' -Verb Print -WindowStyle Minimized -ErrorAction Stop } catch { "how|$($p.Name)"; exit }
for ($i = 0; $i -lt 130; $i++) {
  if (@(Get-PrintJob -PrinterName $p.Name | ? { $before -notcontains $_.Id }).Count -or (& $seen) -gt $count) { "taken|$($p.Name)"; exit }
  Start-Sleep -Milliseconds 300
}
"late|$($p.Name)"`;

const ask = (script) => new Promise((done) => {
  if (process.platform !== 'win32') return done('');
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { windowsHide: true, timeout: TAKES_MS }, (_, out) => done(String(out || '')));
});

/** @returns { ok, name, answer }: whether the printer has taken it, and what to tell the user */
async function print(file, title, { run = ask } = {}) {
  const [how, name = ''] = (await run(SCRIPT(file))).trim().split(/\r?\n/).at(-1).split('|'), on = name ? `“${name}”` : 'your printer';
  const answer = {
    taken: `${title} has gone to ${on}.`,
    none: `I can’t print ${title}: no printer is set up on this PC.`,
    off: `${on[0].toUpperCase()}${on.slice(1)} is offline, so ${title} isn’t printed. Switch it on and ask me again.`,
    file: `Your standard printer is ${on}, which makes a file and no paper, so I haven’t printed ${title}. Choose your real printer as the default and ask me again.`,
    how: `Windows knows no program here that prints ${path.extname(file).slice(1).toUpperCase()} files. Open it and press Ctrl+P.`,
    late: `I sent ${title} to ${on}, but it hasn’t shown up there yet. Have a look before you print it again.`,
  }[how];
  return { ok: how === 'taken', name, answer: answer || `I couldn’t find out whether ${title} was printed. Look at the printer before you try again.` };
}

module.exports = { printable, print };
