'use strict';
// What a demonstration was about. The steps that ../teach/distil.js has boiled it down to become a few stages with a name,
// each with the straight way where there is one and with what shows that it worked; the values get names; detours and
// slips are told and left out. All of it is worked out here, without a model, so nothing that was shown leaves the PC.
const path = require('path');
const fs = require('fs');
const { opOf, explain, flat, TYPES, gaps: gapsOf } = require('../teach/lines');
const { settle, labelFor } = require('../teach/distil');
const { SECRET_BOX } = require('../teach/recorder');
const { dates } = require('../teach/dates');
const { labelRisk } = require('../risk');
const { settled } = require('./effects');
const { relate } = require('./relate');
const ways = require('./ways');
const rows = require('./rows');

const T = { button: 50000, edit: 50004, item: 50007, tree: 50024, row: 50029 };
const LISTED = new Set([T.item, T.tree, T.row, 50035]);
const NAV = new Set(['open', 'focus', 'tab', 'file']), WAITS = new Set(['expect', 'until', 'wait']);
const COMMIT = /^(?:save\w*|export\w*|ok(?:ay)?|send\w*|submit\w*|done|finish\w*|apply|create\w*|add\w*|book\w*|print\w*|download\w*|convert\w*|publish\w*|upload\w*|order\w*|pay\w*|buy\w*|confirm\w*|search|find|go|sign up|register|place order|speichern|senden|absenden|fertig|übernehmen|drucken|enregistrer|envoyer|guardar|enviar)\b/i;
const OPENS = /(?:…|\.{3})$/;
const DONE = /\b(?:saved|sent|done|thanks?|thank you|success\w*|created|added|ready|completed?|booked|exported|submitted|received|confirmed|updated|uploaded|downloaded|printed|finished|registered|published|scheduled|deleted|gespeichert|gesendet|fertig|erstellt|hinzugefügt|erfolgreich|danke|enregistré|envoyé|merci|guardado|enviado|gracias)\b/i;
const MOST_LEFT = 4, MOST_KNOWN = 120;

const q = (s, n = 40) => `“${s.length > n ? `${s.slice(0, n - 1)}…` : s}”`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const fleeting = (n) => dates(n).length > 0 || /\d{3,}|\b\d{1,2}:\d{2}\b/.test(n) || n.length > 60;
const boxOf = (line) => { const m = /^set\s+(?:"([^"]+)"|([^:]+?))\s*:/i.exec(line); return (m?.[1] || m?.[2] || '').trim(); };
const presses = (line) => (opOf(line) === 'press' ? line.slice(5).split('|').map((n) => n.trim()).filter(Boolean) : []);

/** Slips that the first pass can't see: a box filled in twice, a window that was only visited to copy something. */
function prune(steps) {
  const out = [...steps], left = [];
  for (let i = 0; i < out.length; i++) {
    const op = opOf(out[i].line);
    if (op === 'set' && out[i].text !== undefined) {
      const box = boxOf(out[i].line);
      const again = out.findIndex((s, k) => k > i && opOf(s.line) === 'set' && boxOf(s.line) === box && s.screen === out[i].screen);
      if (again > 0 && out.slice(i + 1, again).every((s) => opOf(s.line) === 'set' || (opOf(s.line) === 'press' && !COMMIT.test(presses(s.line)[0] || '')))) {
        if (out[again].line !== out[i].line) left.push(`You put ${q(out[i].text || 'nothing')} into “${box}” first and then changed it`);
        out.splice(i--, 1);
        continue;
      }
    }
    if (['focus', 'open'].includes(op) && !/^open https?:/i.test(out[i].line)) {
      let k = i + 1;
      while (out[k] && WAITS.has(opOf(out[k].line))) k++;
      const next = out[k];
      if (!next || !['focus', 'open'].includes(opOf(next.line)) || (op === 'open' && out.slice(k).some((s) => opOf(s.line) === 'focus' && s.exe === out[i].exe))) continue;
      out.splice(i, k - i); // what was copied there is a value now
      const before = out.slice(0, i).findLast((s) => NAV.has(opOf(s.line)));
      if (before && opOf(next.line) === 'focus' && (before.line === next.line || before.exe === next.exe)) {
        let e = i + 1;
        while (out[e] && WAITS.has(opOf(out[e].line))) e++;
        out.splice(i, e - i);
      }
      i = Math.max(-1, i - 2);
    }
  }
  return { steps: out, left };
}

/** What was done and then taken back, in words. @param raw all that was seen  @param kept what the first pass has left */
function detours(raw, kept) {
  const there = new Set(kept.map((a) => a.at).filter(Boolean)), out = [];
  for (const [i, a] of raw.entries()) {
    if (!a.at || there.has(a.at)) continue;
    if (a.k === 'click' && a.name && !a.shell && ![T.edit, 50030, 50033, 50026].includes(a.type) && !/^(?:cancel|close|back|abbrechen|schließen)$/i.test(a.name)) {
      if (!LISTED.has(a.type)) out.push(`You opened ${q(a.name)} and left it again`);
    } else if (a.k === 'text' && !a.secret && a.text) {
      const now = raw.slice(i + 1).find((b) => b.k === 'text' && b.field?.name === a.field?.name);
      if (now && !now.text.startsWith(a.text)) out.push(`You typed ${q(a.text)}${a.field?.name ? ` in “${a.field.name}”` : ''} first and put it right`);
    }
  }
  return [...new Set(out)];
}

/** What marks a control, beyond its name, so that it is found again when it is called something else. */
function marksOf(acts) {
  const out = {}, known = new Set();
  for (const a of acts) {
    for (const s of [a.was, a.then]) for (const it of s?.items || []) if (known.size < MOST_KNOWN && it.name && it.name.length <= 40 && !LISTED.has(it.type) && !fleeting(it.name) && !SECRET_BOX.test(it.name)) known.add(it.name);
    const name = flat(a.k === 'click' ? a.name || '' : a.field?.name || '').slice(0, 60).trim();
    if (!name || out[name] || Object.keys(out).length >= 60 || a.secret) continue;
    const items = a.was?.items || [], me = items.find((it) => it.name === (a.name || a.field?.name)) || (a.rx === undefined ? null : a);
    if (!me) continue;
    const near = items.filter((it) => it.name && it.name !== name && !LISTED.has(it.type) && !fleeting(it.name) && !SECRET_BOX.test(it.name)).map((it) => ({ n: it.name.slice(0, 40), d: Math.hypot(it.rx - me.rx, it.ry - me.ry) })).sort((x, y) => x.d - y.d).slice(0, 4).map((x) => x.n);
    out[name] = { type: a.type || a.field?.type || me.type || 0, rx: +(+me.rx).toFixed(3), ry: +(+me.ry).toFixed(3), near };
  }
  return { marks: out, known: [...known] };
}

/** Cuts the steps into stages: getting somewhere, then what is done there up to where it counts. */
function cut(steps, filesOf) {
  const out = [];
  let cur = null;
  const begin = (i) => out.push((cur = { from: i, to: i + 1, over: false }));
  steps.forEach((s, i) => {
    const op = opOf(s.line), prev = steps[i - 1];
    const waits = WAITS.has(op) || op === 'checkpoint';
    if (!cur || (!waits && (cur.over || (NAV.has(op) && cur.did)))) begin(i);
    cur.to = i + 1;
    if (!waits && !NAV.has(op)) cur.did = true;
    if (NAV.has(op) && !waits && prev && !NAV.has(opOf(prev.line)) && cur.from === i) cur.did = false;
    const press = presses(s.line)[0] || '';
    const files = filesOf(i).length;
    if (files || op === 'yours' || (op === 'press' && COMMIT.test(press) && !OPENS.test(press) && (cur.filled || labelRisk(press))) || (TYPES.has(op) && /\\n$/.test(s.line) && opOf(steps[i + 1]?.line || '') === 'expect')) cur.over = true;
    if (TYPES.has(op)) cur.filled = true;
  });
  // Getting there belongs to what is done there, unless it is a program or a page of its own.
  return out;
}

/**
 * @param found from distil()  @param raw all acts as they were seen  @param env { places, name }
 * @returns what is known of it, with the values still in it, see made()
 */
async function study(found, raw, { places, name = '' }) {
  const { steps, left: slips } = prune(found.steps), acts = found.acts;
  // Files that came of an act go with the step that it belongs to.
  const byStep = steps.map(() => []);
  acts.forEach((a, k) => {
    if (!a.files?.length || !steps.length) return;
    const at = Math.max(0, steps.findLastIndex((s) => s.i <= k && !WAITS.has(opOf(s.line))));
    byStep[at].push(...a.files);
  });
  const lines = steps.map((s) => s.line), pieces = cut(steps, (i) => settled(byStep[i]).filter((e) => e.what !== 'changed'));
  const stages = [], gaps = [...found.gaps];
  const source = async (k) => { // the file that is open at this point
    const at = steps.slice(0, k).findLast((s) => opOf(s.line) === 'file' || (s.kind === 'file' && opOf(s.line) === 'set'));
    if (at?.text) return places.find(at.text);
    const title = steps[Math.max(0, k - 1)]?.screen || acts.find((a) => a.k === 'screen' && !a.shell)?.title || '', hit = /^(.+?\.[a-z0-9]{2,5})\b/i.exec(title.replace(/^\*/, ''))?.[1];
    return hit ? places.find(hit) : null;
  };
  const note = (value, more) => { if (value && !gaps.some((g) => g.value === value)) gaps.push({ value, kind: 'text', score: 5, ...more, key: '' }); };
  for (const [n, p] of pieces.entries()) {
    const mine = steps.slice(p.from, p.to), files = settled(byStep.slice(p.from, p.to).flat()), done = files.filter((e) => e.what !== 'changed');
    const range = [Math.min(...mine.map((s) => s.i)), pieces[n + 1] ? steps[pieces[n + 1].from].i : acts.length], own = acts.slice(range[0], Math.max(range[0] + 1, range[1]));
    const stage = { id: `s${n + 1}`, from: p.from, to: p.to, ways: [], proof: [], risky: mine.some((s) => presses(s.line).some((x) => !!labelRisk(x)) || opOf(s.line) === 'confirm'), files: done, steps: mine };
    const texts = {};
    if (mine.some((s) => /^(?:notepad|editor|textedit|gedit)/i.test(s.exe))) for (const e of done) if (e.what === 'made' && /\.(?:txt|md|csv)$/i.test(e.to)) {
      const text = await fs.promises.readFile(e.to, 'utf8').catch(() => null), typed = steps.slice(0, p.to).filter((s) => ['write', 'type'].includes(opOf(s.line)) && s.text).map((s) => s.text).join('');
      if (text !== null && text.length < 3000 && typed && text.replace(/^\ufeff/, '').replace(/\r\n/g, '\n').trim() === typed.replace(/\r\n/g, '\n').trim()) texts[e.to] = typed;
    }
    if (done.length) {
      const inExplorer = mine.some((s) => /^explorer/i.test(s.exe)) || done.every((e) => ['renamed', 'moved', 'folder', 'gone'].includes(e.what));
      const straight = (inExplorer || done.every((e) => texts[e.to] !== undefined)) && ways.disk(done, places, texts);
      if (straight) stage.ways.push({ by: 'disk', lines: straight, all: done.every((e) => texts[e.to] !== undefined) });
      else if (done.length === 1 && done[0].what === 'made') {
        const from = await source(p.to), line = from && (await ways.kit({ lines: lines.slice(0, p.to), source: from, made: done[0].to, places }));
        if (line) { stage.ways.push({ by: 'kit', lines: [line], all: true }); stage.source = places.short(from); }
      }
      for (const e of done) if (e.file) note(path.basename(e.file), { kind: 'file', label: 'File', source: true, score: 9 });
      for (const e of done) if (['moved', 'copied'].includes(e.what) && path.dirname(e.to) !== path.dirname(e.file)) note(path.basename(path.dirname(e.to)), { kind: 'text', label: 'Folder', score: 5, folder: true });
      for (const e of done) if (e.what === 'renamed' || e.what === 'made') { const b = path.basename(e.to, path.extname(e.to)); if (!gaps.some((g) => g.value === b || g.value === path.basename(e.to) || (g.value.length > 2 && b.includes(g.value)))) note(b, { label: 'Name', score: 6 }); }
    }
    const row = ways.row(mine.filter((s) => !WAITS.has(opOf(s.line)) && !NAV.has(opOf(s.line)))) ;
    if (row && mine.every((s) => !NAV.has(opOf(s.line)))) stage.ways.push({ by: 'office', lines: row });
    const page = ways.settings(mine);
    if (page) stage.ways.push({ by: 'settings', lines: [...page.lines, ...mine.slice(page.n).filter((s) => !(WAITS.has(opOf(s.line)))).map((s) => s.line)] });
    // How it looks when it has worked.
    for (const e of done) {
      if (e.to && places.short(e.to)) stage.proof.push({ is: 'file', text: places.short(e.to) });
      if (e.file && ['renamed', 'moved', 'gone'].includes(e.what) && places.short(e.file)) stage.proof.push({ is: 'nofile', text: places.short(e.file) });
    }
    for (const e of files) if (e.what === 'changed' && places.short(e.to)) stage.proof.push({ is: 'changed', text: places.short(e.to) });
    const first = own.find((a) => a.was)?.was, last = own.findLast((a) => a.then)?.then;
    if (last && opOf(mine.at(-1)?.line || '') !== 'yours') {
      const before = new Set(first?.words || []), fresh = last.words.filter((w) => !before.has(w) && w.length >= 3 && w.length <= 60 && DONE.test(w) && !w.includes('|'));
      if (fresh.length) stage.proof.push({ is: 'word', text: fresh.sort((a, b) => a.length - b.length)[0] });
    }
    const pic = own.findLast((a) => a.pic)?.pic;
    if (pic) stage.pic = pic;
    stages.push(stage);
  }
  // The last files of all explain everything before them: then no window is needed for any of it.
  const end = stages.findLast((s) => s.files.length), all = end?.ways.find((w) => w.all);
  const before = end ? stages.slice(0, stages.indexOf(end)) : [];
  let whole = null;
  if (all && end === stages.at(-1) && before.every((s) => !s.files.length && !s.risky)) whole = { by: all.by, lines: all.lines };
  else if (stages.length && stages.every((s) => s.ways.some((w) => ['disk', 'kit'].includes(w.by)) || (!s.files.length && !s.risky && s.steps.every((x) => ['open', 'focus', 'expect', 'wait', 'key', 'byeye', 'file'].includes(opOf(x.line)) || (opOf(x.line) === 'press' && /^explorer/i.test(x.exe)))))) {
    const ls = stages.flatMap((s) => s.ways.find((w) => ['disk', 'kit'].includes(w.by))?.lines || []);
    if (ls.length) whole = { by: 'disk', lines: ls };
  }
  for (const s of stages) for (const w of s.ways) delete w.all;
  // What was pasted out of a sheet has a column there.
  for (const s of steps) for (const part of s.parts || [s]) if (part.copied) { const g = gaps.find((x) => x.value === part.text?.trim()), src = g && (await rows.origin(part.text, part.copied, places)); if (src) g.src = src; }
  const taken = new Set(gaps.map((g) => g.key).filter(Boolean));
  for (const g of gaps) if (!g.key) g.key = keyFor(g.label, taken);
  // A file that something was made of is another one next time, and there is nothing to ask about that.
  const opened = new Set(steps.filter((s) => opOf(s.line) === 'file').map((s) => s.text));
  for (const g of gaps) if (g.kind === 'file' && (opened.has(g.value) || g.source || stages.some((s) => s.source?.endsWith(`/${g.value}`)))) Object.assign(g, { source: true, score: 9, label: 'File' });
  for (const s of stages) for (const x of s.steps) if (x.kind === 'file' && x.text && opOf(x.line) === 'set' && /^(?:open|öffnen|ouvrir|abrir)/i.test(presses(s.steps[s.steps.indexOf(x) + 1]?.line || '')[0] || '')) { const g = gaps.find((y) => y.value === x.text); if (g) Object.assign(g, { source: true, score: 9, label: 'File' }); }
  return { lines, gaps, stages, whole, ...marksOf(acts), left: [...slips, ...detours(raw, acts)].slice(0, MOST_LEFT), name, questions: found.questions.filter((x) => !gaps.find((g) => g.key === x.key)?.source) };
}
const keyFor = (label, taken) => { const base = labelFor(label).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, 20) || 'text'; let k = base; for (let n = 2; taken.has(k); n++) k = `${base}_${n}`; taken.add(k); return k; };

const proofLine = (p) => `proof ${p.text}`;

/** The skill as it stands with these answers: the lines and values as ever, and beside them what was understood. */
function made(found, answers = {}) {
  const all = [...found.lines], at = [];
  const put = (l) => (all.push(l), all.length - 1);
  for (const s of found.stages) at.push({ ways: s.ways.map((w) => ({ by: w.by, lines: w.lines.map(put) })), proof: s.proof.map((p) => ({ is: p.is, line: put(proofLine(p)) })) });
  const whole = found.whole && { by: found.whole.by, lines: found.whole.lines.map(put) };
  // Twelve values are as many as anybody can keep in mind: the least likely to change stay as they are.
  const few = [...found.gaps].sort((a, b) => (answers[b.key] === 'ask') - (answers[a.key] === 'ask') || b.score - a.score);
  const got = settle({ lines: all, gaps: found.gaps }, { ...answers, ...Object.fromEntries(few.slice(12).map((g) => [g.key, 'same'])) }, { soft: true }), { lines } = got;
  const gapOf = (p) => found.gaps.find((g) => g.key === p.key);
  const dirFor = (k) => { for (const l of lines.slice(found.lines.length)) { const m = new RegExp(`^(?:disk \\w+ |make |proof )?((?:Desktop|Documents|Downloads|Pictures|Music|Videos)(?:/[^/=>|]+)*)/\\{${k}\\}(?= =>|$)`).exec(l); if (m && !m[1].includes('{')) return m[1]; } return ''; };
  let params = got.params.map((p) => { const g = gapOf(p), dir = g?.source ? dirFor(p.key) : ''; return { ...p, kind: p.kind, ...(g?.src ? { src: g.src } : {}), ...(g?.source ? { source: true, ask: answers[g.key] !== 'same' } : {}), ...(dir ? { dir } : {}) }; });
  // The file that it is about comes first: the others follow from it.
  params = relate([...params.filter((p) => p.source), ...params.filter((p) => !p.source)]).slice(0, 12);
  const n = found.lines.length, body = lines.slice(0, n);
  const stages = found.stages.map((s, i) => {
    const w = at[i].ways.map((x) => ({ by: x.by, lines: x.lines.map((l) => lines[l]) }));
    const proof = at[i].proof.map((p) => ({ is: p.is, text: lines[p.line].slice(6) }));
    const mine = body.slice(s.from, s.to), used = new Set(mine.flatMap(gapsOf));
    return { id: s.id, name: named(s, mine, w, proof, params), from: s.from, to: s.to, ways: w, proof, risky: s.risky, ...(w.some((x) => x.lines.flatMap(gapsOf).some((k) => !used.has(k))) || mine.some((l) => opOf(l) === 'byeye') ? { only: true } : {}), ...(s.pic ? { pic: s.pic } : {}) };
  });
  const master = { stages, ...(whole ? { whole: { by: whole.by, lines: whole.lines.map((l) => lines[l]) } } : {}), marks: found.marks, known: found.known, left: found.left };
  master.said = said({ params, master, lines: body, name: found.name });
  return { lines: body, params, master };
}

const gapWords = (text, params) => text.replace(/\{([a-z][a-z0-9_]*)\}/g, (a, k) => { const p = params.find((x) => x.key === k); return p ? `[${p.label}]` : a; });
const fileOf = (short) => short.split('/').at(-1), dirOf = (short) => short.split('/').slice(0, -1).join('/');

/** "Save it as [Name].png", "Fill in Customer and Amount, then press “Save”" */
function named(s, lines, w, proof, params) {
  const say = (t) => gapWords(t, params), e = s.files[0], out = proof.find((p) => p.is === 'file'), was = proof.find((p) => p.is === 'nofile');
  if (e && s.files.length === 1) {
    if (e.what === 'made' && out) return `Save it as ${say(fileOf(out.text))} in ${say(dirOf(out.text))}`;
    if (e.what === 'renamed' && out && was) return `Rename ${say(fileOf(was.text))} to ${say(fileOf(out.text))}`;
    if (e.what === 'moved' && out) return `Put ${say(fileOf(out.text))} into ${say(dirOf(out.text))}`;
    if (e.what === 'copied' && out) return `Copy ${say(fileOf(out.text))} to ${say(dirOf(out.text))}`;
    if (e.what === 'folder' && out) return `Make the folder ${say(fileOf(out.text))}`;
    if (e.what === 'gone' && was) return `Throw ${say(fileOf(was.text))} away`;
  }
  const boxes = lines.filter((l) => opOf(l) === 'set').map(boxOf), press = lines.flatMap((l) => presses(l).slice(0, 1)), last = press.at(-1);
  if (boxes.length) return `Fill in ${list([...new Set(boxes)].slice(0, 4))}${boxes.length > 4 ? ' and more' : ''}${last && opOf(lines.filter((l) => !WAITS.has(opOf(l))).at(-1)) === 'press' ? `, then press ${q(say(last))}` : ''}`;
  const does = lines.filter((l) => !WAITS.has(opOf(l)));
  if (press.length > 1 && press.length === does.length) return `Press ${press.slice(0, 4).map((x) => q(say(x))).join(', then ')}`;
  const key = does.find((l) => !NAV.has(opOf(l))) || does[0] || lines[0];
  return explain(key, params).text;
}

/** Two sentences: what it is for, and what changes. */
function said({ params, master, lines, name }) {
  const does = master.stages.filter((s) => !/^(?:Open|Go to|Wait)/.test(s.name)), names = (does.length ? does : master.stages).map((s) => lower(s.name));
  const straight = master.whole ? ' I can do that straight on the files, without a window.' : '';
  const first = `${name ? `“${name.charAt(0).toUpperCase()}${name.slice(1)}”: ` : 'I understood: '}${list(names.slice(0, 3))}${names.length > 3 ? `, and ${names.length - 3} more` : ''}.${straight}`;
  const asks = params.filter((p) => p.ask).map((p) => p.label), keeps = params.filter((p) => !p.ask && !p.of && p.value), from = params.filter((p) => p.of);
  const second = [asks.length ? `${list(asks)} ${asks.length > 1 ? 'are' : 'is'} different each time` : '', keeps.length ? `${list(keeps.slice(0, 3).map((p) => `${p.label} ${asks.length || keeps.length < 2 ? 'stays' : 'is'} ${q(p.value, 24)}`))} unless you say otherwise` : '', !asks.length && !keeps.length && from.length ? `${list(from.map((p) => p.label))} follows by itself` : '', master.left.length ? `I left out ${master.left.length === 1 ? 'one detour' : `${master.left.length} detours`}` : ''].filter(Boolean).join('; ');
  return [first, second ? `${second.charAt(0).toUpperCase()}${second.slice(1)}.` : 'It is the same every time.'];
}

module.exports = { study, made, prune, detours, cut, said, named, gapWords, boxOf, presses, DONE };
