// Ties the drawing, the simulation and the panels together.
import { t, onLanguageChange, localNumber } from './i18n.js';
import { TYPES, validate, normalize, newComponent, transform, terminals, connections, wireCurrents, probesOf, isProbe, overlaps } from './model.js';
import { Simulation } from './solver.js';
import { PALETTES, LED, symbol, drawCircuit, hasValue } from './symbols.js';
import { createEditor } from './editor.js';
import { createInspector } from './panel.js';
import { createQuick } from './quick.js';
import { Scope, WINDOWS, COLORS } from './scope.js';
import { measured } from './format.js';
import { EXAMPLES, example } from './examples.js';

const $ = (id) => document.getElementById(id);
const STORE = 'fuzzcircuit.circuit', THEME = 'fuzzcircuit.theme', GRID_STYLE = 'fuzzcircuit.grid', SHOW = 'fuzzcircuit.show', SCOPE_HEIGHT = 'fuzzcircuit.scope';
const SPEEDS = [1, 0.1, 0.01, 0.001];
const TRACES = { light: COLORS, dark: ['#6ea0ff', '#ff5c70', '#42c99a', '#c79bf7', '#48bfd8', '#e0a458'] };
const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { /* Everything works without storage. */ } };
const recall = (key) => { try { return localStorage.getItem(key); } catch { return null; } };

const sim = new Simulation();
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
let scopeOpen = false; // shut, only its heading shows, but the curves go on
let state = 'run', speed = 1; // state: 'run', 'pause', or 'stop', when the circuit has no power
let past = [], future = [], editing = false;
let flowOf = () => [];
let shorted = new Set();

const app = {
  doc: { comps: [], wires: [] }, selection: new Set(), wires: new Set(),
  labels: () => ({ showName: show.names, showValue: show.values }),
  tone: () => tone, gridLines: () => gridLines,
  drawOptions: () => ({ readings: visibleReadings(), flow: show.flow && state !== 'stop', shorted: warned(), zeros: sim.zeros, colors: curveColors(tone) }),
  select(ids, wires) { app.selection = new Set(ids); app.wires = new Set(wires); inspect(); editor.draw(); },
  commit(doc) {
    keep();
    const old = new Set(app.doc.comps.map((c) => c.id));
    app.doc = doc; restartFlow(); changed();
    const against = doc.comps.filter((c) => isProbe(c) && !old.has(c.id) && sim.results.get(c.id).i < 0);
    for (const c of against) c.flip = !c.flip; // a new probe looks along the current
    if (against.length) changed();
    inspect();
  },
  toggle(id) { app.set(id, 'closed', !app.doc.comps.find((c) => c.id === id).closed, true); inspect(); },
  /** Changes one value. Typing one number is one step in the history: last ends it. */
  set(id, name, value, last) {
    const c = app.doc.comps.find((comp) => comp.id === id);
    if (c && c[name] !== value) { if (!editing) keep(); editing = !last; c[name] = value; if (value && isProbe(c) && ['current', 'scopeI'].includes(name) && !(name === 'current' ? c.scopeI : c.current) && sim.results.get(id)?.i < 0) c.flip = !c.flip; changed(); if (value && (name === 'scopeU' || name === 'scopeI') && scope.traces.length) { showScope(true); save(); } }
    if (last) editing = false;
  },
  /** Puts a new LED in the place of a burnt one. */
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
  redrawn() { findLiveParts(); live(true); },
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
  to.push(snapshot()); app.doc = JSON.parse(from.pop()); editing = false; restartFlow();
  app.selection = new Set([...app.selection].filter((id) => app.doc.comps.some((c) => c.id === id))); app.wires = new Set();
  changed(); inspect();
}

// ---- Changes ----
function changed() {
  const wasAlternating = sim.period > 0;
  flowOf = wireCurrents(app.doc);
  sim.load(connections(app.doc).elements, probesOf(app.doc, flowOf));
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
  peak = 0; lastCurrent = null;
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
  $('clear').disabled = $('copy').disabled = $('share').disabled = $('png').disabled = $('svg').disabled = !app.doc.comps.length && !app.doc.wires.length;
  $('warning').hidden = !warned().size; $('warning').textContent = t('warn.short');
  $('speed').hidden = $('clock').hidden = !sim.dynamic;
  $('stop').disabled = state === 'stop';
  showOptions();
  $('grid-style').toggleAttribute('data-lines', gridLines);
  $('grid-style').ariaLabel = $('grid-style').title = t(gridLines ? 'grid.points' : 'grid.lines');
  $('scope').classList.toggle('shut', !scopeOpen); $('sizer').hidden = !scopeOpen;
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
  for (const button of document.querySelectorAll('[data-show]')) {
    const name = button.dataset.show, now = shown(name);
    button.ariaPressed = String(now);
    button.title = t(`${now === true ? 'off' : 'on'}.${name}`);
  }
}

function inspect() {
  inspector.show(app.doc.comps.filter((c) => app.selection.has(c.id)), app.wires.size, sim.dynamic);
  live(true);
}

// ---- Things that change while time passes ----
let parts = { readings: [], glows: [], wires: [], comps: [] };
function findLiveParts() {
  const all = (name) => [...$('drawing').querySelectorAll(`#circuit [${name}]`)];
  parts = {
    readings: all('data-label').map((g) => [Number(g.dataset.label), g.querySelector('.reading')]).filter(([, text]) => text),
    glows: all('data-glow').map((g) => [Number(g.dataset.glow), g, $('drawing').querySelector(`#circuit [data-comp="${g.dataset.glow}"] .bulb`)]),
    wires: all('data-flow-wire'), comps: all('data-flow-comp').map((g) => [Number(g.dataset.flowComp), g]),
  };
  offsets.wires.length = parts.wires.length;
}
function readingTexts() {
  return new Map(app.meters().map((m) => [m.id, app.read(m)]));
}

/** The readings that are drawn. A circuit without power has none. */
const visibleReadings = () => show.readings && state !== 'stop' ? readingTexts() : undefined;
const warned = () => state === 'stop' ? new Set() : shorted;

const offsets = { wires: [], comps: new Map() };
/** Puts the dots of all wires in step. */
function restartFlow() { offsets.wires = []; offsets.comps.clear(); }
let peak = 0, lastText = 0;
function live(now) {
  const time = performance.now();
  if (now || time - lastText > 120) {
    lastText = time;
    const texts = readingTexts();
    for (const [id, element] of parts.readings) element.textContent = texts.get(id) ?? '';
    inspector.update((c) => state === 'stop' ? { v: NaN, i: NaN, p: NaN } : sim.reading(c.id, ['ammeter', 'voltmeter'].includes(c.type) ? c.mode : 'auto'), sim.period > 0);
    $('clock').textContent = `${localNumber(sim.t.toFixed(speed < 0.05 ? 4 : speed < 0.5 ? 3 : 1))} s`;
  }
  const paper = PALETTES[tone].paper;
  for (const [id, halo, bulb] of parts.glows) {
    const c = app.doc.comps.find((x) => x.id === id), glow = shorted.size || state === 'stop' ? 0 : sim.glow(id);
    halo.setAttribute('opacity', Math.min(1, glow ** 0.7 * 0.85).toFixed(3));
    halo.setAttribute('r', (24 + 22 * Math.min(1.6, glow ** 0.4)).toFixed(1));
    const color = c?.type === 'led' ? LED[c.color] : '#ffd23f';
    bulb?.setAttribute('fill', glow > 0.004 ? `color-mix(in srgb, ${color} ${Math.round(Math.min(1, glow ** 0.5) * 100)}%, ${paper})` : paper);
  }
}

/**
 * Moves the dots. All the speeds are in proportion inside a circuit, and grow slowly from circuit to circuit.
 * currentOf gives the mean current since the last picture, which moves the dots. moments are functions like it for
 * single moments, and tell where there is current at all: the mean of a fast alternating current is zero.
 */
function flow(seconds, currentOf, moments) {
  const time = performance.now(), ids = app.doc.comps.filter((c) => !isProbe(c)).map((c) => c.id);
  peak = Math.max(peak * Math.exp(-seconds / 3), ...moments.flatMap((of) => ids.map((id) => Math.abs(of(id)))));
  const scale = peak > 1e-7 && !shorted.size ? Math.min(140, Math.max(9, 85 * Math.sqrt(peak / 0.5))) / peak : 0;
  // An alternating or oscillating current is zero for a moment twice in a period, and the dots must not blink then
  const patience = sim.dynamic ? Math.min(1500, 250 + 250 * sim.period / speed) : 0;
  const move = (element, i, most, before) => {
    const next = ((before || 0) - i * scale * seconds) % 20;
    if (most * scale > 0.4) element.seenAt = time;
    const seen = time - element.seenAt <= patience || !seconds && element.getAttribute('visibility') === 'visible';
    element.setAttribute('visibility', seen ? 'visible' : 'hidden');
    if (seen) element.setAttribute('stroke-dashoffset', next.toFixed(2));
    return next;
  };
  const wires = flowOf(currentOf), now = moments.map(flowOf);
  const most = (list) => Math.max(0, ...list.map((i) => Math.abs(i || 0)));
  parts.wires.forEach((element, n) => { offsets.wires[n] = move(element, wires[n] || 0, most(now.map((of) => of[n])), offsets.wires[n]); });
  for (const [id, element] of parts.comps) offsets.comps.set(id, move(element, currentOf(id), most(moments.map((of) => of(id))), offsets.comps.get(id)));
}

const clearSmoke = () => { document.querySelectorAll('.puff').forEach((puff) => puff.remove()); $('status').textContent = ''; };
/** The LEDs that have just burnt. This is no step in the history, so undoing what burnt a LED also mends it. */
function burn(ids) {
  for (const id of ids) {
    const c = app.doc.comps.find((x) => x.id === id);
    if (!c) continue;
    c.burnt = true;
    const puff = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    puff.classList.add('puff'); puff.setAttribute('transform', `translate(${c.x * 20} ${c.y * 20})`); puff.style.pointerEvents = 'none';
    puff.innerHTML = `<circle class="flash" r="0"/>${[-6, 4, -1].map((x, n) => `<circle class="smoke" cx="${x}" r="0" style="animation-delay:${0.1 + n * 0.25}s"/>`).join('')}`;
    $('world').append(puff);
    setTimeout(() => puff.remove(), 2600);
  }
  changed(); say('say.burnt');
  if (ids.some((id) => app.selection.has(id))) inspect();
}

let lastFrame = 0, lastCurrent = null, steps = 0; // lastCurrent: what the dots showed when time stopped
function frame(time) {
  const seconds = Math.min(0.1, (time - lastFrame) / 1000);
  lastFrame = time;
  const moving = state === 'run' && sim.dynamic && !editor.busy;
  const present = (id) => sim.results?.get(id)?.i ?? 0;
  let [currentOf, moments] = (state === 'pause' && lastCurrent) || [present, [present]];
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
    if (steps > first) currentOf = (id) => (sums.get(id) || 0) / (steps - first);
  }
  if (state === 'run' && !editor.busy) {
    sim.age(seconds);
    if (sim.burnt.length) burn(sim.burnt);
  }
  if (!editor.busy && parts.wires.length + parts.comps.length && state !== 'stop') {
    flow(state === 'run' ? seconds : 0, currentOf, moments); // on pause the dots stand still
    const still = new Map(app.doc.comps.map((c) => [c.id, currentOf(c.id)])), last = moments.map((of) => new Map(app.doc.comps.map((c) => [c.id, of(c.id)])));
    lastCurrent = [(id) => still.get(id) ?? 0, last.map((map) => (id) => map.get(id) ?? 0)];
  }
  if (moving) live(false);
  if (scopeOpen) scope.draw(sim.t, sim.period, speed, { ...PALETTES[tone], traces: TRACES[tone] });
  requestAnimationFrame(frame);
}

// ---- Actions ----
const chosen = () => app.doc.comps.filter((c) => app.selection.has(c.id));
const ACTIONS = {
  rotate() {
    if (editor.armed) { editor.turnGhost(); return; }
    if (app.selection.size !== 1) return;
    const next = transform(app.doc, app.selection, [], (c) => ({ rot: (c.rot + 1) % 4 }));
    if (next) { app.wires = new Set(); app.commit(next); }
  },
  /** Changes the poles over. The wires stay where they are. */
  flip() {
    if (!app.selection.size) return;
    app.commit({ ...app.doc, comps: app.doc.comps.map((c) => !app.selection.has(c.id) ? { ...c } : isProbe(c) ? { ...c, flip: !c.flip } : { ...c, rot: (c.rot + 2) % 4 }) });
  },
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

function setSpeed(value) { speed = SPEEDS.includes(value) ? value : 1; $('speed').value = String(speed); }
function setWindow(value) { scope.window = WINDOWS.includes(value) ? value : 5; $('window').value = String(scope.window); scope.clear(); }

/** Replaces the whole circuit. */
function open(doc, settings = {}) {
  app.doc = doc; app.selection = new Set(); app.wires = new Set(); editing = false;
  sim.load([]); sim.t = 0; sim.carry = 0;
  clearSmoke();
  setView(settings.view);
  scope.clear(); scope.traces = []; scopeOpen = settings.scope === true; restartFlow();
  setSpeed(settings.speed || 1); setWindow(settings.window || 5);
  const wanted = speed;
  state = 'run';
  changed();
  if (settings.speed) setSpeed(wanted);
  if (settings.scope === false) showScope(false);
  inspect(); editor.fit(); save();
}

// ---- Pictures and links ----
function picture() {
  const holder = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  holder.style.cssText = 'position:absolute;visibility:hidden';
  holder.innerHTML = drawCircuit(app.doc, PALETTES.light, { readings: visibleReadings(), zeros: sim.zeros, colors: curveColors('light'), live: false });
  document.body.append(holder);
  const box = holder.firstChild.getBBox();
  holder.remove();
  const [x, y, w, h] = [box.x - 12, box.y - 12, box.width + 24, box.height + 24].map((v) => Math.round(v));
  return { w, h, text: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">${holder.innerHTML}</svg>` };
}
async function png() {
  const { w, h, text } = picture();
  const image = new Image(), url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  try {
    await new Promise((done, failed) => { image.onload = done; image.onerror = failed; image.src = url; });
    const canvas = document.createElement('canvas'), scale = Math.min(3, 8000 / Math.max(w, h));
    canvas.width = w * scale; canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((done, failed) => canvas.toBlob((blob) => blob ? done(blob) : failed(new Error('No picture')), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}
function download(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob); link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

async function through(stream, bytes, limit) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(), chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > limit) { reader.cancel(); throw new Error('Too large'); }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}
async function link() {
  const bytes = await through(new CompressionStream('deflate'), new TextEncoder().encode(JSON.stringify({ doc: app.doc, window: scope.window, speed })), 1e6);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const url = `${location.origin}${location.pathname}#c=v1.${btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}`;
  if (url.length > 8000) throw Object.assign(new Error('Too long'), { code: 'too_long' });
  return url;
}
async function openLink() {
  const code = location.hash.match(/^#c=v1\.([\w-]+)$/)?.[1];
  if (!code) return false;
  try {
    const bytes = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (ch) => ch.charCodeAt(0));
    const value = JSON.parse(new TextDecoder().decode(await through(new DecompressionStream('deflate'), bytes, 1e6)));
    const doc = validate(value.doc);
    if (app.doc.comps.length) keep();
    open(doc, value);
    history.replaceState(null, '', location.pathname); // so that reloading keeps later changes
    return true;
  } catch { say('say.badLink'); return false; }
}

// ---- Controls ----
const inspector = createInspector($('inspector'), app);
const quick = createQuick($('board'), { set: (...change) => app.set(...change), inspect: () => inspect() });
const editor = createEditor($('drawing'), app);

const icons = { ink: 'currentColor', paper: 'none', muted: 'currentColor' };
for (const [type, { values }] of Object.entries(TYPES)) {
  const button = document.createElement('button');
  button.dataset.type = type;
  button.innerHTML = `<svg viewBox="${type === 'probe' ? '-29 -37' : '-42 -24'} 84 47" aria-hidden="true">${symbol({ type, ...values }, icons)}</svg><span data-i18n="type.${type}"></span>`;
  button.onpointerdown = (event) => {
    if (event.button) return;
    button.dataset.was = String(editor.armed === type);
    try { button.releasePointerCapture(event.pointerId); } catch { /* It was not captured. */ }
    editor.arm(type); editor.dragFromPalette(event);
  };
  // A click leaves the component waiting for a place, and another click lets it go.
  button.onclick = (event) => { if (event.detail === 0) editor.arm(type); else if (button.dataset.was === 'true') editor.arm(null); };
  $('components').append(button);
}
for (const button of document.querySelectorAll('[data-tool]')) button.onclick = () => editor.setTool(button.dataset.tool);
// The hand is a switch: another click brings the pointer back
const toggleHand = () => editor.setTool(editor.tool === 'pan' && !editor.armed ? 'select' : 'pan');
document.querySelector('[data-tool=pan]').onclick = toggleHand;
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

function setDemo(on) {
  demo = on;
  document.documentElement.toggleAttribute('data-demo', on);
  editor.setTool('select'); app.select([], []);
  showDemo(); editor.fit();
}
function showDemo() {
  $('demo').ariaPressed = String(demo);
  $('demo').ariaLabel = $('demo').title = t(demo ? 'demo.end' : 'demo.start');
}
$('demo').onclick = () => setDemo(!demo);

$('undo').onclick = () => travel(past, future);
$('redo').onclick = () => travel(future, past);
$('fit').onclick = () => editor.fit();
$('grid-style').onclick = () => { gridLines = !gridLines; remember(GRID_STYLE, gridLines ? 'lines' : 'dots'); showParts(); editor.draw(); };
$('clear').onclick = () => { keep(); open({ comps: [], wires: [] }); say('say.cleared'); };
$('examples').onchange = () => {
  const { doc, ...settings } = example($('examples').value);
  $('examples').value = '';
  setView(settings.view);
  for (const c of doc.comps) Object.assign(c, app.labels());
  if (app.doc.comps.length) keep();
  open(doc, settings);
};
function setState(next) { state = next; showParts(); editor.draw(); }
$('play').onclick = () => setState(state === 'run' ? 'pause' : 'run');
// Takes the power away: time returns to zero, capacitors lose their charge and lamps go out.
/** Burnt LEDs are as new when the simulation is stopped. Like burning, this is no step in the history. */
function mend() {
  const burnt = app.doc.comps.filter((c) => c.burnt);
  if (!burnt.length) return;
  for (const c of burnt) c.burnt = false;
  clearSmoke(); changed(); inspect();
}
$('stop').onclick = () => { mend(); sim.reset(); scope.clear(); restartFlow(); setState('stop'); };
$('speed').onchange = () => { setSpeed(Number($('speed').value)); save(); live(true); };
$('window').onchange = () => { setWindow(Number($('window').value)); save(); };
$('scope').querySelector('.scope-head').onclick = (event) => { if (!event.target.closest('label')) { showScope(!scopeOpen); save(); } };

// The handle between the drawing and the oscilloscope
const setScopeHeight = (height) => height ? $('middle').style.setProperty('--scope-height', `${height}px`) : $('middle').style.removeProperty('--scope-height');
/** Returns a function that changes the height. A circuit that was wholly in view stays so, and it grows back if the view was not moved by hand. */
function scopeSizer() {
  const seen = editor.sees();
  let fitted = editor.fitted();
  return (height) => {
    setScopeHeight(height && Math.max(1, Math.round(height)));
    if (fitted || seen && !editor.sees()) { editor.fit(); fitted = true; }
  };
}
const keepScopeHeight = () => { const height = $('scope').offsetHeight; setScopeHeight(height); remember(SCOPE_HEIGHT, height); }; // the height that it really got
$('sizer').onpointerdown = (event) => {
  if (event.button) return;
  const sizer = $('sizer'), start = event.clientY, height = $('scope').offsetHeight, resize = scopeSizer();
  let moved = false;
  sizer.setPointerCapture(event.pointerId);
  sizer.onpointermove = (e) => { moved ||= Math.abs(e.clientY - start) > 2; if (moved) resize(height + start - e.clientY); };
  sizer.onlostpointercapture = () => { sizer.onpointermove = sizer.onlostpointercapture = null; if (moved) keepScopeHeight(); };
};
$('sizer').ondblclick = () => { scopeSizer()(0); remember(SCOPE_HEIGHT, ''); };
$('sizer').onkeydown = (event) => {
  const step = { ArrowUp: 20, ArrowDown: -20 }[event.key];
  if (!step) return;
  event.preventDefault(); event.stopPropagation(); // the arrows also move components
  scopeSizer()($('scope').offsetHeight + step); keepScopeHeight();
};
setScopeHeight(Number(recall(SCOPE_HEIGHT)) || 0);

$('copy').onclick = async () => {
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })]); say('say.copied'); } catch { say('say.failed'); }
};
$('share').onclick = async () => {
  try { await navigator.clipboard.writeText(await link()); say('say.linkCopied'); } catch (error) { say(error.code === 'too_long' ? 'say.tooLong' : 'say.failed'); }
};
$('png').onclick = async () => download(await png(), 'fuzzcircuit.png');
$('svg').onclick = () => download(new Blob([picture().text], { type: 'image/svg+xml' }), 'fuzzcircuit.svg');

function paint() { document.documentElement.dataset.tone = tone; }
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
  else if (k === 'escape') { if (demo && !editor.wiring && !editor.armed && !app.selection.size && !app.wires.size) setDemo(false); else editor.cancel(); }
  else if (k === 'r') ACTIONS.rotate();
  else if (k === 'f') ACTIONS.flip();
  else if (k === 'w') editor.setTool('wire');
  else if (k === 'e') editor.setTool('erase');
  else if (k === 'v') editor.setTool('select');
  else if (k === 'h') toggleHand();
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
  $('speed').replaceChildren(...SPEEDS.map((v) => option(v, v === 1 ? t('time.normal') : t('time.slow', { n: Math.round(1 / v) }))));
  $('window').replaceChildren(...WINDOWS.map((v) => option(v, v < 1 ? `${v * 1000} ms` : `${v} s`)));
  $('speed').value = String(speed); $('window').value = String(scope.window);
  for (const span of document.querySelectorAll('#components [data-i18n]')) span.textContent = t(span.dataset.i18n);
}
onLanguageChange(() => { fillLists(); showDemo(); showParts(); inspect(); editor.draw(); });

paint(); fillLists(); showDemo(); editor.setTool('select');
let saved;
try { const value = JSON.parse(recall(STORE)); if (value) saved = { ...value, doc: validate(value.doc) }; } catch { /* Start with the example. */ }
if (!await openLink()) { const { doc, ...settings } = saved?.doc.comps.length ? saved : example('lamp'); open(doc, settings); }
let svgSeen = false;
new ResizeObserver(() => { if (!svgSeen) { svgSeen = true; editor.fit(); } else if (demo && editor.fitted()) editor.fit(); else editor.show(); }).observe($('drawing'));

requestAnimationFrame(frame);
