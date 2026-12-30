'use strict';
// Notes, projects, chat at work and PDFs.
const { WRITING } = require('./office');
const { inBrowser, asProgram } = require('./where');
const BOARD = ['What’s due this week?', 'Add a task', 'Summarize this board'];

const programs = [
  { key: 'notion', exe: ['notion'], page: /(?:^|[-–|] )Notion$|^Notion(?: [-–|]|$)/, said: /\bnotion\b/i, ideas: WRITING, guide: 'Notion. ctrl+p finds a page, ctrl+n makes a new one. `write` pastes headings, lists and tables as blocks. Type / for a menu of blocks: /table, /to-do, /toggle, enter. It saves by itself, ctrl+z takes back.', more: [[/\b(?:turn|change|heading|bullets?|to-?do|check ?list|move|duplicate|copy)\b/i, 'ctrl+/ changes the block (Turn into), ctrl+shift+1..3 headings, ctrl+shift+4 to-do, ctrl+shift+5 bullets, ctrl+d duplicates it, ctrl+shift+up or down moves it. With text in a block, esc selects the block first.'], [/\bdatabase|\bfilter|\bsort|\bboard|\brow|\bentry/i, 'In a database press New; filter and sort are at its top right, and change it for everybody only after Save for everyone.']] },
  { key: 'obsidian', exe: ['obsidian'], said: /\bobsidian\b/i, ideas: WRITING, guide: 'Obsidian. ctrl+o opens or makes a note by name, ctrl+p any command, ctrl+n new note, ctrl+shift+f search all, ctrl+e switches reading and editing, ctrl+click follows a link. Notes are Markdown: use `paste` (# heading, - list, - [ ] task, [[Note]] link, #tag). It saves by itself.' },
  { key: 'slack', exe: ['slack'], page: /[-–] Slack$/i, said: /\bslack\b(?! (?:water|off\b|in the (?:rope|line|chain|cable|belt)))/i, ideas: ['What did I miss?', 'Draft a reply', 'Summarize this chat'], guide: 'Slack. ctrl+k jumps to a person or channel: type the name, enter. In the message box enter sends at once: use `write` for several lines, and confirm before sending. Look first whether the thread or the channel has the cursor.', more: [[/\bfind\b|\bsearch|\bwho (?:said|wrote)|\bmessages? (?:from|about)/i, 'ctrl+g searches everywhere (from:@anna in:#sales before:2026-05-01), ctrl+f here.'], [/\bmiss|\bunread|\bcatch up|\bnew\b/i, 'ctrl+shift+a shows all that is unread.'], [/\blater\b|\btomorrow\b|\bschedul|\b(?:mon|tues|wednes|thurs|fri)day\b|\bat \d/i, 'Sending later: write it, press the arrow next to Send, pick or set a time (confirm). It waits under Drafts & sent, Scheduled.'], [/\bthread|\breply|\bedit|\btypo|\breact/i, 'Reply in thread, a reaction and … (edit, delete) are in the bar when the mouse is over a message; up arrow edits your last one.'], [/\bremind|\bnudge me/i, 'A reminder: in the message box type /remind me to TEXT at 3pm, enter; only they see it.'], [/\bstatus|\baway|\bdo not disturb/i, 'ctrl+shift+y sets the status; Pause notifications is under your picture.']] },
  {
    key: 'trello', page: /\| Trello$|^Trello(?:$| [-–|])/i, said: /\btrello\b/i, ideas: BOARD,
    guide: 'Trello. New card: press Add a card under its list, type the title, enter; the next can follow at once. A card opens with a click: Labels, Dates, Checklist, Members, description; esc closes it. Archive instead of delete. Others on the board see it all: comments and invitations need a confirm.',
    jobs: [
      [/\bmov(?:e|ing)\b|\bto (?:the )?(?:done|doing|in progress)\b|\bput .* (?:in|on|under)\b/i, 'Moving: open the card, press … (Actions) at its top right, Move, choose board and list, Move; surer than dragging.'],
      [/\bmy (?:cards|tasks)|\bfilter|\bonly\b|\bdue\b|\bassigned|\boverdue/i, 'With no box focused: q shows only their cards, f opens the filter (due, member, label), x clears it.'],
      [/\bfind\b|\bsearch|\bwhere(?:[’']s| is)\b/i, 'Search in all boards: https://trello.com/search?q=WORDS. Key b switches the board.'],
    ],
  },
  {
    key: 'asana', exe: ['asana'], page: /[-–] Asana$|^Asana(?:$| [-–|])/i, said: /\basana\b/i, ideas: BOARD,
    guide: 'Asana. tab+q adds a task from anywhere; or press Add task in a section, type, enter for the next. Click a task: assignee, due date, projects and description are in the pane on the right; esc closes it. My tasks is on the left; List, Board and Calendar are views of the same tasks. Comments and assigning notify people: confirm.',
    more: [[/\bfind\b|\bsearch|\bwhere(?:[’']s| is)\b|\bopen\b/i, 'tab+/ searches tasks, people and projects; ctrl+/ lists all keys.']],
  },
  {
    key: 'jira', page: /[-–] Jira\b/i, said: /\bjira\b|\bjql\b/i, ideas: ['What’s assigned to me?', 'Summarize this ticket', 'Create a ticket'],
    guide: 'Jira. By address: SITE.atlassian.net/browse/KEY-123. When no box is focused: c creates, m comments, i assigns it to the user; ctrl+k finds items, boards and actions. In an item: click a field to change it, the status button moves it on. `read` gives the whole item. Creating, moving and commenting notify others: confirm.',
    jobs: [
      [/\bjql\b|\bfind\b|\bsearch|\bshow|\blist\b|\bwhat|\bwhich|\bhow many|\bassigned to|\bopen (?:bugs?|tickets?|issues?|tasks?|items?)|\bmy (?:tickets?|issues?|tasks?|work)|\bdue\b|\boverdue|\bsprint/i, 'Any search: SITE.atlassian.net/issues/?jql=… URL-encoded: assignee=currentUser() AND statusCategory!=Done ORDER BY updated DESC; also due<=7d, created>=-7d, project=KEY, type=Bug, text~"WORDS", sprint in openSprints().'],
      [/\bcreate|\bnew\b|\badd\b|\bwrite|\breport (?:a|the|this)|\b(?:file|log) (?:a|an|the|this)\b/i, 'A new item: key c, project and type first (they decide the fields), then `set Summary: …`, description with steps, expected and actual; look for a double first; confirm before Create.'],
    ],
  },
  {
    key: 'confluence', page: /[-–] Confluence$|^Confluence$/i, said: /\bconfluence\b(?! of\b)/i, ideas: ['Summarize this page', 'Find a page', 'Write a page'],
    guide: 'Confluence. When no box is focused: / searches, e edits the page. In the editor `write` works, and / puts in tables, panels and more. Drafts save by themselves; Publish or Update shows it to everyone and may mail watchers: confirm.',
    jobs: [
      [/\bhistory|\bversion|\bwho (?:has )?(?:changed|wrote|edited)|\brestore/i, 'Older versions: … at the top right, Version history; restoring one needs a confirm.'],
      [/\bpdf\b|\bword\b|\bexport/i, 'A file of it: … at the top right, Export, PDF or Word.'],
    ],
  },
  {
    key: 'monday', page: /(?:^|[-–|] )monday\.com$/i, said: /\bmonday\.com\b|\bmonday boards?\b(?! (?:meeting|game|call))|\bmonday workspace\b/i, ideas: BOARD,
    guide: 'Monday boards. ctrl+b jumps to a board or doc by name, the magnifying glass searches everything, shift+/ lists the keys. Rows are items: click a cell to change it, the speech bubble opens an item’s updates. Status changes and updates notify people: confirm. My work on the left has their own.',
  },
  {
    key: 'linear', exe: ['linear'], page: /[-–|] Linear$/i, said: /\blinear (?:issues?|tickets?|app|projects?|inbox)\b|\b(?:in|on|from|open|to|check) linear\b(?=$|[.,?!]| (?:and|for|about|that|called|with|please|to|what)\b)/i, ideas: ['What’s assigned to me?', 'Create an issue', 'Summarize this issue'],
    guide: 'Linear. When no box is focused: c new issue, ctrl+k any command or search, / search; on an issue s status, a assignee, i assigns it to the user, p priority, l label. Creating, assigning and commenting notify others: confirm.',
  },
  {
    key: 'clickup', exe: ['clickup'], page: /[-–|] ClickUp$|^ClickUp$/i, said: /\bclickup\b|\bclick up (?:tasks?|board|list|docs?|space)\b/i, ideas: BOARD,
    guide: 'ClickUp. Its single keys are off until switched on in the settings, so press the buttons by name: Add Task, then name, status, assignee, dates. List, Board and Calendar are views of the same tasks. Comments and assigning notify people: confirm.',
  },
  {
    key: 'miro', exe: ['miro'], page: /[-–|] Miro$|^Miro$/i, said: /(?<!\b(?:joan|by) )\bmiro\b(?! (?:paintings?|prints?|museum|exhibition|foundation))/i, ideas: ['Make a mind map', 'Sum up the sticky notes', 'Export this board'],
    guide: 'Miro. The board is one picture: `read` finds nothing on it, so look and `zoom`. Keys: n sticky note, t text, s shapes, l line, f frame, ctrl+f finds text, alt+1 shows the whole board, ctrl+k any command. Click where the thing should go, then type; esc ends typing. Others see it live: large changes and deleting need a confirm.',
    jobs: [
      [/\bexport|\bpdf\b|\bimage\b|\bpicture\b|\bcsv\b|\bspreadsheet|\bdownload/i, 'Export: … beside the board’s name, Board, Export: Save as image, Save as PDF, or spreadsheet (CSV). Free plans give small sizes only.'],
      [/\b(?:read|sum|summar\w*|list|sort|group|cluster|count)\b.*\b(?:notes?|stick(?:y|ies)|board|ideas)\b/i, 'All the notes as text: export the board as CSV, open that file and `read` it; else alt+1 and `zoom` part by part.'],
      [/\bsticky|\bstickies|\bnotes\b|\bbrainstorm|\bideas\b/i, 'Notes: key n, choose a colour, click a free spot, type, esc; again for the next. Several at once: leave room between them, so none covers another.'],
    ],
  },
  {
    key: 'dropbox', page: /(?:^|[-–|] )Dropbox$/i, said: /\bdropbox\b/i, ideas: ['Find a file', 'Share this file', 'Bring back a deleted file'],
    guide: 'Dropbox. On this PC it is a normal folder in File Explorer; in the browser https://www.dropbox.com/home. Deleting there deletes everywhere; that and sharing with others need a confirm.',
    jobs: [
      [/\bdeleted?\b|\bbring .* back|\brestore|\brecover|\bremoved\b|\bgone\b|\blost\b/i, 'Deleted: on dropbox.com press Deleted files on the left, tick it, Restore; 30 days on private plans, longer on work ones.'],
      [/\bversion|\bearlier|\bbefore\b|\boverw/i, 'An older version: on dropbox.com … beside the file, Activity, Version history, Restore (confirm).'],
      [/\bfind\b|\bsearch|\bwhere(?:[’']s| is)\b/i, 'Search: https://www.dropbox.com/search/personal?query=WORDS.'],
      [/\bshar(?:e|ing)|\blink\b|\bsend/i, 'Sharing: … beside the file, Share; look whether it says view or edit and who may open it, then confirm.'],
    ],
  },
  { key: 'pdf', exe: ['acrobat', 'acrord32', 'foxitpdfreader', 'foxitphantompdf', 'sumatrapdf', 'pdfxedit'], page: /\.pdf$/i, said: /\bacrobat\b|\bpdf (?:form|reader)\b|\b(?:fill|sign|merge|combine|split) .*\bpdfs?\b/i, ideas: ['Summarize this PDF', 'Find the key dates', 'Explain this page'], guide: 'A PDF. `read` gives its text; if nothing comes, it is a scan: zoom instead. ctrl+f finds words, ctrl+p prints. Signing always needs a confirm.', more: [[/\bfill|\bform\b|\bfields?\b|\bsign/i, 'Forms: `set NAME: TEXT`, or click the first box and tab on. If there are no boxes, it is only a picture of a form: Acrobat’s Fill & Sign writes on it.'], [/\bpage \d|\bgo to|\bjump/i, 'ctrl+shift+n goes to a page.', asProgram], [/\bpage \d|\bgo to|\bjump/i, 'A page: click the number on top, type, enter.', inBrowser], [/\bmerge|\bcombine|\bsplit|\bpages\b|\brotate|\bconvert|\bword\b|\bexcel|\bedit/i, 'Acrobat: All tools has Combine files, Organize pages, Export; most need a paid plan. Word opens a PDF too and turns it into a document.']] },
];

module.exports = { programs };
