# Circuits (9.0): notes

What was tried, with which real program, and what was not.

## What Bob makes from one wish

A wiring guide to open in the browser, breadboard and circuit diagram (PNG and SVG), the sketch (`.ino` or MicroPython), a parts list and a project for Wokwi. The model writes only parts, nets, sketch and what to press in the trial run; places, wires, currents and the run are worked out on the PC.

Boards: Uno, Nano, Mega, ESP32 DevKitC, Raspberry Pi Pico, or none.

## Tried

| What | With | Result |
|---|---|---|
| Sketches compile | avr-gcc 7.3 with the real Arduino core 1.8.6 and the genuine libraries | 14 of 14 example sketches for the Uno, 7 of 7 from fresh wishes |
| Bob's run of a sketch against the real machine code | avr8js, 8 examples | edges of Blink within 0.05 ms, traffic light 0.03 ms, buttons 1.4 ms, motor 4.3 ms; motor serial output 100 of 100 lines equal; PWM share 0.2 to 0.3 points on average; servo within 1 degree; LCD text the same |
| Voltages | ngspice 42, 500 random circuits of resistors, LEDs, diodes and transistors | at most 1.1 mV apart wherever more than 0.1 microampere flows. Nets in which nothing flows differ by up to 0.25 V, since each program assumes its own leakage |
| Official Arduino examples | 70 sketches | 66 run, 4 are said to be not simulated (a library or header that Bob does not know), no false mistake |
| Good circuits | 10 examples | nothing found |
| Poor circuits | 8 examples | every fault found |
| Breadboard | nets read back from the holes | about 13,000 random circuits and all examples without a fault; about 7 % of the random ones do not fit on a board, which is said |
| Circuit diagram | nets read back from the lines, and nothing lying on anything | all examples, and 4,664 random circuits without a fault in the last state |
| Wokwi files | Wokwi's own diagram linter | no error, no warning; it calls some part types undocumented (ESP32, Pico, DS18B20) |
| Whole way | `craft/maker.js` with written replies | the examples, and ten fresh wishes |

The breadboard pictures and diagrams were looked at one by one and mended.

## Good to know

- The distance sensor reads 99 cm in the real code where Bob's run says 100: pulseIn differs by 1 %.
- The servo pin differs by 3.7 points of PWM on average, because Bob keeps the angle and not the pulse. The angle itself is right.
- A run may take 20 s of computing. When it is cut short, the inputs that were not reached are named.
- Light in percent is a scale of its own: 0 % is 1 lux, 50 % about 30 lux, 100 % is 1000 lux.
- "Never went on in the run" is a hint, not a proof. In a game of chance a light may just not have had its turn.
- Wokwi has no transistor and no motor driver. Only that file leaves them out, and Bob says so.

## Not tried

- No real board was wired or flashed.
- Sketches for the ESP32 were not compiled, and the MicroPython ones did not run in real MicroPython: `arduino-cli` and its boards could not be downloaded here.
- The Wokwi projects were not opened on the website, only checked with the linter.
- No model was asked by these tests; what it answers to a wish is not covered.

## Open

- No KiCad export. It was not proven to open with the same nets, so it is left out.
- References as parameters (`int &x`) and unknown libraries end in "not simulated"; wiring and pins are still checked then.
- Big projects with eight modules or more make a wide picture with small writing; the SVG can be enlarged.
