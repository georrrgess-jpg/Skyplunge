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
- Potentiometer: ends on supply and GND, W on an analog pin. LDR and thermistor: in series with 10k between supply and GND, the joint on an analog pin.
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
sim set dht1 temperature 28 at 2        sim set dht1 humidity 70        sim set pir1 motion on at 1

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

module.exports = {
  key: 'circuit', name: 'Bob’s workbench', makes: 'circuits with Arduino, ESP32 or Pico: sketch, wiring, breadboard picture, diagram', asks: '',
  critic: 'circuit', brief, check, make, wants: () => false, follows: () => false,
  open: (made) => (made.files.find((f) => / wiring(?: v\d+)?\.html$/i.test(f.path)) || made.files[0])?.path,
};
