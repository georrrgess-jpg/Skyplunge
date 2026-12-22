'use strict';
// Google's programs in the browser.
const { FORMULAS, WRITING, TABLES, MAIL, DECK } = require('./office');

const MENUS = 'Any menu command: key alt+/, wait for the box, type its name, enter.';

const programs = [
  {
    key: 'gdocs', page: /(?:^| [-–] )Google Docs$/i, said: /\bgoogle docs?\b/i, ideas: WRITING,
    guide: `Google Docs. Click the page once first. \`write\` for anything longer than a line: headings, lists and tables arrive formatted. \`read\` gives the whole text. ${MENUS} Keys: ctrl+alt+1..6 heading, ctrl+alt+0 normal, ctrl+shift+8 bullets, ctrl+shift+7 numbers, ctrl+k link, ctrl+h replace, ctrl+enter page break, ctrl+\\ clear formatting. Saves by itself. New: https://docs.new`,
    jobs: [
      [/\btable of contents|\bcontents page/i, 'Contents: headings need heading styles. Go to the start, alt+/, type "table of contents", choose with or without page numbers.'],
      [/\bpage numbers?|\bheaders?\b|\bfooters?\b/i, 'Page numbers: alt+/, type "page numbers", enter. Header: ctrl+alt+o then ctrl+alt+h; footer: ctrl+alt+o then ctrl+alt+f.'],
      [/\bmargins?\b|\blandscape|\borientation|\bpaper size|\ba4\b|\bpageless/i, 'Page setup: File, press Page setup; orientation, size, margins; OK.'],
      [/\b(?:pdf|word) (?:copy|file|version)|\bexport|\bdownload|\bpdf\b/i, 'Copy as PDF or Word: press File, press Download, press the kind. It lands in Downloads.'],
      [/\bshare\b|\baccess\b|\bpermission|\blink to\b/i, 'Sharing: press Share, the address, enter, choose Viewer, Commenter or Editor. Confirm before Send, and before "Anyone with the link".'],
      [/\bcomments?\b|\bfeedback/i, 'Comment: select the words, ctrl+alt+m, type, ctrl+enter posts it.'],
      [/\bsuggest|\btrack(?:ed)? changes?|\bredline/i, 'Suggesting: ctrl+alt+shift+x suggests instead of changing, ctrl+alt+shift+z goes back to editing.'],
      [/\breplace\b|\bchange every\b/i, 'Replace everywhere: ctrl+h, `set Find: ...`, `set Replace with: ...`, press Replace all.'],
      [/\brename|\btitle of (?:the )?doc/i, 'Rename: click the name at the top left, ctrl+a, type, enter.'],
      [/\bcolumns?\b|\bnewsletter/i, 'Columns: select the text, press Format, press Columns, pick the picture with two.'],
      [/\bspacing|\bdouble.?spaced?/i, 'Line spacing: ctrl+a, press Format, press Line & paragraph spacing, press Double.'],
      [/\b(?:picture|image|photo|logo)\b/i, 'Picture: press Insert, press Image, press Upload from computer, type the full path, enter; or Search the web.'],
      [/\btable\b/i, 'Table: `write` with | a | b | rows makes one. tab in the last cell adds a row; right-click for the rest.'],
      [/\bword count|\bhow many words/i, 'Word count: ctrl+shift+c.'],
      [/\bversions?\b|\bhistory\b|\brestore\b|\bearlier\b/i, 'Earlier versions: ctrl+alt+shift+h. Restoring replaces what is there: confirm.'],
      [/\btranslat/i, 'Translate: press Tools, press Translate document, name and language; it makes a copy.'],
      [/\bfoot ?notes?/i, 'Footnote: ctrl+alt+f.'],
      [/\bspell|\bgrammar|\bproofread|\btypos?\b/i, 'Proofread: `read` it all, then correct with ctrl+h so the layout stays. ctrl+alt+x goes through what Google found.'],
      [/\bcopy of|\ba copy\b|\bduplicate|\btemplate/i, 'A copy: press File, press Make a copy, name, press Make a copy.'],
      [/\bdictat|\bvoice typ/i, 'Voice typing: ctrl+shift+s, then the microphone; it also hears you, so stay quiet.'],
    ],
  },
  {
    key: 'gsheets', page: /(?:^| [-–] )Google Sheets$/i, said: /\bgoogle (?:sheets?|spreadsheets?)\b/i, ideas: TABLES,
    guide: `Google Sheets. Never click cells: \`cell B7\` jumps, \`cell A1:C10\` selects. Enter tables and formulas with one \`fill A1 ...\`. \`read\` gives the data; do it before any change. ${MENUS} Keys: ctrl+shift+1 number, ctrl+shift+4 currency, ctrl+shift+5 percent, ctrl+shift+v paste values, ctrl+d fill down, ctrl+shift+pagedown next sheet, shift+f11 new sheet. New: https://sheets.new`,
    jobs: [
      ...FORMULAS,
      [/\b(?:totals?|sum|add (?:up|them))\b/i, 'Total: `fill B12 =SUM(B2:B11)`.'],
      [/\bsort|\b(?:alphabetical|highest|lowest|largest|smallest)\b/i, 'Sort: select all the data with its header, alt+/, type "sort range", Advanced options, tick header row, choose the column. A sorted copy: =SORT(A2:C,2,FALSE).'],
      [/\bfilter|\bonly (?:show|the ones)\b/i, 'Filter: go into the data, alt+/, type "create a filter", enter; then click the funnel in the header. A filtered copy: =FILTER(A2:C,B2:B="Food").'],
      [/\b(?:chart|graph|plot|diagram)\b/i, 'Chart: select labels and numbers, alt+/, type "insert chart", enter. The kind, title and series are in the pane on the right.'],
      [/\bpivot|\bbreak ?down\b|\bsummar\w+ (?:it |this |the data )?by\b/i, 'Pivot table: select the data, alt+/, type "pivot table", press Create, then Add rows and values on the right. Or =QUERY(A:C,"select A,sum(C) group by A",1).'],
      [/\bduplicat/i, 'Duplicates: select, alt+/, type "remove duplicates", tick header row. A clean copy: =UNIQUE(A2:A).'],
      [/\bsplit\b|\bseparate\b/i, 'Split: =SPLIT(A2," ") next to it, or alt+/, "split text to columns".'],
      [/\bhighlight|\bcolou?r\b.*\b(?:cells?|rows?|red|green|yellow|over|under)\b|\bconditional\b/i, 'Colour by value: select, alt+/, type "conditional formatting", choose the rule and colour on the right, Done. Whole rows: Custom formula such as =$D2="Late".'],
      [/\bfreeze|\bheader (?:row )?visible|\bstays? (?:on top|visible)\b/i, 'Freeze: alt+/, type "freeze 1 row", enter.'],
      [/\bdrop ?-?down|\bvalidation|\bcheck ?box(?:es)?\b/i, 'Drop-down: select the cells, alt+/, type "dropdown", enter, list the choices on the right, Done. "checkbox" works the same way.'],
      [/\b(?:insert|delete|add|remove) (?:a |an |the |some |\d+ )?(?:empty |blank |new )?(?:rows?|columns?)/i, 'Rows and columns: alt+/, type "insert 1 row above" or "delete row 5". shift+space selects the row, ctrl+space the column.'],
      [/\bpdf\b|\bcsv\b|\bexport|\bdownload/i, 'Other format: press File, press Download, press PDF, Excel or CSV. It lands in Downloads.'],
      [/\bshare\b|\baccess\b|\bpermission/i, 'Sharing: press Share, the address, enter, the role. Confirm before Send, and before "Anyone with the link".'],
      [/\bother (?:sheet|file)|\bimport/i, 'From another file: =IMPORTRANGE("address","Sheet1!A:C"), then press Allow access in the cell. A CSV: File, Import, Upload.'],
      [/\bprotect|\block\b/i, 'Protect: select, alt+/, type "protect", Set permissions, choose who may edit.'],
      [/\breplace\b|\bfind all\b/i, 'Replace: ctrl+h, `set Find: ...`, `set Replace with: ...`, press Replace all.'],
      [/\bwrap|\bmerge|\bborders?\b|\bcolumn width|\bfit\b/i, 'Wrap, merge and borders: alt+/ and the name. Fit a column: right-click its letter, Resize column, Fit to data.'],
      [/\bdates?\b|\bdays (?:until|between|left)\b/i, 'Dates: ctrl+; writes today, =TODAY() stays current, =B2-A2 gives days, =EDATE(A2,1) a month later.'],
      [/\b(?:stock|share) price|\bexchange rate|\bcurrency\b/i, 'Live figures: =GOOGLEFINANCE("NASDAQ:AAPL"), =GOOGLEFINANCE("CURRENCY:USDEUR").'],
    ],
  },
  {
    key: 'gslides', page: /(?:^| [-–] )Google Slides$/i, said: /\bgoogle slides?\b/i, ideas: DECK,
    guide: `Google Slides. ctrl+m new slide, ctrl+d duplicate, double-click a box to type in it, esc leaves it, tab goes on to the next, enter starts typing there. One message a slide, 3 to 5 short points in its own boxes. ${MENUS} ctrl+f5 presents. New: https://slides.new`,
    jobs: [
      [/\b(?:make|create|build|prepare|write) .*\b(?:presentation|deck|slides)|\bslides? (?:about|on)\b/i, 'A whole deck fast: outline first (title, 4 to 8 slides, close). On each: double-click the title, type, esc, tab, enter, type the points, esc, ctrl+m. Theme last. Then look at them all.'],
      [/\btheme|\bdesign|\blook (?:good|better|nice)|\bcolou?rs?\b/i, 'Theme: press Theme above the slide, pick one in the pane on the right.'],
      [/\blayout/i, 'Layout: press Layout above the slide, pick by picture.'],
      [/\b(?:picture|image|photo|logo)\b/i, 'Picture: press Insert, press Image, press Upload from computer, the full path, enter; or Search the web.'],
      [/\b(?:chart|graph)\b/i, 'Chart: press Insert, press Chart, the kind; then Open source changes its numbers in Sheets, and Update brings them in.'],
      [/\btable\b/i, 'Table: press Insert, press Table, pick the size.'],
      [/\bdiagram|\bprocess\b|\btimeline/i, 'Diagram: press Insert, press Diagram, press Timeline, Process or another, pick a style.'],
      [/\banimat|\btransition/i, 'Motion: press Slide, press Transition; one Fade for all slides is enough.'],
      [/\bnotes\b/i, 'Speaker notes: click "Click to add speaker notes" under the slide, `write`.'],
      [/\bpdf\b|\bpower ?point\b|\bexport|\bdownload/i, 'Other format: press File, press Download, press PDF or Microsoft PowerPoint.'],
      [/\bshare\b|\baccess\b/i, 'Sharing: press Share, the address, enter, the role. Confirm before Send.'],
      [/\b(?:re-?order|move) .*slides?/i, 'Moving slides: click the small one on the left, ctrl+up or ctrl+down.'],
      [/\bevery slide|\ball (?:the )?slides|\bfont/i, 'Every slide at once: press Slide, press Edit theme, change the top one.'],
      [/\bpresent/i, 'Presenting: ctrl+f5; Presenter view is under the arrow next to Slideshow.'],
      [/\balign|\bline up|\bgroup\b/i, 'Lining up: click, shift+click the rest, press Arrange, press Align. ctrl+alt+g groups.'],
    ],
  },
  {
    key: 'gmail', page: / - Gmail$|^Gmail\b/i, said: /\bgmail\b/i, ideas: MAIL,
    guide: 'Gmail. New message filled in: open https://mail.google.com/mail/?view=cm&fs=1&to=ADDRESS&su=SUBJECT&body=TEXT, everything URL-encoded. Search: open https://mail.google.com/mail/u/0/#search/WORDS (from:, subject:, has:attachment, newer_than:7d, is:unread). `read` gives the open email. In a reply use `write`. Sending is ctrl+enter and needs a confirm.',
    jobs: [
      [/\blabel|\bfolder|\bmove\b|\btidy|\borgani[sz]e/i, 'Labels: tick the emails, press Labels or Move to, type its name, enter. New ones are made there too.'],
      [/\bfilter|\brules?\b|\bautomatically\b/i, 'Filter: the sliders icon in the search box, fill it in, press Create filter, tick what should happen, Create filter.'],
      [/\bsignature|\bvacation|\bout of office|\baway message/i, 'Signature and vacation responder: open https://mail.google.com/mail/u/0/#settings/general, near the bottom, Save Changes at the very end.'],
      [/\blater\b|\btomorrow morning\b|\bschedul/i, 'Sending later: the arrow next to Send, Schedule send, pick the time (confirm).'],
      [/\bundo|\bunsend|\brecall/i, 'Unsend: only Undo at the bottom left in the first seconds.'],
      [/\battach/i, 'Attachment: press Attach files, type the full path, enter. Over 25 MB it becomes a Drive link.'],
      [/\bunsubscribe|\bnewsletters?|\bspam/i, 'Unsubscribe next to the sender’s name is Gmail’s own and safe; links inside spam are not. Confirm first.'],
      [/\bmark\b|\bread\b|\barchive\b|\bdelete\b/i, 'Many at once: search, tick the box on top, "Select all conversations that match". Archiving is safe; deleting needs a confirm.'],
    ],
  },
  {
    key: 'gcalendar', page: /Google Calendar/i, said: /\bgoogle calendar\b/i, ideas: ['What’s on today?', 'Add an event', 'When am I free?'],
    guide: 'Google Calendar. New event filled in: open https://calendar.google.com/calendar/render?action=TEMPLATE&text=TITLE&dates=20260131T140000/20260131T150000&details=TEXT&location=PLACE&add=EMAIL, URL-encoded, in the user’s local time. Then press Save, with a confirm if people are invited. Keys when no box is focused: t today, d day, w week, m month. `read` gives the events in view.',
    jobs: [
      [/\bevery\b|\brepeat|\brecurring|\bweekly|\bdaily/i, 'Repeating: in the open event change "Does not repeat", or add &recur=RRULE:FREQ=WEEKLY to the address.'],
      [/\bmove\b|\breschedul|\bchange the time/i, 'Moving: click the event, the pencil, change the time, Save. Guests are told only if you choose Send (confirm).'],
      [/\bfree\b|\bavailable|\bfind a time/i, 'Free time: week view and `read`; with guests, the Find a time tab in the open event.'],
      [/\bvideo|\bmeet\b/i, 'Video call: press Add Google Meet video conferencing in the event.'],
    ],
  },
  {
    key: 'gdrive', page: /Google Drive$/i, said: /\bgoogle drive\b/i, ideas: ['Find a file', 'What changed lately?', 'Make a new folder'],
    guide: 'Google Drive. Search: open https://drive.google.com/drive/search?q=WORDS (also type:pdf, owner:me, after:2026-01-01). New files: https://docs.new, https://sheets.new, https://slides.new, https://forms.new. / goes to the search box, f2 renames, double-click opens. Right-click has Share, Move, Make a copy and Download. Upload: press New, press File upload, type the full path. Sharing and deleting need a confirm.',
  },
  {
    key: 'gforms', page: /Google Forms$/i, said: /\bgoogle forms?\b/i, ideas: ['Make a quiz', 'Add a question', 'Summarize the answers'],
    guide: 'Google Forms. New: https://forms.new. Click "Untitled form" for the title. The + in the bar at the right adds a question; the kind (Multiple choice, Short answer) is a drop-down next to it; enter after each option starts the next. Required is a switch at the bottom of the card. Responses tab: answers, Link to Sheets. press Publish or Send to give it out (confirm), press Preview to try it.',
  },
  {
    key: 'gmeet', page: /^Meet - |^Google Meet\b|^Meet$/i, said: /\bgoogle meet\b|\bmeet (?:call|link)\b/i, ideas: ['Mute me', 'Turn on captions', 'Share my screen'],
    guide: 'Google Meet. New call: https://meet.new. In a call: ctrl+d microphone, ctrl+e camera, c captions, ctrl+alt+h hand, ctrl+alt+c chat, ctrl+alt+p people. press Present now shares the screen: say first what others will see. Check camera and mic before press Join now. The link is under Meeting details.',
  },
  {
    key: 'gmaps', page: /\bGoogle Maps$/i, said: /\bgoogle maps\b|\bdirections (?:to|from)|\bhow (?:far|long) (?:is|does) .*\b(?:drive|get|walk)|\bflights? (?:to|from)\b/i, ideas: ['How do I get home?', 'Find coffee nearby', 'How long is the drive?'],
    guide: 'Maps and travel. Route: open https://www.google.com/maps/dir/?api=1&origin=A&destination=B&travelmode=driving (walking, bicycling, transit); leave origin out for here. Place: https://www.google.com/maps/search/?api=1&query=WORDS. Flights: https://www.google.com/travel/flights?q=flights from A to B on 2026-05-03 returning 2026-05-10. Hotels: https://www.google.com/travel/search?q=hotels in B. URL-encode, then `read`. Confirm bookings.',
  },
];

module.exports = { programs };
