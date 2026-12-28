'use strict';
// Pictures of the things whose parts are asked for most, large and cut open, and a room
// seen from above. A label finds its part by name, so that it points at the real place:
// whoever writes the labels has not seen the picture.
const { Paint } = require('./paint');
const { drawPic } = require('./pics');
const { later } = require('../later');
/** The places that fill a stage, with their ways after the mark of a broad one. */
const wide = (all) => Object.fromEntries(Object.entries(all).map(([name, [w, h, draw, spots, ways]]) => [name, [w, h, draw, spots, 'wide', ways, true]]));
const FIGURES = { ...require('./figures-nature'), ...require('./figures-things'), ...require('./figures-body'), ...require('./figures-world'), ...wide(require('./figures-scenes')), ...wide(require('./figures-places')), ...wide(require('./figures-made')), ...require('./figures-light') };

// What a title may call them. The first that fits.
const called = later(() => [
  ['gps', 'gps|sat ?nav|satellite navigation|(?:phone|car) knows? where'], ['microwave', 'microwaves?(?: oven)?'], ['lock', '(?:door |pin (?:tumbler )?)?locks? (?:works?|opens?)|(?:door|pin tumbler) locks?|keys? (?:open|turn|work)\\w*'], ['solarhome', 'solar (?:panels?|power|energy)|photovoltaics?'], ['supplychain', 'supply chains?|(?:from )?(?:farm|field) to (?:shop|table|fork|shelf|plate)|bread (?:gets|reaches|comes) to\\w*'], ['hurricane', 'hurricanes?|typhoons?|cyclones?|tropical storms?'],
  ['protein', 'dna to protein|protein (?:synthesis|building)|(?:make|makes|making|build|builds|building) (?:a |of )?proteins?|gene expression|transcription and translation|central dogma|mrna'], ['photosynthesis', 'photosynthesis|plants? (?:make|makes|eat|feed)\\w*'], ['circulation', 'blood circulation|circulatory|circulation of (?:the )?blood|(?:way|round|path|journey) of (?:the )?blood|blood (?:flows|moves|goes)|heart(?=s? (?:works?|pumps?|beats?))'], ['immune', 'immune (?:system|response|cells?|defen[cs]e)|immunity|vaccin\\w*|antibod(?:y|ies)|infections?|body fights?'],
  ['internet', '(?:the )?internet|dns|web ?(?:page|site)s? (?:load|reach|get|find)\\w*|(?:load|find|open|send)\\w* (?:a )?(?:web ?)?(?:page|site)|world wide web|undersea cables?|data packets?'], ['starlife', '(?:life|death|birth|evolution) of (?:a )?stars?|stars? (?:is |are )?(?:born|die|dies|live|lives|form|forms|collapse|explode)\\w*|supernovae?|stellar evolution|neutron stars?'],
  ['neuralnet', 'neural net(?:work)?s?|deep learning|machine learning|perceptrons?|ai learns?'], ['mortgage', 'mortgages?|home loans?|buying (?:a )?(?:house|home)'], ['bill', 'bills? (?:becomes?|into|to) (?:a )?laws?|how (?:a )?laws? (?:is|are|get|gets) made|making (?:a )?laws?|legislative process'], ['chessboard', 'chess(?: \\w+)?'], ['grid', '(?:power|electric(?:al|ity)?) grid|(?:how )?electricity (?:gets|reaches|comes|travels)\\w*(?: \\w+){0,4}|power (?:gets|reaches|comes) (?:to )?\\w+|transmission lines?|transformers?(?! (?:model|network|architecture))'],
  ['dnacopy', '(?:dna|gene|genome) (?:replicat\\w*|copie\\w*|copy\\w*)|replication fork|dna (?:makes|make) (?:a )?cop\\w+'], ['leafsection', 'lea(?:f|ves) (?:section|cross.?section|structure|tissue|layers?)|(?:inside|section of|cross.?section of|layers of|look into|into) (?:a |the )?leaf|stomata|palisade'], ['membrane', '(?:cell|plasma) membranes?|lipid bilayer|membrane transport|osmosis'], ['mitochondrion', 'mitochondri(?:on|a)|powerhouse of the cell'], ['chloroplast', 'chloroplasts?'], ['synapse', 'synaps(?:e|es|is)|neurotransmitters?'], ['nephron', 'nephrons?|kidney filters?'], ['digestion', 'digest(?:ion|ive|s)?(?: \\w+)?|gut|what happens to (?:a |your |the )?(?:meals?|food|lunch|dinner)|(?:way|journey|path) of (?:a |your |the )?(?:meals?|food)'], ['joint', 'knees?|joints?'],
  ['nuclear', 'nuclear (?:power|plants?|reactors?|energy)|power reactors?'], ['motor', '(?:electric )?motors?'], ['circuit', '(?:electric(?:al)? |simple )?circuits?'], ['raindrop', 'rainbows?|rain ?drops?'], ['prism', 'prisms?|dispersion'], ['tides', 'tides?|tidal \\w+'], ['seasons', '(?:the |four |why we have )?seasons'], ['greenhouse', 'greenhouse (?:effect|gas\\w*)|global warming|climate change|(?:earth|planet|world|climate) (?:gets|is getting|getting|warms|heats)(?: \\w+)?'], ['atmosphere', '(?:layers of the )?atmosphere'], ['matter', '(?:three |four )?(?:states?|phases?) of matter|solids?, liquids? and gas(?:es)?'],
  ['watercycle', 'water cycle|hydrologic\\w* cycle'], ['heatpump', 'heat pumps?'], ['windturbine', 'wind (?:turbines?|mills?|power)|windmills?'], ['jetengine', 'jet engines?|turbofans?|turbojets?'], ['plantcell', 'plant cells?'], ['coffeemachine', '(?:coffee|espresso) (?:machines?|makers?)'], ['solarpanel', 'solar (?:panels?|cells?|power)|photovoltaics?'],
  ['solarsystem', 'solar system|(?:the |eight |our )planets'], ['moonphases', '(?:phases? of the moon|moon phases?|lunar phases?)'], ['eclipse', '(?:solar |lunar )?eclipses?'], ['blackhole', 'black holes?'], ['bulb', '(?:light ?)?bulbs?'], ['phone', '(?:smart|cell|mobile ?)?\\s?phones?'], ['computer', 'computers?|pcs?|motherboards?'], ['battery', 'batter(?:y|ies)'],
  ['plates', 'plate tectonics|tectonic plates?|subduction\\w*|plates? collide|plates move'], ['earth', '(?:the )?earth(?:.s)? (?:layers?|core|inside|interior|mantle)|layers? of (?:the )?earth|inside (?:the )?earth'], ['mountain', 'glaciers?|mountains?'], ['volcano', 'volcano(?:es)?|eruptions?'], ['sun', 'the sun|inside the sun|sun.s layers|stars? (?:work|burn|shine)'],
  ['virus', 'virus(?:es)?|coronavirus'], ['bacterium', 'bacteri(?:um|a)'], ['neuron', 'neurons?|nerve cells?'], ['heart', 'hearts?|blood circulation|circulatory'], ['lungs', 'lungs?|respiratory system'], ['kidney', 'kidneys?'], ['brain', 'brains?|(?:how |human )memory(?: works?| forms?)?|memories'], ['skin', 'skin'], ['ear', 'ears?|hearing'], ['eye', 'eyes?|eyeball'], ['tooth', 'tooth|teeth'], ['dna', 'dna|double helix'], ['atom', 'atoms?|atomic structure'],
  ['flower', 'flowers?|blossoms?|rose|tulip'], ['leaf', 'lea(?:f|ves)|photosynthesis'], ['cell', '(?:animal |human |eukaryotic )?cells?'], ['tree', 'trees?'], ['plant', 'plants?'],
  ['wing', 'wings?|planes? fly|airplanes? fly|aerofoils?|airfoils?|aeroplanes? fly|lift on a wing'], ['rocket', 'rockets?'], ['engine', '(?:car |petrol |combustion |four.stroke |internal combustion )?engines?|cylinders?|four.stroke'], ['car', 'cars?'], ['bicycle', 'bicycles?|bikes?'], ['bridge', '(?:suspension )?bridges?'], ['dam', 'dams?|hydro ?(?:electric|power)\\w*'],
  ['castle', 'castles?'], ['pyramid', '(?:great |egyptian )?pyramids?(?! (?:of|scheme))'], ['guitar', 'guitars?'], ['piano', 'pianos?'], ['camera', 'cameras?|dslr'], ['fridge', 'fridges?|refrigerators?'], ['house', '(?:house|home)(?!\\s+office)'],
].map(([name, re]) => [name, new RegExp(`(?<![\\p{L}\\p{N}])(?:${re})(?![\\p{L}\\p{N}])`, 'iu')]));
const PLAN = /\b(?:floor ?plan|layout|room|office|kitchen|bedroom|bathroom|living room|garden|apartment|flat|garage|stage|classroom|studio|workshop|seating|desk setup)\b/i;

/** The one that has the most of these parts, first among what the title says and then among its kin. */
function bestOf(title, labels) {
  const all = candidates(title), own = nameOf(title), score = (n) => new Set(labels.map((l) => placeOf(n, l)?.join()).filter(Boolean)).size - (n === own ? 0 : 0.5) - (groundOf(n) === 'scene' ? 0.6 : 0);
  return all.length ? all.map((n) => [n, score(n)]).sort((a, b) => b[1] - a[1])[0][0] : null;
}
const nameOf = (title) => called().find(([name, re]) => !FIGURES[name][6] && re.test(title || ''))?.[0] || null;
/** All that a title may mean, and what is told in the same breath. */
const KIN = { raindrop: ['prism'], heart: ['circulation'], lungs: ['circulation'], plates: ['earth'], earth: ['plates'], leaf: ['photosynthesis', 'leafsection'], photosynthesis: ['leaf', 'leafsection'], dna: ['protein'], blackhole: ['starlife'], sun: ['starlife'], battery: ['circuit'], virus: ['immune'], bulb: ['circuit'], computer: ['internet'], neuron: ['synapse', 'brain'], synapse: ['neuron'], solarpanel: ['solarhome'], seasons: ['sun'], bulb: ['circuit', 'grid'] };
const candidates = (title) => { const own = called().filter(([, re]) => re.test(title || '')).map(([name]) => name); return [...new Set([...own, ...own.flatMap((n) => KIN[n] || [])])].filter((n) => FIGURES[n]); };
/** The ways that things take through a picture, as lines of points in it. */
const WAYS = require('./figure-ways');
const routesOf = (name) => FIGURES[name]?.[5] || WAYS[name]?.ways || [];
/** Does it have a ground of its own, which may fill the stage? 'scene' when it was made for that. */
const groundOf = (name) => (FIGURES[name]?.[6] ? 'scene' : WAYS[name]?.panel ? 'panel' : null);
const isPlan = (title, spots) => PLAN.test(title || '') && spots.length > 2;

/** @returns { els, w, h, wide } a thing drawn around 0 0, or null */
function figure(scene, name) {
  const own = FIGURES[name];
  if (!own) return null;
  const [w, h, draw, , wide] = own, p = new Paint(scene);
  draw(p);
  return { els: p.els, w, h, wide: !!wide };
}

/** A thing that has no figure of its own: its small picture, so large that places on it are places on the thing. */
function large(scene, sign) {
  const t = scene.theme;
  return { w: 330, h: 330, wide: false, els: [{ t: 'circle', x: 0, y: 0, r: 162, fill: t.tint(0, 0.8) }, { t: 'circle', x: 0, y: 0, r: 138, fill: t.tint(0, 1.5) }, ...(sign ? [drawPic(scene, sign, 0, 0, 236, { hue: t.colour(0) })] : [])] };
}

const spots = new Map();
/** @param story it is told in the picture, where a phone may stand for the bulb  @returns the place of a part on the picture, in percent of its box, or null; for a small round thing its radius as well, so that a line stops at its rim */
function placeOf(name, label, story = false) {
  const own = FIGURES[name];
  if (!own) return null;
  if (story && WAYS[name]?.more) {
    const low = String(label).toLowerCase(), hit = Object.entries(WAYS[name].more).find(([re]) => new RegExp(`\\b(?:${re})`, 'i').test(low))?.[1];
    if (hit) return [((hit[0] + own[0] / 2) / own[0]) * 100, ((hit[1] + own[1] / 2) / own[1]) * 100];
  }
  if (!spots.has(name)) spots.set(name, Object.entries(own[3]).map(([re, at]) => [new RegExp(re, 'i'), at]));
  const low = String(label).toLowerCase(), hit = spots.get(name).find(([re]) => re.test(low));
  return hit ? [((hit[1][0] + own[0] / 2) / own[0]) * 100, ((hit[1][1] + own[1] / 2) / own[1]) * 100, ...(hit[1][2] ? [(hit[1][2] / own[0]) * 100] : [])] : null;
}

/** Living things have no corners in their ways. */
const softOf = (name) => !/^(?:heatpump|coffeemachine|battery|circuit|fridge|nuclear)$/.test(name);

module.exports = { softOf, figure, large, nameOf, bestOf, candidates, routesOf, groundOf, isPlan, placeOf, FIGURES };
