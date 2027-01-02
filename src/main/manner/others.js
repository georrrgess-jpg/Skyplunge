'use strict';
// The same for Portuguese, Spanish, German and French: what one country writes and the other does not. Sure words only
// where gender and endings stay as they are, as an article in front must still be right afterwards. What is more than
// words (vosotros and ustedes, "estou a fazer") is named as `grammar`: then a swap is not enough and a rewrite is needed.

const many = (w) => (/[aeiouéê]$/.test(w) ? `${w}s` : w);
/** @param two [[a, b]] the word of the first and of the second country  @param also the other countries: 'a', 'b' or a word of their own */
const pairs = (kind, two, [ka, kb], also = {}) => two.map(([a, b, own = {}, never = '']) => {
  const r = { kind, [ka]: a, [kb]: b, never: new Set(never.split(',').filter(Boolean)) };
  for (const [k, v] of Object.entries({ ...also, ...own })) r[k] = v === 'a' ? a : v === 'b' ? b : v;
  return r;
});
const withS = (two) => two.flatMap(([a, b, own = {}, never = '']) => [[a, b, own, never], [many(a), many(b), Object.fromEntries(Object.entries(own).map(([k, v]) => [k, /^[ab]$/.test(v) ? v : many(v)])), never && never.split(',').map(many).join(',')]]);

// --- Portuguese ----------------------------------------------------------------------------------------------
const PT = ['pt-BR', 'pt-PT'];
const accents = 'econômico econômica econômicos econômicas econômicamente acadêmico acadêmica acadêmicos acadêmicas acadêmia gênero gêneros polêmica polêmico polêmicas tênis bônus fenômeno fenômenos anônimo anônima anônimos anônimas sinônimo sinônimos quilômetro quilômetros cômodo cômoda cômodos autônomo autônoma autônomos autônomas eletrônico eletrônica eletrônicos eletrônicas harmônico crônico crônica crônicos crônicas irônico irônica atômico atômica prêmio prêmios gêmeo gêmeos gêmea gêmeas tênue bebê bebês purê patrimônio matrimônio demônio oxigênio hidrogênio gênio gênios colônia colônias cerimônia cerimônias antônimo binômio sinfônica telefônico telefônica telefônicos telefônicas astronômico gastronômico gastronômica agronômico ergonômico ergonômica arquitetônico arquitetônica judô metrô cênico cênica tônico tônica higiênico higiênica fotogênico estratégico lêndea sêmen abdômen pônei pôster ênfase'.split(' ')
  .filter((w) => /[êô]/.test(w) && !/^ênfase$|^acadêmia$|amente$/.test(w)).map((w) => [w, w.replace(/ê/, 'é').replace(/ô/, 'ó')]).filter(([a]) => a !== 'metrô');
const portuguese = {
  keys: PT,
  rows: [
    ...pairs('spelling', [...accents, ['fato', 'facto', {}, 'fato'], ['fatos', 'factos', {}, 'fatos'], ['contato', 'contacto'], ['contatos', 'contactos'], ['recepção', 'receção'], ['recepções', 'receções'], ['aspecto', 'aspeto'], ['aspectos', 'aspetos'], ['perspectiva', 'perspetiva'], ['perspectivas', 'perspetivas'], ['decepção', 'deceção'], ['concepção', 'conceção'], ['percepção', 'perceção'], ['expectativa', 'expetativa'], ['registro', 'registo'], ['registros', 'registos'], ['controle', 'controlo'], ['controles', 'controlos'], ['equipe', 'equipa'], ['equipes', 'equipas'], ['dezesseis', 'dezasseis'], ['dezessete', 'dezassete'], ['dezenove', 'dezanove'], ['quatorze', 'catorze', {}, 'catorze'], ['umidade', 'humidade'], ['úmido', 'húmido'], ['úmida', 'húmida'], ['anistia', 'amnistia'], ['indenização', 'indemnização'], ['parabrisa', 'para-brisas'], ['loteria', 'lotaria'], ['bilhão', 'mil milhões'], ['planejar', 'planear'], ['planejamento', 'planeamento'], ['planejado', 'planeado'], ['planejada', 'planeada'], ['planejamos', 'planeamos']], PT),
    ...pairs('word', withS([['ônibus', 'autocarro'], ['celular', 'telemóvel'], ['trem', 'comboio', {}, 'comboio'], ['usuário', 'utilizador', {}, 'utilizador'], ['suco', 'sumo', {}, 'sumo'], ['xícara', 'chávena'], ['sorvete', 'gelado', {}, 'gelado'], ['esporte', 'desporto'], ['pedestre', 'peão', {}, 'peão'], ['polonês', 'polaco', {}, 'polaco'], ['caminhão', 'camião'], ['bonde', 'elétrico', {}, 'elétrico'], ['açougue', 'talho', {}, 'talho'], ['aposentado', 'reformado', {}, 'reformado'], ['aposentadoria', 'reforma', {}, 'reforma'], ['aeromoça', 'hospedeira de bordo'], ['mouse', 'rato', {}, 'rato'], ['carteira de motorista', 'carta de condução'], ['carteira de identidade', 'bilhete de identidade']]).filter(([a]) => !/^(?:ônibuss|celulars|trems|caminhãos|polonêss|aposentadorias|carteira de .*s)$/.test(a)), PT),
    ...pairs('word', [['celulares', 'telemóveis'], ['trens', 'comboios', {}, 'comboios'], ['caminhões', 'camiões'], ['café da manhã', 'pequeno-almoço'], ['gol', 'golo', {}, 'golo'], ['gols', 'golos'], ['goleiro', 'guarda-redes'], ['esportivo', 'desportivo'], ['esportiva', 'desportiva'], ['secretária eletrônica', 'atendedor de chamadas']], PT),
  ],
  open: [['banheiro', 'casa de banho'], ['geladeira', 'frigorífico'], ['tela', 'ecrã'], ['time', 'equipa'], ['arquivo', 'ficheiro'], ['concreto', 'betão'], ['grama', 'relva'], ['terno', 'fato'], ['aluguel', 'renda'], ['bala', 'rebuçado'], ['legal', 'fixe'], ['cadastro', 'registo'], ['metrô', 'metro'], ['menino', 'rapaz'], ['dirigir', 'conduzir'], ['deletar', 'apagar']]
    .flatMap(([a, b]) => [{ word: a, to: 'pt-PT', hint: `maybe “${b}”` }, ...(/^(?:casa de banho|frigorífico|ecrã|ficheiro|betão|relva|rebuçado)$/.test(b) ? [{ word: b, to: 'pt-BR', hint: `maybe “${a}”` }] : [])]),
  grammar: {
    'pt-BR': /(?<![\p{L}])(?:vocês?|a gente|estou|está|estão|estamos|estava|estavam|continua|fica) [\p{L}]+ndo(?![\p{L}])|(?<![\p{L}])(?:vocês?|a gente)(?![\p{L}])|(?<![\p{L}])me (?:diga|manda|mande|liga|ligue|avisa|avise|envie|dá|dê)(?![\p{L}])/giu,
    'pt-PT': /(?<![\p{L}])(?:estou|está|estás|estão|estamos|estava|estavam|continua|andas?|ficou) a [\p{L}]+[aeio]r(?![\p{L}])|(?<![\p{L}])(?:tu|vós|convosco|contigo|teu|tua|teus|tuas)(?![\p{L}])|[\p{L}]{2,}-(?:me|te|lhes?|nos|vos)(?![\p{L}])/giu,
  },
};

// --- Spanish ----------------------------------------------------------------------------------------------------
const ES = ['es-ES', 'es-419'], LATIN = { 'es-MX': 'b', 'es-AR': 'b' };
const spanish = {
  keys: ['es-ES', 'es-419', 'es-MX', 'es-AR'],
  rows: pairs('word', [
    ...withS([['coche', 'carro', { 'es-MX': 'a', 'es-AR': 'auto' }, 'carro,auto'], ['zumo', 'jugo', {}, 'jugo'], ['patata', 'papa', {}, 'papa'], ['melocotón', 'durazno'], ['fresa', 'fresa', { 'es-AR': 'frutilla' }], ['cacahuete', 'maní', { 'es-MX': 'cacahuate' }, 'maní'], ['aparcamiento', 'estacionamiento'], ['aguacate', 'aguacate', { 'es-AR': 'palta' }], ['bolígrafo', 'bolígrafo', { 'es-AR': 'birome' }], ['frigorífico', 'refrigerador', { 'es-AR': 'b' }, 'refrigerador'], ['grifo', 'grifo', { 'es-MX': 'a' }], ['autobús', 'autobús', { 'es-AR': 'colectivo' }, 'colectivo,colectivos']]).filter(([a]) => !/^(?:melocotón|autobús)s$|^(?:melocotóns)$/.test(a)),
    ['móvil', 'celular', {}, 'móvil'], ['teléfono móvil', 'celular'], ['teléfonos móviles', 'celulares'], ['melocotones', 'duraznos'], ['autobuses', 'autobuses', { 'es-AR': 'colectivos' }, 'colectivos'],
    ['aparcar', 'estacionar'], ['aparco', 'estaciono'], ['aparca', 'estaciona'], ['aparcan', 'estacionan'], ['aparcado', 'estacionado'], ['aparcada', 'estacionada'], ['aparcados', 'estacionados'], ['aparqué', 'estacioné'], ['aparcó', 'estacionó'], ['aparcamos', 'estacionamos'],
    ['ordenador portátil', 'computadora portátil'],
  ], ES, LATIN).filter((r) => r['es-ES'] !== 'ordenador portátil'),
  // "el ordenador" is "la computadora": with the article it is sure, with an adjective behind it is not.
  phrases: [
    [/(?<![\p{L}])(el|un|del|al|este|ese|mi|tu|su|nuestro|los|unos|estos|mis|tus|sus) (ordenador(?:es)?)(?=(?: portátil(?:es)?)?(?:[.,;:!?)\n]|$| (?:de|del|en|y|o|con|para|que|es|está|se|no|porque|cuando|a|al)(?![\p{L}])))/giu, ['es-419', 'es-MX', 'es-AR'], (m) => `${{ el: 'la', un: 'una', del: 'de la', al: 'a la', este: 'esta', ese: 'esa', nuestro: 'nuestra', los: 'las', unos: 'unas', estos: 'estas' }[m[1].toLowerCase()] || m[1]} ${/es$/i.test(m[2]) ? 'computadoras' : 'computadora'}`],
    [/(?<![\p{L}])(la|una|de la|a la|esta|esa|mi|tu|su|nuestra|las|unas|estas|mis|tus|sus) (computadoras?)(?=(?: portátil(?:es)?)?(?:[.,;:!?)\n]|$| (?:de|del|en|y|o|con|para|que|es|está|se|no|porque|cuando|a|al)(?![\p{L}])))/giu, ['es-ES'], (m) => `${{ la: 'el', una: 'un', 'de la': 'del', 'a la': 'al', esta: 'este', esa: 'ese', nuestra: 'nuestro', las: 'los', unas: 'unos', estas: 'estos' }[m[1].toLowerCase()] || m[1]} ${/s$/i.test(m[2]) ? 'ordenadores' : 'ordenador'}`],
  ],
  open: [['ordenador', 'computadora', 'es-419 es-MX es-AR'], ['gafas', 'lentes', 'es-419 es-MX es-AR'], ['piso', 'departamento', 'es-419 es-MX es-AR'], ['conducir', 'manejar', 'es-419 es-MX es-AR'], ['billete', 'boleto', 'es-419 es-MX es-AR'], ['coger', 'tomar', 'es-419 es-MX es-AR'], ['cojo', 'tomo', 'es-419 es-MX es-AR'], ['vale', 'está bien', 'es-419 es-MX es-AR'], ['móvil', 'celular', 'es-419 es-MX es-AR'],
    ['computadora', 'ordenador', 'es-ES'], ['carro', 'coche', 'es-ES'], ['manejar', 'conducir', 'es-ES'], ['lentes', 'gafas', 'es-ES'], ['celular', 'móvil', 'es-ES'], ['boleto', 'billete', 'es-ES'], ['papas', 'patatas', 'es-ES']].flatMap(([word, is, to]) => to.split(' ').map((k) => ({ word, to: k, hint: `maybe “${is}”` }))),
  grammar: {
    'es-ES': /(?<![\p{L}])(?:vosotr[oa]s|os|vuestr[oa]s?)(?![\p{L}])|(?<![\p{L}])[\p{L}]{2,}(?:áis|éis)(?![\p{L}])|(?<![\p{L}])(?:sois|venid|mirad|decid|haced|id)(?![\p{L}])/giu,
    'es-AR': /(?<![\p{L}])(?:vos|sos)(?![\p{L}])|(?<![\p{L}])(?:tenés|querés|podés|sabés|venís|decís|hacés|mirá|decime|vení|fijate|hablás|trabajás|llegás)(?![\p{L}])/giu,
    'es-419': null, 'es-MX': null,
  },
  /** Whether the grammar of a text has to be changed for that country. */
  other: (is, key) => (key === 'es-ES' ? is['es-AR'] : key === 'es-AR' ? is['es-ES'] || is.tu : is['es-ES'] || is['es-AR']),
  tu: /(?<![\p{L}])(?:tú|tienes|quieres|puedes|eres|sabes|contigo)(?![\p{L}])/giu,
};

// --- German --------------------------------------------------------------------------------------------------------
const DE = ['de-DE', 'de-CH'];
const german = {
  keys: ['de-DE', 'de-AT', 'de-CH'],
  rows: [
    ...pairs('word', [['Fahrrad', 'Velo'], ['Fahrrads', 'Velos', {}, 'Velos'], ['Fahrrades', 'Velos', {}, 'Velos'], ['Fahrräder', 'Velos'], ['Fahrrädern', 'Velos', {}, 'Velos'], ['Fahrradweg', 'Veloweg'], ['Fahrradwege', 'Velowege'], ['Fahrradfahrer', 'Velofahrer'], ['Krankenhaus', 'Spital', { 'de-AT': 'b' }], ['Krankenhauses', 'Spitals', { 'de-AT': 'b' }], ['Krankenhäuser', 'Spitäler', { 'de-AT': 'b' }], ['Krankenhäusern', 'Spitälern', { 'de-AT': 'b' }], ['Führerschein', 'Führerausweis'], ['Führerscheine', 'Führerausweise'], ['Hähnchen', 'Poulet', { 'de-AT': 'Hendl' }], ['parken', 'parkieren'], ['parkt', 'parkiert', {}, 'parkiert'], ['parkte', 'parkierte'], ['geparkt', 'parkiert'], ['einparken', 'einparkieren'], ['parke', 'parkiere'], ['grillen', 'grillieren'], ['gegrillt', 'grilliert']], DE, { 'de-AT': 'a' }),
    ...pairs('word', [['Januar', 'Jänner'], ['Januars', 'Jänners'], ['Januartag', 'Jännertag'], ['Aprikose', 'Marille'], ['Aprikosen', 'Marillen'], ['Aprikosenmarmelade', 'Marillenmarmelade'], ['Quark', 'Topfen'], ['Blumenkohl', 'Karfiol'], ['Schlagsahne', 'Schlagobers', {}, 'Schlagsahne,Schlagobers']], ['de-DE', 'de-AT'], { 'de-CH': 'a' }),
  ],
  open: [['Tüte', 'Sackerl', 'de-AT'], ['Sahne', 'Obers', 'de-AT'], ['Kartoffel', 'Erdapfel', 'de-AT'], ['Kartoffeln', 'Erdäpfel', 'de-AT'], ['Tomaten', 'Paradeiser', 'de-AT'], ['Hackfleisch', 'Faschiertes', 'de-AT'], ['Abitur', 'Matura', 'de-AT'], ['Treppe', 'Stiege', 'de-AT'], ['Aubergine', 'Melanzani', 'de-AT'],
    ['Bürgersteig', 'Trottoir', 'de-CH'], ['Gehweg', 'Trottoir', 'de-CH'], ['Straßenbahn', 'Tram', 'de-CH'], ['Abitur', 'Matura', 'de-CH'], ['Eis', 'Glace', 'de-CH'], ['Sahne', 'Rahm', 'de-CH'], ['Fahrkarte', 'Billett', 'de-CH'], ['Müll', 'Kehricht', 'de-CH'],
    ['heuer', 'dieses Jahr', 'de-DE'], ['Trottoir', 'Bürgersteig', 'de-DE'], ['Sackerl', 'Tüte', 'de-DE'], ['Billett', 'Fahrkarte', 'de-DE'], ['Obers', 'Sahne', 'de-DE'], ['Matura', 'Abitur', 'de-DE']].map(([word, is, to]) => ({ word, to, hint: `maybe “${is}”` })),
  // Where ss stands after a long vowel or a double sound, Germany and Austria write ß. Only known stems: "Masse" and "Busse" are words of their own.
  letters(word, key) {
    if (key === 'de-CH') return word.replace(/ß/g, (m, i) => (word === word.toUpperCase() && word.length > 1 ? 'SS' : 'ss')).replace(/ẞ/g, 'SS');
    return word.replace(LONG_SS, (m) => m.replace(/ss/, 'ß'));
  },
};
const LONG_SS = /strass(?!b|er)|gr[oö]ss(?!ist)|heiss|weiss(?!ag)|(?<![a-zäöü])reiss(?!ack|uppe)|(?<=zer|ver|ab|aus|ent|ein|mit|weg)reiss|beiss|fleiss|schweiss|dreiss|draussen|äusser|(?<![\p{L}])(?:ausser|aussen(?!d))|süss|gr[uü]ss(?!l)|(?<!l)f[uü]ss(?!el)|sp[aä]ss|schliess|fliess|giess|geniess|(?<=ver|ent|zer|hinter|)(?<![\p{L}])(?:ver|ent|hinter|zu|nach|aus)?liess|st[oö]ss(?!el)|gemäss|mässig|massnahm|massstab|ausmass|str[aä]uss|bl[oö]ss|schiess|scheiss|(?<![\p{L}])spiess|gefäss|gesäss|vergass/giu;

// --- French ----------------------------------------------------------------------------------------------------------
const FR = ['fr-FR', 'fr-CA'];
const french = {
  keys: FR,
  rows: pairs('word', [['e-mail', 'courriel', {}, 'courriel'], ['e-mails', 'courriels', {}, 'courriels'], ['email', 'courriel', {}, 'courriel'], ['emails', 'courriels', {}, 'courriels'], ['mail', 'courriel', {}, 'courriel'], ['mails', 'courriels', {}, 'courriels']], FR),
  phrases: [
    [/(?<![\p{L}])(le|un|du|au|ce|les|des|aux|ces|mon|ton|son|notre|votre|chaque|bon) week-end(s?)(?![\p{L}])/giu, ['fr-CA'], (m) => `${{ le: 'la', un: 'une', du: 'de la', au: 'à la', ce: 'cette', mon: 'ma', ton: 'ta', son: 'sa', bon: 'bonne' }[m[1].toLowerCase()] || m[1]} fin${m[2]} de semaine`],
    [/(?<=[\p{L}\p{N}"”»)])[ \u00a0\u202f](?=[;!?](?:\s|$|[»”")]))/gu, ['fr-CA'], () => ''],
    [/(?<=[\p{L}\p{N}»)])(?=[;!?](?:\s|$|[»”")]))/gu, ['fr-FR'], () => '\u202f'],
  ],
  open: [['portable', 'cellulaire', 'fr-CA'], ['parking', 'stationnement', 'fr-CA'], ['shopping', 'magasinage', 'fr-CA'], ['petit-déjeuner', 'déjeuner', 'fr-CA'], ['petit déjeuner', 'déjeuner', 'fr-CA'], ['déjeuner', 'dîner', 'fr-CA'], ['dîner', 'souper', 'fr-CA'], ['voiture', 'auto', ''], ['chewing-gum', 'gomme', 'fr-CA'], ['baskets', 'espadrilles', 'fr-CA'], ['ticket', 'billet', 'fr-CA'], ['stage', 'stage', ''], ['gare routière', 'terminus', 'fr-CA'], ['lycée', 'école secondaire', 'fr-CA'], ['soda', 'boisson gazeuse', 'fr-CA'],
    ['cellulaire', 'portable', 'fr-FR'], ['fin de semaine', 'week-end', 'fr-FR'], ['magasinage', 'shopping', 'fr-FR'], ['souper', 'dîner', 'fr-FR'], ['dépanneur', 'épicerie', 'fr-FR'], ['char', 'voiture', 'fr-FR'], ['blonde', 'copine', 'fr-FR'], ['chum', 'copain', 'fr-FR']].filter(([, , to]) => to).map(([word, is, to]) => ({ word, to, hint: `maybe “${is}”` })),
};

module.exports = { pt: portuguese, es: spanish, de: german, fr: french };
