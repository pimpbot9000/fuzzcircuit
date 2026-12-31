// Drawing with a mouse, a finger or a pen: placing, moving, wiring, choosing, and moving the view.
import { TYPES, isSingle, along, newComponent, normalize, transform, overlaps, route, terminals, points, isProbe, keepProbes, keepZeros } from './model.js';
import { GRID, drawCircuit, drawZero, zeroMark, showsZero, glowGradients, PALETTES } from './symbols.js';

/**
 * app: { doc, selection, wires, tone(), gridLines(), drawOptions(), commit(doc), select(ids, wires), toggle(id), wiring(on), labels(), redrawn(), viewed(view, doc), largest(), zeroFits(point), moveZero(zero, point) }
 */
export function createEditor(svg, app) {
  svg.innerHTML = `<defs><pattern id="grid" width="${GRID}" height="${GRID}" patternUnits="userSpaceOnUse" x="-10" y="-10"><circle cx="10" cy="10" r="1.200" stroke="none"/><path d="M10 0V20M0 10H20" stroke-width="0.700"/></pattern>${glowGradients}</defs>
    <g id="world"><rect x="-40000" y="-40000" width="80000" height="80000" fill="url(#grid)" stroke="none"/><g id="circuit"></g><g id="overlay"></g></g>`;
  const world = svg.querySelector('#world'), circuit = svg.querySelector('#circuit'), overlay = svg.querySelector('#overlay');
  const view = { x: 0, y: 0, k: 1 };
  const pointers = new Map();
  let tool = 'select', armed = null, turned = false, action = null, preview = null, space = false, pinch = null, hover = null;
  let wiring = null; // a wire that is being drawn: { doc, points: [[x, y]], paths: [wires between the points] }

  const palette = () => PALETTES[app.tone()];
  const show = () => { world.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.k})`); app.viewed(view, preview || app.doc); };
  const local = (event) => { const box = svg.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };
  const toWorld = ([x, y]) => [(x - view.x) / view.k / GRID, (y - view.y) / view.k / GRID]; // in grid units
  const snap = ([x, y]) => [Math.round(x), Math.round(y)];

  function draw() {
    if (wiring && wiring.doc !== app.doc) stopWire();
    const doc = preview || app.doc;
    const options = app.drawOptions();
    if (action?.kind === 'zero' && action.moved) options.zeros = options.zeros.filter((zero) => !sameZero(zero, action.zero)); // it is under the pointer
    circuit.innerHTML = drawCircuit(doc, palette(), { ...options, selection: app.selection, wires: preview ? new Set() : app.wires, flow: options.flow && !preview });
    const [point, lines] = svg.querySelector('#grid').children;
    point.setAttribute('fill', app.gridLines() ? 'none' : palette().gridDots); lines.setAttribute('stroke', app.gridLines() ? palette().gridLines : 'none');
    app.redrawn(); app.viewed(view, doc);
  }

  function zoom(factor, [x, y]) {
    const k = Math.min(3, Math.max(0.3, view.k * factor));
    view.x = x - (x - view.x) * k / view.k; view.y = y - (y - view.y) * k / view.k; view.k = k;
    show();
  }

  let lastFit = null;
  /** Is the view as fit() left it, not moved by hand? */
  const fitted = () => Boolean(lastFit) && ['x', 'y', 'k'].every((name) => view[name] === lastFit[name]);
  function fit() {
    const b = app.doc.comps.length || app.doc.wires.length ? circuit.getBBox() : null, w = svg.clientWidth, h = svg.clientHeight;
    if (!w || !h) return;
    if (!b) { view.k = 1; view.x = Math.round(w / 2 / GRID) * GRID; view.y = Math.round(h / 2 / GRID) * GRID; show(); return; }
    // Room for the buttons at the top and bottom
    const width = b.width + 40, height = b.height + 10;
    view.k = Math.min(app.largest(), Math.max(0.3, Math.min(w / width, (h - 100) / height)));
    view.x = w / 2 - (b.x + b.width / 2) * view.k; view.y = h / 2 - (b.y + b.height / 2) * view.k;
    lastFit = { ...view };
    show();
  }

  /** Is the whole circuit in view, clear of the buttons? */
  function sees() {
    const b = circuit.getBBox(), top = b.y * view.k + view.y, left = b.x * view.k + view.x;
    return left > -5 && top > 20 && left + b.width * view.k < svg.clientWidth + 5 && top + b.height * view.k < svg.clientHeight - 20;
  }

  // What is under the pointer
  const reach = (event) => (event.pointerType === 'mouse' ? 9 : 18) / view.k / GRID;
  /** The probe under the pointer. Its handle goes out from the tip at an angle of 45 degrees. */
  function probeAt([x, y]) {
    return app.doc.comps.findLast((c) => {
      if (!isProbe(c)) return false;
      const sx = c.rot < 2 ? 1 : -1, sy = c.rot === 0 || c.rot === 3 ? -1 : 1, u = (x - c.x) * sx, v = (y - c.y) * sy;
      const along = Math.max(0, Math.min(1.35, (u + v) / 2));
      return Math.hypot(u - along, v - along) < 0.45;
    });
  }
  const sameZero = (a, b) => a.source === b.source && a.chosen === b.chosen;
  /** The mark of zero potential under the pointer, by its point or its text. */
  function zeroAt([x, y], event) {
    if (!showsZero(app.doc)) return undefined;
    return app.drawOptions().zeros.find((zero) => {
      const mark = zeroMark(app.doc, zero);
      if (!mark) return false;
      const px = x * GRID, py = y * GRID, middle = mark.textX - (mark.anchor === 'end' ? 12 : 0);
      return Math.hypot(px - mark.x, py - mark.y) < Math.min(0.7, reach(event)) * GRID || (Math.abs(px - middle) < 15 && Math.abs(py - mark.textY + 4) < 8);
    });
  }
  /** Where the zero lands if it is let go here: a wire or the end of a component, or null. */
  function zeroPlace(p, event) {
    const over = wireAt(p, event), comp = app.doc.comps.find((c) => terminals(c).length && bodyAt(c, p));
    const point = terminalAt(p, event) || (over >= 0 && snapToWire(app.doc.wires[over], p)) || (comp && nearer(comp, p));
    return point && app.zeroFits(point) ? point : null;
  }
  function drawDraggedZero(p, event) {
    const place = zeroPlace(p, event), [x, y] = (place || p).map((v) => v * GRID);
    overlay.innerHTML = `${place ? ring(place) : ''}<g opacity="${place ? 1 : 0.55}">${drawZero({ x, y, textX: x - 11, textY: y + 17, anchor: 'end' }, palette())}</g>`;
  }
  const onHandle = (c, [x, y]) => c && isProbe(c) && Math.hypot(x - c.x, y - c.y) > 0.5;
  function bodyAt(c, [x, y]) {
    const [u, v] = c.rot % 2 ? [y - c.y, x - c.x] : [x - c.x, y - c.y];
    if (c.type === 'npn') { const [bx, by] = terminals(c)[2]; if (Math.abs(x - (c.x + bx) / 2) < 1 && Math.abs(y - (c.y + by) / 2) < 1) return true; } // the leg of the base
    if (c.type === 'relay') { const [cx, cy] = terminals(c)[2], [ax, ay] = terminals(c)[0], beside = ((x - c.x) * (cx - ax) + (y - c.y) * (cy - ay)) / 2; return Math.abs(u) < 1.9 && beside > -1 && beside < 3.4; }
    if (isSingle(c)) return Math.abs(u) < 0.7 && Math.abs(v) < 0.8;
    return Math.abs(u) < 1.9 && Math.abs(v) < 1;
  }
  const componentAt = (p) => probeAt(p) || app.doc.comps.findLast((c) => !isProbe(c) && bodyAt(c, p));
  /** The end of a component that is nearer to a point. */
  const nearer = (c, at) => terminals(c).sort((p, q) => Math.hypot(p[0] - at[0], p[1] - at[1]) - Math.hypot(q[0] - at[0], q[1] - at[1]))[0];
  function terminalAt([x, y], event) {
    const r = Math.min(0.9, reach(event));
    let best = null, distance = r;
    for (const p of points(app.doc).values()) {
      if (!p.comps.length && p.wires.length === 2) continue; // a corner
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < distance) { distance = d; best = [p.x, p.y]; }
    }
    return best;
  }
  /** The corner of a wire under the pointer. */
  function cornerAt([x, y], event) {
    const r = Math.min(0.6, reach(event));
    const corner = [...points(app.doc).values()].find((p) => !p.comps.length && p.wires.length === 2 && Math.hypot(p.x - x, p.y - y) < r);
    return corner && [corner.x, corner.y];
  }
  function wireAt([x, y], event) {
    const r = reach(event);
    return app.doc.wires.findIndex(([x1, y1, x2, y2]) => {
      const cx = Math.min(Math.max(x, Math.min(x1, x2)), Math.max(x1, x2)), cy = Math.min(Math.max(y, Math.min(y1, y2)), Math.max(y1, y2));
      return Math.hypot(x - cx, y - cy) < r;
    });
  }

  function ghost(at) {
    if (!armed || !at) { overlay.innerHTML = ''; return null; }
    let [x, y] = snap(at);
    const under = armed.type === 'probe' && componentAt([x, y]);
    if (under && !isProbe(under)) [x, y] = nearer(under, at); // the tip touches the nearer end
    let rot = armed.rot;
    if (isSingle(armed)) { // its terminal goes to the wire or the terminal that is there
      const on = points(app.doc).has(`${x},${y}`) || app.doc.wires.some(([x1, y1, x2, y2]) => x >= Math.min(x1, x2) && x <= Math.max(x1, x2) && y >= Math.min(y1, y2) && y <= Math.max(y1, y2));
      if (on) { const [dx, dy] = along({ rot }); x += dx; y += dy; }
    } else if (!turned && armed.type !== 'probe') { // lie along the wire that is under the new component
      const under = app.doc.wires.find(([x1, y1, x2, y2]) => x1 === x2 ? x1 === x && Math.min(y1, y2) < y && Math.max(y1, y2) > y : y1 === y && Math.min(x1, x2) < x && Math.max(x1, x2) > x);
      if (under) rot = under[0] === under[2] ? 1 : 0;
    }
    const comp = { ...newComponent(app.doc, armed.type, x, y, rot), ...app.labels(), scopeU: armed.type === 'probe' };
    const bad = overlaps(app.doc, comp);
    overlay.innerHTML = `<g opacity="0.6">${drawCircuit({ comps: [{ ...comp, showName: false }], wires: [] }, palette(), { poles: app.drawOptions().poles, shorted: new Set(bad ? [comp.id] : []) })}</g>`;
    return bad ? null : comp;
  }

  function place(at) {
    const comp = ghost(at);
    if (!comp) return;
    arm(null);
    app.selection = new Set([comp.id]); app.wires = new Set();
    app.commit(keepProbes(app.doc, normalize({ comps: [...app.doc.comps, comp], wires: app.doc.wires }), new Set([comp.id])));
  }

  function arm(type) {
    if (wiring) stopWire();
    armed = type && { type, rot: TYPES[type].rot || 0 }; turned = false;
    overlay.innerHTML = '';
    cursor(armed ? 'wire' : idle());
    app.toolChanged(tool, type);
  }

  const idle = () => tool === 'select' ? '' : tool; // the cursor when nothing is happening
  const cursor = (name) => { svg.dataset.cursor = name; };

  function stop() { action = null; preview = null; overlay.innerHTML = ''; cursor(idle()); if (wiring) drawWire(); }

  /** Wipes what lies between the previous place of the eraser and this one. The circuit changes when it is lifted. */
  function erase(p, event) {
    const { at, comps, wires } = action, before = comps.size + wires.size;
    const count = Math.max(1, Math.ceil(Math.hypot(p[0] - at[0], p[1] - at[1]) / 0.3));
    for (let i = 1; i <= count; i++) {
      const q = [0, 1].map((n) => at[n] + (p[n] - at[n]) * i / count);
      const comp = componentAt(q), wire = comp ? -1 : wireAt(q, event);
      if (comp) comps.add(comp.id);
      if (wire >= 0) wires.add(wire);
    }
    action.at = p;
    if (comps.size + wires.size === before) return;
    preview = keepZeros(app.doc, normalize({ comps: app.doc.comps.filter((c) => !comps.has(c.id)), wires: app.doc.wires.filter((_, i) => !wires.has(i)) }));
    draw();
  }

  // A wire is drawn by clicking its beginning and the points that it goes through. It is ready when it reaches
  // a component or another wire, when the last point is clicked again, or with Enter.
  /** The point for a wire under the pointer, and whether something is there to connect to. */
  function wirePoint(p, event) {
    const terminal = terminalAt(p, event);
    if (terminal) return { point: terminal, connects: true };
    const over = wireAt(p, event);
    return over >= 0 ? { point: snapToWire(app.doc.wires[over], p), connects: true } : { point: snap(p), connects: false };
  }
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  /** The way from the last point to the next one, clear of what has been drawn so far. */
  const wayTo = (point) => route({ comps: app.doc.comps, wires: [...app.doc.wires, ...wiring.paths.flat()] }, wiring.points.at(-1), point);

  function drawWire(point) {
    const line = (wires, extra = '') => wires.map(([a, b, c, d]) => `<path d="M${a * GRID} ${b * GRID}L${c * GRID} ${d * GRID}" ${extra}/>`).join('');
    overlay.innerHTML = `<g fill="none" stroke="${palette().accent}" stroke-width="3" stroke-linecap="round">${line(wiring.paths.flat())}${point ? line(wayTo(point), 'stroke-opacity="0.55"') : ''}</g>${wiring.points.map(ring).join('')}${point ? ring(point) : ''}`;
  }
  function stopWire() { wiring = null; overlay.innerHTML = ''; app.wiring(false); }
  function endWire() {
    const wires = wiring.paths.flat();
    stopWire();
    if (!wires.length) return;
    app.selection = new Set(); app.wires = new Set();
    app.commit(normalize({ comps: app.doc.comps, wires: [...app.doc.wires, ...wires] }));
  }
  function clickWire({ point, connects }) {
    if (!wiring) { wiring = { doc: app.doc, points: [point], paths: [] }; app.select([], []); app.wiring(true); drawWire(); return; }
    if (same(point, wiring.points.at(-1))) { if (wiring.paths.length) endWire(); else stopWire(); return; }
    wiring.paths.push(wayTo(point)); wiring.points.push(point);
    if (connects) endWire(); else drawWire();
  }

  svg.addEventListener('pointerdown', (event) => {
    svg.focus({ preventScroll: true });
    const at = local(event), p = toWorld(at);
    pointers.set(event.pointerId, at);
    try { svg.setPointerCapture(event.pointerId); } catch { /* The pointer is already gone. */ }
    if (pointers.size === 2) { // two fingers move the view
      if (preview) { stop(); draw(); } else stop();
      const [a, b] = [...pointers.values()];
      pinch = { distance: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
      return;
    }
    if (pointers.size > 2 || event.button === 2) return;
    if (event.button === 1 || space || (tool === 'pan' && !armed)) { action = { kind: 'pan', at }; cursor('drag'); event.preventDefault(); return; }
    if (armed) { action = { kind: 'place' }; ghost(p); return; }
    if (wiring || tool === 'wire') { action = { kind: 'wire' }; if (wiring) drawWire(wirePoint(p, event).point); return; }
    if (tool === 'erase') { action = { kind: 'erase', at: p, comps: new Set(), wires: new Set() }; erase(p, event); return; }
    const comp = componentAt(p), wire = wireAt(p, event);
    const terminal = !onHandle(comp, p) && terminalAt(p, event);
    const zero = !onHandle(comp, p) && zeroAt(p, event);
    if (zero) { action = { kind: 'zero', zero, from: p, terminal }; return; } // dragging moves the zero, and a click does what it does elsewhere
    if (terminal) { // a click starts a wire, and dragging moves the component, or the point where only wires meet or end
      const there = [...points(app.doc).values()].find((q) => q.x === terminal[0] && q.y === terminal[1]).comps;
      const probe = comp && isProbe(comp);
      action = { kind: 'end', from: p, comp: there.length ? comp || app.doc.comps.find((c) => c.id === there[0].id) : probe ? comp : null, joint: !there.length && !probe && terminal };
      return;
    }
    if (comp) {
      const more = event.shiftKey || event.ctrlKey || event.metaKey;
      const already = app.selection.has(comp.id);
      if (!already) app.select(more ? [...app.selection, comp.id] : [comp.id], more ? app.wires : []);
      action = { kind: 'move', from: p, base: app.doc, comp, remove: more && already, dx: 0, dy: 0 };
      return;
    }
    if (wire >= 0) { action = { kind: 'choose', wire, from: p, joint: cornerAt(p, event) }; return; }
    if (event.pointerType === 'touch') action = { kind: 'pan', at, empty: true };
    else action = { kind: 'box', from: p, keep: event.shiftKey ? [app.selection, app.wires] : null };
  });

  const snapToWire = ([x1, y1, x2, y2], [x, y]) => x1 === x2
    ? [x1, Math.min(Math.max(Math.round(y), Math.min(y1, y2)), Math.max(y1, y2))]
    : [Math.min(Math.max(Math.round(x), Math.min(x1, x2)), Math.max(x1, x2)), y1];

  svg.addEventListener('pointermove', (event) => {
    const at = local(event), p = toWorld(at);
    hover = p;
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, at);
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, distance = Math.hypot(a[0] - b[0], a[1] - b[1]);
      view.x += x - pinch.x; view.y += y - pinch.y;
      zoom(distance / (pinch.distance || 1), [x, y]);
      pinch = { distance, x, y };
      return;
    }
    if (!action) {
      if (armed) { ghost(p); return; }
      if (wiring) { drawWire(wirePoint(p, event).point); return; }
      if (event.pointerType === 'touch') return;
      const over = componentAt(p), terminal = !onHandle(over, p) && terminalAt(p, event), comp = !terminal && over;
      if (tool === 'erase' || tool === 'pan') return;
      if (tool === 'wire') cursor('wire');
      else cursor(!onHandle(over, p) && zeroAt(p, event) ? 'move' : terminal ? 'wire' : comp ? (comp.type === 'switch' ? 'hit' : 'move') : wireAt(p, event) >= 0 ? 'hit' : '');
      overlay.innerHTML = terminal ? ring(terminal) : '';
      return;
    }
    if (action.kind === 'pan') { view.x += at[0] - action.at[0]; view.y += at[1] - action.at[1]; action.moved ||= Math.hypot(at[0] - action.at[0], at[1] - action.at[1]) > 2; action.at = at; show(); }
    if (action.kind === 'place') ghost(p);
    if (action.kind === 'zero' && (action.moved || Math.hypot(p[0] - action.from[0], p[1] - action.from[1]) > 0.3)) {
      if (!action.moved) { action.moved = true; cursor('drag'); draw(); }
      drawDraggedZero(p, event);
    }
    if (action.joint && action.kind !== 'joint' && Math.hypot(p[0] - action.from[0], p[1] - action.from[1]) > 0.4) {
      if (app.selection.size || app.wires.size) app.select([], []);
      action = { kind: 'joint', joint: action.joint, base: app.doc, to: action.joint };
    }
    if (action.kind === 'joint') {
      const to = snap(p), { joint } = action;
      if (!same(to, action.to)) {
        const next = same(to, joint) ? app.doc : transform(action.base, new Set(), [], null, [to[0] - joint[0], to[1] - joint[1]], [joint]);
        if (next) { action.to = to; preview = next === app.doc ? null : next; draw(); }
      }
      cursor('drag'); overlay.innerHTML = ring(action.to);
    }
    if (action.kind === 'end' && action.comp && Math.hypot(p[0] - action.from[0], p[1] - action.from[1]) > 0.4) {
      if (!app.selection.has(action.comp.id)) app.select([action.comp.id], []);
      action = { kind: 'move', from: action.from, base: app.doc, comp: action.comp, dx: 0, dy: 0 };
    }
    if (action.kind === 'move') {
      const [dx, dy] = snap([p[0] - action.from[0], p[1] - action.from[1]]);
      if (dx === action.dx && dy === action.dy) return;
      action.dx = dx; action.dy = dy;
      const next = transform(action.base, app.selection, app.wires, (c) => ({ x: c.x + dx, y: c.y + dy }), [dx, dy]);
      if (next) { preview = next; cursor('drag'); draw(); }
    }
    if (action.kind === 'erase') erase(p, event);
    if (action.kind === 'wire' && wiring) drawWire(wirePoint(p, event).point);
    if (action.kind === 'box') {
      const [[x1, y1], [x2, y2]] = [action.from, p];
      const [left, right, top, bottom] = [Math.min(x1, x2), Math.max(x1, x2), Math.min(y1, y2), Math.max(y1, y2)];
      if (!action.moved && right - left + bottom - top < 0.3) return;
      action.moved = true;
      const inBox = ([x, y]) => x >= left && x <= right && y >= top && y <= bottom;
      overlay.innerHTML = `<rect x="${left * GRID}" y="${top * GRID}" width="${(right - left) * GRID}" height="${(bottom - top) * GRID}" fill="${palette().accent}" fill-opacity="0.12" stroke="${palette().accent}" stroke-width="1"/>`;
      const comps = app.doc.comps.filter((c) => inBox([c.x, c.y])).map((c) => c.id);
      const wires = app.doc.wires.flatMap(([a, b, c, d], i) => inBox([a, b]) && inBox([c, d]) ? [i] : []);
      app.select([...(action.keep?.[0] || []), ...comps], [...(action.keep?.[1] || []), ...wires]);
    }
  });

  const ring = ([x, y]) => `<circle cx="${x * GRID}" cy="${y * GRID}" r="7" fill="${palette().accent}" fill-opacity="0.25" stroke="${palette().accent}"/>`;

  function release(event) {
    pointers.delete(event.pointerId);
    if (pinch) { if (!pointers.size) pinch = null; return; }
    const done = action, result = preview;
    if (!done) return;
    if (event.type === 'pointercancel') { stop(); draw(); return; }
    const p = toWorld(local(event));
    stop();
    if (done.kind === 'place') place(p);
    if (done.kind === 'zero' && done.moved) { const place = zeroPlace(p, event); if (place) app.moveZero(done.zero, place); draw(); } // outside the circuit it goes back
    if (done.kind === 'zero' && !done.moved && done.terminal) clickWire(wirePoint(p, event));
    if (done.kind === 'move') {
      if (result) { app.wires = new Set(); app.commit(result); }
      else if (done.remove) app.select([...app.selection].filter((id) => id !== done.comp.id), app.wires);
      else if (!done.dx && !done.dy) { if (!event.shiftKey) app.select([done.comp.id], []); if (done.comp.type === 'switch') app.toggle(done.comp.id); }
      else draw();
    }
    if (done.kind === 'joint') { if (result) app.commit(result); else draw(); }
    if (done.kind === 'wire' || (done.kind === 'end' && Math.hypot(p[0] - done.from[0], p[1] - done.from[1]) < 0.4)) clickWire(wirePoint(p, event));
    if (done.kind === 'erase' && result) {
      app.selection = new Set([...app.selection].filter((id) => !done.comps.has(id))); app.wires = new Set();
      app.commit(result);
    }
    if (done.kind === 'choose') app.select([], [done.wire]);
    if ((done.kind === 'box' && !done.moved && !done.keep) || (done.kind === 'pan' && done.empty && !done.moved)) app.select([], []);
  }
  svg.addEventListener('pointerup', release);
  svg.addEventListener('pointercancel', release);
  svg.addEventListener('pointerleave', () => { hover = null; if (action) return; if (wiring) drawWire(); else overlay.innerHTML = ''; });
  svg.addEventListener('contextmenu', (event) => event.preventDefault());
  svg.addEventListener('wheel', (event) => {
    event.preventDefault();
    zoom(Math.exp(-Math.max(-60, Math.min(60, event.deltaY * (event.deltaMode ? 20 : 1))) * (event.ctrlKey ? 0.01 : 0.003)), local(event));
  }, { passive: false });

  return {
    draw, show, fit, fitted, sees, arm,
    get busy() { return Boolean(action && !['pan', 'box', 'zero'].includes(action.kind)); },
    get wiring() { return Boolean(wiring); },
    endWire,
    /** Takes back the last point of the wire. */
    unwire() { if (wiring.points.length < 2) { stopWire(); return; } wiring.points.pop(); wiring.paths.pop(); drawWire(hover && snap(hover)); },
    get armed() { return armed?.type; },
    get tool() { return tool; },
    setTool(name) { tool = name; arm(null); },
    setSpace(on) { space = on; },
    cancel() { if (wiring) { stopWire(); return; } const had = armed || action; if (action) { stop(); draw(); } arm(null); if (!had) { if (tool !== 'select') this.setTool('select'); else app.select([], []); } },
    turnGhost() { armed.rot = (armed.rot + 1) % 4; turned = true; ghost(hover); },
    /** Dragging a button from the palette: the component appears when the pointer is over the drawing. */
    dragFromPalette(event) {
      const type = armed.type, start = [event.clientX, event.clientY];
      let moved = false;
      const over = (e) => { const [x, y] = local(e); return x >= 0 && y >= 0 && x <= svg.clientWidth && y <= svg.clientHeight; };
      const move = (e) => {
        if (e.pointerId !== event.pointerId) return;
        moved ||= Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6;
        hover = over(e) ? toWorld(local(e)) : null;
        ghost(hover);
      };
      const up = (e) => {
        if (e.pointerId !== event.pointerId) return;
        for (const [name, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) removeEventListener(name, f);
        if (e.type === 'pointerup' && armed?.type === type && over(e)) place(toWorld(local(e)));
        else if (moved) arm(null);
      };
      for (const [name, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) addEventListener(name, f);
    },
  };
}
