'use strict';
// Desktop sign-ins. connections.accounts(who) gives each account its own pass.
// Background work checks pass.has(right). A task uses await pass.ensure(right, reason)
// or pass.request(url, { right, reason }). Only known rights can reach the browser.
const { Trouble } = require('./net');

const GOOGLE = 'https://www.googleapis.com/auth/';
const IDENTITY = { google: ['openid', 'email'], drive: ['openid', 'email'], microsoft: ['offline_access', 'User.Read'] };
const FIRST = { google: ['calendarRead'], drive: ['driveFile'], microsoft: ['calendarRead'] };

// The provider's smallest grant sometimes covers more than the requested action.
// Each row names that grant, what to show in Connections, and any rights it includes.
const GRANTS = {
  google: {
    'calendar.calendarlist.readonly': ['See which calendars you use'],
    'calendar.events.readonly': ['Read calendar events', 'calendarRead'],
    'calendar.events': ['Read, create, change and delete events', 'calendarRead', 'calendarWrite'],
    'gmail.readonly': ['Read mail', 'mailRead', 'mailList'],
    'gmail.send': ['Send mail', 'mailSend'],
    'gmail.compose': ['Manage drafts and send mail', 'mailDraft', 'mailSend'],
    'gmail.modify': ['Read, send and organize mail and manage drafts', 'mailModify', 'mailRead', 'mailList', 'mailDraft', 'mailSend'],
  },
  // Separate standard client for the interactive Drive page. Neither side
  // can request the permissions of the other, even for the same person.
  drive: {
    'drive.file': ['Create files and edit files you choose in Drive', 'driveFile'],
    'drive.metadata.readonly': ['Search names and details across Drive', 'driveMetadata'],
  },
  microsoft: {
    'Calendars.Read': ['Read calendar events', 'calendarRead'],
    'Calendars.ReadWrite': ['Read, create, change and delete events', 'calendarRead', 'calendarWrite'],
    'Mail.ReadBasic': ['See mail headers', 'mailList'],
    'Mail.Read': ['Read mail', 'mailRead', 'mailList'],
    'Mail.Send': ['Send mail', 'mailSend'],
    'Mail.ReadWrite': ['Read and organize mail and manage drafts', 'mailModify', 'mailRead', 'mailList', 'mailDraft'],
  },
};

const REASONS = {
  calendarRead: 'I need to read your calendars to find the events you asked about.',
  calendarWrite: 'I need permission to change calendar events to make this update.',
  mailList: 'I need the senders and subjects of your messages to check your inbox.',
  mailRead: 'I need permission to read mail to find the messages you asked about.',
  mailSend: 'I need permission to send this message from your account.',
  mailDraft: 'I need permission to manage drafts to save this message.',
  mailModify: 'I need permission to organize your mail to move these messages.',
  driveFile: 'I need access to the files you choose to work on them in Drive.',
  driveMetadata: 'I need permission to search file names and details beyond the files you picked.',
};

function names(who, scope) {
  const list = new Set(String(scope || '').split(/\s+/).map((s) => who !== 'microsoft'
    ? (s.startsWith(GOOGLE) ? s.slice(GOOGLE.length) : '')
    : s.replace(/^https:\/\/graph\.microsoft\.com\//i, '').toLowerCase()));
  return Object.keys(GRANTS[who]).filter((k) => list.has(who !== 'microsoft' ? k : k.toLowerCase()));
}

function grant(who, right) {
  const key = Object.keys(GRANTS[who]).filter((k) => GRANTS[who][k].slice(1).includes(right))
    .sort((a, b) => GRANTS[who][a].length - GRANTS[who][b].length)[0];
  if (!key) throw new Trouble('That permission is not available for this account.', 'refused');
  return key;
}

function granted(who, scope) {
  const keys = names(who, scope);
  const rights = new Set(keys.flatMap((k) => GRANTS[who][k].slice(1)));
  // Google needs both to list events across the user's enabled calendars.
  if (who === 'google' && !keys.includes('calendar.calendarlist.readonly')) rights.delete('calendarRead');
  return [...rights];
}

// An installed Google client cannot use include_granted_scopes. Ask again for
// the known grants plus the one needed now, omitting redundant narrower grants.
function minimal(who, keys) {
  return [...keys].filter((key) => {
    const rights = GRANTS[who][key].slice(1);
    return !rights.length || ![...keys].some((other) => other !== key && rights.every((right) => GRANTS[who][other].includes(right)));
  });
}

function requested(who, current = '', add = FIRST[who]) {
  const keys = new Set(names(who, current));
  for (const right of add) {
    if (who === 'google' && right === 'calendarRead') keys.add('calendar.calendarlist.readonly');
    keys.add(grant(who, right));
  }
  return [...IDENTITY[who], ...minimal(who, keys).map((s) => who !== 'microsoft' ? GOOGLE + s : s)].join(' ');
}

const labels = (who, scope) => minimal(who, names(who, scope)).map((key) => GRANTS[who][key][0]);

function question({ kind, address, name }, right, reason) {
  const [access] = GRANTS[kind][grant(kind, right)];
  return `${reason || REASONS[right]} Open ${name} for ${address} to allow “${access}”?`;
}

module.exports = { granted, labels, requested, question };
