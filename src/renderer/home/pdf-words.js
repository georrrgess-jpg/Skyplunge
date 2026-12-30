// What "Work on a PDF" says when a page went black, apart from the page itself, so that every sentence can be checked.
export const list = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);

/** What he says after blacking out. "Nothing left" is only for a file that he could read in full: what he could not look at comes first. */
export function erased({ places, pictures = [], blind = [] }) {
  const flat = pictures.map((p) => String(p.page)), away = `${places === 1 ? 'It is' : `All ${places} places are`} gone.`;
  const seen = blind.length ? `I could not read what lay under your box on page ${list(blind.map(String))}, so look yourself whether it also stands somewhere else.` : 'I read the copy again and found nothing left.';
  return `${away} ${seen}${flat.length ? ` Page ${list(flat)} ${flat.length === 1 ? 'is' : 'are'} a picture now, because only that was sure.` : ''}`;
}
