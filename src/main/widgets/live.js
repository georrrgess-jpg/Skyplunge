'use strict';
// What four of the widgets show and do that is not kept in them: the shelf of copied things, the
// converter with the rates of the day, how the PC is doing, and the days that have something on them.
const { Copied, sortOf } = require('./copied');
const { Rates, FIRST, table, signed } = require('./units');

const LOOK_MS = 3000, HEAVY_EACH = 10; // the programs are weighed only every half minute, for that takes Windows a second
const GB = 2 ** 30; // as Windows counts them, and as the spoken answers do
const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const since = (s) => (s < 3600 ? `On for ${Math.max(1, Math.round(s / 60))} min` : s < 86400 ? `On for ${Math.round(s / 3600)} h` : `On for ${Math.round(s / 86400)} day${Math.round(s / 86400) === 1 ? '' : 's'}`);
const spare = (min) => (!(min > 0) ? '' : min < 60 ? `${min} min left` : `${Math.floor(min / 60)} h ${min % 60} min left`);

/**
 * @param deps { store, clip, clipboard, file, fetch, hardware, battery, thumb, open: (name, cmd) => opens a program or a page of Windows,
 *   busy: async (from, to) => the times on the calendar, monday: whether weeks begin with it, changed: () => draws them anew }
 */
function makeLive({ store, clip, clipboard, file, fetch, hardware, battery = () => null, thumb, open = () => {}, busy = async () => [], monday = false, changed, now = Date.now }) {
  const copied = new Copied({ clip, clipboard, thumb, heard: changed }), rates = new Rates({ file, fetch, now }), units = table();
  let timer = null, state = {}, turn = 0, days = { of: '', at: 0, list: [] };

  // --- the PC ---
  async function measure() {
    const m = hardware.memory(), b = battery();
    Object.assign(state, { busy: hardware.busy() / 100, memory: { used: m.used / GB, all: m.size / GB }, battery: b && !b.none ? { level: b.level / 100, charging: !!b.charging, left: spare(b.minutes) } : null, up: since(hardware.uptime()) });
    if (turn % 20 === 0) {
      hardware.drives().then((all) => {
        const own = all.find((d) => d.drive === 'C') || all[0];
        if (own) state.disk = { free: own.free / GB, all: own.size / GB };
      }, () => {});
      hardware.network().then((n) => (state.net = n ? n.name : 'No internet'), () => {});
    }
    if (turn % HEAVY_EACH === 0) hardware.heavy().then((all) => {
      const top = (all || []).filter((p) => !/^(?:system|taskmgr|svchost|dwm)$/.test(p.exe)).sort((a, b) => b.cpu - a.cpu)[0];
      state.top = top?.cpu > 3 ? top.name || top.exe : '';
    }, () => {});
    turn++;
    changed();
  }

  async function month(w) {
    const d = w.data.at ? new Date(`${w.data.at}-01T12:00`) : new Date(now()), from = new Date(d.getFullYear(), d.getMonth(), 1).getTime(), to = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime(), of = `${from}`;
    if (days.of === of && now() - days.at < 10 * 60e3) return;
    days = { of, at: now(), list: days.of === of ? days.list : [] };
    const got = await busy(from, to).catch(() => []);
    if (days.of !== of) return;
    days.list = [...new Set(got.map((e) => day(new Date(e.start))))];
    if (days.list.length) changed();
  }

  /** Works only for what can be seen. @param shown the widgets on the screen, or none while they are hidden */
  function follow(shown) {
    const has = (kind) => shown.find((w) => w.kind === kind);
    copied.watch(!!has('clips'));
    if (!!has('pc') !== !!timer) {
      clearInterval(timer);
      timer = null;
      if (has('pc')) {
        turn = 0;
        hardware.busy(); // from here on it is counted
        (timer = setInterval(measure, LOOK_MS)).unref?.();
        setTimeout(measure, 400).unref?.();
      }
    }
    if (has('convert')) {
      const was = rates.got?.day;
      shown.some((w) => w.kind === 'convert' && w.data.group === 'money') && rates.fresh().then((r) => r?.day !== was && changed());
    }
    if (has('month')) month(has('month'));
  }

  /** What the page gets for one of them on top of what is kept. */
  const data = {
    clips: (d) => ({ held: copied.held, items: [...d.pins.map((text, i) => ({ id: `pin${i}`, pin: true, text: text.slice(0, 240), more: text.length > 240, sort: sortOf(text) })), ...copied.view().filter((x) => !d.pins.includes(copied.get(x.id)?.text))] }),
    convert: (d) => ({ ...d, ...sane(d), table: units, ...(d.group === 'money' ? { rates: rates.got?.rates || null, day: rates.got?.day || '' } : {}) }),
    pc: () => ({ ...state }),
    month: (d) => ({ ...d, monday, busy: days.list }),
  };
  /** Two units of one group, whatever was kept. */
  function sane({ group, from, to }) {
    const g = units[group] ? group : 'length', a = signed(from)?.group === g ? from : FIRST[g][0], b = signed(to)?.group === g && to !== a ? to : FIRST[g].find((s) => s !== a);
    return { group: g, from: a, to: b };
  }

  const acts = {
    async clips(w, d) {
      const id = String(d.item || ''), pin = /^pin(\d+)$/.exec(id), one = copied.get(id), text = pin ? w.data.pins[Number(pin[1])] : one?.text, { pins } = w.data;
      if (d.how === 'clear') return copied.clear(), changed();
      if (d.how === 'copy') {
        clip?.keep?.(); // copied on purpose
        if (text !== undefined) await clipboard.writeText(text);
        else if (one?.png) await clipboard.write([new clip.ClipboardItem({ 'image/png': new Blob([one.png], { type: 'image/png' }) })]);
        return;
      }
      if (d.how === 'pin' && text !== undefined) return pin ? (store.edit(w.id, { data: { pins: pins.filter((t) => t !== text) } }), copied.put({ text })) : store.edit(w.id, { data: { pins: [text, ...pins] } });
      if (d.how === 'drop') return pin ? store.edit(w.id, { data: { pins: pins.filter((t) => t !== text) } }) : (copied.drop(id), changed());
    },
    convert(w, d) {
      const n = { ...w.data, ...sane(w.data) };
      if (d.group && units[d.group]) return store.edit(w.id, { data: { group: d.group, from: FIRST[d.group][0], to: FIRST[d.group][1] } });
      if (Number.isFinite(d.value)) n.value = d.value;
      if (signed(d.from)?.group === n.group) n.from = d.from;
      if (signed(d.to)?.group === n.group) n.to = d.to;
      store.edit(w.id, { data: { ...sane(n), value: n.value } });
    },
    pc: (w, d) => open(...({ busy: ['Task Manager'], disk: ['Storage settings', ['explorer.exe', 'ms-settings:storagesense']], battery: ['Battery settings', ['explorer.exe', 'ms-settings:batterysaver']] }[d.how] || [])),
    month: (w, d) => store.edit(w.id, { data: { at: String(d.at || '') } }),
  };
  return { follow, data, acts, copied, rates, stop: () => (clearInterval(timer), (timer = null), copied.watch(false)) };
}

module.exports = { makeLive, since, spare };
