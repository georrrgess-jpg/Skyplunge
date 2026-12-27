'use strict';
// Compile the small, standalone Windows relay when building the distribution.
// End users need no shell, SDK, Node installation or elevation.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function build(folder, fixture) {
  if (process.platform !== 'win32') throw new Error('Build the Windows native host on Windows.');
  const csc = path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  fs.mkdirSync(folder, { recursive: true });
  const exe = path.join(folder, 'BobBrowserHost.exe');
  execFileSync(csc, [
    '/nologo', '/target:exe', '/platform:x64', '/optimize+', '/warnaserror+', '/out:' + exe,
    path.join(__dirname, 'Relay.cs'), ...(fixture ? ['/main:Fixture', fixture] : []),
  ], { windowsHide: true, stdio: 'inherit' });
  return exe;
}

if (require.main === module) build(path.resolve(__dirname, '..', 'dist', 'browser-host-63'));
module.exports = { build };
