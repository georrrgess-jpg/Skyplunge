'use strict';
// Made pictures of everything that people want read, each with the text that truly stands in it, in the
// order one would read it (cells apart by a tab). They are drawn by Chromium: `draw` runs in a page.
// Used by reading-bench.js here and by windows-reading.js with the reader of Windows.

const SANS = 'Arial, "Liberation Sans", sans-serif', SERIF = 'Georgia, "Liberation Serif", serif', MONO = 'Consolas, "Liberation Mono", monospace';
const at = (lines, x, y, step, size, more = {}) => lines.map((text, i) => ({ text, x, y: y + i * step, size, ...more }));
/** Rows of a table: `xs` are the left edges, a number under 0 is a right edge. */
const rows = (list, xs, y, step, size, more = {}) => list.flatMap((r, i) => r.map((text, c) => ({ text, x: Math.abs(xs[c]), right: xs[c] < 0, y: y + i * step, size, ...more }))).filter((t) => t.text);
const table = (list) => list.map((r) => r.join('\t').replace(/\t+$/, '')).join('\n');

const LETTER = ['The water in the house is switched off on Friday between nine', 'and eleven, because the old pipe in the cellar gets replaced.', 'Please fill a few bottles the evening before, and keep the taps', 'closed while the work is going on.'];
const PARA = LETTER.join(' ');
const NOTE = [...at(LETTER, 80, 110, 42, 28)];
const HOUSE = ['Every spring the harbour wakes up long before the town does.', 'The nets are hung out to dry, the boats get a new coat of paint', 'and somebody always forgets where the brushes were left.', 'By noon the first visitors arrive and ask for coffee.'];
const RECEIPT = [['Oat milk 1 l', '2.49'], ['Rye bread', '3.20'], ['Tomatoes 500 g', '1.99'], ['Olive oil', '8.75'], ['Subtotal', '16.43'], ['Tax 7%', '1.15'], ['TOTAL', '17.58']];
const HOURS = [['Day', 'Opens', 'Closes', 'Note'], ['Monday', '08:00', '17:30', 'Desk 4'], ['Tuesday', '08:00', '17:30', 'Desk 4'], ['Wednesday', '10:00', '20:00', 'Late shift'], ['Thursday', '08:00', '17:30', 'Desk 2'], ['Friday', '08:00', '14:00', 'Short day']];
const SALES = [['Region', 'Jan', 'Feb', 'Mar', 'Total'], ['North', '1,204', '1,310', '1,198', '3,712'], ['South', '980', '1,011', '1,105', '3,096'], ['East', '2,450', '2,398', '2,601', '7,449'], ['West', '610', '655', '702', '1,967']];
const PARTS = [['No.', 'Part', 'Qty', 'Price'], ['A-101', 'Hinge, brass', '4', '$12.00'], ['A-205', 'Door handle', '2', '$31.50'], ['B-310', 'Screws, box of 100', '1', '$6.80'], ['C-007', 'Wood glue', '3', '$14.97']];
const two = (left, right, xs, y, step, size, more) => [...at(left, xs[0], y, step, size, more), ...at(right, xs[1], y, step, size, more)];
const LEFT = ['The first ferry of the spring', 'leaves on Monday at eight and', 'comes back before the evening', 'with fish from the islands. The', 'crossing takes forty minutes', 'when the weather is kind.'];
const RIGHT = ['Tickets can be had at the kiosk', 'beside the lighthouse, which is', 'open every morning from seven', 'until noon. Children under six', 'travel for free, and dogs need', 'a ticket of their own.'];
const THIRD = ['Bicycles go on the lower deck.', 'Tie them to the rail and keep', 'the way to the stairs clear.', 'The crew helps with heavy', 'luggage if you ask in time', 'before the boat leaves.'];
const SETTINGS = [['Sound', 'On'], ['Brightness', '70%'], ['Night light', 'Off'], ['Sleep after', '10 minutes'], ['Language', 'English']];
const CODE = ['const total = items.length;', 'for (const item of items) {', '  if (item.price > 100) mark(item);', '}', 'return total;'];
const BANK = ['Please pay by bank transfer to', 'IBAN: DE89 3704 0044 0532 0130 00', 'BIC: COBADEFFXXX', 'Reference: RE-2024-0117', 'Questions: billing@harbour-tools.com', 'Phone: +49 30 1234 5678'];

const PICTURES = [
  // --- pages, large and small ---
  { name: 'page', kind: 'plain', w: 1000, h: 320, items: NOTE, font: SERIF, truth: PARA },
  { name: 'page sans', kind: 'plain', w: 1000, h: 320, items: NOTE, font: SANS, truth: PARA },
  { name: 'small 16', kind: 'small', w: 640, h: 180, items: at(LETTER, 30, 40, 26, 16), truth: PARA },
  { name: 'small 13', kind: 'small', w: 520, h: 130, items: at(LETTER, 20, 30, 20, 13), truth: PARA },
  { name: 'small 11', kind: 'small', w: 460, h: 110, items: at(LETTER, 16, 26, 17, 11), truth: PARA },
  { name: 'small 9', kind: 'small', w: 380, h: 90, items: at(LETTER, 12, 20, 14, 9), truth: PARA },
  { name: 'small 10 grey', kind: 'small', w: 420, h: 100, ink: '#8a8a8a', items: at(HOUSE, 14, 24, 16, 10), truth: HOUSE.join(' ') },
  { name: 'code', kind: 'screen', w: 560, h: 170, font: MONO, items: at(CODE, 20, 30, 24, 15), truth: CODE.map((l) => l.trim()).join('\n') },
  // --- dark ---
  { name: 'dark', kind: 'dark', w: 640, h: 170, paper: '#1e1f24', ink: '#d5d7de', items: at(LETTER, 24, 36, 26, 15), truth: PARA },
  { name: 'dark small', kind: 'dark', w: 480, h: 120, paper: '#202124', ink: '#bdc1c6', items: at(HOUSE, 18, 28, 19, 12), truth: HOUSE.join(' ') },
  { name: 'dark faint', kind: 'dark', w: 640, h: 170, paper: '#1b1b1f', ink: '#4a4b52', items: at(LETTER, 24, 36, 26, 16), truth: PARA },
  { name: 'dark blue', kind: 'dark', w: 640, h: 170, paper: '#0b2545', ink: '#8da9c4', items: at(HOUSE, 24, 36, 26, 15), truth: HOUSE.join(' ') },
  { name: 'half dark', kind: 'dark', w: 900, h: 240, boxes: [[0, 0, 300, 240, '#22252c']], items: [...at(['Inbox', 'Drafts', 'Sent mail', 'Archive'], 30, 50, 44, 18, { ink: '#e4e6ea' }), ...at(['The meeting moves to Tuesday.', 'Bring the plans for the garden', 'and the list of open questions.'], 340, 50, 34, 18)], truth: 'Inbox\nDrafts\nSent mail\nArchive\n\nThe meeting moves to Tuesday. Bring the plans for the garden and the list of open questions.' },
  { name: 'chosen row', kind: 'dark', w: 600, h: 200, boxes: [[0, 78, 600, 36, '#0a5bd3']], items: [...at(['Holiday pictures', 'Tax return 2023', 'Letters to the landlord', 'Recipes'], 30, 60, 42, 18).map((t, i) => (i === 1 ? { ...t, ink: '#ffffff' } : t))], truth: 'Holiday pictures\nTax return 2023\nLetters to the landlord\nRecipes' },
  // --- faint ---
  { name: 'grey on white', kind: 'faint', w: 640, h: 170, ink: '#c4c4c4', items: at(LETTER, 24, 36, 26, 16), truth: PARA },
  { name: 'pencil', kind: 'faint', w: 1000, h: 320, paper: '#f4efe2', ink: '#d9d0bb', font: SERIF, noise: 6000, faint: 0.12, items: NOTE, truth: PARA },
  { name: 'white on yellow', kind: 'faint', w: 700, h: 190, paper: '#f2d64b', ink: '#fffbe6', items: at(HOUSE, 24, 40, 32, 20), truth: HOUSE.join(' ') },
  { name: 'faded receipt', kind: 'faint', w: 420, h: 420, paper: '#f3f1ee', ink: '#c9c4bf', font: MONO, items: rows(RECEIPT, [30, -390], 60, 46, 22), truth: table(RECEIPT) },
  // --- crooked ---
  { name: 'tilt 2', kind: 'crooked', w: 1000, h: 360, tilt: 2, items: NOTE, font: SERIF, truth: PARA },
  { name: 'tilt 5', kind: 'crooked', w: 1000, h: 400, tilt: 5, items: at(LETTER, 80, 140, 42, 28), font: SERIF, truth: PARA },
  { name: 'tilt -9', kind: 'crooked', w: 1000, h: 500, tilt: -9, items: at(LETTER, 80, 190, 42, 28), font: SANS, truth: PARA },
  { name: 'tilt 13', kind: 'crooked', w: 1040, h: 620, tilt: 13, items: at(HOUSE, 110, 250, 42, 27), font: SANS, truth: HOUSE.join(' ') },
  { name: 'crooked table', kind: 'crooked', w: 900, h: 440, tilt: 4, items: rows(HOURS, [90, 330, 500, 680], 110, 46, 24), truth: table(HOURS) },
  // --- photographed ---
  { name: 'shadow', kind: 'photo', w: 1000, h: 360, shadow: [0, 0.82], items: NOTE, font: SERIF, truth: PARA },
  { name: 'corner shadow', kind: 'photo', w: 1000, h: 360, shadow: [0.9, 0], noise: 5000, paper: '#efe9dc', items: NOTE, font: SANS, truth: PARA },
  { name: 'dim', kind: 'photo', w: 1000, h: 360, dim: 0.72, noise: 7000, ink: '#5b5650', paper: '#b9b2a4', items: NOTE, font: SERIF, truth: PARA },
  { name: 'shadow and tilt', kind: 'photo', w: 1000, h: 440, tilt: -4, shadow: [0.1, 0.8], noise: 6000, paper: '#e8e2d4', items: at(HOUSE, 80, 160, 42, 28), font: SERIF, truth: HOUSE.join(' ') },
  { name: 'noise', kind: 'photo', w: 1000, h: 320, noise: 26000, items: NOTE, font: SERIF, truth: PARA },
  { name: 'blurred', kind: 'photo', w: 1000, h: 320, blur: 1.8, items: NOTE, font: SANS, truth: PARA },
  { name: 'receipt photo', kind: 'photo', w: 520, h: 520, tilt: 3, shadow: [0.05, 0.75], noise: 2500, paper: '#eeeae2', font: MONO, items: rows(RECEIPT, [60, -440], 110, 46, 22), truth: table(RECEIPT) },
  // --- columns ---
  { name: 'two columns', kind: 'columns', w: 1000, h: 330, items: two(LEFT, RIGHT, [50, 530], 60, 42, 26), font: SERIF, truth: `${LEFT.join(' ')}\n\n${RIGHT.join(' ')}` },
  { name: 'narrow gap', kind: 'columns', w: 900, h: 320, items: two(LEFT, RIGHT, [40, 465], 60, 42, 28), font: SERIF, truth: `${LEFT.join(' ')}\n\n${RIGHT.join(' ')}` },
  { name: 'three columns', kind: 'columns', w: 1300, h: 420, items: [{ text: 'News from the harbour and the islands', x: 40, y: 70, size: 44 }, ...two(LEFT, RIGHT, [40, 460], 150, 40, 25), ...at(THIRD, 880, 150, 40, 25)], font: SERIF, truth: `News from the harbour and the islands\n\n${LEFT.join(' ')}\n\n${RIGHT.join(' ')}\n\n${THIRD.join(' ')}` },
  { name: 'uneven columns', kind: 'columns', w: 1000, h: 460, items: [...at([...LEFT, ...THIRD.slice(0, 3)], 50, 60, 40, 26), ...at(RIGHT, 530, 78, 47, 26)], font: SERIF, truth: `${[...LEFT, ...THIRD.slice(0, 3)].join(' ')}\n\n${RIGHT.join(' ')}` },
  { name: 'cut words', kind: 'columns', w: 1000, h: 330, items: two(['The museum shows the instru-', 'ments that were used for navi-', 'gation, long before anybody', 'thought of satellites. A well-', 'known sextant stands in the', 'middle of the first room.'], RIGHT, [50, 530], 60, 42, 27), font: SERIF, truth: `The museum shows the instruments that were used for navigation, long before anybody thought of satellites. A well-known sextant stands in the middle of the first room.\n\n${RIGHT.join(' ')}` },
  // --- tables, receipts, forms ---
  { name: 'timetable', kind: 'table', w: 900, h: 340, items: rows(HOURS, [50, 300, 480, 660], 60, 48, 24), truth: table(HOURS) },
  { name: 'numbers', kind: 'table', w: 900, h: 300, lined: { x: 40, y: 26, w: 820, h: 240, rows: 5, cols: [200, 330, 500, 680] }, items: rows(SALES, [50, -320, -490, -670, -850], 60, 48, 24), truth: table(SALES) },
  { name: 'parts list', kind: 'table', w: 1000, h: 380, items: [{ text: 'Order 4711 of the workshop', x: 50, y: 50, size: 34 }, ...rows(PARTS, [50, 220, 620, -940], 120, 48, 24), { text: 'Everything is on the shelf by the door from Tuesday on, please bring this list.', x: 50, y: 358, size: 22 }], truth: `Order 4711 of the workshop\n\n${table(PARTS)}\n\nEverything is on the shelf by the door from Tuesday on, please bring this list.` },
  { name: 'wrapped cells', kind: 'table', w: 1000, h: 330, items: [...rows([['Task', 'What to do', 'By'], ['Garden', 'Cut the hedge and carry the', 'Friday'], ['', 'branches to the yard'], ['Cellar', 'Sort the old paint', 'Sunday'], ['Roof', 'Clean the gutter, look for', 'Monday'], ['', 'broken tiles']], [50, 260, 760], 50, 0, 24).map((t) => ({ ...t, y: 0 }))].map((t) => t), rowsY: [50, 110, 142, 202, 262, 294], truth: table([['Task', 'What to do', 'By'], ['Garden', 'Cut the hedge and carry the branches to the yard', 'Friday'], ['Cellar', 'Sort the old paint', 'Sunday'], ['Roof', 'Clean the gutter, look for broken tiles', 'Monday']]) },
  { name: 'empty cells', kind: 'table', w: 900, h: 300, items: rows([['Name', 'Mon', 'Tue', 'Wed'], ['Anna', 'early', '', 'late'], ['Ben', '', 'late', 'early'], ['Chris', 'late', 'early', ''], ['Dora', '', '', 'early']], [50, 300, 480, 660], 60, 48, 24), truth: table([['Name', 'Mon', 'Tue', 'Wed'], ['Anna', 'early', '', 'late'], ['Ben', '', 'late', 'early'], ['Chris', 'late', 'early'], ['Dora', '', '', 'early']]) },
  { name: 'receipt', kind: 'table', w: 420, h: 520, font: MONO, items: [{ text: 'CORNER SHOP', x: 120, y: 50, size: 26 }, { text: '12 March 2024  14:05', x: 80, y: 86, size: 18 }, ...rows(RECEIPT, [30, -390], 140, 44, 20), { text: 'Thank you for your visit', x: 70, y: 470, size: 18 }], truth: `CORNER SHOP\n\n12 March 2024 14:05\n\n${table(RECEIPT)}\n\nThank you for your visit` },
  { name: 'invoice', kind: 'table', w: 1200, h: 760, items: [{ text: 'Invoice', x: 60, y: 80, size: 44 }, ...at(['Harbour Tools Ltd', '14 Quay Street', 'Bristol BS1 4DJ'], 60, 140, 34, 22), ...rows([['Invoice no.', 'RE-2024-0117'], ['Date', '03/02/2024'], ['Due', '17/02/2024']], [760, 940], 140, 34, 22), ...rows(PARTS, [60, 230, 720, -1130], 330, 46, 24), ...rows([['Total', '$65.27']], [720, -1130], 590, 46, 28), { text: 'Please pay within fourteen days to the account below. Thank you for your order.', x: 60, y: 690, size: 22 }], truth: `Invoice\n\nHarbour Tools Ltd\n14 Quay Street\nBristol BS1 4DJ\n\n${table([['Invoice no.', 'RE-2024-0117'], ['Date', '03/02/2024'], ['Due', '17/02/2024']])}\n\n${table(PARTS)}\n\nTotal\t$65.27\n\nPlease pay within fourteen days to the account below. Thank you for your order.` },
  { name: 'form', kind: 'table', w: 900, h: 320, items: rows([['First name', 'Anna'], ['Last name', 'Berger'], ['Date of birth', '14/05/1987'], ['Customer number', '40018872'], ['E-mail', 'anna.berger@example.com']], [60, 420], 60, 52, 24), truth: table([['First name', 'Anna'], ['Last name', 'Berger'], ['Date of birth', '14/05/1987'], ['Customer number', '40018872'], ['E-mail', 'anna.berger@example.com']]) },
  // --- lists and headings ---
  { name: 'bullets', kind: 'list', w: 900, h: 340, items: [{ text: 'What to bring', x: 60, y: 60, size: 36 }, ...at(['• A warm coat, because the wind on deck is cold even in', '   the middle of summer', '• Something to eat', '• Your ticket and a photo'], 80, 120, 42, 24)], truth: 'What to bring\n\n• A warm coat, because the wind on deck is cold even in the middle of summer\n\n• Something to eat\n\n• Your ticket and a photo' },
  { name: 'numbered', kind: 'list', w: 900, h: 300, items: at(['1. Switch the machine off', '2. Wait until the red light is out', '3. Open the lid and take the filter out', '4. Rinse it under warm water', '5. Put everything back'], 60, 60, 46, 25), truth: '1. Switch the machine off\n\n2. Wait until the red light is out\n\n3. Open the lid and take the filter out\n\n4. Rinse it under warm water\n\n5. Put everything back' },
  { name: 'headings', kind: 'list', w: 1000, h: 620, font: SERIF, items: [{ text: 'Rivers and deltas', x: 60, y: 70, size: 46 }, ...at(LETTER.slice(0, 3), 60, 140, 40, 26), { text: 'How a delta grows', x: 60, y: 310, size: 36 }, ...at(HOUSE, 60, 370, 40, 26)], truth: `Rivers and deltas\n\n${LETTER.slice(0, 3).join(' ')}\n\nHow a delta grows\n\n${HOUSE.join(' ')}` },
  // --- windows ---
  { name: 'settings', kind: 'screen', w: 560, h: 260, items: rows(SETTINGS, [30, 380], 40, 44, 15), truth: table(SETTINGS) },
  { name: 'error box', kind: 'screen', w: 460, h: 170, paper: '#ffffff', boxes: [[0, 0, 460, 30, '#f0f0f0'], [300, 120, 130, 32, '#e1e1e1']], items: [{ text: 'Setup', x: 12, y: 20, size: 12 }, ...at(['The file could not be copied, because the disk is full.', 'Error code: 0x80070070'], 24, 66, 22, 13), { text: 'Try again', x: 338, y: 141, size: 13 }], truth: 'Setup\n\nThe file could not be copied, because the disk is full.\nError code: 0x80070070\n\nTry again' },
  { name: 'full screen', kind: 'screen', w: 1920, h: 1080, paper: '#e9edf2', boxes: [[60, 60, 860, 900, '#ffffff'], [960, 60, 900, 420, '#1f2228'], [960, 520, 900, 440, '#ffffff'], [0, 1030, 1920, 50, '#d5dbe3']], items: [...at([...LETTER, ...HOUSE], 90, 120, 26, 15), ...at(CODE, 990, 120, 24, 14, { ink: '#cfd3da', font: MONO }), ...rows(HOURS, [990, 1200, 1340, 1500], 580, 34, 15)], truth: `${PARA}\n${HOUSE.join(' ')}\n\n${CODE.map((l) => l.trim()).join('\n')}\n\n${table(HOURS)}` },
  // --- what only one reading makes sense of ---
  { name: 'bank', kind: 'data', w: 760, h: 330, items: at(BANK, 40, 60, 46, 24), truth: BANK.join('\n') },
  { name: 'bank small', kind: 'data', w: 330, h: 140, items: at(BANK, 12, 22, 20, 10.5), truth: BANK.join('\n') },
  { name: 'card', kind: 'data', w: 560, h: 300, paper: '#f7f5f0', items: [{ text: 'Mia Oldenburg', x: 40, y: 80, size: 32 }, { text: 'Garden design', x: 40, y: 114, size: 20 }, ...at(['+44 20 7946 0958', 'mia@oldenburg-gardens.co.uk', 'www.oldenburg-gardens.co.uk'], 40, 180, 32, 18)], truth: 'Mia Oldenburg\n\nGarden design\n\n+44 20 7946 0958\nmia@oldenburg-gardens.co.uk\nwww.oldenburg-gardens.co.uk' },
  { name: 'german', kind: 'data', lang: 'de', w: 1000, h: 280, font: SERIF, items: at(['Sehr geehrte Frau Müller, die Heizung wird am Donnerstag', 'geprüft. Bitte sorgen Sie dafür, dass jemand zu Hause ist,', 'und räumen Sie die Möbel vor den Heizkörpern beiseite.'], 60, 80, 46, 27), truth: 'Sehr geehrte Frau Müller, die Heizung wird am Donnerstag geprüft. Bitte sorgen Sie dafür, dass jemand zu Hause ist, und räumen Sie die Möbel vor den Heizkörpern beiseite.' },
];
for (const p of PICTURES) {
  p.font ||= SANS;
  // Rows that are not equally far apart.
  if (p.rowsY) p.items = p.items.map((t, i, all) => ({ ...t, y: p.rowsY[all.slice(0, i + 1).filter((o, k) => k && o.x <= all[k - 1].x).length] }));
}

/** Runs in a page. @returns the picture as a PNG or JPEG, in numbers */
const draw = async (o) => {
  const c = new OffscreenCanvas(o.w, o.h), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = o.paper || '#fdfdfb';
  g.fillRect(0, 0, o.w, o.h);
  if (o.tilt) g.translate(o.w / 2, o.h / 2), g.rotate((o.tilt * Math.PI) / 180), g.translate(-o.w / 2, -o.h / 2);
  for (const [x, y, w, h, ink] of o.boxes || []) (g.fillStyle = ink), g.fillRect(x, y, w, h);
  if (o.lined) {
    const l = o.lined;
    g.strokeStyle = '#777';
    for (let i = 0; i <= l.rows; i++) g.strokeRect(l.x, l.y + (i * l.h) / l.rows, l.w, 0);
    for (const x of [l.x, ...l.cols, l.x + l.w]) g.strokeRect(x, l.y, 0, l.h);
  }
  for (const t of o.items) {
    g.font = `${t.size}px ${t.font || o.font}`;
    g.fillStyle = t.ink || o.ink || '#23222a';
    g.textAlign = t.right ? 'right' : 'left';
    g.fillText(t.text, t.x, t.y);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (o.shadow) {
    const f = g.createLinearGradient(0, 0, o.w, o.h * 0.6);
    f.addColorStop(0.1, `rgba(12,10,18,${o.shadow[0]})`);
    f.addColorStop(0.55, `rgba(12,10,18,${(o.shadow[0] + o.shadow[1]) / 3})`);
    f.addColorStop(0.95, `rgba(12,10,18,${o.shadow[1]})`);
    g.fillStyle = f;
    g.fillRect(0, 0, o.w, o.h);
  }
  if (o.dim) (g.fillStyle = `rgba(0,0,0,${o.dim})`), g.fillRect(0, 0, o.w, o.h);
  if (o.noise) {
    let n = 7;
    for (let i = 0; i < o.noise; i++) {
      n = (n * 48271) % 2147483647;
      g.fillStyle = `rgba(${n % 2 ? '30,30,30' : '225,225,225'},${((n % 30) / 100) * (o.faint ? o.faint * 3 : 1)})`;
      g.fillRect(n % o.w, (n >> 7) % o.h, 1.6, 1.6);
    }
  }
  let out = c;
  if (o.blur) {
    out = new OffscreenCanvas(o.w, o.h);
    const b = out.getContext('2d');
    b.filter = `blur(${o.blur}px)`;
    b.drawImage(c, 0, 0);
  }
  const bytes = new Uint8Array(await (await out.convertToBlob({ type: o.type || 'image/png', quality: 0.85 })).arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
};

// --- a reader that makes no mistake, for what comes after it ------------------------------------
const WIDTH = (c) => (/[ijl'|]/.test(c) ? 0.222 : /[ tfI.,:;!/•()-]/.test(c) ? 0.29 : c === 'r' ? 0.333 : /[mM@W]/.test(c) ? 0.86 : /[w\p{Lu}]/u.test(c) ? 0.7 : 0.545);
/** @param joined whether what stands at one height is told as one line, over the gap between two columns as well */
function perfect(p, { joined = true } = {}) {
  const lines = new Map(), a = ((p.tilt || 0) * Math.PI) / 180;
  p.items.forEach((t, i) => {
    const mono = /mono/i.test(t.font || p.font), wide = (s) => [...s].reduce((n, c) => n + (mono ? 0.6 : WIDTH(c)), 0) * t.size;
    let x = t.right ? t.x - wide(t.text) : t.x;
    const key = joined ? Math.round(t.y) : i, line = lines.get(key) || lines.set(key, []).get(key);
    for (const s of t.text.split(/( +)/)) {
      const w = wide(s);
      if (s.trim()) {
        // Letters without anything above or below the line are lower, as a reader measures them.
        const up = /[\p{Lu}\p{N}bdfhijklt|$%&()/•]/u.test(s) ? 0.72 : 0.53, down = /[gjpqy,;()/@$]/.test(s) ? 0.21 : 0, h = (up + down) * t.size;
        const cx = x + w / 2 - p.w / 2, cy = t.y - up * t.size + h / 2 - p.h / 2;
        line.push({ x: cx * Math.cos(a) - cy * Math.sin(a) + p.w / 2 - w / 2, y: cx * Math.sin(a) + cy * Math.cos(a) + p.h / 2 - h / 2, w, h, text: s });
      }
      x += w;
    }
  });
  return { w: p.w, h: p.h, angle: 0, lang: p.lang === 'de' ? 'de-DE' : 'en-US', pages: 1, lines: [...lines.values()].map((l) => l.sort((m, n) => m.x - n.x)) };
}

// --- how well it was read ------------------------------------------------------------------------
const flat = (t) => t.normalize('NFC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\S\n\t]+/g, ' ').trim();
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const now = [i];
    for (let j = 1; j <= b.length; j++) now[j] = Math.min(now[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = now;
  }
  return row[b.length];
}
/**
 * @returns { chars } the share of letters that are wrong, in the order of the page, { words } the share of words that were not read,
 *   wherever they stand, { order } of the words that were read, the share that stands in the right order, { shape } whether the
 *   lines, paragraphs and cells are those of the page
 */
function score(got, truth) {
  const g = flat(got), t = flat(truth), one = (s) => s.replace(/\s+/g, ' ');
  const chars = Math.min(1, distance(one(g), one(t)) / one(t).length);
  const gw = one(g).split(' ').filter(Boolean), tw = one(t).split(' '), left = new Map();
  for (const w of gw) left.set(w, (left.get(w) || 0) + 1);
  let hits = 0;
  for (const w of tw) if (left.get(w)) left.set(w, left.get(w) - 1), hits++;
  let row = Array(gw.length + 1).fill(0);
  for (const w of tw) {
    const now = [0];
    for (let j = 1; j <= gw.length; j++) now[j] = gw[j - 1] === w ? row[j - 1] + 1 : Math.max(row[j], now[j - 1]);
    row = now;
  }
  const marks = (s) => s.replace(/[^\n\t]+/g, 'x').replace(/\n{2,}/g, 'P');
  return { chars, words: 1 - hits / tw.length, order: hits ? Math.min(1, row[gw.length] / hits) : 0, shape: marks(g) === marks(t) };
}

module.exports = { PICTURES, draw, perfect, score, flat, table };
