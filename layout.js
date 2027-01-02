// Reproject the OSM network into signed metres along and across the driven path.
let railDB;
function railNetwork() {
  if (railDB?.simulation21 === simulation21) return railDB;
  const [nodes, rows, order] = JSON.parse(
    fflate.strFromU8(
      fflate.gunzipSync(
        Uint8Array.from(atob("@@ALIGNMENT"), (v) => v.charCodeAt(0)),
      ),
    ),
  );
  if (simulation21) {
    const index = new Map(nodes.map((p, i) => [p.slice(0, 2).join(), i]));
    for (const w of ways.slice(order.length)) {
      if (!w.construction) continue;
      const ids = w[3].map((id) => {
        const p = points[id].slice(0, 2),
          key = p.join();
        if (!index.has(key)) {
          index.set(key, nodes.length);
          nodes.push(p);
        }
        return index.get(key);
      });
      order.push(rows.length);
      rows.push([w.construction, w[1], "", "", "contact_line", ids]);
    }
  }
  const source = new Map(),
    degree = new Uint16Array(nodes.length);
  order.forEach((id, i) => source.set(ways[i], rows[id]));
  for (const row of rows) {
    const ids = row[5];
    for (let j = 1; j < ids.length; j++) {
      degree[ids[j - 1]]++;
      degree[ids[j]]++;
    }
  }
  return (railDB = { simulation21, nodes, rows, source, degree });
}
const cm = (x) => Math.round(x * 100) / 100;
// A sparsely mapped tunnel may put the second track through the running
// line and back. Interpolate only between same-side double-track anchors.
// Do not infer a side through switches, missing links or a change of way.
function tunnelPairs23(blocks) {
  const fixes = [];
  let run = [];
  function flush() {
    for (let i = 0; i < run.length;) {
      const a = run[i].x;
      if (Math.abs(a) < 4 || Math.abs(a) > 7 || Math.abs(run[i].y) >= 4) {
        i++;
        continue;
      }
      let j = i;
      while (j < run.length && Math.sign(a) * run[j].y < 4) j++;
      if (j >= run.length) break;
      const b = run[j].y,
        start = run[i].s,
        end = run[j].end;
      const slice = run.slice(i, j + 1);
      if (
        Math.abs(b) <= 7 &&
        end - start <= 4000 &&
        slice.some((p) => Math.abs(p.y) < 3.2) &&
        slice.every(
          (p) =>
            Math.abs(p.y - p.x) <= 0.04 * (p.end - p.s) + 0.02 &&
            Math.abs(p.y) < 7,
        )
      ) {
        const interpolate = (s) =>
          cm(a + ((b - a) * (s - start)) / (end - start));
        for (const p of slice) {
          fixes.push([
            p.s,
            p.end,
            p.row[0],
            p.x,
            p.y,
            interpolate(p.s),
            interpolate(p.end),
          ]);
          p.x = interpolate(p.s);
          p.y = interpolate(p.end);
        }
      }
      i = j + 1;
    }
    run = [];
  }
  for (const block of blocks) {
    const p = block.parts[0],
      prev = run.at(-1);
    if (
      block.joins.length ||
      block.parts.length !== 1 ||
      p.row[1] !== 1 ||
      p.extension
    ) {
      flush();
      continue;
    }
    if (
      prev &&
      (prev.chain !== p.chain ||
        prev.row[0] !== p.row[0] ||
        Math.abs(prev.end - p.s) > 0.05 ||
        Math.abs(prev.y - p.x) > 0.05)
    )
      flush();
    run.push(p);
  }
  flush();
  return fixes;
}

function buildLayout(r, width, service = true) {
  const { nodes, rows, source, degree } = railNetwork();
  const axis = new Map(),
    used = new Set(),
    cache = new Map(),
    byPoint = new Map();
  const edge = (a, b) => Math.min(a, b) * nodes.length + Math.max(a, b);
  let pos = 0;
  for (const [a, b, w, d] of r.seq) {
    const ids = source.get(w)[5];
    if (!byPoint.has(w)) {
      const m = new Map();
      w[3].forEach((id, k) => m.set(points[id], ids[k]));
      byPoint.set(w, m);
    }
    const u = byPoint.get(w).get(a),
      v = byPoint.get(w).get(b);
    axis.set(u, pos);
    pos += d;
    axis.set(v, pos);
    used.add(edge(u, v));
  }
  const n = r.path.length,
    blocks = Array.from({ length: n + 22 }, () => ({
      parts: [],
      left: 0,
      right: 0,
      joins: [],
      tracks: [],
    }));
  function project(id) {
    if (cache.has(id)) return cache.get(id);
    const p = nodes[id],
      o = r.nearest(p, width + 175);
    if (!o) return null;
    const a = o.angle,
      ex = dx(o.p, p),
      ey = dy(o.p, p);
    const s = axis.has(id)
      ? axis.get(id)
      : o.s + ex * Math.sin(a) + ey * Math.cos(a);
    const x = axis.has(id) ? 0 : ex * Math.cos(a) - ey * Math.sin(a);
    const q = { id, x, s: s + 250 };
    cache.set(id, q);
    return q;
  }
  // Do not draw the continuation of the driven rail over the padded station lead.
  const tail = new Set();
  {
    for (const row of rows) {
      const ids = row[5];
      for (const [index, id] of ids.entries())
        if (axis.get(id) === 0 || axis.get(id) === pos) {
          for (const step of [-1, 1]) {
            for (let k = index; ids[k + step] != null; k += step) {
              const target = ids[k + step];
              if (axis.has(target)) break;
              const q = project(target);
              if (!q || (axis.get(id) === 0 ? q.s >= 250 : q.s <= pos + 250))
                break;
              tail.add(edge(ids[k], target));
              if (degree[target] > 2) break;
            }
          }
        }
    }
  }
  const crossings21 = [],
    links = [],
    starts = new Map(),
    ends = new Map();
  for (const row of rows) {
    const [way, type, layer, kind, power, ids] = row;
    if (!service && ["siding", "yard", "spur"].includes(kind)) continue;
    for (let j = 1; j < ids.length; j++) {
      const u = ids[j - 1],
        v = ids[j];
      if (used.has(edge(u, v)) || tail.has(edge(u, v))) continue;
      let a = project(u),
        b = project(v);
      if (!a || !b) continue;
      if (b.s < a.s) [a, b] = [b, a];
      const dz = b.s - a.s,
        span = b.x - a.x;
      if (
        dz < 0.1 ||
        Math.abs(span) > dz * 0.75 ||
        (Math.min(Math.abs(a.x), Math.abs(b.x)) > width && a.x * b.x > 0)
      )
        continue;
      if (Math.abs(dz - dist(nodes[u], nodes[v])) > Math.max(8, dz * 0.4))
        continue;
      const o =
          r.path[clamp(Math.round(((a.s + b.s) / 2 - 250) / 25), 0, n - 1)],
        ref = source.get(o.w);
      if (
        (ref[1] === 1) !== (type === 1) ||
        (ref[1] === 1 && ref[0] !== way && Math.abs(a.x) > 16) ||
        // Layer changes at a viaduct turnout can precede the shared node.
        // Only admit the directly connected, shallow approach to the axis.
        (layer &&
          ref[2] &&
          ref[2] !== layer &&
          !(
            type === 2 &&
            ref[1] === 2 &&
            dz <= 400 &&
            Math.abs(span) <= 0.12 * dz &&
            [u, v].some((id) => axis.has(id) && degree[id] >= 3)
          ))
      )
        continue;
      // An unconnected bridge crossing cannot be rendered as an at-grade rail.
      // Follow the layer of the driven edge at the actual intersection.
      if (a.x * b.x < 0 && !axis.has(u) && !axis.has(v)) {
        const at = a.s - (dz * a.x) / span;
        const main = source.get(
          r.path[clamp(Math.round((at - 250) / 25), 0, n - 1)].w,
        );
        if (main[1] !== type || Number(main[2]) !== Number(layer)) {
          const grade =
            (Number(layer) || Number(type === 2)) -
            (Number(main[2]) || Number(main[1] === 2));
          if (
            grade &&
            Math.abs(span / dz) > 0.06 &&
            at >= 250 &&
            at < pos + 250
          )
            crossings21.push({
              at,
              way,
              angle: Math.atan2(span, dz),
              height: Math.sign(grade) * 8.2,
            });
          continue;
        }
      }
      if (type !== ref[1] && Math.abs((a.x + b.x) / 2) > 12) continue;
      const l = { a, b, row, slope: span / dz };
      links.push(l);
      for (const [m, k] of [
        [starts, a.id],
        [ends, b.id],
      ]) {
        if (!m.has(k)) m.set(k, []);
        m.get(k).push(l);
      }
    }
  }
  // Match the straightest through paths at each shared node.
  for (const [id, incoming] of ends) {
    if (!starts.has(id) || axis.has(id)) continue;
    const candidates = incoming.flatMap((l) =>
      starts.get(id).map((q) => [Math.abs(l.slope - q.slope), l, q]),
    );
    for (const [, l, q] of candidates.sort((a, b) => a[0] - b[0]))
      if (!l.next && !q.prev) {
        l.next = q;
        q.prev = l;
      }
  }
  let serial = 0;
  const seen = new Set();
  for (const first of links) {
    if (first.prev) continue;
    const chain = ++serial;
    for (let l = first; l; l = l.next) {
      l.chain = chain;
      const { a, b, row, slope } = l;
      const clip1 = slope ? a.s + (-width - a.x) / slope : -Infinity;
      const clip2 = slope ? a.s + (width - a.x) / slope : Infinity;
      const from = Math.max(0, a.s, Math.min(clip1, clip2)),
        to = Math.min(blocks.length * 25, b.s, Math.max(clip1, clip2));
      if (to <= from) continue;
      for (let k = Math.floor(from / 25); k < Math.ceil(to / 25); k++) {
        const block = blocks[k],
          s = Math.max(from, k * 25),
          end = Math.min(to, k * 25 + 25);
        if (end - s < 0.02) continue;
        const ref = source.get(r.path[clamp(k - 10, 0, n - 1)].w);
        if ((ref[1] === 1) !== (row[1] === 1)) continue;
        const x = cm(a.x + (s - a.s) * slope),
          y = cm(a.x + (end - a.s) * slope);
        // Preserve both legs at a mapped junction, including a short toe.
        if (
          Math.max(Math.abs(x), Math.abs(y)) < 0.09 &&
          degree[a.id] < 3 &&
          degree[b.id] < 3
        )
          continue;
        const prev = block.parts.at(-1);
        if (
          prev &&
          prev.chain === chain &&
          degree[a.id] < 3 &&
          Math.abs(prev.end - s) < 0.03 &&
          Math.abs(prev.y - x) < 0.05
        ) {
          prev.end = end;
          prev.y = y;
        } else block.parts.push({ chain, s, end, x, y, row });
      }
      for (const p of [a, b]) {
        if (p.s < from || p.s > to || degree[p.id] < 3 || seen.has(p.id))
          continue;
        seen.add(p.id);
        const block = blocks[Math.floor(p.s / 25)];
        if (block) block.joins.push({ ...p, link: l });
      }
    }
  }
  // The first and last station can extend beyond the selected route endpoints.
  for (const [anchor, step] of [
    [10, -1],
    [n + 9, 1],
  ]) {
    const seed = blocks[anchor].parts.filter(
      (p) =>
        Math.abs(step < 0 ? p.x : p.y) > 2.8 &&
        Math.abs(
          (step < 0 ? p.s : p.end) - (anchor + (step > 0 ? 1 : 0)) * 25,
        ) < 0.1,
    );
    for (let k = anchor + step; blocks[k]; k += step) {
      for (const p of seed) {
        const x = step < 0 ? p.x : p.y;
        if (
          !blocks[k].parts.some(
            (v) => v.chain === p.chain || Math.abs(v.x - x) < 3,
          )
        )
          blocks[k].parts.push({
            ...p,
            x,
            y: x,
            s: k * 25,
            end: k * 25 + 25,
            extension: true,
          });
      }
    }
  }
  const fixes23 = tunnelPairs23(blocks);
  refineParallel(blocks, r.list);
  const adjustments26 =
    typeof parallel26 === "function" ? parallel26(blocks, r.list) : [];
  const changes29 = r.trace25?.multi ? restore29(r, blocks, width) : [];
  const turnouts = mapTurnouts(blocks, starts, ends, axis, degree);
  let active = new Map(),
    max = 0;
  for (const [i, b] of blocks.entries()) {
    const next = new Map(),
      occupied = new Set([...active.values()].map((p) => p.rail));
    for (const p of b.parts) {
      b.left = Math.min(b.left, p.x, p.y);
      b.right = Math.max(b.right, p.x, p.y);
      if (
        Math.abs(p.s - i * 25) > 0.03 ||
        Math.abs(p.end - (i + 1) * 25) > 0.03
      )
        continue;
      const prev = active.get(p.chain);
      if (prev && Math.abs(prev.y - p.x) < 0.1) {
        p.rail = prev.rail;
        p.cont = true;
        prev.more = true;
      } else {
        let id = 1;
        while (occupied.has(id)) id++;
        p.rail = id;
        occupied.add(id);
      }
      next.set(p.chain, p);
      b.tracks.push(p);
    }
    active = next;
    max = Math.max(max, b.tracks.length + 1);
  }
  const stations = r.list.map((t) => {
    let left = Infinity,
      right = Infinity;
    for (const [i, b] of blocks.entries()) {
      if (i * 25 < t.s + 80 || i * 25 >= t.s + 280) continue;
      for (const p of b.parts) {
        if (Math.min(p.x, p.y) < 0) left = Math.min(left, -Math.max(p.x, p.y));
        if (Math.max(p.x, p.y) > 0) right = Math.min(right, Math.min(p.x, p.y));
      }
    }
    const side =
      left >= 8.8
        ? -1
        : right >= 8.8
          ? 1
          : left >= 5.8
            ? -1
            : right >= 5.8
              ? 1
              : 0;
    return {
      side,
      narrow: side !== 0 && (side < 0 ? left : right) < 8.8,
      left,
      right,
    };
  });
  return {
    changes29,
    adjustments26,
    fixes23,
    crossings21,
    blocks,
    max,
    stations,
    turnouts,
    junctions: seen.size,
  };
}
function adjacent(x, y, z, end, slab) {
  const panel = (l, r, h, H) => [
    [+(x + l).toFixed(5), h, cm(z)],
    [+(x + r).toFixed(5), H, cm(z)],
    [+(y + r).toFixed(5), H, cm(end)],
    [+(y + l).toFixed(5), h, cm(end)],
  ];
  let mesh = face(
    panel(-1.65, 1.65, -0.204, -0.204),
    slab ? white : "143,135,132",
    slab ? "adjConcrete" : "gravel_floor_02",
    slab ? 1 : 2,
    cm((end - z) / (slab ? 2.5 : 1.667)),
  );
  if (!slab && end > z) {
    const ties = [[], []];
    const edge = (a, b) => cm(x + ((y - x) * (a - z)) / (end - z) + b);
    for (let j = 0; j < 40; j++) {
      const a = j * 0.625 + 0.1825,
        b = a + 0.26;
      if (a < z || b > end) continue;
      ties[j % 2].push([
        [edge(a, -1.25), -0.175, a],
        [edge(a, 1.25), -0.175, a],
        [edge(b, 1.25), -0.175, b],
        [edge(b, -1.25), -0.175, b],
      ]);
    }
    ties.forEach((v, i) => {
      if (v.length) mesh += quads(v, i ? "146,143,133" : "155,153,148");
    });
  }
  for (const s of [-1, 1]) {
    mesh += face(
      panel(s * 1.65, s * 2, -0.204, -0.51),
      slab ? grey : "159,154,152",
      slab ? "" : "gravel_floor_02",
      0.15,
      cm((end - z) / 2.5),
    );
    const a = s * 0.754;
    mesh += face(panel(a - 0.0365, a + 0.0365, -0.004, -0.004), "202,210,214");
    for (const q of [-1, 1])
      mesh += face(
        panel(a + q * 0.0365, a + q * 0.049, -0.004, -0.204),
        "113,78,57",
      );
  }
  return mesh;
}
function frameObject(left, right, tunnel, bridge) {
  let m = "";
  if (tunnel) {
    m +=
      box(left - 0.3, -0.6, 0, 0.3, 7, 25, dark) +
      box(right, -0.6, 0, 0.3, 7, 25, dark) +
      box(left - 0.3, 6.4, 0, right - left + 0.6, 0.3, 25, "41,46,52") +
      box(left, -0.52, 0, right - left, 0.05, 25, dark);
    for (const x of [left, right - 0.12])
      m +=
        box(x, 3.9, 1, 0.12, 0.16, 5, white) +
        box(x, 2, 0, 0.12, 0.18, 25, "25,115,95");
  } else if (bridge) {
    m += box(left, -1, 0, right - left, 0.52, 25, grey);
    for (const x of [left, right - 0.18])
      m += box(x, -0.5, 0, 0.18, 1.1, 25, grey);
    for (let x = left + 2; x < right - 1; x += 9)
      m += box(x - 1, -10, 9, 2, 9, 3, grey);
  }
  return m;
}
function gantry(l, h, mid) {
  let m = "";
  const stops = [l, ...mid, h];
  for (const x of stops)
    m +=
      box(x - 0.32, -0.5, -0.3, 0.64, 0.72, 0.6, grey) +
      box(x - 0.14, 0.22, -0.14, 0.28, 7.94, 0.28, grey) +
      box(x - 0.15, 0.6, -0.15, 0.3, 0.52, 0.3, gold) +
      box(x - 0.155, 0.8, -0.155, 0.31, 0.18, 0.31, dark);
  for (const x of stops) {
    m += box(x - 0.24, 0.22, -0.23, 0.48, 0.055, 0.46, dark);
    for (const a of [-0.19, 0.19])
      for (const b of [-0.18, 0.18])
        m += box(x + a - 0.023, 0.275, b - 0.023, 0.046, 0.064, 0.046, grey);
  }
  for (const y of [7.16, 8.02]) m += box(l, y, -0.1, h - l, 0.14, 0.2, grey);
  const n = Math.ceil((h - l) / 1.6);
  for (let j = 0; j < n; j++)
    m += beam(
      l + (j * (h - l)) / n,
      7.2 + (j % 2) * 0.86,
      l + ((j + 1) * (h - l)) / n,
      8.06 - (j % 2) * 0.86,
      0,
      0.07,
      0.085,
      grey,
    );
  return m;
}
function railhanger(phase, lite) {
  const t = phase === 0 ? 0.2 : -0.2;
  let m =
    box(t - 0.04, 6.4, -0.045, 0.08, 0.84, 0.09, grey) +
    box(-1, 5.65, -0.045, 0.07, 1.6, 0.09, grey) +
    beam(-0.96, 5.69, t, 5.2, 0, 0.045, 0.04, dark);
  for (let i = 0; i < 5; i++)
    m += box(t - 0.12, 6.6 + i * 0.09, -0.12, 0.24, 0.035, 0.24, "95,131,125");
  if (!lite) {
    m +=
      beam(-0.98, 6.9, t + 0.36, 6.42, 0, 0.067, 0.065, grey) +
      beam(-0.98, 5.76, t + 0.36, 6.42, 0, 0.057, 0.06, grey) +
      beam(-0.97, 5.72, t - 0.24, 5.72, 0, 0.048, 0.05, grey) +
      box(t - 0.07, 5.18, -0.07, 0.14, 0.085, 0.14, "102,81,58");
    for (let j = 0; j < 5; j++)
      m += box(-0.8 + j * 0.067, 5.62, -0.095, 0.028, 0.19, 0.19, "79,118,107");
  }
  return m;
}
function emitLayout(layout, opt, add, object, place, write, r) {
  const report = [
    "route_m,chain,rail_index,osm_way,service,start_x_m,end_x_m,length_m,extrapolated",
  ];
  write(
    "tunnel-pairs.csv",
    [
      "viewer_start_m,viewer_end_m,way,old_x,old_end_x,estimated_x,estimated_end_x",
      ...layout.fixes23.map((r) => r.join(",")),
    ].join("\r\n"),
  );
  write("turnouts.csv", turnoutReport(layout.turnouts));
  write(
    "Railway/Object/" + opt.code + "/foundation.csv",
    face(
      [
        [-1.5, -0.265, 0],
        [1.5, -0.265, 0],
        [1.5, -0.265, 25],
        [-1.5, -0.265, 25],
      ],
      "143,135,132",
      "gravel_floor_02",
      2,
      15,
    ),
  );
  const joints = ["route_m,lateral_m,osm_node_index"];
  write(
    "Railway/Object/" + opt.code + "/adjacent.csv",
    adjacent(0, 0, 0, 25, false),
  );
  write(
    "Railway/Object/" + opt.code + "/adjSlab.csv",
    adjacent(0, 0, 0, 25, true),
  );
  for (const [k, b] of layout.blocks.entries()) {
    const s = k * 25,
      type = r.path[clamp(k - 10, 0, r.path.length - 1)].w[1],
      slab = opt.bed === "slab" || (opt.bed === "auto" && type === 1);
    let mesh = "";
    for (const p of b.parts) {
      report.push(
        [
          cm(p.s),
          p.chain,
          p.rail || "",
          p.row[0],
          p.row[3],
          p.x,
          p.y,
          cm(p.end - p.s),
          +!!p.extension,
        ].join(","),
      );
      if (p.rail) {
        add(
          s,
          (p.cont ? ".Rail " : ".RailStart ") +
            [p.rail, p.x, 0, p.switches ? 4 : slab ? 3 : 2].join(";"),
        );
        if (!p.more) add(s + 25, ".RailEnd " + [p.rail, p.y, 0].join(";"));
      }
      if (p.switches) mesh += pointwork(p, s, slab, opt.lite);
      else if (!p.rail) mesh += adjacent(p.x, p.y, p.s - s, p.end - s, slab);
    }
    for (const p of b.joins) {
      joints.push([cm(p.s), cm(p.x), p.id].join(","));
    }
    if (mesh)
      place(
        s,
        object("junction" + k, () => mesh),
      );
  }
  for (const [i, c] of layout.crossings21.entries()) {
    const base = Math.floor(c.at / 25) * 25;
    place(
      base,
      object("overpass21_" + i, () => gradeMesh21(c, base)),
    );
  }
  write(
    "crossings.csv",
    [
      "viewer_m,osm_way,estimated_height_m,angle_deg",
      ...layout.crossings21.map((c) =>
        [cm(c.at), c.way, c.height, cm((c.angle * 180) / Math.PI)].join(","),
      ),
    ].join("\r\n"),
  );
  write("alignment.csv", report.join("\r\n"));
  write("junctions.csv", joints.join("\r\n"));
  write(
    "platforms.csv",
    [
      "name,route_m,side,model,count,stop_m",
      ...layout.stations.map((t, j) =>
        [
          r.list[j].name,
          250 + r.list[j].s,
          t.side,
          t.model,
          t.count,
          t.at,
        ].join(","),
      ),
    ].join("\r\n"),
  );
}
function layoutPreview(r) {
  const el = document.getElementById("trackCanvas"),
    ctx = el.getContext("2d"),
    layout = r.layout;
  if (!layout) return;
  const at = Number(document.getElementById("trackAt").value),
    k = Math.floor(at / 25);
  ctx.fillStyle = "#102c41";
  ctx.fillRect(0, 0, el.width, el.height);
  nearbyRoads(r, at);
  const X = (s) => 720 + (s - at) * 2.25,
    Y = (x) => 180 + (x * 163) / layout.width;
  ctx.strokeStyle = "#234359";
  ctx.lineWidth = 1;
  for (let j = -6; j <= 6; j++) {
    ctx.beginPath();
    ctx.moveTo(X(at + 50 * j), 0);
    ctx.lineTo(X(at + 50 * j), 360);
    ctx.stroke();
  }
  function line(a, x, b, y, color, w) {
    ctx.beginPath();
    ctx.moveTo(X(a), Y(x));
    ctx.lineTo(X(b), Y(y));
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  line(0, 0, layout.blocks.length * 25, 0, "#56e2c3", 5);
  for (const b of layout.blocks.slice(Math.max(0, k - 14), k + 15)) {
    for (const p of b.pads) {
      ctx.fillStyle = p.source === "estimate" ? "#bb9264" : "#f1d47c";
      ctx.beginPath();
      ctx.moveTo(X(p.s), Y(p.a));
      ctx.lineTo(X(p.s), Y(p.b));
      ctx.lineTo(X(p.end), Y(p.d));
      ctx.lineTo(X(p.end), Y(p.c));
      ctx.fill();
      if (p.inset31)
        line(p.s, (p.a + p.b) / 2, p.end, (p.c + p.d) / 2, "#147c99", 2);
    }
    for (const p of b.parts)
      line(p.s, p.x, p.end, p.y, p.row[3] ? "#b6a5ee" : "#c2d5dd", 2.5);
    for (const p of b.joins) {
      ctx.beginPath();
      ctx.arc(X(p.s), Y(p.x), 5.5, 0, 7);
      ctx.fillStyle = p.turnout ? "#ffbf65" : "#7693a2";
      ctx.fill();
    }
  }
  line(at, -layout.width, at, layout.width, "#ffffff88", 2);
  const b = layout.blocks[k];
  document.getElementById("trackStatus").textContent =
    at.toLocaleString() +
    " m · " +
    (1 + b.parts.filter((p) => p.s <= at && p.end > at).length) +
    "선 · 진행 방향 →";
  if (k >= 10 && k < r.path.length + 10) {
    const section = compare30(r, k - 10);
    document.getElementById("trackStatus").textContent +=
      " · 좌우 25 m 생성 " +
      section.rails.length +
      "선" +
      (r.trace25?.multi
        ? " / 영상 후보 " + section.seen + " / 일치 " + section.matched
        : "");
  }
  if (b.pads.length)
    document.getElementById("trackStatus").textContent +=
      " · 승강장 " +
      b.pads.length +
      "면 · Z19 지붕 폭 반영 " +
      b.pads.filter((p) => p.inset31).length +
      "면";
  const near = layout.turnouts.filter((t) => Math.abs(t.s - at) <= 300);
  if (near.length) {
    const t = near.sort((a, b) => Math.abs(a.s - at) - Math.abs(b.s - at))[0];
    document.getElementById("trackStatus").textContent +=
      " · ±300 m 분기기 " +
      near.length +
      "개 · 최근접 " +
      Math.round(t.s) +
      " m " +
      (t.hand * t.dir > 0 ? "우" : "좌") +
      t.number +
      "번 추정";
  }
}
// Separate decks on parallel bridges; the interval includes both block ends.
function deckRanges(block, platformSide) {
  const sections = [
    [0, 0],
    ...block.parts.map((p) => [Math.min(p.x, p.y), Math.max(p.x, p.y)]),
    ...block.pads.map((p) => [Math.min(p.a, p.c), Math.max(p.b, p.d)]),
  ];
  if (platformSide)
    sections.push([
      Math.min(0, platformSide * 5),
      Math.max(0, platformSide * 5),
    ]);
  sections.sort((a, b) => a[0] - b[0]);
  const groups = [];
  for (const [x, y] of sections) {
    const l = Math.floor(x - 3.3),
      h = Math.ceil(y + 3.3),
      last = groups.at(-1);
    if (last && last[1] + 2 >= l) last[1] = Math.max(last[1], h);
    else groups.push([l, h]);
  }
  return groups;
}
// Local tangent frame. The lower crossing uses the driven line's existing deck.
function gradeMesh21(c, base) {
  const sin = Math.sin(c.angle),
    cos = Math.cos(c.angle);
  const pt = (s, x, h) => [
    s * sin + x * cos,
    c.height + h,
    c.at - base + s * cos - x * sin,
  ];
  const panels = [];
  function bar(a, b, l, r, y, h, color) {
    const A = pt(a, l, y),
      B = pt(a, r, y),
      C = pt(b, r, y),
      D = pt(b, l, y);
    const E = pt(a, l, h),
      F = pt(a, r, h),
      G = pt(b, r, h),
      H = pt(b, l, h);
    panels.push(
      quads(
        [
          [A, B, C, D],
          [E, F, G, H],
          [A, B, F, E],
          [B, C, G, F],
          [C, D, H, G],
          [D, A, E, H],
        ],
        color,
      ),
    );
  }
  const len = Math.min(140, 32 / Math.abs(sin));
  bar(-len, len, -2.35, 2.35, -0.63, -0.23, "128,126,119");
  for (let j = -Math.floor(len / 0.625); j <= len / 0.625; j++) {
    bar(
      j * 0.625 - 0.12,
      j * 0.625 + 0.12,
      -1.24,
      1.24,
      -0.23,
      -0.14,
      "175,170,162",
    );
  }
  for (const side of [-1, 1]) {
    bar(
      -len,
      len,
      0.754 * side - 0.037,
      0.754 * side + 0.037,
      -0.14,
      0,
      "174,165,151",
    );
    if (c.height > 0) {
      bar(
        -len,
        len,
        side * 2.22 - 0.11,
        side * 2.22 + 0.11,
        -0.4,
        0.45,
        "172,177,177",
      );
      bar(
        -len,
        len,
        side * 1.24 - 0.38,
        side * 1.24 + 0.38,
        -1.44,
        -0.61,
        "144,150,151",
      );
    }
  }
  if (c.height > 0)
    for (let j = 14; j < len; j += 28)
      for (const s of [-j, j]) {
        if (Math.abs(s * sin) < 10) continue;
        bar(s - 0.85, s + 0.85, -1, 1, -10, -1.7, "167,169,164");
        bar(s - 1, s + 1, -2, 2, -1.89, -1.4, "157,159,155");
      }
  return panels.join("");
}
