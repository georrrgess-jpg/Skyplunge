'use strict';
// The ways that need no clicking: addresses of settings pages and folders, commands that only show
// something, and web addresses that open a draft or a search at once. The guides take them from here.
// Pages and folders as Microsoft lists them (learn.microsoft.com, "Launch Windows Settings").

// Settings pages: name in the address, what is asked for, and what to do there. `10`: other words in Windows 10.
const SETTINGS = {
  storage: ['storagesense', /\bspace\b|\bstorage|\bclean ?up|\b(?:disk|drive) (?:is |almost |nearly )*full\b/i, 'Space: PAGE, Temporary files (confirm before Remove; leave Downloads unticked). Windows 11: also ms-settings:storagerecommendations for large and unused files.'],
  startup: ['startupapps', /\bstart-?up|\bboot(?:s|ing)? up|\btakes? (?:ages|forever|(?:so |very |too )?long) to (?:start|boot)|\bstart(?:s|ing)? (?:up )?(?:every time |always )?(?:by itself|automatically|(?:up )?with windows)/i, 'Programs at start-up: PAGE and switch them off by name.'],
  dark: ['colors', /\bdark mode|\blight mode|\baccent colou?r/i, 'Dark mode: PAGE, `set Choose your mode: Dark` (Windows 10: Choose your color).'],
  background: ['personalization-background', /\bwallpaper|\bbackground (?:picture|image)|\bdesktop (?:picture|background)|\b(?:as|behind) (?:my |the )?(?:background|everything)\b/i, 'Wallpaper: right-click the picture file, Set as desktop background; or PAGE, Browse photos.'],
  night: ['nightlight', /\bnight ?light|\bblue light|\bwarmer (?:screen|colou?rs?)/i, 'Night light: PAGE, press Turn on now; Schedule night light does it every evening.'],
  bluetooth: ['bluetooth', /\bbluetooth|\bheadphones|\bearbuds|\bpair(?:ing)?\b/i, 'Bluetooth: PAGE, press Add device, press Bluetooth, pick it once the device is in pairing mode.'],
  sound: ['sound', /\bsound|\bvolume|\bspeakers?|\bmicrophone|\bmic\b|\bcan'?t hear/i, 'Sound: PAGE has the output and input device, ms-settings:apps-volume each program. Keys volumeup, volumedown and volumemute. A dead microphone: ms-settings:privacy-microphone.'],
  screens: ['display', /\bresolution|\b(?:second|main|left|right|other|external) (?:screen|monitor|display)|\bproject(?:or)?\b|\btext (?:bigger|larger|too small)|\bscal(?:e|ing)\b|\beverything (?:bigger|smaller)|\bbrightness/i, 'Screens: key win+p duplicates or extends. PAGE has resolution, Scale and order; for the main one click its number, tick Make this my main display. When it asks, press Keep changes within 15 seconds.'],
  defaults: ['defaultapps', /\bdefault (?:browser|app|program|mail)|\bopens? (?:with|in) the wrong/i, 'Default program: PAGE, search the program, click it, press Set default (Windows 10: choose it under Web browser, Email ...).'],
  uninstall: ['appsfeatures', /\buninstall|\bremove (?:the |an |this |that )?(?:app|program)\b/i, 'Uninstalling: PAGE, search it, the … next to it (Windows 10: click it), Uninstall (confirm).'],
  printer: ['printers', /\bprint(?:er|ing)\b|\bscanner/i, 'Printer: PAGE, click it, Open print queue, cancel what is stuck. Still nothing: switch it off and on, then Add device.'],
  updates: ['windowsupdate', /\bwindows updates?\b|\bupdates? (?:windows|my (?:pc|computer|laptop))|\bcheck for updates/i, 'Updates: PAGE, press Check for updates. Restarting closes everything: confirm.'],
  quiet: ['notifications', /\bnotif|\bdo not disturb|\bfocus (?:mode|assist)|\bquiet\b|\bpop-?ups? (?:from|in the corner)/i, 'Quiet: PAGE, Do not disturb (Windows 10: ms-settings:quiethours, Focus assist); single programs are switched off below.'],
  power: ['powersleep', /\bscreen (?:turns?|goes|switches) off|\b(?:goes|going) to sleep|\bpower (?:plan|mode|saving)|\bbattery|\b(?:laptop|computer) (?:is |keeps )?(?:dying|dies)\b/i, 'Power: PAGE sets when screen and PC sleep; ms-settings:batterysaver shows what uses the battery (laptops).'],
  clock: ['dateandtime', /\btime ?zone|\bclock\b.*\b(?:wrong|change|set)|\b24.hour/i, 'Clock: PAGE, Set time zone automatically or `set Time zone: ...`; how dates look: ms-settings:regionformatting.'],
  language: ['regionlanguage', /\b(?:windows|display|keyboard) (?:language|layout)|\bkeyboard (?:to|in) \w+|\btype in (?:arabic|chinese|dutch|french|german|greek|hebrew|hindi|italian|japanese|korean|polish|portuguese|russian|spanish|swedish|turkish|ukrainian)\b/i, 'Language: PAGE, press Add a language; a keyboard sits under the … of the language, Language options. win+space changes between keyboards.'],
  mouse: ['mousetouchpad', /\b(?:mouse|cursor|pointer|touch ?pad|scroll\w*)\b.*\b(?:too|speed|slow|slower|fast|faster|size|direction|bigger)\b/i, 'Mouse: PAGE has speed and scrolling; ms-settings:devices-touchpad the touchpad, ms-settings:easeofaccess-mousepointer the size.'],
  taskbar: ['taskbar', /\btaskbar|\bpin\b|\bstart menu/i, 'Pin: key win, type the program, right-click it, Pin to taskbar. How the bar looks: PAGE.'],
  wifi: ['network-wifi', /\bwi-?fi|\binternet|\bnetwork|\bairplane|\bvpn\b|\bhotspot/i, 'Wi-Fi: key win+a, the arrow next to the Wi-Fi symbol, the network. The password is for the user to type. Also ms-settings:network-wifi, network-status, network-vpn, network-mobilehotspot.'],
  camera: ['privacy-webcam', /\b(?:camera|webcam)\b.*\b(?:not|doesn|won|black|allow|work)/i, 'Camera: PAGE must allow it, for the program as well; then close other programs that use it.'],
};
const page = (name) => `open ms-settings:${SETTINGS[name][0]}`;
/** The lines about settings pages as recipes: [when, text] */
const settings = () => Object.keys(SETTINGS).map((k) => [SETTINGS[k][1], SETTINGS[k][2].replace('PAGE', page(k))]);

// Folders by name, for the address bar of File Explorer (ctrl+l) or win+r: `open` takes no such address.
const FOLDERS = { downloads: 'shell:Downloads', documents: 'shell:Personal', startup: 'shell:Startup', bin: 'shell:RecycleBinFolder', apps: 'shell:AppsFolder', sendTo: 'shell:SendTo', screenshots: 'shell:Screenshots', fonts: 'shell:Fonts' };

// For win+r. They show something and change nothing by themselves.
const COMMANDS = { system: 'msinfo32', graphics: 'dxdiag', devices: 'devmgmt.msc', disks: 'cleanmgr', programs: 'appwiz.cpl', version: 'winver' };

// Web addresses. Capital words are to be filled in, URL-encoded.
const WEB = {
  gmail: 'https://mail.google.com/mail/u/0/',
  gmailDraft: 'https://mail.google.com/mail/?view=cm&fs=1&to=ADDRESS&su=SUBJECT&body=TEXT',
  gmailSearch: 'https://mail.google.com/mail/u/0/#search/WORDS',
  gmailSettings: 'https://mail.google.com/mail/u/0/#settings/general',
  googleEvent: 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=TITLE&dates=20260131T140000/20260131T150000&location=PLACE&add=EMAIL',
  outlookDraft: 'https://outlook.office.com/mail/deeplink/compose?to=ADDRESS&subject=SUBJECT&body=TEXT',
  outlookEvent: 'https://outlook.office.com/calendar/deeplink/compose?subject=TITLE&startdt=2026-01-31T14:00:00&enddt=2026-01-31T15:00:00&location=PLACE&body=TEXT',
  teamsChat: 'https://teams.microsoft.com/l/chat/0/0?users=EMAIL',
  teamsMeeting: 'https://teams.microsoft.com/l/meeting/new?subject=TITLE&startTime=2026-01-31T14:00:00%2B01:00&endTime=2026-01-31T15:00:00%2B01:00&attendees=EMAIL,EMAIL',
  drive: 'https://drive.google.com/drive/',
  driveSearch: 'https://drive.google.com/drive/search?q=WORDS',
  whatsapp: 'https://wa.me/NUMBER?text=TEXT',
  route: 'https://www.google.com/maps/dir/?api=1&origin=A&destination=B&travelmode=driving',
  place: 'https://www.google.com/maps/search/?api=1&query=WORDS',
  flights: 'https://www.google.com/travel/flights?q=flights from A to B on 2026-05-03 returning 2026-05-10',
  hotels: 'https://www.google.com/travel/search?q=hotels in B',
  youtube: 'https://www.youtube.com/results?search_query=WORDS',
  spotify: 'https://open.spotify.com/search/WORDS',
  steam: 'https://store.steampowered.com/search/?term=WORDS',
  canva: 'https://www.canva.com/templates/?query=WORDS',
  post: 'https://x.com/intent/post?text=TEXT',
};

module.exports = { SETTINGS, FOLDERS, COMMANDS, WEB, page, settings };
