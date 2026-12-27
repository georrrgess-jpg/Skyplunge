'use strict';
// Local compilation and pure policy tests only. Production signing is a
// separate release step. The build never runs the helper or installer.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const publisher = require('../src/main/assist-access/publisher');

const [mode = 'check', ...files] = process.argv.slice(2);
if (process.platform !== 'win32' || process.arch !== 'x64' || !['check', 'companion', 'setup'].includes(mode)) throw Error('Use x64 Windows. See README.md.');
const framework = path.join(process.env.WINDIR, 'Microsoft.NET', 'Framework64', 'v4.0.30319');
const out = path.join(__dirname, 'out', mode);
const compile = (...args) => execFileSync(path.join(framework, 'csc.exe'),
  ['/nologo', '/platform:x64', '/optimize+', '/checked+', '/warnaserror+', '/debug-', ...args],
  { cwd: __dirname, stdio: 'inherit', windowsHide: true });
const digest = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();

function verified(file, windows = false) {
  if (!file || !path.isAbsolute(file) || /[,\r\n]/.test(file)) throw Error('Use the absolute path to the reviewed image.');
  const before = digest(file);
  // Fixed verifier, data in the environment, no generated commands or script
  // policy changes. Catalog signatures are allowed only for Windows binaries.
  const ps = path.join(process.env.WINDIR, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const report = JSON.parse(execFileSync(ps, ['-NoProfile', '-NonInteractive', '-Command', [
    "$ErrorActionPreference='Stop'",
    '$s=Get-AuthenticodeSignature -LiteralPath $env:BOB_REVIEWED_FILE',
    "if ($s.Status -ne 'Valid') { throw 'Untrusted signature' }",
    "$hash=[BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($s.SignerCertificate.RawData)).Replace('-','')",
    '@{pin=$hash; subject=$s.SignerCertificate.Subject; embedded=($s.SignatureType -eq "Authenticode")} | ConvertTo-Json -Compress',
  ].join('\n')], { encoding: 'utf8', windowsHide: true, env: { ...process.env, BOB_REVIEWED_FILE: file } }));
  const trusted = windows ? /(?:^|,\s*)O=Microsoft Corporation(?:,|$)/.test(report.subject) : report.embedded && report.pin === publisher;
  if (!trusted || digest(file) !== before) throw Error('Unexpected signer or changed input.');
  return before;
}

async function inputs() {
  let bob = '', archive = '', note = '', word = '';
  if (mode !== 'check' && !/^[0-9A-F]{64}$/.test(publisher)) throw Error('Missing release certificate pin.');
  if (mode === 'companion') {
    if (files.length !== 3) throw Error('Supply signed Bob, reviewed Notepad and reviewed WordPad paths. Use - for an omitted profile.');
    bob = verified(files[0]);
    await require('./host').verify(files[0]);
    if (bob !== digest(files[0])) throw Error('The signed host changed during review.');
    archive = digest(path.join(path.dirname(files[0]), 'resources', 'app.asar'));
    if (files[1] !== '-') note = verified(files[1], true);
    if (files[2] !== '-') word = verified(files[2], true);
    if (!note && !word) throw Error('No reviewed Windows image.');
  } else if (mode === 'setup') {
    if (files.length !== 1) throw Error('Supply the signed companion.');
    verified(files[0]);
  } else if (files.length) throw Error('Unexpected check argument.');
  return { bob, archive, note, word };
}

async function build() {
  const { bob, archive, note, word } = await inputs();
  fs.mkdirSync(out, { recursive: true });
  const identity = path.join(out, 'Identity.cs');
  fs.writeFileSync(identity, [
    '// Generated release pins. Empty for structural checks.',
    'namespace BobAccess { internal static class Identity {',
    '  internal static readonly string Publisher = "' + (mode === 'check' ? '' : publisher) + '", Host = "' + bob + '", Archive = "' + archive + '";',
    '  internal static readonly string Notepad = "' + note + '", Wordpad = "' + word + '";',
    '} }',
  ].join('\n'));
  const shared = [identity, 'Trust.cs', 'Policy.cs'];
  if (mode !== 'setup') {
    const helper = path.join(out, 'BobAccessibility.unsigned.exe');
    compile('/target:winexe', '/out:' + helper, '/win32manifest:Helper.manifest',
      ...['WindowsBase', 'UIAutomationClient', 'UIAutomationTypes'].map((name) => '/reference:' + path.join(framework, 'WPF', name + '.dll')),
      ...shared, 'Peer.cs', 'Window.cs', 'Program.cs');
    console.log('Compiled', helper);
  }
  if (mode !== 'companion') {
    const setup = path.join(out, 'BobAccessibilitySetup.unsigned.exe');
    compile('/target:winexe', '/out:' + setup, '/win32manifest:Setup.manifest', '/reference:System.Windows.Forms.dll',
      ...(mode === 'setup' ? ['/resource:' + files[0] + ',BobAccessibility.exe'] : []), ...shared, 'Setup.cs');
    console.log('Compiled', setup);
  }
  if (mode === 'check') {
    const tests = path.join(out, 'Policy.Tests.exe');
    compile('/target:exe', '/out:' + tests, 'Policy.cs', 'Policy.Tests.cs');
    execFileSync(tests, [], { stdio: 'inherit', windowsHide: true });
  }
}

build().catch((error) => { console.error(error.message); process.exitCode = 1; });
