'use strict';
// What Bob knows about the programs people work in. Only the guide for the
// program at hand is sent to the model, once, so expertise costs next to nothing.

const BROWSER = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/;
const SUFFIX = /\s[-–—]\s(?:Google Chrome(?: for Testing)?|Chromium|Microsoft\W*Edge|Mozilla Firefox|Brave|Opera|Vivaldi|Arc)$/i;
const PROFILE = /\s[-–—]\s[^-–—]{1,40}$/; // Edge and Chrome may add the profile's name

const PAGES = [
  [/(?:^| [-–] )Google Docs$/i, 'gdocs'],
  [/(?:^| [-–] )Google Sheets$/i, 'gsheets'],
  [/(?:^| [-–] )Google Slides$/i, 'gslides'],
  [/ - Gmail$|^Gmail\b/i, 'gmail'],
  [/Google Calendar/i, 'gcalendar'],
  [/Google Drive$/i, 'gdrive'],
  [/\bOutlook\b/i, 'outlookweb'],
  [/\.xlsx\b|\bExcel(?: Online| for the web)?$/i, 'excelweb'],
  [/\.docx\b|\bWord(?: Online| for the web)?$/i, 'word'],
  [/^GitHub\b|· GitHub$| · (?:Pull Request|Issue|Discussion) #\d+|^[\w.-]+\/[\w.-]+(?::|$| at )/i, 'github'],
  [/\bNotion\b/i, 'notion'],
];

const PROGRAMS = {
  excel: 'excel', winword: 'word', powerpnt: 'powerpoint', outlook: 'outlook', olk: 'outlookweb', 'ms-teams': 'teams', teams: 'teams', slack: 'slack',
  code: 'vscode', 'code - insiders': 'vscode', cursor: 'vscode', windsurf: 'vscode', devenv: 'visualstudio',
  idea64: 'jetbrains', pycharm64: 'jetbrains', webstorm64: 'jetbrains', rider64: 'jetbrains', clion64: 'jetbrains', goland64: 'jetbrains', phpstorm64: 'jetbrains', studio64: 'jetbrains',
  windowsterminal: 'terminal', powershell: 'terminal', pwsh: 'terminal', cmd: 'terminal', conhost: 'terminal', openconsole: 'terminal', wsl: 'terminal', wslhost: 'terminal', bash: 'terminal', ubuntu: 'terminal', debian: 'terminal', mintty: 'terminal', alacritty: 'terminal', 'wezterm-gui': 'terminal',
  explorer: 'explorer', acrobat: 'pdf', acrord32: 'pdf', notion: 'notion',
};

/** The title of the page alone, without the browser's name. */
const pageTitle = (title) => title.trim().replace(SUFFIX, '').replace(/ and \d+ more pages?(?= [-–—] |$)/i, '').trim(); // Edge counts its tabs there

/** Which program a window is, as a key of GUIDES; 'web' for any other page; '' when there is nothing to add. */
function appOf(w) {
  if (!w) return '';
  const exe = (w.exe || '').toLowerCase();
  if (BROWSER.test(exe) || (!exe && SUFFIX.test(w.title))) {
    const title = pageTitle(w.title);
    for (const t of [title, title.replace(PROFILE, '')]) {
      const page = PAGES.find(([re]) => re.test(t));
      if (page) return page[1];
    }
    return 'web';
  }
  return PROGRAMS[exe] || (/^(?:windows powershell|command prompt|ubuntu|debian|mingw64|git bash)\b/i.test(w.title) ? 'terminal' : '');
}

const MENUS = 'Any menu command: key alt+/, wait for the box, type its name, press enter.';

const GUIDES = {
  gdocs: `Google Docs. Click the page once to put the cursor in it. Use \`write\` for anything longer than a line: headings, lists and tables arrive formatted. \`read\` gives you the whole text. ${MENUS} Keys: ctrl+alt+1..6 heading, ctrl+alt+0 normal text, ctrl+shift+8 bullets, ctrl+shift+7 numbers, ctrl+alt+m comment, ctrl+k link, ctrl+h find and replace, ctrl+shift+c word count, ctrl+enter page break, ctrl+shift+l/e/r align, ctrl+\\ clear formatting. Saves by itself. Rename: click the title at the top left. PDF or Word copy: File > Download. New: https://docs.new`,
  gsheets: `Google Sheets. Never click cells to move: \`cell B7\` jumps, \`cell A1:C10\` selects. Enter whole tables and formulas with one \`fill A1 ...\`. \`read\` gives you the data as text; use it before you sum up, compare or change anything. Formulas also: =QUERY, =ARRAYFORMULA, =UNIQUE, =FILTER, =XLOOKUP, =IMPORTRANGE. ${MENUS} It covers Create a filter, Freeze 1 row, Pivot table, Conditional formatting, Insert chart (select the data first), Sort range, Remove duplicates. Keys: ctrl+shift+1 number, ctrl+shift+4 currency, ctrl+shift+5 percent, ctrl+shift+v paste values, ctrl+d fill down, ctrl+shift+pagedown next sheet, shift+f11 new sheet. New: https://sheets.new`,
  gslides: `Google Slides. ctrl+m new slide, ctrl+d duplicate, tab moves between boxes, enter starts typing in the selected box, esc leaves it, ctrl+enter next box. Put the title and the text in the slide's own boxes, 3 to 5 short points a slide. ${MENUS} It covers Change theme, Apply layout and Speaker notes. ctrl+f5 presents. New: https://slides.new`,
  gmail: `Gmail. New message with fields filled in: open https://mail.google.com/mail/?view=cm&fs=1&to=ADDRESS&su=SUBJECT&body=TEXT with everything URL-encoded; or press Compose. Search: open https://mail.google.com/mail/u/0/#search/WORDS (from:, to:, subject:, has:attachment, newer_than:7d, is:unread). \`read\` gives the open email as text. In a reply use \`write\` for the text. Sending is ctrl+enter and needs a confirm.`,
  gcalendar: `Google Calendar. New event with fields filled in: open https://calendar.google.com/calendar/render?action=TEMPLATE&text=TITLE&dates=20260131T140000/20260131T150000&details=TEXT&location=PLACE&add=EMAIL with everything URL-encoded and the user's local times. Then press Save, with a confirm first if people are invited. Keys when no box is focused: t today, d day, w week, m month.`,
  gdrive: `Google Drive. Search: open https://drive.google.com/drive/search?q=WORDS. New files: https://docs.new, https://sheets.new, https://slides.new. Double-click opens. Right-click for rename, move, share and download.`,
  excel: `Excel. Never click cells to move: \`cell B7\` jumps, \`cell A1:C10\` selects, \`cell Sheet2!A1\` goes to another sheet. Enter whole tables and formulas with one \`fill A1 ...\`. \`read\` gives you the data as text; use it before you sum up, compare or change anything. Finish or cancel a cell you are editing (enter or esc) before other commands. Any command: key alt+q, type its name, enter. Keys: ctrl+t make a table, alt+= sum, f2 edit, ctrl+shift+1 number, ctrl+shift+4 currency, ctrl+shift+5 percent, ctrl+1 format cells, ctrl+shift+l filter, alt+f1 chart from the selection, ctrl+d fill down, ctrl+pagedown next sheet, shift+f11 new sheet, f12 save as. Fit columns: key alt h o i one after another. Prefer formulas over typed results, with absolute references ($B$1) for constants.`,
  excelweb: `Excel in the browser. \`cell B7\` jumps, \`cell A1:C10\` selects, \`fill A1 ...\` enters a whole table, \`read\` gives the data as text. Any command: key alt+q, type its name, enter. It saves by itself.`,
  word: `Word. Use \`write\` for anything longer than a line: headings, lists and tables arrive formatted. \`read\` gives you the whole text. Any command: key alt+q, type its name, enter. Keys: ctrl+alt+1..3 heading, ctrl+shift+n normal text, ctrl+shift+l bullets, ctrl+alt+m comment, ctrl+shift+e track changes, ctrl+h replace, ctrl+enter page break, ctrl+e/l/r/j align, f7 spelling, f12 save as. In Protected View press Enable Editing only if the user trusts the file.`,
  powerpoint: `PowerPoint. ctrl+m new slide, ctrl+d duplicate, tab moves between boxes, f2 edits the selected box, esc leaves it, ctrl+enter next box. Put the title and the text in the slide's own boxes, 3 to 5 short points a slide. Any command: key alt+q, type its name, enter (Designer, layouts, transitions, export to PDF). f5 presents, shift+f5 from this slide.`,
  outlook: `Outlook. ctrl+shift+m new email, ctrl+r reply, ctrl+shift+r reply to all, ctrl+f forward, ctrl+shift+q new meeting, ctrl+shift+a new appointment, ctrl+e search, ctrl+1 mail, ctrl+2 calendar. In a new email: address, tab to the subject, tab to the body, then \`write\`. \`read\` gives the open email as text. Sending is ctrl+enter and needs a confirm.`,
  outlookweb: `Outlook. n new email, r reply, shift+r reply to all, shift+f forward when no box is focused; or press New mail. In a new email: address, enter, tab to the subject, tab to the body, then \`write\`. \`read\` gives the open email as text. Sending is ctrl+enter and needs a confirm.`,
  teams: `Teams. ctrl+e search for a person or type a command, ctrl+1..5 the sections on the left, ctrl+shift+m mute, ctrl+shift+o camera. In the message box enter sends at once, so use \\n only through \`write\`, and confirm before sending.`,
  slack: `Slack. ctrl+k jumps to a person or channel: type the name, enter. ctrl+g searches. Enter sends at once: use \`write\` for several lines, and confirm before sending.`,
  vscode: `VS Code. ctrl+p opens a file by name (add :42 for a line), ctrl+shift+p runs any command by name, ctrl+shift+f searches all files, ctrl+h replace, ctrl+\` terminal, ctrl+g go to line, f12 definition, f2 rename symbol, ctrl+/ comment, shift+alt+f format, ctrl+shift+g source control, ctrl+shift+m problems, f5 debug, ctrl+b side bar. Put code in with \`paste\`: typing makes the editor add its own brackets and indents. Save with ctrl+s, then look for red underlines.`,
  visualstudio: `Visual Studio. ctrl+q finds any command, ctrl+t any file or symbol, ctrl+shift+b builds, f5 debugs, ctrl+f5 runs, f9 breakpoint, f10/f11 step, ctrl+k ctrl+d formats, ctrl+\\ ctrl+e error list. Put code in with \`paste\`.`,
  jetbrains: `JetBrains editor. Key shift shift searches everywhere, ctrl+shift+a runs any action by name, ctrl+shift+n opens a file, ctrl+shift+f searches all files, ctrl+alt+l formats, shift+f6 renames, shift+f10 runs, shift+f9 debugs, alt+f12 terminal. Put code in with \`paste\`.`,
  terminal: `A terminal. Type one command and \\n, then \`read\` for its output instead of squinting at the picture. Check which shell and folder it is first. Join steps with ; in PowerShell. While a command runs, use \`until\` with the text you expect. ctrl+c stops it. Never run a command that deletes, publishes, force-pushes or changes the system without a confirm.`,
  github: `GitHub. Go by address: github.com/OWNER/REPO/issues, /pulls, /actions, /releases, /compare, /blob/BRANCH/PATH, and /search?q=WORDS&type=code. Keys when no box is focused: t finds a file, / searches, l jumps to a line. \`read\` gives the page as text: use it for issues, diffs, logs and code. Commenting, merging, closing and releasing need a confirm.`,
  notion: `Notion. ctrl+p finds a page, ctrl+n makes a new one. \`write\` pastes headings, lists and tables as blocks. Type / for a menu of blocks.`,
  explorer: `File Explorer. ctrl+l goes to the address bar: type a folder and enter. ctrl+f searches, f2 renames, ctrl+shift+n new folder, alt+up goes up, alt+enter properties, ctrl+shift+6 details view. To open a document by name use \`file\`.`,
  pdf: `A PDF. \`read\` gives its text. ctrl+f finds words, ctrl+shift+n goes to a page.`,
  web: `A web page. \`read\` gives its full text, cheaper and more exact than scrolling through pictures. ctrl+f finds a word. For research: search, open the 2 or 3 best results, prefer official and recent sources, \`note\` each fact with its source, compare, then answer. When sources disagree say so.`,
};

const MENTIONS = [
  [/\bgoogle docs?\b/i, 'gdocs'], [/\bgoogle sheets?\b|\bgoogle spreadsheets?\b/i, 'gsheets'], [/\bgoogle slides?\b/i, 'gslides'], [/\bgmail\b/i, 'gmail'],
  [/\bgoogle calendar\b/i, 'gcalendar'], [/\bgoogle drive\b/i, 'gdrive'], [/\bexcel\b/i, 'excel'], [/\b(?:microsoft|ms|in|open|use|with) word\b|\bword (?:doc|document|file)\b/i, 'word'],
  [/\bpower ?point\b/i, 'powerpoint'], [/\boutlook\b/i, 'outlook'], [/\b(?:vs|visual studio) code\b/i, 'vscode'], [/\b(?:terminal|powershell|command prompt)\b/i, 'terminal'],
  [/\bgit ?hub\b/i, 'github'], [/\bnotion\b/i, 'notion'], [/\bslack\b/i, 'slack'], [/\b(?:microsoft|ms|on|in) teams\b/i, 'teams'],
  [/\b(?:research|find out|compare|look into|cheapest|best rated|reviews? of)\b/i, 'web'],
];

/** The programs a request talks about, at most three. */
const mentioned = (text) => MENTIONS.filter(([re]) => re.test(text)).map(([, key]) => key).slice(0, 3);

// Requests that go better with a moment's thought before the first click.
const HARD = /\b(?:analy[sz]e|compare|research|plan|organi[sz]e|figure out|work out|budget|forecast|formula|pivot|chart|graph|report|presentation|essay|proposal|debug|fix (?:the|this|my)|refactor|error|bug|write (?:a|an|the|some) (?:script|program|function|report|letter|essay|proposal)|calculate|reconcile|categori[sz]e|schedule|itinerary|cheapest|best|step by step|each|every|for all)\b/i;
function demanding(text) {
  const n = text.trim().split(/\s+/).length;
  const joints = (text.match(/\b(?:and|then|after|so that|unless|if|but)\b|[,;]/gi) || []).length;
  return n >= 40 || (n >= 8 && HARD.test(text)) || (n >= 18 && joints >= 3);
}

// Things worth asking for, shown on the bar while that program is in front.
const WRITING = ['Proofread this', 'Make it shorter', 'Summarize this document'];
const TABLES = ['Summarize this sheet', 'Add a total row', 'Make a chart of this'];
const MAIL = ['Summarize this email', 'Draft a reply', 'Find unread emails'];
const CODING = ['Explain this file', 'Fix the first problem', 'Run the tests'];
const DECK = ['Add a slide', 'Tighten this slide', 'Write speaker notes'];
const IDEAS = {
  gdocs: WRITING, word: WRITING, notion: WRITING, gsheets: TABLES, excel: TABLES, excelweb: TABLES, gmail: MAIL, outlook: MAIL, outlookweb: MAIL,
  vscode: CODING, visualstudio: CODING, jetbrains: CODING, gslides: DECK, powerpoint: DECK,
  terminal: ['What went wrong here?', 'Explain this output', 'What’s in this folder?'], github: ['Summarize this page', 'Show open issues', 'Explain this code'],
  gcalendar: ['What’s on today?', 'Add an event', 'When am I free?'], explorer: ['Find my latest PDF', 'Open my downloads', 'New folder here'],
  pdf: ['Summarize this PDF', 'Find the key dates', 'Explain this page'], web: ['Summarize this page', 'Find the main point', 'New tab'],
};

module.exports = { IDEAS, pageTitle, appOf, mentioned, demanding, GUIDES };
