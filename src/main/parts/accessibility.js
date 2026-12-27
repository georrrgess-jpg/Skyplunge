'use strict';
// Inactive in ordinary Bob builds, without a verified companion or in dev.
// Never replace the normal input backend or expose a renderer IPC endpoint.
module.exports = (ctx) => {
  if (!ctx.isWin || !ctx.app?.isPackaged || process.platform !== 'win32' || process.arch !== 'x64' ||
      !/^[A-F0-9]{64}$/.test(require('../assist-access/publisher'))) return {};
  let native;
  try { native = require('../assist-access/native').installed(ctx.input); }
  catch { ctx.note?.('Windows accessibility companion verification failed.'); }
  if (!native) return {};
  const { stop, answer } = require('../assist-access/broker').broker(ctx, native);
  return { stop, answer };
};
