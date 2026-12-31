// Finnish and English texts. The first choice is what the user picked before, then the browser's
// languages, then English, as in FuzzPlot and FuzzMotion.

const STORE = 'fuzzcircuit.language';

const texts = {
  fi: {
    decimal: ',',
    'language': 'Kieli',
    'about.link': 'Tietoja',
    'theme': 'Vaalea tai tumma',

    'group.sources': 'Jännitelähteet', 'group.passive': 'Passiivi\u00adkomponentit', 'group.semiconductors': 'Puolijohteet', 'group.meters': 'Mittarit', 'group.misc': 'Muut',
    'type.battery': 'Paristo', 'type.supply': 'Jännitelähde', 'type.ac': 'Vaihtojännite', 'type.resistor': 'Vastus', 'type.resistorUS': 'Vastus', 'type.rheostat': 'Säätövastus',
    'type.lamp': 'Lamppu', 'type.switch': 'Kytkin', 'type.ammeter': 'Virtamittari', 'type.voltmeter': 'Jännitemittari',
    'type.diode': 'Diodi', 'type.led': 'LED', 'type.capacitor': 'Kondensaattori', 'type.inductor': 'Käämi', 'type.probe': 'Mittapää', 'type.npn': 'NPN-transistori', 'type.fuse': 'Sulake', 'type.relay': 'Rele', 'type.vcc': 'Käyttöjännite', 'type.gnd': 'GND',

    'palette': 'Komponentit',
    'tool.select': 'Valitse', 'tool.wire': 'Johdin', 'tool.erase': 'Pyyhekumi', 'tips.title': 'Pikanäppäimet', 'tips.turn': '(Rotate) Kierrä komponenttia', 'tips.erase': '(Erase) Pyyhi osia pois', 'tips.wire': '(Wire) Piirrä johtimia', 'tips.select': '(Select) Valitse ja siirrä', 'tips.move': '(Move) Siirrä näkymää', 'tips.undo': 'Kumoa', 'tips.show': 'Näytä pikanäppäimet', 'tips.ok': 'Ok!',
    'tip.select': 'Valitse ja siirrä (S)', 'tip.wire': 'Piirrä johtimia (W)', 'tip.erase': 'Pyyhi osia pois (E)', 'tool.pan': 'Siirrä näkymää (M)',
    'edit': 'Muokkaus',
    'undo': 'Kumoa (Ctrl+Z)', 'redo': 'Tee uudelleen (Ctrl+Y)', 'fit': 'Sovita näkymään',
    'grid.lines': 'Näytä ruudukko', 'grid.points': 'Näytä pisteet',
    'examples': 'Esimerkit…', 'clear': 'Tyhjennä kaavio', 'clear.ask': 'Tyhjennetäänkö kaavio?', 'clear.info': 'Kaikki komponentit ja johdot poistetaan. Voit kumota tyhjennyksen.', 'clear.yes': 'Tyhjennä', 'clear.no': 'Peruuta',
    'copy': 'Kopioi', 'copy.picture': 'Kopioi kuva', 'copy.options': 'Kuvan kopiointivaihtoehdot', 'copy.dark': 'Kopioi tumma', 'copy.light': 'Kopioi vaalea', 'share': 'Kopioi linkki', 'download': 'Lataa kuva', 'png': 'Lataa PNG', 'png.kind': 'kuva', 'svg.kind': 'vektorikuva', 'svg': 'Lataa SVG',
    'demo.start': 'Demo: vain kaavio ja oskilloskooppi', 'demo.end': 'Lopeta demo (Esc)',
    'show.name': 'Näytä nimi', 'show.value': 'Näytä arvo', 'show': 'Näytä kaaviossa', 'show.readings': 'Mittarien lukemat', 'show.names': 'Nimet', 'show.values': 'Arvot', 'show.poles': 'Komponenttien navat', 'show.flow': 'Virran kulku', 'show.pace': 'Virran nopeus',
    'on.readings': 'Näytä lukemat', 'on.names': 'Näytä nimet', 'on.values': 'Näytä arvot', 'on.flow': 'Näytä virta',
    'off.readings': 'Piilota lukemat', 'off.names': 'Piilota nimet', 'off.values': 'Piilota arvot', 'off.flow': 'Piilota virta',
    'area': 'Kytkentäkaavio',

    'example.lamp': 'Lampun virta ja jännitehäviö', 'example.resistor': 'Vastuksen virta ja jännitehäviö', 'example.series': 'Lamput sarjassa ja rinnan', 'example.resistors': 'Vastukset sarjassa ja rinnan', 'example.led': 'LEDin ominaiskäyrä', 'example.twoways': 'Ekvivalentit LED-piirit',
    'example.rc': 'Kondensaattorin lataus ja purku', 'example.lc': 'Värähtelypiiri', 'example.dcac': 'Tasavirta ja vaihtovirta', 'example.rectifier': 'Tasasuuntaus', 'example.rlc': 'RLC-piiri vaihtojännitteellä', 'example.transistor': 'Transistori kytkimenä', 'example.multivibrator': 'Astabiili multivibraattori', 'example.relay': 'Rele ohjaa lamppua', 'example.blinker': 'Rele vilkuttaa LEDiä', 'example.amplifier': 'Transistorivahvistin', 'example.fuzz': 'Fuzz Face', 'example.electra': 'Electra Distortion',

    'time.play': 'Käynnistä (välilyönti)', 'time.pause': 'Tauko (välilyönti)', 'time.stop': 'Pysäytä', 'time': 'Simulaatio', 'time.speed': 'Ajan nopeus',
    'time.normal': 'Aika: normaali', 'time.slow': 'Aika: 1/{n}',

    'start': 'Näin pääset alkuun', 'start.place': 'Vedä osia piirtoalueelle.', 'start.wire': 'Klikkaa osan päätä ja vie johdin toiseen osaan.',
    'start.choose': 'Klikkaa osaa, niin voit muuttaa sen arvoja.', 'start.rotate': 'Kierrä osaa', 'start.remove': 'Poista osa',
    'component': 'Komponentti', 'components': 'Komponentit',
    'many': '{count} valittua',
    'wire': 'Johdin',
    'rotate': 'Käännä (R)', 'flip': 'Vaihda navat (F)', 'mirror': 'Peilaa (F)', 'duplicate': 'Monista (Ctrl+D)', 'remove': 'Poista (Delete)',
    'name': 'Nimi',
    'field.voltage': 'Jännite', 'field.effective': 'Tehollinen jännite', 'field.frequency': 'Taajuus', 'field.internal': 'Sisäinen resistanssi',
    'field.resistance': 'Resistanssi', 'field.maximum': 'Suurin resistanssi', 'field.position': 'Säätö',
    'ratings': 'Nimellisarvot', 'field.ratedVoltage': 'Nimellisjännite', 'field.ratedCurrent': 'Nimellisvirta', 'field.heats': 'Hehkulanka lämpenee',
    'field.beta': 'Virtavahvistus β', 'field.coil': 'Käämin resistanssi', 'field.pull': 'Virta, joka vetää koskettimen', 'field.capacitance': 'Kapasitanssi', 'field.inductance': 'Induktanssi', 'field.color': 'Väri', 'field.maxCurrent': 'Suurin sallittu virta', 'field.burns': 'Voi palaa', 'threshold': 'kynnysjännite noin {u}',
    'fuse.burnt': 'Sulake paloi, koska virta oli yli {i}. Selvitä syy, ennen kuin vaihdat sulakkeen.', 'fuse.replace': 'Vaihda uusi sulake', 'say.fuseBurnt': 'Sulake paloi ja katkaisi virran',
    'led.burnt': 'LED paloi, koska virta oli yli {i}. Pienennä virtaa sarjavastuksella.', 'led.replace': 'Vaihda uusi LED', 'say.ledBurnt': 'LED paloi: liian suuri virta', 'field.mode': 'Mittari näyttää',
    'field.unit': 'Yksikkö', 'unit.auto': 'Automaattinen', 'unit.mA': 'mA', 'unit.A': 'A', 'mode.auto': 'Automaattinen', 'mode.mean': 'Tasa-arvo (=)', 'mode.rms': 'Tehollisarvo (~)',
    'color.red': 'Punainen', 'color.yellow': 'Keltainen', 'color.green': 'Vihreä', 'color.blue': 'Sininen', 'color.white': 'Valkoinen',
    'switch.open': 'Avaa kytkin', 'switch.close': 'Sulje kytkin',
    'invalid': 'Kirjoita luku väliltä {min} – {max}.',
    'probe.measures': 'Lukema kaaviossa', 'vcc.note': 'Jännite on GND:n suhteen. Virta palaa lähteeseen GND-symbolin kautta, joten piirissä pitää olla ainakin yksi.',
    'gnd.note': 'Potentiaali on 0 V. Kaikki GND-symbolit kuuluvat samaan pisteeseen, vaikka niiden välillä ei ole johtoa.',
    'probe.note': 'Potentiaali on 0 V GND:ssä. Jos sitä ei ole, 0 V on jännitelähteen miinusnavassa, ja voit raahata 0 V -merkin muualle piiriin. Haarautumispisteessä virta on pisteeseen tulevien virtojen summa.',
    'reading.potential': 'Potentiaali', 'reading.u': 'Jännite', 'reading.i': 'Virta', 'reading.p': 'Teho', 'reading.ube': 'Jännite U_BE', 'reading.uce': 'Jännite U_CE', 'reading.ib': 'Kantavirta I_B', 'reading.ic': 'Kollektorivirta I_C', 'reading.mean': 'Keskiarvot', 'reading.ucoil': 'Käämin jännite', 'reading.icoil': 'Käämin virta', 'reading.contact': 'Kosketin', 'reading.icontact': 'Koskettimen virta', 'contact.open': 'levossa', 'contact.closed': 'vetänyt', 'reading.effective': 'Teholliset arvot, keskimääräinen teho',
    'scope.u': 'Jännite', 'scope.i': 'Virta',

    'scope': 'Oskilloskooppi', 'scope.window': 'Aikaväli', 'scope.trigger': 'Trigger', 'scope.triggerInfo': 'Trigger eli liipaisu: pitää toistuvan käyrän paikallaan', 'scope.time': 'aika', 'scope.show': 'Näytä oskilloskooppi', 'scope.hide': 'Piilota oskilloskooppi',
    'scope.empty': 'Lisää johtimelle mittapää, niin sen kuvaaja tulee tähän. Voit myös klikata komponenttia ja valita kuvaajan oikealta.',
    'scope.resize': 'Säädä korkeutta vetämällä',


    'warn.short': 'Oikosulku! Jännitelähteen navat on yhdistetty ilman vastusta.',
    'say.wire': 'Enter: valmis, Esc: peruuta',
    'say.copied': 'Kopioitu', 'say.linkCopied': 'Linkki kopioitu', 'say.failed': 'Kopiointi ei onnistunut', 'say.badLink': 'Linkin piiriä ei voitu avata',
    'say.tooLong': 'Piiri on liian suuri linkkiin', 'say.cleared': 'Tyhjennetty. Kumoa: Ctrl+Z',
  },
  en: {
    decimal: '.',
    'language': 'Language',
    'about.link': 'About',
    'theme': 'Light or dark',

    'group.sources': 'Voltage sources', 'group.passive': 'Passive components', 'group.semiconductors': 'Semi\u00adconductors', 'group.meters': 'Meters', 'group.misc': 'Misc',
    'type.battery': 'Battery', 'type.supply': 'DC source', 'type.ac': 'AC source', 'type.resistor': 'Resistor', 'type.resistorUS': 'Resistor', 'type.rheostat': 'Rheostat',
    'type.lamp': 'Lamp', 'type.switch': 'Switch', 'type.ammeter': 'Ammeter', 'type.voltmeter': 'Voltmeter',
    'type.diode': 'Diode', 'type.led': 'LED', 'type.capacitor': 'Capacitor', 'type.inductor': 'Inductor', 'type.probe': 'Probe', 'type.npn': 'NPN transistor', 'type.fuse': 'Fuse', 'type.relay': 'Relay', 'type.vcc': 'Supply voltage', 'type.gnd': 'GND',

    'palette': 'Components',
    'tool.select': 'Select', 'tool.wire': 'Wire', 'tool.erase': 'Eraser', 'tips.title': 'Keyboard shortcuts', 'tips.turn': 'Rotate component', 'tips.erase': 'Erase', 'tips.wire': 'Wire', 'tips.select': 'Select', 'tips.move': 'Move view', 'tips.undo': 'Undo', 'tips.show': 'Show keyboard shortcuts', 'tips.ok': 'Gotcha!',
    'tip.select': 'Select and move (S)', 'tip.wire': 'Draw wires (W)', 'tip.erase': 'Wipe parts away (E)', 'tool.pan': 'Move the view (M)',
    'edit': 'Editing',
    'undo': 'Undo (Ctrl+Z)', 'redo': 'Redo (Ctrl+Y)', 'fit': 'Fit to view',
    'grid.lines': 'Show grid lines', 'grid.points': 'Show dots',
    'examples': 'Examples…', 'clear': 'Clear the circuit', 'clear.ask': 'Clear the circuit?', 'clear.info': 'All components and wires will be removed. You can undo this.', 'clear.yes': 'Clear', 'clear.no': 'Cancel',
    'copy': 'Copy', 'copy.picture': 'Copy image', 'copy.options': 'Image copy options', 'copy.dark': 'Copy dark', 'copy.light': 'Copy light', 'share': 'Copy link', 'download': 'Download picture', 'png': 'Download PNG', 'png.kind': 'image', 'svg.kind': 'vector image', 'svg': 'Download SVG',
    'demo.start': 'Demo: only the diagram and the oscilloscope', 'demo.end': 'End the demo (Esc)',
    'show.name': 'Show name', 'show.value': 'Show value', 'show': 'Show in the circuit', 'show.readings': 'Meter readings', 'show.names': 'Names', 'show.values': 'Values', 'show.poles': 'Component poles', 'show.flow': 'Current flow', 'show.pace': 'Speed of current',
    'on.readings': 'Show readings', 'on.names': 'Show names', 'on.values': 'Show values', 'on.flow': 'Show current',
    'off.readings': 'Hide readings', 'off.names': 'Hide names', 'off.values': 'Hide values', 'off.flow': 'Hide current',
    'area': 'Circuit diagram',

    'example.lamp': 'Current and voltage drop of a lamp', 'example.resistor': 'Current and voltage drop of a resistor', 'example.series': 'Lamps in series and in parallel', 'example.resistors': 'Resistors in series and in parallel', 'example.led': 'Characteristic curve of a LED', 'example.twoways': 'Equivalent LED Circuits',
    'example.rc': 'Charging and discharging a capacitor', 'example.lc': 'Oscillating circuit', 'example.dcac': 'Direct and alternating current', 'example.rectifier': 'Rectifier', 'example.rlc': 'RLC circuit with AC', 'example.transistor': 'Transistor as a switch', 'example.multivibrator': 'Astable multivibrator', 'example.relay': 'A relay controls a lamp', 'example.blinker': 'A relay flashes an LED', 'example.amplifier': 'Transistor amplifier', 'example.fuzz': 'Fuzz Face', 'example.electra': 'Electra Distortion',

    'time.play': 'Run (space)', 'time.pause': 'Pause (space)', 'time.stop': 'Stop', 'time': 'Simulation', 'time.speed': 'Speed of time',
    'time.normal': 'Time: normal', 'time.slow': 'Time: 1/{n}',

    'start': 'Getting started', 'start.place': 'Drag parts onto the drawing area.', 'start.wire': 'Click the end of a part and lead the wire to another part.',
    'start.choose': 'Click a part to change its values.', 'start.rotate': 'Rotate a part', 'start.remove': 'Delete a part',
    'component': 'Component', 'components': 'Components',
    'many': '{count} selected',
    'wire': 'Wire',
    'rotate': 'Rotate (R)', 'flip': 'Swap the poles (F)', 'mirror': 'Mirror (F)', 'duplicate': 'Duplicate (Ctrl+D)', 'remove': 'Remove (Delete)',
    'name': 'Name',
    'field.voltage': 'Voltage', 'field.effective': 'Effective voltage (RMS)', 'field.frequency': 'Frequency', 'field.internal': 'Internal resistance',
    'field.resistance': 'Resistance', 'field.maximum': 'Maximum resistance', 'field.position': 'Setting',
    'ratings': 'Rated values', 'field.ratedVoltage': 'Rated voltage', 'field.ratedCurrent': 'Rated current', 'field.heats': 'The filament heats up',
    'field.beta': 'Current gain β', 'field.coil': 'Resistance of the coil', 'field.pull': 'Current that pulls the contact', 'field.capacitance': 'Capacitance', 'field.inductance': 'Inductance', 'field.color': 'Colour', 'field.maxCurrent': 'Largest allowed current', 'field.burns': 'Can burn out', 'threshold': 'threshold voltage about {u}',
    'fuse.burnt': 'The fuse blew because the current was over {i}. Find the reason before you replace the fuse.', 'fuse.replace': 'Put in a new fuse', 'say.fuseBurnt': 'The fuse blew and cut the current',
    'led.burnt': 'The LED burnt out because the current was over {i}. Use a series resistor to limit the current.', 'led.replace': 'Put in a new LED', 'say.ledBurnt': 'The LED burnt out: too much current', 'field.mode': 'The meter shows',
    'field.unit': 'Unit', 'unit.auto': 'Automatic', 'unit.mA': 'mA', 'unit.A': 'A', 'mode.auto': 'Automatic', 'mode.mean': 'Mean value (=)', 'mode.rms': 'Effective value (~)',
    'color.red': 'Red', 'color.yellow': 'Yellow', 'color.green': 'Green', 'color.blue': 'Blue', 'color.white': 'White',
    'switch.open': 'Open the switch', 'switch.close': 'Close the switch',
    'invalid': 'Enter a number from {min} to {max}.',
    'probe.measures': 'Reading in the diagram', 'vcc.note': 'The voltage is relative to GND. The current returns to the source through a GND symbol, so the circuit needs at least one.',
    'gnd.note': 'The potential is 0 V. All GND symbols belong to the same point, although no wire connects them.',
    'probe.note': 'The potential is 0 V at GND. Without one it is 0 V at the negative pole of the source, and you can drag the 0 V mark elsewhere in the circuit. Where wires branch, the current is the sum of the currents that come to the point.',
    'reading.potential': 'Potential', 'reading.u': 'Voltage', 'reading.i': 'Current', 'reading.p': 'Power', 'reading.ube': 'Voltage U_BE', 'reading.uce': 'Voltage U_CE', 'reading.ib': 'Base current I_B', 'reading.ic': 'Collector current I_C', 'reading.mean': 'Mean values', 'reading.ucoil': 'Coil voltage', 'reading.icoil': 'Coil current', 'reading.contact': 'Contact', 'reading.icontact': 'Contact current', 'contact.open': 'at rest', 'contact.closed': 'pulled', 'reading.effective': 'Effective values, mean power',
    'scope.u': 'Voltage', 'scope.i': 'Current',

    'scope': 'Oscilloscope', 'scope.window': 'Window', 'scope.trigger': 'Trigger', 'scope.triggerInfo': 'Trigger: holds a repeating curve still', 'scope.time': 'time', 'scope.show': 'Show the oscilloscope', 'scope.hide': 'Hide the oscilloscope',
    'scope.empty': 'Add a probe to a wire, and its graph appears here. You can also click a component and choose a graph on the right.',
    'scope.resize': 'Drag to change the height',


    'warn.short': 'Short circuit! The poles of a source are joined without any resistance.',
    'say.wire': 'Enter: done, Esc: cancel',
    'say.copied': 'Copied', 'say.linkCopied': 'Link copied', 'say.failed': 'Copying failed', 'say.badLink': 'The circuit in the link could not be opened',
    'say.tooLong': 'The circuit is too large for a link', 'say.cleared': 'Cleared. Undo: Ctrl+Z',
  },
};

let stored;
try { stored = localStorage.getItem(STORE); } catch { /* Storage can be disabled. */ }
let language = [stored, ...navigator.languages.map((l) => l.slice(0, 2).toLowerCase())].find((l) => Object.hasOwn(texts, l ?? '')) || 'en';
const listeners = [];

export const t = (key, values = {}) => (texts[language][key] ?? texts.en[key] ?? key).replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole);

/** A number with the decimal separator of the language. */
export const localNumber = (text) => String(text).replace('.', t('decimal'));

export const onLanguageChange = (listener) => listeners.push(listener);

/** Fills in the texts of an element: data-i18n for its text and data-i18n-label for its name and tooltip. */
export function translate(root = document) {
  for (const element of root.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
  for (const element of root.querySelectorAll('[data-i18n-label]')) {
    element.ariaLabel = t(element.dataset.i18nLabel);
    if (element.matches('button, select, a')) element.title = element.ariaLabel;
  }
}

function apply() {
  document.documentElement.lang = language;
  translate();
  for (const button of document.querySelectorAll('#language button')) button.ariaPressed = String(button.lang === language);
}

for (const code of Object.keys(texts)) {
  const button = document.createElement('button');
  button.lang = code;
  button.textContent = code.toUpperCase();
  button.onclick = () => {
    language = code;
    try { localStorage.setItem(STORE, code); } catch { /* Switching still works. */ }
    apply();
    for (const listener of listeners) listener();
  };
  document.getElementById('language').append(button);
}
apply();
