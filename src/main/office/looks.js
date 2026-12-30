'use strict';
// "bold, red, 14 pt, centred" as what Word and Excel call it.
const COLORS = { black: '000000', white: 'ffffff', gray: '808080', grey: '808080', red: 'c00000', green: '2e7d32', blue: '1f5fbf', yellow: 'ffff00', orange: 'ed7d31', purple: '7030a0', pink: 'e75480', brown: '7b4a1e', 'light green': 'c6efce', 'light red': 'ffc7ce', 'light blue': 'ddebf7', 'light yellow': 'fff2cc', 'light gray': 'd9d9d9', 'light grey': 'd9d9d9' };
const MARKERS = { yellow: 7, green: 4, blue: 3, pink: 5, red: 6, gray: 16, grey: 16, none: 0 }; // Word has only a few
const FORMATS = {
  currency: '#,##0.00', money: '#,##0.00', dollars: '$#,##0.00', euros: '#,##0.00 "€"', pounds: '"£"#,##0.00', percent: '0%', percentage: '0%', number: '#,##0', date: 'yyyy-mm-dd', time: 'hh:mm', text: '@', general: 'General',
};
const ALIGN = { left: [0, -4131], center: [1, -4108], centre: [1, -4108], centred: [1, -4108], right: [2, -4152], justify: [3, -4130] };
const LEVELS = /^heading ([1-9])$/;

/** @returns blue, green and red in one number, as Office has them, or null */
function color(name) {
  const h = /^#?([0-9a-f]{6})$/i.exec(name)?.[1] || COLORS[name];
  return h ? parseInt(h.slice(4, 6) + h.slice(2, 4) + h.slice(0, 2), 16) : null;
}

/** @param words "bold, red"  @param app 'word' or 'excel'  @returns { looks, unknown: [words that mean nothing here] } */
function looksOf(words, app) {
  const looks = {}, unknown = [], excel = app === 'excel';
  // A number format in quotation marks may have commas in it.
  for (const part of words.match(/\s*format\s+"[^"]*"|[^,;]+/gi) || []) {
    const raw = part.trim(), w = raw.toLowerCase().replace(/ (?:text|font|letters)$/, '');
    if (!w) continue;
    // "underlined" begins with "un" and is no denial of "derlined".
    const off = /^(?:not?|un(?!derlin)|remove|without) ?-?/.exec(w), plain = off ? w.slice(off[0].length) : w;
    const size = /^(?:size )?(\d{1,3}(?:\.5)?) ?(?:pt|points?)?$/.exec(w), font = /^font (.+)$/.exec(raw), fill = /^(?:fill|background|highlight(?:ed)?)(?: (.+))?$/.exec(w), places = /^(?:(?:with|to) )?(one|two|three|four|[1-6]) decimals?(?: places?)?$/.exec(w);
    // People say "a percentage" and "two decimals"; both are number formats.
    const format = excel && (/^format "(.*)"$/i.exec(raw)?.[1] || FORMATS[w.replace(/^as /, '').replace(/^an? /, '')] || (places && `0.${'0'.repeat({ one: 1, two: 2, three: 3, four: 4 }[places[1]] || Number(places[1]))}`));
    const align = ALIGN[w.replace(/^align(?:ed)? |ed$|d$/g, '')] || ALIGN[w.replace(/ aligned$/, '')], spacing = /^(single|1\.5|double) spac(?:ing|ed)$/.exec(w);
    if (plain === 'bold') looks['Font.Bold'] = !off;
    else if (plain === 'italic') looks['Font.Italic'] = !off;
    else if (/^underlined?$/.test(plain)) looks['Font.Underline'] = excel ? (off ? -4142 : 2) : off ? 0 : 1;
    else if (/^(?:strikethrough|struck out)$/.test(plain)) looks[excel ? 'Font.Strikethrough' : 'Font.StrikeThrough'] = !off;
    else if (size && Number(size[1]) >= 4) looks['Font.Size'] = Number(size[1]);
    else if (font) looks['Font.Name'] = font[1];
    else if (fill && excel && color(fill[1] || 'yellow') !== null) looks['Interior.Color'] = color(fill[1] || 'yellow');
    else if (fill && !excel && MARKERS[fill[1] || 'yellow'] !== undefined) looks.HighlightColorIndex = MARKERS[fill[1] || 'yellow'];
    else if (color(w) !== null) looks['Font.Color'] = color(w);
    else if (format) looks.NumberFormat = format;
    else if (align) looks[excel ? 'HorizontalAlignment' : 'ParagraphFormat.Alignment'] = align[excel ? 1 : 0];
    else if (excel && /^wrap(?:ped)?$/.test(w)) looks.WrapText = true;
    else if (excel && /^(?:auto ?)?fit(?: columns?)?$/.test(w)) looks.fit = true;
    else if (!excel && spacing) looks['ParagraphFormat.LineSpacingRule'] = { single: 0, 1.5: 1, double: 2 }[spacing[1]];
    else if (!excel && LEVELS.test(w)) looks.style = Number(LEVELS.exec(w)[1]);
    else if (!excel && /^(?:normal|title|quote|bullets|numbers)$/.test(w)) looks.style = w;
    else unknown.push(raw);
  }
  return { looks, unknown };
}

module.exports = { looksOf, color };
