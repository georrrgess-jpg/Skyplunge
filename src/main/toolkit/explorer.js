'use strict';
// What is selected in File Explorer and on the desktop, and which folder is open there. Explorer tells it to any
// program that asks; it takes about half a second, on the side, and changes nothing.
const { execFile } = require('child_process');

const SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$out = @()
function Row($id, $name, $doc) {
  $items = @(); try { foreach ($i in $doc.SelectedItems()) { if ($items.Count -lt 2000) { $items += [string]$i.Path } } } catch {}
  return @{ id = [string]$id; name = [string]$name; folder = [string]$doc.Folder.Self.Path; files = @($items) }
}
$all = (New-Object -ComObject Shell.Application).Windows()
foreach ($w in $all) { try { if ($w.FullName -like '*\\explorer.exe') { $out += ,(Row $w.HWND $w.LocationName $w.Document) } } catch {} }
try { $h = 0; $d = $all.FindWindowSW(0, 0, 8, [ref]$h, 1); if ($d) { $out += ,(Row 'desktop' 'Desktop' $d.Document) } } catch {}
ConvertTo-Json -Compress -Depth 4 @($out)
`;

/** @returns [{ id, name, folder, files }], also when the answer is a list of one, which PowerShell writes as the thing itself */
function read(out) {
  let said;
  try {
    said = JSON.parse(String(out).trim() || '[]');
  } catch {
    return [];
  }
  if (said && !Array.isArray(said) && Array.isArray(said.value)) said = said.value;
  return (Array.isArray(said) ? said : [said]).filter((r) => r && r.id).map((r) => ({ id: String(r.id), name: r.name || '', folder: r.folder || '', files: (Array.isArray(r.files) ? r.files : r.files ? [r.files] : []).filter((f) => typeof f === 'string' && f) }));
}

function explorer({ run = execFile, ms = 6000 } = {}) {
  if (process.platform !== 'win32' && run === execFile) return Promise.resolve([]);
  return new Promise((resolve) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', SCRIPT], { windowsHide: true, timeout: ms, maxBuffer: 8 << 20, encoding: 'utf8' }, (e, out) => resolve(e && !out ? [] : read(out))));
}

module.exports = { explorer, read };
