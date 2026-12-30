// The canvas and grouped list share one selection, filter and proposed filing plan.
import { board, pigment } from './map-board.js';
import { ICONS } from '../icons.js';

const sources = [
  ['folder', 'Folder', 'Indexed documents in one folder and its subfolders.', 'folder'],
  ['notes', 'All notes', 'Text, Markdown, RTF, files marked as notes and desktop notes.', 'page'],
  ['code', 'Code project', 'Read source files directly in a local project you choose.', 'prompt'],
  ['research', 'Research pages', 'Saved citations, titles and excerpts from a research job.', 'globe'],
  ['chapters', 'Chapters', 'Headings in an indexed book, draft or long text.', 'book'],
];
const STAYS = 'Source files stay where they are. They find each other by their place, so moving them would break the project.';
const date = (t) => t ? new Date(t).toLocaleDateString() : 'No date';
const clip = (s) => s.length > 30 ? s.slice(0, 29) + '…' : s;

export async function mount(el, { call, ui, on, go }) {
  const { h, head, note, button, link, input, icon, select, calm } = ui;
  const id = await call('enter'), ask = (name, data) => call(name, { id, data });
  const main = h('div', { class: 'map-main' }), status = h('div', { role: 'status', class: 'map-status' });
  const say = (s) => { status.textContent = s; };
  let busy, gone, data, scene, info, control;
  const row = (...nodes) => h('div', { class: 'map-row' }, ...nodes);
  const stop = button('Stop', () => ask('stop').catch(() => {}), 'quiet');
  stop.hidden = true;
  el.classList.add('map-page');
  el.append(head('Maps', 'Explore what belongs together. The map stays on this PC.'), row(status, stop), main);
  async function work(message, fn) {
    if (gone || busy) return;
    busy = true; main.inert = true; stop.hidden = false; say(message);
    try { await fn(); }
    catch (e) { if (!gone) say(e.message); }
    finally { busy = main.inert = false; stop.hidden = true; }
  }
  function close() {
    scene?.close();
    scene = data = control = null;
    main.replaceChildren();
  }
  function landing() {
    if (data) ask('reset').catch(() => {});
    close();
    say('');
    const choices = sources.map(([mode, title, sub, sign]) => h('button', { class: 'map-source', onclick: () => choose(mode) },
      icon(...(ICONS[sign] || ICONS.map)), h('b', {}, title), h('span', {}, sub)));
    main.append(h('div', { class: 'map-sources' }, ...choices),
      note(info.enabled ? 'Missing something? Add its folder or check for new files in' : 'To map documents, turn on search in', '', link('Your files', () => go('files'))),
      note('I compare words, names, dates, links and matching text locally. If you want help naming groups, you can check every keyword first.'));
  }
  function choose(mode) {
    if (!mode) return landing();
    if (mode !== 'research') return load({ mode });
    if (data) ask('reset').catch(() => {});
    close();
    say('Choose a saved research job.');
    main.append(button('Back', landing, 'quiet'), ...info.jobs.map(({ title, count, origin, id }) =>
      button(title + ' · ' + count + ' pages', () => load({ mode, job: { origin, id } }))));
    if (!info.jobs.length) main.append(note('No saved jobs with page sources yet.'));
  }
  function load(args) {
    return work('Finding connections on this PC…', async () => {
      const next = await ask('build', args);
      if (gone || !next) return say('');
      close();
      data = next;
      show();
    });
  }

  function show() {
    const { dots, groups, mode, movable, title, id: map } = data, staged = new Map();
    const canvas = h('canvas', { 'aria-hidden': 'true' });
    const caption = h('span', { class: 'map-caption' }), detail = h('div', { class: 'map-detail' });
    const wrap = h('div', { class: 'map-stage' }, canvas, caption);
    const findings = h('div', { class: 'map-findings' }), list = h('div', { class: 'map-list', hidden: true });
    const legend = row(), draft = h('div', { class: 'map-draft' }), disclosure = h('div', { class: 'map-disclose' });
    const search = input({ type: 'search', placeholder: 'Find in this map', 'aria-label': 'Find in this map', maxLength: 80 });
    let age = false, year = false, selected, shown = [], listing = false;
    const canName = info.key && groups.some((g) => g.keywords.length);
    const rename = button('Suggest group names', preview);
    const colors = button('Color by age', () => filter(!age, year));
    const dates = button('Only this year', () => filter(age, !year));
    const swap = button('Grouped list', () => {
      listing = !listing;
      swap.textContent = listing ? 'Board' : 'Grouped list';
      wrap.hidden = zooms.hidden = listing;
      list.hidden = !listing;
      if (listing) drawList();
      else scene.zoom(0);
    });
    const zooms = row(...['Groups', 'Titles', 'First lines'].map((s, i) => button(s, () => scene.zoom(i, selected ?? shown[0]?.id), 'quiet')));
    const level = (i) => [...zooms.children].forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
    const defaultCaption = 'Drag a dot or a group name. Drag the background to pan.';
    const hover = (id, label) => { caption.textContent = dots[id] ? dots[id].title + ' · ' + dots[id].kind : label || defaultCaption; };
    const summary = (d) => [d.kind, date(d.time), d.amount.toLocaleString() + ' characters', d.fresh && 'New', d.copy != null && 'Matching text', d.unused && 'No import found'].filter(Boolean).join(' · ');
    const pick = (id, fly = true) => {
      const d = dots[id];
      selected = id;
      scene.focus(id, fly && !listing);
      const g = groups[staged.get(id) ?? d.group];
      const choices = select('Group for this item', groups.map((a) => [a.id, a.label]), g.id);
      const nearby = d.links.filter((j) => shown.includes(dots[j])).map((j) => link(clip(dots[j].title), () => pick(j)));
      detail.replaceChildren(h('strong', {}, d.title), note(summary(d)), d.place && note(d.place), d.first && h('p', {}, d.first),
        row(d.reveal || mode === 'research' ? button(d.reveal ? 'Show in folder' : 'Open page', () => work('Opening…', async () => {
          await ask('reveal', { map, id }); say('');
        })) : null, button('What’s missing?', missing), d.copy != null && button('Go to matching text', () => {
          if (!shown.includes(dots[d.copy])) { search.value = ''; filter(age, false); }
          pick(d.copy);
        })),
        nearby.length ? row('Related', ...nearby) : note('No close links in this map.'),
        row(choices, button('Put in group', () => { stage([id], Number(choices.value), true); pick(id, false); })));
      say(d.title + ' · ' + g.label);
      if (listing) {
        list.querySelector('[aria-current]')?.removeAttribute('aria-current');
        const b = list.querySelector('[data-dot="' + id + '"]');
        b?.setAttribute('aria-current', 'true');
        if (fly) b?.scrollIntoView({ block: 'nearest' });
      }
    };
    function missing() {
      const d = dots[selected];
      say(!d ? 'Choose an item first.' : d.missing.length ? 'References I couldn’t match on this map — ' + d.missing.join(', ') :
        d.absent?.length ? 'Common in this group, absent from this sample — ' + d.absent.join(', ') :
          'I found no obvious gaps in the sampled text. I can’t tell whether a file is missing.');
    }
    function drawList() {
      const ids = new Set(shown.map((d) => d.id));
      list.replaceChildren();
      for (const g of groups) {
        const items = g.ids.filter((i) => ids.has(i));
        if (!items.length) continue;
        const children = items.map((i) => {
          const d = dots[i];
          return h('li', {}, h('button', { 'data-dot': i, 'aria-current': selected === i && 'true', onclick: () => {
            pick(i, false); detail.querySelector('button')?.focus();
          } }, h('b', {}, d.title), h('span', {}, summary(d)), h('span', {}, d.first)));
        });
        list.append(row(h('h3', { tabindex: '-1', 'data-group': g.id }, g.label + ' · ' + items.length),
          movable && link('Stage this group', () => stage(items, g.id))), h('ul', {}, ...children));
      }
    }
    function findingsFor() {
      const allowed = new Set(shown.map((d) => d.id));
      const biggest = groups.filter((g) => !g.isolated).map((g) => ({ ...g, ids: g.ids.filter((i) => allowed.has(i)) }))
        .filter((g) => g.ids.length).sort((a, b) => b.ids.length - a.ids.length);
      const alone = shown.filter((d) => !d.links.length), copies = shown.filter((d) => d.copy != null), unused = shown.filter((d) => d.unused);
      function finding(name, items, first, group = false) {
        let at = 0;
        const b = h('button', { class: 'map-finding', disabled: !items.length, onclick: () => {
          const item = items[at++ % items.length];
          if (!group) return pick(item.id);
          if (listing) list.querySelector('[data-group="' + item.id + '"]')?.focus();
          else scene.group(item.id);
          say(item.label + ' · ' + item.ids.length + ' items');
        } }, h('span', {}, name), h('b', {}, first));
        return b;
      }
      const top = biggest[0];
      findings.replaceChildren(finding('Biggest groups', biggest, top ? clip(top.label) + ' · ' + top.ids.length : 'None', true),
        finding('Standing alone', alone, alone.length), finding('Matching text', copies, copies.length),
        ...(mode === 'code' ? [finding('No import found', unused, unused.length)] : []));
    }
    function filter(byAge, thisYear) {
      age = byAge; year = thisYear;
      dates.setAttribute('aria-pressed', String(year)); colors.setAttribute('aria-pressed', String(age));
      const q = search.value.trim().toLowerCase();
      shown = dots.filter((d) => (!year || new Date(d.time).getFullYear() === new Date().getFullYear()) &&
        (!q || [d.title, d.first, d.words, groups[d.group].label].some((s) => s?.toLowerCase().includes(q))));
      if (q) shown.sort((a, b) => Number(b.title.toLowerCase().includes(q)) - Number(a.title.toLowerCase().includes(q)));
      scene.update(new Set(shown.map((d) => d.id)), age);
      if (!shown.includes(dots[selected])) { selected = undefined; detail.replaceChildren(); scene.focus(); }
      else pick(selected, false);
      legend.replaceChildren(...(age ? [['Under 30 days', '#68ecd0'], ['Under a year', '#88bfff'], ['Older', '#d4a3ef'], ['Undated', '#9299a9']] :
        [...new Set(shown.map((d) => d.kind))].map((kind) => [kind, pigment({ kind })])).map(([label, color]) =>
        h('span', { class: 'map-key' }, h('i', { style: 'background:' + color }), label)), 'Larger dots have more text.');
      if (listing) drawList();
      findingsFor();
      say(shown.length.toLocaleString() + ' of ' + dots.length.toLocaleString() + ' items' + (dots.some((d) => d.fresh) ? ' · Gold rings mark new or recent items.' : ''));
    }
    function stage(ids, group, arrange = false) {
      const g = groups[group];
      for (const i of ids) {
        if (dots[i].group !== group) {
          const from = groups[dots[i].group];
          from.ids.splice(from.ids.indexOf(i), 1);
          g.ids.push(i);
          dots[i].group = group;
        }
        staged.set(i, group); dots[i].staged = true;
      }
      if (arrange) { scene.close(); startBoard(); filter(age, year); }
      else { findingsFor(); if (listing) drawList(); }
      const phrase = input({ placeholder: 'do it for real', 'aria-label': 'Type do it for real to review file moves', autocomplete: 'off' });
      const review = button('Review moves', () => submit(phrase.value.trim().toLowerCase()), 'main');
      phrase.onkeydown = (e) => { if (e.key === 'Enter') review.click(); };
      draft.replaceChildren(note(staged.size + ' placed on the map. No files have moved.' + (movable ? ' Destination for this change — ' + g.destination : '')),
        movable ? note('Say or type “do it for real” to check each file before moving it. One Undo covers the whole plan.') : mode === 'code' ? note(STAYS) : '',
        row(movable && phrase, movable && review, button('Reset layout', () => load({ again: map }), 'quiet')));
    }
    function submit(phrase) {
      if (!movable || !staged.size) return say(mode === 'code' ? STAYS : 'First arrange files on a map of a folder.');
      if (phrase !== 'do it for real') return say('Type “do it for real” to see the plan.');
      work('Preparing the checklist…', async () => {
        say(await ask('review', { map, phrase, changes: [...staged].map(([id, group]) => ({ id, group })) }));
      });
    }
    function preview() {
      work('Checking keywords…', async () => {
        const { ticket, keywords } = await ask('preview', { map });
        say('');
        disclosure.replaceChildren(h('b', {}, 'Send these keywords to OpenAI?'),
          note('One paid request for up to 40 group names. These words can include names. No paths, full texts or positions go with them.'),
          h('ol', {}, keywords.map((words) => h('li', {}, words.join(', ')))),
          row(button('Cancel', () => disclosure.replaceChildren()), button('Send these keywords once', () => work('Asking for names…', async () => {
            rename.disabled = true; disclosure.replaceChildren();
            const labels = await ask('name', { map, ticket });
            for (const { id, label } of labels) groups[id].label = label;
            filter(age, year);
          }), 'main')));
      });
    }
    function startBoard() { scene = board(canvas, data, { calm, select: pick, hover, level, stage }); }
    control = (intent) => {
      if (intent.review) return submit('do it for real');
      if (intent.missing) return missing();
      if (intent.query) search.value = intent.query;
      filter(intent.age ?? age, intent.year ?? year);
      if (intent.query && shown.length) pick(shown[0].id);
    };
    search.oninput = () => filter(age, year);
    search.onkeydown = (e) => { if (e.key === 'Enter' && shown.length) pick(shown[0].id); };
    main.append(row(h('h2', {}, title), button('Refresh', () => load({ again: map })), button('New map', landing, 'quiet')),
      row(search, colors, dates, swap), findings, zooms, wrap, legend, detail, draft, list,
      row(canName && rename, note('Matching text compares indexed passages or source text.' + (mode === 'code' ? ' “No import found” is a hint. A file can still be used in a way that I can’t see.' : ''))), disclosure);
    if (data.limited || data.skipped) main.append(note((data.limited ? 'Showing up to 2,000 items. ' : '') + (data.skipped ? data.skipped + ' files or folders were too large or unavailable.' : '')));
    hover(); startBoard(); filter(false, false);
  }
  const act = (intent) => { if (!busy && intent) intent.open ? choose(intent.mode) : control?.(intent); };
  on(({ intent, expired, map }) => {
    if (expired) { close(); gone = true; say('Your files or account changed. Reopen Maps.'); }
    else if (intent?.open || map === data?.id) act(intent);
  });
  const leave = () => { gone = true; close(); call('leave', id).catch(() => {}); };
  try { info = await ask('view'); landing(); act(info.intent); }
  catch (e) { leave(); throw e; }
  return leave;
}
