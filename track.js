// Coordinates are metres relative to the running surface. +z follows the route.
function quads(panels, color) {
  const lines = ["CreateMeshBuilder"];
  for (const panel of panels)
    for (const p of panel)
      lines.push("AddVertex," + p.map((n) => +n.toFixed(5)).join(","));
  panels.forEach((_, i) =>
    lines.push("AddFace2," + [0, 1, 2, 3].map((k) => i * 4 + k).join(",")),
  );
  return [...lines, "SetColor," + color, "GenerateNormals", ""].join("\r\n");
}
function railModel(slab, lite) {
  const strip = (x, y, a, b) => [
    [x, y, 0],
    [a, b, 0],
    [a, b, 25],
    [x, y, 25],
  ];
  let mesh = "";
  if (slab) {
    mesh += box(-1.61, -0.5, 0, 3.22, 0.21, 25, "122,120,115");
    mesh += face(strip(-1.61, -0.288, 1.61, -0.288), white, "slab", 2, 16);
  } else {
    mesh += face(
      strip(-1.65, -0.252, 1.65, -0.252),
      lite ? white : "143,135,132",
      lite ? "bed" : "gravel_floor_02",
      2,
      15,
    );
    for (const s of [-1, 1])
      mesh += face(
        strip(1.65 * s, -0.252, 2 * s, -0.5),
        lite ? white : "159,154,152",
        lite ? "ballast" : "gravel_floor_02",
        0.14,
        10,
      );
  }
  const cheeks = [],
    ends = [],
    clips = [];
  for (let i = 0; i < 40; i++) {
    const z = (i + 0.5) * 0.625,
      l = z - 0.13,
      r = z + 0.13,
      top = -0.177,
      base = slab ? -0.29 : -0.253;
    mesh += face(
      [
        [-1.25, top, l],
        [1.25, top, l],
        [1.25, top, r],
        [-1.25, top, r],
      ],
      [
        "215,211,201",
        "237,237,231",
        "205,202,198",
        "228,220,209",
        "248,246,240",
      ][(i * 7 + (i % 3)) % 5],
      "tie",
    );
    for (const s of [-1, 1]) {
      const a = z + s * 0.13,
        b = z + s * 0.145;
      cheeks.push([
        [-1.25, top, a],
        [1.25, top, a],
        [1.27, base, b],
        [-1.27, base, b],
      ]);
      ends.push([
        [s * 1.25, top, l],
        [s * 1.25, top, r],
        [s * 1.27, base, z + 0.145],
        [s * 1.27, base, z - 0.145],
      ]);
      if (!lite) {
        const c = s * 0.754;
        for (const k of [-1, 1]) {
          // Raised spring arms leave the anchor and bolt visible below.
          for (const dir of [-1, 1]) {
            const foot = c + k * 0.055,
              bend = c + k * 0.144;
            clips.push(
              [
                [foot, -0.149, z + dir * 0.042],
                [bend, -0.132, z + dir * 0.062],
                [bend, -0.13, z + dir * 0.041],
                [foot, -0.147, z + dir * 0.023],
              ],
              [
                [bend, -0.132, z + dir * 0.062],
                [c + k * 0.166, -0.168, z + dir * 0.03],
                [c + k * 0.147, -0.174, z + dir * 0.019],
                [bend, -0.13, z + dir * 0.041],
              ],
            );
          }
        }
      }
    }
  }
  mesh += quads(cheeks, "110,105,96") + quads(ends, "136,131,121");
  if (clips.length) mesh += quads(clips, "102,84,68");
  // 73 mm head, 172 mm height. Inner running edges at ±717.5 mm.
  for (const sign of [-1, 1]) {
    const c = sign * 0.754;
    mesh += face(strip(c - 0.0365, 0, c + 0.0365, 0), "209,214,214");
    if (lite) {
      for (const k of [-1, 1])
        mesh += face(
          strip(c + k * 0.0365, 0, c + k * 0.0365, -0.177),
          "112,84,65",
        );
      continue;
    }
    // Recessed overlap below the head bridges the outside of the joint
    // between successive 25 m chords on tight curves.
    for (const [y, w, color] of [
      [-0.002, 0.035, "184,189,188"],
      [-0.16, 0.074, "111,76,58"],
    ])
      mesh += quads(
        [
          [
            [c - w, y, -0.16],
            [c + w, y, -0.16],
            [c + w, y, 0.04],
            [c - w, y, 0.04],
          ],
        ],
        color,
      );
    const section = [
      [0.0365, 0],
      [0.0365, -0.042],
      [0.009, -0.053],
      [0.009, -0.138],
      [0.075, -0.158],
      [0.075, -0.172],
      [0.087, -0.177],
    ];
    const tones = [
      "150,143,132",
      "63,47,38",
      "112,73,54",
      "133,92,67",
      "79,55,40",
      "43,39,36",
    ];
    for (let j = 0; j < tones.length; j++) {
      const [x, y] = section[j],
        [a, b] = section[j + 1];
      mesh += quads(
        [-1, 1].map((k) => strip(c + k * x, y, c + k * a, b)),
        tones[j],
      );
    }
  }
  return mesh;
}
// A rectangular member between two points in the cross-section.
function beam(x, y, a, b, z, width, depth, color) {
  const f = width / (2 * Math.hypot(a - x, b - y)),
    u = (y - b) * f,
    v = (a - x) * f;
  const corners = [
    [x + u, y + v],
    [a + u, b + v],
    [a - u, b - v],
    [x - u, y - v],
  ];
  const front = corners.map((p) => [...p, z - depth / 2]),
    back = corners.map((p) => [...p, z + depth / 2]);
  return quads(
    [
      front,
      back,
      ...corners.map((_, j) => [
        front[j],
        front[(j + 1) % 4],
        back[(j + 1) % 4],
        back[j],
      ]),
    ],
    color,
  );
}
function span(phase, dual, tunnel, lite) {
  // Two 25 m blocks per span. Match the position of each wire at both ends.
  let mesh = "";
  for (const c of dual ? [0, 4] : [0]) {
    const x = (t) =>
      c + 0.2 * Math.cos(Math.floor(phase / 2) * Math.PI) * (1 - 2 * t);
    const lo = (phase % 2) / 2;
    const cable = (a, b, r, col) => {
      const [x, y, z] = a,
        [X, Y, Z] = b;
      if (z === Z) return beam(x, y, X, Y, z, 2 * r, 2 * r, col);
      return quads(
        [
          [
            [x - r, y, z],
            [x + r, y, z],
            [X + r, Y, Z],
            [X - r, Y, Z],
          ],
          [
            [x, y - r, z],
            [x, y + r, z],
            [X, Y + r, Z],
            [X, Y - r, Z],
          ],
        ],
        col,
      );
    };
    const p = (t, h) => [x(t), h, (t - lo) * 50];
    mesh += cable(p(lo, 5.2), p(lo + 0.5, 5.2), 0.011, "69,56,46");
    if (tunnel) {
      mesh += cable(p(lo, 5.27), p(lo + 0.5, 5.27), 0.055, "132,140,145");
      mesh +=
        box(x(lo) - 0.038, 5.27, 0, 0.076, 1.13, 0.08, dark) +
        box(c - 0.45, 6.26, 0, 0.9, 0.14, 0.16, grey);
      for (let i = 0; i < 4; i++)
        mesh += box(
          x(lo) - 0.095,
          5.78 + i * 0.08,
          0,
          0.19,
          0.032,
          0.18,
          "116,139,126",
        );
      continue;
    }
    const h = (t) => 6.46 - 1.48 * t * (1 - t);
    const n = lite ? 2 : 5;
    for (let j = 0; j < n; j++) {
      const t = lo + (j * 0.5) / n,
        b = lo + ((j + 1) * 0.5) / n;
      mesh += cable(p(t, h(t)), p(b, h(b)), 0.01, dark);
      if (j || lo) mesh += cable(p(t, 5.2), p(t, h(t)), 0.007, "76,68,58");
    }
  }
  return mesh;
}
function support(phase, dual, station, bridge, lite) {
  let mesh = "";
  const steel = "144,152,154",
    pale = "193,200,201",
    ceramic = "105,137,127";
  const outer = dual ? 4 : 0;
  const arm = (x, y, a, b, w = 0.065, col = steel) =>
    beam(x, y, a, b, 0, w, w, col);
  function mast(x) {
    let m =
      box(x - 0.32, -0.5, -0.32, 0.64, 0.72, 0.64, grey) +
      box(x - 0.23, 0.22, -0.23, 0.46, 0.08, 0.46, dark);
    m += box(x - 0.055, 0.3, -0.13, 0.11, 7.85, 0.26, steel);
    for (const dz of [-0.15, 0.11])
      m += box(x - 0.16, 0.3, dz, 0.32, 7.85, 0.04, pale);
    for (let j = 0; j < 4; j++)
      m += box(
        x - 0.164,
        0.55 + j * 0.22,
        -0.157,
        0.328,
        0.22,
        0.314,
        j % 2 ? dark : gold,
      );
    return m;
  }
  const offset = bridge ? 2.55 : 3.35;
  if (station) {
    const left = -7.65,
      right = outer + offset;
    mesh += mast(left) + mast(right);
    for (const y of [7.18, 7.92]) mesh += arm(left, y, right, y, 0.13);
    const count = Math.ceil(right - left);
    for (let j = 0; j < count; j++)
      mesh += arm(
        left + (j * (right - left)) / count,
        7.18 + (j % 2) * 0.74,
        left + ((j + 1) * (right - left)) / count,
        7.92 - (j % 2) * 0.74,
        0.056,
      );
  }
  for (const c of dual ? [0, 4] : [0]) {
    const side = c === 0 ? -1 : 1,
      x = c + side * offset,
      t = c + (phase === 0 ? 0.2 : -0.2);
    if (!station) {
      mesh += mast(x);
      mesh +=
        arm(x, 7.65, t, 6.46, 0.05) +
        arm(x, 5.69, t - side * 0.28, 6.54, 0.085) +
        arm(x, 5.69, c + side * 0.95, 5.69, 0.055);
      if (!lite)
        for (const target of [7.65, 5.69]) {
          for (let j = 0; j < 7; j++) {
            const u = (0.36 + j * 0.065) / Math.abs(t - x),
              px = x + (t - x) * u,
              py = target + (6.46 - target) * u;
            mesh += box(
              px - 0.022,
              py - 0.105,
              -0.105,
              0.044,
              0.21,
              0.21,
              ceramic,
            );
          }
        }
    } else {
      mesh +=
        arm(t, 7.18, t, 6.46, 0.055) +
        arm(c + side * 0.95, 7.18, c + side * 0.95, 5.69);
    }
    mesh +=
      arm(c + side * 0.95, 5.69, t, 5.2, 0.037, dark) +
      box(t - 0.06, 6.4, -0.07, 0.12, 0.12, 0.14, dark);
  }
  return mesh;
}
