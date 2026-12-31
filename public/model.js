// The drawing: components and wires on a grid, and what is connected to what.
// doc = { comps: [{ id, type, x, y, rot, name, ...values }], wires: [[x1, y1, x2, y2]], zeros: [{ x, y }] }, in grid units.
// zeros: where the user has put the zero of the potential. Without one it is at the negative pole of a source.
// A component is four units long and lies around (x, y). Its first terminal is on the left when rot is 0
// and turns clockwise. The first terminal is the positive one, or the anode.
// A transistor lies between its collector and its emitter in the same way, and its base is a third terminal beside it.
// Two currents go through it: from the collector to the emitter with its own id, and from the base to the emitter with
// a name of its own, which currentId gives.
// A relay is its coil, and beside it lies the contact with three terminals more: the current comes in at the first, and goes
// to the second when the coil pulls and to the third at rest. Those two currents are 'pulled' and 'rest'.
// A supply voltage and a ground have only one terminal, one unit from (x, y). Their other end is the node GROUND, which
// is common to all of them without any wires.

export const TYPES = {
  battery: { letter: 'E', values: { u: 1.5, r: 0 } },
  supply: { letter: 'E', values: { u: 5 } }, // direct voltage that is meant to be adjusted
  ac: { letter: 'G', values: { u: 5, freq: 50 } },
  resistor: { letter: 'R', values: { r: 10 } },
  resistorUS: { letter: 'R', values: { r: 10 } }, // the same with the American symbol
  rheostat: { letter: 'R', values: { r: 100, position: 0.5 } },
  lamp: { letter: 'L', values: { u: 3.5, i: 0.2, heats: true } },
  switch: { letter: 'S', values: { closed: false } },
  fuse: { letter: 'F', values: { max: 1, burnt: false } },
  ammeter: { letter: 'A', values: { mode: 'auto', unit: 'auto' } },
  voltmeter: { letter: 'V', values: { mode: 'auto' } },
  diode: { letter: 'D', values: {} },
  // max: the largest current that it stands, burnt: it has had too much
  led: { letter: 'D', values: { color: 'red', max: 0.03, burns: true, burnt: false } },
  capacitor: { letter: 'C', values: { c: 1e-3 } },
  inductor: { letter: 'L', values: { l: 0.1, r: 1 } },
  npn: { letter: 'Q', values: { beta: 100, flip: false }, rot: 1 }, // flip: the base is on the other side
  relay: { letter: 'K', values: { r: 100, pull: 0.03, flip: false }, rot: 1 }, // pull: the current that moves the contact
  vcc: { letter: 'VCC', values: { u: 9 }, rot: 3 }, // rot: how the component lies at first
  gnd: { letter: 'GND', values: {}, rot: 1 },
  // A measuring probe is no part of the circuit: its tip only touches the point (x, y).
  probe: { letter: 'P', values: { potential: true, current: false, flip: false } },
};
export const LED_COLORS = ['red', 'yellow', 'green', 'blue', 'white'];
/** Allowed values of the number fields. */
export const LIMITS = {
  battery: { u: [0, 1e4], r: [0, 1e6] }, supply: { u: [0, 1e4] }, vcc: { u: [0, 1e4] }, ac: { u: [0, 1e4], freq: [0.01, 1e5] },
  resistor: { r: [0.01, 1e9] }, resistorUS: { r: [0.01, 1e9] }, rheostat: { r: [0.1, 1e9], position: [0, 1] },
  lamp: { u: [0.1, 1e4], i: [1e-3, 1e3] },
  led: { max: [1e-3, 10] }, fuse: { max: [1e-3, 1e3] },
  npn: { beta: [1, 1e4] }, relay: { r: [1, 1e6], pull: [1e-4, 100] },
  capacitor: { c: [1e-12, 100] }, inductor: { l: [1e-6, 1e3], r: [0, 1e6] },
};

const DIRECTIONS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const key = (x, y) => `${x},${y}`;
const clone = (doc) => ({ comps: doc.comps.map((c) => ({ ...c })), wires: doc.wires.map((w) => [...w]) });

export const along = (c) => DIRECTIONS[c.rot];
export const isProbe = (c) => c.type === 'probe';
export const isSingle = (c) => c.type === 'vcc' || c.type === 'gnd'; // only one terminal
export const GROUND = 'ground';
export function terminals(c) {
  if (isProbe(c)) return [];
  const [dx, dy] = along(c);
  if (isSingle(c)) return [[c.x - dx, c.y - dy]];
  const ends = [[c.x - 2 * dx, c.y - 2 * dy], [c.x + 2 * dx, c.y + 2 * dy]];
  if (c.type === 'npn') { const [bx, by] = DIRECTIONS[sideOf(c)]; ends.push([c.x + 2 * bx, c.y + 2 * by]); }
  if (c.type === 'relay') { const [sx, sy] = DIRECTIONS[sideOf(c)]; ends.push(...ends.map(([x, y]) => [x + 2 * sx, y + 2 * sy])); ends.push([ends[3][0] + sx, ends[3][1] + sy]); }
  return ends;
}
/** The direction (0 right, 1 down, 2 left, 3 up) in which the base of a transistor or the contact of a relay is. */
export const sideOf = (c) => (c.rot + ((c.type === 'relay') !== Boolean(c.flip) ? 3 : 1)) % 4;
export const isWide = (c) => c.type === 'npn' || c.type === 'relay'; // more than two terminals
/** The direction in which a terminal looks away from its component. */
const isFar = (end) => end % 2 === 1 || end === 4; // in the direction to which the component points
const outwards = (c, end) => end === 2 && c.type === 'npn' ? sideOf(c) : isFar(end) ? c.rot : (c.rot + 2) % 4;
/** The ids of the currents that go through a component. */
export const currentsOf = (c) => isProbe(c) ? [] : [c.id, ...(BRANCHES[c.type] || []).map((branch) => currentId(c.id, branch))];
/** The other currents of a component than the one from its first terminal to the second, which has the id of the component. */
const BRANCHES = { npn: ['base'], relay: ['pulled', 'rest'] };
/** What such a current is called among the results, for example "3:base". */
export const currentId = (id, branch) => `${id}:${branch}`;
/**
 * How much faster the dots of a branch move than in proportion to its current, so that also small currents are seen to move.
 * share: the current of the branch out of the largest one. From 0.3 up the speeds are in proportion.
 * Below 0.0003 there are no dots: so little flows through a voltmeter, or a diode the wrong way.
 */
export const boost = (share) => share >= 0.3 ? 1 : share > 3e-4 ? (0.3 / share) ** 0.9 : 0;
/** The current that comes out of a terminal, as a sum [[id, factor]] of the currents that go through components. */
const outOf = (c, end) => {
  const [first, ...others] = currentsOf(c), signed = (ids) => ids.map((id) => [id, isFar(end) ? 1 : -1]);
  if (c.type === 'relay') return signed(end < 2 ? [first] : end === 2 ? others : [others[end - 3]]);
  if (c.type === 'npn') return signed([[first], [first, ...others], others][end]); // both go out of the emitter
  return signed(first === undefined ? [] : [first]);
};
const total = (parts, currentOf) => parts.reduce((sum, [id, factor]) => sum + factor * currentOf(id), 0);
const ENDS = ['a', 'b', 'base', 'from', 'to', 'rest']; // the nodes of an element, of which most have only a and b
const endsOf = (c) => c.type === 'relay' ? ['a', 'b', 'from', 'to', 'rest'] : ENDS.slice(0, c.type === 'npn' ? 3 : isSingle(c) ? 1 : 2);
function inside(c) {
  if (isProbe(c)) return [];
  if (isSingle(c)) return [[c.x, c.y]];
  const [dx, dy] = along(c), list = [-1, 0, 1].map((n) => [c.x + n * dx, c.y + n * dy]);
  if (c.type === 'npn') { const [bx, by] = DIRECTIONS[sideOf(c)]; list.push([c.x + bx, c.y + by]); }
  if (c.type === 'relay') { const [sx, sy] = DIRECTIONS[sideOf(c)]; list.push(...[1, 2].flatMap((n) => list.slice(0, 3).map(([x, y]) => [x + n * sx, y + n * sy])), [c.x + 3 * sx, c.y + 3 * sy], terminals(c)[4]); }
  return list;
}

export function newComponent(doc, type, x, y, rot = 0) {
  const { letter, values } = TYPES[type];
  const taken = new Set(doc.comps.map((c) => c.name));
  let number = 1;
  while (taken.has(letter + number)) number++;
  return { id: Math.max(0, ...doc.comps.map((c) => c.id)) + 1, type, x, y, rot, name: letter + number, showName: true, showValue: false, ...values, scopeU: false, scopeI: false };
}

const isOn = ([x1, y1, x2, y2], x, y) => x1 === x2
  ? x === x1 && y > Math.min(y1, y2) && y < Math.max(y1, y2)
  : y === y1 && x > Math.min(x1, x2) && x < Math.max(x1, x2);
const ends = ([x1, y1, x2, y2]) => [[x1, y1], [x2, y2]];

/** The number of wire ends and terminals in every point that has any. */
export function points(doc) {
  const map = new Map();
  const at = (x, y) => { const k = key(x, y); if (!map.has(k)) map.set(k, { x, y, wires: [], comps: [] }); return map.get(k); };
  doc.wires.forEach((w, i) => { for (const [x, y] of ends(w)) at(x, y).wires.push(i); });
  for (const c of doc.comps) terminals(c).forEach(([x, y], end) => at(x, y).comps.push({ id: c.id, end, out: outOf(c, end) }));
  return map;
}

/** The middle points between the ends of a component. A relay has two, in the coil and in the contact. */
function middles(c) {
  if (isSingle(c)) return [];
  const [sx, sy] = DIRECTIONS[sideOf(c)];
  return c.type === 'relay' ? [[c.x, c.y], [c.x + 2 * sx, c.y + 2 * sy]] : [[c.x, c.y]];
}

/** Splits wires where something is connected, removes doubles and the wires under components, and joins straight pieces. */
export function normalize(doc) {
  const nodes = [...points(doc).values()];
  const pieces = new Map();
  for (const w of doc.wires) {
    const vertical = w[0] === w[2];
    const stops = [...ends(w), ...nodes.filter((p) => isOn(w, p.x, p.y)).map((p) => [p.x, p.y])]
      .sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    for (let i = 1; i < stops.length; i++) {
      const [[x1, y1], [x2, y2]] = [stops[i - 1], stops[i]];
      if (x1 === x2 && y1 === y2) continue;
      const covered = doc.comps.some((c) => !isProbe(c) && (along(c)[0] === 0) === vertical && middles(c).some(([x, y]) => vertical
        ? x === x1 && Math.min(y1, y2) >= y - 2 && Math.max(y1, y2) <= y + 2
        : y === y1 && Math.min(x1, x2) >= x - 2 && Math.max(x1, x2) <= x + 2));
      if (!covered) pieces.set([x1, y1, x2, y2].join(), [x1, y1, x2, y2]);
    }
  }
  const next = { comps: doc.comps.map((c) => ({ ...c })), wires: [...pieces.values()] };
  for (const p of points(next).values()) {
    if (p.comps.length || p.wires.length !== 2) continue;
    const [i, j] = p.wires, v = next.wires[i], w = next.wires[j];
    if ((v[0] === v[2]) !== (w[0] === w[2])) continue;
    const [a, , , d] = [...ends(v), ...ends(w)].sort((q, r) => q[0] - r[0] || q[1] - r[1]);
    next.wires[i] = [...a, ...d];
    next.wires[j] = next.wires[i]; // the same array, so that later joins see it from both places
    for (let n = 0; n < next.wires.length; n++) if (next.wires[n] === v || next.wires[n] === w) next.wires[n] = next.wires[i];
  }
  next.wires = [...new Set(next.wires)];
  return next;
}

export function overlaps(doc, comp) {
  const mine = new Set(inside(comp).map(([x, y]) => key(x, y)));
  const all = new Set([...mine, ...terminals(comp).map(([x, y]) => key(x, y))]);
  return doc.comps.some((c) => c.id !== comp.id
    && (inside(c).some(([x, y]) => all.has(key(x, y))) || terminals(c).some(([x, y]) => mine.has(key(x, y)))));
}

/** What stands in the way of a new wire. */
function obstacles(doc) {
  const o = { blocked: new Set(), near: new Set(), nodes: new Set(), across: new Set(), outward: new Map(), laid: new Set(), box: [Infinity, Infinity, -Infinity, -Infinity] };
  const grow = (x, y) => { o.box = [Math.min(o.box[0], x), Math.min(o.box[1], y), Math.max(o.box[2], x), Math.max(o.box[3], y)]; };
  for (const c of doc.comps) {
    const [dx, dy] = along(c);
    for (const [x, y] of inside(c)) { o.blocked.add(key(x, y)); o.near.add(key(x + dy, y + dx)); o.near.add(key(x - dy, y - dx)); }
    terminals(c).forEach(([x, y], end) => { grow(x, y); o.nodes.add(key(x, y)); o.outward.set(key(x, y), outwards(c, end)); });
  }
  for (const w of doc.wires) {
    for (const [x, y] of ends(w)) { o.nodes.add(key(x, y)); grow(x, y); }
    const list = steps(w);
    for (let i = 1; i < list.length; i++) {
      o.laid.add(`${list[i - 1]},${list[i]}`); o.laid.add(`${list[i]},${list[i - 1]}`);
      if (i < list.length - 1) o.across.add(key(...list[i]));
    }
  }
  return o;
}

/** Every grid point of a wire, from its beginning to its end. */
function steps([x1, y1, x2, y2]) {
  const n = Math.abs(x2 - x1) + Math.abs(y2 - y1);
  return Array.from({ length: n + 1 }, (_, i) => n ? [x1 + (x2 - x1) / n * i, y1 + (y2 - y1) / n * i] : [x1, y1]);
}

/** A tidy path of wires from one point to another, around components and without touching other wires. crossing: how much to avoid crossing one. */
export function route(doc, [sx, sy], [ex, ey], crossing = 2) {
  if (sx === ex && sy === ey) return [];
  const { blocked, near, nodes, across, outward, laid, box } = obstacles(doc);
  const x0 = Math.min(box[0], sx, ex) - 4, y0 = Math.min(box[1], sy, ey) - 4, x1 = Math.max(box[2], sx, ex) + 4, y1 = Math.max(box[3], sy, ey) + 4;
  const startKey = key(sx, sy), endKey = key(ex, ey);
  const heap = [], best = new Map();
  const push = (item) => {
    let i = heap.push(item) - 1;
    while (i && heap[(i - 1) >> 1].f > item.f) { heap[i] = heap[(i - 1) >> 1]; i = (i - 1) >> 1; }
    heap[i] = item;
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++;
        if (heap[c].f >= last.f) break;
        heap[i] = heap[c]; i = c;
      }
      heap[i] = last;
    }
    return top;
  };
  push({ x: sx, y: sy, dir: -1, g: 0, f: 0, from: null });
  while (heap.length) {
    const at = pop();
    if (at.x === ex && at.y === ey) {
      const path = [[at.x, at.y]];
      for (let p = at; p.from; p = p.from) if (!p.from.from || p.from.dir !== p.dir) path.push([p.from.x, p.from.y]);
      return path.slice(1).map((p, i) => [...path[i], ...p]);
    }
    const here = key(at.x, at.y);
    const state = `${here},${at.dir}`;
    if (best.get(state) < at.g) continue;
    for (let dir = 0; dir < 4; dir++) {
      if (at.dir >= 0 && dir === (at.dir + 2) % 4) continue;
      if (here !== startKey && across.has(here) && dir !== at.dir) continue; // cross a wire, never turn on it
      const x = at.x + DIRECTIONS[dir][0], y = at.y + DIRECTIONS[dir][1], there = key(x, y);
      if (x < x0 || x > x1 || y < y0 || y > y1 || blocked.has(there) || laid.has(`${here},${there}`)) continue;
      if (there !== endKey && there !== startKey && nodes.has(there)) continue;
      let g = at.g + 1;
      if (at.dir >= 0 && dir !== at.dir) g += 3;
      if (here === startKey && outward.has(here) && outward.get(here) !== dir) g += 1.5;
      if (there === endKey && outward.has(there) && outward.get(there) !== (dir + 2) % 4) g += 1.5;
      if (near.has(there) && there !== endKey) g += 0.6;
      if (across.has(there) && there !== endKey) g += crossing;
      const id = `${there},${dir}`;
      if (best.get(id) <= g) continue;
      best.set(id, g);
      push({ x, y, dir, g, f: g + Math.abs(x - ex) + Math.abs(y - ey), from: at });
    }
  }
  return [[sx, sy, ex, sy], [ex, sy, ex, ey]].filter((w) => w[0] !== w[2] || w[1] !== w[3]);
}

/** Keeps the shape of a path when its first point moves: the first corner slides along. Null if that is not possible. */
function stretch(path, [x, y]) {
  if (path[0][0] === x && path[0][1] === y) return path;
  const level = path[0][1] === path[1][1];
  const next = path.map((p) => [...p]);
  next[0] = [x, y];
  if (path.length > 2) next[1][level ? 1 : 0] = level ? y : x;
  else if (level ? y !== path[1][1] : x !== path[1][0]) return null;
  for (let i = 0; i < Math.min(2, path.length - 1); i++) for (const n of [0, 1]) {
    if (Math.sign(next[i + 1][n] - next[i][n]) !== Math.sign(path[i + 1][n] - path[i][n])) return null;
  }
  return next;
}

function isClear(doc, path) {
  const { blocked, nodes, across, laid } = obstacles(doc);
  const last = path.length - 1;
  return path.every((p, i) => {
    if (i && i < last && across.has(key(...p))) return false; // a corner on another wire
    if (i === last) return true;
    const list = steps([...p, ...path[i + 1]]);
    return list.every((q, n) => {
      const isEnd = (i === 0 && n === 0) || (i === last - 1 && n === list.length - 1);
      return (isEnd || !(blocked.has(key(...q)) || nodes.has(key(...q)))) && !(n && laid.has(`${list[n - 1]},${q}`));
    });
  });
}

/**
 * Moves or turns components, and the wires follow. change(component) returns the new { x, y, rot }.
 * wires: numbers of selected wires, which move by [dx, dy], and so do joints, the points [x, y] where wires meet or end.
 * Returns null if components would overlap or a joint does not fit.
 */
export function transform(doc, ids, wires, change, [dx, dy] = [0, 0], joints = []) {
  const next = clone(doc), at = points(doc), moved = new Map();
  for (const c of next.comps) {
    if (!ids.has(c.id)) continue;
    const before = terminals(c);
    Object.assign(c, change(c));
    const after = terminals(c);
    if (isProbe(c)) continue;
    if (after.length === 2 && key(...after[0]) === key(...before[1]) && key(...after[1]) === key(...before[0])) after.reverse(); // turned around: the wires stay
    after.forEach((p, i) => moved.set(key(...before[i]), p));
  }
  if (next.comps.some((c) => ids.has(c.id) && overlaps(next, c))) return null;
  for (const i of wires) for (const [x, y] of ends(doc.wires[i])) if (!at.get(key(x, y)).comps.length) moved.set(key(x, y), [x + dx, y + dy]);
  for (const [x, y] of joints) {
    const to = [x + dx, y + dy];
    if (next.comps.some((c) => inside(c).some((p) => key(...p) === key(...to)))) return null;
    moved.set(key(x, y), to);
  }
  const place = ([x, y]) => moved.get(key(x, y)) || [x, y];
  const used = new Set(), jobs = [];
  for (const k of moved.keys()) {
    const start = at.get(k);
    if (start.comps.some((c) => !ids.has(c.id))) jobs.push([[start.x, start.y], moved.get(k)]);
    for (const first of start.wires) {
      if (used.has(first)) continue;
      const chain = [], path = [[start.x, start.y]];
      let point = start, wire = first;
      for (;;) { // follow the wire over its corners to the next connection
        used.add(wire); chain.push(wire);
        const [p, q] = ends(doc.wires[wire]);
        point = at.get(p[0] === point.x && p[1] === point.y ? key(...q) : key(...p));
        path.push([point.x, point.y]);
        if (moved.has(key(point.x, point.y)) || point.comps.length || point.wires.length !== 2) break;
        const other = point.wires.find((i) => i !== wire);
        if (other === undefined || used.has(other)) break;
        wire = other;
      }
      const [a, b] = [place([start.x, start.y]), place([point.x, point.y])];
      const [mx, my] = [a[0] - start.x, a[1] - start.y];
      if (b[0] - point.x === mx && b[1] - point.y === my) for (const i of chain) next.wires[i] = doc.wires[i].map((v, n) => v + (n % 2 ? my : mx));
      else { for (const i of chain) next.wires[i] = null; jobs.push([a, b, path]); }
    }
  }
  next.wires = next.wires.filter(Boolean);
  const length = ([[ax, ay], [bx, by]]) => Math.abs(ax - bx) + Math.abs(ay - by);
  /** The wires that connect everything again, made in this order. */
  const lay = (list, keepShape, crossing) => {
    const trial = { comps: next.comps, wires: [...next.wires] };
    for (const [a, b, path] of list) {
      const half = keepShape && path && stretch(path, a), whole = half && stretch(half.reverse(), b);
      trial.wires.push(...(whole && isClear(trial, whole) ? whole.slice(1).map((p, i) => [...whole[i], ...p]) : route(trial, a, b, crossing)));
    }
    return trial.wires;
  };
  jobs.sort((p, q) => length(p) - length(q));
  let result;
  if (!joints.length) result = normalize({ ...next, wires: lay(jobs, true) });
  else {
    // Around a joint the wires get easily in each other's way, so there the tidiest of many ways is chosen. Conductors
    // that were apart stay apart, unless the joint is put on another one.
    const ways = orders(jobs).flatMap((list) => [lay(list, true, 12), lay(list, false, 12)])
      .map((wires) => [untidiness(wires), wires]).sort((p, q) => p[0] - q[0]);
    const whole = (wires) => normalize({ ...next, wires });
    const { nodeAt } = connections(doc);
    result = joints.some(([x, y]) => nodeAt({ x: x + dx, y: y + dy }) !== null) ? whole(ways[0][1])
      : ways.reduce((found, [, wires]) => { if (found) return found; const one = whole(wires); return keepsNodes(doc, one, true) ? one : null; }, null);
    if (!result) return null;
  }
  if ((joints.length || next.comps.some((c) => ids.has(c.id) && isWide(c))) && !keepsNodes(doc, result)) return null;
  return keepProbes(doc, result, ids, moved);
}

/** All the orders of up to three things, and a few of the orders of more. */
const orders = (list) => list.length === 3 ? [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map((order) => order.map((i) => list[i]))
  : list.map((_, i) => [...list.slice(i), ...list.slice(0, i)]).flatMap((one) => list.length > 3 ? [one, [...one].reverse()] : [one]);

/** Crossings are worst, then corners, then length. */
function untidiness(wires) {
  const seen = new Set();
  let sum = 0;
  for (const w of wires) {
    const list = steps(w);
    sum += list.length - 1 + 3; // every new piece is a corner
    for (const p of list.slice(1, -1)) { if (seen.has(key(...p))) sum += 20; seen.add(key(...p)); }
  }
  return sum;
}

/**
 * Is everything still connected that was? At most four wires can meet in a point, so a joint does not fit everywhere.
 * strictly: and has nothing new been connected?
 */
export function keepsNodes(before, after, strictly = false) {
  const now = connections(after).elements, node = new Map();
  const kept = connections(before).elements.every((e, i) => ENDS.every((end) => {
    if (!node.has(e[end])) node.set(e[end], now[i][end]);
    return node.get(e[end]) === now[i][end];
  }));
  return kept && !(strictly && new Set(node.values()).size < node.size);
}

/** What the tip of a probe touches: { point, wire }, or null in empty space. */
function touched(doc, at, { x, y }) {
  const point = at.get(key(x, y)), wire = point ? point.wires[0] ?? -1 : doc.wires.findIndex((w) => isOn(w, x, y));
  return point || wire >= 0 ? { point, wire } : null;
}

/** The direction in which a probe counts the current as positive, or null where wires branch or there is no wire. */
export function probeDirection(doc, probe, at = points(doc)) {
  const hit = touched(doc, at, probe);
  if (!hit || (hit.point && hit.point.wires.length + hit.point.comps.length > 2)) return null;
  const w = doc.wires[hit.wire], first = hit.point?.comps[0], c = !w && doc.comps.find((o) => o.id === first.id);
  const [dx, dy] = w ? [Math.sign(w[2] - w[0]), Math.sign(w[3] - w[1])] : first.end === 2 && c.type === 'npn' ? DIRECTIONS[(sideOf(c) + 2) % 4] : along(c);
  return probe.flip ? [-dx || 0, -dy || 0] : [dx, dy];
}

/** After a change the probes and the zeros still touch the same conductor, although it lies in a new place. ids: the probes that were moved on purpose. */
export function keepProbes(before, after, ids = new Set(), moved = new Map()) {
  const zeros = (before.zeros || []).map((zero) => ({ ...zero }));
  const probes = [...after.comps.filter((c) => isProbe(c) && !ids.has(c.id)), ...zeros];
  if (!probes.length) return after;
  const old = connections(before), now = connections(after);
  for (const c of probes) {
    const hit = touched(before, old.points, c);
    if (!hit) continue;
    const place = moved.get(key(c.x, c.y));
    if (hit.point && place) { [c.x, c.y] = place; continue; }
    const net = old.nodeAt(c);
    const mates = new Set(old.elements.flatMap((e) => ENDS.filter((end) => e[end] === net).map((end) => `${e.id},${end}`)));
    const nets = new Set(now.elements.flatMap((e) => ENDS.filter((end) => mates.has(`${e.id},${end}`)).map((end) => e[end])));
    if (now.nodeAt(c) !== null && (!nets.size || nets.has(now.nodeAt(c)))) continue;
    let best = null, distance = Infinity;
    for (const [x, y] of [...after.wires.flatMap(steps), ...[...now.points.values()].map((p) => [p.x, p.y])]) {
      const d = Math.hypot(x - c.x, y - c.y);
      if (d < distance && nets.has(now.nodeAt({ x, y }))) { distance = d; best = [x, y]; }
    }
    if (best) [c.x, c.y] = best;
  }
  const left = zeros.filter((zero) => now.nodeAt(zero) !== null);
  if (left.length) after.zeros = left;
  return after;
}
/** The same for the zeros alone, after a change that has not looked after them. */
export const keepZeros = (before, after) => after.zeros || !before.zeros ? after : keepProbes(before, after, new Set(after.comps.map((c) => c.id)));

/** What is connected: node number of every wire and the elements for the simulation. */
export function connections(doc) {
  const at = points(doc), node = new Map();
  let count = 0;
  for (const [k, p] of at) {
    if (node.has(k)) continue;
    const queue = [p];
    node.set(k, count);
    while (queue.length) for (const i of queue.pop().wires) for (const [x, y] of ends(doc.wires[i])) {
      const other = key(x, y);
      if (!node.has(other)) { node.set(other, count); queue.push(at.get(other)); }
    }
    count++;
  }
  const wireNodes = doc.wires.map((w) => node.get(key(w[0], w[1])));
  return {
    points: at,
    wireNodes,
    /** The node under the tip of a probe, or null. */
    nodeAt(probe) { const hit = touched(doc, at, probe); return !hit ? null : hit.point ? node.get(key(probe.x, probe.y)) : wireNodes[hit.wire]; },
    elements: doc.comps.filter((c) => !isProbe(c)).map((c) => { const list = terminals(c), names = endsOf(c); return { ...c, ...(isSingle(c) && { b: GROUND }), ...Object.fromEntries(names.map((name, i) => [name, node.get(key(...list[i]))])) }; }),
  };
}

/**
 * How the current divides between the wires. The wires have no resistance in the simulation, so here they are
 * thought to resist in proportion to their length. Returns (current of a component) => currents of the wires.
 */
export function wireCurrents(doc) {
  const { points: at, wireNodes } = connections(doc);
  const nets = new Map();
  doc.wires.forEach((w, i) => { const n = wireNodes[i]; if (!nets.has(n)) nets.set(n, []); nets.get(n).push(i); });
  const parts = [];
  for (const wires of nets.values()) {
    const index = new Map(), list = [];
    for (const i of wires) for (const p of ends(doc.wires[i])) { const k = key(...p); if (!index.has(k)) { index.set(k, list.length); list.push(at.get(k)); } }
    const n = list.length - 1; // the last point is the reference
    const m = Array.from({ length: n }, (_, r) => Array.from({ length: 2 * n }, (_, c) => c === n + r ? 1 : 0));
    const g = (i) => { const [x1, y1, x2, y2] = doc.wires[i]; return 1 / (Math.abs(x2 - x1) + Math.abs(y2 - y1)); };
    const pair = (i) => ends(doc.wires[i]).map((p) => index.get(key(...p)));
    for (const i of wires) {
      const [a, b] = pair(i);
      if (a < n) m[a][a] += g(i);
      if (b < n) m[b][b] += g(i);
      if (a < n && b < n) { m[a][b] -= g(i); m[b][a] -= g(i); }
    }
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
      [m[p], m[c]] = [m[c], m[p]];
      const d = m[c][c];
      for (let k = c; k < 2 * n; k++) m[c][k] /= d;
      for (let r = 0; r < n; r++) if (r !== c && m[r][c]) { const f = m[r][c]; for (let k = c; k < 2 * n; k++) m[r][k] -= f * m[c][k]; }
    }
    parts.push({ wires, list, n, m, g, pair });
  }
  return (currentOf) => {
    const result = new Float64Array(doc.wires.length);
    for (const { wires, list, n, m, g, pair } of parts) {
      const into = list.map((p) => p.comps.reduce((sum, { out }) => sum + total(out, currentOf), 0));
      const v = list.map((_, r) => { let sum = 0; if (r < n) for (let k = 0; k < n; k++) sum += m[r][n + k] * into[k]; return sum; });
      for (const i of wires) { const [a, b] = pair(i); result[i] = (v[a] - v[b]) * g(i); }
    }
    return result;
  };
}

/**
 * The probes for the simulation: { id, node, current, into, graph }. The current under the tip is a sum of component
 * currents, [[id, factor]]. Where wires branch, into has such a sum for every branch, positive towards the point.
 */
export function probesOf(doc, flowOf) {
  const { points: at, nodeAt, elements } = connections(doc);
  const inWire = (wire, sign) => elements.flatMap(currentsOf).map((one) => [one, sign * flowOf((id) => id === one ? 1 : 0)[wire]]).filter(([, f]) => Math.abs(f) > 1e-9);
  return doc.comps.filter(isProbe).map((c) => {
    const direction = probeDirection(doc, c, at), hit = touched(doc, at, c), sign = c.flip ? -1 : 1;
    let current = null, into = null;
    if (direction && hit.wire >= 0) current = inWire(hit.wire, sign);
    else if (direction) current = hit.point.comps.length === 2 ? hit.point.comps[0].out.map(([id, f]) => [id, hit.point.comps[0].end && isFar(hit.point.comps[0].end) ? sign * f : -sign * f]) : [];
    else if (hit) into = [
      ...hit.point.wires.map((i) => inWire(i, doc.wires[i][2] === c.x && doc.wires[i][3] === c.y ? 1 : -1)),
      ...hit.point.comps.map(({ out }) => out),
    ];
    return { id: c.id, node: nodeAt(c), current, into, graph: c.scopeU || c.scopeI };
  });
}

/** Checks a circuit that comes from a link or from storage. Throws if it is not a circuit. */
export function validate(value) {
  const whole = (n) => Number.isInteger(n) && Math.abs(n) <= 2000;
  if (!value || !Array.isArray(value.comps) || !Array.isArray(value.wires) || value.comps.length > 300 || value.wires.length > 2000) throw new Error('Not a circuit');
  const ids = new Set();
  const comps = value.comps.map((c) => {
    const type = Object.hasOwn(TYPES, c?.type) && TYPES[c.type];
    if (!type || !Number.isInteger(c.id) || c.id < 1 || ids.has(c.id) || !whole(c.x) || !whole(c.y) || ![0, 1, 2, 3].includes(c.rot)) throw new Error('Bad component');
    ids.add(c.id);
    const clean = { id: c.id, type: c.type, x: c.x, y: c.y, rot: c.rot, name: String(c.name ?? '').slice(0, 12), showName: c.showName !== false, showValue: c.showValue === true, scopeU: Boolean(c.scopeU), scopeI: Boolean(c.scopeI) };
    for (const [name, normal] of Object.entries(type.values)) {
      const given = c[name], limits = LIMITS[c.type]?.[name];
      clean[name] = typeof given !== typeof normal ? normal
        : limits ? (Number.isFinite(given) ? Math.min(limits[1], Math.max(limits[0], given)) : normal)
        : name === 'color' && !LED_COLORS.includes(given) ? normal
        : name === 'unit' && !['auto', 'mA', 'A'].includes(given) ? normal
        : name === 'mode' && !['auto', 'mean', 'rms'].includes(given) ? normal : given;
    }
    return clean;
  });
  const wires = value.wires.map((w) => {
    if (!Array.isArray(w) || w.length !== 4 || !w.every(whole) || (w[0] !== w[2] && w[1] !== w[3])) throw new Error('Bad wire');
    return [...w];
  });
  const doc = normalize({ comps, wires });
  const zeros = Array.isArray(value.zeros) ? value.zeros.slice(0, 300).filter((zero) => whole(zero?.x) && whole(zero?.y)).map(({ x, y }) => ({ x, y })) : [];
  if (zeros.length) doc.zeros = zeros;
  return doc;
}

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
