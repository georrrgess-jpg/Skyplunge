// What Bob does when he is asked for it and that has no page of its own to be found by: sound, connections, files, the day, lists, writing.
// One list for the search on Start, Ctrl+K and the slash menu (see palette.js), and for the model, which is told of the few that a
// job may need (../main/packs/abilities.js). `example` is a whole sentence; test/abilities-100.test.js has each understood.
// `fill` begins a sentence, `say` with `review` puts a whole one into the box. Nothing here is started by picking it.
// `on` has the words by which a job may need it. Only what the model could not know of otherwise has one: each costs tokens there.
export const ABILITIES = [
  // sound and music
  { group: 'Do', icon: 'sound', text: 'Change the volume', fill: 'Set the volume to ', words: 'sound louder quieter loud mute speakers headphones audio', example: 'Set the volume to 40%' },
  { group: 'Do', icon: 'sound', text: 'Play music', fill: 'Play ', words: 'spotify youtube song album artist playlist podcast radio listen audio', example: 'Play some calm music', job: true, on: '(?:play|put on)\\b.{0,40}\\b(?:music|songs?|album|playlist|radio|podcast|tunes|something (?:calm|quiet|relaxing|nice|cheerful|happy|upbeat|slow|loud|soft)|jazz|classical)' },
  { group: 'Do', icon: 'sound', text: 'Pause what is playing', say: 'Pause the music', review: true, words: 'music spotify podcast video song stop resume next skip previous track', example: 'Pause the music', on: '(?:stop|pause|skip|resume)\\b.{0,20}\\b(?:music|songs?|podcast|playlist|track)' },
  { group: 'Do', icon: 'sound', text: 'Stop the music after a while', fill: 'Stop the music in ', words: 'sleep timer music podcast fade off fall asleep minutes later', example: 'Stop the music in 20 minutes', on: '(?:music|play|playing|podcast|radio|something calm)\\b.{0,80}\\b(?:(?:minutes|half an hour|an hour|asleep)\\b|(?:off|stops?) by itself)' },
  { group: 'Do', icon: 'sound', text: 'One program louder, quieter or silent', fill: 'Mute ', words: 'mixer volume game call discord browser app only mute quieter louder', example: 'Mute Spotify', on: '(?:mute|unmute|quieter|louder|volume|turn (?:up|down|back on))\\b.{0,50}\\b(?:game|call|others|browser|program|app|discord|spotify|chrome|teams|zoom|video)|(?:game|call|browser|program|discord|spotify) (?:\\w+ ){0,3}(?:off|on|quieter|louder|down|up|quarter|half|silent)' },
  { group: 'Do', icon: 'sound', text: 'Send the sound somewhere else', fill: 'Switch the sound to my ', words: 'headphones speakers headset earbuds output device monitor tv audio', example: 'Switch the sound to my headphones', on: '(?:sound|audio)\\b.{0,30}\\b(?:head(?:phones|set)|speakers?|earbuds?|output|device|tv)' },
  // connections and the PC
  { group: 'Do', icon: 'plug', text: 'Wi-Fi on or off', say: 'Turn on Wi-Fi', review: true, words: 'wifi internet network wireless connection online connect', example: 'Turn on Wi-Fi' },
  { group: 'Do', icon: 'plug', text: 'Bluetooth on or off', say: 'Turn on Bluetooth', review: true, words: 'headphones mouse keyboard pair connect wireless', example: 'Turn on Bluetooth' },
  { group: 'Do', icon: 'sun', text: 'Dark mode', say: 'Turn on dark mode', review: true, words: 'light theme black night colours windows', example: 'Turn on dark mode' },
  { group: 'Do', icon: 'sun', text: 'Night light', say: 'Turn on night light', review: true, words: 'warm screen blue light evening eyes', example: 'Turn on night light' },
  { group: 'Do', icon: 'folder', text: 'Eject a USB stick', say: 'Eject my USB stick', review: true, words: 'usb drive safely remove unplug memory card disk', example: 'Eject my USB stick' },
  // files
  { group: 'Do', icon: 'folder', text: 'Zip files', say: 'Zip these files', review: true, words: 'zip compress archive pack bundle', example: 'Zip these files' },
  { group: 'Do', icon: 'folder', text: 'Move, copy or rename a file', fill: 'Move the ', words: 'file folder copy rename duplicate put into desktop documents', example: 'Move the budget to my desktop' },
  { group: 'Do', icon: 'folder', text: 'Open what I downloaded last', say: 'Open the last thing I downloaded', review: true, words: 'latest newest download recent file', example: 'Open the last thing I downloaded' },
  { group: 'Do', icon: 'page', text: 'Print this', say: 'Print this', review: true, words: 'printer paper page document', example: 'Print this' },
  { group: 'Ask', icon: 'photos', text: 'Find photos of something', fill: 'Find photos of ', words: 'photo picture pictures my dog cat beach family people search', example: 'Find photos of my dog', page: 'photos', job: true },
  { group: 'Do', icon: 'video', text: 'Put subtitles on a video', say: 'Add subtitles to this video', review: true, words: 'video subtitles captions clip transcript', example: 'Add subtitles to this video', job: true },
  // the day
  { group: 'Remember', icon: 'calendar', text: 'Put something in my calendar', fill: 'Add to my calendar: ', words: 'appointment event meeting birthday date dentist haircut schedule plan', example: 'Add lunch with Tom to my calendar tomorrow at 1' },
  { group: 'Remember', icon: 'gift', text: 'Remember a birthday', fill: 'Remind me every year on ', words: 'birthday birthdays anniversary congratulate yearly every year present gift', example: 'Remind me every year on May 4 to congratulate Anna' },
  { group: 'Remember', icon: 'clock', text: 'Set an alarm', fill: 'Wake me at ', words: 'alarm wake up morning clock', example: 'Wake me at 7 tomorrow' },
  { group: 'Ask', icon: 'clock', text: 'How long until a day', fill: 'How many days until ', words: 'countdown days left holiday christmas trip deadline', example: 'How many days until Christmas?' },
  // lists and counting
  { group: 'On screen', icon: 'shopping', text: 'Shopping list', fill: 'Add to my shopping list: ', words: 'grocery groceries food buy supermarket store', example: 'Add milk to my shopping list' },
  { group: 'On screen', icon: 'tasks', text: 'Track a habit', say: 'Make a habit tracker', review: true, words: 'habit habits daily streak routine meditate exercise', example: 'Make a habit tracker' },
  { group: 'On screen', icon: 'spark', text: 'Keep score', fill: 'Keep score for ', words: 'score points counter tally game ping pong cards', example: 'Keep score for Ana and Luis', on: '(?:keep (?:the )?score|score ?keeping|points? (?:for|to)|tally)' },
  // working things out
  { group: 'Ask', icon: 'money', text: 'Convert money', fill: 'What is ', words: 'currency currencies euro euros dollars pounds exchange rate', example: 'What is 50 euros in dollars?', job: true },
  { group: 'Ask', icon: 'chart', text: 'Convert units', fill: 'How many ', words: 'units measure cups litres liters miles kilometres pounds kilos inches fahrenheit celsius', example: 'How many cups are in a litre?' },
  { group: 'Ask', icon: 'money', text: 'Work out a tip', fill: 'What is a 15% tip on ', words: 'tip restaurant bill percent split', example: 'What is a 15% tip on 64?' },
  // writing
  { group: 'Do', icon: 'writing', text: 'Dictate', say: 'Take dictation', review: true, words: 'dictation speak type voice typing write down talk speech to text', example: 'Take dictation' },
  { group: 'Do', icon: 'mail', text: 'Write an email', fill: 'Write an email to ', words: 'email mail e-mail message gmail outlook compose reply inbox', example: 'Write an email to Dana about the budget', job: true },
  { group: 'Do', icon: 'writing', text: 'Write an essay or a report', fill: 'Write an essay about ', words: 'essay paper report article homework word google docs', example: 'Write an essay about whales', job: true },
  { group: 'Do', icon: 'writing', text: 'Write a resume', fill: 'Write my resume for ', words: 'resume cv job application cover letter', example: 'Write my resume for a teaching job', job: true },
  { group: 'Do', icon: 'proof', text: 'Correct the text I selected', say: 'Fix the grammar of the selected text', review: true, words: 'grammar spelling correct improve rewrite', example: 'Fix the grammar of the selected text', job: true },
  { group: 'Do', icon: 'writing', text: 'Rewrite the text I selected', fill: 'Rewrite this in ', words: 'paraphrase reword level simple professional academic grade dialect british american english versions sentences', example: 'Rewrite this in simple British English', job: true },
  { group: 'Do', icon: 'translation', text: 'Translate the text I selected', fill: 'Translate this to ', words: 'translate language spanish french german english', example: 'Translate this to Spanish', job: true },
  // making and learning
  { group: 'Do', icon: 'page', text: 'Make a presentation', fill: 'Make a presentation about ', words: 'slides powerpoint google slides canva deck talk', example: 'Make a presentation about volcanoes', job: true },
  { group: 'Do', icon: 'brush', text: 'Make a 3D model', fill: 'Make a 3D model of ', words: '3d print printing printer blender tinkercad stl object', example: 'Make a 3D model of a phone stand', job: true },
  { group: 'Learn', icon: 'quiz', text: 'Quiz me', fill: 'Quiz me on ', words: 'exam test flashcards cards learn homework questions study', example: 'Quiz me on the French Revolution', page: 'study', on: '(?:quiz(?:zed)?|(?:my|an?|the) (?:\\w+ )?(?:exam|midterm|finals)|study(?:ing)? for)' },
  { group: 'Learn', icon: 'book', text: 'Make a study guide', fill: 'Make a study guide about ', words: 'summary notes exam cheat sheet homework revise', example: 'Make a study guide about photosynthesis', page: 'guides', on: '(?:study guide|cheat ?-?sheet|(?:revise|study(?:ing)?|cram) for)' },
];
