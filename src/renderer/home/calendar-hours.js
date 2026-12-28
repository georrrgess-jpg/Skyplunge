// The hours of a day or a week: every event is a block as long as it takes, a line says what time it is. A block can be
// moved and stretched, with the mouse or the keyboard, and an empty hour takes a new one.
// The calendar page owns the events; this only shows them and says what was asked for.
const DAY = 1440, STEP = 15, LEAST = 25; // minutes; anything shorter than LEAST still gets room for its name
const pad = (n) => String(n).padStart(2, '0');
export const hhmm = (minutes) => pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60);
const keyOf = (d) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
const wall = (when) => { const d = new Date(when); return d.getHours() * 60 + d.getMinutes(); };
const round = (n) => Math.round(n / STEP) * STEP;
const within = (n, low, high) => Math.max(low, Math.min(high, n));

/** Where a row stands on its day, in minutes of the clock on the wall: { from, to }. */
export function place(row, day) {
  const last = row.end ?? row.start + (row.minutes || 30) * 60e3, from = keyOf(new Date(row.start)) < day ? 0 : wall(row.start);
  let to = keyOf(new Date(last)) > day ? DAY : wall(last);
  if (to <= from) to = from + Math.round((last - row.start) / 60e3); // when the clocks go back, the end can read earlier than the start
  return { from, to: within(to, from + 1, DAY) };
}
/** Those at the same time stand side by side, and each is as wide as it can be. @param rows [{ from, to }] @returns the same with { lane, lanes, wide } */
export function pack(rows) {
  const all = rows.map((r) => ({ ...r, until: Math.max(r.to, r.from + LEAST) })).sort((a, b) => a.from - b.from || b.until - a.until);
  let group = [], end = -1;
  const close = () => {
    const lanes = Math.max(0, ...group.map((r) => r.lane + 1));
    for (const r of group) {
      let wide = 1;
      while (r.lane + wide < lanes && !group.some((o) => o.lane === r.lane + wide && o.from < r.until && o.until > r.from)) wide++;
      Object.assign(r, { lanes, wide });
    }
    group = [];
  };
  for (const r of all) {
    if (r.from >= end) close(), (end = -1);
    const taken = new Set(group.filter((o) => o.until > r.from).map((o) => o.lane));
    r.lane = 0;
    while (taken.has(r.lane)) r.lane++;
    group.push(r);
    end = Math.max(end, r.until);
  }
  close();
  return all;
}

/** @param days ['2026-12-28', …]  @param rows (day) => what is on it  @param heads (day) => its name, to be pressed
 *  @param chip (row, day) => one that takes the whole day  @param words { clock(ms), span(row), long(day), hour(n) }
 *  @param on { open(row), add({ day, time, minutes }), move(row, { day, time, minutes }), refuse(row), edge(n, hour) } */
export function hours({ ui, days, rows, heads, chip, today, selected, prefs, words, on, full }) {
  const { h, icon, tell } = ui, cols = new Map(), usual = prefs.minutes;
  const at = (day, minutes) => +new Date(`${day}T${hhmm(Math.min(minutes, DAY - 1))}`);
  const said = (day, from, minutes) => `${words.long(day)}, ${words.between(at(day, from), at(day, from) + minutes * 60e3)}`;
  const line = h('i', { class: 'cal-line', 'aria-hidden': 'true' }), body = h('div', { class: 'cal-hours-body' });
  const px = () => body.clientHeight / DAY; // how high one minute is
  const put = (el, from, to) => {
    el.style.setProperty('--from', String(from / 60));
    el.style.setProperty('--for', String((to - from) / 60));
    el.classList.toggle('cal-short', to - from <= 40);
  };
  let held = null; // what the mouse has got hold of: { move(e), end(e), stop() }
  let keyed = null; // what the keys are moving: saved once they rest

  // ---------------------------------------------------------------- the empty hours ---
  const slots = new Map();
  let here = `${selected} ${selected === today ? within(new Date().getHours(), 0, 23) : prefs.start}`;
  function stand(day, hour, focus) {
    slots.get(here)?.setAttribute('tabindex', '-1');
    here = `${day} ${hour}`;
    const slot = slots.get(here);
    slot?.setAttribute('tabindex', '0');
    if (focus) slot?.focus();
  }
  function slot(day, hour) {
    const el = h('button', { type: 'button', class: 'cal-slot', tabindex: '-1', 'data-slot': `${day} ${hour}`, 'aria-label': `New event, ${words.long(day)} at ${words.hour(hour)}` }, icon('M12 6v12M6 12h12'));
    el.addEventListener('click', (e) => {
      if (el.dataset.drawn) return void delete el.dataset.drawn;
      // Where in the hour it was pressed: the first half or the second. With the keyboard it is the full hour.
      const half = e.detail && e.offsetY > el.offsetHeight / 2 ? 30 : 0;
      on.add({ day, time: hhmm(hour * 60 + half), minutes: usual });
    });
    el.addEventListener('focus', () => here !== `${day} ${hour}` && stand(day, hour));
    el.addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const i = days.indexOf(day), [side, down] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] || [];
      if (side === undefined) return;
      e.preventDefault();
      if (days[i + side]) stand(days[i + side], within(hour + down, 0, 23), true);
      else on.edge(side, hour);
    });
    // Drawn over several hours it is as long as that.
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.pointerType === 'touch') return;
      const col = cols.get(day), top = col.getBoundingClientRect().top, from = Math.floor((e.clientY - top) / px() / STEP) * STEP, y = e.clientY;
      let ghost, to = from;
      hold(e, el, {
        move(x) {
          if (!ghost && Math.abs(x.clientY - y) < 8) return;
          if (!ghost) col.append((ghost = h('div', { class: 'cal-block cal-drawn', 'aria-hidden': 'true' }, h('time', {}))));
          to = within(round((x.clientY - col.getBoundingClientRect().top) / px()), 0, DAY);
          const [a, b] = [Math.min(from, to), Math.max(from + STEP, to)];
          put(ghost, a, b);
          ghost.firstChild.textContent = words.between(at(day, a), at(day, 0) + b * 60e3);
        },
        end() {
          if (!ghost) return;
          el.dataset.drawn = '1'; // the click that follows belongs to it
          setTimeout(() => delete el.dataset.drawn, 0);
          const [a, b] = [Math.min(from, to), Math.max(from + STEP, to)];
          on.add({ day, time: hhmm(a), minutes: b - a });
        },
        stop: () => ghost?.remove(),
      });
    });
    slots.set(`${day} ${hour}`, el);
    return el;
  }

  // ------------------------------------------------------------------- the blocks ---
  /** Follows the mouse until it lets go. Escape leaves everything as it was. */
  function hold(e, el, does) {
    const scroller = root;
    let last = e, frame = 0;
    const roll = () => { // near an edge the hours move along
      const r = scroller.getBoundingClientRect(), by = last.clientY < r.top + 70 ? -7 : last.clientY > r.bottom - 34 ? 7 : 0;
      if (by) scroller.scrollTop += by, does.move(last);
      frame = requestAnimationFrame(roll);
    };
    const move = (x) => { last = x; does.move(x); };
    const done = (x) => { finish(); if (x.type === 'pointerup') does.end(x); };
    const key = (x) => { if (x.key === 'Escape') x.preventDefault(), x.stopPropagation(), (el.dataset.drawn = '1'), setTimeout(() => delete el.dataset.drawn, 0), finish(); };
    function finish() {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointermove', move);
      for (const t of ['pointerup', 'pointercancel']) el.removeEventListener(t, done);
      removeEventListener('keydown', key, true);
      does.stop();
      held = null;
    }
    held = finish;
    el.setPointerCapture?.(e.pointerId);
    el.addEventListener('pointermove', move);
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, done);
    addEventListener('keydown', key, true);
    frame = requestAnimationFrame(roll);
  }
  function block(day, r) {
    const { row, from, to, lane, lanes, wide } = r, fixed = !!row.source, once = !row.repeat || row.repeat === 'once', loose = !fixed && !row.continued && once;
    const time = h('time', {}, words.span(row)), more = full && [row.place, row.source].filter(Boolean).join(' · ');
    const el = h('button', { type: 'button', class: `cal-block${fixed ? ' cal-from' : ''}${loose ? ' cal-loose' : ''}`, 'data-id': row.id, 'data-hue': row.color, 'data-match': !!row.focused, title: `${words.span(row)} · ${row.title}`,
      'aria-label': [row.title, words.long(day), words.span(row), row.source, row.conflict && 'overlaps another event', loose && 'Shift and the arrow keys move it'].filter(Boolean).join(', ') },
    h('strong', {}, row.title), time, more && h('small', {}, more), full && row.conflict && h('small', { class: 'cal-warning' }, 'Overlaps another event'),
    loose && h('i', { class: 'cal-grip', 'aria-hidden': 'true' }));
    if (row.tint) el.style.setProperty('--tone', row.tint);
    el.style.setProperty('--lane', String(lane / lanes));
    el.style.setProperty('--wide', String(wide / lanes));
    put(el, from, to);
    el.addEventListener('click', () => (el.dataset.drawn ? delete el.dataset.drawn : on.open(row)));
    const tellTime = (d, a, minutes) => (time.textContent = words.between(at(d, a), at(d, a) + minutes * 60e3));
    if (!loose) {
      if (!fixed && !row.continued) el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.pointerType === 'touch') return;
        const { clientX, clientY } = e;
        hold(e, el, { move() {}, stop() {}, end: (x) => { if (Math.hypot(x.clientX - clientX, x.clientY - clientY) > 14) (el.dataset.drawn = '1'), setTimeout(() => delete el.dataset.drawn, 0), on.refuse(row); } });
      });
      return el;
    }
    const minutes = row.minutes || to - from;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      flush();
      const { clientX, clientY } = e, top = root.scrollTop, longer = !!e.target.closest('.cal-grip');
      let going = false, now = { day, from, minutes };
      hold(e, el, {
        move(x) {
          const dx = x.clientX - clientX, dy = x.clientY - clientY + root.scrollTop - top;
          if (!going && Math.hypot(dx, dy) < 5) return;
          if (!going) going = true, el.classList.add('cal-held'), body.classList.add('cal-moving');
          if (longer) {
            now.minutes = within(round(from + minutes + dy / px()) - from, STEP, DAY);
            put(el, from, Math.min(DAY, from + now.minutes));
          } else {
            const from2 = within(round(from + dy / px()), 0, DAY - STEP), over = days.find((d) => { const b = cols.get(d).getBoundingClientRect(); return x.clientX >= b.left && x.clientX < b.right; }) || now.day;
            now = { day: over, from: from2, minutes };
            put(el, from2, Math.min(DAY, from2 + minutes));
            el.style.translate = `${cols.get(over).offsetLeft - cols.get(day).offsetLeft}px 0`;
          }
          tellTime(now.day, now.from, now.minutes);
        },
        end() {
          if (!going) return;
          el.dataset.drawn = '1';
          setTimeout(() => delete el.dataset.drawn, 0);
          if (now.day === day && now.from === from && now.minutes === minutes) return;
          // It stays where it was let go until the page shows it there.
          put(el, now.from, Math.min(DAY, now.from + now.minutes));
          el.style.translate = `${cols.get(now.day).offsetLeft - cols.get(day).offsetLeft}px 0`;
          on.move(row, { day: now.day, time: hhmm(now.from), minutes: now.minutes });
        },
        stop() {
          el.classList.remove('cal-held');
          body.classList.remove('cal-moving');
          put(el, from, to);
          el.style.translate = '';
          time.textContent = words.span(row);
        },
      });
    });
    el.addEventListener('keydown', (e) => {
      const [side, down] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] || [];
      if (e.key === 'Escape' && keyed) return e.preventDefault(), e.stopPropagation(), forget();
      if (side === undefined || e.altKey || e.metaKey || e.shiftKey === e.ctrlKey || (e.ctrlKey && side)) return;
      e.preventDefault();
      e.stopPropagation();
      if (keyed?.el !== el) flush(), (keyed = { el, now: { day, from, minutes }, back: () => (put(el, from, to), cols.get(day).append(el), (time.textContent = words.span(row)), el.focus()) });
      const { now } = keyed;
      if (e.ctrlKey) now.minutes = within(round(now.from + now.minutes + down * STEP) - now.from, STEP, DAY);
      else if (down) now.from = within(round(now.from + down * STEP), 0, DAY - STEP);
      else if (days[days.indexOf(now.day) + side]) now.day = days[days.indexOf(now.day) + side], cols.get(now.day).append(el), el.focus();
      put(el, now.from, Math.min(DAY, now.from + now.minutes));
      tellTime(now.day, now.from, now.minutes);
      tell(said(now.day, now.from, now.minutes));
      el.scrollIntoView({ block: 'nearest' });
      clearTimeout(keyed.timer);
      keyed.timer = setTimeout(flush, 900);
      keyed.save = () => (now.day !== day || now.from !== from || now.minutes !== minutes) && on.move(row, { day: now.day, time: hhmm(now.from), minutes: now.minutes }, true);
    });
    el.addEventListener('blur', () => keyed?.el === el && setTimeout(() => document.activeElement !== el && keyed?.el === el && flush()));
    return el;
  }
  function flush() {
    const was = keyed;
    keyed = null;
    if (!was) return;
    clearTimeout(was.timer);
    was.save?.();
  }
  function forget() {
    const was = keyed;
    keyed = null;
    clearTimeout(was?.timer);
    was?.back();
  }

  // -------------------------------------------------------------------- the whole ---
  const gutter = h('div', { class: 'cal-gutter', 'aria-hidden': 'true' }, ...Array.from({ length: 23 }, (_, n) => h('span', { style: `--from: ${n + 1}` }, words.hour(n + 1))));
  body.append(gutter);
  const wholes = new Map();
  for (const day of days) {
    const list = rows(day), timed = list.filter((r) => r.time !== '' && !(r.continued && r.end - r.start >= DAY * 60e3 && place(r, day).to === DAY));
    wholes.set(day, list.filter((r) => !timed.includes(r)));
    const col = h('div', { class: `cal-col${day === today ? ' cal-today' : ''}${[0, 6].includes(new Date(day + 'T12:00').getDay()) ? ' cal-weekend' : ''}`, role: 'group', 'aria-label': `${words.long(day)}, ${list.length === 1 ? '1 event' : `${list.length || 'no'} events`}` });
    cols.set(day, col);
    col.append(...Array.from({ length: 24 }, (_, n) => slot(day, n)), ...pack(timed.map((row) => ({ row, ...place(row, day) }))).map((r) => block(day, r)));
    body.append(col);
  }
  const any = [...wholes.values()].some((l) => l.length);
  const root = h('div', { class: 'cal-hours', style: `--days: ${days.length}` },
    h('div', { class: 'cal-hours-top' }, h('span', { class: 'cal-corner' }), ...days.map(heads),
      any && h('span', { class: 'cal-corner' }, 'All day'), ...(any ? days.map((d) => h('div', { class: 'cal-whole' }, ...wholes.get(d).map((r) => chip(r, d)))) : [])), body);
  stand(...here.split(' ').map((x, i) => (i ? Number(x) : x)));

  function now() {
    const col = cols.get(keyOf(new Date()));
    if (!col) return line.remove();
    line.style.setProperty('--from', String(wall(Date.now()) / 60));
    if (line.parentElement !== col) col.append(line);
  }
  now();
  return {
    el: root, now, focus: (day, hour) => stand(day, hour, true), hour: () => Number(here.split(' ')[1]), busy: () => !!held || !!keyed,
    /** Where one begins to read: the first thing of the day, or a while before now when the day is on its way. */
    scroll(top) {
      if (top !== undefined) return void (root.scrollTop = top);
      const first = Math.min(prefs.start * 60, ...days.flatMap((d) => rows(d).filter((r) => r.time !== '' && !r.continued).map((r) => place(r, d).from))), now = wall(Date.now());
      root.scrollTop = Math.max(0, (days.includes(today) && now > first + 240 ? now - 120 : first - 25) * px());
    },
    leave() { held?.(); clearTimeout(keyed?.timer); keyed = null; },
  };
}
