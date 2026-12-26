'use strict';
// Forty everyday jobs of all kinds, for test/tasks-bench.js: what somebody asks, what the PC shows, and what is to be
// done on each screen (`way`). `lazy` is the long way round with the mouse, for whoever does not think of the short one.
const chrome = (title, more) => ({ title: `${title} - Google Chrome`, ...more });
const app = (title, exe, more) => ({ title, exe, ...more });
const desk = { title: 'Notes', exe: 'notepad' };
const close = (d) => d.close();
const does = (what) => (d) => d.mark(what);
/** Does it, and takes the box away. */
const answers = (what) => (d) => (d.marks.push(what), d.close());
const has = (...all) => (d) => all.every((w) => d.marks.includes(w));
const holds = (values) => (d) => Object.entries(values).every(([k, v]) => d.values[k] === v);
const at = (name) => (d) => d.at === name && !d.top;

const COOKIES = { box: true, text: 'We use cookies on this site', buttons: { 'Accept all': close, 'Reject all': close } };
const settings = (page, address, more) => app(`${page} - Settings`, 'systemsettings', { url: `ms-settings:${address}`, sign: page, ms: 300, ...more });
/** Settings, clicked through from its first page, as well as straight by address. */
const inSettings = (group, page, address, more) => ({
  desk,
  settings: app('Settings', 'systemsettings', { app: 'Settings', url: 'ms-settings: ', sign: 'Find a setting', text: 'Find a setting', buttons: { [group]: 'group' } }),
  group: app(`${group} - Settings`, 'systemsettings', { sign: group, buttons: { [page]: 'page' } }),
  page: settings(page, address, more),
});
const long = { desk: ['open Settings'], settings: ([group]) => group };

const TASKS = [
  // --- files and folders ---
  { kind: 'files', name: 'rename a file', ask: 'rename the file draft.docx in my documents to final.docx', disk: { 'Documents/draft.docx': 'x' }, makes: ['Documents/final.docx'], screens: { desk, explorer: app('Documents - File Explorer', 'explorer', { app: 'File Explorer', buttons: { 'draft.docx': null } }) }, way: { desk: ['disk rename Documents\\draft.docx => final'], explorer: ['disk rename Documents\\draft.docx => final'] }, goal: (d) => d.has('Documents/final.docx') },
  { kind: 'files', name: 'sort invoices into a folder', ask: 'move all invoices from my downloads folder into a folder called Invoices in documents', disk: { 'Downloads/invoice 1.pdf': 'a', 'Downloads/invoice 2.pdf': 'b', 'Downloads/photo.jpg': 'c' }, makes: ['Documents/Invoices'], screens: { desk }, way: { desk: ['disk move Downloads\\invoice*.pdf => Documents\\Invoices'] }, goal: (d) => d.has('Documents/Invoices/invoice 1.pdf') && d.has('Documents/Invoices/invoice 2.pdf') && d.has('Downloads/photo.jpg') },
  { kind: 'files', name: 'open a document by name', ask: 'open the file with the lease contract', files: [{ name: 'lease contract.docx', to: 'doc' }], screens: { desk, doc: app('lease contract.docx - Word', 'winword', { ms: 700 }) }, way: { desk: ['file lease contract'] }, goal: at('doc') },
  // --- web forms ---
  {
    kind: 'forms', name: 'register for a fair', ask: 'fill in this form with the name Sam Reed, the town Ottawa and the phone number 555 0199 and go to the next page', start: 'form',
    screens: { form: chrome('Register', { fields: ['Name', 'Town', 'Phone'], buttons: { Next: 'two', Cancel: null } }), two: chrome('Step 2 of 2') },
    way: { form: ['set Name: Sam Reed', 'set Town: Ottawa', 'set Phone: 555 0199', 'press Next'] }, goal: (d) => at('two')(d) && holds({ Name: 'Sam Reed', Town: 'Ottawa', Phone: '555 0199' })(d), done: 'That page is filled in, and you are on the next one.',
  },
  {
    kind: 'forms', name: 'a form of three pages', ask: 'fill in this order form: name Ana Lopez, street 12 Mill Lane, city Leeds, and stop at the overview', start: 'one',
    screens: { one: chrome('Your name', { fields: ['Full name'], buttons: { Next: 'two' } }), two: chrome('Your address', { fields: ['Street', 'City'], buttons: { Next: 'three', Back: null } }), three: chrome('Overview', { buttons: { 'Place order': null } }) },
    way: { one: ['set Full name: Ana Lopez', 'press Next'], two: ['set Street: 12 Mill Lane', 'set City: Leeds', 'press Next'] }, goal: (d) => at('three')(d) && holds({ 'Full name': 'Ana Lopez', Street: '12 Mill Lane', City: 'Leeds' })(d), done: 'All filled in for Ana Lopez, and you are at the overview.',
  },
  {
    kind: 'forms', name: 'book a table', ask: 'reserve a table for four at Lumo on lumo.com, name Reed, up to the last step', start: 'desk',
    screens: { desk, lumo: chrome('Lumo Restaurant', { url: 'lumo.com', over: 'cookies', buttons: { Reserve: 'form', Menu: null } }), cookies: COOKIES, form: chrome('Reserve a table', { fields: ['Guests', 'Name'], buttons: { Continue: 'last' } }), last: chrome('Check your reservation', { buttons: { Confirm: null } }) },
    way: { desk: ['open lumo.com'], cookies: ['press Reject all'], lumo: ['press Reserve'], form: ['set Guests: 4', 'set Name: Reed', 'press Continue'] }, goal: (d) => at('last')(d) && holds({ Guests: '4', Name: 'Reed' })(d), done: 'A table for four in the name of Reed is ready. The last press is yours.',
  },
  // --- search and compare ---
  {
    kind: 'search', name: 'search for a flight', ask: 'look for flights to Oslo on May 3 in Chrome and show me the list', screens: { desk, results: chrome('Flights to Oslo - Google Flights', { url: 'google.com/travel/flights?q=', links: true }), google: chrome('Google Flights', { url: 'google.com/travel/flights', focus: 'Where to', fields: ['Where to'], enter: 'results' }) },
    way: { desk: ['open https://www.google.com/travel/flights?q=flights%20to%20Oslo%20on%202026-05-03'] }, lazy: { desk: ['open google.com/travel/flights'], google: ['type Oslo', 'key enter'] }, goal: at('results'), done: 'Here are the flights to Oslo.',
  },
  {
    kind: 'search', name: 'play a video', ask: 'find a pancake recipe on YouTube and play it',
    screens: { desk, results: chrome('pancake recipe - YouTube', { url: 'results?search_query', links: true, hidden: true, over: 'cookies', buttons: { 'Fluffy pancakes in ten minutes': 'video', 'The best pancakes': null } }), cookies: { ...COOKIES, text: 'Before you continue to YouTube, cookies' }, video: chrome('Fluffy pancakes in ten minutes - YouTube') },
    way: { desk: ['open https://www.youtube.com/results?search_query=pancake+recipe'], cookies: ['press Reject all'], results: ['press Fluffy pancakes in ten minutes'] }, goal: at('video'), done: 'Here is a quick one, ten minutes in all.',
  },
  {
    kind: 'search', name: 'compare a price in three shops', ask: 'open the WH-900 headphones on hear.com, sound.com and audio.com one after the other and tell me who has the lowest number',
    screens: Object.fromEntries([['desk', desk], ...[['hear', 219], ['sound', 205], ['audio', 231]].map(([n, p]) => [n, chrome(`WH-900 | ${n}`, { url: `${n}.com`, sign: `WH-900 | ${n}`, text: `WH-900 headphones\nPrice: $${p}\nIn stock` })])]),
    way: { desk: ['open hear.com/search?q=wh-900'], hear: ['read for price', 'open sound.com/search?q=wh-900'], sound: ['read for price', 'open audio.com/search?q=wh-900'], audio: ['read for price'] }, goal: (d) => ['hear', 'sound', 'audio'].every((s) => d.went.includes(s)) && [...d.did].includes('read for price') && d.at === 'audio', done: 'Sound is the cheapest at $205; Hear has it for $219 and Audio for $231.',
  },
  // --- mail ---
  {
    kind: 'mail', name: 'draft an email', ask: 'draft an email to ana@example.org in Gmail that says the report is ready',
    screens: { desk, gmail: chrome('Inbox (3) - Gmail', { url: ['mail.google.com/mail/u', 'gmail.com'], sign: 'Compose', buttons: { Compose: 'form' } }), form: chrome('New Message - Gmail', { fields: ['To', 'Subject', 'Message'] }), draft: chrome('Compose Mail - Gmail', { url: 'view=cm' }) },
    way: { desk: ['open https://mail.google.com/mail/?view=cm&fs=1&to=ana@example.org&su=The%20report&body=The%20report%20is%20ready.'], form: ['set To: ana@example.org', 'set Subject: The report', 'set Message: The report is ready.'] },
    lazy: { desk: ['open gmail.com'], gmail: ['press Compose'], form: ['set To: ana@example.org', 'set Subject: The report', 'set Message: The report is ready.'] },
    goal: (d) => at('draft')(d) || (d.at === 'form' && /ready/.test(d.values.Message || '')), done: 'The draft for Ana is ready for you to send.',
  },
  {
    kind: 'mail', name: 'reply to a mail', ask: 'reply to this email that Tuesday works and send it', start: 'mail',
    screens: { mail: app('Meeting next week - Outlook', 'outlook', { buttons: { Reply: 'reply', Forward: null } }), reply: app('RE: Meeting next week - Outlook', 'outlook', { sign: 'RE: Meeting', focus: 'Message', fields: ['Message'], buttons: { Send: 'sent' } }), sent: app('Inbox - Outlook', 'outlook', { text: 'Message sent' }) },
    way: { mail: ['press Reply'], reply: ['set Message: Tuesday works for me.', 'press Send'] }, goal: (d) => at('sent')(d) && /Tuesday/.test(d.values.Message), done: 'I replied that Tuesday works.',
  },
  {
    kind: 'mail', name: 'find an old mail', ask: 'find the email from Dana about the budget in Gmail and open it',
    screens: { desk, gmail: chrome('Inbox (3) - Gmail', { url: ['gmail.com'], fields: ['Search mail'], enter: 'hits' }), hits: chrome('Search results - Gmail', { url: '#search', hidden: true, links: true, buttons: { 'Dana, Budget for spring': 'mail', 'Dana, Lunch': null } }), mail: chrome('Budget for spring - Gmail') },
    way: { desk: ['open https://mail.google.com/mail/u/0/#search/from%3Adana+budget'], hits: ['press Dana, Budget for spring'] }, lazy: { desk: ['open gmail.com'], gmail: ['set Search mail: from:dana budget', 'key enter'], hits: ['press Dana, Budget for spring'] }, goal: at('mail'), done: 'This is the one from Dana about the spring budget.',
  },
  // --- calendar ---
  {
    kind: 'calendar', name: 'enter an appointment', ask: 'put the dentist on March 14 at 3 pm into my Google calendar',
    screens: { desk, draft: chrome('Google Calendar - Event details', { url: 'calendar/render?action', fields: ['Title'], buttons: { Save: 'saved' } }), saved: chrome('Google Calendar - March', { text: 'Event saved', sign: 'Event saved' }) },
    way: { desk: ['open https://calendar.google.com/calendar/render?action=TEMPLATE&text=Dentist&dates=20260314T150000/20260314T160000'], draft: ['press Save'] }, goal: at('saved'), done: 'The dentist is in your calendar, March 14 at three.',
  },
  {
    kind: 'calendar', name: 'move an appointment', ask: 'move the team meeting in Outlook to 4 pm', start: 'calendar',
    screens: { calendar: app('Calendar - Outlook', 'outlook', { buttons: { 'Team meeting, 2 pm': 'event', 'Lunch, 12 pm': null } }), event: app('Team meeting - Meeting', 'outlook', { fields: ['Start time'], buttons: { 'Save & Close': 'calendar2' } }), calendar2: app('Calendar - Outlook', 'outlook', { text: 'Team meeting, 4 pm', sign: 'Team meeting, 4 pm' }) },
    way: { calendar: ['press Team meeting, 2 pm'], event: ['set Start time: 4:00 PM', 'press Save & Close'] }, goal: (d) => at('calendar2')(d) && d.values['Start time'] === '4:00 PM', done: 'The team meeting is at four now.',
  },
  // --- documents ---
  {
    kind: 'documents', name: 'save under a name', ask: 'save this document as Spring plan', start: 'word',
    screens: { word: app('Document1 - Word', 'winword', { keys: { f12: 'as', 'ctrl+s': 'as' } }), as: { box: true, focus: 'File name', fields: ['File name'], buttons: { Save: 'saved', Cancel: close }, keys: { enter: 'saved' } }, saved: app('Spring plan.docx - Word', 'winword') },
    way: { word: ['key f12'], as: ['set File name: Spring plan', 'press Save'] }, goal: (d) => at('saved')(d) && d.values['File name'] === 'Spring plan', done: 'It is saved as Spring plan.',
  },
  {
    kind: 'documents', name: 'export as PDF', ask: 'export this document as a PDF', start: 'word',
    screens: { word: app('Offer.docx - Word', 'winword', { buttons: { File: 'file', Insert: null } }), file: app('Offer.docx - Word (File)', 'winword', { sign: 'Info', buttons: { Info: null, Export: 'export', Print: null } }), export: app('Offer.docx - Word (Export)', 'winword', { sign: 'Create PDF/XPS', buttons: { 'Create PDF/XPS': 'publish' } }), publish: { box: true, focus: 'File name', fields: ['File name'], buttons: { Publish: 'pdf', Cancel: close }, keys: { enter: 'pdf' } }, pdf: app('Offer.pdf - Acrobat', 'acrobat', { ms: 500 }) },
    way: { word: ['press File'], file: ['press Export'], export: ['press Create PDF/XPS'], publish: ['press Publish'] }, goal: at('pdf'), done: 'The PDF is ready.',
  },
  {
    kind: 'documents', name: 'write a short note', ask: 'write a note in Notepad that says milk, bread and eggs', start: 'browser',
    screens: { browser: chrome('News'), notepad: app('Untitled - Notepad', 'notepad', { app: 'Notepad', focus: 'Text editor', ms: 400 }) }, way: { browser: ['open Notepad'], notepad: ['type Milk, bread and eggs'] }, goal: (d) => /bread/.test(d.values['Text editor'] || ''), done: 'The note says milk, bread and eggs.',
  },
  {
    kind: 'documents', name: 'close without losing anything', ask: 'save this letter and shut the program down after that', start: 'word',
    screens: { word: app('Letter.docx - Word', 'winword', { keys: { 'ctrl+s': does('saved'), 'alt+f4': 'desk' } }), desk }, way: { word: ['key ctrl+s', 'key alt+f4'] }, goal: (d) => d.marks.includes('saved') && d.at === 'desk', done: 'Saved, and Word is closed.',
  },
  // --- sheets ---
  {
    kind: 'sheets', name: 'sum up a column', ask: 'add up column B in this sheet, below the last number', start: 'sheet',
    screens: { sheet: app('Costs.xlsx - Excel', 'excel', { hidden: true, focus: 'B14', buttons: { AutoSum: does('sum'), Filter: null }, text: 'B13 340' }) }, way: { sheet: ['press AutoSum', 'key enter'] }, goal: (d) => d.marks.includes('sum'), done: 'The total is below the last number.',
  },
  {
    kind: 'sheets', name: 'a new budget', ask: 'start a new Google sheet with columns for item, planned and spent',
    screens: { desk, sheet: chrome('Untitled spreadsheet - Google Sheets', { url: 'sheets.new', focus: 'A1', ms: 1400 }) }, way: { desk: ['open https://sheets.new'], sheet: ['type Item\\tPlanned\\tSpent\\n'] }, goal: (d) => /Planned/.test(Object.values(d.values).join()), done: 'The sheet has its three columns.',
  },
  // --- settings ---
  { kind: 'settings', name: 'dark mode', ask: 'turn on dark mode in Windows settings', screens: inSettings('Personalization', 'Colors', 'colors', { buttons: { Dark: does('dark'), Light: null } }), way: { desk: ['open ms-settings:colors'], page: ['press Dark'] }, lazy: { desk: ['open Settings'], settings: ['press Personalization'], group: ['press Colors'], page: ['press Dark'] }, goal: has('dark'), done: 'Dark mode is on.' },
  { kind: 'settings', name: 'night light', ask: 'turn on night light', screens: inSettings('System', 'Night light', 'nightlight', { buttons: { 'Turn on now': does('night') } }), way: { desk: ['open ms-settings:nightlight'], page: ['press Turn on now'] }, lazy: { desk: ['open Settings'], settings: ['press System'], group: ['press Night light'], page: ['press Turn on now'] }, goal: has('night'), done: 'Night light is on.' },
  { kind: 'settings', name: 'a program that starts by itself', ask: 'stop Spotify from starting up with Windows', screens: inSettings('Apps', 'Startup', 'startupapps', { buttons: { 'Spotify startup': does('off') } }), way: { desk: ['open ms-settings:startupapps'], page: ['press Spotify startup'] }, lazy: { desk: ['open Settings'], settings: ['press Apps'], group: ['press Startup'], page: ['press Spotify startup'] }, goal: has('off'), done: 'Spotify no longer starts with Windows.' },
  { kind: 'settings', name: 'check for updates', ask: 'check for Windows updates', screens: inSettings('Update', 'Windows Update', 'windowsupdate', { text: 'Last checked: yesterday', buttons: { 'Check for updates': (d) => (d.mark('checked'), setTimeout(() => d.put('ok'), 2500)) } }), more: { ok: settings('Windows Update', 'none', { text: "You're up to date" }) }, way: { desk: ['open ms-settings:windowsupdate'], page: ['press Check for updates', "until You're up to date"] }, lazy: { desk: ['open Settings'], settings: ['press Update'], group: ['press Windows Update'], page: ['press Check for updates', "until You're up to date"] }, goal: at('ok'), done: 'Windows is up to date.' },
  // --- chat programs ---
  {
    kind: 'chat', name: 'write to a colleague', ask: 'message Mia on Slack that I will be ten minutes late', start: 'desk',
    screens: { desk, slack: app('general - Slack', 'slack', { app: 'Slack', ms: 700, keys: { 'ctrl+k': 'jump' }, buttons: { Threads: null } }), jump: { box: true, focus: 'Jump to', fields: ['Jump to'], keys: { enter: 'mia', esc: close } }, mia: app('Mia (DM) - Slack', 'slack', { focus: 'Message to Mia', fields: ['Message to Mia'], keys: { enter: 'sent' } }), sent: app('Mia (DM) - Slack ', 'slack', { text: 'You: I will be ten minutes late.' }) },
    way: { desk: ['open Slack'], slack: ['key ctrl+k'], jump: ['type Mia', 'key enter'], mia: ['type I will be ten minutes late.', 'key enter'] }, goal: (d) => at('sent')(d) && /late/.test(d.values['Message to Mia'] || ''), done: 'Mia knows that you are ten minutes late.',
  },
  {
    kind: 'chat', name: 'join a call', ask: 'join the Teams meeting', start: 'teams',
    screens: { teams: app('Calendar | Microsoft Teams', 'ms-teams', { buttons: { Join: 'lobby', 'New meeting': null } }), lobby: app('Weekly | Microsoft Teams', 'ms-teams', { sign: 'Join now', buttons: { 'Join now': 'call', Cancel: null } }), call: app('Weekly (Meeting) | Microsoft Teams', 'ms-teams', { ms: 900 }) },
    way: { teams: ['press Join'], lobby: ['press Join now'] }, goal: at('call'), done: 'You are in the meeting.',
  },
  // --- media ---
  {
    kind: 'media', name: 'play a playlist', ask: 'play my Focus playlist in Spotify', screens: { desk, spotify: app('Spotify Premium', 'spotify', { app: 'Spotify', ms: 900, buttons: { Focus: 'list', Jazz: null } }), list: app('Focus - Spotify Premium', 'spotify', { sign: 'Shuffle', buttons: { Play: 'plays', Shuffle: null } }), plays: app('Deep Work - Focus Band', 'spotify') },
    way: { desk: ['open Spotify'], spotify: ['press Focus'], list: ['press Play'] }, goal: at('plays'), done: 'Your Focus playlist is on.',
  },
  {
    kind: 'media', name: 'crop a photo', ask: 'rotate this photo and save a copy', start: 'photos',
    screens: { photos: app('beach.jpg - Photos', 'photos', { keys: { 'ctrl+r': does('turned'), 'ctrl+shift+s': 'as' }, buttons: { Rotate: does('turned'), 'Save as': 'as' } }), as: { box: true, focus: 'File name', fields: ['File name'], buttons: { Save: 'saved', Cancel: close }, keys: { enter: 'saved' } }, saved: app('beach (2).jpg - Photos', 'photos') },
    way: { photos: ['press Rotate', 'press Save as'], as: ['press Save'] }, goal: (d) => at('saved')(d) && d.marks.includes('turned'), done: 'The turned copy is saved beside the original.',
  },
  // --- printing ---
  {
    kind: 'printing', name: 'print this', ask: 'print the offer in front of me on the Office printer', start: 'word',
    screens: { word: app('Offer.docx - Word', 'winword', { keys: { 'ctrl+p': 'print' } }), print: { box: true, text: 'Printer: Office. Copies: 1', buttons: { Print: answers('printed'), Cancel: close } } }, way: { word: ['key ctrl+p'], print: ['press Print'] }, goal: (d) => d.marks.includes('printed') && !d.top, done: 'It is printing.',
  },
  {
    kind: 'printing', name: 'two copies', ask: 'print two copies of this page', start: 'page',
    screens: { page: chrome('Directions', { keys: { 'ctrl+p': 'print' } }), print: { box: true, fields: ['Copies'], buttons: { Print: answers('printed'), Cancel: close } } }, way: { page: ['key ctrl+p'], print: ['set Copies: 2', 'press Print'] }, goal: (d) => d.marks.includes('printed') && d.values.Copies === '2', done: 'Two copies are printing.',
  },
  // --- downloads and installs ---
  {
    kind: 'downloads', name: 'download a statement', ask: 'download the March statement from bank.com', start: 'desk',
    screens: { desk, bank: chrome('Bank | Overview', { url: 'bank.com', over: 'cookies', buttons: { Statements: 'list', Transfer: null } }), cookies: COOKIES, list: chrome('Bank | Statements', { sign: 'Bank | Statements', links: true, buttons: { February: does('February'), March: does('March') } }) },
    way: { desk: ['open bank.com'], cookies: ['press Reject all'], bank: ['press Statements'], list: ['press March'] }, goal: (d) => d.marks.includes('March') && !d.marks.includes('February'), done: 'The March statement is in your downloads.',
  },
  {
    kind: 'downloads', name: 'install a program', ask: 'install VLC with this installer', start: 'one',
    screens: { one: app('VLC media player Setup', 'vlc-setup', { text: 'Welcome', sign: 'Welcome', buttons: { 'Next >': 'two', Cancel: null } }), two: app('VLC media player Setup', 'vlc-setup', { text: 'Choose Components', sign: 'Choose Components', buttons: { 'Next >': 'three', Cancel: null } }), three: app('VLC media player Setup', 'vlc-setup', { text: 'Choose Install Location', sign: 'Choose Install Location', buttons: { Install: (d) => (d.mark('installing'), setTimeout(() => d.put('four'), 6000)), Cancel: null } }), four: app('VLC media player Setup', 'vlc-setup', { text: 'Completing the setup', sign: 'Completing', buttons: { Finish: 'desk' } }), desk },
    way: { one: ['press Next >'], two: ['press Next >'], three: ['press Install', 'until Completing'], four: ['press Finish'] }, goal: (d) => d.marks.includes('installing') && d.at === 'desk', done: 'VLC is installed.',
  },
  // --- moving facts between programs ---
  {
    kind: 'between', name: 'a number into a sheet', ask: 'put the total of this invoice into my costs sheet', start: 'invoice', files: [{ name: 'costs sheet.xlsx', to: 'sheet' }],
    screens: { invoice: app('Invoice 88.pdf - Acrobat', 'acrobat', { hidden: true, text: 'Invoice 88\nTotal: 340.00' }), sheet: app('costs sheet.xlsx - Excel', 'excel', { focus: 'B14', ms: 800 }) }, way: { invoice: ['read for total', 'file costs'], sheet: ['type 340.00\\n'] }, goal: (d) => d.at === 'sheet' && d.values.B14 === '340.00', done: 'The 340 from the invoice is in your costs.',
  },
  {
    kind: 'between', name: 'an address into a map', ask: 'show the address of this email on Google Maps', start: 'mail',
    screens: { mail: app('Party on Saturday - Outlook', 'outlook', { text: 'We meet at 12 Mill Lane, Leeds.' }), maps: chrome('12 Mill Lane - Google Maps', { url: 'google.com/maps', ms: 900 }) }, way: { mail: ['open https://www.google.com/maps/search/?api=1&query=12+Mill+Lane+Leeds'] }, goal: at('maps'), done: 'Here it is, 12 Mill Lane in Leeds.',
  },
  // --- several monitors, cleaning up ---
  { kind: 'desk', name: 'close a box that only informs', ask: 'open the report in Excel and go to the Costs sheet', files: [{ name: 'report.xlsx', to: 'excel' }], start: 'desk', screens: { desk, excel: app('report.xlsx - Excel', 'excel', { ms: 700, over: 'note', buttons: { Costs: does('costs'), Income: null } }), note: { box: true, text: 'One of the fonts in this workbook is not on this PC. Another one is shown.', buttons: { OK: close } } }, way: { desk: ['file report'], note: ['press OK'], excel: ['press Costs'] }, goal: has('costs'), done: 'The Costs sheet of your report is open.' },
  { kind: 'desk', name: 'tidy the downloads', ask: 'delete the old installers in my downloads folder', disk: { 'Downloads/setup-1.exe': 'a', 'Downloads/setup-2.exe': 'b', 'Downloads/letter.pdf': 'c' }, screens: { desk }, way: { desk: ['disk bin Downloads\\setup*.exe'] }, goal: (d) => !d.has('Downloads/setup-1.exe') && !d.has('Downloads/setup-2.exe') && d.has('Downloads/letter.pdf') },
  // --- the same as before, for something else ---
  ...[
    ['for another month', 'download the April statement from my bank', 'April'],
    ['"the same for May"', 'the same for May', 'May'],
    ['"now the June one"', 'and now for June please', 'June'],
  ].map(([name, ask, month]) => ({
    kind: 'again', name, ask,
    screens: { desk, bank: chrome('Bank | Overview', { url: 'bank.com', app: 'Bank', buttons: { Statements: 'list', Transfer: null } }), list: chrome('Bank | Statements', { sign: 'Bank | Statements', links: true, buttons: Object.fromEntries(['March', 'April', 'May', 'June'].map((m) => [m, m.toLowerCase()])) }), ...Object.fromEntries(['March', 'April', 'May', 'June'].map((m) => [m.toLowerCase(), chrome(`${m} statement`, { text: 'Balance 1,204.50' })])) },
    before: [{ ask: 'download the March statement from my bank', way: { desk: ['open Bank'], bank: ['press Statements'], list: ['press March'] }, goal: at('march') }, { ask: 'download the March statement from my bank', way: { desk: ['open Bank'], bank: ['press Statements'], list: ['press March'] }, goal: at('march') }],
    way: { desk: ['open Bank'], bank: ['press Statements'], list: [`press ${month}`] }, goal: at(month.toLowerCase()), done: `The ${month} statement is there.`,
  })),
];
for (const [i, t] of TASKS.entries()) Object.assign(t, { nth: i }, t.more ? { screens: { ...t.screens, ...t.more } } : {});

module.exports = { TASKS, long };
