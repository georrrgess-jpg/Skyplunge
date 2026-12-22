'use strict';
// Who can be connected and where to find what it takes. The server names come from the
// providers' own help pages: support.google.com/mail/answer/7126229, support.apple.com/102525,
// help.yahoo.com/kb/SLN4075.html, fastmail.help/hc/en-us/articles/1500000278342.

const SIXTEEN = /^[a-z]{16}$/i;

// `pass` is what an app password of theirs looks like. Anything else is likely the user's real password, which Bob does not take.
// `keeps`: the provider files what was sent by itself.
const MAIL = {
  gmail: {
    title: 'Gmail', imap: { host: 'imap.gmail.com', port: 993 }, smtp: { host: 'smtp.gmail.com', port: 465 }, keeps: true, pass: SIXTEEN,
    page: 'https://myaccount.google.com/apppasswords', at: /@(?:gmail|googlemail)\.com$/i,
    steps: ['Open Google’s page for app passwords. It is there once 2-Step Verification is on for your account.', 'Type “Bob” as the name and choose Create.', 'Copy the 16 letters and paste them here.'],
  },
  icloud: {
    title: 'iCloud', imap: { host: 'imap.mail.me.com', port: 993 }, smtp: { host: 'smtp.mail.me.com', port: 587 }, pass: SIXTEEN, short: true, // its reading side usually wants only what is before the @
    page: 'https://account.apple.com/account/manage', at: /@(?:icloud|me|mac)\.com$/i,
    steps: ['Open your Apple account and choose App-Specific Passwords. Two-factor authentication has to be on.', 'Add one called “Bob”.', 'Copy it and paste it here.'],
  },
  yahoo: {
    title: 'Yahoo', imap: { host: 'imap.mail.yahoo.com', port: 993 }, smtp: { host: 'smtp.mail.yahoo.com', port: 465 }, pass: SIXTEEN,
    page: 'https://login.yahoo.com/account/security', at: /@(?:yahoo|ymail|rocketmail)\.[a-z.]+$/i,
    steps: ['Open your Yahoo account security page and choose Generate app password.', 'Type “Bob” as the name.', 'Copy the password and paste it here.'],
  },
  fastmail: {
    title: 'Fastmail', imap: { host: 'imap.fastmail.com', port: 993 }, smtp: { host: 'smtp.fastmail.com', port: 465 },
    page: 'https://app.fastmail.com/settings/security', at: /@fastmail\.[a-z.]+$/i,
    steps: ['Open Fastmail’s settings, then Privacy & Security, and manage your app passwords.', 'Make a new one called “Bob” with access to mail.', 'Copy it and paste it here.'],
  },
  other: {
    title: 'Another provider', page: '',
    steps: ['Look up “IMAP” and “SMTP” in your provider’s help. It names two servers.', 'If they offer app passwords, make one for Bob. He does not take your ordinary password.', 'Enter them here.'],
  },
};
const NO_PASSWORDS = /@(?:outlook|hotmail|live|msn)\.[a-z.]+$/i;

const CALENDARS = {
  google: {
    title: 'Google Calendar', page: 'https://calendar.google.com/calendar/r/settings', from: /(?:^|\.)google\.com$/i,
    steps: ['Open the settings of Google Calendar and choose your calendar on the left, under “Settings for my calendars”.', 'Scroll to “Integrate calendar” and copy the “Secret address in iCal format”.', 'Paste it here. Whoever has it can read your calendar, so keep it to yourself.'],
  },
  outlook: {
    title: 'Outlook', page: 'https://outlook.live.com/calendar/0/options/calendar/SharedCalendars', from: /(?:^|\.)(?:outlook|office|office365)\.com$/i,
    steps: ['Open Outlook’s settings, then Calendar, then Shared calendars.', 'Under “Publish a calendar” choose your calendar and “Can view all details”, then Publish.', 'Copy the ICS link, not the HTML one, and paste it here.'],
  },
  apple: {
    title: 'iCloud Calendar', page: 'https://www.icloud.com/calendar', from: /(?:^|\.)icloud\.com$/i,
    steps: ['Open iCloud Calendar and choose the share icon next to your calendar.', 'Turn on Public Calendar and copy the link. Anyone who has the link can read that calendar.', 'Paste it here.'],
  },
  other: { title: 'Another calendar', page: '', steps: ['Look for “iCal”, “ICS” or “subscribe” in the settings of your calendar.', 'Copy the address and paste it here.'] },
};

// Apps that publish a server for assistants. `docs` is where their maker names the address; without it, nobody has checked it.
const APPS = [
  { name: 'Notion', url: 'https://mcp.notion.com/mcp', docs: 'https://developers.notion.com/guides/mcp/get-started-with-mcp', about: 'Pages and databases' },
  { name: 'Linear', url: 'https://mcp.linear.app/mcp', docs: 'https://linear.app/docs/mcp', about: 'Issues and projects' },
  { name: 'Atlassian', url: 'https://mcp.atlassian.com/v2/mcp', docs: 'https://support.atlassian.com/atlassian-rovo-mcp-server/docs/getting-started-with-the-atlassian-remote-mcp-server/', about: 'Jira and Confluence' },
  { name: 'Todoist', url: 'https://ai.todoist.net/mcp', about: 'Tasks and projects' },
  { name: 'Asana', url: 'https://mcp.asana.com/v2/mcp', about: 'Tasks and projects' },
  { name: 'Canva', url: 'https://mcp.canva.com/mcp', about: 'Designs' },
];

module.exports = { MAIL, CALENDARS, APPS, NO_PASSWORDS };
