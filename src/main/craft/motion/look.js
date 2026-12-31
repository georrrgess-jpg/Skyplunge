'use strict';
// How a moving picture looks: which typefaces go with which colours, what can be read on what, and the style sheet that every scene
// shares. Sizes are counted in --u, a hundredth of the shorter side, so that the same scene works lying, standing and square.
const { PALETTES, NAMES } = require('../picture/kit');

const channel = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (hex) => { const [r, g, b] = rgb(hex).map(channel); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`; };

/** For headlines and for the rest. */
const PAIRS = {
  ember: 'Bricolage Grotesque + Onest', midnight: 'Space Grotesk + Onest', forest: 'Fraunces + Onest', sea: 'Bricolage Grotesque + Onest', mono: 'Archivo + Archivo', ink: 'Anton + Archivo', clay: 'Fraunces + Onest',
  candy: 'Unbounded + Nunito', lemon: 'Anton + Archivo', grape: 'Unbounded + Onest', ice: 'Archivo + Onest', sage: 'Instrument Serif + Onest', noir: 'Bodoni Moda + Onest', cobalt: 'Archivo + Space Grotesk',
};
/** How a face is set large: weight, spacing, height of a line, how large against the others, and whether in capitals. */
const SET = {
  Anton: [400, 0, 1.08, 1.12, 1], Archivo: [800, -0.03, 0.98, 1], 'Bricolage Grotesque': [800, -0.03, 0.98, 1.02], 'Space Grotesk': [700, -0.035, 1, 0.98], Unbounded: [800, -0.035, 1.06, 0.8], Onest: [800, -0.03, 1, 0.98], Lexend: [700, -0.035, 1.02, 0.94], Nunito: [900, -0.02, 1, 1],
  Oswald: [700, -0.005, 1.1, 1.08, 1], 'Bodoni Moda': [700, -0.02, 1.02, 1.02], 'Instrument Serif': [400, -0.02, 0.98, 1.2], Fraunces: [700, -0.025, 1.02, 1], Pacifico: [400, 0, 1.4, 0.9], Caveat: [700, 0, 0.95, 1.3], 'Permanent Marker': [400, 0, 1.12, 0.92], 'Special Elite': [400, -0.02, 1.1, 0.94], 'JetBrains Mono': [800, -0.05, 1.06, 0.84],
};

/** The ground of a scene and what can be read on it. */
function tone(on, c) {
  const bg = { ground: c.ground, quiet: c.quiet, ink: c.ink, accent: c.accent, second: c.second }[on];
  const fg = [on === 'accent' ? c['on-accent'] : on === 'ink' ? c.ground : c.ink, c.ground, c.ink, '#ffffff', '#101010'].find((x, i, all) => contrast(x, bg) >= (i ? 4.5 : 3.8) || i === all.length - 1);
  // What stands out: the accent where it can be seen, else the second colour, else the ink with a mark under it.
  const hi = [c.accent, c.second].find((x) => x !== bg && contrast(x, bg) >= 3 && contrast(x, fg) >= 1.35), other = [c.second, c.accent, fg].find((x) => x !== bg && x !== hi && contrast(x, bg) >= 1.35);
  const block = hi || other || fg, onBlock = [c['on-accent'], c.ground, c.ink, '#ffffff', '#101010'].sort((a, b) => contrast(b, block) - contrast(a, block))[0];
  // Light patches on a coloured ground, the two bright colours on a dark one.
  const dark = light(bg) < 0.12, glow1 = dark ? mix(bg, block, 0.55) : mix(bg, '#ffffff', 0.4), glow2 = dark ? mix(bg, other || fg, 0.5) : mix(bg, c.second, 0.32);
  return { bg, fg, glow1, glow2, hi: hi || fg, mark: hi ? '' : 'mark', block, 'on-block': onBlock, other: other || fg, soft: mix(bg, fg, 0.09), mid: mix(bg, fg, 0.2), mute: mix(fg, bg, contrast(mix(fg, bg, 0.3), bg) >= 4.5 ? 0.3 : 0.12) };
}

function dressed(film) {
  const name = film.palette || 'ember', c = Object.fromEntries(PALETTES[name].map((v, i) => [NAMES[i], v]));
  // Colours of their own go before those of the palette; what cannot be read on them is replaced.
  Object.assign(c, film.own);
  if (film.own.ground && !film.own.ink && contrast(c.ink, c.ground) < 7) c.ink = light(c.ground) > 0.3 ? mix(c.ground, '#0c0c10', 0.88) : mix(c.ground, '#ffffff', 0.93);
  if ((film.own.ground || film.own.ink) && !film.own.quiet) c.quiet = mix(c.ground, c.ink, 0.12);
  if (film.own.accent && !film.own['on-accent']) c['on-accent'] = ['#ffffff', '#101010', c.ground, c.ink].sort((a, b) => contrast(b, c.accent) - contrast(a, c.accent))[0];
  const [display, text] = (film.fonts || PAIRS[name]).split(' + '), [weight, space, high, large, caps] = SET[display];
  return { c, display, text, weight, space, high, large, caps: !!caps, look: film.look || { lemon: 'rays', midnight: 'glow', grape: 'glow', noir: 'plain', ice: 'grid', cobalt: 'shapes', ink: 'grid', sage: 'paper', clay: 'paper' }[name] || 'shapes' };
}

// Which grounds suit which scene, in this order; never the same twice in a row.
const GROUNDS = { title: ['accent', 'ink'], logo: ['ground', 'ink', 'quiet'], words: ['accent', 'ground', 'ink'], number: ['ink', 'accent', 'ground'], quote: ['ink', 'quiet', 'accent'], end: ['accent', 'ink'], picture: ['ground', 'quiet', 'ink'], compare: ['ground'] };
const grounds = (scenes, set) => { let last = ''; for (const s of scenes) { const same = (a, b) => a && b && contrast(set.c[a], set.c[b]) < 1.02; s.on ||= (GROUNDS[s.kind] || ['ground', 'quiet', 'ink']).find((g) => g !== last && !same(g, last)) || 'quiet'; last = s.on; } };

const CSS = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
#film{position:relative;overflow:hidden;width:var(--w);height:var(--h);background:var(--ground);font-family:var(--text);font-kerning:normal;text-rendering:geometricPrecision;-webkit-font-smoothing:antialiased;contain:strict}
.sc{position:absolute;inset:0;overflow:hidden;background:var(--bg);color:var(--fg);will-change:transform,clip-path;--z:calc(var(--u)*var(--k,1))}
.sc[hidden]{display:none}
.cam,.back,.fx{position:absolute;inset:0}.cam{will-change:transform}
.fx{width:100%;height:100%;pointer-events:none}
.body{position:absolute;inset:var(--safe);display:flex;flex-direction:column;justify-content:center;gap:calc(var(--z)*4.2)}
.said .body{bottom:calc(var(--safe-b) + var(--u)*9)}
svg{display:block;overflow:visible}img{display:block}
ul{list-style:none;display:contents}
.h{font-family:var(--display);font-weight:var(--weight);letter-spacing:var(--space);line-height:var(--high);text-transform:var(--caps);text-wrap:balance;font-size:calc(var(--z)*var(--large)*var(--s,10));font-variant-ligatures:no-contextual}
.p{font-size:calc(var(--z)*var(--s,4));line-height:1.32;text-wrap:pretty;font-weight:480}
.kick{font-size:calc(var(--z)*2.9);font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--hi);display:flex;align-items:center;gap:.8em;line-height:1.2}
.kick::before{content:"";width:2.4em;height:.22em;background:currentColor;border-radius:1em;flex:none}
.mid .kick{justify-content:center}.mid .kick::before{display:none}
.hi{color:var(--hi);font-weight:inherit}.mark .hi{background:linear-gradient(var(--other),var(--other)) 0 calc(100% - .02em)/100% .09em no-repeat}
.w,.l{display:inline-block;will-change:transform}.w>i{display:inline-block;font-style:inherit;will-change:transform}
.mid{align-items:center;text-align:center}
.art{position:relative;display:grid;place-items:center;flex:none}.art>svg,.art>img{max-width:100%;max-height:100%;width:100%;height:100%;object-fit:contain}
.art.photo{overflow:hidden;border-radius:calc(var(--u)*3)}.art.photo>img{object-fit:cover}
.icon{width:100%;height:100%}.badge{color:var(--on-block)}.badge>i{position:absolute;inset:0;color:var(--block)}.badge>i svg{width:100%;height:100%}.badge>.icon{position:relative;width:52%;height:52%}
.disc{display:grid;place-items:center;border-radius:50%;background:var(--block);color:var(--on-block);flex:none}.disc>svg{width:54%;height:54%}.disc>.h{--s:4;font-size:calc(var(--d)*.46)}
.disc{width:var(--d);height:var(--d)}.disc.big{background:var(--soft);color:var(--hi)}.disc.big>svg.pic{width:72%;height:72%}
.two{flex-direction:row;align-items:center;gap:calc(var(--u)*7)}.two>.txt{flex:1 1 0;min-width:0}.up .two,.sq .two.stack2{flex-direction:column;justify-content:center;gap:calc(var(--z)*5)}.up .two>.txt,.sq .two.stack2>.txt{flex:none;width:100%}
.txt{display:flex;flex-direction:column;gap:calc(var(--z)*3.2)}
.title .art{width:calc(var(--u)*66);height:calc(var(--u)*66)}.up .title .art{width:calc(var(--u)*62);height:calc(var(--u)*62)}.sq .title .art{width:calc(var(--u)*40);height:calc(var(--u)*40)}
.list{display:flex;flex-direction:column;gap:calc(var(--z)*3.4);flex:1.55 1 0;min-width:0}.up .list,.sq .list{flex:none;width:100%}
.li{display:flex;align-items:center;gap:calc(var(--z)*2.8);--d:calc(var(--z)*10)}.li .h{--s:5.4;line-height:1.1;text-wrap:pretty}.li .p{--s:3.3;color:var(--mute);margin-top:.25em}
.steps{display:flex;gap:calc(var(--u)*3);align-items:stretch;position:relative;width:100%}.step{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;text-align:center;gap:calc(var(--z)*2.6);--d:calc(var(--z)*17);position:relative}
.step .h{--s:4.6;line-height:1.12}.step .p{--s:3;color:var(--mute)}
.thread{position:absolute;background:var(--mid);left:calc(50%/var(--n));right:calc(50%/var(--n));top:calc(var(--z)*8.5 - var(--u)*.35);height:calc(var(--u)*.7);border-radius:9em}.thread>i{position:absolute;inset:0;background:var(--hi);border-radius:9em;transform-origin:0 0}
.up .steps,.sq .steps{flex-direction:column;gap:calc(var(--z)*4.4)}.up .step,.sq .step{flex-direction:row;text-align:left;gap:calc(var(--z)*3.4);--d:calc(var(--z)*13)}
.up .steps>.thread,.sq .steps>.thread{left:calc(var(--z)*6.5 - var(--u)*.35);right:auto;width:calc(var(--u)*.7);height:auto;top:calc(50%/var(--n));bottom:calc(50%/var(--n))}
.num{font-variant-numeric:tabular-nums lining-nums;white-space:nowrap}
.number .big{--s:30;line-height:.95}.up .number .big{--s:27}.number .h.label{--s:6.4}.number .p{color:var(--mute);--s:3.4}
.dial{position:relative;width:calc(var(--z)*58);height:calc(var(--z)*58);display:grid;place-items:center;flex:none}.dial svg{position:absolute;inset:0;transform:rotate(-90deg)}.dial .big{--s:15}
.bars{display:grid;grid-template-columns:max-content 1fr;gap:calc(var(--z)*2.6) calc(var(--z)*2.6);align-items:center;width:100%}.bars .p{--s:3.7;line-height:1.1;font-weight:600;max-width:calc(var(--u)*42)}.up .bars .p{max-width:calc(var(--u)*28)}
.track{display:flex;align-items:center;gap:calc(var(--z)*1.8)}.bar{height:calc(var(--z)*7);border-radius:calc(var(--z)*1);background:var(--c);flex:none}.track .num{font-family:var(--display);font-weight:var(--weight);font-size:calc(var(--z)*4.6)}
.cols{display:flex;align-items:flex-end;gap:calc(var(--u)*2.4);width:100%;height:calc(var(--u)*56)}.up .cols{height:calc(var(--u)*78)}.sq .cols{height:calc(var(--u)*48)}.colm{flex:1 1 0;min-width:0;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:calc(var(--u)*1.4)}
.colm .bar{width:100%;height:auto;max-width:calc(var(--u)*23);border-radius:calc(var(--u)*1) calc(var(--u)*1) 0 0}.colm .num{font-family:var(--display);font-weight:var(--weight);font-size:min(calc(var(--u)*4.6),calc(var(--u)*30/var(--n)))}.colm .p{font-size:min(calc(var(--u)*3.4),calc(var(--u)*22/var(--n)));line-height:1.12;min-height:2.3em;font-weight:600;text-align:center;overflow-wrap:anywhere}
.plot{width:100%;flex:none}.plot text{font-family:var(--text);fill:var(--mute);font-weight:600}.plot .num{fill:var(--fg);font-family:var(--display);font-weight:var(--weight)}
.donut{display:flex;align-items:center;justify-content:center;gap:calc(var(--u)*9);width:100%}.up .donut{flex-direction:column;gap:calc(var(--u)*7)}.ring{width:calc(var(--u)*56);height:calc(var(--u)*56);position:relative;flex:none;display:grid;place-items:center}.sq .ring{width:calc(var(--u)*40);height:calc(var(--u)*40)}.ring>svg{position:absolute;inset:0;transform:rotate(-90deg)}
.key{display:grid;grid-template-columns:auto auto auto;gap:calc(var(--z)*2.4) calc(var(--z)*2);align-items:center}.key i{width:calc(var(--z)*3.6);height:calc(var(--z)*3.6);border-radius:30%;background:var(--c)}.key .p{--s:3.9;font-weight:600}.key .num{font-family:var(--display);font-weight:var(--weight);font-size:calc(var(--z)*4.6);text-align:right}
.src{position:absolute;left:var(--safe-l);bottom:calc(var(--safe-b)*.45);font-size:calc(var(--u)*2.1);color:var(--mute)}
.race{position:relative;width:100%;height:calc(var(--u)*66)}.up .race{height:calc(var(--u)*104)}.sq .race{height:calc(var(--u)*62)}.rr{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;gap:calc(var(--u)*1.6);will-change:transform}.rr .nm{flex:none;text-align:right;font-weight:650;white-space:nowrap;line-height:1.05}.rr .bar{border-radius:calc(var(--u)*.8);height:80%}.rr .num{font-family:var(--display);font-weight:var(--weight)}
.when{position:absolute;right:0;bottom:-1%;font-family:var(--display);font-weight:var(--weight);font-size:calc(var(--u)*20);line-height:1;color:var(--mid);letter-spacing:-.03em}
.versus{position:absolute;inset:0;display:flex}.up .versus{flex-direction:column}.half{flex:1 1 0;min-width:0;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:calc(var(--z)*4);padding:calc(var(--u)*8) calc(var(--u)*11);background:var(--bg);color:var(--fg)}.half .h{--s:9.4}.half .p{--s:4;display:flex;gap:.7em;align-items:flex-start}.half .dot{width:.5em;height:.5em;border-radius:50%;flex:none;background:var(--hi);margin-top:.42em}.up .half{padding:calc(var(--u)*11) calc(var(--u)*8)}
.half .art{width:calc(var(--z)*20);height:calc(var(--z)*20)}
.vs{position:absolute;left:50%;top:50%;--d:calc(var(--u)*15);margin:calc(var(--u)*-7.5);z-index:2}.vs .h{font-size:calc(var(--u)*6)}
.quote .h{--s:8.4;line-height:1.14}.quote .open{width:calc(var(--z)*13);height:calc(var(--z)*13);color:var(--hi);font-family:Georgia,serif}.by{display:flex;align-items:center;gap:calc(var(--z)*2.2);font-size:calc(var(--z)*3.8);font-weight:700}.by span{font-weight:450;color:var(--mute)}
.wall{position:absolute;inset:0;overflow:hidden}.wall>.art{position:absolute;inset:-6%;width:auto;height:auto;border-radius:0;will-change:transform}.wall .art>*{width:100%;height:100%}.shade{position:absolute;inset:0;background:linear-gradient(to top,rgb(0 0 0/.78),rgb(0 0 0/.35) 38%,transparent 66%)}
.over{position:absolute;left:var(--safe-l);right:var(--safe-l);bottom:var(--safe-b);color:#fff;display:flex;flex-direction:column;gap:calc(var(--z)*2.4);--hi:#fff}
.picture .art.free{height:calc(var(--u)*58);width:calc(var(--u)*80)}
.mark1{display:flex;flex-direction:column;align-items:center;gap:calc(var(--z)*4)}.mark1 .art{width:calc(var(--z)*34);height:calc(var(--z)*34);position:relative}.mark1 .h{--s:15;line-height:1.05;white-space:nowrap}.mark1 .p{--s:4.2;color:var(--mute);letter-spacing:.02em}.mark1 .art>svg{color:var(--hi)}
.art>.burst{position:absolute;inset:-34%;width:168%;height:168%;max-width:none;max-height:none;color:var(--other)}
.row{display:flex;justify-content:center;gap:calc(var(--u)*4);width:100%;--d:calc(var(--z)*24)}.cell{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;text-align:center;gap:calc(var(--z)*2.6)}.cell .h{--s:4.8;line-height:1.12}.cell .p{--s:3.1;color:var(--mute)}
.up .row,.sq .row{flex-wrap:wrap;row-gap:calc(var(--z)*5)}.up .cell,.sq .cell{flex:0 0 calc(50% - var(--u)*2)}.up .row[style*="--n:3"] .cell{flex-basis:100%}.sq .row[style*="--n:3"] .cell{flex-basis:calc(33% - var(--u)*3)}
.time{position:relative;width:100%}.rail{position:relative;width:max-content;display:flex;will-change:transform}.when1{width:calc(var(--u)*50);padding-right:calc(var(--u)*5);position:relative;padding-top:calc(var(--u)*7)}.when1 .dot{position:absolute;left:0;top:0;width:calc(var(--u)*4);height:calc(var(--u)*4);border-radius:50%;background:var(--hi)}
.rail .thread{left:calc(var(--u)*2);right:calc(var(--u)*48);top:calc(var(--u)*1.65)}.when1 .h{--s:8;font-size:calc(var(--u)*var(--large)*11);color:var(--hi)}.when1 .p{font-size:calc(var(--u)*4.7);font-weight:550;margin-top:.5em}
.up .rail{width:100%;flex-direction:column;gap:calc(var(--z)*4)}.up .when1{width:100%;padding:0 0 0 calc(var(--u)*9)}.up .when1 .dot{top:calc(var(--z)*2)}.up .when1 .h{font-size:calc(var(--z)*var(--large)*8)}.up .when1 .p{font-size:calc(var(--z)*4);margin-top:.2em}.up .rail .thread{left:calc(var(--u)*1.65);right:auto;top:calc(var(--z)*3);bottom:calc(var(--z)*6)}
.draw{flex:1 1 auto;min-height:0;width:100%;display:grid;place-items:center}.draw>svg{width:100%;height:100%;max-height:100%}.stage.full{inset:0;gap:0}.stage .h{--s:7;flex:none}.stage .p{flex:none}.stage.full .top{position:absolute;left:var(--safe-l);right:var(--safe-l);top:calc(var(--u)*6);display:flex;flex-direction:column;gap:calc(var(--z)*1.6)}
.end .h{--s:15}.end .art{width:calc(var(--z)*26);height:calc(var(--z)*26)}.pill{display:inline-flex;align-items:center;gap:.6em;background:var(--block);color:var(--on-block);border-radius:9em;padding:.62em 1.3em;font-size:calc(var(--z)*4.8);font-weight:700;line-height:1.1}
.say{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-b)*.62);max-width:86%;width:max-content;text-align:center;font-size:calc(var(--u)*3.3);line-height:1.3;font-weight:550;text-wrap:balance;background:rgb(0 0 0/.72);color:#fff;border-radius:calc(var(--u)*1.4);padding:.45em .95em;z-index:3}
.stackup{display:flex;flex-direction:column;align-items:flex-start;gap:calc(var(--u)*1.2);width:100%}.stackup .h{white-space:nowrap;width:max-content;transform-origin:0 50%;line-height:var(--tightline,.95)}
.ones{position:relative;width:100%;height:100%}.ones .h{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;--s:19}.ones .h>span{display:block;max-width:100%}
.ov{position:absolute;inset:0;z-index:40;pointer-events:none}.ov>i{position:absolute}
.grain{position:absolute;inset:0;pointer-events:none}
`;

module.exports = { CSS, dressed, tone, grounds, contrast, mix, PAIRS, SET };
