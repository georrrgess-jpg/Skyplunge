'use strict';
// How documents look: the colours and typefaces of the slides (../slides/themes.js), so that a talk and its handout belong
// together, and for each a way to begin the page. Only typefaces that Windows has, as the Word file is to look the same
// wherever it is opened. Paper is white: a dark theme lends only its colours.
//
//   top: rule | band | center | block      what stands at the head of the first page
const { THEMES, LOOKS, theme, mix, contrast, readable } = require('../slides/themes');

const OWN = {
  harbour: { top: 'rule', for: 'business, reports, letters' }, swiss: { top: 'block', for: 'design, invoices, factual' }, slate: { top: 'block', for: 'technical, manuals, engineering' },
  forest: { top: 'band', for: 'nature, gardens, sustainability' }, clay: { top: 'band', for: 'food, crafts, culture' }, citrus: { top: 'band', for: 'health, sport, kitchen' }, sky: { top: 'band', for: 'travel, clubs, community' },
  school: { top: 'band', for: 'school, children, lessons' }, scholar: { top: 'center', for: 'law, university, agreements' }, velvet: { top: 'center', for: 'weddings, concerts, festive' }, lab: { top: 'rule', for: 'science, data' }, night: { top: 'block', for: 'technology' },
};
const FACES = { 'Century Gothic': 'Trebuchet MS' }; // comes only with Office: the pages would look different without it
const STACK = { Georgia: "Georgia,Gelasio,'Liberation Serif',serif", Cambria: 'Cambria,Caladea,Georgia,serif', Calibri: 'Calibri,Carlito,sans-serif', Arial: "Arial,'Liberation Sans',sans-serif", 'Trebuchet MS': "'Trebuchet MS','Fira Sans','URW Gothic',Carlito,sans-serif", Consolas: "Consolas,'Liberation Mono',monospace" };

const known = (name) => !name || !!THEMES[name] || !!LOOKS[name];

/** @returns { key, top, head, body, bold, ink, soft, line, panel, deep, light, accent, second, tint, on, corner, art } with colours as six digits */
function look(name, { accent = '', second = '' } = {}) {
  const t = theme(name || 'harbour', { accent, second, dark: false }), own = OWN[t.key] || OWN.harbour, own1 = accent && t.a[0] !== THEMES[t.key].a[0];
  const deep = own1 ? readable(mix(t.a[0], '000000', 0.35), 'FFFFFF', 8) : t.deep, a = readable(t.a[0], 'FFFFFF', 4.6);
  return {
    key: t.key, top: own.top, head: FACES[t.head] || t.head, body: FACES[t.body] || t.body, label: FACES[t.label] || t.label || FACES[t.body] || t.body, bold: t.bold, ink: t.ink, soft: readable(t.soft, t.panel, 4.6), line: mix('FFFFFF', t.soft, 0.32), panel: mix('FFFFFF', t.panel, 0.85),
    deep, light: 'FFFFFF', veil: mix(deep, 'FFFFFF', 0.78), accent: a, second: readable(t.a[1], 'FFFFFF', 3), onDeep: [t.a[0], t.a[1], t.a[2]].map((c) => { for (let k = 0; k < 1; k += 0.1) { const l = mix(c, 'FFFFFF', k); if (contrast(l, deep) >= 4.5) return l; } return 'FFFFFF'; }),
    corner: Math.min(6, t.corner), art: t.art, theme: t,
  };
}

// The few words that Bob writes himself, in the languages most asked for.
const WORDS = {
  en: { amount: 'Amount', subtotal: 'Subtotal', discount: 'Discount', shipping: 'Shipping', tax: 'Tax', included: 'Includes', total: 'Total', paid: 'Already paid', settled: 'Paid', due: 'Balance due', to: 'For', from: 'From', invoice: 'Invoice', quote: 'Quote', receipt: 'Receipt', number: 'Number', date: 'Date', dueBy: 'Due', valid: 'Valid until', sources: 'Sources', contents: 'Contents', page: 'Page', of: 'of', place: 'Place and date', signature: 'Signature', ingredients: 'Ingredients', method: 'Method', contact: 'Contact' },
  de: { amount: 'Betrag', subtotal: 'Zwischensumme', discount: 'Rabatt', shipping: 'Versand', tax: 'MwSt.', included: 'Enthält', total: 'Gesamt', paid: 'Bereits bezahlt', settled: 'Bezahlt', due: 'Noch offen', to: 'Für', from: 'Von', invoice: 'Rechnung', quote: 'Angebot', receipt: 'Quittung', number: 'Nummer', date: 'Datum', dueBy: 'Fällig', valid: 'Gültig bis', sources: 'Quellen', contents: 'Inhalt', page: 'Seite', of: 'von', place: 'Ort, Datum', signature: 'Unterschrift', ingredients: 'Zutaten', method: 'Zubereitung', contact: 'Kontakt' },
  fr: { amount: 'Montant', subtotal: 'Sous-total', discount: 'Remise', shipping: 'Livraison', tax: 'TVA', included: 'Dont', total: 'Total', paid: 'Déjà payé', settled: 'Payé', due: 'Reste à payer', to: 'Pour', from: 'De', invoice: 'Facture', quote: 'Devis', receipt: 'Reçu', number: 'Numéro', date: 'Date', dueBy: 'Échéance', valid: 'Valable jusqu’au', sources: 'Sources', contents: 'Sommaire', page: 'Page', of: 'sur', place: 'Lieu et date', signature: 'Signature', ingredients: 'Ingrédients', method: 'Préparation', contact: 'Contact' },
  es: { amount: 'Importe', subtotal: 'Subtotal', discount: 'Descuento', shipping: 'Envío', tax: 'IVA', included: 'Incluye', total: 'Total', paid: 'Ya pagado', settled: 'Pagado', due: 'Pendiente', to: 'Para', from: 'De', invoice: 'Factura', quote: 'Presupuesto', receipt: 'Recibo', number: 'Número', date: 'Fecha', dueBy: 'Vencimiento', valid: 'Válido hasta', sources: 'Fuentes', contents: 'Índice', page: 'Página', of: 'de', place: 'Lugar y fecha', signature: 'Firma', ingredients: 'Ingredientes', method: 'Preparación', contact: 'Contacto' },
  it: { amount: 'Importo', subtotal: 'Subtotale', discount: 'Sconto', shipping: 'Spedizione', tax: 'IVA', included: 'Include', total: 'Totale', paid: 'Già pagato', settled: 'Pagato', due: 'Da pagare', to: 'Per', from: 'Da', invoice: 'Fattura', quote: 'Preventivo', receipt: 'Ricevuta', number: 'Numero', date: 'Data', dueBy: 'Scadenza', valid: 'Valido fino al', sources: 'Fonti', contents: 'Indice', page: 'Pagina', of: 'di', place: 'Luogo e data', signature: 'Firma', ingredients: 'Ingredienti', method: 'Preparazione', contact: 'Contatti' },
  nl: { amount: 'Bedrag', subtotal: 'Subtotaal', discount: 'Korting', shipping: 'Verzending', tax: 'btw', included: 'Inclusief', total: 'Totaal', paid: 'Al betaald', settled: 'Betaald', due: 'Nog te betalen', to: 'Voor', from: 'Van', invoice: 'Factuur', quote: 'Offerte', receipt: 'Kwitantie', number: 'Nummer', date: 'Datum', dueBy: 'Uiterlijk', valid: 'Geldig tot', sources: 'Bronnen', contents: 'Inhoud', page: 'Pagina', of: 'van', place: 'Plaats en datum', signature: 'Handtekening', ingredients: 'Ingrediënten', method: 'Bereiding', contact: 'Contact' },
};
const words = (lang = 'en') => WORDS[String(lang).slice(0, 2).toLowerCase()] || WORDS.en;

const PAPER = { a4: [595.28, 841.89], letter: [612, 792], a5: [419.53, 595.28], a3: [841.89, 1190.55] };
/** @returns [width, height] in points, or null */
function paper(name, or = 'a4') {
  const m = /^\s*(a[345]|(?:us )?letter)?\s*(landscape|upright|portrait)?\s*$/i.exec(String(name || or));
  if (!m) return null;
  const [w, h] = PAPER[(m[1] || or).toLowerCase().replace('us ', '')];
  return /landscape/i.test(m[2] || '') ? [h, w] : [w, h];
}

module.exports = { OWN, STACK, look, known, words, paper };
