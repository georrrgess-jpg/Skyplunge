// What the Studio, the results and the Workshop say alike of something that Bob made: the sign for the kind of thing it is, and
// how good it is from 0 to 10 by his own strict look at it. The colour only helps, the number says it.
import { ICONS } from '../icons.js';

export const SIGNS = {
  model: ['M12 3.6l7.4 4.2v8.4L12 20.4l-7.400-4.200V7.800z', 'M4.600 7.800L12 12l7.400-4.200', 'M12 12v8.400'],
  sound: ['M9 17.500V6.200l9.500-2v11', 'M9 17.500a2.400 2.400 0 1 1-4.800 0 2.400 2.400 0 0 1 4.800 0z', 'M18.500 15.200a2.400 2.400 0 1 1-4.800 0 2.400 2.400 0 0 1 4.800 0z', 'M9 9.700l9.500-2'],
  film: ['M4.500 6.500h15v11h-15z', 'M8 6.500v11', 'M16 6.500v11', 'M4.500 10.200H8', 'M4.500 13.800H8', 'M16 10.200h3.500', 'M16 13.800h3.500'],
  picture: ['M4.500 5.500h15v13h-15z', 'M4.500 15.500l4.200-4.300 3.800 3.800 2.200-2.200 4.800 4.700', 'M15.500 10.300a1.300 1.300 0 1 0 0-2.600 1.300 1.300 0 0 0 0 2.600z'],
  slides: ['M4 5h16', 'M5.500 5v10.500h13V5', 'M12 15.500V18', 'M8.500 20.500L12 18l3.500 2.500', 'M9 12.500v-2', 'M12 12.500V8.500', 'M15 12.500V9.800'],
  circuit: ['M3.500 12h3l1.500-3.500 2.700 7 2.600-7 1.700 3.500h5.500', 'M3.500 12v.01', 'M20.500 12v.01'],
  code: ['M8.500 8L4.500 12l4 4', 'M15.500 8l4 4-4 4', 'M13.300 5.500l-2.600 13'],
  cards: ['M7.500 7.500h12v9h-12z', 'M4.500 14V5h11.500', 'M10.500 11h6', 'M10.500 13.500h3.500'],
  page: ['M7 4h7l4 4v12H7z', 'M14 4v4h4', 'M9.800 12.500h5.500', 'M9.800 15.500h5.500'],
  thing: ICONS.spark,
};
export const points = (n) => (n === null || n === undefined ? '' : Number.isInteger(n) ? String(n) : n.toFixed(1));
export const tone = (n) => (n >= 8 ? 'good' : n >= 5 ? 'fair' : 'low');
/** As a word of its own: “8.5”. By ear it says of what. */
export const score = (h, n) => (n === null || n === undefined ? null : h('span', { class: `st-score ${tone(n)}`, role: 'img', 'aria-label': `Score ${points(n)} out of 10` }, points(n)));
