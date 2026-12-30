'use strict';
// Essays and papers: how a good one comes about, in a few lines that go along only with such a wish, and two commands that
// write references out exactly, so that the model need not know the commas of three styles by heart. What code can check
// of the finished paper is in ../office/essay.js and runs by itself before `done`.
const { cite, inText, inOrder, HEADING, STYLES, PAPER } = require('../office/essay');
const { toRich } = require('../markup');

const FIELDS = new Set(['type', 'author', 'title', 'container', 'editor', 'edition', 'volume', 'number', 'publisher', 'place', 'date', 'pages', 'doi', 'url', 'accessed']);
/** The lines are for writing one, with its sources. Looking one over or doing something to it on the page needs none of them. */
const WRITES = /\b(?:writ\w+|draft\w*|start|begin|finish|continue|expand|extend|longer|outline|do|help|need|cit(?:e|ed|ing|ations?)|sources?|references?|quot\w+|mla|apa|chicago|research|argu\w+|\d+[ -]?(?:words?|pages?))\b/i;
const shelves = new WeakMap(); // the job, by its trail -> { style, lines }

function shelve(agent, style, line) {
  const shelf = shelves.get(agent.trail) || { lines: [] };
  shelf.style = style;
  if (!shelf.lines.includes(line)) shelf.lines.push(line);
  shelves.set(agent.trail, shelf);
}
const BY_FIELDS = /^\S+\s+[^|]*?\b(?:author|title|container|url|doi)=/i;

const pack = (module.exports = {
  byNumber: null, // `cite DOI | STYLE`, from ./scholar.js
  order: 68,
  when: { test: (text) => PAPER.test(text) && WRITES.test(text) },
  section: `# Essays and papers
- Kind, length and style as asked; else a sensible one for the task (MLA for literature, APA for social science, Chicago for history), and say which. Settle the claim and an outline with words per section first (\`note\`).
- Sources: open and \`read\` each one you cite. Never one you have not opened, never a made-up author, page or quotation. Quote word for word from what you read; give a page only if you saw it.
- \`write\` section by section into the same document, each once, headings only where the kind has them. It is compared by itself, no need to read it back. A claim, its evidence, what follows from it; the counter-argument taken seriously.
- Their own voice: go by what they have written or told you. Leave what only they can know to them and say so.
- \`cite STYLE author=Last, First; ...\` for each source: \`cite mla author=Baron, Naomi S. & Lee, Ann; title=...; container=Journal, site or book it is in; editor=; edition=; volume=; number=; publisher=; date=2013-01-15; pages=; doi=; url=; accessed=\`. STYLE: ${Object.keys(STYLES).join(', ')}. A group has no comma. What \`reference\` has found is noted by itself. At the end, on a new page (key ctrl+enter), \`citelist\` writes the finished list with its heading.
- Length, citations against list, quotations and leftovers are checked before \`done\`.`,
  ops: {
    cite: {
      quiet: true,
      parse: (rest) => {
        if (pack.byNumber && !BY_FIELDS.test(rest.trim())) return pack.byNumber.parse(rest);
        const m = /^(\S+?):?\s+([^]+)$/.exec(rest.trim()), style = m?.[1].toLowerCase();
        if (!STYLES[style]) throw new Error(`cite needs a style first: ${Object.keys(STYLES).join(', ')}`);
        const fields = {};
        // A semicolon in a title is no new field: only a known name with = behind it is.
        for (const piece of m[2].split(new RegExp(`;?\\s*(?<![\\w?&])(?=(?:${[...FIELDS].join('|')})=)`, 'i'))) {
          const f = /^(\w+)=([^]*)$/.exec(piece.trim());
          if (f && f[2].trim()) fields[f[1].toLowerCase()] = f[2].trim().replace(/;$/, '').trim();
        }
        for (const who of ['author', 'editor']) if (fields[who]) fields[who] = fields[who].replace(/ & (?=[^,;&]+, )/g, '; ');
        return { style, fields, line: cite(style, fields) };
      },
      describe: (cmd) => (cmd.fields ? `Noting ${cmd.fields.title.slice(0, 40)} as a source` : pack.byNumber.describe(cmd)),
      run: async (agent, cmd, { batch, signal }) => {
        if (!cmd.fields) return pack.byNumber.run(agent, cmd, { batch, signal });
        const { style, fields, line } = cmd;
        shelve(agent, style, line);
        batch.notes.push(`In the text: ${inText(style, fields)}`);
      },
    },
    citelist: {
      hands: true,
      keys: true,
      parse: () => ({}),
      describe: () => 'Writing the list of sources',
      run: async (agent, _, { signal }) => {
        const shelf = shelves.get(agent.trail);
        if (!shelf) throw new Error('no source has been noted with cite yet');
        const source = `# ${shelf.lines.length === 1 && shelf.style === 'mla' ? 'Work Cited' : HEADING[shelf.style] || 'References'}\n${inOrder(shelf.lines).join('\n')}`;
        await agent.insert({ ...toRich(source), source, sure: true }, signal);
      },
    },
  },
});
Object.assign(pack, { shelves, shelve });
