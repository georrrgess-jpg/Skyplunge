'use strict';
// Google's programs in the browser.
const { FORMULAS, WRITING, TABLES, MAIL, DECK } = require('./office');
const { WEB } = require('./ways');

const MENUS = 'Any menu command: key alt+/ (Tool finder), wait for the box, type its name, enter.';
const NEW = /\b(?:new|another|start|create|blank)\b/i;

const programs = [
  {
    key: 'gdocs', page: /(?:^| [-–] )Google Docs$/i, said: /\bgoogle docs?\b/i, ideas: WRITING,
    guide: `Google Docs. Click the page once first. \`write\` for anything longer than a line: headings, lists and tables arrive formatted. \`read\` gives the whole text. ${MENUS} It saves by itself, ctrl+z takes back.`,
    more: [
      [/\b(?:headings?|titles?|styles?|bullets?|lists?|normal text|format|structure|chapters?)\b/i, 'ctrl+alt+1..6 heading, ctrl+alt+0 normal, ctrl+shift+8 bullets, ctrl+shift+7 numbers, ctrl+\\ clears formatting.'],
      [/\b(?:new|next|separate|own|blank) page|\bpage breaks?/i, 'ctrl+enter starts a new page.'],
      [/\blinks?\b/i, 'ctrl+k makes a link.'],
      [NEW, 'New document: open https://docs.new'],
    ],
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
    guide: `Google Sheets. Never click cells: \`cell B7\` jumps, \`cell A1:C10\` selects. Enter tables and formulas with one \`fill A1 ...\`. \`read\` gives the data; do it before any change. ${MENUS} It saves by itself, ctrl+z takes back.`,
    more: [
      [/\b(?:formats?|numbers?|currency|percent|decimals?|dollars?|euros?|pounds?|money)\b|[%$€£]/i, 'Formats: ctrl+shift+1 number, ctrl+shift+4 currency, ctrl+shift+5 percent.'],
      [/\b(?:formulas?|every row|each row|fill|copy|paste|values)\b/i, 'ctrl+d fills down, ctrl+shift+v pastes values only.'],
      [/\b(?:next|other|another|new|second) (?:sheet|tab)\b/i, 'ctrl+shift+pagedown next sheet, shift+f11 new sheet.'],
      [NEW, 'New file: open https://sheets.new'],
    ],
    jobs: [
      ...FORMULAS,
      [/\b(?:totals?|sum|add (?:up|them))\b/i, 'Total: `fill B12 =SUM(B2:B11)`.'],
      [/\bsort|\b(?:alphabetical|highest|lowest|largest|smallest)\b/i, 'Sort: select all the data with its header, alt+/, type "sort range", Advanced options, tick header row, choose the column. A sorted copy: =SORT(A2:C,2,FALSE).'],
      [/\bfilter|\bonly (?:show|the ones)\b/i, 'Filter: go into the data, alt+/, type "create a filter", enter; then click the funnel in the header. For others in the same file take a filter view, or it changes what they see. A filtered copy: =FILTER(A2:C,B2:B="Food").'],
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
      [/\bversions?\b|\bhistory\b|\brestore\b/i, 'Who changed a cell: right-click it, press Show edit history. The whole file: ctrl+alt+shift+h; restoring replaces what is there: confirm.'],
      [/\bprotect|\block\b/i, 'Protect: select, alt+/, type "protect", Set permissions, choose who may edit.'],
      [/\breplace\b|\bfind all\b/i, 'Replace: ctrl+h, `set Find: ...`, `set Replace with: ...`, press Replace all.'],
      [/\bwrap|\bmerge|\bborders?\b|\bcolumn width|\bfit\b/i, 'Wrap, merge and borders: alt+/ and the name. Fit a column: right-click its letter, Resize column, Fit to data.'],
      [/\bdates?\b|\bdays (?:until|between|left)\b/i, 'Dates: ctrl+; writes today, =TODAY() stays current, =B2-A2 gives days, =EDATE(A2,1) a month later.'],
      [/\b(?:stock|share) price|\bexchange rate|\bcurrency\b/i, 'Live figures: =GOOGLEFINANCE("NASDAQ:AAPL"), =GOOGLEFINANCE("CURRENCY:USDEUR").'],
    ],
  },
  {
    key: 'gslides', page: /(?:^| [-–] )Google Slides$/i, said: /\bgoogle slides?\b/i, ideas: DECK,
    guide: `Google Slides. ctrl+m new slide, double-click a box to type in it, esc leaves it, tab goes on to the next, enter starts typing there. One message a slide, 3 to 5 short points in its own boxes. ${MENUS} It saves by itself, ctrl+z takes back.`,
    more: [
      [/\b(?:like this|same (?:slide|look)|duplicate|copy|another one)\b/i, 'ctrl+d duplicates the slide or box.'],
      [NEW, 'New deck: open https://slides.new'],
    ],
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
      [/\bvideo|\byoutube|\bclip\b/i, 'Video: press Insert, press Video, paste its YouTube address or pick one from Drive, press Insert. When it plays is set under Format options.'],
      [/\bbackground/i, 'Background: alt+/, type "change background", enter; choose a colour or picture, Done, or Add to theme for all slides.'],
      [/\bslide numbers?|\bnumber the slides/i, 'Slide numbers: alt+/, type "slide numbers", enter; On, tick Skip title slides, Apply.'],
      [/\bskip|\bhide (?:this |the |that )?slide/i, 'Leaving one out: right-click the small slide on the left, press Skip slide. It stays in the file; the same again brings it back.'],
      [/\bimport|\bfrom (?:another|the other|my old|an old)\b|\bpower ?point (?:file|slides)/i, 'Slides from another deck: alt+/, type "import slides", enter; pick the file, click the slides, press Import slides.'],
      [/\bcomments?\b|\bfeedback/i, 'Comment: click what it is about, ctrl+alt+m, type, ctrl+enter posts it.'],
      [/\blinks?\b/i, 'Link: select the words or picture, ctrl+k, paste the address or pick a slide, enter.'],
      [/\balign|\bline up|\bgroup\b/i, 'Lining up: click, shift+click the rest, press Arrange, press Align. ctrl+alt+g groups.'],
    ],
  },
  {
    key: 'gmail', page: / - Gmail$|^Gmail(?:$| [-–|:])| - \S+@\S+ - .+ Mail$/i, said: /\bgmail\b/i, ideas: MAIL,
    guide: `Gmail. Search by address: open ${WEB.gmailSearch} (from:, subject:, has:attachment, newer_than:7d, is:unread). \`read\` gives the open email. In a reply use \`write\`. Sending is ctrl+enter and needs a confirm.`,
    more: [
      [/\b(?:write|send|draft|compose|e-?mail (?!from|about|with)\w+|mail (?:to|him|her|them)|tell|invite|ask (?!me)|forward)\b/i, `New message filled in at once: open ${WEB.gmailDraft}, everything URL-encoded.`],
      [/\bforward\b|\breply/i, 'Reply and Forward are buttons below the open email.'],
    ],
    jobs: [
      [/\blabel|\bfolder|\bmove\b|\btidy|\borgani[sz]e/i, 'Labels: tick the emails, press Labels or Move to, type its name, enter. New ones are made there too.'],
      [/\bfilter|\brules?\b|\bautomatically\b/i, 'Filter: the sliders icon in the search box, fill it in, press Create filter, tick what should happen, Create filter.'],
      [/\bsignature|\bout of (?:the )?office|\bautomatic repl|\bauto-?reply|\bvacation|\baway (?:message|until|from|next|this|for)|\b(?:am|be|i[’']m) away\b|\bon holiday/i, `Signature and vacation responder: open ${WEB.gmailSettings}, near the bottom, Save Changes at the very end.`],
      [/\blater\b|\btomorrow morning\b|\bschedul/i, 'Sending later: the arrow next to Send, Schedule send, pick the time (confirm). It waits under Scheduled.'],
      [/\bundo|\bunsend|\brecall/i, 'Unsend: only Undo at the bottom left in the first seconds.'],
      [/\battach/i, 'Attachment: press Attach files, type the full path, enter. Over 25 MB it becomes a Drive link.'],
      [/\bunsubscribe|\bnewsletters?|\bspam/i, 'Newsletters: press More on the left, press Manage subscriptions: all of them with Unsubscribe next to each. That one is Gmail’s own and safe; links inside spam are not. Confirm first.'],
      [/\bmark\b|\bas (?:un)?read\b|\barchive\b|\bdelete\b|\ball (?:the |my )?(?:e-?mails?|messages)/i, 'Many at once: search (older_than:1y, from:NAME), tick the box on top, "Select all conversations that match". Archiving is safe; deleting needs a confirm.'],
    ],
  },
  {
    key: 'gcalendar', page: /^Google Calendar\b|[-–] Google Calendar$| - Calendar - /, said: /\bgoogle calendar\b/i, ideas: ['What’s on today?', 'Add an event', 'When am I free?'],
    guide: 'Google Calendar. `read` gives the events in view. Keys when no box is focused: t today, d day, w week, m month.',
    more: [
      [/\b(?:add|new|create|put|plan|schedul\w*|book|set up|make|enter|invite|remind|meeting|appointment|event|dinner|lunch|call|party)\b/i, `New event: open ${WEB.googleEvent}, URL-encoded, their local time, without what is not known. Then press Save; confirm if people are invited.`],
    ],
    jobs: [
      [/\bevery\b|\brepeat|\brecurring|\bweekly|\bdaily/i, 'Repeating: in the open event change "Does not repeat", or add &recur=RRULE:FREQ=WEEKLY to the address.'],
      [/\bmove\b|\breschedul|\bpostpone|\bput off|\bpush\b|\bchange the (?:time|day)/i, 'Moving: click the event, the pencil, change the time, Save. Guests are told only if you choose Send (confirm).'],
      [/\bfree\b|\bavailable|\bfind a time/i, 'Free time: week view and `read`; with guests, the Find a time tab in the open event.'],
      [/\bvideo|\bmeet\b/i, 'Video call: press Add Google Meet video conferencing in the event.'],
    ],
  },
  {
    key: 'gdrive', page: /Google Drive$/i, said: /\bgoogle drive\b/i, ideas: ['Find a file', 'What changed lately?', 'Make a new folder'],
    guide: `Google Drive. Search: open ${WEB.driveSearch} (also type:pdf, owner:me, after:2026-01-01). Double-click opens, f2 renames; right-click has Share, Organize, Make a copy and Download. Sharing and deleting need a confirm.`,
    more: [
      [NEW, 'New files: https://docs.new, https://sheets.new, https://slides.new, https://forms.new.'],
      [/\bupload|\b(?:put|add|save|copy) .*\b(?:in|to|on|into)\b/i, 'Upload: press New, press File upload, type the full path.'],
    ],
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
    key: 'gmaps', page: /(?:^|[-–] )Google Maps$/i, said: /\bgoogle maps\b|\bdirections (?:to|from)|\bhow (?:far|long) (?:is|does) .*\b(?:drive|get|walk)|\bflights? (?:to|from)\b/i, ideas: ['How do I get home?', 'Find coffee nearby', 'How long is the drive?'],
    guide: 'Maps and travel. The addresses do the work: fill one in, URL-encoded, open it, then `read`. Confirm bookings.',
    more: [
      [/\b(?:directions?|routes?|how (?:far|long)|driv(?:e|ing)|walk|by (?:car|train|bus|bike|foot)|get (?:to|home|there|from)|way (?:to|home)|traffic|commute)\b/i, `Route: ${WEB.route} (or walking, bicycling, transit); leave origin out for here.`],
      [/\b(?:near(?:by|est)?|close to|around|where (?:is|are)|restaurants?|coffee|caf\S+|shops?|stores?|pharmac\w+|open now|find)\b/i, `Place: ${WEB.place}.`],
      [/\bfl(?:y|ights?|ying)\b/i, `Flights: ${WEB.flights}.`],
      [/\bhotels?|\bstay\b|\brooms?\b|\baccommodation/i, `Hotels: ${WEB.hotels}.`],
    ],
  },
];

module.exports = { programs };
