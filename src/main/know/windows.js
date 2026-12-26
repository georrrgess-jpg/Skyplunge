'use strict';
// Windows itself and the programs that come with it.
const { settings, FOLDERS, COMMANDS } = require('./ways');

const programs = [
  {
    key: 'windows', exe: ['systemsettings', 'taskmgr', 'startmenuexperiencehost', 'searchhost', 'control'], title: /^(?:Settings|Task Manager|Control Panel)$/i,
    said: /\b(?:windows|pc|computer|system) settings?\b|\bsearch (?:my |the |this )?(?:pc|computer|laptop|windows)\b|\btask manager\b|\b(?:my|the|this) (?:pc|computer|laptop) (?:is|runs|gets|feels|keeps|has|uses|won|does|goes|freezes)|\bon (?:my|this) (?:pc|computer|laptop)\b|\b(?:night light|dark mode|wi-?fi|bluetooth|default (?:browser|app)|start-?up apps?|windows update|screen (?:resolution|brightness)|(?:main|left|right|second|other|external) (?:screen|monitor|display)|make windows|windows (?:to )?(?:use|start|open|show)|with windows|(?:whole|entire) (?:pc|computer|laptop)|notifications?|clipboard history|virtual desktop|taskbar|wallpaper|uninstall|storage space|disk space|printer|microphone|sound output|going to sleep)\b/i,
    ideas: ['Turn on night light', 'What’s slowing my PC?', 'Free up space'],
    guide: 'Windows. Settings pages open by address: `open ms-settings:NAME` (display, sound, bluetooth, appsfeatures, notifications, windowsupdate, about ...); never click through Settings. win+s finds any program or setting. Keys: win+a quick settings, win+v clipboard history, win+tab all windows.',
    jobs: [
      [/\bsearch (?:my |the |this )?(?:pc|computer|laptop|windows)\b|\b(?:find|where is) (?:a |the |my |that )?(?:program|app|setting)\b/i, 'Search: key win+s, type the program, file or setting, wait for the list, enter opens the first. A document by its name: `file`.'],
      [/\bside by side|\bsnap|\bsplit (?:the )?screen|\bnext to each other|\bhalf\b/i, 'Side by side: `arrange split Chrome | Word`; one window: `arrange Word | left third, main`. Never drag a window for this.'],
      [/\bslow|\bfro?ze|\bnot responding|\bhang|\bclose .* by force|\bend task|\bmemory|\bcpu\b|\busing (?:it|everything) up/i, 'Slow or stuck: key ctrl+shift+esc; Processes, click the CPU or Memory header to sort. End task loses unsaved work: confirm.'],
      ...settings(),
      [/\block ?screen|\bsign-?in options|\b(?:windows|new) pin\b|\bfonts? (?:on|in) (?:windows|my)|\bclipboard (?:history|settings?)|\b(?:bigger|larger) text|\bstorage sense|\blocation (?:access|services?)|\bgame mode|\btroubleshoot|\breset (?:this |my )?pc|\bdefender|\bvirus/i, 'More pages, all `open ms-settings:NAME`: lockscreen, signinoptions, fonts, clipboard, easeofaccess-display (text size), multitasking, emailandaccounts, privacy-location, gaming-gamemode, troubleshoot, recovery, windowsdefender.'],
      [/\brecord (?:the |my )?screen|\bscreen record|\bscreen ?shot|\bsnip/i, 'Picture of a part of the screen: key win+shift+s, then drag; it is on the clipboard and under Pictures, Screenshots. Video: key win+shift+r (Windows 11), drag the area, press Start.'],
      [/\bvirtual desktop|\banother desktop/i, 'Desktops: ctrl+win+d new, ctrl+win+left or right switches, ctrl+win+f4 closes it and moves its windows over.'],
      [/\bemojis?\b|\bsymbols?\b|\bspecial character/i, 'Emoji and symbols: `type` puts them in directly; the picker is win+. and needs clicking.'],
      [/\block\b|\bsleep\b|\bshut ?down|\brestart|\breboot/i, 'Lock: win+l. Sleep, restart and shut down: key win+x, then u and the choice; unsaved work is lost, so confirm.'],
      [/\b(?:which|what) (?:windows|version|graphics card|processor)|\b(?:specs?|specifications|serial number|how much (?:ram|memory))\b/i, `About the PC: open ms-settings:about has version, processor and memory. More: key win+r, type ${COMMANDS.system} (or ${COMMANDS.graphics} for the graphics card), enter; they only show.`],
    ],
  },
  {
    key: 'explorer', exe: ['explorer'], said: /\b(?:file explorer|(?:my|the|this|new|a) folders?|(?:my )?downloads|zip(?: file)?|unzip|desktop files?)\b/i, ideas: ['Find my latest PDF', 'Open my downloads', 'New folder here'],
    guide: `File Explorer. ctrl+l address bar: type a folder (%USERPROFILE%\\Documents, ${FOLDERS.downloads}) and enter. Typing letters jumps to a name, enter opens it. Open a document by name with \`file\`. Deleting (delete key) needs a confirm; ctrl+z undoes a move, a rename or a delete.`,
    more: [
      [/\bnew folder|\bown folder|\bfolder (?:called|named|for|of (?:its|their) own)|\b(?:in|into) (?:a|another|separate) folders?|\borgani[sz]e|\btidy|\bsort (?:out )?/i, 'ctrl+shift+n new folder.'],
      [/\b(?:back|up|out of|propert\w+|details|size|date|oldest|newest|older|newer)\b/i, 'alt+up goes up, alt+left back, alt+enter properties, ctrl+shift+6 shows sizes and dates.'],
      [/\bstart-?up folder|\bshortcuts?\b|\bsend to\b/i, `ctrl+l also takes ${FOLDERS.startup}, ${FOLDERS.apps}, ${FOLDERS.sendTo}.`],
    ],
    jobs: [
      [/\bfind|\bsearch|\bwhere (?:is|are)|\blatest|\bbiggest|\blargest|\bbig files|\bwhich\b|\b(?:this|last) (?:week|month)\b|\byesterday\b/i, 'Searching: ctrl+f, then words such as *.pdf, kind:picture, date:this week, size:>100MB, enter. Newest or biggest first: ctrl+shift+6 and click the Date modified or Size header.'],
      [/\bmove\b|\bcopy\b|\bput .* (?:in|into)|\borgani[sz]e|\bsort (?:out )?my|\btidy/i, 'Moving: select, ctrl+x (or ctrl+c), ctrl+l, the target folder, enter, ctrl+v. Surer than dragging. Say what you will move before a big tidy-up.'],
      [/\brename/i, 'Renaming: f2, the name without its ending, enter; tab goes on to the next file. Many at once: select them, f2, one name: Windows numbers them.'],
      [/\bzip|\bcompress/i, 'Zip: select, `menu on NAME > Compress to > ZIP file` (older: Compress to ZIP file; Windows 10: Send to > Compressed (zipped) folder), name, enter.'],
      [/\bunzip|\bextract/i, 'Unzip: `menu on NAME > Extract All`, the folder, enter.'],
      [/\bselect|\ball (?:the )?files|\bseveral/i, 'Selecting: ctrl+a all, shift+click up to here, ctrl+click single ones. The bottom left says how many.'],
      [/\bhidden|\bextensions?\b|\bfile endings?/i, 'Hidden files and endings: `menu View > Show > Hidden items = on`, the same with File name extensions (Windows 10: menu View > Hidden items).'],
      [/\bpath\b|\blocation of/i, 'Full path: `menu on NAME > Copy as path` (Windows 10: shift and right-click). The folder: ctrl+l shows it.'],
      [/\bpreview/i, 'Preview: alt+p shows the selected file on the right.'],
      [/\brecycle|\brestore|\bdeleted (?:file|by)|\bget .* back/i, `Deleted files: ctrl+z right after; otherwise ctrl+l, ${FOLDERS.bin}, enter, right-click the file, Restore.`],
      [/\bquick access|\bpin\b|\bfavou?rite/i, 'Keep a folder at hand: `menu on NAME > Pin to Quick access`.'],
      [/\busb|\bstick|\bdrive\b|\beject/i, 'USB stick: ctrl+l, This PC, enter. Eject: `menu on NAME > Eject`, before it is pulled out.'],
      [/\bshare|\bsend .* file/i, 'Giving a file to a program or website: use its attach button and type the full path in the File name box.'],
    ],
  },
  { key: 'notepad', exe: ['notepad'], said: /\bnotepad\b/i, ideas: ['Tidy up this text', 'Add today’s date', 'Save this'], guide: 'Notepad. Plain text only: use `paste` for anything long, `read` for what is there. ctrl+n new, ctrl+s save, ctrl+shift+s save as, ctrl+h replace, ctrl+g go to a line, f5 writes time and date, ctrl+plus bigger, `menu View > Word wrap = on` (Windows 10: Format). It opens with the tabs of last time, unsaved ones too: check that you are in the right one before typing. In Windows 11 ctrl+n is a new tab.' },
  {
    key: 'paint', exe: ['mspaint'], said: /\b(?:ms |microsoft )?paint\b(?! (?:the|my|a)\b)/i, ideas: ['Draw a sun', 'Crop this picture', 'Make it smaller'],
    guide: 'Paint. A whole picture or a copy of one: `canvas WISH`, which takes tools and exact colours itself. A single line, shape or word: press the tool by name (Brushes, Fill, Text, Select, Rectangle), then the colour, then `stroke X Y X Y ...` on the canvas, or drag. ctrl+w resize or skew, ctrl+e canvas size, ctrl+z undo, ctrl+n new, f12 save as. Crop, Rotate and Remove background are buttons too. Text: press Text, click the canvas, type, click outside.',
  },
  { key: 'photos', exe: ['photos', 'microsoft.photos'], title: /(?:^|[-–] )Photos$/i, said: /\bphotos app\b|\b(?:crop|rotate|brighten) (?:this |the |my )?(?:photo|picture)/i, ideas: ['Crop this photo', 'Make it brighter', 'Print this photo'], guide: 'Photos. left and right arrows go through the folder. press Edit: Crop, Adjustment (light and colour), Filter, Markup, Erase; then press Save options, press Save as copy to keep the original. ctrl+r rotates, ctrl+p prints, ctrl+c copies the picture, delete needs a confirm.' },
  { key: 'snip', exe: ['snippingtool'], title: /^Snipping Tool/i, said: /\bsnipping tool\b/i, ideas: ['Copy the text in this', 'Save this picture', 'Record the screen'], guide: 'Snipping Tool. A snip: key win+shift+s, drag over the area; it is on the clipboard. In the window: ctrl+n new, ctrl+s save, ctrl+c copy, press Text actions to pick the words out of the picture. Video: press Record, press New, drag the area, press Start; Stop is in the bar on top.' },
  { key: 'calculator', exe: ['calculatorapp'], title: /^Calculator$/i, said: /\bcalculator\b/i, ideas: ['Convert 5 miles to km', 'What’s 18% of 240?', 'Days until June 1'], guide: 'Calculator. Work a sum out yourself and just say it, unless they want to see it here. Otherwise `type 240*18%=`; esc clears. alt+1 standard, alt+2 scientific, alt+4 programmer. Converters (length, weight, currency) and Date calculation are in the menu at the top left.' },
];

module.exports = { programs };
