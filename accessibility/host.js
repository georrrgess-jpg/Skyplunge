'use strict';
// Read-only release checks on the finished signed Electron host. Never flip
// fuses or rewrite the archive after the release owner's signature.
function hardened(wire, keys) {
  const off = ['RunAsNode', 'EnableNodeOptionsEnvironmentVariable', 'EnableNodeCliInspectArguments'];
  const on = ['EnableEmbeddedAsarIntegrityValidation', 'OnlyLoadAppFromAsar'];
  return wire.version === '1' && off.every((name) => wire[keys[name]] === 0x30) &&
    on.every((name) => wire[keys[name]] === 0x31);
}

async function verify(exe) {
  const { getCurrentFuseWire, FuseV1Options } = require('@electron/fuses');
  if (!hardened(await getCurrentFuseWire(exe), FuseV1Options)) throw Error('The reviewed signed Bob needs the hardened Electron fuses.');
}

module.exports = { hardened, verify };
