'use strict';
// What people say about the board, handled on this machine: "copy that",
// "save the diagram", "make it bigger", "put it in my document".

const THING = '(?:diagram|flow ?chart|chart|graph|picture|image|drawing|board|canvas|mind ?map|timeline|infographic|table|org ?chart|sketch|painting|illustration|visual|visuali[sz]ation)';
const NAMED = `(?:the|this|that|your|my)(?: \\w+)? ${THING}`;
const IT = `(?:it|that|this|${NAMED})`;
const DOC = '(?:(?:in|into|to|on|onto) (?:my|the|this|that) (?:\\w+ )?(?:document|doc|docs|word|email|mail|message|slide|slides|presentation|page|sheet|spreadsheet|chat|notes?|file)|(?:in )?here|in there|there)';

const RULES = [
  // [pattern, what to do, must it name the diagram when Bob has drawn on the screen as well?]
  [new RegExp(`^(?:copy|grab) ${IT}(?: (?:to|onto) (?:the|my) clipboard)?$`), 'copy'],
  [new RegExp(`^copy ${IT} as (?:an? )?svg$`), 'copysvg'],
  [new RegExp(`^copy ${IT} as (?:an? )?(?:picture|image|png)$`), 'copy'],
  [new RegExp(`^(?:save|keep|download|export) ${IT}(?: (?:as (?:an? )?(?:picture|image|png|file)|to my (?:pictures|computer|pc)|for me))?$`), 'save'],
  [new RegExp(`^(?:save|download|export) ${IT} as (?:an? )?svg$`), 'savesvg'],
  [new RegExp(`^(?:close|hide|dismiss|remove|clear|get rid of|put away) (?:the|this|that|your)(?: \\w+)? ${THING}$|^(?:clear|close|hide|wipe) the (?:board|canvas)$`), 'close'],
  [new RegExp(`^(?:put|paste|insert|add|drop|place) ${IT} ${DOC}$`), 'insert'],
  [new RegExp(`^(?:make|get) (${IT}) (?:a (?:bit|little) |much |even )?(?:bigger|larger)$|^enlarge (?:it|that|${NAMED})$`), 'bigger', true],
  [new RegExp(`^(?:make|get) (${IT}) (?:a (?:bit|little) |much |even )?smaller$|^shrink (?:it|that|${NAMED})$`), 'smaller', true],
  [new RegExp(`^zoom (?:in|out)(?: on ${NAMED})?$`), 'zoom', true],
  [new RegExp(`^(?:move|put) ${IT} (?:to|on) the (?:left|right|middle|cent(?:er|re))(?: side)?$`), 'move', true],
  [new RegExp(`^(?:make|turn|switch) (?:${IT}) (?:to )?(?:dark|light|white|black)(?: mode)?$|^(?:use )?(?:a )?(?:dark|light) (?:background|mode) (?:for|on) ${NAMED}$`), 'look', true],
];

const KINDS = { bar: 'bar', column: 'column', 'horizontal bar': 'hbar', line: 'line', area: 'area', pie: 'pie', donut: 'donut', doughnut: 'donut', ring: 'donut', stacked: 'stacked', 'stacked bar': 'stacked', table: 'table', 'mind map': 'mind', mindmap: 'mind', tree: 'tree', 'org chart': 'tree', cycle: 'cycle', timeline: 'timeline', pyramid: 'pyramid', funnel: 'funnel', process: 'steps' };
const TURN = new RegExp(`^(?:make|turn|change|show|convert|switch) (?:${IT}) (?:into |to |as |in )?(?:an? |the )?(${Object.keys(KINDS).sort((a, b) => b.length - a.length).join('|')})(?: chart| graph| diagram)?(?: instead)?$`);
const SIDEWAYS = new RegExp(`^(?:turn|flip|make|rotate|lay) (?:${IT}) (?:sideways|horizontal|vertical|on its side|the other way(?: (?:round|around))?)$|^flip ${IT}$`);
const AGAIN = new RegExp(`^(?:show|open|bring) (?:me )?(?:back )?(?:the|that|my|your)(?: last)? ${THING}(?: again| back| up)+$`);

/** @returns { act, arg } or null */
function boardPhrase(text, { inked = false } = {}) {
  const t = String(text).toLowerCase().replace(/[.!?,]+/g, ' ').replace(/^(?:\s*(?:hey |ok(?:ay)? )?bob\b)?\s*(?:(?:can|could|would) you |please |now |and |ok(?:ay)? )*/, '').replace(/\s+/g, ' ').trim().replace(/(?: (?:please|for me|now|thanks|thank you|bob))+$/, '');
  const turn = TURN.exec(t);
  // "Make it a table" may well be about their document.
  if (turn && (turn[1] !== 'table' || new RegExp(NAMED).test(t))) return { act: 'kind', arg: KINDS[turn[1]] };
  if (SIDEWAYS.test(t)) return { act: 'turn' };
  if (AGAIN.test(t)) return { act: 'again' };
  for (const [re, act, careful] of RULES) {
    if (!re.test(t)) continue;
    // "Make it bigger" is about the bubble that Bob drew last, unless they name the diagram.
    if (careful && inked && !new RegExp(NAMED).test(t)) return null;
    if (act === 'zoom') return { act: 'view', arg: /^zoom in/.test(t) ? 'in' : 'out' };
    if (act === 'bigger' || act === 'smaller') return { act: 'view', arg: act };
    if (act === 'move') return { act: 'view', arg: /left/.test(t) ? 'left' : /right/.test(t) ? 'right' : 'center' };
    if (act === 'look') return { act, arg: /dark|black/.test(t) };
    return { act };
  }
  return null;
}

/** For session.use: does these things at once, as long as something is on the board. */
function boardSkill({ board, sketch, talk, agent, input }) {
  const does = {
    copy: async () => (await board.copy(), 'Copied. You can paste it anywhere.'),
    copysvg: async () => (await board.copy(null, 'svg'), 'Copied as SVG.'),
    save: async () => (await board.save(), 'Saved in your Pictures, in the Bob folder.'),
    savesvg: async () => (await board.save(null, 'svg'), 'Saved as SVG in your Pictures, in the Bob folder.'),
    close: async () => (board.close(), 'Put away.'),
    view: async (how) => (board.view(how), ''),
    look: async (dark) => (board.look(dark), ''),
    // Null passes the wish on to the model, for whom it may still make sense.
    kind: async (kind) => (sketch?.turnInto(kind) ? '' : null),
    turn: async () => (sketch?.turn() ? '' : null),
    again: async () => (sketch?.again() ? '' : null),
    insert: async () => {
      await board.copy();
      const front = input.listWindows().find((w) => w.front);
      if (!front) return 'It’s copied. Click where you want it, then press Control V.';
      await talk.perform({ kind: 'paste', doing: 'Pasting it' });
      return 'There you go.';
    },
  };
  return {
    match(text) {
      const on = board.current(), found = boardPhrase(text, { inked: talk.inked });
      if (!found || (found.act === 'again' ? on || !sketch?.last : !on)) return null;
      if (/^(?:kind|turn)$/.test(found.act) && on.kind !== 'diagram') return null;
      return {
        care: found.act === 'insert' || found.act === 'close' ? 'certain' : 'soon',
        run: async () => {
          try {
            const answer = await does[found.act](found.arg);
            return answer === null ? null : { answer };
          } catch (e) {
            if (e.refused) return { answer: 'Okay, I won’t.' };
            if (found.act !== 'insert') return { answer: 'That did not work, sorry. Please try it once more.' };
            // The model can look for the right place; the picture is ready to paste.
            agent.note(`The picture on the board is on the clipboard, ready to paste with key ctrl+v. A direct paste did not work: ${e.message}`);
            return null;
          }
        },
      };
    },
  };
}

module.exports = { boardPhrase, boardSkill };
