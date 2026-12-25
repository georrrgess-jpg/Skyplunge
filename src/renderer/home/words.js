// A little Markdown and tables as elements, for whatever Bob brings back. It may come from the web, so it goes in as text.

export const host = (url) => (URL.canParse(url) ? new URL(url).host.replace(/^www\./, '') : url);
/** Whether a column holds figures, which stand on the right. */
export const figures = (texts) => texts.every((t) => !t || /^[^\p{L}]{0,3}-?[\d.,\s]*\d(?:[^\p{L}\d]{0,2}| ?\p{L}{1,3})$/u.test(t));

/** @param open (url) => void, what a link does */
export function words(h, open) {
  const link = (url, text) => h('button', { class: 'inline-link', title: `Open ${url} in your browser`, onclick: () => open(url) }, text);

  function inline(text) {
    const out = [];
    for (const part of String(text).split(/(\[[^\]]*\]\(https?:[^)\s]+\)|\*\*[^*]+\*\*)/)) {
      const l = /^\[([^\]]*)\]\((https?:[^)\s]+)\)$/.exec(part), b = /^\*\*([^*]+)\*\*$/.exec(part);
      if (l) out.push(link(l[2], l[1] === 'link' ? host(l[2]) : l[1]));
      else if (b) out.push(h('b', {}, b[1]));
      else if (part) out.push(part);
    }
    return out;
  }

  /** @param names of the columns  @param rows [[{ text, href }]]  @param best { row, col, word, shares } the one that stands out */
  function grid(names, rows, best = null) {
    const numeric = rows[0]?.map((_, n) => n > 0 && figures(rows.map((r) => r[n]?.text)));
    const cell = (tag, n, ...kids) => h(tag, { class: numeric?.[n] && 'num' }, ...kids);
    const extra = (r, n) => (best?.col !== n ? [] : [h('i', { class: 'share', style: `--part: ${best.shares[r]}`, 'aria-hidden': 'true' }), r === best.row && h('span', { class: 'badge' }, best.word)]);
    return h('table', { class: `table${best ? ' ranked' : ''}` },
      names.some(Boolean) && h('thead', {}, h('tr', {}, ...names.map((c, n) => cell('th', n, c)))),
      h('tbody', {}, ...rows.map((r, i) => h('tr', { class: best?.row === i && 'best' }, ...r.map((c, n) => cell('td', n, ...(c.href ? [link(c.href, c.text || host(c.href))] : inline(c.text)), ...extra(i, n)))))));
  }

  const cells = (line) => line.replace(/^\||\|\s*$/g, '').split('|').map((c) => c.trim());
  function text(md) {
    const out = [], lines = md.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      if (/^\|.*\|$/.test(line)) {
        const block = [];
        for (; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) block.push(cells(lines[i].trim()));
        i--;
        const body = block.filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c)));
        if (body.length > 1) out.push(grid(body[0], body.slice(1).map((r) => r.map((c) => ({ text: c })))));
        continue;
      }
      const top = /^#+\s+(.+)$/.exec(line), item = /^(?:[-*•]|(\d+)[.)])\s+(.+)$/.exec(line);
      if (top) out.push(h('h3', {}, ...inline(top[1])));
      else if (item) {
        const tag = item[1] ? 'OL' : 'UL';
        if (out.at(-1)?.tagName !== tag) out.push(h(tag.toLowerCase(), item[1] ? { start: item[1] } : {}));
        out.at(-1).append(h('li', {}, ...inline(item[2])));
      } else out.push(h('p', {}, ...inline(line)));
    }
    return out;
  }
  return { link, inline, grid, text };
}
