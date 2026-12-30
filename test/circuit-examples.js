'use strict';
// Circuits as a good model would write them (GOOD: nothing may be found in them) and as a poor one would (POOR: each fault has
// to be found), for test/circuit.test.js.

const GOOD = {
  'Blinking LED': `board uno
part led1 led red
part r1 resistor 220
net LED: board.13 r1.1
net N1: r1.2 led1.A
net GND: led1.C board.GND
--- sketch
const int LED_PIN = 13;

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  delay(500);
  digitalWrite(LED_PIN, LOW);
  delay(500);
}`,
  'Traffic light': `board uno
part red led red
part yellow led yellow
part green led green
part r1 resistor 220
part r2 resistor 220
part r3 resistor 220
net RED: board.10 r1.1
net YELLOW: board.9 r2.1
net GREEN: board.8 r3.1
net N1: r1.2 red.A
net N2: r2.2 yellow.A
net N3: r3.2 green.A
net GND: red.C yellow.C green.C board.GND
sim run 12
--- sketch
const int RED = 10;
const int YELLOW = 9;
const int GREEN = 8;

void show(bool red, bool yellow, bool green, unsigned long ms) {
  digitalWrite(RED, red);
  digitalWrite(YELLOW, yellow);
  digitalWrite(GREEN, green);
  delay(ms);
}

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(YELLOW, OUTPUT);
  pinMode(GREEN, OUTPUT);
}

void loop() {
  show(HIGH, LOW, LOW, 4000);
  show(HIGH, HIGH, LOW, 1000);
  show(LOW, LOW, HIGH, 4000);
  show(LOW, HIGH, LOW, 2000);
}`,
  'Button switch': `board uno
part b1 button
part led1 led green
part r1 resistor 220
net BTN: board.2 b1.1
net LED: board.8 r1.1
net N1: r1.2 led1.A
net GND: b1.2 led1.C board.GND
sim press b1 at 1 for 0.2
sim press b1 at 2 for 0.3
--- sketch
// Each press switches the light on or off.
const int BUTTON = 2;
const int LED = 8;
const unsigned long SETTLE_MS = 30;

bool lit = false;
int stable = HIGH;
int last = HIGH;
unsigned long changedAt = 0;

void setup() {
  pinMode(BUTTON, INPUT_PULLUP);
  pinMode(LED, OUTPUT);
}

void loop() {
  int now = digitalRead(BUTTON);
  if (now != last) {
    last = now;
    changedAt = millis();
  }
  if (now != stable && millis() - changedAt >= SETTLE_MS) {
    stable = now;
    if (stable == LOW) {
      lit = !lit;
      digitalWrite(LED, lit ? HIGH : LOW);
    }
  }
}`,
  'Distance alarm': `board uno
part us1 sonar
part bz1 buzzer passive
part led1 led red
part r1 resistor 220
part r2 resistor 100
net 5V: board.5V us1.VCC
net TRIG: board.9 us1.TRIG
net ECHO: board.10 us1.ECHO
net TONE: board.6 r2.1
net N2: r2.2 bz1.+
net LED: board.7 r1.1
net N1: r1.2 led1.A
net GND: us1.GND bz1.- led1.C board.GND
sim us1 distance 100
sim us1 distance 12 at 2
--- sketch
const int TRIG = 9;
const int ECHO = 10;
const int BUZZER = 6;
const int LED = 7;
const int NEAR_CM = 20;

long readCm() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long us = pulseIn(ECHO, HIGH, 30000);
  return us / 58;
}

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(BUZZER, OUTPUT);
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  long cm = readCm();
  Serial.print(cm);
  Serial.println(" cm");
  bool close = cm > 0 && cm < NEAR_CM;
  digitalWrite(LED, close);
  if (close) tone(BUZZER, 1000);
  else noTone(BUZZER);
  delay(100);
}`,
  'Servo knob': `board uno
part s1 servo
part pot1 pot 10k
part c1 capacitor 470uF
net 5V: board.5V s1.V+ pot1.3 c1.+
net POT: board.A0 pot1.W
net SERVO: board.9 s1.PWM
net GND: board.GND s1.GND pot1.1 c1.-
sim pot1 50%
sim pot1 100% at 1.5
sim pot1 0% at 3
--- sketch
#include <Servo.h>

const int POT = A0;
const int SERVO = 9;
Servo arm;

void setup() {
  arm.attach(SERVO);
}

void loop() {
  int angle = map(analogRead(POT), 0, 1023, 0, 180);
  arm.write(angle);
  delay(15);
}`,
  'Room climate': `board uno
part dht1 dht22
part lcd1 lcd 0x27
net 5V: board.5V dht1.VCC lcd1.VCC
net DATA: board.7 dht1.DATA
net SDA: board.A4 lcd1.SDA
net SCL: board.A5 lcd1.SCL
net GND: board.GND dht1.GND lcd1.GND
sim dht1 temperature 21.5 humidity 48
sim dht1 temperature 25 humidity 60 at 4
sim run 7
--- sketch
#include <DHT.h>
#include <LiquidCrystal_I2C.h>

DHT dht(7, DHT22);
LiquidCrystal_I2C lcd(0x27, 16, 2);

void setup() {
  dht.begin();
  lcd.init();
  lcd.backlight();
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  lcd.setCursor(0, 0);
  if (isnan(t) || isnan(h)) {
    lcd.print("Sensor?         ");
  } else {
    lcd.print("Temp ");
    lcd.print(t, 1);
    lcd.print(" C   ");
    lcd.setCursor(0, 1);
    lcd.print("Hum  ");
    lcd.print(h, 0);
    lcd.print(" %   ");
  }
  delay(2000);
}`,
  'Motor with driver': `board uno
part u1 l293d
part m1 motor
part bat1 battery 6V
part pot1 pot 10k
part c1 capacitor 100uF
net 5V: board.5V u1.VCC pot1.3
net VM: bat1.+ u1.VS c1.+
net EN: board.5 u1.EN1
net IN1: board.7 u1.IN1
net IN2: board.8 u1.IN2
net OUT1: u1.OUT1 m1.1
net OUT2: u1.OUT2 m1.2
net SPEED: board.A0 pot1.W
net GND: board.GND u1.GND1 u1.GND2 u1.GND3 u1.GND4 bat1.- pot1.1 c1.-
--- sketch
const int EN = 5;
const int IN1 = 7;
const int IN2 = 8;
const int POT = A0;

void setup() {
  pinMode(EN, OUTPUT);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  // The middle is stop, to the left backwards, to the right forwards.
  int speed = map(analogRead(POT), 0, 1023, -255, 255);
  if (abs(speed) < 25) speed = 0;
  digitalWrite(IN1, speed > 0);
  digitalWrite(IN2, speed < 0);
  analogWrite(EN, abs(speed));
  Serial.println(speed);
  delay(50);
}`,
  'Colour fade': `board uno
part led1 rgb cathode
part r1 resistor 220
part r2 resistor 220
part r3 resistor 220
net RED: board.9 r1.1
net GREEN: board.10 r2.1
net BLUE: board.11 r3.1
net NR: r1.2 led1.R
net NG: r2.2 led1.G
net NB: r3.2 led1.B
net GND: led1.COM board.GND
--- sketch
const int PINS[3] = {9, 10, 11};

void setup() {
  for (int i = 0; i < 3; i++) pinMode(PINS[i], OUTPUT);
}

void loop() {
  for (int from = 0; from < 3; from++) {
    int to = (from + 1) % 3;
    for (int v = 0; v <= 255; v += 5) {
      analogWrite(PINS[from], 255 - v);
      analogWrite(PINS[to], v);
      delay(20);
    }
  }
}`,
  'Parking sensor': `board esp32
part us1 sonar
part r1 resistor 1k
part r2 resistor 2k
part led1 led red
part r3 resistor 150
net 5V: board.5V us1.VCC
net TRIG: board.18 us1.TRIG
net ECHO5: us1.ECHO r1.1
net ECHO: r1.2 r2.1 board.19
net LED: board.23 r3.1
net N1: r3.2 led1.A
net GND: us1.GND r2.2 led1.C board.GND
note The echo comes at 5 V; r1 and r2 bring it down to 3.3 V for the ESP32.
sim us1 distance 80
sim us1 distance 15 at 2
--- sketch
const int TRIG = 18;
const int ECHO = 19;
const int LED = 23;

void setup() {
  Serial.begin(115200);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(LED, OUTPUT);
}

void loop() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  float cm = pulseIn(ECHO, HIGH, 30000) / 58.0;
  Serial.printf("%.1f cm\\n", cm);
  digitalWrite(LED, cm > 0 && cm < 30);
  delay(100);
}`,
  'Night light': `board pico
part ldr1 ldr
part r1 resistor 10k
part led1 led yellow
part r2 resistor 150
part b1 button
net 3V3: board.3V3 ldr1.1
net LIGHT: board.GP26 ldr1.2 r1.1
net LED: board.GP15 r2.1
net N1: r2.2 led1.A
net BTN: board.GP14 b1.1
net GND: board.GND r1.2 led1.C b1.2
sim ldr1 light 100
sim ldr1 light 1 at 1
sim press b1 at 2 for 0.5
sim ldr1 light 100 at 4
--- sketch
from machine import Pin, ADC, PWM
from time import sleep_ms

light = ADC(26)
button = Pin(14, Pin.IN, Pin.PULL_UP)
led = PWM(Pin(15))
led.freq(1000)

DARK = 20000

while True:
    level = light.read_u16()
    if button.value() == 0:
        led.duty_u16(65535)
    elif level < DARK:
        led.duty_u16(20000)
    else:
        led.duty_u16(0)
    print("light", level)
    sleep_ms(100)
`,
};

// Each: the source, and words that have to be in what is found.
const POOR = {
  'LED without a resistor': [`board uno
part led1 led red
net LED: board.13 led1.A
net GND: led1.C board.GND
--- sketch
void setup() { pinMode(13, OUTPUT); }
void loop() { digitalWrite(13, HIGH); delay(500); digitalWrite(13, LOW); delay(500); }`, [/no resistor/i, /150 Ω|180 Ω|220 Ω/]],
  'Sonar on an ESP32 without a divider': [`board esp32
part us1 sonar
net 5V: board.5V us1.VCC
net T: board.5 us1.TRIG
net E: board.18 us1.ECHO
net G: board.GND us1.GND
--- sketch
void setup() { pinMode(5, OUTPUT); pinMode(18, INPUT); Serial.begin(115200); }
void loop() { digitalWrite(5, HIGH); delayMicroseconds(10); digitalWrite(5, LOW); Serial.println(pulseIn(18, HIGH)); delay(200); }`, [/3\.3 V|3\.6 V/, /1 kΩ/, /2 kΩ|2\.2 kΩ/]],
  'Motor straight on a pin': [`board uno
part m1 motor
net M: board.9 m1.1
net G: board.GND m1.2
--- sketch
void setup() { pinMode(9, OUTPUT); }
void loop() { analogWrite(9, 200); delay(1000); }`, [/motor/i, /transistor|driver/i, /diode/i]],
  'Button without a pull-up, wrong PWM pin, unwired pin': [`board uno
part b1 button
part led1 led blue
part r1 resistor 220
net B: board.2 b1.1
net P: board.5V b1.2
net L: board.8 r1.1
net N: r1.2 led1.A
net G: led1.C board.GND
--- sketch
void setup() { pinMode(2, INPUT); pinMode(8, OUTPUT); pinMode(12, OUTPUT); }
void loop() { if (digitalRead(2)) analogWrite(8, 128); else analogWrite(8, 0); digitalWrite(12, HIGH); }`, [/open|float/i, /INPUT_PULLUP|10 kΩ/, /can’t dim|no PWM/i, /pin 12/i]],
  'LED the wrong way round and a capacitor too': [`board uno
part led1 led green
part r1 resistor 220
part c1 capacitor 100uF
net L: board.7 r1.1
net N: r1.2 led1.C
net V: board.5V c1.-
net G: led1.A c1.+ board.GND
--- sketch
void setup() { pinMode(7, OUTPUT); }
void loop() { digitalWrite(7, HIGH); }`, [/led1.*(?:wrong way|reversed)/i, /c1.*(?:wrong way|reversed)/i]],
  'Motor transistor without a diode and without a common ground': [`board uno
part q1 npn 2N2222
part rb resistor 1k
part m1 motor
part bat1 battery 6V
net C: board.9 rb.1
net B: rb.2 q1.B
net K: q1.C m1.2
net V: bat1.+ m1.1
net G: bat1.- q1.E
net G2: board.GND
--- sketch
void setup() { pinMode(9, OUTPUT); }
void loop() { analogWrite(9, 150); delay(100); }`, [/ground/i, /diode/i]],
  'Short, loose leg and two displays with one address': [`board uno
part lcd1 lcd
part lcd2 lcd2004
part r1 resistor 220
net 5V: board.5V lcd1.VCC lcd2.VCC
net GND: board.GND lcd1.GND lcd2.GND
net SDA: board.A4 lcd1.SDA lcd2.SDA
net SCL: board.A5 lcd1.SCL lcd2.SCL
net X: board.13 r1.1
--- sketch
#include <LiquidCrystal_I2C.h>
LiquidCrystal_I2C lcd(0x27, 16, 2);
void setup() { lcd.init(); lcd.print("Hi"); }
void loop() { }`, [/r1/, /0x27/]],
  'Analog pin with Wi-Fi on an ESP32, output on an input-only pin': [`board esp32
part pot1 pot 10k
part led1 led red
part r1 resistor 220
net 3V3: board.3V3 pot1.3
net GND: board.GND pot1.1 led1.C
net P: board.25 pot1.W
net L: board.34 r1.1
net N: r1.2 led1.A
--- sketch
#include <WiFi.h>
void setup() { WiFi.begin("name", "word"); pinMode(34, OUTPUT); }
void loop() { int v = analogRead(25); digitalWrite(34, v > 2000); }`, [/ADC2|Wi-Fi/i, /34.*input|only.*input/i]],
};

module.exports = { GOOD, POOR };
