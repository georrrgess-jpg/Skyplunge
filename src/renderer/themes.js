import './ease.js'; // what makes him easier to see and use goes on in every window that wears his colours

// Each look is three colours that flow into each other. The first is the one
// kept in the settings, so older choices still work. `say` are the colours by which people ask for it: the nearest there is.
export const THEMES = [
  { name: 'Sunrise', say: 'orange, amber, gold, golden, sunset, fire', a: '#FFB020', b: '#FF6A4D', c: '#FF3D9A' },
  { name: 'Peach', say: 'peach, salmon, apricot', a: '#FF8A65', b: '#FF5C8A', c: '#A855F7' },
  { name: 'Candy', say: 'pink, rose, bubblegum', a: '#FF8FB1', b: '#F13CC8', c: '#7C5CFF' },
  { name: 'Lagoon', say: 'green, mint, emerald, forest, sea, ocean, teal', a: '#5FD9A0', b: '#17C9B8', c: '#2F8BFF' },
  { name: 'Sky', say: 'blue, azure, navy', a: '#62BDFF', b: '#3D7BFF', c: '#8B4DFF' },
  { name: 'Aurora', say: 'purple, violet, indigo', a: '#B79CFF', b: '#7A5CFF', c: '#19D3DA' },
  { name: 'Glacier', say: 'turquoise, cyan, aqua, ice, icy, light blue', a: '#77E1F3', b: '#458FE9', c: '#4764DC' },
  { name: 'Orchid', say: 'lilac, lavender, magenta, mauve', a: '#D6A6FF', b: '#A555F1', c: '#F168AF' },
  { name: 'Citrus', say: 'lime, lemon, yellow-green', a: '#D6E76B', b: '#60C890', c: '#139C9A' },
  { name: 'Coral', say: 'red, crimson, scarlet', a: '#FF978C', b: '#FF687A', c: '#EF935A' },
  { name: 'Pearl', say: 'grey, gray, silver, white, neutral', a: '#CED9EA', b: '#849AC4', c: '#7273AF' },
  { name: 'Honey', say: 'yellow, honey, sand', a: '#FFCE69', b: '#F0993A', c: '#E46743' },
];

export const themeFor = (accent = '') => THEMES.find((t) => t.a.toLowerCase() === accent.toLowerCase()) || { name: 'Own', a: accent || THEMES[0].a, b: accent || THEMES[0].b, c: accent || THEMES[0].c };

/** How light a colour looks, 0 to 1, as contrast is reckoned. */
export function light(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Dark or light, as chosen in the settings or else as Windows shows its programs. The main process tells Chromium
// the same (nativeTheme), but a window in which nothing moves may hear of that only much later.
const day = globalThis.matchMedia?.('(prefers-color-scheme: light)');
let chosen = 'auto';
export const isLight = () => (chosen === 'light' || chosen === 'dark' ? chosen === 'light' : !!day?.matches);
const applyLook = () => globalThis.document?.documentElement?.dataset && (document.documentElement.dataset.look = isLight() ? 'light' : 'dark');
globalThis.matchMedia?.('(prefers-color-scheme: light)')?.addEventListener?.('change', applyLook); // not on `day`, which is read: see the end of ease.js
applyLook();

/** @param look 'auto', 'dark' or 'light', when it is known */
export function applyTheme(accent, look = chosen) {
  chosen = look;
  applyLook();
  const t = themeFor(accent);
  const root = document.documentElement.style;
  root.setProperty('--bob', t.a);
  root.setProperty('--bob-2', t.b);
  root.setProperty('--bob-3', t.c);
  root.setProperty('--on-bob', light(t.a) > 0.2 ? '#17090f' : '#ffffff');
  return t;
}
