'use strict';
// Lets the model look something up in the user's own documents, without opening
// one after the other on the screen. The search is in ../library.
const { wrap, mayOpen, place } = require('../library/ask');

const FITS = /\b(?:my|our) (?:[\w-]+ ){0,3}(?:files?|documents?|docs|papers|paperwork|notes|pdfs?|lease|contract|agreement|policy|warranty|manual|handbook|invoices?|receipts?|resume|cv|statement|minutes|payslip|letters?|recipes?|passport|insurance|(?:\w+ )?bills?|tax (?:return|papers))\b|\b(?:last|latest|newest) (?:[\w-]+ )?(?:bill|statement|invoice|contract|payslip|minutes|proposal|report|budget|version|draft)\b|\b(?:the|that) (?:contract|lease|agreement|policy|warranty|document|file|pdf|spreadsheet|presentation|report|letter|invoice|proposal|budget|minutes) (?:with|for|from|about|on|i)\b|\bfrom (?:the |my |our )?(?:\S+ ){0,4}(?:files|documents|notes|papers)\b|\baccording to (?:my|our|the)\b|\bwhat (?:did|does|has) (?:the|my|our|[A-Z]\w+) (?:\w+ )?(?:say|said|write|tell|want|offer|agree|promise|quote)\b|\b(?:find|look) (?:it |that )?(?:up |out )?in (?:my|our) \w+\b/i;

const pack = (module.exports = {
  library: null, // { library, on(), open(file), reveal(file), about(passages) }, from ../parts/library
  order: 62,
  when: { test: (text) => pack.library?.on() !== false && FITS.test(text) }, // nothing of it when it is switched off
  section: `docs QUESTION          the passages of the user's own documents (Word, PDF, sheets, slides, mails, notes) that answer it, with their sources, without opening anything. Use their key words and other words for the same; “the latest”, “from last week” and “the spreadsheet” count too. End the call there. Name the document in your answer. docs open 1 opens the first of them`,
  ops: {
    docs: {
      quiet: true,
      words: true,
      parse: (rest) => {
        const q = rest.trim().replace(/^["“](.*)["”]$/, '$1');
        if (!q) throw new Error('docs needs a question');
        const open = /^open (?:no\.? ?|#)?(\d)$/i.exec(q);
        return open ? { open: Number(open[1]) } : { question: q };
      },
      describe: (cmd) => (cmd.open ? 'Opening the document' : 'Looking in your files'),
      run: async (agent, cmd, { batch, signal }) => {
        const { library: l } = pack;
        if (!l) throw new Error('that is not possible here');
        if (!l.on()) throw new Error('the user has switched the search in their files off; use file NAME to open one, or ask');
        if (cmd.open) {
          const p = agent.docsFound?.[cmd.open - 1];
          if (!p) throw new Error('look for it first with docs QUESTION');
          if (!mayOpen(p.path)) {
            l.reveal(p.path);
            return void batch.notes.push(`${p.name} is a saved web page, which you do not open yourself; it is shown in its folder instead.`);
          }
          await l.open(p.path);
          batch.opened = batch.touched = true;
          await agent.settle({ quiet: 160, max: 5000, expectChange: true }, signal);
          return void batch.notes.push(`Opened ${place(p)}.`);
        }
        const found = await l.library.search(cmd.question);
        agent.docsFound = found;
        if (!found.length) return void batch.notes.push(`Nothing in their documents has words like these${l.library.status.state === 'idle' ? '' : ', but not all of them have been read yet'}. Try others once, or say so.`);
        l.about?.(found);
        batch.notes.push(`${wrap(cmd.question, found)}\n${found[0].covers < 0.5 ? 'None of these fits well, so do not take them for the answer unless they are.' : ''}`);
      },
    },
  },
});
