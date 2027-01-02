// Project each footprint in one station tangent frame so a curved approach
// cannot fold the walls. Distances are relative to the route's leading buffer.
let stationShells;
const bujeon31 = [
  "Bujeon",
  "BUJEON STATION",
  "#184e74",
  "#cf7562",
  "158,79,66",
];
const hallStyle = {
  165267655: bujeon31,
  569354395: bujeon31,
  812804112: ["Donghae", "DONGHAE STATION", "#184365", "#65cbd5", "38,104,145"],
  1374128945: [
    "Samcheok",
    "SAMCHEOK STATION",
    "#285755",
    "#99c7b8",
    "59,114,115",
  ],
  "-7307085": ["Seoul", "SEOUL STATION", "#075694", "#75c1e6", "19,100,164"],
  210309806: ["Yongsan", "YONGSAN STATION", "#133960", "#65beb4", "26,125,138"],
  330258689: [
    "Cheongnyangni",
    "CHEONGNYANGNI",
    "#443534",
    "#cfac78",
    "171,121,72",
  ],
};
const defaultHall = ["Standard", "", "#103964", "#68b1dc", "34,94,142"];
function hallSections(poly, z) {
  const hits = [];
  for (let i = 1; i < poly.length; i++) {
    const [a, b] = poly[i - 1],
      [c, d] = poly[i];
    if (b > z !== d > z) hits.push(a + ((z - b) * (c - a)) / (d - b));
  }
  hits.sort((a, b) => a - b);
  const spans = [];
  for (let i = 1; i < hits.length; i += 2) spans.push([hits[i - 1], hits[i]]);
  return spans;
}
function stationFootprints(r, layout) {
  stationShells ??= JSON.parse(
    fflate.strFromU8(
      fflate.gunzipSync(
        Uint8Array.from(atob("@@HALLS"), (c) => c.charCodeAt(0)),
      ),
    ),
  );
  const halls = [];
  for (const [id, name, height, levels, pts] of stationShells) {
    const center = [0, 1].map(
      (i) => pts.reduce((v, p) => v + p[i], 0) / pts.length,
    );
    const near = r.nearest(center, 350);
    if (!near || near.w[1] === 1) continue;
    const j = r.list.reduce(
      (best, t, i) =>
        Math.abs(t.s - near.s) < Math.abs(r.list[best].s - near.s) ? i : best,
      0,
    );
    const station = r.list[j];
    if (Math.abs(station.s - near.s) > 320) continue;
    const o = r.path[clamp(Math.round(station.s / 25), 0, r.path.length - 1)];
    if (o.w[1] === 1) continue;
    const sin = Math.sin(o.angle),
      cos = Math.cos(o.angle),
      origin = o.s + 250;
    const poly = pts.map((v) => {
      const x = dx(o.p, v),
        y = dy(o.p, v);
      return [cm(x * cos - y * sin), cm(x * sin + y * cos)];
    });
    const xs = poly.map((p) => p[0]),
      zs = poly.map((p) => p[1]);
    const l = Math.min(...xs),
      h = Math.max(...xs),
      start = Math.min(...zs),
      end = Math.max(...zs);
    if (
      l > 170 ||
      h < -170 ||
      end - start < 4 ||
      h - l < 4 ||
      end - start > 700
    )
      continue;
    const blocks = layout.blocks.slice(
      Math.max(0, Math.floor((origin + start) / 25)),
      Math.ceil((origin + end) / 25),
    );
    // A building in the gap between two yards may be at ground level.
    const over =
      (l < 3 && h > -3) ||
      blocks.some(
        (b) =>
          b.parts.some(
            (p) => l < Math.max(p.x, p.y) + 3 && h > Math.min(p.x, p.y) - 3,
          ) ||
          b.pads.some((p) => l < Math.max(p.b, p.d) && h > Math.min(p.a, p.c)),
      );
    const style = hallStyle[id] || defaultHall;
    // The southeast rectangular outer ring is the platform shed.
    const shed = id === -7307085 && pts.length === 5;
    const base = over ? 8.85 : -0.5;
    const top = shed
      ? 15
      : clamp(
          parseFloat(height) || parseFloat(levels) * 4.3 || base + 8,
          base + 5,
          100,
        );
    const hall = {
      id,
      j,
      origin,
      poly,
      l,
      h,
      start,
      end,
      style,
      base,
      top,
      shed,
      height,
      levels,
    };
    halls.push(hall);
  }
  return halls;
}
function buildHalls(r, l, opt, paint, label, rect, place, object, write) {
  const halls = stationFootprints(r, l);
  l.halls = halls;
  const report = [
    "station,osm_type,osm_id,model,route_start_m,route_end_m,left_m,right_m,osm_height_m,osm_levels,model_top_m,base_m,entry_block_m",
  ];
  for (const [j, st] of l.stations.entries()) {
    const list = halls.filter((t) => t.j === j);
    st.style = list[0]?.style || defaultHall;
    st.entry = null;
    // Prefer a platform block where the full stair and lift fit under a deck.
    let best = -Infinity;
    for (const t of list) {
      if (t.base < 0 || t.shed) continue;
      for (
        let k = Math.max(0, Math.floor((t.origin + t.start) / 25));
        k < l.blocks.length && k * 25 < t.origin + t.end;
        k++
      ) {
        const covers = [3, 21].map((d) =>
          hallSections(t.poly, k * 25 + d - t.origin),
        );
        const pads = l.blocks[k].pads.filter(
          (p) =>
            p.j === j &&
            p.end - p.s > 22 &&
            Math.min(p.b - p.a, p.d - p.c) >= 6 &&
            covers.every((spans) => spans.some(([a, b]) => a < p.a && b > p.b)),
        );
        const score = pads.length * 100 - Math.abs(k * 25 - t.origin - 50);
        if (pads.length && score > best) {
          st.entry = k;
          best = score;
        }
      }
    }
  }
  for (const [i, t] of halls.entries()) {
    const {
      id,
      j,
      origin,
      poly,
      l: left,
      h: right,
      start,
      end,
      base,
      top,
      style,
      shed,
    } = t;
    const [model, en, color, accent, trim] = style;
    const name = r.list[j].name;
    report.push(
      [
        name.replaceAll(",", " "),
        id < 0 ? "relation" : "way",
        Math.abs(id),
        shed ? "Seoul-shed" : model,
        cm(origin + start),
        cm(origin + end),
        left,
        right,
        t.height,
        t.levels,
        cm(top),
        base,
        l.stations[j].entry === null ? "" : l.stations[j].entry * 25,
      ].join(","),
    );
    const glass = paint("facade" + model, (g) => {
      const fill = g.createLinearGradient(0, 0, 0, 256);
      fill.addColorStop(0, accent);
      fill.addColorStop(0.5, model === "Cheongnyangni" ? "#928e89" : "#537289");
      fill.addColorStop(0.52, "#3a515d");
      fill.addColorStop(1, "#152e40");
      g.fillStyle = fill;
      g.fillRect(0, 0, 512, 256);
      for (let x = 0; x < 512; x += 64) {
        rect(g, "#effaff22", x, 0, 5, 256);
        rect(g, "#142537", x, 0, 3, 256);
        rect(g, "#d5dada", x + 3, 0, 2, 256);
        if (x % 192 === 0) rect(g, "#ffeecc45", x + 6, 166, 56, 48);
      }
      for (const y of [0, 105, 217]) rect(g, "#182e3d", 0, y, 512, 5);
      rect(g, "#bac5c9", 0, 226, 512, 26);
      rect(g, color, 0, 251, 512, 5);
    });
    const ceiling = paint("soffit", (g) => {
      rect(g, "#60696d");
      for (let x = 0; x < 512; x += 32) rect(g, "#9ba2a3", x, 0, 29, 253);
      for (const y of [4, 222]) rect(g, "#46535d", 0, y, 512, 12);
      for (const x of [60, 316]) rect(g, "#fffce9", x, 120, 133, 8);
    });
    const title = paint("terminal" + j, (g) => {
      rect(g, color);
      rect(g, accent, 0, 242, 512, 14);
      label(
        g,
        name.endsWith("역") ? name : name + "역",
        256,
        143,
        116,
        "white",
        460,
      );
      label(g, en || "철 도 역", 256, 211, 38, "#f0f6fb", 473);
    });
    let mesh = "";
    const add = (...args) => (mesh += box(...args));
    const panel = (v, tex, c = white, u = 1, w = 1) =>
      (mesh += face(
        v.map((p) => p.map((n) => +n.toFixed(4))),
        c,
        tex,
        u,
        w,
      ));
    const steel = "195,202,203";
    // Scan-convert even concave rings into closed, non-overlapping strips.
    const cuts = [...new Set(poly.map((p) => p[1]))].sort((a, b) => a - b);
    const deck = shed ? 13.2 : base;
    for (let k = 1; k < cuts.length; k++) {
      const a = cuts[k - 1],
        b = cuts[k],
        eps = (b - a) * 0.0001;
      const near = hallSections(poly, a + eps),
        far = hallSections(poly, b - eps);
      near.forEach(([x, y], n) => {
        if (!far[n]) return;
        const [u, v] = far[n];
        const sheet = (level) => [
          [x, level, a],
          [y, level, a],
          [v, level, b],
          [u, level, b],
        ];
        if (!shed)
          panel(
            sheet(base),
            ceiling,
            white,
            Math.max(0.1, (y - x) / 10),
            (b - a) / 5,
          );
        panel(
          sheet(top),
          model === "Bujeon" && base > 0 ? "redSeam" : "standingSeam",
          white,
          Math.max(0.1, (y - x) / 8),
          (b - a) / 6,
        );
      });
    }
    for (let k = 1; k < poly.length; k++) {
      const [x, z] = poly[k - 1],
        [u, v] = poly[k],
        len = Math.hypot(u - x, v - z);
      if (len < 0.02) continue;
      const wall = (a, b, tex, c, repeat = 1) =>
        panel(
          [
            [x, a, z],
            [u, a, v],
            [u, b, v],
            [x, b, z],
          ],
          tex,
          c,
          Math.max(1, Math.round(len / 11)),
          repeat,
        );
      wall(deck, deck + 0.54, "", trim);
      wall(
        deck + 0.54,
        top - 0.45,
        glass,
        white,
        Math.max(1, Math.round((top - deck) / 5)),
      );
      wall(top - 0.45, top, "", steel);
      if ((!opt.lite || model !== "Standard") && len > 8)
        for (let n = 0; n < len; n += 7.5)
          add(
            x + ((u - x) * n) / len - 0.12,
            deck,
            z + ((v - z) * n) / len - 0.12,
            0.24,
            top - deck,
            0.24,
            steel,
          );
      if (len > 28 && Math.abs(u - x) > Math.abs(v - z) * 2) {
        const count = Math.max(1, Math.round(len / 55));
        for (let n = 0; n < count; n++) {
          const f = (n + 0.5) / count,
            d = 5.2 / Math.abs(x - u);
          const a = f - Math.sign(u - x) * d,
            b = f + Math.sign(u - x) * d,
            off = -0.31;
          const p = (q, y) => [x + (u - x) * q, y, z + (v - z) * q + off];
          const y = shed ? 9.8 : deck + 0.65;
          panel([p(a, y), p(b, y), p(b, y + 4.3), p(a, y + 4.3)], title);
          panel(
            [
              p(b, y + 0.001),
              p(a, y + 0.001),
              p(a, y + 4.301),
              p(b, y + 4.301),
            ].map(([x, y, z]) => [x, y, z - off * 2]),
            title,
          );
        }
      }
    }
    if (base > 0) {
      const step = opt.lite ? 24 : 12;
      for (let z = start + 3; z < end; z += step)
        for (const [a, b] of hallSections(poly, z)) {
          const w = b - a;
          if (w < 5) continue;
          const y = deck - 0.55;
          // Place structural piers in clear spans, outside tracks and platforms.
          const block = l.blocks[Math.floor((origin + z) / 25)];
          if (block && !shed) {
            const safe = (x) =>
              Math.abs(x) > 4.5 &&
              block.parts.every(
                (p) =>
                  x < Math.min(p.x, p.y) - 4.5 || x > Math.max(p.x, p.y) + 4.5,
              ) &&
              block.pads.every(
                (p) => x < Math.min(p.a, p.c) - 1 || x > Math.max(p.b, p.d) + 1,
              );
            for (let x = a + 1.5; x < b - 1; x += 1.5) {
              if (!safe(x)) continue;
              add(
                x - 0.47,
                -0.5,
                z - 0.48,
                0.94,
                deck + 0.5,
                0.96,
                "159,163,164",
              );
              add(x - 0.91, y - 0.54, z - 0.88, 1.82, 0.55, 1.76, steel);
              add(x - 0.49, 1.46, z - 0.5, 0.98, 0.28, 1, trim);
              x += 17;
            }
          }
          add(a, y, z - 0.2, w, 0.55, 0.4, steel);
          add(a, y - 0.07, z - 0.24, w, 0.075, 0.48, trim);
          if (model === "Yongsan" && !opt.lite) {
            for (let i = 1; i <= 3; i++)
              add(a, y + 0.2, z + i * 1.15, w, 0.23, 0.19, "125,145,151");
          }
          if (shed) {
            const segments = Math.ceil(w / 6);
            for (let m = 0; m < segments; m++) {
              const x = a + (m * w) / segments,
                v = a + ((m + 1) * w) / segments;
              mesh += beam(
                x,
                y - 2 + (m % 2) * 2,
                v,
                y - (m % 2) * 2,
                z,
                0.19,
                0.24,
                white,
              );
            }
            add(a, y - 2, z - 0.14, w, 0.18, 0.28, steel);
          }
          if (!opt.lite) {
            for (let x = a + 3; x < b - 1; x += 6) {
              add(x, y - 0.25, z - 0.17, 0.22, 0.22, 0.34, dark);
              add(
                x - 0.86,
                y - 0.31,
                z - 0.11,
                1.94,
                0.07,
                0.22,
                "255,249,218",
              );
            }
          }
        }
    }
    // A long FreeObj can be culled one block behind its placement point.
    // Anchor it near the trailing edge and invert that block's rigid transform.
    const anchor = Math.min(
      (l.blocks.length - 1) * 25,
      origin + 25 * Math.max(0, Math.floor(end / 25)),
    );
    let x = 0,
      z = 0,
      y = 0,
      angle = 0;
    for (let pos = origin; pos < anchor; pos += 25) {
      const row = opt.geometry.rows[pos / 25 - 10];
      const [u, v, da, dh] = integrateBlock(
        angle,
        row?.radius || 0,
        row?.pitch || 0,
      );
      x += u;
      z += v;
      y += dh;
      angle += da;
    }
    const at = opt.geometry.rows[anchor / 25 - 10];
    if (at?.radius) angle += horizontalRun(at.pitch) / at.radius / 2;
    const sin = Math.sin(angle),
      cos = Math.cos(angle);
    const pitch = Math.atan((at?.pitch || 0) / 1000);
    const local = mesh.replace(
      /^AddVertex,([^,]+),([^,]+),([^\r\n]+)/gm,
      (_, a, b, c) => {
        const u = a - x,
          v = b - y,
          w = c - z,
          forward = u * sin + w * cos;
        return (
          "AddVertex," +
          [
            u * cos - w * sin,
            v * Math.cos(pitch) - forward * Math.sin(pitch),
            v * Math.sin(pitch) + forward * Math.cos(pitch),
          ]
            .map((n) => +n.toFixed(5))
            .join(",")
        );
      },
    );
    place(
      anchor,
      object("stationShell" + i, () => local),
    );
  }
  write("halls.csv", report.join("\r\n"));
}
