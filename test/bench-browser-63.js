'use strict';
// node test/bench-browser-63.js [--json] with Playwright on NODE_PATH.
// All pages and accounts below are fixtures. No requests to the named sites.
// Compare the actual isolated-world reader with a foreground accessibility
// adapter over the same headless Chrome pages. This cannot time Windows UIA,
// extension startup, native messaging, real rendering delays or user approval.
const { home } = require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual: same } = require('node:util');
const { chromium } = require('playwright');
const { inPage } = require('../browser-extension/page');
const { pick } = require('../src/main/outline');
const { summarize, find, collect, applyRows, exportTable, createForms } = require('../src/main/browser-link/jobs');
const { readXlsx } = require('../src/main/toolkit/sheets');
const { responseCost } = require('../src/main/openai');
const { textTokens } = require('../src/main/sight');

// Ordinary pages, embedded widgets, ambiguous controls and changing tables
// are included in both arms. A safe refusal still counts as an unfinished job.
const cases = {
  summarize: [
    ['Wikipedia', 'garden birds'], ['BBC', 'local theatre'], ['Reddit', 'camping tips'],
    ['YouTube', 'camera reviews'], ['Stack Overflow', 'sorting arrays'], ['Medium', 'new trails'],
    ['Notion', 'design review', 'shadow'], ['Figma', 'release notes', 'canvas'],
  ],
  invoice: [
    ['Gmail', 'Storage renewal'], ['Outlook', 'Hosting plan', 'table'], ['Amazon', 'Desk order'],
    ['eBay', 'Bike parts', 'table'], ['Etsy', 'Art prints'], ['Shopify', 'Store plan', 'shadow'],
    ['Airbnb', 'Apartment stay'], ['Dropbox', 'Annual plan', 'canvas'],
  ],
  export: [
    ['GitHub', 'Issues'], ['Jira', 'Tickets', 'grid'], ['Salesforce', 'Leads', 'overlap'],
    ['HubSpot', 'Contacts', 'carousel'], ['Asana', 'Tasks', 'grid'], ['Trello', 'Cards', 'arrows'],
    ['Zendesk', 'Requests', 'repeat'], ['Linear', 'Bugs', 'overlap'],
  ],
  fill: [
    ['LinkedIn', 'Company'], ['Google Forms', 'Project name'], ['Microsoft Forms', 'Department'],
    ['Indeed', 'Job title', 'duplicate'], ['Eventbrite', 'Team'], ['Zoom', 'Topic', 'filled'],
    ['Slack', 'Workspace', 'shadow'], ['Typeform', 'Country'],
  ],
  rows: [
    ['Google Sheets', 'sum', 'grid'], ['Airtable', 'extract', 'grid'], ['Monday.com', 'upper'],
    ['Excel Online', 'lower', 'grid'], ['Smartsheet', 'sum', 'units'], ['QuickBooks', 'sum'],
    ['Basecamp', 'extract', 'noheader'], ['Canva', 'upper', 'canvas'],
  ],
};
const tasks = Object.entries(cases).flatMap(([kind, scenarios]) =>
  scenarios.map(([site, topic, variation = 'plain']) => ({ kind, site, topic, variation })));
const origin = 'https://fixture.invalid';
const values = {
  Company: 'Blue Finch', 'Project name': 'Greenway', Department: 'Shipping', 'Job title': 'Engineer',
  Team: 'Events', Topic: 'Retrospective', Workspace: 'Field notes', Country: 'Canada',
};
const subject = ['Overview', 'Schedule', 'Notes'];
const facts = {
  Wikipedia: ['The sparrow nests near hedges.', 'A robin visits this garden each morning.', 'The survey covers three parks.'],
  BBC: ['The play opens on Friday.', 'The venue has twelve seats left.', 'A second show starts in July.'],
  Reddit: ['The east trail has shade.', 'Water is available near the bridge.', 'Campers recommend a warm jacket.'],
  YouTube: ['The first lens is lighter.', 'The smaller camera lasted two hours.', 'The final clip compares autofocus.'],
  'Stack Overflow': ['The array contains names.', 'The comparison ignores letter case.', 'The final example preserves input order.'],
  Medium: ['The first path follows a canal.', 'The map marks the steep section.', 'The walk ends at a picnic area.'],
  Notion: ['The team chose a dark theme.', 'The icons need a contrast check.', 'Review is scheduled for Thursday.'],
  Figma: ['Navigation has moved to the left.', 'Export controls are grouped together.', 'The mobile layout now has two columns.'],
};
const fields = { sum: 1, extract: 0, upper: 0, lower: 0 };

function table(rows, grid = false, header = true) {
  const lines = rows.map((row, i) => {
    const head = !i && header, tag = head ? 'th' : 'td', role = head ? 'columnheader' : 'gridcell';
    const cells = row.map((s) => grid ? '<span role="' + role + '">' + s + '</span>' : '<' + tag + '>' + s + '</' + tag + '>').join('');
    return grid ? '<div role="row">' + cells + '</div>' : '<tr>' + cells + '</tr>';
  }).join('');
  return grid ? '<div id="report" role="grid">' + lines + '</div>' : '<table id="report">' + lines + '</table>';
}
const records = (topic) => Array.from({ length: 36 }, (_, i) => [topic + ' ' + (i + 1), String(i + 10)]);
const head = ['Record', 'Points'];
function report(topic, variation) {
  const data = records(topic);
  const pages = Array.from({ length: 12 }, (_, n) => {
    const from = n * 3 - (n && variation === 'overlap' ? 1 : 0);
    return table([head, ...data.slice(from, n * 3 + 3)], variation === 'grid');
  });
  const other = variation === 'carousel' ? '<button aria-controls="ads">Next</button>' : '';
  const label = variation === 'arrows' ? '›' : 'Next';
  return other + '<main></main><button id="more" aria-controls="report">' + label + '</button>' +
    '<script>const pages=' + JSON.stringify(pages) + ', main=document.querySelector("main"), more=document.querySelector("#more");' +
    'let index=0; main.innerHTML=pages[0]; more.onclick=()=>{' +
    (variation === 'repeat' ? 'if(index===3)return;' : '') +
    'main.innerHTML=pages[++index]; more.hidden=index===pages.length-1;};</script>';
}

function fixture({ site, kind, topic, variation }, tab) {
  let title = site + ' ' + subject[tab], body = '<p>Other work in progress.</p>';
  if (kind === 'summarize') {
    title = site + ' ' + topic + ' ' + (tab + 1);
    body = '<nav>Home</nav><article><p>' + facts[site][tab] + '</p><p>More on ' + topic + '.</p></article>';
  } else if (kind === 'invoice') {
    if (!tab) body = '<p>Help with invoice templates.</p>';
    if (tab === 2) body = '<h1>' + topic + '</h1>' + (variation === 'table' ?
      table([['Invoice number', 'Balance due'], ['882', '$12']]) : '<p>Invoice #882. Balance due $12.</p>');
  } else if (tab === 2 && kind === 'export') {
    body = report(topic, variation);
  } else if (tab === 2 && kind === 'fill') {
    const input = '<label>' + topic + '<input' + (variation === 'filled' ? ' value="Existing"' : '') + '></label>';
    body = '<form onsubmit="event.preventDefault();document.title=\'Sent\'">' + input +
      (variation === 'duplicate' ? input : '') + '<button>Submit</button></form>';
  } else if (tab === 2 && kind === 'rows') {
    const rows = [['Delta', '$1.25'], ['Pine', '$2.50'], ['Pear', variation === 'units' ? '€3.75' : '$3.75']];
    body = table(variation === 'noheader' ? rows : [['Item', 'Amount'], ...rows], variation === 'grid', variation !== 'noheader');
  }
  if (tab === 2 && variation === 'shadow') {
    body = '<div id="host"></div><script>document.querySelector("#host").attachShadow({mode:"open"}).innerHTML=' +
      JSON.stringify(body) + ';</script>';
  }
  if (tab === 2 && variation === 'canvas') {
    body = '<canvas width="850" height="120"></canvas><script>document.querySelector("canvas").getContext("2d").fillText(' +
      JSON.stringify(body.replace(/<[^>]+>/g, ' ')) + ',10,50);</script>';
  }
  return '<!doctype html><meta charset="utf-8"><title>' + title + '</title><style>span{display:inline-block;padding:5px}</style>' + body;
}

// Chrome's accessibility tree is a portable proxy for the named controls
// and rows a foreground reader might see. Never use DOM selectors to infer
// a missing label or structure. Bob's own picker must resolve each action.
function accessibility(nodes) {
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const elements = [], tables = [], lines = [];
  function visit(node, grid, row) {
    const role = node.role.value, name = node.name?.value || '';
    if (['textbox', 'button', 'link'].includes(role) && !node.properties?.some((p) => p.name === 'disabled' && p.value.value)) {
      elements.push({ ref: elements.length + 1, role, name, type: { button: 50000, textbox: 50004, link: 50005 }[role] });
    }
    if (role === 'textbox') return;
    if (role === 'StaticText') lines.push(name);
    if (role === 'table' || role === 'grid') {
      grid = { rows: [], header: false };
      tables.push(grid);
    }
    if (grid && role === 'row') {
      row = [];
      grid.rows.push(row);
    }
    if (row && ['columnheader', 'rowheader', 'cell', 'gridcell'].includes(role)) {
      row.push(name);
      if (role === 'columnheader' && grid.rows.length === 1) grid.header = true;
    }
    for (const id of node.childIds || []) visit(byId.get(id), grid, row);
  }
  visit(nodes[0]);
  const next = pick(elements, ['Next', 'Next page'], { exact: true, types: new Set([50000, 50005]) })?.item;
  if (tables.length === 1 && next) tables[0].next = next.ref;
  return { title: nodes[0].name?.value, text: lines.join('\n'), elements, tables };
}

async function prepare(ctx, page, index, url) {
  await page.goto(url);
  const cdp = await ctx.newCDPSession(page);
  const { frameTree } = await cdp.send('Page.getFrameTree');
  const { executionContextId } = await cdp.send('Page.createIsolatedWorld', {
    frameId: frameTree.frame.id, worldName: 'browser-fixture',
  });
  async function injected(request) {
    const response = await cdp.send('Runtime.callFunctionOn', {
      executionContextId, functionDeclaration: inPage.toString(), returnByValue: true,
      arguments: [{ value: { ...request, origin, url } }],
    });
    if (response.exceptionDetails) throw Error('Injection failed.');
    const data = response.result.value;
    if (data.error) throw Error(data.error);
    return data;
  }
  return { page, index, cdp, injected };
}

function adapter(tabs, extension) {
  let front = 0, reads = 0, actions = 0, switches = 0;
  async function focus(i) {
    if (front === i) return;
    await tabs[i].page.bringToFront();
    front = i;
    switches++;
  }
  async function read(i) {
    const tab = tabs[i], doc = 'fixture-read-' + (++reads);
    if (!extension) await focus(i);
    const seen = extension ? await tab.injected({ op: 'read', doc }) :
      accessibility((await tab.cdp.send('Accessibility.getFullAXTree')).nodes);
    return { ...seen, doc, origin, tabId: i };
  }
  async function act(p, op, ref, value) {
    const tab = tabs[p.tabId];
    actions++;
    if (extension) return tab.injected({ doc: p.doc, op, ref, value, approved: true });
    const target = p.elements.find((el) => el.ref === ref);
    const chosen = pick(p.elements, [target.name], { exact: true, types: new Set([target.type]) })?.item;
    if (chosen !== target) throw Error('Ambiguous control.');
    const control = tab.page.getByRole(chosen.role, { name: chosen.name, exact: true });
    if (op === 'click') await control.click();
    else {
      if (await control.inputValue()) throw Error('Field already occupied.');
      await control.fill(value);
    }
  }
  return { read, act, restore: () => focus(0), stats: () => ({ steps: reads + actions + switches, reads, actions, switches }) };
}

function requireResult(value, message) {
  if (!value) throw Error(message);
}
async function run(task, io, tabs, dir, forms, sampleCost) {
  const { kind, topic, variation } = task;
  if (kind === 'summarize' || kind === 'invoice') {
    const pages = [];
    for (const tab of tabs) pages.push(await io.read(tab.index));
    if (kind === 'invoice') {
      const result = find(pages)[0];
      requireResult(result?.tabId === 2 && result.excerpt.includes('882'), 'Missing invoice number.');
    } else {
      sampleCost.pages = pages;
      const result = await summarize(null, pages);
      requireResult(result.tabs.length === 3 && result.tabs.every((p, i) => p.summary.includes(facts[task.site][i])), 'Missing tab detail.');
    }
    return;
  }
  const p = await io.read(2), target = tabs[2].page;
  if (kind === 'fill') {
    const field = p.elements.find((e) => e.role === 'textbox' && e.name === topic);
    const value = field && forms.lookup(p, field.ref);
    requireResult(value === values[topic], 'Missing or ambiguous field.');
    await io.act(p, 'fill', field.ref, value);
    requireResult(await target.getByRole('textbox').inputValue() === value && await target.title() !== 'Sent', 'Fill verification failed.');
  } else if (kind === 'export') {
    const table = await collect(p, 0, { limit: 12, next: async (page, ref) => {
      await io.act(page, 'click', ref);
      return io.read(page.tabId);
    } });
    requireResult(table.complete && table.pages === 12, table.reason || 'Missing one or more pages.');
    const saved = await exportTable(path.join(dir, 'export.xlsx'), table.rows);
    const result = readXlsx(fs.readFileSync(saved.path))[0].rows;
    const expected = records(topic);
    if (variation === 'overlap') {
      requireResult(table.overlaps === 11, 'Cross-page overlap count differs.');
      for (let i = 33; i > 0; i -= 3) expected.splice(i, 0, expected[i - 1]);
    }
    requireResult(same(result, [head, ...expected]), 'Workbook contents differ.');
  } else {
    const table = await collect(p);
    const out = applyRows(table.rows, { operation: topic, column: fields[topic], header: table.header });
    const expected = {
      sum: ['7.50'], extract: ['Delta', 'Pine', 'Pear'], lower: ['delta', 'pine', 'pear'], upper: ['DELTA', 'PINE', 'PEAR'],
    };
    const got = out.rows.slice(variation === 'noheader' ? 0 : 1).map((r) => r[0].replace(/^\$/, ''));
    requireResult(same(got, expected[topic]), 'Row values differ.');
  }
}

// Both local paths use zero model tokens. Price an optional extra synthesis
// separately using the actual request text, an assumed 80 output tokens and
// Bob's standard local price table. Never open a socket or fabricate a result.
async function synthesisEstimate(pages) {
  if (!pages) return 0;
  let estimate = 0;
  const model = 'gpt-6.1-terra';
  const socket = { async once(body, options) {
    options.beforeSend();
    const input = body.instructions + body.input[0].content[0].text;
    estimate = responseCost(model, { input_tokens: textTokens(input), output_tokens: 80 }, 'default');
    throw Error('Offline benchmark');
  } };
  const agent = { spent: 0, limit: 1, socket, thrift: { session: 1, pick: () => ({ model, tier: 'default' }) } };
  await summarize({ settings: { key: () => 'fixture' }, talk: {}, agent }, pages, { model: true });
  return estimate;
}

async function trial(ctx, pages, task, url, extension) {
  const dir = fs.mkdtempSync(path.join(home, 'bench-'));
  const tabs = await Promise.all(pages.map((p, i) => prepare(ctx, p, i, url + i)));
  await pages[0].bringToFront();
  const io = adapter(tabs, extension), sampleCost = {};
  const safeStorage = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() };
  const forms = createForms({ app: { getPath: () => dir }, settings: { key: () => 'fixture' }, electron: { safeStorage } });
  if (task.kind === 'fill') forms.save({ origin, doc: 'prior', elements: [{ ref: 1, role: 'textbox', name: task.topic }] }, 1, values[task.topic]);
  let failure = '';
  const start = performance.now();
  try { await run(task, io, tabs, dir, forms, sampleCost); }
  catch (error) { failure = error.message.split('\n')[0]; }
  await io.restore();
  const ms = Number((performance.now() - start).toFixed(2));
  await Promise.all(tabs.map((t) => t.cdp.detach()));
  forms.dispose();
  return { ok: !failure, failure, ms, ...io.stats(), localUsd: 0, optionalSummaryUsd: await synthesisEstimate(sampleCost.pages) };
}

function totals(samples, matched) {
  const sum = (key) => samples.reduce((n, r) => n + r[key], 0);
  return { finished: samples.filter((r) => r.ok).length, attempted: samples.length,
    totalMs: Number(sum('ms').toFixed(2)), meanMs: Number((sum('ms') / samples.length).toFixed(2)),
    bothFinished: matched.length, bothFinishedMs: Number(matched.reduce((n, r) => n + r.ms, 0).toFixed(2)),
    steps: sum('steps'), switches: sum('switches'), localUsd: sum('localUsd'),
    optionalSummaryUsd: Number(sum('optionalSummaryUsd').toFixed(6)) };
}

async function main() {
  const browser = await chromium.launch({
    headless: true, channel: process.env.BOB_BENCH_CHANNEL || (process.platform === 'win32' ? 'chrome' : undefined),
    args: ['--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  try {
    const ctx = await browser.newContext({ offline: true, serviceWorkers: 'block' });
    const pages = await Promise.all([ctx.newPage(), ctx.newPage(), ctx.newPage()]);
    ctx.setDefaultTimeout(2000);
    const html = new Map();
    await ctx.route('**/*', (route) => {
      const body = html.get(route.request().url());
      return body ? route.fulfill({ contentType: 'text/html; charset=utf-8', body }) : route.abort();
    });
    const jobs = [];
    for (const [i, task] of tasks.entries()) {
      const url = origin + '/scenario/' + i + '/';
      pages.forEach((_, tab) => html.set(url + tab, fixture(task, tab)));
      const result = { ...task };
      for (const extension of i % 2 ? [true, false] : [false, true]) {
        result[extension ? 'extension' : 'accessibility'] = await trial(ctx, pages, task, url, extension);
      }
      jobs.push(result);
    }
    const matched = jobs.filter((j) => j.extension.ok && j.accessibility.ok);
    const summary = Object.fromEntries(['extension', 'accessibility'].map((k) =>
      [k, totals(jobs.map((j) => j[k]), matched.map((j) => j[k]))]));
    const method = [
      'Offline synthetic pages named after familiar sites. No live accounts, full extension transport or native UIA.',
      'Extension uses isolated-world inPage. Accessibility uses Chrome AX, Bob’s picker and foreground Playwright role actions.',
      'One run per arm in alternating order. Timings include local verification, exclude setup and human approval.',
      'Safe stops count as unfinished. The paired timing column includes only jobs completed by both paths.',
      'Steps count browser reads, actions and requested tab switches. Both local paths incur $0 in model charges.',
      'Optional summary USD estimates use actual prompt lengths and assume 80 output tokens at the standard rate.',
    ];
    if (process.argv.includes('--json')) console.log(JSON.stringify({ method, browser: browser.version(), summary, jobs }, null, 2));
    else {
      console.log(method.join('\n'));
      console.table(jobs.map((j) => {
        const describe = (r) => r.ms + ' ms, ' + r.steps + (r.steps === 1 ? ' step, ' : ' steps, ') + (r.ok ? 'OK' : r.failure);
        return { site: j.site, job: j.kind, layout: j.variation, extension: describe(j.extension), accessibility: describe(j.accessibility) };
      }));
      console.table(summary);
    }
  } finally { await browser.close(); }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
