'use strict';
// "Why isn't the browser link working?" One browser is gone through in the order in which things depend on one
// another, up to the first that is wrong. That one decides what is said and the single thing there is to do.
// The same answers make the tiles and the big line at the top of the Browser link page.
const RULE = {
  extensions: (n) => `Whoever looks after this PC doesn’t allow extensions like mine in ${n}. I can’t change that, and I don’t try to.`,
  developer: (n) => `Whoever looks after this PC has locked Developer mode in ${n}, and I need it to load my extension. I can’t change that.`,
  link: (n) => `Whoever looks after this PC doesn’t let extensions in ${n} talk to programs. I can’t change that.`,
};

/**
 * @param b one entry of the survey  @param status from host.status()  @param d from host.detail(b.id)
 * @returns { state, text, todo, rows }: state is 'connected', 'waiting', 'attention', 'off', 'blocked' or 'missing';
 *          todo is { op, label, ask } or null, `ask` being the question by voice; rows are the points in order, { ok, text }
 */
function checkup(b, status, d = {}) {
  const { id, name: n } = b, on = status.connected.includes(id), set = status.configured.includes(id), rows = [];
  const good = (text) => rows.push({ ok: true, text });
  const end = (state, text, todo = null, ok = false) => {
    rows.push({ ok, text });
    return { state, text, todo: todo && { op: todo[0], label: todo[1], ask: todo[2], browser: id }, rows };
  };
  if (!status.supported) return end('missing', 'The browser link needs Bob for Windows.');
  // A link that works settles everything below but for the version.
  if (on) {
    good(`My extension in ${n} is connected.`);
    if (d.reload) return end('attention', `${n} still runs an older version of my extension. It goes on working. For the new one, press Reload on its card.`, ['reload', 'Reload it for me', 'Shall I press it for you?']);
    return end('connected', d.running ? `Version ${d.running} is up to date.` : 'Everything is in place.', null, true);
  }
  if (!b.installed) return end('missing', `${n} isn’t on this PC.`);
  if (!b.usual) return end('blocked', `${n} is installed in an unusual place. For safety my link only accepts the standard one.`);
  good(`${n} is installed.`);
  if (b.blocked) return end('blocked', RULE[b.blocked](n));
  if (d.link === 'other') return end('attention', `Another copy of Bob has the link with ${n}. Open that copy and choose Remove link there. I leave it alone.`);
  if (d.program === false && set) return end('attention', 'My own browser files are missing. Install Bob again to put them back.');
  if (!set && !d.trouble && d.link !== 'missing') return end('off', 'Not set up yet.', ['setup', 'Connect ' + n]);
  if (d.link === 'missing' || d.trouble === 'missing') return end('attention', `Something took my link with ${n} out of Windows.`, ['mend', 'Put it back', 'Shall I put it back?']);
  if (d.trouble) return end('attention', `My side of the link with ${n} didn’t start.`, ['mend', 'Try again', 'Shall I try again?']);
  good('My link is registered in Windows.');
  if (d.reload) return end('attention', `I have been updated, and ${n} needs to load my extension again. Press Reload on its card.`, ['reload', 'Reload it for me', 'Shall I press it for you?']);
  if (!b.running) return end('waiting', `${n} is closed. My extension connects when it opens.`, ['launch', 'Open ' + n, 'Shall I open it?']);
  good(`${n} is open.`);
  return end('waiting', `My extension in ${n} hasn’t connected.`, ['resume', 'Finish connecting', 'Shall I finish that for you?']);
}

/** The browser that is meant when none is named: the one in front, the one they use, one that is open, any. */
function suggest(list, usual = '') {
  const able = list.filter((b) => b.installed && b.usual && !b.blocked);
  return (able.find((b) => b.front) || able.find((b) => b.id === usual) || able.find((b) => b.running) || able[0])?.id || null;
}

/** The big line at the top. @param tiles the survey's entries with their checkup */
function hero(tiles, suggested, supported) {
  if (!supported) return { state: 'new', title: 'For Bob on Windows', text: 'The browser link works in Chrome, Edge and Firefox on Windows.', button: null };
  const has = (state) => tiles.filter((t) => t.state === state);
  const [wrong] = has('attention'), on = has('connected'), [waiting] = has('waiting');
  const names = (list) => list.map((t) => t.name).join(', ').replace(/, ([^,]*)$/, ' and $1');
  if (wrong) return { state: 'attention', title: wrong.name + ' needs a hand', text: wrong.text, button: wrong.todo };
  if (on.length) return { state: 'connected', title: 'Connected to ' + names(on), text: 'Ask me about a page you have open, or choose a tab below.', button: { op: 'tabs', label: 'Show my tabs' } };
  if (waiting) return { state: 'almost', title: 'Almost there', text: waiting.text, button: waiting.todo };
  const first = tiles.find((t) => t.id === suggested);
  if (first) return { state: 'new', title: 'Let me work in your tabs', text: 'My own extension lets me read a page you allow, press what you confirm and copy tables.', button: { op: 'setup', label: 'Connect ' + first.name, browser: first.id } };
  const [shut] = has('blocked');
  return shut ? { state: 'attention', title: shut.name + ' won’t let me in', text: shut.text, button: null } :
    { state: 'new', title: 'No browser for this yet', text: 'My link works in Chrome, Edge and Firefox. Install one of them, then come back.', button: null };
}

module.exports = { checkup, suggest, hero };
