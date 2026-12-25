// What can be done with a result once it is there: open it as a document or a workbook, or keep it as the kind of file
// that is wanted. The files are made in main/crew/save.js.
import { ICONS } from '../icons.js';

const KINDS = { docx: 'Word', xlsx: 'Excel', pdf: 'PDF', csv: 'CSV', txt: 'Text' };

/**
 * @param r { table, report: whether it is writing with headings }  @param save (as, show) => where it is now
 * @returns { open: a key that opens it, more: a key that shows the kinds, kinds: the row with them, folded at first }
 */
export function keep({ h, icon, toast }, { table = null, report = false }, save) {
  const fits = table && !report ? 'xlsx' : 'docx';
  const busy = (fn) => async (e) => {
    const b = e.currentTarget;
    if (b.classList.contains('busy')) return;
    b.classList.add('busy');
    try {
      await fn();
    } catch (x) {
      toast(x.message);
    }
    b.classList.remove('busy');
  };
  const file = (as) => async () => {
    const where = await save(as, false);
    toast(`Saved as ${String(where || '').split(/[\\/]/).pop()} in Documents, folder Bob.`);
  };
  const kinds = h('div', { class: 'rs-kinds', role: 'group', 'aria-label': 'Save as', hidden: true }, 'Save as', ...Object.entries(KINDS).filter(([as]) => table || !['xlsx', 'csv'].includes(as)).map(([as, name]) => h('button', { class: 'rs-kind', onclick: busy(file(as)) }, name)));
  const more = h('button', { class: 'rs-key', 'aria-expanded': 'false', onclick: () => {
    kinds.hidden = !kinds.hidden;
    more.setAttribute('aria-expanded', String(!kinds.hidden));
  } }, icon(...ICONS.folder), 'Save');
  const open = h('button', { class: 'rs-key main', title: 'Makes a file of it in Documents and opens it', onclick: busy(() => save(fits, true)) }, icon(...ICONS[fits === 'xlsx' ? 'chart' : 'page']), `Open in ${KINDS[fits]}`);
  return { open, more, kinds };
}
