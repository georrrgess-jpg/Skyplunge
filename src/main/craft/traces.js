'use strict';
// What Bob has left in other programs after a yes: his scripts in the menu of DaVinci Resolve, and the connection for scripts that he
// switched on in Audacity. Here they are found again, to be taken away as easily as they came.
const { late } = require('../late');
const resolve = late(() => require('./film/resolve'));
const audacity = late(() => require('./audio/audacity'));

/** @param ok the questions that were answered with yes, settings.craftOk  @returns [{ id, name }] */
function list(ok = []) {
  const out = resolve.installed().map((s) => ({ id: `resolve ${s.name}`, name: `the script “${s.name}” in DaVinci Resolve` }));
  if (ok.includes('audacity') && isOn()) out.push({ id: 'audacity', name: 'Audacity’s connection for scripts' });
  return out;
}
// Only a connection that Bob asked for is his to switch off.
const isOn = () => { try { return audacity.moduleOn() === 'on'; } catch { return false; } };
const drop = async (id) => (id === 'audacity' ? (await audacity.switchOff()) === 'off' : resolve.remove(id.replace(/^resolve /, '')));

const OFF = /\b(?:switch|turn) (?:off )?(?:the |audacity(?:'s|s)? |its |that )?(?:audacity(?:'s|s)? )?(?:own )?(?:connection|scripting|script (?:module|connection|pipe))\b[^.]*\boff\b|\b(?:switch|turn) off\b[^.]*\baudacity\b[^.]*\b(?:connection|script\w*|module)\b|\b(?:switch|turn) off\b[^.]*\b(?:connection|script\w*|module)\b[^.]*\baudacity\b/i;
const OUT = /\b(?:remove|delete|take|clean|get rid of)\b[^.]*\bscripts?\b[^.]*\b(?:from|out of|in)\b[^.]*\bresolve\b/i;
/** @returns which of them a sentence wants gone: 'audacity', 'resolve' or '' */
const wish = (text) => { const t = String(text).replace(/’/g, "'"); return OFF.test(t) ? 'audacity' : OUT.test(t) && /\b(?:your|bob's|that you|you put|the)\b/i.test(t) ? 'resolve' : ''; };

module.exports = { list, drop, wish };
