'use strict';
const { randomUUID } = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');
const { channel, blocked, errorText, foreground, same, plain } = require('./channel');
const { choices } = require('./intent');
const jobs = require('./jobs');
const current = (p) => ({ browser: p.browser, origin: p.origin, tabId: p.tabId });
const tools = new Set(['click','fill','scroll','reuse','rows','table','apply','export','remember']);
function controller(ctx, { host, ledger, forms, check, changed, confirm, save }) {
  let ch, state, selected, data, source, lock, timer, pending;
  const blank = (message = '') => ({ tabs: [], grants: [], message, revision: randomUUID() });
  state = blank();
  function view() {
    return { ...state, ...host.status(), busy: !!lock, sites: ledger.sites(), remembered: forms.count() };
  }
  function restart(message) {
    clearTimeout(timer);
    const old = ch;
    ch = lock = selected = data = source = pending = null;
    state = blank(message);
    changed();
    return old?.close();
  }
  function stopped(browser, id) {
    if (ch?.has(browser, id) || (id == null && state.tabs.some((t) => t.browser === browser))) restart('Browser work stopped.');
  }
  function show(p, purpose = '') {
    selected = p;
    data = source = null;
    state.table = null;
    state.sheet = { ...current(p), title: p.title, text: p.text, purpose,
      controls: p.elements.map((e) => ({ ...e, saved: e.role === 'textbox' && forms.lookup(p,e.ref) !== null })),
      tables: p.tables.map((t) => ({ size: t.rows.length, headings: t.rows[0]?.slice(0,6), more: !!t.next, truncated: !!t.truncated })) };
  }
  function preview(info) {
    state.table = { ...info, count: data.length, width: data[0]?.length || 0, sample: data.slice(0,6).map((r) => r.slice(0,8)) };
  }
  async function run(args, visit = () => {}, front = null) {
    check();
    visit();
    const { op, browser } = args;
    if (op === 'stop') { await restart('Browser work stopped.'); return; }
    if (lock) throw blocked('A browser step is in progress. You can stop it at any time.');
    if (args.revision !== state.revision && (tools.has(op) || ['revoke','read'].includes(op))) throw blocked('That view changed. Choose again.');
    const token = lock = {};
    const c = ch ||= channel(ctx, host, ledger, check);
    const guard = () => { c.guard(); visit(); if (lock !== token) throw blocked('Browser work stopped.'); };
    const ask = async (...a) => { guard(); const yes = await confirm(...a); guard(); return yes === true; };
    clearTimeout(timer);
    state.message = '';
    state.revision = randomUUID();
    changed();
    try {
      if (['setup','remove'].includes(op)) {
        if (!Object.hasOwn(choices,browser) || !host.status().supported) throw blocked('Browser links need Bob for Windows.');
        if (!await ask(op === 'setup' ? 'Set up ' + choices[browser] + '?' : 'Remove the ' + choices[browser] + ' link?',
          op === 'setup' ? 'Register Bob’s local browser link for this Windows user and open the extension manager. You decide whether to load the extension. Once connected, Bob sees the addresses of open sites, without titles or text. Text from a site you allow can go to OpenAI when you give Bob a task there.' :
          'Disconnect Bob and remove his local registration. Remove the extension itself in the browser. Revoke saved access first if needed.')) return;
        await Promise.all(state.tabs.map((t) => c.end(t)));
        guard();
        selected = source = data = pending = null;
        state = blank();
        const result = await host[op](browser);
        guard();
        state.message = result.message;
        state.setup = { browser, path: result.path, page: result.page };
        return;
      }
      if (op === 'clear' || op === 'forget') {
        if (await ask(op === 'clear' ? 'Clear today’s site activity?' : 'Forget all saved browser form values?', 'This removes these entries from Bob on this PC. Site permissions stay as they are.')) {
          if (op === 'clear') ledger.clear(); else forms.forget();
          if (selected) show(selected);
          state.message = 'Removed from this PC.';
        }
        return;
      }
      const connected = host.status().connected;
      if (!connected.length) throw blocked('Connect a browser to start. Your usual screen controls still work.');
      if (op === 'grants' || op === 'revoke') {
        if (op === 'revoke') {
          const grant = state.grants.find((g) => g.origin === args.origin && g.browser === browser);
          if (!grant || !await ask('Reset this site to Ask?', grant.origin + ' in ' + choices[browser] + ' will need a new decision.')) return;
          if (selected) await c.end(selected);
          if (pending) await c.end(pending);
          guard();
          await c.request(browser, { op: 'revoke', origin: grant.origin });
          guard();
          state = blank('Site permission reset.');
          selected = data = source = pending = null;
        }
        state.grants = (await Promise.all(connected.map((b) => c.grants(b)))).flat();
        return;
      }
      const bulk = op === 'summary' || op === 'find';
      const load = op === 'tabs' || op === 'read' || bulk || (front && !['click','fill'].includes(op));
      if (load) {
        let target = args.tab && state.tabs.find((v) => same(v, args.tab));
        if (args.tab && !target) throw blocked('Choose a tab from the current list.');
        if (front && !bulk && op !== 'tabs') target = await foreground(ctx, c, front);
        if (selected && !same(selected,target)) await c.end(selected);
        if (pending && !same(pending,target)) await c.end(pending);
        guard();
        selected = data = source = pending = null;
        const tabs = (await Promise.all(connected.map((b) => c.tabs(b)))).flat();
        guard();
        state = { ...blank(), tabs };
        if (!tabs.length) throw blocked('No eligible tabs. Private and sensitive pages are excluded.');
        if (op === 'tabs') return;
        if (bulk) {
          const query = plain(args.query,120);
          if (op === 'find' && !query) throw blocked('Enter something to find.');
          const eligible = tabs.filter((t) => t.permission === 'always');
          const pages = [];
          let skipped = tabs.length - eligible.length;
          if (args.model && !await ask('Ask OpenAI for a combined summary?', 'This sends titles and short excerpts from allowed tabs. You can choose the local summary instead.')) return;
          let summary;
          try {
            for (const t of eligible) {
              guard();
              state.message = 'Reading allowed tabs · ' + (pages.length + 1) + ' of ' + eligible.length;
              changed();
              try {
                const p = await c.read(t);
                pages.push(p);
              } catch (e) {
                guard();
                if (!['BLOCKED','STALE','PERMISSION'].includes(e.code)) throw e;
                skipped++;
              }
            }
            guard();
            summary = op === 'summary' && await jobs.summarize(ctx, pages, { signal: c.signal, model: args.model === true, guard });
            guard();
            state.results = summary ? summary.tabs : jobs.find(pages,query);
          } finally {
            await Promise.all(eligible.map((t) => c.end(t)));
          }
          guard();
          state.headline = summary ? (summary.usedModel ? summary.text : summary.reason) : 'Matches for “' + query + '”';
          state.message = pages.length + ' tabs read · ' + skipped + ' skipped. ' + (skipped ? 'Bulk work only includes sites you have opened to Bob.' : '');
          return;
        }
        const tab = tabs.find((t) => same(target,t));
        if (!tab) throw blocked('Pick the tab to work in. It can stay in the background.');
        pending = tab;
        const p = await c.read(tab);
        guard();
        pending = null;
        show(p, op);
        if (op === 'read') return;
      }
      if (!tools.has(op) || (!selected && !(['apply','export'].includes(op) && source))) throw blocked('Read the tab first.');
      const p = selected;
      if (front && ['click', 'fill'].includes(op)) {
        const visible = await foreground(ctx, c, front);
        guard();
        if (!same(p, visible)) throw blocked('The selected tab isn’t in front. Choose the intended tab in Browser link.');
      }
      const approve = ({ op, origin, name, ref, value }) => ask(
        op === 'fill' ? 'Fill this field?' : 'Press this control?',
        origin + '\n' + ref + ' · “' + name + '”' + (value ? '\nValue: ' + value : '\nThis may submit, buy or delete something. Check the page first.'));
      if (op === 'reuse') {
        const eligible = state.sheet.controls.filter((e) => e.saved);
        if (eligible.length !== 1 && !args.ref) {
          state.message = eligible.length ? 'Choose a saved field to review before filling.' : 'No matching saved values for this form.';
          state.sheet.purpose = 'reuse';
          return;
        }
        const ref = args.ref || eligible[0].ref, value = forms.lookup(p, ref);
        if (!value) throw blocked('No saved value matches that field on this site.');
        args = { op: 'fill', ref, value, always: true };
      }
      if (op === 'remember') {
        const field = p.elements.find((e) => e.ref === args.ref);
        if (field && await ask('Remember this value on this PC?', p.origin + '\n“' + field.name + '”\n' + plain(args.value,120))) {
          forms.save(p, args.ref, args.value);
          show(p);
          state.message = 'Saved for this field on this site. I’ll ask again before filling it.';
        }
        return;
      }
      if (['click','fill','scroll'].includes(args.op)) {
        const result = await c.action(p, args.op, { ref: args.ref, value: args.value, direction: args.direction, approve, always: args.always === true, said: String(args.value || '') });
        guard();
        if (args.op === 'click') {
          selected = data = source = state.sheet = state.table = null;
          state.message = 'Pressed. Check the result or read the tab again.';
          await c.end(p);
        } else {
          show(await c.read(p));
          state.message = args.op === 'fill' ? 'Filled the field.' : result.moved ? 'Scrolled.' : 'Already at the edge of the page.';
        }
        return;
      }

      if (op === 'table' || op === 'rows') {
        if (!p.tables.length) throw blocked('I couldn’t identify a table here.');
        if (args.index == null && p.tables.length !== 1) { state.message = 'Choose the table below.'; return; }
        const index = args.index ?? 0, limit = args.limit ?? (op === 'rows' ? 1 : 12);
        let page = 1;
        const next = async (last, ref) => {
          guard();
          await c.action(last, 'click', { ref, approve: ({ origin, name }) =>
            ask('Go to page ' + (++page) + ' of up to ' + limit + '?', origin + '\nPress “' + name + '” to continue reading this table.') });
          // Let a same-site navigation settle. Retry reads only, never the click.
          const before = JSON.stringify(last.tables[index].rows);
          for (const wait of [180,350,700,1100,1600]) {
            await sleep(wait, undefined, { signal: c.signal });
            guard();
            try {
              const after = await c.read(last);
              if (JSON.stringify(after.tables[index]?.rows) !== before && after.tables[index]?.rows?.length) return after;
            } catch (e) { if (e.code !== 'STALE') throw e; }
          }
          throw blocked('The table didn’t advance. Check the tab before trying again.');
        };
        const result = await jobs.collect(p,index,{ next, limit, signal: c.signal });
        guard();
        data = source = result.rows;
        const { pages, header, overlaps, complete, reason } = result;
        preview({ pages, header, overlaps, complete, reason, sourceWidth: source[0]?.length });
        state.message = (reason || 'Ready to review.') + (overlaps ? ' ' + overlaps + ' matching rows across pages kept.' : '');
        if (pages > 1) { state.sheet = selected = null; await c.end(p); }
        if (op === 'rows' || !front || !complete) return;
      }
      if (op === 'apply') {
        if (!source?.length) throw blocked('Collect a table first.');
        const step = args.operation === 'reset' ? { rows: source } :
          jobs.applyRows(source, { operation: args.operation, column: args.column, header: state.table.header });
        data = step.rows;
        preview({ ...state.table, operation: args.operation, value: step.value });
        state.message = 'Updated the local preview. The website is unchanged.';
        return;
      }
      if (op === 'export' || op === 'table') {
        if (!data?.length) throw blocked('Collect a table first.');
        if (!state.table.complete && !await ask('Save only the visible portion?', state.table.reason)) return;
        const destination = await save();
        guard();
        if (!destination) return;
        const saved = await jobs.exportTable(destination,data,{ signal: c.signal, guard });
        state.message = 'Saved ' + saved.rows + ' rows from ' + state.table.pages + ' page(s) to a new Excel file.';
      }
    } catch (e) {
      if (lock !== token) return;
      state.message = errorText(e);
      if (e.code !== 'PERMISSION' && pending) { await c.end(pending); pending = null; }
      if (e.code && selected) {
        await c.end(selected);
        selected = state.sheet = null;
      }
    } finally {
      if (lock === token) {
        lock = null;
        changed();
        timer = setTimeout(() => restart('Tab access expired. Read the tab again to continue.'), 5 * 60000);
        timer.unref?.();
      }
    }
  }
  return { view, run, restart, stopped, inUse: () => !!(lock || selected || pending) };
}
module.exports = { controller };
