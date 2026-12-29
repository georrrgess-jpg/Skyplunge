'use strict';
// New, self-contained reading tasks for the local chooser, with no model or downloaded corpus.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ranked } = require('../src/main/marker/local');
const { sentences } = require('../src/main/marker/sentences');
const { share, pick } = require('../src/main/marker/choose');

const tasks = [
  {
    name: 'a measured outcome beats a launch announcement',
    point: 'The new route cut travel time by 42 percent during the morning rush.',
    before: [
      'The transit authority launched its latest passenger information website at a public meeting in March.',
      'The meeting brought together residents, school staff and many of the bus drivers from the district.',
      'The next morning a new bus route began serving passengers on the eastern side of the river.',
    ],
    after: [
      'We counted travel time from the first stop near the school to the last stop at the market.',
      'For example, riders can now see their bus on a map by visiting the website.',
      'The route map also displays the location of the transit authority offices and nearby parking.',
      'Printed schedules are available at the main terminal from the information desk beside the ticket windows.',
      'Please visit the transit website to download a copy of the timetable to keep at home.',
    ],
  },
  {
    name: 'a time limit beats a general promise',
    point: 'The supplier must report any leak to the customer no later than 12 hours after discovery.',
    before: [
      'The supplier will provide quarterly reports to the customer under the terms of this agreement.',
      'The parties agree that the supplier may maintain a separate address for each of its facilities.',
      'The customer will provide the supplier with a list of employees authorized to receive these reports.',
    ],
    after: [
      'The agreement describes a leak as a release of any liquid outside the designated storage area.',
      'The parties may update the list of contacts by sending a copy to the designated representative.',
      'Reports from the customer and the supplier are kept together in a register at the regional office.',
      'For convenience the customer may refer to the map in the appendix to this agreement.',
      'The supplier and the customer have read the agreement and agree to keep a copy for their records.',
      'All headings are included for ease of reference and do not affect the interpretation of this agreement.',
    ],
  },
  {
    name: 'a contribution beats a list of earlier tools',
    point: 'We introduce a portable toolkit that enables researchers to measure rainfall under dense foliage.',
    before: [
      { kind: 'h', text: 'Abstract' },
      'Several instruments have been used to monitor rainfall in forests and pastures over the last century.',
      'An earlier software package was first released in 1998 and is still available in the library archives.',
    ],
    after: [
      'The first field station was built in the southern forest near a stream used for irrigation.',
      'At each station we recorded rainfall and wind speed on alternating days over the course of a year.',
      'The accompanying repository contains sample data for two forest locations and an example of a rainfall plot.',
      'For example, users can select a station and compare rainfall with readings in the same region.',
      'The package includes a gallery of forest photographs from volunteers and staff at several field stations.',
      'See the documentation for instructions about installing the package and running the examples on other systems.',
    ],
  },
];

for (const { name, point, before, after } of tasks) test(name, () => {
  const blocks = [...before, point, ...after], cut = sentences(blocks), order = ranked(cut, blocks);
  assert.equal(cut.list[order[0].n - 1].text, point);
  let last = [];
  for (const level of ['less', 'normal', 'more']) {
    const selected = pick(order, cut.list, cut.words, { level });
    assert.ok(selected.some((m) => cut.list[m.n - 1].text === point));
    assert.ok(last.every((m) => selected.includes(m)));
    assert.ok(share(selected, cut.list, cut.words) <= 0.1);
    last = selected;
  }
});

test('Repeated text appears once, while negation, deadlines and permission change the meaning', () => {
  const clause = 'The provider may share customer records with auditors only with prior written consent.',
    exception = 'The provider may share customer records with auditors without prior written consent.',
    deadline = 'The provider must delete all customer records within 30 days.',
    blocks = [clause, clause, exception, deadline, deadline.replace('30', '60'), 'This agreement describes how the provider keeps administrative records for all of its customers.'];
  const cut = sentences(blocks), order = ranked(cut, blocks).map((m) => m.n);
  assert.equal(order.filter((n) => n === 1 || n === 2).length, 1);
  for (const n of [3, 4, 5]) assert.ok(order.slice(0, 4).includes(n));
  assert.equal(order.at(-1), 6);
});

test('The reader’s question can override general importance', () => {
  const { before, point, after } = tasks[1], blocks = [...before, point, ...after];
  const cut = sentences(blocks), order = ranked(cut, blocks, 'Who receives quarterly reports?');
  assert.deepEqual(order[0], { n: 1, kind: 'answer' });
});
