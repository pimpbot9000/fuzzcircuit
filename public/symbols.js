// Draws the circuit as SVG. Colors are written into the elements, so the same picture works outside the page.
import { terminals, points, currentsOf, isProbe, isSingle, probeDirection, sideOf } from './model.js';
import { given } from './format.js';

export const GRID = 20;
export const PALETTES = {
  light: { ink: '#1e293b', paper: '#ffffff', muted: '#64748b', accent: '#2563eb', reading: '#1d4ed8', flow: '#f59e0b', danger: '#dc2626', glow: '#ffd23f', dots: '#ccd5e1', gridDots: '#d5dde7', gridLines: '#e4eaf1' },
  dark: { ink: '#dbe6ee', paper: '#0b202b', muted: '#a6b7c6', accent: '#9dbfff', reading: '#9dbfff', flow: '#ffc24b', danger: '#ff8796', glow: '#ffd23f', dots: '#294653', gridDots: '#213c49', gridLines: '#183340' },
};
export const LED = { red: '#ff3b30', yellow: '#ffcc00', green: '#22c55e', blue: '#3b82f6', white: '#ffffff' };

const escape = (text) => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const FONT = 'font-family="system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"';

/** The symbol of a component around the origin with its first terminal on the left. */
export function symbol(c, p, turn = 0) {
  const line = (d, extra = '') => `<path d="${d}" ${extra}/>`;
  const letter = (text, size = 17) => `<text ${FONT} font-size="${size}" font-weight="600" text-anchor="middle" y="${size * 0.355}" fill="${p.ink}" stroke="none" transform="rotate(${-turn})">${text}</text>`;
  const plus = (x, y = -11) => line(`M${x - 4} ${y}h8M${x} ${y - 4}v8`, `stroke-width="1.5" stroke-linecap="butt" stroke="${p.muted}"`);
  const circle = (r = 16) => `<circle r="${r}" fill="${p.paper}"/>`;
  const triangle = `<path d="M-9 -10V10L9 0Z" fill="${p.paper}"/>${line('M9 -11V11', 'stroke-linecap="butt"')}`;
  // The arrow over what can be adjusted goes up to the right, whichever way the component lies
  const adjust = `<g transform="rotate(${-turn})">${line('M-15 15L14 -14', 'stroke-width="1.7"')}<path d="M17 -17L14.500 -8.500L8.500 -14.500Z" fill="${p.ink}" stroke="none"/></g>`;
  switch (c.type) {
    case 'battery': return line('M-40 0H-5M5 0H40') + line('M-5 -16V16', 'stroke-linecap="butt"') + line('M5 -8.500V8.500', 'stroke-width="4.5" stroke-linecap="butt"') + plus(-15);
    case 'supply': return line('M-40 0H-5M5 0H40') + line('M-5 -16V16', 'stroke-linecap="butt"') + line('M5 -8.500V8.500', 'stroke-width="4.5" stroke-linecap="butt"') + plus(-15, turn % 180 ? 11 : -11) + adjust;
    case 'ac': return line('M-40 0H-16M16 0H40') + circle() + `<path transform="rotate(${-turn})" d="M-8.500 0c2.800-7.500 5.700-7.500 8.500 0s5.700 7.500 8.500 0"/>`;
    case 'resistor': return line('M-40 0H-20M20 0H40') + `<rect x="-20" y="-8" width="40" height="16" fill="${p.paper}"/>`;
    case 'resistorUS': return line('M-40 0H-20M20 0H40') + line('M-20 0L-16.700 -8L-10 8L-3.300 -8L3.300 8L10 -8L16.700 8L20 0', 'stroke-linejoin="miter"');
    case 'fuse': return line('M-40 0H-20M20 0H40') + `<rect x="-20" y="-7" width="40" height="14" fill="${p.paper}"/>` + (c.burnt ? line('M-20 0H-9M9 0H20') + line('M-8 -13L8 13M8 -13L-8 13', `stroke="${p.danger}" stroke-width="2.6"`) : line('M-20 0H20', 'stroke-linecap="butt"'));
    case 'rheostat': return line('M-40 0H-20M20 0H40') + `<rect x="-20" y="-8" width="40" height="16" fill="${p.paper}"/>` + adjust;
    case 'lamp': return line('M-40 0H-16M16 0H40') + `<circle class="bulb" r="16" fill="${p.paper}"/>` + line('M-11.300 -11.300L11.300 11.300M11.300 -11.300L-11.300 11.300');
    case 'switch': return line('M-40 0H-16M16 0H40') + line(c.closed ? 'M-16 0H16' : 'M-16 0L13 -15', 'stroke-width="2.4"') + [-16, 16].map((x) => `<circle cx="${x}" r="2.800" fill="${p.ink}" stroke="none"/>`).join('');
    case 'ammeter': return line('M-40 0H-16M16 0H40') + circle() + letter('A') + plus(-24);
    case 'voltmeter': return line('M-40 0H-16M16 0H40') + circle() + letter('V') + plus(-24);
    case 'diode': return line('M-40 0H-9M9 0H40') + triangle;
    case 'led': if (c.burnt) return line('M-40 0H-9M9 0H40') + triangle.replace(p.paper, p.muted) + line('M-9 -17L9 17M9 -17L-9 17', `stroke="${p.danger}" stroke-width="2.6"`);
      return line('M-40 0H-9M9 0H40') + triangle.replace('<path', '<path class="bulb"') + line('M5 -13L12 -20M12.500 -10L19.500 -17', 'stroke-width="1.5"') + `<path d="M14 -22l-1.200 5l-3.800 -3.800ZM21.500 -19l-1.200 5l-3.800 -3.800Z" fill="${p.ink}" stroke="none"/>`;
    case 'capacitor': return line('M-40 0H-4M4 0H40') + line('M-4 -15V15M4 -15V15', 'stroke-width="2.4" stroke-linecap="butt"');
    case 'inductor': return line('M-40 0H-20a5 5.500 0 0 1 10 0a5 5.500 0 0 1 10 0a5 5.500 0 0 1 10 0a5 5.500 0 0 1 10 0H40');
    case 'npn': return line('M-40 0H-13M13 0H40') + `<g transform="scale(1 ${c.flip ? -1 : 1})"><circle cy="4" r="18" fill="${p.paper}"/>`
      + line('M0 40V10') + line('M-12 10H12', 'stroke-width="3" stroke-linecap="butt"') + line('M-40 0H-13L-5 10M5 10L13 0H40') + `<path d="M13.500 -0.600L12.200 7.400L6.700 3Z" fill="${p.ink}" stroke="none"/></g>`;
    case 'relay': { // the coil and its core, and beside them the contact that they move
      const contact = line('M-40 0H-16M16 0H40') + '<path data-link="" d="M16 -20H40"/>' + line(c.closed ? 'M-16 0H16' : 'M-16 0L14 -17.500', 'stroke-width="2.4"')
        + [[-16, 0], [16, 0], [16, -20]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.800" fill="${p.ink}" stroke="none"/>`).join('');
      return `<g transform="scale(1 ${c.flip ? -1 : 1})">` + line('M-40 0H-20a5 7 0 0 1 10 0a5 7 0 0 1 10 0a5 7 0 0 1 10 0a5 7 0 0 1 10 0H40')
        + `<path d="M-21 -15H21" stroke-width="4" stroke-linecap="butt"/><g transform="translate(0 -40)">${contact}</g></g>`;
    }
    case 'vcc': return '<path data-link="" d="M-20 0H-6"/>' + line('M-6 0H2M-6 -6.500L2 0L-6 6.500');
    case 'gnd': return '<path data-link="" d="M-20 0H0"/>' + line('M0 -12V12M5.500 -7.500V7.500M11 -3V3', 'stroke-width="2.4"');
    case 'probe': return line('M0 0L11 -11', 'stroke-width="1.7"') + `<path d="M8.500 -12.500L12.500 -8.500L27 -23A2.830 2.830 0 0 0 23 -27Z" fill="${p.accent || p.ink}" stroke="${p.accent || p.ink}" stroke-width="1.500"/>`;
  }
}

/** The lines of a symbol without their own colors and widths, for the halo that follows the shape of its body. */
const outline = (c, p) => symbol(c, p, c.rot * 90).replace(/<text.*?<\/text>/g, '').replace(/<path d="[^"]*h8M[^>]*>/g, '') // no letters or plus signs
  .replace(/<path data-link[^>]*>/g, '').replace(/M-40 0H-\d+M\d+ 0H40/g, '').replace('M0 40V10', '').replace('M-40 0H-13L', 'M-13 0L').replace(/M-40 0H(-\d+)/, 'M$1 0').replace('H40', '') // no legs
  .replace(/ (?:fill|stroke|stroke-width|stroke-linecap|stroke-linejoin|class)="[^"]*"/g, '');

/** The value that is written next to a component. */
function valueText(c) {
  switch (c.type) {
    case 'battery': case 'supply': return given(c.u, 'V');
    case 'ac': return `${given(c.u, 'V')}, ${given(c.freq, 'Hz')}`;
    case 'resistor': case 'resistorUS': case 'relay': return given(c.r, 'Ω');
    case 'rheostat': return given(Number((c.r * c.position).toPrecision(3)), 'Ω');
    case 'lamp': return `${given(c.u, 'V')}/${given(c.i, 'A')}`;
    case 'fuse': return given(c.max, 'A');
    case 'capacitor': return given(c.c, 'F');
    case 'inductor': return given(c.l, 'H');
    case 'npn': return `β = ${given(c.beta, '')}`;
    default: return '';
  }
}

export const hasValue = (c) => valueText(c) !== '';

const subscript = (name) => name.replace(/\d+$/, (n) => [...n].map((d) => '₀₁₂₃₄₅₆₇₈₉'[d]).join(''));

/** The name of these is also the symbol of a quantity, so R₁ = 20 Ω. A lamp or an AC source has two values and no equals sign. */
const EQUALS = ['battery', 'supply', 'resistor', 'resistorUS', 'rheostat', 'capacitor', 'inductor'];

/** How far a symbol reaches from the line between its terminals (px): on the side that is up when rot is 0, and on the other side. */
const REACH = { battery: [16, 16], supply: [17, 17], ac: [17, 17], resistor: [9, 9], resistorUS: [9, 9], fuse: [8, 8], rheostat: [17, 17], lamp: [17, 17], ammeter: [17, 17], voltmeter: [17, 17],
  diode: [11, 11], led: [22, 11], capacitor: [15, 15], inductor: [7, 4], npn: [15, 23], relay: [63, 4] };
const GAP = 7; // from the edge of a symbol to its text

/** The distance of the text of a component from its middle, on a side of it: 0 right, 1 down, 2 left, 3 up. */
export function textAt(c, side) {
  const [near, far] = c.type === 'switch' ? [c.closed ? 4 : 16, 4] : REACH[c.type];
  const turned = c.flip && ['npn', 'relay'].includes(c.type) ? 2 : 0;
  return GAP + (side === (c.rot + 3 + turned) % 4 ? near : far);
}

/** Is there nothing on the right side of an upright component, for a text of this width (px)? */
function hasRoom(doc, c, width) {
  const left = c.x + 1, right = c.x + (textAt(c, 0) + width) / GRID;
  const hits = (x1, y1, x2, y2) => x2 > left && x1 < right && y2 > c.y - 0.5 && y1 < c.y + 0.5;
  return !doc.wires.some(([x1, y1, x2, y2]) => hits(Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)))
    && !doc.comps.some((o) => { const [w, h] = isSingle(o) ? [1, 1] : o.rot % 2 ? [1, 2] : [2, 1]; return o !== c && !isProbe(o) && hits(o.x - w, o.y - h, o.x + w, o.y + h); });
}

/** The texts of a component: above it, or on its right side if it stands upright. */
function labels(doc, c, p, reading) {
  const text = (x, y, anchor, content, extra) => `<text ${FONT} x="${x}" y="${y}" text-anchor="${anchor}" ${extra}>${content}</text>`;
  const upright = c.rot % 2 === 1;
  const value = c.showValue ? valueText(c) : '', shownName = c.showName ? c.name : '';
  const equals = shownName && value && EQUALS.includes(c.type);
  const name = `<tspan font-weight="600">${escape(subscript(shownName))}</tspan>${equals ? ' = ' : shownName && value ? '  ' : ''}${escape(value)}`;
  const style = `font-size="13" fill="${p.ink}" style="white-space:pre"`;
  const readingStyle = `class="reading" font-size="14" font-weight="700" fill="${p.reading}"`;
  const x = c.x * GRID, y = c.y * GRID;
  if (isProbe(c)) { // beyond the end of the handle, farther out than the names of the components
    const right = c.rot < 2, up = c.rot === 0 || c.rot === 3;
    return text(x + (right ? 16 : -16), y + (up ? -39 : 49), right ? 'start' : 'end', `${name}${reading === undefined ? '' : `<tspan ${shownName ? 'dx="6" ' : ''}${readingStyle}>${escape(reading)}</tspan>`}`, `${style.replace('pre"', 'pre;paint-order:stroke"')} stroke="${p.paper}" stroke-width="5"`);
  }
  if (c.type === 'gnd') return '';
  if (c.type === 'vcc') { // its voltage belongs to the symbol, at the tip of the arrow
    const [dx, dy, anchor] = [[9, 5, 'start'], [0, 20, 'middle'], [-9, 5, 'end'], [0, -10, 'middle']][c.rot];
    return text(x + dx, y + dy, anchor, `+${escape(given(c.u, 'V'))}`, style.replace('font-size="13"', 'font-size="14" font-weight="600"'));
  }
  const hasReading = reading !== undefined;
  if (upright) { // one thing on each line, because there is often another branch on the right
    const title = shownName && `<tspan font-weight="600">${escape(subscript(shownName))}</tspan>${equals ? ' =' : ''}`;
    const oneLine = equals && hasRoom(doc, c, (shownName.length + value.length + 3) * 7.5);
    const lines = [...(oneLine ? [[name, style]] : [...(title ? [[title, style]] : []), ...value.split(/, |\//).filter(Boolean).map((v) => [escape(v), style])]), ...(hasReading ? [[escape(reading), readingStyle]] : [])];
    const left = c.type === 'npn' && sideOf(c) === 0; // the base is on the right
const at = left ? -textAt(c, 2) : textAt(c, 0);
    return lines.map(([content, extra], i) => text(x + at, y + 5 + (i - (lines.length - 1) / 2) * 17, left ? 'end' : 'start', content, extra)).join('');
  }
  const above = y - textAt(c, 3), below = y + textAt(c, 1) + 10; // the letters are 10 px high
  return text(x, c.type === 'npn' && sideOf(c) === 3 ? below : above, 'middle', name, style) + (hasReading ? text(x, below, 'middle', escape(reading), readingStyle) : '');
}

/** Where the mark of zero potential is: its point and its text, in pixels. zero is as the simulation gives it. Null if the drawing has no such place. */
export function zeroMark(doc, zero) {
  const c = zero.source && doc.comps.find((o) => o.id === zero.source), at = c ? { x: terminals(c)[1][0], y: terminals(c)[1][1] } : doc.zeros?.[zero.chosen];
  if (!at) return null;
  const x = at.x * GRID, y = at.y * GRID;
  if (c) return c.rot % 2 ? { x, y, textX: x - 9, textY: y + 4, anchor: 'end' } : { x, y, textX: x, textY: y + 18, anchor: 'middle' };
  const lines = [...doc.wires, ...doc.comps.filter((o) => !isProbe(o)).flatMap((o) => { const [a, b, base] = terminals(o); return [b ? [...a, ...b] : [...a, o.x, o.y], ...(o.type === 'relay' ? [terminals(o).slice(2, 4).flat(), terminals(o).slice(3).flat()] : base ? [[o.x, o.y, ...base]] : [])]; })];
  const goes = (dx, dy) => lines.some(([x1, y1, x2, y2]) => { const px = at.x + dx / 2, py = at.y + dy / 2; return px >= Math.min(x1, x2) && px <= Math.max(x1, x2) && py >= Math.min(y1, y2) && py <= Math.max(y1, y2); });
  return !goes(0, 1) ? { x, y, textX: x, textY: y + 18, anchor: 'middle' } : { x, y, textX: x - 9, textY: y + (goes(-1, 0) ? 17 : 4), anchor: 'end' };
}
export const drawZero = ({ x, y, textX, textY, anchor }, p) => `<circle cx="${x}" cy="${y}" r="3.500" fill="${p.reading}" stroke="none"/><text ${FONT} font-size="12" font-weight="600" fill="${p.reading}" stroke="none" text-anchor="${anchor}" x="${textX}" y="${textY}">0 V</text>`;
/** The zero of the potential shows when something measures the potential. */
export const showsZero = (doc) => doc.comps.some((c) => isProbe(c) && (c.potential || c.scopeU));

const isMeter = (c) => c.type === 'ammeter' || c.type === 'voltmeter' || isProbe(c);

/**
 * The whole circuit. options: { readings: Map(id => text), selection: Set of ids, wires: Set, shorted: Set, flow,
 * closed: ids of the relays whose coil has pulled the contact,
 * colors: Map(id of a probe => the color of its curve), zeros: where the potential is zero, as the simulation gives them }
 */
export function drawCircuit(doc, p, { readings, selection = new Set(), wires = new Set(), shorted = new Set(), flow = false, live = true, zeros = [], colors = new Map(), closed = [] } = {}) {
  const px = (n) => n * GRID;
  const out = [];
  const halo = `stroke="${p.accent}" stroke-width="11" opacity="0.4"`; // around what is chosen
  for (const c of doc.comps) if (live && (c.type === 'lamp' || c.type === 'led')) out.push(`<circle data-glow="${c.id}" transform="translate(${px(c.x)} ${px(c.y)})" r="38" fill="url(#glow-${c.type === 'led' ? c.color : 'lamp'})" stroke="none" opacity="0"/>`); // under everything, also under the halos
  for (const i of wires) { const [x1, y1, x2, y2] = doc.wires[i]; out.push(`<path d="M${px(x1)} ${px(y1)}L${px(x2)} ${px(y2)}" ${halo}/>`); }
  doc.wires.forEach(([x1, y1, x2, y2], i) => {
    out.push(`<path data-wire="${i}" d="M${px(x1)} ${px(y1)}L${px(x2)} ${px(y2)}" stroke="${p.ink}"/>`);
  });
  const state = (c) => c.type === 'relay' ? { ...c, closed: closed.includes(c.id) } : c;
  const component = (c) => {
    const accent = colors.get(c.id) || p.accent;
    const color = shorted.has(c.id) ? p.danger : p.ink;
    const place = `transform="translate(${px(c.x)} ${px(c.y)}) rotate(${c.rot * 90})"`;
    if (selection.has(c.id)) out.push(`<g ${place} ${halo}>${outline(state(c), p)}</g>`);
    out.push(`<g data-comp="${c.id}" ${place} stroke="${color}">${symbol(state(c), { ...p, ink: color, accent }, c.rot * 90)}</g>`);
  };
  doc.comps.filter((c) => !isProbe(c)).forEach(component);
  if (flow) {
    const dots = `stroke="${p.flow}" stroke-width="6" stroke-dasharray="0 20" stroke-linecap="round" visibility="hidden"`;
    doc.wires.forEach(([x1, y1, x2, y2], i) => out.push(`<path data-flow-wire="${i}" d="M${px(x1)} ${px(y1)}L${px(x2)} ${px(y2)}" ${dots}/>`));
    for (const c of doc.comps) if (!isProbe(c)) {
      // The legs of the component, and the currents in each of them
      const [first, ...others] = currentsOf(c), side = (y) => c.flip ? y : -y;
      const legs = c.type === 'npn' ? [[first, 'M-40 0H-20'], [[first, ...others], 'M20 0H40'], [others, `M0 ${side(-40)}V${side(-20)}`]]
        : isSingle(c) ? [[first, 'M-20 0H0']] : [[first, 'M-40 0H-20M20 0H40'], ...(c.type === 'relay' ? [[others, `M-40 ${side(40)}H-20`], [others[0], `M20 ${side(40)}H40`], [others[1], `M20 ${side(60)}H40`]] : [])];
      for (const [ids, d] of legs) out.push(`<path data-flow-comp="${ids}" transform="translate(${px(c.x)} ${px(c.y)}) rotate(${c.rot * 90})" d="${d}" ${dots}/>`);
    }
  }
  for (const { x, y, wires: w, comps } of points(doc).values()) {
    const n = w.length + comps.length;
    if (n > 2) out.push(`<circle cx="${px(x)}" cy="${px(y)}" r="4" fill="${p.ink}" stroke="none"/>`);
    else if (n === 1 && live) out.push(`<circle cx="${px(x)}" cy="${px(y)}" r="4" fill="${p.paper}" stroke="${p.muted}" stroke-width="1.500"/>`);
  }
  const probes = doc.comps.filter(isProbe);
  if (showsZero(doc)) for (const zero of zeros) { const mark = zeroMark(doc, zero); if (mark) out.push(`<g data-zero="">${drawZero(mark, p)}</g>`); }
  for (const c of probes) {
    const way = (c.current || c.scopeI) && probeDirection(doc, c);
    component(c);
    out.push(way ? `<path transform="translate(${px(c.x)} ${px(c.y)}) rotate(${Math.atan2(way[1], way[0]) * 180 / Math.PI})" d="M-5 -6L7 0L-5 6Z" fill="${colors.get(c.id) || p.accent}" stroke="${p.paper}" stroke-width="1"/>`
      : `<circle cx="${px(c.x)}" cy="${px(c.y)}" r="3.500" fill="${colors.get(c.id) || p.accent}" stroke="none"/>`);
  }
  for (const c of doc.comps) out.push(`<g data-label="${c.id}" stroke="none">${labels(doc, c, p, isMeter(c) ? readings?.get(c.id) : undefined)}</g>`);
  return `<g fill="none" stroke="${p.ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${out.join('')}</g>`;
}

export const glowGradients = Object.entries({ lamp: '#ffd23f', ...LED, white: '#cfe4ff' })
  .map(([name, color]) => `<radialGradient id="glow-${name}"><stop offset="0.25" stop-color="${color}" stop-opacity="0.95"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`).join('');
