'use strict';
// What people say in Google's programs and in Outlook, and the line that must come with it; what must stay away; and what it costs.
const test = require('node:test');
const assert = require('node:assert/strict');
const { PROGRAMS, advice, appOf } = require('../src/main/guides');

const page = (title) => ({ title: `${title} - Google Chrome`, exe: 'chrome' });
const WINDOWS = {
  gdocs: page('Essay - Google Docs'), gsheets: page('Costs - Google Sheets'), gmail: page('Inbox (3) - a@example.com - Gmail'), gcalendar: page('Google Calendar - Week of December 21, 2026'),
  gdrive: page('My Drive - Google Drive'), gforms: page('Party survey - Google Forms'), gmeet: page('Meet - abc-defg-hij'), gmaps: page('Berlin to Paris - Google Maps'),
  outlook: { title: 'Inbox - a@example.com - Outlook', exe: 'outlook' }, outlookweb: { title: 'Mail - Dana - Outlook', exe: 'olk' },
};

/** program: [what is said, what must be in the lines] */
const CASES = {
  gdocs: [
    ['add a citation for this article in APA', /Tools > Citations/],
    ['make a bibliography at the end', /Insert bibliography/],
    ['I need a works cited page in MLA style', /Insert bibliography/],
    ['put a list of my sources at the end', /Insert bibliography/],
    ['cite this book here', /Citations/],
    ['add a table of contents', /table of contents/],
    ['make the first column of the table 3 cm wide', /Table properties/],
    ['all rows in the table should have the same height', /Table properties/],
    ['repeat the header row of the table on every page', /Pin header/],
    ['make the columns in the table narrower', /Table properties/],
    ['no page number on the first page please', /Show on first page/],
    ['start the page numbers on page 2', /Show on first page/],
    ['number the pages', /page numbers/],
    ['put my name in the header', /ctrl\+alt\+o then ctrl\+alt\+h/],
    ['turn just this page sideways', /section break/],
    ['make only this one page landscape', /section break/],
    ['switch to pageless', /Switch to Pageless/],
    ['make the margins smaller', /Page setup/],
    ['put draft across every page', /[Ww]atermark/],
    ['add a watermark that says confidential', /[Ww]atermark/],
    ['write the quadratic formula as an equation', /"equation"/],
    ['insert a fraction', /"equation"/],
    ['make the 2 a superscript', /ctrl\+\. superscript/],
    ['compare this with the old version of the document', /Compare documents/],
    ['what is the difference between the two drafts', /Compare documents/],
    ['draft an email to my teacher in here', /@email/],
    ['set up meeting notes for Tuesday', /@meeting notes/],
    ['make a checklist of these', /ctrl\+shift\+9/],
    ['add a new tab to this document', /Show tabs & outlines/],
    ['rename the second tab', /Show tabs & outlines/],
    ['make a link so everyone gets their own copy', /\/copy/],
    ['email this to Sam as a pdf', /Email this file/],
    ['save it as a word file', /press Download/],
    ['get me this as markdown', /format=pdf \(docx, odt, txt, epub, md\)/],
    ['give Sam access', /press Share/],
    ['accept all the suggestions', /Accept all/],
    ['go through all the edits and reject them', /Reject all/],
    ['leave a comment that this needs a source', /ctrl\+alt\+m/],
    ['turn on suggesting mode', /ctrl\+alt\+shift\+x/],
    ['remove all double spaces', /regular expressions/],
    ['replace colour with color everywhere', /Replace all/],
    ['make it two columns', /press Columns/],
    ['set it to one and a half line spacing', /1\.5/],
    ['give the references a hanging indent', /Special indent/],
    ['centre the title', /ctrl\+shift\+e/],
    ['make the picture 5 cm wide', /Image options/],
    ['rotate the image by 90 degrees', /Image options/],
    ['let the text flow around the photo, wrap it', /Image options/],
    ['put my logo in', /Upload from computer/],
    ['show me the word count while I type', /while typing/],
    ['how many pages do I have', /ctrl\+shift\+c/],
    ['go back to how it was yesterday', /ctrl\+alt\+shift\+h/],
    ['save this version under the name final draft', /Name current version/],
    ['put a bookmark here', /Insert > Bookmark/],
    ['change the font to Arial', /Font:/],
    ['make all headings the same font', /Update to match/],
    ['print two copies', /ctrl\+p/],
    ['add a footnote', /ctrl\+alt\+f/],
    ['I want to dictate', /ctrl\+shift\+s/],
  ],
  gsheets: [
    ['turn this into a proper table', /Convert to table/],
    ['make a timeline of the project', /Insert > Timeline/],
    ['give this range a name', /ctrl\+j/],
    ['nobody else may change column B, lock it', /Protect sheets and ranges/],
    ['add a slicer for the region', /Add a slicer/],
    ['fill in the rest like the first two', /ctrl\+shift\+y/],
    ['get the first names out of column A', /ctrl\+shift\+y|SPLIT/],
    ['hide column C', /ctrl\+alt\+0/],
    ['print only these cells on one page', /Selected cells/],
    ['swap the rows and columns', /TRANSPOSE/],
    ['add a note to this cell', /shift\+f2/],
    ['which names are in there twice', /remove duplicates/],
    ['cheapest first please', /sort range/i],
    ['keep the top row when I scroll', /freeze 1 row/],
    ['add up column B', /=SUM/],
    ['colour everything over 100 red', /conditional formatting/],
  ],
  gmail: [
    ['find the big emails with a pdf from last year', /filename:pdf/],
    ['show me mails from Anna or Ben but not Carl', /\{this that\}/],
    ['search for the exact words summer offer', /"exact words"/],
    ['where is the email about the lease from before May', /before:/],
    ['who has not answered me yet', /in:sent/],
    ['which of my mails got no reply', /in:sent/],
    ['go through my inbox with me', /Triage/],
    ['is there anything important today', /Triage/],
    ['catch me up on my mail', /Triage/],
    ['summarize this whole conversation', /Expand all/],
    ['who wants what in this thread', /Expand all/],
    ['save this as a template', /Save draft as template/],
    ['I send the same text again and again, can you store it', /Templates/],
    ['remind me of this on Monday', /press Snooze/],
    ['snooze this until tomorrow', /press Snooze/],
    ['bring it back tomorrow morning', /press Snooze/],
    ['always put mails from the bank into Finance', /Create filter/],
    ['delete everything from this shop automatically', /Create filter/],
    ['make a label called Taxes', /press Labels/],
    ['set up a signature with my phone number', /Create new/],
    ['I am away until the 5th, let people know', /Vacation responder/],
    ['send it so nobody can forward it', /Confidential/],
    ['make this email expire in a week', /Confidential/],
    ['send this on Friday at nine', /Schedule send/],
    ['cancel the scheduled one', /#scheduled/],
    ['oh no take that mail back', /Undo/],
    ['give me more time to undo sending', /up to 30/],
    ['save the attachments to my computer', /Download all attachments/],
    ['mute this conversation', /is:muted/],
    ['never let him write to me again', /Block NAME/],
    ['this is phishing, report it', /Report phishing/],
    ['this is not spam', /Report not spam/],
    ['get me off all these mailing lists', /Manage subscriptions/],
    ['my mailbox is full', /larger:10M/],
    ['archive all emails older than a year', /Select all conversations/],
    ['put my boss in bcc', /bcc=/],
    ['turn on the keyboard shortcuts', /Keyboard shortcuts on/],
    ['print this email', /Print all/],
  ],
  gcalendar: [
    ['put yoga in every Monday and Wednesday', /BYDAY=MO,WE/],
    ['add Dad’s birthday on May 3', /All day/],
    ['add a call at 3 pm London time', /ctz=/],
    ['let clients book a time with me', /Appointment schedule/],
    ['make a booking page', /Appointment schedule/],
    ['set me out of office next week', /press Out of office/],
    ['cancel the meeting with Tom', /the bin/],
    ['I deleted the dentist by accident, bring it back', /Trash, Restore/],
    ['when is my next appointment', /key \//],
    ['share my calendar with Eva', /Settings and sharing/],
    ['push the meeting to Thursday', /pencil/],
    ['remind me 30 minutes before', /Add notification/],
    ['accept the invitation', /Going\?/],
    ['import this ics file', /Import & export/],
    ['make the event green', /right-click the event/],
  ],
  gdrive: [
    ['where are the files Eva shared with me', /shared-with-me/],
    ['I deleted a file, get it back', /drive\/trash/],
    ['find the pdf that I own from last May', /owner:/],
    ['upload the whole folder with the photos', /Folder upload/],
    ['replace this pdf but keep the link', /Upload new version/],
    ['my drive is full, what is so big', /drive\/quota/],
    ['copy the link of this file', /ctrl\+alt\+l/],
    ['make a folder called Taxes', /alt\+c then f/],
    ['move these into Taxes', /Organize, Move/],
    ['turn this word file into a google doc', /Save as Google Docs/],
    ['what did I open lately', /drive\/recent/],
    ['take away his access', /Remove access/],
  ],
  gforms: [
    ['make it a quiz with 2 points each', /Make this a quiz/],
    ['if they say no, skip to the end', /Go to section based on answer/],
    ['the next question should depend on the answer', /Go to section based on answer/],
    ['only allow numbers between 1 and 10', /Response validation/],
    ['everyone may answer only once', /Limit to 1 response/],
    ['put the answers in a spreadsheet', /Link to Sheets/],
    ['send it out', /press Publish/],
    ['stop taking answers', /Accepting responses/],
    ['what did people say, sum up the results', /Responses tab/],
    ['change the colours', /Customize theme/],
  ],
  gmeet: [['record this meeting', /Meeting tools/], ['blur my background', /Backgrounds and effects/], ['put them in small groups', /Breakout rooms/], ['mute everyone', /Mute all/]],
  gmaps: [['drive to Paris via Cologne', /waypoints=/], ['drive there but avoid tolls', /avoid=tolls/], ['send the route to my phone', /Send to phone/]],
  outlook: [
    ['find mails with attachments from last week', /hasattachments:yes.*received:"last week"/],
    ['who has not replied to me', /Sent Items/],
    ['what is important in my inbox', /Triage/],
    ['ignore this conversation from now on', /press Ignore/],
    ['turn off the focused inbox', /Show Focused Inbox/],
    ['clean up this conversation', /Clean Up Conversation/],
    ['snooze this until Monday', /no snooze/],
    ['make a template out of this mail', /Quick Parts/],
    ['unsubscribe me from this', /press Unsubscribe/],
    ['send it tomorrow at eight', /Delay Delivery/],
    ['recall that message', /Recall This Message/],
    ['I am on holiday from Monday', /Automatic Replies/],
    ['give it a red category', /Categorize/],
    ['make a new folder for invoices', /ctrl\+shift\+e/],
  ],
  outlookweb: [
    ['find mails with files from last week', /received:"last week"/],
    ['did anybody not answer me yet', /Sent Items/],
    ['go through my unread mails', /Triage/],
    ['ignore this thread', /right-click the email, Ignore/],
    ['get rid of the focused tab', /Focused and Other/],
    ['save this text as a template', /My Templates/],
    ['snooze it until Monday', /right-click the email, Snooze/],
    ['remind me of this mail tomorrow', /Snooze/],
    ['keep this mail on top', /Pin keeps/],
    ['pin this one', /Pin keeps/],
    ['unsubscribe from all newsletters', /Mail, Subscriptions/],
    ['delete all emails from this shop', /Sweep/],
    ['block this sender', /Block NAME/],
    ['change my signature', /Signatures/],
    ['make a rule for invoices', /Rules/],
    ['make a folder called Trips', /Create new folder/],
    ['take that email back', /Recall/],
    ['send it at six tomorrow', /Schedule send/],
    ['print this mail', /press Print/],
    ['give me the short version of this thread, summarize it', /Whole thread/],
  ],
};

/** program: [what is said, what would only cost money or lead astray] */
const NOT = {
  gdocs: [
    ['add a table of contents', /tab in the last cell/], ['start a new page', /docs\.new/], ['add a table with three rows', /Table properties|\/export|docs\.new/], ['write a short story about a dog', /How to/],
    ['make the title bold', /Rename|Citations/], ['open a new line here', /Show tabs/], ['add a picture of a cat', /Image options/], ['make this paragraph shorter', /How to/],
  ],
  gsheets: [['add a new row', /sheets\.new/], ['make a chart of this', /Convert to table|Timeline/], ['sort by price', /Slicer|TRANSPOSE/]],
  gmail: [
    ['write to Tom that I will be late', /filename:|Triage|Unanswered/], ['archive this', /Create filter|Triage/], ['read this email to me', /Triage|Templates|#settings/], ['reply that I agree', /Schedule send|Unanswered/],
    ['summarize this email', /Triage|Select all/],
  ],
  gcalendar: [['add lunch with Sam tomorrow at one', /recur|ctz|All day|Trash/], ['what is on today', /action=TEMPLATE|RRULE/]],
  gdrive: [['open the budget', /quota|trash|Organize, Move/]],
  gforms: [['add a question about food', /quiz|validation|Limit/]],
  gmaps: [['how long is the drive to Leeds', /waypoints|avoid/]],
  outlook: [['reply that Friday is fine', /Focused|Clean Up|Unanswered|Triage/]],
  outlookweb: [['answer that I agree', /Sweep|Snooze|Triage|Unanswered/]],
};

const flat = (of) => Object.entries(of).flatMap(([app, list]) => list.map(([text, re]) => ({ app, text, re })));
const lines = (front, text, from = advice) => from({ front, texts: text, wish: text });
const said = (list) => list.map((l) => l.text).join('\n');

test('what people say in Google’s programs and in Outlook brings the line for it', () => {
  const all = flat(CASES);
  assert.ok(all.length >= 180, `only ${all.length}`);
  const missing = all.filter(({ app, text, re }) => !re.test(said(lines(WINDOWS[app], text)))).map(({ app, text }) => `${app}: ${text} (${lines(WINDOWS[app], text).map((l) => l.key)})`);
  assert.deepEqual(missing, []);
});

test('what was not asked for stays away', () => {
  const extra = flat(NOT).filter(({ app, text, re }) => re.test(said(lines(WINDOWS[app], text)))).map(({ app, text }) => `${app}: ${text} (${lines(WINDOWS[app], text).map((l) => l.key)})`);
  assert.deepEqual(extra, []);
});

test('the lines stay short and cheap', () => {
  for (const [key, front] of Object.entries(WINDOWS)) {
    assert.equal(appOf(front), key);
    const p = PROGRAMS.find((x) => x.key === key);
    assert.ok(p.guide.length <= 420, `${key} says ${p.guide.length} letters every time`);
    for (const [, line] of [...(p.jobs || []), ...(p.more || [])]) assert.ok(line.length < 260, `${key}: ${line.length} ${line}`);
  }
  const costs = [...flat(CASES), ...flat(NOT)].map(({ app, text }) => said(lines(WINDOWS[app], text)).length);
  const mean = costs.reduce((a, b) => a + b, 0) / costs.length;
  assert.ok(mean < 640, `${mean.toFixed(0)} letters on average`);
  assert.ok(Math.max(...costs) < 1350, `${Math.max(...costs)} at most`);
});

test('what others get to see, or what is gone for good, is asked about first', () => {
  const line = (key, re) => PROGRAMS.find((p) => p.key === key).jobs.map((j) => j[1]).find((l) => re.test(l));
  for (const [key, re] of [
    ['gdocs', /^Sharing/], ['gdocs', /^Emailing/], ['gdocs', /^Comment/], ['gdocs', /^Suggestions/], ['gmail', /^Filter/], ['gmail', /^Away/], ['gmail', /^Blocking/], ['gmail', /^Newsletters/], ['gmail', /^Sending later/], ['gcalendar', /^Deleting/], ['gcalendar', /^Sharing/],
    ['gdrive', /^Deleted/], ['gdrive', /^Sharing/], ['gforms', /^Giving/], ['gforms', /^Closing/], ['gmeet', /^Recording/], ['outlook', /^Ignore/], ['outlookweb', /^Newsletters/], ['outlookweb', /^All from one/], ['outlookweb', /^Blocking/], ['outlookweb', /^Ignore/],
  ]) assert.match(line(key, re) || '', /confirm/i, `${key} ${re}`);
});

module.exports = { CASES, NOT, WINDOWS, flat };
