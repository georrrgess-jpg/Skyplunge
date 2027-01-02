'use strict';
// How English is written in seven countries. Word lists with their endings, not rules for endings: "size", "prize",
// "advertise" and "promise" must never change. A row says the word of each country; `from` are the ones whose
// word has one sense only, so that it can be changed without looking at the sentence. What depends on the sense is in OPEN.
//
// us, gb and whoever differs from gb. Canada writes colour and centre, but organize, and has most words of the US.
const KEYS = ['us', 'gb', 'ca', 'au', 'nz', 'ie', 'in'];
const rows = []; // { kind: 'spelling' | 'word', us, gb, ca, …, sure: [forms that may be changed] }

/** @param also what ca, au, nz, ie, in write, when it is not that of gb. `one` names forms that say something else as well, so they are never changed. */
function row(kind, us, gb, also = {}, one = '') {
  const r = { kind, us, gb };
  for (const k of KEYS.slice(2)) r[k] = also[k] ? (also[k] === 'us' ? us : also[k]) : gb;
  // What only one of the smaller five says ("footpath", "buggy", "PIN code") mostly means something else in the others.
  r.never = new Set([...one.split(',').filter(Boolean), ...(kind === 'word' ? KEYS.slice(2).map((k) => r[k]).filter((w) => w !== us && w !== gb && !CLEAR.test(w)) : [])]);
  rows.push(r);
}
const CLEAR = /^(?:postal codes?|capsicums?|washrooms?|driver['’]s licences?|driver licences?|licence plates?|fairy floss|labour unions?|movie theatres?|brinjals?)$/;
const list = (s) => s.trim().split(/\s+/);
const US_TOO = { ca: 'us' };

// -or, -our: each with the endings that keep the u; "humorous", "vigorous", "honorary", "laborious" have none anywhere.
const S = ['', 's'], DOES = ['', 's', 'ed', 'ing'];
const OUR = {
  color: [...DOES, 'ful', 'fully', 'less', 'ant_', 'ings', 'ist', 'ists', 'way', 'ways', 'blind', 'fast', 'eds'], discolor: DOES, multicolor: ['ed'], watercolor: S, technicolor: [''], recolor: DOES,
  favor: [...DOES, 'able', 'ably', 'ite', 'ites', 'itism'], disfavor: ['', 'ed'], unfavor: ['able', 'ably'], flavor: [...DOES, 'ful', 'less', 'some', 'ings'], honor: [...DOES, 'able', 'ably'], dishonor: [...DOES, 'able', 'ably'], humor: [...DOES, 'less'],
  labor: [...DOES, 'er', 'ers'], belabor: DOES, neighbor: [...S, 'ing', 'ly', 'hood', 'hoods'], harbor: [...DOES, 'side'], rumor: [...S, 'ed'], vapor: S, vigor: [''], odor: [...S, 'less'], savor: [...DOES, 'y', 'ies'], unsavor: ['y'], parlor: S, rigor: S, splendor: S, tumor: S, valor: [''],
  armor: [...S, 'ed', 'y', 'er'], behavior: [...S, 'al', 'ally', 'ism', 'ist', 'ists'], misbehavior: [''], candor: [''], clamor: DOES, endeavor: DOES, fervor: [''], demeanor: [''], misdemeanor: S, arbor: S, ardor: [''], enamor: ['ed'], succor: [''], rancor: [''], savior: S,
};
for (const [word, ends] of Object.entries(OUR)) for (const e of ends) if (!/_/.test(e)) row('spelling', word + e, `${word.replace(/or$/, 'our')}${e}`);
row('spelling', 'glamor', 'glamour', {}, 'glamour'); // the u is usual in America too

// -er, -re
for (const w of list('center theater liter fiber caliber luster somber meager specter saber scepter sepulcher kilometer centimeter millimeter milliliter goiter epicenter miter amphitheater deciliter')) {
  const g = `${w.slice(0, -2)}re`;
  row('spelling', w, g);
  if (!/somber|meager|luster|ocher/.test(w)) row('spelling', `${w}s`, `${g}s`);
}
for (const [u, g] of [['centered', 'centred'], ['centering', 'centring'], ['centerpiece', 'centrepiece'], ['centerpieces', 'centrepieces'], ['centerfold', 'centrefold'], ['fiberglass', 'fibreglass'], ['fiberboard', 'fibreboard'], ['theatergoer', 'theatregoer'], ['theatergoers', 'theatregoers'], ['lackluster', 'lacklustre'], ['meagerly', 'meagrely'], ['somberly', 'sombrely']]) row('spelling', u, g);
for (const [u, g] of [['maneuver', 'manoeuvre'], ['maneuvers', 'manoeuvres'], ['maneuvered', 'manoeuvred'], ['maneuvering', 'manoeuvring'], ['maneuverable', 'manoeuvrable'], ['maneuverability', 'manoeuvrability']]) row('spelling', u, g);

// -ize, -ise: z is right in Britain too, so it tells nothing there by itself; see `loose` in dialects.js.
const Z = list(`accessor actual aggrandi agon alphabet amort anesthet anonym antagon apolog appet author bapt brutal burglar canon capital caramel carbon categor central character
 civil collectiv colon color commercial compartmental computer conceptual contextual critic crystal custom decentral decriminal dehuman demilitar democrat demon demoral deodor deput destabil digit dramat econom emphas empath energ epitom equal etern eulog evangel external familiar fantas fertil final formal fossil galvan general glamor global harmon hospital hybrid digital winter tender human hypnot hypothes ideal idol immobil immortal immun incentiv individual industrial initial institutional internal international italic jeopard legal legitim liberal local lion magnet marginal material maxim mechan memor mesmer minim mobil modern monet monopol moral motor national natural neutral normal notar optim organ ostrac oxid particular pasteur patron penal personal philosoph plagiar polar popular pressur privat professional pulver priorit random rational real recogn reorgan revital revolution romantic sanit satir scandal scrutin sensational serial sexual social special stabil standard steril stigmat subsid summar symbol sympath synchron synthes system tantal tempor terror theor tranquil traumat trivial tyrann union urban util vandal vapor verbal victim visual vital vocal vulcan weapon western woman disorgan mischaracter overemphas underutil mathemat computer desensit sensit`);
const Z_ENDS = ['e', 'es', 'ed', 'ing', 'er', 'ers', 'ation', 'ations', 'ational', 'able'];
const ize = [];
const noun = new Set(list('organizer organizers organizational fertilizer fertilizers tranquilizer tranquilizers moisturizer moisturizers sanitizer sanitizers equalizer equalizers stabilizer stabilizers appetizer appetizers sympathizer sympathizers modernizer popularizer womanizer synthesizer synthesizers digitizer optimizer optimizers energizer pressurizer criticizer visualizer customizer summarizer organizable recognizable customizable memorizable realizable utilizable localizable'));
for (const stem of new Set([...Z, 'moistur', 'item', 'jeopard', 'cannibal'])) {
  for (const e of Z_ENDS) {
    const us = `${stem}iz${e}`;
    if (/^(?:er|ers|able|ational)$/.test(e) && !noun.has(us)) continue;
    if (/^ations?$/.test(e) && /^(?:apolog|sympath|empath|recogn|critic|emphas|scrutin|memor|agon|jeopard|plagiar|evangel|satir|hypothes|philosoph|theor|synthes|tyrann|bapt|advert)$/.test(stem)) continue;
    const gb = us.replace(/iz(?=e|i|a)/g, (z, i) => (i === stem.length ? 'is' : z));
    ize.push(us);
    row('spelling', us, stem === 'color' ? gb.replace('color', 'colour') : stem === 'anesthet' ? gb.replace('anesthet', 'anaesthet') : gb, { ca: stem === 'color' ? us.replace('color', 'colour') : us });
  }
}
row('spelling', 'unorganized', 'unorganised', US_TOO); row('spelling', 'unrecognized', 'unrecognised', US_TOO); row('spelling', 'unrecognizable', 'unrecognisable', US_TOO); row('spelling', 'unauthorized', 'unauthorised', US_TOO); row('spelling', 'uncivilized', 'uncivilised', US_TOO); row('spelling', 'uncategorized', 'uncategorised', US_TOO); row('spelling', 'unrealized', 'unrealised', US_TOO);
ize.push('unorganized', 'unrecognized', 'unrecognizable', 'unauthorized', 'uncivilized', 'uncategorized', 'unrealized');
for (const w of list('analyz paralyz catalyz breathalyz electrolyz psychoanalyz')) for (const e of ['e', 'es', 'ed', 'ing', 'er', 'ers']) {
  if (/^(?:er|ers)$/.test(e) && !/^(?:analyz|breathalyz)$/.test(w)) continue;
  row('spelling', w + e, `${w.slice(0, -1)}s${e}`, US_TOO, e === 'es' ? `${w.slice(0, -1)}ses` : ''); // "the analyses" are several of them everywhere
}

// One l or two
for (const w of list('travel cancel label model signal counsel fuel marvel channel quarrel tunnel duel dial pedal shovel spiral unravel yodel rival libel funnel gravel bevel chisel enamel grovel shrivel snivel swivel towel snorkel refuel remodel mislabel relabel initial pencil total equal panel level jewel stencil victual')) {
  for (const e of ['ed', 'ing']) row('spelling', w + e, `${w}l${e}`);
  if (/^(?:travel|label|model|signal|counsel|tunnel|shovel|level|jewel|quarrel|duel)$/.test(w)) for (const e of ['er', 'ers']) row('spelling', w + e, `${w}l${e}`);
}
for (const [u, g] of Object.entries({ marvelous: 'marvellous', marvelously: 'marvellously', woolen: 'woollen', woolens: 'woollens', counselor: 'counsellor', counselors: 'counsellors', jewelry: 'jewellery', enrollment: 'enrolment', enrollments: 'enrolments', enroll: 'enrol', enrolls: 'enrols', fulfill: 'fulfil', fulfills: 'fulfils', fulfillment: 'fulfilment', installment: 'instalment', installments: 'instalments', skillful: 'skilful', skillfully: 'skilfully', willful: 'wilful', willfully: 'wilfully', distill: 'distil', distills: 'distils', instill: 'instil', instills: 'instils', appall: 'appal', enthrall: 'enthral', dialed: 'dialled' })) row('spelling', u, g, /^fulfill/.test(u) ? US_TOO : {});
for (const [u, g] of [['worshiped', 'worshipped'], ['worshiping', 'worshipping'], ['worshiper', 'worshipper'], ['worshipers', 'worshippers'], ['kidnaped', 'kidnapped'], ['kidnaper', 'kidnapper']]) row('spelling', u, g);

// -ense, -og and the Greek ones
for (const [u, g] of [['defense', 'defence'], ['defenses', 'defences'], ['defenseless', 'defenceless'], ['offense', 'offence'], ['offenses', 'offences'], ['pretense', 'pretence'], ['pretenses', 'pretences'], ['self-defense', 'self-defence']]) row('spelling', u, g);
for (const [u, g] of [['catalog', 'catalogue'], ['catalogs', 'catalogues'], ['cataloged', 'catalogued'], ['cataloging', 'cataloguing'], ['analog', 'analogue'], ['monolog', 'monologue'], ['epilog', 'epilogue'], ['travelog', 'travelogue']]) row('spelling', u, g, {}, /^(?:mono|epi)logue$/.test(g) ? g : '');
for (const [u, g] of Object.entries({ anesthesia: 'anaesthesia', anesthetic: 'anaesthetic', anesthetics: 'anaesthetics', anesthesiologist: 'anaesthetist', anesthetist: 'anaesthetist', anemia: 'anaemia', anemic: 'anaemic', leukemia: 'leukaemia', hemoglobin: 'haemoglobin', hemorrhage: 'haemorrhage', hemorrhages: 'haemorrhages', hemorrhoids: 'haemorrhoids', hemophilia: 'haemophilia', pediatric: 'paediatric', pediatrics: 'paediatrics', pediatrician: 'paediatrician', pediatricians: 'paediatricians', orthopedic: 'orthopaedic', orthopedics: 'orthopaedics', gynecology: 'gynaecology', gynecologist: 'gynaecologist', estrogen: 'oestrogen', esophagus: 'oesophagus', diarrhea: 'diarrhoea', feces: 'faeces', fecal: 'faecal', edema: 'oedema', celiac: 'coeliac', paleontology: 'palaeontology', paleontologist: 'palaeontologist', archeology: 'archaeology', archeologist: 'archaeologist', archeologists: 'archaeologists', archeological: 'archaeological', esthetic: 'aesthetic', esthetics: 'aesthetics', toxemia: 'toxaemia', ischemia: 'ischaemia', uremia: 'uraemia', bacteremia: 'bacteraemia', cesarean: 'caesarean' })) row('spelling', u, g, /^(?:archeo|esthet)/.test(u) ? {} : US_TOO, /^(?:aes|archa)/.test(g) ? g : '');

// The rest of the spelling
for (const [u, g, also] of [
  ['gray', 'grey'], ['grays', 'greys'], ['grayish', 'greyish'], ['grayer', 'greyer'], ['graying', 'greying'], ['grayscale', 'greyscale'], ['jewelry', 'jewellery'], ['pajamas', 'pyjamas'], ['pajama', 'pyjama'], ['mustache', 'moustache'], ['mustaches', 'moustaches'],
  ['plow', 'plough', US_TOO], ['plows', 'ploughs', US_TOO], ['plowed', 'ploughed', US_TOO], ['plowing', 'ploughing', US_TOO], ['mold', 'mould'], ['molds', 'moulds'], ['molded', 'moulded'], ['molding', 'moulding'], ['moldy', 'mouldy'], ['molt', 'moult'], ['molting', 'moulting'], ['smolder', 'smoulder'], ['smoldering', 'smouldering'], ['smoldered', 'smouldered'],
  ['skeptic', 'sceptic', US_TOO], ['skeptics', 'sceptics', US_TOO], ['skeptical', 'sceptical', US_TOO], ['skeptically', 'sceptically', US_TOO], ['skepticism', 'scepticism', US_TOO], ['sulfur', 'sulphur'], ['sulfuric', 'sulphuric'], ['aluminum', 'aluminium', US_TOO], ['airplane', 'aeroplane', US_TOO], ['airplanes', 'aeroplanes', US_TOO],
  ['cozy', 'cosy', US_TOO], ['cozier', 'cosier', US_TOO], ['coziest', 'cosiest', US_TOO], ['coziness', 'cosiness', US_TOO], ['licorice', 'liquorice'], ['artifact', 'artefact', US_TOO], ['artifacts', 'artefacts', US_TOO], ['aging', 'ageing', US_TOO], ['checkbook', 'chequebook'], ['checkbooks', 'chequebooks'], ['checkered', 'chequered'],
  ['donut', 'doughnut', US_TOO], ['donuts', 'doughnuts', US_TOO], ['likable', 'likeable'], ['sizable', 'sizeable', US_TOO], ['livable', 'liveable'], 
  ['snowplow', 'snowplough', US_TOO], ['snowplows', 'snowploughs', US_TOO], ['mom', 'mum', { ca: 'us', ie: 'mum' }], ['moms', 'mums', US_TOO], ['mommy', 'mummy', US_TOO], ['mommies', 'mummies', US_TOO], ['math', 'maths', US_TOO],
]) row('spelling', u, g, also || {}, /^(?:mumm(?:y|ies)|doughnuts?|li[kv]eable|sizeable|artefacts?)$/.test(g) ? g : ''); // these are in use in America too, or say something else there

// Words: one to one in every sense. `one`: forms that say something else as well in the other country, so they are not changed back.
const W = (us, gb, also = {}, one = '') => row('word', us, gb, also, one);
const plural = (us, gb, also = {}, one = '') => {
  const s = (w) => (/(?:s|x|ch|sh)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`), many = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === 'us' ? 'us' : s(v)]));
  W(us, gb, also, one);
  W(s(us), s(gb), many(also), one && one.split(',').map(s).join(','));
};
plural('apartment', 'flat', { ca: 'us', au: 'us', nz: 'us', ie: 'us' }, 'flat');
plural('apartment building', 'block of flats', { ca: 'us', au: 'us', nz: 'us', ie: 'us' });
W('apartment buildings', 'blocks of flats', { ca: 'us', au: 'us', nz: 'us', ie: 'us' });
plural('sidewalk', 'pavement', { ca: 'us', au: 'footpath', nz: 'footpath', ie: 'footpath', in: 'footpath' }, 'pavement');
plural('zip code', 'postcode', { ca: 'postal code', in: 'PIN code' });
plural('cell phone', 'mobile phone', { ca: 'us' }); plural('cellphone', 'mobile phone', { ca: 'cell phone' });
plural('elevator', 'lift', { ca: 'us' }, 'lift');
plural('gas station', 'petrol station', { ca: 'us', in: 'petrol pump' });
W('gasoline', 'petrol', { ca: 'us' });
plural('flashlight', 'torch', { ca: 'us' }, 'torch');
plural('eggplant', 'aubergine', { ca: 'us', au: 'us', nz: 'us', in: 'brinjal' });
plural('zucchini', 'courgette', { ca: 'us', au: 'us' });
W('cilantro', 'coriander', { ca: 'us' }, 'coriander'); W('arugula', 'rocket', { ca: 'us' }, 'rocket');
plural('diaper', 'nappy', { ca: 'us' });
plural('faucet', 'tap', { ca: 'us' }, 'tap');
plural('parking lot', 'car park', { ca: 'us' }); plural('parking garage', 'multi-storey car park', { ca: 'parkade' });
plural('license plate', 'number plate', { ca: 'licence plate' }); plural('windshield', 'windscreen', { ca: 'us' });
plural('driver’s license', 'driving licence', { ca: 'driver’s licence', au: 'driver’s licence', nz: 'driver licence' }); plural("driver's license", 'driving licence', { ca: "driver's licence", au: "driver's licence", nz: 'driver licence' });
plural('crosswalk', 'pedestrian crossing', { ca: 'us' }); plural('stroller', 'pushchair', { ca: 'us', au: 'pram', ie: 'buggy' });
plural('movie theater', 'cinema', { ca: 'movie theatre' }, 'cinema'); plural('railroad', 'railway', {}, 'railway'); plural('trash can', 'bin', { ca: 'garbage can' }, 'bin'); plural('garbage can', 'bin', { ca: 'us' }, 'bin'); plural('garbage truck', 'bin lorry', { ca: 'us', au: 'garbage truck', nz: 'rubbish truck' });
plural('restroom', 'toilet', { ca: 'washroom' }, 'toilet'); plural('drugstore', 'chemist', { ca: 'pharmacy', ie: 'pharmacy' }, 'chemist,pharmacy'); plural('thumbtack', 'drawing pin', { ca: 'us' });
W('soccer', 'football', { ca: 'us', au: 'us', nz: 'us', ie: 'us' }, 'football'); plural('realtor', 'estate agent', { ca: 'us' }); plural('real estate agent', 'estate agent', { ca: 'us', au: 'us', nz: 'us' });
plural('bell pepper', 'pepper', { ca: 'us', au: 'capsicum', nz: 'capsicum', in: 'capsicum' }, 'pepper'); W('ground beef', 'minced beef', { ca: 'us' }); W('powdered sugar', 'icing sugar'); W('confectioners’ sugar', 'icing sugar'); W('all-purpose flour', 'plain flour', { ca: 'us' }); W('baking soda', 'bicarbonate of soda', { ca: 'us', nz: 'us', ie: 'bread soda', in: 'us' });
W('cotton candy', 'candyfloss', { ca: 'us', au: 'fairy floss' }); plural('popsicle', 'ice lolly', { ca: 'us', au: 'icy pole', nz: 'ice block' }); W('counterclockwise', 'anticlockwise'); plural('traffic circle', 'roundabout', {}, 'roundabout'); plural('station wagon', 'estate car', { ca: 'us', au: 'us', nz: 'us' }); plural('turn signal', 'indicator', { ca: 'us' }, 'indicator');
plural('tractor-trailer', 'articulated lorry', { ca: 'us', au: 'semi-trailer' }); plural('overpass', 'flyover', { ca: 'us', au: 'us', nz: 'us' }, 'flyover'); plural('labor union', 'trade union', { ca: 'labour union' }); plural('elementary school', 'primary school', { ca: 'us' }); plural('pacifier', 'dummy', { ca: 'us', ie: 'soother', in: 'soother' }, 'dummy'); plural('bachelor party', 'stag party', { ca: 'us', au: 'bucks party' }); plural('bachelorette party', 'hen party', { ca: 'us', au: 'hens party' });
W('takeout', 'takeaway', { ca: 'us' }, 'takeaway'); W('normalcy', 'normality', {}, 'normality'); W('burglarized', 'burgled', { ca: 'us' }); W('gotten', 'got', { ca: 'us' }, 'got'); W('movie star', 'film star', { ca: 'us', au: 'us', nz: 'us' }); W('sneakers', 'trainers', { ca: 'us', au: 'runners' }, 'trainers'); W('vacation', 'holiday', { ca: 'us' }, 'holiday,holidays'); W('vacations', 'holidays', { ca: 'us' }, 'holidays');
W('on the weekend', 'at the weekend', { ca: 'us', au: 'us', nz: 'us', in: 'us' }); W('on weekends', 'at weekends', { ca: 'us', au: 'us', nz: 'us', in: 'us' }); W('different than', 'different from', {}, 'different from'); W('afterward', 'afterwards'); W('anyplace', 'anywhere', {}, 'anywhere'); W('someplace', 'somewhere', { ca: 'us' }, 'somewhere');
// Only from there: words of Britain that the others have another for.
plural('baby carriage', 'pram', { ca: 'us' }); plural('fire truck', 'fire engine', { ca: 'us', au: 'us', nz: 'us' }, 'fire engine');
const BACK = [['whilst', 'while'], ['amongst', 'among'], ['lorry', 'truck'], ['lorries', 'trucks'], ['motorway', 'highway'], ['motorways', 'highways'], ['dustbin', 'trash can'], ['dustbins', 'trash cans'], ['fortnight', 'two weeks'], ['biro', 'ballpoint pen'], ['zebra crossing', 'crosswalk'], ['fizzy drink', 'soda'], ['fizzy drinks', 'sodas'], ['washing-up liquid', 'dish soap'], ['skirting board', 'baseboard'], ['skirting boards', 'baseboards'], ['dressing gown', 'bathrobe'], ['holidaymaker', 'vacationer'], ['holidaymakers', 'vacationers'], ['maths', 'math'], ['learnt', 'learned'], ['spelt', 'spelled'], ['dreamt', 'dreamed'], ['anti-clockwise', 'counterclockwise'], ['programme', 'program'], ['programmes', 'programs'], ['cheque', 'check'], ['cheques', 'checks'], ['tyre', 'tire'], ['tyres', 'tires'], ['kerb', 'curb'], ['kerbs', 'curbs'], ['storey', 'story'], ['storeys', 'stories'], ['aeroplane', 'airplane'], ['gaol', 'jail'], ['pay rise', 'raise'], ['bank holiday', 'public holiday'], ['practise', 'practice'], ['practises', 'practices'], ['practised', 'practiced'], ['practising', 'practicing'], ['licence', 'license'], ['licences', 'licenses'], ['metre', 'meter'], ['metres', 'meters'], ['draught', 'draft'], ['draughts', 'drafts'], ['draughty', 'drafty']];
/** Where the word of Britain is the usual one as well. */
const STAYS = { whilst: 'au nz ie in', amongst: 'au nz ie in ca', lorry: 'ie in', lorries: 'ie in', motorway: 'nz ie au', motorways: 'nz ie au', dustbin: 'ie in', dustbins: 'ie in', fortnight: 'au nz ie in', biro: 'ie', 'zebra crossing': 'au nz ie in', 'fizzy drink': 'nz ie in au', 'fizzy drinks': 'nz ie in au', 'washing-up liquid': 'ie in au nz', 'skirting board': 'au nz ie in', 'skirting boards': 'au nz ie in', 'dressing gown': 'au nz ie in', holidaymaker: 'au nz ie in', holidaymakers: 'au nz ie in', maths: 'au nz ie in', learnt: 'au nz ie in ca', spelt: 'au nz ie in ca', dreamt: 'au nz ie in ca', 'anti-clockwise': 'au nz ie in', programme: 'nz ie in', programmes: 'nz ie in', cheque: 'au nz ie in ca', cheques: 'au nz ie in ca', tyre: 'au nz ie in', tyres: 'au nz ie in', kerb: 'au nz ie in', kerbs: 'au nz ie in', storey: 'au nz ie in ca', storeys: 'au nz ie in ca', aeroplane: 'au nz ie in', gaol: 'au ie', 'pay rise': 'au nz ie in', 'bank holiday': 'ie in', practise: 'au nz ie in ca', practises: 'au nz ie in ca', practised: 'au nz ie in ca', practising: 'au nz ie in ca', licence: 'au nz ie in ca', licences: 'au nz ie in ca', metre: 'au nz ie in ca', metres: 'au nz ie in ca', draught: 'au nz ie in', draughts: 'au nz ie in', draughty: 'au nz ie in ca' };
const SPELLS = new Set(['programme', 'programmes', 'cheque', 'cheques', 'tyre', 'tyres', 'kerb', 'kerbs', 'storey', 'storeys', 'aeroplane', 'gaol', 'practise', 'practises', 'practised', 'practising', 'licence', 'licences', 'metre', 'metres', 'draught', 'draughts', 'draughty', 'maths', 'learnt', 'spelt', 'dreamt', 'whilst', 'amongst', 'anti-clockwise']);
for (const [gb, us] of BACK) {
  const has = new Set((STAYS[gb] || '').split(' ')), r = { kind: SPELLS.has(gb) ? 'spelling' : 'word', gb, us, back: true, never: new Set(/^practi[cs](?:ed|ing)$/.test(us) ? [] : [us]) };
  for (const k of KEYS.slice(2)) r[k] = has.has(k) ? gb : us;
  rows.push(r);
}

/**
 * What depends on the sense, by country of arrival (`to`): named with its place for somebody who can read the sentence.
 * Three patterns take most of them off that list, as each costs a request: `if`, the words beside it settle that it is the
 * other spelling, and it is changed here; `no`, they settle that it stays; `only`, it is not even looked at without these.
 */
const MONEY = /\b(?:cash|cashed|cashing|deposit|deposited|blank|bounced|pay(?:ing)? by|paid by) (?:a |the |my |his |her |your |our )?checks?\b|\bchecks?\b(?= (?:for [$£€\d]|payable|bounced|cleared|made out))/gi;
const A_CHECK = /\b(?:a|an|the|my|your|his|her|our|their|by|that|this|personal|blank|cash|cashed|deposit|write|wrote|old) checks?\b(?! (?:of|on|if|whether|that|in|up|out|list|box|mark|engine|for (?:errors|mistakes|typos|updates)|the|every|all|your|my|it|with)\b)|\bchecks? (?:for [$£€\d]|payable|bounced|cleared|made out)/gi;
const WHEEL = /\b(?:flat|spare|winter|car|bike|bicycle|rear|front|snow|summer|new|worn|truck|tractor|burst|punctured|old|four|two) tires?\b|\btires? (?:pressure|treads?|tracks?|marks?|swing|shops?|change|changed|blew|burst)\b|\bchang(?:e|ed|ing) (?:a|the) tires?\b/gi;
const WEARY = /\b(?:never|you|will|would|quickly|to|not|don't|soon|easily|i|we|they|he|she|it|that|work|walking) tires?\b|\btires? (?:of|out|me|you|him|her|us|them|easily|quickly|soon)\b/gi;
const FLOORS = /\b(?:\d+|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|single|multi|one)[- ]stor(?:y|ies)\b(?= (?:building|house|home|block|tower|structure|apartment|office|hotel|garage|brick))|\b(?:two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|\d+) stories\b(?= (?:high|tall|up|down|above|below))/gi;
const TO_DO = /\b(?:to|must|should|can|could|will|would|may|might|let's|please|i|we|you|they|don't|not) practice\b(?! (?:is|was|are|were|has|of|in which|shows?|made|makes|area|room|session|test|exam))/gi;
const A_HABIT = /\b(?:a|an|the|in|of|my|your|his|her|our|their|its|best|good|bad|common|general|medical|private|legal|law|daily|weekly|some|more|this|that|these|those|many|such|choir|band|football|soccer|piano|is|into|for|with|by|from|at|after|before|standard|current|regular|teaching|clinical|group|dental|much|any|no|enough|target|business|new) practices?\b|\bpractices? (?:is|was|are|were|has|of|makes|made|room|session|test|exam|area|and)\b/gi;
const PERMIT = /\b(?:a|an|the|my|your|his|her|our|their|this|that|no|valid|software|business|fishing|driver's|driver’s|driving|marriage|gun|liquor|open[- ]source|under|without|site|user|free|commercial|trade|export|professional|temporary|new|annual|team) licenses?\b(?! (?:the|a|it|them|this|out)\b)|\blicenses?\b(?= (?:fees?|agreements?|keys?|holders?|numbers?|terms|plates?|expires?|expired|was|is|has|for|from)\b)/gi;
const TO_PERMIT = /\b(?:to|can|could|will|would|may|must|i|we|they|you) licenses?\b/gi;
const LONG = /(?:\b(?:\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|fifty|hundred|thousand|few|several|many|square|cubic|half a|per) )meters?\b|\bmeters?\b(?= (?:long|wide|high|tall|deep|away|apart|above|below)\b)/gi;
const COUNTS = /\b(?:parking|gas|water|electric(?:ity)?|smart|light|power|energy|taxi|sound|exposure|flow|heat|the) meters?\b|\bmeters? (?:reading|maid|box|reader|is running|was running)\b/gi;
const ON_TV = /\b(?:tv|television|radio|theater|theatre|concert|training|exchange|space|nuclear|exercise|education|school|degree|rehabilitation|loyalty|support|outreach|mentoring|government|research|pilot|apprenticeship|graduate|conference|cultural|festival|youth|volunteer|wellness|relief|aid|housing|vaccination|fitness|summer|arts) programs?\b|\bprograms? (?:of (?:events|study|activities|reform)|for (?:young|children|adults|students|women|men|the (?:unemployed|homeless)))\b/gi;
const SOFTWARE = /\b(?:computer|software|antivirus|drawing|editing|desktop|windows|free|python|other|new|old|install(?:ed)?(?: the| a| this)?|run(?:s|ning)?(?: the| a| this| your)?|open(?:ed|s)?(?: the| a| this)?|clos(?:e|ed|ing)(?: the| a| this| all)?|start(?:ed|ing)?(?: the| a| this)?) programs?\b|\bprograms? (?:code|files?|crash(?:es|ed)?|window|version|update|bugs?|runs|starts)\b|\bprograms? (?:a|the) (?:computer|robot|machine)\b/gi;
const AIR = /\b(?:cold|cool|icy|slight|nasty) drafts?\b(?! (?:of|for|version))|\bdrafts? (?:from (?:the|under|a) (?:window|door|chimney|windows|doors)|under the door)\b/gi;
const EDGE = /\b(?:the|a|at|on|off|over|against|onto|street|sidewalk|high) curbs?\b(?! (?:on|to|for|in|against) )/gi;
const UK = 'gb au nz ie in';
/** Where only one sense is left: a flat that somebody is in, a pavement that they walk on. */
const HOME = {
  flat: /\b(?:the|my|our|your|his|her|their|this) flat(?= (?:is|was|has|had|in|near|next|above|below|upstairs|for|on the (?:\w+ )?floor)\b|[.,;!?])|\ba flat(?= (?:with|in|near|above|to rent|for rent|on the (?:\w+ )?floor)\b)|\b(?:rent|rented|share|shared|bought|buy|sold|sell|bedroom) (?:a |the )?flat\b/gi,
  flats: /\b(?:rent|new|these|those|two|three|four|council|luxury) flats\b/gi,
  pavement: /\b(?:walk|stay|stand|stood|sit|sat|cycle|cycling|park|parked|wait|waited)\w* (?:\w+ )?on the pavement\b/gi,
  jumper: /\b(?:wore|wear|wears|wearing|knit|knitted|woolly|woollen|wool|warm|christmas) (?:a |the |her |his |my |an )?(?:\w+ )?jumper\b/gi,
};
const OPEN = [
  { us: 'sweater', gb: 'jumper', to: UK, word: true, hint: 'maybe “jumper”', if: /\b(?:wore|wear|wears|wearing|knit|knitted|woolly|woollen|wool|warm) (?:a |the |her |his |my )?(?:\w+ )?sweater\b/gi },
  { us: 'check', gb: 'cheque', to: `${UK} ca`, hint: '“cheque” when it is paid with', if: MONEY, only: A_CHECK }, { us: 'checks', gb: 'cheques', to: `${UK} ca`, hint: '“cheques” when they are paid with', if: MONEY, only: A_CHECK },
  { us: 'tire', gb: 'tyre', to: UK, hint: '“tyre” on a wheel', if: WHEEL, no: WEARY }, { us: 'tires', gb: 'tyres', to: UK, hint: '“tyres” on wheels', if: WHEEL, no: WEARY },
  { us: 'story', gb: 'storey', to: `${UK} ca`, hint: '“storey” when it is a floor', if: FLOORS, only: FLOORS }, { us: 'stories', gb: 'storeys', to: `${UK} ca`, hint: '“storeys” when they are floors', if: FLOORS, only: FLOORS },
  { us: 'practice', gb: 'practise', to: `${UK} ca`, hint: '“practise” as a verb', if: TO_DO, no: A_HABIT }, { us: 'practices', gb: 'practises', to: `${UK} ca`, hint: '“practises” as a verb', if: /\b(?:he|she|who) practices\b/gi, no: A_HABIT },
  { us: 'license', gb: 'licence', to: `${UK} ca`, hint: '“licence” as a noun', if: PERMIT, no: TO_PERMIT }, { us: 'licenses', gb: 'licences', to: `${UK} ca`, hint: '“licences” as a noun', if: PERMIT, no: TO_PERMIT },
  { us: 'meter', gb: 'metre', to: `${UK} ca`, hint: '“metre” as a length', if: LONG, no: COUNTS }, { us: 'meters', gb: 'metres', to: `${UK} ca`, hint: '“metres” as a length', if: LONG, no: COUNTS },
  { us: 'program', gb: 'programme', to: 'gb nz ie in', hint: '“programme” unless it is software', if: ON_TV, no: SOFTWARE }, { us: 'programs', gb: 'programmes', to: 'gb nz ie in', hint: '“programmes” unless they are software', if: ON_TV, no: SOFTWARE },
  { us: 'draft', gb: 'draught', to: UK, hint: '“draught” of air or beer', if: AIR, only: AIR }, { us: 'curb', gb: 'kerb', to: UK, hint: '“kerb” beside a road', if: EDGE, only: EDGE }, { us: 'curbs', gb: 'kerbs', to: UK, hint: '“kerbs” beside a road', if: EDGE, only: EDGE },
  ...[['pants', 'trousers'], ['chips', 'crisps'], ['french fries', 'chips'], ['fries', 'chips'], ['cookie', 'biscuit', /\b(?:chocolate chip|oatmeal|baked?|sugar|homemade|eat|ate) cookies?\b/gi], ['cookies', 'biscuits'], ['candy', 'sweets'], ['first floor', 'ground floor'], ['closet', 'wardrobe'], ['trash', 'rubbish'], ['garbage', 'rubbish'], ['freeway', 'motorway'], ['fall', 'autumn', /\b(?:in|this|last|next|every|early|late|since) (?:the )?fall\b(?! (?:of|from|in|by))/gi], ['mailbox', 'letterbox'], ['subway', 'underground'], ['line', 'queue', /\b(?:stand|stood|standing|wait|waited|waiting) in line\b/gi], ['band-aid', 'plaster'], ['cell', 'mobile', /\b(?:my|your|his|her|on the) cell\b(?! (?:phone|membrane|wall|division))/gi]]
    .map(([us, gb, only]) => ({ us, gb, to: 'gb', word: true, hint: `maybe “${gb}”`, ...(only ? { only } : {}) })),
  ...[['flat', 'apartment', /\b(?:a|the|my|our|your|his|her|their|this|rented|council|studio|ground-floor|top-floor|\w+-bedroom|new|small) flat\b(?! (?:tyre|tire|surface|screen|roof|rate|fee|battery|white|stone|feet|plate|line|sea|land|voice|tone|lie|refusal|hand|side|part|area|and|or|piece|shoe|cap|out))/gi], ['flats', 'apartments'], ['lift', 'elevator', /\b(?:the|a|use|take|took|by) lift\b(?! (?:the|a|up|your|his|her|it|this|that|weights?|to|home))/gi], ['lifts', 'elevators', /\bthe lifts\b/gi], ['pavement', 'sidewalk'], ['crisps', 'chips'], ['chips', 'fries'], ['biscuit', 'cookie'], ['biscuits', 'cookies'], ['sweets', 'candy'], ['ground floor', 'first floor'], ['first floor', 'second floor'], ['torch', 'flashlight'], ['tap', 'faucet', /\b(?:the|a|bathroom|kitchen|dripping|hot|cold|running) taps?\b(?! (?:on|dance|water))/gi], ['queue', 'line'], ['rubbish', 'trash'], ['jumper', 'sweater'], ['trainers', 'sneakers'], ['bin', 'trash can', /\b(?:the|a|in|kitchen) bins?\b/gi], ['petrol', 'gas'], ['plaster', 'Band-Aid'], ['boot', 'trunk', /\b(?:in|open|opened|the car's|of the) (?:the )?boot\b/gi], ['bonnet', 'hood'], ['solicitor', 'lawyer'], ['full stop', 'period'], ['mobile', 'cell phone', /\b(?:my|your|his|her|on the|a) mobile\b(?! \w+)/gi]]
    .map(([gb, us, only]) => ({ gb, us, to: 'us', word: true, hint: `maybe “${us}”`, ...(only ? { only } : {}), ...(HOME[gb] ? { if: HOME[gb] } : {}) })),
  { us: 'analyzes', gb: 'analyses', to: 'us ca', hint: '“analyzes” as a verb', if: /\b(?:(?:who|which|that|he|she|it)|(?:the|this|a|our|my|his|her|their|each|every) (?:\w+ )?[a-z]+[^\Ws]) analyses (?=(?:the|this|these|a|an|our|how|what|why|whether|all|two|three|four|five|several|both|data)\b)/gi, no: /\b(?:the|these|two|three|four|five|our|all|of|several|such|many|other|further|both) (?:\w+ )?analyses\b/gi },
];
const ISE = new Set(ize);

module.exports = { KEYS, rows, OPEN, ISE };
