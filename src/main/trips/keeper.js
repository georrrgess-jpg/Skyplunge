// One encrypted record per trip. Revalidate the visit, account and revision after every asynchronous step.
'use strict';
const path = require('node:path');
const fs = require('node:fs/promises');
const { Vault } = require('../connect/vault');
const { ownerOf } = require('../browser-link/activity');
const { reviewed, parse, clean, email } = require('./booking');
const { command, answer, filter, timeline, combine, mergeStatus, bound } = require('./plan');
const { departureDay, travelDay, provider, carrier, offer } = require('./status');
const { mailboxes, accountOf, search, open, updates } = require('./mail');
const { DAY } = require('./time');
const INTERVAL = 15 * 60e3;
// Which words a trip's checks were agreed to with. An approval that carries no such mark was given for "each departure day".
const LANDED = 'until landed';
const full = 'Save up to 24 trips. Remove one before adding another.';
function keeper(ctx, { now = Date.now, paid, readStatus = provider(ctx, paid) } = {}) {
  const electron = ctx.electron || require('electron'), { agent, home, talk } = ctx;
  const db = new Vault({ file: path.join(ctx.app.getPath('userData'), 'trips-private.json'), safe: electron.safeStorage });
  let selected, query = {}, candidates, active, pending, timer, stopped = false;
  const owner = ownerOf(ctx);
  function safe() {
    if (stopped || ownerOf(ctx) !== owner || talk.fromPreviousAccount?.() || agent.assistPrivate?.()) throw Error('Open Trip Keeper again outside private mode.');
  }
  const mine = () => db.list('trip').filter((r) => r.owner === owner && ownerOf(ctx) === owner);
  const list = () => mine().map((r) => ({ id: r.id, at: r.added, name: 'Trip · ' + r.count + ' bookings' })).reverse();
  const entry = (id) => {
    safe();
    const row = mine().find((r) => r.id === id);
    if (!row) throw Error('Choose a saved trip again.');
    return row;
  };
  function read(id) { return db.secret(entry(id).id); }
  function save(id, trip) {
    safe();
    const meta = { kind: 'trip', owner, count: trip.legs.length, watching: !!trip.watching, revision: (id ? entry(id).revision : 0) + 1 };
    if (id) db.update(id, meta, trip);
    else {
      if (mine().length >= 24) throw Error(full);
      id = db.add(meta, trip).id;
    }
    schedule();
    return id;
  }
  function drop(id) {
    entry(id);
    pending?.abort();
    db.remove(id);
    if (selected === id) { selected = null; query = {}; }
    schedule();
    home.tell('trips', { refresh: true });
  }
  function pick() {
    if (selected && mine().some((r) => r.id === selected)) return selected;
    const summaries = mine().map((e) => {
      const { legs } = read(e.id);
      return { id: e.id, next: legs.find((r) => r.finish >= now())?.begin ?? Infinity };
    });
    return selected = summaries.reverse().sort((a, b) => a.next - b.next)[0]?.id;
  }
  /** An older approval that could be made wider. Asked on the page only, and no more once it was answered. */
  const offers = (trip) => !!trip.watching && trip.terms !== LANDED && !trip.answered &&
    trip.legs.some((r) => r.kind === 'flight' && carrier(r.number) && (r.finish || r.begin) > now());
  /** What he would do, in the words that are put to them. */
  function question(trip, mailId) {
    const watches = trip.legs.filter((r) => r.kind === 'flight' && carrier(r.number));
    const sites = [...new Set(watches.filter((r) => r.statusUrl).map((r) => new URL(r.statusUrl).hostname))];
    if (!watches.length || !mailId && !sites.length && !paid) throw Error('Choose a connected mailbox or add an airline status result link to a supported flight.');
    const mailbox = mailId && accountOf(ctx, mailId).a;
    const scope = [mailbox && 'read matching airline updates in ' + mailbox.address, sites.length && 'read public results at ' + sites.join(', '), paid && 'check the flight provider'].filter(Boolean).join(' and ');
    return { mailbox, text: 'From a few hours before each flight until it has landed, ' + scope + ' every 15 minutes while Bob runs?' };
  }
  function view() {
    safe();
    const id = pick(), trip = id && read(id);
    const plan = trip && timeline(trip, now());
    return {
      trips: mine().map(({ id }) => ({ id, name: read(id).name })).reverse(), id, mailboxes: mailboxes(ctx),
      ...(trip && { name: trip.name, revision: entry(id).revision, watching: trip.watching, landing: trip.terms === LANDED, offer: offers(trip), mailId: trip.mailId, checked: trip.checked,
        report: trip.report, margin: trip.margin, plan, highlights: query.kind || query.day ? filter(plan.rows, query, now()).map((r) => r.id) : [], query }),
    };
  }
  function spoken(text) {
    safe();
    query = command(text) || {};
    const id = pick();
    home.open('trips');
    home.tell('trips', { refresh: true, spoken: true });
    if (!id) return 'Add a booking in Trip Keeper and I can show the plan.';
    const rows = timeline(read(id), now()).rows;
    return answer(rows, query, now());
  }
  function alert() {
    const body = 'A travel update may affect your plans. Open Trip Keeper to check.';
    if (electron.Notification?.isSupported?.()) {
      const msg = new electron.Notification({ title: 'Bob · Trip Keeper', body });
      msg.on?.('click', () => { if (ownerOf(ctx) === owner && !stopped && !agent.assistPrivate?.()) home.open('trips'); });
      msg.show();
    } else talk.emit('local-caption', { kind: 'say', text: body });
  }
  // One check at a time, no pages between checks. A failed read never erases an earlier warning.
  async function poll(only) {
    if (pending || stopped) return;
    safe();
    const mineNow = pending = new AbortController();
    try {
      for (const row of mine()) {
        if (!row.watching || only && only !== row.id) continue;
        const trip = read(row.id), revision = row.revision, time = now();
        if (!only && time - (trip.checked || 0) < INTERVAL) continue;
        const check = () => {
          safe();
          mineNow.signal.throwIfAborted();
          if (entry(row.id).revision !== revision) throw Error('The trip changed.');
        };
        let tried = 0, found = 0, changed = false, failed = 0;
        for (const leg of trip.legs) {
          if (!(trip.terms === LANDED ? travelDay : departureDay)(leg, time)) continue;
          check();
          let site, mail;
          if (leg.statusUrl || paid) {
            tried++;
            try { site = await readStatus(leg, AbortSignal.any([mineNow.signal, AbortSignal.timeout(30000)]), time); }
            catch { failed++; }
            check();
          }
          if (trip.mailId && carrier(leg.number)) {
            tried++;
            try { mail = await updates(ctx, trip.mailId, leg, time, check); }
            catch { failed++; }
            check();
          }
          found += Number(!!mail) + Number(!!site);
          const hit = mergeStatus(site, mail);
          if (hit) {
            const key = (v) => JSON.stringify([v?.begin, v?.finish, !!v?.cancelled, !!v?.delayed, !!v?.conflict]);
            if (key(leg.live) !== key(hit) && (leg.live || hit.begin !== undefined && hit.begin !== leg.begin ||
                hit.finish !== undefined && hit.finish !== leg.finish || hit.cancelled || hit.delayed || hit.conflict)) changed = true;
            leg.live = hit;
          }
        }
        check();
        if (!tried) continue;
        trip.checked = time;
        trip.report = found + ' of ' + tried + ' sources matched a flight.' +
          (failed ? ' A source was unavailable. Check your link, mailbox and connection.' : '') +
          (found < tried ? ' Earlier reports may be out of date.' : '');
        save(row.id, trip);
        if (changed) alert();
        if (selected === row.id) home.tell('trips', { refresh: true });
      }
    } finally { pending = null; }
  }
  function schedule() {
    clearTimeout(timer);
    if (!stopped && mine().some((r) => r.watching)) {
      timer = setTimeout(() => poll().catch(() => {}).finally(schedule), INTERVAL);
      timer.unref?.();
    }
  }
  function close() {
    candidates = null;
    if (active?.checking) pending?.abort();
    active?.abort();
  }
  function stop() { stopped = true; close(); pending?.abort(); clearTimeout(timer); }
  function same(data) {
    if (data.id !== selected || entry(data.id).revision !== data.revision) throw Error('This trip changed. Open it again to review the latest schedule.');
    return read(data.id);
  }
  async function act(op, data = {}, check = () => {}) {
    safe();
    if (op === 'view') return view();
    if (op === 'cancel') { close(); return; }
    if (active) throw Error('Let me finish reading this booking.');
    const running = active = new AbortController();
    const guard = () => { running.signal.throwIfAborted(); safe(); check(); };
    try {
      switch (op) {
        case 'parse': return { draft: parse(data.text) };
        case 'file': {
          const { canceled, filePaths } = await electron.dialog.showOpenDialog(home.window(), { title: 'Choose a booking email', properties: ['openFile', 'dontAddToRecent'], filters: [{ name: 'Booking email or text', extensions: ['eml', 'txt'] }] });
          guard();
          if (canceled || !filePaths?.length) return;
          const file = filePaths[0];
          if (!/\.(eml|txt)$/i.test(file) || (await require('../evidence/local').safeStat(file, running.signal)).size > 2000000n) throw Error('Choose a local .eml or .txt file under 2 MB.');
          const bytes = await fs.readFile(file, { signal: running.signal });
          guard();
          return { draft: parse(/\.eml$/i.test(file) ? email(bytes) : bytes.toString('utf8')) };
        }
        case 'search': {
          const sender = clean(data.sender, 120);
          if (sender && !/^[a-z\d.@_-]+$/i.test(sender)) throw Error('Enter a sender’s address or domain.');
          const hits = await search(ctx, data.mailId, now() - 180 * DAY, sender, guard);
          candidates = { id: data.mailId, ns: new Set(hits.map((m) => m.n)) };
          return { hits };
        }
        case 'import': {
          if (candidates?.id !== data.mailId || !Array.isArray(data.ns) || !data.ns.length || data.ns.length > 12 ||
              !data.ns.every((n) => candidates.ns.has(n))) throw Error('Choose up to twelve messages from this search.');
          const draft = await open(ctx, data.mailId, data.ns, guard);
          if (draft.length > 24) throw Error('Review up to 24 bookings. Choose fewer messages.');
          return { draft };
        }
        case 'save': {
          const name = clean(data.name, 70);
          if (!name || !Array.isArray(data.rows) || !data.rows.length || data.rows.length > 24) throw Error('Name the trip and include one to 24 bookings.');
          const trip = data.id ? same(data) : { legs: [] };
          const incoming = data.rows.map(reviewed);
          if (data.edit) {
            if (!trip.legs.some((r) => r.id === data.edit) || incoming.length !== 1) throw Error('Choose a booking to edit.');
            const reply = await agent.askApproval('Replace this booking in your local timeline and pause travel checks for review? Nothing will change with the provider.', { local: true });
            guard();
            if (!reply.yes) return view();
            same(data);
            trip.legs = trip.legs.filter((r) => r.id !== data.edit);
          }
          trip.name = name;
          if (data.margin !== undefined && bound(data.margin, -1) < 0) throw Error('Allow a transfer of 0 to 720 whole minutes.');
          trip.margin = bound(data.margin, 45);
          trip.legs = combine(trip.legs, incoming);
          // A new route or site was never in a previous approval.
          if (data.edit || incoming.some((r) => r.kind === 'flight')) {
            trip.watching = false;
            delete trip.report;
            delete trip.checked;
          }
          selected = save(data.id, trip);
          query = {};
          break;
        }
        case 'load': entry(data.id); selected = data.id; query = {}; break;
        case 'watch': {
          const trip = same(data);
          if (data.on === true) {
            const { mailbox, text } = question(trip, data.mailId), response = await agent.askApproval(text, { local: true });
            guard();
            if (!response.yes) return view();
            if (mailbox?.box.pass) await mailbox.box.pass.ensure('mailRead', 'I need to read matching airline messages to check for schedule changes on travel days.');
            guard();
            same(data);
            trip.mailId = mailbox?.id || '';
            trip.terms = LANDED;
          }
          pending?.abort();
          trip.watching = data.on === true;
          save(data.id, trip);
          if (trip.watching) { running.checking = true; await poll(data.id); }
          guard();
          break;
        }
        // Checks that run already, and were agreed to for the day of departure only.
        case 'follow': {
          const trip = same(data);
          if (!offers(trip)) break;
          if (data.on === true) {
            const response = await agent.askApproval(question(trip, trip.mailId).text, { local: true });
            guard();
            if (!response.yes && response.why) return view(); // stopped or another question came between: that was no answer
            same(data);
            if (response.yes) trip.terms = LANDED;
          }
          trip.answered = true;
          pending?.abort();
          save(data.id, trip);
          break;
        }
        case 'check': same(data); running.checking = true; await poll(data.id); guard(); break;
        case 'quote': {
          const trip = same(data), leg = trip.legs.find((r) => r.id === data.leg);
          const q = leg && offer(clean(data.text, 300), leg);
          if (!q) throw Error('Use a complete replacement quote for this route, with both times and one exact fare.');
          leg.quotes = [q, ...(leg.quotes || [])].slice(0, 8);
          save(data.id, trip);
          break;
        }
        case 'delete': {
          same(data);
          const reply = await agent.askApproval('Remove this trip and its alerts from Bob? This won’t cancel any bookings.', { local: true });
          guard();
          if (reply.yes === true) { same(data); drop(data.id); }
          break;
        }
        default: throw Error('Choose an action in Trip Keeper.');
      }
      return view();
    } finally { active = null; }
  }
  schedule();
  return { act, spoken, close, stop, list, drop, poll, view };
}
module.exports = { keeper };
