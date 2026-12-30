'use strict';
// Microsoft Office. `guide` goes along whenever the program is at hand, a line
// of `more` or `jobs` only when the request is about that. Key tips such as "alt h o i"
// are pressed one after another; `press` finds a ribbon button by its name.
const { WEB } = require('./ways');
const { inBrowser, asProgram, isLocked } = require('./where');

const WRITING = ['Proofread this', 'Make it shorter', 'Summarize this document'];
const TABLES = ['Summarize this sheet', 'Add a total row', 'Make a chart of this'];
const MAIL = ['Summarize this email', 'Draft a reply', 'Find unread emails'];
const DECK = ['Add a slide', 'Tighten this slide', 'Write speaker notes'];

const FORMULAS = [
  [/\b(?:look ?up|match (?:up )?|from the other (?:sheet|table)|find the price)\b/i, '=XLOOKUP(A2,Sheet2!A:A,Sheet2!B:B,"not found"); in old Excel =INDEX(Sheet2!B:B,MATCH(A2,Sheet2!A:A,0)).'],
  [/\b(?:per|by|each) (?:category|month|person|type|group|region|store)|\bcount how many|\bhow many (?:are|have|of)\b|\bhow much (?:did|do|have) (?:i|we) (?:\w+ )?(?:spen[dt]|pay|paid|earn(?:ed)?)\b|sum ?if|count ?if/i, 'Per group: =SUMIFS(amounts,groups,"Food"), =COUNTIFS(groups,"Food"). By month: =SUMPRODUCT((MONTH(dates)=3)*amounts).'],
  [/\bpercent|%|\bgrowth\b|\bdifference\b|\bchange (?:from|between)\b/i, 'Growth is =(B2-A2)/A2, a share is =B2/SUM(B$2:B$9), both shown with key ctrl+shift+5.'],
  [/\bif\b.*\b(?:then|over|under|above|below|more|less)\b|\bpass or fail\b/i, '=IF(B2>=50,"Pass","Fail"); for several levels =IFS(B2>=90,"A",B2>=80,"B",TRUE,"C").'],
  [/#(?:n\/a|ref|value|div|name)|\berrors? in\b|formula (?:is|isn|does)/i, '#N/A: not found, check spaces and number-or-text. #REF!: a deleted cell. #DIV/0!: use =IFERROR(...,""). #NAME?: a typo. ####: widen the column.'],
];

/** What it means that a file is changed at once, for whoever wants to try something or keep the old one. */
const AUTOSAVE = /\bsav(?:e|ing)\b|\b(?:what if|what happens|try (?:out |what )|experiment|without changing|keep the (?:old|original)|original|another name|a copy|undo|overwr)/i;
const SAVING = 'f12 saves under another name. With AutoSave on (switch at the top left) every change is in the file at once: to try something, first File, Save a Copy; ctrl+z takes it back.';
/** Said of something in the calendar, not of a file or an email. */
const LATER = /\b(?:move|shift|push|postpone|put off|resched\w*)\b.*\b(?:to|until|by|for)\b.*(?:day\b|\btomorrow|\bmorning|\bafternoon|\bevening|\bweek\b|\bo[’']?clock|\d\s?(?:am|pm|:\d\d))/i;
const LOCKED = 'This file is locked (Protected View): nothing can be changed before press Enable Editing, and that only if the user trusts where it came from.';

/** Said of mail in either Outlook, as in Gmail. */
const UNANSWERED = /\bunanswered|\b(?:not|never|hasn[’']?t|haven[’']?t|didn[’']?t|nobody|who) (?:\w+ )?(?:answered|replied|reply|answer|responded|written back)\b|\bstill waiting(?! .*\bfrom me)|\bno (?:answer|reply)\b/i;
const TRIAGE = /\btriage|\bimportant\b|\binbox zero|\bcatch (?:me )?up|\b(?:reply|answer|something) from me\b|\bwhat[’']?s new\b|\b(?:go|run) through (?:my |the |all )?(?:\w+ )?(?:inbox|e-?mails?|mail)|\bneeds? (?:an answer|a reply|me|my attention)|\bdeal with\b/i;
const IGNORE = /\bignore\b|\bstop .*\b(?:replies|this (?:thread|conversation))|\bmute\b|\b(?:leave|out of) (?:me out of )?(?:this|that) (?:conversation|thread)/i;
const FOCUSED = /\bfocus(?:ed)? (?:in)?box|\bfocused\b|\bother tab|\btwo (?:inboxes|tabs)/i;

const programs = [
  {
    key: 'excel', exe: ['excel'], said: /\bexcel\b/i, ideas: TABLES,
    guide: 'Excel. Never click cells: `cell B7` jumps, `cell A1:C10` selects, `cell Sheet2!A1` changes sheet. Enter tables and formulas with one `fill A1 ...`. `read` gives the data; do it before any change. While a cell is being edited most buttons are dead: esc first. Any command: key alt+q, its name, enter.',
    more: [
      [/\b(?:formats?|numbers?|currency|percent|decimals?|dollars?|euros?|pounds?|money|prices? (?:as|with))\b|[%$€£]/i, 'Formats: ctrl+shift+1 number, ctrl+shift+4 currency, ctrl+shift+5 percent, ctrl+1 all of them.'],
      [/\b(?:new|fill|formulas?|columns?|table|budget|tracker|make|create|enter|list|every row|each row)\b/i, 'ctrl+d fills down, alt h o i fits the columns.'],
      [AUTOSAVE, SAVING],
      [null, LOCKED, isLocked],
    ],
    jobs: [
      ...FORMULAS,
      [/\b(?:totals?|sum|add (?:up|them))\b/i, 'Total: `cell` just below the numbers, key alt+= enter. For many columns select that whole row of cells first.'],
      [/\bsort|\b(?:alphabetical|highest|lowest|largest|smallest)\b/i, 'Sort: go to one cell of that column, key alt a s a (A to Z) or alt a s d (Z to A). Never select one column alone, that tears the rows apart.'],
      [/\bfilter|\bonly (?:show|the ones)\b/i, 'Filter: key ctrl+shift+l, `cell` on the header, key alt+down, type in its search box, enter. Again ctrl+shift+l removes it.'],
      [/\b(?:chart|graph|plot|diagram)\b/i, 'Chart: select labels and numbers with `cell A1:B8`, key alt+f1. Click its title to rename it. Another kind: press Change Chart Type. Lines for time, columns to compare.'],
      [/\bpivot|\bbreak ?down\b|\bsummar\w+ (?:it |this |the data )?by\b/i, 'Pivot table: go to a cell in the data, key alt n v t, enter. Then tick the fields by name in the pane on the right; numbers go to Values by themselves.'],
      [/\bduplicat/i, 'Duplicates: select the data, key alt a m, enter. It tells how many went; pass that on.'],
      [/\bsplit\b|\bseparate\b|\bfirst and last names?\b|\bseparat\w+ columns/i, 'Split a column: write the first result next to it, go to the cell below, key ctrl+e (Flash Fill). Or select it and key alt a e.'],
      [/\bhighlight|\bcolou?r\b.*\b(?:cells?|rows?|red|green|yellow|over|under)\b|\bconditional\b/i, 'Colour by value: select, key alt h l h, then Greater Than or Text that Contains; or alt h l n for a rule with a formula such as =$D2<TODAY().'],
      [/\bfreeze|\bheader (?:row )?visible|\bstays? (?:on top|visible)\b/i, 'Freeze: key alt w f r keeps the top row, alt w f c the first column, alt w f f all above and left of the cell.'],
      [/\bdrop ?-?down|\bvalidation|\bonly allow\b/i, 'Drop-down in cells: select them, key alt a v v, `set Allow: List`, `set Source: Yes,No`, enter.'],
      [/\b(?:insert|delete|add|remove) (?:a |an |the |some |\d+ )?(?:empty |blank |new )?(?:rows?|columns?)/i, 'Rows and columns: key shift+space takes the row, ctrl+space the column; then ctrl+shift+= inserts and ctrl+- deletes.'],
      [/\bprint|\bone page\b/i, 'Print: key ctrl+p, then change "No Scaling" to "Fit Sheet on One Page". Only a part: select it, key alt p r s first.'],
      [/\bpdf\b|\bcsv\b|\bexport/i, 'Other format: key f12, `set Save as type: PDF` (or CSV UTF-8), enter. CSV keeps only this sheet and no formulas.'],
      [/\btable\b|\bformat (?:it|this|nicely)|\blook (?:good|nice|better|professional)/i, 'Neat table: go to a cell in it, key ctrl+t enter; it gets a filter, stripes and formulas that fill down. Then fit the columns.'],
      [/\bmerge|\bwrap|\bborders?\b|\bcent(?:er|re)\b/i, 'Merge and centre: alt h m c. Wrap text: alt h w. All borders: alt h b a. Prefer not to merge inside data; it breaks sorting.'],
      [/\breplace\b|\bfind all\b/i, 'Find and replace: key ctrl+h, `set Find what: ...`, `set Replace with: ...`, press Replace All, then read out how many.'],
      [/\bhide\b|\bunhide\b|\bgroup\b/i, 'Hide rows ctrl+9, columns ctrl+0; to bring back, select both neighbours and key ctrl+shift+9 or right-click, Unhide. Group: alt+shift+right.'],
      [/\b(?:new|another|rename|copy|duplicate) (?:the )?(?:work)?sheet|\bsheet tab/i, 'Sheets: shift+f11 new, alt h o r rename, ctrl+pagedown next, alt h o m move or copy.'],
      [/\bbudget|\btracker|\bexpenses?\b|\binventory|\btimesheet/i, 'A tracker: one row per item with Date, Item, Category, Amount; key ctrl+t; beside it a small summary with =SUMIFS per category and a total. Inputs in one place, formulas everywhere else.'],
      [/\btoday'?s date|\bdates?\b|\bdays (?:until|between|left)\b/i, 'Dates: key ctrl+; writes today, =TODAY() stays current, =B2-A2 gives days, =EDATE(A2,1) a month later, =NETWORKDAYS(A2,B2) working days.'],
    ],
  },
  {
    key: 'word', exe: ['winword'], page: /\.docx\b|^Word$|[-–|] (?:Microsoft )?Word(?: Online| for the web)?$/, said: /\b(?:microsoft|ms|in|open|use|with) word\b|\bword (?:doc|document|file)\b/i, ideas: WRITING,
    guide: 'Word. Use `write` for anything longer than a line: headings, lists and tables arrive formatted. `read` gives the whole text. ctrl+end goes to the end. Any command: key alt+q, its name, enter.',
    more: [
      [/\b(?:headings?|titles?|styles?|bullets?|lists?|normal text|format|structure|chapters?)\b/i, 'ctrl+alt+1..3 heading, ctrl+shift+n normal text, ctrl+shift+l bullets.'],
      [/\balign|\bcent(?:er|re)|\bjustif|\b(?:left|right) side/i, 'ctrl+l left, ctrl+e centred, ctrl+r right, ctrl+j both sides.'],
      [/\b(?:new|next|separate|own|blank) page|\bpage breaks?/i, 'ctrl+enter starts a new page.'],
      [AUTOSAVE, SAVING, asProgram],
      [null, LOCKED, isLocked],
    ],
    jobs: [
      [/\btable of contents|\bcontents page|\btoc\b/i, 'Contents: the headings must have heading styles (ctrl+alt+1..3). Go to the start, `menu References > Table of Contents`, pick the first. Refresh it later with f9 inside it.'],
      [/\bpage numbers?/i, 'Page numbers: `menu Insert > Page Number > Bottom of Page`, then pick a style. Leave the footer with esc.'],
      [/\bheaders?\b|\bfooters?\b|\bletterhead/i, 'Header or footer: double-click the top or bottom margin, type, esc. For another first page tick Different First Page.'],
      [/\bmargins?\b|\blandscape|\bportrait|\borientation|\bpaper size|\ba4\b/i, 'Page: `menu Layout > Orientation > Landscape`, the same with Margins and Size.'],
      [/\bcolumns?\b|\bnewsletter/i, 'Columns: select the text, `menu Layout > Columns > Two`. A column break is ctrl+shift+enter.'],
      [/\b(?:line )?spacing|\bdouble.?spaced?/i, 'Line spacing: ctrl+a, then ctrl+1 single, ctrl+5 one and a half, ctrl+2 double.'],
      [/\bfont|\btext size|\bbigger|\bsmaller/i, 'Font: select, key ctrl+d, `set Font: Calibri`, `set Size: 12`, enter. One step bigger or smaller: ctrl+] and ctrl+[.'],
      [/\breplace\b|\bchange every\b|\beverywhere\b|\bthroughout\b|\bin (?:the whole|all of the) document/i, 'Replace everywhere: key ctrl+h, `set Find what: ...`, `set Replace with: ...`, press Replace All, then tell how many.'],
      [/\btrack(?:ed)? changes?|\bsuggest|\breview(?:ing)? (?:the |these |all )?changes|\b(?:accept|reject)\b|\bredline/i, 'Track changes: ctrl+shift+e on and off. Review tab: press Accept or Reject for the change at the cursor; the arrow under Accept has Accept All Changes.'],
      [/\bcomments?\b/i, 'Comment: select the words, key ctrl+alt+m, type, ctrl+enter posts it. Reply by clicking the comment first.'],
      [/\btable\b/i, 'Table: `write` with | a | b | rows makes one. Inside it tab goes to the next cell and adds a row at the end; Table Design has the styles, Layout inserts rows and merges.'],
      [/\b(?:picture|image|photo|logo)\b/i, 'Picture: `menu Insert > Pictures > This Device`, type the full path, enter. Text flows around it after Layout Options, Square.'],
      [/\bfoot ?notes?|\bend ?notes?/i, 'Footnote: put the cursor after the word, key ctrl+alt+f, type it. Endnote: ctrl+alt+d.'],
      [/\bcitations?|\bbibliography|\breferences\b|\bapa\b|\bmla\b/i, 'Sources: References tab, choose the Style, press Insert Citation, press Add New Source, fill in the fields. At the end press Bibliography.'],
      [/\bword count|\bhow many words|\bhow long is/i, 'Word count: key ctrl+shift+g; it counts only the selection if there is one. esc closes it.'],
      [/\bpdf\b/i, 'PDF: key f12, `set Save as type: PDF`, enter. The Word file stays as it was.'],
      [/\bmail merge|\blabels\b|\benvelopes?|\bto everyone in\b/i, 'Mail merge: Mailings tab, Start Mail Merge, Select Recipients (an Excel list with headers), Insert Merge Field, Preview Results, Finish. Always preview before finishing; sending needs a confirm.'],
      [/\bspell|\bgrammar|\bproofread|\btypos?\b/i, 'Proofread: `read` it all first. Correct single words with ctrl+h so the layout stays; never paste the whole text back. f7 lists what Word itself finds.'],
      [/\bwatermark|\bdraft stamp|\bconfidential/i, 'Watermark: `menu Design > Watermark`, pick one or Custom Watermark for your own words.'],
      [/\bresume\b|\bcv\b|\bcover letter|\bletter\b/i, 'Letter or CV: one page, sender and date on top, clear headings, 10.5 to 12 point, nothing invented: ask for facts you lack.'],
      [/\bcompare\b|\bdifferences? between\b/i, 'Compare two versions: Review, Compare, Compare; choose the original and the revised file; changes show as tracked.'],
      [/\bclear (?:the )?format|\bweird format|\bpaste without/i, 'Clean up: select, key ctrl+space clears the letters, ctrl+q the paragraph. Paste as plain text: ctrl+shift+v.'],
    ],
  },
  {
    key: 'powerpoint', exe: ['powerpnt'], page: /\.pptx\b|^PowerPoint$|[-–|] (?:Microsoft )?PowerPoint(?: Online| for the web)?$/, said: /\bpower ?point\b/i, ideas: DECK,
    guide: 'PowerPoint. ctrl+m new slide, tab moves between boxes, f2 edits the selected box, esc leaves it, ctrl+enter next box. Put title and text in the slide’s own boxes: one message a slide, 3 to 5 short points. Any command: key alt+q, its name, enter.',
    more: [
      [/\b(?:like this|same (?:slide|look)|duplicate|copy|another one)\b/i, 'ctrl+d duplicates the slide or box.'],
      [AUTOSAVE, SAVING, asProgram],
      [null, LOCKED, isLocked],
    ],
    jobs: [
      [/\b(?:make|create|build|prepare|write) .*\b(?:presentation|deck|slides|power ?point)|\bslides (?:about|on)\b/i, 'A whole deck fast: outline first (title, 4 to 8 slides, close). On each: ctrl+enter to the title, type, ctrl+enter to the text, type, ctrl+m. Then look at them all.'],
      [/\blayout|\btwo columns|\btitle only/i, 'Layout: `menu Home > Layout > NAME`. Reset next to it puts boxes back in place.'],
      [/\btheme|\bdesign|\blook (?:good|better|nice|professional)|\bbeautiful|\bcolou?rs?\b/i, 'Look: press Design, pick a theme, then a Variant. press Designer suggests layouts for this slide in a pane on the right; click one.'],
      [/\b(?:picture|image|photo|logo)\b/i, 'Picture: `menu Insert > Pictures > This Device`, type the full path, enter. Stock Images are in the same menu.'],
      [/\b(?:chart|graph)\b/i, 'Chart: `menu Insert > Chart`, choose, enter. A small sheet opens: `fill A1 ...` there if it accepts it, then close it.'],
      [/\btable\b/i, 'Table: `menu Insert > Table > Insert Table`, set columns and rows, enter. tab moves on through the cells.'],
      [/\bsmart ?art|\bprocess\b|\btimeline|\borg(?:ani[sz]ation)? chart|\bdiagram/i, 'Bullets into a diagram: click in the text, `menu Home > Convert to SmartArt`, pick one.'],
      [/\btransitions?\b|\bmorph/i, 'Transitions: press Transitions, press Fade or Morph, press Apply To All. One calm kind for the whole deck.'],
      [/\banimat|\bone (?:after (?:another|the other)|by one|at a time)\b|\bfade in\b|\bfly in\b/i, 'Animation: select the box, press Animations, press Appear or Fade; Effect Options, By Paragraph shows points one at a time. Animation Pane has the order.'],
      [/\b(?:speaker )?notes\b/i, 'Speaker notes: press Notes at the bottom, click the box under the slide, `write`. f6 also moves there.'],
      [/\bpresent(?:ing|er)?\b|\bslide ?show|\brehears|\bstart (?:the|my) presentation/i, 'Presenting: f5, shift+f5 from this slide; b makes it black, a number and enter jumps to that slide, ctrl+p pen, esc ends. alt+f5 rehearses in Presenter View.'],
      [/\bpdf\b|\bvideo\b|\bmp4\b|\bexport|\bhandout/i, 'Other format: key f12, `set Save as type: PDF` or MPEG-4 Video, enter. Handouts: ctrl+p, change Full Page Slides.'],
      [/\b(?:re-?order|move) .*slides?|\bslide \d+ (?:to|before|after)/i, 'Moving slides: click the small one on the left, ctrl+up or ctrl+down moves it, delete removes it. Slide Sorter in the View tab shows all.'],
      [/\balign|\bline up|\bdistribute|\bgroup\b|\bspac(?:e|ing)\b/i, 'Lining up: click one, shift+click the others, press Shape Format, press Align, pick. ctrl+g groups. Arrow keys nudge.'],
      [/\bslide (?:size|numbers?)|\b16:9|\bfooter|\bwidescreen/i, 'Size: Design, Slide Size. Numbers and footer: `menu Insert > Slide Number`, tick, press Apply to All.'],
      [/\blinks?\b|\bhyperlink|\bbutton\b/i, 'Link: select the words or shape, ctrl+k, paste the address or choose Place in This Document, enter.'],
      [/\bcrop|\bremove (?:the )?background|\btransparen/i, 'Picture tools: click it, press Picture Format, then Crop or Remove Background or Transparency.'],
      [/\b(?:video|audio|music|sound)\b/i, 'Media: press Insert, press Video or Audio, choose the file. Playback tab: Start Automatically, Play Across Slides.'],
      [/\bmaster\b|\bevery slide|\ball (?:the )?slides/i, 'Changing every slide at once: `menu View > Slide Master`, edit the top slide on the left, press Close Master View.'],
      [/\bfont|\btext size|\bbigger|\bsmaller/i, 'Text size: select the box (esc once), ctrl+] bigger, ctrl+[ smaller. Whole deck: Home, Replace, Replace Fonts. Not under 18 point.'],
    ],
  },
  {
    key: 'outlook', exe: ['outlook'], said: /\boutlook\b/i, ideas: MAIL,
    guide: 'Outlook. ctrl+shift+m new email, ctrl+r reply, ctrl+shift+r reply to all, ctrl+f forward. In a new email: address, tab to the subject, tab to the body, then `write`. ctrl+e searches. `read` gives the open email. Sending is ctrl+enter and needs a confirm.',
    more: [
      [/\bcalendar|\bappointment|\bmeeting|\bschedul|\bevents?\b|\bon (?:mon|tues|wednes|thurs|fri|satur|sun)day/i, 'ctrl+1 mail, ctrl+2 calendar, ctrl+shift+a appointment.'],
      [/\bnew outlook|\bswitch\b|\bold outlook|\bclassic/i, 'This is the classic Outlook. The switch New Outlook at the top right closes it and opens another program that knows no add-ins and only some old folders: confirm first.'],
    ],
    jobs: [
      [UNANSWERED, 'Unanswered: ctrl+e, folder Sent Items, received:"this month", then `read` whether an answer came: from:NAME subject:... in all folders. Say only what was really looked for.'],
      [TRIAGE, 'Triage: ctrl+e, isread:no, `read` the list, say what needs an answer, what to know, what can go. Open only what stays unclear. Move or delete after a yes; never answer unasked.'],
      [IGNORE, 'Ignore: select it, press Ignore on Home (confirm): this conversation and all that still comes goes to Deleted Items. Ending it: the same button, there.'],
      [FOCUSED, 'Focused Inbox: `menu View > Show Focused Inbox` switches it on or off. An email on the wrong side: right-click, Move to Focused or Move to Other.'],
      [/\bclean ?up\b|\bredundant/i, 'Clean Up: Home, Clean Up, Clean Up Conversation or Folder: takes out emails that are quoted whole in later ones (confirm).'],
      [/\bfind|\bsearch|\bwhere(?:[’']s| is| are)\b|\b(?:e-?)?mails? (?:from|about|with)|\bunread/i, 'Search: ctrl+e, then for example from:anna subject:invoice hasattachments:yes received:"last week" isread:no, enter; OR and NOT in capitals. Wider: Current Mailbox beside the box. esc clears it.'],
      [/\battach/i, 'Attachment: in the email press Attach File, then a recent one or Browse This PC and the full path. Saving: arrow on the attachment, Save As.'],
      [LATER, 'Another time for an appointment: ctrl+2, open it, change day and time, Save & Close, or Send Update when others are invited (confirm).'],
      [/\bmove\b|\bfolders?\b|\bfile (?:it|this|them)\b|\btidy/i, 'Moving mail: select (shift or ctrl for several), key ctrl+shift+v, type the folder’s name, enter. New folder: ctrl+shift+e. Archive: backspace.'],
      [/\brules?\b|\bautomatically\b|\balways (?:move|put)|\bby themselves\b|\b(?:everything|all|mails?|e-?mails?) .*\bshould (?:go|land|be)\b/i, 'Rule: `menu on SUBJECT > Rules > Always Move Messages From`, choose the folder. All rules: Home, Rules, Manage Rules & Alerts.'],
      [/\bsignature/i, 'Signature: in a new email press Signature, press Signatures, New, name it, type it, choose it for new messages and replies, OK.'],
      [/\bout of (?:the )?office|\bautomatic repl|\bauto-?reply|\bvacation|\baway (?:message|until|from|next|this|for)|\b(?:am|be|i[’']m) away\b|\bon holiday/i, 'Away message: `menu File > Automatic Replies`, tick Send, set the dates, write it for inside and outside. Confirm before OK.'],
      [/\bschedul|\bmeeting|\binvite|\bcalendar|\bappointment/i, 'Meeting: ctrl+shift+q, title, required people, times, Teams on or off, agenda in the body. Scheduling Assistant shows who is free. Sending needs a confirm.'],
      [/\breply to (?:all|everyone)|\bcc\b|\bbcc\b/i, 'Check who gets it before a reply to all. Bcc: Options, Bcc in the open email.'],
      [/\bflag|\bfollow.?up|\bremind|\bsnooz/i, 'Follow-up: ctrl+shift+g sets a flag with dates and a reminder; insert flags for today. There is no snooze in this Outlook.'],
      [/\bcategor|\blabel|\bcolou?r.?code/i, 'Categories: right-click the email, Categorize, pick a colour. Search with category:red.'],
      [/\bmark\b|\bas (?:un)?read\b/i, 'Read ctrl+q, unread ctrl+u, everything in a folder: `menu on NAME > Mark All as Read`.'],
      [/\bcontacts?\b|\baddress book|\bphone number of/i, 'People: ctrl+shift+b address book, ctrl+shift+c new contact, ctrl+3 contacts.'],
      [/\blater\b|\bdelay|\btomorrow morning\b/i, 'Sending later: in the email `menu Options > Delay Delivery`, set the date and time, Close, then send as usual (with a confirm). Outlook has to be running then.'],
      [/\brecall|\bunsend|\bsent by mistake/i, 'Recall: open the sent email in its own window, File, Resend or Recall, Recall This Message. It works only inside the same company; whether read ones go too is up to its administrator. A report comes by email.'],
      [/\btasks?\b|\bto.?dos?\b/i, 'Tasks: ctrl+shift+k new task, ctrl+4 the list.'],
      [/\bprint/i, 'Print: ctrl+p, Memo Style for one email, Table Style for the list.'],
      [/\bjunk|\bspam|\bblock\b|\bstop (?:this|that|the) sender|\bunsubscribe/i, 'Junk: right-click, Junk, Block Sender. Newsletters: press Unsubscribe above the email if it is there (confirm); never a link in what looks like spam.'],
      [/\btemplate|\bquick parts?|\bcanned|\bsame (?:text|answer|reply|email|message) again/i, 'Text used often: select it in an email, Insert, Quick Parts, Save Selection. Then Insert, Quick Parts, its name. Whole email: File, Save As, Outlook Template.'],
      [/\bfull|\bstorage|\bmailbox size|\b(?:big|biggest|large|largest|huge) (?:e-?)?mails?/i, 'Big mail: search messagesize:large, sort by size. File, Tools, Mailbox Cleanup shows the total. Deleting needs a confirm.'],
      [/\bsummar|\bthread|\bconversation/i, 'A long thread: open the newest email and `read`; the older ones are quoted below. Give who wants what by when.'],
    ],
  },
  {
    key: 'outlookweb', exe: ['olk'], page: /(?:^|[-–|] )(?:Microsoft )?Outlook$|^Outlook(?:\.com\b| [-–|] )/, ideas: MAIL,
    guide: 'Outlook. press New mail; address, enter, tab to the subject, tab to the body, then `write`. press Reply, Reply all or Forward by name. `read` gives the open email. Sending is ctrl+enter and needs a confirm. Settings are behind the gear at the top right and have a search box.',
    more: [
      [/\b(?:write|send|draft|e-?mail|compose|message)\b/i, 'ctrl+n is a new email as well.', asProgram],
      [/\b(?:write|send|draft|compose|email (?:to|\w+ (?:that|about)))\b/i, `Filled in at once: open ${WEB.outlookDraft}, URL-encoded (outlook.live.com for a private address).`, inBrowser],
      [/\bschedul|\bmeeting|\binvite|\bappointment|\bevents?\b|\bin(?:to)? (?:my|the) calendar/i, `Event filled in at once: open ${WEB.outlookEvent}, URL-encoded (outlook.live.com for a private address).`, inBrowser],
      [/\bnew outlook|\bswitch\b|\bold outlook|\bclassic|\badd-?ins?\b|\bpst\b/i, 'This is the new Outlook: no classic menus and none of its add-ins. The classic one is a program of its own, Outlook (classic) in the Start menu.', asProgram],
    ],
    jobs: [
      [UNANSWERED, 'Unanswered: folder Sent Items, `read`, then look whether an answer came: from:NAME in the search box. Say only what was really looked for.'],
      [TRIAGE, 'Triage: Filter above the list, Unread, `read`, say what needs an answer, what to know, what can go. Open only what stays unclear. Move or delete after a yes; never answer unasked.'],
      [IGNORE, 'Ignore: right-click the email, Ignore (confirm): this conversation and all that still comes goes to Deleted Items.'],
      [FOCUSED, 'Focused Inbox: gear, Mail, Layout or Message List: sort into Focused and Other, or not; Save. An email on the wrong side: right-click, Move.'],
      [/\btemplate|\bquick parts?|\bcanned|\bsame (?:text|answer|reply|e-?mail|message) again/i, 'Text used often: in a new email Message tab, My Templates (under Apps or … where it is missing), + Template, name and text, Save; a click on it puts it in.'],
      [/\bsnooz|\bremind me|\b(?:bring|show) (?:it|this|that) (?:\w+ )?(?:back|again)\b/i, 'Snooze: right-click the email, Snooze, the time; it is back on top of the inbox then, and in the folder Snoozed until then.'],
      [/\bfind|\bsearch|\bwhere(?:[’']s| is| are)\b|\b(?:e-?)?mails? (?:from|about|with)|\bunread/i, 'Search: click the box on top, for example from:anna subject:invoice hasattachment:yes received:"last week", enter. Filter above the list has Unread and Has files.'],
      [/\brules?\b|\bautomatically\b|\balways (?:move|put)|\bby themselves\b|\b(?:everything|all|mails?|e-?mails?) .*\bshould (?:go|land|be)\b/i, 'Rule: right-click an email, Rules, Create rule; or gear, Mail, Rules, Add new rule: name, condition, action, Save.'],
      [/\bsignature/i, 'Signature: gear, Accounts (or Account), Signatures; New signature, write it, choose it for new emails and replies, Save.'],
      [/\bout of (?:the )?office|\bautomatic repl|\bauto-?reply|\bvacation|\baway (?:message|until|from|next|this|for)|\b(?:am|be|i[’']m) away\b|\bon holiday/i, 'Away message: gear, Accounts (or Account), Automatic replies; switch on, set the time, write it, Save (confirm).'],
      [LATER, 'Another time for an appointment: calendar icon on the left, double-click it, change day and time, Save, or Send when others are invited (confirm).'],
      [/\bmove\b|\bfolders?\b|\barchive|\btidy/i, 'Moving: tick the emails, press Move to, type the folder. A new one: right-click Folders on the left, Create new folder. press Archive puts them away; nothing is lost.'],
      [/\bschedul|\bmeeting|\binvite|\bcalendar|\bappointment/i, 'Meeting: calendar icon on the left, press New event, title, invite attendees, time; Scheduling Assistant shows who is free. Sending needs a confirm.'],
      [/\blater\b|\btomorrow morning\b|\bschedule send/i, 'Sending later: the arrow next to Send, Schedule send (confirm). It goes out even with the PC switched off.'],
      [/\battach/i, 'Attachment: press Insert, press Attach file, Browse this computer, the full path, enter.'],
      [/\bflag|\bpin\b|\b(?:on|at the)(?: very)? top\b|\bcategor|\bcolou?r|\bfollow.?up/i, 'Right-click an email: Pin keeps it on top, Flag marks it to do, Categorize gives it a colour. insert flags as well.'],
      [/\bundo|\bunsend|\brecall/i, 'Recall: double-click the sent email, press Recall Message, OK; only inside the same company, and never from a private address. Undo send must be set up before: gear, Mail, Compose and reply, at most 10 seconds.'],
      [/\bmark\b|\bas (?:un)?read\b/i, 'Read ctrl+q, unread ctrl+u; a whole folder: right-click it, Mark all as read.'],
      [/\bunsubscribe|\bsubscriptions?/i, 'Newsletters: gear, Mail, Subscriptions lists them with Unsubscribe (private addresses), or press Unsubscribe above the email. Confirm. Links inside spam are not safe.'],
      [/\bsweep|\ball (?:the )?(?:emails?|messages) from|\bnewsletters?/i, 'All from one sender: click one, press Sweep, choose what goes and what stays, also for what still comes (confirm).'],
      [/\bjunk|\bspam|\bblock\b|\bphish/i, 'Blocking: right-click the email, Block, Block NAME; Report has Junk and Phishing (confirm). Wrongly there: folder Junk Email, right-click, Report, Not junk.'],
      [/\bprint/i, 'Print: open the email, press …, press Print, look at the preview, Print.'],
      [/\bsummar|\bthread|\bconversation/i, 'Whole thread: click the conversation, open what is folded, `read` and "read 2". Say who wants what by when.'],
    ],
  },
  {
    key: 'teams', exe: ['ms-teams', 'teams'], page: /\| Microsoft Teams\b|^Microsoft Teams$/i, said: /\b(?:microsoft|ms|on|in) teams\b|\bteams (?:call|meeting|chat|message)\b/i, ideas: ['Summarize this chat', 'Draft a reply', 'What’s my next meeting?'],
    guide: 'Teams. ctrl+e search for a person or message, ctrl+n new chat. In the message box enter sends at once, so put several lines in with `write`, and confirm before sending. Chats and channels stand in one list under Chat, unless the user has split them.',
    more: [
      [/\bmute\b|\bcamera|\bvideo\b|\braise|\bhand\b|\bshar(?:e|ing) (?:my |the |this )?(?:screen|window)|\b(?:in|during) the (?:meeting|call)/i, 'In a meeting: ctrl+shift+m mute, ctrl+shift+o camera, ctrl+shift+k hand, ctrl+shift+e share.'],
      [/\bmeeting (?:with|on|for|at)|\bschedul|\bset up a (?:call|meeting)|\binvite/i, `With email addresses the form opens filled in: open ${WEB.teamsMeeting} (the last part of a time is the zone).`],
      [/\b[\w.+-]+@[\w-]+\.\w+/, `A chat by email address: open ${WEB.teamsChat}, then \`write\`.`],
    ],
    jobs: [
      [/\breact|\bthumbs? up|\bemoji|\breply to (?:that|this|the|his|her|their|it)\b/i, 'React or reply to one message: `move` onto it, then pick an emoji in the small bar above it, or press … there and press Reply.'],
      [/\b(?:edit|delete|unsend|correct|fix) .*\bmessage|\btypo in/i, 'Your own message: `move` onto it, press … in the small bar above it, press Edit (then Done) or Delete (confirm).'],
      [/\blater\b|\btomorrow (?:morning|at)\b|\bsend (?:it |this |that )?(?:at|on)\b/i, 'Sending later: write it, right-click Send (or press the arrow or clock next to it), pick the day and time (confirm). It waits in the chat, where it can still be changed.'],
      [/\bcaptions?\b|\bsubtitles?\b/i, 'Captions: in the meeting `menu More > Language and speech > Show live captions`. Only the user sees them.'],
      [/\brecap|\bmeeting notes|\bwhat (?:was|did) .*\b(?:said|decided|discuss\w*|say)\b|\bnotes (?:of|from)\b/i, 'After a meeting: Calendar, click the meeting, press Recap: recording, transcript, notes and tasks, if it was recorded or transcribed.'],
      [/\bgroup (?:chat|message)|\bmessage (?:both|all|everyone)|\badd \w+ to (?:the|this) chat/i, 'Group chat: ctrl+n, each name followed by enter; the first message starts it. More people later: the people symbol at the top right of the chat.'],
      [/\bcall\b|\bring\b|\bphone\b/i, 'Calling: open the chat with them; the camera and phone are at the top right. It rings at once: confirm.'],
      [/\bfind|\bsearch|\bwho (?:said|wrote)\b/i, 'Searching: ctrl+f in the open chat, ctrl+e everywhere; Messages on top shows only messages, with filters for the sender and date.'],
      [/\bleave\b|\bhang up|\bend (?:the )?(?:meeting|call)/i, 'Leaving: press Leave. End meeting is under the arrow next to it and ends it for everyone: confirm.'],
      [/\bmessage|\btell\b|\bwrite to|\bchat with|\bask (?!me)\w+/i, 'Message: ctrl+n, the person’s name, enter to pick them, click the message box, `write`, then confirm and press Send.'],
      [/\bschedul|\bset up a (?:call|meeting)|\binvite/i, 'Meeting: Calendar on the left, press New event (in older ones New meeting), title, people, time, press Save or Send (it sends invitations: confirm).'],
      [/\bjoin\b/i, 'Joining: Calendar, click the meeting, press Join; check camera and mic in the preview before Join now.'],
      [/\bshare (?:my |the )?(?:screen|window)|\bpresent/i, 'Sharing: ctrl+shift+e, pick Screen or a Window. Tell the user first what others will see. Stop sharing is in the bar on top.'],
      [/\bbackground|\bblur/i, 'Background: in the meeting press More, press Effects and avatars, pick, Apply.'],
      [/\brecord|\btranscri/i, 'Recording: press More, press Record and transcribe. Everyone is told; confirm first.'],
      [/\bstatus|\bdo not disturb|\baway\b|\bavailable/i, 'Status: click the picture at the top right, then the status. Or ctrl+e, then /dnd, /away or /available, enter.'],
      [/\bfiles?\b|\battach/i, 'Files: the + under the message box, Attach file. Files of a chat are in its Shared tab.'],
      [/\bcatch up|\bsummar|\bmissed/i, 'Catching up: Activity on the left, Unread. `read` gives the chat in front as text.'],
      [/\bmute (?!me|my)|\bnotif/i, 'Quiet: right-click a chat, Mute. All: … at the top, Settings, Notifications and activity.'],
      [/\bchannel|\bteam\b|\bpost (?:to|in)/i, 'Channel: it is in the list under Chat, or under Teams on the left; press Start a post, subject and text, Post (confirm). @ and a name tells that person.'],
      [/\bmicrophone|\bspeakers?|\bheadset|\bcan'?t hear/i, 'Sound trouble: … at the top, Settings, Devices, choose speaker and microphone, press Make a test call.'],
    ],
  },
  {
    key: 'localc', said: /\blibre ?office calc\b/i, ideas: TABLES,
    guide: 'LibreOffice Calc. `cell B7` jumps, `cell A1:C10` selects, `fill A1 ...` enters a whole table, `read` gives the data as text. Commands: press Insert, then the entry; shift+esc searches all of them. ctrl+s keeps the format of the file: press Keep Current Format.',
    jobs: FORMULAS,
  },
  {
    key: 'lowriter', said: /\blibre ?office(?: writer)?\b/i, ideas: WRITING,
    guide: 'LibreOffice Writer. `write` puts formatted text at the cursor, `read` gives the text. ctrl+1, 2, 3 headings, ctrl+0 body text, ctrl+h find and replace, shift+esc searches all commands. As a PDF: File, Export As. ctrl+s keeps the format of the file: press Keep Current Format.',
  },
  {
    key: 'excelweb', page: /\.xlsx\b|^Excel$|[-–|] (?:Microsoft )?Excel(?: Online| for the web)?$/, ideas: TABLES,
    guide: 'Excel in the browser. `cell B7` jumps, `cell A1:C10` selects, `fill A1 ...` enters a whole table, `read` gives the data as text. Any command: key alt+q, type its name, enter. It saves by itself, so every change is in the file at once; ctrl+z takes it back.',
    jobs: [
      ...FORMULAS,
      [/\b(?:totals?|sum|add (?:up|them))\b/i, 'Total: `fill B12 =SUM(B2:B11)`.'],
      [/\b(?:chart|graph|plot|diagram)\b/i, 'Chart: select labels and numbers with `cell A1:B8`, press Insert, pick the kind. A double click on it opens its settings at the right.'],
      [/\bsort|\b(?:alphabetical|highest|lowest|largest|smallest)\b/i, 'Sort: go to one cell of that column, press Data, press Sort Ascending or Sort Descending. Never one column alone, that tears the rows apart.'],
      [/\bfilter|\bonly (?:show|the ones)\b/i, 'Filter: key ctrl+shift+l, then the arrow in the header.'],
      [/\bpdf\b|\bprint/i, 'PDF: key ctrl+p, press Print, choose Save as PDF as the printer.'],
      [/\bcopy of|\ba copy\b|\bdownload|\bexport/i, 'A copy: `menu File > Create a Copy > Download a Copy` (or Create a copy online).'],
    ],
  },
];

module.exports = { programs, FORMULAS, WRITING, TABLES, MAIL, DECK, UNANSWERED, TRIAGE, IGNORE };
