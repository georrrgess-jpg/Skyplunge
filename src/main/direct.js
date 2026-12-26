'use strict';
// The straight way to a place. Whoever opens Settings for the sake of one page gets that page, and whoever begins to
// click where one line does the whole job hears of that line right away, not after the third click.
const { SETTINGS } = require('./know/ways');

const START = /^(?:the )?(?:windows )?settings(?: app)?$|^ms-settings:$/i;
const FILES = /\b(?:rename|move|copy|sort|delete|zip|tidy|organi[sz]e|put)\b.*\b(?:files?|folders?|photos|pictures|documents|downloads|invoices|installers|screenshots|desktop)\b/i;

/** The one settings page that a request is about, as an address, or '' when there is none or more than one. */
function pageFor(wish) {
  const fit = Object.values(SETTINGS).filter(([, when]) => when.test(wish || ''));
  return fit.length === 1 ? `ms-settings:${fit[0][0]}` : '';
}

/** "open Settings", when what is wanted has an address of its own. @param next the line after it, which may count on the first page */
function straight(target, wish, next = '') {
  if (!START.test(target.trim()) || /^\s*(?!wait\b|look\b|expect settings\b)\S/i.test(next)) return '';
  return pageFor(wish);
}

/**
 * A few words for the report when he has begun to click where there is a direct way. Once a job.
 * @param told a set of what he has heard already
 */
function tip({ acts, exe, title, wish, told }) {
  if (!acts.some((a) => ['click', 'double', 'right', 'drag'].includes(a))) return '';
  const say = (key, text) => (told.has(key) ? '' : (told.add(key), text));
  if (exe === 'explorer' && FILES.test(wish)) return say('files', 'Files need no mouse: one `disk rename`, `disk move`, `disk copy` or `disk bin` line does all of them.');
  const page = exe === 'systemsettings' && pageFor(wish);
  if (page && !title.toLowerCase().startsWith(page.slice(12, 17))) return say('settings', `\`open ${page}\` goes straight to the page for this.`);
  return '';
}

// A model sometimes opens a console to carry out an ordinary Windows task. Leave the
// existing approval checks in place for actual shell work and for a terminal already open.
const SHELL = /^(?:(?:windows|microsoft) )?(?:powershell(?: ise| \d+(?:\.\d+)*)?|pwsh|cmd|wt|command prompt|command line|terminal(?: preview)?|git bash|bash|wsl)(?:\.exe)?(?:\s*(?:\((?:admin|administrator|x86|x64)\)|[-/].*))?$/i;
const WANTED = /\b(?:terminal|power\s?shell|pwsh|cmd|command (?:line|prompt)|console|git bash|bash|wsl|shell|run (?:this|the|a) (?:script|command)|run (?:npm|pnpm|npx|git|python|pip|node|cargo)\b)/i;
const AVOID = /\b(?:without|avoid|don't|don’t|do not|never|no)\b[^.?!]{0,36}\b(?:terminals?|power\s?shell|pwsh|cmd|command (?:line|prompt)|console|bash|shell)\b/i;
function preferApp(cmd, wish = '', front = null) {
  let name;
  if (cmd.op === 'open') name = cmd.target;
  else if (['press', 'click', 'double'].includes(cmd.op)) name = cmd.label || cmd.names?.[0];
  else if (['type', 'paste', 'set'].includes(cmd.op) && (/^(?:run|search|start|windows search)$/i.test(front?.title) || /^(?:startmenuexperiencehost|searchhost|searchapp|explorer)$/i.test(front?.exe))) name = cmd.text;
  if (!name || !SHELL.test(name.trim().replace(/^"(.*)"$/, '$1').replace(/^([a-z]:|%\w+%)\\[^\n]*\\/i, ''))) return;
  if (WANTED.test(wish) && !AVOID.test(wish)) return;
  const page = pageFor(wish);
  const how = page ? 'open ms-settings directly with ' + page : FILES.test(wish) ? 'use disk commands on the files directly' : 'use a built-in command or the app’s own menus';
  throw new Error('No terminal was requested. Do not launch a shell for this job. Please ' + how);
}

module.exports = { straight, pageFor, tip, preferApp };
