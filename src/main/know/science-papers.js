'use strict';
// Papers: Overleaf and TeXstudio, Zotero, Mendeley, EndNote, Google Scholar, PubMed; and sources in Word and Google Docs.
const { inBrowser } = require('./where');
const REFS = ['Add this paper', 'Find duplicates', 'Make a bibliography'], FIND = ['Find newer papers', 'Cite this paper', 'Summarize this abstract'];

const TEX = [
  [/\b(?:error|does ?n[o’']?t (?:compile|work)|won[’']?t compile|undefined|missing \$|runaway)\b/i, 'Error: only the first one counts, the rest often follows from it. "Undefined control sequence": a typo or a missing \\usepackage. "Missing $ inserted": a formula or a bare _ outside of $...$. "Runaway argument": a } is missing above. Mend one, compile again.'],
  [/\btables?\b/i, 'Table: `\\begin{table}[ht] \\centering \\caption{...} \\label{tab:a} \\begin{tabular}{lrr} \\toprule A & B & C \\\\ \\midrule ... \\\\ \\bottomrule \\end{tabular} \\end{table}` with \\usepackage{booktabs}.'],
  [/\b(?:figure|picture|image|photo|plot|logo)s?\b/i, 'Figure: put the file into the project, then `\\begin{figure}[ht] \\centering \\includegraphics[width=0.8\\linewidth]{name.pdf} \\caption{...} \\label{fig:a} \\end{figure}` with \\usepackage{graphicx}; in the text `Fig.~\\ref{fig:a}`.'],
  [/\b(?:cit(?:e|ation|ing|ations)|bibliography|references?|bibtex|bib file)\b/i, 'Sources: entries go into refs.bib, `\\cite{key}` in the text, `\\bibliographystyle{plain} \\bibliography{refs}` at the end. [?] means a wrong key: compare it. Take entries from the publisher or Zotero, never write one from memory.'],
  [/\b(?:equations?|formulas?|align|matrix)\b/i, 'Formula: `$...$` in the line, `\\begin{equation} ... \\label{eq:a} \\end{equation}` with a number; several lines: `\\begin{align} a &= b \\\\ c &= d \\end{align}` (amsmath). Refer with `\\eqref{eq:a}`.'],
  [/\bmargins?\b|\bdouble.?spac|\bline spacing|\bfont size\b/i, 'Look: `\\usepackage[margin=2.5cm]{geometry}`, `\\usepackage{setspace}` with `\\doublespacing`, size in `\\documentclass[12pt]{article}`. With a journal’s template leave all of that alone.'],
];

const programs = [
  {
    key: 'overleaf', page: /\bOverleaf, Online LaTeX Editor$|[-–|] Overleaf$|^Overleaf\b/i, said: /\boverleaf\b/i, ideas: ['Fix the errors', 'Make a table', 'Word count'],
    guide: 'Overleaf. The source is on the left, the PDF on the right. Write with `paste` at the cursor; ctrl+s compiles, and the symbol next to Recompile opens the log. It saves by itself and others may be writing in the same text: change only the part that was asked for, never paste the whole file back. ctrl+f finds, ctrl+z takes back. Deleting files and sharing: confirm.',
    more: [
      [/\bcomment\b|\bbold\b|\bitalic/i, 'ctrl+/ comments lines in and out, ctrl+b bold, ctrl+i italic.'],
      [/\bwhere\b|\bjump|\bgo to\b|\bfind\b/i, 'A double click in the PDF leads to its place in the source; the arrow between the two halves leads the other way.'],
    ],
    jobs: [
      ...TEX,
      [/\bupload|\badd (?:a |the )?file/i, 'Upload: press Upload above the list of files, then Select from your computer.'],
      [/\bdownload|\bpdf\b|\bzip\b/i, 'The PDF: the download symbol next to Recompile. The source as a zip: in the list of projects, the download symbol in its row.'],
      [/\bword count|\bhow many words|\bhow long\b/i, 'Word count: `menu Word Count` in the menu at the top left. It leaves out formulas and may count headings apart.'],
      [/\bhistory|\bearlier|\bversion|\brestore|\bwho (?:has )?(?:changed|wrote)/i, 'Earlier versions: press History; click a time on the right to see what changed. Restoring a file writes over the present one: confirm. Free plans go back 24 hours.'],
      [/\btrack|\breview|\bsuggest|\bcomment for/i, 'Comment: select the text, press Add comment. Tracking changes needs a paid plan of the project’s owner; it is switched on in Review.'],
      [/\bcompiler|\bxelatex|\blualatex|\bmain (?:file|document)|\btime ?out|\btoo long\b/i, 'Compiler and main document are in the menu at the top left or under Settings. "Compile timed out": big pictures are the usual reason; the arrow next to Recompile has a Draft mode without pictures.'],
    ],
  },
  {
    key: 'texstudio', exe: ['texstudio'], said: /\btex ?studio\b|\blatex\b(?! gloves?)/i, ideas: ['Fix the errors', 'Make a table', 'Add a figure'],
    guide: 'LaTeX. In TeXstudio f5 builds and shows the PDF, f6 only compiles, f7 only shows; the messages are at the bottom, a click on an error jumps to its line. Write with `paste` at the cursor and change only what was asked for. References and contents need two runs. Deleting files: confirm.',
    more: [[/\bcomment\b/i, 'ctrl+t comments the lines, ctrl+u takes that back.']],
    jobs: [...TEX, [/\bbibliography does|\bcitations? (?:are|is) (?:missing|not)|\[\?\]/i, 'Sources missing: f8 runs the bibliography, then f5 twice.']],
  },
  {
    key: 'zotero', exe: ['zotero'], page: /^Zotero(?:$| [-–|])|\| Zotero$/i, said: /\bzotero\b/i, ideas: REFS,
    guide: 'Zotero. Three columns: collections, papers, details. The surest way to add a paper is its number: press Add Item by Identifier (the magic wand), type DOI, ISBN, PMID or arXiv number, enter. Then look over title, authors, year and journal: the bibliography is only as good as these. Never make up what is missing; say it. Deleting items: confirm.',
    more: [[/\bcollection\b|\bfolder\b/i, 'A paper can be in several collections; taking it out of one (delete key) leaves it in My Library, Move Item to Trash does not (confirm).']],
    jobs: [
      [/\bbibliograph|\breference list|\bcite (?:this|these|it)|\bapa\b|\bmla\b|\bharvard\b/i, 'Bibliography: select the papers, right-click, Create Bibliography from Items, pick the style, Copy to Clipboard, OK. Quicker: ctrl+shift+c copies them in the style set under Settings, Export.'],
      [/\bword\b|\bgoogle docs?\b/i, 'In Word: the Zotero tab, Add/Edit Citation, type the author, enter twice; at the end Add/Edit Bibliography. In Google Docs: the Zotero menu that its browser connector adds. Another style: Document Preferences.'],
      [/\bbibtex|\boverleaf|\blatex|\bexport/i, 'BibTeX: right-click the collection, Export Collection, Format BibTeX, OK, save it as refs.bib next to the paper.'],
      [/\bduplicate/i, 'Duplicates: click Duplicate Items on the left, select a pair, compare, press Merge 2 items. PDFs, notes and tags of both stay.'],
      [/\bfull text\b|\b(?:find|get|download) .*\bpdfs?\b/i, 'PDFs: right-click the papers, Find Full Text (older: Find Available PDF). It takes only what is open or what the library has.'],
      [/\badd .*\bpdfs?\b|\bpdfs? (?:into|to)\b/i, 'A PDF of the user: `menu File > New Item > Store Copy of File` or drag it in; the details are looked up by themselves. If not: right-click, Retrieve Metadata.'],
      [/\bannotat|\bhighlights?\b|\bnotes?\b/i, 'Notes: a double click opens the PDF, highlights are made there; right-click the paper, Add Note from Annotations gathers them with page numbers.'],
      [/\bstyle\b|\bjournal format/i, 'A style that is missing: `menu Edit > Settings`, Cite, Get additional styles, search the journal.'],
      [/\bsync|\bother (?:computer|pc)|\bbackup/i, 'Sync: `menu Edit > Settings`, Sync, the user signs in; then the round arrow at the top right. Free storage for files is small, the entries themselves do not count.'],
    ],
  },
  {
    key: 'mendeley', exe: ['mendeley reference manager', 'mendeleydesktop'], page: /^Mendeley\b|[-–|] Mendeley$/i, said: /\bmendeley\b/i, ideas: REFS,
    guide: 'Mendeley Reference Manager. Add new, File(s) from computer takes in PDFs and looks up their details; without a PDF choose Add entry manually. Check title, authors, year and journal in the pane on the right before anything is cited: what was read from a PDF is often wrong. Never make up what is missing. Deleting: confirm.',
    jobs: [
      [/\bword\b|\bcite\b|\bbibliograph|\breference list/i, 'In Word: References tab, press Mendeley Cite (an add-in; install it from Office Add-ins after a confirm). Tick the paper, Insert Citation; under More, Insert Bibliography. The style is under Citation Style.'],
      [/\bbibtex|\boverleaf|\blatex|\bexport|\bzotero\b/i, 'Export: select the papers, `menu File > Export` and BibTeX (.bib). Zotero reads that file, too.'],
      [/\bhighlight|\bannotat|\bnotes?\b/i, 'Reading: a double click opens the PDF; select text for a highlight; the Notebook gathers notes from several papers.'],
    ],
  },
  {
    key: 'endnote', exe: ['endnote'], page: /^EndNote\b/i, said: /\bend ?note(?: (?:library|20|21|2025|style|online|web))\b|\b(?:in|with|to|from|into) EndNote\b/, ideas: REFS,
    guide: 'EndNote. ctrl+n makes a new reference; the type on top (Journal Article, Book) decides the fields. Authors stand one to a line as Surname, First name; an organisation ends with a comma. Check the fields before anything is cited, and never make up what is missing. Deleting references or a group: confirm.',
    jobs: [
      [/\bword\b|\binsert\b|\bbibliograph|\bstyle\b/i, 'In Word: the EndNote tab, Insert Citation, type author or year, Insert. Style is in the same tab; Update Citations and Bibliography mends what looks odd. Before handing in: Convert Citations and Bibliography, Convert to Plain Text, as a copy.'],
      [/\bimport|\bris\b|\bpubmed\b|\bscholar\b/i, 'Import: `menu File > Import > File`, Import Option: Reference Manager (RIS) for .ris, PubMed (NLM) for .nbib, Import.'],
      [/\bduplicate/i, 'Duplicates: `menu Library > Find Duplicates`, compare the two, Keep This Record (the other goes to the Trash: confirm).'],
      [/\bfull text\b|\bpdfs?\b/i, 'PDFs: select, `menu References > Find Full Text > Find Full Text`; one of the user: `menu References > File Attachments > Attach File`.'],
    ],
  },
  {
    key: 'scholar', page: /[-–] Google Scholar$|^Google Scholar$/i, said: /\bgoogle scholar\b|\b(?:on|in) scholar\b|\bpeer.?reviewed\b|\b(?:scholarly|academic|scientific) (?:articles?|papers?|sources?|studies|journals?|literature)\b|\bfind (?:me )?(?:\w+ )?(?:papers|studies) (?:on|about)\b/i, ideas: ['Only from the last 5 years', 'Cite this one', 'Who cites this paper?'],
    guide: 'Google Scholar. Search by address: https://scholar.google.com/scholar?q=WORDS&as_ylo=2022&as_yhi=2026 (years from and to; author:"J Smith", "exact words"). A link at the right, [PDF], is the free text. Not all is peer-reviewed: check the journal. Never make up a source or a page number.',
    jobs: [
      [/\bby (?:the )?author|\bwritten by|\bpapers? (?:by|of|from)\b|\bin the title/i, 'Search words: author:"j smith", source:"nature", allintitle: words, "an exact phrase", -without, a OR b.'],
      [/\bcit(?:e|ing|ations?)\b(?! (?:this|it|by)\b.*\bwho)|\bmla\b|\bapa\b|\bchicago\b|\bbibtex|\bbibliograph|\bendnote/i, 'Citing: press Cite under the result; `read` for MLA, APA, Chicago, Harvard, Vancouver, or BibTeX and EndNote below. Check names, year and capitals: they are often a little wrong.'],
      [/\bwho (?:has )?cite|\bcited by|\bnewer (?:work|papers|studies)|\brelated|\bsimilar|\bbuil(?:d|t)s? on|\bcame (?:out )?after\b/i, 'Going on from a paper: Cited by under it shows newer work that uses it, Related articles what is close.'],
      [/\bfull text|\bpdf\b|\b(?:cannot|can[’']?t|not) (?:open|read|get|access)|\bpaywall|\blibrary|\buniversity|\bschool\b|\baccess/i, 'Full text: [PDF] at the right, or All versions. Through a library: Settings, Library links, search the university, tick it, Save; its link then stands beside results. Else ask a librarian or the author.'],
      [/\balerts?\b|\bkeep me|\bnotif|\btell me when|\bnew (?:papers|articles|ones) (?:come|on|about)/i, 'Alert: search, press Create alert on the left, look at the address, press Create alert (confirm: mails follow).'],
      [/\bnewest|\blatest|\brecent|\bsince\b|\blast \w+ years|\b(?:19|20)\d\d\b|\bafter\b|\bbetween\b/i, 'Years: &as_ylo=FROM&as_yhi=TO in the address; Sort by date on the left shows only what is newly added.'],
      [/\bsave|\bmy library|\blabel|\bkeep (?:it|this|these)/i, 'Keeping: press Save under the result; My library on top has them, with labels.'],
    ],
  },
  {
    key: 'pubmed', page: /[-–] PubMed$|^PubMed$/i, said: /\bpub ?med\b/i, ideas: FIND,
    guide: 'PubMed. Straight to it: open https://pubmed.ncbi.nlm.nih.gov/?term=WORDS. Fields in square brackets make it exact: asthma[tiab] AND children[mh] AND 2020:2026[dp]; AND, OR, NOT in capitals. Filters are on the left. Name only what stands there, with PMID. A study is no advice for one person: say so when somebody asks for their own health.',
    jobs: [
      [/\breviews?\b|\btrials?\b|\bmeta.?analys|\bbest evidence/i, 'Kind of study: add AND "systematic review"[pt], AND "meta-analysis"[pt] or AND "randomized controlled trial"[pt], or tick it under Article type on the left.'],
      [/\bcit(?:e|ation)\b|\bapa\b|\bama\b|\bzotero|\bendnote|\bexport|\bsave\b/i, 'Cite: press Cite on the page of the paper: AMA, APA, MLA, NLM to copy, or a .nbib file for Zotero and EndNote. Many at once: tick them, Send to, Citation manager.'],
      [/\bfree\b|\bfull text|\bpdf\b/i, 'Free text: tick Free full text on the left; on a paper’s page the buttons at the top right lead to the publisher or to PMC, which is free.'],
      [/\btoo many|\bnarrow|\bsearch (?:string|strategy)|\bmesh\b|\badvanced/i, 'Search strategy: Advanced keeps each search with a number that can be joined (#1 AND #2) and shows how PubMed read the words. MeSH terms: [mh]; newest papers have none yet, so add the same words with [tiab].'],
    ],
  },
];

// Sources in the programs that have their guide elsewhere.
const HONEST = 'Only sources that the user has or that stand on a page that was opened: never one from memory.';
const adds = {
  word: [
    [/\b(?:zotero|mendeley|endnote)\b/i, 'Sources from a manager: the Zotero or EndNote tab, or Mendeley Cite in the References tab; insert the citation, at the end the bibliography. Do not type over them, the next refresh undoes it. No tab: that program was not open or its add-in is missing.'],
    [/\b(?:equation|formula)s?\b/i, 'Equation: key alt+= , then type it: x=(-b±√(b^2-4ac))/2a, \\int, \\alpha, a_1; space builds each part. LaTeX works after choosing LaTeX in the Equation tab, then Convert, Professional.'],
    [/\b(?:figure|table) numbers?\b|\bnumber (?:the |all )?(?:figures|tables|pictures)\b|\bcaptions?\b|\blist of figures\b|\bcross.?ref/i, 'Captions: click the picture or table, `menu References > Insert Caption`; refer to it with Cross-reference in the same tab, and Insert Table of Figures lists them. After changes: ctrl+a, f9.'],
  ],
  gdocs: [
    [/\b(?:citations?|cite|bibliography|works cited|reference list|apa|mla|chicago style)\b/i, `Sources: \`menu Tools > Citations\`, pick MLA, APA or Chicago, press Add citation source; Cite puts it at the cursor, Insert Works cited (or References) the list. ${HONEST}`, inBrowser],
    [/\bzotero\b/i, 'Zotero: with its browser connector there is a Zotero menu: Add/edit citation, Add/edit bibliography. Zotero has to be open on the PC. Before handing in, unlink the citations in a copy.', inBrowser],
  ],
};

module.exports = { programs, adds };
