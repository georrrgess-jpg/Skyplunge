'use strict';
// Windows itself and the programs that come with it.

const programs = [
  {
    key: 'windows', exe: ['systemsettings', 'taskmgr', 'startmenuexperiencehost', 'searchhost', 'control'], title: /^(?:Settings|Task Manager|Control Panel)$/i,
    said: /\b(?:windows|pc|computer|system) settings?\b|\bsearch (?:my |the |this )?(?:pc|computer|laptop|windows)\b|\btask manager\b|\b(?:night light|dark mode|wi-?fi|bluetooth|default (?:browser|app)|start-?up apps?|windows update|screen (?:resolution|brightness)|second (?:screen|monitor)|notifications?|clipboard history|virtual desktop|taskbar|wallpaper|uninstall|storage space|disk space|printer|microphone|sound output)\b/i,
    ideas: ['Turn on night light', 'What’s slowing my PC?', 'Free up space'],
    guide: 'Windows. Go straight to a settings page with `open ms-settings:NAME`: display, nightlight, sound, apps-volume, bluetooth, printers, network-wifi, notifications, powersleep, storagesense, appsfeatures (uninstall), defaultapps, startupapps, personalization-background, colors (dark mode), taskbar, mousetouchpad, dateandtime, regionlanguage, windowsupdate, privacy-microphone, about. Keys: win+s search, win+a quick settings, win+v clipboard history, win+shift+s snip, ctrl+shift+esc Task Manager, win+tab all windows.',
    jobs: [
      [/\bsearch (?:my |the |this )?(?:pc|computer|laptop|windows)\b|\b(?:find|where is) (?:a |the |my |that )?(?:program|app|setting)\b/i, 'Search: key win+s, type the program, file or setting, wait for the list, enter opens the first. A document by its name: `file`.'],
      [/\bside by side|\bsnap|\bsplit (?:the )?screen|\bnext to each other|\bhalf\b/i, 'Side by side: `focus` the first, key win+left, then esc if Windows offers others, `focus` the second, key win+right. Thirds and quarters: win+z and a number.'],
      [/\bslow|\bfroz|\bnot responding|\bhang|\bclose .* by force|\bend task|\bmemory|\bcpu\b/i, 'Slow or stuck: key ctrl+shift+esc; Processes, click the CPU or Memory header to sort. End task loses unsaved work: confirm.'],
      [/\bstart-?up|\bstarts? (?:up )?(?:by itself|automatically|with windows)/i, 'Programs at start-up: open ms-settings:startupapps and switch them off by name.'],
      [/\bspace\b|\bstorage|\bclean ?up|\bdisk\b/i, 'Space: open ms-settings:storagesense, Temporary files (confirm before Remove; leave Downloads unticked), and Large or unused files under Cleanup recommendations.'],
      [/\bdark mode|\blight mode|\btheme/i, 'Dark mode: open ms-settings:colors, `set Choose your mode: Dark`.'],
      [/\bwallpaper|\bbackground (?:picture|image)|\bdesktop (?:picture|background)/i, 'Wallpaper: right-click the picture file, Set as desktop background; or open ms-settings:personalization-background, Browse photos.'],
      [/\bwi-?fi|\binternet|\bnetwork|\bairplane/i, 'Wi-Fi: key win+a, the arrow next to the Wi-Fi symbol, the network. The password is for the user to type. Trouble: open ms-settings:network-status.'],
      [/\bbluetooth|\bheadphones|\bpair/i, 'Bluetooth: open ms-settings:bluetooth, press Add device, press Bluetooth, pick it once the device is in pairing mode.'],
      [/\bsound|\bvolume|\bspeakers?|\bmicrophone|\bcan'?t hear/i, 'Sound: open ms-settings:sound for the output and input device, ms-settings:apps-volume for each program. Keys volumeup, volumedown and volumemute.'],
      [/\bresolution|\bsecond (?:screen|monitor)|\bexternal|\bproject|\btext (?:bigger|larger|too small)|\bscal/i, 'Screens: key win+p for duplicate or extend; open ms-settings:display for resolution, order and Scale (size of everything). It asks to keep changes: press Keep changes within 15 seconds.'],
      [/\bdefault (?:browser|app|program)|\bopens? (?:with|in) the wrong/i, 'Default program: open ms-settings:defaultapps, search the program, click it, press Set default or the file type.'],
      [/\buninstall|\bremove (?:the |an )?(?:app|program)/i, 'Uninstalling: open ms-settings:appsfeatures, search it, the … next to it, Uninstall (confirm).'],
      [/\bprint(?:er|ing)\b/i, 'Printer: open ms-settings:printers, click it, Open print queue; remove what is stuck, then Run the troubleshooter.'],
      [/\bupdates?\b/i, 'Updates: open ms-settings:windowsupdate, press Check for updates. Restarting closes everything: confirm.'],
      [/\bnotif|\bdo not disturb|\bfocus\b|\bquiet/i, 'Quiet: open ms-settings:notifications, Do not disturb; single programs can be switched off below.'],
      [/\brecord (?:the |my )?screen|\bscreen record|\bscreen ?shot|\bsnip/i, 'Picture of a part of the screen: key win+shift+s, then drag; it is on the clipboard. Video: open Snipping Tool, press Record, press New.'],
      [/\bvirtual desktop|\banother desktop/i, 'Desktops: ctrl+win+d new, ctrl+win+left or right switches, ctrl+win+f4 closes it and moves its windows over.'],
      [/\btaskbar|\bpin\b|\bstart menu/i, 'Pin: key win, type the program, right-click it, Pin to taskbar. Its look: open ms-settings:taskbar.'],
      [/\bemojis?\b|\bsymbols?\b|\bspecial character/i, 'Emoji and symbols: `type` puts them in directly. Picker: win+. .'],
      [/\block\b|\bsleep\b|\bshut ?down|\brestart|\breboot/i, 'Lock: win+l. Sleep, restart and shut down: key win+x, then u and the choice; unsaved work is lost, so confirm.'],
    ],
  },
  {
    key: 'explorer', exe: ['explorer'], said: /\b(?:file explorer|(?:my|the|this|new|a) folders?|(?:my )?downloads|zip(?: file)?|unzip|desktop files?)\b/i, ideas: ['Find my latest PDF', 'Open my downloads', 'New folder here'],
    guide: 'File Explorer. ctrl+l address bar: type a folder (%USERPROFILE%\\Downloads) and enter. ctrl+f search here, f2 rename, ctrl+shift+n new folder, alt+up goes up, alt+left back, alt+enter properties, ctrl+shift+6 details, enter opens. Typing letters jumps to a name. Open a document by name with `file`. Deleting (delete key) needs a confirm; ctrl+z undoes a move or rename.',
    jobs: [
      [/\bfind|\bsearch|\bwhere (?:is|are)|\blatest|\bbiggest|\blargest|\bbig files/i, 'Searching: ctrl+f, then words such as *.pdf, kind:picture, date:this week, size:>100MB, enter. Newest or biggest first: ctrl+shift+6 and click the Date modified or Size header.'],
      [/\bmove\b|\bcopy\b|\bput .* (?:in|into)|\borgani[sz]e|\bsort (?:out )?my|\btidy/i, 'Moving: select, ctrl+x (or ctrl+c), ctrl+l, the target folder, enter, ctrl+v. Surer than dragging. Say what you will move before a big tidy-up.'],
      [/\brename/i, 'Renaming: f2, the name without its ending, enter; tab goes on to the next file. Many at once: select them, f2, one name: Windows numbers them.'],
      [/\bzip|\bcompress/i, 'Zip: select, right-click, press Compress to, press ZIP file (in Windows 10 Send to, Compressed folder), name, enter.'],
      [/\bunzip|\bextract/i, 'Unzip: right-click the zip, press Extract All, the folder, enter.'],
      [/\bselect|\ball (?:the )?files|\bseveral/i, 'Selecting: ctrl+a all, shift+click up to here, ctrl+click single ones. The bottom left says how many.'],
      [/\bhidden|\bextensions?\b|\bfile endings?/i, 'Hidden files and endings: press View, press Show, tick Hidden items or File name extensions.'],
      [/\bpath\b|\blocation of/i, 'Full path: shift+right-click, Copy as path. The folder: ctrl+l shows it.'],
      [/\bpreview/i, 'Preview: alt+p shows the selected file on the right.'],
      [/\brecycle|\brestore|\bdeleted (?:file|by)|\bget .* back/i, 'Deleted files: ctrl+z right after; otherwise Recycle Bin on the desktop, right-click the file, Restore.'],
      [/\bquick access|\bpin\b|\bfavou?rite/i, 'Keep a folder at hand: right-click it, Pin to Quick access.'],
      [/\busb|\bstick|\bdrive\b|\beject/i, 'USB stick: ctrl+l, This PC, enter. Eject: right-click it, Eject, before it is pulled out.'],
      [/\bshare|\bsend .* file/i, 'Giving a file to a program or website: use its attach button and type the full path in the File name box.'],
    ],
  },
  { key: 'notepad', exe: ['notepad'], said: /\bnotepad\b/i, ideas: ['Tidy up this text', 'Add today’s date', 'Save this'], guide: 'Notepad. Plain text only: use `paste` for anything long, `read` for what is there. ctrl+n new, ctrl+s save, ctrl+shift+s save as, ctrl+h replace, ctrl+g go to a line, f5 writes time and date, ctrl+plus bigger. Notepad brings back unsaved tabs, so check that you are in the right one before typing.' },
  {
    key: 'paint', exe: ['mspaint'], said: /\b(?:ms |microsoft )?paint\b(?! (?:the|my|a)\b)/i, ideas: ['Draw a sun', 'Crop this picture', 'Make it smaller'],
    guide: 'Paint. press the tool by name (Brushes, Fill, Text, Select, Rectangle), then the colour, then draw with `stroke` on the white canvas, or drag for shapes. ctrl+w resize or skew, ctrl+e canvas size, ctrl+z undo, ctrl+n new, f12 save as. Crop, Rotate and Remove background are buttons too. Text: press Text, click the canvas, type, click outside. Look at the picture between the parts of a drawing.',
  },
  { key: 'photos', exe: ['photos', 'microsoft.photos'], title: /(?:^|[-–] )Photos$/i, said: /\bphotos app\b|\b(?:crop|rotate|brighten) (?:this |the |my )?(?:photo|picture)/i, ideas: ['Crop this photo', 'Make it brighter', 'Print this photo'], guide: 'Photos. left and right arrows go through the folder. press Edit: Crop, Adjustment (light and colour), Filter, Markup, Erase; then press Save options, press Save as copy to keep the original. ctrl+r rotates, ctrl+p prints, ctrl+c copies the picture, delete needs a confirm.' },
  { key: 'snip', exe: ['snippingtool'], title: /^Snipping Tool/i, said: /\bsnipping tool\b/i, ideas: ['Copy the text in this', 'Save this picture', 'Record the screen'], guide: 'Snipping Tool. A snip: key win+shift+s, drag over the area; it is on the clipboard. In the window: ctrl+n new, ctrl+s save, ctrl+c copy, press Text actions to pick the words out of the picture. Video: press Record, press New, drag the area, press Start; Stop is in the bar on top.' },
  { key: 'calculator', exe: ['calculatorapp'], title: /^Calculator$/i, said: /\bcalculator\b/i, ideas: ['Convert 5 miles to km', 'What’s 18% of 240?', 'Days until June 1'], guide: 'Calculator. Work a sum out yourself and just say it, unless they want to see it here. Otherwise `type 240*18%=`; esc clears. alt+1 standard, alt+2 scientific, alt+4 programmer. Converters (length, weight, currency) and Date calculation are in the menu at the top left.' },
];

module.exports = { programs };
