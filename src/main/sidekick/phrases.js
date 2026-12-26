'use strict';
// Only the three deliberate visual questions can request a picture. A follow-up
// reveals another line from the same question, even if the game has since moved.
const { tidy } = require('../language');

const POSSIBLE = /\b(?:side[ -]?kick|stuck|weak(?:ness)?|better|upgrade|nudge|hint|answer|doing|leave off|build|progress|quest|game help|spoilers?)\b/i;
const VISUAL = /^(?:i(?:'m|m| am) (?:still |really |completely )?stuck|weak spot|is this (?:sword|weapon|shield|armor|armour|bow) better)\b/i;
function parse(text) {
  if (typeof text !== 'string' || !POSSIBLE.test(text)) return null;
  const words = tidy(text);
  if (/^(?:open |show |bring up |set up |manage )?(?:my |the )?(?:game |gaming )?side[ -]?kick(?: settings)?$/i.test(words)) return { kind: 'open' };
  if (/^(?:pause|stop|disable|turn off|hide) (?:the |my )?(?:(?:game |gaming )?side[ -]?kick|game help)$/i.test(words)) return { kind: 'pause' };
  if (/^(?:resume|enable|turn on|start) (?:the |my )?(?:(?:game |gaming )?side[ -]?kick|game help)$/i.test(words)) return { kind: 'resume' };
  const prefix = /^(?:(?:game |gaming )?side[ -]?kick|in (?:the |my |this )?game)[\s,:-]+/i;
  const direct = prefix.test(words), t = words.replace(prefix, '').replace(/ (?:in (?:this|the|my) game|for (?:this|my) game)$/i, '');
  if (/^i(?:'m|m| am) (?:still |really |completely )?stuck(?: here| (?:on|in|with) (?:this|that|the|my) (?:quest|mission|level|puzzle|boss|game))?$/i.test(t)) return { kind: 'stuck', direct };
  if (/^(?:(?:what|where)(?:'s| is) )?(?:(?:the|its|his|her|their|this boss'?s?) )?(?:weak spot|weakness)$/i.test(t)) return { kind: 'weak' };
  const item = /^(?:is (?:this|that) (sword|weapon|shield|armou?r|bow|staff|axe|dagger|ring|helmet|item|gear) (?:better(?: than (?:mine|my (?:old|current) one))?|an upgrade)(?: for (?:me|my build))?)$/i.exec(t);
  if (item) return { kind: 'gear', item: item[1].toLowerCase() };
  if (/^(?:remind me (?:of )?what i was doing|what was i doing|where did i leave off)(?: last time| here)?$/i.test(t)) return { kind: 'remind', direct };
  const note = /^(?:remember|save|update) (?:that )?my (?:game )?(build|progress|quest)(?: is| as| to|[:,])?\s+(.+)$/i.exec(t);
  if (note) return { kind: 'note', field: /^build$/i.test(note[1]) ? 'build' : 'progress', value: note[2] };
  const level = /^(?:(?:give me|tell me|show me|i need|i want) )?(?:a |an |the |another |next |bigger |stronger |full |little |game )*(nudge|hint|answer)(?: for (?:this|the) (?:quest|game|boss))?$/i.exec(t);
  if (level) return { kind: 'level', level: level[1].toLowerCase(), direct: direct || /\b(?:quest|game|boss)\b/i.test(words) };
  // Never pass an ambiguous game request (including extra demands) to the desktop agent.
  if (direct || VISUAL.test(t)) return { kind: 'unclear', direct };
  return null;
}

module.exports = { parse };
