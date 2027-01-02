'use strict';
// A mail that somebody has written themselves, as it stands in the window in front, and the file that it promises and does
// not have: which one that may be is seen by the names in the folders where such files lie. Nothing is opened or attached.
const fs = require('fs');
const os = require('os');
const path = require('path');

const COMPOSING = /\b(?:message \(|nachricht \(|outlook|gmail|thunderbird|mail|compose)\b/i;
const FILE = /[^\s\\/:*?"<>|,;]{1,80}\.(?:pdf|docx?|xlsx?|pptx?|csv|txt|zip|png|jpe?g|heic|odt|ods|odp|rtf|pages|key|numbers|ics|eml|msg|mp[34]|mov)\b/gi;
const PROMISES = /\b(?:attach\w*|enclosed|im anhang|angeh[äa]ngt|anbei|ci-joint|pi[èe]ce jointe|adjunt[oa]s?|in allegato|em anexo)\b/i;
const DULL = new Set('attached attachment attachments enclosed find please here this that with your from have been file files document documents the and for you will which hello dear kind regards best also our are was anbei anhang angehängt finden ihnen senden sende bitte eine einen mein meine das die der den und mit'.split(' '));
const words = (s) => (s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').match(/[\p{L}\d]{3,}/gu) || []).filter((w) => !DULL.has(w));
const alike = (a, b) => a === b || (a.length > 4 && b.length > 4 && (a.startsWith(b.slice(0, 5)) || b.startsWith(a.slice(0, 5))));
const MOST = 400, OLD = 120 * 864e5;

/** What of the window in front is a mail: the boxes To and Subject, the text, and how many files hang on it. Null for no mail. */
function letter({ title = '', text = '', items = [] }) {
  if (!COMPOSING.test(title) || !text.trim()) return null;
  const box = (re) => items.find((i) => re.test(String(i.name || '').trim()) && String(i.value || '').trim())?.value.trim() || null;
  const body = items.filter((i) => /^(?:message|body|page 1 content|nachricht)/i.test(String(i.name || '')) && i.value).map((i) => i.value).join('\n') || text;
  const hung = items.filter((i) => /attachment|anlage|anhang/i.test(String(i.name || '')) && FILE.test(String(i.name || ''))).length;
  FILE.lastIndex = 0;
  return { to: box(/^(?:to|an|recipients?|à|para|a)\b/i), subject: box(/^(?:subject|betreff|objet|asunto|oggetto|assunto)\b/i), text: body, files: hung || (text.match(FILE) || []).length };
}

/** The file whose name says what the mail promises. @returns { name, folder } or null, also when two fit alike */
function likely(text, { dirs = ['Downloads', 'Desktop', 'Documents'].map((d) => path.join(os.homedir(), d)), now = Date.now() } = {}) {
  const line = text.split(/(?<=[.!?])\s+|\n/).filter((l) => PROMISES.test(l)).join(' '), want = [...new Set(words(line))];
  if (!want.length) return null;
  const found = [];
  for (const dir of dirs) {
    let names = [];
    try { names = fs.readdirSync(dir).slice(0, 5000); } catch { continue; }
    for (const name of names) {
      if (!new RegExp(FILE.source + '$', 'i').test(name.replace(/\s/g, '_'))) continue;
      const own = words(name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ')), hits = own.filter((w) => want.some((x) => alike(x, w))).length;
      if (!hits || hits * 2 < own.filter((w) => /\p{L}/u.test(w)).length) continue;
      if (found.length < MOST) found.push({ name, dir, hits });
    }
  }
  const best = Math.max(0, ...found.map((f) => f.hits)), top = found.filter((f) => f.hits === best).map((f) => { try { return { ...f, at: fs.statSync(path.join(f.dir, f.name)).mtimeMs }; } catch { return null; } }).filter((f) => f && now - f.at < OLD).sort((a, b) => b.at - a.at);
  if (!top.length || (top.length > 1 && top[0].at - top[1].at < 60e3)) return null;
  return { name: top[0].name, folder: path.basename(top[0].dir) };
}

module.exports = { letter, likely };
