'use strict';
// Windows' volume mixer, sound outputs, radios and the rest of ../src/main/pc, as they behave.
const GB = 2 ** 30;
module.exports = function pretend() {
  const did = [], sound = new Map([['chrome', { level: 100, muted: false, active: false }], ['spotify', { level: 80, muted: false, active: true }], ['witcher3', { level: 100, muted: false, active: true }]]);
  let on = 's';
  const state = { mic: false, Bluetooth: 'on', WiFi: 'on', night: 'off', listens: [], bin: { count: 12, size: 3 * GB }, refuses: false, shown: { hidden: false, endings: false }, mouse: 10, caps: true, planned: false, printer: { name: 'Canon TS5300', offline: false, error: 2, jobs: [] }, sticks: [{ drive: 'E', name: 'HOLIDAY' }, { drive: 'F', name: '' }] };
  const each = (exes) => [...sound].filter(([exe]) => exes.includes(exe));
  return {
    did, sound, state,
    mixer: {
      programs: () => [...sound].map(([exe, p]) => ({ exe, ...p })),
      around: () => ({ plays: [...sound].filter(([, p]) => p.active && !p.muted).map(([exe, p]) => ({ exe, peak: p.peak ?? 0.2 })), listens: state.listens }),
      setProgram: (exes, _, { level, by, mute }) => each(exes).map(([exe, p]) => {
        if (level !== undefined || by !== undefined) p.level = Math.max(0, Math.min(100, level ?? p.level + by));
        if (mute !== undefined) p.muted = mute;
        return { exe, level: p.level, muted: p.muted };
      }),
      outputs: () => [['s', 'Speakers (Realtek Audio)'], ['h', 'Headphones (WH-1000XM4 Stereo)'], ['t', 'LG TV (NVIDIA High Definition Audio)']].map(([id, name]) => ({ id, name, on: id === on })),
      useOutput: (id) => !state.refuses && ((on = id), true),
      mic: (mute) => (mute === undefined ? { muted: state.mic } : { muted: (state.mic = mute) }),
    },
    hardware: {
      GB, radio: async (kind, to) => (to === undefined ? state[kind] : state.refuses ? null : (state[kind] = to ? 'on' : 'off')), night: async (to) => (to === undefined ? state.night : (state.night = to ? 'on' : 'off')),
      screenOff: () => did.push('screen off'), bin: () => state.bin, emptyBin: async () => ((state.bin = { count: 0, size: 0 }), true),
      drives: async (d) => [{ drive: 'C', free: 41 * GB, size: 476 * GB }, { drive: 'D', free: 1.2 * 1024 * GB, size: 2 * 1024 * GB }].filter((x) => !d || x.drive === d),
      sticks: async () => state.sticks, eject: async (d) => !state.refuses && ((state.sticks = state.sticks.filter((x) => x.drive !== d)), true),
      specs: async () => ({ windows: 'Windows 11 Home 24H2', processor: 'Intel Core i7-13620H', graphics: 'NVIDIA GeForce RTX 4060', model: 'Zephyrus G14' }),
      memory: () => ({ used: 14 * GB, size: 16 * GB }), busy: () => 12, uptime: () => 9 * 86400,
      heavy: async () => [{ exe: 'chrome', name: 'Google Chrome', bytes: 6 * GB, cpu: 8 }, { exe: 'witcher3', name: '', bytes: 4 * GB, cpu: 55 }, { exe: 'idle', name: '', bytes: 1e6, cpu: 0 }],
      network: async () => ({ name: 'Home 5G', signal: 83, wireless: true }), address: () => '192.168.1.20',
      shown: async (what, to) => (to === undefined ? state.shown[what] : state.refuses ? state.shown[what] : (state.shown[what] = to)), mouseSpeed: (to) => (state.mouse = to ?? state.mouse), capsLock: async () => state.caps,
      printer: async () => state.printer, unprint: async () => ((state.printer.jobs = []), 0), abort: async () => state.planned && !(state.planned = false),
    },
  };
};
