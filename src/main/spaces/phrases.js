'use strict';
// "Save this as my school setup", "set up for work", "add Spotify to it": what is said
// about setups, understood without the model. A sentence is only taken when it says setup,
// workspace or layout, or names one that is there.
const { Opened } = require('../opening');
const { tidyName, keyOf } = require('./store');
const { rxi } = require('../patterns');

const NOUN = "(?:set[- ]?ups?|work ?spaces?|work spaces?|(?:window |screen |desktop )?(?:layouts?|arrangements?))";
const ONE = '(?:set[- ]?up|work ?space|(?:window |screen |desktop )?(?:layout|arrangement))';
const POLITE = /^(?:(?:hey|hi|ok(?:ay)?|alright|so|and|well|now|then|please|bob|actually|um+|uh|can you|could you|would you|will you|i want you to|i'd like you to|i want to|i'd like to|let's|just|go ahead and)[,.! ]+)+/i;
const AFTER = /(?:[, ]+(?:please|bob|for me|thanks|thank you|now|right now|again))+$/i;
const THIS = `(?:this|that|these|it|everything|(?:all )?(?:of )?(?:my|the|these|this|all my|all) (?:open |current )*(?:windows|programs|apps|screens?|desktop|${NOUN})(?: (?:i have open|that are open|on my screens?|the way (?:it|they) (?:is|are)))?|(?:what|everything)(?: that)?(?:'s| is| i have) open|(?:how|the way) (?:it|this|everything|my (?:screen|desktop|windows)) (?:is|looks|are)(?: now)?)`;
const SAVE = '(?:save|remember|keep|store|memori[sz]e)';
const OPEN = '(?:open|launch|load|start|restore|bring up|bring back|pull up|switch (?:over )?to|change to|go (?:back )?to|get|use|run|set up|put up|activate)';
const REST = "(?:,? (?:and |then |and then )?(?:close|shut|get rid of) (?:everything|all|anything) (?:else|the rest|the others?)|,? (?:and |then |and then )?(?:close|shut) (?:the rest|the others?(?: windows)?|all (?:the )?other (?:windows|programs|apps)))";
const PRONOUN = /^(?:it|that|this|that one|this one|the (?:same )?(?:set-?up|workspace|layout))$/i;
// Boards of widgets with names of their own, see ../widgets/setups.js.
const BOARDS = new Set(['morning', 'meeting', 'focus', 'cooking', 'evening', 'day']);
// What people set up that has nothing to do with windows.
const OTHER = /^(?:a|an|the|new|this|that|some|any|initial|network|printer|email|account|tax|router|wi-?fi|windows|office|bios|page|print|keyboard|default|slide|paper|camera|audio|sound|mic(?:rophone)?|game|bluetooth|vpn|same|table|grid|column|form|chart)$/i;

// "Save this as a PDF on my desktop": a file and the place for it, and no arrangement of windows.
const AS_FILE = /\b(?:pdf|word (?:file|doc\w*)|docx?|xlsx?|csv|txt|jpe?g|png|gif|picture|image|photo|file|copy|template|draft)\b|\b(?:on|to|in|into) (?:the |my )?(?:desktop|documents|downloads|usb|onedrive|drive|cloud)\b|\bunder (?:my )?documents\b/i;

const re = (s) => new Opened(`^${s}$`, 'i');
const R = {
  saveAs: re(`(?:${SAVE}|call|name|make) ${THIS} (?:as |like |for |under )?(?:a |an )?(?:new )?(?:${ONE} )?(?:called |named )?(?:my |the |our )?(.{1,40}?)(?: ${ONE})?`),
  make: re(`(?:${SAVE}|make|create|add) (?:a |an |the |this |this as a |it as a )?(?:new |current )?${ONE}(?: (?:called|named|for|as)(?: my| the)? (.{1,40}))?`),
  makeOf: re(`(?:make|create) (?:a |an )(?:new )?(.{1,40}?) ${ONE} (?:out of|from|with|of) ${THIS}`),
  update: re(`(?:update|refresh|overwrite|re-?save|${SAVE}) (?:my |the |our )?(?:(.{1,40}?) ${ONE}|${ONE})(?: (?:with|to|as|from) .{0,40})?`),
  open: re(`${OPEN} (?:my |the |our )?(.{1,40}?) ${ONE}(?: (?:up|ready|back))?(${REST})?`),
  forName: re(`(?:set (?:everything |things |it |my (?:screen|desktop|pc|computer|windows) )?up|get (?:everything |things |my (?:screen|desktop|pc|computer) )?(?:set up|ready)|set (?:up )?my (?:screen|desktop|pc|computer|windows)(?: up)?) for (?:my )?(.{1,40}?)(${REST})?`),
  mode: re(`(?:switch|change|go|get)(?: back)?(?: over)? (?:in)?to (?:my )?(.{1,40}?)(?: mode)?(${REST})?`),
  modeOnly: re(`(?:my )?(.{1,40}?) (?:mode|${ONE})(?: on)?(${REST})?`),
  what: re(`(?:what(?:'s| is| do i have)|which (?:windows|programs|apps|things) are|tell me what(?:'s| is)|what (?:windows |programs |apps )?(?:does|do)) (?:in |on |part of )?(?:my |the |our )?(?:(.{1,40}?) ${ONE}|${ONE}|(it))(?: (?:have|open|contain|include|hold|save|consist of))?(?: in it)?`),
  list: re(`(?:(?:which|what) (?:saved )?${NOUN} (?:do i have|have i (?:saved|got)|are there|did i save|can you open|do you (?:know|have))|(?:list|name|read|tell me) (?:all )?(?:of )?(?:my |the )?(?:saved )?${NOUN}|do i have (?:any )?(?:saved )?${NOUN}|how many (?:saved )?${NOUN} (?:do i have|are there))`),
  show: re(`(?:show|open|see|go to|bring up)(?: me)? (?:all )?(?:of )?(?:my |the )?(?:saved )?(?:set[- ]?ups|work ?spaces|layouts)(?: page)?`),
  look: re(`(?:show|let me see)(?: me)? (?:my |the |our )?(.{1,40}?) ${ONE}`),
  add: re(`(?:add|put|include) (.{1,120}?) (?:to|in|into|on) (?:my |the |our )?(?:(.{1,40}?) ${ONE}|${ONE}|(it|that|there))(?: (?:as well|too|also))?`),
  remove: re(`(?:remove|take|drop|delete|leave|kick) (.{1,120}?) (?:out of|from|off|out) (?:my |the |our )?(?:(.{1,40}?) ${ONE}|${ONE}|(it|that|there))`),
  rename: re(`(?:rename|change the name of|call) (?:my |the |our )?(?:(.{1,40}?) ${ONE}|${ONE}|(it)) (?:to |as |into )?(?:my )?["“]?(.{1,40}?)["”]?(?: ${ONE})?`),
  remove1: re(`(?:delete|remove|forget|erase|get rid of|throw away) (?:my |the |our )?(?:(.{1,40}?) ${ONE}|${ONE})`),
  rest: re(`(?:close|shut|get rid of) (?:everything|all|anything) (?:else|the rest|the others?)|(?:close|shut) (?:the rest|the others?(?: windows)?|all (?:the )?other (?:windows|programs|apps))`),
};
const UNDO = /^(?:undo(?: (?:that|this|it))?|put (?:everything|it|that|them|(?:my|the|all my) windows|it all) back(?: (?:where|how|the way) (?:it|they) (?:was|were))?|take that back|go back|bring (?:it|that) back)$/i;

/** "My school" is "school"; nothing for what can be no name. */
function nameIn(said) {
  const name = tidyName((said || '').replace(/^(?:my|the|our|a|an|new) /i, '').replace(rxi` ${ONE}$`, ''));
  return !name || PRONOUN.test(name) || name.split(' ').length > 5 || /^(?:set-?up|workspace|layout|as|called|named|for|my|this|pdf|picture|image|png|jpe?g|file|document|template|screenshot|theme|draft|default|on|off|open|awake|still|here|there|up|down)$/i.test(name) ? '' : name;
}
const shown = (name) => name.charAt(0).toLocaleUpperCase() + name.slice(1);

/**
 * @param c { monitorIn(words), find(name, loose), recent: the setup they were just talking about, opened: one was opened a moment ago, undoable, running }
 * @returns { act, setup, name, what, rest } or null
 */
function understand(text, c) {
  let t = String(text).replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?\s]+$/, '').replace(POLITE, '').replace(AFTER, '').trim();
  if (t.length < 3 || t.length > 200) return null;
  if (UNDO.test(t)) return c.undoable ? { act: 'undo' } : null;
  if (/^(?:how|why|when|where|who|should|is|are|if) /i.test(t) && !R.list.test(t)) return null;
  t = t.replace(/^i (?:need|want) /i, 'open ');
  let m;
  /** The setup that is meant: by its name, or the one of a moment ago. */
  const which = (name, it) => (name && !PRONOUN.test(name) ? c.find(nameIn(name) || name, true) : name === undefined || it || PRONOUN.test(name || '') ? c.recent : null);
  // One that is not there is told so only when it is called theirs: "the best desk setup" is something else.
  const known = (r, name) => (r.setup ? r : /\b(?:my|our)\b/i.test(t) && nameIn(name) && !OTHER.test(nameIn(name)) && !BOARDS.has(keyOf(name)) ? { act: 'none', name: shown(nameIn(name)) } : null);

  if (R.list.test(t)) return { act: 'list' };
  if (R.show.test(t)) return { act: 'page' };
  if (R.rest.test(t)) return c.opened ? { act: 'rest', setup: c.opened } : null;
  const has = new RegExp(`\\b${NOUN}\\b`, 'i').test(t);

  if ((m = R.what.exec(t)) && (m[2] ? c.recent : true)) {
    const r = known({ act: 'what', setup: which(m[1], m[2] || (!m[1] && 'it')) }, m[1]);
    return r;
  }
  if ((m = R.add.exec(t)) && (m[2] || !m[3] || c.recent) && (has || m[3])) {
    const setup = which(m[2], m[3] || (!m[2] && 'it'));
    if (setup) return { act: 'add', setup, what: m[1].replace(/^(?:also|the (?:app|program)|my) /i, '') };
    if (m[3]) return null;
    return known({}, m[2]);
  }
  if ((m = R.remove.exec(t)) && (has || (m[3] && c.recent))) {
    const setup = which(m[2], m[3] || (!m[2] && 'it'));
    if (setup) return { act: 'remove', setup, what: m[1].replace(/^(?:the (?:app|program)|the|my) /i, '') };
    if (m[3]) return null;
    return known({}, m[2]);
  }
  if ((m = R.rename.exec(t)) && has && !/^call (?:this|it|that)\b/i.test(t) && !(/^call /i.test(t) && !m[1])) {
    const setup = which(m[1], m[2] || (!m[1] && 'it')), name = nameIn(m[3]);
    if (setup && name) return { act: 'rename', setup, name: shown(name) };
    return setup ? null : known({}, m[1]);
  }
  if ((m = R.remove1.exec(t))) {
    const r = known({ act: 'delete', setup: which(m[1], !m[1] && 'it') }, m[1]);
    return r;
  }
  // --- saving ---
  if ((m = R.makeOf.exec(t)) && nameIn(m[1])) return { act: 'save', name: shown(nameIn(m[1])) };
  if ((m = R.make.exec(t))) {
    const name = nameIn(m[1]);
    return m[1] && !name ? null : { act: 'save', name: name ? shown(name) : '' }; // "as a PDF" is no name
  }
  // "Make this window full screen", "make the screen brighter": with "make" it takes the word itself.
  if ((m = !(/^make\b/i.test(t) && !rxi`\\b${ONE}\\b`.test(t)) && R.saveAs.exec(t))) {
    const name = nameIn(m[1]);
    if (!has && AS_FILE.test(m[1])) return null;
    // "Save this as budget" is about a document, unless a setup goes by that name.
    if (name && (has || /\b(?:windows|programs|apps|screens?|desktop)\b/i.test(t) || (/^(?:save|remember|keep) (?:this|that|it|everything) (?:as|for) my /i.test(t) && c.find(name, false)))) return { act: 'save', name: shown(name) };
    if (!has) return null;
  }
  if ((m = R.update.exec(t)) && !/^(?:keep|store) /i.test(t)) {
    const setup = which(m[1], !m[1] && 'it');
    if (setup) return { act: 'update', setup };
    if (rxi`^${SAVE} `.test(t) && nameIn(m[1]) && !OTHER.test(nameIn(m[1]))) return { act: 'save', name: shown(nameIn(m[1])) };
    return known({}, m[1]);
  }
  // --- opening ---
  if (c.running) return null;
  // "On my left monitor": all of it goes there, wherever it was when it was saved.
  const [, before, place] = /^(.+?),? (?:(?:over|all) )?(?:on|onto|on to|to|at) ((?:the|my|this|that|monitor|screen|display)\b.+)$/i.exec(t) || [], to = before && c.monitorIn?.(place);
  if (to) {
    const r = understand(before, { ...c, monitorIn: null });
    return r?.act === 'open' ? { ...r, to } : r?.act === 'none' ? r : null;
  }
  if ((m = R.look.exec(t))) return known({ act: 'page', setup: which(m[1]) }, m[1]);
  if ((m = R.open.exec(t)) && !/^(?:a|an|new)$/i.test(m[1])) {
    const r = known({ act: 'open', setup: which(m[1]), rest: !!m[2] }, m[1]);
    if (r) return r;
  }
  if ((m = R.open.exec(t.replace(rxi`^(${OPEN}) (?:it|(?:my|the|that) ${ONE})\\b`, '$1 it setup'))) && PRONOUN.test(m[1]) && has && c.recent) return { act: 'open', setup: c.recent, rest: !!m[2] };
  for (const [form, m1] of [['forName', R.forName.exec(t)], ['mode', R.mode.exec(t)], ['modeOnly', R.modeOnly.exec(t)]]) {
    if (!m1) continue;
    const setup = nameIn(m1[1]) && c.find(nameIn(m1[1]), form !== 'mode' && form !== 'modeOnly');
    if (setup) return { act: 'open', setup, rest: !!m1[2] };
  }
  return null;
}

module.exports = { understand, nameIn, shown };
