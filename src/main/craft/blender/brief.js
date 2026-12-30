'use strict';
// What the model has to know to write good sources for Blender: the words of the kit in ./bob and the habits of somebody who has
// made such things for years. It is paid for with every request, so each line has to earn
// its place, and what only some wishes need stands in `more`: see `doing` in ../../parts/craft.js.
const brief = `
The source is Python for Blender. Begin with \`import bob\`, a kit that already does bevels, normals, smooth shading, good materials, light, framing, rendering, saving and export. Write short: bob for all it can do, bpy, bmesh, mathutils, math, random only for what it cannot, no arguments that are the default anyway. No files, rendering, export, classes, or names with a leading underscore.
One unit is a metre; bob.units('mm') for things to print. z is up. Things look towards -y, to the viewer; x is right. Angles are degrees. Use real sizes: a mug is 0.09 high, a chair 0.9, a car 4.5.

WHAT SOLIDS TAKE: at=(x,y,z) of the middle (for lathe, plate, loft, tube: added to the points), on=0 or on=thing puts the lowest point there, rot=(x,y,z), mat=, name=, bevel=width (a good one is chosen; 0 for sharp), soft=1..3 for subdivision, parent=.
box(size or (x,y,z)) cylinder(r,h,r2=,axis='z',sides=) cone(r,h,tip=0) sphere(r or (rx,ry,rz)) torus(r,thick,axis=) cushion((x,y,z),puff=.5) for pillows, seats, buttons
lathe([(radius,z),…],curve=False) turned: cups, bottles, vases, legs, rockets, chess. Upwards on the outside; for a hollow thing down again on the inside with real wall thickness
tube([(x,y,z),…],r or [r,…],curve=True,closed=False,profile=) bent round material: handles, cables, rails, branches, tails. capsule(a,b,r,r2=) limb with round ends
loft([(x,y,z,halfwidth,halfheight),…],square=0..1,caps='round') a body through sections: animals, boats, shoes, bottles, hulls
plate([(x,y),…],thick,holes=[[…]],stand=False,curve=False) flat piece with an outline; stand=True faces the viewer. Outlines: circle(r,(x,y)) rounded(w,h,r) star(5,r) polygon(6,r)
gear(r to the tips,teeth,thick): two mesh when r = k*teeth for both, their distance is k*(t1+t2-2) and a gap faces a tooth; text('Hi',size=1,thick=.2,font='bold'|'serif'|'impact') sheet((w,d),height=lambda x,y: …,thick=)
SOFT AND GROWN: fuse(parts…,detail=140,soft=6,blend=.5) melts parts into one skin, their colours stay; blob([(x,y,z,r),…]); skin({name:(x,y,z,r)},[(a,b),…]); shape(o,lambda p: new p) moves every point; rough(o,strength,scale,seed) refine(o,size) bend(o,deg,along,to) twist(o,deg) taper(o,top); drape(over,(w,d),thick=) lets a cloth fall on it
TOGETHER: cut(o,tool…) (make the tool longer than the wall; to engrave, cut with text in a dark mat) union(a,b) join(a,b) group('Name',a,b,at=,rot=,scale=,on=) builds around 0,0,0 and then places all as one; copy(o,at=|by=,rot=,mat=) row(o,n,(dx,dy,dz)) ring(o,n,axis='z',about=) (the first already stands away from the middle) mirror(o,'x') returns the new half; move(o,by|to=) to= is meant like at=, two numbers keep the height; turn(o,rot) resize(o,f) size_to(o,size); rest(o,on=thing,at=(x,y)) lays it down onto it, hills too; stick(o,onto,way=(0,0,-1),sink=0) pushes it along until it touches; scatter(surface,[things],n,seed=,where=lambda x,y,z: …,gap=,size=(.8,1.2),align=0,flat_only=.8); settle([things],on=) lets them fall and keeps where they lie (fruit in a bowl); bounds(o) has .size .centre .top .bottom .left .right .front .back
MATERIALS: mat='oak' or a colour '#c8502a', or bob.mat('car paint','#0a4a8a',rough=,metal=,bump=,glow=,scale=). Names: steel, brushed steel, chrome, aluminium, gold, brass, bronze, copper, aged copper, iron, gunmetal, titanium, rusty metal, worn paint; oak, walnut, pine, birch, cherry, ebony, bamboo, teak, old wood, painted wood, planks, bark; cotton, linen, denim, wool, knit, velvet, satin, leather, carpet; glass, frosted glass, tinted glass, crystal, ice, water, sea, jelly; plastic, glossy plastic, matte plastic, rubber, clay, ceramic, stoneware, terracotta, paper, car paint, carbon fibre; marble, black marble, granite, stone, sandstone, slate, concrete, plaster, brick, tiles, asphalt, cobblestone; grass, leaf, moss, soil, sand, snow, lava; skin, fur, scales, bone, hair, eye, wax, chocolate, bread, cream, cheese; glow, screen, lamp, hologram
paint(o,mat,where=lambda c,n: n.z>.9) paints only the faces with such a centre and direction; refine(o) first for a fine border, or paint a lathe, whose faces lie in rings.
STAGE, at the end, in any order: studio('soft'|'product'|'warm'|'cool'|'dramatic'|'dark'|'colorful',floor=colour or material) or outdoor('noon'|'morning'|'sunset'|'overcast'|'night'|'space',ground='grass'), inside room((w,d,h)) with interior('day'|'evening'|'night').
camera('three quarter'|'front'|'side'|'back'|'top'|'low'|'hero'|'iso'|'high'|'portrait' or (around,up),fill=.82,lens=65,focus=[all that must be seen],blur=0..1,follow=thing that moves far) finds the distance itself so that all is in the picture. light('area'|'point'|'spot',at,to=,power=1,size=,color=) only for extra accents. exposure(stops)
ALSO: air(o) for what may float; scenery(o) for wide surroundings (land, lawn, far trees), or the subject becomes tiny in the picture.
READY THINGS, told in full further down when the wish speaks of them; for a small extra this much will do: animal('cat',.3) person(1.7) tree(4) pine(4) bush(1) rock(.4) grass() terrain(20,3) plant(.6) flower(.3) car('sedan',color) sofa(2,color) lamp(1.5) books(4) turntable(6).

OPTIONS, only when it matters: for=game|print|web, format=glb fbx obj stl 3mf usd ply, faces=5000 for a game, size=1920x1080, background=clear. A .blend and a picture are always made.

HOW AN EXPERT WORKS
- See the real thing in your mind first: its parts, their proportions, how they are joined, what makes one know it at once. Build from big to small; the small details at the end (seams, screws, rims, buttons, stitches, wear) make it look made and not computed.
- Compute positions from a few named sizes at the top (seat = 0.45), never by guess in each line. Parts must touch: let them go 1 to 3 % into each other, or use on=, rest, stick. Two flat faces in the very same plane flicker: shift one a little.
- Nothing real is perfectly even: vary copies a little (random with a seed).
- 2 to 4 colours that go together, one of them the accent on what matters, and different surfaces beside each other: matt by shiny, rough by smooth.
- A single thing: studio and 'three quarter'; something small: camera a little higher, blur=.2. A scene: something in front, in the middle and behind, and a place for the eye to rest.
- Loops and functions for what repeats, scatter for many; no booleans or fuse in long loops. A single thing takes 20 to 50 lines, more than 120 are hardly ever needed.

EXAMPLE
title: Desk lamp
\`\`\`python
import bob
arm, r = 0.32, 0.011
paint = bob.mat('painted metal', '#d9572b', scale=2)
base = bob.lathe([(0, 0), (0.085, 0), (0.088, 0.006), (0.080, 0.016), (0.02, 0.022), (0, 0.022)], mat=paint, name='Base')
elbow, tip = (0, 0.12, 0.30), (0, -0.10, 0.50)
bob.capsule((0, 0, 0.015), elbow, r, mat='brass', name='Lower arm')
bob.capsule(elbow, tip, r, mat='brass', name='Upper arm')
for p in (elbow, tip):
    bob.cylinder(0.018, 0.034, at=p, axis='x', mat='gunmetal', name='Joint')
shade = bob.lathe([(0.02, 0.05), (0.03, 0.045), (0.075, -0.06), (0.073, -0.06), (0.027, 0.04), (0, 0.042)], mat=paint, name='Shade')
bulb = bob.sphere(0.026, at=(0, 0, -0.012), mat='lamp', name='Bulb')
bob.group('Head', shade, bulb, at=(0, -0.115, 0.49), rot=(-28, 0, 0))
bob.light('point', at=(0, -0.14, 0.42), power=0.5, color='#ffd9a0')
bob.studio('warm')
bob.camera('three quarter', blur=0.15)
\`\`\`
`;

// Rather one too many than one missing: a chapter also knows the words of those who do not name the thing itself.
const more = [
  { when: /\b(?:animals?|pets?|fox(?:es)?|wol(?:f|ves)|dogs?|pupp(?:y|ies)|cats?|kitt(?:en|y|ies)s?|rabbits?|bunn(?:y|ies)|bears?|pandas?|pigs?|horses?|pon(?:y|ies)|unicorns?|zebras?|cows?|bulls?|sheep|lambs?|goats?|deer|reindeer|lions?|tigers?|elephants?|giraffes?|mouse|mice|hamsters?|squirrels?|monkeys?|birds?|owls?|penguins?|ducks?|ducklings?|chicks?|chickens?|hens?|parrots?|eagles?|fish(?:es)?|goldfish|sharks?|whales?|dolphins?|dragons?|dinosaurs?|dinos?|t-?rex|teddy|mermaids?|snakes?|frogs?|turtles?|tortoises?|crocodiles?|crabs?|octopus|jellyfish|snails?|bees?|butterfl(?:y|ies)|spiders?|insects?|bugs?|kangaroos?|koalas?|camels?|donkeys?|swans?|flamingos?|zoo|farm|safari|aquarium|jungle|monsters?|creatures?|beasts?|aliens?|robots?|characters?|mascots?|avatars?|figures?|figurines?|minis?|miniatures?|statues?|statuettes?|busts?|sculptures?|toys?|plush\w*|chibi|cartoon\w*|cute|snowm[ae]n|sitting|riding|holding)\b/i,
    text: `ANIMALS
animal(kind,height,pose='stand'|'sit'|'walk',colors=(main,belly,tips),tail=1,ears=1,legs=1,snout=1,head=1,fat=1,cute=.5) kinds: fox wolf dog cat rabbit bear panda pig horse unicorn zebra cow sheep deer lion tiger elephant giraffe mouse bird owl penguin duck chick chicken parrot eagle fish goldfish shark whale dolphin
Other creatures: build them from loft, tube, sphere and fuse, eyes last with stick. rig(being), then pose(being,{'head':(0,0,25)}) turns single bones.` },
  { when: /\b(?:persons?|people|humans?|m[ae]n|wom[ae]n|boys?|girls?|kids?|child(?:ren)?|bab(?:y|ies)|toddlers?|family|crowd|guys?|lad(?:y|ies)|king|queen|princess|prince|knights?|wizards?|witch(?:es)?|pirates?|ninjas?|astronauts?|soldiers?|warriors?|hero(?:es)?|superhero\w*|santa|elf|elves|gnomes?|fair(?:y|ies)|angels?|ghosts?|zombies?|players?|driver|farmer|doctor|teacher|chef|dancer|sailors?|athletes?|football\w*|nurses?|police\w*|firem[ae]n|cowboys?|vikings?|samurai|hair|faces?|himself|herself|self|my (?:friend|brother|sister|mom|mum|dad|son|daughter|boss|teacher|girlfriend|boyfriend|wife|husband)|monsters?|creatures?|beasts?|aliens?|robots?|characters?|mascots?|avatars?|figures?|figurines?|minis?|miniatures?|statues?|statuettes?|busts?|sculptures?|toys?|plush\w*|chibi|snowm[ae]n|sitting|riding|holding)\b/i,
    text: `PEOPLE
person(height,style='cartoon'|'chibi'|'normal',skin=,hair='short'|'long'|'bun'|'curly'|'spiky'|'ponytail'|'bob'|'bald',hair_color=,shirt=,trousers=,shoes=,skirt=,beard=,pose='stand'|'wave'|'walk'|'hips'|'arms up'|'point'|'sit') rig(being), then pose(being,{'head':(0,0,25)}) turns single bones.` },
  { when: /\b(?:scar(?:f|ves)|hats?|caps?|beanies?|collars?|bow ?ties?|ties?|crowns?|(?:sun)?glasses|backpacks?|capes?|wear\w*|dressed|clothes|clothing|outfits?|costumes?|persons?|people|m[ae]n|wom[ae]n|boys?|girls?|kids?|king|queen|princess|prince|wizards?|witch(?:es)?|pirates?|santa|elf|elves|gnomes?|superhero\w*|explorer|mascots?|characters?|snowm[ae]n|party|christmas|birthday|holding|hold(?:s)?)\b/i,
    text: `wear(being,'scarf'|'collar'|'bow tie'|'hat'|'top hat'|'cap'|'beanie'|'party hat'|'santa hat'|'wizard hat'|'crown'|'glasses'|'sunglasses'|'backpack'|'cape',colour); anchor(being,'head'|'nose'|'left hand'|'right hand'|'tail') is a point, to put something there.` },
  { when: /\b(?:mov(?:e[sd]?|ing|ement|ies?)|motion|animat\w*|animations?|films?|videos?|clips?|gifs?|mp4|loop\w*|turntables?|wav(?:e|es|ing)|walk\w*|run(?:s|ning)?|danc\w+|jump\w*|nod\w*|wag\w*|fl(?:y|ies|ying|ight|oat\w*|ap\w*)|swim\w*|spin\w*|rotat\w*|turn(?:s|ing)?|orbit\w*|roll\w*|bounc\w+|swing\w*|sway\w*|hover\w*|fall(?:s|ing)?|drop(?:s|ping)?|collaps\w+|crash\w*|topple\w*|domino\w*|physics|simulat\w+|driv(?:es|ing)|grow(?:s|ing)?|open(?:s|ing)|clos(?:es|ing)|assembl\w+|explod\w+|rid(?:es|ing)|marching|idle|rigg?(?:ed|ing)?|skeleton|bones|pos(?:e|es|ed|ing)|seconds?|frames|fps|come(?:s)? (?:in|alive|to life)|bring .{1,30} to life|intro|flicker\w*|fly-?through|camera (?:goes|moves|flies|path)|around it)\b/i,
    text: `MOVEMENT, in seconds: turntable(6) the camera goes round; fly([(around,up,distance 1=all),…],6); animate(o,{0:{'at':(…),'rot':(…),'size':1},2:{…}},ease='smooth'|'steady'|'bounce'|'overshoot'|'accelerate') at is where its origin goes; travel(o,[points],4) spin(o,4) hover(o,.1) grow([…],each=.2); fall([…],on=,push=(x,y,z) or {ball:(3,0,0)}) real physics, join() first what has to fall as one. Group a thing first, then move the group. A film is made whenever something moves; 3 to 8 seconds are plenty.
rig(being) gives it a skeleton; pose(being,{'head':(0,0,25)},at=seconds); act(being,'walk'|'run'|'wave'|'idle'|'nod'|'look around'|'jump'|'dance'|'wag',seconds,to=(x,y,0))` },
  { when: /\b(?:trees?|forests?|woods?|woodland|pines?|palms?|bush(?:es)?|hedges?|rocks?|boulders?|cliffs?|flowers?|roses?|tulips?|daisies|sunflowers?|mushrooms?|clouds?|sky|grass|lawn|meadows?|fields?|gardens?|parks?|yard|farm|camp\w*|nature|natural|outdoors?|outside|landscapes?|sceneries|scenery|terrains?|hills?|mountains?|valley|islands?|beach\w*|dunes?|desert|canyon|volcano\w*|snow\w*|winter|spring|summer|autumn|fall|blossom|jungle|safari|moon|planets?|mars|water|seas?|ocean|lakes?|rivers?|ponds?|waterfalls?|harbou?r|boats?|ships?|villages?|cabins?|huts?|cottages?|castles?|temples?|ruins?|treehouses?|house|lighthouses?|windmills?|roads?|bridges?|worlds?|levels?|environments?|dioramas?|scenes?|fantasy|picnic|bonsai|christmas|sunsets?|sunrise)\b/i,
    text: `NATURE: tree(height,kind='round'|'tall'|'wide'|'birch'|'bare'|'real',leaves='summer'|'spring'|'autumn'|'red'|'blossom'|colour,seed=,lowpoly=) pine(h,snow=,lowpoly=) palm(h) bush(size,berries=colour) rock(size,seed=,mat=,lowpoly=) flower(h,kind='daisy'|'tulip'|'sunflower'|'rose') mushroom(h) cloud(size) grass(on=,n=1500,height=)
terrain(size,height,kind='hills'|'mountains'|'island'|'dunes'|'canyon'|'snow'|'moon',seed=,lowpoly=,flat=(x,y,r)) island(size,height,seed=,lowpoly=) gives (land, sea) water(size,z=,round=)` },
  { when: /\b(?:cars?|trucks?|vans?|bus(?:es)?|taxis?|cabs?|vehicles?|race\w*|racing|garage|traffic|streets?|roads?|city|town|wheels?|tyres?|tires?|carts?|wagons?|bikes?|bicycles?|motorbikes?|tractors?|plants?|pots?|potted|cactus|cacti|succulents?|monstera|ferns?|books?|book ?shel\w+|shel(?:f|ves)|sofas?|couch\w*|furniture|lamps?|lights?|lanterns?|curtains?|windows?|steam\w*|smok\w*|coffee|tea|soup|flames?|fires?|fireplace|campfires?|candles?|torch\w*|rockets?|jets?|engines?|rooms?|bedrooms?|living|kitchens?|bathrooms?|offices?|studios?|desks?|workspace|interiors?|indoors?|inside|caf[eé]s?|shops?|stores?|bars?|restaurants?|librar(?:y|ies)|classrooms?|hallways?|houses?|homes?|apartments?|flats?|cabins?|tavern|dungeons?|museums?|gallery|isometric|cos(?:y|iness)|cozy|reading corner|gaming|nook|dolls?'? ?house)\b/i,
    text: `THINGS: car(kind='sedan'|'sport'|'hatchback'|'suv'|'mini',color) wheel(r,width,spokes=) plant(h,kind='monstera'|'snake'|'fern'|'cactus'|'succulent') books(n,lying=) sofa(width,color,seats=) lamp(h,kind='floor'|'table'|'hanging') curtain((w,h),at=middle of its upper edge) steam(at,height,width) flame(at,height,down=,parent=)
room((w,d,h),floor=,wall=,windows=[('back',x,z,w,h)]) with interior(…): its back wall is at y=d/2, its left wall at x=-w/2, the inside is around 0,0 from z=0.` },
  { when: /\b(?:print\w*|stl|3mf|filament|resin|pla|figurines?|minis?|miniatures?|figures?|key ?(?:chains?|rings?)|cookie ?cutters?|chess|toys?|busts?|trophy|ornaments?|gifts?|hold in (?:my|the) hands?|physical|real (?:one|thing)|stand for|holders?|hooks?|mm)\b/i,
    text: `FOR PRINTING: units('mm'), option for=print, one solid with a flat underside, walls of 2 mm or more, overhangs below 45 degrees, no thin spikes, 0.3 mm room between parts that move; leave out what cannot be printed.` },
  { when: /\b(?:games?|gam(?:ing|er)|unity|unreal|godot|roblox|minecraft|fortnite|assets?|props?|low[- ]?poly|glb|gltf|fbx|engine|web ?site|three\.?js|vr|ar|polygons?|polys|triangles|faces|characters?)\b/i,
    text: `FOR GAMES: option for=game, real scale, standing on z=0 around x=y=0, few objects. decimate(o,faces) makes one lighter. Low poly means lowpoly=True, bevel=0, few sides (6 to 10), plain colours.` },
  { when: /\.(?:blend|glb|gltf|fbx|obj|stl|3mf|usd[acz]?|ply)\b|\b(?:(?:my|this|that|our) (?:[\w-]+ )?(?:file|model|mesh|scan)|repair|mend|fix|(?:fill|close|patch) (?:\w+ )?holes?|reduce|decimate|simplify|convert|import)\b/i,
    text: `A FILE OF THEIRS that is open: got('name') and all_objects() bring its objects, mend(o) closes holes and turns faces the right way, decimate(o,faces) makes one lighter. Leave the rest of it as it is.` },
];

module.exports = { brief, more };
