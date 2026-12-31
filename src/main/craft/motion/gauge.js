'use strict';
// Measures one scene while it stands in the hidden window with everything there: what is cut off, what covers what, how small the
// smallest words are, how much stands there and how much of the picture is used.
/* global document, getComputedStyle */

function gauge(i) {
  const root = document.getElementById('film').getBoundingClientRect(), sec = document.querySelectorAll('.sc')[i], u = Math.min(root.width, root.height) / 100, out = [];
  const shown = (el) => { for (let e = el; e && e !== sec; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.3) return false; } return true; };
  for (const el of sec.querySelectorAll('.h,.p,.kick,.pill,.num,.src,.say,.by,.nm,svg text')) {
    if (el.parentElement.closest('.h,.p,.kick,.pill,.num,.by,svg text') && !el.matches('.by') || !el.textContent.trim() || !shown(el)) continue;
    const range = document.createRange(); range.selectNodeContents(el);
    const r = range.getBoundingClientRect(); if (r.width < 1) continue;
    const svg = !!el.ownerSVGElement, m = svg ? el.getScreenCTM() : null, px = parseFloat(getComputedStyle(el).fontSize) * (m ? Math.hypot(m.b, m.d) : 1);
    out.push({ text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 80), x: r.left / u, y: r.top / u, w: r.width / u, h: r.height / u, size: Math.round((px / u) * 10) / 10, small: el.matches('.src'), rail: !!el.closest('.rail,.race'), last: !!el.closest('.when1:last-child'), svg });
  }
  const W = root.width / u, H = root.height / u, things = [...sec.querySelectorAll('.cam .art,.cam .disc,.cam .bar,.cam .plot,.cam .ring,.cam .draw,.cam .dial,.cam .half')].filter(shown).map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.left / u, y: r.top / u, w: r.width / u, h: r.height / u })).filter((r) => r.w > 1 && r.h > 1);
  const all = [...out.filter((t) => !t.small), ...things], room = all.length ? { x: Math.max(0, Math.min(...all.map((t) => t.x))), y: Math.max(0, Math.min(...all.map((t) => t.y))), r: Math.min(W, Math.max(...all.map((t) => t.x + t.w))), b: Math.min(H, Math.max(...all.map((t) => t.y + t.h))) } : { x: 0, y: 0, r: 0, b: 0 };
  return { texts: out, W, H, k: Number(sec.style.getPropertyValue('--k')) || 1, used: ((room.r - room.x) * (room.b - room.y)) / (W * H), things: things.length };
}

module.exports = { gauge };
