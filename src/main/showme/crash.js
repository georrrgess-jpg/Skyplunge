'use strict';
// Hand-led instructions only. No automated interaction with elevated windows, UAC or
// System Restore. The person stays in control even if Bob cannot see that desktop.
const guides = {
  restore: ['Create a restore point', 'Open Start and type “Create a restore point”.',
    'Choose the matching Control Panel result. If Windows asks, an administrator must continue.',
    'On System Protection, look for On beside the system drive. If it’s off, stop here.',
    'Choose Create, name the point “Before PC Doctor”, then choose Create again and wait for confirmation.'],
  access: ['Check a restricted log', 'Ask an administrator to open Start and search for Event Viewer.',
    'They can choose Run as administrator and complete the Windows prompt themselves.',
    'Under Windows Logs, open System for restarts or Application for an app crash.',
    'Look at the time and event ID. Keep dump files and report contents private.'],
  memory: ['Check memory pressure', 'Save your work before you close anything.',
    'Press Ctrl + Shift + Esc. Open Performance, then Memory.',
    'Look at Committed. When the first number nears the second, Windows is running short of memory.',
    'Check Processes for apps you recognize, then close an unused one through its own menu.'],
  driver: ['Review a device change', 'Search Start for Device Manager and open it.',
    'Choose the affected device and open Properties. On the Driver tab, note the version.',
    'Compare it with the device manufacturer’s support information. A recent date alone does not prove a fault.',
    'An administrator may be needed to change a driver. Leave it alone until you have a backup.'],
  app: ['Check the app', 'Save open work, then start the app without reopening the affected file.',
    'Check Help or About for updates from the publisher. For Store apps, check Library in Microsoft Store.',
    'If the same file triggers the crash again, keep the original and try a new copy.'],
  restart: ['Compare earlier failures', 'Open Start, type “View reliability history” and choose the matching result.',
    'Select the day of the failure and look for a red cross.',
    'Choose View technical details and compare the module and exception code with this page.'],
  heat: ['Let the PC cool', 'If the PC is unusually hot, shut it down safely and let it cool.',
    'Make sure its vents are clear and use a firm, flat surface.',
    'If overheating continues, back up important files when safe and consult the manufacturer.'],
  backup: ['Protect your files first', 'Back up irreplaceable files to a separate trusted device or location.',
    'Open copies from the backup to check them. Avoid further testing on an unstable drive.',
    'Contact your PC or drive manufacturer for hardware diagnostics. A restore point cannot replace a backup.'],
};
function guide(id) {
  if (!Object.hasOwn(guides, id)) throw Error('Choose a guide on this page.');
  const [title, ...steps] = guides[id];
  return { title, steps };
}
module.exports = { guide };
