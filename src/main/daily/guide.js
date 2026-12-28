'use strict';
// What the one guide says, page by page. It can point and explain. A step only names a part of the page: the window looks for it
// (home/wayfinder.js) and leaves out what cannot be seen. Only sentences from here are ever read aloud.
// Reading a story or a dish uses that private page's own reviewed record.
const sections = {
  calendar:{ open:['Add an event','Choose New event or say “Add my dentist appointment for Tuesday at 3 pm”.'],review:['Plan your week','Switch to Week or Agenda, or drag a one-time event to a different day.'] },
  writing:{ open:['Allow an editor','Choose the apps you trust and save. Say “Help me while I write” to start.'],review:['Control a suggestion','Tab takes all the words. Ctrl and Right takes one. Escape hides the suggestion.'] },
  movies:{ open:['Meet the viewers','Choose who is watching, your country and your services. Set age limits for children.'],review:['Find a match','Answer the short questions, then turn a card to see why it fits. Say “Seen it” to replace it.'] },
  paper:{
    feeds:['Choose your sources','Paste one public RSS or Atom feed address per line. Leave out private links.'],
    topics:['Your interests','Enter topics and teams. Choose how long you want to read.'],
    timing:['Delivery','Choose on demand, first start, or a time. Each edition can make one paid writing request. Save your preferences when ready.'],
    build:['Your first edition','Choose Make paper to check your feeds and prepare the front page.'],
    front:['Front page','Select a headline to jump to it. Say “read the headlines” for a quick summary of the page.'],
    story:['Read a story','Say “next story” or “read this story”. Open a source to check the report.'],
    feedback:['Shape the next edition','Choose More like this or Less of that on a story. Your choice affects future editions.'],
    export:['Listen or save','Read the edition aloud or save a PDF. Your day appears in the PDF too.'],
  },
  dinner:{
    servings:['Who’s eating?','Enter the household and the number of servings.'],
    allergies:['Foods to avoid','List allergies separately from dislikes. Always read product labels and check for cross-contact.'],
    time:['Time and budget','Choose a weekday time limit and an estimated grocery budget for the selected days.'],
    gear:['Choose your equipment','Select the equipment you have. A bowl is included.'],
    days:['Pick your nights','Select each day you want to cook.'],
    fridge:['Use what you have','List stocked ingredients with commas. Choose Plan dinners when you’re ready.'],
    review:['Review replacements','Check every proposed plate and its ingredients before choosing Use these plates.'],
    plates:['Choose a plate','Pick a day or say “show Wednesday’s dinner”. You can swap just one plate.'],
    ingredients:['Check ingredients','Review quantities, wash produce and check every label for allergens and cross-contact.'],
    cooking:['Cook with Bob','Say “start cooking” to follow the recipe one step at a time. Start the timer when the step calls for it.'],
    shopping:['Shopping list','Tick items by aisle or say “check off” followed by an ingredient. You can copy the remaining list or review an email.'],
  },
  finish:{
    paste:['Show me the work','Paste rows without headers and choose Use these rows. Or choose Try an example to practice.'],
    file:['Work in another app','For a CSV, text list or folder, select it here before editing it in your app. Keep this page open.'],
    target:['Choose the result','Select the column to change, or keep the new column for a separate result.'],
    examples:['Give two examples','Fill in two results. In a linked file, save your edits. In a folder, move two files to existing subfolders.'],
    preview:['Check the rule','Say “preview the changes”. If two rules fit, choose the result you expect.'],
    compare:['Check the preview','Compare each original with its proposed result. A mismatch stops the batch before that row.'],
    choose:['Decide what fits','Choose the correct result, or edit the examples. Bob won’t run a batch without your review.'],
    apply:['Run when ready','Use the button to apply the reviewed changes. A file move also asks for confirmation.'],
    done:['Keep or undo','Review the results. Copy or save a table before leaving. Undo reverses Bob’s batch.'],
  },
  camera:{ open:['Choose one picture','Choose a camera and take one photo, or import a picture.'],review:['Review it first','Check the picture and your question before you press Send.'] },
  paperwork:{ open:['Start with your details','Use only details you want saved on this computer. Choose a form when ready.'],review:['Check the fields','Check marked guesses carefully. Sign, confirm declarations and submit the form yourself.'] },
  translation:{ open:['Choose a window','Pick a window and a target language. Leave out private windows.'],review:['Control translation','Start with one translation. Keep going updates changed text. Stop when you’re done.'] },
  guard:{ open:['Check an address','Paste an address for a local check or turn on Scam guard for supported pages.'],review:['Check what leaves your PC','Review the information before any closer look. No warning does not guarantee a site is genuine.'] },
  evidence:{ open:['Choose documents','Choose the documents and the columns you want to compare.'],review:['Verify the source','Review the source for each value before exporting the table.'] },
  review:{ open:['Describe the job','Enter what you want to change and ask for a preview.'],review:['Review every change','Uncheck anything you don’t want before allowing the job.'] },
  sidekick:{ open:['Choose solo play','Use a borderless single-player game. Bob stays quiet during competitive matches.'],review:['Ask for one hint','Say “I’m stuck” for a nudge. Ask for a stronger hint when you want one.'] },
  play:{ open:['Invite Bob out','Say “come out and play” when you want Bob on the desktop.'],review:['Send Bob home','Say “go home” to return Bob to the bar.'] },
};

/** The first sentence on a page: what it is for, and what one can say there. */
const tips = {
  start: 'Tell me here what you want done. Below stand today’s tasks and events, and the tools you use.',
  documents: 'Everything I can do with your files. Each opens with an example, so nothing of yours is needed to look.',
  learn: 'Everything for learning: pictures you can play with, cards, practice sheets and guides.',
  everyday: 'Small helpers for the day. Press the pin on one, and it stays in the list at the left.',
  automate: 'Work I do for you again and again. You always see what I may do.',
  study: 'Questions and answers on cards. I bring back the ones you find hard. Say “Quiz me”.',
  lab: 'Choose a picture and press “Teach me”, or say “Teach me fractions”. Then say “Next”, “Give me an example” or “Hint”.',
  guides: 'Your notes in a good order. Say “Open my flashcards” to practice.',
  sheets: 'Practice on paper or here, and I check it.',
  tutorials: 'Record a job once, and you get a guide with pictures.',
  coach: 'What I cost you, where it goes, and what you can save.',
  play: 'Say “Jump out of your bar”, then “Do a backflip”. Say “Go home” to end the visit.',
  settings: 'Type what you’re looking for in the search, or say it: “Turn on suggestions while I write”.',
  changes: 'Choose the newer file first. I look for the earlier one in your folders or a mail. Say “Accept all but the third” to go through a marked copy.',
  manuscript: 'Open a document and you get a map of it. I tell you what a job costs before I begin.',
  programs: 'Say “Learn this program” while it’s in front. You can read what I know and take it away here.',
  browserlink: 'Say “Connect to Chrome”. I ask once, then set it up or show you where to press.',
  calendar: 'Switch to Day to see open times. Try “Am I free tomorrow at 10:15 AM?”.',
  crew: 'What I’m working on, and what waits for you.',
  dinner: 'Say “Show my meal plan” for the week, or “Show my dinner shopping list” for groceries.',
  history: 'What I did, and how to take it back.',
  memory: 'What I remember about you. You can change or forget each line.',
  learned: 'What you corrected once, and what I do now.',
  rules: 'I do these by myself when something happens. Each can be switched off.',
  skills: 'Show me a job once, and I do it from then on.',
  spaces: 'Save how your windows stand, and get them back with one sentence.',
  connections: 'Your accounts. I only look into the ones you connect.',
  files: 'Ask what stands in your own documents.',
  rewind: 'Find what you had open before.',
  widgets: 'Timers, lists and notes that stay on your screen.',
  privacy: 'What stays on this PC, what goes out, and how to delete it.',
  news: 'What this version brought.',
};
/** The parts of the window itself come last, and most of them on Start alone. */
const around = {
  leaves: ['More on this', 'These tabs belong to the same page.'],
  find: ['Find anything', 'Press Ctrl K to find a page, a setting or a file. You can also say “Take me to my study guides”.'],
};
const once = {
  style: ['Make it yours', 'Colors, what stands on Start, and how I look while I work.'],
  side: ['Side panel', 'My window gets narrow and moves to the edge, so you can work beside it.'],
  screen: ['Full screen', 'Press F11, or say “Full screen”. Press Esc to return.'],
};
/** All that can be said on a page, by the part it is about, in this order. */
const guideFor = (page, title = 'Bob') => ({ page: [title, tips[page] || `This is ${title}. Ask “Where is …” with the name of a button.`], ...sections[page], ...around, ...(page === 'start' && once) });
module.exports = { guideFor, sections };
