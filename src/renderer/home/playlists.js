// The playlists whose links Bob knows, on the Memory page. He opens these at once.
import { ICONS } from '../icons.js';

/** @returns { el, draw() } a group that is only there when there is something in it */
export function playlists({ call, ui, attempt, day }) {
  const { h, row, button, icon, keyed } = ui;
  const el = h('div', {});
  async function draw() {
    const items = await call('playlists').catch(() => []);
    const all = items.length && ui.group('Playlists I can start at once', ...items.map((p) => row({
      mark: icon(...ICONS.sound),
      title: p.title && p.title.toLowerCase() !== p.name.toLowerCase() ? `${p.name} (${p.title})` : p.name,
      sub: `${p.service} · ${p.how === 'copied' ? 'You gave me its link' : 'I found its link in the player'} ${day(p.at)}. It stays on this PC.`,
      acts: [keyed('Delete', button('Forget', async () => (await attempt(() => call('dropPlaylist', p.id))) && draw(), 'quiet'))],
    })));
    if (all) ui.rows(all.lastChild);
    el.replaceChildren(...(all ? [all] : []));
  }
  return { el, draw };
}
