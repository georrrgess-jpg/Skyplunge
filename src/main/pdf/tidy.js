'use strict';
// Throws out what no page needs any more. Without it, what was taken off a page would still be in the file, for anybody who looks.
const { pdfLib } = require('./open');

function sweep(doc) {
  const { PDFRef, PDFDict, PDFArray, PDFStream, PDFName } = pdfLib(), { context } = doc, N = (s) => PDFName.of(s);
  const list = doc.getPages(), pages = new Set(list.map((p) => p.ref.tag));
  // A link to a page that is not in here any more would keep that page alive.
  const gone = (dest) => {
    const to = dest instanceof PDFArray && dest.size() ? dest.get(0) : null;
    return to instanceof PDFRef && !pages.has(to.tag);
  };
  for (const p of list) {
    const notes = p.node.lookup(N('Annots'));
    for (let i = (notes instanceof PDFArray ? notes.size() : 0) - 1; i >= 0; i--) {
      const a = notes.lookup(i);
      if (!(a instanceof PDFDict)) continue;
      const act = a.lookup(N('A')), dest = a.lookup(N('Dest'));
      if (gone(dest) || (act instanceof PDFDict && gone(act.lookup(N('D'))))) notes.remove(i);
      else if (a.get(N('P')) instanceof PDFRef) a.set(N('P'), p.ref);
    }
    p.node.delete(N('B')); // threads through the whole document
    p.node.delete(N('StructParents'));
  }
  const seen = new Set(), next = [context.trailerInfo.Root, context.trailerInfo.Info, context.trailerInfo.ID].filter(Boolean);
  while (next.length) {
    const it = next.pop();
    if (it instanceof PDFRef) {
      if (seen.has(it.tag)) continue;
      seen.add(it.tag);
      const there = context.lookup(it);
      if (there) next.push(there);
    } else if (it instanceof PDFStream) next.push(it.dict);
    else if (it instanceof PDFDict) next.push(...it.values());
    else if (it instanceof PDFArray) next.push(...it.asArray());
  }
  for (const [ref] of context.enumerateIndirectObjects()) if (!seen.has(ref.tag)) context.delete(ref);
}

module.exports = { sweep };
