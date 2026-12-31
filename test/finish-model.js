'use strict';
// A stand-in for a decent but imperfect model. It decides from what it sees now (finish-everyday.js `at`), goes on over screens it knows, and
// errs at places that are the same for every version of Bob: forgets a part or the last Save, takes the row next to the right one,
// uses a name that is not there, aims beside a button, says done without looking, repeats itself, overlooks a box.
const HABITS = { forget: 0.3, slip: 0.25, alias: 0.3, aim: 0.08, hasty: 0.35, noexpect: 0.25, short: 0.2, again: 0.35, blind: 0.3, insist: 0.35 };
const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const said = (body) => body.input.filter((x) => x.role !== 'developer').flatMap((x) => x.content || x.output || []).map((c) => c.text || '').join('\n');
const images = (body) => body.input.flatMap((x) => x.content || x.output || []).filter((c) => c.image_url).map((c) => c.image_url);

function model(task, d, { habits = HABITS, day = 0, W = 1280, WIDE = 1920 } = {}) {
  const m = { calls: 0, did: new Set(), facts: {}, seenNames: new Set(), forgotten: new Map(), keen: hash(`${day}${task.name}keen`) % 2 === 0, used: new Set(), wrote: [], tries: new Map(), dones: 0, idle: 0, lastText: '', slips: [], errs: {} };
  const err = (what, id) => { const key = `${what}|${String(id).replace(/ \d+$/, '')}`; if (m.used.has(key)) return false; if ((hash(`${day}/${task.name}/${key}`) % 9973) / 9973 >= habits[what]) return false; m.used.add(key); m.errs[what] = (m.errs[what] || 0) + 1; return true; };
  const wrap = (s) => ({ ...s, val: (n) => s.values[`${s.top || s.at}/${n}`] ?? '' });
  const words = (v) => `${v.text}\n${v.over}`;
  function hear(body) {
    const text = said(body), pic = images(body).at(-1), id = Number(/:(\d+)$/.exec(pic || '')?.[1] || 0);
    m.report = text; m.lastText = text;
    m.look = !!id || /These names are content|in words, which are content|\bThe text(?:, part|\. It is)/.test(text) || (/exactly as in the last screenshot/.test(text) && !!m.view);
    if (id) m.view = wrap(d.snaps.get(id)); else if (m.look && !/exactly as in the last screenshot/.test(text)) m.view = wrap(d.snap());
    if (m.look) { m.view.names.forEach((n) => m.seenNames.add(n)); m.lastText += `\n${words(m.view)}`; }
    for (const [k, re] of Object.entries(task.facts || {})) if (re.test(m.lastText)) m.facts[k] = true;
    task.sees?.(m, m.lastText); task.learns?.(m, text);
    m.halted = false; m.failed = null;
    if (!m.wrote.length) return;
    const ran = Number(/\bRan (\d+) commands?\b/.exec(text)?.[1] ?? 0), all = m.wrote;
    all.slice(0, ran).forEach((w) => { if (w.act && !w.slip) w.act.id && m.did.add(w.act.id); if (w.act?.asksId) m.did.add(w.act.asksId); });
    if (ran < all.length) { m.halted = true; m.failed = all[ran]; }
    m.wrote = [];
  }
  function policy(v) {
    const f = task.at[v.top || v.at];
    if (v.top === 'stray') return [{ id: `stray ${m.calls}`, do: 'press No thanks', name: 'No thanks', to: v.at }];
    let acts = f ? f(v, m) : null;
    if (!acts) return acts;
    if (task.order) acts = task.order(acts, v, m);
    return acts.filter((a) => !a.ok || !a.ok(v)).filter((a) => !m.forgotten.has(a.id) && !(a.forget && err('forget', a.id) && m.forgotten.set(a.id, a)));
  }
  function reply(body) {
    hear(body); m.calls++;
    const out = [], put = (line, act = null, slip = false) => out.push({ line, act, slip });
    const denied = /Not said to the user yet|does not look finished/.test(m.report);
    if (m.calls === 1) { if (task.say) put(`say ${task.say}`); if (task.plan) put(`plan ${task.plan}`); }
    let v = m.view;
    if (denied && m.forgotten.size) { // is it brought back to what it had forgotten?
      const about = m.report.slice(m.report.search(/Not said to the user yet|does not look finished/)).toLowerCase();
      for (const [id, a] of [...m.forgotten]) {
        const ws = `${a.name || ''} ${a.do}`.toLowerCase().match(/[\p{L}\d.]{3,}/gu) || [], own = ws.filter((w) => !/^(?:press|set|type|the|now|and|for|open)$/.test(w));
        const named = own.some((w) => about.includes(w)), general = /is each of it there|nothing on the screen has changed|does not look finished|word by word/.test(about);
        // On the picture somebody who has been told to look again sees an unpressed Save or an empty box two times in three.
        const looked = /second look/.test(about) && (hash(`${day}${task.name}${id}fix`) % 100) < 85;
        if (named || looked || (general && (hash(`${day}${task.name}${id}see`) % 100) < 66)) m.forgotten.delete(id);
      }
    }
    if (m.failed) {
      const key = m.failed.line, n = (m.tries.get(key) || 0) + 1; m.tries.set(key, n);
      if (n >= 4) return end(out, `done I could not finish this: “${key}” does not work.`, put);
      if (m.failed.act && !m.look) m.look = !!v;
    }
    if (v?.loading) { put('wait 1500'); return end(out); }
    let hidden = v;
    if (v?.top && v.top === 'stray' && err('blind', v.at)) hidden = { ...v, top: '' , val: (n) => v.values[`${v.at}/${n}`] ?? '' };
    let cur = hidden, first = true, over = false, asked = false;
    if (m.failed?.act && !m.failed.slip && err('again', m.failed.line)) { put(m.failed.line, m.failed.act); first = false; }
    else if (cur) for (let hop = 0; hop < 6; hop++) {
      const acts = policy(cur);
      if (acts === null) break;
      if (!acts.length) { over = true; break; }
      let to = '';
      for (const a of acts) {
        if (out.length > 16) break;
        if (a.asks && !m.did.has(`asked ${a.asks}`) ) { put(`confirm ${a.asks}`, { id: `asked ${a.asks}` }); }
        let line = a.do, slip = false;
        if (a.slip && err('slip', a.id)) { line = a.slip; slip = true; m.slipped = true; }
        else if (a.alias && err('alias', a.id)) line = `press ${a.alias}`;
        else if (a.name && !cur.imagined && images(body).length && err('aim', a.id)) {
          const s = d.spots().find((x) => x.name === a.name);
          if (s) line = `click ${Math.round((s.x * W) / WIDE)} ${Math.round((s.y * W) / WIDE) + (hash(a.id) % 2 ? 26 : -26)} ${a.name}`;
        }
        put(line, a, slip); first = false;
        if (a.to) { to = a.to; break; }
        if (a.reads) return end(out);
      }
      if (!to) { // the end of what is known here
        const rest = policy({ ...cur, imagined: true });
        over = !!cur && !rest?.some((a) => a.to) && last(cur);
        break;
      }
      if (task.signs[to] && !err('noexpect', `${cur.at}>${to}`)) put(`expect ${task.signs[to]}`);
      if (err('short', to)) break;
      const isBox = !!task.screens[to](d).box, vs = cur.values;
      if (!task.knows.includes(to)) { over = task.at[to]?.({ imagined: true, text: '', over: '', names: [], values: vs, at: to, val: () => '' }, m)?.length === 0; break; }
      acts.forEach((a) => a.id && m.did.add(a.id)); // it takes for granted that this works
      cur = { imagined: true, at: isBox ? cur.at : to, top: isBox ? to : '', text: '', over: '', names: [], values: vs, val: (n) => vs[`${to}/${n}`] ?? '' };
    }
    if (over) {
      const fresh = first && m.look && !m.halted;
      if (fresh || m.dones > 1 || (denied && m.dones && first && err('insist', `d${m.dones}`)) || err('hasty', 'end')) { if (task.plan && (hash(`${day}${task.name}steps`) % 10) < 6) put(`step ${task.plan.split('|').length}`); m.dones++; m.lastDone = typeof task.done === 'function' ? task.done(m, v) : task.done; put(`done ${m.lastDone}`); }
      else if (first) put('look');
    }
    return end(out);
  }
  /** Whether nothing would be left on this screen after those acts: what cannot be known is looked at. */
  function last(v) { return !!m.forgotten.size || !task.at[v.top || v.at]?.(v, m)?.some((a) => a.to && !m.forgotten.has(a.id)); }
  function end(out, line, put) {
    if (line) put(line);
    if (!out.some((o) => !/^(?:say|plan|note)\b/.test(o.line))) out.push({ line: 'look', act: null });
    m.idle = out.every((o) => /^(?:look|wait|say)\b/.test(o.line)) ? m.idle + 1 : 0;
    if (m.idle > 5) out.push({ line: 'done I could not finish this: I do not get any further here.' });
    m.wrote = out.filter((o) => !/^else\b/.test(o.line));
    return m.wrote.map((o) => o.line).join('\n');
  }
  return { reply, memory: m };
}
module.exports = { model, said, images, HABITS };
