'use strict';
// Who gets what is being written, as far as the window says so: the "To" line of a mail, or the name on the box of a chat.
// It is only looked for when there is a greeting with a name in it to compare.
const TO = /^(?:to|an|à|para|a|aan|do|till|til)(?:\s*(?:recipients?|field))?\s*:?$/i, OTHER = /^(?:cc|bcc|from|subject|von|betreff|kopie|send|senden|show|hide|attach|insert|search)\b/i;
const ADDRESS = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/u;

/** "Paula Winter <paula@example.com>; Tom" as people. */
function peopleIn(line) {
  return String(line || '').split(/[;\n]|,(?=[^,]*@|[^,]*;|\s*\p{Lu}[\p{L}'’-]+\s+\p{Lu})/u).map((s) => {
    const address = ADDRESS.exec(s)?.[0] || '', name = s.replace(/<[^>]*>|\([^)]*\)/g, ' ').replace(ADDRESS, ' ').replace(/["\u200b-\u200f]/g, '').replace(/\s+/g, ' ').trim();
    return { name: /\p{L}{2}/u.test(name) ? name.slice(0, 80) : '', address };
  }).filter((p) => p.name || p.address).slice(0, 12);
}

/** @param items of an outline: [{ name, value, type, x, y, w, h }] */
function fromMail(items) {
  const line = items.find((i) => TO.test(i.name?.trim() || '') || /^(?:to|an)\b.{0,12}\b(?:recipients?|field|feld)$/i.test(i.name || ''));
  if (!line) return [];
  const own = peopleIn(line.value).filter((p) => p.address || / /.test(p.name));
  if (own.length) return own;
  // Each of them is a small thing of its own in that line.
  return items.filter((i) => i !== line && Math.abs(i.y - line.y) < Math.max(line.h, 24) && i.x >= line.x - line.w / 2 && !TO.test(i.name) && !OTHER.test(i.name) && i.name.length < 160 && (ADDRESS.test(i.name) || /^\p{Lu}[\p{L}'’.-]+(?:,? \p{Lu}[\p{L}'’.-]+){1,3}$/u.test(i.name))).flatMap((i) => peopleIn(i.name)).slice(0, 12);
}

/** "Message Paula Winter", as Slack, Teams and the others name their box. */
function fromChat(name) {
  const m = /^(?:message|write (?:a message )?to|type a message to|send a message to|reply to|nachricht an|chat with)\s+@?(\p{Lu}[\p{L}'’.-]+(?: \p{Lu}[\p{L}'’.-]+){0,3})\.*$/iu.exec(name || '');
  return m && !/^#/.test(m[1]) && /^\p{Lu}/u.test(m[1]) && !/\b(?:group|channel|team|everyone|general|chat)\b/i.test(m[1]) ? [{ name: m[1], address: '' }] : [];
}

/** @param at what context() has said about the field  @returns [{ name, address }], empty when it is not known */
async function receivers(ctx, at) {
  if (at.field === 'chat') return fromChat(at.name);
  if (at.field !== 'mail') return [];
  const o = await Promise.resolve(ctx.uia.outline?.(at.hwnd, { max: 160, patience: 900 })).catch(() => null);
  return o?.items ? fromMail(o.items) : [];
}

const FILE = /\.(?:pdf|docx?|xlsx?|pptx?|zip|png|jpe?g|csv|txt|odt|ics|heic|mp4|mov|msg)\b/i;
/** Whether something hangs on this mail: true, false, or null when the window doesn't tell. */
async function attached(ctx, at) {
  const o = await Promise.resolve(ctx.uia.outline?.(at.hwnd, { max: 300, patience: 900, words: true })).catch(() => null);
  if (!o?.items?.length) return null;
  const all = [...o.items, ...(o.words || [])];
  return all.some((i) => (FILE.test(i.name || '') && !/\.(?:com|org|net)\b/i.test(i.name)) || /\battachments?\b.{0,40}\d|\d+ ?(?:kb|mb)\b/i.test(i.name || ''));
}

module.exports = { peopleIn, fromMail, fromChat, receivers, attached };
