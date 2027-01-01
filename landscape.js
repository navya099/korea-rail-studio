// Load the bundled corridor data on first use. Coordinates are integer 1e-5 degrees.
let mapData;
function mapLayers() {
  if (mapData) return mapData;
  const inflate = (s) =>
    fflate.gunzipSync(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
  const bytes = inflate("@@HEIGHT"),
    view = new DataView(bytes.buffer, bytes.byteOffset),
    tiles = new Map();
  for (let i = 0; i < bytes.length; i += 131076)
    tiles.set(
      view.getUint32(i, true),
      new Int16Array(bytes.buffer, bytes.byteOffset + i + 4, 65536),
    );
  const fine = new Map(),
    raw = inflate("@@FINE"),
    idx = new DataView(raw.buffer, raw.byteOffset);
  for (let k = 0; k < raw.length; k += 131076)
    fine.set(
      idx.getUint32(k, true),
      new Int16Array(raw.buffer, raw.byteOffset + k + 4, 65536),
    );
  const [segments, areas] = JSON.parse(fflate.strFromU8(inflate("@@CORRIDOR")));
  const polygons = new Map();
  for (const area of areas) {
    let west = Infinity,
      east = -Infinity,
      south = Infinity,
      north = -Infinity;
    for (const [x, y] of area[0]) {
      west = Math.min(west, x);
      east = Math.max(east, x);
      south = Math.min(south, y);
      north = Math.max(north, y);
    }
    for (
      let i = Math.floor((west - 850) / 2000);
      i <= Math.floor((east + 850) / 2000);
      i++
    )
      for (
        let j = Math.floor((south - 850) / 2000);
        j <= Math.floor((north + 850) / 2000);
        j++
      ) {
        const key = i * 10000 + j;
        if (!polygons.has(key)) polygons.set(key, []);
        polygons.get(key).push(area);
      }
  }
  return (mapData = { tiles, fine, segments, polygons });
}
function elevation(x, y) {
  const a = ((x + 180) / 360) * 1048576 - 0.5,
    b =
      ((1 - Math.asinh(Math.tan((y * Math.PI) / 180)) / Math.PI) / 2) *
        1048576 -
      0.5;
  function height(i, j) {
    const value = mapData.fine.get((i >> 8) * 4096 + (j >> 8))?.[
      (j & 255) * 256 + (i & 255)
    ];
    if (value != null && value !== -9999) return value;
    i >>= 1;
    j >>= 1;
    const h = mapData.tiles.get((i >> 8) * 2048 + (j >> 8))?.[
      (j & 255) * 256 + (i & 255)
    ];
    if (h != null && h !== -9999) return h;
    return (
      dataset[5][(i >> 11) * 256 + (j >> 11)]?.[
        ((j >> 3) & 255) * 256 + ((i >> 3) & 255)
      ] ?? 0
    );
  }
  const i = Math.floor(a),
    j = Math.floor(b),
    u = a - i,
    v = b - j;
  return (
    (1 - v) * ((1 - u) * height(i, j) + u * height(i + 1, j)) +
    v * ((1 - u) * height(i, j + 1) + u * height(i + 1, j + 1))
  );
}
function frame(o) {
  const [x, y] = o.p,
    c = Math.cos(o.angle),
    s = Math.sin(o.angle),
    k = 111320 * Math.cos((y * Math.PI) / 180);
  return {
    local: (a, b) => {
      const east = (a / 1e5 - x) * k,
        north = (b / 1e5 - y) * 111132;
      return [east * c - north * s, east * s + north * c];
    },
    at: (d) => elevation(x + (d * c) / k, y - (d * s) / 111132),
  };
}
function bankIntervals(o, local) {
  const key = Math.floor(o.p[0] * 50) * 10000 + Math.floor(o.p[1] * 50);
  const intervals = [];
  for (const area of mapData.polygons.get(key) || []) {
    const cuts = [];
    for (const ring of area) {
      let [a, b] = local(...ring[0]);
      for (let i = 1; i < ring.length; i++) {
        const [x, z] = local(...ring[i]);
        if (b > 12.5 !== z > 12.5)
          cuts.push(a + ((x - a) * (12.5 - b)) / (z - b));
        a = x;
        b = z;
      }
    }
    cuts.sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i += 2) {
      const l = Math.max(-650, cuts[i - 1]),
        r = Math.min(650, cuts[i]);
      if (r - l > 2) intervals.push([l, r]);
    }
  }
  return intervals;
}
function soundWall(side, dual, edge = 0) {
  const x = edge + (side < 0 ? -6.9 : dual ? 10.9 : 6.9);
  let m = box(x - 0.17, -0.54, 0, 0.34, 0.72, 25, "144,147,143");
  m += face(
    [
      [x, 0.17, -0.12],
      [x, 0.17, 25.12],
      [x, 3.16, 25.12],
      [x, 3.16, -0.12],
    ],
    white,
    "barrier",
    5,
    1,
  );
  for (let i = 0; i < 25; i += 2.5)
    m += box(x - 0.09, 0.14, i, 0.18, 3.12, 0.14, "96,119,126");
  return m + box(x - 0.1, 3.15, 0, 0.2, 0.12, 25, "78,101,111");
}
function landscape(
  r,
  opt,
  place,
  object,
  offset,
  write,
  files,
  folder,
  noise,
  grove,
) {
  const roadReport = [
    "route_m,start_lon,start_lat,end_lon,end_lat,width_m,bridge,crossing_nodes,lamps,cars",
  ];
  const clearance = [
    "viewer_m,road_start_lon,road_start_lat,old_underside_m,new_underside_m,required_m",
  ];
  const marked = new Set();
  const crossings = opt.roads && !opt.lite ? cityLayers().crossings : null;
  const info = [
    "route_m,lon,lat,dem_m,road_segments,water_sections,wall_left,wall_right",
  ];
  if (!opt.roads && !opt.water && !opt.scene && opt.screen === "off")
    return info;
  const { segments } = mapLayers();
  const rows = new Map(),
    walls = new Set(),
    counts = new Map(),
    density = new Map();
  const detailed = !opt.lite && (opt.scene || opt.roads);
  if (detailed) district(r, opt, rows, files, folder, write, noise, grove);
  const joints = new Map(),
    streets = new Set();
  const key = (i, side) => i * 3 + side;
  for (const b of r.buildings) {
    if (Math.abs(b.x) > 100) continue;
    const j = Math.round(b.s / 25);
    for (let i = j - 3; i <= j + 3; i++) {
      const k = key(i, Math.sign(b.x));
      density.set(k, (density.get(k) || 0) + 1);
    }
  }
  const round = (n) => +n.toFixed(2);
  function surface(vertices, texture, u = 1, v = 1) {
    return face(
      vertices.map((row) => row.map(round)),
      white,
      texture,
      Math.max(0.01, round(u)),
      Math.max(0.01, round(v)),
    );
  }
  for (const [x, y, u, v, w, bridge] of segments) {
    if (
      (w > 0 && !opt.roads) ||
      (w < 0 && !opt.water) ||
      (w === 0 && opt.screen === "off")
    )
      continue;
    const o = r.nearest(
      [(x + u) / 2e5, (y + v) / 2e5],
      w === 0 ? 35 : opt.lite ? 100 : w > 0 ? 303 : 190,
    );
    if (!o || o.w[1] === 1) continue;
    const { local } = frame(o);
    const [a, b] = local(x, y),
      [c, d] = local(u, v),
      i = o.s / 25;
    const length = Math.hypot(c - a, d - b);
    if (!w) {
      if (Math.abs(d - b) > Math.abs(c - a))
        for (
          let j = Math.floor(i + Math.min(b, d) / 25);
          j <= i + Math.max(b, d) / 25;
          j++
        )
          walls.add(key(j, Math.sign(a + c)));
      continue;
    }
    if (
      length < 1 ||
      length > 500 ||
      Math.abs((b + d) / 2) > (w > 0 && detailed ? 290 : 35)
    )
      continue;
    const limits = opt.layout?.blocks[i + 10];
    const elevated = o.w[1] === 2,
      water = w < 0;
    if (
      !elevated &&
      Math.min(a, c) - Math.abs(w) / 2 <
        (limits ? limits.right + 9 : opt.dual ? 13 : 9) &&
      Math.max(a, c) + Math.abs(w) / 2 > (limits?.left || 0) - 9 &&
      !bridge
    )
      continue;
    const nx = (d - b) / length,
      nz = (a - c) / length,
      t = Math.abs(w) / 2;
    const oldH =
      -opt.sections22[i].depth + (water ? 0.19 : bridge ? 8.7 : 0.29);
    // Road and rail can both be bridges. Reference the overpass to the
    // running rail, so deeper terrain cannot pull the deck through the wire.
    const over = bridge && !water;
    const reach = Math.max(Math.abs(b), Math.abs(d)) + t + 1;
    const envelope = 4 + (reach * reach) / 200;
    const across =
      Math.min(a, c) - t <= (limits?.right ?? 4) + envelope &&
      Math.max(a, c) + t >= (limits?.left ?? 0) - envelope;
    const required = 7 + 0.025 * reach;
    const h = over ? Math.max(8.2, across ? required + 0.75 : 0) : oldH;
    if (over && across)
      clearance.push(
        [
          o.s + offset,
          x / 1e5,
          y / 1e5,
          cm(oldH - 0.72),
          cm(h - 0.72),
          cm(required),
        ].join(","),
      );

    function point(m, n, f, p, q = 0) {
      return [m + nx * f - nz * p, h + q, n + nz * f + nx * p];
    }
    function strip(left, right, q = 0) {
      return [
        point(a, b, left, -0.35, q),
        point(a, b, right, -0.35, q),
        point(c, d, right, 0.35, q),
        point(c, d, left, 0.35, q),
      ];
    }
    const lanes = clamp(Math.round(w / 3.3), 1, 4);
    const road = detailed
      ? w < 7
        ? "asphalt_02"
        : "clean_asphalt"
      : "asphalt" + lanes;
    let m = surface(
      strip(-t, t),
      water ? "river" : road,
      water ? t / 14 : detailed ? w / 5 : 1,
      length / (water ? 18 : detailed ? 6 : 12),
    );
    if (detailed && !water)
      m += lanePaint((f, p, q) => point(a, b, f, p, q), length, w, lanes);
    if (bridge && !water) {
      // Keep highway supports outside the track clearance envelope.
      for (let m0 = length > 22 ? length / 2 : 0; m0 < length; m0 += 32) {
        if (length < 12) break;
        const [px, , pz] = point(a, b, 0, m0);
        if (
          px < (limits?.left || 0) - 10 - (pz * pz) / 200 ||
          px >
            (limits ? limits.right + 10 : opt.dual ? 14 : 10) + (pz * pz) / 200
        )
          m += box(
            px - 1,
            -opt.sections22[i].depth - 0.2,
            pz - 1,
            2,
            h + opt.sections22[i].depth + 0.18,
            2,
            grey,
          );
      }
      m += face(
        strip(-t, t, -0.65).map((v) => v.map(round)),
        grey,
      );
    }
    if (bridge && !water)
      for (const side of [-t, t])
        m += face(
          [
            point(a, b, side, 0, -0.72),
            point(c, d, side, 0, -0.72),
            point(c, d, side, 0, 0.55),
            point(a, b, side, 0, 0.55),
          ].map((v) => v.map(round)),
          grey,
        );
    if (!water) {
      if (detailed && !bridge && !elevated) {
        for (const [j, k, px, pz] of [
          [x, y, a, b],
          [u, v, c, d],
        ]) {
          const key = j + "," + k;
          const joint = joints.get(key) || { n: 0, t: 0, i, px, pz };
          joint.n++;
          joint.t = Math.max(joint.t, t);
          joints.set(key, joint);
        }
        if (w >= 7) for (let k = -2; k <= 2; k++) streets.add(i + k);
      }
      const ids = [crossings?.get(x + "," + y), crossings?.get(u + "," + v)];
      const seed = Math.abs((x * 37 + y * 7 + u * 11 + v) % 997);
      const item =
        crossings && length <= 180
          ? streetFurniture(
              (f, p, q) => point(a, b, f, p, q),
              length,
              w,
              bridge,
              ids,
              marked,
              seed,
            )
          : null;
      if (item) m += item.mesh;
      roadReport.push(
        [
          o.s + offset,
          x / 1e5,
          y / 1e5,
          u / 1e5,
          v / 1e5,
          w,
          bridge,
          item?.marks.join(";") || "",
          item?.lamp || 0,
          item?.car || 0,
        ].join(","),
      );
    }
    rows.set(i, (rows.get(i) || "") + m);
    const count = counts.get(i) || [0, 0];
    count[+water]++;
    counts.set(i, count);
  }
  const junctions = ["lon,lat,arms,radius_m"];
  for (const [key, { n, t, i, px, pz }] of joints) {
    if (n < 2) continue;
    const radius = t * (n > 2 ? 1.04 : 1),
      y = n > 2 ? -0.19 : -0.235;
    let patch = "";
    const point = (k) => [
      px + radius * Math.cos((k * Math.PI) / 4),
      y,
      pz + radius * Math.sin((k * Math.PI) / 4),
    ];
    for (let k = 0; k < 8; k += 2)
      patch += surface(
        [[px, y, pz], point(k), point(k + 1), point(k + 2)],
        "clean_asphalt",
      );
    rows.set(i, (rows.get(i) || "") + patch);
    junctions.push(
      [...key.split(",").map((v) => v / 1e5), n, cm(radius)].join(","),
    );
  }
  if (detailed && opt.roads) write("road_nodes.csv", junctions.join("\r\n"));
  const bands = opt.lite
    ? [38, 70, 115, 180, 300, 500, 850]
    : [16, 32, 55, 85, 125, 175, 240, 310, 390, 480, 620, 810, 1080];
  const rawBase = r.path.map((o) => frame(o).at(0));
  const profile = r.path.map((o, i) => {
    const { at, local } = frame(o);
    const banks = opt.water && o.w[1] !== 1 ? bankIntervals(o, local) : [];
    const samples = rawBase
      .slice(Math.max(0, i - 8), i + 9)
      .filter((v, j) => r.path[Math.max(0, i - 8) + j].w[1] !== 1);
    const base = samples.length
      ? Math.min(
          rawBase[i] + 4,
          samples.sort((a, b) => a - b)[Math.floor(samples.length * 0.35)],
        )
      : rawBase[i];
    return {
      base,
      banks,
      sides: [-1, 1].map((s) =>
        bands.map((d, j) => {
          const block = opt.layout?.blocks[i + 10];
          const edge = (s < 0 ? -(block?.left || 0) : block?.right || 0) + 11;
          if (
            d <= edge ||
            j === 0 ||
            j === bands.length - 1 ||
            banks.some(([l, h]) => s * d >= l - 5 && s * d <= h + 5)
          )
            return -11;
          const delta =
            at(s * d) -
            (opt.slope && opt.sections22[i].type !== 1
              ? rawBase[i] + opt.sections22[i].delta
              : base);
          if (
            (d < 145 && density.get(key(i, s)) >= 3) ||
            (detailed &&
              d <= 240 &&
              (streets.has(i) || density.get(key(i, s)) >= 3))
          )
            return -1;
          return Math.max(
            -11,
            Math.min((d - edge) * 0.85, Math.round(delta) - 2),
          );
        }),
      ),
    };
  });
  for (const [i, o] of r.path.entries()) {
    if (o.w[1] === 1) continue;
    const s = offset + o.s,
      bridge = o.w[1] === 2;
    const water = profile[i].banks;
    // Mitre successive strips on bends; limit folded inner edges.
    const prev = r.path[i - 1] || o,
      next = r.path[i + 1] || o;
    const startZ = (x) =>
      clamp(x * Math.tan((o.angle - prev.angle) / 2), -90, 11) - 1.5;
    const endZ = (x) =>
      26.5 - clamp(x * Math.tan((next.angle - o.angle) / 2), -90, 11);
    const [road, streams] = counts.get(i) || [0, 0];
    let m = rows.get(i) || "";
    for (let [l, h] of water) {
      const y = -opt.sections22[i].depth + (bridge ? 0.25 : 0.16);
      if (!bridge && l < 6 && h > -6) {
        if (-l > h) h = -8;
        else l = opt.dual ? 12 : 8;
      }
      if (opt.scene && h - l > 12)
        for (const x of [l, h]) {
          if (Math.abs(x) < 15 || Math.abs(x) >= 645) continue;
          const u = x + (x === l ? -4 : 4);
          m += surface(
            [
              [x, y + 0.03, startZ(x)],
              [u, y + 0.63, startZ(u)],
              [u, y + 0.63, endZ(u)],
              [x, y + 0.03, endZ(x)],
            ],
            "sand",
            1,
            4,
          );
        }
      if (h > l)
        m += surface(
          [
            [l, y, startZ(l)],
            [h, y, startZ(h)],
            [h, y, endZ(h)],
            [l, y, endZ(l)],
          ],
          "river",
          (h - l) / 38,
          1,
        );
    }
    const report = [
      s,
      ...o.p.slice(0, 2).map((n) => n.toFixed(6)),
      Math.round(profile[i].base),
      road,
      water.length + streams,
    ];
    for (const side of [-1, 1]) {
      const k = key(i, side);
      const mapped = walls.has(k);
      const estimate = opt.screen === "auto" && density.get(k) >= 6;
      const wall =
        opt.screen !== "off" &&
        !bridge &&
        (mapped || estimate) &&
        !r.list.some((t) => Math.abs(t.s - o.s) < 205);
      const edge =
        side < 0
          ? Math.floor(opt.layout?.blocks[i + 10]?.left || 0)
          : Math.ceil(opt.layout?.blocks[i + 10]?.right || 0);
      if (wall)
        place(
          s,
          object("screen" + (side < 0 ? "L" : "R") + edge, () =>
            soundWall(side, opt.dual, edge),
          ),
        );
      report.push(wall ? (mapped ? "OSM" : "estimated") : "");
      if (opt.scene) {
        const a = profile[i].sides[+(side > 0)],
          b = (profile[i + 1] || profile[i]).sides[+(side > 0)];
        for (let j = 1; j < bands.length; j++) {
          const l = bands[j - 1] * side,
            h = bands[j] * side;
          if (Math.max(a[j - 1], a[j], b[j], b[j - 1]) < 1) continue;
          if (
            j <= 3 &&
            !opt.sections22[i].sides[+(side > 0)] &&
            !opt.lite &&
            Math.max(a[j], b[j]) > 4 &&
            a[j - 1] < 1 &&
            b[j - 1] < 1
          ) {
            const x = l + side * 1.25;
            const top = Math.min(5, Math.max(1.3, (a[j] + b[j]) / 4));
            m += surface(
              [
                [x, -0.65, startZ(x)],
                [x, -0.65, endZ(x)],
                [x + side * 2, top, endZ(x)],
                [x + side * 2, top, startZ(x)],
              ],
              "riprap",
              4,
              1,
            );
            m += surface(
              [
                [x + side * 2, top, startZ(x)],
                [x + side * 2, top, endZ(x)],
                [h, b[j], endZ(h)],
                [h, a[j], startZ(h)],
              ],
              "forest",
              1,
              1,
            );
          }
          if (j < 7 && !opt.lite && Math.min(a[j], b[j]) > 2) {
            const y = a[j],
              q = b[j],
              height = 7 + Math.abs((i * 43 + j * 17) % 6);
            m += surface(
              [
                [h, y - 2, startZ(h)],
                [h, q - 2, endZ(h)],
                [h, q + height, endZ(h)],
                [h, y + height, startZ(h)],
              ],
              "canopy" + ((j + i) % 2),
              1,
              1,
            );
          }
          // Close longitudinal edges beneath the slope, never above its top.
          for (const [row, edge, dir] of [
            [a, startZ, -1],
            [b, endZ, 1],
          ]) {
            if (Math.max(row[j - 1], row[j]) < 1) continue;
            const foot = (x) => [x, -14, edge(x) + dir * 42];
            m += surface(
              [
                [l, row[j - 1], edge(l)],
                [h, row[j], edge(h)],
                foot(h),
                foot(l),
              ],
              "forest",
              Math.abs(h - l) / 60,
              (Math.max(row[j - 1], row[j]) + 14) / 65,
            );
          }
          m += surface(
            [
              [l, a[j - 1], startZ(l)],
              [h, a[j], startZ(h)],
              [h, b[j], endZ(h)],
              [l, b[j - 1], endZ(l)],
            ],
            "forest",
            Math.abs(h - l) / 60,
            0.52,
          );
        }
      }
    }
    if (m)
      place(
        s,
        object("map" + i, () => m),
      );
    info.push(report.join(","));
  }
  if (opt.roads) write("road-clearance.csv", clearance.join("\r\n"));
  if (opt.roads) write("streets.csv", roadReport.join("\r\n"));
  return info;
}
