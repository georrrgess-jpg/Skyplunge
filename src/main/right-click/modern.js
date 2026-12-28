'use strict';
// The short right-click menu of Windows 11 and the share window only take programs that come as a signed package. Bob has
// one (windows-menu/package), and uses it if whoever built him has signed it. This looks whether that is so. It never
// changes which certificates or programs this PC trusts, never turns on developer mode, and never asks for an administrator.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const NAME = 'Skyplunge.Bob.Menu', FILE = 'Bob.Menu.msix';
const quote = (s) => `'${String(s).replace(/['‘’‚‛]/g, '$&$&')}'`;

/** Windows 11 begins with this build. */
const isNew = (release = os.release()) => process.platform === 'win32' && Number(release.split('.')[2]) >= 22000;

class Modern {
  constructor({ folder, install, run = execFile, eleven = isNew() }) {
    Object.assign(this, { file: path.join(folder, FILE), install, run, eleven });
  }

  shell(script) {
    return new Promise((resolve) => this.run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; ${script}`], { windowsHide: true, timeout: 60000, encoding: 'utf8' }, (e, out) => resolve({ ok: !e, out: String(out || '').trim() })));
  }

  /** Whether the package was signed by somebody whom this PC trusts already. */
  async signed() {
    if (!this.eleven || !fs.existsSync(this.file)) return false;
    return (await this.shell(`(Get-AuthenticodeSignature -LiteralPath ${quote(this.file)}).Status.ToString()`)).out === 'Valid';
  }

  async there() {
    // Without the file there is nothing to look for, and PowerShell need not start with every start of Bob.
    return this.eleven && fs.existsSync(this.file) && !!(await this.shell(`(Get-AppxPackage -Name ${quote(NAME)}).PackageFullName`)).out;
  }

  /** For this person only. @returns whether it is there afterwards */
  async add() {
    if (!(await this.signed())) return false;
    await this.shell(`Add-AppxPackage -Path ${quote(this.file)} -ExternalLocation ${quote(this.install)} -ForceApplicationShutdown:$false`);
    return this.there();
  }

  async remove() {
    if (await this.there()) await this.shell(`Get-AppxPackage -Name ${quote(NAME)} | Remove-AppxPackage`);
  }
}

module.exports = { Modern, isNew, NAME, FILE };
