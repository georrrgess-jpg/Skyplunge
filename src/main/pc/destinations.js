'use strict';
// Read-only landing pages. Their addresses are fixed here. Speech is never
// passed to Explorer, Control Panel or a shell as an argument.
// https://learn.microsoft.com/windows/apps/develop/launch/launch-settings
// https://learn.microsoft.com/windows/win32/shell/controlpanel-canonical-names
const pages = new Map(), folders = new Map(), tools = new Map();
const normalized = (s) => s.toLowerCase().replace(/wi[-‑ ]fi/g, 'wifi').replace(/sign[-‑]in/g, 'sign in')
  .replace(/\s*&\s*/g, ' and ').replace(/\s+/g, ' ').trim();

function register(map, item, aliases = '') {
  for (const text of [item.name, ...aliases.split('|')]) if (text) map.set(normalized(text), item);
}
function settings(id, name, aliases = '', scope = 'system', words = []) {
  register(pages, { kind: 'settings', name, scope, cmd: ['explorer.exe', 'ms-settings:' + id], words: [name, ...words] }, aliases);
}

// Shared names ("privacy", "sound") can refer to the front app or website.
// 'explicit' always needs Windows, or a window of Windows Settings in front.
settings('windowsupdate', 'Windows Update', 'windows updates|system updates');
settings('windowsupdate-history', 'Update history', 'windows update history|history of windows updates|installed updates');
settings('windowsupdate-optionalupdates', 'Optional updates', 'optional windows updates|optional driver updates|driver updates');
settings('windowsupdate-options', 'Advanced options', 'advanced options for windows update|windows update advanced options', 'explicit');
settings('windowsupdate-activehours', 'Active hours', 'windows update active hours');
settings('windowsupdate-restartoptions', 'Restart options', 'windows restart options');
settings('delivery-optimization', 'Delivery Optimization', 'delivery optimisation');
settings('backup', 'Windows Backup', 'windows backup and restore');
settings('troubleshoot', 'Troubleshoot', 'windows troubleshooters|troubleshooting', 'explicit');
settings('recovery', 'Recovery', 'system recovery', 'explicit');
settings('activation', 'Activation', 'windows activation', 'explicit');
settings('windowsdefender', 'Windows Security', 'windows defender');
settings('about', 'About', 'about this pc|about my pc|pc specifications|device specifications', 'explicit');

settings('display', 'Display', 'screen|monitor|resolution|screen resolution|display resolution|display scaling|scale and layout|multiple displays', 'shared');
settings('display-advanced', 'Advanced display', 'advanced display information|refresh rate|monitor refresh rate|screen refresh rate|display refresh rate', 'system', ['Choose a refresh rate']);
settings('display-advancedgraphics', 'Graphics', 'graphics preferences|graphics performance', 'shared');
settings('display-advancedgraphics-default', 'Default graphics', 'default graphics settings|graphics default settings');
settings('nightlight', 'Night light', 'blue light filter|nightlight');
settings('sound', 'Sound', 'audio|sound output|sound input|speakers', 'shared');
settings('sound-devices', 'All sound devices', 'manage sound devices|sound devices|audio devices');
settings('sound-defaultinputproperties', 'Default input device', 'default microphone properties|microphone properties', 'system', ['Input settings']);
settings('sound-defaultoutputproperties', 'Default output device', 'default speaker properties|speaker properties', 'system', ['Output settings']);
settings('apps-volume', 'Volume mixer', 'app volume|app volume and device preferences|windows volume mixer');
settings('notifications', 'Notifications', 'notification|do not disturb', 'shared');
settings('powersleep', 'Power & battery', 'power and sleep|battery|screen timeout|sleep timer settings');
settings('batterysaver-usagedetails', 'Battery usage', 'battery use|battery usage by app');
settings('storagesense', 'Storage', 'disk space|storage usage|temporary files', 'shared');
settings('storagepolicies', 'Storage Sense', 'configure storage sense');
settings('storagerecommendations', 'Cleanup recommendations', 'clean up recommendations');
settings('savelocations', 'Where new content is saved', 'save locations|default save locations|default save location');
settings('disksandvolumes', 'Disks & volumes', 'disks and drives|manage disks and volumes');
settings('multitasking', 'Multitasking', 'snap windows|snap layouts|window snapping');
settings('clipboard', 'Clipboard', 'clipboard history settings', 'shared');
settings('remotedesktop', 'Remote Desktop', '', 'shared');

settings('network-status', 'Network & internet', 'network status|internet status|network', 'shared');
settings('network-wifi', 'Wi-Fi', 'wireless network|wireless networks');
settings('network-wifisettings', 'Manage known networks', 'known networks|known wifi networks|saved wifi networks|saved networks|manage known wifi networks');
settings('network-ethernet', 'Ethernet', 'wired network|ethernet connection');
settings('network-advancedsettings', 'Advanced network', 'advanced network settings|network adapters');
settings('network-proxy', 'Proxy', 'network proxy|proxy server', 'shared');
settings('network-vpn', 'VPN', 'vpn connections', 'shared');
settings('network-mobilehotspot', 'Mobile hotspot', 'mobile hot spot|hotspot');
settings('network-airplanemode', 'Airplane mode', 'aeroplane mode|flight mode');
settings('bluetooth', 'Bluetooth', 'bluetooth and devices|bluetooth devices');
settings('connecteddevices', 'Connected devices', 'paired devices');
settings('printers', 'Printers & scanners', 'printer|printers|scanner|scanners');
settings('camera', 'Cameras', 'camera|webcam|camera devices', 'shared');
settings('mousetouchpad', 'Mouse', 'mouse speed|pointer speed|cursor speed');
settings('devices-touchpad', 'Touchpad', 'trackpad');
settings('pen', 'Pen & Windows Ink', 'windows ink|pen and ink');
settings('usb', 'USB', 'usb preferences');
settings('typing', 'Typing', 'text suggestions|autocorrect', 'shared');
settings('keyboard-advanced', 'Advanced keyboard', 'advanced keyboard settings|keyboard layout options');

settings('easeofaccess-display', 'Text size', 'windows text size|font size', 'shared');
settings('easeofaccess-keyboard', 'Keyboard accessibility', 'sticky keys|filter keys|toggle keys|accessibility keyboard', 'system', ['Sticky keys']);
settings('easeofaccess-mousepointer', 'Mouse pointer', 'mouse pointer and touch|mouse pointer size|cursor size|pointer size|pointer color');
settings('easeofaccess-cursor', 'Text cursor', 'text cursor indicator');
settings('easeofaccess-visualeffects', 'Visual effects', 'animation effects|transparency effects');
settings('easeofaccess-highcontrast', 'Contrast themes', 'high contrast');
settings('easeofaccess-colorfilter', 'Color filters', 'colour filters|color filter|colour filter');
settings('easeofaccess-closedcaptioning', 'Captions', 'closed captions|closed captioning', 'shared');
settings('easeofaccess-narrator', 'Narrator', 'narrator settings');
settings('easeofaccess-magnifier', 'Magnifier', 'magnifier settings');
settings('easeofaccess-audio', 'Audio accessibility', 'mono audio');
settings('personalization', 'Personalization', 'personalisation', 'shared');
settings('personalization-background', 'Background', 'desktop wallpaper|desktop background|wallpaper', 'shared');
settings('personalization-start', 'Start', 'start menu|windows start menu', 'explicit');
settings('personalization-start-places', 'Start menu folders', 'folders on start');
settings('personalization-colors', 'Colors', 'colours|accent color|accent colour', 'shared');
settings('lockscreen', 'Lock screen', 'lockscreen');
settings('taskbar', 'Taskbar', 'task bar');
settings('themes', 'Themes', 'theme', 'shared');
settings('fonts', 'Fonts', 'installed fonts', 'shared');
settings('dateandtime', 'Date & time', 'time zone|timezone|clock', 'shared');
settings('regionlanguage', 'Language & region', 'region and language|windows language|keyboard languages');
settings('regionformatting', 'Regional format', 'regional formatting');
settings('signinoptions', 'Sign-in options', 'login options|windows hello|sign in methods|windows sign in', 'shared');
settings('workplace', 'Access work or school', 'work or school accounts|school or work accounts');
settings('otherusers', 'Other users', 'family and other users|other windows users');
settings('emailandaccounts', 'Email & accounts', 'email accounts', 'explicit');
settings('yourinfo', 'Your info', 'account information', 'explicit');
settings('appsfeatures', 'Installed apps', 'apps and features|installed programs|installed applications');
settings('startupapps', 'Startup apps', 'startup programs|start up apps|start up programs');
settings('defaultapps', 'Default apps', 'default programs|default browser|file associations');
settings('optionalfeatures', 'Optional features', 'manage optional features');
settings('autoplay', 'AutoPlay', 'auto play', 'shared');
settings('gaming-gamemode', 'Game Mode', 'windows game mode');
settings('gaming-gamedvr', 'Captures', 'game captures|game recording', 'explicit');
settings('privacy', 'Privacy & security', 'privacy', 'shared');
settings('privacy-microphone', 'Microphone permissions', 'microphone access|microphone privacy|mic permissions|mic access|mic privacy', 'shared', ['Microphone access']);
settings('privacy-webcam', 'Camera permissions', 'camera privacy|camera access|webcam permissions|webcam privacy', 'shared', ['Camera access']);
settings('privacy-location', 'Location permissions', 'location services|location privacy|location access', 'shared', ['Location services']);
settings('privacy-feedback', 'Diagnostics & feedback', 'diagnostic data');
settings('privacy-broadfilesystemaccess', 'File system permissions', 'file system access', 'system', ['File system access']);

for (const [name, address, aliases] of [
  ['Downloads', 'Downloads'], ['Documents', 'Personal', 'my documents'], ['Pictures', 'My Pictures', 'photos'],
  ['Music', 'My Music'], ['Videos', 'My Video'], ['Desktop', 'Desktop'],
  ['This PC', 'MyComputerFolder', 'my computer|local drives|drives'], ['Recycle Bin', 'RecycleBinFolder', 'recycling bin'],
]) register(folders, { kind: 'explorer', name, words: [name], cmd: ['explorer.exe', 'shell:' + address] }, aliases);

for (const [name, canonical, aliases] of [
  ['File Explorer Options', 'FolderOptions', 'folder options|windows explorer options|file explorer preferences'],
  ['Network and Sharing Center', 'NetworkAndSharingCenter', 'network and sharing centre'],
  ['Power Options', 'PowerOptions', 'power plans'], ['Mouse Properties', 'Mouse', 'mouse properties panel'],
  ['Programs and Features', 'ProgramsAndFeatures'], ['Indexing Options', 'IndexingOptions'],
]) register(tools, { kind: 'panel', name, cmd: ['control.exe', '/name', 'Microsoft.' + canonical] }, aliases);

const shell = /^(?:|explorer|systemsettings|applicationframehost|taskmgr|dwm|shellexperiencehost|searchhost)$/i;
const context = /^(?:chrome|msedge|firefox|brave|vivaldi|opera|arc|iexplore)$/i;
const command = /^(?:open(?: up)?|go to|go straight to|take me (?:straight |directly )?to|bring up|show(?: me)?|navigate to|pull up|get me to|where (?:is|are)|find|show(?: me)? where (?:i can|to) (?:change|adjust|manage|check)) (.+)$/;

function destination(text, { front = '', browser } = {}) {
  if (typeof text !== 'string' || text.length > 110) return;
  const s = normalized(text).replace(/[.?!]+$/, '').replace(/^(?:(?:can|could|would) you )?(?:please )?/, '').replace(/(?:,? please| for me)$/, '');
  let q = command.exec(s)?.[1];
  if (!q) return;
  q = q.replace(/^where (?:i can|to) (?:change|adjust|manage|check) /, '');
  const inExplorer = /^(?:the )?(?:windows |file )?explorer (?:to|at|in) | in (?:the )?(?:windows |file )?explorer$/.test(q);
  const folder = q.replace(/^(?:the )?(?:windows |file )?explorer (?:to|at|in) | in (?:the )?(?:windows |file )?explorer$/g, '')
    .replace(/^(?:the|my) (?!computer$)/, '').replace(/ folder$/, '');
  const inFolder = inExplorer || / folder$/.test(q);
  if (inExplorer && !folders.has(folder)) return;
  if (folders.has(folder) && (inFolder || /^(?:this pc|my computer|local drives|recycl(?:e|ing) bin)$/.test(folder))) return folders.get(folder);
  if (inFolder) return;
  const panel = tools.get(q.replace(/^(?:the |my )?(?:control panel (?:>|→) ?|control panel )?/, ''));
  if (panel) return panel;
  const explicit = /\b(?:windows|computer|this pc|my pc|system settings|pc settings|desktop|control panel)\b/i.test(q) ||
    /^(?:systemsettings|applicationframehost)$/i.test(front);
  const hasSetting = /\b(?:settings?|preferences|options)\b/.test(q);
  const bare = q.replace(/^(?:the |my )?/, '').replace(/ (?:in|on) (?:the |my |this )?(?:windows(?: settings)?|pc|computer)$/, '')
    .replace(/^(?:windows |system |pc )?settings (?:for |>|→) ?(?:the |my )?/, '').replace(/ (?:page|screen|menu)$/, (m) => q.endsWith('start menu') ? m : '');
  const simple = bare.replace(/^windows /, '').replace(/ (?:settings?|preferences|options)$/, '');
  const item = pages.get(bare) || pages.get(bare.replace(/^windows /, '')) || pages.get(bare.replace(/ (?:settings?|preferences)$/, '')) || pages.get(simple);
  if (!item || (!explicit && /^find /.test(s) && !hasSetting)) return;
  if (!explicit && item.scope === 'explicit' && !(item.cmd[1] === 'ms-settings:personalization-start' && hasSetting)) return;
  if (!explicit && item.scope === 'shared' && (!shell.test(front) || browser || context.test(front))) return;
  // Avoid shadowing a file, app or website, including a request to start
  // Magnifier, Narrator, Music, the Camera app or the Windows Start menu.
  if (!hasSetting && /^(?:start|start menu|camera|webcam|magnifier|narrator|remote desktop|clipboard|background|mouse|keyboard|fonts|typing|sound|display|screen|audio|apps|proxy|themes|theme|battery|location|vpn|printers?|captions|power|clock|privacy|graphics|notifications|storage|colors|colours|troubleshoot|recovery)$/i.test(simple)) return;
  return item;
}

const byAddress = new Map([...new Set(pages.values())].map((page) => [page.cmd[1], page]));
module.exports = { destination, pages, folders, tools, byAddress };
