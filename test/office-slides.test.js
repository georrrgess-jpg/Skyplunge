'use strict';
// Expert work in an open deck: the pure calculations of ../src/main/office/slides-look.js, and the real jobs with their undo
// on the pretend PowerPoint of ./pretend-powerpoint.js. A real PowerPoint is not tried here.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { PretendCom, powerpoint } = require('./pretend-office');
const { bgr } = require('./pretend-powerpoint');
const { perform } = require('../src/main/office/jobs');
const L = require('../src/main/office/slides-look');
const { told, spoken } = require('../src/main/office/slides-told');
const { wishOf } = require('../src/main/office/wishes');
const pack = require('../src/main/packs/office');
const { unescapeText } = require('../src/main/unescape');
const EventEmitter = require('node:events');
const part = require('../src/main/parts/office');

const GREEN = bgr('#2e7d32'), BLUE = bgr('#1f5fbf');
/** A deck with some slides, and a way to do things in it and to take them back. */
function deck(...slides) {
  const p = powerpoint(), show = p.open(), com = new PretendCom({ powerpoint: p });
  const go = (what, args = {}) => structuredClone(perform(com, structuredClone({ app: 'powerpoint', do: what, args })));
  const line = (l) => { const c = pack.ops.slides.parse(l, unescapeText), r = go(c.do, c.args); return Object.assign(r, { said: pack.told('slides', c, r) }); };
  for (const [title, ...points] of slides) {
    const s = show.Slides.Add(show.slides.length + 1, title === 'Front' ? 1 : 2);
    s.shapes[0].TextFrame.TextRange.Text = title;
    s.shapes[1].TextFrame.TextRange.Text = points.join('\r');
  }
  const look = () => JSON.stringify([show.theme, show.fonts, show.slides.map((s) => [s.CustomLayout.Name, s.SlideShowTransition.EntryEffect, s.shapes.map((x) => [x.Name.replace(/ \d+$/, ''), x.Left, x.Top, x.Width, x.Height, x.AlternativeText, x.Fill.ForeColor.RGB, x.TextFrame?.TextRange.Text, x.TextFrame?.chars.map((c) => [c.Name, c.Size, c.Bold, c.c]), x.Table?.cells.map((r) => r.map((c) => c.Shape.TextFrame.TextRange.Text))])])]);
  const back = (r, redo = false) => go('undo', { step: r.undo, redo });
  return { p, show, com, go, line, look, back, at: (n) => show.slides[n - 1], box: (n, i) => show.slides[n - 1].shapes[i - 1] };
}
const words = (s) => s.TextFrame.TextRange.Text;
const letters = (s, from, to) => s.TextFrame.chars.slice(from, to);

test('text changes by the fewest letters, whatever is put in or taken out', () => {
  const put = (was, is) => L.edits(was, is).reduce((t, e) => t.slice(0, e.at) + e.by + t.slice(e.at + e.n), was);
  const some = ['', 'a', 'One\rTwo\rThree', 'One\rThree', 'Two', 'One\rTwo and a half\rThree\rFour', 'Speed: 40 km/h', 'Pace: 50 km/h', 'aaa', 'aa', '\r', 'x\r\ry', '😀 a', '😁 a'];
  for (const a of some) for (const b of some) assert.equal(put(a, b), b, JSON.stringify([a, b]));
  assert.deepEqual(L.edits('Speed: 40 km/h', 'Speed: 50 km/h'), [{ at: 7, n: 1, by: '5' }]);
});

test('boxes: in line, evenly spaced, the same size, and as they lie', () => {
  const page = { w: 960, h: 540 }, three = [{ x: 40, y: 100, w: 200, h: 80 }, { x: 262, y: 104, w: 196, h: 84 }, { x: 500, y: 100, w: 200, h: 80 }];
  const row = L.arrange(three, 'tidy', page);
  assert.deepEqual(row.map((b) => [b.x, b.y, b.w, b.h]), [[40, 100, 200, 80], [270, 100, 200, 80], [500, 100, 200, 80]]);
  assert.deepEqual(L.arrange(three, 'bottom', page).map((b) => b.y + b.h), [188, 188, 188]);
  const six = [[40, 100], [303, 98], [560, 100], [44, 300], [300, 305], [566, 300]].map(([x, y]) => ({ x, y, w: 220, h: 150 })), grid = L.arrange(six, 'tidy', page);
  assert.deepEqual([...new Set(grid.map((b) => b.x))], [40, 300, 560]);
  assert.deepEqual([...new Set(grid.map((b) => b.y))], [100, 300]);
  assert.deepEqual(L.arrange([three[0]], 'center', page)[0].x, 380);
  assert.deepEqual(['2 cm', '40', '1 in', '3,5cm', 'x'].map(L.points), [56.69, 40, 72, 99.21, NaN]);
  // Too many for the room: they do not end up on each other.
  const tight = L.arrange([{ x: 0, y: 0, w: 100, h: 20 }, { x: 50, y: 0, w: 100, h: 20 }, { x: 90, y: 0, w: 100, h: 20 }], 'row', page);
  assert.ok(tight[1].x >= 100 && tight[2].x >= tight[1].x + 100);
});

test('a colour by its name means all its shades, and each stays as light as it was', () => {
  const go = L.swap('blue', 'green'), light = L.hsl(go(bgr('#ddebf7'))), dark = L.hsl(go(bgr('#0b2545')));
  assert.equal(go(BLUE), GREEN);
  assert.ok(light.l > 0.88 && light.h > 90 && light.h < 150);
  assert.ok(dark.l < 0.2 && dark.h > 90 && dark.h < 150);
  for (const other of ['#c00000', '#ffffff', '#000000', '#808080', '#2e7d32']) assert.equal(go(bgr(other)), null, other);
  assert.equal(L.swap('#1F5FBF', '#ff0000')(bgr('#1f5fc0')), 255);
  assert.equal(L.swap('#1F5FBF', '#ff0000')(bgr('#5b9bd5')), null);
  assert.throws(() => L.swap('blueish', 'green'), /don’t know the colour/);
});

test('one slide is read with every box, its place and its looks', () => {
  const d = deck(['Goals', 'One', 'Two']);
  d.at(1).Shapes.AddPicture('C:\\a.png');
  assert.match(d.go('read', { n: 1 }).text, /^Slide 1 of 1, “Goals”, layout Title and Content, 960x540 pt\n#1 title “Title 1” at 40,30 size 880x70, 36 pt Calibri Light: Goals\n#2 text “Content 2” .* 20 pt Calibri: One \/ Two\n#3 picture “Picture 3” .*no description/);
  assert.equal(d.go('read').text, '1 Goals\n  One\n  Two');
  assert.throws(() => d.go('read', { n: 4 }), /only 1 slides/);
  assert.match(d.go('read', { n: 'here' }).text, /^Slide 1/);
});

test('new words keep the looks of the old ones, and so does undo', () => {
  const d = deck(['Plan', 'Speed: 40 km/h', 'Price: 10', 'End']), body = d.box(1, 2), r = body.TextFrame.TextRange;
  Object.assign(r.Characters(1, 6).Font, { Bold: -1, Name: 'Georgia' });
  r.Characters(1, 6).Font.Color.RGB = BLUE;
  r.Paragraphs(2).IndentLevel = 2;
  const was = d.look(), got = d.line('slides set 1 text: Speed: 55 km/h\\n  - Price: 12\\nEnd\\nMore'.slice(7));
  assert.equal(words(body), 'Speed: 55 km/h\rPrice: 12\rEnd\rMore');
  assert.ok(letters(body, 0, 6).every((c) => c.Bold === -1 && c.Name === 'Georgia' && c.c.rgb === BLUE));
  assert.ok(letters(body, 6).every((c) => c.Bold === 0));
  assert.deepEqual(body.TextFrame.levels.map((l) => l.n), [1, 2, 1, 1]);
  assert.match(got.said, /slide 1, “Plan”.*It said: Speed: 40/);
  d.back(got);
  assert.equal(d.look(), was);
  d.back(got, true);
  assert.equal(words(body), 'Speed: 55 km/h\rPrice: 12\rEnd\rMore');
  // Somebody has gone on with it.
  body.TextFrame.TextRange.InsertAfter('!');
  assert.throws(() => d.back(got), /changed there since/);
});

test('any box by its number or its name; a wrong one says what there is', () => {
  const d = deck(['Plan', 'x']), box = d.at(1).Shapes.AddTextbox(1, 100, 300, 200, 40);
  box.TextFrame.TextRange.Text = 'Old';
  d.line('set 1 #3: New');
  assert.equal(words(box), 'New');
  d.line(`set 1 "${box.Name}": Newer`);
  assert.equal(words(box), 'Newer');
  assert.throws(() => d.line('set 1 #7: x'), /“Plan”, has no shape #7; there is #1 Title 1, #2 Content 2, #3/);
  assert.throws(() => d.line('set 1 "Nobody": x'), /has no “Nobody”/);
  assert.throws(() => d.line('set 3 title: x'), /only 1 slides/);
});

test('words are changed everywhere: groups, tables and notes too, each with its look', () => {
  const d = deck(['Acme 2025', 'Acme and acme'], ['Next', 'x']);
  const t = d.at(2).Shapes.AddTable(2, 2, 40, 200, 400, 80);
  t.Table.Cell(1, 1).Shape.TextFrame.TextRange.Text = 'Acme';
  const a = d.at(2).Shapes.AddTextbox(1, 0, 0, 100, 40), b = d.at(2).Shapes.AddTextbox(1, 0, 60, 100, 40);
  a.TextFrame.TextRange.Text = 'By Acme';
  d.at(2).Shapes.group(a.Name, b.Name);
  d.at(2).NotesPage.Shapes.Item(1).TextFrame.TextRange.Text = 'Say Acme twice: Acme';
  d.box(1, 1).TextFrame.TextRange.Characters(1, 4).Font.Bold = -1;
  const was = d.look(), r = d.line('change Acme => Skyline');
  assert.deepEqual([r.count, r.slides], [6, 2]);
  assert.equal(words(d.box(1, 1)), 'Skyline 2025');
  assert.deepEqual(letters(d.box(1, 1), 0, 12).map((c) => c.Bold), [...Array(7).fill(-1), 0, 0, 0, 0, 0]);
  assert.equal(words(d.box(1, 2)), 'Skyline and acme');
  assert.equal(t.Table.Cell(1, 1).Shape.TextFrame.TextRange.Text, 'Skyline');
  assert.equal(words(a), 'By Skyline');
  d.back(r);
  assert.equal(d.look(), was);
  assert.equal(words(a), 'By Acme');
  assert.equal(d.line('change ACME => X').count, 7);
  assert.throws(() => d.line('change Nothing => X'), /is not in the slides/);
});

test('placed exactly, lined up, and put back', () => {
  const d = deck(['Three', 'x']);
  for (const [x, y] of [[60, 200], [300, 206], [580, 198]]) d.at(1).Shapes.AddShape(1, x, y, 200, 100);
  const was = d.look(), p = d.line('place 1 #3: x 2 cm, w 220');
  assert.deepEqual([d.box(1, 3).Left, d.box(1, 3).Width], [56.69, 220]);
  d.back(p);
  const r = d.line('align 1 tidy: #3 #4 #5');
  assert.equal(new Set([3, 4, 5].map((i) => d.box(1, i).Top)).size, 1);
  assert.equal(Math.round(d.box(1, 4).Left - d.box(1, 3).Left), Math.round(d.box(1, 5).Left - d.box(1, 4).Left));
  assert.match(r.said, /of 3 boxes on slide 1, “Three”/);
  d.back(r);
  assert.equal(d.look(), was);
  d.show.pick('Rectangle 3', 'Rectangle 4');
  d.line('align here left: selection');
  assert.equal(d.box(1, 3).Left, d.box(1, 4).Left);
  assert.notEqual(d.box(1, 5).Left, d.box(1, 4).Left);
  d.show.pick();
  assert.throws(() => d.line('align here left: selection'), /nothing is selected/);
  assert.match(d.line('place 1 #3: x 900').said, /out of the slide/);
  // A picture keeps its shape with one side, and takes both when both are given.
  const shot = d.at(1).Shapes.AddPicture('a.png');
  d.line(`place 1 "${shot.Name}": w 400`);
  assert.deepEqual([shot.Width, shot.Height], [400, 200]);
  d.line(`place 1 "${shot.Name}": w 300, h 300`);
  assert.deepEqual([shot.Width, shot.Height, shot.LockAspectRatio], [300, 300, -1]);
});

test('blue becomes green everywhere: theme, fills, runs, tables and charts', () => {
  const d = deck(['A', 'one two']), box = d.at(1).Shapes.AddShape(1, 0, 0, 100, 50), own = d.at(1).Shapes.AddShape(1, 0, 60, 100, 50);
  own.Fill.ForeColor.RGB = bgr('#ddebf7');
  d.box(1, 2).TextFrame.TextRange.Characters(5, 3).Font.Color.RGB = BLUE;
  const t = d.at(1).Shapes.AddTable(1, 1, 0, 0, 100, 40).Table.Cell(1, 1).Shape;
  Object.assign(t.Fill, { Visible: -1 });
  t.Fill.ForeColor.RGB = BLUE;
  const c = d.line('chart 1 column | S\\nYear | S\\n2025 | 4\\n2026 | 5'), s = d.at(1).shapes.find((x) => x.Chart).Chart.series[0];
  s.Format.Fill.ForeColor.RGB = BLUE;
  const was = d.look(), r = d.line('colour blue => green');
  assert.equal(box.Fill.ForeColor.RGB, GREEN, 'it follows the theme');
  assert.equal(box.Fill.ForeColor.ObjectThemeColor, 5);
  assert.ok(L.hsl(own.Fill.ForeColor.RGB).l > 0.88 && L.hsl(own.Fill.ForeColor.RGB).h < 150);
  assert.deepEqual([d.box(1, 2).TextFrame.TextRange.Characters(5, 1).Font.Color.RGB, d.box(1, 2).TextFrame.TextRange.Characters(1, 1).Font.Color.ObjectThemeColor], [GREEN, 13]);
  assert.deepEqual([t.Fill.ForeColor.RGB, s.Format.Fill.ForeColor.RGB], [GREEN, GREEN]);
  assert.match(r.said, /colours? of the theme/);
  d.back(r);
  assert.equal(d.look(), was);
  assert.equal(s.Format.Fill.ForeColor.RGB, BLUE);
  assert.throws(() => d.line('colour #123456 => green'), /there is no #123456/);
  assert.ok(c.undo);
});

test('one pair of fonts and one size, with symbols left alone', () => {
  const d = deck(['Front'], ['One title', 'text'], ['Two', 'text'], ['Three', 'text']), r = d.box(2, 2).TextFrame.TextRange;
  r.Font.Name = 'Comic Sans MS';
  d.box(3, 2).TextFrame.TextRange.Characters(1, 1).Font.Name = 'Wingdings';
  d.box(3, 1).TextFrame.TextRange.Font.Size = 28;
  const was = d.look(), f = d.line('fonts Georgia / Verdana');
  assert.deepEqual([d.show.fonts, r.Font.Name], [{ major: 'Georgia', minor: 'Verdana' }, 'Verdana']);
  assert.equal(d.box(2, 1).TextFrame.TextRange.Font.Name, 'Georgia');
  assert.equal(d.box(3, 2).TextFrame.TextRange.Characters(1, 1).Font.Name, 'Wingdings');
  d.back(f);
  assert.equal(d.look(), was);
  const s = d.line('sizes title same');
  assert.deepEqual([2, 3, 4].map((n) => d.box(n, 1).TextFrame.TextRange.Font.Size), [36, 36, 36]);
  assert.match(s.said, /Titles are 36 pt.*front page keeps/);
  d.back(s);
  assert.equal(d.look(), was);
  d.line('sizes title 30, text 18');
  assert.deepEqual([d.box(2, 1), d.box(2, 2)].map((x) => x.TextFrame.TextRange.Font.Size), [30, 18]);
  assert.throws(() => pack.ops.slides.parse('sizes text 9'), /can’t be read/);
});

test('a real chart from rows, and its workbook is closed again', () => {
  const d = deck(['Sales']), was = d.show.slides[0].shapes.length;
  const r = d.line('chart 1 column | Sales by year\\nYear | North | South\\n2025 | 1,200 | 40%\\n2026 | 1,500 | 55%'), s = d.at(1).shapes.find((x) => x.Chart), c = s.Chart;
  assert.deepEqual(c.data, [['Year', 'North', 'South'], ['2025', 1200, 0.4], ['2026', 1500, 0.55]]);
  assert.deepEqual([c.source, c.resized, c.open, c.ChartTitle.Text, c.HasLegend], ["='Sheet1'!$A$1:$C$3", 'A1:C3', false, 'Sales by year', true]);
  assert.match(s.AlternativeText, /^Column chart: Sales by year\. North, South by Year/);
  assert.ok(s.Top >= d.box(1, 1).Top + d.box(1, 1).Height && s.Left + s.Width <= 960);
  d.back(r);
  assert.equal(d.at(1).shapes.length, was);
  assert.throws(() => d.line('chart 1 column | x\\nYear | S\\n2025 | many'), /“many” is no number/);
  assert.throws(() => d.line('chart 1 radar\\nYear | S\\n2025 | 1'), /there is no radar chart/);
  // It breaks off in the middle: nothing stays behind, and the workbook is closed.
  const add = d.com.apps.powerpoint.shows[0].slides[0].Shapes.AddChart2;
  let made;
  d.at(1).Shapes.AddChart2 = (...a) => { made = add(...a); made.Chart.SetSourceData = () => { throw new Error('no'); }; return made; };
  assert.throws(() => d.line('chart 1 column\\nYear | S\\n2025 | 1'), /no/);
  assert.deepEqual([d.at(1).shapes.length, made.Chart.open], [was, false]);
});

test('a table from rows takes the empty box, with numbers to the right', () => {
  const d = deck(['Prices', 'x']);
  words(d.box(1, 2));
  d.box(1, 2).TextFrame.TextRange.Text = '';
  const r = d.line('table 1:\\n| Item | Price |\\n|---|---|\\n| Tea | 4 |\\n| Milk | 2.50 |'), t = d.at(1).shapes.find((x) => x.Table);
  assert.deepEqual(t.Table.cells.map((l) => l.map((c) => c.Shape.TextFrame.TextRange.Text)), [['Item', 'Price'], ['Tea', '4'], ['Milk', '2.50']]);
  assert.equal(t.Table.Cell(2, 2).Shape.TextFrame.TextRange.ParagraphFormat.Alignment, 3);
  assert.deepEqual([t.Left, t.Top, d.at(1).shapes.length], [40, 120, 2]);
  d.back(r);
  assert.deepEqual(d.at(1).shapes.map((s) => s.PlaceholderFormat?.Type), [1, 2], 'the empty box is there again');
});

test('the check finds what an expert would find, and nothing in a good deck', () => {
  const good = deck(['Front', 'By us'], ['A', 'one', 'two'], ['B', 'one'], ['C', 'one']);
  assert.deepEqual(good.go('check').found, []);
  assert.match(good.line('check').said, /Checked 4 slides: nothing found/);
  const d = bad(), r = d.go('check'), kinds = (n) => r.found.filter((f) => f.n === n).map((f) => f.kind).sort();
  assert.deepEqual(kinds(2), ['overflow', 'small', 'words']);
  assert.deepEqual(kinds(3), ['alt', 'outside', 'overlap', 'place']);
  assert.deepEqual(kinds(4), ['empty', 'outside']);
  assert.deepEqual(kinds(5), ['notitle']);
  assert.deepEqual(kinds(0), ['fonts']);
  assert.match(spoken(r.found), /^Slide 2 has text running out of its box, slide 3 has things on top of each other, 2 slides reach over the edge, and there are smaller things\.$/);
});
function bad() {
  const d = deck(['Front', 'By us'], ['A', 'x'], ['B', 'one'], ['C', 'one'], ['', 'one'], ['E', 'one'], ['F', 'one']);
  const long = d.box(2, 2);
  long.TextFrame.TextRange.Text = Array.from({ length: 10 }, (_, i) => `Point ${i} with quite a few words in it to say a lot more than fits`).join('\r');
  long.TextFrame.TextRange.Font.Size = 12;
  long.Height = 100;
  Object.assign(d.box(3, 1), { Left: 90, Top: 44 });
  Object.assign(d.at(3).Shapes.AddPicture('a.png'), { Left: 40, Top: 118, Width: 300 }); // on the text; and the title now ends beyond the edge
  d.box(4, 2).TextFrame.TextRange.Text = '';
  const box = d.at(4).Shapes.AddTextbox(1, 860, 300, 200, 60);
  box.TextFrame.TextRange.Text = 'Outside';
  box.TextFrame.TextRange.Font.Name = 'Comic Sans MS';
  return d;
}

test('repair mends what is safe, says what is left, and can be taken back as a whole', () => {
  const d = bad(), was = d.look(), r = d.line('repair'), kinds = new Set(r.left.map((f) => `${f.n} ${f.kind}`));
  assert.deepEqual([...kinds].sort(), ['0 fonts', '2 words', '3 alt', '3 overlap', '5 notitle'].sort());
  assert.deepEqual([d.box(3, 1).Left, d.box(3, 1).Top], [40, 30]);
  assert.ok(Math.min(...letters(d.box(2, 2), 0).map((c) => c.Size)) >= 14);
  assert.match(r.said, /^Mended:\nSlide 2: made the text of “Content 2” 14 pt[^]*Slide 4: took the empty “Content 2” away; moved “TextBox 3” back[^]*Still to do/);
  d.back(r);
  // The empty box comes back as the last one.
  const flat = (s) => JSON.parse(s)[2].map(([l, e, shapes]) => [l, e, shapes.map((x) => JSON.stringify(x.slice(1))).sort()]);
  assert.deepEqual(flat(d.look()), flat(was));
  assert.throws(() => d.back(r, true), /can’t be brought back/);
});

test('text that does not fit: taller where there is room, then smaller, never too small', () => {
  const d = deck(['A', 'x']), b = d.box(1, 2);
  b.TextFrame.TextRange.Text = Array.from({ length: 9 }, () => 'Some words').join('\r');
  b.Height = 100;
  assert.match(d.line('fit 1').said, /Made 1 text fit/);
  assert.ok(b.Height > 200 && b.TextFrame.TextRange.Font.Size === 20);
  b.Height = 100;
  d.at(1).Shapes.AddTable(1, 1, 40, 320, 400, 40);
  d.line('fit 1');
  assert.ok(b.Top + b.Height <= 320 && b.TextFrame.TextRange.Font.Size === 14, `${b.Height} ${b.TextFrame.TextRange.Font.Size}`);
  b.TextFrame.TextRange.Text = Array.from({ length: 30 }, () => 'Some words').join('\r');
  assert.match(d.line('fit 1').said, /Still too much on slide 1/);
});

test('slides: layout, order, copies, numbers, transition and points that come one by one', () => {
  const d = deck(['Front'], ['A', 'one', 'two'], ['B', 'x']), was = d.look();
  const steps = ['layout 2 two content', 'move 2 to 3', 'copy 1', 'transition fade', 'appear 3', 'numbers'].map((l) => d.line(l));
  assert.deepEqual(d.show.slides.map((s) => words(s.shapes[0])), ['Front', 'Front', 'B', 'A']);
  assert.equal(d.at(4).CustomLayout.Name, 'Two Content');
  assert.ok(d.show.slides.every((s) => s.SlideShowTransition.EntryEffect === 3849));
  assert.deepEqual(d.show.slides.map((s) => s.HeadersFooters.SlideNumber.Visible), [0, -1, -1, -1]);
  assert.match(steps[1].said, /It is slide 3, “A” now/);
  for (const r of steps.reverse()) d.back(r);
  assert.equal(d.look(), was);
  assert.equal(d.at(3).TimeLine.MainSequence.Count, 0);
  assert.throws(() => d.line('layout 1 Fancy'), /there is Title Slide, Title and Content/);
});

test('a slide is deleted with a copy to bring it back, or only after a question', () => {
  const d = deck(['A'], ['B', 'x'], ['C']), r = d.go('cut', { n: 2, copy: 'C:\\old.pptx' });
  assert.deepEqual([d.show.slides.length, r.title], [2, 'B']);
  d.back(r);
  assert.deepEqual(d.show.slides.map((s) => words(s.shapes[0])), ['A', 'B', 'C']);
  assert.match(d.go('cut', { n: 2 }).ask, /delete slide 2, “B”, for good/);
  assert.equal(d.show.slides.length, 3);
});

test('the looks of some boxes, a description, and help', () => {
  const d = deck(['A', 'x']), b = d.at(1).Shapes.AddShape(1, 0, 200, 100, 50);
  b.TextFrame.TextRange.Text = 'Hi';
  const was = d.look(), r = d.line('look 1 #3: bold, 24 pt, white, fill #2E7D32, center');
  assert.deepEqual([b.Fill.ForeColor.RGB, b.TextFrame.TextRange.Font.Size, b.TextFrame.TextRange.Font.Bold, b.TextFrame.TextRange.Font.Color.RGB, b.TextFrame.TextRange.ParagraphFormat.Alignment], [GREEN, 24, -1, 0xffffff, 2]);
  d.back(r);
  assert.equal(d.look(), was);
  assert.match(d.line('alt 1 #3: A green box').said, /has its description/);
  assert.match(pack.told('slides', pack.ops.slides.parse('help'), {}), /slides align 3 tidy/);
  assert.throws(() => pack.ops.slides.parse('place 1 #3: somewhere'), /say the place as/);
});

test('what is plainly said about slides is known, and the rest is left to the model', () => {
  const is = (s) => wishOf(s, 'powerpoint');
  for (const s of ['make all titles the same size', 'Make the titles the same size.', 'set all the titles to 32 pt']) assert.equal(is(s)?.do, 'sizes', s);
  for (const s of ['replace the blue with green in the whole deck', 'change blue to green', 'turn all the red into dark blue', 'replace blue by #2E7D32 everywhere']) assert.equal(is(s)?.do, 'recolour', s);
  for (const s of ['line up these boxes', 'align the selected boxes', 'space these pictures out evenly', 'align these boxes to the left']) assert.equal(is(s)?.do, s.includes('space') ? undefined : 'arrange', s);
  for (const s of ['check my slides', 'Bob, check this deck please', 'is there anything wrong with my presentation?', 'proof the slides']) assert.equal(is(s)?.do, 'check', s);
  for (const s of ['fix my slides', 'repair the deck']) assert.equal(is(s)?.do, 'repair', s);
  assert.deepEqual(is('use Georgia on all slides'), null);
  assert.deepEqual(is('change the font to Georgia on all slides'), { do: 'fonts', args: { head: 'Georgia' } });
  for (const s of ['make the title green', 'change the blue box to green', 'make this slide nicer', 'check my slides against the report', 'fix my slides and send them to Dana', 'align the title', 'change the font size on every slide', 'replace the photo with a green one', 'turn the lights blue', 'make the text blue'])
    assert.equal(is(s), null, s);
  assert.equal(wishOf('check my slides', 'excel'), null);
});

test('said to him, it is done at once and can be undone', async (t) => {
  const d = deck(['Front'], ['A', 'x'], ['B', 'y'], ['C', 'z']), steps = [], agent = Object.assign(new EventEmitter(), { vet: async () => {}, consent: async () => ({ yes: true }) });
  d.box(3, 1).TextFrame.TextRange.Font.Size = 24;
  const input = { listWindows: () => [{ id: 1, exe: 'POWERPNT', title: 'Plan.pptx', front: true }] };
  const helper = { missing: new Set(), ask: async (j) => structuredClone(perform(d.com, structuredClone(j))) };
  const journal = { dir: null, days: () => 7, step: (j, s) => steps.push(s), begin: () => ({}), patch() {}, close() {} };
  let skill;
  part({ app: { getPath: () => '/tmp' }, agent, input, talk: { use: (s) => (skill = s) }, parts: { undo: { inside: { journal, current: () => null } } } }, { helper, on: true });
  t.after(() => (pack.office = null));
  const say = async (s) => skill.match(s, {})?.run();
  assert.match((await say('make all titles the same size')).answer, /Titles are 36 pt now\. The front page keeps its own/);
  assert.equal(steps.length, 1);
  d.at(2).Shapes.AddPicture('a.png');
  const r = await say('check my slides');
  assert.match(r.answer, /Slide 2.*[^]*repair my slides[^]*- Slide 2, “A”: /);
  assert.ok(r.voice.length < 200);
  assert.match((await say('repair my slides')).voice, /left for you to look at/);
  assert.match((await say('line up these boxes')).answer, /Nothing is selected on the slide/);
  assert.match((await say('replace the purple with green')).answer, /There is no purple in it/);
});

test('what is said fits what happened', () => {
  assert.equal(told('recolour', { count: 1, slides: 1, theme: 0 }, {}, ''), 'Changed 1 place on 1 slide. Pictures keep their colours.');
  assert.match(told('set', { n: 2, title: '', over: 12 }, {}, ''), /slide 2, which has no title.*12 pt out of its box/);
  assert.equal(spoken([]), 'I looked at every slide and found nothing wrong.');
});
