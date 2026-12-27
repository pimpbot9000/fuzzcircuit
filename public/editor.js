// Drawing with a mouse, a finger or a pen: placing, moving, wiring, choosing, and moving the view.
import { newComponent, normalize, transform, overlaps, route, terminals, points } from './model.js';
import { GRID, drawCircuit, glowGradients, PALETTES } from './symbols.js';

/**
 * app: { doc, selection, wires, tone(), drawOptions(), commit(doc), select(ids, wires), toggle(id), redrawn() }
 */
export function createEditor(svg, app) {
  svg.innerHTML = `<defs><pattern id="grid" width="${GRID}" height="${GRID}" patternUnits="userSpaceOnUse" x="-10" y="-10"><circle cx="10" cy="10" r="1.200" stroke="none"/></pattern>${glowGradients}</defs>
    <g id="world"><rect x="-40000" y="-40000" width="80000" height="80000" fill="url(#grid)" stroke="none"/><g id="circuit"></g><g id="overlay"></g></g>`;
  const world = svg.querySelector('#world'), circuit = svg.querySelector('#circuit'), overlay = svg.querySelector('#overlay');
  const view = { x: 0, y: 0, k: 1 };
  const pointers = new Map();
  let tool = 'select', armed = null, turned = false, action = null, preview = null, space = false, pinch = null, hover = null;

  const palette = () => PALETTES[app.tone()];
  const show = () => world.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.k})`);
  const local = (event) => { const box = svg.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };
  const toWorld = ([x, y]) => [(x - view.x) / view.k / GRID, (y - view.y) / view.k / GRID]; // in grid units
  const snap = ([x, y]) => [Math.round(x), Math.round(y)];

  function draw() {
    const doc = preview || app.doc;
    circuit.innerHTML = drawCircuit(doc, palette(), { ...app.drawOptions(), selection: app.selection, wires: preview ? new Set() : app.wires, flow: app.drawOptions().flow && !preview });
    svg.querySelector('#grid circle').setAttribute('fill', palette().dots);
    app.redrawn();
  }

  function zoom(factor, [x, y]) {
    const k = Math.min(3, Math.max(0.3, view.k * factor));
    view.x = x - (x - view.x) * k / view.k; view.y = y - (y - view.y) * k / view.k; view.k = k;
    show();
  }

  function fit() {
    const b = app.doc.comps.length || app.doc.wires.length ? circuit.getBBox() : null, w = svg.clientWidth, h = svg.clientHeight;
    if (!w || !h) return;
    if (!b) { view.k = 1; view.x = Math.round(w / 2 / GRID) * GRID; view.y = Math.round(h / 2 / GRID) * GRID; show(); return; }
    // Room for the buttons at the top and bottom
    const width = b.width + 40, height = b.height + 10;
    view.k = Math.min(1.6, Math.max(0.3, Math.min(w / width, (h - 100) / height)));
    view.x = w / 2 - (b.x + b.width / 2) * view.k; view.y = h / 2 - (b.y + b.height / 2) * view.k;
    show();
  }

  // What is under the pointer
  const reach = (event) => (event.pointerType === 'mouse' ? 9 : 18) / view.k / GRID;
  function componentAt([x, y]) {
    return app.doc.comps.findLast((c) => {
      const [u, v] = c.rot % 2 ? [y - c.y, x - c.x] : [x - c.x, y - c.y];
      return Math.abs(u) < 1.9 && Math.abs(v) < 1;
    });
  }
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
  function wireAt([x, y], event) {
    const r = reach(event);
    return app.doc.wires.findIndex(([x1, y1, x2, y2]) => {
      const cx = Math.min(Math.max(x, Math.min(x1, x2)), Math.max(x1, x2)), cy = Math.min(Math.max(y, Math.min(y1, y2)), Math.max(y1, y2));
      return Math.hypot(x - cx, y - cy) < r;
    });
  }

  function ghost(at) {
    if (!armed || !at) { overlay.innerHTML = ''; return null; }
    const [x, y] = snap(at);
    let rot = armed.rot;
    if (!turned) { // lie along the wire that is under the new component
      const under = app.doc.wires.find(([x1, y1, x2, y2]) => x1 === x2 ? x1 === x && Math.min(y1, y2) < y && Math.max(y1, y2) > y : y1 === y && Math.min(x1, x2) < x && Math.max(x1, x2) > x);
      if (under) rot = under[0] === under[2] ? 1 : 0;
    }
    const comp = newComponent(app.doc, armed.type, x, y, rot);
    const bad = overlaps(app.doc, comp);
    overlay.innerHTML = `<g opacity="0.6">${drawCircuit({ comps: [comp], wires: [] }, palette(), { values: false, shorted: new Set(bad ? [comp.id] : []) })}</g>`;
    return bad ? null : comp;
  }

  function place(at) {
    const comp = ghost(at);
    if (!comp) return;
    arm(null);
    app.selection = new Set([comp.id]); app.wires = new Set();
    app.commit(normalize({ comps: [...app.doc.comps, comp], wires: app.doc.wires }));
  }

  function arm(type) {
    armed = type && { type, rot: 0 }; turned = false;
    overlay.innerHTML = '';
    cursor(armed ? 'wire' : tool === 'wire' ? 'wire' : '');
    app.toolChanged(tool, type);
  }

  const cursor = (name) => { svg.dataset.cursor = name; };

  function stop() { action = null; preview = null; overlay.innerHTML = ''; cursor(tool === 'wire' ? 'wire' : ''); }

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
    if (event.button === 1 || space) { action = { kind: 'pan', at }; cursor('drag'); event.preventDefault(); return; }
    if (armed) { action = { kind: 'place' }; ghost(p); return; }
    const comp = componentAt(p), wire = wireAt(p, event);
    if (tool === 'wire') { action = { kind: 'wire', from: terminalAt(p, event) || snap(p), at: p }; return; }
    const terminal = terminalAt(p, event);
    if (terminal) { action = { kind: 'wire', from: terminal, at: p, comp, wire }; return; }
    if (comp) {
      const more = event.shiftKey || event.ctrlKey || event.metaKey;
      const already = app.selection.has(comp.id);
      if (!already) app.select(more ? [...app.selection, comp.id] : [comp.id], more ? app.wires : []);
      action = { kind: 'move', from: p, base: app.doc, comp, remove: more && already, dx: 0, dy: 0 };
      return;
    }
    if (wire >= 0) { action = { kind: 'wire', from: snapToWire(app.doc.wires[wire], p), at: p, wire }; return; }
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
      if (event.pointerType === 'touch') return;
      const terminal = terminalAt(p, event), comp = !terminal && componentAt(p);
      if (tool === 'wire') cursor('wire');
      else cursor(terminal ? 'wire' : comp ? (comp.type === 'switch' ? 'hit' : 'move') : wireAt(p, event) >= 0 ? 'hit' : '');
      overlay.innerHTML = terminal ? ring(terminal) : '';
      return;
    }
    if (action.kind === 'pan') { view.x += at[0] - action.at[0]; view.y += at[1] - action.at[1]; action.moved ||= Math.hypot(at[0] - action.at[0], at[1] - action.at[1]) > 2; action.at = at; show(); }
    if (action.kind === 'place') ghost(p);
    if (action.kind === 'move') {
      const [dx, dy] = snap([p[0] - action.from[0], p[1] - action.from[1]]);
      if (dx === action.dx && dy === action.dy) return;
      action.dx = dx; action.dy = dy;
      const next = transform(action.base, app.selection, app.wires, (c) => ({ x: c.x + dx, y: c.y + dy }), [dx, dy]);
      if (next) { preview = next; cursor('drag'); draw(); }
    }
    if (action.kind === 'wire') {
      if (!action.moved && Math.hypot(p[0] - action.at[0], p[1] - action.at[1]) < 0.5) return;
      action.moved = true;
      const hit = terminalAt(p, event), over = hit ? -1 : wireAt(p, event);
      const to = hit || (over >= 0 ? snapToWire(app.doc.wires[over], p) : snap(p));
      if (String(to) === String(action.to)) return;
      action.to = to;
      action.path = route(app.doc, action.from, to);
      overlay.innerHTML = `<g stroke="${palette().accent}" stroke-width="3">${action.path.map(([a, b, c, d]) => `<path d="M${a * GRID} ${b * GRID}L${c * GRID} ${d * GRID}"/>`).join('')}</g>${ring(action.from)}${ring(to)}`;
    }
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
    const click = () => {
      if (done.comp) app.select([done.comp.id], []);
      else if (done.wire >= 0) app.select([], [done.wire]);
      else app.select([], []);
    };
    if (done.kind === 'place') place(p);
    if (done.kind === 'move') {
      if (result) { app.wires = new Set(); app.commit(result); }
      else if (done.remove) app.select([...app.selection].filter((id) => id !== done.comp.id), app.wires);
      else if (!done.dx && !done.dy) { if (!event.shiftKey) app.select([done.comp.id], []); if (done.comp.type === 'switch') app.toggle(done.comp.id); }
      else draw();
    }
    if (done.kind === 'wire') {
      if (!done.moved) click();
      else if (done.path?.length) { app.selection = new Set(); app.wires = new Set(); app.commit(normalize({ comps: app.doc.comps, wires: [...app.doc.wires, ...done.path] })); }
    }
    if ((done.kind === 'box' && !done.moved && !done.keep) || (done.kind === 'pan' && done.empty && !done.moved)) app.select([], []);
  }
  svg.addEventListener('pointerup', release);
  svg.addEventListener('pointercancel', release);
  svg.addEventListener('pointerleave', () => { hover = null; if (!action) overlay.innerHTML = ''; });
  svg.addEventListener('contextmenu', (event) => event.preventDefault());
  svg.addEventListener('wheel', (event) => {
    event.preventDefault();
    zoom(Math.exp(-Math.max(-60, Math.min(60, event.deltaY * (event.deltaMode ? 20 : 1))) * (event.ctrlKey ? 0.01 : 0.003)), local(event));
  }, { passive: false });

  return {
    draw, fit, arm,
    get busy() { return Boolean(action && action.kind !== 'pan' && action.kind !== 'box'); },
    get armed() { return armed?.type; },
    setTool(name) { tool = name; arm(null); },
    setSpace(on) { space = on; },
    cancel() { const had = armed || action; if (action) { stop(); draw(); } arm(null); if (!had) { if (tool === 'wire') this.setTool('select'); else app.select([], []); } },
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
