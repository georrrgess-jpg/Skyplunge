// Only explicit filters suppress "Tell me". Unknown words and literal paths
// must stay intact, including the colon in C:\Reports or https://...
const filters = [
  ['all', 'All', ''],
  ['tools', 'Tools', 'tools: '],
  ['settings', 'Settings', 'settings: '],
  ['tasks', 'Tasks', 'tasks: '],
  ['files', 'Files', 'files: '],
  ['history', 'History', 'history: '],
  ['math', 'Calculate', '= '],
  ['memory', 'Memory', 'memory: '],
  ['rewind', 'Rewind', 'rewind: '],
].map(([id, name, prefix]) => ({ id, name, prefix }));

export function readQuery(text) {
  const raw = text.trimStart();
  const colon = /^([a-z]+):\s*/i.exec(raw);
  const id = raw.startsWith('=') ? 'math' : colon?.[1].toLowerCase();
  const filter = filters.find((x) => x.id === id) || filters[0];
  const words = (filter.id === 'all' ? raw : raw.slice(filter.id === 'math' ? 1 : colon[0].length)).trim();
  return { ...filter, words };
}

export function scopes(pages) {
  return filters.filter(({ id }) => ['all', 'tools', 'math'].includes(id) || pages.has(id));
}

export function scopedHint({ id, words, name }, { loading, failed, available }) {
  if (!available) return name + ' is unavailable in this window.';
  if (failed) return 'Search was interrupted. Try again.';
  if (id === 'math') {
    if (!words) return 'Try = (18 + 7) × 2, = 15% of 80 or = 72 F to C. Calculations stay on this PC.';
    return loading ? 'Calculating…' : 'Check the expression or units. Try = 5 miles to km.';
  }
  if (words.length > 100) return 'Use up to 100 characters for a local search.';
  const least = ['files', 'rewind'].includes(id) ? 3 : 2;
  if (!['tools', 'settings'].includes(id) && words.length < least) return 'Type at least ' + least + ' characters to search ' + name + '.';
  return loading ? 'Searching ' + name + '…' : 'No matches in ' + name + '. Try fewer words or choose All.';
}
