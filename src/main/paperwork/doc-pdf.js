'use strict';
// AcroForm inspection and copy writer. Only the selected widgets are changed.
// A flat PDF keeps its original pages and uses positioned ink for the answers.
const {
  PDFDocument, PDFArray, PDFDict, PDFInvalidObject, PDFName, PDFStream, PDFTextField,
  PDFCheckBox, PDFSignature, StandardFonts, degrees, rgb,
} = require('pdf-lib/dist/pdf-lib.min.js');
const { blockedReason, checkboxAllowed } = require('./security');
const { labels, checked } = require('./labels');

const name = (s) => PDFName.of(s);
const read = (d, k) => d.lookup(name(k));
const fail = (s) => { throw Object.assign(new Error(s), { shown: true }); };
const unsafe = () => fail('Choose a plain copy without links, attachments, scripts or existing signatures.');
const irregular = () => fail('The boxes on this form don’t line up reliably. Choose a plain copy.');
const BANNED = new Set(['JavaScript', 'JS', 'AA', 'OpenAction', 'XFA', 'EmbeddedFiles', 'EF', 'ByteRange', 'Perms', 'RichMediaContent']);
const ACTION = new Set(['Launch', 'JavaScript', 'SubmitForm', 'ImportData', 'ResetForm', 'GoToR', 'GoToE', 'URI', 'Rendition', 'Sound', 'Movie']);

// A copy that kept a submit action could disclose the answers when opened later.
// Inspect direct dictionaries too. A widget action need not have its own PDF ref.
function inactive(doc) {
  const objects = doc.context.enumerateIndirectObjects().map(([, v]) => v);
  if (objects.length > 50000) irregular();
  let budget = 400000;
  while (objects.length) {
    const value = objects.pop();
    if (--budget < 0 || objects.length > budget) irregular();
    if (value instanceof PDFInvalidObject) unsafe();
    if (value instanceof PDFStream) objects.push(value.dict);
    else if (value instanceof PDFArray) {
      if (value.size() > budget) irregular();
      for (let i = 0; i < value.size(); i++) objects.push(value.get(i));
    } else if (value instanceof PDFDict) {
      for (const [k, v] of value.entries()) {
        if (BANNED.has(k.decodeText())) unsafe();
        objects.push(v);
      }
      const entry = (key) => {
        const v = read(value, key);
        return v instanceof PDFName && v.decodeText();
      };
      if (ACTION.has(entry('S')) || (entry('Subtype') === 'Widget' && value.has(name('A'))) ||
          ['Action', 'Filespec', 'Sig', 'DocTimeStamp', 'EmbeddedFile'].includes(entry('Type')) ||
          ['Link', 'FileAttachment', 'RichMedia', 'Screen'].includes(entry('Subtype'))) unsafe();
      if (entry('Subtype') === 'Image') {
        const w = read(value, 'Width')?.asNumber?.(), h = read(value, 'Height')?.asNumber?.();
        if (!(w > 0 && h > 0 && w * h <= 40e6)) fail('This scan is too large. Try a smaller image.');
      }
    }
  }
}

async function open(bytes) {
  if (!Buffer.from(bytes.buffer, bytes.byteOffset, Math.min(5, bytes.length)).equals(Buffer.from('%PDF-'))) fail('Choose a PDF or a clear scan.');
  let doc;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
  } catch (e) {
    if (/encrypt|password/i.test(e.message)) fail('This PDF is protected. Choose an unlocked copy.');
    fail('I can’t read this PDF. Try a plain copy.');
  }
  inactive(doc);
  if (!doc.getPageCount() || doc.getPageCount() > 12) fail('Choose a form with 1 to 12 pages.');
  return doc;
}

// /Rect uses PDF points measured from the bottom left of the media box. The
// preview shows just the crop box, rotated as the user sees it in a reader.
function geometry(page) {
  const { x, y, width: w, height: h } = page.getCropBox();
  const media = page.getMediaBox(), unit = read(page.node, 'UserUnit')?.asNumber?.() ?? 1;
  const angle = ((page.getRotation().angle % 360) + 360) % 360;
  if (![0, 90, 180, 270].includes(angle) || unit !== 1 || ![x, y, w, h].every(Number.isFinite) ||
      Math.min(w, h) < 24 || Math.max(w, h) > 3000 || x < media.x - 0.1 || y < media.y - 0.1 ||
      x + w > media.x + media.width + 0.1 || y + h > media.y + media.height + 0.1) irregular();
  const across = angle === 90 || angle === 270;
  return {
    width: across ? h : w, height: across ? w : h, angle,
    point(a, b) {
      if (angle === 90) return { x: x + b, y: y + a };
      if (angle === 180) return { x: x + w - a, y: y + b };
      if (angle === 270) return { x: x + w - b, y: y + h - a };
      return { x: x + a, y: y + h - b };
    },
    screen({ x: left, y: bottom, width, height }) {
      const a = left - x, b = bottom - y;
      if (angle === 90) return { x: b, y: a, w: height, h: width };
      if (angle === 180) return { x: w - a - width, y: b, w: width, h: height };
      if (angle === 270) return { x: h - b - height, y: w - a - width, w: height, h: width };
      return { x: a, y: h - b - height, w: width, h: height };
    },
  };
}

function eligibility(field, widget, copies) {
  if (field instanceof PDFSignature) return 'Only you can sign.';
  if (!(field instanceof PDFTextField || field instanceof PDFCheckBox)) return 'Choose this control yourself.';
  if (field.isReadOnly() || (widget.getFlags() & (64 | 128 | 256 | 512))) return 'This box is read-only.';
  if (copies !== 1) return 'Filling this box would change other boxes.';
  const defaultValue = field.acroField.getInheritableAttribute(name('DV'));
  if (defaultValue && defaultValue.toString() !== '/Off' && defaultValue.decodeText?.() !== '') return 'The form has a default answer here.';
  if (field instanceof PDFTextField) {
    if (field.isPassword() || field.isFileSelector() || field.isRichFormatted()) return 'Complete this box yourself.';
    if (field.getText() || field.acroField.getInheritableAttribute(name('RV'))) return 'Already filled.';
  } else {
    const stored = field.acroField.getInheritableAttribute(name('V'));
    if ((stored && stored.toString() !== '/Off') || field.isChecked() ||
        (widget.getAppearanceState()?.decodeText() || 'Off') !== 'Off') return 'Already checked.';
  }
  return '';
}

async function inspect({ bytes }) {
  const doc = await open(bytes), owners = new Map();
  const pages = doc.getPages().map((page, i) => {
    const notes = page.node.Annots();
    for (let j = 0; j < (notes?.size() || 0); j++) {
      const widget = notes.lookup(j);
      if (!(widget instanceof PDFDict) || read(widget, 'Subtype') !== name('Widget')) continue;
      if (owners.has(widget)) irregular();
      if (owners.size >= 200) fail('This form has more than 200 boxes. Try fewer pages.');
      owners.set(widget, i);
    }
    const { width, height, screen } = geometry(page);
    const objects = page.node.Resources()?.lookup(name('XObject'));
    const scan = objects instanceof PDFDict && objects.values().some((ref) => {
      const image = doc.context.lookup(ref)?.dict;
      return image && read(image, 'Subtype') === name('Image') &&
        read(image, 'Width')?.asNumber?.() * read(image, 'Height')?.asNumber?.() > 80000;
    });
    return { width, height, screen, fields: [], scan };
  });
  const fields = doc.getForm().getFields(), counts = new Map();
  if (fields.length > 200) fail('This form has more than 200 boxes. Try fewer pages.');
  for (const f of fields) counts.set(f.getName(), 1 + (counts.get(f.getName()) || 0));
  for (const [index, field] of fields.entries()) {
    const widgets = field.acroField.getWidgets(), key = field.getName();
    if (field instanceof PDFSignature && field.acroField.V()) unsafe();
    const title = read(field.acroField.dict, 'TU')?.decodeText?.() || '';
    for (const widget of widgets) {
      const page = pages[owners.get(widget.dict)];
      if (!page) irregular();
      owners.delete(widget.dict);
      const rect = page.screen(widget.getRectangle());
      if (!Object.values(rect).every(Number.isFinite)) irregular();
      if (rect.w <= 0 || rect.h <= 0) continue;
      if (widget.getFlags() & (1 | 2 | 32)) {
        // Reserve the area but never show the hidden widget or its metadata.
        page.fields.push({ ...rect, hidden: true });
        continue;
      }
      if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > page.width || rect.y + rect.h > page.height) irregular();
      const large = key.length > 256 || title.length > 256;
      const blocked = eligibility(field, widget, widgets.length * counts.get(key)) ||
        (large ? 'Check this box yourself.' : blockedReason(key) || blockedReason(title));
      page.fields.push({
        ...rect, index, title: large ? '' : title, key: large ? '' : key,
        kind: field instanceof PDFCheckBox ? 'checkbox' : 'text', blocked,
      });
    }
  }
  if (owners.size) irregular();
  return pages.map(({ width, height, fields, scan }) => ({ width, height, fields, scan }));
}

function sizeOf(font, value, width, height) {
  let line;
  try {
    line = font.widthOfTextAtSize(value, 1);
  } catch {
    fail('A character needs a different font. Leave that box blank and complete it in your PDF app.');
  }
  const size = Math.min(13, height * 0.6, (width - 5) / line);
  if (!(size >= 5)) fail('An answer is too long for its box. Shorten it or fill that box yourself.');
  return Math.floor(size * 10) / 10;
}

// The preview checks each answer against the user's chosen type. Recheck
// here that even a direct call cannot write a secret or a private number.
function detail(value) {
  if (typeof value !== 'string') return false;
  return Object.keys(labels).some((key) => {
    try { return checked(key, value) === value; }
    catch { return false; }
  });
}

// The local library recognises this comment before extracting any answers.
// It follows the final cross-reference object, so all byte offsets still point
// at the same objects. Leave the terminal startxref and EOF records intact.
function privateCopy(bytes) {
  const source = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const at = source.lastIndexOf('\nstartxref\n') + 1;
  if (at <= 0 || source.length - at > 48 || !/^startxref\n\d+\n%%EOF\s*$/.test(source.toString('ascii', at))) {
    fail('I couldn’t mark this copy as private. Save a new copy in your PDF app.');
  }
  const marker = Buffer.from('%BobPrivateForm\n');
  const result = new Uint8Array(source.length + marker.length);
  result.set(source.subarray(0, at));
  result.set(marker, at);
  result.set(source.subarray(at), at + marker.length);
  return result;
}

async function write({ bytes, pdf, selections }) {
  // A second save of the same scan and answers must be byte-identical so
  // saveNew can recognise the existing copy. Omit wall-clock metadata.
  const doc = pdf ? await open(bytes) : await PDFDocument.create({ updateMetadata: false });
  if (!pdf) {
    const image = await doc.embedPng(bytes);
    const page = doc.addPage([image.width / 2, image.height / 2]);
    page.drawImage(image, { x: 0, y: 0, width: image.width / 2, height: image.height / 2 });
  }
  const font = await doc.embedFont(StandardFonts.Helvetica), pages = doc.getPages();
  const fields = selections.some((s) => s.index !== undefined) ? doc.getForm().getFields() : [];
  for (const box of selections) {
    const { index, value, label, kind } = box;
    if (box.blocked || blockedReason(label) || (kind === 'checkbox' ? !checkboxAllowed(label) || value !== true : !detail(value))) {
      fail('Leave private or protected boxes for yourself.');
    }
    if (index !== undefined) {
      const f = fields[index], widgets = f.acroField.getWidgets();
      if (eligibility(f, widgets[0], widgets.length)) irregular();
      if (kind === 'checkbox') {
        if (!(f instanceof PDFCheckBox)) irregular();
        f.check();
        f.defaultUpdateAppearances();
      } else {
        const { width, height } = widgets[0].getRectangle();
        if (!(f instanceof PDFTextField)) irregular();
        if (value.length > (f.getMaxLength() ?? Infinity)) fail('An answer exceeds the length this form allows.');
        const size = sizeOf(font, value, width, height);
        f.setText(value);
        f.acroField.setDefaultAppearance(`0 g\n/Helvetica ${size} Tf`);
        f.updateAppearances(font);
      }
      continue;
    }
    const page = pages[box.page], { point, angle } = geometry(page);
    const scale = pdf ? box.scale : 2;
    const x = box.x / scale, y = box.y / scale, w = box.w / scale, h = box.h / scale;
    if (kind === 'checkbox') {
      const a = point(x + w * 0.2, y + h * 0.55), b = point(x + w * 0.43, y + h * 0.78), c = point(x + w * 0.82, y + h * 0.2);
      for (const [start, end] of [[a, b], [b, c]]) page.drawLine({ start, end, thickness: Math.max(0.85, h / 10) });
    } else {
      const size = sizeOf(font, value, w, h);
      page.drawText(value, { ...point(x + 2.5, y + h / 2 + size * 0.35), rotate: degrees(angle), font, size, color: rgb(0.05, 0.1, 0.18) });
    }
  }
  return privateCopy(await doc.save({ updateFieldAppearances: false }));
}

module.exports = { inspect, write };
