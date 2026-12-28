'use strict';
// Small pictures of parts that share their word with something else: the bolt of a door is no
// lightning, the bowel no stomach. MEANS says which words mean what in which topic; where there
// is no true picture it says so with '', and the plain card with the name stands there instead.
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const n = (v) => Number(v.toFixed(1));

const ART = {
  bowel: (p) => { const d = 'M-30 -32H24A9 9 0 0 1 24 -14H-24A9 9 0 0 0 -24 4H24A9 9 0 0 1 24 22H-24A9 9 0 0 0 -24 40H6'; p.l('M-30 -46V-32', '#c9605a', 13).l(d, '#b04a4a', 17).l(d, '#e8908a', 13).l(d, '#ffc4bb', 4, 0.7); },
  colon: (p) => { const d = 'M-32 40V-28Q-32 -36 -24 -36H24Q32 -36 32 -28V22Q32 32 22 32H4V46'; p.l(d, '#a3573f', 22).l(d, '#dd9272', 17); [[-32, 24], [-32, 6], [-32, -12], [-14, -36], [4, -36], [20, -36], [32, -14], [32, 4], [32, 20]].forEach(([x, y]) => p.l(Math.abs(x) === 32 ? `M${x - 9} ${y}H${x + 9}` : `M${x} -45V-27`, '#a3573f', 2.6, 0.75)); p.l('M-36 34V-30Q-36 -40 -26 -41H20', '#ffd9c4', 3, 0.7); },
  mouth: (p) => p.f('M-46 -4C-30 -26 -12 -30 0 -20C12 -30 30 -26 46 -4C30 28 -30 28 -46 -4Z', '#d8525c').q('M-34 -4C-18 -12 18 -12 34 -4C20 16 -20 16 -34 -4Z', '#5b1622').q('M-26 -6C-14 -10 14 -10 26 -6L22 0H-22Z', '#ffffff').q('M-16 9C-8 2 8 2 16 9C8 13 -8 13 -16 9Z', '#f08a90').s('M-30 -12C-20 -22 -10 -22 -4 -17C-14 -18 -22 -14 -30 -12Z', 0.5),
  windpipe: (p) => { p.r(-13, -48, 26, 58, 8, '#e9b9ae'); many(6, (i) => p.l(`M-13 ${-42 + i * 9}H13`, '#ffffff', 4.4, 0.9)); p.l('M-6 6C-10 22 -24 26 -34 40M6 6C10 22 24 26 34 40', '#c98a7e', 13).l('M-6 6C-10 22 -24 26 -34 40M6 6C10 22 24 26 34 40', '#e9b9ae', 9); },
  vein: (p) => p.l('M-46 16C-20 -18 14 26 46 -14', '#1f4e9c', 30).l('M-46 16C-20 -18 14 26 46 -14', '#4b86e8', 24).l('M-44 10C-20 -20 12 20 42 -18', '#a9c8ff', 5, 0.7).e(-46, 16, 8, 14, '#163a78').b(-14, 3, 6, 'red').b(14, 8, 6, 'red').b(32, -2, 5, 'red'),
  vesicle: (p) => { p.c(0, 0, 40, '#e0a33a').c(0, 0, 33, '#fff1cf'); [[0, 0], [-15, -12], [14, -14], [-17, 9], [16, 9], [0, 19], [0, -22]].forEach(([x, y]) => p.b(x, y, 7, 'red')); },
  messenger: (p) => { p.f('M-46 -46H46V-26C20 -14 -20 -14 -46 -26Z', '#9a86e6').f('M-46 46V26H-20V36H-6V26H6V36H20V26H46V46Z', '#4aa79c'); [[-22, -4], [-4, -8], [16, -5], [-12, 9], [6, 6], [25, 9], [0, 24]].forEach(([x, y]) => p.b(x, y, 5.6, 'red')); },
  receptor: (p) => { p.f('M-48 14H48V40H-48Z', '#8fd0c6').s('M-48 14H48V19H-48Z', 0.5).f('M-26 -26C-10 -26 -10 -6 -6 -2V46H-24V4C-34 -4 -36 -26 -26 -26ZM26 -26C10 -26 10 -6 6 -2V46H24V4C34 -4 36 -26 26 -26Z', '#4b6fd8').b(0, -28, 12, 'red'); },
  ossicles: (p) => { const c = '#efe0c4'; p.l('M-34 -26C-22 -20 -22 6 -26 34', c, 10).b(-30, -28, 14, c, 0.4).f('M-14 -32C2 -40 12 -26 4 -14C0 -8 6 4 14 10L6 16C-8 8 -14 -8 -14 -32Z', '#e2cda6').l('M18 14C24 -2 42 -2 42 14V28M18 14V28', c, 5.4).r(12, 27, 36, 8, 4, '#e2cda6'); },
  glasslens: (p) => p.n('M0 -44C20 -24 20 24 0 44C-20 24 -20 -24 0 -44Z', ['#e8f7ff', '#7fbfe8']).s('M-4 -32C-14 -16 -14 8 -6 24C-8 8 -8 -14 -4 -32Z', 0.8).l('M-48 -18H-14L46 0M-48 0H46M-48 18H-14L46 0', 'amber', 3.6),
  lockpins: (p) => { p.r(-46, -46, 92, 92, 9, '#d8a544'); [-28, 0, 28].forEach((x, i) => { p.r(x - 9, -42, 18, 80, 2, '#76501f').l(`M${x - 6} -40L${x + 6} -35L${x - 6} -30L${x + 6} -25L${x - 6} -20`, 'steel', 3).r(x - 8, -18, 16, 18, 1, 'blue').f(`M${x - 8} 2H${x + 8}V${[22, 14, 26][i]}L${x} ${[32, 24, 36][i]}L${x - 8} ${[22, 14, 26][i]}Z`, 'red'); }); p.l('M-46 1H46', '#ffffff', 2, 0.95, '6 4'); },
  deadbolt: (p) => p.r(-46, -34, 58, 68, 6, 'stone').r(-46, -34, 12, 68, 3, 'iron').r(-24, -13, 66, 26, 5, 'gold').s('M-20 -11H38V-5H-20Z', 0.5).c(-14, -24, 3, 'ink').c(-14, 24, 3, 'ink').l('M24 28H46M38 20L46 28L38 36', 'blue', 5),
  lockcore: (p) => p.b(0, 0, 44, 'gold', 0.3).c(0, 0, 33, '#c98f2b').b(0, 0, 30, 'yellow', 0.3).q('M-5 -12A8 8 0 1 1 5 -12L8 18H-8Z', '#40301a').l('M34 -22A41 41 0 0 1 34 22M26 20L34 23L38 14', 'blue', 5),
  machinebolt: (p) => p.g(0, 0, 1, 38, () => { p.f('M-22 -44H22L28 -32L22 -20H-22L-28 -32Z', 'steel').q('M-8 -44H8V-20H-8Z', '#ffffff', 0.3).r(-10, -20, 20, 62, 3, 'stone'); many(6, (i) => p.l(`M-11 ${-6 + i * 8}L11 ${-10 + i * 8}`, '#6d7a92', 2.6)); }),
  magnetron: (p) => { p.r(-30, -36, 60, 60, 6, 'iron'); many(5, (i) => p.r(-42, -32 + i * 12, 84, 5, 1, 'steel')); p.b(0, -4, 14, 'red').r(-6, -48, 12, 14, 3, 'steel').r(-20, 24, 40, 16, 3, 'stone').l('M-10 40V48M10 40V48', 'orange', 4); },
  solarpanel: (p) => { p.l('M0 18V44M-18 45H18', 'iron', 6).f('M-34 -34H34L46 20H-46Z', 'steel').n('M-30 -30H30L41 16H-41Z', ['#3f64c8', '#1b2c70']).l('M-10 -30L-14 16M10 -30L14 16M-34 -15H34M-37 0H37', '#9db8ff', 2.2).s('M-24 -30H-14L-34 8L-39 8Z', 0.35); },
  ovenwaves: (p) => { p.r(-48, -36, 96, 72, 8, 'steel').r(-41, -29, 60, 58, 4, 'iron').n('M-38 -26H16V26H-38Z', ['#fff3d2', '#f0c987']).l('M16 -12c-4 -9 -9 -9 -13 0s-9 9 -13 0s-9 -9 -13 0s-9 9 -13 0M16 6c-4 -9 -9 -9 -13 0s-9 9 -13 0s-9 -9 -13 0s-9 9 -13 0', 'red', 4).c(33, -18, 5, 'ink').r(27, -6, 13, 4, 1, 'white').r(27, 4, 13, 4, 1, 'white').r(27, 14, 13, 8, 2, 'amber'); },
  shockwaves: (p) => { p.f('M-48 0C-20 -6 20 6 48 0V44H-48Z', 'bark').s('M-48 0C-20 -6 20 6 48 0V6C20 12 -20 0 -48 6Z', 0.3).b(0, 28, 7, 'orange'); [16, 27, 38].forEach((r, i) => p.l(`M${-r} ${n(28 - r * 0.3)}A${r} ${r} 0 0 1 ${r} ${n(28 - r * 0.3)}`, ['white', 'yellow', 'amber'][i], 4, 0.95)); p.r(-14, -28, 28, 24, 1, 'cream').f('M-19 -27L0 -44L19 -27Z', 'red').l('M-26 -34L-32 -26L-26 -18M26 -34L32 -26L26 -18', 'red', 3.6); },
  spiralstorm: (p) => { p.r(-46, -46, 92, 92, 20, '#2c6fb0').q('M-46 30C-36 18 -26 34 -14 46H-26A20 20 0 0 1 -46 26Z', '#6fbf6a'); many(5, (a) => many(20, (i) => { const u = i / 19, q = a * 1.257 + u * 2.5, r = 13 + u * 29; p.c(n(Math.cos(q) * r), n(Math.sin(q) * r * 0.94), n(8 - u * 6.4), u > 0.72 ? '#cfe0f2' : 'white'); })); p.c(0, 0, 18, 'white').c(0, 0, 10, '#c9d9ec').c(0, 0, 6, '#1c4f86'); },
};
const SAYS = {
  bowel: 'small intestine, small bowel, intestine, intestines, bowel, gut', colon: 'large intestine, large bowel, colon', mouth: 'mouth, lips, open mouth', windpipe: 'windpipe, trachea, airway, airways, bronchi', vein: 'vein, veins, vena cava',
  vesicle: 'vesicle, vesicles', messenger: 'neurotransmitter, neurotransmitters, transmitter, dopamine, serotonin, synaptic gap, synaptic cleft', receptor: 'receptor, receptors', ossicles: 'ossicles, anvil and stirrup, hammer anvil and stirrup, ear bones, middle ear', glasslens: 'convex lens, glass lens, eye lens',
  lockpins: 'lock pin, lock pins, key pins, driver pins, pin tumbler', deadbolt: 'deadbolt, door bolt, latch', lockcore: 'lock cylinder', machinebolt: 'screw, screws, bolts and nuts, nuts and bolts', magnetron: 'magnetron', solarpanel: 'solar panel, solar panels, solar cell, solar cells, photovoltaic cell', ovenwaves: 'microwave, microwaves, microwave oven', shockwaves: 'seismic waves, shock waves, seismic wave', spiralstorm: 'hurricane, typhoon, cyclone, tropical storm',
  h2o: 'water molecule, water molecules', brain: 'long term memory, short term memory, working memory',
};

// By world, then by what the title is about: the title goes first.
const MEANS = {
  body: { fibre: '', fiber: '', bladder: '', capillary: 'artery', receptor: 'receptor', hormone: '', insulin: '', hammer: 'ossicles', anvil: 'ossicles', stirrup: 'ossicles', drum: 'ear', eardrum: 'ear', cochlea: 'ear', canal: 'ear', lens: 'glasslens', retina: 'eye', pupil: 'eye', iris: 'eye', cornea: 'eye', temple: '', palm: 'hand', chamber: 'heart', valve: 'heart', atrium: 'heart', ventricle: 'heart', vessel: 'artery', appendix: '', nail: 'hand', transmitter: 'messenger', trunk: 'body', wave: 'pulse' },
  machines: { bolt: 'machinebolt', pin: '', ram: '', drum: '', crankshaft: '', camshaft: '', thrust: 'jetnozzle', panel: '', nut: '', horn: '', cylinder: 'piston', cell: 'battery' },
  tech: { mouse: '', cookie: '', port: '', bus: '', token: '', session: '', core: 'chip', trojan: '', cell: '', driver: '', ram: 'chip', bridge: '', chain: 'link', wave: 'wifi', bolt: '' },
  earth: { mouth: 'river', bank: 'river', eye: '', wall: '', front: '', dyke: '', plate: 'earthcore' },
  money: { note: 'cash', change: 'coins', principal: 'coin' },
  history: { front: '', march: '', diet: '', tank: '', alliance: 'handshake', ally: 'handshake', join: 'handshake', joins: 'handshake', bolt: '' },
  nature: { fibre: '', fiber: '', seal: '', crane: 'bird', mole: '', colony: '', stem: 'sprout', shell: '', wing: 'bird', pitch: '', host: '', bat: '', ring: 'tree', mouth: '', trunk: 'tree' },
  science: { mole: '', shell: 'atom', cell: 'battery' }, music: { bolt: '' }, sea: { crane: 'bird', seal: '', shell: '' }, space: { shuttle: 'rocket', belt: 'rock' },
};
const ABOUT = [
  [/\b(?:car|petrol|gas|diesel|combustion|piston|four.stroke) engines?\b|\bengines? (?:works?|runs?)\b|\bfour.stroke\b|\bengine cycle\b/, { intake: 'strokein', suck: 'strokein', compression: 'strokesqueeze', squeeze: 'strokesqueeze', power: 'strokepower', combustion: 'strokepower', bang: 'strokepower', exhaust: 'strokeout', blow: 'strokeout' }],
  [/\bbridges?\b/, { suspension: 'hangers', cable: 'hangers', hanger: 'hangers', deck: 'bridgedeck', tower: 'pier' }],
  [/\bplanes?\b|\baircraft\b|\bfl(?:y|ies|ight)\b|\bwings?\b|\bjets?\b/, { nose: 'plane', climb: 'plane' }],
  [/(?<!traffic )\blights?\b(?! ?bulb)|\brainbows?\b|\bspectrum\b|\bsky\b|\bsunsets?\b|\bwavelengths?\b|\bprisms?\b/, { red: 'lightred', orange: 'lightorange', yellow: 'lightyellow', green: 'lightgreen', blue: 'lightblue', violet: 'lightviolet', purple: 'lightviolet' }],
  [/\block(?:s|pick\w*)?\b|\bkeys? (?:open|turn|work)/, { pin: 'lockpins', bolt: 'deadbolt', latch: 'deadbolt', cylinder: 'lockcore', plug: 'lockcore', core: 'lockcore', barrel: 'lockcore', spring: 'spring', line: '', housing: 'lock' }],
  [/\bmicrowaves?\b/, { wave: 'ovenwaves', microwave: 'ovenwaves', food: 'bowl' }],
  [/\bearthquakes?\b|\bground shakes?\b|\bseism/, { wave: 'shockwaves', slip: 'earthquake', focus: 'shockwaves', plate: 'earthcore' }],
  [/\bhurricanes?\b|\btyphoons?\b|\bcyclones?\b|\btornado/, { eye: 'spiralstorm', wall: 'spiralstorm', band: 'rain' }],
  [/\bsolar\b|\bphotovoltaic/, { panel: 'solarpanel', cell: 'solarpanel', module: 'solarpanel' }],
  [/\bchess\b|\bcheckmate\b/, { tempo: '', centre: '', center: '', king: 'king_piece', queen: 'queen_piece', bishop: 'bishop_piece', castle: 'rook', knight: 'knight', pawn: 'pawn', check: 'king_piece' }],
  [/\bsounds?\b|\bhear(?:s|ing)?\b|\bnoise\b|\bmusic\b|\bspeakers?\b/, { wave: 'soundwave', waves: 'soundwave' }],
  [/\blight\b|\bcolou?rs?\b|\bradio\b|\brainbow/, { wave: 'wave' }],
  [/\bbatter(?:y|ies)\b/, { cell: 'battery', plate: '' }],
  [/\brivers?\b/, { mouth: 'river', bank: 'river', bed: 'rock' }],
  [/\bcars?\b|\bengines?\b/, { plug: 'spark', transmission: 'gears', bonnet: 'car', hood: 'car', trunk: 'car', boot: 'car' }],
];

module.exports = { ART, SAYS, MEANS, ABOUT };
