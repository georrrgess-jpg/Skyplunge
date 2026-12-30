'use strict';
// Circuits with an Arduino, ESP32 or Raspberry Pi Pico, or without a board. The model writes parts, nets and the sketch as one
// short text; Bob checks it, runs it, finds the holes on the breadboard and draws it, all on the PC: see ../circuit.
const fs = require('fs/promises');
const path = require('path');
const { Worker } = require('worker_threads');
const { PARTS } = require('../circuit/library');
const { parse } = require('../circuit/parse');

const LONGEST = 45e3;
const pins = (p) => p.pins.map((x) => x.n).join(' ');
const VALUE = { ohm: '220', farad: '100uF', volt: '9V' };
const listed = Object.values(PARTS).map((p) => `${p.key}${p.unit ? ` ${p.key === 'pot' ? '10k' : VALUE[p.unit]}` : p.choice?.color ? ' red' : p.choice ? ` ${Object.keys(p.choice)[0]}=${Object.values(p.choice)[0].filter((v) => typeof v === 'string').join('|')}` : p.count ? ' 8' : p.i2c ? ` ${p.i2c}` : ''} (${pins(p)})`).join('; ');

const brief = `You design circuits that a beginner will really build tonight, like the best electronics teacher: correct first, then simple. You write one short text with the parts, the nets and the sketch. Bob then calculates the currents, runs the sketch in a simulation, finds the holes on the breadboard and draws breadboard picture and circuit diagram; you never write holes, coordinates or wire colours.

THE TEXT, one thing in a line
board uno            uno, nano, mega, esp32 (DevKitC, 38 pins), pico, or none for a circuit without a board
part led1 led red    part, a name of your own, the type, its value
net LED: board.13 r1.1        a net is one electrical joint: all pins that are connected with each other. Every pin stands in one net only
note …               one or two sentences for whoever builds it: what matters, how to set it
sim …                what happens in the simulated run (below)
--- sketch           everything after this line is the program, complete
# begins a comment in the lines above the sketch.

Names of nets are short words in capitals that say what they carry: LED, TRIG, ECHO, MOTOR; GND for ground, 5V or 3V3 for the supply, VM for a motor's supply. A part between two points stands in two nets: net LED: board.13 r1.1 / net N1: r1.2 led1.A / net GND: led1.C board.GND. Both legs of a part in one net means that it is bridged.

PARTS with their pins (value or choice where there is one)
${listed}
Names: npn takes 2N2222, BC547, BC337, 2N3904, TIP120; mosfet IRLZ44N, IRLB8721, 2N7000 (as value: part q1 npn 2N2222); diode 1N4007, 1N4148, 1N5819. led: red, green, blue, yellow, orange, white, warm, pink, purple. lcd is the 16x2 with I2C, lcdpins the one without. 7segment pins are the segments; both COM pins are one inside. button has two sides, 1 and 2. Values: 220, 4.7k, 1M; 100nF, 470uF; battery 9V, 6V, 3.7V.

BOARD PINS as printed: uno and nano 0 to 13, A0 to A5 (nano A6, A7), 5V, 3.3V, VIN, GND; mega 0 to 53, A0 to A15; esp32 numbers of the GPIO, VP, VN, 3V3, 5V, GND; pico GP0 to GP28, 3V3, VBUS (5 V), GND. Write board.GND once, it stands for all of them.
- uno, nano: PWM on 3 5 6 9 10 11; analogRead on A0 to A5; I2C on A4 SDA, A5 SCL; interrupts 2 and 3. Keep 0 and 1 free (USB). A pin gives 20 mA, all together 200 mA. The 5V pin gives about 450 mA from USB, 3.3V only 50 mA.
- esp32: 3.3 V only, never 5 V on a pin. 34 35 VP VN only read and have no pull-up; 6 to 11 belong to the flash; 0 2 5 12 15 matter at start, so avoid them; with Wi-Fi analogRead works only on 32 to 39; I2C is 21 SDA, 22 SCL. Good pins: 4 13 14 16 to 19 21 to 23 25 to 27 32 33. analogRead gives 0 to 4095; for PWM analogWrite(pin, 0..255) or ledcAttach(pin, hz, bits) and ledcWrite(pin, value).
- pico: 3.3 V only. analogRead on GP26, GP27, GP28. A program in MicroPython is read_u16() from 0 to 65535, duty_u16(). Arduino code works too. I2C 0 is GP4 SDA, GP5 SCL.

ELECTRONICS THAT IS EXPECTED
- Every LED has a resistor of its own. At 5 V: 220 for red, yellow, green, 100 to 220 for blue and white; at 3.3 V: 100 to 150 for red, yellow and green, 47 to 100 for blue and white. Between 5 and 15 mA is right.
- Button: between the pin and GND with INPUT_PULLUP, pressed is LOW. No resistor. Debounce: take a change only when it is still there after 30 ms.
- Potentiometer: ends on supply and GND, W on an analog pin. LDR and thermistor: in series with 10k between supply and GND, the joint on an analog pin. With the LDR at 5V and 10k to GND, analogRead on an uno gives about 200 in the dark (light 5%), 350 at 20%, 700 in a lit room (50%), 920 at 80%; on esp32 and pico the same shares of full scale. A threshold needs two values, on below 300 and off above 400, or it flickers.
- Motor, pump, relay coil, solenoid, long LED strips: never on a pin. One direction: a logic-level mosfet (IRLZ44N, gate over 220, 10k from gate to GND) or an npn (2N2222 up to 500 mA, base over 1k), the load between VM and the collector or drain, and a diode 1N4007 across the load with K on VM. Both directions and speed: l293d (EN on PWM; VCC is 5V, VS is the motor's supply; all GND pins) or l298n. Motors run from their own battery; the minus of the battery and board.GND are in the net GND.
- Servo: a 470uF across its supply, one small servo from 5V, more from a 5 V supply of their own.
- 5 V sensors on 3.3 V boards: the ECHO of a sonar, and any other 5 V output, goes over a divider: 1k in series, 2k to GND.
- DS18B20: 4.7k from DATA to the supply. DHT module: none. I2C displays: address 0x27 (lcd) or 0x3C (oled); two of one kind need two addresses.
- 74HC595: OE on GND, MR on 5V. Seven segments: a resistor for each segment, never one at COM.
- neopixel: 330 in the data line, 1000uF across the supply, count x 60 mA from the supply at full white.
- Active buzzer: digitalWrite. Passive buzzer: tone(), with 100 in series.
- Mains voltage is not for a breadboard: use a relay module and say in a note that the 230 V side is for an electrician.

THE SKETCH
- Complete, with #include, constants for all pins at the top, setup and loop, a comment where it is not plain. It compiles as it is; 9600 baud, on the ESP32 115200.
- Several things at once go with millis(), not with delay(). Times in unsigned long.
- pulseIn(ECHO, HIGH, 30000) and 0 means nothing in reach. Read DHT every 2 s and pass over isnan().
- No %f in sprintf on the Arduinos, no int above 32767, no String that grows for ever.
- Simulated can be: the whole core, Serial, Servo, LiquidCrystal_I2C, LiquidCrystal, DHT, Adafruit_SSD1306, Adafruit_NeoPixel, Stepper, NewPing; in MicroPython machine (Pin, PWM, ADC, I2C), time, random, dht, ssd1306, neopixel. Take these where they fit, so that the run proves your program. Others (WiFi, BLE, Keypad, OneWire, DallasTemperature, FastLED, RTClib) are fine when they are needed; it is then said that this was not tested.

THE SIMULATED RUN is 5 s without lines. With sim lines it shows what the thing does, so let it do so:
sim run 12                       seconds, up to 30
sim press b1 at 1 for 0.3        sim turn pot1 to 80% at 2        sim set us1 distance 12 at 2        sim set ldr1 light 20% at 3
sim set dht1 temperature 28 at 2        sim set dht1 humidity 70 at 4        sim set pir1 motion on at 1        sim set pir1 motion off at 3
sim set joy1 x 100 at 1          sim switch sw1 right at 2 (left at 4)          sim press key1 key 5 at 1          sim serial "on" at 2
Everything the wish speaks of should happen at least once in the run.

WHEN SOMETHING IS CHANGED LATER keep the names of parts, nets and pins that are not concerned, and change nets and sketch together. For another board put its own pins in, look at the voltage (dividers, resistors of LEDs) and at the libraries.

EXAMPLE
title: Parking sensor
\`\`\`
board uno
part us1 sonar
part led1 led red
part r1 resistor 220
part bz1 buzzer passive
part r2 resistor 100
net TRIG: board.9 us1.TRIG
net ECHO: board.10 us1.ECHO
net LED: board.7 r1.1
net N1: r1.2 led1.A
net TONE: board.6 r2.1
net N2: r2.2 bz1.+
net 5V: board.5V us1.VCC
net GND: board.GND us1.GND led1.C bz1.-
note It beeps faster the closer you come. Change STOP_CM to where you want to stop.
sim run 6
sim set us1 distance 80
sim set us1 distance 25 at 2
sim set us1 distance 8 at 4
--- sketch
const int TRIG_PIN = 9, ECHO_PIN = 10, LED_PIN = 7, BUZZER_PIN = 6;
const int STOP_CM = 10;   // steady tone from here on
const int FAR_CM = 60;    // silent beyond

void setup() {
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(LED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
}

long distanceCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  unsigned long us = pulseIn(ECHO_PIN, HIGH, 30000);
  return us == 0 ? 400 : us / 58;   // 0 means: nothing in reach
}

void loop() {
  long cm = distanceCm();
  if (cm > FAR_CM) {
    noTone(BUZZER_PIN);
    digitalWrite(LED_PIN, LOW);
    delay(100);
  } else if (cm <= STOP_CM) {
    tone(BUZZER_PIN, 1500);
    digitalWrite(LED_PIN, HIGH);
    delay(60);
  } else {
    tone(BUZZER_PIN, 1500);
    digitalWrite(LED_PIN, HIGH);
    delay(50);
    noTone(BUZZER_PIN);
    digitalWrite(LED_PIN, LOW);
    delay(cm * 8);
  }
}
\`\`\`
`;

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
const re = (s) => new RegExp(s, 'i');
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
  critic: 'circuit', brief, check, make, wants, follows,
  open: (made) => (made.files.find((f) => / wiring(?: v\d+)?\.html$/i.test(f.path)) || made.files[0])?.path,
};
