'use strict';
// A stand-in for the model that works the tasks of steady-tasks.js. It knows the way as somebody does who has used such pages
// before, and nothing that it has not been shown: names of buttons only once it has seen them, figures only once it has read
// them, and on a fresh page only what it is told there. It has the habits that cost money in real life, always at the same
// places of a task, so that two versions of Bob are measured with the same helper:
//   short   it ends a reply although it knows how it goes on
//   redo    after a line failed, it begins with the page from the top instead of with what is left
//   hasty   it says that it is done in the same breath as the last press, without having seen anything
// Everything is written the way the instructions ask for it: `expect` between pages, `else` where the task has another way.
const HABITS = { short: 0.2, redo: 0.3, hasty: 0.35, lost: 0.25 };
const MOST = 14; // lines that it dares to write without looking

const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const said = (body) => body.input.filter((x) => x.role !== 'developer').flatMap((x) => x.content || x.output || []).map((c) => c.text || '').join('\n');
const images = (body) => body.input.flatMap((x) => x.content || x.output || []).filter((c) => c.image_url).map((c) => c.image_url);

/**
 * @param task { ask, route: [{ stage } | { at, do, to, know, ok, gives }], signs: { screen: words }, ways: { screen: line }, facts: { name: /(…)/ },
 *   boxes: { screen: button that waves it off, with "(goes on)" where it leads to what was awaited }, fixes: [{ when: (view, report) => yes, steps, from }], done: text }
 *   `at` is the screen a step belongs to, `to` where it leads, `know` that its name need not be seen first, `sees` a name that has to be in view
 *   now, `ok` whether it can be seen to be done, `skip` whether this whole part is done, `gives` and `needs` what is read and has to be known
 * @param day another day, another mood
 * @param can what this version of Bob understands: { rest: true } when it knows `rest`
 */
function helper(task, d, { habits = HABITS, can = {}, day = 0 } = {}) {
  const route = [...task.route], stages = route.filter((s) => s.stage).map((s) => s.stage), signs = task.signs || {}, m = { calls: 0, cursor: 0, seen: {}, facts: {}, view: null, wrote: [], fixed: new Set(), tries: new Map(), told: 0 };
  /** The same answer at the same place of the task, whoever asks. */
  const habit = (what, step) => (hash(`${day}|${task.name}|${what}|${step?.do && !step.do.call ? step.do : step?.at || ''}`) % 1000) / 1000 < habits[what] && !m.fixed.has(`${what}|${step?.do}`) && m.fixed.add(`${what}|${step?.do}`);
  const facts = (text) => {
    for (const [k, re] of Object.entries(task.facts || {})) {
      const all = re.global ? [...text.matchAll(re)] : re.exec(text);
      if (all?.length) m.facts[k] = re.global ? [...(m.facts[k] || []).filter((x) => !all.some((y) => y[0] === x[0])), ...all] : all;
    }
  };
  const ok = (s, v = m.view) => !!s.ok?.(v, m.facts);
  const stageOf = (i) => route.slice(0, i + 1).filter((s) => s.stage).length;
  const wants = (i) => route[i] && !route[i].stage;

  function hear(body) {
    const text = said(body), fresh = !body.previous_response_id, picture = images(body).at(-1);
    m.report = text;
    if (fresh && m.calls) {
      Object.assign(m, { facts: {}, seen: {} });
      m.fresh = true;
    }
    const id = Number(/:(\d+)$/.exec(picture || '')?.[1] || 0);
    if (id || /These names are content|in words, which are content|\bThe text(?:, part|\. It is)/.test(text)) {
      m.view = id ? d.snaps.get(id) : d.snap();
      m.look = true;
    } else m.look = /exactly as in the last screenshot/.test(text) && !!m.view;
    if (m.view && m.look) {
      m.seen[m.view.top || m.view.at] = new Set([...m.view.names]);
      facts(`${m.view.text}\n${m.view.over}`);
    }
    facts(text);
    if (!m.wrote.length) return;
    // Which of its lines have run, as the report says.
    const ran = Number(/\bRan (\d+) commands?\b/.exec(text)?.[1] ?? 0), all = m.wrote.filter((w) => !/^(?:else)\b/.test(w.line)), first = all[ran];
    m.halted = ran < all.length;
    m.failed = m.halted ? first : null;
    m.left = m.halted ? all.slice(ran).map((w) => w.line) : [];
    if (m.halted && first.step >= 0) m.cursor = first.step;
    if (m.halted && first.step < 0) m.cursor = all.slice(ran).find((w) => w.step >= 0)?.step ?? m.cursor; // an `expect` that did not come: what led there has run
  }

  function reply(body) {
    hear(body);
    m.calls++;
    const lines = [], put = (line, step = -1) => lines.push({ line, step }), v = m.view, { report } = m, before = m.cursor;
    if (/Begin with `note`/.test(report)) put(`note so far: stage ${stageOf(m.cursor)}; ${Object.entries(m.facts).map(([k, f]) => `${k}: ${[f].flat().map((x) => (x.call ? x : x[0] ?? x)).join(', ')}`).join('; ').slice(0, 1200)}`);
    if (m.fresh && habit('lost', { do: `call ${m.calls}` })) m.cursor = Math.max(0, route.findIndex((s, i) => s.stage && stageOf(i) === stageOf(m.cursor)));
    m.fresh = false;
    if (m.calls === 1) {
      if (task.say) put(`say ${task.say}`);
      if (stages.length > 2) put(`plan ${stages.join(' | ')}`);
    }
    m.turned = false;
    if (m.back) [m.cursor, m.back] = [m.back, 0]; // it has read again what it had forgotten
    // Something is not as it should be, and it can see that.
    const wrong = () => {
      const fix = v && (task.fixes || []).find((f, i) => (m.look || f.words) && (!f.once || !m.fixed.has(i)) && f.when(v, report, m) && m.fixed.add(i));
      if (fix?.from) m.cursor = Math.max(0, route.findIndex((s) => s.id === fix.from));
      if (fix?.steps) route.splice(m.cursor, fix.over || 0, ...fix.steps);
      return fix;
    };
    let fix = null;
    if (v && m.look) {
      m.at = v.top || v.at;
      while (route[m.cursor] && (route[m.cursor].skip?.(v) || (route[m.cursor].stage && route[m.cursor + 1]?.skip?.(v)))) m.cursor = nextPart(m.cursor);
      fix = wrong();
      const [, wave, on] = /^(.*?)( \(goes on\))?$/.exec((v.top && { stray: 'No thanks', ...task.boxes }[v.top]) || '');
      if (wave && route[m.cursor]?.at !== v.top) {
        put(`press ${wave}`);
        m.at = v.at;
        if (on && route[m.cursor]?.at && route[m.cursor].at !== v.at) put(`expect ${signs[(m.at = route[m.cursor].at)]}`);
      }
      m.again = false;
      if (!fix && !v.loading && /A second look at the result|does not look finished|they also asked|is in nothing you entered/.test(report)) {
        const open = route.findIndex((s) => s.ok && !ok(s));
        if (open >= 0) m.cursor = open;
        else if (m.told) m.sure = true; // it can see nothing wrong
      }
      // What it can see not to have taken, it does again, and so with a page that has not moved on.
      const missed = fix ? -1 : route.findIndex((s, i) => i < m.cursor && s.ok && s.at === m.at && !ok(s) && route.slice(i, m.cursor).every((q) => q.stage || q.at === s.at || q.to === s.at));
      const last = !fix && !v.loading ? route.findLastIndex((s, i) => i < m.cursor && !s.stage && s.to) : -1;
      const stays = last >= 0 && !on && route[last].at === m.at && route[last].to !== m.at && !route.slice(last + 1, m.cursor).some((s) => !s.stage) && !route[last].ok?.(v, m.facts);
      const from = missed >= 0 ? missed : stays ? last : -1;
      if (from >= 0 && (m.tries.get(from) || 0) < 3) {
        m.tries.set(from, (m.tries.get(from) || 0) + 1);
        m.cursor = from;
        m.again = true;
      } else if (m.halted && !fix && habit('redo', route[m.cursor])) {
        while (m.cursor > 0 && wants(m.cursor - 1) && route[m.cursor - 1].at === m.at && !route[m.cursor - 1].to && !route[m.cursor - 1].gives) m.cursor--;
        m.again = true;
      }
    } else {
      if (m.halted) m.at = null;
      fix = wrong();
    }
    // What may have gone out already is not sent again; it says so.
    if (/Stopped a duplicate send/.test(report)) return finish(lines, ['done I could not see whether it was sent: the page still shows the form. Please have a look.']);
    if (m.failed) {
      const n = (m.tries.get(m.failed.line) || 0) + 1;
      m.tries.set(m.failed.line, n);
      if (n === 2 && !fix && route[m.cursor - 1]?.at === route[m.cursor]?.at && !route[m.cursor - 1]?.stage) m.cursor--; // perhaps it was the step before
      if (n >= 4) return finish(lines, [`done ${task.stuck || 'I could not finish this: something on the page did not react.'}`]);
    }
    if (v?.loading && m.look && !fix && wants(m.cursor)) {
      const next = route[m.cursor];
      put(`until ${signs[next.at] || signs[next.to] || 'Ready'}`);
      m.at = next.at || m.at;
    }
    for (let i = m.cursor, first = true; ; i++) {
      const s = route[i];
      if (!s) {
        const last = route.findLast((x) => !x.stage), seen = m.look && !lines.some((l) => l.step >= 0) && !m.halted;
        if (seen || m.sure || m.told > 1 || habit('hasty', last) || (last.to && lines.at(-1)?.line === `expect ${signs[last.to]}`)) {
          m.told++;
          put(`done ${typeof task.done === 'function' ? task.done(m.facts, v) : task.done}`);
        }
        break;
      }
      if (lines.length >= MOST) break;
      if (s.stage) {
        if (stages.length > 2 && stageOf(i) > 1) put(`step ${stageOf(i)}`);
        m.cursor = i + 1;
        continue;
      }
      const know = s.know || !s.at || (s.sees ? first && m.look && v.names.includes(s.sees) : m.seen[s.at]?.size);
      if (s.at && s.at !== m.at) {
        const way = task.ways?.[s.at];
        if (!way) { // from here there is a way that it has gone before
          const back = first && !m.turned ? route.findLastIndex((q, k) => k < i && !q.stage && q.at === m.at && q.to) : -1;
          if (back < 0) break;
          m.turned = true;
          i = back - 1;
          continue;
        }
        put(way);
        if (signs[s.at]) put(`expect ${signs[s.at]}`);
        m.at = s.at;
      }
      if (!know) break; // it has to see that first
      if (!first && route[i - 1]?.to && habit('short', s)) break;
      const line = typeof s.do === 'function' ? s.do(m.facts, v) : s.do;
      if (!line) { // it has not read that yet, or no longer knows
        const from = route.findLastIndex((q, k) => k < i && q.gives && (q.gives === s.needs || !m.facts[q.gives]));
        if (from < 0 || !first) break;
        m.back = i;
        i = from - 1;
        m.cursor = from;
        continue;
      }
      line.split('\n').forEach((l) => put(l, i));
      if (s.to) {
        m.at = s.to;
        if (signs[s.to] && !/^(?:until|watch)/.test(line)) put(`expect ${signs[s.to]}`);
      }
      first = false;
      m.cursor = i + 1;
      if (s.gives) break; // a text comes with the next turn
    }
    const acts = lines.some((l) => !/^(?:note|say|plan|step|look)\b/.test(l.line));
    if (!acts) put('look');
    m.idle = acts ? 0 : (m.idle || 0) + 1;
    if (m.idle > 3) return finish(lines, [`done ${task.stuck || 'I could not finish this: the page does not show what I need.'}`]);
    return finish(lines);
  }
  /** Where the next part of the way begins, which a `skip` leaves out. */
  function nextPart(i) {
    for (let k = i + 1; k < route.length; k++) if (route[k].stage || (route[k].skip && route[k].at === route[i].at)) return k;
    return route.length;
  }
  function finish(lines, more = []) {
    m.wrote = [...lines, ...more.map((line) => ({ line, step: -1 }))].map((l) => ({ ...l }));
    const out = m.wrote.map((l) => l.line);
    // Where what it wants to do now holds just the lines that were not run, or those after the one that failed, it says so in a word.
    for (const [word, left] of can.rest && /`rest`/.test(m.report) ? [['rest', m.left], ['rest next', m.left.slice(1)]] : []) {
      const at = left.length > 1 ? out.findIndex((_, i) => left.every((l, k) => out[i + k] === l)) : -1;
      if (at >= 0) return [...out.slice(0, at), word, ...out.slice(at + left.length)].join('\n');
    }
    return out.join('\n');
  }
  return { reply, memory: m, route };
}

module.exports = { helper, said, images, HABITS };
