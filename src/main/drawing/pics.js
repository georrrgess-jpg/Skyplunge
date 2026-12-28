'use strict';
// The small pictures by name: what each may be called, which one suits a label, and how it
// gets into a drawing. A label that has no picture gets a plain solid, never a wrong thing.
const { Paint } = require('./paint');
const { group } = require('./scene');
const { iconFor } = require('./icons');
const TRUE = require('./pics-true');
const PARTS = require('./pics-parts');
const ART = { ...require('./pics-life'), ...require('./pics-things'), ...require('./pics-ideas'), ...require('./pics-more'), ...TRUE.ART, ...PARTS.ART };
const SOLIDS = 8;

// Whole words or phrases, commas between them. The first picture that claims a phrase keeps it.
const SAID = {
  person: 'anna, ben, alice, bob, tom, maria, club player, favourite, underdog, user, customer, client, visitor, guest, member, patient, buyer, applicant, employee, man, human, owner, profile, account, individual, citizen, host body, host, you, someone, thinker, learner, player',
  woman: 'women, mother, lady, girl, queen',
  people: 'team, users, group, staff, family, crew, department, colleagues, employees, volunteers, friends, households, citizens, consumers, buyers, committee, humans, men',
  crowd: 'population, public, community, audience, society, protest, revolution, riot, uprising, revolt, tribe, tribes, demographics, masses, the people, unrest, migration, immigrants, slaves, peasants, plebeians, electorate, voters',
  worker: 'workers, labour, labor, builder, engineer, miner, mechanic, construction, employment, jobs, farmer, farmers, labourers',
  doctor: 'physician, nurse, surgeon, medic, scientist, researcher, scientists', king: 'emperor, monarch, ruler, pharaoh, tsar, kaiser, caesar, augustus, nobles, nobility, dictator, archduke, prince',
  soldier: 'raid, raids, militia, occupation, army, soldiers, troops, military, legion, legions, invasion, invaders, barbarian, barbarian invasions, barbarians, warriors, general, generals, militarism, mercenaries', baby: 'birth, child, children, infant, newborn, kid, kids',
  sleeper: 'sleep, asleep, sleeping, nap, tired, rem sleep, light sleep, sleepiness', hand: 'touch, wave hello, finger, fingertip, fingers, skin contact, hands', thumb: 'approve, approval, like, recommend, approved',
  eye: 'view, watch, look, vision, see, monitoring, observe, visibility, sight, observer, eyes, retina', ear: 'hearing, listen, ears, eardrum, your ear, listener', smile: 'happy, happiness, joy, mood, emoji, fun, satisfaction, utility',
  love: 'like it, favourite, favorite, wellbeing, care, health, healthy, romance, valentine', heart: 'cardiac, atrium, ventricle, heartbeat, heart rate, left ventricle, right ventricle, left atrium, right atrium, heart muscle, pumps, left heart, right heart, left side, right side',
  brain: 'mind, think, thinking, intelligence, memory, psychology, neural, nervous system, consciousness, memories, hypothalamus, cortex, hippocampus', lungs: 'lung, breathing, breath, breathe, respiration, alveoli, airway, inhale, exhale',
  kidney: 'kidneys, renal, bladder, urine', stomach: 'gut, digestion, intestine, digestive, belly, liver, intestines, appetite', muscle: 'muscles, strength, exercise, strong, bicep, workout, fitness, body tissues',
  bone: 'skeleton, bones, joint, fossil, fossils, bone marrow', body: 'anatomy, organs, organ, whole body, limbs, rest of the body', tooth: 'teeth, dentist, dental, enamel, cavity', skin: 'epidermis, dermis, pores, sweat',
  blood: 'bleeding, blood drop, blood loss, blood sample, blood pressure', bloodcell: 'red blood cell, red blood cells, blood cells, haemoglobin, hemoglobin, platelets, plasma', whitecell: 'white blood cell, white blood cells, immune cell, immune cells, b cell, b cells, t cell, t cells, memory cells, memory cell, macrophage, immune system, immunity, leukocyte, plasma cell',
  artery: 'arteries, vein, veins, vessel, vessels, blood vessel, blood vessels, capillary, capillaries, aorta, vena cava, pulmonary artery, bloodstream', neuron: 'nerve, nerves, neurons, synapse, axon, dendrite, neurotransmitter',
  cell: 'cells, nucleus, tissue, tissues, organism, membrane, cytoplasm, animal cell, plant cell, stem cell, your cells, guard cells', mitochondria: 'mitochondrion, atp', chloroplast: 'chloroplasts, chlorophyll, thylakoid, stroma, calvin cycle',
  virus: 'viruses, germ, germs, pathogen, covid, flu, infection, infected, coronavirus, disease, plague, illness, antigen, spike protein, epidemic, pandemic, measles, sickness, smallpox', bacteria: 'bacterium, microbe, microbes, microorganisms, bacterial, e coli, lactobacillus',
  antibody: 'antibodies, protein, proteins, enzyme, enzymes, immunoglobulin, receptor', dna: 'gene, genes, genetics, genome, mrna, rna, chromosome, mutation, heredity, biotech, genetic code, instructions in mrna', egg: 'eggs, embryo, ovum',
  syringe: 'vaccine, vaccination, injection, jab, booster, immunization, immunisation, shot in the arm, vaccines, insulin, anaesthetic', pill: 'medicine, drug, drugs, pharmacy, medication, tablet, tablets, antibiotic, antibiotics, painkiller, treatment, vitamin, vitamins, hormone, hormones, melatonin, dose',
  pulse: 'heart monitor, ecg, vitals, health check, monitor, activity, rhythm, diagnosis', bandage: 'first aid, wound, injury, emergency, plaster, red cross, medical help',
  leaf: 'leaves, foliage, nature, eco, organic, photosynthesis, green energy, herb, tea leaves', sprout: 'seedling, sapling, plant, plants, growing, growth of a plant, new life, germination, crops, crop, agriculture, garden', seed: 'seeds, grain, bean, beans, coffee beans, coffee bean, planting',
  roots: 'root, soil, groundwater uptake, earth soil, topsoil', tree: 'trees, oak, wood, timber, trunk, apple tree', forest: 'forests, woods, jungle, rainforest, woodland, deforestation, pine', flower: 'flowers, blossom, bloom, petal, rose, pollen, pollination, spring season, fertilisation',
  wheat: 'grains, cereal, harvest, farming, farm, corn, barley, field, food supply, gluten, rye, malt', mushroom: 'fungi, fungus, mushrooms, mould, mold, decomposer, decomposers', paw: 'animal, animals, pet, pets, species, wildlife, mammal, mammals, predator, prey',
  dog: 'puppy, wolf, dogs, hound', cat: 'kitten, cats, lion, tiger', cow: 'cattle, livestock, herbivore, cows, sheep, dairy, bull', bird: 'birds, eagle, sparrow, finch, pigeon, dove, chicken', fish: 'fishes, salmon, tuna, seafood, trout, fishing, small fish, shark', whale: 'dolphin, whales, marine life, orca',
  bee: 'bees, honey, wasp, pollinator, pollinators, honeybee', bug: 'insect, insects, beetle, ladybird, software bug, debugging, pest, ant, mosquito, malware', butterfly: 'moth, metamorphosis, butterflies, caterpillar', dino: 'dinosaur, dinosaurs, t rex, extinction, jurassic, lizard, reptile, crocodile',
  sun: 'summer, sunny, solar, light, sunlight, sunrise, daylight, sunshine, solar energy, the sun, daytime, light energy, day, morning, photons, photon, sun heats', moon: 'night, evening, lunar, deep sleep, new moon, full moon, crescent, dark, bedtime, night time, tide',
  cloud: 'clouds, sky, condensation, cloudy, saas, cloud forms, water vapour cools', greycloud: 'fog, overcast, grey cloud, mist, ash cloud, pollution', rain: 'precipitation, shower, rainfall, showers, drizzle, monsoon, rains', storm: 'thunder, lightning, thunderstorm, hurricane, tornado, crisis, cyclone, conflict',
  snow: 'winter, cold, frozen, freeze, snowflake, freezing, snowfall, frost, chill, cooling', wind: 'breeze, windy, airflow, draught, air flow, moving air, blow', air: 'atmosphere, outside air, oxygen rich air, air molecules, outdoor air, fresh air, vapour, faster air, slower air, air rushes', coldair: 'cold air, cool air, cooled air, cool room, chilled air',
  hotair: 'heat, warm air, hot air, warmth, warm room, warm water, thermal, heat energy, body heat, convection, warmer, hotter', water: 'tear, tears, crying, drop, drops, liquid, moisture, droplet, raindrop, water drop, hydration, wet, hydrated, humidity, infiltration, water molecules', waves: 'bay, coast, tides, ocean, sea, tide waves, oceans, seawater, flood, flooding, lake, currents, ocean current, collection, tsunami, beach, sea water, surf, water collects',
  steam: 'evaporation, water vapor, water vapour, boiling, evaporates, transpiration, boil, vapor', fire: 'flame, flames, burning, burn, combustion, hot, ignition, wildfire, burns, campfire, explosion of fuel, bonfire, combustion chamber', smoke: 'exhaust, fumes, ash, exhaust gases, emission, emissions, burnt gas',
  mountain: 'mountains, summit, peak, alps, himalaya, himalayas, everest, mountain range, glacier, altitude', hill: 'hills, countryside, landscape, valley, meadow, savanna, grassland, slope, pasture', river: 'rivers, stream, runoff, surface runoff, delta, canal, creek, nile, tiber, waterway, groundwater', island: 'islands, coast, archipelago, hawaii, holiday, vacation, palm',
  desert: 'cactus, drought, dry, sahara, arid, dunes', ice: 'ice sheet, iceberg, ice cube, polar, arctic, antarctica, ice age', rock: 'stone, rocks, crust, mineral, minerals, boulder, gravel, lithosphere, ore, plate, plates, oceanic plate, continental plate, tectonic plate, sediment, basalt, coal, meteorite',
  magma: 'lava, mantle, molten rock, magma chamber, melt, melts, asthenosphere, magma rises, molten iron', volcano: 'eruption, volcanoes, erupts, vent, crater, volcanic, vesuvius, pompeii', earthquake: 'earthquakes, fault, quake, tremor, seismic, collapse, fault line, plates slide',
  globe: 'world, earth, planet earth, global, international, worldwide, geography, continents, empire map, internet, web, dns, domain, the internet, www, online, climate, gravity, continent, trade routes, exploration', earthcore: 'inner core, outer core, earth core, core, planet core, layers of the earth',
  planet: 'planets, saturn, orbit, solar system, jupiter, cosmos, mars, neptune, uranus', star: 'rating, favourite star, best, review, reviews, score, quality, top, neutron star, massive star, giant star, supergiant, rating points', stars: 'space, universe, galaxy, milky way, starry night, nebula, astronomy, infinity, vacuum', comet: 'asteroid, meteor, comets, shooting star, impact', blackhole: 'black hole, singularity, event horizon, accretion disk, black holes, wormhole, collapsed star',
  plate: 'food, meal, dinner, lunch, eat, eating, restaurant, diet, nutrition, dish, cooking, recipe, cook, cuisine, nutrients', bread: 'loaf, toast, bakery, sandwich, baguette, bread loaf, bread and circuses, crumb, fresh bread', dough: 'kneading, knead, pastry, proofing, dough rises, first rise, second rise, rise of dough, pizza', flour: 'starch, powder, bag of flour',
  yeast: 'fermentation, fermenting, ferment, yeast cells, sourdough, starter', salt: 'pepper, spice, spices, seasoning', sugar: 'sugars, sweet, carbohydrate, carbohydrates, candy, maltose', milk: 'dairy milk, cream, yoghurt, yogurt, cheese, calcium', bowl: 'mix, mixing, stir, ingredients, mixing bowl, batter', pot: 'kitchen, stove top, soup, stew, cook pot, simmer, saucepan', oven: 'stove, bake, baking, microwave, cooker, roast',
  cake: 'birthday, dessert, anniversary, celebration, party', coffee: 'cafe, espresso, cup, brew, breakfast, caffeine, break, cappuccino', tea: 'cup of tea, matcha, teapot', apple: 'fruit, fruits, apples, newton, orchard', carrot: 'vegetable, vegetables, carrots, veg', meat: 'steak, beef, pork, ham, butcher, fat, fats', salad: 'lettuce, greens, vegan, healthy food, fibre',
  house: 'home, household, rent, housing, living, indoors, your home, homes, building a house, mortgage, property, inside, shelter, villa, residential, village', office: 'building, company, business, headquarters, corporate, firm, enterprise, agency, startup, corporation, companies, firms', city: 'town, urban, downtown, cities, skyline, metropolis, constantinople, new york, london, tokyo, urbanisation',
  shop: 'store, retail, market, marketplace, boutique, storefront, supermarket, merchant, seller, sellers, supplier, suppliers, supply, shopkeeper, vendor', factory: 'manufacturing, industry, production, manufacturer, industrial, power plant, power station, industrial revolution, producer, producers, assembly line, refinery, mill',
  bank: 'banks, central bank, lender, banking, financial institution, loan, investment bank', capitol: 'government, parliament, congress, senate, house of representatives, president, state, democracy, white house, legislature, administration, republic, politics, political, policy, ministry, commons, house of commons, house of lords, floor vote, house vote, senate vote, council, politician',
  school: 'university, education, graduate, student, students, college, training, degree, learning, learn, teach, teacher, class, course, lesson, academic, study', hospital: 'clinic, healthcare, medical centre, medical center, ward, surgery', castle: 'fortress, medieval, middle ages, feudalism, fort, knights, knight, castle wall, castle walls, city wall, city walls, defences, stronghold, siege', temple: 'greece, ancient greece, religion, athens, parthenon, philosophy, church, gods, christianity, faith, ancient, museum, classical',
  ruin: 'ruins, decline, fall, decay, downfall, aftermath, fall of rome, destruction, sack of rome, western empire, archaeology, remains, end of the empire, overexpansion', colosseum: 'rome, roman, ancient rome, roman empire, empire, gladiator, arena, italy, romans', pyramid: 'egypt, pyramids, ancient egypt, giza, tomb', bridge: 'crossing point, bridges, golden gate, connection between',
  door: 'entrance, exit, doorway, gate, gateway, opening, entry, doors, stomata', window: 'windows, glass, glazing, pane', sofa: 'couch, furniture, relax, living room, armchair, rest, comfort', bed: 'bedroom, dark room, cool dark room, mattress, hotel, beds', desk: 'workstation, workplace, office desk, work, table', shelf: 'bookshelf, shelves, library, cabinet, archive shelf, stock, inventory',
  shirt: 'clothes, clothing, fashion, t shirt, uniform, textile, cotton', bag: 'shopping, handbag, shopping bag, purchase, goods, product, products, retail bag, buy', scissors: 'cut, cutting, trim, budget cuts, tailor, haircut', fridge: 'refrigerator, freezer, fridge inside, cold storage, refrigeration', kettle: 'pour, pouring, boiler, teakettle', thermometer: 'temperature, fever, degrees, climate change, global warming, warming, body temperature, absolute zero',
  tap: 'faucet, tap water, plumbing, sink, drinking water', car: 'vehicle, drive, driving, taxi, cars, traffic, automobile, transport', ecar: 'electric car, ev, evs, electric vehicle, electric cars, e car, battery car', truck: 'delivery, shipping, logistics, lorry, courier, deliver, dispatch, freight, van, supply chain, distribution', bus: 'coach, public transport, school bus', plane: 'flight, airport, airplane, aeroplane, aircraft, fly, jet, planes, aviation',
  ship: 'boat, cruise, ferry, vessel at sea, cargo ship, port, ships, export, exports, import, imports, container ship, submarine, titanic', sailship: 'sailing, sail, columbus, voyage, caravel, colonies, colonialism, navy, colonization, imperialism, pirates, overseas, discovery', train: 'railway, rail, metro, subway, railroad, locomotive, trains, trams, tram', bike: 'bicycle, cycling, bikes, cyclist',
  wheel: 'steering, steer, handlebar, tyre, tire, wheels, steering wheel, axle, tyres, tires, drivetrain', rocket: 'launch, spaceship, spacecraft, start up, nasa, lift off, deploy, launch day, go live, release, booster rocket, escape velocity', satellite: 'gps, satellites, sputnik, probe, space station, telecom', anchor: 'harbour, harbor, marina', fuel: 'petrol, gasoline, diesel, gas station, petrol station, air fuel mix, fuel tank, ethanol, kerosene, fuel and air', oilrig: 'oil, crude oil, petroleum, drilling, fossil fuel, fossil fuels, oil price, oil prices, natural gas',
  gear: 'settings, setting, configuration, process, processing, mechanism, system, configure, automation, operation, execute, cog, camshaft', gears: 'machine, machinery, transmission, gearbox, mechanical, machines, workflow, operations, crankshaft, mechanics', wrench: 'tool, repair, fix, maintenance, spanner, service, plumber, maintain, repairs', hammer: 'build, construct, carpenter, tools, build it, forge, smith', piston: 'pistons, cylinder, power stroke, compression, compression stroke, intake stroke, exhaust stroke, intake, power, stroke, connecting rod, pistons move',
  engine: 'motor, engines, generator, combustion engine, car engine, motors, v8', turbine: 'jet engine, turbofan, fan, compressor blades, turbines, fan blades, propeller', windmill: 'wind turbine, wind power, wind farm, renewable, renewables, renewable energy, clean energy', dam: 'hydroelectric, reservoir, hydropower, hydro', bulb: 'light bulb, lamp, lighting, led, filament, idea, ideas, insight, inspiration, tip, concept, creativity, innovation, brainstorm, solution, invention, hypothesis, theory, creative',
  battery: 'charge, batteries, charging, energy storage, stored energy, lithium, cell phone battery, energy store, storage battery, chemical energy', plug: 'power supply, socket, electricity supply, outlet, plugin, integration, connector, grid, power grid, mains, electric power', bolt: 'electricity, electric, electrical, voltage, current, energy, fast, quick, instant, trigger, kinetic energy, electric current, electrical energy, power output', magnet: 'magnetic, magnetism, attract, magnetic field, attraction, magnets, tidal force', coil: 'radiator, heatsink, heat exchanger, exchanger, inductor, winding, heating element, coils, element', coldcoil: 'evaporator, evaporator coil, outdoor coil, cold refrigerant, cooler', hotcoil: 'condenser, condenser coil, indoor coil, hot refrigerant, hot coil, heater',
  compressor: 'refrigerant compressor, compresses gas, air compressor', valve: 'expansion valve, valves, throttle, nozzle, regulator, inlet valve, outlet valve, mitral valve', pipe: 'pipes, tube, pipeline, tubes, hose, duct, plumbing pipe, xylem, stem, phloem', gauge: 'speedometer, speed, velocity, top speed, meter, dial, tachometer, benchmark, performance, kpi, velocity', pump: 'heat pump, water pump, pumping, circulation, sodium pump', spark: 'ignition, spark lights, spark plug, spark ignites, sparks', crane: 'lifting crane, building site, dock, infrastructure', telescope: 'astronomer, observatory, hubble, galileo, observation', microscope: 'laboratory, lab, magnify, biology, microscopic, research, sample',
  calculator: 'calculate, calculation, compute, accounting, maths, math, arithmetic, sum, formula, equation, expected score, computing, calculates', printer: 'print, printing, printout, printing press', camera: 'photo, photography, photograph, lens, snapshot', computer: 'desktop, pc, screen, your computer, computers, software, monitor screen, display, website, dashboard, user interface', laptop: 'notebook, macbook, your laptop, your device, device, devices', phone: 'mobile, smartphone, app, iphone, android, cell phone, mobile app, cellphone, apps, phones',
  browser: 'web browser, web page, webpage, homepage, landing page, frontend, front end, url, tab, address bar, html, page loads', code: 'programming, developer, coding, program, script, javascript, python, commit, api, function, algorithm, algorithms, source code, software code, development, pull request', terminal: 'command line, console, shell, cli, command prompt', server: 'backend, hosting, web server, servers, host server, root server, name server, nameserver, resolver, dns server, dns resolver, recursive resolver, tld server, authoritative server, authoritative server, data center, data centre, mainframe', database: 'data, sql, databases, storage, warehouse data, db, postgres, dataset, records, cache, big data, repository, vector store, cached copy, saved copy',
  chip: 'processor, cpu, gpu, microchip, semiconductor, transistor, motherboard, hardware, circuit, ram, electronics, silicon', router: 'modem, network device, isp, internet provider, switch, access point', wifi: 'wireless, signal, wi fi, bluetooth, broadcast, radio waves, radio, antenna', link: 'chain, connection, connect, hyperlink, link up, bond, connected, relationship, alliances, alliance, alliance system', robot: 'ai, bot, assistant, artificial intelligence, chatbot, robots, agent, model, language model, llm, machine learning, bob, automation bot, neural network', headset: 'support, helpdesk, call centre, call center, customer service, help desk, customer support', mic: 'microphone, podcast, voice, speech, singer, singing, recording, speak, voice input', speaker: 'sound, volume, loudspeaker, audio, amplifier, noise, loud, sound you hear, loudness', phonecall: 'call, telephone, hotline, contact, phone call, ring', image: 'picture, gallery, photo file, images, artwork, wallpaper', video: 'tv, television, film, movie, youtube, stream, cinema, clip, animation, videos, hollywood, netflix',
  file: 'document, paper, page, form, documents, files, bill, draft bill, the bill, a bill, draft, report stage, notes, text, article, output, prompt, input text', report: 'analysis, reports, statistics, results, result, analytics, summary, evaluation, findings', contract: 'agreement, treaty, signature, sign, signed, deal, law signed, lease, terms, signed into law, treaty of versailles, contracts, legal document', scroll: 'constitution, declaration, manuscript, history, ancient text, proclamation, edict, decree, magna carta, act', folder: 'archive, directory, project, projects, archives, portfolio, categories', clipboard: 'plan, checklist, survey, inspection, audit, planning, requirements, order form, assessment, order', list: 'to do, todo, tasks, task, backlog, agenda, options, items, menu, steps, ranking, rules, priorities, bullet points', book: 'read, reading, manual, guide, story, books, textbook, dictionary, knowledge, literature, novel, bible, learn more',
  quill: 'poem, poetry, poet, shakespeare, writer, author, ink, feather, writing history', pencil: 'write, edit, writing, design, sketch, change, draw, drawing, pen, amend, amendment, revise, markup, note', mail: 'email, e mail, inbox, newsletter, letter, post, message sent, invitation, emails, post office', chat: 'message, messages, talk, conversation, comments, discussion, feedback, interview, debate, discuss, sms, slack, language, question and answer, reply, response, answer, negotiation, floor debate, answers', bell: 'alert, notification, reminder, alarm, alarm clock, wake up, waking up, wake, notifications, signal bell', send: 'submit, telegram, publish, request, send message, share, outbox, sent, requests, query, dns query, packet, packets', megaphone: 'marketing, promotion, campaign, advertising, announce, announcement, propaganda, ads, advert, nationalism, brand, influencer', news: 'newspaper, press, media, journalism, headline, headlines, blog', calendar: 'leap year, leap years, leap day, date, schedule, month, year, appointment, event, deadline, meeting, week, days, years, each year, booking, annual, every year', stamp: 'approved stamp, passport, visa, seal, certified, licence, license',
  cash: 'money, price, salary, payment, revenue, income, wage, wages, dollars, banknote, cost, costs, budget, sales, funding, finance, prices, fee, pay, spending, economy, economic, capital, profit, economic trouble, economic crisis', coin: 'dollar, currency, tax, taxes, penny, token, bitcoin, crypto, euro, principal, starting money, denarius, starting amount', coins: 'treasury, state treasury, empty treasury, coffers, savings, save, treasure, wealth, gold coins, deposit, interest, reserves, interest earned, assets, gold, silver, interest on interest, compound interest, equilibrium price', growth: 'investment, returns, compounding, invest, investing, stock market, stocks, shares, wealth grows, interest rate, inflation, compound growth, investors, balance grows, higher price', piggy: 'piggy bank, saving, pension, retirement, emergency fund, savings account',
  card: 'credit card, checkout, debit card, debt, credit, pay by card, stripe, payment card', wallet: 'expenses, purse, household budget, allowance', cart: 'basket, shopping cart, add to cart, trolley, demand, demands, ecommerce, online shop', box: 'package, parcel, packaging, shipment, cardboard, unboxing, packing, resources', crates: 'cargo, stockpile, surplus, warehouse, trade, goods for trade, storehouse, stock level, quantity', gift: 'present, reward, bonus, christmas, prize, gifts, donation, rewards', tag: 'price tag, label, sale, discount, coupon, price rises, price falls, price drops, category, low price, offer', receipt: 'invoice, bill to pay, purchase order, invoices, expense', briefcase: 'job, career, professional, consultant, lawyer, management, manager, director, ceo, attorney',
  chart: 'graph, bar chart, measure, metrics, figures, trends, data chart, statistics chart, compare', curve: 'exponential, exponential growth, demand curve, learning curve, function curve, distribution, supply curve', crossing: 'supply and demand, equilibrium, market price, balance point, break even', pie: 'share, portion, pie chart, segment, proportion, fraction, market share', up: 'increase, rise, growth, grow, improve, trend, higher, rising, rises, gain, scale up, improvement, progress, rating up, boom, more', down: 'decrease, loss, price drop, recession, lower, falling, falls, losses, reduce, reduction, rating down, less, depression, shortage, crash',
  target: 'goal, aim, objective, goals, accuracy, focus, purpose, bullseye, objectives, precision, strategy', flag: 'country, nation, state, germany, france, britain, england, italy, spain, russia, austria, serbia, china, japan, india, america, usa, united states, united kingdom, uk, brazil, mexico, canada, turkey, poland, greece, egypt, ukraine, europe, prussia, hungary, austria hungary, belgium, ottoman empire, soviet union, allies, central powers, milestone, country, nation, border, finish, independence, destination, end, territory, nations, countries, state flag, victory flag, marker', trophy: 'win, winner, champion, victory, award, success, achievement, competition, tournament, championship, stronger player, world cup, wins', medal: 'olympics, first place, badge, certificate, honour, grandmaster, achievement badge',
  check: 'done, yes, complete, ok, correct, confirm, valid, pass, passed, finished, test, testing, tested, qa, verify, accept, accepted, true, validation, completed, verified, checked, outcome', cross: 'no, reject, error, fail, failed, wrong, cancel, rejected, delete, false, denied, failure, incorrect, veto, veto override, death, loses', plus: 'add, addition, positive, extra, new, additional, create, pro', minus: 'subtract, negative, subtraction, remove, con', warning: 'danger, risk, caution, hazard, problem, issue, threat, risks, alert sign, blocked, problems, incident, tension, side effect, side effects, crisis warning', info: 'information, about, detail, details, facts, overview, introduction, definition, context', question: 'help, unknown, why, faq, what, how, mystery, doubt, quiz, start question, unsure', search: 'find, lookup, look up, investigate, explore, index, retrieval, magnifier, google, browse, seek, committee review, inspect',
  clock: 'time, hour, hours, minutes, duration, timer, watch time, circadian, circadian rhythm, body clock, wait, minute, real time, time slows, history of time, latency, timing', hourglass: 'waiting, patience, over time, delay, age, ageing, time passes, long term, pending, era', filter: 'funnel, sort, sieve, strain, screening, filtration, cleaning, purify, leads, conversion', lock: 'security, secure, password, private, privacy, encryption, authentication, encrypted, locked, login, log in, sign in, cybersecurity, auth', key: 'access, credentials, permission, unlock, keys, api key, secret, password key', shield: 'protection, protect, safety, defense, defence, insurance, firewall, guard, safe, protected, ozone layer, armour',
  scales: 'law, justice, balance, legal, compare options, compliance, fairness, equality, regulation, rights, laws, ethics, judge, libra, becomes law, weigh', gavel: 'court, judgement, verdict, trial, auction, supreme court, ruling, judiciary, sentence, courts', handshake: 'partnership, cooperation, partner, partners, agree, ally, allies, collaboration, trust, compromise, peace, merger, united, unity, entente, triple alliance, triple entente, onboarding', vote: 'voting, election, ballot, elect, poll, elections, votes, referendum, majority', crown: 'royalty, monarchy, throne, reign, dynasty, kingdom, succession, royal', swords: 'war, battle, fight, combat, wars, rivalry, conflict of arms, attack, civil war, duel, opponent, enemy, declares war, civil wars, enemies, invasions, rebellion', helmet: 'gladiators, spartan, centurion, roman army, roman soldier, sparta, hoplite, trojan', bomb: 'explosion, blast, detonate, assassination, nuclear, atomic bomb, arms race, grenade, powder keg, trigger event, ultimatum', cannon: 'artillery, weapon, weapons, napoleon, guns, gunpowder, firearms, world war', tent: 'camp, camping, circus, nomads, huns, goths, vandals, encampment, visigoths',
  decision: 'choice, choose, options to choose, alternatives, fork, branch, decide, decisions, direction, directions, crossroads, versus', road: 'path, street, highway, way, journey, route, roads, roman roads, travelled path, roadmap', map: 'atlas, navigation, cartography, region, maps, treasure map, trade route, tour, land, territories', pin: 'location, place, address, position, where, destination pin, ip address, spot, gps position, site, local',
  layers: 'stack, tiers, levels, levels of, layer, architecture, stratum, strata, platform', puzzle: 'piece, module, solve, component, part, parts, pieces, components, fit together, jigsaw, extension, complexity', cubes: 'blocks, cube, building blocks, modules, units, lego, containers, tokens, chunks, crystals', recycle: 'cycle, reuse, loop, repeat, circular, recycling, sustainability, feedback loop, refrigerant, refresh, sync, iterate, iteration, continuous, return, renew', download: 'install, save file, receive, get file', upload: 'export file, send file, upload file', arrow: 'next, forward, continue, direction arrow, then, onward, go, thrust, force', play: 'start, begin, watch video, resume, run, beginning', stop: 'halt, prohibit, forbidden, ban, block, pause', percent: 'percentage, rate, ratio, interest percent, vat, probability',
  network: 'nodes, networks, social network, web of, distributed, topology, organisation, organization, blockchain, mesh, embedding, embeddings, structure', spring: 'elastic, tension spring, suspension, bounce', weight: 'mass, heavy, load, kilogram, gravity pulls, pounds, dumbbell, density', lift: 'wing, wings, aerofoil, airfoil, aerodynamics, drag, lift force',
  flask: 'chemistry, experiment, chemical, reaction, science, solution mix, chemicals, beaker, formula lab, chemical reaction, compound', acid: 'acids, toxic, poison, corrosive, acidity', tube: 'test tube, sample tube, blood test', atom: 'atoms, physics, quantum, nuclear physics, element atom, hydrogen, uranium, isotope, helium, particle, particles, fusion, nuclear fusion, energy levels, fission', electron: 'electrons, negative charge, anion, ion, ions', proton: 'protons, positive charge, cation, h ions', neutron: 'neutrons',
  co2: 'carbon dioxide, co 2, greenhouse gas, greenhouse gases, carbon, carbon emissions, exhaled air', oxygen: 'o2, o 2, oxygen gas, ozone, oxygenated', h2o: 'water molecule, h 2o, hydrogen and oxygen', glucose: 'blood sugar, molecule, molecules, compound molecule, organic compound, benzene, chemical structure, polymer, plastic', gas: 'gases, vapour gas, diffusion, refrigerant gas, nitrogen, gas molecules, methane, hot gas, dissolved gas', bubbles: 'bubble, foam, soap, fizz, gas bubbles, bubbling, carbonation, detergent, laundry, wash', pressure: 'compress, high pressure, squeeze, atmospheric pressure, low pressure, pressure builds, stress, compressed',
  prism: 'spectrum, refraction, rainbow, optics, colours, colors, wavelength', wave: 'frequency, waves, vibration, oscillation, light wave, amplitude, electromagnetic, waveform, wavelengths, resonance, gravitational waves', soundwave: 'sound wave, sound waves, acoustic, sound vibrations, pitch, music notes wave, hearing range, tone, vibrations in the air', triangle: 'geometry, pythagoras, angle, trigonometry, shape, hypotenuse', dice: 'chance, luck, random, gamble, uncertainty, odds, randomness, draws', numbers: 'number, digits, count, algebra, multiply, counting, mathematics, quantities, compute result', dream: 'dreams, dreaming, rem, imagination, imagine, wish',
  music: 'song, melody, note, songs, tune, composer, orchestra, musical, concert, playlist, mozart, beethoven, harmony', guitar: 'acoustic guitar, guitars, sound box, soundhole, sound hole, guitar body, soundboard, bass, ukulele, electric guitar, hollow body, wooden body', string: 'strings, plucked string, string vibrates, pluck, violin string, plucking, wire', piano: 'keyboard, keys of a piano, pianist, organ music', drum: 'drums, beat, percussion, drummer', palette: 'art, paint, painting, colour, artist, color, design art, arts, museum of art, renaissance, picasso', mask: 'theatre, theater, drama, actor, play act, opera, carnival, comedy', game: 'gaming, video game, controller, gamer, games, console game, playstation', ball: 'football, soccer, sport, sports, match, team sport, goal scored, kick, basketball, tennis', pawn: 'chess piece, lower rated player, weaker player, player a, beginner', king_piece: 'chess, checkmate, higher rated player, chess king, player b, elo, chess player, stronger opponent', chessboard: 'chess board, board game, chess game, checkers, game result, new rating, each game', whistle: 'referee, foul, coach whistle, kick off, half time',
};
// Words that explanations use all the time and that would otherwise show a plain solid.
const ALSO_SAID = {
  plate: 'hunger, hungry, famine, starvation, appetite', wheat: 'harvest, bad harvest, crop failure', fire: 'anger, rage, craving, passion, craze', sun: 'horizon, daylight', cash: 'earn, earns, earning, earnings, dividend, dividends, refund, lead', gas: 'expand, expands, expansion', atom: 'einstein, physicist, relativity',
  bomb: 'panic, bastille, storming of the bastille', storm: 'fear, cold front, warm front, turmoil', bandage: 'pain, injury, wound, recovery', recycle: 'habit, habits, routine, churn', calendar: 'season, seasons, session, appointment', meat: 'carnivore, carnivores', seed: 'fertiliser, fertilizer, compost',
  dino: 'evolution, extinct', filter: 'selection, natural selection, shortlist, priority', bug: 'adaptation, camouflage', baby: 'offspring, birth, newborn, child', stomach: 'pancreas, gut', people: 'hiring, recruitment, unemployment, unemployed, jury, colony settlers', sailship: 'colony', lock: 'slavery, prison, jail, arrest, crime, detention', quill: 'reform, reforms, petition', clipboard: 'census, assembly',
  temple: 'clergy, priests', code: 'compiler, compile, variable, variables, hash, hashing', eye: 'attention, reflection, perspective, witness, witnesses', curve: 'gradient, slope of the line, mean, median, average, normal distribution', file: 'cookie, cookies, noun, verb, adjective, grammar, syntax, evidence, affidavit', database: 'backup, backups', link: 'merge, merging, join', gears: 'assembly work, friction',
  rocket: 'acceleration, sprint', wheel: 'momentum, inertia, rolling', chip: 'resistance, capacitor, resistor, diode', moon: 'shadow, eclipse, lunar eclipse', river: 'erosion', earthquake: 'subduction', whistle: 'penalty, offside, foul', ball: 'serve, dribble, kick off', muscle: 'warm up, stretch, stretching, endurance, stamina, workout', music: 'chorus, verse, chord, chords, tempo, bridge of a song',
  palette: 'contrast, composition, shading', triangle: 'theorem, proof, proofs', numbers: 'decimal, decimals, integer, integers', gavel: 'appeal, lawsuit, prosecution',
};
const MORE_SAID = {
  lemon: 'lemon juice, lemons, lime, citrus, orange juice, vinegar', eiffel: 'eiffel tower, paris', liberty: 'statue of liberty, statue', hair: 'human hair, hairs, strand of hair', elephant: 'elephants, mammoth', skyscraper: 'skyscrapers, empire state building, burj khalifa, high rise, tower block',
  enzyme: 'helicase, polymerase, dna polymerase, ligase, primase, amylase, protease, lactase, catalyst, ribosome, ribosomes', strand: 'single strand, single strands, two single strands, strands, template strand, leading strand, lagging strand', bottle: 'bleach, detergent, cleaner, drain cleaner, ammonia', xray: 'x ray, x rays, scan, scans, mri', mirror: 'mirrors, reflection, reflected light', lever: 'levers, seesaw, fulcrum', pulley: 'pulleys, block and tackle',
  transformer: 'transformers, substation', redlight: 'red light, infrared, infrared light, long waves, long wavelength', bluelight: 'blue light, ultraviolet, uv light, short waves, short wavelength', redgiant: 'red giant, dying star', tangent: 'tangents, derivative, gradient of a curve, steepness', area: 'area under the curve, integral, integration', prism: 'visible light, white light', bolt: 'gamma rays, gamma ray',
};
// The names the line icons have; each of them is a picture too.
const ICON_IS = { user: 'person', team: 'people', home: 'house', building: 'office', shop: 'shop', factory: 'factory', screen: 'computer', tool: 'wrench', call: 'phonecall', money: 'cash', idea: 'bulb', edit: 'pencil', law: 'scales', food: 'plate', pen: 'pencil', heart: 'love', cloud: 'cloud' };

const PHRASES = new Map();
let longest = 1;
const claim = (words, name) => {
  if (!PHRASES.has(words)) PHRASES.set(words, name);
  longest = Math.max(longest, words.split(' ').length);
};
for (const [name, list] of [...Object.entries(TRUE.SAYS), ...Object.entries(PARTS.SAYS)]) for (const w of list.split(',')) claim(w.trim(), name);
for (const name of Object.keys(ART)) if (!/^solid\d/.test(name)) claim(name.replace('_', ' '), name);
for (const [name, list] of Object.entries(SAID)) for (const w of list.split(',')) claim(w.trim(), name);
for (const [name, list] of Object.entries(MORE_SAID)) for (const w of list.split(',')) claim(w.trim(), name);
for (const [name, list] of Object.entries(ALSO_SAID)) for (const w of list.split(',')) claim(w.trim(), name);

const plain = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['\u2019]s?\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const single = (w) => (w.length > 3 ? w.replace(/ies$/, 'y').replace(/(ch|sh|x|ss)es$/, '$1').replace(/([^su])s$/, '$1') : w);
const known = (words) => PHRASES.get(words) || PHRASES.get(words.replace(/\S+$/, single)) || null;

/** The picture with exactly this name, or one that means the same. */
function picFor(name) {
  const w = plain(String(name || '').replace(/^@/, '').replace(/[_-]/g, ' '));
  if (!w) return null;
  const icon = iconFor(w.replace(/ /g, '-'));
  return known(w) || ICON_IS[icon] || (icon && ART[icon] ? icon : null);
}

// Little words that say nothing about what a picture should show.
const SMALL = new Set('a an the of to in on at by for and or with from into is are it its as be your my our their his her this that per via out up off over so no not'.split(' '));
// These say how much or when. They have a picture when they stand alone, and none beside another word.
const WEAK = new Set('run runs move moves more less fewer higher lower bigger smaller faster slower up down rise rises grow grows growth increase decrease day days year years month months week weeks time start starts end ends play light dark first last high low good bad new old best power hot cold way show shows'.split(' '));
// These stand for so many things that beside another word they prove nothing: "look back", "part two", "a general rule".
const VAGUE = 'help helps how what why who lift lifts loop save saves strength like you someone view look see watch think touch care general state party service order plan project change changes draw call contact post share part parts piece pieces fall falls process system operation work works table answer answers question result results return compare next continue direction side sides supply demand quality top level levels unit units rule rules rate act point points spot position field class course break inside outside opening rest drop drops force reserves resources test correct true false yes complete done pass wait minute hour hours goal set value values form forms body member human host age period area space address letter mark scale balance move step steps key open opens close closes left right front back need needs much many people think thing things name names word words line lines red orange yellow green blue violet purple pink white black brown grey gray'.split(' ');
for (const w of VAGUE) WEAK.add(w);
// What is missing is not to be seen: "no water" is no picture of water.
const ABSENT = /^(?:no|without|lack of|not enough|zero|missing|loss of|absence of|too little)\b(?=.*\S)/i;
// A word can mean another thing in a topic of its own: the shield of a volcano, the plate of a continent.
const HERE = {
  neutral: { spring: 'sprout', autumn: 'leaf', fall: 'leaf' },
  earth: { spring: 'sprout', autumn: 'leaf', shield: 'volcano', stratovolcano: 'volcano', plate: 'earthcore', core: 'earthcore', crust: 'rock', fault: 'earthquake', pressure: 'pressure', cycle: 'recycle', apart: 'volcano', together: 'mountain', sideways: 'earthquake', bed: 'rock', current: 'waves' },
  space: { star: 'sun', core: 'sun', explosion: 'supernova', marble: 'ball', collapse: 'atom', collapses: 'atom', shield: 'satellite', gas: 'gas', probe: 'satellite', ring: 'planet', iss: 'satellite', mir: 'satellite' },
  machines: { teeth: '', tooth: '', power: 'bolt', stroke: 'piston', crankshaft: 'gears', exhaust: 'smoke', intake: 'air', faster: 'gauge', wing: 'plane', plane: 'plane', arm: 'robot', gravity: 'earthcore', drag: 'wind', thrust: 'rocket', strength: 'weight' },
  food: { rise: 'dough', rises: 'dough', cool: 'window', rest: 'hourglass', plate: 'plate', fold: 'dough', culture: 'yeast', starter: 'yeast', net: 'dough', cut: 'scissors', simmer: 'pot', boil: 'pot' },
  body: { memory: 'brain', drill: 'muscle', tiredness: 'sleeper', tired: 'sleeper', beat: 'heart', litre: 'blood', pump: 'heart', cell: 'cell', culture: 'bacteria', plate: 'bloodcell', dream: 'dream', attack: 'virus', memory_cell: 'whitecell', deep: 'moon' },
  history: { wall: 'castle', fall: 'ruin', falls: 'ruin', bastille: 'castle', arm: 'swords', battle: 'swords', raid: 'swords', treaty: 'scroll', ultimatum: 'scroll', power: 'crown', empire: 'colosseum', republic: 'temple', colony: 'sailship', bank: 'bank', court: 'castle', crisis: 'storm', chaos: 'storm', disease: 'virus', executed: 'swords', execution: 'swords' },
  law: { party: 'people', court: 'scales', house: 'capitol', chamber: 'capitol', floor: 'capitol', seal: 'stamp', suit: 'gavel', bill: 'contract', act: 'contract', power: 'capitol', body: 'people', fine: 'cash' },
  money: { interest: 'growth', bond: 'contract', stock: 'curve', share: 'pie', spread: 'crossing', bear: 'down', bull: 'up', balance: 'scales', market: 'shop', supply: 'crates', saving: 'piggy', frost: 'snow', bean: 'coffee', beans: 'coffee' },
  tech: { root: 'server', host: 'server', client: 'laptop', key: 'key', shell: 'terminal', bug: 'bug', tree: 'network', cloud: 'cloud', table: 'database', record: 'database', name: 'book', address: 'pin', window: 'browser', mouse: 'computer', memory: 'chip', web: 'globe', wall: 'shield', packet: 'box', balancer: 'network', worker: 'gears', queue: 'list', gateway: 'network', branch: 'network' },
  sport: { goal: 'ball', match: 'ball', play: 'ball', pitch: 'ball', win: 'trophy', loss: 'down', draw: 'handshake', coach: 'whistle', court: 'ball', bat: 'ball', record: 'medal' },
  maths: { master: 'king_piece', club: 'chessboard', play: 'chessboard', move: 'pawn', root: 'numbers', power: 'up', win: 'trophy', beginner: 'pawn', underdog: 'pawn', favourite: 'king_piece', favorite: 'king_piece' },
  music: { bridge: 'guitar', key: 'piano', scale: 'piano', note: 'music', bow: 'string', beat: 'drum', bar: 'music', pitch: 'soundwave', record: 'music', head: 'guitar', wind: 'whistle' },
  nature: { spring: 'sprout', autumn: 'leaf', net: 'network', food: 'carrot', bark: 'tree', sugar: 'glucose', capsule: 'seed', light: 'sun', energy: 'bolt' },
  science: { compound: 'atom', solution: 'flask', bond: 'atom', base: 'flask', culture: 'bacteria', pump: 'pump', power: 'plug', hour: 'clock', gas: 'gas' },
  sea: { bed: 'waves', current: 'waves', school: 'fish', pull: 'magnet', bulge: 'water', tide: 'hightide', trench: 'trench' },
};
for (const [world, words] of Object.entries(PARTS.MEANS)) HERE[world] = { ...HERE[world], ...words };
/** What the drawing that is being made is about. It says which of its meanings a word has: a pin of a lock, a pin on a map. */
let topic = '', senses = [];
function within(title, make) {
  const before = [topic, senses];
  topic = plain(title);
  senses = PARTS.ABOUT.filter(([re]) => re.test(topic)).map(([, words]) => words);
  try { return make(); } finally { [topic, senses] = before; }
}
/** The meaning a word has in this place, '' where it has no true picture, undefined where nothing is known of it. */
const meant = (word, world) => { for (const set of [...senses, HERE[world] || {}]) for (const w of [word, single(word)]) if (Object.hasOwn(set, w)) return set[w]; return undefined; };
// Verbs that share their letters with a thing: nobody presses a newspaper.
const DOING = [
  [/\b(?:press(?:es|ed|ing)?|hit) (?:the )?(?:enter|return|space|start|ok|send|play|stop|esc\w*|ctrl|alt|shift|a |any |button|key|\w+ (?:key|button))/i, 'thumb'],
  [/\b(?:it|they|both|all|sides?|numbers?|totals?|answers?|results?|passwords?|codes?|details|fingerprints?) (?:do |does )?match(?:es)?\b/i, 'check'],
  [/\b(?:pages?|sites?|images?|apps?|files?|games?|screens?|content|styles?) (?:\w+ (?:to )?)?(?:loads?|loading|appears?)\b/i, 'browser'],
];
const seen = new Map();
/** The picture that suits a label, or null: the longest phrase it holds, and of equals the last, "customer database". */
function guessPic(label, world = 'neutral') {
  const id = `${senses.length || /growth/i.test(label) ? topic : ''}|${world}|${label}`;
  if (seen.has(id)) return seen.get(id);
  // "How sleep works" is about sleep, and nobody sits at a desk.
  const all = plain(label.replace(/^(?:how|why) (.+?) works?$/i, '$1')).split(' ').filter(Boolean), doing = DOING.find(([re]) => re.test(label));
  if (all.length > 1 && ABSENT.test(label) && !known(all.join(' '))) return seen.set(id, null), null;
  let best = doing ? doing[1] : null;
  const strong = all.filter((w) => !SMALL.has(w)).length;
  for (let n = Math.min(longest, all.length); n >= 1 && !best; n--) {
    if (n === 1 && strong > 4) break; // one word of a whole sentence proves little
    for (let i = all.length - n; i >= 0; i--) {
      const part = all.slice(i, i + n), word = part[0], own = n === 1 ? meant(word, world) : undefined;
      if (own === '') return seen.set(id, null), null;
      if (n === 1 && !own && (SMALL.has(word) || (strong > 1 && WEAK.has(word)))) continue;
      const hit = own || known(part.join(' '));
      if (hit) {
        best = hit;
        break;
      }
    }
  }
  // "Frost in Brazil" is about frost.
  const head = /^((?:the |a |your |my )?(?:bank|map|king|queen|book|house|school|city)) of /i.exec(label);
  if (head) best = guessPic(head[1], world) || best;
  const place = best === 'flag' && /^(.{3,}?) (?:in|from|of|over|across) /i.exec(label);
  if (place) best = guessPic(place[1], world) || best;
  // Coins that pile up are the growth of money and of nothing else.
  if (best === 'growth' && world !== 'money' && !/\b(?:money|interest|invest\w*|savings?|bank|pension|economy)\b/i.test(`${topic} ${label}`)) best = world === 'nature' ? 'sprout' : 'curve';
  if (seen.size > 2000) seen.clear();
  seen.set(id, best);
  return best;
}

const hash = (s) => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.codePointAt(0)) >>> 0, 7);

/**
 * What to show for a label. A picture named by the writer comes first, unless the label itself is the name of one.
 * @param world where it is set, as a word can mean something else there
 * @returns the name of a picture; always one
 */
function pictureOf(label, asked, world = 'neutral') {
  const words = plain(label), here = meant(words, world), own = here ?? known(words), hint = asked && !(here === '' && words.includes(plain(asked))) ? picFor(asked) : null;
  return own || hint || guessPic(label, world) || `solid${hash(words) % SOLIDS}:${initial(words)}`;
}

/** What a thing without a picture is marked with: its number, or the first letter of what it is called. */
function initial(words) {
  const all = words.split(' ').filter(Boolean), w = all.find((q) => !SMALL.has(q)) || all[0] || '';
  return /^\d{1,4}$/.test(w) ? w : [...w][0]?.toUpperCase() || '';
}

/** A picture for what it is all about, from its titles, that is not one of the pictures around it. */
function heartOf(titles, around, world) {
  // In a heading these mean nothing: how it works, when it comes, what it does.
  const hollow = /^(?:works?|working|real|comes?|does|do|made|inside|things?|when|what|how|why|who|where|happens?|kinds?|which|way|goes|going|round|again|night|better|whole)$/;
  for (const s of titles) {
    const told = plain(s).split(' ').filter((q) => q && !SMALL.has(q) && !WEAK.has(q) && !hollow.test(q));
    for (const w of told.length ? [told.join(' '), ...told] : []) {
      const pic = guessPic(w, world);
      if (pic && !around.includes(pic) && !/^(?:recycle|gear|cycle|arrow|play|question|solid.*)$/.test(pic)) return pic;
    }
  }
  return null;
}

/** What a letter stands on: a medal of glass, lit from above. */
function medal(p, c) {
  const { theme: t } = p.scene, of = (a, b) => p.scene.gradient(`medal${a}${c.slice(1)}`, b, { x1: 0.2, x2: 0.8, y2: 1 });
  return p.put({ t: 'circle', x: 0, y: 3, r: 42, fill: t.mix(c, '#0b0e2c', 0.4), o: 0.22 }).put({ t: 'circle', x: 0, y: 0, r: 42, fill: of('a', [t.mix(c, '#ffffff', 0.6), c]) }).put({ t: 'circle', x: 0, y: 0, r: 35, fill: of('b', [c, t.mix(c, '#ffffff', 0.22)]) })
    .put({ t: 'path', d: 'M-29 -12A32 32 0 0 1 29 -12A46 26 0 0 0 -29 -12Z', fill: '#ffffff', o: 0.24 });
}

const made = new WeakMap(); // by palette: the shapes of a picture, drawn once
function paintPic(paint, name, hue) {
  const [, mark = ''] = /^solid\d:(.+)$/.exec(name) || [];
  if (!mark) (ART[name] || ART.solid0)(paint, hue || '#7a55e8');
  else medal(paint, hue || '#7a55e8').put({ t: 'text', v: mark, x: 0, y: mark.length > 2 ? 9 : 15, s: [42, 38, 28, 24][mark.length - 1] || 24, b: 760, a: 'middle', fill: '#ffffff' });
  return paint;
}

/** A picture as one shape of an item. @param size how wide its square is */
function drawPic(scene, name, x, y, size, { hue, turn, o, still = false } = {}) {
  const key = `${name}|${/^(?:solid|flag$)/.test(name) ? hue : ''}|${still}`;
  let of = made.get(scene.theme);
  if (!of) made.set(scene.theme, (of = new Map()));
  let got = of.get(key);
  if (!got) {
    const paint = new Paint({ theme: scene.theme, used: {}, gradient: scene.gradient, light: scene.light, prefix: '', fills: {} });
    paintPic(paint, name, hue);
    of.set(key, (got = { els: paint.els, fills: paint.scene.fills }));
  }
  if (scene.prefix) {
    // Its colours carry the name of the drawing they are in.
    for (const [id, g] of Object.entries(got.fills)) scene.fills[scene.prefix + id] = g;
    return group(renamed(got.els, scene.prefix), { x, y, k: size / 100, ...(turn ? { turn } : {}), ...(o === undefined ? {} : { o }), pic: name });
  }
  Object.assign(scene.fills, got.fills);
  return group(got.els, { x, y, k: size / 100, ...(turn ? { turn } : {}), ...(o === undefined ? {} : { o }), pic: name });
}
const renamed = (els, prefix) => els.map((e) => {
  const to = (v) => (typeof v === 'string' ? v.replace(/^url\(#/, `url(#${prefix}`) : v);
  return { ...e, ...(e.fill ? { fill: to(e.fill) } : {}), ...(e.stroke ? { stroke: to(e.stroke) } : {}), ...(e.els ? { els: renamed(e.els, prefix) } : {}) };
});

const NAMES = Object.keys(ART).filter((n) => !/^solid\d/.test(n));
module.exports = { within, heartOf, picFor, guessPic, pictureOf, paintPic, drawPic, hash, NAMES, SOLIDS };
