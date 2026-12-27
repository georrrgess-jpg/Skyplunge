// The sheet that Ctrl+/ opens and the table in Settings are drawn from this list.
// What is said here is checked against what the windows listen to in test/shell.test.js.

/** @param wake the keys that call him, as they are saved  @param pages the names of the first nine pages
 *  @returns [[group, [{ keys: [one or more ways], text, id? the setting it is changed by }]]] */
export function keyList({ wake = '', pages = [] } = {}) {
  return [
    ['Anywhere in Windows', [
      { id: 'shortcut', keys: [wake], text: 'Wake me, or let me rest' },
      { keys: ['Esc+Esc'], text: 'Stop me at once' },
    ]],
    ['On my bar', [
      { keys: ['Ctrl+D'], text: 'Type instead of talking' },
      { keys: ['/'], text: 'Show everything you can ask for' },
      { keys: ['↑'], text: 'Bring back what you typed before' },
      { keys: ['Enter'], text: 'Send, or do what is marked' },
    ]],
    ['Around the desktop', [
      { keys: ['F6', 'Shift+F6'], text: 'Go to my next card or widget, or back' },
      { keys: ['Alt+Arrows'], text: 'Move a card' },
      { keys: ['F2'], text: 'Rename a widget from its title' },
      { keys: ['Esc'], text: 'Close it, or go back to your program' },
    ]],
    ['In this window', [
      { keys: ['Ctrl+K'], text: 'Find anything, or tell me something' },
      { keys: ['Ctrl+F'], text: 'Search on this page' },
      { keys: ['Alt+←', 'Alt+→'], text: 'Go back and forward' },
      { keys: ['F6'], text: 'Move between the list and the page' },
      { keys: ['F1'], text: 'Show me around this page' },
      { keys: ['F11'], text: 'Enter or exit full screen' },
      { keys: ['Ctrl+,'], text: 'Open the settings' },
      { keys: ['Ctrl+/'], text: 'Show these keys' },
    ]],
    ['While a step guide is open', [
      { keys:['Alt+↓','Alt+↑'], text:'Next or previous step' },
      { keys:['Alt+J'], text:'Jump to the highlighted control' },
      { keys:['Alt+R'], text:'Read this step aloud' },
      { keys:['Alt+G'], text:'End the guide' },
    ]],
    ['Pages', pages.map((text, i) => ({ keys: [`Ctrl+${i + 1}`], text }))],
  ].filter(([, list]) => list.length);
}

/** One row for each key. @param last (row) => what stands behind it, if anything */
export const keyRows = ({ h, keys }, list, last = () => null) => list.map((x) => h('div', { class: 'key-row' }, h('span', {}, x.text), h('span', { class: 'ways' }, ...x.keys.flatMap((k, i) => [i > 0 && h('small', {}, 'or'), keys(k)])), last(x)));

/** Settings has its own editable wake shortcut. Both tables use the full navigation order, including folded groups. */
export function keyTable(ui, { wake, pages }) {
  const { h } = ui;
  return h('div', { class: 'key-sheet' }, ...keyList({ wake, pages }).map(([name, list]) =>
    h('section', {}, h('h3', {}, name), ...keyRows(ui, list.filter((x) => wake || x.id !== 'shortcut')))));
}

/** The sheet over the window. @param change () => goes to where they can be changed */
export function keySheet(ui, { wake, pages, change }) {
  const { button, acts, dialog } = ui;
  if (document.querySelector('dialog[open]')) return;
  dialog({
    title: 'Keyboard shortcuts', wide: true, text: 'Hold Ctrl for a moment to see the numbers beside the pages.', body: keyTable(ui, { wake, pages }),
    acts: (end) => acts({ quiet: button('Change a shortcut', () => end(true), 'quiet'), main: button('Close', () => end(), 'main') }),
    first: 'heading', onclose: (edit) => { if (edit) change(); },
  });
}
