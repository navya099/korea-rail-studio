// Reproject the OSM network into signed metres along and across the driven path.
let railDB;
function railNetwork() {
  if (railDB) return railDB;
  const [nodes, rows, order] = JSON.parse(
    fflate.strFromU8(
      fflate.gunzipSync(
        Uint8Array.from(atob("@@ALIGNMENT"), (v) => v.charCodeAt(0)),
      ),
    ),
  );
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
  return (railDB = { nodes, rows, source, degree });
}
const cm = (x) => Math.round(x * 100) / 100;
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
  if (r.pattern)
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
  const links = [],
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
        (layer && ref[2] && ref[2] !== layer)
      )
        continue;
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
        if (Math.max(Math.abs(x), Math.abs(y)) < 0.09) continue;
        const prev = block.parts.at(-1);
        if (
          prev &&
          prev.chain === chain &&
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
  refineParallel(blocks, r.list);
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
  return { blocks, max, stations, junctions: seen.size };
}
function adjacent(x, y, z, end, slab) {
  const panel = (l, r, h, H) => [
    [cm(x + l), h, cm(z)],
    [cm(x + r), H, cm(z)],
    [cm(y + r), H, cm(end)],
    [cm(y + l), h, cm(end)],
  ];
  let mesh = face(
    panel(-1.65, 1.65, -0.204, -0.204),
    white,
    slab ? "adjConcrete" : "adjTrack",
    1,
    cm((end - z) / 2.5),
  );
  for (const s of [-1, 1]) {
    mesh += face(
      panel(s * 1.65, s * 2, -0.204, -0.51),
      slab ? grey : white,
      slab ? "" : "ballast",
      0.15,
      cm((end - z) / 2.5),
    );
    const a = s * 0.754;
    mesh += face(panel(a - 0.038, a + 0.038, -0.004, -0.004), "202,210,214");
    for (const q of [-1, 1])
      mesh += face(
        panel(a + q * 0.038, a + q * 0.049, -0.004, -0.204),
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
            [p.rail, p.x, 0, slab ? 3 : 2].join(";"),
        );
        if (!p.more) add(s + 25, ".RailEnd " + [p.rail, p.y, 0].join(";"));
      } else mesh += adjacent(p.x, p.y, p.s - s, p.end - s, slab);
    }
    for (const p of b.joins) {
      joints.push([cm(p.s), cm(p.x), p.id].join(","));
      const z = p.s - s;
      if (!opt.lite) mesh += switchwork(p, p.link, z);
      // Static switch motor, tie bar, and check rails at the shared node.
      mesh +=
        box(p.x - 1.3, -0.14, z - 0.075, 2.6, 0.06, 0.15, dark) +
        box(p.x + 1.08, -0.18, z - 0.34, 0.43, 0.26, 0.68, grey) +
        box(p.x + 1.1, 0.08, z - 0.22, 0.39, 0.03, 0.22, gold);
      for (const q of [-1, 1])
        mesh += box(
          p.x + q * 0.625 - 0.026,
          -0.12,
          z - 1.65,
          0.052,
          0.108,
          3.3,
          "120,111,97",
        );
    }
    if (mesh)
      place(
        s,
        object("junction" + k, () => mesh),
      );
  }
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
    }
    for (const p of b.parts)
      line(p.s, p.x, p.end, p.y, p.row[3] ? "#b6a5ee" : "#c2d5dd", 2.5);
    for (const p of b.joins) {
      ctx.beginPath();
      ctx.arc(X(p.s), Y(p.x), 5.5, 0, 7);
      ctx.fillStyle = "#ffbf65";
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

// Tapered blades and crossing nose aligned with the diverging rail.
function switchwork(p, l, z) {
  const dir = l.a.id === p.id ? 1 : -1,
    slope = l.slope * dir,
    hand = Math.sign(slope);
  if (Math.abs(slope) < 0.012 || Math.abs(slope) > 0.35) return "";
  // Trace the measured diverging track through intermediate survey vertices.
  const x = p.x,
    toe = x + hand * 0.754;
  let segment = l,
    reach;
  while (segment) {
    const near = dir > 0 ? segment.a : segment.b,
      far = dir > 0 ? segment.b : segment.a;
    if ((near.s - p.s) * dir > 52) break;
    if ((far.x - x) * hand >= 1.508 && segment.slope) {
      reach =
        (near.s + (x + hand * 1.508 - near.x) / segment.slope - p.s) * dir;
      break;
    }
    segment = dir > 0 ? segment.next : segment.prev;
  }
  let mesh = "";
  function blade(a, b, u, v, w, h) {
    const q = (t, y, d) => [t, d, z + dir * y];
    const A = q(a - w, u, 0.006),
      B = q(a + w, u, 0.006),
      C = q(b + h, v, 0.006),
      D = q(b - h, v, 0.006);
    mesh +=
      quads([[A, B, C, D]], "193,188,173") +
      quads(
        [
          [A, D, q(b - h, v, -0.117), q(a - w, u, -0.117)],
          [B, C, q(b + h, v, -0.117), q(a + w, u, -0.117)],
        ],
        "99,79,63",
      );
  }
  const len = Math.min(6, 0.46 / Math.abs(slope));
  for (const side of [-1, 1]) {
    const start = x + side * 0.692;
    blade(start, start + slope * len * 0.54, 0, len, 0.006, 0.035);
  }
  for (let i = 0; i < 5; i++)
    mesh += box(
      x - 1.09,
      -0.169,
      z + dir * (i * 0.61),
      2.18,
      0.042,
      0.215,
      "75,70,62",
    );
  mesh += box(x + 1.13, 0.11, z - 0.19, 0.31, 0.037, 0.15, dark);
  for (const d of [-0.24, 0.22])
    mesh += box(x + 1.14, 0.08, z + d, 0.31, 0.035, 0.035, dark);
  if (reach > 3 && reach < 52) {
    const angle = dir * segment.slope;
    for (const k of [0, angle]) {
      blade(toe, toe + k * 1.85, reach, reach + 1.85, 0.007, 0.037);
      const edge = toe + (k ? 1 : -1) * hand * 0.102;
      blade(edge - k * 1.9, edge, reach - 1.9, reach, 0.035, 0.035);
      const guard = k ? toe + hand * 1.38 : x - hand * 0.63;
      blade(
        guard - k * 1.8,
        guard + k * 1.8,
        reach - 1.8,
        reach + 1.8,
        0.034,
        0.034,
      );
      for (const d of [-1, 1])
        blade(
          guard + d * k * 1.8,
          guard + d * k * 2.22 + (k ? -1 : 1) * hand * 0.1,
          reach + d * 1.8,
          reach + d * 2.22,
          0.034,
          0.034,
        );
    }
    for (let i = -3; i <= 3; i++)
      mesh += box(
        x - 1.43 + Math.min(0, 1.55 * hand),
        -0.195,
        z + dir * (reach + i * 0.58),
        4.41,
        0.045,
        0.19,
        "99,89,80",
      );
  }
  return mesh;
}
