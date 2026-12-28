'use strict';
// What is inside the things that explanations are about most often, told and drawn already: going into one of these parts
// needs no request, so it is there at once and costs nothing. Everything here is in the form the model writes in.
// Each: which part, what the explanation must be about for it, and the level itself. Where a name could be something else
// ("cell", "core", "nucleus"), `about` decides, and what is not known here goes to the model as ever.

const ALL = [
  { of: /^(?:the )?(?:synap\w*|(?:axon |nerve )?terminals?|nerve endings?|next neuron|gap)$/i, about: /neuron|nerve|brain|think|memory|reflex/i, title: 'Inside a synapse @body', text: `
# parts The gap between two nerve cells
Vesicles: bubbles full of messenger
Neurotransmitter: the messenger itself
Cleft: a gap of 20 millionths of a mm
Receptor: waits on the other side
say Two nerve cells never touch. Between them is a gap, and the message has to cross it as a chemical.
# How the message gets across
Vesicle -> Cleft: opens and lets it out
Cleft -> Receptor: drifts across
Receptor -> Next cell @neuron: lets charge in
note Cleft: under a thousandth of a second
say A signal arrives, and the vesicles empty into the cleft. The messenger drifts across, fits into a receptor, and the next cell fires.
# cause Why it has to be cleared away
Messenger stays -> Receptor stays open: nothing takes it out
Receptor stays open -> No new signal @cross: the cell cannot tell them apart
say Afterwards the messenger is taken back or broken down. Many medicines work right here: they slow that down, so the signal lasts longer.
gist Nerve cells hand on their message as a chemical, because a gap lies between them.
ask Why can a signal go only one way through a synapse? | *Only one side has the messenger | The gap closes | The other side is faster | why: the vesicles are on one side and the receptors on the other` },
  { of: /^(?:the )?(?:nephrons?|filters?|cortex|glomerul\w+)$/i, about: /kidney|urine|blood/i, title: 'Inside a nephron @body', text: `
# parts One of a million filters
Glomerulus: a knot of tiny vessels
Capsule: catches what is pressed out
Loop of Henle: takes the water back
Collecting duct: leads to the bladder
say Each kidney has about a million of these. Blood is pressed through the glomerulus, and the capsule catches the liquid.
# worked How much comes back
given: filtered a day = 180 litres, urine = 1.5 litres
180 - 1.5 = 178.5: goes back into the blood
answer: over 99 percent comes back
say A hundred and eighty litres are filtered every day, but only one and a half leave you. The rest is taken back.
# steps Three things it does
Press: small things out of the blood
Take back: water, sugar, salt
Send away: urea and what is too much
say So it does not pick out the waste. It throws everything small out, and then takes back what is worth keeping.
gist A nephron empties the blood of everything small and takes back what the body needs.
ask Sugar shows up in the urine. What does that hint at? | *More sugar than can be taken back | The filter is torn | Too little water | why: it is filtered always, but normally all of it is taken back` },
  { of: /^(?:the )?(?:cell )?membranes?$/i, about: /cell|nerve|neuron|virus|bacter|biolog/i, title: 'Inside a cell membrane @body', text: `
# parts A wall two molecules thick
Lipid heads: like water
Lipid tails: fear water
Channel: a gate for one kind of ion
Pump: pushes against the stream
say The membrane is two layers of fat molecules. Their heads like water and their tails fear it, so they line up by themselves.
# compare Two ways through
: Channel @filter, Ion pump @battery
Direction: downhill, uphill
Energy: none, one ATP
Speed: millions a second, about 100 a second
say Through a channel things flow by themselves, where there is less. A pump works the other way and has to be paid with energy.
gist The membrane holds itself together because its tails flee from water, and gates decide what gets through.
ask Why does alcohol pass without a gate? | *It mixes with fat and with water | It is a large molecule | The pumps carry it | why: small molecules that dissolve in fat slip through the layer itself` },
  { of: /^(?:the |a )?mitochondri(?:a|on)$/i, title: 'Inside a mitochondrion @body', text: `
# parts The power station of the cell
Outer membrane: the smooth skin
Cristae: folds, for more room
Matrix: sugar is taken apart here
ATP synthase: a turbine that makes ATP
say The inner skin is folded into cristae. That makes room for thousands of tiny turbines, the ATP synthase.
# cause How it makes energy
Sugar is taken apart -> Electrons are set free: with the oxygen you breathe
Electrons are set free -> Protons are pumped out: they pile up like water behind a dam
Protons are pumped out -> The turbine turns: they rush back through it
The turbine turns -> ATP: the money every cell pays with
say It works like a dam. Protons are pumped up on one side, rush back through the turbine, and the turning makes ATP.
# worked How much ATP you turn over
given: 50 g of it in the body, 50,000 g made in a day
50000 / 50 = 1000: so often each one is used again
answer: a thousand times a day
say You hold about fifty grams of ATP, yet you make around your own weight of it each day. Every bit is used a thousand times.
gist A mitochondrion lets protons fall back through a turbine, and that charges the ATP which every cell runs on.
ask What stops first when the oxygen is gone? | *The pumping of protons | The folds | The outer skin | why: oxygen takes the electrons at the end, without it nothing moves on` },
  { of: /^(?:the |a )?chloroplasts?$/i, title: 'Inside a chloroplast @nature', text: `
# parts Where light becomes sugar
Grana: stacks that catch the light
Thylakoid: one disc of a stack
Stroma: the liquid where sugar is made
say The green stacks are the grana. Their discs catch the light, and the sugar is made in the liquid around them.
# Two jobs, hand in hand
Light @sun -> Grana: hits the chlorophyll
Grana -> Stroma: energy (ATP)
Stroma -> Sugar @sugar: builds it from CO2
say First the grana turn light into energy and split water, which sets oxygen free. Then the stroma spends that energy on building sugar out of the air.
gist The stacks catch the light, the liquid around them turns it into sugar.
ask A plant stands in the dark. What can it no longer do? | *Charge up the energy for sugar | Take in air | Drink water | why: the stacks need light, and the sugar needs what they make` },
  { of: /^(?:the )?(?:stoma|stomata|pores?|guard cells?|(?:palisade|spongy) (?:cells?|layer)|epidermis|leaf|leaves)$/i, about: /leaf|leaves|plant|photosynth|tree|transpir/i, title: 'Inside a leaf @nature', text: `
# parts A leaf from the side
Cuticle: wax, keeps the water in
Palisade cells: full of chloroplasts
Air spaces: room for the air
Vein: brings water, takes sugar away
Stoma: a pore that opens and shuts
say A leaf is thinner than a coin and has four floors. At the top the light is caught, and at the bottom the pores let the air in.
# cause Why the pores close at noon
Hot dry air -> Water is lost: through the open pore
Water is lost -> Guard cells go limp: they hold the pore open only when full
Guard cells go limp -> The pore closes @lock: the leaf saves its water
say Two guard cells stand around each pore. Full of water they bend and open it. When it gets too dry they go limp and it shuts.
gist A leaf lets air in through pores and shuts them when water runs short.
ask Why does a plant grow less on a hot dry day, in spite of all the sun? | *Closed pores let no CO2 in | Too much light harms sugar | The roots stop | why: with the pores shut it saves water, but the air for sugar stays outside` },
  { of: /^(?:the )?(?:alveol\w*|air sacs?)$/i, title: 'Inside an air sac @body', text: `
# zoom From the lungs to the air sac
Lungs -> Bronchi -> Air sac
Air: on the inside
Wall: a thousandth of a millimetre
Blood: on the outside
say At the end of the finest pipes sit three hundred million little bags. Air is on one side of their wall, blood on the other.
# compare What goes which way
: In, Out
Gas: oxygen, carbon dioxide
From: air, blood
To: blood, air
Why: more of it in the air, more of it in the blood
say Nothing pumps the gases. Each of them drifts to where there is less of it, and the wall is so thin that it takes a quarter of a second.
# scale Spread out flat
A sheet of paper: 0.06 m²
Your skin: 2 m²
All air sacs: 70 m²
say Spread out they would cover seventy square metres, a whole flat. That is why each breath is enough.
gist The walls of the air sacs are so thin and so many that oxygen simply drifts into the blood.
ask Smoking tears the thin walls between air sacs. Why does that make one breathless? | *There is less surface left | The air gets thicker | The blood stops | why: fewer and larger bags have far less wall for the oxygen to pass` },
  { of: /^(?:the )?(?:combustion chambers?|cylinders?|pistons?|spark plugs?|combustion)$/i, about: /engine|car|motor|fuel|petrol|diesel/i, title: 'Inside a cylinder @machine', text: `
# parts One cylinder, cut open
Spark plug: lights the mixture
Intake valve: lets air and fuel in
Exhaust valve: lets the gas out
Piston: is pushed down
Connecting rod: hands the push on
Crankshaft: turns it into a spin
say The mixture burns above the piston and pushes it down. The rod hands that push to the crankshaft, which turns it into a spin.
# cycle Four strokes, over and over
Intake: air and fuel come in
Compression: squeezed to a tenth
Power: it burns and pushes
Exhaust: the gas is pushed out
say Only one stroke of four does work: power. The other three make ready for it, and the turning crankshaft carries them along.
# worked How often at motorway speed
given: turns = 3000 a minute, one spark = 2 turns
3000 / 2 = 1500: sparks a minute
1500 / 60 = 25: every second
answer: 25 little explosions a second, in each cylinder
say At three thousand turns a minute, each cylinder fires twenty-five times a second. That is why you hear a hum and not a knock.
gist A cylinder burns a little fuel at the right moment, and one push in four carries all the rest.
ask Why does an engine need a starter? | *Its first compression needs a push | The fuel is cold | The spark is too weak | why: without a turning crankshaft nothing squeezes the first mixture` },
  { of: /^(?:the )?compressors?$/i, about: /pump|fridge|refriger|cool|air.?con|heat|freez/i, title: 'Inside a compressor @machine', text: `
# steps What happens to the gas
Let in @fan: cool gas, 3 bar
Shut in @lock: the inlet closes
Squeeze @compress: less room, 18 bar
Let out @flame: hot gas, 70 °C
say The compressor lets cool gas in, shuts it in, and squeezes it into less room. What comes out is the same gas, but hot.
# cause Why squeezing makes it hot
The wall moves in -> Molecules are hit harder: like a ball that meets a bat
Molecules are hit harder -> They fly faster: the push stays in them
They fly faster -> The gas is hotter: heat is nothing else
say A molecule that meets a wall moving towards it bounces off faster than it came. Faster molecules are what we call hot.
# myth Does it make the heat?
think: The compressor heats the house.
fact: Most of the heat comes from outside.
why: It only lifts that heat to where it is wanted. For 1 kWh it brings along 2 or 3 more.
say The compressor does not make most of the heat. It takes heat that is there already and lifts it to a temperature you can use.
gist A compressor makes gas hot by pushing its molecules together faster than they were flying.
ask A bicycle pump gets warm at the bottom. Why? | *The air in it is squeezed | It rubs on the ground | Your hand warms it | why: squeezed air is hot air, the same as in the compressor` },
  { of: /^(?:the )?(?:electrolyte|separator|anode|cathode|cells?|ions?)$/i, about: /batter|charge|electric car|lithium|phone/i, title: 'Inside a battery cell @tech', text: `
# parts Two sides and a wall
Anode: holds lithium when it is full
Cathode: wants the lithium
Separator: lets only ions through
say A charged cell has its lithium on the wrong side. It would like to get over to the cathode, and that wish is the voltage.
# Two ways to the other side
Anode -> Cathode: ions, through the wall
Anode -> Lamp @bulb: electrons, through the wire
Lamp -> Cathode: they meet the ions again
say Each lithium atom comes apart. The ion goes through the wall, but its electron has to go around, through your phone. That detour is the current.
# plot Why the last fifth takes so long
y = 100 * (1 - e^(-x/25)): Charge
x: 0 to 120 minutes
points: 40
say Filling it up is like finding a seat in a cinema. At first there is room everywhere, but the last ones have to look for a place.
gist A battery sends its ions through the wall and forces the electrons to go round, and that way round drives your phone.
ask What would happen if the wall let electrons through? | *It would run empty and get hot | It would charge faster | Nothing | why: nobody would need the wire any more, and all the energy would become heat` },
  { of: /^(?:the )?(?:reactor(?: core)?|fuel rods?|fission|uranium|core)$/i, about: /nuclear|reactor|atom|uranium/i, title: 'Inside a reactor core @science', text: `
# One atom sets off the next
Neutron @atom -> Uranium @atom: hits it
Uranium -> Heat @flame: splits, flies apart
Uranium -> New neutrons @spark: 2 or 3 of them
New neutrons -> Uranium: hit the next ones
say A neutron hits a uranium atom, and it splits. Heat is set free and two or three new neutrons, and each of these can split another.
# cause How it stays calm
Rods go in @down -> Neutrons are swallowed: boron or cadmium eats them
Neutrons are swallowed -> One in, one out @cycle: each split sets off just one more
One in, one out -> Steady heat: neither fading nor growing
say Control rods swallow the neutrons that are too many. If each split sets off exactly one more, the heat stays the same.
# scale The same heat from
Uranium pellet: 7 g
Coal: 800000 g
say One pellet no larger than a fingertip gives as much heat as about eight hundred kilos of coal.
gist In the core each split sets off the next one, and the rods keep it at exactly one.
ask What do the rods do in an emergency? | *Drop in all the way | Come out | Heat up the water | why: with all of them in, too few neutrons are left to go on` },
  { of: /^(?:the )?(?:nucleus|protons?|neutrons?|atomic nucleus)$/i, about: /atom|element|chemist|physic|radioact|isotope/i, title: 'Inside the nucleus of an atom @science', text: `
# zoom From the atom to the quark
Atom -> Its nucleus @atom -> Proton @plus
Up quark @plus: two of them
Down quark @minus: one of them
Gluons @link: hold them together
say In the middle of the atom sits the nucleus, made of protons and neutrons. Each of these is made of three quarks.
# scale If the atom were a stadium
The nucleus @pin: 0.001 m, a pinhead
Atom: 100 m, the stadium
say If the atom were a stadium, the nucleus would be a pinhead in the middle of the field. Nearly all the weight sits in that pinhead.
# cause Why it does not fly apart
Protons push each other away @plus -> A stronger force is needed @magnet: like charges repel
A stronger force is needed -> The strong force holds them: a hundred times stronger, but only when they touch
say Protons repel each other, and hard. But when they touch, the strong force holds them, a hundred times stronger than the push.
gist The nucleus is a tiny knot of protons and neutrons, held by a force that only works when they touch.
ask Why are very large nuclei radioactive? | *The push reaches further than the hold | They have no neutrons | They are too hot | why: every proton pushes all the others, but is held only by its neighbours` },
  { of: /^(?:the )?(?:cochlea|inner ear|hair cells?)$/i, title: 'Inside the cochlea @body', text: `
# steps From a shake to a sound
Knock @bell: the stirrup taps on the window
Wave @wave: runs through the liquid
Bend @hair: tiny hairs are bent
Nerve signal @bolt: the nerve carries it on
say The last little bone taps on a window. Behind it liquid begins to swing, and thousands of tiny hairs are bent by it.
# spectrum Each place has its own note
Entrance -> Tip: 20000 to 20 Hz
Whistle: 4000
Voice: 500
Double bass: 60
say The cochlea is like a rolled up piano. High notes shake the hairs at the entrance, low ones those at the tip.
# myth Do the hairs grow back?
think: Ears get used to noise and recover.
fact: What is broken stays broken.
why: You are born with about 15,000 of these cells in each ear, and no new ones come.
say After a loud night the ringing goes away, but some hair cells may not come back. We cannot grow new ones.
gist The cochlea sorts sound by place: every note bends its own hairs.
ask Why do old people often lose the high notes first? | *Those hairs sit at the entrance | High notes are quieter | The nerve gets shorter | why: every sound passes there, so these hairs are worn the most` },
  { of: /^(?:the )?(?:retina|macula|rods?|cones?)$/i, about: /eye|see|sight|vision|light/i, title: 'Inside the retina @body', text: `
# compare Two kinds of cells that see
: Rods @moon, Cones @palette
How many: 120 million, 6 million
Good at: dim light, colour
Where: around the edge, in the middle
say The retina has two kinds of cells. The rods see in the dark, but only grey. The cones see colour, and need more light for it.
# How light becomes a signal
Light @sun -> Cone @eye: hits a dye in it
Cone -> Nerve cell @neuron: the dye changes its shape
Nerve cell -> Brain: about a tenth of a second
say Light bends a dye inside the cell. That is the only step where light matters: after it, everything is electricity.
# myth Where do colours come from?
think: The eye sees each colour.
fact: It has three kinds of cones, and compares them.
why: Yellow is what the brain says when red and green cones both answer. A screen makes use of that.
say A screen has only red, green and blue lights. It never shows real yellow, and yet you see it, because you compare just three signals.
gist Two kinds of cells turn light into signals, and the brain works out the colours from only three of them.
ask Why do you see a faint star better when you look a little past it? | *The rods lie around the middle | The pupil opens | The star moves | why: the middle has only cones, and they need more light` },
  { of: /^(?:the )?(?:cartilage|meniscus|synovial fluid|knee|joints?)$/i, about: /knee|joint|bone|skelet|walk|run|arthr/i, title: 'Inside a knee joint @body', text: `
# parts The knee, cut open
Cartilage: smoother than ice on ice
Meniscus: spreads the load
Synovial fluid: oils it
Ligament: holds the bones in line
say Between the bones lie two layers that spare them: smooth cartilage on the ends, and the meniscus as a cushion between.
# bar What the knee carries, in body weights
Standing: 0.5
Walking: 3
Stairs: 4
Running: 7
say With every step on the stairs a knee carries about four times your weight. When you run it is up to seven.
gist A knee lasts because smooth cartilage slides and a cushion spreads the load.
ask Why does cartilage heal so slowly? | *No blood vessels run through it | It is too soft | It is never used | why: food only gets in with the fluid that is pressed in and out as you move` },
  { of: /^(?:the )?(?:magma chambers?|magma reservoir|chamber)$/i, about: /volcan|erupt|magma/i, title: 'Inside a magma chamber @earth', text: `
# parts Where the magma waits in the volcano
Magma chamber: melt and crystals, like slush
Main vent: the way up
Crater: the way out
say A magma chamber is no lake of fire. Most of the time it is more like slush: hot crystals with a little melt between them.
# cause What wakes it up
Fresh magma comes from below -> It gets hotter: the slush melts
It gets hotter -> Gas is set free: water and CO2 can no longer stay dissolved
Gas is set free -> The roof cracks @fire: the pressure looks for a way out
say Fresh hot magma from below can wake it within weeks. The slush melts, gas is set free, and the pressure cracks the roof.
# spectrum How thick it is decides
Runny -> Stiff: 45 to 75 % silica
Hawaii: 50
Vesuvius: 57
Mount St Helens: 64
say Runny magma lets its gas go and flows. Stiff magma holds it in, until it blows. That is why some volcanoes ooze and others explode.
gist A chamber erupts when fresh heat sets gas free and stiff magma will not let it out.
ask Which one is more dangerous to stand beside? | *One with stiff magma | One with runny magma | Both the same | why: stiff magma traps gas until it bursts` },
  { of: /^(?:the )?(?:generators?|alternators?|dynamo|rotor|stator)$/i, about: /power|dam|wind|turbine|electric|station|dynamo|motor/i, title: 'Inside a generator @machine', text: `
# parts A motor, turned by hand
Magnet: makes the field
Coil: copper wire, wound many times
Shaft: is turned from outside
say There are only two things in there that matter: a magnet and a coil of copper wire. One of them turns past the other.
# cause Why turning makes current
The magnet goes past -> The field in the wire changes: now stronger, now weaker
The field in the wire changes -> Electrons are pushed: Faraday found that in 1831
Electrons are pushed -> Current flows: to and fro, 50 or 60 times a second
say What counts is the change. A magnet that stands still does nothing, but one that sweeps past pushes the electrons in the wire.
# plot The current it gives
y = 325 * sin(2 * pi * x / 20): Voltage
x: 0 to 60 milliseconds
say So the current swings to and fro, once for each turn. Fifty times a second in Europe, sixty in America.
gist A generator pushes electrons by sweeping a magnet past a wire.
ask You switch on more lamps. What does the generator feel? | *It gets harder to turn | It turns more easily | Nothing | why: the current makes a field of its own that holds the magnet back` },
  { of: /^(?:the )?(?:nucleus|dna|genes?|chromosomes?|cell nucleus)$/i, about: /cell|biolog|protein|gene|dna|body|virus/i, title: 'Inside the cell nucleus @body', text: `
# zoom From the nucleus to a letter
Nucleus -> DNA -> One rung
A: always with T
C: always with G
say In the nucleus lies the DNA, a ladder twisted into a spiral. Each rung is a pair of letters, and there are only four of them.
# From plan to protein
DNA -> Messenger RNA: one gene is copied
Messenger RNA -> Ribosome: carries the copy out
Ribosome -> Protein: builds it, letter by letter
say The plan itself never leaves the nucleus. A copy of one gene goes out, and a ribosome reads it and builds the protein.
# scale How much fits in there
Nucleus: 0.000006 m
DNA of one cell @dna: 2 m
say Two metres of DNA are packed into a nucleus of six thousandths of a millimetre. That is like forty kilometres of thread in a tennis ball.
gist The nucleus keeps the plan safe and lets only copies out.
ask A skin cell and a nerve cell have the same DNA. Why are they so different? | *They read different genes | One has lost some | Their letters differ | why: each cell copies only the genes it needs` },
];
const lines = new WeakMap();
const linesOf = (e) => { if (!lines.has(e)) lines.set(e, e.text.trim().split('\n')); return lines.get(e); };

/** @param name the part they mean  @param story { title, world, words: what it is about }  @returns { title, lines } or null */
function inside(name, { title = '', words = '' } = {}) {
  const said = String(name || '').trim(), e = said && ALL.find((x) => x.of.test(said) && (!x.about || x.about.test(`${title} ${words}`)));
  return e && !title.startsWith(e.title.replace(/ @\w+$/, '')) ? { title: e.title, lines: linesOf(e) } : null;
}

module.exports = { inside, INSIDE: ALL };
