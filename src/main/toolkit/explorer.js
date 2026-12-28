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

// How the window of files in front is sorted and shown: Explorer takes that from any program, and says afterwards what it has done.
const COLUMNS = { name: 'System.ItemNameDisplay', date: 'System.DateModified', size: 'System.Size', type: 'System.ItemTypeText' };
const LIKE = { list: 3, details: 4, tiles: 6 };
/** @param change { id: the window, sort: 'date', down: the newest first, view: a size in pixels, 'up', 'down', 'list', 'details' or 'tiles' } */
function script({ id, sort, down, view }) {
  const does = [];
  if (COLUMNS[sort]) does.push(`$d.SortColumns = 'prop:${down ? '-' : '+'}${COLUMNS[sort]};'; $ok = ([string]$d.SortColumns) -like '*${COLUMNS[sort]}*'`);
  if (LIKE[view]) does.push(`$d.CurrentViewMode = ${LIKE[view]}; $ok = $d.CurrentViewMode -eq ${LIKE[view]}`);
  else if (view === 'up' || view === 'down') does.push(`$is = $(if ($d.CurrentViewMode -le 2) { [int]$d.IconSize } else { 48 }); $to = @(16, 48, 96, 256) | Where-Object { $_ ${view === 'up' ? '-gt' : '-lt'} $is } | Select-Object ${view === 'up' ? '-First' : '-Last'} 1; if (-not $to) { $to = $is }; $d.CurrentViewMode = 1; $d.IconSize = $to; $ok = $d.IconSize -eq $to`);
  else if (Number.isInteger(view)) does.push(`$d.CurrentViewMode = 1; $d.IconSize = ${view}; $ok = $d.IconSize -eq ${view}`);
  return `$ok = $false; foreach ($w in (New-Object -ComObject Shell.Application).Windows()) { try { if ([string]$w.HWND -eq '${Number(id) || 0}') { $d = $w.Document; ${does.join('; ')}; break } } catch {} }; $ok`;
}
/** @returns whether Explorer has done it */
function arrange(change, { run = execFile, ms = 5000 } = {}) {
  if (process.platform !== 'win32' && run === execFile) return Promise.resolve(false);
  return new Promise((resolve) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script(change)], { windowsHide: true, timeout: ms, encoding: 'utf8' }, (e, out) => resolve(!e && /\btrue\s*$/i.test(String(out)))));
}

module.exports = { explorer, read, arrange, script };
