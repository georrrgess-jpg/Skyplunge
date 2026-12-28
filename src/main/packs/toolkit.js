'use strict';
// Changes PDFs, pictures, spreadsheets and zips in one line, where the mouse would need a program that few people have.
// The work is in ../toolkit, and ../parts/toolkit.js connects it. What is said in a whole sentence never gets here.
const pages = require('../toolkit/pages');

const ACTS = 'edit|straighten|searchable|merge|split|keep|drop|turn|order|stamp|convert|resize|smaller|unzip|same|biggest|tidy';
const TYPES = { jpg: 'jpg', jpeg: 'jpg', png: 'png', webp: 'webp', pdf: 'pdf', txt: 'txt', text: 'txt', docx: 'docx', word: 'docx', xlsx: 'xlsx', excel: 'xlsx', csv: 'csv' };
const need = (v, how) => {
  if (!v) throw new Error(how);
  return v;
};

/** "split a.pdf => 3" to { act, files, wish } */
function parse(rest) {
  const m = new RegExp(`^(${ACTS})\\b\\s*(.*)$`, 'is').exec(rest.trim());
  if (!m) throw new Error(`kit knows ${ACTS.replace(/\|/g, ', ')}`);
  const act = m[1].toLowerCase(), [said, how = ''] = m[2].split(/\s*=>\s*/).map((s) => s.trim());
  if (!said && !/^(?:same|biggest)$/.test(act)) throw new Error(`write which files: kit ${act} Downloads\\a.pdf`);
  const make = {
    merge: () => ({ do: 'merge', name: how.replace(/\.pdf$/i, '') }),
    split: () => (/^(?:at|before) /i.test(how) ? { do: 'split', at: need(pages.read(how.replace(/^\w+ (?:pages? )?/i, '')), 'split takes pages for each part, or "at 5,9"') } : { do: 'split', every: Number(/\d+/.exec(how)?.[0] || 1) }),
    keep: () => ({ do: 'keep', spec: need(pages.read(how), 'which pages? => 2-4,7 or => last') }),
    drop: () => ({ do: 'drop', spec: need(pages.read(how), 'which pages? => 2-4,7 or => last') }),
    turn: () => {
      const which = how.replace(/\b(?:left|right|\d+ ?deg\w*|180|270|90|upside down)\b/gi, '').trim();
      return { do: 'turn', by: /left|270/i.test(how) ? 270 : /180|upside/i.test(how) ? 180 : 90, ...(which ? { spec: need(pages.read(which), 'turn takes left, right or 180, with pages before it: => 2-4 left') } : {}) };
    },
    order: () => ({ do: 'order', spec: /^revers/i.test(how) ? 'reverse' : need(pages.read(how), 'the pages as they shall be: => 3,1,2 or => reverse') }),
    stamp: () => ({ do: 'stamp', ...(/^(?:page )?numbers?$|^$/i.test(how) ? {} : { across: how.replace(/^"|"$/g, '').slice(0, 60) }) }),
    convert: () => ({ do: 'convert', to: need(TYPES[how.toLowerCase().replace(/^\./, '')], `convert to ${Object.keys(TYPES).join(', ')}`) }),
    resize: () => {
      const two = /^(\d{2,5}) ?[x×] ?(\d{2,5})/i.exec(how), part = /^(\d{1,3}) ?%/.exec(how), one = /^(\d{2,5})/.exec(how);
      return { do: 'resize', ...(two ? { width: +two[1], height: +two[2] } : part ? { scale: part[1] / 100 } : { most: +need(one, 'how large? => 1200px, => 50% or => 800x600')[1] }) };
    },
    smaller: () => {
      const s = /^(?:under )?(\d+(?:\.\d+)?) ?(k|m)b?/i.exec(how);
      return { do: 'smaller', under: s ? Math.round(s[1] * (/k/i.test(s[2]) ? 1024 : 1 << 20)) : 0 };
    },
    unzip: () => ({ do: 'unzip' }), edit: () => ({ do: 'edit', how: how.slice(0, 200) }), straighten: () => ({ do: 'straighten' }), searchable: () => ({ do: 'searchable' }), same: () => ({ do: 'twins' }), biggest: () => ({ do: 'room' }), tidy: () => ({ do: 'tidy', by: /month|date/i.test(how) ? 'month' : /kind|type/i.test(how) ? 'kind' : '' }),
  };
  return { act, files: said.replace(/^selected$/i, 'selected').replace(/^made$/i, 'made'), wish: make[act]() };
}

/** "convert" is several things: it depends on what the files are. */
function settle({ files, wish }) {
  if (wish.do === 'merge' && files.split('|').every((f) => /\.(?:csv|tsv|xls[xm])\s*$/i.test(f))) return { ...wish, do: 'gather' };
  if (wish.do !== 'convert') return wish;
  const { to } = wish, first = files.split('|')[0].trim(), pdf = /\.pdf$/i.test(first);
  if (to === 'pdf') return { do: 'topdf' };
  if (to === 'txt') return { do: 'text' };
  if (to === 'docx') return { do: 'toword' };
  if (to === 'xlsx' || to === 'csv') return pdf ? { do: 'tables', to } : { do: 'sheet', to };
  return pdf ? { do: 'topics', to } : wish;
}

const pack = (module.exports = {
  tools: null, // (wish, files, { signal, ask }) => what came of it, from ../parts/toolkit
  order: 64.5,
  when: /\bpdfs?\b|\b(?:un-?zip|duplicate (?:files?|photos|pictures|documents)|(?:fill|tak)ing up|disk space|heic|webp)\b|\b(?:compress|resize|convert|rotate|merge|combine|shrink|smaller|crop) (?:\S+ ){0,5}(?:files?|photos?|pictures?|images?|scans?|jpe?gs?|pngs?|csv|xlsx)\b|\b(?:tidy|organi[sz]e|sort)(?: \S+){1,4} (?:folders?|downloads|desktop|kind)\b|\.(?:heic|webp|csv|zip)\b/i,
  section: `# File tools
\`kit\` changes files on this PC, no program or website needed. The result goes beside the original, which stays.
kit merge FILES => NAME   into one PDF, or tables into one Excel file
kit split FILE => 3   pages each; or => at 5,9
kit keep FILE => 2-4,last   also drop; order => 3,1,2; turn => 2-4 left; stamp => page numbers or DRAFT
kit convert FILES => jpg   png webp pdf txt xlsx csv docx; Office files to pdf; from a PDF: its pages, text, tables or a Word document
kit resize FILES => 1200px or 50%. kit smaller FILES => 2mb
kit straighten FILE, kit searchable FILE: crooked scans, words of scans in a PDF
kit edit FILE => sign, or black out my address, or change Monday to Friday, or nothing: opens a PDF in Bob's window, where they look and decide
kit unzip FILES. kit same FOLDER: duplicates. kit biggest FOLDER. kit tidy FOLDER: into folders by kind, or => month
FILES: Downloads\\a.pdf | b.pdf or *.jpg, \`selected\` in File Explorer, \`made\` by the last one.`,
  ops: {
    kit: {
      quiet: true,
      words: true,
      lasting: ({ act }) => !/^(?:same|biggest)$/.test(act),
      parse,
      describe: ({ act }) => ({ straighten: 'Laying a scan straight', searchable: 'Reading a scan', merge: 'Putting files together', split: 'Splitting a PDF', convert: 'Converting', resize: 'Changing the size', smaller: 'Making it smaller', unzip: 'Unpacking', same: 'Comparing files', tidy: 'Tidying', biggest: 'Measuring your files' })[act] || 'Changing a PDF',
      run: async (agent, cmd, { batch, signal }) => {
        if (!pack.tools) throw new Error('that is not possible here');
        agent.tried++;
        let refused = null;
        const mode = agent.settings.get('approval'), ask = async (q) => {
          if (mode === 'never') return true;
          const { yes, why } = await agent.consent(q, batch.going);
          if (!yes) refused = [q, why];
          return yes;
        };
        const said = await pack.tools(settle(cmd), cmd.files, { signal, ask, check: mode === 'always' ? (names) => ask(`${pack.ops.kit.describe(cmd)}: ${names}? The original stays.`) : null });
        if (signal.aborted) return;
        if (refused) return void batch.deny(...refused);
        batch.notes.push(said);
      },
    },
  },
  settle,
});
