'use strict';
// What people say, and which part of Bob it belongs to, for ../routes.test.js: the examples of the README, some of
// the parts' own, and others as people really speak. "a|b" where either is fine; agent and question are the paid model.
// In brackets what goes on just then: [busy] a job runs, [quiz] he has asked something in a quiz, [selected] text is
// selected, [files] two PDFs are selected in the Explorer, [approval] he waits for a yes, [asked] the model has asked
// something, [rings] an alarm, [after: ...] what was said just before.
exports.SAID = {
  tasks: [
    'Create a task to check my email every weekday at 9', 'remind me to call Sam at 3', 'add buy milk to my tasks', 'show my tasks',
    'remind me tomorrow at 9 to call Sam and at noon to pay the rent', 'set an alarm for 7', 'um wake me at half past six', 'what alarms do I have', 'cancel my alarm',
    'turn off my 7 am alarm', 'delete all my alarms', 'can you uh remind me in twenty minutes to take the bread out', 'remind me to turn off the bluetooth tonight',
    'remind me about the dentist on Friday', 'remind me to write a rule about the invoices', 'remind me to compress the PDFs at 4', 'remind me to undo the last change tomorrow',
    'remind me to study for biology tomorrow at 5', 'remind me to quiz Leo on his spelling tomorrow', 'remind me two days before Christmas to buy a tree',
    'remind me when I\'m back to call mum', 'what are my reminders', 'whats left on my to-do list', 'mark milk as done',
    'every friday at 4 remind me to submit my timesheet', 'move my milk task to tomorrow', 'put call the plumber on my to do list', 'okay so add wash the car to my to-do list please',
    'remind me to charge my headphones when I\'m back', 'remind me to mute the microphone before the call at 3', 'every morning at 8 open my email', 'set an alarm for 7, no, 7:30',
    '[busy] remind me to call Sam at 3', '[busy] what\'s on my to-do list', '[busy] set an alarm for 7', '[quiz] remind me to call Sam at 3', '[rings] snooze', '[rings] okay thanks',
    '[rings] five more minutes', 'wake me up tomorrow at 6 and remind me to pack', 'tonight at 8 remind me to put the bins out', 'don\'t let me forget to call the vet',
    'set a reminder for 5 pm to leave', 'I need to remember to buy stamps',
    '[after: remind me to call Sam at 3] delete the last reminder', '[after: remind me to call Sam at 3] undo that reminder',
    '[after: remind me to call Sam at 3] make it 4', 'put the meeting on my task list', 'show me my timers',
    'when is my alarm',
    '[after: set a timer for ten minutes] never mind the timer', '[after: remind me to call Sam at 3] never mind that reminder', 'never mind the timer', 'is the timer still running',
    'I need you to remind me about the dentist at 3', 'add milk to my list and show me my tasks',
  ],
  // Since 10.0: "undo that" has one order for all that he did, and what is there already is changed by its name.
  last: [
    '[after: turn on dark mode] undo that',
    '[moved] put it back',
    '[moved] undo that',
    '[moved] [quiz] undo what you just did',
    '[after: make a packing list with socks and a charger] undo that',
    '[after: mute the microphone] undo that',
    '[after: remember that my locker is 42] undo that',
  ],
  'hand|tasks|sense|widgets': [
    'I bought the milk',
    '[after: set an alarm for 7] move the alarm to 8',
    '[after: set a timer for ten minutes] how long have I got left',
    '[after: set a timer for ten minutes] turn off the timer',
  ],
  'tasks|agent': [
    '[selected] remind me to read this tonight', '[files] remind me to send these tomorrow', 'delete the reminder about the bins',
  ],
  'tasks|sense|widgets': [
    'set a timer for ten minutes', 'timers for 5 and 8 minutes', 'set a 25 minute timer', 'start a timer for 5 minutes for the eggs', '[busy] set a timer for ten minutes',
    '[quiz] set a timer for ten minutes', 'um timer ten minutes please', 'give me 10 minutes on the clock', 'cancel the timer', 'how long left on my timer',
    '[after: set a timer for ten minutes] make it 15', '[after: set a timer for ten minutes] pause', '[after: set a timer for ten minutes] add 5 minutes',
    '[after: set a timer for ten minutes] how much is left',
    'put 5 minutes on the clock',
    'um so I was wondering could you set a timer for like ten minutes', 'set a timer for ten no wait fifteen minutes',
    'never mind, set a timer for 5 minutes', 'I just need a timer for 5 minutes',
  ],
  'tasks|sense|widgets|quick': [
    '[after: set a timer for ten minutes] cancel it',
  ],
  widgets: [
    'make a packing list with socks and a charger', 'Hide my widgets', 'Start my day', 'Start a meeting for 30 minutes', 'Help me focus on my report', 'Let\'s cook', 'flip a coin',
    'roll two dice', 'make a sticky note that says call Ana', 'keep score for Ana and Ben', 'track my water', 'show me a calendar on the screen', 'roll a dice',
    'make me a checklist for the move with boxes, tape and keys', '[after: make a packing list with socks and a charger] add sunscreen',
    '[after: make a packing list with socks and a charger] tick off socks', '[after: make a packing list with socks and a charger] what\'s left?',
    '[after: make a packing list with socks and a charger] change the font to handwriting', '[after: make a packing list with socks and a charger] bigger',
    '[after: make a packing list with socks and a charger] make it blue', '[after: start a stopwatch] lap',
    '[after: Start a meeting for 30 minutes] Wrap up the meeting', '[busy] flip a coin', '[busy] make a shopping list with milk and eggs', 'close all my widgets', 'show my widgets',
    'yeah can you add eggs to my shopping list',
  ],
  'sense|widgets': [
    'pomodoro with 50 minutes work and 10 minutes break', 'interval timer 30 seconds on 10 seconds off', 'start a stopwatch', 'countdown to June 5', 'pick one: pizza, sushi or tacos',
    'put a clock on my screen', '[after: start a stopwatch] pause', '[after: start a stopwatch] reset it', '[after: flip a coin] again', '[quiz] start a stopwatch',
  ],
  quick: [
    'show me the time in Tokyo', 'pick a number between 1 and 100', 'whats the date tomorrow', 'say that again', 'what did you say', 'can you hear me', 'thank you', 'hello Bob',
    'whats twelve times nine', 'what\'s the weather', 'will it rain tomorrow', 'what is 15 percent of 80', 'how are you', '[busy] thanks', 'um how is the weather in Paris', 'nice work',
    '[quiz] thanks', 'how much is 20 percent of 60',
    '[quiz] ok thanks',
    '[busy] whats 15 percent of 80', '[after: what\'s 12 times 12] and times 3', '[after: whats the weather like] and tomorrow', '[asked] whats the weather like',
    'don\'t set a timer', 'don\'t open Spotify',
  ],
  'widgets|agent': [
    'um make a list with milk, eggs and uh bread',
  ],
  'widgets|sense': [
    'Make me a timer', '[after: draw a timer] No, I meant a timer', 'I need a stopwatch',
  ],
  connections: [
    'any new mail?', 'what\'s on today?', 'when am I free tomorrow?', 'what needs an answer?', 'has Dana replied?', 'when am I free for an hour this week?', 'whats on my calendar tomorrow',
    'um do I have anything on Friday', 'when is my next meeting', 'who am I meeting today', 'read me my new mail', 'any mail from Dana', 'did Dana write', 'am I busy tomorrow afternoon',
    'so what does my day look like', 'do I have time for lunch at 1', '[busy] what\'s on today', '[quiz] any new mail', '[selected] what\'s on today', 'show me my unread emails',
    'what did Dana want', 'how many meetings do I have today', 'is there anything on my calendar tonight',
    'am I free tomorrow at 3', 'do I have time for a walk',
    'show me my calendar for tomorrow', '[after: what\'s on my calendar today] and tomorrow',
    'find the email from Dana about the budget',
    'okay so what\'s on my calendar tomorrow',
  ],
  marks: ['mark the important sentences in this PDF', 'highlight the key points on this page', 'mark the sentences that matter', 'mark what matters here', 'highlight the important sentences', 'um can you highlight the key points in this article', 'mark the sentences that matter, I want to know if I can cancel early',
    'underline what is important', 'highlight the risks in this contract', 'mark the numbers and dates in this document', 'mark everything about the deposit', 'read me the marks', 'copy the marks with the link', 'clear the marks',
    'save the marks in a copy', 'next mark', 'fewer marks', 'show only the marks about risks'],
  'self|desktop tools': ['open mark what matters'],
  'carry-over': ['put this invoice into my expenses sheet', 'enter this bill in the expenses spreadsheet please', 'um can you put the names in this mail on my guest list', 'fill in this form from that PDF', 'take the dates from this letter into my calendar', 'put these dates in my calendar',
    'copy the total from this receipt into the costs table', 'add the people in this mail to my members list', 'enter all the receipts in the March folder into my expenses sheet', 'transfer the data from this scan to the customers sheet',
    'open the carry over page', 'show me the remembered ways'],
  webtable: ['make a table out of this page', 'scrape this list into a spreadsheet', 'turn this website into a table', 'extract the table from this website', 'can you turn this page into a spreadsheet please', 'make a table from this website', 'scrape this page', 'get all the jobs on this page into a table', 'collect all the prices on this site',
    'turn example.com/shops into a table with name and price', 'um put this list into a table', 'do the website table “Lamps” again and show me what\'s new', 'open the website tables', 'open table from a website', 'show me my website tables page', 'stop the table', 'what\'s new in my website table'],
  changes: ['what did they change', 'compare two versions', 'compare these two documents', 'accept all but the third', 'write to them about it'],
  manuscript: ['open long documents', 'review a long text', 'where do we say something else about this', 'shorten this document to 1200 words'],
  comments: ['go through the comments in this PDF', 'what are the open comments in this document', 'work through the comments in this document', 'go through the comments in my Word file', 'what do the comments in this document say', 'answer the comments in my draft', 'help me work through the feedback in this document', 'open work through comments'],
  doctor: ['[excel] why is the total so high', 'check this Excel sheet for mistakes', 'check this spreadsheet', 'are there any mistakes in this sheet', 'explain this sheet', '[excel] why is this number so high', 'why is B12 so low', '[excel] where does this number come from', 'check my budget spreadsheet', 'does this spreadsheet have any errors', 'have a look at my excel sheet and see if anything\'s wrong', '[excel] why is that so high', '[excel] why is profit so low in March', '[excel] why is my total negative', '[excel] what makes up this number', 'what\'s going on in this spreadsheet', 'explain this sheet in one minute', '[excel] show me the mistakes', 'fix the mistakes in this spreadsheet', 'what does this workbook do', 'open the spreadsheet doctor'],
  pdf: ['black out the names in this document', 'change the date in this pdf to the 4th of May', 'sign this contract', 'sign the pdf with Ana\'s name', 'can you sign this pdf for me', 'put my signature on the lease', 'draw my signature', 'black out my address in this pdf', 'redact all account numbers', 'take out my address and all account numbers',
    'cross out my name in this scan', 'change Monday to Friday in this pdf', 'reorder the pages of this pdf', 'how small can this pdf get', 'put a stamp on this pdf', 'edit this pdf', 'work on a pdf'],
  ring: ['what have I used in the ring', 'how often do I use the ring at my mouse', 'change the places in my ring', 'what is in the ring', 'open the settings of the ring', 'delete the counts of the ring'],
  programs: ['learn this program', 'open program guides'],
  browserlink: ['open browser link', 'sum up all my open tabs', 'find the tab with the invoice',
    'copy this table to Excel, all twelve pages', 'fill this in like last time', 'do this for every row', 'work in a background tab while I use another',
    'install your browser extension', 'connect to Chrome', 'add yourself to Edge', 'hook up my browser', 'why isn\'t the browser link working'],
  calendar: [
    'put lunch with Dana on my calendar for Friday at 12', 'add a dentist appointment on Tuesday at 10', 'schedule a call with Sam on Monday at 3',
  ],
  'connections|agent': [
    'move the dentist to Friday', 'cancel my standup',
    'email Dana that I\'m running late', 'reply to Dana that it looks good', 'push my standup back half an hour',
  ],
  music: [
    'this is my gym playlist', 'shuffle my gym playlist', 'Stop the music in half an hour', 'play my chill playlist on Spotify', 'what song is this', 'um who sings this',
    'play Yellow by Coldplay', 'put on some jazz', 'play some music', '[busy] what\'s playing', 'turn off the music in 20 minutes', '[quiz] what\'s playing',
    'put on some rock music', 'play some smooth jazz',
    'turn on the music', 'turn off the music in ten minutes',
  ],
  'music|agent': [
    'stop after this song', 'play the new Taylor Swift album',
  ],
  here: [
    'open Chrome', 'open YouTube in Chrome', 'Go to Gmail', 'mute', 'pause the music', 'next song', 'skip this song', 'volume to 30', 'turn it up', 'a bit quieter', 'turn it down',
    'mute the sound', 'scroll down', 'go back', 'take a screenshot', 'close this window', 'minimize everything', 'what time is it?', 'Hey Bob, what time is it?',
    'um, open, uh, Chrome, no wait, Spotify', 'okay can you open up excel for me', 'find a pancake recipe on YouTube', 'google heat pumps', 'new tab', 'close the tab', 'refresh',
    'lock my PC', 'open my downloads', 'open settings', 'show the desktop', 'undo that', 'copy that', 'select all', 'press enter', 'save this', 'what day is it', 'open bluetooth settings',
    'turn up the brightness', 'play', 'resume the music', 'full screen', 'zoom in', 'open youtube and search for lofi', 'open Word and Spotify', 'open notepad please', 'go to bbc dot com',
    'could you maybe open the calculator', '[quiz] open Chrome', '[quiz] turn it down', '[after: open Chrome] close it', '[busy] pause the music', '[busy] turn it down',
    '[busy] what time is it', '[selected] open Chrome', '[files] open Chrome', '[after: scroll down] again', '[after: open Spotify] no, open Chrome', 'scroll to the bottom',
    'maximize this window', 'pause the video', 'close the ad',
    'show me the time',
    '[after: mute] unmute it', '[after: play some jazz] louder', '[quiz] open notepad', '[quiz] turn the volume up', 'turn off the music',
    'hey can you uh open my downloads folder real quick', 'could you maybe turn the volume down a little',
  ],
  dictation: [
    'type hello world', 'type what I say', 'take dictation', 'start dictation', 'write down what I say', 'um type what I\'m saying',
    '[selected] type hello world',
  ],
  pc: [
    'set Spotify to 30', 'play the sound through my headphones', 'mute the microphone', 'turn Bluetooth off', 'night light on', 'shut down in an hour', 'what\'s in my PC?',
    'turn on bluetooth', 'um turn the wifi off', 'turn off the wi-fi', 'mute my mic', 'unmute my microphone', 'mute Chrome', 'turn Spotify down', 'make discord louder',
    'switch to dark mode', 'restart my computer', 'put the PC to sleep', 'turn off the PC at 11', 'how much space is left', 'keep the screen on', 'don\'t let the PC sleep',
    'how much memory do I have', 'which graphics card do I have', '[busy] turn Bluetooth off', '[busy] mute the microphone', '[quiz] turn Bluetooth on', 'turn on the night light',
    'use my speakers', 'switch the sound to the TV', 'empty the recycle bin', 'whats my ip address', 'Discord a bit quieter please', 'turn off dark mode', 'what is slowing down my PC',
    'what\'s using all my memory',
    'wifi off',
    '[after: mute the microphone] unmute it', '[after: turn on dark mode] turn it off again', '[after: night light on] turn it off',
    'turn off the lights I mean the screen',
  ],
  'here|agent': [
    'how much battery do I have left', 'open Chrome and find me a flight',
  ],
  'pc|agent': [
    'cancel the shutdown', 'turn on do not disturb', 'turn on battery saver', 'turn on airplane mode', 'show me the hidden files',
  ],
  'pc|toolkit': [
    'eject the USB stick', 'what is filling up my disk?', 'free up some disk space',
  ],
  'agent|question': [
    // Close to the spreadsheet doctor and to the comments in a document, and neither of them.
    'read me the comments under this video', 'post a comment on this photo', 'why is the rent so high in Berlin', 'why is this number so high', 'where does this number come from', 'show me the mistakes', 'what is a circular reference', 'why is my heart rate so high', 'reply to the comment on my post', 'why is the number of bees going down',
    '[busy] what does the letter say about pets',
    'which programs take up the most space', 'How does a heat pump work?', 'explain how a car engine works', 'how do vaccines work', 'teach me how photosynthesis works',
    'why does Excel say circular reference', 'why did the build fail', 'what do the rules say', 'what is the second question', 'my dog died yesterday', 'I think I\'m getting a cold',
    'he said set a timer for ten minutes', 'I told her to turn off the bluetooth', 'we should merge the two teams', 'they always forget the rules', 'she asked what the score was',
    'I hate when an invoice comes late', 'when a man loves a woman', 'when I was young we had no computer', 'when it rains it pours', 'if I had a million dollars',
    'do you think I should move to Rome', 'what would you do if you were me', 'my computer is ten years old', 'I had a meeting with Dana today', 'the alarm went off at 3 last night',
    'my sister recorded a song', 'the sound of the sea is nice',
    'why is this so slow', 'he said the timer is broken', 'everyone says set an alarm for 6', 'put on some coffee', 'why does it take so long to boil eggs',
    'undo everything since the merge', 'find me the invoice in Teams', 'the night mode on my phone', 'she is a bit quieter now', 'would you like to play a game',
    'is there a new version of that song', 'they said shut down in an hour', 'the wifi password', 'microphone on the table', '[quiz] is the nucleus round',
    '[after: turn on the lights] turn it off', 'undo that reminder', '[after: find the invoice from March] send it to Ana', 'why did you delete my file', 'why is the volume so low',
    '[approval] whats in the letter', '[approval] yes but change the date',
    'find me a recipe for shepherd\'s pie', 'give me five minutes', 'teach me French', 'find my phone',
    'I already set a timer', 'I\'ve already made a list', 'maybe I\'ll quiz myself later', 'she wants me to undo it',
  ],
  desk: [
    'open YouTube on my main monitor', 'open Spotify where my cursor is', 'put Chrome on the left screen', 'identify my monitors', 'Call this monitor the gaming one',
    'my main monitor is the left one', 'split my screen between Discord and YouTube', 'Swap them', 'go to the tab about flights', 'move this tab to its own window',
    'put these two tabs side by side', 'close duplicate tabs', 'put all my windows in a grid', 'show only Word', 'keep this on top', 'move this window to the other screen',
    'put word next to chrome', 'um can you put these windows side by side', 'how many monitors do I have', '[quiz] put Chrome on the left screen', 'close all the other tabs',
    'make this window smaller',
  ],
  'desk|agent': [
    'put Word left and Chrome right',
  ],
  'desk|here': [
    'put my windows back', 'close the YouTube tab', 'move this window to the left', 'snap this to the right', 'bring Chrome to the front', 'mute this tab',
  ],
  spaces: [
    'Save this as my school setup', 'Open my school setup', 'what\'s in my school setup', 'open my school setup and close everything else', 'show my setups', 'delete my school setup',
    '[after: Save this as my school setup] Add Spotify to it', '[after: Save this as my school setup] undo that', 'um remember this layout as work', 'call this setup gaming',
    'save this workspace as work',
  ],
  'spaces|agent': [
    'set up for work',
  ],
  toolkit: [
    'convert this pdf to word', 'make a word document out of this pdf', 'straighten this scan', 'make this scan searchable',
    'merge these PDFs', 'make these photos small enough to email', 'zip this folder', 'tidy my downloads', 'combine these two pdfs please', 'compress this PDF', 'find duplicate files',
    'rename these photos to Holiday 1, 2, 3', 'how big is this folder', 'convert this Word document to PDF', '[files] um can you like merge these into one PDF', 'turn these photos into a PDF',
    'resize this photo to 800 pixels', 'convert this heic to jpg', 'clean up my desktop', 'sort my downloads by type', 'extract page 2 from this PDF', 'remove the last page of this pdf',
    'rotate this pdf', 'make this pdf smaller', 'put page numbers on this PDF', 'unzip my latest download', 'convert these csv files to excel', 'zip my school folder',
    'split this pdf into single pages', 'get rid of duplicate photos', 'organise my downloads folder', '[files] merge these', '[files] combine them', '[files] zip these',
    '[files] make these smaller', '[files] put these in one pdf', '[files] compress them', '[busy] merge these PDFs', '[quiz] merge these PDFs', '[selected] merge these PDFs',
    'can you like merge these PDFs',
    '[files] rename these to holiday', '[files] how big are these',
  ],
  'toolkit|agent': [
    'split this into 3', 'convert them to PNG', 'unzip this', 'extract the images from this pdf', 'make a zip of these', 'what\'s taking up space in my downloads',
    'delete the empty folders in my downloads',
  ],
  'toolkit|agent|art': [
    'turn this photo into black and white',
  ],
  office: [
    '[word] Make the selected text bold', '[excel] sum column B', '[excel] add a row with Tea, 4', '[word] save this as PDF', '[excel] freeze the top row', '[excel] sort by column B',
    '[excel] what\'s the average of column C',
    '[word] turn this into a PDF', '[excel] sort this by date', '[excel] make a chart of this',
  ],
  'office|agent': [
    '[word] make the title bigger', '[word] add a page break', '[excel] make column A wider', '[excel] delete row 3', '[word] accept all changes',
  ],
  library: [
    '[busy] what does my lease say about pets', 'What does my lease say about pets?', 'when does my warranty run out', 'whats in my insurance policy', 'find my lease', 'open the lease', 'open the invoice I got last week',
    'what does the lease say about the deposit', 'where is my insurance policy', '[quiz] what does my lease say about pets', 'search my files for the warranty',
    'how much is the rent in my lease', 'which of my documents mention the deposit', 'show me my lease',
    '[after: find the invoice from March] open it', 'show me the last invoice',
  ],
  'library|agent': [
    'the PDF I downloaded yesterday', 'the latest budget',
    'find me a pdf of the great Gatsby',
  ],
  review: ['Rename these 20 files', 'show me first, open Paint', 'show me first', 'close 15 tabs'],
  'desktop tools': ['show me my calendar', 'open evidence tables', 'pull up the newspaper', 'show my dinner plan', 'show my grocery list', 'open the camera page', 'open scam guard', 'guide me through finish it'],
  evidence: ['make an evidence table', 'table from files', 'compare my invoices', 'compare these documents side by side', 'compare my contracts in a table', 'how far along is my evidence table', 'resume my evidence table'],
  agent: [
    'mark the third one as important', 'sign this email with my name', 'is there a mistake in this email', 'check this document for mistakes', 'what is on this page', 'read me the comments', 'explain this contract', 'turn this table into a chart', 'do the small ones', 'go to page five',
    'sign me up for the newsletter', 'sign in to my bank', 'remove my phone number from the email', 'sign the guest book on their website', 'take the address out of this email',
    'ring me at 5', 'turn off the ringer', 'show me rings for a wedding',
    'write a thank you mail to Ana', 'write the offer mail for Miller', 'insert the logo below the title',
    // More of an explanation, or of what he has only said: with a plan, which deeper.test.js looks at.
    '[explained] elaborate', '[explained] simpler please', '[explained] um can you give me an example', '[explained] I still don\'t understand', '[explained] what if there was no gas', '[explained] what would happen without the compressor',
    '[over] go on', '[over] explain it in detail for my exam', '[answered] elaborate', '[answered] can you go into more detail', '[answered] explain it like I\'m five',
    '[answered] I still don\'t get it', '[explained] open the settings of Word', '[over] write a letter to my landlord',
    '[busy] you can have the mouse',
    'send Dana a screenshot of this', 'what does this error mean?', 'chart these sales', 'draw a flowchart of how an order is handled',
    'make a mind map about my trip', 'show how last year\'s profit became this year\'s', 'delete every second line', 'summarize this page',
    'book a table for two tonight', 'order the same pizza as last time', 'draw a circle around the save button', 'show me how to crop this',
    'show me how to turn on bluetooth', 'how do I change my wallpaper', 'why is this cell red', 'why won\'t this page load', 'write a rule for the football club', 'make a rule in Outlook',
    'open the rules of the game', 'turn on the subtitles', 'turn on dark mode in Word', 'turn off notifications for this chat', 'turn off the lights in the picture',
    'turn on tracked changes', 'play the video in this folder', 'pause the download', 'rewind the video a bit', 'forget the last paragraph',
    'undo the last change in the table and make it blue', 'delete the file I downloaded yesterday', 'delete my downloads', 'send this file to Dana', 'attach the lease to this email',
    'make a playlist with sad songs', 'mark this email as unread', 'reply that I\'ll be late', 'install zoom', 'uninstall Discord', 'update my drivers', 'log me out of Facebook',
    'compress the text into two sentences', 'merge these cells', 'split this cell into two', 'merge these two columns', 'combine these two paragraphs', 'convert this table to text',
    'rename this column to Price', 'rename the sheet to Budget', 'zip up the jacket in the picture', 'make these columns the same width', 'extract the names from this page',
    'mark the third paragraph in yellow', 'highlight the selected text', 'highlight cell B2', 'highlight every second row', 'mark this message as important', 'mark the date in the form', 'turn this text into a table', 'drop the price in this table',
    'sort this table by price', 'rotate the picture on this slide', 'add page numbers to my document', 'record a macro', 'record my screen', 'film the birthday',
    'write a tutorial about sourdough in Word', 'open the tutorial on YouTube and skip to the end', 'answer the first question on this quiz', 'fill in the flashcards on Quizlet',
    'test the microphone in Zoom', 'take the quiz on this page for me', 'close the calendar on this page', 'set the date in the form to June 5',
    'move the calendar to the left on this slide', 'set the alarm in the game', 'add a timer to my slides', 'remember this password in Chrome', 'share my calendar with Dana',
    'show me the formulas', 'show me the invoice from March in Outlook', 'show me flights to Rome', 'show me the comments', 'show the ruler',
    'unsubscribe from this newsletter', 'buy this', 'pay this invoice', 'delete all the emails from Dana', 'post this on Facebook', 'submit the form', 'tell Dana that the wifi is off',
    'tell Sam to turn off Bluetooth', 'write an email to Dana that the sound is not working', 'google why there is no sound in Zoom and fix it',
    'write to IT that my microphone is not working', '[busy] make it shorter', '[busy] no, the blue one', '[busy] use the other file', '[busy] and add the total',
    '[busy] skip the second one', '[selected] send this to Dana', '[selected] look this up and put the answer below', '[selected] add this to my shopping list and email it',
    '[asked] the second one', '[asked] Dana', '[asked] yes please', '[asked] at 3', '[asked] the blue one', '[asked] both', '[asked] the invoice', '[asked] tomorrow',
    '[approval] make it shorter first', '[files] send these to Dana', '[files] attach these to an email', 'what rules apply here', 'accept the cookies', 'next slide', 'put it in the cart',
    '[selected] remember this', 'remember this', '[excel] what\'s in B2', '[excel] what\'s the total', 'what\'s the last thing I copied', 'make a rule in Outlook that moves newsletters',
    '[busy] make it blue',
  ],
  'rules|agent': [
    'when an invoice lands in Downloads, rename it, file it and add it to my sheet', 'whenever a PDF lands in my downloads move it to Documents',
    'every time I plug in my USB stick, back up my documents to it', 'um when a new file shows up in downloads, zip it', 'when I get a new screenshot, move it to my pictures',
    'when I open Spotify turn on do not disturb', 'whenever a zip lands in downloads, unzip it', 'every time a photo comes into downloads, convert it to jpg',
    'make a rule that moves PDFs from downloads to documents', 'delete all my rules', 'if a file called invoice lands in downloads, move it to Bills',
    'when a new PDF lands in my downloads, merge it with the others', 'when I start Word, open Spotify', 'whenever I get a mail from Dana, tell me',
    'when a file lands in downloads, remind me to look at it',
  ],
  rules: [
    'What rules do I have', 'pause all my rules', 'show my rules', '[busy] what rules do I have',
    'undo what the rule did', '[busy] show me my rules',
  ],
  // [photos]: photo search is on. [wall]: photos that he has found hang on the page.
  photos: [
    '[photos] show me my photos from Italy', '[photos] find my pictures of the red kayak', '[photos] um show me the photos of us at the lake last summer', '[photos] do I have any photos of sunsets',
    '[photos] find the photo where the kids jump into the pool', '[photos] look for a birthday cake in my photos', '[photos] where are my photos from Christmas 2022', '[photos] show me my newest photos',
    '[photos] show me photos I took in Rome', '[photos] which of my photos are nearly the same', '[photos] my photos without people', '[photos] how many photos do I have', '[photos] search my photos for a white church',
    '[photos] can you find me that picture of grandma in the garden please', '[photos] show me photos of our dog in the snow', '[photos] go through my photos now', '[photos] delete everything you know about my photos',
    '[wall] more like this one', '[wall] more like the third one', '[wall] without people', '[wall] only from Italy', '[wall] just the ones from 2019', '[wall] um only the ones at night', '[wall] make an album of these', '[wall] make an album of these called Our summer',
    '[wall] which of these are nearly the same?', '[wall] show me more', '[wall] go back', '[wall] open the second one', '[wall] only from the summer', '[wall] and without cars', '[wall] show me similar ones', '[wall] with people', '[wall] only Italy', '[wall] in Italy', '[wall] 2019 only', '[wall] no people please', '[wall] the ones with snow', '[wall] only landscape', '[wall] only screenshots', '[wall] newest first', '[wall] oldest first',
    '[wall] make an album with these photos', '[wall] similar photos', '[wall] what about Spain', '[wall] when was this taken', '[wall] ones without people', '[photos] have you got any photos of my dog', '[photos] dig out the photos from last Christmas', '[photos] open the page Your photos', 'turn on photo search', 'turn off photo search',
  ],
  // Off, or about something else: their own photos are not looked through.
  'agent|question': ['show me my photos from Portugal', '[photos] what makes a good photo', '[photos] send my photos to Dana', '[wall] what is the tallest building in Spain'],
  'photos|self': ['[photos] open my photos'],
  'toolkit|agent': ['[photos] make these photos small enough to send'],
  'here|files': ['[photos] open my pictures folder'],
  'visual|agent': ['[photos] show me pictures of humpback whales'],
  'camera|agent': ['[photos] take a photo of me'],
  'art|agent': ['[photos] draw a picture of a lighthouse'],
  'sense|widgets': ['[wall] set a timer for eight minutes'],
  rewind: [
    '[busy] what was that site I had open yesterday', 'what was that site I had open yesterday?', 'find that article about heat pumps I was reading last week', 'when did I last open the budget?', 'Pause Rewind',
    'what was I looking at last night', 'what was I doing yesterday at 3', 'um what was that video I watched yesterday', 'open the page I was on this morning',
    'what did I read about heat pumps yesterday', 'which tabs did I have open yesterday', 'show me what I was working on yesterday', 'open the tabs I closed yesterday',
    'what was I doing at 3',
  ],
  'rewind|agent': [
    'forget the last hour',
  ],
  'browsers|here': [
    'reopen the tab I just closed', 'I closed a tab by accident', 'bring back the tab I closed',
  ],
  'browsers|agent': [
    'Always use Chrome',
  ],
  undo: [
    'undo everything you just did', 'undo everything since two o\'clock', 'what can you undo?', 'what did you just do', 'show me what you did', 'um undo all of that please',
    'show me your history', '[moved] what did you just move', '[moved] move them back', '[busy] what have you done so far',
    'undo what you did to my files',
    'undo it all',
  ],
  'here|undo': [
    'undo the last three things',
  ],
  'around|undo': [
    'what have you done today', 'what did you change today',
  ],
  'question|undo|recall': [
    '[moved] where did you put the bill',
  ],
  memory: [
    'remember that Dana is my manager', 'My manager is Tom now', 'who is my manager', 'what do you know about me', 'where is the spare key', 'how do I like my coffee',
    'whats my sisters name', 'um remember that I park on level 3', '[busy] remember that my flight is at 9', '[quiz] remember that my teacher is Mr Bell',
    'forget that I drink my coffee black', 'whats my managers name again', 'remember I\'m allergic to nuts', 'my wifi password is on the fridge, remember that',
    'show me what you know about me', 'do you remember who Dana is', 'call me George',
    '[after: remember that my locker is 42] forget that', '[busy] remember that my locker is 42',
  ],
  'memory|agent': [
    'forget the spare key',
  ],
  skills: [
    'let me teach you my weekly invoice', 'do my weekly invoice for Miller', 'run my morning routine', 'what have I taught you', 'show my skills', 'I want to teach you something',
    'um do the morning routine', 'watch me do this and learn it', '[busy] what skills do you have',
    'learn this', 'learn how I do my invoices', 'let me show you how I file my invoices',
  ],
  'skills|agent': [
    'delete the skill weekly invoice',
  ],
  'memory|learned': [
    'what have you learned about me',
  ],
  learned: [
    'show me what you\'ve learned', 'Forget what you learned',
  ],
  sheets: [
    'make me a worksheet on fractions', 'give me 10 practice problems about quadratic equations', 'practice assignment from my biology notes, hard', 'make a practice test on chapter 3 with an answer key', 'um make a math test for grade 4',
    'I need practice problems for physics', 'let\'s do my worksheet', 'open my worksheets', 'print the worksheet', 'save the worksheet as PDF', 'help me with this worksheet', 'walk me through this assignment', 'make a worksheet from what I copied',
    '[sheet] give me a hint', '[sheet] hint', '[sheet] check my answer', '[sheet] I\'m stuck', '[sheet] next question', '[sheet] read it to me', '[sheet] show me the next step', '[sheet] why?', '[sheet] help me with question 4', '[sheet] print it', '[sheet] save it as PDF',
    '[sheet] what is the question', '[sheet] go to question 3', '[sheet] a similar one', '[sheet] hand it in', '[sheet] how many are left', '[sheet] what do I do next', '[sheet] close the worksheet', '[sheet] make it harder',
  ],
  'agent|question|jobs|books|here|board|tasks|office|widgets|crew|undo|text|space': [
    'help me with my homework', 'make a spreadsheet of my expenses', 'write a test for this function', 'set up a practice with the team on Friday',
    '[sheet] what is the capital of France', '[sheet] open Spotify', '[sheet] write an email to Sam', '[sheet] what time is it', '[sheet] remind me at five to call Mum',
  ],
  study: [
    'quiz me on my biology notes', 'test me on my history notes', 'turn my notes into flashcards', 'make flashcards from this', 'um quiz me', 'show my decks', 'make a quiz out of this PDF',
    '[quiz] hint', '[quiz] skip', '[quiz] I was right', '[quiz] explain that', '[quiz] only the hard ones', '[quiz] the mitochondria', '[quiz] I don\'t know',
    '[quiz] um I think it\'s the mitochondria', '[quiz] next', '[quiz] next question', '[quiz] repeat the question', '[quiz] say that again', '[quiz] pass', '[quiz] how am I doing',
    '[quiz] no idea', '[quiz] stop the quiz', '[quiz] that\'s enough for today', '[quiz] can you repeat that', '[quiz] give me a hint', '[quiz] what was the answer', '[quiz] mitochondria',
    '[quiz] is it the nucleus', '[quiz] harder ones please', '[quiz] give me a clue',
    '[quiz] was that the right one',
    'make flashcards about photosynthesis', 'make me some flashcards on the French Revolution, high school',
    '[quiz] B', '[quiz] the second one', '[quiz] true', '[quiz] why', '[quiz] multiple choice please', '[quiz] show me on the board',
    '[selected] quiz me on this', '[selected] make flashcards from this', 'go over my notes with me', 'quiz me on what I copied',
  ],
  'study|agent': [
    'I have a biology exam on Friday', 'ask me some questions about my notes', 'let\'s practice my French words', 'I have a chemistry test tomorrow, help me study',
    'make flashcards from this page',
  ],
  'study-guides': [
    'make me a study guide on photosynthesis', 'make a cheat sheet for my chemistry exam', 'I need a study guide on the French Revolution for my exam on Friday', 'let me explain photosynthesis to you',
    'give me a mnemonic for the planets', 'show my study guides', '[selected] turn this into a cheat sheet', '[selected] make a study guide of this', 'um can you make me a study guide on osmosis',
  ],
  tutorials: [
    'make a tutorial of this', 'record a tutorial', 'write down the steps while I do this', 'make a how-to guide of what I do', 'film me saving a report', 'show my tutorials',
    'um record the steps I take', 'what tutorials do I have', 'I want to record a tutorial for my mum', 'make a guide while I do this',
    'make a tutorial on how to export a PDF',
  ],
  video: [
    'turn this video into a list of steps', 'write down the steps from this video',
    'do what this video does', 'Do what the video shows, please', 'follow this tutorial', 'can you follow along with the video', 'do what https://youtu.be/abc123 shows', 'learn from this video', 'watch this video and do the same',
    'do the steps from this video', 'can you do what he does in this video?', 'do the same thing as in the video', 'um apply this tutorial to my photo harbor.jpg',
    'what does he say about the lens in this video?', 'when does she talk about pricing in the video', 'what temperature does he use in this video', 'where in the video does he mention Python', 'does the video explain how to export?',
    'what are the five main points of this video?', 'give me the key takeaways from this lecture', 'summarize this video', 'what is this video about?', 'skip the introduction', 'jump to where it starts', 'tell me when he gets to the settings',
    'tell me when the video gets to the export', 'go to the part where he explains the crop tool', 'jump to the settings in the video', 'go to 4:12 in the video', 'what does this tutorial recommend for beginners',
  ],
  explain: [
    '[explained] slower', '[explained] what does that word mean', '[explained] what is an evaporator', '[explained] show me the last step again', '[explained] go back',
    '[over] B', '[over] the second one', '[over] being squeezed',
  ],
  lab: [
    'show me how photosynthesis works step by step', 'teach me fractions visually', 'give me a visual lesson on the water cycle',
  ],
  'explain|question|agent': [
    'explain how a heat pump works with drawings', 'explain it to me like I\'m five, how does wifi work',
  ],
  'explain|question': [
    'explain photosynthesis', 'why do cats purr', 'what is the difference between weather and climate',
  ],
  holo: [
    'Show me a hologram of the solar system', 'What holograms can you show me?', 'explain how a volcano works in 3D', 'um show me a hologram of the heart',
    '[after: Show me a hologram of the solar system] take it apart', '[after: Show me a hologram of the solar system] from above', '[after: Show me a hologram of the solar system] close it',
    '[after: Show me a hologram of the earth] cut it open', '[after: Show me a hologram of the earth] what\'s the mantle?', '[after: Show me a hologram of the earth] make it a blueprint',
    '[after: Show me a hologram of the solar system] explain it to me', '[after: Show me a hologram of the solar system] Save the hologram',
    '[after: Show me a hologram of the solar system] turn it around',
  ],
  trouble: [
    'Why can\'t you hear me?', 'why is there no sound?', 'why are you so slow?', 'why don\'t you answer', 'whats wrong with you', 'something is wrong with your voice',
    'why can\'t I hear you', 'are you broken', 'why aren\'t you working', 'my microphone isn\'t working', 'I can\'t hear you', 'why are you not listening',
    'is my microphone working',
  ],
  // two wishes: the timer runs at once, and the quiz is made by the model as there are no cards about biology yet
  'sense|widgets|agent': ['quiz me on biology and set a timer for 20 minutes'],
  'around|trouble': ['the sound isn\'t working', 'I can\'t hear anything'],
  'trouble|agent|question': [
    'why did that not work', 'um why did you stop', 'why didn\'t you do it', 'why did it fail',
  ],
  around: [
    '[busy] why are you so slow', 'what can you do', '[busy] whats taking so long',
  ],
  text: [
    '[selected] make this friendlier', '[selected] shorten it', '[selected] fix the grammar', '[selected] turn this into bullet points', '[selected] translate this to Spanish',
    '[selected] what does this mean?', '[selected] explain this', '[selected] is this true?', '[selected] read this to me', '[selected] um can you make this sound more professional',
    '[selected] summarise this', '[selected] make it longer', '[selected] how do you say this in French', '[selected] who said this', '[selected] make this all caps',
    '[selected] how many words is this', '[selected] fix the spelling', '[selected] rewrite this', '[selected] make this simpler',
    '[selected] what\'s this word mean', '[selected] is this right', '[selected] read this out',
  ],
  'text|agent': [
    '[selected] explain it like I\'m five', 'make this friendlier', 'fix the grammar', 'translate this to Spanish', 'what does this mean?',
  ],
  paperwork: ['fill in this form', 'fill in a form', 'use my details to fill out this form'],
  ocr: [
    'Copy the text from this window', 'what does this letter say?', 'summarise this scan', 'Copy the table from this picture', 'what\'s the total on this receipt',
    'copy the text in this picture', 'um read me what this letter says', 'grab the text from this screenshot',
  ],
  'ocr|agent': [
    'scan this page',
  ],
  craft: [
    'design a logo for my bakery', 'make a poster for our jazz night on friday', 'design a youtube thumbnail for my cooking video', 'make me a lo-fi beat', 'make me a presentation about volcanoes for school', 'programme a timer', 'make a poster for my garage sale',
  ],
  art: [
    'draw a fox in the snow at sunset', 'paint my garden as an oil painting', 'draw a cat for free', 'draw a cat yourself', 'um can you draw me a dragon',
    'sketch a house by the sea', 'make a picture of a sunset over the sea', 'draw beach.jpg from my downloads', 'draw a horse, no, a donkey', 'paint a portrait of a fox in a suit',
    'make me a wallpaper with mountains',
  ],
  shelf: [
    'show me my boards', 'open my last board',
  ],
  'shelf|agent': [
    'show my drawings',
  ],
  web: [
    'in the background, find me a quiet dishwasher under 600 dollars', 'while I work find a cheap flight to Rome in May', 'compare prices for the Sony headphones in the background',
    'um while I work find me a hotel in Vienna',
  ],
  'crew|alongside': ['look into electric cars and write me a report'], // two jobs by its words: the crew takes it, and the first begins alongside
  'crew|agent': [
    'write a report on whales',
    'show me what you\'re doing',
  ],
  // Taken apart on this PC, so that the search begins at once and not after a request for the plan.
  'crew|web': [
    'while I work, find three hotels in Rome, put them in a sheet and tidy my downloads',
  ],
  'alongside|crew': [
    'research heat pumps against gas and write a report',
  ],
  live: [
    'What\'s the score?', 'what was the score of the Lakers game', 'who won the Suns game', 'NBA scores', 'um whats the score of the Suns game', 'did the Lakers win last night',
    'when do the Suns play next', '[quiz] what\'s the score of the Suns game', 'tell me when the Suns game ends', 'Keep the score of the Suns game on screen', 'what\'s the news',
    'when does the sun set today', 'how much is 50 euros in dollars', 'what is 100 pounds in euros',
    '[after: whats the score of the Suns game] when do they play next',
  ],
  'live|question': [
    'did we win?', 'when do they play next?', 'whats the Apple stock at', 'how is bitcoin doing',
  ],
  // Bob himself: how he is set, how he looks, and where in his window something is
  self: [
    'turn on the proofreader', 'switch on quicker ways', 'turn off the ring at my mouse',
    'what are your settings?', 'what\'s your voice speed?', 'are you set to ask before sending?', 'make yourself bigger', 'use a green colour', 'move your bar to the other monitor',
    'make your text larger', 'stop saying what you do', 'open your menu', 'which pages do you have?', 'can you be a bit bigger please', 'I want you in purple', 'are you always listening?', 'talk to me with the Windows voice', 'change your font', 'make yourself look calmer', 'reset your look', 'dark mode, bigger text and a slower voice',
    'I want you to look more playful', 'where do I change your voice?', 'change your voice', 'set your spending limit to 50 cents', 'raise your spending limit to 5 dollars', 'never ask me before sending',
    'turn off the ring at the mouse', 'show only signs in the ring', 'take yourself out of the right-click menu', 'start with Windows', 'turn on Rewind', '[after: turn on Rewind] [agreed] turn it off', 'turn off your sounds', 'what is your pace', 'work more thoroughly', 'use Firefox for links',
    // What goes on from a change is in self-does.test.js, where the settings really hold it.
    '[after: what\'s your voice speed?] a bit slower', '[after: make yourself look calmer] another one', '[after: make yourself look calmer] keep it', '[after: make yourself look calmer] back',
    'pin the calendar to your start page', 'open the voice settings', 'always open links in Edge', 'turn off rewind', 'turn off hey Bob', 'set a daily limit of 2 dollars',
  ],
  bar: [
    'move your bar to the left', 'put your bar back in the middle',
  ],
  'bar|agent': [
    'move your bar to the bottom', 'hide your bar',
  ],
  wake: [
    'Go to sleep', 'only listen when I say your name', 'stop listening', 'goodnight Bob',
  ],
  'wake|quick|talk': [
    'that\'s all, thanks',
  ],
  talk: [
    'switch to natural conversation', 'how many minutes of natural conversation do I have left',
  ],
  'talk|agent': [
    'let\'s just talk naturally',
  ],
  speech: [
    'speak more slowly', 'talk faster',
  ],
  easier: [
    'less motion',
    'talk a bit louder', 'speak up',
  ],
  books: [
    'how much have I spent?', 'how much are you costing me', 'um how much have I spent on you today', '[busy] how much have I spent today', '[after: open Chrome] how much did that cost?',
  ],
  'books|agent': [
    'Where does my money go?', 'how much did you cost me this month',
  ],
  updates: [
    'whats new in this version', 'which version are you', 'are there any updates for you', 'is there a new version of Bob', 'what do you send out',
  ],
  terms: [
    'what words have I taught you', 'which terms have I taught you', 'by the pack I mean the folder with the contracts', 'at work the numbers page means Excel', 'around here EBD stands for end of business day', 'the board pack is what we call the slides for the board',
  ],
  quicker: [
    'is there a faster way to do this?', 'is there a quicker way', 'is there a shortcut for this', 'what’s the shortcut for bold in Word?', 'what is the keyboard shortcut for a new tab in Chrome', 'is there a faster way to add a row in Excel',
    'how much time have shortcuts saved me', 'which shortcuts have I learned', 'forget which buttons I press',
  ],
  names: [
    'my name is spelled K A T H', 'when I say G doc I mean Google Docs',
  ],
  question: [
    'what is the quickest way to the airport', 'is there a faster way to get to the airport',
    'tell me a joke', 'why is the sky blue?', 'who wrote Hamlet', 'what is the capital of Portugal', 'um how tall is the Eiffel tower', 'how far is the moon',
    'who was the first man on the moon', 'what does ubiquitous mean', 'how many calories are in an egg', 'why is the sea salty', 'why do we have rules', 'who invented Bluetooth',
    'what is a rewind', 'how much sleep do I need', 'how long do eggs take to boil', 'whats the tallest building in the world', 'what is a widget', 'what is a PDF',
    'why do computers get slow', 'why do people forget things',
    'what countries are in G7', 'how do you row a boat', 'what is the total population of France',
  ],
  times: [
    '[busy] how far are you?', '[busy] how much longer', '[busy] how long will that take?', '[busy] how long\'s that gonna take', '[busy] are we nearly there', '[busy] when\'s it gonna be ready', '[busy] is this gonna take long', '[busy] what percent are you at', '[busy] you done yet', '[busy] how long is left', '[busy] tell me when it takes longer', 'how long would it take you to compare five laptops', 'which jobs are slow',
    'call me with a sound when you are done', 'ask me before anything over five minutes', 'always tell me how long it will take', 'don’t ask me about long jobs any more',
  ],
  jobs: [
    '[busy] what are you doing', '[busy] what\'s next', '[busy] are you done yet', '[busy] are you still there',
  ],
  stop: [
    'stop', 'never mind', '[busy] stop', '[busy] cancel that', '[busy] never mind, stop', '[quiz] never mind', 'forget it',
  ],
  'in line': [
    '[busy] and when you\'re done, write to Ana', '[busy] after that, open Spotify', '[busy] also open Chrome', '[busy] when you\'re done tidy my downloads',
    '[busy] once you\'re done, shut down the PC',
    '[busy] then compress the PDF', '[busy] after that quiz me on my notes', '[busy] when you\'re done zip the folder',
    '[busy] and then zip the folder',
  ],
  approval: [
    '[approval] yes', '[approval] no', '[approval] yeah go ahead', '[approval] nope', '[approval] stop', '[approval] do it', '[approval] sure', '[approval] no wait',
  ],
  'widgets|sense|tasks': [
    '[after: set a timer for ten minutes] rename the timer to pasta', '[busy] put a clock on my screen',
    '[after: put a clock on my screen] remove it',
  ],
  templates: [
    'make this a template', 'turn this mail into a template called Offer', 'save the selected text as a template', '[selected] make this a template', '[selected] can you make this text a template please',
    'make a template out of this document', 'what templates do I have', 'create a new template',
  ],
  proof: [
    'check my spelling while I type', 'stop checking my spelling', 'add Zorbix to the dictionary', 'add Zorbix to my dictionary', 'never mark the word Zorbix again',
  ],
  'templates|desktop tools': ['show my templates', 'open my templates'],
  'proof|desktop tools': ['open the proofreader', 'show me the proofreader'],
  critic: [
    'be a strict critic of this essay', 'what would you improve about these slides', 'rate my beat', 'rate my model', 'tear it apart, be honest', 'is this good enough for a client', 'roast my website',
    'give me honest feedback on my cover letter', 'what grade would my essay get', 'what\'s wrong with my presentation', 'grade essay.docx', 'what do you know about my taste',
  ],
  'critic|web': ['[selected] be a strict critic of this', '[selected] what is the weakest part of this', '[selected] what would you improve here', '[selected] rate this from 1 to 10'],
  'self|critic': ['be stricter with your work', 'turn off critic mode'],
  'question|agent': ['rate this movie', 'fix the first two', 'how good is this deal', 'is this sentence correct'],
};
