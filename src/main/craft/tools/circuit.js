'use strict';
// Circuits with an Arduino, ESP32 or Raspberry Pi Pico, or without a board. The model writes parts, nets and the sketch as one
// short text; Bob checks it, runs it, finds the holes on the breadboard and draws it, all on the PC: see ../circuit.
const { Opened } = require('../../opening');
const { late } = require('../../late');
const fs = require('fs/promises');
const path = require('path');
const { Worker } = require('worker_threads');
const { PARTS } = require('../circuit/library');
const { parse } = late(() => require('../circuit/parse'));

const LONGEST = 45e3;
const pins = (p) => p.pins.map((x) => x.n).join(' ');
const VALUE = { ohm: '220', farad: '100uF', volt: '9V' };
const listed = Object.values(PARTS).map((p) => `${p.key}${p.unit ? ` ${p.key === 'pot' ? '10k' : VALUE[p.unit]}` : p.choice?.color ? ' red' : p.choice ? ` ${Object.keys(p.choice)[0]}=${Object.values(p.choice)[0].filter((v) => typeof v === 'string').join('|')}` : p.count ? ' 8' : p.i2c ? ` ${p.i2c}` : ''} (${pins(p)})`).join('; ');

const LATER = 'pump l293d l298n relay relaycoil stepper lcd lcd2004 lcdpins oled 7segment 74hc595 neopixel ds18b20 mpu6050 rtc soil joystick encoder ir keypad'.split(' ');
const brief = `You design circuits that a beginner will really build tonight, like the best electronics teacher: correct first, then simple. You write one short text with the parts, the nets and the sketch. Bob then calculates the currents, runs the sketch in a simulation, finds the holes on the breadboard and draws breadboard picture and circuit diagram; you never write holes, coordinates or wire colours.

THE TEXT, one thing in a line
board uno            uno, nano, mega, esp32 (DevKitC, 38 pins), pico, or none for a circuit without a board. Take uno unless they name another or it needs Wi-Fi or Bluetooth (esp32)
part led1 led red    part, a name of your own, the type, its value
net LED: board.13 r1.1        a net is one electrical joint: all pins that are connected with each other. Every pin stands in one net only
note …               one or two sentences for whoever builds it: what matters, how to set it
sim …                what happens in the simulated run (below)
--- sketch           everything after this line is the program, complete
# begins a comment in the lines above the sketch.
Names of nets are short words in capitals that say what they carry: LED, TRIG, MOTOR; GND for ground, 5V or 3V3 for the supply, VM for a motor's supply. A part between two points stands in two nets; both legs in one net means that it is bridged.

PARTS with their pins (value or choice where there is one)
resistor 220 (1 2); led red (A C); rgb common=cathode|anode (R COM G B); pot 10k (1 W 3); button (1 2); switch (1 2 3); capacitor 100uF (+ -); diode (A K); npn (E B C); mosfet (G D S); ldr (1 2); thermistor (1 2); tmp36 (VCC OUT GND); buzzer kind=passive|active (+ -); servo (GND V+ PWM); motor (1 2); sonar (VCC TRIG ECHO GND); dht11 (VCC DATA GND); dht22 (VCC DATA GND); pir (VCC OUT GND); battery 9V (+ -).
Others, whose pins are told further down when the wish speaks of them: ${LATER.join(' ')}. Of one that is missing there, write the pins as they are printed on it; a wrong one is answered with the right names.
Names: npn takes 2N2222, BC547, BC337, 2N3904, TIP120; mosfet IRLZ44N, IRLB8721, 2N7000 (as value: part q1 npn 2N2222); diode 1N4007, 1N4148, 1N5819. led: red, green, blue, yellow, orange, white, warm, pink, purple. Values: 220, 4.7k, 1M; 100nF, 470uF; battery 9V, 6V, 3.7V.

BOARD PINS as printed: uno and nano 0 to 13, A0 to A5 (nano A6, A7), 5V, 3.3V, VIN, GND; mega 0 to 53, A0 to A15; esp32 numbers of the GPIO, VP, VN, 3V3, 5V, GND; pico GP0 to GP28, 3V3, VBUS (5 V), GND. Write board.GND once, it stands for all of them.
uno, nano: PWM on 3 5 6 9 10 11; analogRead on A0 to A5; I2C on A4 SDA, A5 SCL; interrupts 2 and 3. Keep 0 and 1 free (USB). A pin gives 20 mA, all together 200 mA. The 5V pin gives about 450 mA from USB, 3.3V only 50 mA.

ELECTRONICS THAT IS EXPECTED
- Every LED has a resistor of its own. At 5 V: 220 for red, yellow, green, 100 to 220 for blue and white; at 3.3 V: 100 to 150 for red, yellow and green, 47 to 100 for blue and white. Between 5 and 15 mA is right.
- Button: between the pin and GND with INPUT_PULLUP, pressed is LOW. No resistor. Debounce: take a change only when it is still there after 30 ms.
- Potentiometer: ends on supply and GND, W on an analog pin. LDR and thermistor: in series with 10k between supply and GND, the joint on an analog pin. A threshold needs two values, on below 300 and off above 400, or it flickers.
- Motor, pump, relay coil, solenoid, long LED strips: never on a pin, but over a transistor or driver, with a supply of their own whose minus is in the net GND, and a diode across the load.
- Servo: a 470uF across its supply, one small servo from 5V, more from a 5 V supply of their own.
- 5 V sensors on 3.3 V boards: the ECHO of a sonar, and any other 5 V output, goes over a divider: 1k in series, 2k to GND.
- DHT module: no resistor. Active buzzer: digitalWrite. Passive buzzer: tone(), with 100 in series.
- Mains voltage is not for a breadboard: use a relay module and say in a note that the 230 V side is for an electrician.

THE SKETCH
- Complete, with #include, constants for all pins at the top, a comment where it is not plain; as short as it does the job well. 9600 baud, on the ESP32 115200.
- Several things at once go with millis(), not with delay(). Times in unsigned long.
- Distance: TRIG LOW 2 us, HIGH 10 us, LOW, then pulseIn(ECHO, HIGH, 30000) / 58 in cm; 0 means nothing in reach. Read DHT every 2 s and pass over isnan().
- No %f in sprintf on the Arduinos, no int above 32767, no String that grows for ever.
- Simulated can be: the whole core, Serial, Servo, LiquidCrystal_I2C, LiquidCrystal, DHT, Adafruit_SSD1306, Adafruit_NeoPixel, Stepper, NewPing. Take these where they fit, so that the run proves your program. Others (WiFi, BLE, Keypad, OneWire, DallasTemperature, FastLED, RTClib) are fine when they are needed; it is then said that this was not tested.

THE SIMULATED RUN is 5 s without lines. Everything the wish speaks of should happen at least once in it:
sim run 12                       seconds, up to 30
sim press b1 at 1 for 0.3        sim turn pot1 to 80% at 2        sim set us1 distance 12 at 2        sim set ldr1 light 20% at 3
sim set dht1 temperature 28 at 2        sim set dht1 humidity 70 at 4        sim set pir1 motion on at 1        sim set pir1 motion off at 3
sim switch sw1 right at 2 (left at 4)        sim serial "on" at 2

WHEN SOMETHING IS CHANGED LATER change nets and sketch together. For another board put its own pins in, look at the voltage (dividers, resistors of LEDs) and at the libraries.

EXAMPLE
title: Night light
\`\`\`
board uno
part ldr1 ldr
part r1 resistor 10k
part led1 led warm
part r2 resistor 220
net 5V: board.5V ldr1.1
net LIGHT: ldr1.2 r1.1 board.A0
net LED: board.9 r2.1
net N1: r2.2 led1.A
net GND: board.GND r1.2 led1.C
note It comes on when it gets dark. Change DARK until it does so at the right moment.
sim run 6
sim set ldr1 light 60%
sim set ldr1 light 5% at 2
sim set ldr1 light 60% at 4
--- sketch
const int LIGHT_PIN = A0, LED_PIN = 9;
const int DARK = 300;     // on below this
const int BRIGHT = 400;   // off above this, so that it does not flicker between

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  int light = analogRead(LIGHT_PIN);
  if (light < DARK) digitalWrite(LED_PIN, HIGH);
  if (light > BRIGHT) digitalWrite(LED_PIN, LOW);
  delay(50);
}
\`\`\``;

// What only some wishes need, see `doing` in ../../parts/craft.js. Rather one too many than one missing.
const more = [
  { when: /\b(?:esp ?-?(?:32|8266)?|e\.?s\.?p\.?|wi-?fi|wlan|wireless\w*|blue ?tooth|ble|internet|online|web\w*|server|app|phones?|smart ?phones?|smart|remote(?:ly)?|iot|mqtt|home ?assistant|alexa|telegram|e-?mail|notif\w*|3[.,]3 ?v(?:olts?)?)\b/i,
    text: `ESP32
3.3 V only, never 5 V on a pin. 34 35 VP VN only read and have no pull-up; 6 to 11 belong to the flash; 0 2 5 12 15 matter at start, so avoid them; with Wi-Fi analogRead works only on 32 to 39; I2C is 21 SDA, 22 SCL. Good pins: 4 13 14 16 to 19 21 to 23 25 to 27 32 33. analogRead gives 0 to 4095; for PWM analogWrite(pin, 0..255) or ledcAttach(pin, hz, bits) and ledcWrite(pin, value).` },
  { when: /\b(?:pico|raspberry|rasp ?pi|pi|rp ?2040|micro ?python|circuit ?python|python|3[.,]3 ?v(?:olts?)?)\b/i,
    text: `PICO
3.3 V only. analogRead on GP26, GP27, GP28; I2C 0 is GP4 SDA, GP5 SCL. A program in MicroPython has read_u16() from 0 to 65535 and duty_u16(); simulated are machine (Pin, PWM, ADC, I2C), time, random, dht, ssd1306, neopixel. Arduino code works too.` },
  { when: /\b(?:displays?|screens?|lcd|l\.c\.d|oled|o\.led|ssd1306|monitor|shows?(?! me\b)|showing|see|text|words?|messages?|read ?outs?|hello|numbers?|digits?|counts?|counter|counting|count ?down|score\w*|timer|clock|watch|thermometer|weather|stations?|meters?|speedometer|dice|calculator|game|menu)\b/i,
    text: `DISPLAYS
lcd 0x27 (GND VCC SDA SCL), the 16x2 with I2C; lcd2004 0x27 (GND VCC SDA SCL); lcdpins (VSS VDD V0 RS RW E D0 D1 D2 D3 D4 D5 D6 D7 A K), the one without I2C; oled 0x3C (GND VCC SCL SDA). Two of one kind need two addresses. Silly values are not shown, nor floats with ten digits.` },
  { when: /\b(?:seven|7|digits?|numbers?|numerals?|segments?|counts?|counter|counting|count ?down|dice|shift|registers?|74\w*|595|binary|adder|bits?|chas\w*|knight ?rider|(?:[7-9]|1\d|2\d|eight|nine|ten|twelve|sixteen|many|lots of) leds?|bar ?graph|matrix|clock|timer|score\w*)\b/i,
    text: `SEVEN SEGMENTS, SHIFT REGISTER
7segment common=cathode|anode (E D COM C DP B A COM2 F G): pins are the segments, both COM pins are one inside; a resistor for each segment, never one at COM. 74hc595 (Q1 Q2 Q3 Q4 Q5 Q6 Q7 GND Q7S MR SHCP STCP OE DS Q0 VCC): OE on GND, MR on 5V.` },
  { when: /\b(?:motors?|dc|drivers?|fans?|propellers?|wheels?|robots?|cars?|rovers?|vehicles?|line ?follow\w*|driv\w+|h-?bridge|l29[38]\w*|pumps?|water(?:s|ing)?|irrigat\w*|plants?|solenoids?|valves?|locks?|electromagnets?|relays?|coils?|mains|230|110|220 ?v(?:olts?)?|lamps?|appliances?|heaters?|sockets?|outlets?|kettle|transistors?|mosfets?|npn|dimm\w*|(?<!neo ?pixel )strips?|high (?:power|current)|steppers?|28byj\w*|uln2003|blinds?|curtains?|turntable|conveyor|cranes?|gates?)\b/i,
    text: `MOTORS, PUMPS, RELAYS
pump (1 2); l293d (EN1 IN1 OUT1 GND1 GND2 OUT2 IN2 VS EN2 IN3 OUT3 GND3 GND4 OUT4 IN4 VCC); l298n (OUT1 OUT2 12V GND 5V ENA IN1 IN2 IN3 IN4 ENB OUT3 OUT4); relay (VCC GND IN NO COM NC); relaycoil (COIL1 COIL2 NO COM NC); stepper (IN1 IN2 IN3 IN4 GND VCC).
One direction: a logic-level mosfet (IRLZ44N, gate over 220, 10k from gate to GND) or an npn (2N2222 up to 500 mA, base over 1k), the load between VM and the collector or drain, and a diode 1N4007 across the load with K on VM. Both directions and speed: l293d (EN on PWM; VCC is 5V, VS is the motor's supply; all GND pins) or l298n. Motors run from their own battery; the minus of the battery and board.GND are in the net GND.` },
  { when: /\b(?:neo ?pixels?|ws28\w*|strips?|led rings?|rainbow|addressable|(?:colou?r|light) (?:chang\w+|effects?|show)|matrix|christmas|fairy|mood|ambient|animations?|glow\w*)\b/i,
    text: `LIGHT STRIPS
neopixel 8 (GND DIN VCC), the number is how many: 330 in the data line, 1000uF across the supply, count x 60 mA from the supply at full white.` },
  { when: /\b(?:ldrs?|light (?:sensors?|levels?|meter|dependent)|photo ?(?:resistors?|cells?|sensors?)|dark\w*|night|bright\w*|dusk|dawn|day ?light|sun\w*|street ?(?:light|lamp)s?|ambient|shadow|laser|theremin|measures? light)\b/i,
    text: `LIGHT SENSOR
With the LDR at 5V and 10k to GND, analogRead on an uno gives about 200 in the dark (light 5%), 350 at 20%, 700 in a lit room (50%), 920 at 80%; on esp32 and pico the same shares of full scale.` },
  { when: /\b(?:mpu\w*|gyro\w*|accelero\w*|tilt\w*|shak\w*|level|balanc\w*|steps?|pedometer|rtc|ds\d+\w*|(?:real )?time|clocks?|date|hours?|soil|moisture|plants?|garden|water\w*|joy ?sticks?|encoders?|knobs?|dials?|rotary|ir|infra ?-?red|remotes?|keypads?|codes?|pin ?(?:code|number|pad)|passwords?|locks?|safe|doors?|temperature|thermo\w*|water ?proof|aquarium|fridge|pool|controllers?|(?<!\b(?:parking|distance|ultra ?sonic|sonar|pir|motion|light|movement) )sensors?|weather|modules?)\b/i,
    text: `MORE SENSORS AND CONTROLS
ds18b20 (GND DATA VCC), 4.7k from DATA to the supply; mpu6050 0x68 (VCC GND SCL SDA XDA XCL AD0 INT); rtc 0x68 (GND VCC SDA SCL SQW); soil (VCC GND AO DO); joystick (GND VCC VRX VRY SW); encoder (CLK DT SW VCC GND); ir (OUT GND VCC); keypad (R1 R2 R3 R4 C1 C2 C3 C4).
sim set joy1 x 100 at 1          sim press key1 key 5 at 1` },
];

/** Can it be read? What is wrong with the electronics comes from the measure, with the pictures. */
function check(source) {
  try { parse(source); return []; } catch (e) { if (!e.mend) throw e; return e.wrong || [e.message]; }
}

function make({ source, title, dir, signal, step = () => {} }) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('stopped'));
    step('Checking the circuit and running the sketch');
    const worker = new Worker(path.join(__dirname, '..', 'circuit', 'build.js'), { workerData: { circuit: { source, title } }, resourceLimits: { maxOldGenerationSizeMb: 700, stackSizeMb: 8 } });
    let over = false, got = false;
    const end = (e, made) => { if (over) return; over = true; clearTimeout(timer); signal?.removeEventListener('abort', stop); worker.terminate().catch(() => {}); e ? reject(e) : resolve(made); };
    const stop = () => end(new Error('stopped')), mend = (text) => end(Object.assign(new Error(text), { mend: true })), timer = setTimeout(() => mend('This takes too long to work out. Make the circuit smaller, or the simulated run shorter.'), LONGEST);
    signal?.addEventListener('abort', stop, { once: true });
    worker.on('message', async (m) => {
      got = true;
      if (m.error) { if (!m.mend) console.error('Circuit:', m.stack); return m.mend ? mend(m.error) : end(new Error(m.error)); }
      try {
        const { files, pictures, facts, notes, found } = m.made, at = (name) => path.join(dir, name);
        for (const f of files) await fs.writeFile(at(f.name), f.data);
        end(null, { files: files.map((f) => ({ path: at(f.name), name: f.name, what: f.what })), pictures: pictures.map(at), facts, notes, found });
      } catch (e) { end(e); }
    });
    worker.on('error', (e) => (e.code === 'ERR_WORKER_OUT_OF_MEMORY' ? mend('That is too much to work out. Make the circuit smaller.') : end(e)));
    worker.on('exit', () => got || end(new Error('It ended before it was ready.')));
  });
}

// ---- which wishes are for it ----
// Boards and parts that only a circuit has, and those that need the word for making one beside them.
const BOARD = '(?:arduino(?: (?:uno|nano|mega))?|ar ?du ?i ?no|our ?duino|ardweeno|esp ?-?(?:32|8266)|e ?s ?p (?:32|thirty[- ]?two)|raspberry pi pico|(?:pi )?pico(?: w)?(?! de)|micro ?controller|attiny)';
const PART = '(?:leds?|l\\.?e\\.?d\\.?s?|resistors?|breadboards?|bread boards?|servos?|servo motors?|stepper(?: motor)?s?|dc motors?|buzzers?|piezos?|push ?buttons?|potentiometers?|pots? and|ldrs?|photoresistors?|light sensors?|ultrasonic(?: sensor)?s?|distance sensors?|hc-?sr04|dht ?(?:11|22)|temperature sensors?|humidity sensors?|motion sensors?|pir(?: sensor)?s?|relays?|transistors?|mosfets?|capacitors?|h[- ]bridges?|l293d|l298n|shift registers?|74hc595|neo ?pixels?|ws2812b?|oled(?: display)?s?|lcd(?: display| screen)?s?|7[- ]segment|seven[- ]segment|joystick module|rotary encoder|keypads?|555(?: timer)?|soil (?:moisture )?sensors?)';
const DO = '(?:make|build|design|create|draw|wire(?: up)?|hook up|connect|set up|do|write|program|code|give me|show me|sketch(?: out)?|put together|prototype|simulate|plan|generate|i need|i want|i[’\']?d like|need|want|get me)';
const PROJECT = '(?:projects?|circuits?|schematics?|wiring(?: diagram| plan)?s?|circuit diagrams?|sketch(?:es)?|breadboard (?:layout|picture|diagram|plan)s?|thing|something|one)';
const ASKS = /^(?:(?:hey |ok(?:ay)? |hi )?bob,? )?(?:(?:so |well |um+,? |uh+,? |now |ok(?:ay)?,? )*)(?:(?:could|can|would|will) you (?:please |maybe |quickly )?|please |i(?:[’']d| would) (?:like|love) you to |i want you to |let[’']?s |help me (?:to )?|i need you to )?/i;
// Questions, repairs, buying, other meanings of the words, other kinds of making, and what is done in their own open window.
const NOT = /^(?:what(?! about)|why|who|when|where|which|how|is|are|was|were|does|do (?:you|i|we|they)|did|should|explain|tell me|find|search|google|look (?:up|for)|open|close|buy|order|play|watch|remind|summari[sz]e|translate|delete|email|send|read|print|stop|pause|turn (?:on|off|up|down)|switch (?:on|off)|download|install|upload|learn|teach|add .{0,40}\bto my (?:list|calendar|cart|basket)|write (?:an? )?(?:essay|email|story|poem|article|blog|letter|paragraph|report|message|text|song))\b/i;
const OTHER = /\b(?:circuit (?:training|workout|breaker|board poster|court)|short[- ]circuit (?:in|on|at|the)|(?:race|racing|grand prix|f1|formula (?:1|one)|go[- ]?kart|bike|cycling|gym|fitness|workout|training|exercise|hiit|track|running|festival|comedy|lecture) circuits?|circuit (?:for|of) (?:the )?(?:race|gym|legs|abs|arms)|minecraft|red ?stone|factorio|unity|blender|roblox|crossword|slides?|presentation|powerpoint|poster|logo|essay|story|poem|song|beat|playlist|video|3-?d[- ]?(?:print(?:ed|able)?|model)|stl|enclosures?|(?:case|box|holder|mount|stand|bracket|housing) for (?:my |the |an? )?(?:arduino|esp ?32|pi(?:co)?|raspberry|breadboard|led)|(?:arduino|esp ?32|pico|raspberry pi)(?: uno| nano| mega)? (?:case|box|holder|mount|stand|enclosure|housing)|shopping list|photo|picture of an? (?:arduino|circuit board)|icon|wallpaper|widget|web ?site|web ?page|web ?app|timer (?:for|on)|alarm (?:for|at)|smart ?lights?|philips hue|hue lights?)\b/i;
const THERE = /\b(?:in|into|on|inside) (?:my|the|this|that) (?:open|current|already open|running) |\bin (?:this|that|the|my) (?:window|tab|browser tab)\b|\b(?:tinker ?cad|wokwi|arduino ide|fritzing)\b[^.?!]*\b(?:that is|that[’']s|which is|i have|i[’']ve got|already) open\b|\bon (?:my|the) screen\b|\bin (?:my|the|a) browser\b|\bin my (?:tinker ?cad|wokwi|fritzing|arduino ide)\b/i;
// “Make a … about, with, for circuits” is a list or a quiz, not a circuit.
const PAPER = /\b(?:lists?|quiz(?:zes)?|reports?|course|class|lesson|folder|files?|flash ?cards?|calendar|events?|(?<!breadboard )pictures? of|homework|summary|summar\w+|sign (?:that|saying|with)|table (?:comparing|of|with)|t-?shirt|spreadsheet|mind ?map|notes?|link|club|meeting|ideas|data ?sheets?|manual|map|symbols|pattern|book|exam|test (?:about|on)|learn|bluetooth|wi-?fi|office|car|homepage|podcast|joke|riddle)\b/i;
const re = (s) => new Opened(s, 'i');
const SURE = [ // each is enough alone
  re(`\\b${DO}\\b[^.?!]{0,70}\\b(?:electronic(?:s|al)? |electrical |electric |simple |little |small |basic |tinker ?cad |arduino |breadboard )*(?:circuits?|circuit diagrams?|schematics?|wiring diagrams?|breadboard (?:layout|diagram|picture|plan)s?)\\b`),
  re(`\\b(?:${DO}|turn|use)\\b[^.?!]{0,90}\\b${BOARD}\\b`),
  re(`\\b${BOARD}\\b[^.?!]{0,30}\\b(?:projects?|circuits?|sketch(?:es)?|code|programs?|setups?)\\b`),
  re(`\\b(?:wire(?: up)?|hook up|breadboard)\\b[^.?!]{0,60}\\b(?:${PART}|${BOARD}|motor|sensor|button|switch|battery|lamp|display|speaker)\\b`),
  re(`\\b(?:${DO}|connect)\\b[^.?!]{0,70}\\b${PART}\\b[^.?!]{0,60}\\b(?:with|and|to|on|when|that|using|from)\\b[^.?!]{0,60}\\b(?:${PART}|${BOARD}|button|battery|motor|resistor|sensor|breadboard|pin ?\\d+)\\b`),
  re(`\\b(?:make|get|have) (?:an?|the|some|two|three|four|five|six|eight|ten|\\d+) (?:\\w+ )?(?:leds?|l\\.?e\\.?d\\.?s?|servos?|buzzers?|steppers?)\\b[^.?!]{0,40}\\b(?:blink|flash|fade|glow|light up|turn|sweep|spin|beep|chase|dim)\\w*`),
  re(`\\b${DO}\\b[^.?!]{0,60}\\b(?:on an? breadboard|(?:with|out of|from) (?:\\w+ ){0,6}leds?)\\b`),
  re(`\\b(?:build|design|make|create|wire(?: up)?) (?:me )?(?:an? |the |some )?(?:\\w+ ){0,3}(?:(?:led|traffic light|distance|parking|motion|temperature|humidity|soil moisture|plant watering|line[- ]following|light[- ]following) (?:blinker|chaser|cube|dimmer|strip controller|circuit|alarm|sensor|detector|meter|robot|controller|system)|theremin|line follower|night ?light circuit|h[- ]bridge|voltage divider|flip[- ]flop|amplifier circuit|logic gates?|half adder|555(?: timer)?)\\b`),
];

/** As it was meant: a transcript writes L.E.D. and double spaces. */
const said = (text) => String(text).replace(/\bl\. ?e\. ?d\.?(s?)(?!\w)/gi, 'LED$1').replace(/\s+/g, ' ').trim();

function wants(text) {
  const t = said(text), plain = t.replace(ASKS, '');
  if (t.length > 900 || NOT.test(plain) || OTHER.test(t) || THERE.test(t) || (PAPER.test(t) && !/\b(?:circuit|project|schematic|sketch|wire|wiring)\b[^.?!]{0,60}\b(?:with|that|for|to|on)\b/i.test(t)) || /^(?:show|give) me (?:the|my)\b/i.test(plain)) return false;
  if (/^(?:change|move|give|scale|replace|swap|rename|remove) (?:the|its?|this|that|them|those|these)\b/i.test(plain) || /^(?:make|turn) (?:it|this|that|them)\b/i.test(plain)) return false; // something that is there already
  if (/\bhelp (?:me )?with (?:my|the|this|our)\b[^.?!]{0,40}$/i.test(t)) return false; // nobody knows yet with what
  if (/\?$/.test(t) && !/^(?:(?:hey |ok(?:ay)? )?bob,? )?(?:could|can|would|will) you\b/i.test(t)) return false;
  return SURE.some((r) => r.test(t));
}

/** “Add a second LED”, “use pin 9 instead”: more of the circuit that was made last. */
const ABOUT = re(`\\b(?:${PART}|${BOARD}|circuits?|pins? ?(?:number )?a?\\d+|(?:analog|digital|pwm|input|output) pins?|a[0-5]\\b|blink\\w*|flash(?! ?cards?)\\w*|fad(?:e|es|ing)\\b|flicker\\w*|beep\\w*|buzz\\w*|motors?|pumps?|sensors?|buttons?|knobs?|lamps?|batter(?:y|ies)|\\d+ ?(?:volts?|v|ohms?|ω|ma|milliamps?|microfarads?|hz)\\b|wir(?:es?|ing)|breadboard|sketch|serial(?: monitor)?|delay|debounce|millis|pull[- ]?ups?|threshold|servo|angle|humidity|temperature|distance|melody|tone|degrees|duty|pwm|wokwi|schematic|lights?|centimet(?:er|re)s|cm|display|celsius|fahrenheit|uno|nano|mega|pico|micro ?python|c\\+\\+|simulat\\w*|parts? list)\\b`);
const TWEAK = /\b(?:add|use|make|change|swap|replace|remove|take|put|move|turn|switch|connect|wire|without|instead|also|too|another|second|third|more|less|fewer|faster|slower|quicker|longer|shorter|louder|quieter|brighter|dimmer|only|should|let|set|try|what about|how about|same|can (?:it|you|we)|could (?:it|you|we)|i want|i need|i[’']?d like|give|simpler|write|do it|run|power|show)\b/i;
const ELSE = /\b(?:document|slides?|page|paragraph|e-?mail|spreadsheet|window|tab|volume|brightness|music|song|playlist|video|browser|font|essay|text|alarm (?:for|at|to)|wake|remind\w*|screen brightness|website|widget|beat|message|calendar|meeting|appointment|photo|picture|room|living room|bedroom|kitchen|hallway|hue|smart|heating|thermostat|weather|laptop|computer|pc|phone|tv|dark mode|night light|mouse|keyboard|cable|news|wall|enclosure|case|3-?d|model|render|scene|poster|logo)\b/i;
function follows(text) {
  const t = said(text), plain = t.replace(ASKS, '');
  if (t.length > 500 || ELSE.test(t) || THERE.test(t) || OTHER.test(t) || /\boffice\b/i.test(t) || /^(?:make|build|design|create|draw) (?:me )?an? (?:\w+ ){0,3}(?:circuit|project|schematic)\b/i.test(plain)) return false; // that is a new one
  if (/^(?:what(?! about| if)|why|who|when|where|which|how(?! about)|explain|tell me|open|search|google|buy|order|play)\b/i.test(plain)) return false;
  if (/^(?:turn|switch) (?:on|off|up|down)\b|^(?:turn|switch) (?:the |my )?(?:lights?|lamps?)\b/i.test(plain)) return false;
  return ABOUT.test(t) && TWEAK.test(t);
}

module.exports = {
  key: 'circuit', name: 'Bob’s workbench', makes: 'circuits with Arduino, ESP32 or Pico: sketch, wiring, breadboard picture, diagram', asks: '',
  critic: 'circuit', glance: false, brief, more, check, make, wants, follows,
  open: (made) => (made.files.find((f) => / wiring(?: v\d+)?\.html$/i.test(f.path)) || made.files[0])?.path,
};
