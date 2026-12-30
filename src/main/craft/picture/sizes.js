'use strict';
// The sizes that designs are made in. Pixels for screens; millimetres for paper, with the room that a printer cuts off.
const px = (w, h, says, safe = 0) => ({ w, h, says, safe }); // safe: the share at top and bottom that the app covers with its own things
const MM = 96 / 25.4; // CSS pixels in a millimetre
const DPI = 300;
const mm = (w, h, says) => ({ w: Math.round((w / 25.4) * DPI), h: Math.round((h / 25.4) * DPI), mm: [w, h], says });

const SIZES = {
  square: px(1080, 1080, 'square post'),
  portrait: px(1080, 1350, 'Instagram or Facebook post, 4:5'),
  tall: px(1080, 1440, 'Instagram grid, 3:4'),
  story: px(1080, 1920, 'story, reel, TikTok, Shorts, 9:16', 0.14),
  landscape: px(1200, 630, 'link preview, Facebook and LinkedIn'),
  x: px(1600, 900, 'post on X, 16:9'),
  thumbnail: px(1280, 720, 'YouTube thumbnail'),
  channel: px(2560, 1440, 'YouTube channel art; what matters within the middle 1546 x 423'),
  linkedin: px(1584, 396, 'LinkedIn cover'),
  facebook: px(1640, 624, 'Facebook cover'),
  event: px(1920, 1005, 'Facebook event cover'),
  pin: px(1000, 1500, 'Pinterest pin, 2:3'),
  etsy: px(2000, 2000, 'shop picture'),
  product: px(2000, 2000, 'product picture for a shop, plain background'),
  logo: px(1600, 1600, 'logo'),
  icon: px(1024, 1024, 'app icon'),
  desktop: px(3840, 2160, 'wallpaper for a PC'),
  phone: px(1290, 2796, 'wallpaper for a phone', 0.18),
  banner: px(1500, 500, 'web banner, X header'),
  slide: px(1920, 1080, 'screen, 16:9'),
  a2: mm(420, 594, 'poster, A2'),
  a3: mm(297, 420, 'poster, A3'),
  a4: mm(210, 297, 'flyer or notice, A4'),
  a5: mm(148, 210, 'flyer, A5'),
  a6: mm(105, 148, 'postcard, A6'),
  dl: mm(99, 210, 'flyer that fits an envelope, DL'),
  letter: mm(215.9, 279.4, 'US Letter'),
  tabloid: mm(279.4, 431.8, 'poster, 11 x 17 inches'),
  poster: mm(457.2, 609.6, 'poster, 18 x 24 inches'),
  card: mm(85, 55, 'business card'),
  uscard: mm(88.9, 50.8, 'US business card'),
  cd: mm(120, 120, 'record or album cover, CD'),
  cover: px(3000, 3000, 'album cover for streaming'),
  book: px(1600, 2560, 'e-book cover'),
};
const SAME = { instagram: 'portrait', post: 'portrait', reel: 'story', tiktok: 'story', shorts: 'story', youtube: 'thumbnail', facebookcover: 'facebook', facebookevent: 'event', eventcover: 'event', twitter: 'x', pinterest: 'pin', wallpaper: 'desktop', flyer: 'a5', postcard: 'a6', businesscard: 'card', album: 'cover', ebook: 'book' };

/** "a3 landscape", "1200x800", "210x297mm", "instagram" as { w, h, mm, name }, or null */
function sizeOf(said) {
  const s = String(said || '').toLowerCase().trim(), free = /^(\d{2,5}(?:\.\d+)?)\s*[x×]\s*(\d{2,5}(?:\.\d+)?)\s*(mm|px)?$/.exec(s);
  if (free) {
    const a = Number(free[1]), b = Number(free[2]);
    if (free[3] === 'mm') return a >= 20 && b >= 20 && a <= 1200 && b <= 1200 ? { ...mm(a, b, 'own size'), name: s } : null;
    return a >= 32 && b >= 32 && a <= 8000 && b <= 8000 ? { ...px(Math.round(a), Math.round(b), 'own size'), name: s } : null;
  }
  const [, word, turn] = /^([a-z0-9 -]+?)(?:[ -](landscape|sideways|portrait|upright))?$/.exec(s) || [], key = (word || '').replace(/[ -]/g, ''), it = SIZES[SAME[key] || key];
  if (!it) return null;
  const across = /landscape|sideways/.test(turn || ''), flip = it.mm && turn && across !== it.w > it.h;
  return { ...it, ...(flip ? { w: it.h, h: it.w, mm: [it.mm[1], it.mm[0]] } : {}), name: SAME[key] || key };
}

module.exports = { SIZES, sizeOf, MM, DPI };
