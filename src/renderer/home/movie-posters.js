// The posters of Movie night: one drawing for every kind of film, each in three colorings, so that three comedies in a row are
// not the same picture three times. They stand where the film list has no picture of the film itself. Everything is drawn here;
// nothing is loaded. A drawing leaves one end free, `at`, for the title, which the page sets in real letters in the color `ink`.

const W = 240, H = 360;
let serial = 0;

/** The same numbers for the same seed, so that a film keeps its stars. */
function dice(seed) {
  let n = (seed * 2654435761) >>> 0 || 1;
  return (from = 0, to = 1) => { n ^= n << 13; n >>>= 0; n ^= n >>> 17; n ^= n << 5; n >>>= 0; return from + (n / 4294967296) * (to - from); };
}
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const r1 = (n) => Math.round(n * 10) / 10;

/** What a drawing works with: gradients that belong to it alone, and a few things that several need. */
function easel(seed) {
  const key = `mp${++serial}`, defs = [], any = dice(seed);
  let n = 0;
  const stops = (list) => list.map(([at, color, alpha = 1]) => `<stop offset="${at}" stop-color="${color}"${alpha < 1 ? ` stop-opacity="${alpha}"` : ''}/>`).join('');
  const named = (make) => { const id = `${key}-${n++}`; defs.push(make(id)); return `url(#${id})`; };
  return {
    any, defs,
    down: (...list) => named((id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(list)}</linearGradient>`),
    along: (x1, y1, x2, y2, ...list) => named((id) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`),
    glow: (cx, cy, r, ...list) => named((id) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">${stops(list)}</radialGradient>`),
    clip: (shape) => named((id) => `<clipPath id="${id}">${shape}</clipPath>`),
    sky: (fill) => `<rect width="${W}" height="${H}" fill="${fill}"/>`,
    stars: (count, y0, y1, color = '#fff') => many(count, (i) => {
      const x = r1(any(6, W - 6)), y = r1(any(y0, y1)), s = any(0.5, 1.5);
      return i % 9 === 4 ? `<path d="M${x} ${r1(y - 5)}q.6 4.400 5 5q-4.400.6-5 5q-.6-4.400-5-5q4.400-.6 5-5Z" fill="${color}"/>` : `<circle cx="${x}" cy="${y}" r="${r1(s)}" fill="${color}" opacity="${r1(any(0.45, 1))}"/>`;
    }),
    /** A row of hills from side to side. */
    hills: (points, fill) => `<path d="M-4 ${H + 4}V${points[0][1]}${points.slice(1).map(([x, y], i) => { const [px, py] = points[i], m = (px + x) / 2; return `C${m} ${py} ${m} ${y} ${x} ${y}`; }).join('')}V${H + 4}Z" fill="${fill}"/>`,
    pine: (x, y, s, fill) => `<path d="M${x} ${r1(y - 40 * s)}l${r1(9 * s)} ${r1(15 * s)}h${r1(-4 * s)}l${r1(8 * s)} ${r1(13 * s)}h${r1(-5 * s)}l${r1(8 * s)} ${r1(14 * s)}h${r1(-32 * s)}l${r1(8 * s)} ${r1(-14 * s)}h${r1(-5 * s)}l${r1(8 * s)} ${r1(-13 * s)}h${r1(-4 * s)}Z" fill="${fill}"/>`,
    bird: (x, y, s, color) => `<path d="M${x - 9 * s} ${y - 3 * s}q${5 * s} ${-4 * s} ${9 * s} ${3 * s}q${4 * s} ${-7 * s} ${9 * s} ${-3 * s}" fill="none" stroke="${color}" stroke-width="${1.6 * s}" stroke-linecap="round"/>`,
  };
}

const DRAW = {
  comedy(e, v) {
    const [warm, ray, red, dark, skin] = [['#ffc53d', '#ffd871', '#f2542d', '#2b1740', '#ff9f7c'], ['#49c5b6', '#74dacb', '#ff5d73', '#17274a', '#ffb58f'], ['#ff7e6b', '#ff9b84', '#ffd447', '#3a1033', '#ffc09c']][v];
    const rays = many(12, (i) => { const a = (i * Math.PI) / 6, b = a + Math.PI / 12, p = (t) => `${r1(120 + 340 * Math.cos(t))} ${r1(146 + 340 * Math.sin(t))}`; return `<path d="M120 146L${p(a)}L${p(b)}Z" fill="${ray}"/>`; });
    const paper = many(26, (i) => { const x = r1(e.any(8, 232)), y = r1(e.any(10, 238)); return Math.hypot(x - 120, y - 140) < 92 ? '' : `<rect x="${x}" y="${y}" width="${i % 3 ? 5 : 8}" height="${i % 3 ? 9 : 4}" rx="1.500" fill="${[red, '#fff7df', dark][i % 3]}" transform="rotate(${Math.round(e.any(0, 180))} ${x} ${y})"/>`; });
    const eye = (x) => `<circle cx="${x}" cy="149" r="26" fill="#fffaf0" stroke="${dark}" stroke-width="8"/><circle cx="${x + 7}" cy="154" r="9" fill="${dark}"/><circle cx="${x + 10}" cy="150" r="3" fill="#fff"/>`;
    return { at: 'bottom', ink: dark, art: `${e.sky(warm)}${rays}<circle cx="120" cy="146" r="98" fill="#fff" opacity=".22"/>${paper}
      <path d="M158 62c10-14 6-30 20-38" fill="none" stroke="#3f8f4f" stroke-width="3.500" stroke-linecap="round"/><g transform="translate(180 22)">${many(6, (i) => `<ellipse cy="-9" rx="5.500" ry="8" fill="#fffaf0" transform="rotate(${i * 60})"/>`)}<circle r="5.500" fill="${red}"/></g>
      <path d="M72 108C70 66 88 42 120 42s50 24 48 66Z" fill="${dark}"/><path d="M71 94q49 13 98 0v15q-49 13-98 0Z" fill="${red}"/><path d="M86 66q8-14 24-16" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="5" stroke-linecap="round"/><path d="M38 110q82 26 164 0q-4 18-82 18t-82-18Z" fill="${dark}"/>
      ${eye(90)}${eye(150)}<path d="M116 146q4-5 8 0" fill="none" stroke="${dark}" stroke-width="7" stroke-linecap="round"/>
      <path d="M120 152c-5 20-22 26-20 42c2 13 38 13 40 0c2-16-15-22-20-42Z" fill="${skin}"/><path d="M108 186q-3 8 4 12" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round"/>
      <path d="M120 202c-16-9-44-4-66 20c-4 5 1 8 6 7c20-4 46 6 60-10c14 16 40 6 60 10c5 1 10-2 6-7c-22-24-50-29-66-20Z" fill="${dark}"/>` };
  },

  space(e, v) {
    const [top, mid, low, planet, shade, band, hull] = [['#0b0f33', '#2c1d62', '#8b3f86', '#ff9f68', '#a4326b', '#ffc690', '#ff5d4d'], ['#04212f', '#0b4a5c', '#2f8f8b', '#ffd27a', '#c4552f', '#ffe7b0', '#ff7a45'], ['#1b0a2e', '#5a1746', '#d1495b', '#9ad7d3', '#2e5f8a', '#d2f3ea', '#ffc857']][v];
    const body = e.clip('<circle cx="172" cy="292" r="104"/>');
    const ring = (half) => `<g clip-path="${e.clip(half ? '<path d="M-60 292L300 176V420H-60Z"/>' : '<path d="M-60 292L300 176V0H-60Z"/>')}"><g transform="rotate(-18 172 292)"><ellipse cx="172" cy="292" rx="176" ry="34" fill="none" stroke="${band}" stroke-width="13" opacity=".9"/><ellipse cx="172" cy="292" rx="156" ry="28" fill="none" stroke="${planet}" stroke-width="5" opacity=".8"/></g></g>`;
    return { at: 'top', ink: '#fff4dc', art: `${e.sky(e.down([0, top], [0.55, mid], [1, low]))}${e.stars(64, 6, 300)}
      <circle cx="204" cy="136" r="15" fill="#f6ead0"/><circle cx="199" cy="132" r="3.500" fill="#d8c7a6"/><circle cx="209" cy="141" r="2.500" fill="#d8c7a6"/>
      ${ring(false)}<circle cx="172" cy="292" r="104" fill="${e.glow(138, 238, 160, [0, band], [0.35, planet], [1, shade])}"/>
      <g clip-path="${body}" opacity=".5"><path d="M50 262q120 34 240-22v18q-120 54-240 22Z" fill="${band}"/><path d="M50 316q120 34 240-22v9q-120 54-240 22Z" fill="${shade}"/><path d="M60 226q110 24 220-22v7q-110 46-220 22Z" fill="${shade}"/></g>${ring(true)}
      <path d="M-6 330C10 262 34 226 62 204" fill="none" stroke="${e.along(0, 330, 62, 204, [0, '#fff', 0], [1, '#fff', 0.85])}" stroke-width="9" stroke-linecap="round"/>
      <g transform="translate(80 178) rotate(36)"><path d="M-8 26q8 26 8 34q0-8 8-34Z" fill="#ffd166"/><path d="M-4 26q4 14 4 20q0-6 4-20Z" fill="#fff"/><path d="M-12 8l-11 16v10l12-7ZM12 8l11 16v10l-12-7Z" fill="${hull}"/><path d="M0-40C14-24 15 4 11 27H-11C-15 4-14-24 0-40Z" fill="#fff8ea"/><path d="M0-40C14-24 15 4 11 27H2C6 0 5-24 0-40Z" fill="#d9cdb8"/><path d="M0-40C6-33 9.500-25 11.500-16H-11.500C-9.500-25-6-33 0-40Z" fill="${hull}"/><circle cy="-3" r="6.500" fill="${mid}" stroke="${hull}" stroke-width="3"/></g>` };
  },

  crime(e, v) {
    const [far, near, wet, light, coat] = [['#1e4a52', '#0f2a33', '#17393f', '#ffd98a', '#071419'], ['#4a3350', '#241a33', '#34253f', '#ffb870', '#120b1c'], ['#5b2330', '#2c1220', '#3d1826', '#ffe2a6', '#14070e']][v];
    const house = (x, y, w, tone, n) => `<rect x="${x}" y="${y}" width="${w}" height="${260 - y}" fill="${tone}"/>${many(n, (i) => (e.any() > 0.62 ? `<rect x="${x + 7 + (i % 3) * ((w - 20) / 2)}" y="${y + 12 + Math.floor(i / 3) * 20}" width="6" height="9" fill="${light}" opacity="${r1(e.any(0.3, 0.8))}"/>` : ''))}`;
    return { at: 'top', ink: light, art: `${e.sky(e.down([0, near], [0.6, far], [1, near]))}
      ${house(-6, 122, 52, near, 21)}${house(40, 152, 40, near, 15)}${house(196, 108, 52, near, 21)}${house(168, 164, 34, near, 12)}
      <rect y="258" width="240" height="102" fill="${wet}"/><path d="M0 258h240v3H0Z" fill="${coat}" opacity=".5"/>
      <path d="M176 126L78 300Q150 326 236 296L190 126Z" fill="${e.along(182, 126, 160, 306, [0, light, 0.85], [0.55, light, 0.28], [1, light, 0.12])}"/><ellipse cx="156" cy="296" rx="82" ry="22" fill="${light}" opacity=".28"/>
      <path d="M204 298V130q0-14-14-14" fill="none" stroke="${coat}" stroke-width="6"/><rect x="198" y="286" width="12" height="16" rx="2" fill="${coat}"/><path d="M170 126q2-16 16-16h6v16Z" fill="${coat}"/><ellipse cx="182" cy="127" rx="12" ry="3.500" fill="#fff6da"/>
      <path d="M124 290L70 364H142L150 290Z" fill="${coat}" opacity=".62"/><path d="M96 330q-8 4-20 4l-14 14q16 2 30-10Z" fill="${coat}" opacity=".5"/>
      <g fill="${coat}"><path d="M114 191q22-7 46 0q-3 6-23 6t-23-6Z"/><path d="M122 190q-1-17 7-19q8 4 16 0q8 2 7 19Z"/><path d="M127 192h20v10q-3 9-10 9t-10-9Z"/><path d="M118 214q19-12 38 0q9 8 9 34l-6 2q3 24 5 42h-14l-5-26l-7 26h-19q6-22 6-42l-9-2q0-26 2-34Z"/><path d="M128 208l9 13l10-13l6 5l-11 21h-10l-10-21Z" opacity=".9"/></g>
      <path d="M156 192l3 0M150 216q10 6 11 30" stroke="${light}" stroke-width="2" stroke-linecap="round" fill="none" opacity=".9"/><path d="M121 190q15 4 31 0" stroke="${light}" stroke-opacity=".5" stroke-width="2" fill="none"/>
      <g stroke="#fff" stroke-width="1" stroke-linecap="round" opacity=".3">${many(54, () => { const x = r1(e.any(-10, 250)), y = r1(e.any(100, 344)); return `<path d="M${x} ${y}l-4 15"/>`; })}</g>
      <g fill="none" stroke="#fff" opacity=".28">${many(7, () => `<ellipse cx="${r1(e.any(20, 220))}" cy="${r1(e.any(304, 350))}" rx="${r1(e.any(5, 11))}" ry="2.500"/>`)}</g>` };
  },

  love(e, v) {
    const [high, warm, low, sun, dark, petal] = [['#ffd7b5', '#ff9d8f', '#c9507f', '#fff2d6', '#571a45', '#ff7f9e'], ['#c9d7ff', '#f3a8c6', '#7e5bb3', '#fff3e2', '#2b1d57', '#ff9ebb'], ['#ffe3a3', '#ff8a5c', '#9c2f4f', '#fff6cf', '#4a1432', '#ffc2b0']][v];
    const bloom = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${many(5, (i) => `<ellipse cy="-5" rx="4" ry="5.500" fill="${petal}" transform="rotate(${i * 72})"/>`)}<circle r="2.300" fill="${sun}"/></g>`;
    const wave = many(7, (i) => `<path d="M${76 + i * 5} ${208 + i * 5}h${88 - i * 10}" stroke="${sun}" stroke-width="2.500" stroke-linecap="round" opacity="${r1(0.9 - i * 0.1)}"/>`);
    return { at: 'bottom', ink: '#fff0e2', art: `${e.sky(e.down([0, high], [0.4, warm], [0.75, low]))}<circle cx="120" cy="138" r="96" fill="${sun}" opacity=".25"/><circle cx="120" cy="138" r="72" fill="${sun}"/>
      <path d="M0 200h240v60H0Z" fill="${low}" opacity=".75"/>${wave}${e.bird(56, 92, 1, dark)}${e.bird(76, 80, 0.7, dark)}
      ${e.hills([[-4, 252], [70, 240], [150, 246], [244, 232]], dark)}
      <g fill="${dark}"><path d="M70 220h100v6H70ZM74 231h92v5H74Z"/><path d="M78 218h5v44h-5ZM157 218h5v44h-5Z"/><path d="M88 236q-4-40 19-40q14 0 16 14q4-11 15-11q19 0 16 37Z"/><circle cx="109" cy="183" r="13"/><circle cx="132" cy="187" r="12"/><path d="M121 181q-1-14 12-13q16 0 15 20q1 14 4 20q-14 2-13-12q-1-10-18-15Z"/></g>
      <path d="M250 18C214 26 196 24 172 44C158 55 150 58 140 58M212 24q-8 16-24 24M190 34q-16-4-26-16" fill="none" stroke="${dark}" stroke-width="4" stroke-linecap="round"/>${[[140, 58, 1.2], [156, 49, 1], [172, 42, 1.3], [188, 49, 1], [164, 18, 1.1], [176, 26, 0.9], [204, 30, 1.2], [222, 22, 1.3], [232, 34, 1], [212, 42, 0.8]].map((b) => bloom(...b)).join('')}
      ${many(12, () => { const x = r1(e.any(14, 226)), y = r1(e.any(60, 250)); return `<ellipse cx="${x}" cy="${y}" rx="3.500" ry="2" fill="${petal}" transform="rotate(${Math.round(e.any(0, 180))} ${x} ${y})"/>`; })}` };
  },

  animals(e, v) {
    const [sky, haze, far, mid, near, fur, deep] = [['#ffe7ac', '#bcd38a', '#7fb07a', '#3d7f63', '#143f3c', '#f27b2f', '#c9531c'], ['#ffd2c2', '#e59c9c', '#a8708f', '#5e4a78', '#2a2350', '#f6b04a', '#d47a2a'], ['#d8f0ea', '#9cc9c9', '#5f9ba8', '#2f6680', '#12324d', '#f0eee6', '#b9c4cc']][v];
    const dark = '#2a1712', white = v === 2 ? '#ffffff' : '#fff4e3';
    const fern = (x, y, turn, s) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path d="M0 0Q4-40 0-82" fill="none" stroke="${near}" stroke-width="3"/>${many(8, (i) => `<path d="M1 ${-10 - i * 9}q${18 - i * 1.600}-8 ${26 - i * 2.600}-20q-18 2-${26 - i * 2.600} 14ZM1 ${-10 - i * 9}q-${18 - i * 1.600}-8-${26 - i * 2.600}-20q18 2 ${26 - i * 2.600} 14Z" fill="${near}"/>`)}</g>`;
    return { at: 'top', ink: near, art: `${e.sky(e.down([0, sky], [0.5, haze]))}<circle cx="176" cy="128" r="26" fill="#fffbe6" opacity=".9"/>${e.bird(44, 120, 0.9, mid)}${e.bird(64, 108, 0.7, mid)}
      ${e.hills([[-4, 176], [60, 150], [130, 174], [190, 156], [244, 170]], far)}${many(11, (i) => e.pine(4 + i * 24, 196 + (i % 3) * 6, 1 + (i % 2) * 0.35, far))}
      ${e.hills([[-4, 214], [70, 204], [160, 216], [244, 200]], mid)}${many(9, (i) => (i > 2 && i < 6 ? '' : e.pine(10 + i * 28, 248 + (i % 2) * 8, 1.9 + (i % 3) * 0.25, mid)))}
      <path d="M64 296Q36 330 40 364H200Q204 330 176 296Z" fill="${deep}"/><path d="M92 312Q120 344 148 312L156 364H84Z" fill="${white}"/>
      <path d="M60 172Q58 214 74 238L112 218Q92 190 60 172Z" fill="${fur}"/><path d="M69 189Q68 214 78 230L98 220Q86 202 69 189Z" fill="${dark}"/><path d="M180 172Q182 214 166 238L128 218Q148 190 180 172Z" fill="${fur}"/><path d="M171 189Q172 214 162 230L142 220Q154 202 171 189Z" fill="${dark}"/>
      <path d="M120 206C160 206 184 236 188 268C164 272 146 326 120 328C94 326 76 272 52 268C56 236 80 206 120 206Z" fill="${fur}"/><path d="M120 206C133 214 131 262 134 290Q120 298 106 290C109 262 107 214 120 206Z" fill="${deep}" opacity=".35"/>
      <path d="M52 268C82 262 100 276 108 300C112 312 128 312 132 300C140 276 158 262 188 268C168 280 148 328 120 330C92 328 72 280 52 268Z" fill="${white}"/>
      <path d="M80 254q13-11 26 3q-14 9-26-3ZM160 254q-13-11-26 3q14 9 26-3Z" fill="${dark}"/><circle cx="96" cy="253" r="2" fill="#fff"/><circle cx="147" cy="253" r="2" fill="#fff"/><path d="M108 312q12-8 24 0q-2 12-12 13q-10-1-12-13Z" fill="${dark}"/><path d="M113 313q4-3 8-2" stroke="#fff" stroke-opacity=".6" stroke-width="2" fill="none" stroke-linecap="round"/>
      ${fern(8, 372, 18, 1.15)}${fern(44, 380, -6, 0.9)}${fern(232, 372, -18, 1.15)}${fern(196, 380, 6, 0.9)}` };
  },

  history(e, v) {
    const [sky, warm, sun, back, front, flag] = [['#f6e1b4', '#e8935a', '#fff3d3', '#b4614a', '#4f2029', '#c8372d'], ['#cfe0de', '#7fa3ab', '#fffbea', '#56788a', '#1d2f45', '#d9862b'], ['#f3cfc0', '#b5617a', '#ffeede', '#80405f', '#2f1739', '#e2a93b']][v];
    const teeth = (x, y, w, n, tone) => many(n, (i) => `<rect x="${r1(x + (i * w) / n)}" y="${y - 6}" width="${r1((w / n) * 0.58)}" height="7" fill="${tone}"/>`);
    const tower = (x, y, w, tone, roof) => `<rect x="${x}" y="${y}" width="${w}" height="${254 - y}" fill="${tone}"/>${roof ? `<path d="M${x - 5} ${y + 1}L${x + w / 2} ${y - roof}L${x + w + 5} ${y + 1}Z" fill="${tone}"/><path d="M${x + w / 2} ${y - roof - 14}v16" stroke="${tone}" stroke-width="2"/><path d="M${x + w / 2} ${y - roof - 14}l14 4l-14 5Z" fill="${flag}"/>` : teeth(x - 3, y, w + 6, 4, tone) + `<rect x="${x - 3}" y="${y}" width="${w + 6}" height="6" fill="${tone}"/>`}<path d="M${x + w / 2 - 3} ${y + 26}v-6q3-6 6 0v6Z" fill="${sun}"/>`;
    const man = (x, y, s, color, tone) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${tone}"><path d="M-9 0q0-15 9-15t9 15l-2 10H-7Z"/><path d="M0-15q-1-10 9-14q-3 8 0 13Z" fill="${color}"/><path d="M-9 1h18v3H-9Z" fill="${sun}" opacity=".55"/><path d="M-17 40q0-30 17-30t17 30Z"/></g>`;
    const lance = (x, y, tall, turn, color) => `<g transform="translate(${x} ${y}) rotate(${turn})"><path d="M0 0V-${tall}" stroke="${front}" stroke-width="3"/><path d="M-3-${tall}L0-${tall + 11}L3-${tall}Z" fill="${front}"/><path d="M1-${tall - 3}q14-5 30 2l-10 7l10 8q-16-5-30-1Z" fill="${color}"/></g>`;
    return { at: 'top', ink: front, art: `${e.sky(e.down([0, sky], [0.65, warm]))}<circle cx="128" cy="170" r="66" fill="${sun}" opacity=".9"/><path d="M-10 118q50-10 96 4M150 108q44-10 100 6" stroke="${sun}" stroke-width="6" stroke-linecap="round" fill="none" opacity=".45"/>
      ${e.bird(46, 146, 0.9, front)}${e.bird(66, 134, 0.6, front)}${e.hills([[-4, 236], [70, 216], [128, 208], [190, 220], [244, 240]], back)}
      ${tower(84, 164, 18, back, 24)}${tower(158, 172, 16, back, 22)}<rect x="98" y="182" width="64" height="40" fill="${back}"/>${teeth(98, 182, 64, 7, back)}${tower(118, 142, 22, back, 0)}<path d="M121 222v-12q8-12 16 0v12Z" fill="${front}"/>
      ${e.hills([[-4, 262], [60, 250], [130, 240], [200, 252], [244, 246]], front)}<path d="M128 226Q112 262 134 300" stroke="${warm}" stroke-width="7" fill="none" opacity=".55"/>
      <rect y="296" width="240" height="64" fill="${warm}"/><rect y="296" width="240" height="64" fill="${back}" opacity=".45"/>${lance(26, 330, 96, -4, flag)}${lance(74, 336, 116, 2, sun)}${lance(168, 334, 104, -2, flag)}${lance(212, 330, 122, 4, sun)}
      ${many(7, (i) => man(12 + i * 36, 304 + (i % 2) * 4, 0.9, [flag, sun][i % 2], back))}${many(6, (i) => man(30 + i * 37, 332 + (i % 3) * 3, 1.2, [sun, flag, flag][i % 3], front))}` };
  },

  adventure(e, v) {
    const [sky, warm, far, mid, near, front, red] = [['#ffe9bd', '#f9b27c', '#9fc2b6', '#4f9294', '#215d6b', '#0c303d', '#e4482f'], ['#d6ecf7', '#9fc7e6', '#8a9fcb', '#5a68a3', '#343b75', '#171a42', '#ff8a3d'], ['#ffd9cf', '#f49a86', '#c96f6b', '#8d4256', '#552744', '#260f2c', '#2f9c95']][v];
    const peak = (x, y, w, tone, snow) => `<path d="M${x - w} 262L${x} ${y}L${x + w} 262Z" fill="${tone}"/><path d="M${x} ${y}L${x + w} 262H${x + w * 0.2}L${x + w * 0.12} ${y + 46}Z" fill="${front}" opacity=".12"/>${snow ? `<path d="M${x} ${y}l${w * 0.24} ${(262 - y) * 0.24}l${-w * 0.12} -5l${-w * 0.1} 9l${-w * 0.1}-8l${-w * 0.16} 4Z" fill="#fffaf0"/>` : ''}`;
    return { at: 'top', ink: front, art: `${e.sky(e.down([0, sky], [0.62, warm]))}<circle cx="64" cy="138" r="24" fill="#fffbe9"/>${e.bird(104, 128, 0.9, near)}${e.bird(120, 118, 0.6, near)}
      ${peak(36, 166, 74, far)}${peak(118, 146, 96, far, true)}${peak(214, 172, 84, far)}${peak(66, 194, 80, mid)}${peak(178, 184, 92, mid, true)}
      ${e.hills([[-4, 258], [80, 246], [160, 262], [244, 240]], near)}<path d="M150 252C120 266 190 280 160 296C130 314 196 326 178 364H226C232 330 178 314 196 298C214 280 148 270 158 252Z" fill="${warm}" opacity=".8"/>
      ${e.pine(222, 284, 1, front)}${e.pine(206, 292, 0.8, front)}${e.pine(236, 300, 1.2, front)}
      <g transform="translate(180 156)"><path d="M0-42C24-42 33-24 29-8C26 6 12 16 8 27H-8C-12 16-26 6-29-8C-33-24-24-42 0-42Z" fill="${red}"/><path d="M0-42C11-42 15-24 13-8C12 6 6 16 4 27H-4C-6 16-12 6-13-8C-15-24-11-42 0-42Z" fill="#fff4dd"/><path d="M0-42C24-42 33-24 29-8C26 6 12 16 8 27H4C14 10 24-20 0-42Z" fill="#000" opacity=".14"/><path d="M-7 27l2 10M7 27l-2 10" stroke="${front}" stroke-width="1.500"/><rect x="-6" y="37" width="12" height="9" rx="2" fill="${front}"/></g>
      <path d="M-4 364V252C26 250 44 254 66 258C88 260 100 268 104 276C98 290 110 300 104 318C112 332 116 348 128 364Z" fill="${front}"/>
      <g fill="${front}"><circle cx="72" cy="203" r="7.500"/><path d="M62 199q8-10 20-4l5 1q-2 4-8 3l-16 3Z" fill="${red}"/><path d="M64 212q9-4 15 2q3 10 1 22l3 23h-7l-6-20l-6 20h-7l5-24q-1-14 2-23Z"/><path d="M50 213q6-5 13-1l-2 22q-9 2-13-2Z" fill="${red}"/><path d="M78 217l12 12" stroke="${front}" stroke-width="4.500" stroke-linecap="round"/><path d="M88 206L96 262" stroke="${front}" stroke-width="2.500" stroke-linecap="round"/></g>` };
  },

  spooky(e, v) {
    const [high, mid, low, moon, dark, lamp] = [['#170d30', '#41205f', '#8a4a7c', '#eef2bf', '#0a0618', '#ffc24d'], ['#062029', '#0f4a4a', '#4d8f6b', '#f2f7d5', '#031014', '#ff9d3c'], ['#2a0a16', '#6b1626', '#c4502f', '#ffe9b8', '#12040a', '#ffe08a']][v];
    const bat = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 0q2-4 4 0q8-9 18-6q-6 3-7 9q-5-3-8 1q-3 0-5 4q-2-4-5-4q-3-4-8-1q-1-6-7-9q10-3 18 6Z" fill="${dark}"/>`;
    const pane = (x, y, w, t) => `<rect x="${x}" y="${y}" width="${w}" height="${t}" fill="${lamp}"/><path d="M${x + w / 2} ${y}v${t}M${x} ${y + t / 2}h${w}" stroke="${dark}" stroke-width="1.500"/>`;
    return { at: 'bottom', ink: moon, art: `${e.sky(e.down([0, high], [0.45, mid], [0.8, low]))}${e.stars(26, 6, 130, moon)}<circle cx="138" cy="108" r="86" fill="${moon}" opacity=".12"/><circle cx="138" cy="108" r="64" fill="${moon}"/><g fill="${mid}" opacity=".16"><circle cx="118" cy="88" r="12"/><circle cx="162" cy="126" r="16"/><circle cx="150" cy="76" r="6"/></g>
      ${bat(62, 66, 1.1)}${bat(200, 54, 0.8)}${bat(84, 104, 0.7)}<path d="M-10 196q70-16 130-4t130-6v22H-10Z" fill="${low}" opacity=".45"/>
      <g fill="${dark}"><path d="M108 252V166L104 164L132 128L160 160L156 164V252Z"/><path d="M150 252V184H196V252Z"/><path d="M144 188L172 160L204 188Z"/><path d="M96 252V196H112V252Z"/><path d="M88 198L104 178L118 198Z"/><path d="M118 150L122 118L116 118L131 78L146 116L141 116L143 152Z"/><path d="M130 80V64M124 69h13" stroke="${dark}" stroke-width="2.500"/><path d="M180 172V150H190V182Z"/></g>
      ${pane(127, 122, 9, 14)}${pane(120, 176, 11, 17)}${pane(140, 178, 9, 15)}${pane(164, 202, 14, 18)}<path d="M124 252V230q8-10 16 0V252Z" fill="${lamp}" opacity=".85"/><path d="M124 252l-14 14h46l-16-14Z" fill="${lamp}" opacity=".22"/>
      ${e.hills([[-4, 262], [60, 256], [130, 246], [200, 252], [244, 264]], dark)}
      <g fill="none" stroke="${dark}" stroke-linecap="round"><path d="M46 270C52 232 34 218 44 180" stroke-width="10"/><path d="M42 214Q18 200 14 176M44 196Q62 184 66 160M43 184Q30 166 36 146M20 190Q8 188 2 178M60 176Q74 172 82 160M36 160Q28 152 26 142" stroke-width="4.500"/></g>
      ${many(3, (i) => `<path d="M${196 + i * 15} ${272 + i * 5}v-17q5-7 10 0v17Z" fill="${mid}"/>`)}<path d="M70 272q4-10 8 0t8 0t8 0" stroke="${mid}" stroke-width="2" fill="none"/>` };
  },

  family(e, v) {
    const [high, low, one, two, three, kite, dark] = [['#7fcdf2', '#e6f7ff', '#8bd07f', '#4faa67', '#1f6e52', '#f2542d', '#143c45'], ['#ffc3a0', '#fff0d9', '#f3b04f', '#e07a4a', '#8c3550', '#3a9c9c', '#40183a'], ['#b7b4f5', '#f1eaff', '#8fc3e8', '#5b86c9', '#2f4186', '#ffb12f', '#1c1f4d']][v];
    const cloud = (x, y, s, o = 1) => `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}"><path d="M-30 12q-12-1-12-11t12-10q2-16 18-16q12 0 16 10q14-5 20 7q14-1 14 10t-13 10Z" fill="#000" opacity=".1" transform="translate(2 5)"/><path d="M-30 12q-12-1-12-11t12-10q2-16 18-16q12 0 16 10q14-5 20 7q14-1 14 10t-13 10Z" fill="#fff"/></g>`;
    const bow = ['#f2545b', '#ff9b3d', '#ffd84d', '#5cc489', '#4a90d9', '#8a66c9'].map((c, i) => `<circle cx="150" cy="262" r="${142 - i * 11}" fill="none" stroke="${c}" stroke-width="11.500"/>`).join('');
    return { at: 'bottom', ink: '#fffbe9', art: `${e.sky(e.down([0, high], [0.7, low]))}<circle cx="42" cy="44" r="20" fill="#fff4b8"/>${many(8, (i) => `<path d="M42 16v-8" stroke="#fff4b8" stroke-width="4" stroke-linecap="round" transform="rotate(${i * 45} 42 44)"/>`)}<g opacity=".92">${bow}</g>
      ${cloud(206, 60, 0.85)}${cloud(24, 128, 0.7, 0.95)}${cloud(188, 178, 0.75)}
      ${e.hills([[-4, 222], [60, 200], [140, 226], [244, 196]], one)}${e.hills([[-4, 238], [80, 246], [170, 226], [244, 240]], two)}${e.hills([[-4, 262], [70, 244], [150, 266], [244, 252]], three)}
      ${many(5, (i) => `<circle cx="${172 + i * 14}" cy="${228 - (i % 2) * 6}" r="9" fill="${three}"/><path d="M${172 + i * 14} ${234 - (i % 2) * 6}v14" stroke="${dark}" stroke-width="3"/>`)}
      <path d="M78 214C94 190 88 160 116 110" fill="none" stroke="#fff" stroke-width="1.800"/><g transform="translate(124 84) rotate(22)"><path d="M0-34L24 0L0 36L-24 0Z" fill="${kite}"/><path d="M0-34L24 0H0Z" fill="#ffd84d"/><path d="M0 36L-24 0H0Z" fill="#fff" opacity=".35"/><path d="M0-34V36M-24 0H24" stroke="${dark}" stroke-width="1.500" opacity=".5"/><path d="M0 36q10 10 2 22t4 22" stroke="${kite}" stroke-width="2.500" fill="none"/><path d="M4 48l-10-5v10ZM4 48l10-5v10ZM3 68l-9-5v10ZM3 68l9-5v10Z" fill="#ffd84d"/></g>
      <g fill="${dark}"><circle cx="64" cy="215" r="7.500"/><path d="M56 212q3-10 14-7q4 3 2 8q-9-3-16-1Z" fill="${kite}"/><path d="M57 224q7-4 13 0l10-10l3 3l-11 14v11l4 13h-6l-6-12l-6 12h-6l4-14Z"/><path d="M22 246q-6-4-5-11q3 5 7 5h14q2-7 9-6l5 4l-4 3q-1 6-5 7v9h-4v-8H29l-2 8h-4Z"/></g>` };
  },

  music(e, v) {
    const [top, mid, low, beam, metal, dark] = [['#1a0a38', '#6a1b80', '#f04d7d', '#ffd3f0', '#fff4ea', '#14062a'], ['#061c36', '#0e5a7c', '#28b3a6', '#d2fff2', '#fffbe8', '#04121f'], ['#2c0b12', '#96201f', '#ff9436', '#fff0bd', '#fff6e6', '#1d060b']][v];
    const chrome = e.along(82, 0, 158, 0, [0, '#8a7f8c'], [0.22, metal], [0.45, '#b9aebb'], [0.7, metal], [1, '#6d6274']);
    const cone = (x, to, w) => `<path d="M${x} -10L${to - w} 330H${to + w}L${x + 8} -10Z" fill="${e.along(x, 0, to, 300, [0, beam, 0.6], [1, beam, 0])}"/>`;
    const crowd = many(11, (i) => { const x = -4 + i * 25, y = 288 + (i % 3) * 7; return `<circle cx="${x}" cy="${y}" r="11"/><path d="M${x - 17} 364q0-50 17-50t17 50Z"/>${i % 2 ? `<path d="M${x + 11} ${y + 22}q12-16 8-44" stroke="${dark}" stroke-width="8" stroke-linecap="round" fill="none"/>` : ''}`; });
    return { at: 'bottom', ink: metal, art: `${e.sky(e.down([0, top], [0.5, mid], [0.86, low]))}${cone(14, 150, 60)}${cone(218, 82, 60)}${cone(116, 120, 40)}<g fill="${beam}">${many(30, () => `<circle cx="${r1(e.any(6, 234))}" cy="${r1(e.any(10, 270))}" r="${r1(e.any(0.8, 2.6))}" opacity="${r1(e.any(0.2, 0.7))}"/>`)}</g>
      <path d="M120 214V320" stroke="#30253c" stroke-width="8"/><path d="M118 214V320" stroke="${metal}" stroke-width="2" opacity=".5"/>
      <path d="M78 148q-10 74 42 74t42-74" fill="none" stroke="#30253c" stroke-width="9" stroke-linecap="round"/><path d="M78 148q-10 74 42 74t42-74" fill="none" stroke="${metal}" stroke-width="2.500" stroke-linecap="round" opacity=".6"/>
      <rect x="82" y="66" width="76" height="142" rx="38" fill="${chrome}"/><g stroke="${dark}" stroke-width="5" stroke-linecap="round">${many(5, (i) => `<path d="M${[101, 95, 93, 93, 93][i]} ${84 + i * 11}h${[38, 50, 54, 54, 54][i]}"/>`)}${many(4, (i) => `<path d="M${[93, 93, 96, 103][i]} ${160 + i * 11}h${[54, 54, 48, 34][i]}"/>`)}</g><path d="M116 72h8v130h-8Z" fill="${chrome}"/><rect x="78" y="136" width="84" height="16" rx="5" fill="${low}"/><rect x="78" y="136" width="84" height="6" rx="3" fill="#fff" opacity=".35"/><path d="M94 88q4-12 14-16" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".8"/>
      <g fill="${dark}">${crowd}<rect y="318" width="240" height="46"/></g>` };
  },

  drama(e, v) {
    const [wall, dim, light, hot, dark] = [['#24375a', '#101a30', '#ffcf80', '#fff1cf', '#070c18'], ['#5a2f3c', '#26121d', '#ffc6a0', '#fff0e2', '#12070d'], ['#2b4d48', '#0f2422', '#f5e08e', '#fffbe0', '#05100f']][v];
    return { at: 'top', ink: hot, art: `${e.sky(e.glow(128, 190, 230, [0, wall], [1, dim]))}<path d="M0 272h240v88H0Z" fill="${dim}"/><path d="M0 268h240v5H0Z" fill="${dark}" opacity=".55"/>
      <g opacity=".5" stroke="${dark}" stroke-width="1.500">${many(8, (i) => `<path d="M${i * 32 + 8} 0V268"/>`)}</g>
      <rect x="22" y="150" width="40" height="52" fill="${dark}" opacity=".55"/><rect x="27" y="155" width="30" height="42" fill="${wall}"/><path d="M27 190l10-12l7 7l5-9l8 14v7H27Z" fill="${dim}"/>
      <path d="M92 272V122H164V272Z" fill="${dark}"/><path d="M98 272V128H158V272Z" fill="${e.down([0, light], [1, hot])}"/><path d="M158 128L186 118V292L158 272Z" fill="${wall}"/><path d="M158 128L186 118V292L158 272Z" fill="${dark}" opacity=".3"/><circle cx="181" cy="208" r="3" fill="${light}"/>
      <path d="M98 272H158L232 364H-6Z" fill="${e.along(128, 272, 116, 364, [0, light, 0.95], [1, light, 0.12])}"/>
      <path d="M122 270L88 364H150L138 270Z" fill="${dark}" opacity=".7"/>
      <g fill="${dark}"><circle cx="130" cy="186" r="9.500"/><path d="M121 184q-2-13 9-13q12 0 10 14q3 9 1 14q-6 2-9-3Z"/><path d="M130 198q14 1 15 16l2 30l-5 1l-3-22l4 30q-3 4-7 4v16h-5v-15h-3v15h-5v-16q-4 0-7-4l4-30l-3 22l-5-1l2-30q1-15 16-16Z"/></g>
      <path d="M145 206q3 8 3 34" stroke="${hot}" stroke-width="1.500" fill="none" opacity=".8"/>${many(16, () => `<circle cx="${r1(e.any(70, 190))}" cy="${r1(e.any(150, 340))}" r="${r1(e.any(0.6, 1.5))}" fill="${hot}" opacity="${r1(e.any(0.25, 0.8))}"/>`)}` };
  },

  action(e, v) {
    const [top, mid, low, sun, dark, car] = [['#7c1033', '#ff5130', '#ffb23f', '#fff0b3', '#210816', '#d81e3a'], ['#0c1440', '#4b2a9b', '#ff5f8f', '#ffe6c9', '#0a0a24', '#14b8c4'], ['#0b2f3a', '#147a78', '#ffd057', '#fffbe0', '#06181d', '#ff7a1f']][v];
    const streak = many(18, (i) => { const a = Math.PI + (i * Math.PI) / 17 + e.any(-0.04, 0.04), w = e.any(0.008, 0.028), p = (t, r) => `${r1(120 + r * Math.cos(t))} ${r1(216 + r * Math.sin(t))}`; return `<path d="M${p(a, 60)}L${p(a - w, 330)}L${p(a + w, 330)}Z" fill="${i % 2 ? sun : top}" opacity="${i % 2 ? 0.4 : 0.35}"/>`; });
    const block = many(15, (i) => { const x = i * 17 - 6, t = r1(18 + e.any(0, 40) + Math.abs(i - 7) * 5); return `<rect x="${x}" y="${218 - t}" width="16" height="${t + 2}" fill="${dark}"/>${many(4, (n) => (e.any() > 0.5 ? `<rect x="${x + 4 + (n % 2) * 5}" y="${r1(224 - t + Math.floor(n / 2) * 9)}" width="2.500" height="4" fill="${sun}" opacity=".8"/>` : ''))}`; });
    const lamp = (x) => `<circle cx="${x}" cy="289" r="34" fill="${e.glow(x, 289, 34, [0, '#fff', 0.95], [0.25, sun, 0.6], [1, sun, 0])}"/><ellipse cx="${x}" cy="289" rx="11" ry="6.500" fill="#fff"/>`;
    return { at: 'top', ink: '#fff5de', art: `${e.sky(e.down([0, top], [0.42, mid], [0.62, low]))}${streak}<circle cx="120" cy="210" r="42" fill="${sun}"/>${block}
      <path d="M0 216h240v144H0Z" fill="${dark}"/><path d="M104 216h32L300 364H-60Z" fill="#fff" opacity=".07"/><path d="M118.500 220h3l3 20h-9ZM114 250h12l4 26h-20Z" fill="${sun}" opacity=".7"/><path d="M103 216L-70 364h20L107 216ZM137 216L310 364h-20L133 216Z" fill="${sun}" opacity=".55"/>
      <ellipse cx="120" cy="326" rx="92" ry="11" fill="#000" opacity=".55"/><path d="M46 300h22v26q-11 6-22 0ZM172 300h22v26q-11 6-22 0Z" fill="#0b0b10"/>
      <path d="M78 262L92 236Q120 228 148 236L162 262Z" fill="#131722"/><path d="M84 262L96 240Q120 233 144 240L156 262Z" fill="#7fa6c9"/><path d="M96 262L110 237L122 236L110 262Z" fill="#fff" opacity=".35"/>
      <path d="M42 282Q46 266 72 262Q120 254 168 262Q194 266 198 282L200 308Q198 318 186 318H54Q42 318 40 308Z" fill="${car}"/><path d="M42 282Q46 266 72 262Q120 254 168 262Q194 266 198 282Q120 270 42 282Z" fill="#fff" opacity=".28"/><path d="M84 292h72l-6 17H90Z" fill="#10131c"/><path d="M88 297h64M91 303h58" stroke="#fff" stroke-opacity=".25" stroke-width="1.500"/><path d="M106 262l-4 27M134 262l4 27" stroke="#000" stroke-opacity=".22" stroke-width="2"/>
      ${lamp(64)}${lamp(176)}<path d="M8 289h112M120 289h112" stroke="#fff" stroke-width="1.500" opacity=".5"/>
      ${many(9, () => { const x = r1(e.any(4, 236)), y = r1(e.any(318, 352)); return `<path d="M${x} ${y}h${r1(e.any(8, 26))}" stroke="${sun}" stroke-width="2" stroke-linecap="round" opacity=".55"/>`; })}` };
  },

  film(e, v) {
    const [top, low, light, metal, hub] = [['#191a38', '#4a2f63', '#ffe6ad', '#f4d9a0', '#c9782f'], ['#0d2b33', '#26625f', '#fff0c4', '#d8e6d6', '#c65a3a'], ['#3a0f22', '#8c2f3a', '#ffe3bd', '#f7dcc4', '#2f7f82']][v];
    const strip = 'M197 140C214 208 160 214 100 211C46 208 38 238 82 246C128 254 188 230 250 244';
    return { at: 'bottom', ink: light, art: `${e.sky(e.down([0, top], [0.75, low]))}<path d="M120 -30L-60 330H300Z" fill="${e.along(120, -20, 120, 300, [0, light, 0.34], [1, light, 0])}"/>${e.stars(22, 8, 260, light)}
      <path d="${strip}" fill="none" stroke="#0b0b16" stroke-width="38"/><path d="${strip}" fill="none" stroke="${light}" stroke-width="22" stroke-dasharray="25 5" opacity=".85"/><path d="${strip}" fill="none" stroke="${light}" stroke-width="31" stroke-dasharray="4 6" opacity=".9"/><path d="${strip}" fill="none" stroke="#0b0b16" stroke-width="25"/><path d="${strip}" fill="none" stroke="${hub}" stroke-width="20" stroke-dasharray="26 4"/>
      <circle cx="124" cy="122" r="88" fill="#000" opacity=".25"/><circle cx="120" cy="116" r="86" fill="${metal}"/><circle cx="120" cy="116" r="86" fill="${e.glow(90, 78, 130, [0, '#fff', 0.55], [1, '#000', 0.22])}"/><circle cx="120" cy="116" r="77" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="3"/>
      ${many(5, (i) => { const a = (i * 2 * Math.PI) / 5 - Math.PI / 2; return `<circle cx="${r1(120 + 46 * Math.cos(a))}" cy="${r1(116 + 46 * Math.sin(a))}" r="20" fill="${top}"/><circle cx="${r1(120 + 46 * Math.cos(a))}" cy="${r1(116 + 46 * Math.sin(a))}" r="20" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="3"/>`; })}
      <circle cx="120" cy="116" r="15" fill="${hub}"/><circle cx="120" cy="116" r="6" fill="${top}"/>` };
  },
};
export const KINDS = Object.keys(DRAW);

/** @param coloring 0, 1 or 2: another one for a second film of the same kind
 *  @returns {{el: SVGElement, at: 'top'|'bottom', ink: string}} the drawing, and where the title goes in which color */
export function poster(kind, seed = 1, coloring = 0) {
  const e = easel(seed), { at, ink, art } = (DRAW[kind] || DRAW.film)(e, ((coloring % 3) + 3) % 3);
  const box = document.createElement('template');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><defs>${e.defs.join('')}</defs>${art}</svg>`;
  return { el: box.content.firstChild, at, ink };
}
