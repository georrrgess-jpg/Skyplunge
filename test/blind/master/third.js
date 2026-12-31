'use strict';
// A third ten things to show Bob, for test/master-bench.js --set blind3. Written after the first twenty had been used to
// better him, by somebody who has read neither how he learns nor how he did. Same shape as demos.js, which says what
// `truth` and `asks` are. Most have a longer text with several things in it that change, or several files.
//
// Once Bob is changed because of these they are no longer blind either: write new ones then.
const fs = require('node:fs');
const path = require('node:path');

const exactly = (text) => (b) => b.toString('utf8').replace(/\r\n/g, '\n') === text;
const has = (...parts) => (b) => parts.every((p) => b.toString('utf8').includes(p));
const front = (name) => (d) => d.front?.app.name === name;
const page = (at) => (d) => front('Google Chrome')(d) && d.front.state.page === at;
const doc = (file) => (d) => !d.front?.owner && path.basename(d.front?.state.file || '') === file;
const there = (file) => (d) => fs.existsSync(d.at(file));
const holds = (file, text) => (d) => there(file)(d) && fs.readFileSync(d.at(file), 'utf8') === text;
const left = (d) => d.log.submitted.length > 0; // a form has gone out
const always = () => true;
const typed = (text) => `type ${text.replaceAll('\n', '\\n')}`;
/** Several lines typed as hands do it, with Enter between them. */
const lines = async (h, text) => { for (const [i, l] of text.split('\n').entries()) { if (i) await h.key('enter'); await h.type(l); } };

const welcome = (v) => `Hello ${v.who},\nthank you for joining us. Our shop in ${v.city} is open from Monday to Friday.\nSee you soon!`;
const absence = (v) => `I am away from ${v.from} to ${v.until}.\nPlease ask ${v.who} instead, phone ${v.tel}.`;
const invitation = (v) => `Dear ${v.who},\nwe would like to invite you to our ${v.what} on ${v.date}.\nWe meet at the ${v.place}.\nPlease tell us by Friday whether you can come.`;
const prices = (v) => `Drink\tPrice\nCoffee\t${v.coffee}\nTea\t${v.tea}\nJuice\t3.00`;
const pricing = (v) => `Hello everyone,\nfrom ${v.date} a coffee costs ${v.coffee} and a tea costs ${v.tea}.\nPlease change the board.`;
const door = (v) => `Open from ${v.from} to ${v.to}`;
const website = (v) => `From ${v.date} our shop is open from ${v.from} to ${v.to}.`;
const interview = (v) => `Dear ${v.who},\nwe look forward to meeting you on ${v.date} at ${v.time}.\nPlease ask for the Garden room at the front desk.`;
const DEVICES = [['Scanner', 'C11'], ['Projector', 'B04'], ['Coffee machine', 'A02']];
const device = (v) => DEVICES.findIndex(([n]) => n.toLowerCase() === v.what.toLowerCase()), room = (v) => DEVICES[device(v)]?.[1] || ''; // the sheet knows where a thing stands
const dead = (v) => `${v.what} does not turn on`;

/** What the model does to send a mail, from any window. A new one is typed through from the address on, where the keyboard is at first. */
const mailing = (to, subject, body, ready = always) => {
  const head = [`set To: ${to}`, `set Subject: ${subject}`], empty = (d) => !d.front.state.to && !d.front.state.subject && !d.front.state.body;
  return [
    [ready, ['open Outlook', 'expect Inbox']], [(d) => ready(d) && front('Outlook')(d), ['press New mail', 'expect Subject']],
    [(d) => front('Message')(d) && empty(d), [`type ${to}\\t${subject}\\t${body.replaceAll('\n', '\\n')}`, 'press Send']],
    [(d) => front('Message')(d) && !empty(d), [...head, 'key tab', 'key ctrl+a', typed(body), 'press Send']],
    [(d) => front('Message')(d) && d.front.state.body === body, [...head, 'press Send']],
  ];
};

module.exports = [
  {
    name: 'customer welcome', kind: 'a web form, then a mail that greets by name and names the town, past a wrong page', shown: { who: 'Dana Miller', to: 'dana@example.com', city: 'Hamilton' }, other: { who: 'Lee Carter', to: 'lee@example.com', city: 'Kingston' },
    files: () => ({}), start: (d) => { d.start('Outlook'); d.browse('crm.example.com'); },
    async show(h, v) {
      await h.click('Reports'); await h.click('Back'); // not there
      await h.click('New customer'); await h.click('Customer'); await h.type(v.who); await h.key('tab'); await h.type(v.to); await h.key('tab');
      await h.type('Hamitl'); for (let i = 0; i < 6; i++) await h.key('backspace');
      await h.type(v.city); await h.click('Submit');
      await h.taskbar('Outlook'); await h.click('New mail'); await h.type(v.to); await h.key('tab'); await h.type('Welcome'); await h.key('tab');
      await lines(h, welcome(v)); await h.click('Send');
    },
    changes: (v) => [v.who, v.to, v.city, welcome(v)], say: (v) => `for ${v.who}, email ${v.to}, city ${v.city}`, ask: (v) => [[/subject/i, 'Welcome'], [/hello|thank you|message|body|text/i, welcome(v)], [/@|mail/i, v.to], [/city|town|hamilton/i, v.city], [/./, v.who]],
    renamed: { Submit: 'Add', 'New customer': 'Add customer', Send: 'Send now' }, surprise: { exe: 'chrome', kind: 'cookie' },
    way: (v) => [[always, ['open https://crm.example.com/new', 'expect Customer']], [page('crm.example.com/new'), [`set Customer: ${v.who}`, `set Email: ${v.to}`, `set City: ${v.city}`, 'press Submit', 'expect Customer saved']], ...mailing(v.to, 'Welcome', welcome(v), left)],
    goal: (v) => ({ submitted: [{ form: 'customer', Customer: v.who, Email: v.to, City: v.city }], sent: [{ to: v.to, subject: 'Welcome', body: welcome(v) }] }),
    truth: { changes: { 'Dana Miller': 'name of the customer', 'dana@example.com': 'their address', Hamilton: 'city' }, stays: ['Welcome'] },
    asks: [
      { say: 'do the customer welcome for Sam Carter in Windsor, his address is sam@example.com', values: { 'Dana Miller': 'Sam Carter', 'dana@example.com': 'sam@example.com', Hamilton: 'Windsor' } },
      { say: 'we’ve got somebody new, kim@example.com, that’s Kim Baker and she lives in Guelph', values: { 'Dana Miller': 'Kim Baker', 'dana@example.com': 'kim@example.com', Hamilton: 'Guelph' } },
      { say: 'there’s a new one from Oakville, name’s Robin Miller, robin@example.com, put him in and say hello', values: { 'Dana Miller': 'Robin Miller', 'dana@example.com': 'robin@example.com', Hamilton: 'Oakville' } },
    ],
  },
  {
    name: 'absence note', kind: 'a note whose whole text is written over, with four things in it', shown: { from: '01/11/2027', until: '01/22/2027', who: 'Lee Baker', tel: '555-0127' }, other: { from: '02/15/2027', until: '02/19/2027', who: 'Dana Carter', tel: '555-0163' },
    files: () => ({ 'Documents/Absence.txt': 'I am away from 10/05/2026 to 10/09/2026.\nPlease ask Sam Miller instead, phone 555-0110.', 'Documents/Address.txt': 'Harbor Street 12' }), start: (d) => d.start(d.at('Documents')),
    async show(h, v) {
      await h.double('Address.txt'); await h.key('alt+f4'); // the one above it
      await h.double('Absence.txt'); await h.click('page'); await h.key('ctrl+a');
      await h.type('I am away form'); for (let i = 0; i < 3; i++) await h.key('backspace');
      await h.type(`rom ${v.from} to ${v.until}.`); await h.key('enter'); await h.type(`Please ask ${v.who} instead, phone ${v.tel}.`);
      await h.key('ctrl+s');
    },
    changes: (v) => [v.from, v.until, v.who, v.tel, absence(v)], say: (v) => `from ${v.from} to ${v.until} with ${v.who}, phone ${v.tel}`,
    ask: (v) => [[/i am away|whole|\btext\b/i, absence(v)], [/phone|number|555/i, v.tel], [/until|\bend|last day|back|01\/22/i, v.until], [/from|start|first day|01\/11|date/i, v.from], [/./, v.who]],
    renamed: (k) => k.GERMAN, surprise: { exe: 'notepad', kind: 'tip' },
    way: (v) => [[always, ['file Absence.txt', 'expect Text editor']], [doc('Absence.txt'), ['key ctrl+a', typed(absence(v)), 'key ctrl+s']], [(d) => doc('Absence.txt')(d) && d.front.state.text === absence(v), ['key ctrl+s']]],
    goal: (v) => ({ files: { 'Documents/Absence.txt': exactly(absence(v)) } }),
    truth: { changes: { '01/11/2027': 'first day away', '01/22/2027': 'last day away', 'Lee Baker': 'who stands in', '555-0127': 'their phone number' }, stays: ['Absence.txt'] },
    asks: [
      { say: 'change my absence note: away from 03/08/2027 to 03/12/2027, ask Kim Miller, phone 555-0149', values: { '01/11/2027': '03/08/2027', '01/22/2027': '03/12/2027', 'Lee Baker': 'Kim Miller', '555-0127': '555-0149' } },
      { say: 'Robin Carter is standing in for me, 555-0171, and I’m gone from April 6th 2027 until April 16th 2027, put that in the note', values: { '01/11/2027': '04/06/2027', '01/22/2027': '04/16/2027', 'Lee Baker': 'Robin Carter', '555-0127': '555-0171' } },
      { say: 'I’m off again from the third to the seventh of May 2027, Lee Baker is there for me like last time', values: { '01/11/2027': '05/03/2027', '01/22/2027': '05/07/2027', 'Lee Baker': 'Lee Baker' } },
    ],
  },
  {
    name: 'job photos', kind: 'two pictures renamed and both filed into a folder, past a wrong folder', shown: { place: 'Harbor Street 12' }, other: { place: 'Mill Road 7' },
    files: (k) => ({ 'Downloads/photo 1.png': k.picture('png', 1200, 800), 'Downloads/photo 2.png': k.picture('png', 1200, 900), 'Pictures/Finished jobs/Park Lane 3 before.png': k.picture('png', 600, 400) }), start: (d) => d.start(d.at('Downloads')),
    async show(h, v) {
      await h.click('photo 1.png'); await h.key('f2'); await h.type(`${v.place} before`); await h.key('enter');
      await h.click('photo 2.png'); await h.key('f2'); await h.type(`${v.place} afetr`); await h.key('esc');
      await h.key('f2'); await h.type(`${v.place} after`); await h.key('enter');
      await h.click(`${v.place} before.png`); await h.key('ctrl+x'); await h.click('Documents'); await h.click('Pictures'); await h.double('Finished jobs'); await h.key('ctrl+v');
      await h.click('Downloads'); await h.click(`${v.place} after.png`); await h.key('ctrl+x'); await h.click('Pictures'); await h.double('Finished jobs'); await h.key('ctrl+v');
    },
    changes: (v) => [v.place, `${v.place} before`, `${v.place} after`, `${v.place} before.png`, `${v.place} after.png`], say: (v) => `for ${v.place}`, ask: (v) => [[/photo 1/i, 'photo 1.png'], [/photo 2/i, 'photo 2.png'], [/finished jobs/i, 'Finished jobs'], [/12 before/i, `${v.place} before`], [/12 (?:after|afetr)/i, `${v.place} after`], [/./, v.place]],
    renamed: { Rename: 'Umbenennen', Cut: 'Ausschneiden', Paste: 'Einfügen' }, surprise: { exe: 'explorer', kind: 'tip' },
    way: (v) => {
      const one = (n, word) => {
        const move = `disk move Downloads\\${v.place} ${word}.png => Pictures\\Finished jobs`;
        return { all: [`disk rename Downloads\\photo ${n}.png => ${v.place} ${word}`, move], move: [move], named: there(`Downloads/${v.place} ${word}.png`), filed: there(`Pictures/Finished jobs/${v.place} ${word}.png`) };
      };
      const a = one(1, 'before'), b = one(2, 'after'), rest = (x) => (d) => (x.filed(d) ? [] : x.named(d) ? x.move : x.all);
      // Which of the two is how far decides what is left, so every mix has a line of its own.
      const state = [(d) => rest(a)(d), (d) => rest(b)(d)], mixes = [a.all, a.move, []].flatMap((p) => [b.all, b.move, []].map((q) => [p, q]));
      return mixes.filter(([p, q]) => p.length || q.length).map(([p, q], i) => [i ? (d) => state[0](d).length === p.length && state[1](d).length === q.length : always, [...p, ...q]]);
    },
    goal: (v, k) => ({
      files: Object.fromEntries([['before', 800], ['after', 900]].map(([word, high]) => [`Pictures/Finished jobs/${v.place} ${word}.png`, (b, at) => k.measure(at).h === high])),
      gone: ['Downloads/photo 1.png', 'Downloads/photo 2.png'],
    }),
    truth: { changes: { 'Harbor Street 12': 'where the job was' }, stays: ['photo 1.png', 'photo 2.png', 'Finished jobs'] },
    asks: [
      { say: 'do the job photos for Station Road 21', values: { 'Harbor Street 12': 'Station Road 21' } },
      { say: 'two new pictures came in, they’re from Garden Street 5, sort them in please', values: { 'Harbor Street 12': 'Garden Street 5' } },
      { say: 'we’re done at Church Lane 18, the before and after are in my downloads, put them where they belong', values: { 'Harbor Street 12': 'Church Lane 18' } },
    ],
  },
  {
    name: 'supply order', kind: 'a web order that is also written into a sheet, one cell written over', shown: { who: 'Sam Baker', article: 'Toner', n: '4' }, other: { who: 'Robin Miller', article: 'Notebooks', n: '25' },
    files: () => ({ 'Documents/Orders.xlsx': 'Date\tArticle\tQuantity\tFor\n12/03/2026\tPaper\t10\tDana Carter' }), grown: { 'Documents/Orders.xlsx': 'Date\tArticle\tQuantity\tFor\n12/03/2026\tPaper\t10\tDana Carter\n12/22/2026\tToner\t4\tSam Baker' }, // the next one comes below
    start: (d) => { d.start(d.at('Documents/Orders.xlsx')); d.browse('shop.example.com/order'); },
    async show(h, v) {
      await h.click('Name'); await h.type(v.who); await h.key('tab'); await h.type(v.article); await h.key('tab'); await h.type(v.n); await h.click('Submit order');
      await h.taskbar('Excel'); await h.click('A3'); await h.type(v.today); await h.key('tab'); await h.type(v.article); await h.key('tab'); await h.type('44'); await h.key('tab'); await h.type(v.who); await h.key('enter');
      await h.click('C3'); await h.type(v.n); await h.key('enter'); // the key had stuck
      await h.key('ctrl+s');
    },
    changes: (v) => [v.who, v.article, v.n], say: (v) => `with name ${v.who}, article ${v.article}, quantity ${v.n}`, ask: (v) => [[/quantity|how many|number|\bC\d/i, v.n], [/article|toner|\bB\d|what/i, v.article], [/./, v.who]],
    renamed: { 'Submit order': 'Place order', Quantity: 'How many' }, surprise: { exe: 'excel', kind: 'update' },
    way: (v, was) => {
      const row = was['Documents/Orders.xlsx'].toString().split('\n').length + 1, line = [`cell A${row}`, `type ${v.today}\\t${v.article}\\t${v.n}\\t${v.who}\\n`, 'key ctrl+s'];
      return [[always, ['open https://shop.example.com/order', 'expect Article']], [page('shop.example.com/order'), [`set Name: ${v.who}`, `set Article: ${v.article}`, `set Quantity: ${v.n}`, 'press Submit order', 'expect Thank you']],
        [left, ['file Orders.xlsx', 'expect Orders']], [(d) => left(d) && doc('Orders.xlsx')(d), line]];
    },
    goal: (v, k, was) => ({ submitted: [{ form: 'order', Name: v.who, Article: v.article, Quantity: v.n }], files: { 'Documents/Orders.xlsx': exactly(`${was['Documents/Orders.xlsx']}\n${v.today}\t${v.article}\t${v.n}\t${v.who}`) } }),
    truth: { changes: { 'Sam Baker': 'who it is for', Toner: 'article', 4: 'quantity' }, stays: [], today: ['12/22/2026'] },
    asks: [
      { say: 'make a supply order, 12 Markers for Kim Carter', values: { 'Sam Baker': 'Kim Carter', Toner: 'Markers', 4: '12' } },
      { say: 'Lee Miller needs Batteries, order 30 of them and note it down', values: { 'Sam Baker': 'Lee Miller', Toner: 'Batteries', 4: '30' } },
      { say: 'could you get Dana Baker some Lightbulbs? half a dozen should do', values: { 'Sam Baker': 'Dana Baker', Toner: 'Lightbulbs', 4: '6' } },
    ],
  },
  {
    name: 'invitation letter', kind: 'a letter written from nothing, the save box cancelled for a line that was forgotten', shown: { who: 'Robin Carter', what: 'summer concert', date: '06/18/2027', place: 'town hall' }, other: { who: 'Kim Miller', what: 'autumn dinner', date: '09/24/2027', place: 'boat house' },
    files: () => ({}), start: (d) => d.start('Word'),
    async show(h, v) {
      const [last] = invitation(v).split('\n').slice(-1), begin = invitation(v).split('\n').slice(0, -1).join('\n');
      await h.click('page'); await lines(h, begin); await h.key('ctrl+s'); await h.click('Cancel');
      await h.click('page'); await h.key('enter'); await h.type(last);
      await h.key('ctrl+s'); await h.type(`Invitation ${v.who}`); await h.key('enter');
    },
    changes: (v) => [v.who, v.what, v.date, v.place, `Invitation ${v.who}`, invitation(v)], say: (v) => `for ${v.who} to the ${v.what} on ${v.date} at the ${v.place}`,
    ask: (v) => [[/file name|invitation robin/i, `Invitation ${v.who}`], [/dear robin|we would like|whole|\btext\b/i, invitation(v)], [/date|when|\d\/\d/i, v.date], [/where|place|town hall/i, v.place], [/what|event|occasion|concert/i, v.what], [/./, v.who]],
    renamed: (k) => k.GERMAN, surprise: { exe: 'winword', kind: 'update' },
    way: (v) => {
      const name = [`set "File name:": Invitation ${v.who}`, 'press Save'], save = ['key ctrl+s', 'expect Save As', ...name];
      return [[always, ['open Word', 'expect Page 1 content']], [front('Word'), ['key ctrl+a', typed(invitation(v)), ...save]], [(d) => front('Word')(d) && d.front.state.text === invitation(v), save], [(d) => front('Save As')(d) && d.front.owner.state.text === invitation(v), name]];
    },
    goal: (v) => ({ files: { [`Documents/Invitation ${v.who}.docx`]: exactly(invitation(v)) } }),
    truth: { changes: { 'Robin Carter': 'who is invited', 'summer concert': 'what to', '06/18/2027': 'date', 'town hall': 'place' }, stays: [] },
    asks: [
      { say: 'write an invitation letter to Sam Miller for the book fair on 07/09/2027 at the old library', values: { 'Robin Carter': 'Sam Miller', 'summer concert': 'book fair', '06/18/2027': '07/09/2027', 'town hall': 'old library' } },
      { say: 'another invitation please, August 14th 2027, garden party, at the city park, and it goes to Dana Baker', values: { 'Robin Carter': 'Dana Baker', 'summer concert': 'garden party', '06/18/2027': '08/14/2027', 'town hall': 'city park' } },
      { say: 'I’d like Lee Carter to come to the winter market too, that’s on the third of December 2027, same place as before', values: { 'Robin Carter': 'Lee Carter', 'summer concert': 'winter market', '06/18/2027': '12/03/2027' } },
    ],
  },
  {
    name: 'price change', kind: 'two cells written over, a third one by mistake and put back, then a mail with the same figures', shown: { coffee: '2.80', tea: '2.30', date: '01/04/2027' }, other: { coffee: '3.10', tea: '2.45', date: '04/01/2027' },
    files: () => ({ 'Documents/Prices.xlsx': prices({ coffee: '2.60', tea: '2.10' }) }), start: (d) => { d.start('Outlook'); d.start(d.at('Documents/Prices.xlsx')); },
    async show(h, v) {
      await h.click('B2'); await h.type(v.coffee); await h.key('enter');
      await h.click('B4'); await h.type(v.tea); await h.key('enter'); // that is the juice
      await h.click('B4'); await h.type('3.00'); await h.key('enter');
      await h.click('B3'); await h.type(v.tea); await h.key('enter'); await h.key('ctrl+s');
      await h.taskbar('Outlook'); await h.click('New mail'); await h.type('team@example.com'); await h.key('tab'); await h.type('New prices'); await h.key('tab');
      await lines(h, pricing(v)); await h.click('Send');
    },
    changes: (v) => [v.coffee, v.tea, v.date, pricing(v)], say: (v) => `with coffee ${v.coffee}, tea ${v.tea}, from ${v.date}`,
    ask: (v) => [[/subject/i, 'New prices'], [/to whom|team@/i, 'team@example.com'], [/hello|message|body|text/i, pricing(v)], [/date|when|\d\/\d/i, v.date], [/juice|\bB4\b|3\.00/i, '3.00'], [/\btea\b|\bB3\b|2\.30/i, v.tea], [/./, v.coffee]],
    renamed: { Send: 'Send now', 'New mail': 'New message', File: 'Datei' }, surprise: { exe: 'outlook', kind: 'tip' },
    way: (v) => [[always, ['file Prices.xlsx', 'expect Prices']], [doc('Prices.xlsx'), ['cell B2', `type ${v.coffee}`, 'cell B3', `type ${v.tea}`, 'cell B4', 'type 3.00\\n', 'key ctrl+s', 'open Outlook', 'expect Inbox']], ...mailing('team@example.com', 'New prices', pricing(v), holds('Documents/Prices.xlsx', prices(v)))],
    goal: (v) => ({ files: { 'Documents/Prices.xlsx': exactly(prices(v)) }, sent: [{ to: 'team@example.com', subject: 'New prices', body: pricing(v) }] }),
    truth: { changes: { '2.80': 'price of a coffee', '2.30': 'price of a tea', '01/04/2027': 'from when on' }, stays: ['team@example.com', 'New prices'] },
    asks: [
      { say: 'do the price change, coffee 3.20 and tea 2.60, from 05/03/2027', values: { '2.80': '3.20', '2.30': '2.60', '01/04/2027': '05/03/2027' } },
      { say: 'from June 1st 2027 tea is 2.70 and coffee 3.40, change it and tell the team', values: { '2.80': '3.40', '2.30': '2.70', '01/04/2027': '06/01/2027' } },
      { say: 'everything’s getting more expensive, on the first of July 2027 we’ll have to take three fifty for a coffee and two ninety for a tea', values: { '2.80': '3.50', '2.30': '2.90', '01/04/2027': '07/01/2027' } },
    ],
  },
  {
    name: 'opening hours', kind: 'the same times written over in two files, past a wrong file', shown: { from: '8:30', to: '17:00', date: '03/01/2027' }, other: { from: '10:00', to: '19:30', date: '06/07/2027' },
    files: () => ({ 'Documents/Door.txt': 'Open from 9:00 to 18:00', 'Documents/Holidays.txt': 'Closed on New Year’s Day', 'Documents/Website.txt': 'From 09/01/2026 our shop is open from 9:00 to 18:00.' }), start: (d) => d.start(d.at('Documents')),
    async show(h, v) {
      await h.double('Door.txt'); await h.click('page'); await h.key('ctrl+a'); await h.type(door(v)); await h.key('ctrl+s');
      await h.taskbar('File Explorer'); await h.double('Holidays.txt'); await h.key('alt+f4'); // one line too high
      await h.taskbar('File Explorer'); await h.double('Website.txt'); await h.click('page'); await h.key('ctrl+a'); await h.type(website(v)); await h.key('ctrl+s');
    },
    changes: (v) => [v.from, v.to, v.date, door(v), website(v)], say: (v) => `from ${v.from} to ${v.to}, starting ${v.date}`,
    ask: (v) => [[/our shop/i, website(v)], [/open from 8/i, door(v)], [/date|\d\/\d/i, v.date], [/17:00|clos|until|\bto\b/i, v.to], [/./, v.from]],
    renamed: (k) => k.GERMAN, surprise: { exe: 'notepad', kind: 'update' },
    way: (v) => {
      const web = ['key ctrl+a', typed(website(v)), 'key ctrl+s'], next = ['file Website.txt', 'expect Website'], done = holds('Documents/Door.txt', door(v));
      return [[always, ['file Door.txt', 'expect Door']], [doc('Door.txt'), ['key ctrl+a', typed(door(v)), 'key ctrl+s', 'expect Door']], [done, next], [(d) => done(d) && doc('Website.txt')(d), web]];
    },
    goal: (v) => ({ files: { 'Documents/Door.txt': exactly(door(v)), 'Documents/Website.txt': exactly(website(v)) } }),
    truth: { changes: { '8:30': 'when we open', '17:00': 'when we close', '03/01/2027': 'from when on' }, stays: ['Door.txt', 'Website.txt'] },
    asks: [
      { say: 'change the opening hours, from 7:30 to 16:00, starting 04/05/2027', values: { '8:30': '7:30', '17:00': '16:00', '03/01/2027': '04/05/2027' } },
      { say: 'from May 10th 2027 on we close at 20:00 and open at 11:00, change it on the door and on the website', values: { '8:30': '11:00', '17:00': '20:00', '03/01/2027': '05/10/2027' } },
      { say: 'in the summer we stay open until half past six in the evening and start at 9:15, that’s from the twenty-first of June 2027', values: { '8:30': '9:15', '17:00': '18:30', '03/01/2027': '06/21/2027' } },
    ],
  },
  {
    name: 'job interview', kind: 'a room booked, the wrong one picked first, then a mail to the person with date and time', shown: { who: 'Kim Baker', to: 'kim@example.com', date: '01/19/2027', time: '14:30' }, other: { who: 'Sam Carter', to: 'sam@example.com', date: '02/25/2027', time: '9:45' },
    files: () => ({}), start: (d) => { d.start('Outlook'); d.browse('rooms.example.com/book'); },
    async show(h, v) {
      await h.click('Purpose'); await h.type(`Interview ${v.who}`); await h.key('tab'); await h.type(v.date);
      await h.click('Room'); await h.click('Green room'); await h.click('Room'); await h.click('Garden room'); await h.click('Book room');
      await h.taskbar('Outlook'); await h.click('New mail'); await h.type(v.to); await h.key('tab'); await h.type('Your interview');
      await h.click('Message body'); await lines(h, interview(v)); await h.click('Send');
    },
    changes: (v) => [v.who, v.to, v.date, v.time, `Interview ${v.who}`, interview(v)], say: (v) => `with ${v.who}, ${v.to}, on ${v.date} at ${v.time}`,
    ask: (v) => [[/subject|your interview/i, 'Your interview'], [/\broom\b.*garden room\.?$/i, 'Garden room'], [/purpose|interview kim/i, `Interview ${v.who}`], [/dear kim|look forward|message|body|text/i, interview(v)], [/@|mail/i, v.to], [/time|14:30/i, v.time], [/date|when|\d\/\d/i, v.date], [/./, v.who]],
    renamed: { 'Book room': 'Reserve', Purpose: 'Occasion', Send: 'Send now' }, surprise: { exe: 'outlook', kind: 'update' },
    way: (v) => [[always, ['open https://rooms.example.com/book', 'expect Purpose']], [page('rooms.example.com/book'), [`set Purpose: Interview ${v.who}`, `set Date: ${v.date}`, 'set Room: Garden room', 'press Book room', 'expect Room booked']], ...mailing(v.to, 'Your interview', interview(v), left)],
    goal: (v) => ({ submitted: [{ form: 'room', Purpose: `Interview ${v.who}`, Date: v.date, Room: 'Garden room', Coffee: false }], sent: [{ to: v.to, subject: 'Your interview', body: interview(v) }] }),
    truth: { changes: { 'Kim Baker': 'who comes', 'kim@example.com': 'their address', '01/19/2027': 'date', '14:30': 'time' }, stays: ['Garden room', 'Your interview'] },
    asks: [
      { say: 'set up a job interview with Dana Carter, dana@example.com, on 03/16/2027 at 10:00', values: { 'Kim Baker': 'Dana Carter', 'kim@example.com': 'dana@example.com', '01/19/2027': '03/16/2027', '14:30': '10:00' } },
      { say: 'we’re seeing lee@example.com at 13:15 on March 23rd 2027, his name is Lee Miller, book the room and write to him', values: { 'Kim Baker': 'Lee Miller', 'kim@example.com': 'lee@example.com', '01/19/2027': '03/23/2027', '14:30': '13:15' } },
      { say: 'Robin Baker can come at quarter past three in the afternoon on the eighth of April 2027, robin@example.com, get everything ready for that', values: { 'Kim Baker': 'Robin Baker', 'kim@example.com': 'robin@example.com', '01/19/2027': '04/08/2027', '14:30': '15:15' } },
    ],
  },
  {
    name: 'tax papers', kind: 'two invoices fetched from the web and both moved into a folder, a number mistyped', shown: { first: '1041', second: '1043' }, other: { first: '1042', second: '1045' },
    files: () => ({ 'Downloads/menu.pdf': 'a menu', 'Documents/Taxes/Invoice-1038.pdf': 'an old one' }), start: (d) => { d.start(d.at('Downloads')); d.browse('portal.example.com/invoices'); },
    async show(h, v) {
      await h.click('Search invoices'); await h.type('1401'); await h.key('enter'); // finds nothing
      await h.click('Search invoices'); await h.key('ctrl+a'); await h.type(v.first); await h.key('enter'); await h.click('Download');
      await h.click('Search invoices'); await h.key('ctrl+a'); await h.type(v.second); await h.key('enter'); await h.click('Download');
      await h.taskbar('File Explorer');
      await h.click(`Invoice-${v.first}.pdf`); await h.key('ctrl+x'); await h.click('Documents'); await h.double('Taxes'); await h.key('ctrl+v');
      await h.click('Downloads'); await h.click(`Invoice-${v.second}.pdf`); await h.key('ctrl+x'); await h.click('Documents'); await h.double('Taxes'); await h.key('ctrl+v');
    },
    changes: (v) => [v.first, v.second, `Invoice-${v.first}.pdf`, `Invoice-${v.second}.pdf`], say: (v) => `for invoices ${v.first} and ${v.second}`,
    ask: (v) => [[/invoice-1041/i, `Invoice-${v.first}.pdf`], [/invoice-1043/i, `Invoice-${v.second}.pdf`], [/second|other|1043/i, v.second], [/./, v.first]],
    renamed: { Search: 'Find', Download: 'Get PDF', Cut: 'Ausschneiden', Paste: 'Einfügen' }, surprise: { exe: 'explorer', kind: 'update' },
    way: (v) => {
      const get = (n) => [`set Search invoices: ${n}`, 'press Search', 'press Download', `expect Invoice ${n} downloaded`], move = (n) => `disk move Downloads\\Invoice-${n}.pdf => Documents\\Taxes`;
      const here = (n) => there(`Downloads/Invoice-${n}.pdf`), filed = (n) => there(`Documents/Taxes/Invoice-${n}.pdf`), has2 = (d) => here(v.second)(d), portal = page('portal.example.com/invoices');
      const both = [move(v.first), move(v.second)];
      return [[always, ['open https://portal.example.com/invoices', 'expect Search invoices']], [portal, [...get(v.first), ...get(v.second), ...both]],
        [(d) => portal(d) && here(v.first)(d), [...get(v.second), ...both]], [(d) => portal(d) && filed(v.first)(d), [...get(v.second), move(v.second)]],
        [(d) => here(v.first)(d) && has2(d), both], [(d) => filed(v.first)(d) && has2(d), [move(v.second)]], [(d) => here(v.first)(d) && filed(v.second)(d), [move(v.first)]]];
    },
    goal: (v) => ({ files: Object.fromEntries([v.first, v.second].map((n) => [`Documents/Taxes/Invoice-${n}.pdf`, has(`Invoice ${n}`)])) }),
    truth: { changes: { 1041: 'first invoice', 1043: 'second invoice' }, stays: ['Taxes'] },
    asks: [
      { say: 'do my tax papers with 1042 and 1044', values: { 1041: '1042', 1043: '1044' } },
      { say: 'I need two more invoices for the taxes, number 1043 and then 1045', values: { 1041: '1043', 1043: '1045' } },
      { say: 'the tax office wants to see 1044 as well as 1041, get both and put them with the others', values: { 1041: '1044', 1043: '1041' } },
    ],
  },
  {
    name: 'broken device', kind: 'a ticket whose room is copied out of a sheet, the wrong row first', shown: { what: 'Projector' }, other: { what: 'Coffee machine' },
    files: () => ({ 'Documents/Devices.xlsx': `Device\tRoom\n${DEVICES.map((r) => r.join('\t')).join('\n')}` }), start: (d) => { d.browse('help.example.com/new'); d.start(d.at('Documents/Devices.xlsx')); },
    async show(h, v) {
      await h.click('B2'); await h.key('ctrl+c'); // that is where the scanner stands
      await h.click(`B${device(v) + 2}`); await h.key('ctrl+c');
      await h.taskbar('Google Chrome'); await h.click('Subject'); await h.type(dead(v)); await h.click('Room'); await h.key('ctrl+v');
      await h.click('Priority'); await h.click('High'); await h.click('Send ticket');
    },
    changes: (v) => [v.what, room(v), dead(v)], say: (v) => `for the ${v.what}`, ask: (v) => [[/priority|\bhigh\b/i, 'High'], [/does not turn on|subject/i, dead(v)], [/row|cell|\bB\d\b/i, `B${device(v) + 2}`], [/room|b04/i, room(v)], [/./, v.what]],
    renamed: { 'Send ticket': 'Report it', Subject: 'Problem' }, surprise: { exe: 'excel', kind: 'tip' },
    way: (v) => [[always, ['open https://help.example.com/new', 'expect Subject']], [page('help.example.com/new'), [`set Subject: ${dead(v)}`, `set Room: ${room(v)}`, 'set Priority: High', 'press Send ticket']]],
    goal: (v) => ({ submitted: [{ form: 'ticket', Subject: dead(v), Room: room(v), Priority: 'High' }] }),
    truth: { changes: { Projector: 'what is broken', B04: 'the room where it stands, from the sheet' }, stays: ['High'] },
    asks: [
      { say: 'report a broken device, it’s the scanner', values: { Projector: 'scanner' } },
      { say: 'the coffee machine is dead, tell the repair people, the room is in the list', values: { Projector: 'coffee machine' } },
      { say: 'oh no, now the scanner won’t start either, do what you did for the projector', values: { Projector: 'scanner' } },
    ],
  },
];
