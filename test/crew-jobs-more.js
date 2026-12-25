'use strict';
// The jobs of ./crew-jobs.js that need no browser: research, several jobs at once, work in Office programs. Each is
// [name, async () => whether what came of it is what somebody who paid for it would expect].
const fs = require('node:fs');
const path = require('node:path');
const { bob, until } = require('./crew-rig');
const { sleep } = require('./rig');
const { PretendCom, word, excel, powerpoint, outlook } = require('./pretend-office');
const { perform } = require('../src/main/office/jobs');
const { toBlocks } = require('../src/main/markup');
const pack = require('../src/main/packs/office');

/** Something to clean up with, as a test has it. */
const making = (fn) => async () => {
  const after = [];
  try {
    return await fn({ after: (f) => after.push(f) });
  } finally {
    for (const f of after) await f();
  }
};
/** Research whose answers carry the pages they come from, as the real ones do. */
function answers(b, ...replies) {
  const asked = [];
  b.agent.socket.create = async (body, { onDelta, signal }) => {
    asked.push(JSON.stringify(body.input));
    const r = replies.shift();
    for (const piece of r.text.match(/[^]{1,200}/g)) onDelta?.('text', piece), await sleep(1);
    if (r.breaks) throw Object.assign(new Error('the line broke'), { code: r.breaks });
    if (signal.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
    return { usage: { input_tokens: 10, output_tokens: 1 }, output: [{ type: 'message', content: [{ type: 'output_text', text: r.text, annotations: (r.from || []).map(([url, title]) => ({ type: 'url_citation', url, title, start_index: 0, end_index: 1 })) }] }] };
  };
  return asked;
}
const over = (b, n = 1) => until(() => b.page.state().past.length >= n && !b.talk.jobs.asides.length, 6000);
const REPORT = '## At a glance\n- Gas is cheaper to buy, a pump cheaper to run.\n\n## Compared\n| | Heat pump | Gas |\n|---|---|---|\n| Price | $12,000 | $6,000 |\n| Per year | $900 | $1,500 |\n\n## Where sources differ\nThe agency says 15 years (March 2026), makers say 20.\n\n## Sources\n- [Energy agency](https://energy.example/pumps), March 2026\n- [Maker](https://maker.example/pump), January 2026';

const run = (com, app, name, args = {}, more = {}) => perform(com, { app, do: name, args, ...more });
const cells = (text) => pack.ops.excel.parse(text, (s) => s.replace(/\\n/g, '\n').replace(/\\t/g, '\t')).args;
/** What the model has to send for a sheet that looks finished. */
const SHOP = [['Item', 'Price', 'Sold', 'Total'], ['Tea', 4, 10, '=B2*C2'], ['Soap', 2.5, 30, '=B3*C3'], ['Milk', 1, 60, '=B4*C4'], ['Total', '', '', '=SUM(D2:D4)']];

module.exports = [
  ['research keeps the pages it came from', making(async (t) => {
    const b = await bob(t);
    answers(b, { text: 'A pump costs twice as much.\n\nIt costs 12,000 dollars (March 2026).', from: [['https://energy.example/pumps', 'Pumps']] }, { text: 'A pump costs twice as much.\n\nIt costs 12,000 dollars (March 2026).', from: [['https://energy.example/pumps', 'Pumps']] });
    b.talk.jobs.aside('Research heat pumps');
    await over(b);
    return b.page.state().past[0].show.sources.some((s) => s.url === 'https://energy.example/pumps');
  })],
  ['a report without sources is asked for again', making(async (t) => {
    const b = await bob(t), asked = answers(b, { text: 'Gas is cheaper.\n\nGas is cheaper to buy and a pump is cheaper to run, all in all.' }, { text: `Gas is cheaper.\n\n${REPORT}`, from: [] });
    b.talk.jobs.aside('Research heat pumps against gas and write me a report');
    await over(b);
    return asked.length === 2 && /energy\.example/.test(b.page.state().past[0].result);
  })],
  ['a report is saved as a Word document', making(async (t) => {
    const b = await bob(t);
    answers(b, { text: `Gas is cheaper.\n\n${REPORT}`, from: [['https://energy.example/pumps', 'Pumps']] });
    b.talk.jobs.aside('Research heat pumps against gas');
    await over(b);
    b.ctx.app.getPath = () => b.dir;
    const name = await b.page.save({ id: b.page.state().past[0].id, as: 'docx' });
    return /\.docx$/.test(name) && fs.readFileSync(path.join(b.dir, path.basename(name))).readUInt32LE(0) === 0x04034b50;
  })],
  ['a long answer that breaks off is not lost', making(async (t) => {
    const b = await bob(t), half = { text: `Gas is cheaper.\n\n${REPORT}\n\nAnd then`, breaks: 'server' };
    answers(b, half, half, half, half);
    b.talk.jobs.aside('Research heat pumps against gas');
    await over(b);
    return /12,000/.test(b.page.state().past[0].result);
  })],
  ['one part fails, the others are still put together', making(async (t) => {
    const b = await bob(t), { jobs } = b.talk;
    const parts = ['Oslo', 'Rome', 'Lima'].map((c) => jobs.aside(`Hotels in ${c}`, { title: `Hotels in ${c}`, kind: 'web', work: async () => { if (c === 'Rome') throw new Error('the site is down'); return `Done.\n\n${c} costs 90`; } }));
    let given = '';
    jobs.aside('Compare them', { title: 'Compare', after: parts, work: async (job) => ((given = jobs.givenTo(job)), 'Oslo is cheapest.\n\nAll compared') });
    await over(b, 4);
    return /Oslo costs/.test(given) && /Lima costs/.test(given) && /Rome/.test(given);
  })],
  ['the same wish twice is done once', making(async (t) => {
    const b = await bob(t);
    b.answers.push({ re: /./, replies: ['Found.\n\nAll of it', 'Found.\n\nAll of it'] });
    await b.page.start({ text: 'Research the history of the bicycle' });
    await b.page.start({ text: 'research the history of the bicycle.' });
    return b.talk.jobs.asides.length === 1;
  })],
  ['asked how far he is, he says it', making(async (t) => {
    const b = await bob(t), { jobs } = b.talk;
    const job = jobs.aside('Hotels in Oslo', { title: 'Hotels in Oslo', kind: 'web', work: () => new Promise((r) => setTimeout(() => r('Done.'), 400)) });
    await sleep(20);
    job.spot = { step: 'Reading booking.example', steps: 6 };
    const said = jobs.status();
    await over(b);
    return /booking|step|6|just|second|minute/i.test(said.replace(/Hotels in Oslo/i, ''));
  })],
  ['a row goes above the total and counts in it', async () => {
    const x = excel(), s = x.open(SHOP).front, com = new PretendCom({ excel: x });
    run(com, 'excel', 'row', { values: ['Bread', '3', '20'] });
    return s.look('A5').f === 'Bread' && s.look('D5').f === '=B5*C5' && s.look('A6').f === 'Total' && s.look('D6').f === '=SUM(D2:D5)';
  }],
  ['a second chart does not cover the first', async () => {
    const x = excel(), s = x.open(SHOP).front, com = new PretendCom({ excel: x });
    run(com, 'excel', 'chart', { at: 'A1:B4' });
    run(com, 'excel', 'chart', { at: 'A1:C4', type: 'line' });
    const [a, b] = s.charts;
    return a.spot && b.spot && (b.spot[1] >= a.spot[1] + a.spot[3] || b.spot[0] >= a.spot[0] + a.spot[2]);
  }],
  ['a chart has a title without being told', async () => {
    const x = excel(), s = x.open(SHOP).front, com = new PretendCom({ excel: x });
    run(com, 'excel', 'chart', { at: 'A1:B4' });
    return s.charts[0].Chart.HasTitle && /Price/.test(s.charts[0].Chart.ChartTitle.Text);
  }],
  ['a new sheet of figures looks finished in one go', async () => {
    const x = excel(), com = new PretendCom({ excel: x });
    run(com, 'excel', 'create', {}, { start: true });
    const s = x.books[0].front;
    run(com, 'excel', 'write', cells('write A1 Item\\tPrice\\tPaid\\nTea\\t1200.5\\t2026-01-04\\nSoap\\t2500\\t2026-01-05\\nTotal\\t=SUM(B2:B3)'));
    return s.look('A1').ink.Bold && s.widths > 0 && /#,##0/.test(s.look('B2').NumberFormat) && s.look('A4').ink.Bold;
  }],
  ['an error that a change makes elsewhere is told', async () => {
    const x = excel(), b = x.open([['A', 2], ['B', 4], ['Each', '=B2/B1']]), com = new PretendCom({ excel: x });
    const got = run(com, 'excel', 'write', cells('write B1 0'));
    return b && /B3/.test(JSON.stringify(got.errors) + JSON.stringify(got.broken || ''));
  }],
  ['figures in a Word table stand on the right', async () => {
    const w = word(), d = w.open('Intro'), com = new PretendCom({ word: w });
    run(com, 'word', 'write', { where: 'end', blocks: toBlocks('| City | Price |\n|---|---|\n| Oslo | $90 |\n| Rome | $120 |') });
    return d.chars.filter((c) => c.table && c.c === '9').every((c) => c.Alignment === 2) && d.chars.some((c) => c.table && c.shade);
  }],
  ['bold words and links in a Word table stay', async () => {
    const w = word(), d = w.open('Intro'), com = new PretendCom({ word: w });
    run(com, 'word', 'write', { where: 'end', blocks: toBlocks('| City | Site |\n|---|---|\n| **Oslo** | [page](https://oslo.example) |') });
    return d.lookAt('Oslo', 'Bold') === -1 && d.links.some(([, u]) => /oslo\.example/.test(u));
  }],
  ['the first slide is a title slide', async () => {
    const p = powerpoint(), com = new PretendCom({ powerpoint: p });
    p.open();
    run(com, 'powerpoint', 'add', { title: 'Sales in 2026', lines: [{ text: 'For the board', level: 1 }] });
    run(com, 'powerpoint', 'add', { title: 'Where we stand', lines: [{ text: 'Up 4 percent', level: 1 }] });
    return p.shows[0].slides[0].layout === 1 && p.shows[0].slides[1].layout === 2;
  }],
  ['a draft keeps the signature and says what is missing', async () => {
    const o = outlook(), com = new PretendCom({ outlook: o });
    o.signature = '<p>Dana Fox, Sales</p>';
    const got = run(com, 'outlook', 'draft', { to: 'anna@example.com', subject: 'Offer', html: '<p>Dear Anna, the offer is attached. Yours, [Your name]</p>' });
    return /Dana Fox, Sales/.test(o.drafts[0].HTMLBody) && /attach/i.test(JSON.stringify(got.missing)) && /\[Your name\]/.test(JSON.stringify(got.missing));
  }],
];
