'use strict';
// Bob's own icons: one line drawing each, on a square of 24, chosen by name.
const O = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const BOX = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;

const ICONS = {
  // people
  user: `${O(12, 8, 4)}M4.5 20.5c.6-4 3.7-6 7.5-6s6.9 2 7.5 6`,
  team: `${O(9, 8.5, 3.5)}M2.5 19.5c.5-3.5 3.2-5.2 6.5-5.2s6 1.7 6.5 5.2M15.5 5.3a3.5 3.5 0 0 1 0 6.4M18 14.7c2 .7 3.2 2.3 3.5 4.8`,
  robot: `${BOX(4.5, 8, 15, 11.5, 3)}M12 8V4.5M12 4.5h.01M9 13h.01M15 13h.01M9.5 16.3h5M2 12.5v3M22 12.5v3`,
  brain: 'M12 5.5a3 3 0 0 0-5.6-1.2A3.2 3.2 0 0 0 4 8.7a3.5 3.5 0 0 0-.6 5.6A3.3 3.3 0 0 0 6.7 19 2.9 2.9 0 0 0 12 18.3ZM12 5.5a3 3 0 0 1 5.6-1.2A3.2 3.2 0 0 1 20 8.7a3.5 3.5 0 0 1 .6 5.6 3.3 3.3 0 0 1-3.3 4.7 2.9 2.9 0 0 1-5.3-.7M7.5 9.5c1.3 0 2 .7 2 1.8M16.5 9.5c-1.3 0-2 .7-2 1.8M7.5 15.5c.9 0 1.6-.4 2-1.2M16.5 15.5c-.9 0-1.6-.4-2-1.2',
  hand: 'M8 12.5V6a1.5 1.5 0 0 1 3 0v5M11 10.5V4.7a1.5 1.5 0 0 1 3 0v6M14 11V6a1.5 1.5 0 0 1 3 0v8.5c0 4-2.3 6.5-5.7 6.5-2.7 0-4.2-1.2-5.5-3.4L3.7 13.8c-.9-1.6 1-2.9 2.2-1.6L8 14.5',
  eye: `M2.5 12C4.5 7.9 8 5.5 12 5.5s7.5 2.4 9.5 6.5c-2 4.1-5.5 6.5-9.5 6.5S4.5 16.1 2.5 12Z${O(12, 12, 3)}`,
  smile: `${O(12, 12, 9)}M8 14c.9 1.7 2.3 2.5 4 2.5s3.1-.8 4-2.5M9 9.5h.01M15 9.5h.01`,
  heart: 'M12 20.2C6.5 16.5 3 13 3 9.1A4.9 4.9 0 0 1 12 6.3a4.9 4.9 0 0 1 9 2.8c0 3.9-3.5 7.4-9 11.1Z',
  thumb: 'M7.5 10.5v9.5M7.5 10.5 11 3.5c1.6 0 2.7 1.1 2.7 2.7V9.5h4.6a2 2 0 0 1 2 2.3l-1.1 6.5a2 2 0 0 1-2 1.7H4.5a1 1 0 0 1-1-1v-7.5a1 1 0 0 1 1-1Z',
  // places
  home: 'M3.5 11 12 3.8l8.5 7.2M5.8 9.3v9.2a1.5 1.5 0 0 0 1.5 1.5h9.4a1.5 1.5 0 0 0 1.5-1.5V9.3M9.8 20v-5.5h4.4V20',
  building: `${BOX(5, 3.5, 14, 17, 1.8)}M9 8h.01M12 8h.01M15 8h.01M9 12h.01M12 12h.01M15 12h.01M10 20.5V16.5h4v4`,
  shop: 'M4.5 10.5V19a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-8.5M5.5 4h13l2 5a2.9 2.9 0 0 1-5.7.6 2.9 2.9 0 0 1-5.6 0A2.9 2.9 0 0 1 3.5 9ZM10 20.5V15h4v5.5',
  factory: 'M3.5 20.5v-9l5.5 3.5v-3.5l5.5 3.5V4.5h4l2 16ZM8 17.5h.01M12 17.5h.01M16 17.5h.01',
  bank: 'M3.5 9.5 12 4l8.5 5.5ZM5.5 9.5V17M10 9.5V17M14 9.5V17M18.5 9.5V17M3.5 20.5h17M4.5 17.2h15',
  school: 'M2.5 9.5 12 5l9.5 4.5L12 14ZM6.5 11.7v4.6c1.5 1.5 3.3 2.2 5.5 2.2s4-.7 5.5-2.2v-4.6M21.5 9.5v5.5',
  hospital: `${BOX(4, 4, 16, 16, 3)}M12 8.2v7.6M8.2 12h7.6`,
  pin: `M12 21c4.5-4.6 6.8-8 6.8-11.2a6.8 6.8 0 0 0-13.6 0C5.2 13 7.5 16.4 12 21Z${O(12, 9.8, 2.4)}`,
  map: 'M3.5 6.5 9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5L3.5 20ZM9 4v13.5M15 6.5V20',
  globe: `${O(12, 12, 9)}M3 12h18M12 3c2.5 2.5 3.7 5.5 3.7 9s-1.2 6.5-3.7 9c-2.5-2.5-3.7-5.5-3.7-9S9.5 5.5 12 3Z`,
  // moving
  car: `M3.5 16.5v-3.7l2-1 1.8-4.3A2 2 0 0 1 9.2 6.2h5.6a2 2 0 0 1 1.9 1.3l1.8 4.3 2 1v3.7a1 1 0 0 1-1 1h-1M5.5 11.8h13M9.2 17.5h5.6M4.5 17.5h.7${O(7.2, 17.3, 1.9)}${O(16.8, 17.3, 1.9)}`,
  truck: `M2.5 6.5h11v10.5H9M5 17H3.5a1 1 0 0 1-1-1V6.5M13.5 10h4l3.5 3.7V16a1 1 0 0 1-1 1h-.8M13.5 17h2${O(7, 17.2, 2)}${O(17.3, 17.2, 2)}`,
  plane: 'M10.5 13.5 3 11.5v-2l1.5-.5 6 .7L10 3.5l1.8-.5L15.5 10l4-.4c1.3-.1 2.2.6 2.2 1.5s-.9 1.6-2.2 1.5l-4-.4L11.8 19l-1.8-.5Z',
  ship: 'M3.5 14.5h17l-2 4.5H5.5ZM6 14.5v-5h12v5M9 9.5V5.5h6v4M2.5 21.5c1.6 0 1.6-.9 3.2-.9s1.6.9 3.2.9 1.6-.9 3.1-.9 1.6.9 3.2.9 1.6-.9 3.2-.9 1.6.9 3.1.9',
  train: `${BOX(5.5, 3.5, 13, 14, 3)}M5.5 11.5h13M9 14.5h.01M15 14.5h.01M8.5 17.5 6.5 21M15.5 17.5l2 3.5`,
  bike: `${O(6, 16, 3.8)}${O(18, 16, 3.8)}M6 16l3.5-7h6L18 16M9.5 9l3.2 7H6M12.7 16l2.8-7M14.5 6h2M8 9h2.5`,
  rocket: `M9 15.5 7.8 14C8.5 8.7 11.7 4.7 19 3.8c.5 7.5-3.5 11-8.7 12.2ZM8 13.5l-3.5.7 1.8-4 3.2-.9M10.5 16l-.7 3.5 4-1.8.9-3.2M6 17.5c-1 .8-1.5 1.8-1.6 3 1.2-.1 2.2-.6 3-1.6${O(14.3, 8.7, 1.5)}`,
  // machines and code
  server: `${BOX(4, 4, 16, 7, 2)}${BOX(4, 13, 16, 7, 2)}M7.5 7.5h.01M7.5 16.5h.01M11 7.5h5.5M11 16.5h5.5`,
  database: 'M4.5 6.2C4.5 4.5 7.9 3.3 12 3.3s7.5 1.2 7.5 2.9-3.4 2.9-7.5 2.9-7.5-1.2-7.5-2.9ZM4.5 6.2v11.6c0 1.7 3.4 2.9 7.5 2.9s7.5-1.2 7.5-2.9V6.2M4.5 12c0 1.7 3.4 2.9 7.5 2.9s7.5-1.2 7.5-2.9',
  cloud: 'M7 18.5a4.3 4.3 0 0 1-.6-8.5 5.8 5.8 0 0 1 11.2 1 3.8 3.8 0 0 1-.3 7.5Z',
  laptop: `${BOX(5, 5, 14, 10, 1.8)}M2.5 18.5h19`,
  phone: `${BOX(7, 3, 10, 18, 2.5)}M11 17.8h2`,
  screen: `${BOX(3.5, 4, 17, 12, 2)}M12 16v4M8.5 20h7`,
  browser: `${BOX(3.5, 4.5, 17, 15, 2.5)}M3.5 9h17M6.5 6.8h.01M9 6.8h.01`,
  code: 'M8 7.5 3.5 12 8 16.5M16 7.5l4.5 4.5-4.5 4.5M13.7 5.5l-3.4 13',
  terminal: `${BOX(3.5, 4.5, 17, 15, 2.5)}M7.5 9.5 10.3 12l-2.8 2.5M12.5 14.8h4`,
  chip: `${BOX(6.5, 6.5, 11, 11, 2)}${BOX(10, 10, 4, 4, .8)}M9.5 6.5V3.5M14.5 6.5V3.5M9.5 20.5v-3M14.5 20.5v-3M6.5 9.5h-3M6.5 14.5h-3M20.5 9.5h-3M20.5 14.5h-3`,
  wifi: 'M2.8 9.3a13.4 13.4 0 0 1 18.4 0M5.9 12.7a8.9 8.9 0 0 1 12.2 0M9 16a4.4 4.4 0 0 1 6 0M12 19.3h.01',
  link: 'M10 14a4 4 0 0 0 5.7 0l3.3-3.3a4 4 0 0 0-5.7-5.7L12 6.3M14 10a4 4 0 0 0-5.7 0L5 13.3A4 4 0 0 0 10.7 19L12 17.7',
  plug: 'M9 3.5V8M15 3.5V8M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0ZM12 17v4',
  battery: `${BOX(2.5, 7.5, 16, 9, 2.5)}M21.5 10.5v3M6 10.8v2.4M9.5 10.8v2.4M13 10.8v2.4`,
  layers: 'M12 3.5 21 8l-9 4.5L3 8ZM3.5 12.3l8.5 4.2 8.5-4.2M3.5 16.3l8.5 4.2 8.5-4.2',
  puzzle: 'M4 9.5V6.5A1.5 1.5 0 0 1 5.5 5h3.2a2.3 2.3 0 1 1 4.4 0h3.2a1.5 1.5 0 0 1 1.5 1.5v3.2a2.3 2.3 0 1 1 0 4.4v4.4a1.5 1.5 0 0 1-1.5 1.5h-4a2.3 2.3 0 0 0-4.4 0H5.5A1.5 1.5 0 0 1 4 18.5V14a2.3 2.3 0 1 0 0-4.5Z',
  gear: `${O(12, 12, 3.2)}M10.3 3.5h3.4l.5 2.6 1.7 1 2.5-.9 1.7 2.9-2 1.7v2l2 1.7-1.7 2.9-2.5-.9-1.7 1-.5 2.6h-3.4l-.5-2.6-1.7-1-2.5.9-1.7-2.9 2-1.7v-2l-2-1.7 1.7-2.9 2.5.9 1.7-1Z`,
  tool: 'M14.5 6.5a4.5 4.5 0 0 1 5.7-2.7l-2.9 2.9.5 2 2 .5 2.7-2.9a4.5 4.5 0 0 1-6.2 5.4l-7.6 7.7a2.1 2.1 0 0 1-3-3l7.7-7.6a4.5 4.5 0 0 1 1.1-2.3Z',
  // messages
  mail: `${BOX(3, 5, 18, 14, 2.5)}M3.7 7l8.3 6.2L20.3 7`,
  chat: 'M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5ZM8 8.5h8M8 11.5h5',
  call: 'M6.3 3.7h2.5l1.5 4-2 1.6a11.5 11.5 0 0 0 6.4 6.4l1.6-2 4 1.5v2.5a2.3 2.3 0 0 1-2.5 2.3C10.5 19.5 4.5 13.5 4 6.2a2.3 2.3 0 0 1 2.3-2.5Z',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15ZM10 20.5a2.2 2.2 0 0 0 4 0M12 5V3',
  send: 'M20.5 3.5 3.5 10.3l7 3.2 3.2 7ZM10.5 13.5l4-4',
  megaphone: 'M4 10v4a1.5 1.5 0 0 0 1.5 1.5H8l8.5 4.5V4L8 8.5H5.5A1.5 1.5 0 0 0 4 10ZM8.5 15.5l1 5h2.5M19.5 9.5c.8.6 1.2 1.5 1.2 2.5s-.4 1.9-1.2 2.5',
  news: 'M5 4.5h11.5V18a2 2 0 0 0 4 0V9h-4M5 4.5A1.5 1.5 0 0 0 3.5 6v12a2 2 0 0 0 2 2h13M7 8.5h6M7 12h6M7 15.5h4',
  // money and trade
  money: `${BOX(2.5, 6, 19, 12, 2.5)}${O(12, 12, 2.7)}M6 12h.01M18 12h.01`,
  coin: `${O(12, 12, 9)}M14.9 9c-.5-1-1.5-1.5-2.9-1.5-1.7 0-2.9.8-2.9 2.2 0 3.1 6 1.4 6 4.5 0 1.5-1.3 2.3-3.1 2.3-1.6 0-2.7-.6-3.2-1.7M12 5.8v1.7M12 16.5v1.7`,
  card: `${BOX(2.5, 5.5, 19, 13, 2.5)}M2.5 10h19M6 14.8h3.5`,
  wallet: 'M17.5 7.5V6A1.5 1.5 0 0 0 16 4.5H6A2.5 2.5 0 0 0 3.5 7v10A2.5 2.5 0 0 0 6 19.5h13a1.5 1.5 0 0 0 1.5-1.5V9A1.5 1.5 0 0 0 19 7.5H6M20.5 11.5H17a2 2 0 0 0 0 4h3.5',
  cart: `M2.5 4h2.3l2.4 11.3a1.5 1.5 0 0 0 1.5 1.2h8.7a1.5 1.5 0 0 0 1.5-1.2L20.5 8H5.7${O(9.3, 19.8, 1.2)}${O(17, 19.8, 1.2)}`,
  bag: 'M5.5 8h13l1 11a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19ZM8.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5',
  box: 'M12 3.3 20 7.5v9L12 20.7 4 16.5v-9ZM4.2 7.7 12 12l7.8-4.3M12 12v8.5M8 5.5l8 4.3',
  gift: `${BOX(4, 11, 16, 9.5, 1.5)}${BOX(3, 7.5, 18, 3.5, 1)}M12 7.5v13M12 7.5C10.5 3.5 6 3 6.3 5.7 6.5 7.3 9.5 7.5 12 7.5ZM12 7.5c1.5-4 6-4.5 5.7-1.8-.2 1.6-3.2 1.8-5.7 1.8Z`,
  tag: 'M3.5 11V5A1.5 1.5 0 0 1 5 3.5h6l9.3 9.3a1.5 1.5 0 0 1 0 2.1l-5.4 5.4a1.5 1.5 0 0 1-2.1 0ZM7.7 7.7h.01',
  receipt: 'M5.5 3.5h13v17l-2.2-1.5-2.1 1.5-2.2-1.5-2.2 1.5-2.1-1.5-2.2 1.5ZM9 8h6M9 11.5h6M9 15h3',
  // figures and work
  chart: 'M4 3.5V18a2 2 0 0 0 2 2h14.5M8.5 16v-4M12.5 16V7.5M16.5 16v-6',
  pie: 'M10.5 4a8.5 8.5 0 1 0 9.5 9.5h-9.5ZM14.5 3.2v6.3h6.3a8.5 8.5 0 0 0-6.3-6.3Z',
  up: 'M3.5 17 9.5 11l4 4 7-8M15.5 6.5h5v5',
  down: 'M3.5 7 9.5 13l4-4 7 8M15.5 17.5h5v-5',
  target: `${O(12, 12, 9)}${O(12, 12, 5)}M12 12h.01`,
  flag: 'M5.5 21V4M5.5 4.5c4-2 8 2 13 0v9c-5 2-9-2-13 0',
  trophy: 'M7.5 3.5h9V10a4.5 4.5 0 0 1-9 0ZM7.5 5.5h-4c0 3 1.3 5 4.2 5.2M16.5 5.5h4c0 3-1.3 5-4.2 5.2M12 14.5V18M8 20.5c0-1.5 1-2.5 2.5-2.5h3c1.5 0 2.5 1 2.5 2.5Z',
  medal: `${O(12, 15, 5.5)}M8.5 10.5 5 3.5h4.5l2.5 5 2.5-5H19l-3.5 7M12 13v4`,
  star: 'm12 3.3 2.7 5.5 6 .9-4.4 4.3 1 6L12 17.2 6.7 20l1-6L3.3 9.7l6-.9Z',
  check: `${O(12, 12, 9)}M8 12.3l2.7 2.7L16 9.5`,
  cross: `${O(12, 12, 9)}M9 9l6 6M15 9l-6 6`,
  warning: 'M10.6 4.3 2.8 17.7A1.6 1.6 0 0 0 4.2 20h15.6a1.6 1.6 0 0 0 1.4-2.3L13.4 4.3a1.6 1.6 0 0 0-2.8 0ZM12 9.5v4M12 16.7h.01',
  info: `${O(12, 12, 9)}M12 11v5.2M12 7.9h.01`,
  question: `${O(12, 12, 9)}M9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.5-1.2 1-1.2 1.9M12 16.5h.01`,
  idea: 'M9 17.5c0-2-3.5-3.3-3.5-7.5a6.5 6.5 0 0 1 13 0c0 4.2-3.5 5.5-3.5 7.5ZM9.5 20.7h5M12 17.5v-4M10 11.5l2 2 2-2',
  search: `${O(10.5, 10.5, 6.5)}M15.3 15.3l5.2 5.2`,
  edit: 'M4 20l1-4.5L16.3 4.2a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L8.5 19ZM14 6.5l3.5 3.5',
  file: 'M6.5 3.5h7l5 5V19a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5ZM13.5 3.5v5h5M8.5 13h7M8.5 16.5h5',
  folder: 'M3 6.5A1.5 1.5 0 0 1 4.5 5h4.7l2.3 2.5h8A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18Z',
  clipboard: 'M9 5H6.5A1.5 1.5 0 0 0 5 6.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V6.5A1.5 1.5 0 0 0 17.5 5H15M9 3.5h6V7H9ZM8.5 13.5l2.3 2.3 4.7-4.8',
  list: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
  calendar: `${BOX(3.5, 5, 17, 15.5, 2.5)}M3.5 10h17M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01`,
  clock: `${O(12, 12, 9)}M12 7v5l3.3 2`,
  hourglass: 'M6.5 3.5h11M6.5 20.5h11M7.5 3.5c0 5 3.5 6 3.5 8.5s-3.5 3.5-3.5 8.5M16.5 3.5c0 5-3.5 6-3.5 8.5s3.5 3.5 3.5 8.5M10 18h4',
  filter: 'M3.5 5h17l-6.5 8v5.5l-4 2V13Z',
  lock: `${BOX(5, 10.5, 14, 10, 2.5)}M8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.5v2`,
  key: `${O(8, 15.5, 4.5)}M11.3 12.3 20 3.6M16.5 7l3 3M14 9.5l2 2`,
  shield: 'M12 3.3 19.5 6v5.5c0 4.5-3 7.7-7.5 9.3-4.5-1.6-7.5-4.8-7.5-9.3V6ZM8.7 12l2.4 2.4 4.3-4.5',
  law: 'M12 3.5v17M7.5 20.5h9M5 6.5h14M5 6.5l-2.8 7a3 3 0 0 0 5.6 0ZM19 6.5l-2.8 7a3 3 0 0 0 5.6 0Z',
  handshake: 'M2.5 7.5 6 6l5 1.5M21.5 7.5 18 6l-4.5 1L9.5 10.5c1.3 1.6 3 1.5 4.5 0l5 4.7M2.5 15.5 5 15l5 4.3c1 .8 2 .3 2.3-.5M12 17l2.3 1.8c1 .7 2.2 0 2.3-1M14.5 15.3l2 1.7c1 .7 2.4-.2 2.5-1.5l2.5-.3',
  recycle: 'M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5',
  download: 'M12 3.5v12M7 11l5 5 5-5M4.5 20.5h15',
  upload: 'M12 16V4M7 8.5l5-5 5 5M4.5 20.5h15',
  play: `${O(12, 12, 9)}M10 8.5l5.5 3.5-5.5 3.5Z`,
  // nature and body
  sun: `${O(12, 12, 4)}M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M18.5 5.5l-1.4 1.4M6.9 17.1l-1.4 1.4`,
  moon: 'M20 14.2A8.3 8.3 0 0 1 9.8 4a8.3 8.3 0 1 0 10.2 10.2Z',
  rain: 'M7 14.5a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.7 1 3.5 3.5 0 0 1-.2 7ZM8 18l-.8 2.5M12 18l-.8 2.5M16 18l-.8 2.5',
  snow: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.8 4.5 12 6.5l2.2-2M9.8 19.5l2.2-2 2.2 2',
  storm: 'M7 14.5a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.7 1 3.5 3.5 0 0 1-.2 7M12.5 11l-2.5 4.5h4L11.5 20.5',
  wind: 'M3 9h10.5a2.7 2.7 0 1 0-2.6-3.5M3 13h15a2.7 2.7 0 1 1-2.6 3.5M3 17h7.5a2.2 2.2 0 1 1-2 3',
  water: 'M12 3.3c4 4.7 6.3 7.9 6.3 11a6.3 6.3 0 0 1-12.6 0c0-3.1 2.3-6.3 6.3-11ZM9 14.5a3 3 0 0 0 2.5 3',
  fire: 'M12 21a6.5 6.5 0 0 1-6.5-6.5c0-2.7 1.3-4.2 2.5-5.8.5 1 .9 1.6 1.7 2C9.5 7.5 10.7 5 13.5 3c0 3 5 5.5 5 11.3A6.5 6.5 0 0 1 12 21ZM12 21a3 3 0 0 1-3-3c0-1.7 1.5-2.5 3-4.5 1.5 2 3 2.8 3 4.5a3 3 0 0 1-3 3Z',
  leaf: 'M5 19C4 10.5 9 4.5 20 4c.5 10.5-5 16.5-13 14.5M4 20.5c1.5-4.5 4.5-8 9-10',
  tree: 'M12 21v-9M12 15.5l3-2.5M12 3a5 5 0 0 1 4.8 6.2 4 4 0 0 1-1.3 7.8h-7A4 4 0 0 1 7.2 9.2 5 5 0 0 1 12 3Z',
  mountain: 'M2.5 19.5 9 6.5l4 7.5 2.5-3.5 6 9ZM6.8 11l2.2 1.5 2-1.7',
  paw: 'M12 11.5c2.7 0 5 2.8 5 5.3 0 1.7-1.2 2.7-2.7 2.7-1 0-1.5-.4-2.3-.4s-1.3.4-2.3.4c-1.5 0-2.7-1-2.7-2.7 0-2.5 2.3-5.3 5-5.3ZM5 9v1.5M9.3 5v2M14.7 5v2M19 9v1.5',
  bug: 'M8 9.5h8V15a4 4 0 0 1-8 0ZM9 9.5V8a3 3 0 0 1 6 0v1.5M8 12.5H4M20 12.5h-4M8 9.5 5 7M16 9.5 19 7M8.5 17 5.5 19.5M15.5 17l3 2.5M12 12v6.5',
  dna: 'M7 3c0 6 10 6 10 12M17 3c0 6-10 6-10 12M7 15c0 2.5 1.5 4 3.5 6M17 15c0 2.5-1.5 4-3.5 6M8 5h8M8 17.5h8M9.5 11h5',
  flask: 'M9.5 3.5h5M10.5 3.5v6L4.8 18a1.7 1.7 0 0 0 1.5 2.6h11.4a1.7 1.7 0 0 0 1.5-2.6L13.5 9.5v-6M7.5 15h9',
  atom: `M12 12h.01M12 8c5 0 9 1.8 9 4s-4 4-9 4-9-1.8-9-4 4-4 9-4ZM15.5 10c2.5 4.3 2.9 8.7 1 9.8s-5.5-1.5-8-5.8-2.9-8.7-1-9.8 5.5 1.5 8 5.8ZM8.5 10c-2.5 4.3-2.9 8.7-1 9.8s5.5-1.5 8-5.8 2.9-8.7 1-9.8-5.5 1.5-8 5.8Z`,
  pill: 'M10.5 20a4.6 4.6 0 0 1-6.5-6.5L13.5 4A4.6 4.6 0 0 1 20 10.5ZM8.7 8.7l6.6 6.6',
  pulse: 'M2.5 12.5h4L9.5 5l5 14 3-6.5h4',
  // food and leisure
  food: 'M7 3v5.5M4.5 3v4a2.5 2.5 0 0 0 5 0V3M7 9.5V21M17 21v-7M17 14h-2.5V8c0-3 1-5 2.5-5Z',
  coffee: 'M5 9h12v6a4.5 4.5 0 0 1-4.5 4.5h-3A4.5 4.5 0 0 1 5 15ZM17 10.5h1.5a2.5 2.5 0 0 1 0 5H17M8.5 3.5v2M13 3.5v2',
  apple: 'M12 7.5c-2-1.5-7.5-1-7.5 5 0 4.5 3 8 5.3 8 .9 0 1.4-.4 2.2-.4s1.3.4 2.2.4c2.3 0 5.3-3.5 5.3-8 0-6-5.5-6.5-7.5-5ZM12 7.5c0-2 .8-3.7 3-4.5',
  book: 'M12 6.5C10 5 7 4.5 3.5 4.8V18c3.5-.3 6.5.2 8.5 1.7 2-1.5 5-2 8.5-1.7V4.8C17 4.5 14 5 12 6.5ZM12 6.5v13.2',
  pen: 'M4 20c2-6 6-13 15.5-16C19 11 14 15.5 7.5 16.5M4 20l5.5-7',
  camera: `M3.5 8.5A1.5 1.5 0 0 1 5 7h2.5L9 4.5h6L16.5 7H19a1.5 1.5 0 0 1 1.5 1.5V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18Z${O(12, 13, 3.5)}`,
  image: `${BOX(3.5, 4.5, 17, 15, 2.5)}${O(8.5, 9.5, 1.5)}M4 17l5-4.5 3.5 3 3-2.5 4.7 4`,
  video: `${BOX(2.5, 6, 13, 12, 2.5)}M15.5 10.5l6-3.5v10l-6-3.5`,
  music: `${O(6.5, 17.5, 2.5)}${O(17, 15.5, 2.5)}M9 17.5V6l10.5-2.5v12`,
  mic: `${BOX(9, 3, 6, 11, 3)}M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3`,
  palette: 'M12 3.5a8.5 8.5 0 1 0 0 17c1.5 0 2-1 1.7-2.2-.4-1.5.5-2.8 2.2-2.8h2c1.7 0 2.6-1.2 2.6-3.2 0-5-3.8-8.8-8.5-8.8ZM7.8 12h.01M9.5 8h.01M14.5 8h.01',
  game: 'M7.5 7h9a5 5 0 0 1 5 5.3c-.2 3.2-1 5.7-3 5.7-1.5 0-2-2-3.5-2H9c-1.5 0-2 2-3.5 2-2 0-2.8-2.5-3-5.7A5 5 0 0 1 7.5 7ZM7.5 10v3M6 11.5h3M15 10.5h.01M17.5 12.5h.01',
  ball: `${O(12, 12, 9)}M12 8.5l3.3 2.4-1.3 3.9h-4l-1.3-3.9ZM12 3v5.5M20.5 10l-5.2.9M17.5 19l-3.5-4.2M6.5 19l3.5-4.2M3.5 10l5.2.9`,
  bolt: 'M13 3 5 13.5h5.5L10.5 21 19 10.5h-6Z',
  sofa: 'M5.5 11V8A2.5 2.5 0 0 1 8 5.5h8A2.5 2.5 0 0 1 18.5 8v3M5.5 11a2 2 0 1 0-2 2.5V17h17v-3.5a2 2 0 1 0-2-2.5v2.5h-13ZM5.5 17v2M18.5 17v2',
  bed: 'M3 19V6M3 16h18v3M21 16v-2.5A2.5 2.5 0 0 0 18.5 11H11v5M3 11h8M7 8.5h.01',
  shirt: 'M8.5 4 3.5 7l1.8 4 2.2-1v10h9V10l2.2 1 1.8-4-5-3c-.5 1.3-1.8 2-3.5 2S9 5.3 8.5 4Z',
  anchor: `${O(12, 5.5, 2)}M12 7.5V20.5M8.5 11h7M4 13.5c.5 4.5 3.5 7 8 7s7.5-2.5 8-7`,
};

// Other words for the same thing. Whole words of a label are looked up here too.
const ALSO = {
  user: 'person customer client visitor guest member patient buyer applicant employee man woman people account profile login human owner',
  team: 'users group staff customers community audience family crew department hr colleagues employees volunteers everyone friends',
  robot: 'bot ai assistant automation bob model agent llm gpt', brain: 'mind think thinking intelligence memory learning psychology learn neural',
  hand: 'touch stop hello wave', eye: 'view watch see look vision monitoring observe visibility', smile: 'happy satisfaction joy mood emoji fun', heart: 'love health like favourite favorite wellbeing care', thumb: 'approve approval recommend approved',
  home: 'house household living rent housing', building: 'office company business headquarters hq city enterprise tower corporate', shop: 'store retail market marketplace storefront boutique', factory: 'plant manufacturing industry production warehouse supplier', bank: 'government museum institution treasury court', school: 'education university college study student students teacher training course degree graduate exam class',
  hospital: 'medical clinic doctor healthcare nurse', pin: 'location place address gps destination where', map: 'route directions geography travel territory', globe: 'world web internet website global international online www earth planet dns domain language',
  car: 'drive vehicle taxi driving transport', truck: 'delivery shipping transport logistics ship deliver dispatch courier', plane: 'flight airport fly trip holiday vacation', ship: 'boat sea port cruise', train: 'rail metro subway bus', bike: 'bicycle cycling', rocket: 'launch startup deploy deployment go-live release boost',
  server: 'backend host hosting rack worker service nginx', database: 'db sql storage data postgres mysql mongodb warehouse store redis cache records', cloud: 'aws azure saas cdn gcp', laptop: 'computer pc notebook', phone: 'mobile smartphone app ios android iphone', screen: 'monitor desktop display tv presentation slides demo', browser: 'webpage page frontend site web-app ui window', code: 'develop development programming software build coding script html developer api sdk refactor', terminal: 'console shell cli command', chip: 'embedding embeddings cpu processor hardware gpu electronics',
  wifi: 'wireless network signal router', link: 'url connect connection connections chain gateway', plug: 'power electricity plugin integration connector energy', battery: 'charge charging', layers: 'stack levels tiers architecture', puzzle: 'module fit solution component solve extension', gear: 'settings process setup configure configuration engine system operations machine', tool: 'fix repair maintenance maintain wrench tools support service',
  mail: 'email e-mail inbox newsletter letter message post', chat: 'message messages talk conversation comment comments discussion feedback interview discuss sms slack social', call: 'telephone hotline contact ring', bell: 'alert notification notify notifications reminder alarm', send: 'submit share publish', megaphone: 'marketing announce announcement promotion ads advertising campaign advertise promote', news: 'newspaper article press blog media content',
  money: 'cash price budget cost costs revenue salary income sales finance fee profit funding invest', coin: 'dollar currency tax interest coins savings save', card: 'payment pay credit checkout debit payments stripe', wallet: 'expenses spending spend', cart: 'basket purchase buy order orders ecommerce', bag: 'shopping products product', box: 'package parcel inventory stock packaging pack item goods', gift: 'present reward bonus birthday', tag: 'label offer discount pricing brand', receipt: 'bill invoice billing',
  chart: 'statistics analytics analysis report metrics analyse analyze results graph dashboard measure reporting', pie: 'share portion segment', up: 'growth increase rise grow trend scale improve performance improvement', down: 'decline decrease loss fall drop churn reduce', target: 'goal goals aim objective focus accuracy strategy', flag: 'milestone finish country end', trophy: 'win winner award success champion victory', medal: 'quality certificate certification rank badge best', star: 'rating review favourite reviews feature premium',
  check: 'done complete completed ok yes accept accepted confirm confirmed tick pass passed finished approve validated valid verify test testing qa', cross: 'no reject rejected cancel cancelled fail failed error delete remove wrong denied declined', warning: 'risk danger caution problem threats threat issue risks', info: 'information about details', question: 'help faq why ask unknown', idea: 'lightbulb bulb tip insight innovation ideas creative brainstorm concept inspiration opportunities ideation',
  search: 'index retriever retrieval query queries find research explore discover discovery magnifier lookup investigate', edit: 'pencil write change draft writing', file: 'document paper contract page documents form policy docs', folder: 'files archive project', clipboard: 'checklist task tasks plan requirements survey audit inspect review', list: 'items agenda todo backlog queue', calendar: 'date schedule event booking deadline day month appointment meeting events week', clock: 'time hours duration minutes wait late hour', hourglass: 'waiting pending delay loading', filter: 'funnel sort select screening',
  lock: 'security secure password private privacy auth authentication login-secure', key: 'access token credentials permission', shield: 'protection protect safety firewall insurance safe defense defence', law: 'legal balance justice scales compare fair compliance', handshake: 'deal partner agreement partnership partners negotiation trust sign close', recycle: 'refresh sync cycle repeat loop reuse renew return refund update retry', download: 'import install', upload: 'export', play: 'start begin run video-play watch-video',
  sun: 'summer day sunny solar light sunlight sunrise heat evaporation', moon: 'night sleep dark evening', rain: 'weather shower precipitation', snow: 'winter cold ice frozen freeze', storm: 'thunder lightning', wind: 'air breeze windy', water: 'drop liquid ocean blood oil moisture hydration drink condensation fluid collection', fire: 'flame hot burn heating', leaf: 'eco nature green sustainability plant environment plants', tree: 'forest wood park', mountain: 'hike peak outdoors rock', paw: 'pet dog cat animal animals pets', bug: 'insect defect virus debugging bugs debug', dna: 'gene genetics biology genome', flask: 'chemistry lab experiment science chemical laboratory', atom: 'physics nuclear react', pill: 'medicine drug vitamin medication treatment', pulse: 'heartbeat vitals activity exercise fitness sport',
  food: 'eat restaurant dinner meal lunch kitchen cook cooking recipe diet nutrition groceries', coffee: 'cafe tea breakfast break cup brew espresso', apple: 'fruit healthy', book: 'read reading library knowledge manual guide story documentation books', pen: 'sign signature author', camera: 'photo photography', image: 'picture gallery photos', video: 'film movie youtube stream recording', music: 'song audio sound', mic: 'voice podcast speak speech', palette: 'art design colour color paint branding creative-work designer', game: 'gaming play-game controller entertainment games', ball: 'football soccer sports', bolt: 'fast speed quick energy-bolt electric instant efficiency', sofa: 'furniture lounge', bed: 'hotel rest stay', shirt: 'clothes clothing fashion', anchor: 'harbour harbor',
};
const WORDS = new Map(Object.keys(ICONS).map((k) => [k, k]));
for (const [name, list] of Object.entries(ALSO)) for (const w of list.split(' ')) if (!WORDS.has(w)) WORDS.set(w, name);

const single = (w) => (w.length > 3 ? w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : w);

/** The icon with this name, or one that means the same. */
const iconFor = (name) => {
  const w = String(name || '').toLowerCase().replace(/^@/, '').replace(/_/g, '-');
  return WORDS.get(w) || WORDS.get(single(w)) || null;
};

/** An icon that suits a label, going by its words; the last ones say most: "customer database". */
const PHRASES = { 'web app': 'browser', 'web application': 'browser', 'web site': 'browser', 'vector store': 'database', 'data store': 'database', 'feature store': 'database', 'message broker': 'list', 'load balancer': 'filter', 'web server': 'server', 'file server': 'server', 'app server': 'server', 'app store': 'shop', 'credit card': 'card', 'call center': 'call', 'call centre': 'call', 'real estate': 'home', 'high school': 'school', 'phone call': 'call' };
function guessIcon(label) {
  const phrase = Object.keys(PHRASES).find((p) => new RegExp(`\\b${p}s?\\b`, 'i').test(label || ''));
  if (phrase) return PHRASES[phrase];
  const words = String(label || '').toLowerCase().match(/[\p{L}-]+/gu) || [];
  if (words.length > 5) return null;
  for (const w of words.reverse()) {
    const hit = iconFor(w);
    if (hit) return hit;
  }
  return null;
}

module.exports = { ICONS, iconFor, guessIcon };
