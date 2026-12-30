'use strict';
// A stand-in for PowerPoint with the parts of its object model that Bob uses, under their real names: letters with looks in
// runs, boxes whose text can run over, themes, masters, tables, charts with a workbook of their own. What it does not know
// fails like a misspelt name would. ./pretend-office.js offers it beside Word, Excel and Outlook.
const fail = (message) => { throw new Error(message); };
/** A list as Office has them, counted from one. */
const list = (all, more = {}) => ({ get Count() { return all().length; }, Item: (n) => (typeof n === 'number' ? all()[n - 1] : all().find((x) => x.Name === n)) ?? fail('The requested member of the collection does not exist.'), ...more });
const attach = (o, more) => Object.defineProperties(o, Object.getOwnPropertyDescriptors(more));
const bgr = (hex) => parseInt(hex.slice(5, 7) + hex.slice(3, 5) + hex.slice(1, 3), 16);
const THEME = ['#000000', '#ffffff', '#44546a', '#e7e6e6', '#1f5fbf', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47', '#0563c1', '#954f72'];
const SLOT = { 13: 1, 14: 2, 15: 3, 16: 4 };

function powerpoint() {
  const app = { Visible: 0, DisplayAlerts: 2, files: [], shows: [], Quit() { app.over = true; } };
  let ids = 255, shapeIds = 1;

  function show(name, folder = '') {
    const p = { slides: [], theme: THEME.map(bgr), fonts: { major: 'Calibri Light', minor: 'Calibri' } };
    const touch = () => { p.Saved = 0; };
    /** One of PowerPoint's colours: its own, or one of the theme. */
    const colour = (read, write) => ({
      get RGB() { const c = read(); return c.theme ? p.theme[(SLOT[c.theme] || c.theme) - 1] : c.rgb; }, set RGB(v) { touch(); write({ rgb: v, theme: 0 }); },
      get ObjectThemeColor() { return read().theme || 0; }, set ObjectThemeColor(v) { touch(); write({ rgb: 0, theme: v }); }, Brightness: 0,
    });
    const own = (c) => { let now = c; return colour(() => now, (v) => (now = v)); };

    // --- text: every letter has its look, every paragraph its level -------------------------------------
    function frame(shape, size, font, text = '') {
      const f = { chars: [], levels: [{ n: 1, a: 1 }], base: { Name: font, Size: size, Bold: 0, Italic: 0, Underline: 0, c: { rgb: 0, theme: 13 } } };
      const nameOf = (c) => ({ '+mj-lt': p.fonts.major, '+mn-lt': p.fonts.minor }[c.Name] || c.Name);
      const kept = (c) => JSON.stringify([c.Name, c.Size, c.Bold, c.Italic, c.Underline, c.c]);
      const count = () => f.chars.filter((c) => c.t === '\r').length + 1, fits = () => { while (f.levels.length < count()) f.levels.push({ ...f.levels[f.levels.length - 1] }); f.levels.length = count(); };
      const splice = (at, n, t, like) => {
        touch();
        const line = f.chars.slice(0, at).filter((c) => c.t === '\r').length, gone = f.chars.slice(at, at + n).filter((c) => c.t === '\r').length, come = [...t].filter((c) => c === '\r').length;
        f.levels.splice(line + 1, gone, ...Array.from({ length: come }, () => ({ ...f.levels[line] })));
        f.chars.splice(at, n, ...t.split('').map((c) => ({ ...like, t: c })));
        fits();
      };
      const wide = () => Math.max(20, shape.Width - 14.4);
      /** As high as the lines are, with letters half as wide as they are tall. */
      const high = (chars) => chars.map((c) => c.t).join('').split('\r').reduce((sum, l, i, all) => {
        const from = all.slice(0, i).join('\r').length + (i ? 1 : 0), s = Math.max(1, ...chars.slice(from, from + l.length).map((c) => c.Size), ...(l ? [] : [f.base.Size]));
        return sum + Math.max(1, Math.ceil((l.length * s * 0.5) / wide())) * s * 1.2;
      }, 0);
      const range = (a, z) => {
        const r = { a, z }, part = () => f.chars.slice(r.a, r.z), like = () => f.chars[r.a] || f.chars[r.a - 1] || f.base;
        const look = (k, mixed) => ({ enumerable: true, get() { const all = new Set((part().length ? part() : [like()]).map((c) => (k === 'Name' ? nameOf(c) : c[k]))); return all.size > 1 ? mixed : [...all][0]; }, set(v) { touch(); if (!part().length && !f.chars.length) f.base = { ...f.base, [k]: v }; for (const c of part()) c[k] = v; } });
        const font = Object.defineProperties({}, { Name: look('Name', ''), Size: look('Size', -2), Bold: look('Bold', -2), Italic: look('Italic', -2), Underline: look('Underline', -2) });
        font.Color = colour(() => like().c, (v) => { if (!f.chars.length) f.base = { ...f.base, c: v }; for (const c of part()) c.c = v; });
        const lines = () => { const before = f.chars.slice(0, r.a).filter((c) => c.t === '\r').length, n = part().slice(0, -1).filter((c) => c.t === '\r').length; return f.levels.slice(before, before + n + 1); };
        const pieces = (cut) => { const out = []; let from = r.a; for (let i = r.a; i < r.z; i++) if (i === r.z - 1 || cut(f.chars[i], f.chars[i + 1])) out.push([from, i + 1]), (from = i + 1); return out; };
        return attach(r, {
          get Text() { return part().map((c) => c.t).join(''); }, set Text(t) { const l = { ...like() }; splice(r.a, r.z - r.a, t, l); r.z = r.a + t.length; },
          get Start() { return r.a + 1; }, get Length() { return r.z - r.a; }, Font: font,
          get Count() { return r.count ?? 1; },
          Characters: (at = 1, n = r.z - r.a) => range(Math.min(f.chars.length, r.a + at - 1), Math.min(f.chars.length, r.a + at - 1 + n)),
          Runs(i) { const all = pieces((c, d) => kept(c) !== kept(d)); if (i === undefined) return Object.assign(range(r.a, r.z), { count: all.length }); return range(...(all[i - 1] || fail('out of range'))); },
          Paragraphs(i, n = 1) { const all = pieces((c) => c.t === '\r'); if (f.chars.at(-1)?.t === '\r') all.push([f.chars.length, f.chars.length]); if (i === undefined) return Object.assign(range(r.a, r.z), { count: all.length }); if (!all.length) return range(0, 0); return range(all[i - 1][0], all[Math.min(all.length, i + n - 1) - 1][1]); },
          InsertAfter(t) { splice(r.z, 0, t, { ...(f.chars[r.z - 1] || f.base) }); r.z += t.length; }, InsertBefore(t) { splice(r.a, 0, t, { ...like() }); r.z += t.length; },
          Delete() { splice(r.a, r.z - r.a, '', like()); r.z = r.a; },
          get IndentLevel() { return lines()[0].n; }, set IndentLevel(v) { touch(); lines().forEach((l) => (l.n = v)); },
          ParagraphFormat: { get Alignment() { return lines()[0].a; }, set Alignment(v) { touch(); lines().forEach((l) => (l.a = v)); } },
          get BoundHeight() { return high(part()); }, get BoundWidth() { return Math.min(wide(), Math.max(0, ...part().map((c) => c.t).join('').split('\r').map((l) => l.length * (part()[0]?.Size || 0) * 0.5))); }, get BoundLeft() { return shape.Left + 7.2; }, get BoundTop() { return shape.Top + 3.6; },
        });
      };
      if (text) splice(0, 0, text, f.base);
      return { chars: f.chars, levels: f.levels, MarginTop: 3.6, MarginBottom: 3.6, get TextRange() { return range(0, f.chars.length); } };
    }

    // --- shapes ----------------------------------------------------------------------------------------------
    const PLACES = { title: [40, 30, 880, 70], body: [40, 120, 880, 360] };
    function shape(owner, type, name, [Left, Top, Width, Height], more = {}) {
      let box = [Left, Top, Width, Height];
      const side = (i, other) => ({ enumerable: true, get: () => box[i], set(v) { touch(); if (s.LockAspectRatio && other) box[other] *= v / box[i]; box[i] = v; } });
      const s = Object.defineProperties({}, { Left: side(0), Top: side(1), Width: side(2, 3), Height: side(3, 2) });
      let alt = '';
      attach(s, {
        Id: ++shapeIds, Type: type, Name: name, HasTextFrame: 0, HasTable: 0, HasChart: 0, LockAspectRatio: 0, Decorative: 0,
        get AlternativeText() { return alt; }, set AlternativeText(v) { touch(); alt = v; },
        Fill: { Visible: 0, Type: 1, ForeColor: own({ rgb: bgr('#ffffff'), theme: 0 }) }, Line: { Visible: 0, ForeColor: own({ rgb: 0, theme: 0 }) },
        Delete() { if (!owner.shapes.includes(s)) fail('Shape (unknown member) : Invalid request.'); touch(); owner.shapes = owner.shapes.filter((x) => x !== s); if (s.PlaceholderFormat) (owner.lost ||= []).push(s.PlaceholderFormat.Type); },
      });
      return Object.assign(s, more);
    }
    const worded = (s, size, font, text) => Object.assign(s, { HasTextFrame: -1, TextFrame2: { AutoSize: 0 } }, { TextFrame: frame(s, size, font, text) });
    const holder = (owner, kind, name, at) => worded(shape(owner, 14, name, at || PLACES[kind === 1 || kind === 3 ? 'title' : 'body'], { PlaceholderFormat: { Type: kind } }), kind === 1 || kind === 3 ? 36 : 20, kind === 1 || kind === 3 ? '+mj-lt' : '+mn-lt');
    const shapes = (owner) => {
      const add = (s) => (touch(), owner.shapes.push(s), s), next = (n) => `${n} ${owner.shapes.length + 1}`;
      return list(() => owner.shapes, {
        Placeholders: list(() => owner.shapes.filter((x) => x.PlaceholderFormat)),
        AddPicture(file) { if (/missing/.test(file)) fail('The specified file wasn’t found.'); return add(shape(owner, 13, next('Picture'), [0, 0, 800, 400], { file, LockAspectRatio: -1 })); },
        AddTextbox(_, ...at) { return add(worded(shape(owner, 17, next('TextBox'), at), 18, '+mn-lt')); },
        AddShape(_, ...at) { const s = add(worded(shape(owner, 1, next('Rectangle'), at), 18, '+mn-lt')); Object.assign(s.Fill, { Visible: -1, ForeColor: own({ rgb: 0, theme: 5 }) }); return s; },
        AddTable(rows, columns, ...at) {
          const cells = Array.from({ length: rows }, () => Array.from({ length: columns }, () => ({ Shape: worded(shape({ shapes: [] }, 1, '', [at[0], at[1], at[2] / columns, at[3] / rows]), 18, '+mn-lt') })));
          return add(shape(owner, 19, next('Table'), at, { HasTable: -1, Table: { cells, Rows: { Count: rows }, Columns: { Count: columns }, Cell: (r, c) => cells[r - 1][c - 1] } }));
        },
        AddChart2(style, kind, x, y, w, h) {
          if (![51, 57, 65, 5, 1, -4169, -4120, 52].includes(kind) || style !== -1) fail('Bad argument');
          const c = { ChartType: kind, HasTitle: true, ChartTitle: { Text: '' }, HasLegend: true, ChartArea: { Format: { TextFrame2: { TextRange: { Font: { Size: 10 } } } } }, series: [], data: null, open: false };
          const sheet = { Name: 'Sheet1', ListObjects: list(() => [{ Resize(r) { c.resized = r.at; } }]), UsedRange: { ClearContents() { c.data = null; } }, Range: (at) => ({ at, get Value2() { return c.data; }, set Value2(v) { c.data = v; }, NumberFormat: 'General' }) };
          attach(c, {
            ChartData: { Activate() { c.open = true; }, get Workbook() { return c.open ? { Worksheets: list(() => [sheet]), Close() { c.open = false; } } : fail('The linked file isn’t available.'); } },
            SetSourceData(at, by) { if (!/^='Sheet1'!\$A\$1:\$[A-I]\$\d+$/.test(at) || by !== 2) fail('Bad argument'); c.source = at; c.series = c.data[0].slice(1).map((n, i) => ({ Name: n, Format: { Fill: { Visible: -1, ForeColor: own({ rgb: 0, theme: 5 + i }) }, Line: { ForeColor: own({ rgb: 0, theme: 5 + i }) } }, HasDataLabels: false, Points: (j) => (j ? { Format: { Fill: { ForeColor: own({ rgb: 0, theme: 4 + j }) } } } : { Count: c.data.length - 1 }) })); },
            SeriesCollection: (i) => (i ? c.series[i - 1] || fail('Invalid Parameter') : { Count: c.series.length }),
          });
          return add(shape(owner, 3, next('Chart'), [x, y, w, h], { HasChart: -1, Chart: c }));
        },
        AddPlaceholder(kind, ...at) { const i = (owner.lost || []).indexOf(kind); if (i < 0) fail('Shapes.AddPlaceholder : Invalid request.'); owner.lost.splice(i, 1); return add(holder(owner, kind, next('Placeholder'), at)); },
        group(...names) { const inner = owner.shapes.filter((s) => names.includes(s.Name)); owner.shapes = owner.shapes.filter((s) => !inner.includes(s)); return add(shape(owner, 6, next('Group'), [inner[0].Left, inner[0].Top, 300, 200], { GroupItems: list(() => inner) })); }, // only for tests
      });
    };

    // --- slides, layouts and the theme --------------------------------------------------------------------------
    const background = () => ({ Fill: { ForeColor: own({ rgb: 0, theme: 14 }) } });
    const master = { shapes: [], Name: 'Office Theme', Background: background(), Theme: {
      ThemeColorScheme: { Colors: (i) => ({ get RGB() { return p.theme[i - 1]; }, set RGB(v) { touch(); p.theme[i - 1] = v; } }) },
      ThemeFontScheme: Object.fromEntries([['MajorFont', 'major'], ['MinorFont', 'minor']].map(([n, k]) => [n, { Item: (i) => (i === 1 ? { get Name() { return p.fonts[k]; }, set Name(v) { touch(); p.fonts[k] = v; } } : fail('Bad argument')) }])),
    } };
    master.shapes.push(holder(master, 1, 'Title Placeholder 1'), holder(master, 2, 'Text Placeholder 2'));
    const layouts = ['Title Slide', 'Title and Content', 'Two Content', 'Title Only', 'Blank'].map((n, i) => { const l = { Name: n, Index: i + 1, shapes: [], Background: background() }; return attach(l, { Shapes: shapes(l) }); });
    attach(master, { Shapes: shapes(master), CustomLayouts: list(() => layouts) });
    const slide = (layout) => {
      const s = { shapes: [], SlideID: ++ids, layout, custom: layouts[layout - 1] }, notes = { shapes: [] }, effects = [];
      s.shapes.push(...(layout === 1 ? [holder(s, 3, 'Title 1', [120, 90, 720, 180]), holder(s, 4, 'Subtitle 2', [120, 280, 720, 130])] : [holder(s, 1, 'Title 1'), holder(s, 2, 'Content 2')]));
      notes.shapes.push(holder(notes, 2, 'Notes 1'));
      return attach(s, {
        Shapes: shapes(s), NotesPage: { Shapes: shapes(notes) }, Master: master, Background: background(), FollowMasterBackground: -1, SlideShowTransition: { EntryEffect: 0 }, HeadersFooters: { SlideNumber: { Visible: 0 } },
        get SlideIndex() { return p.slides.indexOf(s) + 1; }, get Layout() { return s.custom.Index; },
        get CustomLayout() { return s.custom; }, set CustomLayout(v) { s.custom = v; },
        TimeLine: { MainSequence: list(() => effects, { AddEffect(of, kind, level, trigger) { if (![1, 10].includes(kind) || trigger !== 1) fail('Bad argument'); const e = { Shape: of, EffectType: kind, level, Delete() { effects.splice(effects.indexOf(e), 1); } }; effects.push(e); return e; } }) },
        Delete() { touch(); p.slides = p.slides.filter((x) => x !== s); },
        MoveTo(n) { touch(); p.slides = p.slides.filter((x) => x !== s); p.slides.splice(n - 1, 0, s); },
        Duplicate() { const d = slide(layout); d.shapes = d.shapes.filter((x, i) => s.shapes[i]); s.shapes.forEach((x, i) => x.HasTextFrame && d.shapes[i]?.TextFrame && (d.shapes[i].TextFrame.TextRange.Text = x.TextFrame.TextRange.Text)); p.slides.splice(p.slides.indexOf(s) + 1, 0, d); return list(() => [d]); },
      });
    };
    const kept = new Map();
    return attach(p, {
      Application: { StartNewUndoEntry() {} }, master, layouts, pick: (...names) => { p.selection = names; },
      Name: name, Path: folder, get FullName() { return p.Path ? `${p.Path}\\${p.Name}` : p.Name; }, ReadOnly: 0, Saved: -1, PageSetup: { SlideWidth: 960, SlideHeight: 540 }, Designs: list(() => [{ SlideMaster: master }]),
      Slides: list(() => p.slides, {
        Add(at, layout) { if (layout !== 2 && layout !== 1) fail('Bad argument'); const s = slide(layout); touch(); p.slides.splice(at - 1, 0, s); return s; }, FindBySlideID: (id) => p.slides.find((s) => s.SlideID === id) || fail('Slides.FindBySlideID : Invalid request.'),
        InsertFromFile(file, after, a, z) { const all = kept.get(file) || fail('PowerPoint could not open the file.'); p.slides.splice(after, 0, ...all.slice(a - 1, z).map((s) => (s.SlideID = ++ids, s))); return z - a + 1; },
      }),
      Save() { app.files.push(p.FullName); }, SaveAs(file, format) { const i = file.lastIndexOf('\\'); [p.Path, p.Name] = [file.slice(0, i), file.slice(i + 1)]; app.files.push([file, format]); }, SaveCopyAs(file, format) { kept.set(file, [...p.slides]); app.files.push([file, format]); },
    });
  }
  return attach(app, {
    get ActivePresentation() { return app.shows[0] || fail('There is currently no active presentation.'); },
    get ActiveWindow() { const p = app.shows[0], s = p.slides[(p.at || 1) - 1], all = (p.selection || []).map((n) => s.shapes.find((x) => x.Name === n)); return { View: { Slide: s }, Selection: { Type: all.length ? 2 : 0, ShapeRange: list(() => all) } }; },
    Presentations: list(() => app.shows, { Add() { const p = show(`Presentation${app.shows.length + 1}`); app.shows.unshift(p); return p; } }),
    ProtectedViewWindows: list(() => app.shielded || []),
    open(name = 'Plan.pptx', folder = 'C:\\Users\\Dana\\Documents') { const p = show(name, folder); app.shows.unshift(p); return p; },
  });
}

module.exports = { powerpoint, bgr };
