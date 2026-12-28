'use strict';
// Builds what Windows needs for "Ask Bob": the helper that takes the names of the files, and the package for the short menu
// of Windows 11 and the share window. Runs on Windows as part of "npm run dist", with the compilers that Windows and the
// Windows SDK bring; nobody who installs Bob needs any of it.
//   node windows-menu/build.js            all of it, into dist/windows-menu
//   node windows-menu/build.js --lists    only the two lists that are made from src/main/right-click, on any system
// The package is signed when BOB_SIGN_THUMBPRINT names a certificate of the builder's own store. Without one it is still
// compiled and checked, but not put into the installer: Windows would not take it, and nobody shall have to change what their PC trusts.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { nsis, CLASS } = require('../src/main/right-click/verbs');
const { ENDINGS, DEEDS, FITS, MOST } = require('../src/main/right-click/menu');

const ROOT = path.resolve(__dirname, '..'), OUT = path.join(ROOT, 'dist', 'windows-menu'), PACKAGE = path.join(__dirname, 'package');
const run = (exe, args, options) => execFileSync(exe, args, { windowsHide: true, stdio: 'inherit', ...options });

/** What the uninstaller takes away. An update runs the old uninstaller too, and must leave the menu alone. */
const uninstaller = () => `; Made by windows-menu/build.js from src/main/right-click/verbs.js. Do not change it here.
; Takes "Ask Bob" out of the menus of this person when Bob is removed. Nothing here needs an administrator.
!macro customUnInstall
  \${ifNot} \${isUpdated}
${nsis().map((l) => `  ${l}`).join('\n')}
  Delete "$SENDTO\\Bob.lnk"
  RMDir /r "$APPDATA\\\${PRODUCT_NAME}\\from-windows"
  nsExec::Exec 'powershell.exe -NoProfile -NonInteractive -Command "Get-AppxPackage -Name Skyplunge.Bob.Menu | Remove-AppxPackage"'
  Pop $0
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  \${endIf}
!macroend
`;

/** The same menu for the package, compiled in: it reads no file and asks nobody. */
function header() {
  const kinds = [...Object.keys(ENDINGS), 'folder', 'other', 'mixed'], ids = Object.keys(DEEDS), w = (s) => `L"${s.replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}"`;
  const list = (l) => `{ ${[...l.map((id) => ids.indexOf(id)), ...Array(4).fill(-1)].slice(0, 4).join(', ')} }`;
  return `// Made by windows-menu/build.js from src/main/right-click/menu.js. Do not change it here.
#pragma once
constexpr wchar_t kClass[] = L"${CLASS}";
constexpr int kMost = ${MOST};
enum Kind { ${kinds.map((k) => `Kind_${k}`).join(', ')} };
struct Ending { const wchar_t* ext; Kind kind; };
constexpr Ending kEndings[] = {
${Object.entries(ENDINGS).map(([k, l]) => `  ${l.map((e) => `{ L".${e}", Kind_${k} }`).join(', ')},`).join('\n')}
};
struct Deed { const wchar_t* id; const wchar_t* one; const wchar_t* many; unsigned least; unsigned most; };
constexpr Deed kDeeds[] = {
${ids.map((id) => { const d = DEEDS[id]; return `  { L"${id}", ${w(d.t)}, ${w(d.many || d.t)}, ${d.least || 1}, ${d.most || 'UINT_MAX'} },`; }).join('\n')}
};
constexpr int kSign = ${ids.indexOf('sign')}, kPdf = ${ids.indexOf('pdf')}, kElse = ${ids.indexOf('else')};
struct Fits { int one[4]; int many[4]; };
constexpr Fits kFits[] = {
${kinds.map((k) => `  { ${list(FITS[k].one)}, ${list(FITS[k].many)} }, // ${k}`).join('\n')}
};
`;
}

function lists() {
  fs.writeFileSync(path.join(__dirname, 'uninstall.nsh'), uninstaller());
  fs.mkdirSync(PACKAGE, { recursive: true });
  fs.writeFileSync(path.join(PACKAGE, 'menu.h'), header());
}

function helper(folder) {
  const csc = path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  run(csc, ['/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/warnaserror+', `/out:${path.join(folder, 'BobFiles.exe')}`, path.join(__dirname, 'Files.cs')]);
}

/** The newest SDK on this PC: its tools, and what it says about Windows itself. */
function sdk() {
  const root = path.join(process.env['ProgramFiles(x86)'] || '', 'Windows Kits', '10');
  const all = fs.existsSync(path.join(root, 'bin')) ? fs.readdirSync(path.join(root, 'bin')).filter((v) => /^10\./.test(v) && fs.existsSync(path.join(root, 'bin', v, 'x64', 'makeappx.exe'))) : [];
  const version = all.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
  return version && { bin: path.join(root, 'bin', version, 'x64'), winmd: path.join(root, 'UnionMetadata', version, 'Windows.winmd') };
}
function vcvars() {
  const where = path.join(process.env['ProgramFiles(x86)'] || '', 'Microsoft Visual Studio', 'Installer', 'vswhere.exe');
  if (!fs.existsSync(where)) return '';
  const at = execFileSync(where, ['-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'], { encoding: 'utf8' }).trim();
  return at && path.join(at, 'VC', 'Auxiliary', 'Build', 'vcvars64.bat');
}

/** @returns the folder with the package, or '' where there are no tools for it */
function pack(folder, version, thumbprint) {
  const kit = sdk(), vars = vcvars();
  if (!kit || !vars) return '';
  const work = path.join(folder, 'package');
  fs.mkdirSync(path.join(work, 'images'), { recursive: true });
  // The menu itself: a small library that the shell loads into a process of its own.
  const bat = path.join(folder, 'menu.cmd');
  fs.writeFileSync(bat, `@call "${vars}" >nul\r\n@cl /nologo /std:c++17 /O2 /MT /W4 /WX /EHsc /LD /DUNICODE "${path.join(PACKAGE, 'Menu.cpp')}" /Fo"${folder}\\\\" /Fe"${path.join(folder, 'BobMenu.dll')}" /link /DEF:"${path.join(PACKAGE, 'Menu.def')}" shlwapi.lib ole32.lib shell32.lib advapi32.lib\r\n`);
  run(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${bat}"`], { windowsVerbatimArguments: true });
  const net = path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319');
  run(path.join(net, 'csc.exe'), ['/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/warnaserror+', `/out:${path.join(folder, 'BobShare.exe')}`, `/reference:${kit.winmd}`, `/reference:${path.join(net, 'System.Runtime.dll')}`, `/reference:${path.join(net, 'System.Runtime.WindowsRuntime.dll')}`, `/reference:${path.join(net, 'System.Runtime.InteropServices.WindowsRuntime.dll')}`, '/main:Share', path.join(PACKAGE, 'Share.cs'), path.join(__dirname, 'Files.cs')]);
  const publisher = process.env.BOB_SIGN_PUBLISHER || 'CN=Skyplunge';
  fs.writeFileSync(path.join(work, 'AppxManifest.xml'), fs.readFileSync(path.join(PACKAGE, 'AppxManifest.xml'), 'utf8').replace('Publisher="CN=Skyplunge"', `Publisher="${publisher.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`).replace('Version="0.0.0.0"', `Version="${version}.0"`));
  for (const f of fs.readdirSync(path.join(PACKAGE, 'images'))) fs.copyFileSync(path.join(PACKAGE, 'images', f), path.join(work, 'images', f));
  const msix = path.join(folder, 'Bob.Menu.msix');
  run(path.join(kit.bin, 'makeappx.exe'), ['pack', '/o', '/nv', '/d', work, '/p', msix]); // /nv: the programs lie beside Bob, not in the package
  if (thumbprint) run(path.join(kit.bin, 'signtool.exe'), ['sign', '/fd', 'SHA256', '/sha1', thumbprint, '/tr', 'http://timestamp.digicert.com', '/td', 'SHA256', msix]);
  return folder;
}

function build() {
  if (process.platform !== 'win32') throw new Error('Build the menu on Windows.');
  lists();
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  helper(OUT);
  const thumbprint = process.env.BOB_SIGN_THUMBPRINT || '', { version } = require('../package.json');
  const work = path.join(ROOT, 'dist', 'windows-menu-package');
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const made = pack(work, version, thumbprint);
  if (!made) return console.log('The package for the short menu of Windows 11 was left out: there is no Windows SDK with C++ here.');
  if (!thumbprint) return console.log('The package for the short menu of Windows 11 compiles. It is not signed, so it does not go into the installer.');
  for (const f of ['Bob.Menu.msix', 'BobMenu.dll', 'BobShare.exe']) fs.copyFileSync(path.join(made, f), path.join(OUT, f));
}

if (require.main === module) process.argv.includes('--lists') ? lists() : build();
module.exports = { lists, build, helper, uninstaller, header };
