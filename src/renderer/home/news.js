// What is new in this version, each with a way to try it, and whether there is a newer Bob.
import { ICONS } from '../icons.js';
import { NEWS, NINE_TWO, NINE_ONE, NINE, EIGHT_THREE, EIGHT_TWO, EIGHT_ONE, EIGHT, SEVEN, SIX_FOUR, SIX_THREE, SIX_TWO, SIX_ONE, SIX, FIVE, FOUR_EIGHT, LAST, PREVIOUS, EARLIER } from './news-list.js';

const OLDER = [['9.2', NINE_TWO], ['9.1', NINE_ONE], ['9.0', NINE], ['8.3', EIGHT_THREE], ['8.2', EIGHT_TWO], ['8.1', EIGHT_ONE], ['8.0', EIGHT], ['7.0', SEVEN], ['6.4', SIX_FOUR], ['6.3', SIX_THREE], ['6.2', SIX_TWO], ['6.1', SIX_ONE], ['6.0', SIX], ['5.0', FIVE], ['4.8', FOUR_EIGHT], ['4.4', LAST], ['4.3', PREVIOUS], ['4.2', EARLIER]];

export async function mount(el, { call, on, ui, go, pages }) {
  const { h, icon, row, button, group, toast, toggle, ago } = ui, sign = (name) => icon(...ICONS[name]);
  let v = await call('view');
  const attempt = async (what) => {
    try {
      const next = await call(what);
      if (next) (v = next), draw();
      return true;
    } catch (e) {
      return void toast(e.message, ['Open the page', () => call('page')]);
    }
  };

  const state = h('div', {}), far = ui.meter('How much has arrived');
  const daily = toggle(v.on, 'Check for updates once a day', async (on_) => {
    const r = await window.bobApi.invoke('settings:set', { updates: on_ });
    if (r?.error) throw new Error(r.error);
  });
  function words() {
    if (v.doing === 'loading') return ['Fetching the new version', `${Math.round(v.part * 100)}%. You can go on working.`];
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
    state.replaceChildren(row({ mark: sign(v.newer ? 'gift' : 'check'), title, sub, acts: v.newer ? [!v.doing && button('What is in it', () => call('page'), 'quiet'), get].filter(Boolean) : [look] }));
    if (v.doing === 'loading') state.firstChild.querySelector('.grow').append(far);
    daily.setAttribute('aria-checked', String(v.on));
  }

  /** The first one gets the room of a headline; the others stand under it, line by line. What can be tried has its button. */
  const act = ({ say, page, does }, kind) => say ? button(does || 'Try it', () => window.bobApi.invoke('home:call', { page: 'start', name: 'run', data: say }), kind)
    : page && pages.includes(page) ? button(does || 'Show me', () => go(page), kind) : null;
  const lead = (x) => {
    const el = h('div', { class: 'card nw-lead' }, h('span', { class: 'nw-sign', 'aria-hidden': 'true' }, sign(x.icon)), h('div', {}, h('h3', {}, x.title), h('p', {}, x.text), act(x)));
    el.dataset.area = x.area || x.page || 'news';
    return el;
  };
  const line = (x) => {
    const el = row({ mark: sign(x.icon), title: x.title, sub: x.text, acts: [act(x, 'quiet')].filter(Boolean) });
    el.dataset.area = x.area || x.page || 'news';
    return el;
  };
  const shown = NEWS.filter((x) => !x.page || pages.includes(x.page)), [first, ...others] = shown.filter((x) => !x.small);
  /** An older version is one line, with what came with it in a few words, until it is opened. */
  const older = ([version, list]) => h('details', { class: 'nw-old' },
    h('summary', {}, h('b', {}, `Bob ${version}`), h('span', {}, list.filter((x) => !x.small).slice(0, 3).map((x) => x.title).join(' · ')), icon(...ICONS.chevron)),
    ui.notes('', list.map((x) => [sign(x.icon), x.title, x.text])));
  el.append(
    ui.head('What’s new', `What came with Bob ${v.version.replace(/\.0$/, '')}, and whether there is a newer version.`),
    group('', state, row({ mark: sign('calendar'), title: 'Check for updates once a day', sub: 'I ask GitHub which version is the newest, and send nothing about you.', acts: [daily] })),
    ui.section('New in this version', {}, first && lead(first), others.length ? ui.card(...others.map(line)) : null),
    ui.notes('Also better', shown.filter((x) => x.small).map((x) => [sign(x.icon), x.title, x.text])),
    ui.section('Earlier versions', {}, ui.card(...OLDER.map(older))));
  draw();
  on((next) => next?.version && ((v = next), draw()));
  if (v.fresh) call('away'); // it has been read now
}
