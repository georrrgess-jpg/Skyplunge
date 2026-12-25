'use strict';
// "Open the budget spreadsheet": finds the user's own documents by name.
const fs = require('fs');
const path = require('path');

// Only documents. Nothing here can run code when it is opened.
const DOCUMENT = /\.(?:docx?|rtf|odt|xlsx?|csv|tsv|ods|pptx?|odp|pdf|txt|md|png|jpe?g|gif|webp|heic|mp4|mov|mp3|wav|json|xml|ya?ml|log|one|vsdx)$/i;
const KINDS = [
  [/\b(?:spread ?sheets?|excel|workbook|sheet)\b/gi, /\.(?:xlsx?|csv|tsv|ods)$/i],
  [/\b(?:word|documents?|docs?|letter)\b/gi, /\.(?:docx?|rtf|odt|pdf|txt|md)$/i],
  [/\b(?:power ?points?|presentations?|slides?|deck)\b/gi, /\.(?:pptx?|odp|pdf)$/i],
  [/\bpdfs?\b/gi, /\.pdf$/i],
  [/\b(?:pictures?|photos?|images?|screen ?shots?)\b/gi, /\.(?:png|jpe?g|gif|webp|heic)$/i],
];
const SKIP = /^(?:node_modules|\..*|\$.*|AppData|__pycache__|venv|dist|build)$/i;
const words = (s) => s.toLowerCase().replace(/([a-z])(\d)|(\d)([a-z])/g, '$1$3 $2$4').split(/[^\p{L}\p{N}]+/u).filter(Boolean);

class Files {
  /** @param roots () => folders to look in */
  constructor(roots) {
    this.roots = roots;
  }

  /** @param also other endings than those of documents, such as those of zip files */
  async list({ depth = 4, most = 6000, within = 1800, also = null } = {}) {
    const end = Date.now() + within;
    const out = [], seen = new Set();
    let level = [...new Set(this.roots())].map((dir) => ({ dir, left: depth }));
    while (level.length && out.length < most && Date.now() < end) {
      const next = [];
      await Promise.all(
        level.slice(0, 400).map(async ({ dir, left }) => {
          if (seen.has(dir)) return;
          seen.add(dir);
          const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
          for (const e of entries) {
            if (e.isDirectory()) left > 1 && !SKIP.test(e.name) && next.push({ dir: path.join(dir, e.name), left: left - 1 });
            else if ((DOCUMENT.test(e.name) || also?.test(e.name)) && !e.name.startsWith('~$')) out.push(path.join(dir, e.name));
          }
        }),
      );
      level = next;
    }
    return out;
  }

  /** @returns the matching files, best first and then newest: [{ file, score, time }] */
  async find(name, { also = null } = {}) {
    const q = name.trim().replace(/^["']|["']$/g, '');
    const all = await this.list({ also });
    let bare = q, kind = null;
    for (const [re, ext] of KINDS) if (re.test(q)) [bare, kind] = [bare.replace(re, ' '), kind || ext];
    const wanted = words(bare.replace(/\b(?:the|my|a|an|file|called|named|latest|newest|last|most recent|from|for|of|in)\b/gi, ' '));
    const exact = q.toLowerCase();
    const hits = [];
    for (const file of all) {
      const base = path.basename(file).toLowerCase();
      if (base === exact || base.replace(/\.\w+$/, '') === exact) {
        hits.push({ file, score: 3 });
        continue;
      }
      if (kind && !kind.test(base)) continue;
      const has = words(base);
      if (wanted.length ? wanted.every((w) => has.some((h) => h === w || (w.length > 3 && h.startsWith(w)))) : kind) hits.push({ file, score: wanted.length && wanted.every((w) => has.includes(w)) ? 2 : 1 });
    }
    const top = hits.sort((a, b) => b.score - a.score).slice(0, 200);
    await Promise.all(top.map(async (h) => (h.time = (await fs.promises.stat(h.file).catch(() => null))?.mtimeMs || 0)));
    return top.sort((a, b) => b.score - a.score || b.time - a.time);
  }
}

module.exports = { Files, DOCUMENT };
