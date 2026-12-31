'use strict';
// What a demonstration was about. The steps that ../teach/distil.js has boiled it down to become a few stages with a name,
// each with the straight way where there is one and with what shows that it worked; the values get names; detours and
// slips are told and left out. All of it is worked out here, without a model, so nothing that was shown leaves the PC.
const path = require('path');
const fs = require('fs');
const { opOf, explain, flat, TYPES, gaps: gapsOf } = require('../teach/lines');
const { settle, labelFor, questionFor } = require('../teach/distil');
const { SECRET_BOX } = require('../teach/recorder');
const { dates } = require('../teach/dates');
const { labelRisk } = require('../risk');
const { settled } = require('./effects');
const { extOf, relate } = require('./relate');
const ways = require('./ways');
const rows = require('./rows');

const T = { button: 50000, edit: 50004, item: 50007, tree: 50024, row: 50029 };
const LISTED = new Set([T.item, T.tree, T.row, 50035]);
const NAV = new Set(['open', 'focus', 'tab', 'file']), WAITS = new Set(['expect', 'until', 'wait']);
const COMMIT = /^(?:save\w*|export\w*|ok(?:ay)?|send\w*|submit\w*|done|finish\w*|apply|create\w*|add\w*|book\w*|print\w*|download\w*|convert\w*|publish\w*|upload\w*|order\w*|pay\w*|buy\w*|confirm\w*|search|find|go|sign up|register|place order|speichern|senden|absenden|fertig|übernehmen|drucken|enregistrer|envoyer|guardar|enviar)\b/i;
const OPENS = /(?:…|\.{3})$/;
const DONE = /\b(?:saved|sent|done|thanks?|thank you|success\w*|created|added|ready|completed?|booked|exported|submitted|received|confirmed|updated|uploaded|downloaded|printed|finished|registered|published|scheduled|deleted|gespeichert|gesendet|fertig|erstellt|hinzugefügt|erfolgreich|danke|enregistré|envoyé|merci|guardado|enviado|gracias)\b/i;
/** What a window or page is called, without the name of the program at its end. */
const titled = (scene) => (scene?.title || '').replace(/^[*●\s]+/, '').split(/\s+[-–—]\s+/)[0].trim();
const ENDLESS = /^(?:mspaint|paint|photos|excel|winword|powerpnt|wordpad|photoshop|notepad)/i, SHELLS = /\b(?:powershell|pwsh|command prompt|cmd|terminal|console|python|node(?:\.js)?|java)\b/i;
const FETCH = /\b(?:download\w*|export\w*|save|get|herunterladen|télécharger|descargar)\b/i;
const HOLDER = /^(?:\[|<+|\{+|%|_{2,}|«)\s*([\p{L}\p{N} _-]{2,30}?)\s*(?:\]|>+|\}+|%|_{2,}|»)$/u;
const MOST_LEFT = 4, MOST_KNOWN = 120;

const q = (s, n = 40) => `“${s.length > n ? `${s.slice(0, n - 1)}…` : s}”`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const fleeting = (n) => dates(n).length > 0 || /\d{3,}|\b\d{1,2}:\d{2}\b/.test(n) || n.length > 60;
const boxOf = (line) => { const m = /^set\s+(?:"([^"]+)"|([^:]+?))\s*:/i.exec(line); return (m?.[1] || m?.[2] || '').trim(); };
const presses = (line) => (opOf(line) === 'press' ? line.slice(5).split('|').map((n) => n.trim()).filter(Boolean) : []);

const host = (line) => /^open https?:\/\/([^/?#]+)/i.exec(line)?.[1]?.toLowerCase();

/** Slips that the first pass can't see: a box filled in twice, a window that was only visited to copy something. */
function prune(steps) {
  const out = steps.map((s) => (s.parts ? { ...s, parts: s.parts.map((x) => ({ ...x })) } : s)), left = [], mended = [];
  for (let i = 0; i < out.length; i++) {
    const op = opOf(out[i].line);
    // What stood in a cell first was written over: going there and leaving it again is all that is left of it.
    if (op === 'cell' && /^key (?:enter|tab)$/.test(out[i + 1]?.line || '') && out[i + 2]?.line === out[i].line) { out.splice(i--, 2); continue; }
    // A cell of the row that was just typed, written over: the row had a slip in it, and now it has not.
    const cell = op === 'cell' && /^cell ([A-Z])(\d+)$/i.exec(out[i].line), then = cell && out[i + 1], over = then && opOf(then.line) === 'type' && then.parts?.length === 1 && then;
    if (over) {
      const at = out.findLastIndex((s, k) => k < i && (() => { const from = /^cell ([A-Z])(\d+)$/i.exec(s.line), n = from && cell[1].toUpperCase().charCodeAt(0) - from[1].toUpperCase().charCodeAt(0); return from && from[2] === cell[2] && n >= 0 && n < (out[k + 1]?.parts?.length || 0); })());
      const row = at >= 0 && out[at + 1], part = row && row.parts[cell[1].toUpperCase().charCodeAt(0) - /^cell ([A-Z])/i.exec(out[at].line)[1].toUpperCase().charCodeAt(0)], was = part?.text, now = over.parts[0].text;
      if (part && was && opOf(row.line) === 'type' && row.line.split(was).length === 2) {
        row.line = row.line.replace(was, () => now);
        if (row.text) row.text = row.text.replace(was, () => now);
        part.text = now;
        left.push(`You typed ${q(was)} into ${cell[1].toUpperCase()}${cell[2]} first and then changed it`);
        mended.push({ was, now });
        out.splice(i--, 2);
        continue;
      }
    }
    // What was typed into a cell and given up with Escape was never there.
    if (op === 'type' && out[i + 1]?.line === 'key esc' && /^(?:type|key)\b/.test(out[i + 2]?.line || '') && /^(?:excel|scalc|soffice)/i.test(out[i].exe || '')) { left.push(`You typed ${q(out[i].text || '')} and took it back`); out.splice(i--, 2); continue; }
    if (op === 'set' && out[i].text !== undefined) {
      const box = boxOf(out[i].line);
      const again = out.findIndex((s, k) => k > i && opOf(s.line) === 'set' && boxOf(s.line) === box && s.screen === out[i].screen);
      if (again > 0 && out.slice(i + 1, again).every((s) => opOf(s.line) === 'set')) {
        if (out[again].line !== out[i].line) left.push(`You put ${q(out[i].text || 'nothing')} into “${box}” first and then changed it`);
        out.splice(i--, 1);
        continue;
      }
    }
    if (['focus', 'open', 'file'].includes(op) && !/^open https?:/i.test(out[i].line)) {
      let k = i + 1;
      const quiet = (x) => WAITS.has(opOf(x.line)) || (opOf(x.line) === 'cell' && !TYPES.has(opOf(out[out.indexOf(x) + 1]?.line || ''))) || /^key ctrl\+c$/.test(x.line);
      while (out[k] && quiet(out[k])) k++;
      const next = out[k];
      if (!next || !['focus', 'open', 'file'].includes(opOf(next.line)) || (op === 'open' && out.slice(k).some((s) => opOf(s.line) === 'focus' && s.exe === out[i].exe))) continue;
      out.splice(i, k - i); // what was copied there is a value now
      const before = out.slice(0, i).findLast((s) => NAV.has(opOf(s.line)));
      // Back in the page that is being filled in: opening it again would empty it.
      const back = before && /^open https?:/i.test(next.line) && /^open https?:/i.test(before.line) && before.exe === next.exe && host(before.line) === host(next.line);
      if (before && (back || (opOf(next.line) === 'focus' && (before.line === next.line || before.exe === next.exe)))) {
        let e = i + 1;
        while (out[e] && WAITS.has(opOf(out[e].line))) e++;
        out.splice(i, e - i);
      }
      i = Math.max(-1, i - 2);
    }
  }
  return { steps: out, left, mended };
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

/** Steps that only did the right thing because of how the screen was at that moment, said in a way that always does. */
async function clearer(steps, acts, places) {
  for (const s of steps) if (s.copied && s.text && /[\r\n]$/.test(s.text)) { // a cell is copied with the end of its row
    if (opOf(s.line) === 'set') s.line = s.line.replace(/(?:\\n)+$/, '');
    s.text = s.text.replace(/[\r\n]+$/, '');
  }
  // A box that is filled in by its name need not be marked first.
  for (let i = steps.length - 2; i >= 0; i--) if (steps[i].line === 'key ctrl+a' && opOf(steps[i + 1].line) === 'set') steps.splice(i, 1);
  steps.forEach((s, i) => { if (opOf(s.line) === 'set' && steps[i - 1]?.text && opOf(steps[i - 1].line) === 'set' && /\b(?:replace|ersetzen|remplacer|reemplazar)\b/i.test(boxOf(s.line))) s.over = steps[i - 1].text.trim(); });
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i], op = opOf(s.line), before = steps[i - 1], act = acts[s.i];
    // A program that is opened for a file: the file, whatever is open there today.
    const file = op === 'expect' && before && opOf(before.line) === 'open' && !/^open https?:/i.test(before.line) && /^(.+?\.[a-z0-9]{2,5})(?=\s*[-–—|]|$)/i.exec((s.screen || '').replace(/^\*/, ''))?.[1];
    if (file && (await places.find(file))) Object.assign(before, { line: `file ${flat(file)}`, text: flat(file), kind: 'file', field: 'File' });
    // Some programs leave the ending out of their title: "harbor - Paint".
    const plain = !file && op === 'expect' && before && opOf(before.line) === 'open' && ENDLESS.test(s.exe || '') && /^\*?(.+?)\s+[-–—]\s+([^-–—]+)$/.exec(s.screen || ''), its = plain && (await places.find(plain[1]));
    if (its && path.extname(its)) {
      Object.assign(before, { line: `file ${flat(path.basename(its))}`, text: flat(path.basename(its)), kind: 'file', field: 'File' });
      s.line = `expect ${flat(plain[2])}`;
    }
    // A small program that runs in a shell of its own: that window is meant, and no shell is ever opened for it.
    const own = op === 'open' && SHELLS.test(s.line.slice(5)) && opOf(steps[i + 1]?.line || '') === 'expect' && steps[i + 1].screen;
    if (own && !SHELLS.test(own)) s.line = `focus ${flat(own)}`;
    // Writing goes where the cursor is, and after a box was filled in by its name that is not the page.
    if (['type', 'write'].includes(op) && act?.field?.name && !s.cells && opOf(before?.line || '') !== 'cell' && opOf(steps.slice(0, i).findLast((x) => !WAITS.has(opOf(x.line)))?.line || '') === 'set') steps.splice(i++, 0, { line: `press ${flat(act.field.name).slice(0, 60)}`, i: s.i, exe: s.exe, screen: s.screen });
    // A switch that was turned on is to be on, not to be turned over.
    if (op === 'press' && act?.k === 'click') {
      const of = (scene) => scene?.items?.find((it) => it.name === act.name && it.on !== undefined)?.on, was = act.on ?? of(act.was), now = of(act.then) ?? (was === undefined ? undefined : !was);
      if (typeof now === 'boolean' && was !== now && !LISTED.has(act.type) && act.type !== 50019 && act.type !== 50013) s.line = `set ${/[:|]/.test(act.name) ? `"${flat(act.name).replace(/"/g, '')}"` : flat(act.name)}: ${now ? 'on' : 'off'}`;
    }
  }
}

/**
 * The box in which File Explorer renames something is called what stands in it, so its name says nothing: "I" once the
 * first letter of "Invoice" is there. And the file knows better than the keys what it is called now.
 */
function renaming(steps, raw, gaps) {
  const stems = raw.flatMap((a) => a.files || []).filter((e) => ['renamed', 'made', 'folder'].includes(e.what) && e.to).map((e) => path.basename(e.to, path.extname(e.to)));
  steps.forEach((s, i) => {
    if (!s.text || opOf(s.line) !== 'set' || steps[i - 1]?.line !== 'key f2') return;
    const box = boxOf(s.line), was = s.text.replace(/[\r\n]+$/, ''), now = stems.find((n) => n !== was && n.toLowerCase() === was.toLowerCase()) || was, gap = gaps.find((g) => g.value === was);
    if (now !== was) { s.line = s.line.replace(was, now); s.text = s.text.replace(was, now); if (gap) gap.value = now; }
    if (!now.toLowerCase().startsWith(box.toLowerCase())) return;
    s.line = `type ${s.line.slice(s.line.indexOf(':') + 1).trim()}`;
    if (gap) Object.assign(gap, { label: 'Name', key: '' });
  });
}

/**
 * @param found from distil()  @param raw all acts as they were seen  @param env { places, name }
 * @returns what is known of it, with the values still in it, see made()
 */
async function study(found, raw, { places, name = '' }) {
  const { acts } = found, own = [...found.steps];
  renaming(own, raw, found.gaps);
  await clearer(own, acts, places);
  const { steps, left: slips, mended } = prune(own);
  for (const m of mended) { // the right one takes the place of the wrong one, with its name
    const right = found.gaps.find((g) => g.value === m.now), wrong = found.gaps.find((g) => g.value === m.was);
    if (right && wrong) { Object.assign(right, { label: wrong.label, score: Math.max(right.score, wrong.score) }); found.gaps[found.gaps.indexOf(wrong)] = right; found.gaps.splice(found.gaps.lastIndexOf(right), 1); }
  }
  // Files that came of an act go with the step that it belongs to.
  // What was written on a page, looked for, or typed as a row is what a job like this is about, so it is another one next time.
  let hole = '', holes = false;
  for (const s of steps) for (const part of s.parts || (s.text ? [s] : [])) {
    const g = found.gaps.find((x) => x.value === part.text?.trim());
    holes ||= HOLDER.test(part.over || '');
    if (g && HOLDER.test(g.value)) { Object.assign(g, { score: 0, stays: true, changes: false }); hole = HOLDER.exec(g.value)[1]; continue; } // "[Name]" in a template is what is looked for each time
    const holder = part.over && HOLDER.exec(part.over)?.[1];
    if (part.text && HOLDER.test(part.text.trim())) hole = HOLDER.exec(part.text.trim())[1];
    else if (hole && g && /replac|ersetz|remplac|reempla/i.test(part.field || '')) { Object.assign(g, { label: labelFor(hole), key: '', ...(g.kind === 'date' ? {} : { score: Math.max(g.score, 8) }) }); hole = ''; holes = true; continue; }
    if (g && holder && g.kind !== 'date') Object.assign(g, { label: labelFor(holder), key: '', score: Math.max(g.score, 6) });
    else if (g && holder) Object.assign(g, { label: labelFor(holder), key: '' });
    if (g && g.kind !== 'date' && !g.stays && (['type', 'write'].includes(opOf(s.line)) || /\b(?:search|find|look|suche\w*|such\w*|filter|recherche\w*|buscar)\b/i.test(part.field || '')) && g.value.length > 2) g.score = Math.max(g.score, 6);
  }
  // What was taken back is nothing to ask about.
  const there = new Set(steps.flatMap((s) => (s.parts || [s]).map((x) => x.text?.trim()).filter(Boolean)));
  for (const g of found.gaps) if (g.kind !== 'date' && !there.has(g.value) && slips.some((x) => x.includes(q(g.value)))) Object.assign(g, { stays: true, changes: false, score: 0 });
  const more = cores(steps, found.gaps, name);
  const byStep = steps.map(() => []);
  acts.forEach((a, k) => {
    if (!a.files?.length || !steps.length) return;
    const at = Math.max(0, steps.findLastIndex((s) => s.i <= k && !WAITS.has(opOf(s.line))));
    byStep[at].push(...a.files);
  });
  // A download arrives when they are somewhere else already. It came of the button.
  byStep.forEach((mine, i) => {
    if (!NAV.has(opOf(steps[i].line)) && !WAITS.has(opOf(steps[i].line))) return;
    const from = steps.slice(0, i).findLastIndex((s) => presses(s.line).some((x) => FETCH.test(x)));
    if (from < 0 || i - from > 6) return;
    const came = mine.filter((e) => e.what === 'made' && places.short(e.to)?.startsWith('Downloads/'));
    if (came.length) { byStep[from].push(...came); byStep[i] = mine.filter((e) => !came.includes(e)); }
  });
  // "New folder" that is called "Miller" a moment later was "Miller" from the start.
  byStep.forEach((mine, i) => {
    for (const e of [...mine]) for (let k = i; ['made', 'folder', 'copied'].includes(e.what) && k < byStep.length; k++) {
      const r = byStep[k].find((x) => x.what === 'renamed' && x.file === e.to);
      if (!r) continue;
      mine.splice(mine.indexOf(e), 1);
      byStep[k][byStep[k].indexOf(r)] = { ...e, to: r.to };
      break;
    }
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
    // A folder that was packed: the one that was clicked beside it.
    for (const e of done) if (e.what === 'made' && /\.zip$/i.test(e.to)) {
      const from = acts.slice(0, range[1]).findLast((a) => a.k === 'click' && a.name && !/[\\/]/.test(a.name) && a.name !== path.basename(e.to) && fs.existsSync(path.join(path.dirname(e.to), a.name)));
      if (from) e.packs = path.join(path.dirname(e.to), from.name);
    }
    if (done.length) {
      const inExplorer = mine.some((s) => /^explorer/i.test(s.exe)) || done.every((e) => ['renamed', 'moved', 'folder', 'gone'].includes(e.what) || e.dir || e.packs);
      const straight = (inExplorer || done.every((e) => texts[e.to] !== undefined)) && ways.disk(done, places, texts);
      if (straight) stage.ways.push({ by: 'disk', lines: straight, all: done.every((e) => texts[e.to] !== undefined) });
      else if (done.length === 1 && done[0].what === 'made') {
        const from = await source(p.to), line = from && (await ways.kit({ lines: lines.slice(0, p.to), source: from, made: done[0].to, places }));
        if (line) { stage.ways.push({ by: 'kit', lines: [line], all: true }); stage.source = places.short(from); note(path.basename(from), { kind: 'file', label: 'File', source: true, score: 9 }); }
      }
      // What was copied and then called something else is a template, and the same one next time.
      for (const e of done) if (e.file && !(e.what === 'copied' && path.basename(e.file) !== path.basename(e.to))) note(path.basename(e.file), { kind: 'file', label: 'File', source: true, score: 9 });
      for (const e of done) if (e.packs) note(path.basename(e.packs), { label: 'Folder', score: await siblings(path.join(e.packs, 'x')) ? 6 : 3, folder: true });
      for (const e of done) if (['moved', 'copied'].includes(e.what) && path.dirname(e.to) !== path.dirname(e.file)) note(path.basename(path.dirname(e.to)), { kind: 'text', label: 'Folder', score: !e.dir && await siblings(e.to) ? 6 : 3, folder: true });
      for (const e of done) if (e.what === 'renamed' || e.what === 'made' || (e.what === 'copied' && path.basename(e.file) !== path.basename(e.to))) {
        // Only a name that they gave it, or that follows from another, can be told next time. A page calls its download what it likes.
        const typed = path.basename(e.to, path.extname(e.to)).toLowerCase(), known = steps.slice(0, p.to).some((s) => (s.parts || [s]).some((x) => x.text?.trim().length > 1 && typed.includes(x.text.trim().replace(/\.[a-z0-9]{2,5}$/i, '').toLowerCase()))) || stage.ways.length || (await source(p.to).then((f) => f && typed.includes(path.basename(f, path.extname(f)).toLowerCase())));
        if (e.what === 'made' && !known) { e.free = true; continue; }
        const b = path.basename(e.to, path.extname(e.to)); if (!gaps.some((g) => g.value === b || g.value === path.basename(e.to) || (g.value.length > 2 && b.includes(g.value)))) note(b, { label: 'Name', score: 6 }); }
    }
    // A row under the last one goes under the last one again, wherever that is by then; the heads say what is what.
    const cell = mine.findIndex((s) => /^cell A\d+$/i.test(s.line)), typed = cell >= 0 && mine[cell + 1]?.parts, book = files.find((e) => e.what === 'changed' && rows.LIST.test(e.to));
    const heads = typed && book && (await rows.below(book.to, Number(/\d+/.exec(mine[cell].line)[0]), typed.map((x) => x.text)));
    if (heads) {
      stage.below = places.short(book.to);
      typed.forEach((x, k) => { const g = gaps.find((y) => y.value === x.text?.trim()); if (g && heads[k] && /^(?:[a-z]{1,3}\d+|text|date|amount)$/i.test(g.label)) Object.assign(g, { label: labelFor(heads[k]), key: '' }); });
    }
    // "120" beside "Visitors" is the number of the visitors.
    if (book && !heads) {
      let at = null;
      for (const s of steps.slice(p.from, p.to)) {
        const c = /^cell ([A-Z]{1,2})(\d+)$/i.exec(s.line), k = /^key (down|up|enter)$/.exec(s.line);
        if (c) at = { c: c[1], r: Number(c[2]) };
        else if (k && at) at.r += k[1] === 'up' ? -1 : 1;
        else if (at && opOf(s.line) === 'type') {
          const g = gaps.find((y) => y.value === (s.parts?.[0]?.text ?? s.text)?.trim()), side = await rows.beside(book.to, at.c, at.r);
          if (g) { g.cell = true; if (side && /^(?:[a-z]{1,3}\d+|text|date|amount)$/i.test(g.label)) Object.assign(g, { label: labelFor(side), key: '' }); }
          if (/\\n$/.test(s.line)) at.r++;
        }
      }
    }
    const row = ways.row(mine.filter((s) => !WAITS.has(opOf(s.line)) && !NAV.has(opOf(s.line)))) ;
    if (row && mine.every((s) => !NAV.has(opOf(s.line)))) stage.ways.push({ by: 'office', lines: row });
    const page = ways.settings(mine);
    if (page) stage.ways.push({ by: 'settings', lines: [...page.lines, ...mine.slice(page.n).filter((s) => !(WAITS.has(opOf(s.line)))).map((s) => s.line)] });
    // How it looks when it has worked.
    for (const e of done) {
      if (e.free && places.short(e.to)) { if (path.extname(e.to)) stage.proof.push({ is: 'any', text: `${places.short(e.to).split('/').slice(0, -1).join('/')}/*${path.extname(e.to).toLowerCase()}` }); }
      else if (e.to && places.short(e.to)) stage.proof.push({ is: 'file', text: places.short(e.to) });
      if (e.file && ['renamed', 'moved', 'gone'].includes(e.what) && places.short(e.file)) stage.proof.push({ is: 'nofile', text: places.short(e.file) });
    }
    for (const e of files) if (e.what === 'changed' && places.short(e.to)) stage.proof.push({ is: 'changed', text: places.short(e.to) });
    const first = own.find((a) => a.was)?.was, last = own.findLast((a) => a.then)?.then;
    if (last && opOf(mine.at(-1)?.line || '') !== 'yours') {
      const before = new Set([...(first?.words || []), titled(first)]), fresh = [...last.words, titled(last)].filter((w) => !before.has(w) && w.length >= 3 && w.length <= 60 && DONE.test(w) && !/[|\d]/.test(w));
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
  // A file that an earlier stage brings is no file to be asked for: it is whatever that stage has brought.
  for (const g of gaps) if (g.kind === 'file' || extOf(g.value)) {
    const from = stages.findIndex((s) => s.files.some((e) => e.what === 'made' && path.basename(e.to) === g.value) && s.proof.some((p) => p.is === 'any'));
    if (from >= 0 && from < stages.length - 1) Object.assign(g, { made: stages[from].id, source: false, label: 'File' });
  }
  // One that was fetched under a name with a number in it that was typed for it is found by that number again.
  for (const g of [...gaps]) if (g.kind === 'file') {
    const from = stages.findIndex((s) => s.files.some((e) => e.what === 'made' && path.basename(e.to) === g.value && places.short(e.to)?.startsWith('Downloads/')) && s.proof.some((p) => p.is === 'file'));
    if (from >= 0 && from < stages.length - 1 && gaps.some((y) => y !== g && y.kind !== 'file' && y.value.length > 2 && within(g.value, y.value))) gaps.splice(gaps.indexOf(g), 1);
  }
  // What was pasted out of a sheet has a column there.
  for (const s of steps) for (const part of s.parts || [s]) if (part.copied) { const g = gaps.find((x) => x.value === part.text?.trim()), src = g && (await rows.origin(part.text, part.copied, places)); if (src) g.src = src; }
  // A file that the job writes into is always the same one; one that something is made of is another one each time.
  for (const s of steps) if (opOf(s.line) === 'file' && stages.some((x) => x.proof.some((p) => p.is === 'changed' && p.text.endsWith(`/${s.text}`)))) { const g = gaps.findIndex((x) => x.value === s.text); if (g >= 0) gaps.splice(g, 1); s.fixed = true; }
  topics(steps, gaps, name);
  const taken = new Set(gaps.map((g) => g.key).filter(Boolean));
  for (const g of gaps) if (!g.key) g.key = keyFor(g.label, taken);
  // A file that something was made of is another one next time, and there is nothing to ask about that.
  // A template is the same one each time: something was made with it that is not called after it.
  const outs = stages.flatMap((x) => x.files).filter((e) => e.what === 'made').map((e) => path.basename(e.to)), named = (t) => { const b = path.basename(t, path.extname(t)).toLowerCase(); return outs.some((o) => o.toLowerCase().includes(b)); };
  const opened = new Set(steps.filter((s) => opOf(s.line) === 'file' && !s.fixed && (!outs.length || (named(s.text) && !holes))).map((s) => s.text)); // one with holes to be filled is a template, whatever it is called
  if (holes) for (const g of gaps) if (g.kind === 'file' && !g.made && steps.some((s) => opOf(s.line) === 'file' && s.text === g.value)) Object.assign(g, { source: false, stays: true, score: 0 });
  // What he made himself a moment ago and then takes up again is no file that has to be there before.
  const fresh = new Set(byStep.flat().filter((e) => e.what === 'made' && !places.short(e.to)?.startsWith('Downloads/')).map((e) => path.basename(e.to)));
  for (const g of gaps.filter((x) => x.kind === 'file' && !x.made && fresh.has(x.value) && !opened.has(x.value) && gaps.some((y) => y !== x && y.value === path.basename(x.value, path.extname(x.value))))) {
    Object.assign(g, { source: false, kind: 'text', label: 'New file', score: 3 });
    gaps.push(...gaps.splice(gaps.indexOf(g), 1)); // it follows from its name
  }
  for (const g of gaps) if (g.kind === 'file' && !g.made && (opened.has(g.value) || g.source || stages.some((s) => s.source?.endsWith(`/${g.value}`)))) Object.assign(g, { source: true, score: 9, label: 'File' });
  for (const s of stages) for (const x of s.steps) if (x.kind === 'file' && x.text && opOf(x.line) === 'set' && /^(?:open|öffnen|ouvrir|abrir)/i.test(presses(s.steps[s.steps.indexOf(x) + 1]?.line || '')[0] || '')) { const g = gaps.find((y) => y.value === x.text); if (g) Object.assign(g, { source: true, score: 9, label: 'File' }); }
  // The job is about one file. A second one, such as a leaflet that goes along each time, stays the same unless they say otherwise.
  const about = gaps.filter((g) => g.source), place = (g) => { const i = steps.findIndex((s) => (s.parts || [s]).some((x) => x.text?.trim() === g.value) || s.line.includes(g.value)); return i < 0 ? steps.length : i; };
  about.sort((a, b) => place(a) - place(b)).slice(1).forEach((g, i) => Object.assign(g, { source: false, stays: true, score: 2, label: `${['Second', 'Third', 'Fourth'][i] || 'Other'} file` }));
  return { lines, gaps, stages, whole, ...marksOf(acts), left: [...slips, ...detours(raw, acts)].slice(0, MOST_LEFT), name, questions: [...more.filter((g) => gaps.includes(g)).map((g) => ({ key: g.key, ...questionFor(g) })), ...found.questions].filter((x) => { const g = gaps.find((y) => y.key === x.key); return g && !g.source && !g.made && !g.stays; }).slice(0, Math.max(1, found.questions.length)).map((x) => { const g = gaps.find((y) => y.key === x.key); return { ...x, text: g.label && /in “[A-Z]{1,3}\d+”/.test(x.text) ? x.text.replace(/in “[A-Z]{1,3}\d+”/, `in “${g.label}”`) : x.text }; }) };
}
/**
 * What is the same in two things that were typed is what the job is about: "Packing for Ottawa" in the text and "Packing
 * Ottawa" as its name are both about Ottawa. Then only that is another one each time. The lines of a longer text can be told one by one.
 */
function cores(steps, gaps, name) {
  const typed = gaps.filter((g) => (g.kind === 'text' || (g.kind === 'file' && !g.source && !g.made)) && !g.stays && !g.copied && g.value.length > 2 && !HOLDER.test(g.value)), fresh = [], job = new Set(keysOf(name));
  for (const [i, a] of typed.entries()) for (const b of typed.slice(i + 1)) {
    if (a.stays || b.stays || a.value.includes(b.value) || b.value.includes(a.value)) continue;
    const first = (s) => s.trim().split(/\s+/)[0].toLowerCase(), words = a.value.split(/[\s,;:]+/).filter(Boolean);
    let best = '';
    for (let from = 0; from < words.length; from++) for (let to = from + 1; to <= Math.min(words.length, from + 4); to++) {
      const run = words.slice(from, to).join(' ').replace(/[.!?]+$/, '');
      if (run.length < 3 || run.length <= best.length || !/^[\p{Lu}\d]/u.test(run) || !within(a.value, run) || !within(b.value, run)) continue;
      // “30 to 17” out of “from 8:30 to 17:00” is a piece of two times.
      if ([a.value, b.value].some((s) => /\d[:.,/]$/.test(s.slice(0, s.indexOf(run))) || /^[:.,/]\d/.test(s.slice(s.indexOf(run) + run.length)))) continue;
      // What both begin with is what they are called: "Packing …", "Certificate …". But “Harbor Street 12 before” and “… after” are of one place.
      const tail = (s) => s.slice(s.indexOf(run) + run.length).replace(/\.\w{2,5}$/, '').trim(), place = to - from > 1 && [a.value, b.value].every((s) => s.startsWith(run) && /^\p{Ll}[\p{Ll}\s]*$/u.test(tail(s)));
      if (!place && (a.kind === 'file' || b.kind === 'file')) continue;
      if (!place && first(run) === first(a.value) && first(run) === first(b.value)) continue;
      if (keysOf(run).every((w) => job.has(w))) continue;
      best = run;
    }
    if (!best || gaps.some((g) => g.value === best)) continue;
    for (const g of [a, b]) Object.assign(g, { stays: true, changes: false, score: 0 });
    const g = { value: best, kind: 'text', label: 'Name', score: 8, key: '' };
    fresh.push(g);
    gaps.push(g);
  }
  // A text of several lines: each of them can be another one, and stays as it was unless they say so.
  for (const g of typed) {
    const lines = g.value.split('\n').map((l) => l.trim());
    if (lines.length < 3 || lines.length > 8 || lines.some((l) => l.length > 80) || !(g.stays || g.score < 6)) continue;
    g.stays = true;
    lines.forEach((l, k) => { if (l.length > 2 && !gaps.some((x) => x.value === l || (fresh.includes(x) && l.includes(x.value)))) gaps.push({ value: l, kind: 'text', label: `Line ${k + 1}`, score: 4, key: '' }); });
  }
  const taken = new Set(gaps.map((g) => g.key).filter(Boolean));
  for (const g of gaps) if (!g.key && (fresh.includes(g) || /^Line \d$/.test(g.label))) g.key = keyFor(g.label, taken);
  return fresh;
}
/**
 * "We meet on 01/21/2027 and talk about Quiet Rivers.": where one part of a sentence is another one each time, a name in it
 * can be too. It stays as it was unless they say another one, and nothing is asked about it.
 */
function topics(steps, gaps, name) {
  const job = new Set(keysOf(name)), texts = steps.flatMap((s) => s.parts || [s]).map((x) => x.text?.trim()).filter((t) => t && t.length < 300);
  // “Open from 8:30 to 17:00”: the hours in a sentence are others one day, and nothing is asked about them until then.
  for (const text of texts) for (const [t] of text.matchAll(/(?<![\d:.,/])\d{1,2}:\d{2}(?![\d:])/g)) {
    if (t === text || !/\p{Ll}{2,}/u.test(text) || gaps.some((g) => !texts.includes(g.value) && !/^Line \d$/.test(g.label) && g.value.includes(t)) || gaps.some((g) => g.value === t)) continue;
    gaps.push({ value: t, kind: 'text', label: ['Time', 'Second time', 'Third time'][gaps.filter((g) => /time$/i.test(g.label)).length] || 'Other time', score: 3, key: '' });
    for (const g of gaps) if (g.value === text) Object.assign(g, { stays: true, changes: false, score: 0 });
  }
  for (const text of texts) {
    if (!gaps.some((g) => !g.stays && g.value !== text && text.includes(g.value))) continue;
    for (const [run] of text.matchAll(/(?<=\p{Ll}\s)\p{Lu}[\p{L}\p{N}'’-]+(?: \p{Lu}[\p{L}\p{N}'’-]+){1,3}(?![\p{L}\p{N}])/gu)) {
      if (gaps.some((g) => g.value !== text && (g.value.includes(run) || run.includes(g.value))) || keysOf(run).every((w) => job.has(w))) continue;
      gaps.push({ value: run, kind: 'text', label: 'Topic', score: 3, key: '' });
      for (const g of gaps) if (g.value === text) Object.assign(g, { stays: true, changes: false, score: 0 });
    }
  }
}
const keysOf = (s) => String(s || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const within = (text, run) => new RegExp(`(?<![\\p{L}\\p{N}])${run.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(text);

/** Whether a folder is one of several beside each other, such as one for each customer. */
const siblings = async (file) => (await fs.promises.readdir(path.dirname(path.dirname(file)), { withFileTypes: true }).catch(() => [])).filter((e) => e.isDirectory() && !e.name.startsWith('.')).length > 1;
const keyFor = (label, taken) => { const base = labelFor(label).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, 20) || 'text'; let k = base; for (let n = 2; taken.has(k); n++) k = `${base}_${n}`; taken.add(k); return k; };

const proofLine = (p) => `proof ${p.text}`;

/** The skill as it stands with these answers: the lines and values as ever, and beside them what was understood. */
function made(found, answers = {}) {
  // What is called as the job is called is the same each time: "Piano lesson" as the title of the piano lesson.
  const job = keysOf(found.name).join(' ');
  answers = { ...answers };
  for (const g of found.gaps) if (job && g.kind === 'text' && !answers[g.key] && keysOf(g.value).join(' ') === job) answers[g.key] = 'same';
  // The subject of a mail that says nothing of its own goes with every one of them, when the text below it tells what it is about.
  const typed = found.gaps.filter((g) => g.kind === 'text' && !g.stays), plain = (s) => !/\d|@/.test(s) && !/\s\p{Lu}/u.test(s);
  for (const g of typed) if (/^(?:subject|betreff|objet|asunto|oggetto)$/i.test(g.label) && !answers[g.key] && !g.changes && plain(g.value) && typed.some((x) => x !== g && x.value.length > g.value.length && !plain(x.value) && !/@/.test(x.value))) answers[g.key] = 'same';
  // Numbers that were typed cell by cell go together: if one of them changes, all do.
  const cells = found.gaps.filter((g) => g.cell && g.kind === 'amount');
  if (cells.length > 1 && (cells.some((g) => answers[g.key] === 'ask') || (cells.some((g) => g.score >= 6) && !cells.some((g) => answers[g.key])))) for (const g of cells) answers[g.key] ||= 'ask';
  const all = [...found.lines], at = [];
  const put = (l) => (all.push(l), all.length - 1);
  for (const s of found.stages) at.push({ ways: s.ways.map((w) => ({ by: w.by, lines: w.lines.map(put) })), proof: s.proof.map((p) => ({ is: p.is, line: put(proofLine(p)) })) });
  const whole = found.whole && { by: found.whole.by, lines: found.whole.lines.map(put) };
  // Twelve values are as many as anybody can keep in mind: the least likely to change stay as they are.
  const few = [...found.gaps].sort((a, b) => (answers[b.key] === 'ask') - (answers[a.key] === 'ask') || b.score - a.score);
  const got = settle({ lines: all, gaps: found.gaps }, { ...answers, ...Object.fromEntries(few.slice(12).map((g) => [g.key, 'same'])) }, { soft: true }), { lines } = got;
  const gapOf = (p) => found.gaps.find((g) => g.key === p.key);
  const dirFor = (k) => { for (const l of lines.slice(found.lines.length)) { const m = new RegExp(`^(?:disk \\w+ |make |proof )?((?:Desktop|Documents|Downloads|Pictures|Music|Videos)(?:/[^/=>|]+)*)/\\{${k}\\}(?= =>|$)`).exec(l); if (m && !m[1].includes('{')) return m[1]; } return ''; };
  let params = got.params.map((p) => { const g = gapOf(p), dir = g?.source ? dirFor(p.key) : ''; return { ...p, kind: p.kind, ...(g?.src ? { src: g.src } : {}), ...(g?.made ? { made: g.made, ask: false } : {}), ...(g?.source ? { source: true, ask: answers[g.key] !== 'same' } : {}), ...(dir ? { dir } : {}) }; });
  // The file that it is about comes first: the others follow from it.
  params = relate([...params.filter((p) => p.source), ...params.filter((p) => !p.source)]).slice(0, 12);
  const n = found.lines.length, body = lines.slice(0, n);
  const stages = found.stages.map((s, i) => {
    const w = at[i].ways.map((x) => ({ by: x.by, lines: x.lines.map((l) => lines[l]) }));
    const proof = at[i].proof.map((p) => ({ is: p.is, text: lines[p.line].slice(6) }));
    const mine = body.slice(s.from, s.to), used = new Set(mine.flatMap(gapsOf));
    return { id: s.id, name: named(s, mine, w, proof, params), from: s.from, to: s.to, ways: w, proof, risky: s.risky, ...(s.below ? { below: s.below } : {}), ...(w.some((x) => x.lines.flatMap(gapsOf).some((k) => !used.has(k))) || mine.some((l) => opOf(l) === 'byeye') ? { only: true } : {}), ...(s.pic ? { pic: s.pic } : {}) };
  });
  const master = { stages, ...(whole ? { whole: { by: whole.by, lines: whole.lines.map((l) => lines[l]) } } : {}), marks: found.marks, known: found.known, left: found.left };
  master.said = said({ params, master, lines: body, name: found.name });
  return { lines: body, params, master };
}

const gapWords = (text, params) => text.replace(/\{([a-z][a-z0-9_]*)\}/g, (a, k) => { const p = params.find((x) => x.key === k); return p ? `[${p.label}]` : a; });
const fileOf = (short) => short.split('/').at(-1), dirOf = (short) => short.split('/').slice(0, -1).join('/');

const used = (lines, k) => lines.some((l) => l.includes(`{${k}}`));

/** "Save it as [Name].png", "Fill in Customer and Amount, then press “Save”" */
function named(s, lines, w, proof, params) {
  const say = (t) => gapWords(t, params), e = s.files[0], out = proof.find((p) => p.is === 'file'), any = proof.find((p) => p.is === 'any'), was = proof.find((p) => p.is === 'nofile');
  if (e && s.files.length === 1) {
    if (any) { const p = lines.flatMap(presses).at(-1); return `${p ? `Press ${q(say(p))}` : 'Get the file'}, which brings a ${path.extname(any.text).slice(1).toUpperCase()} into ${say(dirOf(any.text))}`; }
    if (e.packs && out && w[0]) return `Pack ${say(fileOf(w[0].lines[0].replace(/^disk zip | => .*$/g, '')))} into ${say(fileOf(out.text))}`;
    if (e.what === 'made' && out) return `Save it as ${say(fileOf(out.text))} in ${say(dirOf(out.text))}`;
    if (e.what === 'renamed' && out && was) return `Rename ${say(fileOf(was.text))} to ${say(fileOf(out.text))}`;
    if (e.what === 'moved' && out) return `Put ${say(fileOf(out.text))} into ${say(dirOf(out.text))}`;
    if (e.what === 'copied' && out && path.basename(e.file) !== path.basename(e.to)) return `Copy ${path.basename(e.file)} to ${say(dirOf(out.text))} and call it ${say(fileOf(out.text))}`;
    if (e.what === 'copied' && out) return `Copy ${say(fileOf(out.text))} to ${say(dirOf(out.text))}`;
    if (e.what === 'folder' && out) return `Make the folder ${say(fileOf(out.text))}`;
    if (e.what === 'gone' && was) return `Throw ${say(fileOf(was.text))} away`;
  }
  const boxes = lines.filter((l) => opOf(l) === 'set').map(boxOf), press = lines.flatMap((l) => presses(l).slice(0, 1)), last = press.at(-1);
  const turns = lines.filter((l) => opOf(l) === 'set').map((l) => /: (on|off)$/.exec(l)?.[1]);
  if (boxes.length && turns.every(Boolean)) return `Turn ${list(boxes.slice(0, 4).map((b, i) => `${b} ${turns[i]}`))}`;
  if (boxes.length) return `Fill in ${list([...new Set(boxes)].slice(0, 4))}${boxes.length > 4 ? ' and more' : ''}${last && opOf(lines.filter((l) => !WAITS.has(opOf(l))).at(-1)) === 'press' ? `, then press ${q(say(last))}` : ''}`;
  const does = lines.filter((l) => !WAITS.has(opOf(l)));
  if (press.length > 1 && press.length === does.length) return `Press ${press.slice(0, 4).map((x) => q(say(x))).join(', then ')}`;
  if (s.below) return `Write ${list(params.filter((p) => used(lines, p.key)).map((p) => `[${p.label}]`)) || 'a row'} under the last row of ${fileOf(s.below)}`;
  const typed = lines.find((l) => ['type', 'write'].includes(opOf(l)) && l.length > 7), into = proof.find((p) => p.is === 'changed'), cell = lines.find((l) => opOf(l) === 'cell');
  if (typed) return `Write ${say(typed.replace(/^\w+ /, '').replace(/(?:\\n)+$/, '').replace(/^(?:\\n)+/, '').slice(0, 60))}${cell ? ` into cell ${cell.slice(5)}` : ''}${into ? `${cell ? ' of' : ' into'} ${say(fileOf(into.text))}` : ''}`;
  const key = does.find((l) => !NAV.has(opOf(l))) || does[0] || lines[0];
  return explain(key, params).text;
}

/** Two sentences: what it is for, and what changes. */
function said({ params: every, master, lines, name }) {
  const params = every.filter((p) => !p.made);
  const does = master.stages.filter((s) => !/^(?:Open|Go to|Wait)/.test(s.name)), names = (does.length ? does : master.stages).map((s) => lower(s.name));
  const straight = master.whole ? ' I can do that straight on the files, without a window.' : '';
  const first = `${name ? `“${name.charAt(0).toUpperCase()}${name.slice(1)}”: ` : 'I understood: '}${list(names.slice(0, 3))}${names.length > 3 ? `, and ${names.length - 3} more` : ''}.${straight}`;
  const asks = params.filter((p) => p.ask).map((p) => p.label), keeps = params.filter((p) => !p.ask && !p.of && p.value), from = params.filter((p) => p.of);
  const second = [asks.length ? `${list(asks)} ${asks.length > 1 ? 'are' : 'is'} different each time` : '', keeps.length ? `${list(keeps.slice(0, 3).map((p) => `${p.label} ${asks.length || keeps.length < 2 ? 'stays' : 'is'} ${q(p.value, 24)}`))} unless you say otherwise` : '', !asks.length && !keeps.length && from.length ? `${list(from.map((p) => p.label))} follows by itself` : '', master.left.length ? `I left out ${master.left.length === 1 ? 'one detour' : `${master.left.length} detours`}` : ''].filter(Boolean).join('; ');
  return [first, second ? `${second.charAt(0).toUpperCase()}${second.slice(1)}.` : 'It is the same every time.'];
}

/** The two sentences with what was shown in them, which is easier to follow than names of values. They are kept without, as a skill may be passed on. */
const exampled = (lines, params) => lines.map((l) => l.replace(/\[([^\]]{1,40})\]([\w.]{0,6})/g, (a, label, end) => { const p = params.find((x) => x.label === label), v = p && String(p.value || '').trim(); return v && v.length <= 40 ? `“${v}${end.startsWith('.') && end.length > 1 ? end : ''}”${end.startsWith('.') && end.length > 1 ? '' : end}` : a; }));

module.exports = { exampled, renaming, study, made, prune, detours, cut, said, named, gapWords, boxOf, presses, DONE };
