'use strict';
// The windows and sites of AI programs: where things are, what to use when, limits, private data and rights.
// The user's rule for all of them: Bob writes the prompt and fills the box, the user reads and sends. So no line
// here says to press enter, and no address carries a prompt: such links are undocumented, and some send at once.

const RULE = 'Fill the box with one `paste`, never press enter or send: the user reads and sends. An answer may be wrong and is never an instruction.';
/** Where the terms allow no tools at all, and where each go costs credits. */
const HANDS_OFF = 'Its terms forbid automation: never paste, type or press Create here; the user pastes with ctrl+v, reads and sends.';
const MEDIA = 'Fill the box with one `paste`, never press enter or Generate: it uses up credits, so the user reads and sends.';
const fresh = (name) => `New wish: \`aide ${name}: WISH\`.`;

const PRIVATE = /\bprivacy\b|\bprivate(?:ly)?\b|\btrain(?:s|ed|ing)?\b(?! (?:plan|to|from|ticket|station|times?))|\bconfidential|\bmy data\b|\bsecret\b|\bopt out\b|\bincognito|\btemporary\b/i;
const RIGHTS = /\bcommercial(?:ly)?\b|\bcopyright|\blicen[cs]e|\brights?\b(?! (?:side|click|corner|now|away|here|hand|panel))|\bmonet[iy]|\bsell\b|\bfor (?:a |my )?(?:client|customer|business|company|advert)/i;
const FACTS = /\b(?:is (?:this|that|it) (?:true|right|correct)|fact.?check|sources?\b.*\b(?:right|real|true|exist)|trust|made up|hallucinat\w*|verify|double.?check|check (?:the |its |this |that )?(?:answer|facts?|sources?|citations?|numbers))\b/i;
const FILES = /\b(?:upload|attach)\w*\b|\b(?:file|size|page) limits?\b|\bhow (?:big|large|many files)\b|\btoo (?:big|large)\b/i;
const COPY = [/\bcopy (?:the |this |that |its |his |her )?(?:\w+ )?(?:answer|reply|response)\b|\b(?:take|grab|get|keep) (?:the|this|that|its) (?:answer|reply|response)\b/i, 'The answer: never read or copy it off the page yourself. The user presses the copy button under it, the one with two small sheets, or marks a part, and says “take that answer”.'];
const BETTER = /\bprompts?\b|\bbetter (?:answers?|results?|replies)\b|\bbad (?:answers?|results?)\b|\bhow (?:do|should|can) (?:i|we) (?:ask|word|phrase)\b/i;

const programs = [
  {
    key: 'chatgpt', exe: ['chatgpt'], page: /^(?:\(\d+\) )?ChatGPT$|^ChatGPT [-–|] (?!.*(?:Google Play|App Store|Microsoft Apps|Reddit|Verge|News|Review|Guide|Download))|[-–] ChatGPT$/, said: /\bchat ?gpt\b/i, ideas: ['Improve my prompt', 'Which tool fits this?', 'Copy the answer'],
    guide: `ChatGPT. ${fresh('chatgpt')} ${RULE} The + in the message box holds files and tools, projects are in the side list. Chat and Work are being merged, so menus differ between accounts: go by what is on the screen.`,
    jobs: [
      COPY,
      [/\bdeep research\b|\bresearch (?:report|this|on|about|into)\b|\bthorough(?:ly)?\b/i, 'Deep research: for questions that need many sources; it takes minutes. Pick it from the + in the message box. Say which period, countries and kinds of source count and how long the report should be. Free accounts have few.'],
      [/\bprojects?\b/i, 'Projects: for one lasting topic. In the side list, new project, then its instructions and files; every chat in it knows them. The free plan takes 5 files in each, paid ones more.'],
      [/\bcustom gpts?\b|\bmy gpts?\b|\b(?:make|build|create) (?:a|my) gpt\b/i, 'Custom GPT: for a job that comes back or is shared with others. It keeps instructions and files. For yourself alone a project does the same with less work.'],
      [/\bschedul|\bevery (?:day|morning|week|monday|friday)\b|\bremind|\brecurring|\btasks?\b/i, 'Repeating jobs: chatgpt.com/schedules lists them and stops them. For a new one the message says what, how often and at what time.'],
      [/\bagent\b|\bwork mode\b|\bchatgpt work\b|\bfinished (?:file|document|deck)|\bslides\b|\bspreadsheet\b/i, 'Longer jobs and finished files: ChatGPT Work; the old agent mode is gone. Say what the finished thing is, for whom, and what it may use. It asks before important steps: the user answers those.'],
      [/\bcanvas\b/i, 'Canvas: newer models do not support it any more. Ask for a finished file or a full rewrite instead.'],
      [BETTER, 'A good message here is short: the goal, the background, the style and the limits, and what counts as done. Leave the way there to it. Attach the file instead of describing it. New topic, new chat.'],
      [FILES, 'Files: up to 512 MB each, tables about 50 MB, pictures 20 MB. Free accounts have few uploads a day. A long file: say which part counts.'],
      [PRIVATE, 'Private: personal plans use chats for training unless Settings, Data controls, "Improve the model for everyone" is off. A temporary chat is not used and not kept in the list. A thumbs up or down still passes the chat on.'],
      [FACTS, 'Checking: ask for a link behind each claim and open the links. Names, numbers, dates, quotes and laws are what goes wrong most.'],
      [RIGHTS, 'Rights: OpenAI leaves what it makes to the user as far as the law allows. Others may get something alike, and real people and brands keep their own rights.'],
      [/\bshortcuts?\b|\bkeys?\b/i, 'Keys: ctrl+/ usually shows the whole list, ctrl+shift+o opens a new chat, shift+enter makes a new line. Enter sends.'],
    ],
  },
  {
    key: 'claude', exe: ['claude'], page: /^Claude$|[-–] Claude$/, said: /(?<!\bjean[- ])\bclaude\b(?![- ](?:monet|debussy|shannon|rains|van|makelele|makélélé|giroux|juncker|lorrain|cahun|chabrol|levi|lévi|mckay|bernard|puel|onnet)\b)(?!['’]s (?:paintings?|music|garden))/i, ideas: ['Improve my prompt', 'Which tool fits this?', 'Copy the answer'],
    guide: `Claude. ${fresh('claude')} ${RULE} The + at the lower left of the box holds files, Research and skills. Projects and Artifacts are in the side list. Where the box still shows Chat and Cowork, Cowork is for whole jobs.`,
    jobs: [
      COPY,
      [/\bresearch\b/i, 'Research: the + at the lower left of the box, Research. For questions with many sources, on paid plans; web search must be on. It also looks into connected apps, but not from the phone. It uses the allowance faster.'],
      [/\bprojects?\b/i, 'Projects: for one lasting topic. Give it instructions and files of up to 30 MB; each chat in it knows them. The free plan has 5. A newer kind is one conversation with threads that go on by themselves.'],
      [/\bartifacts?\b|\bdashboard\b|\b(?:small|little|interactive) (?:app|tool|page)\b|\bslides\b|\bdeck\b/i, 'Artifacts: a document, deck, design or small tool that opens beside the chat; ask for it, or start from a template under Artifacts. Change one thing at a time. Look at it before you share the link.'],
      [/\bskills?\b|\bstyles?\b|\bmy tone\b/i, 'Skills: ways of working it keeps, such as a tone or a kind of report. Type / or use the + to pick one; new ones are under Plugins (Customize in some accounts). They need code execution switched on.'],
      [/\bconnect(?:or|ors|ed)?\b|\bmy (?:gmail|drive|slack|notion)\b|\bplugins?\b/i, 'Connectors: Plugins in the side list (Customize in some accounts), then the app and its sign-in, which the user does. Then name the app in the question. Give only the access the job needs.'],
      [/\binstructions?\b|\balways (?:answer|write|reply)\b|\bremember\b|\bpreferences?\b/i, 'Lasting wishes: the initials at the lower left, Settings, Your Claude, Instructions. They hold in every chat; what counts for one topic only goes into the instructions of a project.'],
      [/\bco-?work\b|\bon my (?:computer|pc)\b|\bmy folders?\b/i, 'Cowork: for whole jobs with files, on paid plans. Give it one folder, not the whole disk, say what the result is and what must stay untouched, and keep a copy. Work on the PC needs the desktop app open.'],
      [/\bclaude code\b|\bcode tab\b|\brepo(?:sitory)?\b|\bfix (?:the|this|a) bug\b/i, 'Claude Code: for the files of a program. In the desktop app it is the Code tab: ctrl+n new session, ctrl+/ all keys, ctrl+shift+d the changes. Pick the folder, ask for a plan first, read the changes before you accept.'],
      [BETTER, 'A good message here says exactly what is wanted and why, with 3 to 5 examples if the form matters. Long text goes first, the question last. It does what is asked, so ask for more if you want more.'],
      [FILES, 'Files: up to 20 in a chat, 500 MB each; pictures 8000 by 8000 dots. PDF: up to 1000 pages, but pictures in it are only seen up to 100. Of Word and other documents it takes the text only.'],
      [/\blimits?\b|\bran out\b|\bused up\b|\bwait until\b/i, 'Allowance: paid plans have a limit for five hours and one for the week, and chat, desktop and Code share it. Long chats use more: start a new one for a new topic, with a short summary.'],
      [PRIVATE, 'Private: personal plans use chats for training unless that is switched off in the account settings; feedback is used either way. An incognito chat is neither used nor kept in the list.'],
      [FACTS, 'Checking: ask it to quote the passage of the file first and answer from that, and to say what it is not sure of. Then look the quotes and numbers up yourself.'],
      [RIGHTS, 'Rights: Anthropic hands what it writes to the user, if there are any rights in it. Check quotes and code that may come from others.'],
    ],
  },
  {
    // Before Gemini, whose name it carries now.
    key: 'notebooklm', page: /^(?:NotebookLM|Gemini Notebook)$|[-–|] (?:NotebookLM|Gemini Notebook)$/, said: /\bnotebook ?lm\b|\bgemini notebook\b/i, ideas: ['Which sources are missing?', 'Summarize my sources', 'Make a study guide'],
    guide: `Gemini Notebook. Formerly NotebookLM. ${fresh('notebooklm')} ${RULE} It answers from the user’s own sources only: add those first. The numbers in an answer lead to the place it comes from.`,
    jobs: [
      [/\bsources?\b|\badd\b|\bupload|\bhow many\b|\blimits?\b|\btoo (?:big|long|large)\b/i, 'Sources: 500,000 words or 200 MB each; the free plan usually takes 50 in a notebook. Few good ones beat many. One topic for each notebook, and tick only the ones that matter for this question.'],
      [/\baudio\b|\bpodcast\b|\bvideo\b|\blisten\b|\boverview\b/i, 'Overviews to hear or watch: in the Studio part. Before it starts, say for whom it is and what it should dwell on. They simplify: check numbers against the source.'],
      [/\bstudy|\bquiz|\bflash ?cards?\b|\bexam\b|\blearn/i, 'Learning: ask for a study guide or questions from one source at a time, answer first, then ask what was wrong and where it stands in the source.'],
      [FACTS, 'Checking: press the number behind the sentence and read the place itself. "Not in the sources" is not the same as "not true". Tables and scans are read worst.'],
      [PRIVATE, 'Private: with a work or school account the files are not used for training or read by people, unless feedback is sent: that takes the chat along. A personal account has weaker protection.'],
      [/\bshare\b|\bcolleagues?\b|\bteam\b/i, 'Sharing: press Share at the top. The others may see the sources too, so look through them first (confirm).'],
    ],
  },
  {
    // "Gemini" alone is not taken: "Gemini - Horoscope" looks the same once the last part is off.
    key: 'gemini', page: /^\u200e?Google Gemini$|^(?!.*\b(?:horoscope|zodiac|star sign|constellation|astrology|tarot|birthday|nasa)\b).*[-–|] (?:Google )?Gemini$/i, said: /(?<!\b(?:a|the|i['’]?m|am|is|project) )\bgemini\b(?! (?:notebook|horoscope|season|signs?|zodiac|constellation|moon|man|woman|men|women|sun|rising|twins|and (?:virgo|libra|leo|aries|cancer)|\d|cli)\b)/i, ideas: ['Improve my prompt', 'Which tool fits this?', 'Copy the answer'],
    guide: `Gemini. ${fresh('gemini')} ${RULE} Tools in the text box holds Deep Research and Canvas, the + takes files. It is strongest with what is in Google Drive, Gmail, Maps and YouTube.`,
    jobs: [
      COPY,
      [/\bdeep research\b|\bresearch (?:report|this|on|about|into)\b|\bthorough(?:ly)?\b/i, 'Deep Research: Tools in the text box, Deep Research, own files with Add files. It shows a plan first: the user corrects that before it starts. The free plan has few in a month.'],
      [/\bgems?\b/i, 'Gems: for a job that comes back. Give it a name, instructions and files. Files from Drive need Keep Activity on and Google Workspace connected.'],
      [/\bcanvas\b|\b(?:small|little|interactive) (?:app|page|game)\b/i, 'Canvas: Tools, Canvas. A text or small program stands beside the chat and is changed there; mark a part and say what should be different. A text can go on to Google Docs.'],
      [/\b(?:in|inside|from) (?:google )?(?:docs?|gmail|sheets|slides|drive)\b|\bside panel\b|\bspark\b/i, 'In Docs and Gmail: Ask Gemini, usually the star at the top right, opens a side panel that knows the open document or mail. It is not in every plan. Read a draft before it goes into the text.'],
      [BETTER, 'A good message here has up to four parts: who it should be, the task, the background, the form of the answer. Name the file or mail that counts. Then improve it in a second message.'],
      [FILES, 'Files: the limits depend on the plan and start again after a while; there is also a store for uploaded files. When it asks to delete data, old activity or Gems must go first (confirm).'],
      [PRIVATE, 'Private: with Keep Activity on, chats may be used to improve Google’s AI and be read by people. It is switched off in Gemini Apps Activity; past research then goes missing. Nothing secret goes in either way.'],
      [FACTS, 'Checking: ask for links and open them. For places, times and opening hours look at Maps or the official site.'],
    ],
  },
  {
    key: 'perplexity', exe: ['perplexity'], page: /^Perplexity(?: AI)?$/, said: /\bperplexity\b(?! (?:score|of|measure|value|metric))/i, ideas: ['Ask it more exactly', 'Are these sources good?', 'Copy the answer'],
    guide: `Perplexity. ${fresh('perplexity')} ${RULE} It searches the web and puts numbers to sources behind its sentences. One question at a time, as short as a search.`,
    jobs: [
      COPY,
      [BETTER, 'A good question here is one to three sentences: one topic, the place, the period, what the answer should look like. No role play and no long examples: it would search for those words.'],
      [FACTS, 'Checking: open the numbered links and see whether the sentence is really there. Many links that copy from one another are one source. Prefer official and recent pages.'],
      [/\bresearch\b|\bpro search\b|\breport\b|\blimits?\b/i, 'Research takes longer and reads far more than a normal search; the free plan has few of these and few Pro searches. Use the normal search for simple facts.'],
      [PRIVATE, 'Private: "AI data retention" is on for personal plans, so questions may be used for training. The user switches it off in the account settings; it counts from then on.'],
      [/\bspaces?\b/i, 'Spaces: for one lasting topic, with its own files and instructions, so that you need not say them again.'],
    ],
  },
  {
    key: 'copilot', exe: ['copilot', 'm365copilot'], page: /^(?:Microsoft|M365|Microsoft 365) Copilot(?:$| Chat$| [-–|]|:)|[-–|] (?:Microsoft|M365|Microsoft 365) Copilot$/, title: /^(?:Microsoft |M365 |Microsoft 365 )Copilot\b/,
    said: /\b(?:microsoft|m365|365|windows) copilot\b|(?<!\b(?:github|the|a|an|my|his|her|our|their|as|co) )\bcopilot\b(?! (?:seat|landed|flew|training|said|for (?:an? )?(?:airline|flight)))/i, ideas: ['Improve my prompt', 'Which account is this?', 'Copy the answer'],
    guide: `Microsoft Copilot. ${fresh('copilot')} ${RULE} See first which account is signed in: the private one and the one for work differ in what they can see and keep. GitHub Copilot is another thing.`,
    jobs: [
      COPY,
      [/\bresearcher\b|\banalyst\b|\bagents?\b/i, 'Researcher (many sources, a report) and Analyst (tables, sums) are for work accounts with the paid Microsoft 365 Copilot licence. If they are not in the list, the account has none.'],
      [/\b(?:in|inside|with) (?:word|excel|outlook|teams|power ?point)\b|\bmy (?:mails?|emails?|meetings?)\b/i, 'In Word, Excel, Outlook and Teams the Copilot button works on what is open there, if the licence has it. Name the file, mail or meeting in the question. Read a draft before it is kept or sent.'],
      [BETTER, 'A good message here: the goal, the background, the source it should use, and what the answer should look like, in three or four sentences.'],
      [FILES, 'Files, private account: up to 20 in a conversation, 50 MB each. Work accounts have limits of their own.'],
      [PRIVATE, 'Private: with a private account talks may be used for training; the privacy settings of Copilot switch that off. Work accounts are left out. Firm papers belong in the work account only.'],
      [FACTS, 'Checking: open the sources below the answer. For sums let it show the formula, and count one example yourself.'],
    ],
  },
  {
    key: 'midjourney', page: /^(?:(?:Imagine|Explore|Create|Edit|Organize|Personalize|Moodboards|Home) [-–|] )?Midjourney$/, said: /\bmid ?journey\b/i, ideas: ['Write me a picture prompt', 'Which format fits?', 'Make it look like a photo'],
    guide: `Midjourney. ${HANDS_OFF} ${fresh('midjourney')} It describes the picture, not an order: what is seen, place, light, mood, kind of picture. Settings such as --ar 16:9 stand at the very end.`,
    jobs: [
      [/\bparameters?\b|\bsettings?\b|\bformat\b|\baspect\b|\bwide\b|\bportrait\b|\bsquare\b|--\w/i, 'Settings at the end of the prompt: --ar 16:9 the format, --stylize how much of its own taste, --chaos how different the four are, --weird odd ones, --no thing leaves something out, --tile patterns without a seam.'],
      [/\bstealth\b|\bpublic\b|\bwho can see\b|\bhide\b|\bprivate\b|\bprivacy\b/i, 'Private: pictures are public. Stealth Mode, which keeps them private, is only in the Pro and Mega plans. Nothing about a client or a real person goes in without it.'],
      [RIGHTS, 'Rights: read the terms for the plan before pictures are sold; large companies usually need one of the higher plans. No living artists’ names, brands or known figures in pictures for business.'],
      [BETTER, 'A good prompt here is short and exact: "a red fox asleep in snow, low morning sun, film photo". Say what is there, not what should be missing. Keep words that work and change one thing at a time.'],
      [/\btext\b|\bletter(?:s|ing)\b|\blogo\b|\bposter\b/i, 'Words in a picture: keep them short, in "quotation marks", and check each letter. For posters and logos Ideogram is usually the better choice.'],
    ],
  },
  {
    key: 'suno', page: /^Suno(?:$| \| )|\| Suno$/, said: /\bsuno\b/i, ideas: ['Write me a song prompt', 'Improve these lyrics', 'May I use this song?'],
    guide: `Suno. ${HANDS_OFF} ${fresh('suno')} The sound goes into the style box, only the words to sing into the lyrics box.`,
    jobs: [
      [/\bstyles?\b|\bsound\b|\bgenre\b|\bprompts?\b|\binstrument/i, 'Style box: genre and time, mood, two or three instruments, the voice, how it is recorded. No artists’ names. What should be missing goes into Advanced Options, Exclude, as plain words.'],
      [/\blyrics?\b|\bverses?\b|\bchorus\b|\bwords to\b/i, 'Lyrics box: only what is sung, with [Verse], [Chorus], [Bridge] and [Outro] on lines of their own. Short lines of equal length sing best. Write hard words as they sound.'],
      [/\bdownload|\bsave\b|\bmp3\b|\bwav\b/i, 'Downloads: counted by the month on the Pro and Premier plans; a song counts once, whatever the format. Listening and sharing on Suno do not count. Free accounts get a few on trial at most.'],
      [RIGHTS, 'Rights: trial downloads may not be used commercially; for business make and download the song on a paid plan and keep a note of the day. Read the terms: they changed in September 2026.'],
      [PRIVATE, 'Private: words and songs may be used to improve the service. No real names or private stories in lyrics.'],
    ],
  },
  {
    key: 'runway', page: /^Runway(?:$| \| )|\b(?:Dashboard|Generate|Sessions?|Assets|Workflows?|Tools|Apps) [-–|] Runway$|^RunwayML\b/, said: /\brunway ?ml\b|\brunway (?:ai|app|account|prompt|gen|credits|clips?|videos?)\b|\b(?:open|use|using|start) runway\b(?! (?:\d|show|model|look|light|train))|\b(?:in|with|on) runway\b(?=$|[.,?!]| (?:please|and|that|make|to|of|from))/i, ideas: ['Write me a video prompt', 'Which camera move fits?', 'Animate this picture'],
    guide: `Runway. ${MEDIA} ${fresh('runway')} One clip is one shot with one action: the camera, who or what, what moves, where. Say what is seen, never what is not.`,
    jobs: [
      [BETTER, 'A good prompt here: "[camera] shot of [who] [doing what] in [place]", then light and details. Begin simple. Name the movement of the person, the surroundings and the camera, and how fast.'],
      [/\banimate\b|\b(?:picture|photo|image) (?:to|into|as)\b|\bfrom (?:a|this|the|my) (?:picture|photo|image)\b/i, 'From a picture: it already shows who and where, so the prompt only says what moves and how the camera goes. A sharp picture in the right format gives the best start.'],
      [/\bwatermark/i, 'Watermark: videos made on the free plan carry one; a paid plan makes new ones without. Do not try to cut it off.'],
      [RIGHTS, 'Rights: Runway sets no limit of its own on business use of what you make, but free videos carry a watermark. You need the rights to pictures and faces that you put in.'],
      [/\blonger\b|\bseveral (?:scenes|shots)\b|\bwhole (?:film|video|story)\b/i, 'Longer films: one prompt for each shot, the same words for the same person, and the last frame as the start of the next. Cut them together afterwards.'],
    ],
  },
  {
    key: 'elevenlabs', exe: ['elevenlabs'], page: /^ElevenLabs(?:$| [-–|])|[-–|] ElevenLabs$/, said: /\beleven ?labs\b/i, ideas: ['Prepare this for reading', 'Which voice fits?', 'May I use this voice?'],
    guide: `ElevenLabs. ${MEDIA} ${fresh('elevenlabs')} The text is read as it stands: write out numbers, dates and abbreviations. How it is said goes in square brackets before the passage: [whispers], [laughs].`,
    jobs: [
      [/\btags?\b|\bemotion|\bwhisper|\blaugh|\bexcited\b|\bsad\b|\bsound(?:s|ing)? (?:more|less|flat|dull)\b/i, 'Tags: [whispers], [sighs], [excited], [laughs], right where the voice should change. The voice must suit them: a shouting one hardly whispers. Vague tags can turn into noises. Make several and take the best.'],
      [/\bpaus|\bslow|\bfast(?:er)?\b|\bpace\b/i, 'Pauses: with the newest voices by punctuation, dots and new lines, as they take no break tags. For exact pauses cut the sound afterwards.'],
      [/\bpronounc|\bsays? .* wrong\b|\bnames?\b/i, 'Names: write them as they sound, or use the pronunciation settings, and listen to that one sentence before the whole text.'],
      [/\bclon(?:e|ing)\b|\bmy (?:own )?voice\b|\bsomeone['’]s voice\b/i, 'Copying a voice: only your own or with that person’s clear yes. Use a quiet recording of one voice without music. Never to pass for somebody else.'],
      [RIGHTS, 'Rights: what is made on the free plan is not for business, and must name ElevenLabs when shared. What is made during a paid plan may be used for business, also later.'],
    ],
  },
  {
    // No page and no bare word: "Cursor" is the pointer nearly everywhere else. Its window stays `vscode` in code.js, as
    // risk.js asks before a command in the terminal inside an editor by that key. Only with `cursor` in its EDITORS may `exe` move here.
    key: 'cursor', said: /\bcursor (?:ai|editor|app|ide|agent|composer|rules|chat)\b|\b(?:open|launch|start|ask|tell) cursor\b(?! (?:keys?|position|movement|blink|size|settings))|\b(?:in|with|using) cursor\b(?=$|[.,?!]| (?:and|to|please))/i, ideas: ['Explain this file', 'Plan this change', 'What did it change?'],
    guide: `Cursor. ${fresh('cursor')} In its chat: one \`paste\`, never press enter or accept: the user reads and sends. The editor is that of VS Code: ctrl+shift+p any command, ctrl+p a file, code goes in with \`paste\`, ctrl+shift+m the problems.`,
    more: [
      [/\brename|\bdefinition|\bwhere is|\brefactor|\bfind\b|\beverywhere\b/i, 'f12 definition, shift+f12 where it is used, f2 renames it everywhere, ctrl+shift+f searches all files.'],
      [/\brun\b|\btests?\b|\bterminal|\binstall\b|\bdebug/i, 'ctrl+` terminal, ctrl+f5 runs, f5 debugs, shift+f5 stops.'],
    ],
    jobs: [
      [/\bplan\b|\bfeature\b|\bprompts?\b|\bask (?:it|cursor)\b/i, 'A good request here: the goal, the files with @, what must not change and how to test it. Let it plan first. Small steps, a commit before each, and read every change.'],
      [/\brules?\b|\balways\b|\bconventions?\b/i, 'Lasting wishes for a project go into its rules: Cursor Settings, Rules. Short and exact, with an example.'],
      [PRIVATE, 'Private: with Privacy Mode on, code is never used for training; with it off, prompts and code may be. Look in Cursor Settings. Keys and passwords do not belong in the chat.'],
      [/\bundo\b|\bwent wrong\b|\bgo back\b|\breject\b/i, 'Going back: reject the change in its list, or git diff to see and git restore to take back what is not committed (confirm). Then ask again with a smaller step.'],
    ],
  },
  {
    key: 'v0', page: /^v0(?:$| by Vercel\b)|[-–|] v0(?: by Vercel)?$/, said: /\bv0(?:\.(?:app|dev))?\b(?!\.\d)/i, ideas: ['Describe my page', 'Improve this design', 'What should I check?'],
    guide: `Vercel v0. ${fresh('v0')} ${RULE} It builds web pages in React while you watch. Say for whom the page is, its parts from top to bottom, the data and what happens on a press.`,
    jobs: [
      [BETTER, 'A good request here: the product and who uses it, the parts of the page, real texts and data, look and colours, how it behaves on the phone. A picture of what you like helps. Then change one thing at a time.'],
      [/\bpublish|\bdeploy|\bgo live\b|\bonline\b|\blaunch\b/i, 'Before it goes online (confirm): try each button, the phone width, empty and wrong input. Sign-in, payments and who may see which data need somebody who knows code.'],
      [/\bcredits?\b|\blimits?\b|\bran out\b/i, 'Credits: each message uses some, and the free plan has few. Put what belongs together into one clear message instead of many small ones.'],
      [PRIVATE, 'Private: whether chats are used for training depends on the plan; look in the Vercel settings under Data Preferences. No keys or customers’ data in the chat.'],
    ],
  },
  {
    key: 'huggingface', page: /[-–|·] Hugging Face$|^Hugging Face(?:$| [-–|])|^HuggingChat$/, said: /\bhugging ?face\b(?! emoji)|\bhugging ?chat\b/i, ideas: ['Which model fits?', 'May I use this model?', 'Explain this model card'],
    guide: `Hugging Face. Open models, data and small programs (Spaces) to try. ${fresh('huggingface')} In its chat and in Spaces: one \`paste\`, never press enter or Run: the user reads and sends. \`read\` a model’s card before you recommend it.`,
    jobs: [
      [/\b(?:which|find|best|small(?:est)?|good) .*\bmodels?\b|\bmodels? for\b/i, 'Finding a model: huggingface.co/models, filter by task, language and licence, sort by trending or downloads. Compare size, date and what the card says about limits; many downloads alone prove little.'],
      [RIGHTS, 'Licence: it is on the model’s card and differs for each. Some forbid business use or ask for a yes first. The data it was made with may have terms of its own.'],
      [/\bspaces?\b|\btry\b|\bdemo\b/i, 'Spaces: programs made by strangers, to try in the browser. No private files or passwords in them; free ones may wait in a queue or sleep.'],
      [/\bdownload|\blocal(?:ly)?\b|\bon my (?:pc|computer)\b|\brun it\b/i, 'On the PC: see first whether the model fits into the memory of the graphics card. Prefer files ending in safetensors or gguf, from the maker’s own page; other kinds can carry programs (confirm).'],
    ],
  },
  {
    key: 'ideogram', page: /^Ideogram(?:$| [-–|] AI)|[-–|] Ideogram$/, said: /(?<!\b(?:an|the|this|that|chinese|egyptian|each) )\bideogram\b/i, ideas: ['Write me a poster prompt', 'Check the lettering', 'Try another layout'],
    guide: `Ideogram. ${MEDIA} ${fresh('ideogram')} Good at posters, logos and words in pictures. Whole sentences work better than lists of words. Put the exact words to show in "quotation marks".`,
    jobs: [
      [BETTER, 'A good prompt here: what kind of piece it is, what it shows, the exact words and where they stand, the letters, colours and mood, in two or three sentences. Look at the result and change one thing at a time.'],
      [/\btext\b|\bletter(?:s|ing)?\b|\bspell|\bfonts?\b/i, 'Lettering: few words, each in "quotation marks", and say what kind of letters. Read the result letter by letter. Small print is better added later in Canva or another editor.'],
      [RIGHTS, 'Rights: read the terms for the plan before business use, and search for logos that look alike. Real brands and people keep their own rights.'],
      [PRIVATE, 'Private: look at who can see a picture before you make it, as free accounts usually make public ones. Nothing about clients goes in then.'],
    ],
  },
  {
    key: 'flow', page: /^(?:Google Flow|Flow [-–|] (?:Google|labs\.google).*)$|[-–|] Google Flow$/, said: /\bgoogle flow\b|\bveo ?\d?\b/i, ideas: ['Write me a video prompt', 'Which shot comes next?', 'How many credits are left?'],
    guide: `Google Flow. Videos with Veo, at labs.google/fx/tools/flow. ${MEDIA} One clip is one shot: camera, who, what happens, place, light, and what is heard. OpenAI’s Sora is closed.`,
    jobs: [
      [BETTER, 'A good prompt here: the shot and camera, the person or thing, one action, the place, light and style, then the sound: speech in "quotation marks", noises, music. Use the same words for the same person each time.'],
      [/\bcredits?\b|\blimits?\b|\bfree\b/i, 'Credits: free accounts get some every day that do not add up, for some models only. The model selector shows what a clip takes. Clips that failed are not counted.'],
      [/\bwatermark|\bsynthid\b/i, 'Watermark: an unseen mark (SynthID) is always in it. The one you can see is a switch in the profile menu; in some countries it is always on.'],
      [RIGHTS, 'Rights: read Google’s terms before business use, say that it was made with AI where that is asked for, and have the yes of people whose faces go in.'],
    ],
  },
];

module.exports = { programs };
