'use strict';
// The keys for what people press most in the programs that Bob knows: by the names that the buttons and menu lines have there
// (see ../uia.js), and by the words in which somebody asks for it. `steps` is how many things have to be pressed the long way,
// a tab of the ribbon or a menu included. Only keys that these programs have from the start.
// The free text beside it tells the model of keys as well; this is the part that the PC can count with.

/** [keys, what it does, the names of the button, how many presses the long way, other words for asking] */
const EDIT = [
  ['Ctrl+Z', 'undo', 'Undo|Undo Typing'], ['Ctrl+Y', 'redo', 'Redo|Repeat|Repeat Typing'], ['Ctrl+C', 'copy', 'Copy'], ['Ctrl+X', 'cut', 'Cut'], ['Ctrl+V', 'paste', 'Paste'],
  ['Ctrl+S', 'save', 'Save|Quick save'], ['Ctrl+P', 'print', 'Print|Print...', 2],
];
const LOOKLESS = 'paste(?: \\w+)* (?:without (?:the |its |any )?(?:format\\w*|look|style)|(?:as |only |just )+(?:the )?(?:plain )?text|plain text)|(?:plain|unformatted) paste';
const FONT = [['Ctrl+B', 'make text bold', 'Bold', 1, 'bold'], ['Ctrl+I', 'put text in italics', 'Italic', 1, 'italics?|slanted'], ['Ctrl+U', 'underline text', 'Underline', 1, 'underlin\\w*']];
const PARAGRAPH = [['Ctrl+L', 'align text to the left', 'Align Left|Left Align', 1, 'align(?: \\w+)* left|left align\\w*'], ['Ctrl+E', 'center text', 'Center|Centre', 1, 'cent(?:er|re)\\w*'], ['Ctrl+R', 'align text to the right', 'Align Right|Right Align', 1, 'align(?: \\w+)* right|right align\\w*'], ['Ctrl+J', 'justify text', 'Justify', 1, 'justif\\w*']];

const PROGRAMS = {
  word: { name: 'Word', exe: 'winword', items: [...EDIT, ...FONT, ...PARAGRAPH,
    ['Ctrl+Shift+V', 'paste only the text', 'Keep Text Only', 2, LOOKLESS], ['Ctrl+Alt+V', 'choose how to paste', 'Paste Special...|Paste Special', 2, 'paste special'],
    ['Ctrl+F', 'find a word', 'Find', 1, 'find|search'], ['Ctrl+H', 'find and replace', 'Replace', 1, 'replac\\w*'], ['Ctrl+N', 'start a new document', 'New|New document|Blank document', 2, 'new (?:document|file)'], ['Ctrl+O', 'open a document', 'Open', 2, 'open (?:a |another )?(?:document|file)'], ['F12', 'save under another name', 'Save As', 2, 'save (?:it )?(?:as|under)'],
    ['Ctrl+Shift+L', 'make a bulleted list', 'Bullets', 1, 'bullets?|bullet(?:ed)? list'], ['Ctrl+K', 'add a link', 'Link|Insert Link|Hyperlink', 2, 'links?|hyperlinks?'], ['Ctrl+Enter', 'start a new page', 'Page Break', 2, 'new page|page break'], ['Ctrl+Shift+>', 'make text larger', 'Increase Font Size|Grow Font', 1, '(?:bigger|larger) (?:text|font)|(?:text|font) (?:bigger|larger)'], ['Ctrl+Shift+<', 'make text smaller', 'Decrease Font Size|Shrink Font', 1, 'smaller (?:text|font)|(?:text|font) smaller'],
    ['Ctrl+Space', 'clear the look of text', 'Clear All Formatting|Clear Formatting', 1, 'clear (?:the )?format\\w*|remove (?:the )?format\\w*'], ['Ctrl+Shift+C', 'copy the look of text', 'Format Painter', 1, 'format painter|copy (?:the )?format\\w*'], ['F7', 'check the spelling', 'Spelling & Grammar|Editor|Check Document', 2, 'spell\\w*(?: check)?'], ['Ctrl+Shift+E', 'track changes', 'Track Changes|For Everyone', 2, 'track(?:ed)? changes'], ['Ctrl+Alt+M', 'add a comment', 'New Comment', 2, 'comments?'], ['Ctrl+Alt+1', 'make a heading', 'Heading 1', 1, 'headings?'], ['Ctrl+A', 'select everything', 'Select All', 2, 'select (?:all|everything)'], ['Ctrl+Alt+F', 'add a footnote', 'Insert Footnote', 2, 'footnotes?'],
  ] },
  excel: { name: 'Excel', exe: 'excel', items: [...EDIT, ...FONT,
    ['Ctrl+Shift+V', 'paste only the values', 'Values', 2, `paste(?: \\w+)* values?(?: only)?|${LOOKLESS}`], ['Ctrl+Alt+V', 'choose how to paste', 'Paste Special...|Paste Special', 2, 'paste special'],
    ['Ctrl+Shift+L', 'switch filters on or off', 'Filter', 2, 'filters?'], ['Alt+=', 'add up a column', 'Sum|AutoSum', 1, '(?:auto ?)?sum|add(?:ing)? up|total'], ['Ctrl+T', 'make a table', 'Table|Format as Table', 2, '(?:make |insert )?(?:a )?table'], ['Ctrl+F', 'find something', 'Find|Find...', 2, 'find|search'], ['Ctrl+H', 'find and replace', 'Replace...|Replace', 2, 'replac\\w*'],
    ['Ctrl+Shift+=', 'insert cells, rows or columns', 'Insert|Insert Cells|Insert Sheet Rows|Insert Sheet Columns|Insert...', 2, '(?:insert\\w*|add\\w*)(?: an?| new| another| more)* (?:rows?|columns?|cells?)|new (?:row|column)'], ['Ctrl+-', 'delete cells, rows or columns', 'Delete Cells|Delete Sheet Rows|Delete Sheet Columns|Delete...', 2, '(?:delete|remove)(?: a| the)? (?:rows?|columns?|cells?)'], ['Ctrl+1', 'format cells', 'Format Cells...|Format Cells', 2, 'format(?:ting)? (?:the )?(?:cells?|numbers?)'],
    ['Ctrl+Shift+4', 'show numbers as currency', 'Accounting Number Format|Currency', 1, 'currency|dollars?'], ['Ctrl+Shift+5', 'show numbers as percent', 'Percent Style|Percent', 1, 'percent\\w*'], ['Ctrl+Shift+7', 'put a border around cells', 'Borders|Outside Borders|Bottom Border', 1, 'borders?|outline'], ['Shift+F11', 'add a sheet', 'New sheet|Insert Worksheet', 1, '(?:new|add(?: a)?|another) (?:work)?sheet'], ['Ctrl+D', 'fill down', 'Down|Fill Down', 2, 'fill(?:ing)? down|copy down'], ['F2', 'change what is in a cell', 'Edit cell', 1, 'edit(?: a| the)? cell'], ['Ctrl+;', 'write today’s date', 'Today', 2, 'today\'?s date|the date'], ['Alt+F1', 'make a chart', 'Recommended Charts|Insert Column or Bar Chart', 2, 'charts?|graphs?'], ['Ctrl+9', 'hide rows', 'Hide Rows', 3, 'hide(?: a| the)? rows?'], ['Ctrl+0', 'hide columns', 'Hide Columns', 3, 'hide(?: a| the)? columns?'],
  ] },
  outlook: { name: 'Outlook', exe: 'outlook|olk', items: [...EDIT.slice(0, 5), ...FONT.slice(0, 2),
    ['Ctrl+N', 'write a new mail', 'New Email|New mail|New E-mail|New', 1, '(?:new|write an?) (?:e-?mail|mail|message)'], ['Ctrl+R', 'reply', 'Reply', 1, 'reply|answer'], ['Ctrl+Shift+R', 'reply to all', 'Reply All|Reply all', 1, 'reply(?:ing)? to (?:all|everyone|everybody)|reply all'], ['Ctrl+F', 'forward a mail', 'Forward', 1, 'forward\\w*'], ['Delete', 'delete a mail', 'Delete', 1, 'delete'], ['Backspace', 'archive a mail', 'Archive', 1, 'archiv\\w*'],
    ['Ctrl+Q', 'mark a mail as read', 'Mark as Read|Mark as read|Read', 2, 'mark(?: \\w+)* (?:as )?read'], ['Ctrl+U', 'mark a mail as unread', 'Mark as Unread|Mark as unread|Unread/ Read', 2, '(?:as )?unread'], ['Ctrl+1', 'go to the mail', 'Mail', 1, '(?:go to|open|switch to) (?:the |my )?(?:mail|inbox)'], ['Ctrl+2', 'go to the calendar', 'Calendar', 1, 'calendar'], ['Ctrl+3', 'go to the people', 'People', 1, 'people|contacts'], ['Ctrl+E', 'search', 'Search|Search box', 1, 'search|find'], ['F9', 'send and receive', 'Send/Receive All Folders|Send / Receive', 2, 'send (?:and|/) ?receive|check for (?:new )?mail|refresh'], ['Ctrl+Shift+V', 'move a mail to a folder', 'Move|Move to', 2, 'mov(?:e|ing)'], ['Ctrl+Shift+G', 'flag a mail', 'Follow Up|Flag', 2, 'flag\\w*'], ['Ctrl+Shift+Q', 'plan a meeting', 'New Meeting|Meeting', 2, '(?:new |plan an? )?meeting'], ['Ctrl+Shift+I', 'go to the inbox', 'Inbox', 1, 'inbox'],
  ] },
  chrome: { name: 'Chrome', exe: 'chrome', items: [...EDIT.slice(2, 5), ['Ctrl+P', 'print', 'Print|Print...', 2],
    ['Ctrl+Shift+V', 'paste only the text', 'Paste as plain text', 2, LOOKLESS],
    ['Ctrl+T', 'open a new tab', 'New Tab|New tab', 1, 'new tab|open(?:ing)? (?:a |another )?tab'], ['Ctrl+W', 'close a tab', 'Close|Close tab', 1, 'clos\\w+(?: a| the| this)? tab'], ['Ctrl+Shift+T', 'bring back a closed tab', 'Reopen closed tab', 2, '(?:(?:re-?open|undo|open)\\w*|bring(?:ing)? back|get(?:ting)? back|restor\\w+)(?: \\w+)* (?:closed|lost|last) tab|(?:re-?open\\w*|bring(?:ing)? back|get(?:ting)? back|restor\\w+)(?: \\w+)* tab|closed tab'], ['Ctrl+N', 'open a new window', 'New window', 2, 'new window'], ['Ctrl+Shift+N', 'open a private window', 'New Incognito window|New InPrivate window', 2, 'incognito|private window'], ['Alt+Left', 'go back a page', 'Back|Go back', 1, 'go(?:ing)? back|back'], ['Alt+Right', 'go forward a page', 'Forward|Go forward', 1, 'go(?:ing)? forward'], ['F5', 'load a page again', 'Reload|Reload this page|Refresh', 1, 'reload\\w*|refresh\\w*'],
    ['Ctrl+D', 'bookmark a page', 'Bookmark this tab|Bookmark this tab...|Add this page to favorites', 1, 'bookmark\\w*|favou?rites?'], ['Ctrl+L', 'go to the address bar', 'Address and search bar', 1, 'address(?: bar)?|url'], ['Ctrl+H', 'see the history', 'History', 2, 'history'], ['Ctrl+J', 'see the downloads', 'Downloads', 2, 'downloads?'], ['Ctrl+F', 'find on the page', 'Find...|Find and edit|Find on page', 2, 'find|search (?:the|this|on the) page'], ['Ctrl++', 'make the page larger', 'Make Text Larger|Zoom in', 2, 'zoom(?:ing)? in|bigger|larger'], ['Ctrl+-', 'make the page smaller', 'Make Text Smaller|Zoom out', 2, 'zoom(?:ing)? out|smaller'], ['F11', 'fill the screen', 'Full screen', 2, 'full ?screen'], ['Ctrl+S', 'save the page', 'Save page as...|Save page as…', 3, 'save(?: \\w+)* page'],
  ] },
  explorer: { name: 'File Explorer', exe: 'explorer', items: [...EDIT.slice(0, 5),
    ['F2', 'rename a file', 'Rename', 1, 'renam\\w*'], ['Delete', 'move a file to the Recycle Bin', 'Delete', 1, 'delete|bin'], ['Ctrl+Shift+N', 'make a new folder', 'New folder|Folder', 2, '(?:new|make an?|create an?) folder'], ['Alt+Enter', 'see the properties', 'Properties', 2, 'properties|details of'], ['Ctrl+A', 'select everything', 'Select all', 2, 'select (?:all|everything)'], ['Alt+Up', 'go up a folder', 'Up|Up to', 1, 'go(?:ing)? up|(?:parent|folder above)'], ['Alt+Left', 'go back', 'Back', 1, 'go(?:ing)? back'], ['Alt+Right', 'go forward', 'Forward', 1, 'go(?:ing)? forward'], ['F5', 'refresh', 'Refresh', 1, 'refresh\\w*'], ['Alt+P', 'show the preview', 'Preview pane|Preview', 2, 'preview'], ['Ctrl+Shift+C', 'copy the path of a file', 'Copy as path', 2, 'path'], ['Ctrl+N', 'open another window', 'New window|Open new window', 2, 'new window'], ['Ctrl+T', 'open a new tab', 'Add new tab|New tab', 1, 'new tab'], ['Ctrl+Shift+6', 'show details', 'Details', 2, 'details'], ['Ctrl+Shift+2', 'show large pictures', 'Large icons', 2, 'large icons|thumbnails'],
  ] },
  powerpoint: { name: 'PowerPoint', exe: 'powerpnt', items: [...EDIT, ...FONT, ...PARAGRAPH,
    ['Ctrl+M', 'add a slide', 'New Slide', 1, '(?:new|add(?: a)?|another) slide'], ['Ctrl+D', 'duplicate a slide or shape', 'Duplicate|Duplicate Slide|Duplicate Selected Slides', 2, 'duplicat\\w*'], ['F5', 'start the show', 'From Beginning|Start From Beginning|Slide Show', 2, '(?:start|begin|run)(?: \\w+)* (?:show|presentation|slide ?show)|present(?:ing)?'], ['Shift+F5', 'start the show from this slide', 'From Current Slide', 2, 'from (?:this|the current) slide'], ['Ctrl+G', 'group shapes', 'Group', 2, 'group\\w*'], ['Ctrl+Shift+G', 'ungroup shapes', 'Ungroup', 2, 'ungroup\\w*'], ['Ctrl+Shift+>', 'make text larger', 'Increase Font Size', 1, '(?:bigger|larger) (?:text|font)|(?:text|font) (?:bigger|larger)'], ['Ctrl+Shift+<', 'make text smaller', 'Decrease Font Size', 1, 'smaller (?:text|font)|(?:text|font) smaller'], ['Ctrl+Shift+C', 'copy the look', 'Format Painter', 1, 'format painter|copy (?:the )?(?:format|look)\\w*'], ['Ctrl+K', 'add a link', 'Link|Insert Link', 2, 'links?'], ['Ctrl+F', 'find a word', 'Find', 1, 'find|search'], ['Ctrl+H', 'find and replace', 'Replace', 1, 'replac\\w*'], ['Alt+F10', 'see every shape on the slide', 'Selection Pane...|Selection Pane', 2, 'selection pane'], ['Alt+F9', 'show the guides', 'Guides', 2, 'guides'],
  ] },
  vscode: { name: 'VS Code', exe: 'code|code - insiders', items: [...EDIT.slice(0, 5), ['Ctrl+S', 'save', 'Save', 2],
    ['Ctrl+`', 'open the terminal', 'Terminal|Toggle Terminal|New Terminal', 2, 'terminal'], ['Ctrl+B', 'show or hide the side bar', 'Toggle Primary Side Bar|Toggle Primary Side Bar (Ctrl+B)', 1, 'side ?bar'], ['Ctrl+Shift+E', 'see the files', 'Explorer', 1, 'files|explorer'], ['Ctrl+Shift+F', 'search in all files', 'Search|Find in Files', 1, 'search(?:ing)?(?: in)? (?:all |every )?(?:files?|project|folder)'], ['Ctrl+Shift+G', 'see the changes in Git', 'Source Control', 1, 'source control|git'], ['Ctrl+Shift+X', 'see the extensions', 'Extensions', 1, 'extensions?'], ['Ctrl+Shift+D', 'run and debug', 'Run and Debug', 1, 'debug\\w*'], ['F5', 'start debugging', 'Start Debugging', 1, 'start debugging'], ['Ctrl+W', 'close a file', 'Close|Close Editor', 1, 'close(?: \\w+)* (?:file|tab|editor)'], ['Ctrl+\\', 'split the editor', 'Split Editor Right|Split Editor', 1, 'split\\w*'], ['Ctrl+/', 'comment a line out', 'Toggle Line Comment', 2, 'comment\\w*'], ['Shift+Alt+F', 'format the file', 'Format Document', 2, 'format\\w*'], ['F2', 'rename a symbol', 'Rename Symbol', 2, 'rename'], ['F12', 'go to the definition', 'Go to Definition', 2, 'definition'], ['Ctrl+P', 'open a file by its name', 'Go to File...|Go to File', 2, '(?:open|find|go to)(?: a| the)? file'], ['Ctrl+Shift+P', 'open the command palette', 'Command Palette...|Command Palette', 2, 'command palette|commands'], ['Ctrl+N', 'start a new file', 'New Text File|New File|New File...', 1, 'new file'], ['Ctrl+,', 'open the settings', 'Settings', 2, 'settings'], ['Ctrl+H', 'find and replace', 'Replace', 2, 'replac\\w*'], ['Ctrl+F', 'find in the file', 'Find', 2, 'find'],
  ] },
  photoshop: { name: 'Photoshop', exe: 'photoshop', items: [
    ['Ctrl+Z', 'undo', 'Undo|Step Backward', 2], ['Ctrl+Shift+Z', 'redo', 'Redo|Step Forward', 2], ['Ctrl+S', 'save', 'Save', 2], ['Ctrl+Shift+S', 'save under another name', 'Save As...', 2, 'save (?:it )?as'], ['Ctrl+Alt+Shift+W', 'export', 'Export As...', 3, 'export\\w*'], ['Ctrl+N', 'start a new picture', 'New...', 2, 'new (?:picture|image|file|document)'], ['Ctrl+O', 'open a picture', 'Open...', 2, 'open(?: \\w+)* (?:picture|image|file)'],
    ['Ctrl+T', 'change the size or turn it', 'Free Transform', 2, '(?:free )?transform\\w*|resiz\\w*|rotat\\w*'], ['Ctrl+J', 'copy a layer', 'Layer Via Copy|Duplicate Layer...', 2, '(?:duplicate|copy)(?: \\w+)* layer'], ['Ctrl+Shift+N', 'make a new layer', 'Create a new layer|Layer...|New Layer', 1, 'new layer'], ['Ctrl+G', 'group layers', 'Group Layers|Create a new group', 2, 'group\\w*'], ['Ctrl+E', 'merge layers', 'Merge Down|Merge Layers', 2, 'merg\\w*'], ['Ctrl+D', 'take the selection away', 'Deselect', 2, 'deselect\\w*|unselect\\w*'], ['Ctrl+Shift+I', 'turn the selection around', 'Inverse', 2, 'invers\\w*|invert(?: \\w+)* selection'], ['Ctrl+I', 'turn the colors around', 'Invert', 3, 'invert\\w*(?: \\w+)* colou?rs?|invert'], ['Ctrl+L', 'open Levels', 'Levels...', 3, 'levels'], ['Ctrl+M', 'open Curves', 'Curves...', 3, 'curves'], ['Ctrl+U', 'change hue and saturation', 'Hue/Saturation...', 3, 'hue|saturation'], ['Ctrl+Alt+I', 'change the size of the picture', 'Image Size...', 2, 'image size'], ['Ctrl+Alt+C', 'change the size of the canvas', 'Canvas Size...', 2, 'canvas size'], ['Ctrl+0', 'see the whole picture', 'Fit on Screen', 2, 'fit(?: \\w+)* screen|whole (?:picture|image)'], ['Ctrl+R', 'show the rulers', 'Rulers', 2, 'rulers?'], ['Ctrl+A', 'select everything', 'All', 2, 'select (?:all|everything)'],
    ['B', 'take the brush', 'Brush Tool', 1, 'brush'], ['V', 'take the move tool', 'Move Tool', 1, 'move tool'], ['C', 'take the crop tool', 'Crop Tool', 1, 'crop\\w*'], ['E', 'take the eraser', 'Eraser Tool', 1, 'eraser|rubber'], ['T', 'take the text tool', 'Horizontal Type Tool', 1, 'text tool|type tool'], ['Z', 'take the zoom', 'Zoom Tool', 1, 'zoom tool'],
  ] },
};
PROGRAMS.edge = { name: 'Edge', exe: 'msedge', items: PROGRAMS.chrome.items };

// File Explorer writes the folder into its buttons, 'Refresh "Taxes" (F5)' and 'Back to Taxes (Alt + Left Arrow)': it goes first, so that
// the button is known and the folder is not.
const plain = (name) => String(name || '').replace(/\s*["“][^"”]*["”]/g, '').replace(/^(Back|Forward|Up) to\b.*$/, '$1').replace(/\s*[([][^()[\]]*(?:Ctrl|Alt|Shift|F\d+)[^()[\]]*[)\]]$/i, '').replace(/\t.*$/, '').replace(/[.…]+$/, '').replace(/[&]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

// How long the hands take, from the keystroke-level model that is used for such estimates (Card, Moran and Newell): 1.1 s to
// point at something, 0.2 s to press, 0.4 s for the hand to the mouse and as much back, 0.28 s a key for an average typist.
const POINT = 1.1, PRESS = 0.2, HAND = 0.4, KEY = 0.28;
/** Seconds that the keys save against so many presses, rounded to a tenth. */
function saves(keys, steps = 1) {
  const typed = keys.replace(/\+\+$/, '+plus').split('+').length * KEY;
  return Math.max(0, Math.round((2 * HAND + steps * (POINT + PRESS) - typed) * 10) / 10);
}

const BY = new Map();
for (const [key, p] of Object.entries(PROGRAMS)) {
  p.key = key;
  p.items = p.items.map(([keys, does, names, steps = 1, words = '']) => ({ id: `${key} ${keys}`, program: key, keys, does, steps, saves: saves(keys, steps), names: names.split('|'), words }));
  for (const it of p.items) for (const n of it.names) if (!BY.has(`${key}\n${plain(n)}`)) BY.set(`${key}\n${plain(n)}`, it);
}
const ALL = new Map(Object.values(PROGRAMS).flatMap((p) => p.items.map((i) => [i.id, i])));

/** Which of the programs a window is of, or ''. */
const programOf = (exe = '') => { const e = exe.toLowerCase().replace(/\.exe$/, ''); return Object.keys(PROGRAMS).find((k) => PROGRAMS[k].exe.split('|').includes(e)) || ''; };
/** What has keys of its own, by the name of a button or a menu line, or null. */
const quicker = (program, name) => BY.get(`${program}\n${plain(name)}`) || null;
// What may be left over beside the thing itself. Every other word says that they mean something else: "paste without
// formatting" is not Ctrl+V, "remove a link" is not Ctrl+K, and "print to pdf" is not Ctrl+P. Then the model may know it.
const BESIDE = new Set('a an the my this that these those it its some any i me you we to of for in on at with into and do doing does go going make making get getting put putting insert inserting add adding use using set setting start starting create creating open opening turn turning see seeing show showing look have be is can text word words something things thing one key keys button quickly fast current whole here there document file page sheet selected selection please just new'.split(' '));
/** The way for something said in words: "make text bold", "a new tab". The longest that fits counts, when nothing of weight is left over. */
function asked(program, words) {
  const said = plain(words).replace(/[’]/g, "'"), m = /^(\p{L}{2,}?)ing\b(.*)$/u.exec(said);
  // "Pasting" is asked for like "paste", and "cutting" like "cut".
  for (const s of [said, ...(m ? [m[1], `${m[1]}e`, m[1].replace(/(.)\1$/, '$1')].map((v) => v + m[2]) : [])]) { const it = whole(program, s); if (it) return it; }
  return null;
}
function whole(program, said) {
  let best = null;
  for (const it of PROGRAMS[program]?.items || []) {
    const own = [it.words, it.does.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), ...it.names.map((n) => plain(n).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).filter((n) => n.length > 2)].filter(Boolean);
    const m = new RegExp(`\\b(?:${own.join('|')})\\b`, 'i').exec(said);
    if (!m || m[0].length <= (best?.n || 2)) continue;
    const mine = new Set(it.does.split(' ')), left = `${said.slice(0, m.index)} ${said.slice(m.index + m[0].length)}`.match(/[\p{L}\p{N}']+/gu) || [];
    best = { it: left.every((w) => (BESIDE.has(w) && !(w === 'new' && it.program !== 'chrome' && !/^new|new /.test(it.does))) || mine.has(w)) ? it : null, n: m[0].length };
  }
  return best?.it || null;
}
const byId = (id) => ALL.get(id) || null;

module.exports = { PROGRAMS, programOf, quicker, asked, byId, saves, plain };
