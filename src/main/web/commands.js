'use strict';
// The helper's own few commands, one on each line of its reply.

const number = (s, op) => {
  const n = Number(/^\[?(\d{1,5})\]?$/.exec(s || '')?.[1]);
  if (!n) throw new Error(`${op} needs the number of something on the page`);
  return n;
};
const withRest = (rest, op) => {
  const m = /^(\S+)\s*([^]*)$/.exec(rest);
  return { n: number(m?.[1], op), text: (m?.[2] || '').trim() };
};
const need = (rest, op) => {
  if (!rest) throw new Error(`${op} needs something after it`);
  return rest;
};

const OPS = {
  search: (rest) => ({ text: need(rest, 'search') }),
  go: (rest) => {
    const urls = need(rest, 'go').split(/\s+\|\s+|\s+(?=https?:)/).map((u) => u.trim().replace(/^<|>$/g, '')).filter(Boolean);
    if (urls.length > 3) throw new Error('go opens three pages at most');
    return { urls: urls.map((u) => (/^\d+$/.test(u) ? Number(u) : /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `https://${u}`)) };
  },
  click: (rest) => ({ n: withRest(rest, 'click').n }),
  fill: (rest) => {
    const { n, text } = withRest(rest, 'fill');
    const said = text.replace(/^[“"]([^]*)[”"]((?:\\n)?)$/, '$1$2').replace(/\\t/g, ' ');
    return { n, enter: /\\n$/.test(said), text: said.replace(/\\n$/, '').replace(/\\n/g, '\n') };
  },
  choose: (rest) => {
    const { n, text } = withRest(rest, 'choose');
    return { n, text: need(text, 'choose') };
  },
  scroll: (rest) => ({ up: /^up\b/i.test(rest), times: Math.min(20, Number(/\d+/.exec(rest)?.[0]) || 1) }),
  more: () => ({}),
  back: () => ({}),
  read: (rest) => ({ part: Math.max(1, Number(/\d+/.exec(rest)?.[0]) || 1) }),
  find: (rest) => ({ text: need(rest, 'find') }),
  wait: (rest) => ({ words: need(rest, 'wait').split('|').map((w) => w.trim()).filter(Boolean) }),
  // "extract mug | 40 x5": press 40 for the next page, up to five pages
  extract: (rest) => {
    const m = /^([^]*?)\s*\|\s*\[?(\d+)\]?\s*x\s*(\d+)$/i.exec(rest);
    return { text: (m ? m[1] : rest).trim(), ...(m ? { next: Number(m[2]), pages: Math.min(10, Math.max(1, Number(m[3]))) } : {}) };
  },
  table: (rest) => ({ text: need(rest, 'table') }),
  page: (rest) => ({ n: number(rest, 'page') }),
  picture: () => ({}),
  note: (rest) => ({ text: need(rest, 'note').slice(0, 600) }),
  user: (rest) => ({ text: need(rest, 'user').slice(0, 200) }),
};
const ENDS = new Set(['done', 'ready']);

/**
 * @param ops the commands there are: name -> (rest) => what it says  @param ends those after which there is only the result
 * @returns [{ op, line, ... } or { line, problem }]. After `done` or `ready` all that follows is the result.
 */
function parse(reply, ops = OPS, ends = ENDS) {
  const lines = String(reply).replace(/^```\w*\n?|\n?```\s*$/g, '').split('\n'), out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const m = /^([a-z]+)(?:\s+([^]*))?$/i.exec(line), op = m?.[1].toLowerCase(), rest = (m?.[2] || '').trim();
    if (ends.has(op)) {
      out.push({ op, line, spoken: rest, result: lines.slice(i + 1).join('\n').trim() });
      break;
    }
    try {
      if (!Object.hasOwn(ops, op || '')) throw new Error('unknown command');
      out.push({ op, line, ...ops[op](rest) });
    } catch (e) {
      out.push({ line, problem: e.message });
      break;
    }
  }
  return out;
}

module.exports = { parse, OPS, withRest, need };
