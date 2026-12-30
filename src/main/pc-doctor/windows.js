'use strict';
// Started only for a requested scan or a running, approved trial. These scripts have
// no arguments from the user, no elevation, and no call that opens a dump file.
const path = require('node:path');
const { execFile } = require('node:child_process');
const system = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
const ps = path.join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const scripts = {
  scan: String.raw`
$since = (Get-Date).AddDays(-30)
$missing = [Collections.Generic.List[string]]::new()
$events = [Collections.Generic.List[object]]::new()
$reports = [Collections.Generic.List[object]]::new()
$dumps = [Collections.Generic.List[object]]::new()
# Programs from the Store, .NET programs and blocked ones have reports of their own kinds. diagnose.js knows how to read each.
$kinds = @('APPCRASH','BEX','BEX64','CLR20r3','MoAppCrash','MoBEX','AppHangB1','AppHangXProcB1','MoAppHang','MoAppHangXProc')
function millis($date) { ([DateTimeOffset]$date).ToUnixTimeMilliseconds() }
function mark($name) { if (!$missing.Contains($name)) { $missing.Add($name) } }
function readEvents($log, $ids, $label, $limit) {
  try {
    $list = Get-WinEvent -FilterHashtable @{LogName=$log;Id=$ids;StartTime=$since} -MaxEvents $limit -ErrorAction Stop
    if (@($list).Count -ge $limit) { mark ($label + ' (only the latest ' + $limit + ' records)') }
    foreach ($e in $list) {
      try {
        $d = @{}
        $doc = [xml]$e.ToXml()
        foreach ($field in $doc.Event.EventData.Data) { if ($field.Name) { $d[$field.Name] = $field.InnerText } }
        $r = @{ at=millis $e.TimeCreated; id=$e.Id; source=$e.ProviderName }
        switch ($e.Id) {
          41 { $r.code = $d.BugcheckCode }
          6008 {
            # The second SYSTEMTIME in event 6008 is UTC. Never guess from localized times.
            $hex = [string]$doc.Event.EventData.Binary
            if ($hex -match '^[a-fA-F0-9]{64}') {
              $p = @(16,18,22,24,26,28 | ForEach-Object { [Convert]::ToInt32($hex.Substring(2*$_+2,2)+$hex.Substring(2*$_,2),16) })
              try { $r.shutdown = millis ([datetime]::new($p[0],$p[1],$p[2],$p[3],$p[4],$p[5],[DateTimeKind]::Utc)) } catch {}
            }
          }
          1000 {
            $r.app = $d.AppName; $r.module = $d.ModuleName; $r.version = $d.ModuleVersion; $r.code = $d.ExceptionCode
            if (!$r.app -and $e.ProviderName -eq 'Application Error') {
              $r.app = $e.Properties[0].Value; $r.module = $e.Properties[3].Value
              $r.version = $e.Properties[4].Value; $r.code = $e.Properties[6].Value
            }
          }
          1002 { $r.app = $d.AppName; if (!$r.app) { $r.app=$e.Properties[0].Value } }
          1001 {
            if ($log -eq 'System' -and [string]$e.Properties[0].Value -match '^0x[0-9a-f]{1,8}\b') { $r.code=$Matches[0] }
            if ($log -eq 'Application' -and $kinds -contains $d.EventName) {
              $r.type = $d.EventName; $r.p = @(1..9 | ForEach-Object { [string]$d["P$_"] })
            }
          }
          86 {
            # The heat is recorded at the next start. The time of the shutdown is in UTC, as a number or in ISO form.
            $t = [string]$d.ShutdownTime
            try {
              if ($t -match '^\d{17,19}$') { $r.shutdown = millis ([datetime]::FromFileTimeUtc([long]$t)) }
              elseif ($t -match '^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)') { $r.shutdown = millis ([datetime]::new($Matches[1],$Matches[2],$Matches[3],$Matches[4],$Matches[5],$Matches[6],[DateTimeKind]::Utc)) }
            } catch {}
          }
          19 { if ($d.updateTitle -match '\bKB\d{5,10}\b') { $r.item = $Matches[0] } }
          400 { $r.item = [IO.Path]::GetFileName([string]$d.DriverName) }
        }
        $events.Add($r)
      } catch { mark ($label + ' (some entries unavailable)') }
    }
  } catch { if ($_.FullyQualifiedErrorId -notlike 'NoMatchingEventsFound*') { mark $label } }
}
readEvents 'System' @(41,86,6008,1001) 'Restart history' 160
readEvents 'Application' @(1000,1001,1002) 'Application failures' 400
readEvents 'System' @(1,7,18,19,20,46,129,153,2004,4101) 'System warnings and updates' 360
readEvents 'Microsoft-Windows-Kernel-PnP/Configuration' @(400) 'Device history' 120
try {
  Get-CimInstance -ClassName Win32_ReliabilityRecords -Filter 'EventIdentifier = 1000 OR EventIdentifier = 1002 OR EventIdentifier = 19' -OperationTimeoutSec 4 -ErrorAction Stop |
    Where-Object { $_.TimeGenerated -ge $since } | Sort-Object TimeGenerated -Descending | Select-Object -First 160 | ForEach-Object {
      $events.Add(@{source=$_.SourceName;id=$_.EventIdentifier;at=millis $_.TimeGenerated;app=[IO.Path]::GetFileName([string]$_.ProductName);reliability=$true})
    }
} catch { mark 'Reliability history' }
function plain($item) { return !($item.Attributes -band [IO.FileAttributes]::ReparsePoint) }
foreach ($root in @($env:ProgramData,$env:LOCALAPPDATA)) {
  foreach ($group in @('ReportArchive','ReportQueue')) {
    try {
      $base = $root
      foreach ($piece in @('Microsoft','Windows','WER',$group)) {
        $base = Join-Path $base $piece
        if (!(Test-Path -LiteralPath $base -ErrorAction Stop)) { $base=$null; break }
        if (!(plain (Get-Item -LiteralPath $base -Force -ErrorAction Stop))) { $base=$null; break }
      }
      if (!$base) { continue }
      Get-ChildItem -LiteralPath $base -Directory -Filter 'App*_*' -ErrorAction Stop |
        Where-Object { $_.Name -match '^App(?:Crash|Hang)_' -and $_.LastWriteTime -ge $since -and (plain $_) } | Sort-Object LastWriteTime -Descending | Select-Object -First 20 | ForEach-Object {
          $file = Get-Item -LiteralPath (Join-Path $_.FullName 'Report.wer') -ErrorAction Stop
          if ((plain $file) -and $file.Length -le 262144) {
            $d = @{}
            foreach ($line in [IO.File]::ReadLines($file.FullName)) {
              if ($line -match '^(EventType|EventTime|Sig\[[0-8]\]\.Value)=(.{1,160})$') { $d[$Matches[1]]=$Matches[2] }
            }
            if ($kinds -contains $d.EventType -and $d.EventTime) {
              $reports.Add(@{at=millis ([datetime]::FromFileTimeUtc([long]$d.EventTime));type=$d.EventType;p=@(0..8 | ForEach-Object { [string]$d["Sig[$_].Value"] })})
            }
          }
        }
    } catch { mark 'Windows Error Reporting' }
  }
}
foreach ($where in @(@($env:SystemRoot,'MEMORY.DMP'),@((Join-Path $env:SystemRoot 'Minidump'),'*.dmp'),@((Join-Path $env:LOCALAPPDATA 'CrashDumps'),'*.dmp'))) {
  try {
    if ((Test-Path -LiteralPath $where[0] -ErrorAction Stop) -and (plain (Get-Item -LiteralPath $where[0] -Force -ErrorAction Stop))) {
      Get-ChildItem -LiteralPath $where[0] -File -Filter $where[1] -ErrorAction Stop | Where-Object { (plain $_) -and $_.LastWriteTime -ge $since } |
        Sort-Object LastWriteTime -Descending | Select-Object -First 40 | ForEach-Object { $dumps.Add(@{at=millis $_.LastWriteTime;name=$_.Name}) }
    }
  } catch { mark 'Dump file names' }
}
@{events=$events;reports=$reports;dumps=$dumps;missing=$missing} | ConvertTo-Json -Depth 4 -Compress
`,
  point: String.raw`
$me=[Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if (!$me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { 'administrator'; exit }
$label='Bob PC Doctor ' + [Guid]::NewGuid().ToString('N')
try {
  Checkpoint-Computer -Description $label -RestorePointType MODIFY_SETTINGS -WarningAction SilentlyContinue -ErrorAction Stop
  if (Get-ComputerRestorePoint -ErrorAction Stop | Where-Object { $_.Description -eq $label }) { 'created' } else { 'unavailable' }
} catch { 'unavailable' }
`,
};
function run(file, args, signal, timeout = 18000) {
  if (process.platform !== 'win32' || process.env.BOB_TEST_HOME || process.env.BOB_TEST) throw Error('The Windows reader is unavailable in this session.');
  return new Promise((resolve, reject) => execFile(file, args, {
    windowsHide: true, timeout, ...(signal && { signal }), maxBuffer: 2 << 20, encoding: 'utf8',
  }, (err, data) => err ? reject(Error('Windows couldn’t finish that request.')) : resolve(data.trim())));
}
const invoke = (key, signal) => run(ps, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
  "$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false);" + scripts[key]], signal, key === 'point' ? 90000 : 25000);
async function scan(signal) {
  const data = await invoke('scan', signal);
  try {
    const value = JSON.parse(data);
    if (Array.isArray(value.events) && Array.isArray(value.missing)) return value;
  } catch {}
  throw Error('Windows returned an incomplete log. Try again.');
}
// Only these two built-in plans may be switched, never a GUID from the renderer or the model.
const balanced = '381b4222-f694-41f0-9685-ff5bb260df2e', high = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';
const power = (...args) => run(path.join(system, 'powercfg.exe'), args, null, 5000);
async function active() { return (await power('/getactivescheme')).toLowerCase().match(/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/)?.[0]; }
async function switchPlan(from, to, guard = () => {}) {
  if (!((from === high && to === balanced) || (from === balanced && to === high)) || await active() !== from) return false;
  guard();
  await power('/setactive', to);
  return await active() === to;
}
async function eligible() { return await active() === high && (await power('/list')).toLowerCase().includes(balanced); }
async function point(signal) {
  const answer = await invoke('point', signal);
  return ['created', 'administrator'].includes(answer) ? answer : 'unavailable';
}
async function restarted() {
  if (require('node:os').uptime() > 3600) return false;
  const query = "*[System[Provider[@Name='Microsoft-Windows-Kernel-Power'] and EventID=41 and TimeCreated[timediff(@SystemTime) <= 3600000]]]";
  const result = await run(path.join(system, 'wevtutil.exe'), ['qe', 'System', '/rd:true', '/c:1', '/f:xml', '/q:' + query], null, 6000);
  return /<EventID(?:\s[^>]*)?>41<\/EventID>/.test(result);
}
module.exports = { scan, point, switchPlan, eligible, active, balanced, high, restarted, scripts };
