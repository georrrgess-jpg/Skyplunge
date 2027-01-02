'use strict';
// What ends something comes last. "Save the budget in Excel and close Excel", "export it and shut the computer down", "copy the
// photos to the stick and delete them here": whoever closes, switches off, empties or deletes takes the ground from under what
// is still at work there. So such a part waits for every earlier one that touches the same program or file, and switching the
// computer off waits for all of them, whether or not they said "then". When the earlier one fails, this one is not done.
const PC = '(?:(?:the|my|this) )?(?:computer|pc|laptop|machine|windows)';
/** "Then the computer can go to sleep", "you can turn the PC off after that": as a wish. */
const MAY = new RegExp(`^(?:and |then |so |after (?:that|this),? )*(?:${PC}|you) (?:can|may|should|could)(?: then)? (.+?)(?: (?:then|after that|afterwards))?$`, 'i');
const DOWN = new RegExp(`^(?:please )?(?:(?:shut ?down|power (?:off|down)|turn off|switch off|shut off|restart|reboot|hibernate) ${PC}|(?:shut|turn|switch|power) ${PC} (?:off|down)|(?:put|send) ${PC} (?:to|into|in) (?:sleep|hibernation|standby)(?: mode)?|(?:make|let|have) ${PC} (?:go to )?sleep|(?:log|sign) (?:me )?(?:off|out)(?: of (?:windows|${PC}|my account))?)(?: (?:now|please|for (?:me|the night)|for now|again|then|after that|afterwards))*$`, 'i');
const SELF = [[/^(?:go|switch|be put) (?:in)?to (?:sleep|standby)(?: mode)?$|^sleep$/i, 'put the computer to sleep'], [/^(?:be )?(?:shut|turned?|switched?|powered?) (?:itself )?(?:off|down)$|^(?:go|power) (?:off|down)$|^shut ?down$/i, 'shut down the computer'], [/^(?:be )?(?:restart|reboot)(?:ed)?$/i, 'restart the computer']];

/** "The computer can go to sleep" as an order; everything else stays as it is. */
function asOrder(p) {
  const may = MAY.exec(String(p).trim());
  if (!may) return p;
  const own = SELF.find(([re]) => re.test(may[1]))?.[1];
  return own || (DOWN.test(may[1]) ? may[1] : p);
}
const LOCKS = new RegExp(`^(?:please )?lock (?:${PC}|(?:the|my) screen)(?: (?:now|please|again|then))*$`, 'i');
const switchesOff = (p) => DOWN.test(String(p).trim().replace(/[.!\s]+$/, ''));

const CLOSES = /^(?:close|quit|exit|end|kill|shut(?: down)?)(?: (?:all (?:of )?)?)? ?(.+)$/i, EMPTIES = /^(?:empty|clear out|wipe|format)\b (.+)$/i, DELETES = /^(?:delete|remove|erase|get rid of|throw (?:away|out)|bin|trash|uninstall|eject)\b (.+)$/i;
const DULL = new Set(['the', 'my', 'our', 'all', 'and', 'that', 'this', 'from', 'with', 'into', 'then', 'window', 'windows', 'program', 'app', 'file', 'files', 'folder', 'everything', 'both', 'please', 'again', 'down', 'them', 'there', 'here', 'for', 'old']);
const words = (s) => (String(s).toLowerCase().match(/[\p{L}\d]{3,}/gu) || []).filter((w) => !DULL.has(w)).map((w) => w.replace(/(?:ies|es|s)$/, ''));
/** What a program holds, by the words that people use for it. */
const HOLDS = [[/\bword\b/i, /\b(?:word|document|letter|report|essay|docx?|text|pdf)\b/i], [/\bexcel\b/i, /\b(?:excel|(?:spread)?sheets?|workbooks?|budget|tables?|xlsx?|csv|figures|numbers|pdf)\b/i], [/\bpower ?point\b/i, /\b(?:power ?point|slides?|presentations?|deck|pptx?|pdf)\b/i],
  [/\b(?:outlook|mail)\b/i, /\b(?:outlook|e?-?mails?|inbox|messages?|calendar)\b/i], [/\b(?:chrome|edge|firefox|browser|brave|opera)\b/i, /\b(?:chrome|edge|firefox|browser|tabs?|pages?|sites?|download(?:s|ed)?|form)\b/i], [/\b(?:paint|photoshop|gimp|photos)\b/i, /\b(?:paint|photoshop|gimp|photos?|pictures?|images?|drawings?)\b/i], [/\bnotepad\b/i, /\b(?:notepad|notes?|text)\b/i]];
const PROGRAM = /\b(?:word|excel|power ?point|outlook|chrome|edge|firefox|brave|opera|paint|photoshop|gimp|notepad|spotify|discord|slack|teams|zoom|blender|onenote|steam|vlc)\b/gi;
/** Work that leaves something in a program open until it is over. */
const KEEPS = /\b(?:save|export|print|copy|store|send|back ?up|finish|type|paste|write|fill|convert|turn|make|put|add|sort|format|update|rename|share|e?-?mail|upload|save as)\b/i;
const FOLDERS = /\b(?:downloads|desktop|documents|pictures|music|videos) ?(?:folder)?\b|\bfolders?\b/i;

/** @returns { all } for what switches the computer off, { what, how } for what closes, empties or deletes, or null */
function ending(text) {
  const p = String(text || '').split('\n')[0].trim().replace(/[.!\s]+$/, '').replace(/^(?:(?:and|then|please|also|finally)[, ]+)+/i, '');
  if (switchesOff(p)) return { all: true };
  if (LOCKS.test(p)) return { lock: true };
  for (const [how, re] of [['close', CLOSES], ['empty', EMPTIES], ['delete', DELETES]]) { const m = re.exec(p); if (m && !(how === 'close' && /^(?:call|to)\b/i.test(m[1]))) return { how, what: m[1] }; }
  return null;
}

/** Whether what an earlier part is at is what the ending would take away. Only what plainly is somewhere else goes on beside it. */
function touches(before, { how, what, all, lock }) {
  if (all) return true;
  if (lock) return ['hands', 'front', ''].includes(before.kind); // behind a locked screen only the mouse has to stop, and nobody wants to leave it open for a search
  const text = String(before.text || '').split('\n')[0], lean = /^(?:it|them|that|this|those|these|everything|all(?: of (?:it|them))?|both)\b/i.test(what);
  if (lean) return true;
  const mine = words(what), shared = words(text).some((w) => mine.includes(w));
  if (shared) return true;
  if (how === 'close') {
    const held = HOLDS.find(([name]) => name.test(what))?.[1];
    if (held?.test(text)) return !['web', 'think'].includes(before.kind) || KEEPS.test(text);
    if (['web', 'think'].includes(before.kind) || /^craft\b/.test(before.kind || '')) return false;
    if (text.match(PROGRAM) || FOLDERS.test(text)) return false; // another program, or files that no program holds
    return before.kind === 'now' ? KEEPS.test(text) : true;
  }
  if (/\b(?:recycle )?bin\b|\btrash\b/i.test(what)) return /\b(?:delete|remove|restore|bin|trash|throw|clean|tidy|get back|recover)\b/i.test(text);
  return false;
}

/**
 * Gives every part that ends something the parts it has to wait for. One that this PC does at once, but after work that takes
 * its time, becomes a job in line: `local` says that it needs no mouse.
 * @param parts [{ n, kind, text, after }], changed in place  @param others parts before them that are under way already
 * @returns the numbers of those that are ordered now and leave no doubt
 */
function last(parts, others = []) {
  const sure = [];
  parts.forEach((p, i) => {
    const end = ending(p.text);
    if (!end) return;
    p.text = p.text.replace(/,? (?:after (?:that|this)|afterwards|then)$/i, '');
    const before = [...others, ...parts.slice(0, i)], waits = before.filter((b) => p.after.includes(b.n) || touches(b, end)).map((b) => b.n);
    p.after = [...new Set([...p.after, ...waits])];
    const work = p.after.some((n) => { const b = before.find((x) => x.n === n); return !b || b.kind !== 'now' || b.local; });
    // Who switches the computer off asks first, and that question has a place of its own in the line.
    if ((p.kind === 'now' && work) || (end.all && p.kind !== 'now' && before.length)) Object.assign(p, { kind: 'hands', local: true });
    if (p.local) sure.push(p.n);
  });
  return sure;
}

module.exports = { asOrder, switchesOff, ending, touches, last };
