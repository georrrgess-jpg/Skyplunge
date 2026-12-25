'use strict';
// What people did on their PCs, as Bob saw it, and the steps somebody else should read. Used by tutorial-steps.test.js.
const S = (title, exe = 'writer') => ({ k: 'screen', id: 1, title, exe });
const C = (name, type = 50000, more = {}) => ({ k: 'click', name, type, ...more });
const X = (text, name, more = {}) => ({ k: 'text', text, field: name && { name, type: 50004 }, ...more });
const K = (...combo) => ({ k: 'key', combo });
const MENU = 50011, ITEM = 50007, TAB = 50019, EDIT = 50004, DROP = 50003, DOC = 50030;

module.exports = [
  ['a menu', [S('Report - Writer'), C('File', MENU), C('Export', MENU), C('Export as PDF…', MENU), C('Save')], ['Choose “File”, then “Export”, then “Export as PDF”', 'Click “Save”']],
  ['a right-click', [S('Documents', 'explorer'), C('Budget.xlsx', ITEM, { how: 'right' }), C('Rename', MENU), X('Budget 2026.xlsx'), K('enter')], ['Right-click “Budget.xlsx” and choose “Rename”', 'Type “Budget 2026.xlsx” and press Enter']],
  ['a drop-down', [S('Print'), C('Paper size', DROP), C('A4', ITEM), C('Print')], ['Choose “A4” under “Paper size”', 'Click “Print”']],
  ['the same box twice', [S('New contact'), C('First name', EDIT), C('First name', EDIT), X('Lena', 'First name'), K('tab'), X('Baumann', 'Last name'), C('Save'), C('Save')], ['Type “Lena” into “First name”', 'Type “Baumann” into “Last name”', 'Click “Save”']],
  ['a box that was only passed', [S('New contact'), C('Company', EDIT), C('First name', EDIT), X('Lena', 'First name')], ['Type “Lena” into “First name”']],
  ['a web address', [S('New tab - Browser', 'chrome'), C('Address and search bar', EDIT), X('https://www.example.com/orders', 'Address and search bar'), K('enter'), C('Sign in', 50005)], ['Go to example.com/orders', 'Click the link “Sign in”']],
  ['words in the address box', [S('New tab - Browser', 'chrome'), K('ctrl', 'l'), X('train to Porto', 'Address and search bar'), K('enter')], ['Search for “train to Porto”']],
  ['a search', [S('Shop', 'chrome'), C('Search', EDIT), X('blue lamp', 'Search'), K('enter')], ['Type “blue lamp” into “Search” and press Enter']],
  ['a key again and again', [S('Slides'), C('Slide 1', ITEM), K('down'), K('down'), K('down'), K('delete')], ['Choose “Slide 1”', 'Press Down three times', 'Press Delete']],
  ['all of it, copied', [S('Notes', 'notepad'), K('ctrl', 'a'), { k: 'copy' }, S('Report - Writer'), C('', DOC), { k: 'paste', text: 'Minutes of Monday' }], ['Select everything and copy it with Ctrl+C', 'Paste “Minutes of Monday”']],
  ['a name with its keys', [S('Editor'), C('&Find and replace\tCtrl+H', MENU), C('Replace all (Alt+A)')], ['Choose “Find and replace”', 'Click “Replace all”']],
  ['a tab, a tick, a button', [S('Settings'), C('Privacy', TAB), C('Send usage data', 50002, { on: true }), C('OK')], ['Open the tab “Privacy”', 'Untick “Send usage data”', 'Click “OK”']],
  ['the start menu', [K('win'), S('Search', 'searchhost'), X('calculator', 'Search box'), K('enter'), S('Calculator', 'calc'), C('Seven')], ['Press the Windows key, type “calculator” and press Enter', 'Click “Seven”']],
  ['a file name in a dialog', [S('Save as'), C('File name:', DROP), X('Spring', 'File name:'), C('Save')], ['Type “Spring” into “File name” and click “Save”']],
  ['a file name in a dialog, Save pressed twice', [S('Save as'), C('File name:', EDIT), X('report', 'File name:'), C('Save'), C('Save')], ['Type “report” into “File name” and click “Save”']],
  ['a sheet', [S('Budget - Excel', 'excel'), C('B2', 50029), X('1200'), K('enter'), X('950'), K('enter')], ['Click “B2”', 'Type “1200” and press Enter', 'Type “950” and press Enter']],
  ['a sign without a name', [S('Photos'), C('\uE74D'), C('Delete')], ['Click here', 'Click “Delete”']],
  ['what they said on the way', [S('Bank', 'chrome'), { k: 'hint', text: 'pick the right month' }, C('Month', DROP), { k: 'hint', text: 'always the last one' }, C('November', ITEM)], ['Choose “November” under “Month”']],
  ['two orders that look alike', [S('Mail', 'chrome'), C('Next page'), C('Next page'), C('Next page')], ['Click “Next page” three times']],
];
