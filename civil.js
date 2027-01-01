// Coordinates in metres from the running rail. Each section spans a 25 m block.
function civilPlan(r, opt, files, folder, write, noise) {
  const tags = JSON.parse(
    fflate.strFromU8(
      fflate.gunzipSync(
        Uint8Array.from(atob("@@STRUCTURES"), (c) => c.charCodeAt(0)),
      ),
    ),
  );
  const { source } = railNetwork();
  const rows = ["start_m,end_m,type,osm_way,name,model,model_source,dem_m"];
  const plan = [];
  mapLayers();
  const paint = (name, draw) => (files[folder + name + ".png"] = texture(draw));
  const random = noise(6241);
  for (const material of ["lining", "concreteWall", "riprap", "sand"])
    paint(material, (g) => {
      const colors = {
        lining: "#777b78",
        concreteWall: "#b7b6aa",
        riprap: "#777568",
        sand: "#b9ad8d",
      };
      g.fillStyle = colors[material];
      g.fillRect(0, 0, 512, 256);
      if (material === "riprap") {
        for (let y = -1; y < 10; y++)
          for (let x = -1; x < 12; x++) {
            const v = 82 + Math.floor(74 * random()),
              a = x * 48 + (y % 2) * 24,
              b = y * 28;
            g.fillStyle = "rgb(" + [v, v - 3, v - 11] + ")";
            g.strokeStyle = "#504e46";
            g.lineWidth = 2;
            g.beginPath();
            g.moveTo(a + 2, b);
            g.lineTo(a + 45, b + 2);
            g.lineTo(a + 49, b + 21);
            g.lineTo(a + 37, b + 28);
            g.lineTo(a, b + 26);
            g.closePath();
            g.fill();
            g.stroke();
          }
      } else if (material !== "sand") {
        for (let j = 0; j < 2; j++)
          for (let i = 0; i < 3; i++) {
            const x = i * 171,
              y = j * 128;
            g.strokeStyle = "#30383377";
            g.strokeRect(x, y, 171, 128);
            g.fillStyle = "#252c2955";
            for (let a of [20, 150])
              for (let b of [22, 105]) g.fillRect(x + a, y + b, 4, 4);
          }
        for (let j = 0; j < 350; j++) {
          g.fillStyle = "#222a2510";
          g.fillRect(random() * 512, 0, 2, random() * 125);
        }
      }
      for (let j = 0; j < 34000; j++) {
        g.fillStyle = j % 2 ? "#18191222" : "#fcfff428";
        g.fillRect(random() * 512, random() * 256, random() * 4 + 1, 1.5);
      }
    });
  if (opt.scene)
    for (let variant = 0; variant < 2; variant++)
      paint("canopy" + variant, (g) => {
        for (let j = 0; j < 26; j++) {
          const x = random() * 512,
            y = random() * 68 + 63,
            rad = 32 + random() * 33;
          g.fillStyle = "#343b23";
          g.fillRect(x - 3, y, 6, 256 - y);
          for (let k = 0; k < 430; k++) {
            const a = random() * Math.PI * 2,
              u = Math.sqrt(random()),
              dy = rad * u * Math.sin(a);
            const v = Math.floor(random() * 32 - dy * 0.62 + 54 + variant * 13);
            g.fillStyle = "rgb(" + [v - 16, v + 15, v - 32] + ")";
            g.fillRect(
              x + u * rad * Math.cos(a),
              y + dy * (variant ? 1 : 1.45),
              5 + random() * 9,
              3 + random() * 6,
            );
          }
        }
      });
  for (let i = 0; i < r.path.length;) {
    const type = r.path[i].w[1];
    if (!type) {
      i++;
      continue;
    }
    let end = i + 1;
    while (end < r.path.length && r.path[end].w[1] === type) end++;
    // Hold a common section through a bore so that rounding the adjacent
    // track offsets cannot open a daylight gap at every 25 m boundary.
    const spans = opt.layout?.blocks.slice(i + 10, end + 10) || [];
    let bounds = null;
    if (type === 1 && spans.length && spans.every((b) => !b.pads.length)) {
      const left = Math.floor(Math.min(...spans.map((b) => b.left)) - 3.4);
      const right = Math.ceil(Math.max(...spans.map((b) => b.right)) + 3.4);
      if (right - left <= 32) bounds = [left, right];
    }
    const center = (i + end - 1) / 2;
    let wet = -1;
    if (type === 2)
      for (let j = i; j < end; j++) {
        const o = r.path[j];
        if (
          bankIntervals(o, frame(o).local).some(([l, h]) => l <= 0 && h >= 0) &&
          (wet < 0 || Math.abs(center - j) < Math.abs(center - wet))
        )
          wet = j;
      }
    for (let j = i; j < end; j++) {
      const o = r.path[j],
        id = source.get(o.w)?.[0],
        [name = "", style = "", material = ""] = tags[id] || [];
      const steel =
        type === 2 &&
        (style === "truss" ||
          (!style && end - i >= 12 && wet >= 0 && j >= wet - 2 && j < wet + 2));
      const stationBox =
        type === 1 &&
        (!!spans[j - i]?.pads.length ||
          r.list.some((t) => o.s >= t.s - 170 && o.s < t.s + 30));
      const model =
        type === 1
          ? stationBox
            ? "station"
            : "arch"
          : steel
            ? "truss"
            : "girder";
      const entry = j === i && i > 0,
        exit = j === end - 1 && end < r.path.length;
      const label = type === 1 && name && (entry || exit) ? "portal" + id : "";
      if (label)
        paint(label, (g) => {
          g.fillStyle = "#263e44";
          g.fillRect(0, 0, 512, 256);
          g.strokeStyle = "#e2dbc0";
          g.lineWidth = 8;
          g.strokeRect(10, 10, 492, 236);
          g.fillStyle = "#f8f4df";
          g.font = "bold 136px sans-serif";
          g.textAlign = "center";
          g.fillText(name, 256, 173, 455);
        });
      plan[j] = {
        entry,
        exit,
        steel,
        label,
        bounds,
        trees: opt.scene,
        pier: type === 2 && end - i > 1 && (!steel || (j - i) % 2 === 1),
        refuge: type === 1 && !entry && !exit && (j - i) % 8 === 4,
      };
      rows.push(
        [
          250 + 25 * j,
          275 + 25 * j,
          type === 1 ? "tunnel" : "bridge",
          id,
          name.replaceAll(",", " "),
          model,
          style || material ? "OSM-" + (style || material) : "estimated",
          Math.round(elevation(...o.p)),
        ].join(","),
      );
    }
    i = end;
  }
  write("structures.csv", rows.join("\r\n"));
  return plan;
}

function bore(l, h, section, lite) {
  const mid = (l + h) / 2,
    r = (h - l) / 2,
    rise = clamp(r * 0.55, 3.1, 4.7);
  const divisions = lite ? 16 : 24;
  const point = (j, z, d = 0) => {
    const a = (Math.PI * j) / divisions;
    return [
      mid - (r + d) * Math.cos(a),
      4.45 + (rise + d) * Math.sin(a),
      z,
    ].map((v) => +v.toFixed(4));
  };
  let m = box(l, -0.61, 0, h - l, 0.14, 25, "67,66,60");
  const concrete = "180,181,170";
  for (let j = 0; j < divisions; j++) {
    const shade = Math.round(162 - 64 * Math.sin((Math.PI * j) / divisions));
    m += face(
      [
        point(j, section.entry ? 0 : -0.85),
        point(j, section.exit ? 25 : 25.85),
        point(j + 1, section.exit ? 25 : 25.85),
        point(j + 1, section.entry ? 0 : -0.85),
      ],
      [shade, shade, shade + 4].join(","),
      "lining",
      5,
      0.5,
    );
    for (const z of lite ? [0] : [0, 12.5])
      m += face(
        [
          point(j, z, -0.04),
          point(j, z + 0.105, -0.04),
          point(j + 1, z + 0.105, -0.04),
          point(j + 1, z, -0.04),
        ],
        dark,
      );
  }
  for (const side of [-1, 1]) {
    const x = side < 0 ? l : h,
      edge = (d) => x - side * d;
    m += face(
      [
        [x, -0.5, section.entry ? 0 : -0.85],
        [x, -0.5, section.exit ? 25 : 25.85],
        [x, 4.45, section.exit ? 25 : 25.85],
        [x, 4.45, section.entry ? 0 : -0.85],
      ],
      "188,192,196",
      "lining",
      5,
      2,
    );
    m += box(side < 0 ? l : h - 0.86, -0.5, 0, 0.86, 0.64, 25, "116,114,107");
    for (const y of [0.85, 1.1, 3.7])
      m += box(edge(0.1) - 0.05, y, 0, 0.1, 0.074, 25, dark);
    for (const z of [2, 14.5]) {
      m +=
        box(edge(0.16) - 0.1, 3.96, z, 0.2, 0.16, 2, "210,227,228") +
        "SetEmissiveColor,154,165,168\r\n";
      m += box(edge(0.05) - 0.025, 0.55, z, 0.05, 0.13, 0.43, "243,174,49");
    }
    // Cable trough covers, walkway stripe, reflectors and emergency equipment.
    m += box(
      edge(0.77) - 0.035,
      0.146,
      -0.08,
      0.07,
      0.016,
      25.16,
      "216,182,82",
    );
    for (const z of [0, 5, 10, 15, 20]) {
      m += box(edge(0.43) - 0.4, 0.144, z, 0.8, 0.012, 0.034, dark);
      m +=
        box(edge(0.115) - 0.03, 1.37, z, 0.06, 0.115, 0.29, "180,216,190") +
        "SetEmissiveColor,81,117,93\r\n";
    }
    if (section.refuge) {
      m += box(edge(0.11) - 0.08, 0.14, 8, 0.16, 2.44, 2.15, "47,58,60");
      m += box(edge(0.205) - 0.035, 0.14, 8.05, 0.07, 2.03, 1.12, "84,105,107");
      m +=
        box(edge(0.23) - 0.06, 2.25, 8.26, 0.12, 0.32, 0.76, "23,157,106") +
        "SetEmissiveColor,18,96,62\r\n";
      m += box(edge(0.28) - 0.045, 2.35, 8.47, 0.09, 0.08, 0.36, white);
    }
    if (!lite || section.refuge)
      m += box(edge(0.16) - 0.11, 1.45, 8, 0.22, 0.83, 0.56, "156,53,35");
  }
  for (const [open, z, dir] of [
    [section.entry, 0, 1],
    [section.exit, 25, -1],
  ]) {
    if (!open) continue;
    const top = rise + 6.7;
    // Projecting hood with a drip moulding and a stepped concrete collar.
    for (let j = 0; j < divisions; j++) {
      const front = z - dir * 2.05;
      m += face(
        [
          point(j, front, 0.15),
          point(j + 1, front, 0.15),
          point(j + 1, z, 0.15),
          point(j, z, 0.15),
        ],
        "119,124,125",
        "lining",
        0.5,
        0.6,
      );
      m += face(
        [
          point(j, front, 0.15),
          point(j + 1, front, 0.15),
          point(j + 1, front, 0.54),
          point(j, front, 0.54),
        ],
        "202,204,193",
      );
      m += face(
        [
          point(j, front, 0.54),
          point(j + 1, front, 0.54),
          point(j + 1, z, 0.54),
          point(j, z, 0.54),
        ],
        "137,142,135",
      );
    }
    for (const side of [-1, 1]) {
      const edge = side < 0 ? l : h;
      const at = (d) => edge + side * d;
      m += box(
        at(0.38) - 0.22,
        -0.54,
        Math.min(z, z - 2.05 * dir),
        0.44,
        5,
        2.05,
        "176,182,178",
      );
      m += box(
        at(1.2) - 0.09,
        -0.48,
        z - 0.52,
        0.18,
        top + 0.46,
        1.04,
        "103,111,110",
      );
      for (let j = 0; j < 6; j++)
        m += box(
          at(0.7) - 0.15,
          0.27 + j * 0.24,
          z - 0.61,
          0.3,
          0.23,
          1.22,
          j % 2 ? dark : gold,
        );
      for (let j = 0; j < 4; j++) {
        const a = at(2 + j * 2.4),
          b = at(4.4 + j * 2.4),
          y = top - j * 1.86,
          z0 = z - dir * (0.55 + j * 1.5),
          z1 = z0 - dir * 1.5;
        m += face(
          [
            [a, -0.55, z0],
            [b, -0.55, z1],
            [b, y - 1.86, z1],
            [a, y, z0],
          ],
          white,
          "concrete_wall_004",
          1,
          2,
        );
        m += face(
          [
            [a, y, z0],
            [b, y - 1.86, z1],
            [b, y - 1.86, z1 + dir * 0.7],
            [a, y, z0 + dir * 0.7],
          ],
          grey,
        );
      }
    }
    for (let j = 0; j < divisions; j++) {
      const a = point(j, z),
        b = point(j + 1, z);
      m += face(
        [a, b, [b[0], top, z], [a[0], top, z]],
        white,
        "concreteWall",
        0.34,
        1,
      );
      const front = z - 0.49 * dir;
      m += face(
        [
          point(j, front),
          point(j + 1, front),
          point(j + 1, front, 0.64),
          point(j, front, 0.64),
        ],
        j % 2 ? concrete : "205,204,191",
      );
      m += face([point(j, front), point(j + 1, front), b, a], "122,125,118");
    }
    m += box(l - 2, top, z - 0.3, h - l + 4, 0.34, 0.65, grey);
    // Close the front of the track bed, also at bridge-to-tunnel transitions.
    m += box(l, -11, z - 0.12, h - l, 10.52, 0.24, "118,117,108");
    if (section.trees) {
      for (let j = -4; j <= 4; j++) {
        const x = mid + j * 11,
          y = top + Math.sin(j * 4) * 2 + 1.5;
        const depth = z + dir * (2 + Math.abs(j) * 1.2);
        m += face(
          [
            [x - 9, Math.max(top + 0.25, y - 2), depth],
            [x + 9, Math.max(top + 0.25, y - 2), depth],
            [x + 9, y + 9, depth],
            [x - 9, y + 9, depth],
          ],
          white,
          "canopy" + (Math.abs(j) % 2),
        );
      }
    }
    if (section.label)
      m += face(
        [
          [mid - 1.55, top - 1.46, z - dir * 0.1],
          [mid + 1.55, top - 1.46, z - dir * 0.1],
          [mid + 1.55, top - 0.26, z - dir * 0.1],
          [mid - 1.55, top - 0.26, z - dir * 0.1],
        ],
        white,
        section.label,
      );
    for (const d of [-1, 1]) {
      const x = d < 0 ? l : h,
        outer = x + 2 * d;
      m += face(
        [
          [x, -11, z],
          [outer, -11, z],
          [outer, top, z],
          [x, top, z],
        ],
        white,
        "concreteWall",
        1,
        6,
      );
      m += box(
        d < 0 ? x - 0.64 : x,
        -0.5,
        z - 0.49,
        0.64,
        4.96,
        0.98,
        concrete,
      );
      m += face(
        [
          [outer, -11, z],
          [x + 12 * d, -11, z - dir * 6],
          [x + 12 * d, 3, z - dir * 6],
          [outer, top, z],
        ],
        white,
        "riprap",
        3,
        6,
      );
      m += face(
        [
          [x + 12 * d, -11, z - dir * 6],
          [x + 65 * d, -11, z + dir * 8],
          [x + 65 * d, -10, z + dir * 8],
          [x + 12 * d, 3, z - dir * 6],
        ],
        white,
        "forest",
        2,
        1,
      );
      m += face(
        [
          [outer, top, z],
          [x + 12 * d, 3, z - dir * 6],
          [x + 65 * d, -10, z + dir * 8],
          [x + 40 * d, top + 14, z + dir * 23],
        ],
        white,
        "forest",
        2,
        1,
      );
      m += face(
        [
          [outer, top, z],
          [x + 40 * d, top + 14, z + dir * 23],
          [x + 40 * d, top + 23, z + dir * 45],
          [outer, top + 20, z + dir * 35],
        ],
        white,
        "forest",
        2,
        1,
      );
    }
    m += face(
      [
        [l - 2, top, z],
        [h + 2, top, z],
        [h + 2, top + 20, z + dir * 35],
        [l - 2, top + 20, z + dir * 35],
      ],
      white,
      "forest",
      1,
      1.7,
    );
  }
  return m;
}

function viaduct(l, h, section, lite, depth, endDepth) {
  const steel = section.steel;
  const base = -Math.max(depth, endDepth) - 1.3;
  const width = h - l,
    mid = (l + h) / 2,
    rail = "93,115,118",
    girder = steel ? "72,108,119" : "156,151,139";
  let m = box(l, -0.98, -0.1, width, 0.5, 25.2, "187,184,171");
  for (let x = l + 0.72; x < h - 0.4; x += 2.7) {
    m += box(x - 0.19, -2.24, 0, 0.38, 1.26, 25, girder);
    m += box(x - 0.42, -2.34, 0, 0.84, 0.2, 25, girder);
  }
  for (const [active, z] of [
    [section.entry, 0],
    [section.exit, 24],
  ]) {
    if (!active) continue;
    m += box(l - 0.15, base, z, width + 0.3, -0.96 - base, 1.1, "154,154,146");
    m += box(l, -0.475, z, width, 0.045, 0.12, dark);
  }
  const n = Math.ceil(width / 11);
  if (section.pier)
    for (let j = 0; j < n; j++) {
      const w = width / n,
        x = l + w * (j + 0.5);
      // Chamfered reinforced concrete pier with a flared cap and footing.
      const points = [
        [-1.22, -1.14],
        [-0.95, -1.48],
        [0.95, -1.48],
        [1.22, -1.14],
        [1.22, 1.14],
        [0.95, 1.48],
        [-0.95, 1.48],
        [-1.22, 1.14],
      ];
      for (let k = 0; k < 8; k++) {
        const [u, v] = points[k],
          [a, b] = points[(k + 1) % 8];
        m += face(
          [
            [x + u, base, 12.5 + v],
            [x + a, base, 12.5 + b],
            [x + a, -3.5, 12.5 + b],
            [x + u, -3.5, 12.5 + v],
          ],
          "194,192,184",
          "concrete_wall_004",
          0.7,
          Math.max(1, depth / 5),
        );
      }
      m += box(x - 1.85, base, 10.51, 3.7, 1.62, 3.98, "139,143,139");
      m += box(x - w * 0.47, -2.84, 10.74, w * 0.94, 0.2, 3.52, "147,151,148");
      m += box(x - w * 0.46, -3.58, 10.85, w * 0.92, 0.91, 3.3, "178,175,164");
      for (const d of [-1, 1]) {
        m += box(x + d * w * 0.27 - 0.37, -2.67, 11.9, 0.74, 0.36, 1.2, dark);
        m += beam(
          x + d * 1,
          -4.72,
          x + d * w * 0.39,
          -3.54,
          12.5,
          0.49,
          2.6,
          grey,
        );
      }
    }
  for (const side of [-1, 1]) {
    const x = side < 0 ? l : h;
    m += box(x - 0.14, -0.5, -0.08, 0.28, 0.46, 25.16, grey);
    m += face(
      [
        [x - side * 0.16, -0.022, 0],
        [x - side * 0.84, -0.022, 0],
        [x - side * 0.84, -0.022, 25],
        [x - side * 0.16, -0.022, 25],
      ],
      white,
      "concreteWall",
      0.5,
      9,
    );
    for (const y of [0.23, 0.63, 1.04])
      m += box(x - 0.045, y, 0, 0.09, 0.067, 25, rail);
    for (let j = 0; j < 10; j++)
      m += box(x - 0.053, -0.04, 2.5 * j, 0.106, 1.15, 0.1, rail);
    const inner = x - side * 0.52;
    m += box(inner - 0.3, -0.035, 0, 0.6, 0.12, 25, "165,165,154");
    m += box(
      inner - side * 0.28 - 0.026,
      0.086,
      0,
      0.052,
      0.01,
      25,
      "227,183,78",
    );
    for (let k = 0; k < 10; k++)
      m += box(inner - 0.3, 0.085, 2.5 * k, 0.6, 0.012, 0.03, dark);
    m += box(x + side * 0.13 - 0.08, -2.06, 1, 0.16, 1.8, 0.19, "88,102,103");
    m += box(x - 0.11, -0.16, 0, 0.22, 1.32, 0.18, "112,122,124");
    m += box(x - 0.12, 0.86, 0.18, 0.24, 0.19, 0.06, "219,181,80");
    for (const z of [1, 13.5])
      m += box(x - 0.065, 0.9, z, 0.13, 0.17, 0.32, gold);
    if (steel) {
      const u = x + side * 0.63;
      for (const y of [0.15, 9.23])
        m += box(u - 0.37, y, 0, 0.74, 0.13, 25, "94,129,135");
      for (const y of [-0.77, 9.35])
        m += box(u - 0.31, y, 0, 0.62, 0.72, 25, girder);
      for (let j = 0; j < 4; j++) {
        const a = 6.25 * j,
          b = a + 6.25,
          lo = j % 2 ? 9.5 : 0,
          hi = 9.5 - lo;
        m += box(u - 0.13, -0.25, a, 0.26, 10, 0.27, girder);
        for (const d of [-0.18, 0.18])
          m += face(
            [
              [u + d, lo, a - 0.26],
              [u + d, lo, a + 0.26],
              [u + d, hi, b + 0.26],
              [u + d, hi, b - 0.26],
            ],
            girder,
          );
        m += box(u - 0.26, lo - 0.25, a - 0.33, 0.52, 0.65, 0.66, "96,136,143");
      }
    }
  }
  if (steel)
    for (const z of [0, 12.5]) {
      m += box(l - 0.65, 9.3, z, width + 1.3, 0.46, 0.4, girder);
      for (const d of [-1, 1])
        m += face(
          [
            [mid + (d * width) / 2 - 0.16, 9.48, z],
            [mid + (d * width) / 2 + 0.16, 9.48, z],
            [mid - (d * width) / 2 + 0.16, 9.48, z + 12.5],
            [mid - (d * width) / 2 - 0.16, 9.48, z + 12.5],
          ],
          girder,
        );
    }
  return m;
}
