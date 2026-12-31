'use strict';
// The slides as a real PowerPoint file, which is a zip archive of texts: a theme with its colours and typefaces, a master with
// seven layouts and proper placeholders, and slides whose text, shapes, tables and charts can all be changed by hand. Google
// Slides, Canva and LibreOffice read it as well, so it keeps to what all of them understand.
const { KINDS, change, timing } = require('./motion');
const { make } = require('../../rules/pages');
const { chartXml, esc } = require('./chart');
const { steps } = require('./path');
const { contrast } = require('./themes');

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PACK = 'http://schemas.openxmlformats.org/package/2006';
const E = (pt) => Math.round(pt * 12700);
const rels = (list) => `${HEAD}<Relationships xmlns="${PACK}/relationships">${list.map(([id, type, to, out]) => `<Relationship Id="${id}" Type="${type.includes(':') ? type : `${REL}/${type}`}" Target="${esc(to)}"${out ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;

const clr = (c) => { const more = (c.lum ? `<a:lumMod val="${c.lum[0] * 1000}"/><a:lumOff val="${c.lum[1] * 1000}"/>` : '') + (c.alpha < 1 ? `<a:alpha val="${Math.round(c.alpha * 100000)}"/>` : ''); return c.scheme ? `<a:schemeClr val="${c.scheme}">${more}</a:schemeClr>` : `<a:srgbClr val="${c.hex}">${more}</a:srgbClr>`; };
const fill = (c) => (c ? `<a:solidFill>${clr(c)}</a:solidFill>` : '<a:noFill/>');
const ln = (c, w, more = '') => (c ? `<a:ln w="${E(w)}" cap="rnd">${fill(c)}${more}<a:round/></a:ln>` : '<a:ln><a:noFill/></a:ln>');
const box = (e, more = '', tag = 'a') => `<${tag}:xfrm${more}><a:off x="${E(e.x)}" y="${E(e.y)}"/><a:ext cx="${Math.max(0, E(e.w))}" cy="${Math.max(0, E(e.h))}"/></${tag}:xfrm>`;
const DECOR = '<a:extLst><a:ext uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}"><adec:decorative xmlns:adec="http://schemas.microsoft.com/office/drawing/2017/decorative" val="1"/></a:ext></a:extLst>';
const ref = (font, theme) => (font === theme.head ? '+mj-lt' : font === theme.body ? '+mn-lt' : font);
const latin = (name) => `<a:latin typeface="${esc(name)}"/>${name.startsWith('+') ? `<a:ea typeface="${name.replace('lt', 'ea')}"/><a:cs typeface="${name.replace('lt', 'cs')}"/>` : `<a:cs typeface="${esc(name)}"/>`}`;

class Writer {
  constructor({ deck, slides, theme, title, lang }) {
    Object.assign(this, { deck, slides, theme, title });
    this.lang = { en: 'en-US', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', nl: 'nl-NL', pt: 'pt-PT', pl: 'pl-PL' }[lang] || (/^[a-z]{2}-[A-Z]{2}$/.test(lang) ? lang : 'en-US');
    this.files = {};
    this.charts = 0;
    this.media = new Map();
  }

  run(r, { size, face, bold, color, plainFace }) {
    const own = r.color || color, at = `lang="${this.lang}" sz="${Math.round(size * 100)}" b="${(r.b ?? bold) ? 1 : 0}"${r.i ? ' i="1"' : ''}${r.sub ? ' baseline="-25000"' : r.sup ? ' baseline="30000"' : ''} dirty="0"`;
    const link = r.href ? `<a:hlinkClick r:id="${this.link(r.href)}"/>` : '', look = `<a:rPr ${at}>${fill(own)}${plainFace ? '' : latin(ref(face, this.theme))}${link}</a:rPr>`;
    return r.text.split('\n').map((t) => (t ? `<a:r>${look}<a:t>${esc(t)}</a:t></a:r>` : '')).join(`<a:br>${look}</a:br>`);
  }

  paras(paras, { size, face, b, color, align = 'l', lead = 1, plainFace = false }) {
    return paras.map((p, i) => {
      const own = size * (p.k || 1), left = E((p.indent || 0) * size), al = { l: 'l', c: 'ctr', r: 'r' }[p.align || align], num = /^(\d+)\.$/.exec(p.bullet || '');
      const hang = p.bullet ? E((num ? 1.7 : 0.95) * size) : 0, mark = !p.bullet ? '<a:buNone/>' : num ? `<a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod"${num[1] > 1 ? ` startAt="${num[1]}"` : ''}/>` : `<a:buFont typeface="Arial"/><a:buChar char="${p.bullet}"/>`;
      return `<a:p><a:pPr marL="${left}" indent="${-hang}" algn="${al}"${p.level ? ` lvl="${p.level}"` : ''}><a:lnSpc><a:spcPct val="${Math.round(lead * 100000)}"/></a:lnSpc><a:spcBef><a:spcPts val="${i ? Math.round((p.before || 0) * size * 100) : 0}"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft>${mark}</a:pPr>${p.runs.map((r) => this.run(r, { size: own, face: p.font || face, bold: p.b ?? b, color: p.color || color, plainFace: plainFace && !p.font })).join('')}</a:p>`;
    }).join('');
  }

  link(url) {
    let id = this.now.links.get(url);
    if (!id) { this.now.links.set(url, (id = `rId${this.now.rels.length + 1}`)); this.now.rels.push([id, 'hyperlink', url, true]); }
    return id;
  }

  name(e, id) {
    const what = e.role === 'title' ? 'Title' : e.role ? e.role[0].toUpperCase() + e.role.slice(1) : { text: 'Text', shape: 'Shape', path: 'Drawing', line: 'Line', chart: 'Chart', table: 'Table', picture: 'Picture', place: 'Picture place' }[e.t];
    const decor = !e.alt && (e.t === 'path' || e.t === 'line' || e.t === 'shape');
    return `<p:cNvPr id="${id}" name="${esc(`${what} ${id}`)}"${e.alt ? ` descr="${esc(e.alt.slice(0, 400))}"` : ''}${decor ? `>${DECOR}</p:cNvPr>` : '/>'}`;
  }

  geometry(e) {
    const kx = 1000 * (e.w / e.box[0]), ky = 1000 * (e.h / e.box[1]), pt = (x, y) => `<a:pt x="${Math.round(x * kx)}" y="${Math.round(y * ky)}"/>`;
    const way = steps(e.d).map((s) => (s.move ? `<a:moveTo>${pt(...s.move)}</a:moveTo>` : s.line ? `<a:lnTo>${pt(...s.line)}</a:lnTo>` : s.cubic ? `<a:cubicBezTo>${pt(...s.cubic.slice(0, 2))}${pt(...s.cubic.slice(2, 4))}${pt(...s.cubic.slice(4))}</a:cubicBezTo>` : '<a:close/>')).join('');
    return `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${Math.max(1, Math.round(e.w * 1000))}" h="${Math.max(1, Math.round(e.h * 1000))}"${e.fill ? '' : ' fill="none"'}>${way}</a:path></a:pathLst></a:custGeom>`;
  }

  element(e) {
    const id = this.now.next++;
    if (e.id === undefined) e.id = id;
    if (e.t === 'text') {
      const kind = { title: 'type="title"', ctrTitle: 'type="ctrTitle"', subTitle: 'type="subTitle" idx="1"', body: 'idx="1"' }[e.ph], auto = e.ph === 'body' ? '<a:normAutofit/>' : '<a:noAutofit/>';
      return `<p:sp><p:nvSpPr>${this.name(e, id)}<p:cNvSpPr${kind ? '><a:spLocks noGrp="1"/></p:cNvSpPr>' : ' txBox="1"/>'}<p:nvPr>${kind ? `<p:ph ${kind}/>` : ''}</p:nvPr></p:nvSpPr><p:spPr>${box(e, e.turn ? ` rot="${Math.round(((e.turn + 360) % 360) * 60000)}"` : '')}${kind ? '' : '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/>'}</p:spPr><p:txBody><a:bodyPr wrap="${e.pre || (e.role === 'figure' && e.lines === 1 && e.align === 'l') ? 'none' : 'square'}" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${{ t: 't', m: 'ctr', b: 'b' }[e.valign]}" rtlCol="0">${auto}</a:bodyPr><a:lstStyle/>${this.paras(e.paras, { ...e, plainFace: !!kind && ref(e.face, this.theme) === (e.ph === 'body' || e.ph === 'subTitle' ? '+mn-lt' : '+mj-lt') })}</p:txBody></p:sp>`;
    }
    const empty = '<p:txBody><a:bodyPr rtlCol="0" anchor="ctr"/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody>';
    if (e.t === 'shape') {
      const round = e.kind === 'round' ? `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${Math.round(Math.min(50000, (e.r / Math.min(e.w, e.h)) * 100000))}"/></a:avLst></a:prstGeom>` : `<a:prstGeom prst="${e.kind === 'oval' ? 'ellipse' : 'rect'}"><a:avLst/></a:prstGeom>`;
      return `<p:sp><p:nvSpPr>${this.name(e, id)}<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${box(e)}${round}${fill(e.fill)}${ln(e.line, e.wide)}</p:spPr>${empty}</p:sp>`;
    }
    if (e.t === 'path') return `<p:sp><p:nvSpPr>${this.name(e, id)}<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${box(e)}${this.geometry(e)}${fill(e.fill)}${ln(e.line, e.wide)}</p:spPr>${empty}</p:sp>`;
    if (e.t === 'line') {
      const b = { x: Math.min(e.x1, e.x2), y: Math.min(e.y1, e.y2), w: Math.abs(e.x2 - e.x1), h: Math.abs(e.y2 - e.y1) };
      if (e.elbow === 'v') { e.id = this.now.next; return this.element({ t: 'path', ...b, w: b.w || 1, box: [b.w || 1, b.h], d: `M${e.x1 - b.x} 0V${b.h / 2}H${e.x2 - b.x}V${b.h}`, line: e.color, wide: e.wide, fill: null, alt: '' }); }
      const flip = `${e.x2 < e.x1 ? ' flipH="1"' : ''}${e.y2 < e.y1 ? ' flipV="1"' : ''}`, joined = e.from ? `<a:stCxn id="${this.idOf(e.from)}" idx="3"/><a:endCxn id="${this.idOf(e.to)}" idx="1"/>` : '';
      return `<p:cxnSp><p:nvCxnSpPr>${this.name(e, id)}<p:cNvCxnSpPr>${joined}</p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr><p:spPr>${box(b, flip)}<a:prstGeom prst="${e.elbow ? 'bentConnector3' : 'line'}"><a:avLst/></a:prstGeom><a:ln w="${E(e.wide)}">${fill(e.color)}${e.dash ? '<a:prstDash val="dash"/>' : ''}${e.head ? '<a:tailEnd type="triangle" w="med" len="med"/>' : ''}</a:ln></p:spPr></p:cxnSp>`;
    }
    if (e.t === 'place') return `<p:sp><p:nvSpPr>${this.name(e, id)}<p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="pic" idx="${20 + this.now.places++}"/></p:nvPr></p:nvSpPr><p:spPr>${box(e)}<a:prstGeom prst="${e.round ? 'ellipse' : 'rect'}"><a:avLst/></a:prstGeom></p:spPr></p:sp>`;
    if (e.t === 'picture') {
      const key = e.file, kind = e.mime.split('/')[1].replace('jpeg', 'jpg');
      if (!this.media.has(key)) { const to = `image${this.media.size + 1}.${kind}`; this.media.set(key, to); this.files[`ppt/media/${to}`] = e.data; }
      const rid = `rId${this.now.rels.push(['', 'image', `../media/${this.media.get(key)}`])}`;
      this.now.rels.at(-1)[0] = rid;
      const own = e.pw / e.ph, want = e.w / e.h, cut = own > want ? `l="${Math.round((1 - want / own) * 50000)}" r="${Math.round((1 - want / own) * 50000)}"` : `t="${Math.round((1 - own / want) * 50000)}" b="${Math.round((1 - own / want) * 50000)}"`;
      return `<p:pic><p:nvPicPr>${this.name(e, id)}<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:srcRect ${cut}/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${box(e)}<a:prstGeom prst="${e.round ? 'ellipse' : 'rect'}"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
    }
    if (e.t === 'chart') {
      const n = ++this.charts, { xml, book } = chartXml(e, clr), rid = `rId${this.now.rels.push(['', 'chart', `../charts/chart${n}.xml`])}`;
      this.now.rels.at(-1)[0] = rid;
      this.files[`ppt/charts/chart${n}.xml`] = xml;
      this.files[`ppt/embeddings/Microsoft_Excel_Sheet${n}.xlsx`] = book;
      this.files[`ppt/charts/_rels/chart${n}.xml.rels`] = rels([['rId1', 'package', `../embeddings/Microsoft_Excel_Sheet${n}.xlsx`]]);
      return `<p:graphicFrame><p:nvGraphicFramePr>${this.name(e, id)}<p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${box(e, '', 'p')}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="${rid}"/></a:graphicData></a:graphic></p:graphicFrame>`;
    }
    return this.table(e, id);
  }

  table(e, id) {
    const last = e.rows.length - 1, edge = (side, c, w) => `<a:${side}${c ? ` w="${E(w)}"` : ' w="0"'}>${c ? fill(c) : '<a:noFill/>'}</a:${side}>`;
    const cell = (c, i) => {
      const top = e.hair && i ? (e.head && i === 1 ? [e.strong, 1.5] : [e.line, 0.75]) : [null], low = e.hair && i < last ? (e.head && !i ? [e.strong, 1.5] : [e.line, 0.75]) : [null], air = E(0.4 * e.size);
      return `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${this.paras(c.paras, { size: e.size, face: e.face, b: false, color: e.color, align: c.align })}</a:txBody><a:tcPr marL="${E(c.l)}" marR="${E(c.r)}" marT="${c.valign === 't' ? air : 0}" marB="${c.valign === 'b' ? air : 0}" anchor="${{ t: 't', m: 'ctr', b: 'b' }[c.valign]}">${edge('lnL')}${edge('lnR')}${edge('lnT', ...top)}${edge('lnB', ...low)}${i === e.mark ? fill(e.markFill) : '<a:noFill/>'}</a:tcPr></a:tc>`;
    };
    return `<p:graphicFrame><p:nvGraphicFramePr>${this.name(e, id)}<p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${box(e, '', 'p')}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr${e.head ? ' firstRow="1"' : ''}><a:tableStyleId>{2D5ABB26-0587-4C30-8999-92F81FD0307C}</a:tableStyleId></a:tblPr><a:tblGrid>${e.widths.map((w) => `<a:gridCol w="${E(w)}"/>`).join('')}</a:tblGrid>${e.rows.map((r, i) => `<a:tr h="${E(r.h)}">${r.cells.map((c) => cell(c, i)).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
  }

  idOf(e) { return (this.ids.get(e) || 1); }

  slide(s, n) {
    this.now = { next: 2, rels: [['rId1', 'slideLayout', `../slideLayouts/slideLayout${layoutOf(s)}.xml`]], links: new Map(), places: 0 };
    // Lines that hold on to boxes need to know their numbers before they are written.
    this.ids = new Map();
    let at = 2;
    const parts = grouped(s.all.filter((e) => !e.foot)); // the foot goes into its own placeholders
    for (const p of parts) { if (p.group) at++; for (const e of p.group || [p]) this.ids.set(e, at++); }
    const body = parts.map((p) => {
      if (!p.group) return this.element(p);
      const id = this.now.next++, b = around(p.group), frame = `<a:off x="${E(b.x)}" y="${E(b.y)}"/><a:ext cx="${E(b.w)}" cy="${E(b.h)}"/>`;
      return `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${id}" name="Drawing ${id}">${DECOR}</p:cNvPr><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm>${frame}${frame.replace('a:off', 'a:chOff').replace('a:ext', 'a:chExt')}</a:xfrm></p:grpSpPr>${p.group.map((e) => this.element(e)).join('')}</p:grpSp>`;
    }).join('');
    const notes = !!s.notes, kind = s.layout === 'poster' ? 'none' : KINDS.includes(this.deck.motion) ? this.deck.motion : 'calm';
    if (notes) {
      this.now.rels.push([`rId${this.now.rels.length + 1}`, 'notesSlide', `../notesSlides/notesSlide${n}.xml`]);
      this.files[`ppt/notesSlides/notesSlide${n}.xml`] = `${HEAD}<p:notes ${NS}><p:cSld><p:spTree>${ROOT}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${s.notes.split('\n').map((t) => `<a:p>${t ? `<a:r><a:rPr lang="${this.lang}" dirty="0"/><a:t>${esc(t)}</a:t></a:r>` : ''}</a:p>`).join('')}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`;
      this.files[`ppt/notesSlides/_rels/notesSlide${n}.xml.rels`] = rels([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/slide${n}.xml`]]);
    }
    this.files[`ppt/slides/slide${n}.xml`] = `${HEAD}<p:sld ${NS}><p:cSld><p:bg><p:bgPr>${fill(s.c0.ground)}<a:effectLst/></p:bgPr></p:bg><p:spTree>${ROOT}${body}${this.foot(s, n)}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>${change(kind)}${timing(s, kind, (e) => (e.id && body.includes(`<p:cNvPr id="${e.id}"`) ? e.id : 0))}</p:sld>`;
    this.files[`ppt/slides/_rels/slide${n}.xml.rels`] = rels(this.now.rels);
  }

  foot(s, n) {
    if (!s.foot) return '';
    const one = (type, idx, inner, b, al) => `<p:sp><p:nvSpPr><p:cNvPr id="${this.now.next++}" name="${type === 'ftr' ? 'Footer' : 'Slide number'}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="${type}" sz="quarter" idx="${idx}"/></p:nvPr></p:nvSpPr><p:spPr>${box(b)}</p:spPr><p:txBody><a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/><a:lstStyle/><a:p><a:pPr algn="${al}"/>${inner}</a:p></p:txBody></p:sp>`, look = `<a:rPr lang="${this.lang}" sz="1100" dirty="0">${fill(s.foot.color)}${latin('+mn-lt')}</a:rPr>`;
    return `${s.foot.text ? one('ftr', 11, `<a:r>${look}<a:t>${esc(s.foot.text)}</a:t></a:r>`, s.foot.left, 'l') : ''}${s.foot.none ? '' : one('sldNum', 12, `<a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum">${look}<a:t>${n}</a:t></a:fld>`, s.foot.right, 'r')}`;
  }

  write() {
    const { theme: t, slides } = this, { W, H } = slides[0], f = this.files;
    slides.forEach((s, i) => this.slide(s, i + 1));
    const layouts = layoutsOf(t, W, H), noted = slides.map((s, i) => (s.notes ? i + 1 : 0)).filter(Boolean);
    f['ppt/theme/theme1.xml'] = themeXml(t, this.title);
    f['ppt/theme/theme2.xml'] = themeXml(t, 'Notes');
    f['ppt/slideMasters/slideMaster1.xml'] = masterXml(t, W, H, layouts.length);
    f['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = rels([...layouts.map((_, i) => [`rId${i + 1}`, 'slideLayout', `../slideLayouts/slideLayout${i + 1}.xml`]), [`rId${layouts.length + 1}`, 'theme', '../theme/theme1.xml']]);
    layouts.forEach((xml, i) => { f[`ppt/slideLayouts/slideLayout${i + 1}.xml`] = xml; f[`ppt/slideLayouts/_rels/slideLayout${i + 1}.xml.rels`] = rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]); });
    f['ppt/notesMasters/notesMaster1.xml'] = NOTES;
    f['ppt/notesMasters/_rels/notesMaster1.xml.rels'] = rels([['rId1', 'theme', '../theme/theme2.xml']]);
    f['ppt/presProps.xml'] = `${HEAD}<p:presentationPr ${NS}/>`;
    f['ppt/viewProps.xml'] = `${HEAD}<p:viewPr ${NS}/>`;
    f['ppt/tableStyles.xml'] = `${HEAD}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`;
    const k = slides.length;
    f['ppt/presentation.xml'] = `${HEAD}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId${k + 1}"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId${k + 2}"/></p:notesMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${E(W)}" cy="${E(H)}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle><a:defPPr><a:defRPr lang="${this.lang}"/></a:defPPr></p:defaultTextStyle></p:presentation>`;
    f['ppt/_rels/presentation.xml.rels'] = rels([...slides.map((_, i) => [`rId${i + 1}`, 'slide', `slides/slide${i + 1}.xml`]), [`rId${k + 1}`, 'slideMaster', 'slideMasters/slideMaster1.xml'], [`rId${k + 2}`, 'notesMaster', 'notesMasters/notesMaster1.xml'], [`rId${k + 3}`, 'presProps', 'presProps.xml'], [`rId${k + 4}`, 'viewProps', 'viewProps.xml'], [`rId${k + 5}`, 'theme', 'theme/theme1.xml'], [`rId${k + 6}`, 'tableStyles', 'tableStyles.xml']]);
    f['docProps/core.xml'] = `${HEAD}<cp:coreProperties xmlns:cp="${PACK}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(this.title)}</dc:title><dc:creator>${esc(this.deck.by || '')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`;
    f['docProps/app.xml'] = `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Slides>${k}</Slides><Notes>${noted.length}</Notes></Properties>`;
    f['_rels/.rels'] = rels([['rId1', 'officeDocument', 'ppt/presentation.xml'], ['rId2', `${PACK}/relationships/metadata/core-properties`, 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']]);
    const P = 'application/vnd.openxmlformats-officedocument.presentationml', type = { 'ppt/presentation.xml': `${P}.presentation.main+xml`, 'ppt/presProps.xml': `${P}.presProps+xml`, 'ppt/viewProps.xml': `${P}.viewProps+xml`, 'ppt/tableStyles.xml': `${P}.tableStyles+xml`, 'docProps/core.xml': 'application/vnd.openxmlformats-package.core-properties+xml', 'docProps/app.xml': 'application/vnd.openxmlformats-officedocument.extended-properties+xml' };
    const kindOf = (n) => type[n] || (/^ppt\/(slide|slideLayout|slideMaster|notesSlide|notesMaster)s\/[^/]+$/.exec(n) ? `${P}.${/^ppt\/(\w+)s\//.exec(n)[1]}+xml` : /^ppt\/theme\/[^/]+$/.test(n) ? 'application/vnd.openxmlformats-officedocument.theme+xml' : /^ppt\/charts\/[^/]+$/.test(n) ? 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml' : '');
    const all = Object.keys(f), types = `${HEAD}<Types xmlns="${PACK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/>${all.map((n) => [n, kindOf(n)]).filter(([, t2]) => t2).map(([n, t2]) => `<Override PartName="/${n}" ContentType="${t2}"/>`).join('')}</Types>`;
    return make({ '[Content_Types].xml': types, '_rels/.rels': f['_rels/.rels'], ...f });
  }
}

const ROOT = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const around = (all) => { const x = Math.min(...all.map((e) => e.x)), y = Math.min(...all.map((e) => e.y)); return { x, y, w: Math.max(...all.map((e) => e.x + e.w)) - x, h: Math.max(...all.map((e) => e.y + e.h)) - y }; };
/** The pieces of one drawing go together, so that a click takes all of it. */
function grouped(all) {
  const out = [];
  for (const e of all) if (e.role === 'art') { if (out.at(-1)?.group) out.at(-1).group.push(e); else out.push({ group: [e] }); } else out.push(e);
  return out.map((p) => (p.group?.length === 1 ? p.group[0] : p));
}

// --- Theme, master and layouts -------------------------------------------------------------------------------------------------
function themeXml(t, name) {
  const c = (n, h) => `<a:${n}><a:srgbClr val="${h}"/></a:${n}>`, dark = t.dark, font = (f) => `<a:latin typeface="${f}"/><a:ea typeface=""/><a:cs typeface=""/>`, fills = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3), lines = [6350, 12700, 19050].map((w) => `<a:ln w="${w}"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>`).join('');
  return `${HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${esc(String(name).slice(0, 60))}"><a:themeElements><a:clrScheme name="${t.key}">${c('dk1', dark ? t.bg : t.ink)}${c('lt1', dark ? t.ink : t.bg)}${c('dk2', dark ? t.panel : t.deep)}${c('lt2', dark ? t.soft : t.panel)}${t.a.map((h, i) => c(`accent${i + 1}`, h)).join('')}${c('accent6', t.soft)}${c('hlink', t.a[0])}${c('folHlink', t.soft)}</a:clrScheme><a:fontScheme name="${t.key}"><a:majorFont>${font(t.head)}</a:majorFont><a:minorFont>${font(t.body)}</a:minorFont></a:fontScheme><a:fmtScheme name="${t.key}"><a:fillStyleLst>${fills}</a:fillStyleLst><a:lnStyleLst>${lines}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fills}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
}
const MAP = (t) => (t.dark ? 'bg1="dk1" tx1="lt1" bg2="dk2" tx2="lt2"' : 'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2"') + ' accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"';

function holder(id, name, type, b, { text = '', size = 0, color = '', anchor = 't', al = 'l', b: bold } = {}) {
  const look = size ? `<a:lstStyle><a:lvl1pPr marL="0" indent="0" algn="${al}"><a:buNone/><a:defRPr sz="${size * 100}"${bold === undefined ? '' : ` b="${bold ? 1 : 0}"`}>${color ? `<a:solidFill><a:schemeClr val="${color}"/></a:solidFill>` : ''}</a:defRPr></a:lvl1pPr></a:lstStyle>` : '<a:lstStyle/>';
  const inner = type.includes('sldNum') ? `<a:p><a:pPr algn="r"/><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="en-US"/><a:t>‹#›</a:t></a:fld></a:p>` : `<a:p>${text ? `<a:r><a:rPr lang="en-US"/><a:t>${text}</a:t></a:r>` : '<a:endParaRPr lang="en-US"/>'}</a:p>`;
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph ${type}/></p:nvPr></p:nvSpPr><p:spPr>${b ? `${box(b)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>` : ''}</p:spPr><p:txBody><a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="${anchor}"><a:normAutofit/></a:bodyPr>${look}${inner}</p:txBody></p:sp>`;
}
const M = 56;
const foots = (W, H, from) => holder(from, 'Footer', 'type="ftr" sz="quarter" idx="11"', { x: M, y: H - 36, w: W * 0.6, h: 18 }, { size: 11, color: 'accent6', anchor: 'ctr' }) + holder(from + 1, 'Slide number', 'type="sldNum" sz="quarter" idx="12"', { x: W - M - 60, y: H - 36, w: 60, h: 18 }, { size: 11, color: 'accent6', anchor: 'ctr', al: 'r' });

function masterXml(t, W, H, n) {
  const level = (i) => `<a:lvl${i + 1}pPr marL="${E(22 * (i + 1))}" indent="${-E(22)}" algn="l" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="100000"/></a:lnSpc><a:spcBef><a:spcPts val="${i ? 500 : 1100}"/></a:spcBef><a:buClr><a:schemeClr val="accent1"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="${i ? '–' : '•'}"/><a:defRPr sz="${[22, 19, 17, 16, 16][i] * 100}" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill>${latin('+mn-lt')}</a:defRPr></a:lvl${i + 1}pPr>`;
  const other = [0, 1, 2].map((i) => `<a:lvl${i + 1}pPr marL="${i * 457200}" algn="l"><a:defRPr sz="1800"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill>${latin('+mn-lt')}</a:defRPr></a:lvl${i + 1}pPr>`).join('');
  return `${HEAD}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${ROOT}${holder(2, 'Title', 'type="title"', { x: M, y: 44, w: W - 2 * M, h: 78 }, { text: 'Say the point here' })}${holder(3, 'Text', 'type="body" idx="1"', { x: M, y: 138, w: W - 2 * M, h: H - 194 }, { text: 'Text' })}${foots(W, H, 4)}</p:spTree></p:cSld><p:clrMap ${MAP(t)}/><p:sldLayoutIdLst>${Array.from({ length: n }, (_, i) => `<p:sldLayoutId id="${2147483649 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:lnSpc><a:spcPct val="100000"/></a:lnSpc><a:spcBef><a:spcPct val="0"/></a:spcBef><a:buNone/><a:defRPr sz="${t.title * 100}" b="${t.bold ? 1 : 0}" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill>${latin('+mj-lt')}</a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle>${[0, 1, 2, 3, 4].map(level).join('')}</p:bodyStyle><p:otherStyle>${other}</p:otherStyle></p:txStyles></p:sldMaster>`;
}

const NAMES = ['Cover', 'Section', 'Title and text', 'Title only', 'Statement', 'Two columns', 'Picture and text'];
/** Which of the layouts of the file a slide belongs to. */
const layoutOf = (s) => ({ cover: 1, section: 2, points: s.all.some((e) => e.t === 'place' || e.t === 'picture') ? 7 : 3, statement: 5, quote: 5, close: 5 }[s.layout] || 4);
function layoutsOf(t, W, H) {
  const front = t.cover === 'full' ? 'deep' : t.cover === 'swiss' ? 'accent' : 'bg', ground = (g) => (g === 'bg' ? '' : `<p:bg><p:bgPr><a:solidFill><a:schemeClr val="${g === 'accent' ? 'accent1' : t.dark ? 'bg2' : 'tx2'}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`), on = (g) => (g === 'bg' ? 'tx1' : g === 'accent' ? (contrast(t.bg, t.a[0]) >= 4.5 ? 'bg1' : 'tx1') : t.dark ? 'tx1' : 'bg1');
  const lay = (name, type, g, inner) => `${HEAD}<p:sldLayout ${NS} type="${type}" preserve="1"><p:cSld name="${name}">${ground(g)}<p:spTree>${ROOT}${inner}${foots(W, H, 10)}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
  const title = (b, o = {}) => holder(2, 'Title', 'type="title"', b, { text: 'Say the point here', ...o }), head = title({ x: M, y: 44, w: W - 2 * M, h: 78 }), body = (id, idx, b) => holder(id, `Text ${idx}`, `${idx > 1 ? 'sz="half" ' : ''}idx="${idx}"`, b, { text: 'Text' });
  return [
    lay(NAMES[0], 'title', front, `${holder(2, 'Title', 'type="ctrTitle"', { x: M, y: 90, w: W * 0.5, h: 220 }, { text: 'Title', size: 50, color: on(front), anchor: 'b' })}${holder(3, 'Subtitle', 'type="subTitle" idx="1"', { x: M, y: 330, w: W * 0.5, h: 70 }, { text: 'What it is about', size: 22, color: front === 'bg' ? 'accent6' : on(front) })}`),
    lay(NAMES[1], 'secHead', t.section, `${title({ x: M, y: 200, w: W * 0.72, h: 190 }, { size: 52, color: on(t.section), anchor: 'b' })}${holder(3, 'Text', 'type="body" idx="1"', { x: M, y: 408, w: W * 0.62, h: 70 }, { text: 'Text', size: 22, color: on(t.section) })}`),
    lay(NAMES[2], 'obj', 'bg', head + body(3, 1, { x: M, y: 138, w: W - 2 * M, h: H - 194 })),
    lay(NAMES[3], 'titleOnly', 'bg', head),
    lay(NAMES[4], 'titleOnly', 'bg', title({ x: M, y: 90, w: W * 0.8, h: 350 }, { size: 44, anchor: 'ctr' })),
    lay(NAMES[5], 'twoObj', 'bg', head + body(3, 1, { x: M, y: 138, w: W / 2 - M - 16, h: H - 194 }) + body(4, 2, { x: W / 2 + 16, y: 138, w: W / 2 - M - 16, h: H - 194 })),
    lay(NAMES[6], 'picTx', 'bg', `${title({ x: M, y: 44, w: W * 0.63 - M - 40, h: 78 })}${holder(3, 'Picture', 'type="pic" idx="20"', { x: W * 0.63, y: 0, w: W * 0.37, h: H }, { text: 'Press the picture to add one' })}${holder(4, 'Text', 'type="body" idx="1"', { x: M, y: 138, w: W * 0.63 - M - 40, h: H - 194 }, { text: 'Text' })}`),
  ];
}

const NOTES = `${HEAD}<p:notesMaster ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${ROOT}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="685800"/><a:ext cx="5486400" cy="3086100"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="9525"><a:solidFill><a:srgbClr val="999999"/></a:solidFill></a:ln></p:spPr></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4114800"/><a:ext cx="5486400" cy="4343400"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>Notes</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:notesStyle><a:lvl1pPr marL="0" algn="l"><a:defRPr sz="1200"><a:solidFill><a:srgbClr val="222222"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr></p:notesStyle></p:notesMaster>`;

const pptx = (deck) => new Writer(deck).write();

module.exports = { pptx, clr };
