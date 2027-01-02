// What is new in this version, for the page "What's new". The big ones first, with a picture and something to try:
//   { icon: from icons.js, title, text: a sentence or two, page: the page it lives on | say: what he does when it is tried, does: the word on the button }
// `small` ones stand below them, to be read only. What needs a page that is not there is left out.
export const NEWS = [
  { icon: 'goals', page: 'goals', title: 'Tell me something big', text: '“Get me ready for my trip in March.” I make a plan with days, a price and a limit, do my part of it, and keep it up to date when something changes.', does: 'Open Goals' },
  { icon: 'carry', page: 'carry-over', title: 'No more copying by hand', text: '“Put this invoice into my expenses sheet.” One card shows what goes where. After one yes I write it, read it back, and can take it out again.', does: 'Open Carry over' },
  { icon: 'flow', page: 'crew', title: 'More at once, and you can change your mind', text: 'Each part of a wish gets its own job. “Actually, drop the poem” or “Do the slides first” reaches the right one while the others go on.', does: 'Open Workshop' },
  { icon: 'writing', page: 'writing', title: 'Your text, at the level you want', text: '“Rewrite this for grade 6, in British English.” Facts stay, sentences get better, and you compare old and new. Live typing takes the same choices.', does: 'Open Writing' },
  { icon: 'studio', page: 'studio', title: 'Documents and moving pictures', text: 'CVs, invoices, reports and letters as Word and PDF. Short explainers, intros and GIFs. Slides use the whole page and your own photos.', does: 'Open Studio' },
  { icon: 'check', small: true, title: 'I look again before I say done', text: 'A form that was filled in but never saved, a box that went back to its old value, an attachment that is missing: I notice and mend it, or tell you.' },
  { icon: 'ear', small: true, title: '“And one for the soup”', text: 'I know what we just talked about: timers, lists, events, files. “Undo that” says what it takes back.' },
  { icon: 'spark', small: true, title: 'Better advice', text: 'What I would do comes first, then why. I mention when two things in your day clash, once.' },
  { icon: 'hand', small: true, title: 'A surer hand', text: 'I drag, mark several things, set sliders and dates, and change one word in a long text.' },
  { icon: 'eye', small: true, title: 'Everything moves as one', text: 'The bar, my window, tasks and cards glide from one state to the next. “Less motion” in Windows still keeps them still.' },
];

export const NINE_TWO = [
  { icon: 'spark', page: 'studio', title: 'I go a step beyond what you ask', text: '“Make an apple in Blender” gets its colors, stalk, leaf and light. A bare gray shape no longer counts as done. Music, slides and films get their finish too.', does: 'Open Studio' },
  { icon: 'flow', page: 'crew', title: 'A tidy small window', text: 'Under my bar you only see what is going on or needs you. Finished jobs are folded away in the Workshop. Say “Clear the finished jobs” to empty that list.', does: 'Open Workshop' },
  { icon: 'bell', page: 'settings', title: 'No more alerts when a job ends', text: 'Background jobs end quietly. I still give you answers and speak up when I need you. Say “Tell me when it’s done” for one job, or change it in Settings.', does: 'Open Settings' },
  { icon: 'eye', small: true, title: 'Blender, before your eyes', text: 'With Blender in front, or when you say “on screen”, you watch the thing grow in a Blender window.' },
  { icon: 'gift', small: true, title: 'Seven kinds of fruit, ready at once', text: 'Apple, pear, orange, lemon, cherries, strawberry and bananas start on this PC, without asking the model.' },
];

export const NINE_ONE = [
  { icon: 'teach', page: 'skills', title: 'I check how a job ended', text: 'I look for the result you showed me, like the value in a cell or a confirmation after sending. If I can’t verify it, I tell you.', does: 'See taught jobs' },
  { icon: 'spark', page: 'studio', title: 'Eight new Blender models', text: 'Try “Make a teal film camera in Blender”. I can start with editable parts on this PC and check the geometry before showing you the result.', does: 'Open Studio' },
  { icon: 'sound', say: 'Where is the mixer in FL Studio?', title: 'Find your way around an editor', text: 'Ask where to find the mixer in FL Studio, export in Ableton Live or modifiers in Blender. I can give directions right away.', does: 'Find the mixer' },
  { icon: 'flow', small: true, title: 'Back on track after a notice', text: 'If a notice gets in the way, I can find the document again or repeat the search you taught me.' },
  { icon: 'check', small: true, title: 'Music project checks', text: 'I check exported projects for missing or broken parts and give priority to the editor in front when you ask for a change.' },
];

export const NINE = [
  { icon: 'studio', page: 'studio', title: 'I make whole things for you', text: 'Say “Make a 3D fox with a red scarf” or “Make a trap beat”. I make it out of sight, look at it, improve it and show you each version.', does: 'Open Studio' },
  { icon: 'spark', page: 'studio', title: 'Blender, from one sentence', text: 'Models, scenes, animations, and parts to print or for a game. Then say “Make the tail longer” or “Export it for Unity”. Blender has to be on your PC.', does: 'Make something' },
  { icon: 'sound', page: 'studio', title: 'Beats and songs', text: 'A finished mix, every track on its own and MIDI, ready for FL Studio, Ableton Live or BandLab. Then try “Make the drums harder”.', does: 'Make a beat' },
  { icon: 'panelRight', page: 'studio', title: 'Slides you want to show', text: 'Decks with real charts and speaker notes for PowerPoint, Google Slides and Canva. Try “Make slide 4 simpler”.', does: 'Make slides' },
  { icon: 'flow', page: 'crew', title: 'An essay, a model and a beat at once', text: 'Ask for all of it in one go. I work side by side, hand one result to the next and tell you once when everything is done.', does: 'See my jobs' },
  { icon: 'teach', page: 'skills', title: 'Watch and master', text: 'Show me a job once. I find out what changes in it and do it again with other files or names. If something has no place, I ask first.', does: 'Show me a job' },
  { icon: 'review', page: 'studio', title: 'My own strict critic', text: 'Before I say done, I judge what I made and mend the weakest point. Ask “Be a strict critic of this essay” for your own work.', does: 'See the scores' },
  { icon: 'aides', page: 'aides', title: 'Projects with other AIs', text: 'I pick the right AI, write the prompt, and you press send. Mark its answer and say “Take that answer” to bring it back.', does: 'Start a project' },
  { icon: 'plug', small: true, title: 'Circuits and parts for Tinkercad', text: 'I check the circuit, draw the wiring and write the sketch, or make a part to print with its sizes.' },
  { icon: 'clapper', small: true, title: 'Films, podcasts and Audacity', text: 'I cut your clips, clean up recordings and leave a timeline for DaVinci Resolve or Premiere.' },
  { icon: 'photos', small: true, title: 'Posters, logos and photo edits', text: 'Designs with real layers, and photo work in Photoshop or GIMP on a copy.' },
  { icon: 'learn', small: true, title: 'For studies and research', text: 'Notebooks with the right test, LaTeX papers, flash cards and sources that really exist.' },
  { icon: 'ear', small: true, title: 'I know better when you mean me', text: 'I weigh what you say, what is going on and who else might be meant. When I am not sure, I ask quietly on my bar.' },
  { icon: 'check', small: true, title: 'Fewer things forgotten', text: 'When you ask for several things in one go, I look through the list before I say done.' },
  { icon: 'browserlink', small: true, title: 'Much surer in web pages', text: 'Forms, lists and editors take far fewer steps. The extension is new as well, so reload it once.' },
];

export const EIGHT_THREE = [
  { icon: 'guard', page: 'guard', title: 'Fewer fake pages get past me', text: 'I now know look-alike letters, made-up forms and brand names in the wrong country, and I leave real addresses alone more often.', does: 'Check a link' },
  { icon: 'keys', title: 'Your letters stay where you typed them', text: 'When you click elsewhere while I type live, I find my way back. Nothing stands there twice, and a letter that I hit by mistake comes back.' },
  { icon: 'trips', page: 'trips', title: 'Trips from more kinds of bookings', text: 'I read European dates, night flights and several legs, and ask when a date is unclear. If you like, I follow a flight until it lands.', does: 'Open Trip Keeper' },
  { icon: 'pdf', page: 'pdf', title: 'What is blacked out is really gone', text: 'I also remove it from the hidden parts of a PDF, and tell you first when I cannot read what is under a box.', does: 'Open a PDF' },
  { icon: 'compare-tabs', page: 'compare-tabs', title: 'Prices compared more honestly', text: 'I read more currencies. When tax, shipping or the billing is unclear, the total stays blank instead of wrong.', does: 'Compare' },
  { icon: 'settings', small: true, title: 'More of it is asked first', text: 'A word alone no longer switches on what sends, keeps or hears more. I say what it does and wait for your yes.' },
  { icon: 'mic', small: true, title: 'No more standing still', text: 'A long “hmmm”, a laugh or an endless word can no longer keep me busy, and I listen again right after “stop”.' },
  { icon: 'lock', small: true, title: 'Private windows stay private', text: 'I recognise them in more browsers and languages, and keep nothing of what is in them.' },
  { icon: 'detective', small: true, title: 'Steadier with numbers and files', text: 'Currencies are never added together, workbooks from older Macs show the right dates, and the files of a code project stay where they are.' },
];

export const EIGHT_TWO = [
  { icon: 'pc-doctor', title: 'Find out why a program stopped', text: 'Say “why did it crash?” to check what Windows recorded. I show a timeline, how sure I am and one small step to try. Dump files stay closed.', does: 'Open PC Doctor', page: 'pc-doctor' },
  { icon: 'trips', title: 'See your trip in local time', text: 'Add booking messages to a timeline. I look for connections that no longer fit. Checking your mail is optional.', page: 'trips', does: 'Open Trip Keeper' },
  { icon: 'detective', title: 'Ask a spreadsheet a question', text: 'Drop CSV or Excel files into Number Detective. Check the chart, the rows I left out and the totals behind the answer.', page: 'detective', does: 'Ask about numbers' },
  { icon: 'settings', title: 'Find a tool faster', text: 'Filter the tools in Everyday, Learn or Automate. Switch between cards and a list without losing your place.', page: 'settings', does: 'See Settings' },
  { icon: 'marks', small: true, title: 'More room for each step', text: 'See where you are in an explanation and use the keyboard hints to go back or move on.' },
  { icon: 'clock', small: true, title: 'Less memory at rest', text: 'Ask “how much memory are you using?” for a live reading and the three biggest parts.' },
];

export const EIGHT_ONE = [
  { icon: 'marks', title: 'Explain this right here', text: 'Ask about the window in front of you. I point to what I can find, one step at a time. Say “why?”, “simpler” or “save this”.' },
  { icon: 'map', page: 'map', title: 'See how your files fit together', text: 'Explore a folder, your notes or a project. Drag to try a new arrangement. I only move files after you ask and approve the plan.', does: 'Open Maps' },
  { icon: 'compare-tabs', page: 'compare-tabs', title: 'Compare up to eight options', text: 'Choose tabs, links or files. Check each quote and change what matters most without paying for another answer. Reload the browser extension first.', does: 'Compare' },
  { icon: 'calendar', page: 'connections', title: 'Google and Microsoft accounts', text: 'Register these services first. Sign in through your browser, check permissions and approve each calendar change. Undo is in History.', does: 'Connections' },
  { icon: 'drive', page: 'drive', title: 'Google Drive', text: 'Choose a file, get writing help and review a paragraph or cell. I suggest edits on shared Docs and leave a comment on shared Sheets.', does: 'Choose a file' },
  { icon: 'proof', small: true, title: 'A closer read', text: 'I check more easily confused words and look for conclusions and commitments when marking a text.' },
  { icon: 'clock', small: true, title: 'Finding the right moment', text: 'I follow phrases across captions, look for both subjects in a photo and use recent jobs to narrow my time estimates.' },
];

export const EIGHT = [
  { icon: 'photos', page: 'photos', title: 'Find a photo by what is on it', text: 'Try “My photos of the dog on the beach last summer”. I look at them on your PC and send none anywhere. It is off until you set it up, with one download of 179 MB.', does: 'Set it up' },
  { icon: 'ring', page: 'settings', title: 'A ring at your mouse', text: 'Hold Win+Shift+X, move towards one of six places and let go. They fit what is under the pointer, and you can arrange them.', say: 'open the settings of the ring', does: 'Arrange it' },
  { icon: 'pdf', page: 'pdf', title: 'Sign, black out and change PDFs', text: 'Say “Take out my address”. I show every place first, remove it and check that it is gone. Your signature is kept encrypted, and I ask each time.', does: 'Open a PDF' },
  { icon: 'doctor', page: 'doctor', title: 'Check a spreadsheet', text: 'I look for sums that stop too early, numbers typed over formulas and nine other slips, and repair a copy with you. Ask “Why is this number so high?”.', does: 'Check one' },
  { icon: 'comments', page: 'comments', title: 'Work through comments', text: 'One decision at a time in a Word document, a Google Doc or a PDF. For Word and Google Docs you get a copy with tracked changes and answers.', does: 'Open a document' },
  { icon: 'video', page: 'video', title: 'Ask about a video, or have it done', text: 'Ask, and I play the answer from its place. Say “Do what this video does”, and I follow the steps in a copy of your file.', does: 'Open Videos' },
  { icon: 'templates', page: 'templates', title: 'Templates that fill themselves in', text: 'Say “Make this a template”, and I find what changes in it. Then type its mark, such as ;offer, in any program.', does: 'Open Templates' },
  { icon: 'webtable', page: 'webtable', title: 'Turn a website into a table', text: 'You choose the columns, and it goes to Excel, CSV or Google Sheets. Ask for the same again, and I show what is new, changed or gone.', does: 'Make a table' },
  { icon: 'marks', page: 'marks', title: 'Mark the sentences that matter', text: 'A few calm marks on the words that count, in web pages, other windows, PDF and Word files. Down and Up go from one to the next.', does: 'See how' },
  { icon: 'proof', page: 'proof', title: 'A quiet proofreader', text: 'Switch it on, and I underline slips when you pause. It happens on this PC. Ctrl+. takes the correction.', does: 'Open Proofreader' },
  { icon: 'mic', small: true, title: 'Talk the way you talk', text: 'I understand more everyday English from many places. Teach me your own words: “When I say the board deck, I mean the slides for the board”.' },
  { icon: 'clock', small: true, title: 'How long will that take?', text: 'Ask, and a ring on my bar shows the minutes until that job is done. I only say it when you ask.' },
  { icon: 'folder', small: true, title: 'Ask Bob in the right-click menu', text: 'For one file or hundreds, and for folders. On Windows 11 it is under “Show more options”.' },
  { icon: 'browserlink', small: true, title: 'Send to Bob from your browser', text: 'Right-click words or a link. The extension is new as well, so reload it once.' },
  { icon: 'keys', small: true, title: 'Quicker ways', text: 'Off until you turn it on. When you press the same button again and again, I show you its keys once.' },
];

export const SEVEN = [
  { icon: 'flow', page: 'crew', title: 'Ask me things while I work', text: 'Ask three questions in the middle of a job. Each gets a card of its own, and the job goes on. Say “show me everything you’re doing” to see it all.', say: 'show me everything you’re doing', does: 'See it all' },
  { icon: 'browserlink', page: 'browserlink', title: 'A browser link that sets itself up', text: 'Say “Connect to Chrome”. Then switch on All sites, or press Add and type an address. I still ask before I send, buy, delete or sign in.', does: 'Connect a browser' },
  { icon: 'search', title: 'The right box, the right tab', text: 'I look where the cursor is before I type, and stop when it moves. “Close the tab with the invoice” closes that one, and “undo that” brings it back.' },
  { icon: 'eye', title: 'I notice when you’ve done it', text: 'Press Send or sign in yourself, and I go on without being told. Try “Tell me when this page changes” or “when the download is done”.' },
  { icon: 'bulb', page: 'lab', title: 'Say “show me”', text: 'I pick a picture, a hologram, real photos or a building plan. Try “Help me build a bookshelf”, “Zoom into that” or “Teach me fractions”.', does: 'Open Discover' },
  { icon: 'settings', page: 'settings', title: 'Tell me how you want me', text: 'Say “Be bigger, darker and slower”, or “What are your settings?”. I show what changed, and “undo that” takes it back.', does: 'Open Settings' },
  { icon: 'desktopPlay', page: 'play', title: 'Out of the taskbar', text: 'Say “Come out of the taskbar” and I jump onto your screen. Then try “Do a backflip”, “Sit on this window” or “Go home”.', does: 'See the moves' },
  { icon: 'keyboard', title: 'Typing you can steer', text: 'Say “Open the typing controls” for a small panel with speed, slips, pauses and the text still to come. Click elsewhere, and I stop at once.' },
  { icon: 'folder', page: 'documents', title: 'One door for documents', text: 'Drop a contract, invoices, a long text or a form. I say what it is and open the tool that fits.', does: 'Open Documents' },
  { icon: 'layout', small: true, title: 'A calmer window', text: 'Seven places on the left, and below them what you pin or used last. Say “Show me around” on any of them.' },
  { icon: 'quick', small: true, title: 'Everyday things at once', text: 'Files, Windows settings, the clipboard, Excel columns: many small wishes, even several in one sentence, now cost nothing.' },
  { icon: 'check', small: true, title: 'Steadier in long jobs', text: 'I wait for slow pages, put away boxes that don’t matter, and tell you honestly what I had to leave out.' },
  { icon: 'movies', small: true, title: 'Better evenings', text: 'Movie night asks everybody on one screen. The dinner planner knows 104 recipes and keeps your own.' },
  { icon: 'calendar', small: true, title: 'A calendar with hours', text: 'Drag an event to move it, pull its edge to make it longer, and Undo takes it back.' },
  { icon: 'paper', small: true, title: 'A paper without addresses', text: 'Press what interests you, choose 3, 5 or 10 minutes, and see the price before it is written.' },
  { icon: 'finish', small: true, title: 'Fill in the rest', text: 'Open an Excel list and write two rows. I do the others, and you look it over before anything goes into your file.' },
  { icon: 'money', small: true, title: 'What I cost, in one line', text: 'See today, this month and the dearest three things, then pick Best, Balanced or Cheapest.' },
];

export const SIX_FOUR = [
  { icon: 'brush', title: 'Keep the drawing', text: 'Try “Draw an apple in Paint”. Bob saves a new PNG in Pictures › Bob and checks that Paint can open it. If Paint stalls, you still have the picture.' },
  { icon: 'flow', title: 'Say the menu path', text: 'Try “Choose Save As from the File menu” in the window you’re using. Bob checks the menu at each step and stops if the choice is unclear.' },
  { icon: 'mic', title: 'Give instructions in order', text: 'Use “then” for steps that belong together. Bob keeps quoted text together, even when what you’re writing contains another command.' },
  { icon: 'lock', small: true, title: 'Keep control', text: 'If you change windows during a direct menu request, Bob stops before another click. He checks the action even when the menu shows a keyboard shortcut.' },
  { icon: 'check', small: true, title: 'Less waiting', text: 'Bob checks fewer possible command combinations when you ask for one thing. Recognized menu paths run on this PC.' },
];

export const SIX_THREE = [
  { icon: 'changes', page: 'changes', title: 'What did they change?', text: 'Compare two files, review key changes side by side and save a marked copy. Try “Accept all but the third” or “Write to them about it”.', does: 'Compare files' },
  { icon: 'manuscript', page: 'manuscript', title: 'Work across chapters', text: 'Map a Word document or text file on this PC. Check contradictions, review the estimate and choose which edits go into a new Word copy.', does: 'Open a manuscript' },
  { icon: 'programs', page: 'programs', title: 'Teach Bob a program', text: 'Say “Learn this program” with the window in front. Review its controls, record three jobs and export a guide without your personal notes.', does: 'See program guides' },
  { icon: 'browserlink', page: 'browserlink', title: 'Use your own tabs', text: 'Link Chrome, Edge or Firefox and choose sites. Try “Find the tab with the invoice” or collect a table in a new Excel workbook.', does: 'Connect a browser' },
  { icon: 'calendar', page: 'calendar', title: 'Find time in your day', text: 'Use Day view to see gaps and overlapping events. Set work hours and ask “Am I free tomorrow at 10:15 AM?”.', does: 'View calendar' },
  { icon: 'lock', small: true, title: 'Check site activity', text: 'Open Settings and choose View activity to see which sites Bob read today and how much text, how many controls and how many tables he saw.' },
];

export const SIX_TWO = [
  { icon: 'calendar', page: 'calendar', title: 'A calendar you can talk to', text: 'Say “Bring up the calendar” or “Add my doctor’s appointment for Tuesday at 3 p.m.”. Drag events to move them and color your week.', does: 'See calendar' },
  { icon: 'writing', page: 'writing', title: 'Write it once', text: 'Hold Ctrl + Shift + F8 or say “Write this”. Follow with “Make that a list”, “More friendly” or “No, word for word”.', does: 'Set your style' },
  { icon: 'movies', page: 'movies', title: 'Make it a movie night', text: 'Say “Bob, pick a movie” to open Movie Night on your desktop. Flip three cards, see who each one suits and open a confirmed match on your service.', does: 'Meet the group' },
  { icon: 'text', page: 'writing', title: 'A few words ahead', text: 'Allow Word, Gmail or Notepad, then say “Help me while I write”. Local phrases come first. OpenAI suggestions are optional.', does: 'Choose apps' },
  { icon: 'flow', small: true, title: 'Follow the work', text: 'Watch completed steps settle along the edge of your screen. Try Progress or Aurora in Personalize.' },
  { icon: 'brush', small: true, title: 'Try a different look', text: 'Preview the Split window, independent window colors, a Pen pointer and a highlighted word before choosing.' },
];

export const SIX_ONE = [
  { icon: 'eye', title: 'Find words on the screen', text: 'On a Windows page, say “Highlight the word orbit”. Follow with “Help more”, “Next match” or “Highlight the whole line”. Say “Clear spotlight” to finish.' },
  { icon: 'bulb', page: 'lab', title: 'Learn with a picture', text: 'Try “Teach me photosynthesis visually”. Follow the diagram one step at a time, ask for an example, then say “Quiz me”. You can also practice your own study cards.', does: 'Choose a lesson' },
  { icon: 'desktopPlay', page: 'play', title: 'Bring Bob onto your desktop', text: 'Say “Jump out of your bar”, “Do a backflip” or “Sit on the taskbar”. Say “Go home” to finish the visit.', does: 'See the moves' },
  { icon: 'compass', page: 'start', title: 'Get your bearings', text: 'Press F1 or ask “What can I say here?” in my window. Try “Where is Discover?” and say “Help more” to bring the control into focus.', does: 'Go to Start' },
  { icon: 'brush', small: true, title: 'Choose a window style', text: 'Open Personalize to preview a new look. Under Working you can choose the monitor edge, step label and highlight color.' },
  { icon: 'flow', small: true, title: 'See what I’m doing', text: 'The light along your monitor changes as I read, write and wait for you. A small label follows progress through a plan.' },
];

export const SIX = [
  { icon: 'search', page: 'start', title: 'Find a tool or get an answer', text: 'Press Ctrl+K. Choose Files to look for a document or Calculate to try “= 15% of 80”. Open Tools to prepare a command you can edit.', does: 'Go to Start' },
  { icon: 'eye', title: 'Pick the right row', text: 'If several rows have an Edit button, ask “Show buttons in the row for Invoice 104”. Check the numbers, then say “Press 1”.' },
  { icon: 'money', page: 'coach', title: 'Session Saver', text: 'Try lower-cost settings until Bob rests. Ask “What’s my session budget?” to see the estimate on this PC. API charges can still apply.', does: 'Review Session Saver' },
  { icon: 'text', title: 'Clean up a list', text: 'Highlight text and ask “Remove duplicate lines from the selection”. Check the preview before copying. You can also ask for a word count.' },
  { icon: 'dinner', page: 'dinner', title: 'Swap one dinner', text: 'Choose Faster or Swap on a planned dinner. Compare ingredients, time and shopping changes before replacing that meal.', does: 'Open Dinner planner' },
  { icon: 'flow', page: 'crew', title: 'Follow the work', text: 'See what is running, waiting or needs your answer. If a step may already have changed something, Bob stops to avoid repeating it.', does: 'Open Workshop' },
  { icon: 'check', small: true, title: 'Keep Search and Run open', text: 'Bob checks where the keyboard is before using an open launcher. If the target is unclear, he stops before typing.' },
  { icon: 'folder', small: true, title: 'Find the right copy', text: 'File results include the folder alongside a matching sheet or slide, so you can tell copies apart.' },
  { icon: 'brush', small: true, title: 'Draw in Paint', text: 'Try “Draw an apple in Paint”. The usual path opens a new PNG. Stop also cancels a drawing while Bob is preparing it.' },
  { icon: 'clock', small: true, title: 'Adjust a reminder', text: 'Try “Remind me to water the plants at 9 tonight”. Open Tasks to check the time, change the schedule or turn the reminder off.' },
  { icon: 'keyboard', small: true, title: 'Keep your place', text: 'Resume a draft from the bar and use the keyboard to move through your tools. Press F11 in Bob’s window for full screen.' },
];

export const FIVE = [
  { icon: 'eye', title: 'Pointer lens', text: 'Ask “What’s under my cursor?” or “Show nearby controls”. Say “describe 2” or “press 2” while the numbers are visible.' },
  { icon: 'clock', title: 'Button alerts', text: 'Try “Tell me when the Export button is ready”. Bob checks for up to five minutes while you keep that window in front. You decide when to press it.' },
  { icon: 'chart', page: 'coach', title: 'Cost coach', text: 'See what used your API credit. Review lower-cost settings for speech, listening and simple tasks. Undo your last change if you prefer.', does: 'Review costs' },
  { icon: 'dinner', page: 'dinner', title: 'Pantry match', text: 'Ask “What can I cook with what I have?” to compare planned dinners, see what’s missing and find a meal in 15 minutes or less.', does: 'Open Dinner planner' },
  { icon: 'brush', title: 'A new way to draw in Paint', text: 'Try “Draw an apple in Paint”. Bob saves a new PNG under Pictures › Bob and opens that file. Ask to draw “with my mouse” for a live drawing instead.' },
  { icon: 'layout', page: 'quick', title: 'Room to work', text: 'Press F11 in Bob’s window, or say “Open my dinner plan full screen”. Press Escape to return to your previous layout.', does: 'Open Desktop tools' },
  { icon: 'check', small: true, title: 'Already in the right box', text: 'Bob checks which field has the keyboard before reopening Search or Run, and checks the command in Run before submitting it.' },
  { icon: 'spark', small: true, title: 'Fewer interruptions', text: 'Ask to switch to the tab on the left, zoom in on this page or lower your laptop volume. Bob understands more of these requests on this PC.' },
];

export const FOUR_EIGHT = [
  { icon: 'quick', page: 'quick', title: 'Your tools on the desktop', text: 'Choose a few shortcuts and pin them as a desktop widget. Try “Pull up the newspaper” or ask Bob to guide you through a recipe.', does: 'Choose shortcuts' },
  { icon: 'finish', page: 'finish', title: 'You start, Bob finishes', text: 'Show two edits in a table, a list or a folder. Check the next five results before Bob finishes the batch.', does: 'Try Finish it' },
  { icon: 'dinner', page: 'dinner', title: 'Dinner for the week', text: 'Choose your evenings and what’s in the fridge. Swap a plate, tick off groceries and start cooking.', does: 'Plan dinners' },
  { icon: 'paper', page: 'paper', title: 'A front page of your own', text: 'Choose feeds, interests and a reading time. Read your edition, listen or save a PDF.', does: 'Choose feeds' },
  { icon: 'brush', page: 'settings', title: 'Make Bob your own', text: 'Choose Personalize at the top of the window. Preview a look, arrange your favorite tools and pick how to follow the pointer and each step.', does: 'Open Settings' },
  { icon: 'paperwork', page: 'paperwork', title: 'Fill in a form', text: 'Keep your details in an encrypted card on this PC. Review each proposed entry beside the original before saving a copy or filling a web page.', does: 'Open Paperwork' },
  { icon: 'guard', page: 'guard', title: 'A second look at a request', text: 'Turn on Scam guard for local checks on sites and mail. See the address and the reason behind a warning.', does: 'See the checks' },
  { icon: 'translation', page: 'translation', title: 'Read a window in your language', text: 'Choose a language and say “translate this window”. Point at a translation for the original. Say “keep going” to follow changes.', does: 'Choose a language' },
  { icon: 'sidekick', page: 'sidekick', title: 'A nudge before a spoiler', text: 'Ask for help in a supported game. I start with a small clue and keep the next hint until you ask.', does: 'Set up Game sidekick' },
  { icon: 'desktopPlay', page: 'play', title: 'Invite Bob onto your desktop', text: 'Say “come out and play” when you want company. Say “go home” to put me back in the bar.', does: 'How it works' },
  { icon: 'key', title: 'I say what is wrong with OpenAI', text: 'When OpenAI refuses something, I tell you the reason and what helps. If only one way of listening is refused, I use the other one and go on.', page: 'settings', does: 'Check my key' },
  { icon: 'flow', small: true, title: 'Carry a search forward', text: 'Try “open YouTube”, then “search for NFL highlights”. I can use the site you just opened.' },
  { icon: 'tasks', small: true, title: 'See when a task finishes', text: 'Follow completed steps on the toolbar, with a quieter finish when you prefer reduced motion.' },
];

export const LAST = [
  { icon: 'evidence', page: 'evidence', title: 'Compare documents', text: 'Choose columns such as due date and total. I’ll find matches on this PC. Select a value to see the words I used.', does: 'Open Evidence tables' },
  { icon: 'skill', page: 'skills', title: 'Rehearse a skill', text: 'Build steps by hand or show me once. Add a checkpoint for a label that must be visible, then walk through every step before I act.' },
  { icon: 'flow', page: 'crew', title: 'Keep work in view', text: 'Pin the bar to follow my current step and see which other jobs are working, waiting or need a decision.' },
  { icon: 'shield', title: 'Safer restarts', text: 'If a job stops during a change, I can flag the uncertainty and guard against repeating an action I already took.' },
  { icon: 'eye', small: true, title: 'Which button?', text: 'Try “click the Save button next to Cancel”. I can use nearby controls, their positions and their state to tell similar buttons apart.' },
  { icon: 'spark', small: true, title: 'Quieter at rest', text: 'New expressions show when I’m listening or settling down. My animation can stop completely when I’m asleep.' },
];

export const PREVIOUS = [
  { icon: 'camera', page: 'camera', title: 'Ask about a photo', text: 'Take one still or import a photo from your phone. Check it before you send it. I can point out details right on the picture.' },
  { icon: 'review', page: 'review', title: 'Show me first', text: 'Choose the parts of a request to run. When a file job involves more than ten items, I’ll bring up the list myself.' },
  { icon: 'flow', page: 'crew', title: 'More work side by side', text: 'Independent jobs can move ahead while another waits for you. Open the Workshop from the bar to see what each one is doing.' },
  { icon: 'window', title: 'Clean up after yourself', text: 'Ask me to close the tabs and windows I opened. I leave things alone if I can’t verify them or they may have changed.' },
  { icon: 'folder', small: true, title: 'Fewer duplicate files', text: 'I check for matching copies before saving a download from my browser or making another export. Different versions keep their own names.' },
  { icon: 'brush', small: true, title: 'A steadier hand in Paint', text: 'I check that Paint is responding as I draw. If it stalls, I pause instead of replaying the layer.' },
  { icon: 'layout', small: true, title: 'A clearer workspace', text: 'Search my tools on Start, check your session spending there and follow your tasks in the bar. Try “make this window 20 percent smaller”.' },
];

export const EARLIER = [
  { icon: 'flow', title: 'I stay with the job', text: 'Ask me something in the middle of a task: I answer and carry on where I was. Add something, change something, or give me another job for later.' },
  { icon: 'clock', title: 'Leave long jobs to me', text: 'I count what is done, wait while the internet is gone or the PC sleeps, and offer to go on after a restart. At the end I say what I could not do.' },
  { icon: 'check', title: 'Fewer wrong clicks', text: 'I look at what is under the pointer before I click, leave out clicks that change nothing, and put it right when a button slips away.' },
  { icon: 'layout', title: 'Move and resize explanations', text: '“Put it on the left and make it bigger”, “it’s in my way”, “swap them”. For explanations, 3D models, pictures and widgets, by voice or by hand.', say: 'Explain how the heart works' },
  { icon: 'brush', title: 'Much better in Paint', text: 'I copy a picture with your mouse in its true colours, look at it as I go and mend what is off. It takes a few minutes: say “quickly” or “in detail”.' },
  { icon: 'compass', page: 'lab', title: 'Discover', text: 'Pictures you can go into: turn them, pull a slider, see what happens, and try a mission. 17 topics from the heart to compound interest, or one of your own.' },
  { icon: 'layout', title: 'Deeper explanations', text: 'Told inside a picture of the thing itself, in four levels. Press a part to see what it does, take it away, or guess before I show it.', small: true },
  { icon: 'undo', title: 'Pick up earlier tasks', text: '“Carry on with the budget from yesterday”, “how far did you get with the trip?”, “same as last time, but for March”.', small: true },
  { icon: 'tasks', title: 'Several wishes in one breath', text: 'I take them apart, do side by side what can be, try a failed one once more and tell you everything in one go.', small: true },
  { icon: 'flow', title: 'Whole ways through menus', text: 'File, Export, PDF in one step, right-click menus too, and I remember the way for next time.', small: true },
  { icon: 'spark', title: 'Think ahead', text: 'I mention a clash in your calendar or a missing attachment. How often is up to you, in Settings under How I work.', small: true },
];
