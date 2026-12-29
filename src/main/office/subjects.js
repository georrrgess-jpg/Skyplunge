'use strict';
// Read the pointed and selected formulas without selecting, scrolling or
// evaluating anything. Only the exact window attached through EXCEL7 counts.
module.exports = (win, { point, cells, hwnd, scale = 1 }) => {
  if (!win || Number(win.get('Hwnd')) !== Number(hwnd)) return { items: [] };
  const sheet = win.get('ActiveSheet'), name = sheet.get('Name'), items = [];
  const at = ({ x, y }) => win.get('RangeFromPoint', Math.round(x), Math.round(y));
  const address = (r) => r.get('Address', false, false);
  const seen = new Set();
  // Excel's screen origin is in pixels, but Range.Left/Top are in points.
  // The Windows API adds an offset to this origin without scaling it.
  const zoom = win.get('Zoom');
  const factor = zoom > 0 ? scale * (96 / 72) * zoom / 100 : 1;
  const ox = win.get('PointsToScreenPixelsX', 0), oy = win.get('PointsToScreenPixelsY', 0);
  function visit(cell, main) {
    try {
      const ref = address(cell);
      if (!/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(ref) || seen.has(ref) || cell.get('Worksheet.Name') !== name) return;
      const left = cell.get('Left'), top = cell.get('Top');
      const x = ox + Math.round(left * factor), y = oy + Math.round(top * factor);
      const w = Math.round(cell.get('Width') * factor), h = Math.round(cell.get('Height') * factor);
      // A frozen pane, zoom or a covering shape can invalidate this transform.
      if (w < 3 || h < 3 || address(at({ x: x + w / 2, y: y + h / 2 })) !== ref) return;
      const formula = cell.get('HasFormula') ? cell.get('Formula') : '';
      const value = String(cell.get('Text') ?? '');
      if (!value && !formula) return;
      items.push({ x, y, w, h, ref, sheet: name, formula, value });
      seen.add(ref);
      if (main && formula && !/[!\[\]"]/.test(formula)) {
        const refs = formula.replace(/\$/g, '').match(/\b[A-Z]{1,3}[1-9]\d{0,6}\b(?!\s*\()/g) || [];
        for (const r of refs.slice(0, 8)) if (!seen.has(r)) visit(sheet.get('Range', r), false);
      }
    } catch { /* A point over the ribbon, a chart or a hidden cell has no address here. */ }
  }
  if (cells) {
    for (const ref of cells.slice(0, 18)) if (/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(ref)) visit(sheet.get('Range', ref), false);
  } else {
    if (point) {
      try { visit(at(point), true); } catch {}
    }
    visit(win.get('ActiveCell'), true);
  }
  return { items };
};
