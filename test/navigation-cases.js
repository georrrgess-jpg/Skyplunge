'use strict';
// Closed, non-mutating requests. Addresses and program arguments are checked
// without actually asking Windows to open anything. No credentials or input.
require('./own-home');
const destinations = [
  ['Open the display settings', 'display'],
  ['Open my sound settings', 'sound'],
  ['Open Bluetooth settings', 'bluetooth'],
  ['Show me Windows Update history', 'windowsupdate-history'],
  ['Can you take me to optional updates?', 'windowsupdate-optionalupdates'],
  ['Bring up the advanced options for Windows Update', 'windowsupdate-options'],
  ['Take me to active hours', 'windowsupdate-activehours'],
  ['Show where I can change the refresh rate', 'display-advanced'],
  ['Open advanced display settings', 'display-advanced'],
  ['Go to the graphics settings in Windows', 'display-advancedgraphics'],
  ['Open the default graphics settings', 'display-advancedgraphics-default'],
  ['Show my night light settings', 'nightlight'],
  ['Bring up the Windows volume mixer', 'apps-volume'],
  ['Open all sound devices', 'sound-devices'],
  ['Take me to microphone permissions', 'privacy-microphone'],
  ['Go to camera permissions in Windows', 'privacy-webcam'],
  ['Open the camera settings in Windows', 'camera'],
  ['Open Windows location permissions', 'privacy-location'],
  ['Navigate to my known Wi-Fi networks', 'network-wifisettings'],
  ['Open Ethernet settings', 'network-ethernet'],
  ['Go to advanced network settings', 'network-advancedsettings'],
  ['Take me to the Windows proxy settings', 'network-proxy'],
  ['Show the Windows VPN settings', 'network-vpn'],
  ['Open my mobile hotspot settings', 'network-mobilehotspot'],
  ['Open printers and scanners', 'printers'],
  ['Take me to touchpad settings', 'devices-touchpad'],
  ['Show me where to change my cursor size', 'easeofaccess-mousepointer'],
  ['Open Windows text size settings', 'easeofaccess-display'],
  ['Find the color filters in Windows Settings', 'easeofaccess-colorfilter'],
  ['Open Windows visual effects', 'easeofaccess-visualeffects'],
  ['Show me the Windows Start menu settings', 'personalization-start'],
  ['Take me to taskbar settings', 'taskbar'],
  ['Go to Windows sign-in options', 'signinoptions'],
  ['Open my installed apps', 'appsfeatures'],
  ['Open startup apps', 'startupapps'],
  ['Open optional features', 'optionalfeatures'],
  ['Open Windows default apps', 'defaultapps'],
  ['Show me battery usage', 'batterysaver-usagedetails'],
  ['Bring up Storage Sense settings', 'storagepolicies'],
  ['Go to disks and volumes', 'disksandvolumes'],
  ['Open this PC in File Explorer', 'shell:MyComputerFolder'],
  ['Take me to the Downloads folder', 'shell:Downloads'],
  ['Show Documents in Explorer', 'shell:Personal'],
  ['Open the pictures folder in File Explorer', 'shell:My Pictures'],
  ['Go to the Videos folder', 'shell:My Video'],
  ['Open File Explorer to my Music folder', 'shell:My Music'],
  ['Take me to the Recycle Bin', 'shell:RecycleBinFolder'],
  ['Open File Explorer options', 'Microsoft.FolderOptions'],
  ['Show me the Network and Sharing Center', 'Microsoft.NetworkAndSharingCenter'],
  ['Bring up Control Panel power options', 'Microsoft.PowerOptions'],
];
const rejected = [
  'Do not open my Downloads folder', 'Show me the files', 'Show me my account', 'Where is my Wi-Fi password?',
  'Explain what a proxy is', 'Can you tell me how to change a driver?', 'I wrote “open bluetooth settings”',
  'Bring up the sound settings for Teams', 'Open Settings and turn Bluetooth off', 'Open the wallpaper document',
  'Make a reminder to open the Downloads folder', 'Open my downloads and delete everything', 'Find receipts in Downloads',
  'Show me my battery usage report', 'Go to display settings on the other monitor', 'Open my screen recording',
  'Open my work folder', 'Navigate to Control Panel and change my password', 'Open a shell', 'Open device manager as administrator',
  'Open ms-settings:windowsupdate-action', 'Open the search results for Task Manager', 'Check my location',
  'Show me which settings are best', 'Open C:\\Users\\someone\\Music',
];
if (require.main === module) {
  // A control for this fixed corpus. Count an existing exact route in either
  // local resolver. This is not a live Windows launch or an AI benchmark.
  const { understand } = require('../src/main/pc/phrases');
  const { decide } = require('./corpus/world').brain({ local: require('../src/main/local'), apps: require('../src/main/apps'), quick: require('../src/main/quick'), facts: require('../src/main/facts') });
  let correct = 0;
  for (const [text, key] of destinations) {
    const got = understand(text, 0, { front: 'explorer' });
    const resolved = got?.page || got?.destination?.cmd.at(-1).replace(/^ms-settings:/, '');
    const legacy = { 'shell:Downloads': 'folder downloads', 'shell:My Pictures': 'folder pictures', 'shell:Personal': 'folder documents', 'shell:My Video': 'folder videos', 'shell:My Music': 'folder music', 'shell:RecycleBinFolder': 'open Recycle Bin' };
    if (resolved === key || decide(text) === (legacy[key] || 'settings ' + key)) {
      console.log('Match', text);
      correct++;
    }
  }
  console.log(correct + '/' + destinations.length + ' exact destinations');
}
module.exports = { destinations, rejected };
