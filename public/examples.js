// Ready-made circuits. A component is [type, x, y, rot, values].
import { newComponent, normalize } from './model.js';

const recipes = {
  lamp: {
    view: { readings: true, names: false, values: false },
    comps: [['supply', 0, 4, 1, { u: 4.5 }], ['ammeter', 3, 0, 0], ['switch', 3, 8, 0], ['lamp', 6, 4, 1, { u: 3.5 }], ['voltmeter', 10, 4, 1]],
    wires: [[0, 0, 0, 2], [0, 0, 1, 0], [5, 0, 10, 0], [6, 0, 6, 2], [10, 0, 10, 2], [0, 6, 0, 8], [0, 8, 1, 8], [5, 8, 10, 8], [6, 6, 6, 8], [10, 6, 10, 8]],
  },
  resistor: { // the same circuit as with the lamp
    view: { readings: true, names: false, values: false },
    comps: [['supply', 0, 4, 1, { u: 4.5 }], ['ammeter', 3, 0, 0], ['switch', 3, 8, 0], ['resistor', 6, 4, 1, { r: 15 }], ['voltmeter', 10, 4, 1]],
    wires: [[0, 0, 0, 2], [0, 0, 1, 0], [5, 0, 10, 0], [6, 0, 6, 2], [10, 0, 10, 2], [0, 6, 0, 8], [0, 8, 1, 8], [5, 8, 10, 8], [6, 6, 6, 8], [10, 6, 10, 8]],
  },
  series: { // one lamp, two in series and two in parallel, each circuit with a similar battery
    view: { names: false, values: false, flow: true },
    comps: [['lamp', 4, 0, 0], ['battery', 4, 6, 0, { showValue: true }], ['lamp', 15, 0, 0], ['lamp', 19, 0, 0], ['battery', 17, 6, 0, { showValue: true }],
      ['lamp', 30, 0, 0], ['lamp', 30, 4, 0], ['battery', 30, 8, 0, { showValue: true }]],
    wires: [[0, 0, 2, 0], [6, 0, 8, 0], [0, 0, 0, 6], [8, 0, 8, 6], [0, 6, 2, 6], [6, 6, 8, 6],
      [12, 0, 13, 0], [21, 0, 22, 0], [12, 0, 12, 6], [22, 0, 22, 6], [12, 6, 15, 6], [19, 6, 22, 6],
      [26, 0, 28, 0], [32, 0, 34, 0], [26, 4, 28, 4], [32, 4, 34, 4], [26, 0, 26, 4], [26, 4, 26, 8], [34, 0, 34, 4], [34, 4, 34, 8], [26, 8, 28, 8], [32, 8, 34, 8]],
  },
  resistors: { // one resistor, two in series and two in parallel. The ammeters have the same unit, so that their readings are easy to compare.
    view: { readings: true, names: false, values: false, flow: true },
    comps: [['resistor', 4, 0, 0, { r: 15 }], ['ammeter', 0, 3, 3, { unit: 'mA' }], ['battery', 4, 6, 0, { showValue: true }],
      ['resistor', 15, 0, 0, { r: 15 }], ['resistor', 19, 0, 0, { r: 15 }], ['ammeter', 12, 3, 3, { unit: 'mA' }], ['battery', 17, 6, 0, { showValue: true }],
      ['resistor', 30, 0, 0, { r: 15 }], ['resistor', 30, 4, 0, { r: 15 }], ['ammeter', 26, 6, 3, { unit: 'mA' }], ['battery', 30, 9, 0, { showValue: true }]],
    wires: [[0, 0, 2, 0], [6, 0, 8, 0], [0, 0, 0, 1], [8, 0, 8, 6], [0, 5, 0, 6], [0, 6, 2, 6], [6, 6, 8, 6],
      [12, 0, 13, 0], [21, 0, 22, 0], [12, 0, 12, 1], [22, 0, 22, 6], [12, 5, 12, 6], [12, 6, 15, 6], [19, 6, 22, 6],
      [26, 0, 28, 0], [32, 0, 34, 0], [26, 4, 28, 4], [32, 4, 34, 4], [26, 0, 26, 4], [34, 0, 34, 9], [26, 8, 26, 9], [26, 9, 28, 9], [32, 9, 34, 9]],
  },
  led: {
    comps: [['supply', 0, 3, 1, { u: 3 }], ['resistor', 4, 0, 0, { r: 100 }], ['ammeter', 4, 6, 2], ['led', 8, 3, 1], ['voltmeter', 11, 3, 1]],
    wires: [[0, 0, 0, 1], [0, 0, 2, 0], [6, 0, 11, 0], [8, 0, 8, 1], [11, 0, 11, 1], [0, 5, 0, 6], [0, 6, 2, 6], [6, 6, 11, 6], [8, 5, 8, 6], [11, 5, 11, 6]],
  },
  twoways: { // the same circuit with a battery, and with a supply voltage and a ground
    view: { names: false, values: false, flow: true },
    comps: [['battery', 0, 5, 1, { u: 9, showValue: true }], ['resistor', 6, 3, 1, { r: 330 }], ['led', 6, 7, 1],
      ['vcc', 12, 0, 3, { u: 9 }], ['resistor', 12, 3, 1, { r: 330 }], ['led', 12, 7, 1], ['gnd', 12, 10, 1]],
    wires: [[0, 0, 0, 3], [0, 0, 6, 0], [6, 0, 6, 1], [0, 7, 0, 9], [0, 9, 6, 9]],
  },
  rc: {
    window: 10,
    comps: [['battery', 0, 4, 1, { u: 9 }], ['switch', 5, 0, 0, { closed: true }], ['resistor', 11, 0, 0, { r: 1000 }], ['capacitor', 16, 4, 1, { c: 1e-3, scopeU: true, scopeI: true }], ['switch', 8, 4, 1], ['voltmeter', 21, 4, 1]],
    wires: [[0, 2, 0, 0], [0, 0, 3, 0], [7, 0, 9, 0], [8, 0, 8, 2], [8, 6, 8, 8], [13, 0, 21, 0], [16, 0, 16, 2], [21, 0, 21, 2], [0, 6, 0, 8], [0, 8, 21, 8], [16, 6, 16, 8], [21, 6, 21, 8]],
  },
  lc: {
    window: 2,
    comps: [['battery', 0, 4, 1, { u: 9, r: 1 }], ['switch', 5, 0, 0, { closed: true }], ['capacitor', 10, 4, 1, { c: 1e-3, scopeU: true }], ['switch', 15, 0, 0], ['inductor', 20, 4, 1, { l: 1, r: 2, scopeI: true }]],
    wires: [[0, 2, 0, 0], [0, 0, 3, 0], [7, 0, 13, 0], [10, 0, 10, 2], [17, 0, 20, 0], [20, 0, 20, 2], [0, 6, 0, 8], [0, 8, 20, 8], [10, 6, 10, 8], [20, 6, 20, 8]],
  },
  dcac: { // the same circuit twice: the effective value of the alternating voltage equals the direct voltage
    window: 0.1, speed: 0.01, scope: false, view: { readings: false, names: false, values: false, flow: true },
    comps: [0, 16].flatMap((x) => [[x ? 'ac' : 'battery', x + 5, 8, 0, { u: 6 }], ['ammeter', x + 10, 4, 1], ['lamp', x + 5, 0, 0, { u: 6, scopeU: true }]]),
    wires: [0, 16].flatMap((x) => [[x, 0, x, 8], [x, 8, x + 3, 8], [x, 0, x + 3, 0], [x + 7, 0, x + 10, 0], [x + 10, 0, x + 10, 2], [x + 10, 6, x + 10, 8], [x + 7, 8, x + 10, 8]]),
  },
  rectifier: {
    window: 0.1, speed: 0.01,
    comps: [['ac', -3, 6, 1, { u: 6, scopeU: true }], ['diode', 6, 2, 3], ['diode', 12, 2, 3], ['diode', 6, 10, 3], ['diode', 12, 10, 3], ['resistor', 24, 6, 1, { r: 200, scopeU: true }], ['switch', 18, 2, 1], ['capacitor', 18, 8, 1, { c: 1e-4 }]],
    wires: [[-3, 4, 6, 4], [6, 4, 6, 8], [-3, 8, -3, 9], [-3, 9, 3, 9], [3, 9, 3, 6], [3, 6, 12, 6], [12, 4, 12, 8], [6, 0, 24, 0], [24, 0, 24, 4], [24, 8, 24, 12], [6, 12, 24, 12], [18, 4, 18, 6], [18, 10, 18, 12]],
  },
  rlc: {
    window: 0.1, speed: 0.01,
    comps: [['ac', 0, 4, 1, { u: 5, freq: 50, scopeU: true }], ['ammeter', 4, 0, 0], ['resistor', 10, 0, 0, { r: 20, scopeI: true }], ['inductor', 16, 0, 0, { l: 0.1 }], ['capacitor', 20, 4, 1, { c: 1e-4 }], ['voltmeter', 25, 4, 1]],
    wires: [[0, 0, 0, 2], [0, 0, 2, 0], [6, 0, 8, 0], [12, 0, 14, 0], [18, 0, 25, 0], [20, 0, 20, 2], [25, 0, 25, 2], [20, 6, 20, 8], [25, 6, 25, 8], [0, 6, 0, 8], [0, 8, 25, 8]],
  },
  transistor: { // a small current turns a large one on
    comps: [['battery', 0, 4, 1, { u: 9 }], ['switch', 4, 3, 1], ['resistor', 7, 6, 0, { r: 10000 }], ['resistor', 7, 0, 0, { r: 330 }], ['led', 11, 2, 1], ['npn', 11, 6, 1]],
    wires: [[0, 0, 0, 2], [0, 0, 5, 0], [9, 0, 11, 0], [4, 0, 4, 1], [4, 5, 4, 6], [4, 6, 5, 6], [0, 6, 0, 8], [0, 8, 11, 8]],
  },
  multivibrator: { // each transistor turns the other one off for as long as its capacitor takes to charge; they differ a little, as real ones do, and that starts it
    comps: [['battery', 0, 7, 1, { u: 9 }], ['resistor', 4, 2, 1, { r: 470 }], ['led', 4, 6, 1], ['capacitor', 6, 8, 0, { c: 1e-5 }], ['npn', 4, 12, 1, { flip: true, scopeU: true }],
      ['resistor', 8, 4, 1, { r: 47000 }], ['resistor', 12, 4, 1, { r: 47000 }], ['resistor', 16, 2, 1, { r: 470 }], ['led', 16, 6, 1], ['capacitor', 14, 8, 2, { c: 1e-5 }], ['npn', 16, 12, 1, { beta: 110, scopeU: true }]],
    wires: [[0, 0, 0, 5], [0, 0, 16, 0], [8, 0, 8, 2], [12, 0, 12, 2], [4, 8, 4, 10], [8, 6, 8, 10], [8, 10, 14, 10], [14, 10, 14, 12], [12, 6, 12, 12], [6, 12, 12, 12], [16, 8, 16, 10], [0, 9, 0, 14], [0, 14, 16, 14]],
    window: 2, scope: false,
  },
  relay: { // two separate circuits: a small one moves the contact of the other
    comps: [['battery', 0, 4, 1, { u: 6 }], ['switch', 3, 0, 0], ['relay', 6, 4, 1], ['lamp', 11, 0, 0, { u: 3.5 }], ['battery', 14, 4, 1, { u: 4.5 }]],
    wires: [[0, 0, 0, 2], [0, 0, 1, 0], [5, 0, 6, 0], [6, 0, 6, 2], [0, 6, 0, 8], [0, 8, 6, 8], [6, 6, 6, 8], [8, 0, 8, 2], [8, 0, 9, 0], [13, 0, 14, 0], [14, 0, 14, 2], [8, 6, 8, 8], [8, 8, 14, 8], [14, 6, 14, 8]],
  },
  blinker: { // at rest the contact charges the capacitor, until the coil pulls it over to the LED and the capacitor runs down
    comps: [['capacitor', 8, 0, 0, { c: 2e-3, scopeU: true }], ['relay', 8, 4, 2, { r: 400, pull: 0.016 }], ['resistor', 0, 3, 1, { r: 100 }], ['resistor', 3, 10, 1, { r: 330 }], ['led', 3, 14, 1], ['battery', 13, 11, 1, { u: 9 }]],
    wires: [[0, 0, 6, 0], [0, 0, 0, 1], [6, 0, 6, 4], [10, 0, 10, 4], [10, 0, 16, 0], [16, 0, 16, 16], [0, 5, 0, 7], [0, 7, 6, 7], [3, 6, 6, 6], [3, 6, 3, 8], [10, 6, 13, 6], [13, 6, 13, 9], [13, 13, 13, 16], [3, 16, 16, 16]],
    window: 2, scope: false,
  },
  amplifier: { // the last capacitor takes the direct voltage away from the output, and the last resistor ties it to the ground
    window: 0.1, speed: 0.01,
    comps: [['vcc', 12, 0, 3, { u: 9 }], ['ac', -1, 9, 1, { u: 0.1 }], ['resistor', 1, 7, 0, { r: 10000 }], ['capacitor', 5, 7, 0, { c: 1e-6 }], ['resistor', 7, 3, 1, { r: 180000 }], ['resistor', 12, 3, 1, { r: 1000 }], ['npn', 12, 7, 1], ['gnd', 12, 12, 1],
      ['capacitor', 18, 5, 0, { c: 1e-6 }], ['resistor', 21, 8, 1, { r: 47000 }], ['gnd', 21, 12, 1],
      ['probe', -1, 7, 3, { name: 'Vin', potential: false, scopeU: true }], ['probe', 21, 5, 0, { name: 'Vout', potential: false, scopeU: true }]],
    wires: [[7, 1, 12, 1], [7, 5, 7, 7], [7, 7, 10, 7], [12, 5, 16, 5], [20, 5, 21, 5], [21, 5, 21, 6], [21, 10, 21, 11], [-1, 11, 12, 11], [12, 9, 12, 11]],
  },
  fuzz: { // the classic pedal with two transistors. A rheostat does the work of the fuzz knob, and a resistor that of the volume.
    window: 0.02, speed: 0.1, view: { values: true },
    comps: [['vcc', 14, -3, 3, { u: 9 }], ['ac', 3, 17, 1, { u: 0.05, freq: 200 }], ['capacitor', 7, 9, 0, { c: 2.2e-6 }], ['resistor', 14, 3, 1, { r: 33000 }], ['npn', 14, 9, 1],
      ['resistor', 18, 0, 0, { r: 470 }], ['resistor', 22, 3, 1, { r: 8200 }], ['npn', 22, 9, 1], ['resistor', 18, 13, 0, { r: 100000 }], ['resistor', 22, 17, 1, { r: 1000 }],
      ['rheostat', 26, 15, 1, { r: 1000, position: 0, name: 'Fuzz' }], ['capacitor', 26, 19, 1, { c: 2.2e-5 }], ['capacitor', 26, 0, 0, { c: 1e-8 }], ['resistor', 31, 9, 1, { r: 500000 }],
      ['resistor', 3, 13, 1, { r: 10000 }], // the pickup of the guitar is no ideal source
      ['probe', 3, 15, 3, { name: 'In', potential: false, scopeU: true }], ['probe', 31, 3, 0, { name: 'Out', potential: false, scopeU: true }],
      ...[3, 14, 22, 26, 31].map((x) => ['gnd', x, 22, 1])],
    wires: [[14, -2, 14, 1], [14, 0, 16, 0], [14, 5, 14, 7], [20, 0, 24, 0], [22, 0, 22, 1], [22, 5, 22, 7], [28, 0, 31, 0], [31, 0, 31, 7], [14, 6, 18, 6], [18, 6, 18, 9], [18, 9, 20, 9],
      [3, 9, 5, 9], [3, 9, 3, 11], [9, 9, 12, 9], [11, 9, 11, 13], [11, 13, 16, 13], [20, 13, 26, 13], [22, 11, 22, 13], [22, 13, 22, 15], [22, 19, 22, 21], [14, 11, 14, 21], [3, 19, 3, 21], [31, 11, 31, 21]],
  },
  electra: { // one transistor makes the signal larger, and two diodes cut off its tops. The last resistor is the load.
    window: 0.02, speed: 0.1, view: { values: true },
    comps: [['vcc', 14, -2, 3, { u: 9 }], ['resistor', 14, 1, 1, { r: 47000 }], ['npn', 14, 9, 1], ['resistor', 14, 13, 1, { r: 680 }], ['resistor', 11, 5, 0, { r: 2.2e6 }],
      ['capacitor', 5, 9, 0, { c: 1e-7 }], ['resistor', 3, 11, 1, { r: 10000 }], ['ac', 3, 15, 1, { u: 0.05, freq: 200 }],
      ['capacitor', 18, 5, 0, { c: 1e-7 }], ['diode', 22, 11, 1], ['diode', 26, 11, 3], ['resistor', 30, 11, 1, { r: 100000 }],
      ['probe', 3, 13, 3, { name: 'In', potential: false, scopeU: true }], ['probe', 30, 7, 0, { name: 'Out', potential: false, scopeU: true }],
      ...[3, 14, 22, 26, 30].map((x) => ['gnd', x, 18, 1])],
    wires: [[14, 3, 14, 5], [14, 5, 14, 7], [13, 5, 14, 5], [14, 5, 16, 5], [9, 5, 9, 9], [7, 9, 12, 9], [14, 15, 14, 17], [20, 5, 30, 5], [22, 5, 22, 9], [26, 5, 26, 9], [30, 5, 30, 9],
      [22, 13, 22, 17], [26, 13, 26, 17], [30, 13, 30, 17]],
  },
};

export const EXAMPLES = Object.keys(recipes);
/** { doc, window, speed, scope: false when it stays shut, view: what the drawing shows, if not what the user has chosen } */
export function example(name) {
  const { comps, wires, window = null, speed = 1, scope, view } = recipes[name];
  const doc = { comps: [], wires };
  for (const [type, x, y, rot, values] of comps) doc.comps.push({ ...newComponent(doc, type, x, y, rot), ...values });
  return { doc: normalize(doc), window, speed, scope, view };
}
