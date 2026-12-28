'use strict';
// Letters, sheets and slides as PDFs, through the Office of this PC. Nothing opens on the screen: a small script in
// PowerShell starts an Office of its own, which reads the file without changing it, runs none of its macros and goes
// again. Whatever hangs there hangs in another program. The PDFs come into a folder of their own first.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { pathToFileURL } = require('url');

const LETTER = /\.(?:docx?|docm|rtf|odt|pptx?|ppsx?|xlsx?|xlsm)$/i;
const EACH_MS = 45000;

// There is no double quote in it anywhere, as all of it is one argument. A password that is wrong makes an error instead of a question.
const SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
$apps = @{}
$had = 0
function Ask-It($on, $what, $with) { return $on.GetType().InvokeMember($what, [Reflection.BindingFlags]::InvokeMethod, $null, $on, [object[]]$with) }
function App($name) {
  if (-not $apps[$name]) {
    $a = New-Object -ComObject ($name + '.Application')
    $apps[$name] = $a
    if ($name -eq 'PowerPoint') { $script:had = $a.Presentations.Count } else { $a.Visible = $false }
    if ($name -eq 'Word') { $a.DisplayAlerts = 0 } elseif ($name -eq 'Excel') { $a.DisplayAlerts = $false }
    $a.AutomationSecurity = 3
  }
  return $apps[$name]
}
try {
  $jobs = ConvertFrom-Json $env:BOB_JOBS
  foreach ($j in $jobs) {
    $n = [string]$j.n
    try {
      if ($j.from -match '\\.xls[xm]?$') {
        $d = Ask-It (App 'Excel').Workbooks 'Open' @($j.from, 0, $true, 5, 'no password')
        try { $null = Ask-It $d 'ExportAsFixedFormat' @(0, $j.to) } finally { $null = Ask-It $d 'Close' @($false) }
      } elseif ($j.from -match '\\.pp[ts]x?$') {
        $d = Ask-It (App 'PowerPoint').Presentations 'Open' @($j.from, -1, 0, 0)
        try { $null = Ask-It $d 'SaveAs' @($j.to, 32) } finally { $null = Ask-It $d 'Close' @() }
      } else {
        $d = Ask-It (App 'Word').Documents 'Open' @($j.from, $false, $true, $false, 'no password')
        try { $null = Ask-It $d 'ExportAsFixedFormat' @($j.to, 17) } finally { $null = Ask-It $d 'Close' @(0) }
      }
      [Console]::Out.WriteLine('OK ' + $n)
    } catch {
      $x = $_.Exception
      while ($x.InnerException) { $x = $x.InnerException }
      [Console]::Out.WriteLine('ERR {0} {1:X8} {2}', $n, $x.HResult, ($x.Message -replace '\\s+', ' '))
    }
  }
} finally {
  foreach ($name in @($apps.Keys)) {
    $a = $apps[$name]
    try {
      # Somebody may have opened a file of theirs in it meanwhile, or had it open before.
      if ($name -eq 'Word' -and $a.Documents.Count -eq 0) { $null = Ask-It $a 'Quit' @(0) }
      elseif ($name -eq 'Excel' -and $a.Workbooks.Count -eq 0) { $null = Ask-It $a 'Quit' @() }
      elseif ($name -eq 'PowerPoint' -and $script:had -eq 0 -and $a.Presentations.Count -eq 0) { $null = Ask-It $a 'Quit' @() }
      elseif ($name -ne 'PowerPoint') { $a.Visible = $true }
    } catch {}
    $null = [Runtime.InteropServices.Marshal]::ReleaseComObject($a)
  }
}
`;
const NO_OFFICE = /80040154|800401F3|80080005|class not registered|class factory/i;
const no = (message, more) => Object.assign(new Error(message), { said: true }, more);
const none = () => no('that takes Microsoft Office or LibreOffice, and I see neither on this PC', { office: true });

/** Where LibreOffice is, for those who have no Microsoft Office. */
async function libre() {
  const own = process.platform === 'win32' ? [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean).map((d) => path.join(d, 'LibreOffice', 'program', 'soffice.exe')) : ['/usr/bin/soffice', '/usr/bin/libreoffice'];
  for (const file of own) if (await fs.promises.access(file).then(() => true, () => false)) return file;
  return '';
}
/** The same through LibreOffice. A profile of its own, since it does nothing while a window of theirs is open with the usual one. */
async function byLibre(app, from, run = execFile) {
  const dir = await fs.promises.mkdtemp(path.join(await fs.promises.realpath(os.tmpdir()).catch(() => os.tmpdir()), 'bob-letters-'));
  try {
    await new Promise((resolve) => run(app, [`-env:UserInstallation=${pathToFileURL(path.join(dir, 'own')).href}`, '--headless', '--norestore', '--convert-to', 'pdf', '--outdir', dir, from], { windowsHide: true, timeout: 30000 + EACH_MS, maxBuffer: 1 << 22 }, resolve));
    const bytes = await fs.promises.readFile(path.join(dir, `${path.parse(from).name}.pdf`)).catch(() => null);
    return bytes?.length ? new Uint8Array(bytes) : no('LibreOffice could not open it');
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 3 }).catch(() => {}); // the folder that was made for this
  }
}

/** Each file as a PDF: through Microsoft Office, and through LibreOffice where there is none. See byOffice. */
async function asPdf(files, { run = execFile, app = libre } = {}) {
  const got = await byOffice(files, { run }), rest = got.flatMap((g, i) => (g.office ? [i] : [])), other = rest.length ? await app() : '';
  if (other) for (const i of rest) got[i] = await byLibre(other, files[i], run);
  return got;
}

/**
 * @param run stands in for execFile in tests
 * @returns for each file its PDF as bytes, or an Error with what to say; `office` is on it when there is no Office here
 */
async function byOffice(files, { run = execFile } = {}) {
  if (process.platform !== 'win32' && run === execFile) return files.map(none);
  const dir = await fs.promises.mkdtemp(path.join(await fs.promises.realpath(os.tmpdir()).catch(() => os.tmpdir()), 'bob-letters-'));
  const jobs = files.map((from, n) => ({ n, from, to: path.join(dir, `${n}.pdf`) }));
  try {
    const out = await new Promise((resolve) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', SCRIPT], { windowsHide: true, timeout: 30000 + files.length * EACH_MS, encoding: 'utf8', maxBuffer: 1 << 22, env: { ...process.env, BOB_JOBS: JSON.stringify(jobs) } }, (e, said) => resolve(String(said || ''))));
    return await Promise.all(jobs.map(async ({ n, to }) => {
      const bad = new RegExp(`^ERR ${n} (.*)$`, 'm').exec(out)?.[1] || '', bytes = bad ? null : await fs.promises.readFile(to).catch(() => null);
      if (bytes?.length) return new Uint8Array(bytes);
      if (NO_OFFICE.test(bad)) return none();
      return no(/password/i.test(bad) ? 'it is protected with a password' : bad ? 'Office could not open it' : 'Office did not answer in time', { detail: bad.slice(0, 200) });
    }));
  } finally {
    for (const { to } of jobs) await fs.promises.unlink(to).catch(() => {});
    await fs.promises.rmdir(dir).catch(() => {}); // only when nothing else is in it
  }
}

/** Whether somebody has it open in Word, Excel or PowerPoint, which keep a small file beside it for as long. */
async function inUse(file) {
  const dir = path.dirname(file), name = path.basename(file);
  for (const n of [`~$${name}`, `~$${name.slice(2)}`]) if (await fs.promises.access(path.join(dir, n)).then(() => true, () => false)) return true;
  return false;
}

module.exports = { asPdf, inUse, LETTER };
