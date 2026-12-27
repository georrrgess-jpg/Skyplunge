'use strict';
// A direct request for a menu in the current window. Recognize a short
// path of commands, never filenames, quoted instructions or extra jobs.
const { isProtected, version } = require('../private-view');

const ROOT = /^(?:file|edit|view|insert|format|tools|window|help|layout|bookmarks|history|favorites|favourites|hamburger|(?:three|3)(?: (?:vertical|horizontal))? dots|more options|settings and more)$/i;
const ENTRY = /^(?:new(?: (?:file|window|folder|tab|document))?|open(?: recent(?: (?:files|documents))?)?|recent (?:files|documents)|save(?: as| a copy)?|export|import|p ?d ?f(?: document| file)?|image|web page|one file|print(?: preview)?|page setup|properties|undo|redo|cut|copy|paste|delete|rename|select all|find|replace|zoom(?: in| out)?|reset zoom|restore default zoom|status bar|word ?wrap|wrap text|font|show|hidden (?:items|files)|file(?: ?name)? extensions|full ?screen|settings|preferences|options|about|more tools|dev(?:eloper)? ?tools|downloads|extensions|history|bookmarks|orientation|landscape|portrait)$/i;
const VERB = /^(?:open|expand|show(?: me)?|bring up|go to|click(?: on)?|press|tap|select|choose|pick) /i;
const MENU = / (?:drop[ -]?down|sub[ -]?menu|menu)$/i;
const clean = (s) => s.replace(/^the /i, '').replace(MENU, '').replace(/^["“]([^"“”]+)["”]$/, '$1');

// A named path is about the app that was in front before any wait for
// the screen or an approval. Never send it to a replacement window.
function pin(input) {
  const raw = input.raw || input, hwnd = input.foreground(), since = version();
  const pid = raw.pidOf?.(hwnd), title = input.foregroundTitle();
  return () => !!hwnd && !isProtected(hwnd, since) && !raw.ownWindow?.(hwnd) &&
    String(hwnd) === String(input.foreground()) && String(hwnd) === String(raw.foreground()) &&
    pid === raw.pidOf?.(hwnd) && title === input.foregroundTitle();
}

function menuRoute(text, input) {
  if (!text || text.length > 180 || /[\r\n|;=:]/.test(text)) return null;
  const t = text.trim().replace(/\s+/g, ' ').replace(/^(?:please )?(?:(?:can|could|would|will) you )?(?:please )?/i, '')
    .replace(/(?:,? please)?[.!?]*$/i, '');
  if (!VERB.test(t)) return null;
  const body = t.replace(VERB, '');
  const reverse = /^(.+?) (?:from|in|under) (.+? menu)$/i.exec(body);
  const parts = reverse ? [reverse[2], reverse[1]] :
    body.split(/\s*(?:->|→|»|›|>)\s*|,? (?:and )?then |, (?:and )?(?=(?:click|choose|select|pick|open) )| and (?=(?:click|choose|select|pick) )/i);
  if (parts.length > 5 || (parts.length === 1 && !MENU.test(parts[0]))) return null;
  // Select All and Open Recent are themselves labels.
  const path = parts.map((p, i) => clean(i && !ENTRY.test(clean(p)) ? p.replace(VERB, '') : p));
  if (!ROOT.test(path[0]) || path.slice(1).some((s) => !ENTRY.test(s))) return null;
  // "Open file then print" is an operation on a file. Require an explicit
  // menu, a click, or a written path for a sequence that starts this way.
  if (!MENU.test(parts[0]) && !/^(?:click|press|tap|select|choose|pick)\b/i.test(t) && !/[>→»›]/.test(t)) return null;
  return { text, lines: ['menu path ' + path.join(' > ')], how: 'by the menu names they gave', menuWindow: input && pin(input),
    done: path.length === 1 ? 'Opened the ' + path[0] + ' menu.' : 'Selected ' + path.at(-1) + '.' };
}

module.exports = { menuRoute };
