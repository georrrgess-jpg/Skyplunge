# Bob 9.0, stream `study`: the programs of students and researchers

Branch `claude/bob90-study`. Nothing here was tried with a real model, on Windows, or by a person.

## What a user notices
- **Notebooks.** "Analyse penguins.csv": Bob looks at the table on the PC, asks once whether he may use your Python, writes a real .ipynb, runs it out of sight on a copy, puts errors right, looks at the charts and writes the conclusion only from what came out. R and MATLAB/Octave become files whose syntax is checked where the program is there; they are not run.
- **LaTeX.** Papers, lab reports, chapters, letters, CVs, beamer slides, exams with solutions. A PDF where a TeX is on the PC (shell escape off), and always a zip for Overleaf. What only you can know stands in [[double brackets]], and he names it.
- **Flashcards.** An Anki deck (.apkg) and text for Quizlet from notes, a PDF, a chat or a topic. A changed deck keeps what you have learned. Into an open Anki only after a question.
- **Sources.** Find papers, cite in APA, MLA, Chicago, IEEE, Harvard, Vancouver, BibTeX, check whether a reference exists, a literature table, and your Zotero. Free, without a key. Only the search words or the number go out, and he says so the first time. A work that was not found is not cited.
- **Formulas and graphs.** A spoken formula is copied as LaTeX, and he says how he read it if it could mean two things. A graph is copied for Desmos (page opens, Ctrl+V), or opens as a file in GeoGebra.
- **Guides** for 28 more programs, and 32 lines for ones that he knew already.

## Sentences to try
"Analyse penguins.csv" · "Make a Jupyter notebook on the central limit theorem" · "Do a regression on cars.csv" · "Use a log scale" · "Write a lab report in LaTeX about my pendulum" · "Make beamer slides on binary search" · "Create an exam in LaTeX on derivatives, 30 points, with solutions" · "Make Anki cards from my cell notes" · "Put them into Anki" · "Find papers about naps and memory" · "Cite the second one in APA" · "Is this reference real: …" · "What's in my Zotero about sleep?" · "Give me the LaTeX for the integral from zero to pi of sine x squared" · "Graph sine of 2x in Desmos" · "Draw a parabola with sliders in GeoGebra"

## Tried with real programs (Linux, in the cloud)
20 jobs in `test/jobs/study` go through the real maker, programs and critic; what a model would answer is written by hand. `node test/jobs/study/run.js` makes them all. Every chart and page of the good ones was looked at; of the cards one sheet of eight for each deck, though all were rendered.

| | Program | Jobs |
|---|---|---|
| Notebooks | Python 3.13, pandas, scipy, statsmodels, scikit-learn | paired t-test, Welch with a dirty German table, regression, CO2 series, simulation, ANOVA from Excel, a poor one |
| | R, Octave | one script each, syntax only |
| LaTeX | pdfTeX, BibTeX, biber | paper, chapter in APA, lab report with a plot, exam, letter, CV, slides, a poor one |
| Cards | the `anki` package 26.11 | biology, Spanish both ways, a poor one |

- Five of the notebooks also ran from top to bottom in the real `jupyter nbconvert --execute`.
- Desmos and GeoGebra: old or offline copies of their own code; 1,242 values compared with Bob's.
- Formulas: 299 set by pdfTeX.

What looking brought to light and is mended: an exam whose points counted twice; list items lost because LaTeX takes `\item [[…]]` for an option; words on top of each other in a chart; Excel files and scikit-learn refused by the wall around the notebook; "my lecture 2 notes" taken for a video. The poor jobs are caught: an invented source, results nobody measured, numbers that are in no output, cards with several facts.

## Safety
The code is checked against a list made from the real libraries (112 modules), and a second wall inside Python refuses the network, other programs and files outside its folder. It is not a sandbox of the system. LaTeX: a list of commands, shell escape off, no reading outside the folder.

## Numbers
- Whole logic suite: 7,346 passed, 25 failed, 20 cancelled, 17 skipped. 22 failures in the `detective` files (the SQLite of this Node is too old) and all 20 cancelled `proof-*` tests are the same without this work. `sense` was mine and is mended; `crew-results` failed once under load and passed three times alone. **Still red: `self.test.js`**, as the core's `critic`, `craftOk` and `craftPlaces` have no words yet; the stream `critic` has them. The suite was not run again as a whole after the last mending, only the tests around it.
- Citations against the official styles, 50 works, entry and mention in the text: APA 100 of 100, MLA 97, Chicago 97 and 94, Harvard 97; entry only: IEEE 49 of 50, Vancouver 50. What differs is listed in `test/scholar-cite.test.js`. Titles keep the capitals of the catalogue, also in APA, which wants small ones.
- 60 wishes for each tool arrive there with all of Bob's parts listening (`test/study-who.test.js`); 60 others for each are left alone by it.

## Not tried, and open
- **No real model** has written any of this, so how often it is right the first time, and what it costs, is unknown.
- **Nothing on Windows**: finding Python, MiKTeX, tectonic, R; opening .ggb; the registry question.
- The network here refused Crossref, OpenAlex, arXiv, PubMed, Semantic Scholar and Zotero. They are tested with answers written after their documentation. **Look up one paper on a real PC before release.**
- Anki's window, a real AnkiConnect, Quizlet's import page, Overleaf's upload, today's desmos.com and geogebra.org.
- The guides' menus and keys are from memory. Least sure: Goodnotes, Mendeley, Origin, Overleaf's new menu, the file names of SPSS and Stata.
- No pictures on cards and no image occlusion: it was not solid enough.
- A wrong statement in the user's own words is seen only by the model, not by the measures.

## Changed outside my files
- `craft/index.js`, `craft/maker.js`, `parts/craft.js`: a tool may have `prepare` (look at what was named before anything is asked) and hands `ready` to check, make and measure; `made.tells` are lines for the user; grave findings of the kept version are told. **Other streams changed `maker.js` too: join by hand.**
- `packs/craft.js`: plain "flashcards" no longer brings up the makers, only Anki and Quizlet. `features.js`: four names for the new tools.
- `guides.js`: a know file may add lines to a program from another file (`adds`).
- `video/phrases.js`: "lecture 2 notes" is no video. `settings.js`, `self/words.js`: `scholarTold`. `test/all-parts.js`: `scholar`, `formulas`.
