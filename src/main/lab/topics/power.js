'use strict';
module.exports = {
  title: 'Where electricity comes from', subject: 'Machines', hue: 'gold',
  words: 'power station, power plant, power grid, electricity grid, electricity, generator, turbine, steam turbine, how electricity is made, how power is generated, power generation, grid',
  idea: 'From the lamp in a window to the spinning magnet, and down to the electrons in the wire.',
  vars: [
    { id: 'use', name: 'What the city uses', unit: 'MW', min: 100, max: 600, step: 10, start: 300, say: 'A megawatt is about 500 homes at supper time.', words: 'use, demand, load, consumption, city' },
    { id: 'steam', name: 'Steam valve', unit: '%', min: 0, max: 100, step: 1, start: 51, say: 'How much steam reaches the turbine. All of it gives 600 MW.', words: 'steam, valve, steam valve', zero: 0 },
    { id: 'wind', name: 'Wind farm', unit: 'MW', min: 0, max: 300, step: 10, start: 0, say: 'Turbines on the hills, feeding the same line.', words: 'wind, wind farm, wind power, windmills' },
    { id: 'kv', name: 'Voltage of the long line', unit: 'kV', min: 60, max: 400, step: 10, start: 380, say: 'The transformer sets it. A socket has 0.23 kV, in America 0.12.', words: 'voltage, line voltage, volts' },
  ],
  out: {
    freq: { name: 'Swings in a second', short: 'Swings', unit: 'Hz', digits: 2 }, end: { name: 'Swings in the end', unit: 'Hz', digits: 2 }, turns: { name: 'Turns in a minute', unit: 'rpm', digits: 0 }, made: { name: 'Made by the station', unit: 'MW', digits: 0 },
    lost: { name: 'Lost in the line', unit: 'MW', digits: 1 }, share: { name: 'Share that is lost', short: 'Lost on the way', unit: '%', digits: 1 }, amp: { name: 'Current in the line', unit: 'A', digits: 0 }, coal: { name: 'Coal burnt in an hour', unit: 't/h', digits: 0 }, heat: { name: 'Heat to the air', unit: 'MW', digits: 0 }, dark: { name: 'Lights out', digits: 0 },
  },
  time: { span: 30, unit: 's', name: 'Time after the change', rate: 1.6, digits: 1 },
  layers: [{ id: 'flow', name: 'Where the energy goes', on: true, words: 'energy flow, flow, energy' }],
  places: [
    { id: 'city', name: 'City and power station', frame: [800, 460, 1600, 880], parts: [
      { id: 'plant', name: 'Power station', at: [300, 560], label: [250, 830], r: 150, lens: 130, glass: [250, 690], inside: 'plant', out: 'made', what: 'It burns coal, gas or rubbish, or splits atoms, only to boil water.', does: 'The steam does the work.' },
      { id: 'town', name: 'City', at: [1280, 560], label: [1300, 740], r: 200, out: 'freq', what: 'Every lamp that is switched on brakes the generator a little, that very moment.', does: 'Nothing is kept in the line: as much must be made as is used, second by second.' },
      { id: 'line', name: 'High-voltage line', at: [810, 410], label: [810, 250], r: 90, out: 'share', what: 'Three wires for the three swings, and a thin one on top against lightning.', does: 'With a high voltage a small current carries the same power, and a small current heats the wire less.' },
      { id: 'farm', name: 'Wind farm', at: [560, 390], label: [520, 210], r: 90, what: 'The wind turns the generator here, no steam is needed.', does: 'When it blows, the station can use less coal.' },
    ] },
    { id: 'plant', name: 'The power station', size: 160, frame: [800, 480, 1600, 930], parts: [
      { id: 'boiler', name: 'Boiler', at: [330, 520], label: [300, 180], r: 150, out: 'coal', what: 'A furnace as tall as a church, with walls made of water pipes.', does: 'Water becomes steam of about 540 degrees, at 180 times the pressure of the air.' },
      { id: 'turbine', name: 'Turbine', at: [760, 520], label: [700, 260], r: 110, lens: 118, glass: [760, 770], inside: 'blades', out: 'turns', what: 'Row after row of blades on one shaft.', does: 'The steam rushes through and turns it.' },
      { id: 'gen', name: 'Generator', at: [1030, 520], label: [1010, 300], r: 100, lens: 118, glass: [1070, 770], inside: 'gen', out: 'made', what: 'A magnet that spins among coils of copper.', does: 'Here motion becomes electricity.' },
      { id: 'cool', name: 'Condenser', at: [600, 640], label: [330, 850], r: 80, out: 'heat', what: 'Cold water turns the used steam back into water.', does: 'More than half of the heat leaves here. No steam engine can avoid it.' },
      { id: 'tower', name: 'Cooling tower', at: [1420, 420], label: [1440, 150], r: 150, what: 'What comes out on top is no smoke but fog.', does: 'Air rises through it by itself and carries the heat away.' },
      { id: 'trafo', name: 'Transformer', at: [1220, 600], label: [1270, 830], r: 70, what: 'Two coils on one core of iron.', does: 'It raises the voltage from about 20 to 380 kilovolts for the long way.' },
    ] },
    { id: 'blades', name: 'In the turbine', size: 1.6, parts: [
      { id: 'still', name: 'Fixed blades', at: [420, 300], label: [200, 120], r: 90, what: 'They stand still and turn the steam in the right direction.', does: '' },
      { id: 'moving', name: 'Moving blades', at: [640, 480], label: [860, 120], r: 90, out: 'turns', what: 'They are curved like a wing.', does: 'The steam is bent on its way through, and pushes back on them.' },
      { id: 'steam', name: 'Steam', at: [1250, 620], label: [1360, 700], r: 100, what: 'Water molecules, faster than a rifle bullet at first.', does: 'From row to row the steam spreads out and cools, so the blades get longer and longer.' },
    ] },
    { id: 'gen', name: 'The generator', size: 4, parts: [
      { id: 'magnet', name: 'Spinning magnet', at: [800, 380], label: [530, 120], r: 130, out: 'turns', what: 'An electromagnet of many tonnes.', does: 'Its field sweeps through the coils with each turn.' },
      { id: 'coil', name: 'Copper coils', at: [1092, 450], label: [1240, 200], r: 70, lens: 118, glass: [1370, 470], inside: 'wire', out: 'freq', what: 'Three pairs, a third of a turn apart.', does: 'A changing magnetic field pushes the electrons in the wire, first one way, then the other.' },
      { id: 'iron', name: 'Iron ring', at: [660, 780], label: [520, 850], r: 80, what: 'Thousands of thin sheets.', does: 'It leads the magnetic field from one coil to the next.' },
      { id: 'swing', name: 'Voltage of the three coils', at: [230, 765], label: [230, 850], r: 40, what: 'As one coil gets less, the next gets more.', does: 'Together the three push evenly all the time.' },
    ] },
    { id: 'wire', name: 'Inside the wire', size: 4e-9, parts: [
      { id: 'atom', name: 'Copper atom', at: [832, 470], label: [1080, 250], r: 60, lens: 74, inside: 'atom', what: 'It stays in its place and only trembles.', does: 'When electrons bump into it, it trembles more: the wire gets warm.' },
      { id: 'el', name: 'Free electrons', at: [500, 380], label: [300, 170], r: 80, what: 'Each atom has let go of one. They belong to the whole wire.', does: 'They swing to and fro by less than the width of a hair, a hundred times a second. What arrives in the city is the push, not the electron.' },
    ] },
    { id: 'atom', name: 'A copper atom', size: 5e-10, parts: [
      { id: 'core', name: 'Nucleus', at: [800, 450], label: [1040, 330], r: 60, what: '29 protons and mostly 34 neutrons.', does: 'It is drawn far too large. If the atom were a football ground, the nucleus would be a pea in the middle.' },
      { id: 'shells', name: 'Shells', at: [617, 330], label: [420, 170], r: 80, what: '2, 8 and 18 electrons, held tightly.', does: 'They are really clouds. The rings show only how far out each is most often.' },
      { id: 'outer', name: 'The loose electron', at: [1160, 640], label: [1340, 760], r: 60, what: 'Alone in the fourth shell.', does: 'It hardly feels the nucleus, so it wanders off. This is why copper conducts so well.' },
    ] },
  ],
  charts: [{ name: 'Swings in a second', of: 'time', lines: [['freq', 'gold']], y: { unit: 'Hz', digits: 1, from: 46.5, to: 52.5 }, n: 90 }, { name: 'Lost in the line', of: 'kv', lines: [['share', 'coral']], fill: true, y: { unit: '%', digits: 0 } }],
  tries: [
    { do: 'Supper time: the city needs 500 MW. Keep it at 50 swings a second.', hint: 'Set the use to 500, watch the swings fall, then open the steam valve until they come back.', when: '(use >= 490) * (abs(end - 50) < 0.12)', so: 'More use brakes the generator, so it slows down, and more steam brings it back. In a real grid this happens by itself every second, in hundreds of stations at once.' },
    { do: 'Find out why the line needs such a high voltage: let a tenth of the power be lost.', hint: 'Lower the voltage of the long line and look at the second chart.', when: '(share >= 9) * (share < 40) * (1 - dark)', so: 'Half the voltage needs twice the current, and that heats the wire four times as much. This is why power goes across the country at 380,000 volts, and into the house at 230.' },
    { do: 'Let the wind do half of the work, without the lights going out.', hint: 'Wind farm up, steam down, and the swings near 50.', when: '(wind >= use * 0.5) * (abs(end - 50) < 0.4)', so: 'The station burns half the coal now. But when the wind drops, somebody has to open the valve again within seconds. That is what batteries and gas plants are for.' },
  ],
  notice: [{ ask: 'Someone switches on a kettle. How does the power station know, without any message?', answer: 'The current through its coils makes a magnetic force that brakes the spinning magnet. The machine turns a hair more slowly, and that is the message. Every generator on the grid feels it.' }, { ask: 'Electricity is there at once when you flip the switch. Do the electrons fly from the station to your lamp?', answer: 'No. They only tremble in place. The push runs along the wire at more than half the speed of light, as when you push a long row of marbles and the last one moves at once.' }],
  tour: [
    { say: 'It is evening, and every window is lit. As much electricity is made at this moment as the city uses. Let’s see where it comes from.', part: 'town' },
    { say: 'Into the power station. A fire boils water, and the steam goes to a turbine.', in: 'plant' },
    { say: 'In the turbine the steam is bent by row after row of blades. That turns the shaft, fifty times a second.', in: 'blades', play: true },
    { say: 'On the same shaft sits a magnet, spinning among coils of copper.', in: 'gen' },
    { say: 'And in the copper, the free electrons are pushed to and fro. That is all that electric current is.', in: 'wire' },
    { say: 'This is one copper atom. Its outermost electron is hardly held at all. That one makes the wire conduct.', in: 'atom' },
    { say: 'Back to the city. Now raise what it uses, and see whether you can keep the lights on.', home: true, part: null },
  ],
  near: [['circuit', 'What happens in the house behind the socket'], ['engine', 'Also makes motion from heat, but inside a cylinder'], ['leaf', 'Coal is what became of ancient plants'], ['Wind turbine', 'Turns the generator without a fire'], ['Nuclear power', 'Another way to boil the water']],
  simple: 'One station stands for hundreds, and the line is 100 km long. In America the grid swings 60 times a second.',
};
