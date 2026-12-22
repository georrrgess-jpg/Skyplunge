'use strict';
// Realistic jobs on a pretend computer that reacts: pages with buttons and boxes,
// things that come up uninvited, buttons that are not where one expects them. The
// same work is done with the lines the model could write for 2.0 (`before`) and
// with those it can write now (`now`), and at the end the computer has to be in
// the same state. cost-bench.js prices them; brain.test.js counts the replies.
const { sleep } = require('./rig');
const { Outline } = require('../src/main/outline');

const WHOLE = [[0, 0, 1, 1]], MIDDLE = [[0.3, 0.25, 0.4, 0.4]], LINE = [[0.3, 0.4, 0.35, 0.06]];

/**
 * @param screens { name: { title, exe, url, text, buttons: { label: 'screen' | (d) => {} }, fields: [names], keys: { combo: ... }, over: 'box' } }
 *        `over` names a screen that lies on top the first time this one is shown, `changes` which part of the picture is new
 * @param paint tells the camera what changed
 */
function desktop(r, screens, { start, paint = () => {}, ms = 15 }) {
  const d = { at: '', went: [], did: [], values: {}, focus: null, seen: new Set() };
  const spots = () => {
    const s = screens[d.top || d.at];
    return [
      ...Object.keys(s.buttons || {}).map((name, i) => ({ type: s.links ? 50005 : 50000, name, x: 120 + (i % 6) * 180, y: 120 + Math.floor(i / 6) * 50, w: 140, h: 30 })),
      ...(s.fields || []).map((name, i) => ({ type: 50004, name, x: 400, y: 330 + i * 40, w: 260, h: 28, value: d.values[name] || '' })),
    ].map((i) => (d.top ? { ...i, front: 1 } : i));
  };
  const put = (name) => {
    const s = screens[name];
    if (!s) throw new Error(`no screen called ${name}`);
    if (s.box) d.top = name;
    else [d.at, d.top] = [name, ''];
    d.went.push(name);
    d.focus = null;
    if (s.over && !d.seen.has(name)) (d.top = s.over), d.seen.add(name);
    const { title, exe = 'chrome' } = screens[d.at];
    r.input.windows = [{ id: screens[d.at].id || 1, title, exe, front: true }];
    r.input.title = title;
    paint(s.changes || (s.box ? MIDDLE : WHOLE));
  };
  const go = async (to) => {
    if (typeof to === 'function') return void (await to(d));
    if (to) setTimeout(() => put(to), ms);
  };
  /** Takes away what lies on top. */
  d.close = () => ((d.top = ''), paint(MIDDLE));
  d.put = put;
  d.mark = (what, changes = LINE) => (d.did.push(what), paint(changes));

  r.uia.outline = async (hwnd) => {
    const o = new Outline(spots(), { hwnd, box: { x: 0, y: 0, width: 1280, height: 720, scale: 1 } });
    o.at = Date.now();
    return (r.uia.seen = o);
  };
  r.uia.find = async () => null;
  r.uia.sees = async (_w, names) => names.some((n) => words().toLowerCase().includes(n.toLowerCase()));
  r.uia.text = async () => screens[d.at].text || words();
  const words = () => [screens[d.at].title, d.top ? '' : screens[d.at].text || '', d.top ? screens[d.top].text || '' : '', ...spots().map((s) => s.name)].join('\n');
  r.uia.focused = async () => (d.focus ? { ...d.focus, value: d.values[d.focus.name] || '' } : { name: 'page', type: 50030 });
  r.input.click = async (x, y) => {
    const hit = spots().find((s) => Math.abs(s.x - x) < s.w / 2 && Math.abs(s.y - y) < s.h / 2);
    if (!hit) return;
    if (hit.type === 50004) return void (d.focus = hit);
    await go(screens[d.top || d.at].buttons[hit.name]);
  };
  r.input.type = async (s) => {
    if (d.focus) (d.values[d.focus.name] = (d.all ? '' : d.values[d.focus.name] || '') + s), (d.all = false);
    else d.did.push(`typed ${s.trim()}`);
    paint(LINE);
    if (/\n$/.test(s)) await go(screens[d.top || d.at].keys?.enter);
  };
  r.input.combo = async (k) => {
    const keys = k.join('+');
    if (keys === 'ctrl+a') d.all = true;
    if (keys === 'ctrl+v') {
      const text = await r.agent.clip.clipboard?.readText?.().catch(() => '');
      d.did.push(`pasted ${(text ?? '').slice(0, 24)}`);
      paint([[0.2, 0.2, 0.6, 0.6]]);
    }
    const act = screens[d.top || d.at].keys?.[keys];
    if (act) await go(act);
  };
  r.agent.openUrl = async (u) => {
    const hit = Object.entries(screens).find(([, s]) => s.url && u.includes(s.url));
    if (!hit) throw new Error(`nothing at ${u}`);
    await go(hit[0]);
  };
  r.agent.browsers.launch = async () => null;
  put(start);
  return d;
}

// --- the jobs --------------------------------------------------------------------------------
const FILLER = 'Home Shop Offers Journal About us Contact Help Sign in Basket. Free returns within thirty days on all orders. '
  + 'Our team picks every item by hand and tests it for a week before it goes on sale. ';
/** A shop's page: about 6,000 letters, with the two facts that matter somewhere in it. */
const shop = (price, days) => `${Array(14).fill(FILLER).join('\n')}\nWH-900 headphones\nPrice: $${price}\nIn stock\nDelivery: ${days} days\n${Array(14).fill(FILLER).join('\n')}`;
const letter = (i) => `Application ${i + 1} of 12\n${['Anna', 'Ben', 'Cleo', 'Dan'][i % 4]} writes: I have worked ${i % 5} years in a kitchen and can start on Monday. ${'I like working with people and I am never late. '.repeat(6)}`;

const jobs = {
  settings: {
    title: 'Open the settings of a program', ask: 'open the settings of this program', start: 'app',
    screens: { app: { title: 'Sketchpad', exe: 'sketchpad', keys: { 'ctrl+,': 'settings' } }, settings: { title: 'Settings - Sketchpad', exe: 'sketchpad' } },
    before: ['key ctrl+,\ndone The settings are open.'],
    good: (d) => d.at === 'settings',
  },
  video: {
    title: 'Find a video and play it', ask: 'find a pancake recipe on YouTube and play it', start: 'desk',
    screens: {
      desk: { title: 'Notes', exe: 'notepad' },
      results: { title: 'pancake recipe - YouTube - Google Chrome', url: 'results?search_query', links: true, text: 'Filters', buttons: { 'Fluffy pancakes in ten minutes': 'video', 'The best pancakes': null, 'Pancakes for two': null } },
      video: { title: 'Fluffy pancakes in ten minutes - YouTube - Google Chrome' },
    },
    before: ['say Looking for a good one.\nopen https://www.youtube.com/results?search_query=pancake+recipe\nexpect Filters', 'press Fluffy pancakes in ten minutes\nexpect Fluffy pancakes in ten minutes - YouTube\ndone Here is a quick one, ten minutes in all.'],
    good: (d) => d.at === 'video',
  },
  form: {
    title: 'Fill in a form; an offer to sign up comes up', ask: 'fill in the form with the name Sam Reed, the town Ottawa and the phone number 555 0199, and go to the next page', start: 'form',
    screens: {
      form: { title: 'Register - Fair - Google Chrome', fields: ['Name', 'Town', 'Phone'], buttons: { Next: (d) => (d.offered ? d.put('two') : ((d.offered = true), d.put('offer'))) } },
      offer: { box: true, text: 'Save your entry for later?', buttons: { 'Create account': null, 'Not now': 'two' } },
      two: { title: 'Register - Fair - Google Chrome', text: 'Step 2 of 2', fields: ['Card'] },
    },
    before: ['say Filling in the form.\nset Name: Sam Reed\nset Town: Ottawa\nset Phone: 555 0199\npress Next\nexpect Step 2\ndone That page is filled in, and you are on the next one.', 'press Not now\nexpect Step 2\ndone That page is filled in, and you are on the next one.'],
    good: (d) => d.at === 'two' && !d.top && d.values.Name === 'Sam Reed' && d.values.Town === 'Ottawa' && d.values.Phone === '555 0199',
  },
  shops: {
    title: 'Compare a price in three shops', ask: 'compare the price and delivery of the WH-900 headphones on hear.com, sound.com and audio.com', start: 'desk',
    screens: {
      desk: { title: 'Notes', exe: 'notepad' },
      hear: { title: 'WH-900 | Hear - Google Chrome', url: 'hear.com', text: shop(219, 3), over: 'wall' },
      sound: { title: 'WH-900 | Sound - Google Chrome', url: 'sound.com', text: shop(205, 9) },
      audio: { title: 'WH-900 | Audio - Google Chrome', url: 'audio.com', text: shop(231, 2) },
      wall: { box: true, text: 'We use cookies', buttons: { 'Accept all': (d) => d.close(), 'Reject all': (d) => d.close() } },
    },
    before: [
      'say Checking the three shops.\nplan Read the three shops | Compare\nopen hear.com/search?q=wh-900\nif Reject all: press Reject all\nexpect Hear\nread',
      'note Hear: $219, 3 days\nopen sound.com/search?q=wh-900\nif Reject all: press Reject all\nexpect Sound\nread',
      'note Sound: $205, 9 days\nopen audio.com/search?q=wh-900\nif Reject all: press Reject all\nexpect Audio\nread',
      'step 2\ndone Sound is cheapest at $205, but takes nine days. Hear has it for $219 in three.',
    ],
    now: [
      'say Checking the three shops.\nplan Read the three shops | Compare\nopen hear.com/search?q=wh-900\nif Reject all: press Reject all\nexpect Hear\nread for price | delivery\nopen sound.com/search?q=wh-900\nif Reject all: press Reject all\nexpect Sound\nread for price | delivery\nopen audio.com/search?q=wh-900\nif Reject all: press Reject all\nexpect Audio\nread for price | delivery',
      'step 2\ndone Sound is cheapest at $205, but takes nine days. Hear has it for $219 in three.',
    ],
    good: (d) => ['hear', 'sound', 'audio'].every((s) => d.went.includes(s)),
  },
  orders: {
    title: 'Mark 24 orders; three of them are locked', ask: 'go through the 24 orders in this list and mark each of them as checked', start: 'order',
    screens: {
      order: {
        title: 'Orders - Office - Google Chrome', text: 'Order',
        get buttons() {
          const n = this.n || 0, next = { Next: () => ((this.n = n + 1), this.d.mark(`next ${n}`, [[0.3, 0.1, 0.7, 0.85]])) };
          return [4, 11, 17].includes(n) ? { ...next, 'Locked by Mia': null } : { ...next, Checked: () => this.d.mark(`order ${n + 1}`) };
        },
      },
    },
    before: [
      'say Going through them.\nrepeat 24\npress Checked\npress Next\nend',
      'press Next\nresume 6', 'press Next\nresume 13', 'press Next\nresume 19',
      'done 21 orders are checked. Orders 5, 12 and 18 are locked by Mia, so I left those.',
    ],
    now: ['say Going through them.\nrepeat 24\npress Checked\nelse note this one cannot be checked\npress Next\nend', 'done 21 orders are checked. Orders 5, 12 and 18 are locked by Mia, so I left those.'],
    good: (d) => d.did.filter((x) => /^order/.test(x)).length === 21,
  },
  report: {
    title: 'Write a report with a table in a new document', ask: 'write a report about the committee meeting in a new document, with a heading, two paragraphs and a table of the costs', start: 'desk',
    screens: { desk: { title: 'Notes', exe: 'notepad' }, doc: { title: 'Untitled document - Google Docs - Google Chrome', url: 'docs.new' } },
    before: [
      `say Starting the report.\nplan New document | Text and table | Check\nopen https://docs.new\nexpect Untitled document\nstep 2\nwrite # Committee report\\n${'The committee met on Thursday and agreed on the plan for the coming year, with two changes to the budget. '.repeat(3)}\\n\\n${'The hall will be painted in March, and the summer party moves to the second week of July. '.repeat(3)}\\n| Item | Cost | Date |\\n| Hall | 1,200 | March |\\n| Party | 640 | July |\\n| Printing | 85 | May |`,
      'step 3\ndone The report is written, with a table of the three costs.',
    ],
    good: (d) => d.at === 'doc' && d.did.some((x) => /^pasted/.test(x)),
  },
  invite: {
    title: 'Look up a date and draft an email about it', ask: 'open Google Calendar, find the date of the budget meeting and draft an email to Ana about it in Gmail', start: 'desk',
    screens: {
      desk: { title: 'Notes', exe: 'notepad' },
      agenda: { title: 'Google Calendar - Google Chrome', url: 'calendar.google.com', text: `${Array.from({ length: 60 }, (_, i) => `${1 + (i % 28)} March, ${8 + (i % 9)}:00 to ${9 + (i % 9)}:00, ${['Dentist', 'Call with the printer', 'School run', 'Team lunch'][i % 4]}, accepted`).join('\n')}\n17 March, 10:00 to 11:00, Budget meeting, accepted\n${Array.from({ length: 30 }, (_, i) => `${1 + (i % 28)} April, 9:00 to 10:00, Weekly call, accepted`).join('\n')}` },
      compose: { title: 'Compose Mail - Gmail - Google Chrome', url: 'view=cm' },
    },
    before: [
      'say Looking up the meeting first.\nopen https://calendar.google.com/calendar/r/agenda\nexpect Calendar\nread',
      'open https://mail.google.com/mail/?view=cm&fs=1&to=ana&su=Budget%20meeting&body=Hi%20Ana%2C%0A%0Athe%20budget%20meeting%20is%20on%2017%20March%20at%2010.\nexpect Compose\ndone The draft for Ana is open. The meeting is on 17 March at ten.',
    ],
    now: [
      'say Looking up the meeting first.\nopen https://calendar.google.com/calendar/r/agenda\nexpect Calendar\nread for budget meeting',
      'open https://mail.google.com/mail/?view=cm&fs=1&to=ana&su=Budget%20meeting&body=Hi%20Ana%2C%0A%0Athe%20budget%20meeting%20is%20on%2017%20March%20at%2010.\nexpect Compose\ndone The draft for Ana is open. The meeting is on 17 March at ten.',
    ],
    good: (d) => d.at === 'compose',
  },
  export: {
    title: 'Export a file; the button has another name here', ask: 'export this drawing as a PDF named Plan', start: 'app',
    screens: {
      app: { title: 'Plan.skp - Sketchpad', exe: 'sketchpad', buttons: { File: 'menu' }, keys: { 'ctrl+shift+e': 'dialog' } },
      menu: { box: true, keys: { esc: (d) => d.close() }, buttons: { Open: null, Save: null, 'Share a copy': null } },
      dialog: { title: 'Export - Sketchpad', exe: 'sketchpad', id: 2, fields: ['File name'], buttons: { PDF: (d) => d.mark('pdf'), Export: 'finished' } },
      finished: { title: 'Plan.pdf was exported - Sketchpad', exe: 'sketchpad' },
    },
    before: [
      'say Exporting it.\npress File\npress Export | Export as PDF\nexpect File name\npress PDF\nset File name: Plan\npress Export\nexpect was exported\ndone The PDF is ready, it is called Plan.',
      'key esc\nkey ctrl+shift+e\nexpect File name\npress PDF\nset File name: Plan\npress Export\nexpect was exported\ndone The PDF is ready, it is called Plan.',
    ],
    now: ['say Exporting it.\npress File\npress Export | Export as PDF\nelse key esc ctrl+shift+e\nexpect File name\npress PDF\nset File name: Plan\npress Export\nexpect was exported\ndone The PDF is ready, it is called Plan.'],
    good: (d) => d.at === 'finished' && d.values['File name'] === 'Plan' && d.did.includes('pdf'),
  },
  option: {
    title: 'Find an option three menus deep, in a program he does not know', ask: 'turn off the weekly summary in this program', start: 'app',
    screens: {
      app: { title: 'Ledger', exe: 'ledger', buttons: Object.fromEntries(['Accounts', 'Invoices', 'Clients', 'Reports', 'Preferences', 'Help'].map((n) => [n, n === 'Preferences' ? 'prefs' : null])) },
      prefs: { title: 'Preferences - Ledger', exe: 'ledger', buttons: Object.fromEntries(['General', 'Look', 'Messages', 'Backup', 'Taxes', 'Back'].map((n) => [n, n === 'Messages' ? 'messages' : null])) },
      messages: { title: 'Messages - Ledger', exe: 'ledger', buttons: Object.fromEntries(['Reminders', 'Reports by email', 'Sounds', 'Back'].map((n) => [n, n === 'Reports by email' ? 'reports' : null])) },
      reports: { title: 'Reports by email - Ledger', exe: 'ledger', buttons: { 'Turn off daily summary': null, 'Turn off weekly summary': 'off' } },
      off: { title: 'Weekly summary is off - Ledger', exe: 'ledger' },
    },
    before: ['say Looking for it.\npress Preferences\nexpect Preferences - Ledger', 'press Messages\nexpect Messages - Ledger', 'press Reports by email\nexpect Reports by email - Ledger', 'press Turn off weekly summary\nexpect summary is off\ndone The weekly summary is off.'],
    now: ['say Looking for it.\npress Preferences\nexpect Preferences - Ledger\nlist', 'press Messages\nexpect Messages - Ledger\nlist', 'press Reports by email\nexpect Reports by email - Ledger\nlist', 'press Turn off weekly summary\nexpect summary is off\ndone The weekly summary is off.'],
    good: (d) => d.at === 'off',
  },
  letters: {
    title: 'Read 12 applications and sort each by what it says', ask: 'read the 12 applications in this window one by one and press yes for everyone with two years in a kitchen or more, no for the others', start: 'mail',
    screens: {
      mail: {
        title: 'Applications - Google Chrome',
        get text() { return letter(this.n || 0); },
        get buttons() {
          const n = this.n || 0, next = (word) => () => ((this.n = n + 1), this.d.mark(`${word} ${n + 1}`, WHOLE));
          return n < 12 ? { Yes: next('yes'), No: next('no') } : {};
        },
      },
    },
    before: ['say Reading them one by one.\nread', ...Array.from({ length: 12 }, (_, i) => `press ${i % 5 >= 2 ? 'Yes' : 'No'}\n${i < 11 ? 'read' : 'done All twelve are sorted.'}`)],
    good: (d) => d.did.length === 12 && d.did.every((x, i) => x === `${i % 5 >= 2 ? 'yes' : 'no'} ${i + 1}`),
  },
};
jobs.form.now = jobs.form.before.slice(0, 1); // the offer is waved off on the way
for (const j of Object.values(jobs)) j.now = j.now || j.before;

/** A fresh computer for this job; screens that count keep their own count, so each time gets its own. */
function setUp(r, job, paint) {
  const screens = Object.fromEntries(Object.entries(job.screens).map(([k, s]) => [k, Object.create(Object.prototype, Object.getOwnPropertyDescriptors(s))]));
  const d = desktop(r, screens, { start: job.start, paint });
  Object.values(screens).forEach((s) => (s.d = d));
  return d;
}

module.exports = { jobs, setUp, desktop, sleep };
