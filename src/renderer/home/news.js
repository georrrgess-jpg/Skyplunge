// What is new in this version, each with a way to try it, and whether there is a newer Bob.
import { ICONS } from '../icons.js';
import { NEWS, SIX_THREE, SIX_TWO, SIX_ONE, SIX, FIVE, FOUR_EIGHT, LAST, PREVIOUS, EARLIER } from './news-list.js';

export async function mount(el, { call, on, ui, go }) {
  const { h, icon, row, button, group, toast, toggle, ago } = ui, sign = (name) => icon(...ICONS[name]);
  let v = await call('view');
  const pages = [...document.querySelectorAll('#side [data-page]')].map((b) => b.dataset.page);
  const attempt = async (what) => {
    try {
      const next = await call(what);
      if (next) (v = next), draw();
      return true;
    } catch (e) {
      return void toast(e.message, ['Release page', () => call('page')]);
    }
  };

  const state = h('div', {}), far = ui.meter('How much has arrived');
  const daily = toggle(v.on, 'Check for updates once a day', async (on_) => {
    const r = await window.bobApi.invoke('settings:set', { updates: on_ });
    if (r?.error) throw new Error(r.error);
  });
  function words() {
    if (v.doing === 'loading') return ['Fetching the new version', `${Math.round(v.part * 100)} %. You can go on working.`];
    if (v.doing === 'starting') return ['Starting the update', 'I close for a moment and come back as the new one.'];
    if (v.newer) return [`Bob ${v.newer.version} is ready to install`, v.trouble || 'It takes about a minute, and I keep everything I know.'];
    if (v.looking) return [`You have Bob ${v.version}`, 'Checking for a newer one.'];
    return [`You have Bob ${v.version}`, v.looked ? `This is the newest version. Checked ${ago(v.looked).replace(/^(\w)/, (c) => c.toLowerCase())}.` : 'I haven’t checked for a newer one yet.'];
  }
  function draw() {
    const [title, sub] = words(), busy = v.looking || !!v.doing;
    const look = button(v.looking ? 'Checking' : 'Check for updates', () => attempt('check')), get = button(v.trouble ? 'Try again' : 'Update now', () => attempt('install'), 'main');
    look.disabled = get.disabled = busy;
    far.set(v.part);
    state.replaceChildren(row({ mark: sign(v.newer ? 'gift' : 'check'), title, sub, acts: v.newer ? [!v.doing && button('Release page', () => call('page'), 'quiet'), get].filter(Boolean) : [look] }));
    if (v.doing === 'loading') state.firstChild.querySelector('.grow').append(far);
    daily.setAttribute('aria-checked', String(v.on));
  }

  const card = ({ icon: name, area, title, text, say, page, does }) => {
    const open = page && pages.includes(page);
    const act = say ? button(does || 'Try it', () => window.bobApi.invoke('home:call', { page: 'start', name: 'run', data: say })) : open ? button(does || 'Show me', () => go(page)) : null;
    const c = ui.tile({ mark: sign(name), title, text, act });
    c.dataset.area = area || page || 'news';
    return c;
  };
  const shown = NEWS.filter((x) => !x.page || pages.includes(x.page));
  el.append(
    ui.head('What’s new', `What came with Bob ${v.version.replace(/\.0$/, '')}, and whether there is a newer version.`),
    group('', state, row({ mark: sign('calendar'), title: 'Check for updates once a day', sub: 'I ask GitHub which version is the newest, and send nothing about you.', acts: [daily] })),
    h('section', { class: 'group' }, h('h2', {}, 'New in this version'), h('div', { class: 'tiles news' }, ...shown.filter((x) => !x.small).map(card))),
    ui.notes('Also better', shown.filter((x) => x.small).map((x) => [sign(x.icon), x.title, x.text])),
    h('details', { class: 'group' }, h('summary', {}, 'From the Bob 6.3 preview'), ui.notes('Bob 6.3', SIX_THREE.map((x) => [sign(x.icon), x.title, x.text]))),
    h('details', { class: 'group' }, h('summary', {}, 'From the Bob 6.2 preview'), ui.notes('Bob 6.2', SIX_TWO.map((x) => [sign(x.icon), x.title, x.text]))),
    h('details', { class: 'group' }, h('summary', {}, 'From the Bob 6.1 preview'), ui.notes('Bob 6.1', SIX_ONE.map((x) => [sign(x.icon), x.title, x.text]))),
    h('details', { class: 'group' }, h('summary', {}, 'From the Bob 6.0 preview'), ui.notes('Bob 6.0', SIX.map((x) => [sign(x.icon), x.title, x.text]))),
    h('details', { class: 'group' }, h('summary', {}, 'From the Bob 5.0 preview'), ui.notes('Bob 5.0', FIVE.map((x) => [sign(x.icon), x.title, x.text]))),
    h('details', { class: 'group' }, h('summary', {}, 'From the Bob 4.8 preview'), ui.notes('Bob 4.8', FOUR_EIGHT.map((x) => [sign(x.icon), x.title, x.text]))),
    h('details', { class: 'group' }, h('summary', {}, 'Previously in Bob 4.4'), ui.notes('Bob 4.4', LAST.map((x) => [sign(x.icon), x.title, x.text]))),
    h('details', { class: 'group' }, h('summary', {}, 'Previously in Bob 4.3'), ui.notes('Bob 4.3', PREVIOUS.map((x) => [sign(x.icon), x.title, x.text]))),
    h('details', { class: 'group' }, h('summary', {}, 'Previously in Bob 4.2'), ui.notes('Bob 4.2', EARLIER.map((x) => [sign(x.icon), x.title, x.text]))));
  draw();
  on((next) => next?.version && ((v = next), draw()));
  if (v.fresh) call('away'); // it has been read now
}
