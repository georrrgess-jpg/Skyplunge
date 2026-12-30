'use strict';
// Learning and lessons: Anki, Quizlet, OneNote, Goodnotes; and what Notion, Obsidian, Zoom and Teams have for pupils and students.
const { asProgram } = require('./where');
const CARDS = ['Make cards from this', 'What is due today?', 'Quiz me'];
const GOOD_CARDS = [/\b(?:make|write|create|turn .* into) .*\b(?:cards?|deck|set)\b/i, 'Good cards: one question, one short answer; no lists; why and how, not only names; only from the user’s own notes. Show the first few before making fifty.'];

const programs = [
  {
    key: 'anki', exe: ['anki'], page: /\bAnkiWeb$/i, said: /\banki\b/i, ideas: CARDS,
    guide: 'Anki. In the main window: a adds, b browses, d shows the decks, y syncs. In Add: tab goes from Front to Back, ctrl+enter saves the card. Studying: space shows the answer, 1 Again, 2 Hard, 3 Good, 4 Easy; the user rates, not Bob. Many cards at once: import a text file. Deleting a deck deletes its cards and all progress: confirm.',
    more: [[/\bundo\b|\bedit\b|\bsuspend|\bwrong card/i, 'ctrl+z takes the last step back, e edits the card on the screen, @ leaves it out until further notice.']],
    jobs: [
      [/\bimport|\bfrom (?:a |my |this )?(?:list|file|table|csv|excel)|\bmany cards|\bapkg\b/i, 'Import: a text file (UTF-8), one card a line, Front tab Back; `menu File > Import`, look at Notetype, Deck and the fields, Import. An .apkg opens the same way. A card whose front is there already is updated, not doubled.'],
      GOOD_CARDS,
      [/\bcloze|\bgap|\bfill in the/i, 'Cloze: Type: Cloze, then ctrl+shift+c around the word makes {{c1::word}}; another gap c2 gives another card, the same number the same card.'],
      [/\bformula|\bequation|\blatex/i, 'Formula: \\( x^2 \\) in the line, \\[ ... \\] on its own; it needs no LaTeX on the PC.'],
      [/\btoo many|\bper day|\blimit|\bnew cards|\bbacklog|\bfsrs\b|\bretention/i, 'How many: the gear next to the deck, Options: New cards/day (20 means about 150 to 200 reviews a day later on) and Maximum reviews/day. FSRS there plans better; a Desired retention of 0.90 suits most.'],
      [/\bexam|\bcram|\bonly the\b|\bfiltered/i, 'Before an exam: `menu Tools > Create Filtered Deck`, search deck:Name tag:chapter3 or rated:7:1 (what was wrong this week). It gives the cards back afterwards.'],
      [/\bfind|\bsearch|\btag|\bchange (?:all|many|the deck)/i, 'Browser (b): deck:Name, tag:x, is:due, is:suspended, "two words"; select with ctrl+a, then Notes has Add Tags and Find and Replace, Cards has Change Deck.'],
      [/\bshare|\bexport|\bbackup|\bother (?:pc|computer)|\bphone\b/i, 'Out: the gear next to the deck, Export, .apkg (without scheduling for others). For phone and PC: sync with a free AnkiWeb account; when it asks Upload or Download, the wrong one loses reviews: ask the user.'],
    ],
  },
  {
    key: 'quizlet', page: /\| Quizlet$|^Quizlet(?=$| ?[|:])/i, said: /\bquizlet\b/i, ideas: CARDS,
    guide: 'Quizlet. New set: open https://quizlet.com/create-set, a title, then Import: `paste` one card a line, term tab definition, look at the preview, press Import, then Create. The user has to be signed in. On the page of a set are Flashcards, Learn, Test and Match; some of it needs a paid plan. In a real test or a live game of a class Bob does not answer.',
    jobs: [
      GOOD_CARDS,
      [/\bexport|\banki\b|\bcopy (?:the )?cards/i, 'Out: on the page of a set of the user’s own the … menu has Export: choose tab and new line, Copy text; Anki imports that as a text file.'],
      [/\bprivate|\bvisible|\bshare/i, 'Who sees it: a new set may be visible to everybody; that is changed in the settings of the set. No personal things in public sets: tell the user.'],
    ],
  },
  {
    key: 'onenote', exe: ['onenote', 'onenoteim'], page: /(?:^|[-–|] )(?:Microsoft )?OneNote(?: Online)?$/i, title: /[-–] OneNote\b|^OneNote\b/i, said: /\bonenote\b|\b(?:in|open|microsoft|into) one note\b(?! (?:from|about|of|that))/i, ideas: ['Find a note', 'Make a to-do list', 'Summarize this page'],
    guide: 'OneNote. ctrl+n new page, ctrl+t new section, ctrl+e searches all notebooks, ctrl+f the page. Click where the text is to stand, then `write`; the title is the box on top. It saves and syncs by itself, ctrl+z takes back. Shared notebooks change for everybody. Deleting a page, section or notebook: confirm.',
    more: [
      [/\bto-?do|\btask|\bcheck ?list|\btag\b|\bimportant/i, 'ctrl+1 to-do box (again: ticked), ctrl+2 star for important, ctrl+0 takes tags off; Find Tags in Home lists them all.', asProgram],
      [/\bheading|\btitle|\bbullets?\b|\blist\b/i, 'ctrl+alt+1..3 heading, ctrl+shift+n normal text, ctrl+. bullets, ctrl+/ numbers.', asProgram],
    ],
    jobs: [
      [/\b(?:slides|pdf|print ?out|lecture)\b/i, 'Slides or a PDF to write on: `menu Insert > File Printout`, pick the file: each page becomes a picture; right-click one, Set Picture as Background keeps it still.', asProgram],
      [/\btext (?:from|in|out of) (?:the |this |a )?(?:picture|image|photo|screenshot)|\bocr\b/i, 'Text in a picture: right-click it, Copy Text from Picture, then `paste`; check it, handwriting is often read wrongly.', asProgram],
      [/\bequation|\bformula|\bmath/i, 'Formula: key alt+= , type it as in Word. Written by hand: Draw tab, Ink to Math. Solving is in Draw, Math (Microsoft 365).', asProgram],
      [/\btable\b/i, 'Table: type the first word, tab, the next; enter makes a new row.'],
      [/\brecord|\baudio|\blecture\b/i, 'Record: `menu Insert > Audio` in the program; what is typed meanwhile is tied to the moment. Others in the room have to agree first.', asProgram],
      [/\bexport|\bsend\b|\bshare/i, 'Out: `menu File > Export`, the page or section as PDF or Word. Sharing always shares the whole notebook: confirm.', asProgram],
      [/\bearlier|\bversion|\bdeleted|\brestore|\bgone\b/i, 'Lost: History tab, Page Versions, or Notebook Recycle Bin (60 days). In the browser: File, Info.', asProgram],
      [/\borgani[sz]e|\bstructure|\bnotebook for/i, 'Order: a notebook a year, a section a subject, a page a lesson with the date first in its title (2026-01-31 Cells); Move or Copy: ctrl+alt+m.', asProgram],
    ],
  },
  {
    key: 'goodnotes', exe: ['goodnotes'], page: /(?:^|[-–|] )Goodnotes(?: (?:Web|6))?$/i, said: /\bgoodnotes\b|\b(?:in|open|from) good notes\b/i, ideas: ['Find a notebook', 'Summarize this page', 'Export as PDF'],
    guide: 'Goodnotes. On a PC or in the browser it is mostly for reading and light work; the full app is on the tablet, and what is there arrives only after its sync. Handwriting is a picture: zoom in and look, `read` gives little. Say when a word cannot be read. Deleting a notebook deletes it everywhere: confirm.',
    jobs: [
      [/\bexport|\bpdf\b|\bshare|\bsend\b/i, 'Out: the share symbol or the arrow next to the name of the notebook, Export, PDF. A link shows it to everybody who has it: confirm.'],
      [/\bimport|\bupload|\bopen .*\bpdf/i, 'In: New (the plus) in the library, Import, choose the PDF; it becomes a notebook to write on.'],
    ],
  },
];

const adds = {
  notion: [
    [/\b(?:equation|formula|latex|math)s?\b/i, 'Formula: /math, enter, then LaTeX, enter; inside a line select the LaTeX and key ctrl+shift+e.'],
    [/\bexport\b|\bas (?:a )?pdf\b/i, 'Export: … at the top right, Export: PDF, HTML, or Markdown & CSV; with Include subpages for all below it.'],
    [/\b(?:assignments?|homework|course|semester|lecture notes|study plan)\b/i, 'For studying: one database for all tasks (Name, Course as Select, Due as Date, Status), then views: a Calendar by Due, a Board by Status, a Table filtered by course; not one table for each course.'],
    [/\btoggle|\bquiz me|\bflash ?cards?\b/i, 'Questions to learn from: /toggle, the question in its line, the answer inside; or start the line with > and a space.'],
  ],
  obsidian: [
    [/\b(?:equation|formula|latex|math)s?\b/i, 'Formula: $x^2$ in the line, $$ on lines of their own before and after for a block.'],
    [/\bembed|\bpdf\b.*\bpage|\binside (?:another|the) note/i, 'Embed: ![[Note]], one part of it ![[Note#Heading]], a page of a PDF ![[paper.pdf#page=3]].'],
    [/\bexport\b|\bas (?:a )?pdf\b|\bprint\b/i, 'PDF: ctrl+p, Export to PDF, enter.'],
    [/\btemplate|\bdaily note/i, 'Templates and Daily notes are core plugins: Settings (ctrl+,), Core plugins. Then ctrl+p, "Insert template" or "Open today’s daily note".'],
    [/\bgraph\b|\bbacklinks?\b|\blinked\b/i, 'ctrl+g opens the graph of all notes; ctrl+p, "Show backlinks" shows what links to this one.'],
    [/\btable\b|\bcallout|\bbox\b/i, 'A box: lines that begin with > and first > [!note] Title (also tip, warning, question). Table: | a | b | with | --- | --- | below the heads; or ctrl+p, Insert table.'],
  ],
  zoom: [
    [/\bbreakout/i, 'Breakout rooms: a pupil presses Join when invited, Ask for Help calls the teacher, Leave Room goes back (not Leave Meeting). Only the host makes them: press Breakout rooms, how many, Create, Open All Rooms (confirm).'],
    [/\bcaptions?\b|\bsubtitles?\b|\btranscript/i, 'Captions: press Show captions in the bar (perhaps under More), pick the language spoken. If it is missing, the host has not allowed it.'],
    [/\bpoll|\bquiz\b/i, 'Polls: the answers are the user’s own; read the question out and wait. The host starts one with Polls/quizzes in the bar.'],
  ],
  teams: [
    [/\bassignments?\b|\bhomework\b|\bturn (?:it |this |that )?in\b|\bhand (?:it |this |that )?in\b/i, 'Assignment: the class team, Assignments (Classwork), open it, attach the file, press Turn in: it goes to the teacher, so read out the file’s name and confirm. Until the deadline Undo turn in takes it back.'],
    [/\bbreakout/i, 'Breakout rooms: press Join room when it appears; Leave, then Return leads back to the main meeting. Only organisers make them: Rooms in the bar on top.'],
  ],
};

module.exports = { programs, adds };
