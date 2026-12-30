'use strict';
// Stand-ins for Word, Excel, PowerPoint and Outlook with the parts of their object models that Bob uses,
// under their real names. They keep to what Microsoft documents: cell marks take one place but show as two
// letters, mixed looks come back as "undefined", deleting asks first unless told not to, and so on.
// What they do not know fails like a misspelt name would. ./office-server.js offers the same through COM.
const { ComError } = require('../src/main/office/com-error');

const fail = (message) => { throw new Error(message); };
/** A list as Office has them, counted from one. */
const list = (all, more = {}) => ({ get Count() { return all().length; }, Item: (n) => (typeof n === 'number' ? all()[n - 1] : all().find((x) => x.Name === n)) ?? fail('The requested member of the collection does not exist.'), ...more });
const attach = (o, more) => Object.defineProperties(o, Object.getOwnPropertyDescriptors(more));

// --- Word ----------------------------------------------------------------------------------------------------------
const MIXED = 9999999, MARK = '\x07', HIDDEN = '\x13';
const FRESH = { Bold: 0, Italic: 0, Underline: 0, StrikeThrough: 0, Name: 'Calibri', Size: 11, Color: -16777216, HighlightColorIndex: 0, Alignment: 0, LineSpacing: 12, style: -1, list: 0, table: 0, border: 0 };
const truth = (v) => (v === true ? -1 : v === false ? 0 : v);

function word() {
  const app = { Visible: false, DisplayAlerts: -1, files: [], docs: [], Quit() { app.over = true; } };
  let record = null;
  function doc(text = '', name = 'Document1', folder = '') {
    const d = { past: [], future: [], notes: [], links: [], chars: [...text, '\r'].map((c) => ({ ...FRESH, c })), sel: [0, 0] };
    const copy = () => d.chars.map((c) => ({ ...c }));
    const touch = () => {
      if (d.ReadOnlyEditing) fail('This command is not available because the document is locked for edit.');
      if (record && record.doc === d) return;
      d.past.push(copy());
      if (record) record.doc = d;
      d.future = [];
      d.Saved = false;
    };
    const paragraph = (a, z) => {
      let from = a, to = Math.max(z, a + 1);
      while (from > 0 && !/[\r\x07]/.test(d.chars[from - 1].c)) from--;
      while (to < d.chars.length && !/[\r\x07]/.test(d.chars[to - 1].c)) to++;
      return [from, to];
    };
    const level = (c) => (c.style <= -2 && c.style >= -10 ? -1 - c.style : 10);
    const range = (from, to) => {
      const r = { a: from, z: to };
      const part = () => d.chars.slice(r.a, Math.max(r.z, r.a + 1));
      const read = (k) => (new Set(part().map((c) => c[k])).size > 1 ? MIXED : part()[0]?.[k] ?? 0);
      const look = (k, whole = false) => ({ get: () => read(k), set(v) {
        touch();
        const [a, z] = whole ? paragraph(r.a, r.z) : [r.a, r.z];
        for (const c of d.chars.slice(a, z)) c[k] = truth(v);
      }, enumerable: true });
      const looks = (names, whole, more = {}) => Object.defineProperties(more, Object.fromEntries(names.map((n) => [n, look(n, whole)])));
      const put = (at, t) => {
        touch();
        const near = d.chars[Math.max(0, at - 1)];
        d.chars.splice(at, 0, ...[...t].map((c) => ({ ...near, c })));
      };
      return attach(looks(['Bold', 'Italic', 'Underline', 'HighlightColorIndex'], false, r), {
        get Start() { return r.a; }, get End() { return r.z; }, LanguageID: 1033,
        get Text() { return part().slice(0, r.z - r.a).filter((c) => c.c !== HIDDEN).map((c) => (c.c === MARK ? '\r\x07' : c.c)).join('') || null; },
        set Text(t) { touch(); d.chars.splice(r.a, r.z - r.a, ...[...t].map((c) => ({ ...d.chars[r.a], c }))); r.z = r.a + t.length; },
        InsertAfter(t) { put(r.z, t); r.z += t.length; },
        InsertParagraphAfter() { put(r.z, '\r'); r.z++; },
        Delete() { if (r.z > r.a) touch(), d.chars.splice(r.a, Math.min(r.z, d.chars.length - 1) - r.a); r.z = r.a; return 1; },
        get Style() { return { NameLocal: String(read('style')) }; },
        set Style(n) {
          touch();
          for (const c of d.chars.slice(...paragraph(r.a, r.z))) Object.assign(c, { style: n, list: [-49, -55, -56].includes(n) ? 2 : [-50, -59, -60].includes(n) ? 3 : 0 });
        },
        Font: looks(['Bold', 'Italic', 'Underline', 'StrikeThrough', 'Name', 'Size', 'Color'], false, { Reset() { touch(); for (const c of d.chars.slice(r.a, r.z)) for (const k of ['Bold', 'Italic', 'Underline', 'StrikeThrough', 'Name', 'Size', 'Color']) c[k] = FRESH[k]; } }),
        ParagraphFormat: attach(looks(['Alignment', 'LineSpacing', 'LineSpacingRule'], true, { Reset() { touch(); for (const c of d.chars.slice(...paragraph(r.a, r.z))) c.Alignment = 0; } }), {
          get OutlineLevel() { return level(part()[0] || FRESH); }, Borders: { Item: () => ({ set LineStyle(v) { touch(); for (const c of d.chars.slice(...paragraph(r.a, r.z))) c.border = v; } }) },
        }),
        ListFormat: { get ListType() { return read('list'); }, ListTemplate: { any: 1 }, ApplyListTemplate(_t, on) { touch(); d.chars[r.a].restart = !on; } },
        Paragraphs: list(() => {
          const out = [];
          for (let a = paragraph(r.a, r.a)[0]; a < Math.max(r.z, r.a + 1) && a < d.chars.length; ) {
            const [, z] = paragraph(a, a + 1), at = a;
            out.push({ Range: range(at, z), get OutlineLevel() { return level(d.chars[at]); } });
            a = z;
          }
          return out;
        }),
        GoTo(what, which) {
          if (what !== 11 || which !== 2) fail('Bad parameter');
          for (let i = r.a + 1; i < d.chars.length; i++) if (/[\r\x07]/.test(d.chars[i - 1].c) && level(d.chars[i]) < 10) return range(i, i);
          return range(r.a, r.a);
        },
        ConvertToTable(sep, h, w) {
          if (sep !== 1) fail('Bad parameter');
          touch();
          const t = (d.tables = (d.tables || 0) + 1), rows = d.chars.slice(r.a, r.z).map((c) => c.c).join('').split('\r').map((l) => l.split('\t'));
          if (rows.length !== h || rows.some((l) => l.length !== w)) fail('The rows do not fit');
          const cells = rows.flatMap((l, i) => [...l.flatMap((c) => [...c, MARK]), MARK].map((c) => ({ ...FRESH, c, table: t, row: i })));
          d.chars.splice(r.a, r.z - r.a + 1, ...cells); // the last row takes the paragraph's end along
          if (!d.chars.length || d.chars.at(-1).c !== '\r') d.chars.push({ ...FRESH, c: '\r' });
          const mine = (i) => d.chars.filter((c) => c.table === t && c.row === i);
          const cell = (i, j) => {
            let n = 0, from = -1;
            for (let k = 0; k < d.chars.length; k++) {
              const c = d.chars[k];
              if (c.table !== t || c.row !== i - 1) continue;
              if (n === j - 1 && from < 0) from = k;
              if (c.c === MARK && ++n === j) return range(from, k);
            }
            return fail('The requested member of the collection does not exist.');
          };
          const table = { Borders: { Enable: 0, InsideColor: 0, OutsideColor: 0 }, TopPadding: 0, BottomPadding: 0, fits: [], AutoFitBehavior(how) { table.fits.push(how); }, Range: { ParagraphFormat: { SpaceAfter: 8 } }, Cell: (i, j) => attach({}, { get Range() { return cell(i, j); } }) };
          table.Rows = list(() => rows.map((_, i) => attach({ HeadingFormat: 0 }, { Range: { set Bold(v) { touch(); mine(i).forEach((c) => (c.Bold = truth(v))); } }, Shading: { set BackgroundPatternColor(v) { touch(); mine(i).forEach((c) => (c.shade = v)); } } })), { AllowBreakAcrossPages: -1 });
          return (d.grids ||= []).push(table), table;
        },
        get Find() {
          return { ClearFormatting() {}, Execute(find, _case, _w, wild, _s, _f, _forward, _wrap, _format, by, how) {
            if (find.replace(/\^\^/g, '^').length > 255) fail('String parameter too long.');
            const want = find.replace(/\^\^/g, '^').toLowerCase(), all = () => d.chars.map((c) => c.c).join('').toLowerCase();
            let at = all().indexOf(want, r.a), n = 0;
            const inside = () => at >= 0 && at + want.length <= Math.max(r.z, r.a);
            if (wild || !inside()) return false;
            if (how === 2) {
              touch();
              for (const t = by.replace(/\^\^/g, '^'); at >= 0; at = all().indexOf(want, at + t.length), n++) d.chars.splice(at, want.length, ...[...t].map((c) => ({ ...d.chars[at], c })));
              return n > 0;
            }
            [r.a, r.z] = [at, at + want.length];
            return true;
          } };
        },
      });
    };
    const step = (from, to) => () => {
      if (!from().length) return false;
      to().push(copy());
      d.chars = from().pop();
      return true;
    };
    const heads = () => range(0, d.chars.length).Paragraphs;
    return attach(d, {
      Name: name, Path: folder, get FullName() { return d.Path ? `${d.Path}\\${d.Name}` : d.Name; }, ReadOnly: false, Saved: true,
      Range: (a = 0, z = d.chars.length) => (a < 0 || z > d.chars.length || a > z ? fail('Value out of range') : range(a, z)),
      ComputeStatistics: (k) => (k === 0 ? d.chars.map((c) => c.c).join('').split(/[\s\x07]+/).filter(Boolean).length : 1),
      GetCrossReferenceItems() { const p = heads(); return Array.from({ length: p.Count }, (_, i) => p.Item(i + 1)).filter((x) => x.OutlineLevel < 10).map((x) => '  '.repeat(x.OutlineLevel - 1) + x.Range.Text.trim()); },
      Undo: step(() => d.past, () => d.future), Redo: step(() => d.future, () => d.past),
      TablesOfContents: list(() => (d.contents ||= []), { Add(r, _own, from, to) {
        const lines = () => d.chars.map((c, i) => [c, i]).filter(([c, i]) => level(c) >= from && level(c) <= to && (!i || /[\r\x07]/.test(d.chars[i - 1].c))).map(([, i]) => d.chars.slice(i, d.chars.findIndex((c, j) => j >= i && c.c === '\r')).map((c) => c.c).join(''));
        const t = lines().map((l) => `${l}\t1`).join('\r');
        r.InsertAfter(t);
        d.contents.push({ Update() { touch(); d.updated = (d.updated || 0) + 1; } });
      } }),
      Sections: list(() => (d.sections ||= [0, 1].map((i) => {
        const fields = [], side = (own) => ({ LinkToPrevious: false, Range: { Fields: list(() => own) }, PageNumbers: list(() => own, { Add(how) { const f = { Type: 33, how, Delete: () => own.splice(own.indexOf(f), 1) }; own.push(f); } }) });
        return { Headers: list(() => [side([])]), Footers: list(() => [side(fields)]), linked: i > 0, fields };
      }).slice(0, 1))),
      Comments: list(() => d.notes, { Add(r, t) { const c = { Author: 'Dana', Scope: range(r.a, r.z), Range: { Text: t }, Delete() { d.notes = d.notes.filter((x) => x !== c); } }; d.notes.push(c); return c; } }),
      // As in Word, the address stands in the text itself, where nobody sees it, and takes room there.
      Hyperlinks: { Add(r, href) { touch(); d.links.push([r.Text, href]); d.chars.splice(r.a, 0, ...Array.from({ length: href.length + 13 }, () => ({ ...d.chars[r.a], c: HIDDEN }))); } },
      Save() { if (!d.Path) fail('a window asks for a name'); d.Saved = true; app.files.push(d.FullName); },
      SaveAs2(file, format) { const i = file.lastIndexOf('\\'); [d.Path, d.Name, d.Saved] = [file.slice(0, i), file.slice(i + 1), true]; app.files.push([file, format]); },
      ExportAsFixedFormat(file, kind) { app.files.push([file, kind]); },
      /** For tests: how the paragraphs look. */
      get seen() { const p = heads(); return Array.from({ length: p.Count }, (_, i) => p.Item(i + 1).Range).map((r) => [d.chars[r.a].style, r.Text.replace(/\r?\x07|\r$/g, '|').replace(/\|$/, '')]); },
      get plain() { return d.chars.map((c) => c.c).join('').replace(/\x13/g, '').replace(/\r/g, '\n'); },
      lookAt: (t, k) => { const at = d.chars.map((c) => c.c).join('').indexOf(t); return range(at, at + t.length).Font[k]; },
    });
  }
  return attach(app, {
    get ActiveDocument() { return app.docs[0] || fail('This command is not available because no document is open.'); },
    Documents: list(() => app.docs, { Add() { const d = doc('', `Document${app.docs.length + 1}`); app.docs.unshift(d); return d; } }),
    ProtectedViewWindows: list(() => app.shielded || []),
    get Selection() { const d = app.ActiveDocument; return { Range: d.Range(...d.sel) }; },
    UndoRecord: { StartCustomRecord() { record = { doc: null }; }, EndCustomRecord() { record = null; } },
    open(text, name, folder) { const d = doc(text, name, folder); app.docs.unshift(d); return d; },
  });
}

// --- Excel ---------------------------------------------------------------------------------------------------------
const letters = (n) => (n > 26 ? letters(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));
const number = (s) => [...s.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
const LOOKS = { NumberFormat: 'General', HorizontalAlignment: 1, WrapText: false };
const INK = { Bold: false, Italic: false, Underline: -4142, Strikethrough: false, Size: 11, Color: 0, Name: 'Calibri' };

function excel() {
  const app = { Visible: false, DisplayAlerts: true, files: [], books: [], undoes: false, CommandBars: { GetEnabledMso: (id) => id === 'Undo' && app.undoes }, Quit() { app.over = true; } };
  let made = 0;
  function sheet(book, name) {
    const cells = new Map(), s = { Name: name, FilterMode: false, AutoFilterMode: false, charts: [], tables: [], filters: [], widths: 0 };
    const cell = (r, c) => cells.get(`${r},${c}`) || { f: '', ...LOOKS, ink: INK, fill: null };
    const change = (r, c, more) => (s.locked ? fail('The cell or chart you’re trying to change is on a protected sheet.') : cells.set(`${r},${c}`, { ...cell(r, c), ...more }));
    /** Just enough of a calculator: =SUM(A1:A3), =B2*2, =A1/A2 and names of missing sheets. */
    const value = (f, deep = 0) => {
      if (typeof f !== 'string') return f;
      if (!f.startsWith('=')) return f.startsWith("'") ? f.slice(1) : f;
      if (f.includes('#REF!') || deep > 20) return { error: 2023 };
      const sum = /^=(SUM|AVERAGE)\(([A-Z]+)(\d+):([A-Z]+)(\d+)\)$/i.exec(f);
      if (sum) {
        const all = [];
        for (let r = +sum[3]; r <= +sum[5]; r++) for (let c = number(sum[2]); c <= number(sum[4]); c++) all.push(value(cell(r, c).f, deep + 1));
        const n = all.filter((v) => typeof v === 'number'), t = n.reduce((x, y) => x + y, 0);
        return /^s/i.test(sum[1]) ? t : t / n.length;
      }
      const two = /^=([A-Z]+)(\d+)([*/+-])([A-Z]+\d+|\d+)$/i.exec(f);
      if (!two) return { error: 2029 };
      const at = /^([A-Z]+)(\d+)$/i.exec(two[4]), x = value(cell(+two[2], number(two[1])).f, deep + 1) || 0, y = at ? value(cell(+at[2], number(at[1])).f, deep + 1) || 0 : +two[4];
      return typeof x !== 'number' || typeof y !== 'number' ? { error: 2015 } : two[3] === '/' && !y ? { error: 2007 } : { '*': x * y, '/': x / y, '+': x + y, '-': x - y }[two[3]];
    };
    const range = (r1, c1, r2, c2) => {
      const h = r2 - r1 + 1, w = c2 - c1 + 1, r = { r1, c1, r2, c2 };
      const each = (fn) => { for (let i = r1; i <= r2; i++) for (let j = c1; j <= c2; j++) fn(i, j); };
      const table = (fn) => { const t = Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_x, j) => fn(cell(r1 + i, c1 + j)))); return h * w === 1 ? t[0][0] : t; };
      const same = (fn) => { const all = new Set(); each((i, j) => all.add(fn(cell(i, j)))); return all.size === 1 ? [...all][0] : null; };
      const name = (abs) => { const d = abs === false ? '' : '$', one = (y, x) => `${d}${letters(x)}${d}${y}`; return h * w === 1 ? one(r1, c1) : `${one(r1, c1)}:${one(r2, c2)}`; };
      const part = (n, fn) => list(() => Array.from({ length: n }, (_, i) => fn(i)), { AutoFit() { s.widths++; } });
      // The mark for text is not shown, and text that reads as a number becomes one, as Excel does it.
      const formula = { get: () => table((c) => (typeof c.f === 'string' && c.f.startsWith("'") ? c.f.slice(1) : c.f)), set(v) {
        if (Array.isArray(v) && (v.length !== h || v.some((x) => x.length !== w))) fail('the table has another size');
        each((i, j) => {
          const x = Array.isArray(v) ? v[i - r1][j - c1] : v;
          change(i, j, { f: typeof x === 'string' && /^\s*-?\d+(?:\.\d+)?\s*$/.test(x) ? Number(x) : x ?? '', ...(typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) ? { NumberFormat: 'yyyy-mm-dd' } : {}) });
        });
      } };
      Object.defineProperties(r, { Formula: formula, Formula2: formula, ...Object.fromEntries(Object.keys(LOOKS).map((k) => [k, { get: () => same((c) => c[k]), set: (v) => each((i, j) => change(i, j, { [k]: v })) }])) });
      return attach(r, {
        Row: r1, Column: c1, HasArray: false, HasSpill: false, Areas: { Count: 1 }, Left: c1 * 50, Top: r1 * 15, Width: w * 50,
        get Value() { return table((c) => { const v = value(c.f); return v === '' ? null : typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? { date: v } : v; }); },
        Address: (a = true) => name(a), Resize: (a = h, b = w) => range(r1, c1, r1 + a - 1, c1 + b - 1),
        Rows: part(h, (i) => range(r1 + i, c1, r1 + i, c2)), Columns: part(w, (i) => range(r1, c1 + i, r2, c1 + i)),
        Cells: { Count: h * w, Item: (a, b) => range(r1 + a - 1, c1 + b - 1, r1 + a - 1, c1 + b - 1) },
        Font: Object.defineProperties({}, Object.fromEntries(Object.keys(INK).map((k) => [k, { get: () => same((c) => c.ink[k]), set: (v) => each((i, j) => change(i, j, { ink: { ...cell(i, j).ink, [k]: v } })) }]))),
        Interior: { get Color() { return same((c) => c.fill ?? 0xffffff); }, set Color(v) { each((i, j) => change(i, j, { fill: v })); }, get ColorIndex() { return same((c) => (c.fill === null ? -4142 : 6)); }, set ColorIndex(v) { each((i, j) => change(i, j, { fill: v === -4142 ? null : 0xffff })); } },
        get ListObject() { return s.tables.find((t) => r1 >= t.Range.r1 && r2 <= t.Range.r2 && c1 >= t.Range.c1 && c2 <= t.Range.c2) || null; },
        get CurrentRegion() {
          const on = (i, j) => i > 0 && j > 0 && cell(i, j).f !== '';
          let b = [r1, c1, r2, c2];
          for (let grew = true; grew; ) {
            grew = false;
            for (let i = b[0] - 1; i <= b[2] + 1; i++) for (let j = b[1] - 1; j <= b[3] + 1; j++) if (on(i, j) && (i < b[0] || i > b[2] || j < b[1] || j > b[3])) (b = [Math.min(b[0], i), Math.min(b[1], j), Math.max(b[2], i), Math.max(b[3], j)]), (grew = true);
          }
          return range(...b);
        },
        Sort(key, order, _k2, _t, _o2, _k3, _o3, header) {
          const c = key.c1, from = header === 1 || (header === 0 && typeof cell(r1, c).f === 'string') ? r1 + 1 : r1;
          const rows = Array.from({ length: r2 - from + 1 }, (_, i) => Array.from({ length: w }, (_x, j) => cell(from + i, c1 + j)));
          rows.sort((a, b) => { const [x, y] = [a, b].map((l) => value(l[c - c1].f)); return (x < y ? -1 : x > y ? 1 : 0) * (order === 2 ? -1 : 1); });
          rows.forEach((l, i) => l.forEach((v, j) => cells.set(`${from + i},${c1 + j}`, v)));
        },
        get FormulaR1C1() {
          return h * w === 1 ? r1c1(cell(r1, c1).f, r1, c1) : Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_x, j) => r1c1(cell(r1 + i, c1 + j).f, r1 + i, c1 + j)));
        },
        set FormulaR1C1(v) { each((y, x) => change(y, x, { f: typeof v !== 'string' ? v : v.replace(/R(?:\[(-?\d+)\]|(\d+))?C(?:\[(-?\d+)\]|(\d+))?/g, (_, dr, ar, dc, ac) => `${letters(ac ? +ac : x + (+dc || 0))}${ar ? +ar : y + (+dr || 0)}`) })); },
        get Value2() { return table((c) => { const v = value(c.f); return v === '' ? null : v; }); },
        AutoFill(to, how) {
          if (how !== 3 || to.r1 !== r1 || to.c1 !== c1) fail('AutoFill method of Range class failed');
          for (let i = r2 + 1; i <= to.r2; i++) for (let j = c1; j <= c2; j++) { const { f, ...look } = cell(r1, j); change(i, j, look); }
        },
        ClearFormats() { each((i, j) => change(i, j, { ...LOOKS, ink: INK, fill: null })); },
        SpecialCells(kind, what) {
          if (kind !== -4123 || what !== 16) fail('Bad parameter');
          const bad = [];
          each((i, j) => { const { f } = cell(i, j); if (String(f).startsWith('=') && value(f)?.error) bad.push([i, j]); });
          if (!bad.length) fail('No cells were found.');
          return bad.length === 1 ? range(...bad[0], ...bad[0]) : { Address: () => bad.map(([i, j]) => `${letters(j)}${i}`).join(','), Cells: { Count: bad.length } };
        },
        /** Cells move down or up in these columns, and the references of all formulas go with them. */
        Insert(way) {
          if (way !== -4121) fail('Bad parameter');
          shift(r1, c1, c2, h);
          each((i, j) => { const { f, ...look } = cell(i - h, j); cells.set(`${i},${j}`, { f: '', ...look }); });
        },
        Delete(way) {
          if (way !== -4162) fail('Bad parameter');
          each((i, j) => cells.delete(`${i},${j}`));
          shift(r2 + 1, c1, c2, -h);
        },
        AutoFilter(n, is) { s.filters = s.filters.filter((f) => f[0] !== n); if (is !== undefined) s.filters.push([n, is]); s.AutoFilterMode = true; s.FilterMode = s.filters.length > 0; },
      });
    };
    const r1c1 = (f, r, c) => (String(f).startsWith('=') ? String(f).replace(/\b([A-Z]{1,3})(\d+)\b/g, (_, l, n) => `R${+n === r ? '' : `[${+n - r}]`}C${number(l) === c ? '' : `[${number(l) - c}]`}`) : f);
    /** What stands from this row on, in these columns, goes down by so many rows. */
    function shift(from, c1, c2, by) {
      const moved = [...cells].map(([k, v]) => [...k.split(',').map(Number), v]);
      cells.clear();
      for (const [r, c, v] of moved) {
        const lone = !/:/.test(v.f); // a range gets shorter, one cell that is gone is an error
        const f = String(v.f).startsWith('=') ? String(v.f).replace(/\b([A-Z]{1,3})(\d+)\b/g, (all, l, n) => (number(l) >= c1 && number(l) <= c2 && (+n >= from || (by < 0 && +n > from - 1 + by && +n < from)) ? (lone && +n < from ? '#REF!' : `${l}${Math.max(1, +n + by)}`) : all)) : v.f;
        cells.set(`${c >= c1 && c <= c2 && r >= from ? r + by : r},${c}`, { ...v, f });
      }
    }
    const a1 = (t) => {
      if (t.includes(',')) return { Address: () => t, areas: t.split(',').map(a1) };
      const two = t.split(':').map((x) => /^([A-Z]{1,3})?(\d+)?$/i.exec(x));
      if (two.some((m) => !m || !(m[1] || m[2]))) fail('Application-defined or object-defined error');
      const [a, b = a] = two;
      return range(+(a[2] || 1), a[1] ? number(a[1]) : 1, +(b[2] || 1048576), b[1] ? number(b[1]) : 16384);
    };
    const inUse = () => { const at = [...cells].filter(([, c]) => c.f !== '').map(([k]) => k.split(',').map(Number)); return at.length ? range(Math.min(...at.map((x) => x[0])), Math.min(...at.map((x) => x[1])), Math.max(...at.map((x) => x[0])), Math.max(...at.map((x) => x[1]))) : range(1, 1, 1, 1); };
    const chart = (kind, ...spot) => { const c = { Name: `Chart ${s.charts.length + 1}`, kind, spot, Left: spot[0], Top: spot[1], Width: spot[2], Height: spot[3], Chart: { HasTitle: false, HasLegend: true, SeriesCollection: () => (c.labels ||= { XValues: null, HasDataLabels: false, DataLabels: { ShowPercentage: false, ShowValue: true } }), ChartTitle: { Text: '' }, SetSourceData(r) { c.source = r.Address(false); } }, Delete() { s.charts = s.charts.filter((x) => x !== c); } }; s.charts.push(c); return c; };
    return attach(s, {
      Range: a1, get UsedRange() { return inUse(); }, Activate() { book.front = s; }, ShowAllData() { s.filters = []; s.FilterMode = false; },
      Delete() { if (app.DisplayAlerts) fail('a window asks whether to delete it'); book.sheets = book.sheets.filter((x) => x !== s); book.front = book.sheets[0]; },
      ExportAsFixedFormat(kind, file) { app.files.push([file, kind]); },
      Shapes: list(() => s.charts, { AddChart2: (_style, kind, ...spot) => chart(kind, ...spot) }),
      ListObjects: list(() => s.tables, { Add(_kind, r) {
        const t = attach({ Name: `Table${++made}`, TableStyle: 'TableStyleMedium2', ShowAutoFilter: true, Range: r, Unlist() { s.tables = s.tables.filter((x) => x !== t); } }, {
          ListRows: { Add() {
            t.Range = range(t.Range.r1, t.Range.c1, t.Range.r2 + 1, t.Range.c2);
            return t.ListRows.Item(t.Range.r2 - t.Range.r1);
          }, Item: (n) => ({ Index: n, get Range() { return t.Range.Rows.Item(n + 1); }, Delete() { for (let c = t.Range.c1; c <= t.Range.c2; c++) cells.delete(`${t.Range.r1 + n},${c}`); t.Range = range(t.Range.r1, t.Range.c1, t.Range.r2 - 1, t.Range.c2); } }) },
        });
        s.tables.push(t);
        return t;
      } }),
      fill(rows) { rows.forEach((l, i) => l.forEach((v, j) => v !== null && v !== '' && change(i + 1, j + 1, { f: v }))); return s; },
      protect() { s.locked = true; },
      look: (at) => cell(+/\d+/.exec(at)[0], number(/[A-Z]+/.exec(at)[0])),
    });
  }
  function workbook(name, folder = '') {
    const b = { sheets: [], sel: 'A1' };
    b.sheets.push(sheet(b, 'Sheet1'));
    b.front = b.sheets[0];
    return attach(b, {
      Name: name, Path: folder, get FullName() { return b.Path ? `${b.Path}\\${b.Name}` : b.Name; }, ReadOnly: false, Saved: true, Application: app,
      get ActiveSheet() { return b.front; },
      Worksheets: list(() => b.sheets, { Add(_before, after) { const s = sheet(b, `Sheet${b.sheets.length + 1}`); b.sheets.splice(b.sheets.indexOf(after) + 1, 0, s); b.front = s; return s; } }),
      Save() { if (!b.Path) fail('a window asks for a name'); b.Saved = true; app.files.push(b.FullName); },
      SaveAs(file, format) { const i = file.lastIndexOf('\\'); [b.Path, b.Name] = [file.slice(0, i), file.slice(i + 1)]; app.files.push([file, format]); },
    });
  }
  const over = (a, b) => { const r = [Math.max(a.r1, b.r1), Math.max(a.c1, b.c1), Math.min(a.r2, b.r2), Math.min(a.c2, b.c2)]; return r[0] > r[2] || r[1] > r[3] ? null : app.ActiveWorkbook.front.Range(`${letters(r[1])}${r[0]}:${letters(r[3])}${r[2]}`); };
  const counted = (how) => (r) => { const v = [r.Value].flat(2).filter((x) => typeof x === 'number'); return { Sum: v.reduce((a, b) => a + b, 0), Count: v.length, Average: v.reduce((a, b) => a + b, 0) / v.length, Max: Math.max(...v), Min: Math.min(...v) }[how]; };
  return attach(app, {
    get ActiveWorkbook() { return app.books[0] || null; },
    ActiveWindow: { FreezePanes: false, ScrollRow: 1, SplitRow: 0, SplitColumn: 0 },
    get ActiveCell() { return app.books[0].front.Range(app.books[0].sel.split(':')[0]); }, get Selection() { return app.books[0].front.Range(app.books[0].sel); },
    Workbooks: list(() => app.books, { Add() { const b = workbook(`Book${app.books.length + 1}`); app.books.unshift(b); return b; } }),
    ProtectedViewWindows: list(() => app.shielded || []), Intersect: over,
    WorksheetFunction: Object.fromEntries(['Sum', 'Count', 'Average', 'Max', 'Min'].map((n) => [n, counted(n)])),
    open(rows, name = 'Costs.xlsx', folder = 'C:\\Users\\Dana\\Documents') { const b = workbook(name, folder); b.front.fill(rows); app.books.unshift(b); return b; },
  });
}

// --- PowerPoint ----------------------------------------------------------------------------------------------------
function powerpoint() {
  const app = { Visible: 0, DisplayAlerts: 2, files: [], shows: [], Quit() { app.over = true; } };
  let ids = 255;
  const holder = (owner, kind, name) => {
    let lines = [{ t: '', n: 1 }];
    const all = { get Text() { return lines.map((l) => l.t).join('\r'); }, set Text(t) { lines = t.split('\r').map((x) => ({ t: x, n: 1 })); }, Paragraphs: (i) => ({ get IndentLevel() { return lines[i - 1].n; }, set IndentLevel(v) { lines[i - 1].n = v; } }) };
    const s = { Name: name, HasTextFrame: kind ? -1 : 0, Left: 40, Top: 100, Width: 600, Height: 300, LockAspectRatio: 0, Delete() { owner.shapes = owner.shapes.filter((x) => x !== s); } };
    return Object.assign(s, kind ? { PlaceholderFormat: { Type: kind }, TextFrame: { TextRange: all } } : {});
  };
  const shapes = (owner) => list(() => owner.shapes, { Placeholders: list(() => owner.shapes.filter((x) => x.PlaceholderFormat)), AddPicture(file) {
    if (/missing/.test(file)) fail('The specified file wasn’t found.');
    const s = Object.assign(holder(owner, 0, `Picture ${owner.shapes.length + 1}`), { file, Width: 800, Height: 400 });
    Object.defineProperty(s, 'Width', { get: () => s.w ?? 800, set(v) { s.Height *= v / (s.w ?? 800); s.w = v; } });
    owner.shapes.push(s);
    return s;
  } });
  function show(name, folder = '') {
    const p = { slides: [] };
    const slide = (layout) => {
      const s = { shapes: [], SlideID: ++ids, layout }, notes = { shapes: [] };
      s.shapes.push(...(layout === 1 ? [holder(s, 3, 'Title 1'), holder(s, 4, 'Subtitle 2')] : [holder(s, 1, 'Title 1'), holder(s, 2, 'Content 2')]));
      notes.shapes.push(holder(notes, 2, 'Notes 1'));
      return attach(s, { Shapes: shapes(s), NotesPage: { Shapes: shapes(notes) }, get SlideIndex() { return p.slides.indexOf(s) + 1; }, Delete() { p.slides = p.slides.filter((x) => x !== s); } });
    };
    return attach(p, {
      Name: name, Path: folder, get FullName() { return p.Path ? `${p.Path}\\${p.Name}` : p.Name; }, ReadOnly: 0, Saved: -1, PageSetup: { SlideWidth: 960, SlideHeight: 540 },
      Slides: list(() => p.slides, { Add(at, layout) { if (layout !== 2 && layout !== 1) fail('Bad argument'); const s = slide(layout); p.slides.splice(at - 1, 0, s); return s; }, FindBySlideID: (id) => p.slides.find((s) => s.SlideID === id) || fail('Slides.FindBySlideID : Invalid request.') }),
      Save() { app.files.push(p.FullName); }, SaveAs(file, format) { const i = file.lastIndexOf('\\'); [p.Path, p.Name] = [file.slice(0, i), file.slice(i + 1)]; app.files.push([file, format]); }, SaveCopyAs(file, format) { app.files.push([file, format]); },
    });
  }
  return attach(app, {
    get ActivePresentation() { return app.shows[0] || fail('There is currently no active presentation.'); },
    Presentations: list(() => app.shows, { Add() { const p = show(`Presentation${app.shows.length + 1}`); app.shows.unshift(p); return p; } }),
    ProtectedViewWindows: list(() => app.shielded || []),
    open(name = 'Plan.pptx', folder = 'C:\\Users\\Dana\\Documents') { const p = show(name, folder); app.shows.unshift(p); return p; },
  });
}

// --- Outlook -------------------------------------------------------------------------------------------------------
function outlook() {
  const app = { mails: [], drafts: [], sent: [], gone: [], shown: [], meetings: [], books: ['dana@example.com', 'anna@example.com', 'Dana Fox'] };
  let ids = 0, clock = 0;
  const known = (to) => to.split(/\s*;\s*/).filter(Boolean).every((n) => app.books.includes(n));
  function mail(from, subject, body, more = {}) {
    const m = { Class: 43, EntryID: '', SenderName: from, To: '', Subject: subject, Body: body, HTMLBody: '<html><body></body></html>', ReceivedTime: { date: '2026-01-12 09:30' }, UnRead: true, Sent: true, LastModificationTime: { date: '2026-01-12 09:30:00' }, ...more };
    const answer = () => mail('', `RE: ${m.Subject}`, '', { To: m.SenderName, Sent: false, HTMLBody: `<html><body><p>${m.Body}</p></body></html>` });
    return attach(m, {
      attached: [],
      get Attachments() { return { Count: (more.files || 0) + m.attached.length, Add(f) { m.attached.push(f); } }; },
      // With its window comes the signature, once, above what is answered.
      get GetInspector() { if (!m.Sent && app.signature && !m.HTMLBody.includes(app.signature)) m.HTMLBody = m.HTMLBody.replace(/<body[^>]*>/, (b) => `${b}${app.signature}`); return {}; }, Recipients: { get Count() { return m.To.split(';').filter(Boolean).length; }, ResolveAll: () => known(m.To) },
      Save() { m.EntryID ||= `ID${++ids}`; m.LastModificationTime = { date: `2026-01-12 10:00:${String(++clock).padStart(2, '0')}` }; if (!m.Sent && !app.drafts.includes(m)) app.drafts.push(m); },
      Send() { m.Sent = true; app.drafts = app.drafts.filter((x) => x !== m); app.sent.push(m); },
      Delete() { for (const k of ['mails', 'drafts', 'meetings']) app[k] = app[k].filter((x) => x !== m); app.gone.push(m); },
      Display() { app.shown.push(m); }, Reply: answer, ReplyAll: answer,
    });
  }
  const items = (all) => { let i = 0; return { Restrict(q) {
    app.query = q;
    const words = [...q.matchAll(/subject" LIKE '%((?:[^']|'')*)%'/g)].map((m) => m[1].replace(/''/g, "'").toLowerCase());
    return items(all.filter((m) => words.every((w) => `${m.Subject} ${m.SenderName} ${m.Body}`.toLowerCase().includes(w))));
  }, Sort(by, down) { if (by !== '[ReceivedTime]' || !down) fail('sorted by something else'); }, GetFirst: () => all[(i = 0)] || null, GetNext: () => all[++i] || null }; };
  const find = (id) => [...app.mails, ...app.drafts, ...app.meetings, ...app.sent].find((m) => m.EntryID === id) || fail('The operation failed because of a registry or installation problem.');
  return attach(app, {
    Session: { GetDefaultFolder: (n) => ({ Items: items({ 6: app.mails, 5: app.sent, 16: app.drafts }[n] || fail('no such folder')) }), GetItemFromID: find },
    CreateItem(kind) {
      if (kind === 0) return mail('', '', '', { Sent: false });
      const m = { EntryID: '', Subject: '', Start: null, Duration: 30, Location: '', MeetingStatus: 0, RequiredAttendees: '', LastModificationTime: { date: 'x' }, Recipients: { ResolveAll: () => known(m.RequiredAttendees) }, Save() { m.EntryID = `ID${++ids}`; app.meetings.push(m); }, Send() { m.Save(); m.sent = true; }, Delete() { app.meetings = app.meetings.filter((x) => x !== m); } };
      return m;
    },
    ActiveInspector: () => null, ActiveExplorer: () => ({ Selection: list(() => app.mails.slice(0, 1)) }),
    receive(...args) { const m = mail(...args); m.EntryID = `ID${++ids}`; app.mails.push(m); return m; },
  });
}

// --- the same behind get and set, as ../src/main/office/com gives it ---------------------------------------------------
const PROGRAMS = { word, excel, powerpoint, outlook };
const raw = Symbol('raw');
function has(o, name) {
  if (!(name in Object(o))) throw new ComError('unknown', `it does not know “${name}”`);
}
const plain = (v) => v === null || v === undefined || typeof v !== 'object' || Array.isArray(v) || 'error' in v || 'date' in v;
function facade(o) {
  const way = (path) => {
    const names = path.split('.'), last = names.pop();
    let at = o;
    for (const n of names) (has(at, n), (at = typeof at[n] === 'function' ? at[n]() : at[n]));
    has(at, last);
    return [at, last];
  };
  const careful = (fn) => {
    try {
      return fn();
    } catch (e) {
      throw e instanceof ComError ? e : e instanceof TypeError ? e : new ComError('failed', e.message);
    }
  };
  return {
    [raw]: o,
    get: (path, ...args) => careful(() => {
      const [at, name] = way(path), given = args.map((a) => a?.[raw] || a), v = typeof at[name] === 'function' ? at[name](...given) : at[name];
      if (args.length && typeof at[name] !== 'function') throw new Error(`${path} takes nothing`);
      return plain(v) ? v ?? null : facade(v);
    }),
    set: (path, v) => careful(() => {
      const [at, name] = way(path);
      if (Object.getOwnPropertyDescriptor(at, name)?.get && !Object.getOwnPropertyDescriptor(at, name).set) throw new Error(`${name} is read-only`);
      at[name] = v;
    }),
  };
}

/** Stands in for Com. @param apps { word: word() }, those that run  @param installed the ones that could be started */
class PretendCom {
  constructor(apps, { installed = Object.keys(PROGRAMS), windows = {} } = {}) {
    Object.assign(this, { apps, installed, windows, started: [], calls: 0 });
  }
  key(progid) { return progid.split('.')[0].toLowerCase(); }
  clsid(progid) { return this.installed.includes(this.key(progid)); }
  running(progid) { const a = this.apps[this.key(progid)]; return a ? facade(a) : null; }
  start(progid) { const k = this.key(progid); this.started.push(k); this.apps[k] ||= PROGRAMS[k](); return facade(this.apps[k]); }
  behind(hwnd) { return this.windows[hwnd] ? facade(this.windows[hwnd]) : null; }
  tidy(fn) { try { return fn(); } catch { return undefined; } }
  release() {}
}

module.exports = { PROGRAMS, PretendCom, facade, word, excel, powerpoint, outlook };
