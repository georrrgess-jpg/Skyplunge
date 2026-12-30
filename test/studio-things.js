'use strict';
// Made-up things of every kind for the page "Studio": what a model, a beat, a poster or a deck might look like, drawn here so
// that no real program is needed. Used by studio-ui.js, and to look at the page by hand.
const paint = (inside, w = 1280, h = 800, back = '#20242e') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${back}"/>${inside}</svg>`;
const poly = (points, fill) => `<polygon points="${points}" fill="${fill}" stroke="${fill}" stroke-width="1"/>`;

/** A fox in facets on a stump. @param v 1 to 3: with each version the light, the ears and the tail get better */
function fox(v = 3) {
  const warm = v > 1, c = v === 1 ? ['#b9775a', '#a86a50', '#956047', '#c98b6f', '#d9c6b6'] : ['#f58b3c', '#dd6a24', '#b84f18', '#ffab62', '#fff1df'];
  const sky = v === 1 ? '<rect width="1280" height="800" fill="#8b8f96"/>' : v === 2 ? '<defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#46607a"/><stop offset="1" stop-color="#c9a98a"/></linearGradient></defs><rect width="1280" height="800" fill="url(#s)"/>'
    : '<defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#1d3557"/><stop offset=".55" stop-color="#5b7ba6"/><stop offset="1" stop-color="#f6b98a"/></linearGradient><radialGradient id="g"><stop stop-color="#ffe2b8" stop-opacity=".9"/><stop offset="1" stop-color="#ffe2b8" stop-opacity="0"/></radialGradient></defs><rect width="1280" height="800" fill="url(#s)"/><circle cx="960" cy="470" r="300" fill="url(#g)"/>';
  const hills = v > 1 ? poly('0,560 210,430 380,520 620,410 860,530 1040,440 1280,560 1280,800 0,800', v === 2 ? '#54706a' : '#2f5d62') + poly('0,640 330,540 700,620 1000,550 1280,640 1280,800 0,800', v === 2 ? '#48625a' : '#23484c') : poly('0,610 1280,610 1280,800 0,800', '#7a7e85');
  const tree = (x, y, s) => poly(`${x},${y - 150 * s} ${x - 52 * s},${y} ${x},${y}`, '#2e7d5b') + poly(`${x},${y - 150 * s} ${x + 52 * s},${y} ${x},${y}`, '#1f5e46');
  const trees = v === 3 ? tree(170, 600, 1.4) + tree(290, 625, 1) + tree(1120, 610, 1.5) + tree(1010, 632, 0.9) : '';
  const tail = v === 1 ? poly('760,600 850,560 830,630', c[1]) : poly('770,610 880,560 960,430 990,520 930,620 820,660', c[1]) + poly('880,560 960,430 930,560', c[0]) + (v === 3 ? poly('960,430 1010,380 990,520', c[4]) + poly('960,430 1010,380 935,420', '#ffffff') : '');
  const ear = v === 1 ? 34 : 92;
  return paint(`${sky}${hills}${trees}
    ${poly('430,690 850,690 890,760 390,760', '#6d4a34')}${poly('430,690 850,690 800,655 480,655', v === 3 ? '#c89a6a' : '#8a674b')}${v === 3 ? '<ellipse cx="640" cy="673" rx="110" ry="10" fill="none" stroke="#a87a4e" stroke-width="4"/>' : ''}
    ${tail}
    ${poly('560,660 540,520 640,440 640,670', c[0])}${poly('640,440 760,520 780,660 640,670', c[1])}${poly('590,660 640,520 690,660', c[4])}
    ${poly(`520,300 ${540},${300 - ear} 610,270`, c[2])}${poly(`760,300 ${740},${300 - ear} 670,270`, c[2])}${warm ? poly('538,290 545,232 590,272', '#4a2a1c') + poly('742,290 735,232 690,272', '#4a2a1c') : ''}
    ${poly('520,300 640,250 640,400 550,390', c[0])}${poly('760,300 640,250 640,400 730,390', c[1])}${poly('520,300 610,270 640,250 640,330', c[3])}
    ${poly('550,390 640,400 640,470 600,440', c[4])}${poly('730,390 640,400 640,470 680,440', '#efdcc6')}${poly('618,452 662,452 640,478', '#231a18')}
    <circle cx="588" cy="352" r="11" fill="#1c1412"/><circle cx="692" cy="352" r="11" fill="#1c1412"/>${warm ? '<circle cx="592" cy="348" r="3.500" fill="#fff"/><circle cx="696" cy="348" r="3.500" fill="#fff"/>' : ''}`);
}
function lighthouse() {
  return paint(`<defs><linearGradient id="n" x2="0" y2="1"><stop stop-color="#0c1536"/><stop offset="1" stop-color="#35508c"/></linearGradient><linearGradient id="b"><stop stop-color="#ffe9a8" stop-opacity=".85"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></linearGradient></defs><rect width="1280" height="800" fill="url(#n)"/>
    ${Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 397) % 1280}" cy="${(i * 211) % 420}" r="${1 + (i % 3) * 0.6}" fill="#fff" opacity="${0.3 + (i % 5) * 0.13}"/>`).join('')}
    <polygon points="660,250 1280,60 1280,330" fill="url(#b)"/><rect y="600" width="1280" height="200" fill="#16264f"/><path d="M0 640q80-16 160 0t160 0 160 0 160 0 160 0 160 0 160 0 160 0" fill="none" stroke="#5d7fc4" stroke-width="5" opacity=".6"/>
    ${poly('330,640 480,540 640,520 860,560 960,640 900,700 420,700', '#3f7f5c')}${poly('330,640 420,700 900,700 960,640 860,660 480,664', '#8d6b4c')}${poly('480,540 640,520 660,600 520,612', '#55a072')}
    ${poly('600,560 625,300 695,300 720,560', '#f4efe6')}${poly('660,560 660,300 695,300 720,560', '#cfc6ba')}${poly('618,380 702,380 707,430 613,430', '#d9483b')}${poly('607,490 713,490 718,540 602,540', '#d9483b')}
    ${poly('612,300 708,300 700,284 620,284', '#2b2f3a')}<rect x="630" y="232" width="60" height="52" fill="#ffe9a8"/>${poly('620,232 700,232 660,196', '#d9483b')}`);
}
function poster(v = 2) {
  const sun = Array.from({ length: 9 }, (_, i) => `<rect x="180" y="${430 + i * 24}" width="540" height="${4 + i * 1.7}" fill="#2a1048"/>`).join('');
  return paint(`<defs><linearGradient id="p" x2="0" y2="1"><stop stop-color="#1a0b3b"/><stop offset=".6" stop-color="#7b2a84"/><stop offset="1" stop-color="#ff8a5c"/></linearGradient><linearGradient id="u" x2="0" y2="1"><stop stop-color="#ffe08a"/><stop offset="1" stop-color="#ff5e7e"/></linearGradient></defs><rect width="900" height="1200" fill="url(#p)"/><circle cx="450" cy="450" r="235" fill="url(#u)"/>${v > 1 ? sun : ''}
    <rect y="690" width="900" height="510" fill="#190a33"/>${Array.from({ length: 13 }, (_, i) => `<path d="M450 690L${-600 + i * 175} 1200" stroke="#ff6ec7" stroke-width="2.500" opacity=".7"/>`).join('')}${Array.from({ length: 8 }, (_, i) => `<path d="M0 ${690 + i * i * 8.5}H900" stroke="#ff6ec7" stroke-width="2.500" opacity=".7"/>`).join('')}
    <text x="450" y="180" text-anchor="middle" font-family="Arial" font-weight="900" font-size="104" fill="#fff" letter-spacing="8">SUMMER</text><text x="450" y="930" text-anchor="middle" font-family="Arial" font-weight="900" font-size="74" fill="#ffe08a">STREET PARTY</text><text x="450" y="1000" text-anchor="middle" font-family="Arial" font-size="36" fill="#fff">Saturday, July 18  ·  from 4 PM</text>`, 900, 1200);
}
const COLORS = ['#e8563f', '#f1a33b', '#3a7bd5'];
/** One slide of a deck. */
function slide(n = 0) {
  const parts = [`<rect width="1280" height="720" fill="#2b1512"/>${poly('420,720 640,300 700,300 960,720', '#5b2b20')}${poly('640,300 700,300 730,360 610,360', '#ff7a3c')}<path d="M655 300q-30-90 10-150t0-130" stroke="#8d6f66" stroke-width="46" fill="none" opacity=".5" stroke-linecap="round"/><text x="90" y="560" font-family="Georgia" font-size="92" fill="#fff">How volcanoes work</text><text x="94" y="620" font-family="Arial" font-size="32" fill="#f3b79c">Geography, grade 9</text>`,
    `<rect width="1280" height="720" fill="#fbf7f2"/><text x="80" y="120" font-family="Georgia" font-size="58" fill="#2b1512">Three kinds of volcanoes</text>${['Shield', 'Cinder cone', 'Stratovolcano'].map((name, i) => `${poly(`${90 + i * 390},480 ${250 + i * 390},${400 - i * 80} ${410 + i * 390},480`, COLORS[i])}<text x="${250 + i * 390}" y="550" text-anchor="middle" font-family="Arial" font-weight="700" font-size="32" fill="#2b1512">${name}</text><text x="${250 + i * 390}" y="592" text-anchor="middle" font-family="Arial" font-size="24" fill="#7a5c50">${['wide and gentle', 'small and steep', 'tall and layered'][i]}</text>`).join('')}`,
    `<rect width="1280" height="720" fill="#fbf7f2"/><text x="80" y="120" font-family="Georgia" font-size="58" fill="#2b1512">Eruptions since 1980</text>${[210, 330, 260, 410, 380].map((x, i) => `<rect x="${150 + i * 205}" y="${600 - x}" width="120" height="${x}" rx="8" fill="${i === 3 ? '#e8563f' : '#e9cbb9'}"/><text x="${210 + i * 205}" y="645" text-anchor="middle" font-family="Arial" font-size="26" fill="#7a5c50">${1980 + i * 10}s</text>`).join('')}`];
  return paint(parts[n % 3], 1280, 720);
}
function circuit() {
  const holes = Array.from({ length: 30 * 10 }, (_, i) => `<circle cx="${300 + (i % 30) * 24}" cy="${270 + Math.floor(i / 30) * 24 + (i >= 150 ? 36 : 0)}" r="3.500" fill="#b9b4a8"/>`).join('');
  return paint(`<rect x="260" y="210" width="780" height="380" rx="16" fill="#f3efe4"/>${holes}<rect x="60" y="470" width="150" height="230" rx="10" fill="#00838f"/><rect x="92" y="440" width="56" height="50" fill="#c8ccd2"/><path d="M210 520C260 520 250 294 300 294M210 560C300 640 520 640 540 502M210 600C340 700 800 690 828 502" fill="none" stroke-width="7" stroke="#e0483e" stroke-linecap="round"/><path d="M210 640C420 740 990 720 996 460" fill="none" stroke-width="7" stroke="#22262e" stroke-linecap="round"/>
    ${COLORS.map((c, i) => `<path d="M${540 + i * 144} 380v-80a34 34 0 0 1 68 0v80z" fill="${c}" opacity=".92"/><circle cx="${574 + i * 144}" cy="${300}" r="62" fill="${c}" opacity=".18"/><rect x="${540 + i * 144}" y="420" width="68" height="20" rx="8" fill="#d8b98a"/><path d="M${552 + i * 144} 420v20M${566 + i * 144} 420v20M${580 + i * 144} 420v20" stroke="#7a4a2a" stroke-width="5"/>`).join('')}`, 1280, 800, '#e9edf0');
}
function chart() {
  const wave = (a, d, y) => Array.from({ length: 121 }, (_, i) => `${i ? 'L' : 'M'}${140 + i * 9} ${(y + Math.sin(i / 6) * a * Math.exp(-i / d)).toFixed(1)}`).join('');
  return paint(`<text x="140" y="90" font-family="Arial" font-weight="700" font-size="36" fill="#222">Swing of a pendulum with friction</text><path d="M140 130V690H1230" stroke="#333" stroke-width="3" fill="none"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M140 ${170 + i * 120}H1230" stroke="#ddd" stroke-width="2"/>`).join('')}<path d="${wave(220, 60, 410)}" fill="none" stroke="#3a7bd5" stroke-width="7"/><path d="${wave(220, 25, 410)}" fill="none" stroke="#e8563f" stroke-width="7"/><text x="960" y="215" font-family="Arial" font-size="30" fill="#3a7bd5">in air</text><text x="960" y="255" font-family="Arial" font-size="30" fill="#e8563f">in water</text>`, 1280, 800, '#ffffff');
}
function paperPage() {
  const line = (y, w = 640) => `<rect x="130" y="${y}" width="${w}" height="9" rx="4" fill="#c9c9cf"/>`;
  return paint(`<text x="450" y="150" text-anchor="middle" font-family="Georgia" font-size="46" fill="#1c1c20">Free Fall and Air Drag</text><text x="450" y="200" text-anchor="middle" font-family="Georgia" font-style="italic" font-size="24" fill="#666">Lab report, Physics 1</text>${[270, 294, 318, 342].map((y, i) => line(y, i === 3 ? 380 : 640)).join('')}<text x="450" y="440" text-anchor="middle" font-family="Georgia" font-style="italic" font-size="44" fill="#1c1c20">h = ½ g t²</text>${[500, 524, 548].map((y) => line(y)).join('')}<rect x="130" y="600" width="640" height="290" fill="none" stroke="#999" stroke-width="2"/><path d="M160 860Q420 850 740 630" fill="none" stroke="#3a7bd5" stroke-width="6"/>${[930, 954, 978, 1002, 1026].map((y, i) => line(y, i === 4 ? 460 : 640)).join('')}`, 900, 1165, '#ffffff');
}
const logo = () => paint(`<circle cx="500" cy="330" r="190" fill="#e8a24a"/><path d="M350 330a150 150 0 0 1 300 0z" fill="#fff4df"/><path d="M392 268l42 50M470 236l28 74M560 246l10 66" stroke="#c57a26" stroke-width="16" stroke-linecap="round"/><text x="500" y="650" text-anchor="middle" font-family="Georgia" font-size="120" fill="#5a3a1a">Crumb</text>`, 1000, 800, '#fbeedb');

/** Ten seconds of a small beat, as a real file. */
function beat(seconds = 10, rate = 22050) {
  const n = seconds * rate, data = Buffer.alloc(44 + n * 2), step = 60 / 84 / 2;
  data.write('RIFF', 0); data.writeUInt32LE(36 + n * 2, 4); data.write('WAVEfmt ', 8); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(rate, 24); data.writeUInt32LE(rate * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(n * 2, 40);
  const notes = [220, 261.6, 329.6, 392, 349.2, 329.6, 261.6, 196];
  for (let i = 0; i < n; i++) {
    const t = i / rate, k = Math.floor(t / step), into = t - k * step, kick = k % 4 === 0 ? Math.sin(2 * Math.PI * (48 + 90 * Math.exp(-into * 30)) * into) * Math.exp(-into * 9) : 0;
    const hat = k % 2 ? (((i * 16807) % 2147483647) / 1073741823 - 1) * Math.exp(-into * 60) * 0.25 : 0, tone = Math.sin(2 * Math.PI * notes[k % 8] * t) * Math.exp(-into * 4) * 0.32 * Math.min(1, t / 3);
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, kick * 0.7 + hat + tone)) * 30000 * Math.min(1, (seconds - t) * 2)), 44 + i * 2);
  }
  return data;
}
/** Turns drawings into png files. @param browser of Playwright */
async function png(browser, svg, file) {
  const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(svg), page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) } });
  await page.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`);
  await page.screenshot({ path: file });
  await page.close();
  return file;
}
module.exports = { fox, lighthouse, poster, slide, circuit, chart, paperPage, logo, beat, png };
