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

module.exports = { straight, pageFor, tip };
