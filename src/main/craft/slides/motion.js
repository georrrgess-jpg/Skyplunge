'use strict';
// Movement in a deck: how one slide becomes the next, and, when they want it, the things on a slide that come in one after the
// other, by themselves or at a press each. Only what every PowerPoint since 2010 plays, and what Google Slides takes over.
const KINDS = ['calm', 'build', 'press', 'none'];

/** @param kind calm: a soft change of slides; build: the parts come in by themselves; press: one for each press; none */
const change = (kind) => (kind === 'none' ? '' : '<p:transition spd="med"><p:fade/></p:transition>');

/** The groups of things that come in together: the numbers of their shapes, in order. Title, ground and foot stand from the start. */
function groups(s, idOf) {
  const by = new Map();
  let order = 0;
  for (const e of s.all) {
    if (e.foot || ['title', 'small', 'source', 'art', 'credit', 'by'].includes(e.role)) continue;
    const id = idOf(e);
    if (!id) continue;
    const key = e.part ?? (e.t === 'chart' || e.t === 'table' || (e.t === 'text' && ['body', 'sub'].includes(e.role)) ? `one${order++}` : null);
    if (key === null) continue;
    if (!by.has(key)) by.set(key, []);
    by.get(key).push(id);
  }
  return [...by.values()];
}

/** @returns the timing of a slide, '' when nothing moves on it */
function timing(s, kind, idOf) {
  if (kind !== 'build' && kind !== 'press') return '';
  const all = groups(s, idOf);
  if (!all.length || (all.length < 2 && s.layout === 'cover')) return '';
  const next = () => '@', press = kind === 'press';
  const fade = (shape, how, delay) => `<p:par><p:cTn id="${next()}" presetID="10" presetClass="entr" presetSubtype="0" fill="hold" nodeType="${how}"><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst><p:childTnLst><p:set><p:cBhvr><p:cTn id="${next()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${shape}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set><p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${next()}" dur="450"/><p:tgtEl><p:spTgt spid="${shape}"/></p:tgtEl></p:cBhvr></p:animEffect></p:childTnLst></p:cTn></p:par>`;
  // One press, or none: the outer step waits for it, the inner ones begin together.
  const step = (shapes) => `<p:par><p:cTn id="${next()}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/>${press ? '' : '<p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>'}</p:stCondLst><p:childTnLst>${shapes}</p:childTnLst></p:cTn></p:par>`;
  const inner = (list, delay, how) => `<p:par><p:cTn id="${next()}" fill="hold"><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst><p:childTnLst>${list.map((shape, i) => fade(shape, i ? 'withEffect' : how, 0)).join('')}</p:childTnLst></p:cTn></p:par>`;
  const steps = press ? all.map((g) => step(inner(g, 0, 'clickEffect'))).join('') : step(all.map((g, i) => inner(g, i * 450, 'afterEffect')).join(''));
  let id = 2; // the numbers go up as they stand in the file
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${steps}</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`.replace(/id="@"/g, () => `id="${++id}"`);
}

module.exports = { KINDS, change, timing, groups };
