// What stands in the way of hearing, speaking and thinking, right under the setting it is about, with the one press
// that mends it. Nothing is shown while all is well. Where it comes from: main/parts/trouble.js.
import { h } from './home/kit.js';

const LOOK_MS = 4000; // while the page is looked at: a mute switch is found by trying

/** @param places { hear, sound, key, keys } the row under which each of them stands */
export function showTrouble(places) {
  const ask = async (name, data) => {
    const r = await bobApi.invoke('home:call', { page: 'trouble', name, data });
    return r?.ok ? r.value : null;
  };
  const lines = {};
  function put(about, trouble) {
    const now = trouble ? `${trouble.id}|${trouble.text}` : '', was = lines[about];
    if (now === (was?.now || '')) return;
    was?.el.remove();
    delete lines[about];
    if (!trouble) return;
    const { act } = trouble, press = act?.send === 'island:mend' && !['settings', 'voice', 'keys'].includes(act.data); // here they are already
    const el = h('p', { class: 'note trouble', role: 'status' }, h('span', {}, trouble.text), press && h('button', { type: 'button', class: 'btn', onclick: () => ask('mend', act.data).then(() => setTimeout(look, 600)) }, act.label));
    places[about].after(el);
    lines[about] = { now, el };
  }
  let going = false;
  async function look() {
    if (going || document.hidden || !places.hear.offsetParent) return; // another page of his window is open
    going = true;
    const all = await ask('report').catch(() => null);
    going = false;
    if (all) for (const about of Object.keys(places)) put(about, all[about]);
  }
  setInterval(look, LOOK_MS);
  document.addEventListener('visibilitychange', look);
  addEventListener('focus', look);
  new ResizeObserver(look).observe(places.hear); // also when the page comes into sight
  return look;
}
