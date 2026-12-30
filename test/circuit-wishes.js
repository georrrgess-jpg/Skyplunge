'use strict';
// Wishes as they are spoken, for test/circuit.test.js: YES are for the circuits, NO for something else, MORE change the last
// circuit, OTHER do not.
const YES = `make me a circuit that blinks an LED
Hey Bob, can you design a circuit with an Arduino and three LEDs like a traffic light?
wire up a servo with a potentiometer
build me an Arduino project that measures the distance and beeps
make an arduino sketch that fades an LED
I want an ESP32 project that shows the temperature on an OLED display
design a Tinkercad circuit with a button and a buzzer
could you make a breadboard layout for a motor with an L293D
draw me a circuit diagram for a night light
Bob, make a circuit for a motion alarm with a PIR sensor
create a schematic for an LED with a 9 volt battery
wire up a DHT22 to an Arduino Nano
let's build a parking sensor with an arduino
help me build a circuit that waters my plants
make an LED blink with an Arduino
make an L.E.D. blink every second
make a circuit where a button turns on a light
i need a circuit that turns on an led when it gets dark
hook up a relay to an ESP32
hook up an ultrasonic sensor and a buzzer
design a voltage divider with two resistors
can you make a project with a raspberry pi pico and a button
build a line follower with an Arduino Uno
write arduino code for a seven segment counter
please make me an esp 32 weather station
make a our duino thing that turns a servo
program an Arduino to play a melody on a buzzer
make a 555 timer circuit that flashes an LED
connect an LCD display to my Arduino and show hello world
connect a joystick module to an arduino so it moves two servos
make a simple circuit with a battery, a switch and a lamp
build me a wiring diagram for a stepper motor with an arduino
okay Bob, make a breadboard picture of an RGB LED on an Arduino
design an electronic circuit for a doorbell
make me a small circuit with a transistor that switches a motor
create an Arduino sketch and wiring for a soil moisture sensor
make a servo sweep back and forth with a pico
make three leds light up one after the other
make 8 LEDs chase each other
build a theremin with an arduino
set up an arduino with a keypad and a servo as a lock
wire a potentiometer to an analog pin of an arduino
I'd like a circuit that measures light with an LDR and an ESP32
do an arduino project with a joystick and two motors
give me a circuit for a dimmer with a mosfet
make me something with an arduino and a neopixel strip
could you create a little electronics circuit for my son with two LEDs and a button
plan a circuit with a shift register and eight LEDs
build an LED dimmer with a potentiometer and a mosfet
make me an arduino traffic light
sketch out a circuit for a temperature alarm
Hey Bob please design a tinkercad circuit for school with a temperature sensor
put together an arduino circuit with a relay and a push button
i want you to make a circuit with a photoresistor
make a reaction game on an arduino with leds and buttons
make a robot with an Arduino, two DC motors and an L298N
um, can you, make a circuit with, like, a buzzer and a button
code an ESP32 that blinks its built in LED
wire up two buttons and a buzzer
let's make a circuit that counts button presses on a display
design a half adder
build a distance meter with an ultrasonic sensor and an LCD
show me a circuit for a flashing light with an arduino
simulate an arduino circuit with a motor and a transistor
make a circuit
design me a circuit please
make an arduino thing with a distance sensor
could you build me a smart plant pot with an ESP32
make a door alarm with an ESP32 and a magnet
i want to build a robot with arduino
make a thermometer with a pico
make me a circuit to test batteries
build a lie detector with arduino
make a circuit in tinkercad with an arduino and a servo
Can you make an electronic dice with LEDs and an Arduino?
make a dice with 7 leds
make a blinking light on a breadboard
create a police light with a red and a blue LED
Bob make a circuit that lights an LED when I press a button.
make me a clap switch circuit
i want a circuit for my school project
can you wire an LED to a battery`.split('\n');
const NO = `what is a circuit
why does my LED not light
open Tinkercad
start a circuit training workout
make a circuit training plan for my legs
find news about the short circuit in the power plant
what happened with the short circuit in the news
make a poster of the race circuit in Monaco
who won at the circuit in Spa
how does an arduino work
what is an ESP32
how do I connect a servo to an arduino?
make a phone stand for my desk
design a box for my Arduino with a lid
make an Arduino case I can 3D print
3D print a holder for my breadboard
build this circuit in my open Tinkercad window
put an LED on the breadboard in this window
add a resistor in Tinkercad that I have open
make a beat with 120 bpm
play some lofi music
make a red cube in Blender
model a robot arm in Blender
turn on the lights
turn off the LED strip in my room
make the lights in the living room blue
buy an Arduino Uno on Amazon
order ten LEDs and a breadboard
search for arduino projects on YouTube
watch a video about ESP32
write an essay about electric circuits
make a presentation about circuits
make slides about how an arduino works
summarize this article about microcontrollers
explain ohm's law
what does a resistor do
which resistor do I need for a blue LED
is my arduino plugged in
remind me to order resistors tomorrow
set a timer for ten minutes
wire 200 euros to my landlord
connect to the wifi
connect my headphones
press the button on the left
click the big button
make a button on my website that opens a menu
make a widget with a traffic light
make a to do list
write me an email to my teacher about the lab
add solder to my shopping list
draw a cat
make a logo with a light bulb
make a drum pattern
build a house in Minecraft
make a redstone circuit in minecraft
what's the weather like
turn the volume down
make a gym circuit with five exercises
design a name tag that says Max
make a gear with 20 teeth
make a picture of a circuit board as wallpaper
delete the arduino folder
open the arduino ide
upload the sketch to my arduino
translate breadboard into German
make a sketch of a dog
code a website for my bakery
download the ESP32 driver
make a pot for my plant
show me the news about chips
write a story about a robot that has a broken LED
make a playlist for the race circuit
make me a sandwich
make me a list of arduino project ideas
create a quiz about circuits
write a report on the ESP32
design an arduino course
set the LED strip to blue
connect to my ESP32 over bluetooth
make a spreadsheet of resistor values
create a folder called Arduino
show me my arduino files
give me the link to the arduino website
make a note that the LED is broken
make a mind map of electronics
make flashcards about circuit symbols
create a calendar event for the arduino club
show me pictures of an arduino
need new leds for my car
do my homework about circuits
make a poster with LED letters
turn this circuit into a slide
write a python script that sorts my photos
give me a summary of the ESP32 data sheet
make a sign that says Arduino club
write down that the servo needs 5 volts
i want to learn how circuits work
make a table comparing Arduino and ESP32
make an icon of a circuit
design a t-shirt with a circuit pattern
show me the circuit in Silverstone on the map
create a new circuit in Tinkercad in my browser
make a song about an arduino`.split('\n');
const MORE = `add a second LED
use pin 9 instead
make it blink faster
what about an ESP32 instead
add a button that turns it off
can you make the buzzer louder
use a green LED instead of the red one
make the servo turn slower
I want it to beep only below 10 centimeters
replace the potentiometer with a joystick module
do it with an Arduino Nano
use a 330 ohm resistor
show the temperature on a display too
make the light fade instead of blinking
put it on pin A2
and add a motor
write it in MicroPython
connect the sensor to pin 7
could you use millis instead of delay
how about a relay instead of the transistor
take out the buzzer
run it from a 9 volt battery
make it with three LEDs
add a serial print of the distance on the serial monitor
the servo should only go to 90 degrees
make the wires shorter on the breadboard
add debounce to the button
turn the threshold down to 300
make it 5 volts instead
can you use a bigger resistor
swap the LED for a blue one
what if I use a Pico
make the motor go the other way after 5 seconds
make it beep twice
can it also show the humidity
remove the second button
use the I2C display instead`.split('\n');
const OTHER = `make flashcards for the periodic table
make the text bigger in this document
turn the volume down
what is the weather
turn on the lights
turn off the light in the kitchen
make the logo blue
add a slide about LEDs
open Chrome
add milk to my list
make it louder
why does the LED need a resistor
play something faster
make the window smaller
move the meeting to four
what time is it
add a second paragraph
use a bigger font
make the lights in my room red
set the brightness to 50 percent
how do I solder a wire
add a second kick to the beat
make the case for it 5 mm wider
make it blue
make a circuit with a motor
add a button to my website
change the light in my office to green
use a different font
can you also add tomorrow's meeting
add salt
make the beat faster
show me the news
connect my bluetooth speaker
add more bass
move the window to the left`.split('\n');
module.exports = { YES, NO, MORE, OTHER };
