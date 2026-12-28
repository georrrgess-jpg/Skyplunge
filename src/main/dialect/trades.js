'use strict';
// Words of an office or a trade that a transcriber writes down wrong, a few for each program: "accrual" comes back as "a
// cruel", "redline" as "red line". It is told to expect those of the program that is in front, see hearing.js, and only then.

const TRADES = [
  [/\bexcel\b|\bgoogle sheets\b|\blibreoffice calc\b/i, ['pivot table', 'VLOOKUP', 'XLOOKUP', 'SUMIFS', 'P&L', 'EBITDA', 'YTD', 'accrual']],
  [/\b(?:quickbooks|xero|sage|netsuite|freshbooks|wave|sap)\b/i, ['AR', 'AP', 'accrual', 'EBITDA', 'reconcile', 'PO', 'GST', 'write-off']],
  [/\b(?:clio|westlaw|lexis|mycase|practicepanther|docusign)\b/i, ['redline', 'NDA', 'indemnity', 'affidavit', 'subpoena', 'retainer', 'tort', 'lien']],
  [/\b(?:word|google docs)\b/i, ['redline', 'tracked changes', 'SOP', 'NDA', 'boilerplate', 'addendum', 'addenda', 'footnote']],
  [/\b(?:outlook|gmail|thunderbird|teams|slack)\b/i, ['EOD', 'COB', 'ETA', 'OOO', 'FYI', 'RSVP', 'cc', 'bcc']],
  [/\b(?:powerpoint|google slides|keynote)\b/i, ['KPI', 'OKR', 'SmartArt', 'Morph', 'slide master', 'ROI', 'QBR', 'agenda']],
  [/\b(?:visual studio|vs code|github|gitlab|terminal|powershell|intellij|pycharm)\b/i, ['npm', 'regex', 'JSON', 'repo', 'pull request', 'merge conflict', 'linter', 'refactor']],
  [/\b(?:photoshop|illustrator|indesign|figma|affinity|lightroom)\b/i, ['kerning', 'CMYK', 'marquee', 'layer mask', 'PSD', 'bleed', 'Bézier', 'dodge and burn']],
  [/\b(?:epic|cerner|athenahealth|emis|systmone|meditech)\b/i, ['BP', 'triage', 'dyspnea', 'metoprolol', 'discharge summary', 'obs', 'q.i.d.', 'PRN']],
  [/\b(?:autocad|revit|sketchup|solidworks|fusion|buildertrend|procore)\b/i, ['RFI', 'punch list', 'snag list', 'rebar', 'joist', 'soffit', 'takeoff', 'change order']],
  [/\b(?:jira|asana|trello|monday\.com|smartsheet|microsoft project)\b/i, ['sprint', 'backlog', 'epic', 'KPI', 'milestone', 'stand-up', 'RACI', 'blocker']],
];
/** @param title of the window in front  @returns the words, at most eight */
const expects = (title = '') => TRADES.find(([re]) => re.test(String(title).split(/\s[-–—|]\s/).slice(-2).join(' ')))?.[1] || [];

module.exports = { expects, TRADES };
