'use strict';
// Local safety net. The model is told to `confirm` before risky steps; this
// checks its commands independently, so a forgotten confirm still stops here.

const RISKY_LABEL =
  /\b(send|post|publish|tweet|share now|reply|forward|delete|remove|erase|discard|empty (the )?(trash|recycle bin)|buy|purchase|pay|place (your |my )?order|order now|check ?out|book now|reserve|subscribe|unsubscribe|donate|transfer|withdraw|deposit|uninstall|format|factory reset|reset (this )?pc|sign (the )?(document|contract)|deactivate|close account|submit)\b/i;

// Words that make a match above harmless.
const HARMLESS_LABEL =
  /\b(submit search|search|reply (box|field|area|input)|message (box|field)|text (box|field|area)|input|composer|(?:send|reply|post|forward|share|delete|remove|submit) (?:tab|menu|options|settings|a copy to me)|sort|filter|play ?list|formatting|format (menu|painter|cells|tab|options)|post(s)? (title|by|from)|undo|cancel|don'?t|do not)\b/i;

const CHAT_WINDOW =
  /\b(whatsapp|discord|slack|teams|messenger|telegram|signal|instagram|messages|imessage|google chat|snapchat|wechat|linkedin messaging|x \/ messages|direct messages)\b/i;

const TERMINAL_WINDOW = /\b(terminal|powershell|command prompt|cmd\.exe|windows powershell|bash|wsl|ubuntu)\b/i;

const DANGEROUS_COMMAND =
  /(\brm\s+-|\brmdir\b|\bdel\s|\berase\s|remove-item|\brd\s+\/s|\bformat(\.com)?\s+[a-z]:|\bdiskpart\b|\breg\s+delete|\bshutdown\b|stop-computer|restart-computer|\bmkfs|\bdd\s+if=|git\s+push\s+.*(--force|-f\b)|git\s+reset\s+--hard|drop\s+(table|database)|invoke-expression|\biex\b|(curl|wget|iwr|irm)[^|]*\|\s*(sh|bash|iex|powershell))/i;

const FILE_WINDOW = /\b(file explorer|explorer|pcmanfm|thunar|desktop|downloads|documents|pictures|recycle bin)\b/i;

function labelRisk(label) {
  if (!label) return null;
  const m = RISKY_LABEL.exec(label);
  if (!m) return null;
  if (HARMLESS_LABEL.test(label)) return null;
  return m[0];
}

/**
 * @param cmd     parsed command
 * @param ctx     { windowTitle, elementName, typed } where `typed` is what Bob
 *                has typed since the last submit
 * @returns null when fine, otherwise a short question for the user
 */
function assess(cmd, ctx = {}) {
  const title = ctx.windowTitle || '';

  if (cmd.op === 'click' || cmd.op === 'double') {
    const hit = labelRisk(ctx.elementName) || labelRisk(cmd.label);
    if (hit) return `Click “${(ctx.elementName || cmd.label).slice(0, 60)}”?`;
    return null;
  }

  const presses =
    cmd.op === 'key'
      ? cmd.combos.map((c) => c.join('+'))
      : cmd.op === 'type' && /\n/.test(cmd.text)
        ? ['enter']
        : [];
  if (!presses.length) return null;
  const typed = (ctx.typed || '') + (cmd.op === 'type' ? cmd.text : '');
  const enter = presses.some((p) => /^(ctrl\+|win\+)?(enter|return)$/.test(p));

  if (enter && TERMINAL_WINDOW.test(title) && DANGEROUS_COMMAND.test(typed)) {
    return `Run “${typed.trim().slice(0, 80)}”?`;
  }
  if (enter && CHAT_WINDOW.test(title) && typed.trim()) {
    return `Send “${typed.trim().slice(0, 80)}”?`;
  }
  if (presses.some((p) => p === 'ctrl+enter')) return 'Send this?';
  if (presses.some((p) => p === 'shift+delete')) return 'Permanently delete the selected item?';
  if (presses.some((p) => p === 'delete' || p === 'del') && FILE_WINDOW.test(title)) return 'Delete the selected file?';
  return null;
}

const YES = /^(yes|yeah|yep|yup|sure|ok|okay|do it|go ahead|go for it|confirm|confirmed|approve|send it|please do|yes please|correct|sounds good)\b/i;
const NO = /^(no|nope|nah|don'?t|do not|cancel|stop|skip|wait|never ?mind|hold on)\b/i;

function classifyAnswer(text) {
  const t = text.trim().replace(/[‘’]/g, "'").replace(/^(hey |ok |okay )?bob[,!. ]*/i, '');
  if (NO.test(t)) return 'no';
  // A long sentence that starts with "yes" is probably carrying a change.
  if (YES.test(t)) return t.split(/\s+/).length <= 5 ? 'yes' : 'other';
  return 'other';
}

module.exports = { assess, classifyAnswer, labelRisk };
