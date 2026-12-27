'use strict';
// Lets the model look something up in the user's own documents, without opening
// one after the other on the screen. The search is in ../library.
const { wrap, mayOpen, place } = require('../library/ask');
const { reference, currentFile } = require('../library/scope');
const { Aborted } = require('../input');

// Numbered choices are private to one agent and its latest search. Never put
// document passages on the agent, where they could survive into another job.
let searches = new WeakMap();

const FITS = /\b(?:my|our) (?:[\w-]+ ){0,3}(?:files?|documents?|docs|papers|paperwork|notes|pdfs?|lease|contract|agreement|policy|warranty|manual|handbook|invoices?|receipts?|resume|cv|statement|minutes|payslip|letters?|recipes?|passport|insurance|(?:\w+ )?bills?|tax (?:return|papers))\b|\b(?:last|latest|newest) (?:[\w-]+ )?(?:bill|statement|invoice|contract|payslip|minutes|proposal|report|budget|version|draft)\b|\b(?:the|that) (?:contract|lease|agreement|policy|warranty|document|file|pdf|spreadsheet|presentation|report|letter|invoice|proposal|budget|minutes) (?:with|for|from|about|on|i)\b|\bfrom (?:the |my |our )?(?:\S+ ){0,4}(?:files|documents|notes|papers)\b|\baccording to (?:my|our|the)\b|\bwhat (?:did|does|has) (?:the|my|our|[A-Z]\w+) (?:\w+ )?(?:say|said|write|tell|want|offer|agree|promise|quote)\b|\b(?:find|look) (?:it |that )?(?:up |out )?in (?:my|our) \w+\b/i;

const pack = (module.exports = {
  library: null, // { library, on(), open(file), reveal(file), about(passages) }, from ../parts/library
  forget(agent) {
    if (agent) searches.delete(agent);
    else searches = new WeakMap();
  },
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
        if (!l.on()) {
          searches.delete(agent);
          throw new Error('The user has switched file search off.');
        }
        if (signal?.aborted) throw new Aborted();
        const opening = cmd.open != null;
        const search = opening ? searches.get(agent) : { owner: l, choices: [] };
        const check = () => {
          if (signal?.aborted) throw new Aborted();
          if (!l.on() || l !== pack.library || searches.get(agent) !== search) throw new Error('File search changed. Look for the document again.');
        };
        if (opening) {
          const p = search?.owner === l && search.choices[cmd.open - 1];
          if (!p) throw new Error('look for it first with docs QUESTION');
          const file = await currentFile(l.library, p);
          check();
          if (!file) {
            searches.delete(agent);
            l.about?.([]);
            throw new Error('That document moved or is no longer available. Look for it again.');
          }
          if (!mayOpen(file)) {
            await l.reveal(file);
            check();
            return void batch.notes.push(`${p.name} is a saved web page, which you do not open yourself; it is shown in its folder instead.`);
          }
          await l.open(file);
          batch.opened = batch.touched = true;
          await agent.settle({ quiet: 160, max: 5000, expectChange: true }, signal);
          check();
          return void batch.notes.push(`Opened ${place(p)}.`);
        }
        searches.set(agent, search);
        l.about?.([]);
        const found = await l.library.search(cmd.question, { quoting: true });
        check();
        if (!found.length) return void batch.notes.push(`Nothing in their documents has words like these${l.library.status.state === 'idle' ? '' : ', but not all of them have been read yet'}. Try others once, or say so.`);
        const text = wrap(cmd.question, found, (p) => search.choices.push(reference(p)));
        l.about?.(search.choices);
        batch.notes.push(`${text}\n${found[0].covers < 0.5 ? 'None of these fits well, so do not take them for the answer unless they are.' : ''}`);
      },
    },
  },
});
