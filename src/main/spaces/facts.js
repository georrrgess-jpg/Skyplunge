'use strict';
// What a window's title does not say: which folder Explorer shows, which file Word has
// open, and which program it is. File Explorer and Office tell it to any program that asks
// them through COM, and a small PowerShell script is the plainest way to ask: nothing to
// install, nothing that could take Bob down with it. It starts nothing and changes nothing.
const { execFile } = require('child_process');

const script = (pids) => `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$folders = @(); $office = @(); $programs = @()
try {
  foreach ($w in (New-Object -ComObject Shell.Application).Windows()) {
    if ($w.FullName -like '*\\explorer.exe') { $folders += ,@([string]$w.HWND, [string]$w.Document.Folder.Self.Path) }
  }
} catch {}
foreach ($name in 'Word.Application', 'Excel.Application', 'PowerPoint.Application') {
  try {
    $app = [Runtime.InteropServices.Marshal]::GetActiveObject($name)
    $all = if ($app.Documents) { $app.Documents } elseif ($app.Workbooks) { $app.Workbooks } else { $app.Presentations }
    foreach ($d in $all) { if ($d.Path) { foreach ($v in $d.Windows) { $office += ,@([string]$v.HWND, [string]$d.FullName) } } }
  } catch {}
}
foreach ($id in ${pids.length ? pids.join(', ') : '@()'}) {
  $p = Get-Process -Id $id
  $line = (Get-CimInstance Win32_Process -Filter ('ProcessId = ' + $id) -Property CommandLine).CommandLine
  if ($p) { $programs += ,@([string]$id, [string]$p.Path, [string]$p.Description, [string]$line) }
}
ConvertTo-Json -Compress -Depth 4 @{ folders = @($folders); office = @($office); programs = @($programs) }
`;

const EMPTY = () => ({ folders: new Map(), office: new Map(), programs: new Map() });

/** The answer of the script. A list of one can come as the thing itself. */
function read(out) {
  const facts = EMPTY();
  let said;
  try {
    said = JSON.parse(String(out).trim());
  } catch {
    return facts;
  }
  const rows = (v) => (!Array.isArray(v) ? [] : v.length && !Array.isArray(v[0]) ? [v] : v);
  for (const [id, dir] of rows(said.folders)) if (dir) facts.folders.set(id, [...(facts.folders.get(id) || []), dir]); // several tabs in one window
  for (const [id, file] of rows(said.office)) if (file) facts.office.set(id, file);
  for (const [pid, exe, about, line] of rows(said.programs)) facts.programs.set(pid, { path: exe || '', about: (about || '').trim(), line: line || '' });
  return facts;
}

/** @param pids of the programs that have a window. @returns { folders, office, programs }, as much as is known in time */
function facts(pids = [], { ms = 6000, run = execFile } = {}) {
  if (process.platform !== 'win32' && run === execFile) return Promise.resolve(EMPTY());
  const ids = [...new Set(pids.map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 60);
  return new Promise((resolve) => {
    run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script(ids)], { windowsHide: true, timeout: ms, maxBuffer: 4 << 20, encoding: 'utf8' }, (e, out) => {
      if (e) console.error('Open folders and files:', e.message.split('\n')[0].slice(0, 200));
      resolve(read(out));
    });
  });
}

module.exports = { facts, read, script };
