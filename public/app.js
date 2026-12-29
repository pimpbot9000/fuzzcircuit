// Ties the drawing, the simulation and the panels together.
import { t, onLanguageChange, localNumber } from './i18n.js';
import { TYPES, validate, normalize, newComponent, transform, terminals, connections, wireCurrents, probesOf, isProbe, overlaps, keepZeros, keepsNodes, isWide, isSingle } from './model.js';
import { Simulation } from './solver.js';
import { PALETTES, symbol, hasValue } from './symbols.js';
import { createEditor } from './editor.js';
import { createInspector } from './panel.js';
import { createQuick } from './quick.js';
import { createLive } from './live.js';
import { Scope, WINDOWS, COLORS } from './scope.js';
import { measured } from './format.js';
import { EXAMPLES, example } from './examples.js';
import { toSvg, toPng, download, toLink, fromLink } from './share.js';

const $ = (id) => document.getElementById(id);
const STORE = 'fuzzcircuit.circuit', THEME = 'fuzzcircuit.theme', GRID_STYLE = 'fuzzcircuit.grid', SHOW = 'fuzzcircuit.show', SCOPE_HEIGHT = 'fuzzcircuit.scope', SCOPE_WIDTH = 'fuzzcircuit.scopeWidth', TIPS = 'fuzzcircuit.tips', PACE = 'fuzzcircuit.pace';
const SPEEDS = [1, 0.1, 0.01, 0.001];
const TRACES = { light: COLORS, dark: ['#6ea0ff', '#ff5c70', '#42c99a', '#c79bf7', '#48bfd8', '#e0a458'] };
const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { /* Everything works without storage. */ } };
const recall = (key) => { try { return localStorage.getItem(key); } catch { return null; } };

const sim = new Simulation();
const live = createLive($('drawing'));
const scope = new Scope({ u: $('graph-u').querySelector('canvas'), i: $('graph-i').querySelector('canvas') });
let tone = recall(THEME) === 'light' ? 'light' : 'dark';
// What the drawing shows. Names and values belong to the components; here is what a new component gets,
// and only the buttons change it.
const show = { readings: true, names: true, values: false, flow: true };
try { const old = JSON.parse(recall(SHOW)); for (const name in show) if (typeof old?.[name] === 'boolean') show[name] = old[name]; } catch { /* Use these. */ }
const chosenShow = { ...show }; // the user's own choices. An example can show less without changing them.
function setView(view) { for (const name in show) show[name] = typeof view?.[name] === 'boolean' ? view[name] : chosenShow[name]; }
const LABELS = { names: 'showName', values: 'showValue' };
let gridLines = recall(GRID_STYLE) === 'lines';
let demo = false; // only the drawing and the oscilloscope show
const wide = matchMedia('(min-width: 900px) and (min-aspect-ratio: 5/4)');
let beside = false; // in demo mode on a wide screen the oscilloscope is on the right, also when it is shut
let scopeOpen = false; // shut, only its heading shows, but the curves go on
let state = 'run', speed = 1; // state: 'run', 'pause', or 'stop', when the circuit has no power
let past = [], future = [], editing = false;
let flowOf = () => [];
let shorted = new Set();
let closedBefore = ''; // the relays whose contacts are pulled in the drawing

const app = {
  doc: { comps: [], wires: [] }, selection: new Set(), wires: new Set(),
  labels: () => ({ showName: show.names, showValue: show.values }),
  tone: () => tone, gridLines: () => gridLines,
  drawOptions: () => ({ readings: visibleReadings(), flow: show.flow && state !== 'stop', shorted: warned(), zeros: sim.zeros, closed: contacts(), colors: curveColors(tone) }),
  select(ids, wires) { app.selection = new Set(ids); app.wires = new Set(wires); inspect(); editor.draw(); },
  commit(doc) {
    keep();
    const old = new Set(app.doc.comps.map((c) => c.id));
    app.doc = keepZeros(app.doc, doc); live.restart(); changed();
    const against = doc.comps.filter((c) => isProbe(c) && !old.has(c.id) && sim.results.get(c.id).i < 0);
    for (const c of against) c.flip = !c.flip; // a new probe looks along the current
    if (against.length) changed();
    inspect();
  },
  /** Can the zero of the potential be at this point? Only where a source gives a potential. */
  zeroFits: ([x, y]) => sim.known.has(connections(app.doc).nodeAt({ x, y })),
  /** Moves the zero of the potential. zero is one of sim.zeros. */
  moveZero(zero, [x, y]) {
    const old = app.doc.zeros || [], now = zero.source ? null : old[zero.chosen];
    if (now?.x === x && now.y === y) return;
    keep(); editing = false;
    app.doc = { ...app.doc, zeros: [{ x, y }, ...old.filter((one) => one !== now)] };
    changed();
    // Another one in the same part of the circuit has lost its meaning
    const { nodeAt } = connections(app.doc), left = app.doc.zeros.filter((one, i) => !sim.known.has(nodeAt(one)) || sim.zeros.some((used) => used.chosen === i));
    if (left.length < app.doc.zeros.length) { app.doc.zeros = left; changed(); }
    inspect();
  },
  toggle(id) { app.set(id, 'closed', !app.doc.comps.find((c) => c.id === id).closed, true); inspect(); },
  /** Changes one value. Typing one number is one step in the history: last ends it. */
  set(id, name, value, last) {
    const c = app.doc.comps.find((comp) => comp.id === id);
    if (c && c[name] !== value) { if (!editing) keep(); editing = !last; c[name] = value; if (value && isProbe(c) && ['current', 'scopeI'].includes(name) && !(name === 'current' ? c.scopeI : c.current) && sim.results.get(id)?.i < 0) c.flip = !c.flip; changed(); if (value && (name === 'scopeU' || name === 'scopeI') && scope.traces.length) { showScope(true); save(); } }
    if (last) editing = false;
  },
  /** Puts a new LED or fuse in the place of a burnt one. */
  replace(id) { app.set(id, 'burnt', false, true); inspect(); },
  setAll(name, value) {
    keep();
    for (const c of chosen()) c[name] = value;
    changed();
  },
  act(name) { ACTIONS[name](); },
  wiring(on) { clearTimeout(sayTimer); $('status').textContent = on ? t('say.wire') : ''; },
  viewed(view, doc) { quick.show(app.selection.size === 1 && !app.wires.size ? doc.comps.find((c) => app.selection.has(c.id)) : undefined, view); },
  largest: () => demo ? 3 : 1.6, // how much a small circuit is enlarged to fill the view
  redrawn() { closedBefore = String(contacts()); live.find(); refresh(true); },
  toolChanged(tool, type) {
    for (const button of document.querySelectorAll('[data-tool]')) button.ariaPressed = String(!type && button.dataset.tool === tool);
    for (const button of document.querySelectorAll('[data-type]')) button.ariaPressed = String(button.dataset.type === type);
  },
  meters: () => app.doc.comps.filter((c) => c.type === 'ammeter' || c.type === 'voltmeter' || isProbe(c)),
  /** The text that a meter or a probe shows. */
  read(meter) {
    const r = sim.reading(meter.id, meter.mode), [u, i] = isProbe(meter) ? [meter.potential, meter.current] : [meter.type === 'voltmeter', meter.type === 'ammeter'];
    return [u && measured(r.v, 'V'), i && measured(r.i, 'A')].filter(Boolean).join('  ');
  },
};

/** A probe has the color of its curve. */
const curveColors = (name) => new Map(scope.traces.filter((x) => x.probe).map((x) => [x.id, TRACES[name][COLORS.indexOf(x.color)]]));

let sayTimer;
function say(key) { $('status').textContent = t(key); clearTimeout(sayTimer); sayTimer = setTimeout(() => { $('status').textContent = ''; }, 3500); }

// ---- History ----
const snapshot = () => JSON.stringify(app.doc);
function keep() { past.push(snapshot()); if (past.length > 200) past.shift(); future = []; }
function travel(from, to) {
  if (!from.length) return;
  to.push(snapshot()); app.doc = JSON.parse(from.pop()); editing = false; live.restart();
  app.selection = new Set([...app.selection].filter((id) => app.doc.comps.some((c) => c.id === id))); app.wires = new Set();
  changed(); inspect();
}

// ---- Changes ----
function changed() {
  const wasAlternating = sim.period > 0;
  flowOf = wireCurrents(app.doc);
  const { elements, nodeAt } = connections(app.doc);
  sim.load(elements, probesOf(app.doc, flowOf), (app.doc.zeros || []).map(nodeAt));
  shorted = new Set(sim.shorted());
  if (sim.period && !wasAlternating && speed === 1) { // slow enough to see
    setSpeed(0.01);
    if (scope.window > 1) setWindow(0.1);
  }
  const before = scope.traces.length;
  scope.setTraces(sim.dynamic ? app.doc.comps : []);
  // The first curve opens the oscilloscope, and it shuts with the last one
  showScope(!before === !scope.traces.length ? scopeOpen : !before);
  save();
  live.forget();
}
const save = () => remember(STORE, JSON.stringify({ doc: app.doc, window: scope.window, speed, scope: scopeOpen, view: show }));

/** Opens or shuts the oscilloscope, and shows everything again. A circuit that was in view stays so. */
function showScope(open) {
  const seen = editor.sees(), fitted = editor.fitted(), was = scopeOpen;
  scopeOpen = open;
  showParts(); editor.draw();
  if (open !== was && (open ? seen && !editor.sees() : fitted)) editor.fit();
}

function showParts() {
  $('undo').disabled = !past.length; $('redo').disabled = !future.length;
  $('clear').disabled = $('copy').disabled = $('copy-more').disabled = $('share').disabled = $('download').disabled = !app.doc.comps.length && !app.doc.wires.length;
  $('warning').hidden = !warned().size; $('warning').textContent = t('warn.short');
  $('speed').hidden = $('scope-time').hidden = $('clock').hidden = !sim.dynamic;
  $('stop').disabled = state === 'stop';
  showOptions();
  $('grid-style').toggleAttribute('data-lines', gridLines);
  $('grid-style').ariaLabel = $('grid-style').title = t(gridLines ? 'grid.points' : 'grid.lines');
  $('scope').classList.toggle('shut', !scopeOpen); $('sizer').hidden = !scopeOpen; arrange();
  $('scope-toggle').ariaExpanded = String(scopeOpen);
  $('scope-toggle').ariaLabel = $('scope-toggle').title = t(scopeOpen ? 'scope.hide' : 'scope.show');
  $('scope-empty').hidden = scope.traces.length > 0;
  $('scope-empty').textContent = t('scope.empty') + (sim.dynamic ? ` ${t('scope.emptyToo')}` : '');
  $('graph-u').hidden = !scope.traces.some((x) => x.kind === 'u'); $('graph-i').hidden = !scope.traces.some((x) => x.kind === 'i');
  $('play').toggleAttribute('data-running', state === 'run');
  $('play').ariaLabel = $('play').title = t(state === 'run' ? 'time.pause' : 'time.play');
  $('legend').replaceChildren(...new Map(scope.traces.map((x) => [x.id, x])).values().map((x) => {
    const item = document.createElement('span'), line = document.createElement('i');
    line.style.background = TRACES[tone][COLORS.indexOf(x.color)]; item.append(line, x.name); return item;
  }));
}

/** true or false, or 'mixed' if only some components show their name or value. */
function shown(name) {
  const list = name === 'names' ? app.doc.comps : name === 'values' ? app.doc.comps.filter(hasValue) : [];
  if (!list.length) return show[name];
  const count = list.filter((c) => c[LABELS[name]]).length;
  return count === list.length ? true : count ? 'mixed' : false;
}
function showOptions() {
  $('flow-speed').hidden = !show.flow;
  for (const button of document.querySelectorAll('[data-show]')) {
    const name = button.dataset.show, now = shown(name);
    button.ariaPressed = String(now);
    button.title = t(`${now === true ? 'off' : 'on'}.${name}`);
  }
}

function inspect() {
  inspector.show(app.doc.comps.filter((c) => app.selection.has(c.id)), app.wires.size, sim.dynamic);
  refresh(true);
}

// ---- Things that change while time passes ----
function readingTexts() {
  return new Map(app.meters().map((m) => [m.id, app.read(m)]));
}

/** The readings that are drawn. A circuit without power has none. */
const visibleReadings = () => show.readings && state !== 'stop' ? readingTexts() : undefined;
const contacts = () => state === 'stop' ? [] : sim.closed;
const warned = () => state === 'stop' ? new Set() : shorted;

let lastText = 0;
/** Shows the readings, the clock and the lights as they are. now: also the texts, which otherwise change only at times. */
function refresh(now) {
  const time = performance.now();
  if (now || time - lastText > 120) {
    lastText = time;
    live.read(readingTexts());
    inspector.update((c) => state === 'stop' ? { v: NaN, i: NaN, p: NaN } : sim.reading(c.id, ['ammeter', 'voltmeter'].includes(c.type) ? c.mode : c.type === 'npn' ? 'mean' : 'auto'), sim.period > 0, contacts());
    $('clock').textContent = `${localNumber(sim.t.toFixed(speed < 0.05 ? 4 : speed < 0.5 ? 3 : 1))} s`;
  }
  live.shine(app.doc.comps, (id) => shorted.size || state === 'stop' ? 0 : sim.glow(id), PALETTES[tone].paper);
}

const clearSmoke = () => { live.clearSmoke(); $('status').textContent = ''; };
/** The LEDs and fuses that have just burnt. This is no step in the history, so undoing what burnt one also mends it. */
function burn(ids) {
  let type;
  for (const id of ids) {
    const c = app.doc.comps.find((x) => x.id === id);
    if (!c) continue;
    c.burnt = true; type = c.type;
    live.smoke(c);
  }
  changed(); if (type) say(`say.${type}Burnt`);
  if (ids.some((id) => app.selection.has(id))) inspect();
}

function showTrigger() {
  const button = $('trigger'), on = String(scope.held(sim.period, speed));
  if (button.hidden === sim.period > 0) button.hidden = !sim.period; // without an alternating voltage there is nothing to hold
  if (button.getAttribute('aria-pressed') !== on) button.setAttribute('aria-pressed', on);
}

let lastFrame = 0, steps = 0;
function frame(time) {
  const seconds = Math.min(0.1, (time - lastFrame) / 1000);
  lastFrame = time;
  const moving = state === 'run' && sim.dynamic && !editor.busy;
  const present = (id) => sim.results?.get(id)?.i ?? 0;
  let [currentOf, moments] = (state === 'pause' && live.last) || [present, [present]];
  if (moving) {
    const sums = new Map(), first = steps;
    sim.run(seconds * speed, speed / 60, (now) => {
      scope.sample(now, sim.results);
      steps++;
      // An alternating current can be zero at one moment, but not at two moments 10 steps apart
      if (steps % 10 === 0) { const then = new Map([...sim.results].map(([id, r]) => [id, r.i])); moments = [...moments.slice(-1), (id) => then.get(id) || 0]; }
      for (const [id, r] of sim.results) sums.set(id, (sums.get(id) || 0) + r.i);
    });
    // With fast alternating current the dots stay where they are, as the electrons do.
    if (String(sim.closed) !== closedBefore) { shorted = new Set(sim.shorted()); showParts(); editor.draw(); } // a relay moved its contact
    if (steps > first) currentOf = (id) => (sums.get(id) || 0) / (steps - first);
  }
  if (state === 'run' && !editor.busy) {
    sim.age(seconds);
    if (sim.burnt.length) burn(sim.burnt);
  }
  if (!editor.busy && state !== 'stop') {
    // An alternating or oscillating current is zero for a moment twice in a period, and the dots must not blink then.
    // Without a source of alternating current the moment is short, and the dots soon leave a branch that is switched off.
    const patience = sim.period ? Math.min(1500, 250 + 250 * sim.period / speed) : sim.dynamic ? 80 : 0;
    live.flow(state === 'run' ? seconds : 0, [currentOf, moments], { comps: app.doc.comps, flowOf, shorted: shorted.size > 0, patience, pace: 2 ** pace.value }); // on pause the dots stand still
  }
  if (moving) refresh(false);
  if (scopeOpen) scope.draw(sim.t, sim.period, speed, { ...PALETTES[tone], traces: TRACES[tone] });
  showTrigger();
  requestAnimationFrame(frame);
}

// ---- Actions ----
const chosen = () => app.doc.comps.filter((c) => app.selection.has(c.id));
const ACTIONS = {
  rotate() {
    if (editor.armed) { editor.turnGhost(); return; }
    if (app.selection.size !== 1) return;
    let next = transform(app.doc, app.selection, [], (c) => ({ rot: (c.rot + 1) % 4 }));
    const [only] = chosen();
    if (only && isWide(only) && !(next && keepsNodes(app.doc, next, true))) { // no room for the wires to follow, so they stay where they are
      const turned = { ...only, rot: (only.rot + 1) % 4 };
      next = overlaps(app.doc, turned) ? null : normalize({ ...app.doc, comps: app.doc.comps.map((c) => c === only ? turned : c) });
    }
    if (next) { app.wires = new Set(); app.commit(next); }
  },
  /** Changes the poles over. The wires stay where they are. */
  flip() {
    if (!app.selection.size) return;
    const only = app.selection.size === 1 && chosen()[0];
    if (only && isWide(only)) { // the base or the contact goes to the other side, and the wires follow
      const next = transform(app.doc, app.selection, [], (c) => ({ flip: !c.flip }));
      if (next) { app.wires = new Set(); app.commit(next); }
      return;
    }
    app.commit({ ...app.doc, comps: app.doc.comps.map((c) => !app.selection.has(c.id) ? { ...c } : isSingle(c) ? { ...c } : isProbe(c) ? { ...c, flip: !c.flip } : { ...c, rot: (c.rot + 2) % 4 }) });
  },
  mirror() { ACTIONS.flip(); },
  remove() {
    if (!app.selection.size && !app.wires.size) return;
    const doc = normalize({ comps: app.doc.comps.filter((c) => !app.selection.has(c.id)), wires: app.doc.wires.filter((_, i) => !app.wires.has(i)) });
    app.selection = new Set(); app.wires = new Set();
    app.commit(doc);
  },
  duplicate() {
    if (!app.selection.size) return;
    // Far enough below that the copy does not touch the circuit
    const bottom = Math.max(...app.doc.comps.flatMap((c) => terminals(c).map(([, y]) => y)), ...app.doc.wires.flatMap(([, a, , b]) => [a, b]));
    const top = Math.min(...chosen().flatMap((c) => [c.y, ...terminals(c).map(([, y]) => y)]));
    const near = chosen().map((c) => ({ ...c, y: c.y + 3 }));
    const touches = (c) => overlaps(app.doc, { ...c, id: -1 }) || terminals(c).some(([x, y]) => app.doc.wires.some(([a, b, d, e]) => x >= Math.min(a, d) && x <= Math.max(a, d) && y >= Math.min(b, e) && y <= Math.max(b, e)) || app.doc.comps.some((o) => terminals(o).some((p) => p[0] === x && p[1] === y)));
    const dy = app.wires.size || near.some(touches) ? bottom - top + 3 : 3;
    const doc = { comps: [...app.doc.comps], wires: [...app.doc.wires, ...[...app.wires].map((i) => app.doc.wires[i].map((v, n) => n % 2 ? v + dy : v))] };
    const ids = [];
    for (const c of chosen()) {
      const { id, name } = newComponent(doc, c.type, 0, 0);
      doc.comps.push({ ...c, id, name, y: c.y + dy, ...(c.burnt && { burnt: false }) }); ids.push(id);
    }
    app.selection = new Set(ids); app.wires = new Set();
    app.commit(normalize(doc));
  },
};

function setSpeed(value) { speed = SPEEDS.includes(value) ? value : 1; showSpeed(); }
/** The same choice is beside the play button and in the oscilloscope, which is alone in the demo mode. */
function showSpeed() { for (const id of ['speed', 'scope-speed']) $(id).value = String(speed); }
function setWindow(value) { scope.window = WINDOWS.includes(value) ? value : 5; $('window').value = String(scope.window); scope.clear(); }

/** Replaces the whole circuit. */
function open(doc, settings = {}) {
  app.doc = doc; app.selection = new Set(); app.wires = new Set(); editing = false;
  sim.load([]); sim.t = 0; sim.carry = 0;
  clearSmoke();
  setView(settings.view);
  scope.clear(); scope.chosen = null; scope.traces = []; scopeOpen = settings.scope === true; live.restart();
  setSpeed(settings.speed || 1); setWindow(settings.window || 5);
  const wanted = speed;
  state = 'run';
  changed();
  if (settings.speed) setSpeed(wanted);
  if (settings.scope === false) showScope(false);
  inspect(); editor.fit(); save();
}

// ---- Pictures and links ----
const picture = (name = 'light') => toSvg(app.doc, { tone: name, readings: visibleReadings(), zeros: sim.zeros, closed: contacts(), colors: curveColors(name) });
async function openLink() {
  try {
    const value = await fromLink(location.hash);
    if (!value) return false;
    if (app.doc.comps.length) keep();
    open(value.doc, value);
    history.replaceState(null, '', location.pathname); // so that reloading keeps later changes
    return true;
  } catch { say('say.badLink'); return false; }
}

// ---- Controls ----
const inspector = createInspector($('inspector'), app);
const quick = createQuick($('board'), { set: (...change) => app.set(...change), inspect: () => inspect() });
const editor = createEditor($('drawing'), app);

const icons = { ink: 'currentColor', paper: 'none', muted: 'currentColor' };
/** The components in the list, under their headings. */
const GROUPS = {
  sources: ['battery', 'supply', 'ac', 'vcc'], passive: ['resistor', 'resistorUS', 'rheostat', 'lamp', 'capacitor', 'inductor'],
  semiconductors: ['diode', 'led', 'npn'], meters: ['ammeter', 'voltmeter', 'probe'], misc: ['switch', 'fuse', 'relay', 'gnd'],
};
for (const [name, types] of Object.entries(GROUPS)) {
  const group = document.createElement('div'), title = document.createElement('h3');
  title.id = `group-${name}`; title.dataset.i18n = `group.${name}`;
  group.setAttribute('role', 'group'); group.setAttribute('aria-labelledby', title.id);
  group.append(title, ...types.map(paletteButton)); $('components').append(group);
}
function paletteButton(type) {
  const { values, rot = 0 } = TYPES[type];
  const button = document.createElement('button');
  button.dataset.type = type;
  button.innerHTML = `<svg viewBox="${type === 'probe' ? '-29 -37' : type === 'relay' ? '-10 -24' : type === 'gnd' ? '-42 -28' : '-42 -24'} 84 47" aria-hidden="true"><g transform="rotate(${rot * 90})">${symbol({ type, ...values }, icons)}</g>${type === 'vcc' ? '<text y="-8" text-anchor="middle" font-size="13" font-weight="600" fill="currentColor" stroke="none">+V</text>' : ''}</svg><span data-i18n="type.${type}"></span>`;
  button.onpointerdown = (event) => {
    if (event.button) return;
    button.dataset.was = String(editor.armed === type);
    try { button.releasePointerCapture(event.pointerId); } catch { /* It was not captured. */ }
    editor.arm(type); editor.dragFromPalette(event);
  };
  // A click leaves the component waiting for a place, and another click lets it go.
  button.onclick = (event) => { if (event.detail === 0) editor.arm(type); else if (button.dataset.was === 'true') editor.arm(null); };
  return button;
}
for (const button of document.querySelectorAll('[data-tool]')) button.onclick = () => editor.setTool(button.dataset.tool);
// The hand is a switch: another click brings the pointer back
const toggleHand = () => editor.setTool(editor.tool === 'pan' && !editor.armed ? 'select' : 'pan');
document.querySelector('[data-tool=pan]').onclick = toggleHand;
// How fast the dots of the current move: each step of one doubles the speed. Time goes on as before.
const pace = $('flow-speed').querySelector('input');
pace.value = Number(recall(PACE)) || 0;
pace.onchange = () => remember(PACE, pace.value);
for (const button of document.querySelectorAll('[data-show]')) button.onclick = () => {
  const name = button.dataset.show;
  show[name] = chosenShow[name] = shown(name) !== true;
  remember(SHOW, JSON.stringify(chosenShow)); save();
  if (LABELS[name] && app.doc.comps.length) {
    keep();
    for (const c of app.doc.comps) c[LABELS[name]] = show[name];
    changed(); inspect();
  } else { showParts(); editor.draw(); }
};

/** Puts the oscilloscope beside the drawing or below it. */
function arrange() {
  if (beside === (demo && wide.matches)) return;
  beside = !beside;
  document.documentElement.toggleAttribute('data-beside', beside);
  if (beside) $('scope').after($('time')); else $('warning').after($('time'));
  $('sizer').setAttribute('aria-orientation', beside ? 'vertical' : 'horizontal');
}
wide.onchange = () => { const fitted = editor.fitted(); arrange(); if (fitted) editor.fit(); };

function setDemo(on) {
  demo = on;
  document.documentElement.toggleAttribute('data-demo', on); arrange();
  editor.setTool('select'); app.select([], []);
  editor.fit();
}
// The shortcut keys, until the user has seen them. After that the light bulb brings them back. A touch screen has no keys.
const hasKeys = matchMedia('(hover: hover) and (pointer: fine)').matches;
function showTips(on) { $('tips').hidden = !on; $('tips-show').hidden = on || !hasKeys; }
showTips(hasKeys && !recall(TIPS));
function hideTips() {
  const inside = $('tips').contains(document.activeElement);
  showTips(false); remember(TIPS, 'seen');
  if (inside) $('tips-show').focus({ focusVisible: false });
}
$('tips-show').onclick = (event) => { showTips(true); if (!event.detail) $('tips-ok').focus(); };
$('tips-ok').onclick = hideTips;
$('demo').onclick = () => setDemo(true);
$('demo-end').onclick = () => setDemo(false);

$('undo').onclick = () => travel(past, future);
$('redo').onclick = () => travel(future, past);
$('fit').onclick = () => editor.fit();
$('grid-style').onclick = () => { gridLines = !gridLines; remember(GRID_STYLE, gridLines ? 'lines' : 'dots'); showParts(); editor.draw(); };
$('clear').onclick = () => $('clearing').showModal();
$('clear-yes').onclick = () => { keep(); open({ comps: [], wires: [] }); say('say.cleared'); };
$('clearing').onclick = (event) => { if (event.target === $('clearing')) $('clearing').close(); }; // beside the box
$('clearing').onkeydown = (event) => event.stopPropagation(); // the keys of the drawing do nothing meanwhile
function openExample(name) {
  const { doc, ...settings } = example(name);
  setView(settings.view);
  for (const c of doc.comps) { const { showValue } = c; Object.assign(c, app.labels()); c.showValue ||= showValue; } // an example can show a single value
  if (app.doc.comps.length) keep();
  open(doc, settings);
}
$('examples').onchange = () => { const name = $('examples').value; $('examples').value = ''; openExample(name); };
function setState(next) { state = next; showParts(); editor.draw(); }
$('play').onclick = () => setState(state === 'run' ? 'pause' : 'run');
// Takes the power away: time returns to zero, capacitors lose their charge and lamps go out.
/** Burnt LEDs and fuses are as new when the simulation is stopped. Like burning, this is no step in the history. */
function mend() {
  const burnt = app.doc.comps.filter((c) => c.burnt);
  if (!burnt.length) return;
  for (const c of burnt) c.burnt = false;
  clearSmoke(); changed(); inspect();
}
$('stop').onclick = () => { mend(); sim.reset(); scope.clear(); live.restart(); setState('stop'); };
$('trigger').onclick = () => { scope.chosen = !scope.held(sim.period, speed); showTrigger(); };
for (const id of ['speed', 'scope-speed']) $(id).onchange = () => { setSpeed(Number($(id).value)); save(); refresh(true); };
$('window').onchange = () => { setWindow(Number($('window').value)); save(); };
$('scope').querySelector('.scope-head').onclick = (event) => { if (!event.target.closest('.controls')) { showScope(!scopeOpen); save(); } };

// The handle between the drawing and the oscilloscope
const setScopeSize = (size, side = beside) => { const name = side ? '--scope-width' : '--scope-height'; if (size) $('middle').style.setProperty(name, `${size}px`); else $('middle').style.removeProperty(name); };
const scopeSize = () => beside ? $('scope').offsetWidth : $('scope').offsetHeight;
/** Returns a function that changes the size. A circuit that was wholly in view stays so, and it grows back if the view was not moved by hand. */
function scopeSizer() {
  const seen = editor.sees();
  let fitted = editor.fitted();
  return (size) => {
    setScopeSize(size && Math.max(1, Math.round(size)));
    if (fitted || seen && !editor.sees()) { editor.fit(); fitted = true; }
  };
}
const rememberScopeSize = (size) => remember(beside ? SCOPE_WIDTH : SCOPE_HEIGHT, size);
const keepScopeSize = () => { const size = scopeSize(); setScopeSize(size); rememberScopeSize(size); }; // the size that it really got
$('sizer').onpointerdown = (event) => {
  if (event.button) return;
  const sizer = $('sizer'), at = (e) => beside ? e.clientX : e.clientY, start = at(event), size = scopeSize(), resize = scopeSizer();
  let moved = false;
  sizer.setPointerCapture(event.pointerId);
  sizer.onpointermove = (e) => { moved ||= Math.abs(at(e) - start) > 2; if (moved) resize(size + start - at(e)); };
  sizer.onlostpointercapture = () => { sizer.onpointermove = sizer.onlostpointercapture = null; if (moved) keepScopeSize(); };
};
$('sizer').ondblclick = () => { scopeSizer()(0); rememberScopeSize(''); };
$('sizer').onkeydown = (event) => {
  const step = (beside ? { ArrowLeft: 20, ArrowRight: -20 } : { ArrowUp: 20, ArrowDown: -20 })[event.key];
  if (!step) return;
  event.preventDefault(); event.stopPropagation(); // the arrows also move components
  scopeSizer()(scopeSize() + step); keepScopeSize();
};
setScopeSize(Number(recall(SCOPE_HEIGHT)) || 0, false); setScopeSize(Number(recall(SCOPE_WIDTH)) || 0, true);

async function copyPicture(name = 'light') {
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': toPng(picture(name)) })]); say('say.copied'); } catch { say('say.failed'); }
}
$('copy').onclick = () => copyPicture();
$('copy-dark').onclick = () => copyPicture('dark');
$('copy-light').onclick = () => copyPicture();
$('share').onclick = async () => {
  try { await navigator.clipboard.writeText(await toLink({ doc: app.doc, window: scope.window, speed }, location.origin + location.pathname)); say('say.linkCopied'); } catch (error) { say(error.code === 'too_long' ? 'say.tooLong' : 'say.failed'); }
};
/** A menu that a button opens. It shuts at a choice, at Escape and when the user goes elsewhere. */
function addMenu(button, menu) {
  const show = (on) => { menu.hidden = !on; button.setAttribute('aria-expanded', String(on)); };
  const leave = (event) => { if (!menu.contains(event.target) && !button.contains(event.target)) show(false); };
  button.onclick = () => { show(menu.hidden); if (!menu.hidden) menu.querySelector('button').focus({ focusVisible: false }); };
  menu.addEventListener('click', () => { show(false); button.focus({ focusVisible: false }); });
  addEventListener('pointerdown', leave, true);
  addEventListener('focusin', leave);
  addEventListener('keydown', (event) => { // before the drawing gets the key
    if (event.key !== 'Escape' || menu.hidden) return;
    event.stopPropagation(); show(false); button.focus();
  }, true);
}
addMenu($('download'), $('formats')); addMenu($('copy-more'), $('copies'));
$('png').onclick = async () => download(await toPng(picture()), 'fuzzcircuit.png');
$('svg').onclick = () => download(new Blob([picture().text], { type: 'image/svg+xml' }), 'fuzzcircuit.svg');

// A button that was pressed with a pointer lets the focus go. Otherwise the browser would frame it at the next key, such as W.
addEventListener('click', (event) => {
  const button = event.detail && event.target.closest?.('button, input[type=checkbox]');
  if (button && button === document.activeElement && !button.closest('.menu, [aria-controls]')) button.blur();
});

function paint() {
  document.documentElement.dataset.tone = tone;
  $('copy-more').hidden = tone !== 'dark'; // on white there is nothing to choose
}
$('theme').onclick = () => { tone = tone === 'dark' ? 'light' : 'dark'; remember(THEME, tone); paint(); showParts(); editor.draw(); };

addEventListener('keydown', (event) => {
  const target = event.target;
  if (target.matches?.('input:not([type=checkbox], [type=range]), select, textarea')) return;
  const command = event.ctrlKey || event.metaKey, k = event.key.toLowerCase();
  const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
  const run = (f) => { event.preventDefault(); f(); };
  if (editor.wiring && (k === 'backspace' || k === 'delete' || (command && k === 'z'))) { run(() => editor.unwire()); return; }
  if (editor.wiring && k === 'enter' && !target.matches?.('button, a, summary')) { run(() => editor.endWire()); return; }
  if (command && k === 'z') run(() => event.shiftKey ? travel(future, past) : travel(past, future));
  else if (command && k === 'y') run(() => travel(future, past));
  else if (command && k === 'd') run(ACTIONS.duplicate);
  else if (command && k === 'a') run(() => app.select(app.doc.comps.map((c) => c.id), app.doc.wires.keys()));
  else if (command || event.altKey) return;
  else if (k === 'delete' || k === 'backspace') run(ACTIONS.remove);
  else if (k === 'escape') { if (!demo && !$('tips').hidden) hideTips(); else if (demo && !editor.wiring && !editor.armed && !app.selection.size && !app.wires.size) setDemo(false); else editor.cancel(); }
  else if (k === 'r') ACTIONS.rotate();
  else if (k === 'f') ACTIONS.flip();
  else if (k === 'w') editor.setTool('wire');
  else if (k === 'e') editor.setTool('erase');
  else if (k === 's' || k === 'v') editor.setTool('select');
  else if (k === 'm' || k === 'h') toggleHand();
  else if (k === ' ' && !target.matches?.('button, a, input:not([type=range]), summary')) run(() => { if (!event.repeat) $('play').click(); editor.setSpace(true); });
  else if (arrows && app.selection.size && !target.matches?.('input')) run(() => {
    const [dx, dy] = arrows, next = transform(app.doc, app.selection, app.wires, (c) => ({ x: c.x + dx, y: c.y + dy }), arrows);
    if (next) { app.wires = new Set(); app.commit(next); }
  });
});
addEventListener('keyup', (event) => { if (event.key === ' ') editor.setSpace(false); });
addEventListener('blur', () => editor.setSpace(false));
addEventListener('hashchange', openLink);

function fillLists() {
  const option = (value, text) => Object.assign(document.createElement('option'), { value, textContent: text });
  $('examples').replaceChildren(Object.assign(option('', t('examples')), { hidden: true }), ...EXAMPLES.map((name) => option(name, t(`example.${name}`))));
  for (const id of ['speed', 'scope-speed']) $(id).replaceChildren(...SPEEDS.map((v) => option(v, v === 1 ? t('time.normal') : t('time.slow', { n: Math.round(1 / v) }))));
  $('window').replaceChildren(...WINDOWS.map((v) => option(v, v < 1 ? `${v * 1000} ms` : `${v} s`)));
  showSpeed(); $('window').value = String(scope.window);
  for (const button of document.querySelectorAll('.tools button')) button.title = t(`tip.${button.dataset.tool}`);
  for (const span of document.querySelectorAll('#components [data-i18n]')) span.textContent = t(span.dataset.i18n);
}
onLanguageChange(() => { fillLists(); showParts(); inspect(); editor.draw(); });

paint(); fillLists(); editor.setTool('select');
let saved;
try { const value = JSON.parse(recall(STORE)); if (value) saved = { ...value, doc: validate(value.doc) }; } catch { /* Start with the example. */ }
if (!await openLink()) { if (saved?.doc.comps.length) { const { doc, ...settings } = saved; open(doc, settings); } else openExample('lamp'); }
let svgSeen = false;
new ResizeObserver(() => { if (!svgSeen) { svgSeen = true; editor.fit(); } else if (demo && editor.fitted()) editor.fit(); else editor.show(); }).observe($('drawing'));

requestAnimationFrame(frame);
