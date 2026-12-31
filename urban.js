// The building index is paired with network.gz, like the use tags in roadside.gz.
let cityData;
function cityLayers() {
  if (cityData) return cityData;
  const [rings, marks, nodes] = JSON.parse(
    fflate.strFromU8(
      fflate.gunzipSync(
        Uint8Array.from(atob("@@CITY"), (c) => c.charCodeAt(0)),
      ),
    ),
  );
  const shapes = new Map(),
    crossings = new Map();
  for (const i in rings) shapes.set(houses[i], rings[i]);
  for (const [x, y, id] of nodes) crossings.set(x + "," + y, id);
  return (cityData = { shapes, marks, crossings });
}
const landmarks = {
  216477743: ["square", "SEOUL SQUARE", 5],
  328442729: ["glass", "SEOUL CITY TOWER", 5],
  328442809: ["residence", "센트레빌", 1],
  328442811: ["residence", "센트레빌", 1],
  363982568: ["fins", "AMOREPACIFIC", 5],
  363982512: ["glass", "LS", 5],
  454119920: ["hotel", "NOVOTEL", 5],
  454119921: ["hotel", "NOVOTEL SUITES", 5],
  599424767: ["residence", "SUMMIT", 1],
  599424768: ["glass", "SUMMIT", 5],
  625727024: ["shop", "미주상가", 2],
  1040139397: ["residence", "힐스테이트", 1],
  1040459262: ["tower", "SKY-L65", 5],
  1272155962: ["tower", "SKY-L65", 2],
  759569673: ["brick", "문화역서울 284", 5],
};
function facadeTexture(kind, variant, noise) {
  return texture((g) => {
    const rnd = noise(9621 + variant * 17 + kind.length);
    const fill = (c, x, y, w, h) => {
      g.fillStyle = c;
      g.fillRect(x, y, w, h);
    };
    const tint = ["#64808f", "#627888", "#5a797e"][variant];
    const paint = {
      apartment: ["#deddd5", "#d1d7d7", "#e5dace"][variant],
      residence: "#dfdfd9",
      brick: "#9a5441",
      square: "#aa583b",
      tower: "#526379",
      factory: "#acb4b6",
      shop: "#c7c4bb",
      fins: "#e4e1d9",
      hotel: "#a9adac",
      glass: "#203a4e",
      house: ["#b7785f", "#c2bbac", "#9b786a"][variant],
    }[kind];
    fill(paint, 0, 0, 512, 256);
    const broad = ["tower", "hotel", "glass", "fins"].includes(kind);
    const bays = kind === "square" ? 8 : broad ? 8 : 4;
    for (let j = 0; j < 2; j++) {
      const y = 128 * j;
      // Recess shadows, individual blinds and coloured spandrels.
      const soffit = g.createLinearGradient(0, y, 0, y + 26);
      soffit.addColorStop(0, "#12191f68");
      soffit.addColorStop(1, "#10162000");
      fill(soffit, 0, y, 512, 26);
      fill("#1d2b354d", 0, y, 512, 7);
      fill("#ffffff66", 0, y + 7, 512, 3);
      if (kind === "factory")
        for (let x = 0; x < 512; x += 12) fill("#77838c", x, y, 2, 128);
      for (let i = 0; i < bays; i++) {
        const width = 512 / bays,
          x = i * width + (broad ? 2 : kind === "square" ? 9 : 13);
        const w = width - 2 * (x - i * width),
          top = y + (broad ? 7 : 24),
          h = broad ? 111 : kind === "factory" ? 36 : 76;
        fill("#20242b99", x - 3, top - 4, w + 6, h + 10);
        const glass = g.createLinearGradient(0, top, 0, top + h);
        glass.addColorStop(0, kind === "square" ? "#302c29" : tint);
        glass.addColorStop(0.56, rnd() < 0.35 ? "#a0b8c2" : "#527185");
        glass.addColorStop(0.58, "#354f60");
        glass.addColorStop(1, "#192c38");
        fill(glass, x, top, w, h);
        if (rnd() < 0.23)
          fill(
            rnd() > 0.5 ? "#e5d9b9ad" : "#bbcad0b0",
            x + 2,
            top + 1,
            w - 5,
            h * rnd(),
          );
        if (rnd() < 0.39) {
          const n = 5 + Math.floor(rnd() * 15);
          for (let t = 0; t < n; t++)
            fill("#dfd8bf65", x + 1, top + 3 + t * 3, w - 2, 1.8);
        }
        fill("#06172050", x, top, w, 7);
        fill("#b5c3ca", x, top, 2, h);
        fill("#101b20a0", x + w - 3, top, 3, h);
        if (!broad) fill("#ecede688", x - 4, top + h + 2, w + 8, 3);
        if (!broad && kind !== "square") fill("#c2ced2", x + w / 2, top, 4, h);
        if (kind === "residence" || kind === "apartment") {
          for (let v = x; v < x + w; v += 10) fill("#c2cdd2", v, y + 78, 2, 30);
          fill("#8b969e", x - 4, y + 77, w + 8, 4);
          fill("#f6f4ef", x - 5, y + 108, w + 10, 5);
          fill("#28364277", x - 5, y + 113, w + 10, 6);
          if (rnd() < 0.62) {
            fill("#242a307f", x + 3, y + 84, 45, 30);
            fill("#d8d8cf", x, y + 80, 44, 28);
            g.fillStyle = "#6d7372";
            g.beginPath();
            g.arc(x + 15, y + 94, 11, 0, 2 * Math.PI);
            g.fill();
            for (let t = 0; t < 7; t++)
              fill("#bac1bc", x + 4, y + 85 + t * 3, 22, 1);
            fill("#ad9d88", x + 31, y + 84, 9, 4);
          }
        }
        if (kind === "fins")
          for (let v = x; v < x + w; v += 12) fill("#e2e2d9", v, top, 5, h);
        if (kind === "tower" && i % 4 === 0) fill("#d7dee3", x - 1, y, 12, 128);
        if (kind === "hotel") fill("#e6e1cf", x - 3, y, 9, 128);
        if (kind === "shop") fill("#b9bec0", x - 10, y + 103, 125, 22);
      }
    }
  });
}

// Extrude closed OSM rings. Horizontal strips keep roofs out of concave notches.
function urbanBuildings(
  r,
  opt,
  env,
  files,
  folder,
  object,
  place,
  write,
  noise,
) {
  const { shapes, marks } = cityLayers(),
    groups = new Map(),
    seen = new Set();
  const report = [
    "route_m,lateral_m,osm_way,name,source,style,height_m,height_source,levels,vertices,anchor_m",
  ];
  const details = new Map();
  function emit(v, row, name = "") {
    const [id, height, floors, coords] = row;
    const special = !!name;
    const o = r.nearest(v, special ? 445 : 210);
    if (!o || o.w[1] === 1 || seen.has(id)) return;
    const { local } = frame(o);
    const [x, z] = local(v[0] * 1e5, v[1] * 1e5);
    const s = o.s + 250 + z;
    if (s < -100 || s > r.len + 560) return;
    const use =
      landmarks[id]?.[2] ||
      env.use(v) ||
      (v[4] >= 34 || v[2] + v[3] > 55 ? 1 : v[2] + v[3] < 24 ? 3 : 5);
    const kind =
      landmarks[id]?.[0] ||
      ["", "apartment", "shop", "house", "factory", "glass"][use];
    const h =
      height || cm(floors * (use === 1 ? 3 : 3.7)) || [0, 32, 8, 7, 9, 18][use];
    const poly = [];
    for (let k = 0; k < coords.length; k += 2) {
      const [a, b] = local(
        v[0] * 1e5 + coords[k] / 10,
        v[1] * 1e5 + coords[k + 1] / 10,
      );
      poly.push([cm(a), cm(b)]);
    }
    poly.push(poly[0]);
    const xs = poly.map((p) => p[0]),
      zs = poly.map((p) => p[1]),
      start = Math.min(...zs),
      end = Math.max(...zs);
    const left = Math.min(...xs),
      right = Math.max(...xs);
    if (left < 3 && right > -3) return;
    const blocks = opt.layout?.blocks;
    // Reject footprints inside the rail envelope, including branching yards.
    for (let k = Math.floor(start / 25); k <= Math.floor(end / 25); k++) {
      const block = blocks?.[o.s / 25 + 10 + k];
      const lo = Math.max(start, k * 25),
        hi = Math.min(end, k * 25 + 25);
      for (const d of [lo + 0.01, (lo + hi) / 2, hi - 0.01]) {
        for (const [a, b] of hallSections(poly, d)) {
          if (
            a < (block?.right ?? (opt.dual ? 4 : 0)) + 3 &&
            b > (block?.left ?? 0) - 3
          )
            return;
        }
      }
    }
    if (
      opt.layout?.halls?.some((t) =>
        hallSections(t.poly, s - t.origin).some(
          ([a, b]) => x >= a - 2 && x <= b + 2,
        ),
      )
    )
      return;
    const level = o.w[1] === 2 ? -9.5 : 0;
    const anchor = o.s + 250;
    const near =
      special ||
      (!opt.lite && Math.abs(x) < 105 && (details.get(anchor) || 0) < 3);
    if (near) details.set(anchor, (details.get(anchor) || 0) + 1);
    const variant = id % 3,
      tex = "city_" + kind + variant;
    files[folder + tex + ".png"] ??= facadeTexture(kind, variant, noise);
    const label = "landmark" + id;
    if (special)
      files[folder + label + ".png"] = texture((g) => {
        g.fillStyle = kind === "square" ? "#803d2a" : "#173747";
        g.fillRect(0, 0, 512, 256);
        g.fillStyle = "#f6f4ea";
        g.font = 'bold 88px "Malgun Gothic","Noto Sans CJK KR",sans-serif';
        g.textAlign = "center";
        g.fillText(landmarks[id][1], 256, 160, 468);
      });
    let mesh = "";
    const panel = (pts, c = white, t = "", u = 1, v = 1) =>
      (mesh += face(
        pts.map((p) => p.map(cm)),
        c,
        t,
        u,
        v,
      ));
    const add = (a, b, c, w, H, d, col) =>
      (mesh += box(a, level + b, c, w, H, d, col));
    const cuts = [...new Set(zs)].sort((a, b) => a - b);
    let best = 0,
      roofX = x,
      roofZ = z;
    for (let k = 1; k < cuts.length; k++) {
      const a = cuts[k - 1],
        b = cuts[k],
        eps = (b - a) * 0.0001;
      const A = hallSections(poly, a + eps),
        B = hallSections(poly, b - eps);
      A.forEach(([l, r], i) => {
        if (!B[i]) return;
        const [u, v] = B[i],
          y = h + level;
        panel(
          [
            [l, y, a],
            [r, y, a],
            [v, y, b],
            [u, y, b],
          ],
          kind === "factory" ? "82,125,151" : "139,147,148",
        );
        const span = Math.min(r - l, v - u, b - a);
        if (span > best) {
          best = span;
          roofX = (l + r + u + v) / 4;
          roofZ = (a + b) / 2;
        }
      });
    }
    const repeats = Math.max(
      1,
      Math.round((floors || h / (use === 1 ? 3 : 3.7)) / 2),
    );
    const winding = Math.sign(
      poly
        .slice(1)
        .reduce((sum, [a, b], i) => sum + poly[i][0] * b - poly[i][1] * a, 0),
    );
    for (let k = 1; k < poly.length; k++) {
      const [a, b] = poly[k - 1],
        [c, d] = poly[k],
        len = Math.hypot(c - a, d - b);
      if (len < 0.02) continue;
      const nx = ((d - b) / len) * winding,
        nz = ((a - c) / len) * winding;
      const pt = (t, y, q = 0) => [
        a + (c - a) * t + q * nx,
        y + level,
        b + (d - b) * t + q * nz,
      ];
      function wall(y, Y, q, color, texture = "", u = 1, v = 1, l = 0, r = 1) {
        panel(
          [pt(l, y, q), pt(r, y, q), pt(r, Y, q), pt(l, Y, q)],
          color,
          texture,
          u,
          v,
        );
      }
      const sun = clamp(0.73 + 0.27 * (nx * 0.6 + nz * 0.8), 0.55, 1);
      const tone = [241, 246, 255].map((v) => Math.round(v * sun)).join(",");
      if (near && len > 4 && level === 0) {
        panel(
          [pt(0, -0.16), pt(1, -0.16), pt(1, -0.16, 1.4), pt(0, -0.16, 1.4)],
          "32,34,37,96",
        );
      }
      wall(-2, 0, 0, "119,121,117");
      wall(
        0,
        h,
        0,
        tone,
        tex,
        Math.max(1, Math.round(len / (kind === "square" ? 17 : 13))),
        repeats,
      );
      if (!near || len < 4) continue;
      if (use === 1 && len > 11) {
        for (let y = 3; y < h - 2; y += 6) {
          const end = 0.11 + 1.1 / len;
          wall(y + 0.3, y + 1.03, 0.64, "212,213,204", "", 1, 1, 0.11, end);
          wall(y + 0.4, y + 0.91, 0.66, "82,93,96", "", 1, 1, 0.12, end - 0.01);
          panel(
            [
              pt(0.11, y + 1.03),
              pt(end, y + 1.03),
              pt(end, y + 1.03, 0.64),
              pt(0.11, y + 1.03, 0.64),
            ],
            white,
          );
        }
      }
      wall(h - 0.34, h + 0.36, 0.035, "209,213,211");
      if (use === 2 && len > 6) {
        wall(
          2.1,
          3.58,
          0.13,
          white,
          "shop" + (id % 4),
          Math.max(1, Math.round(len / 8)),
        );
        panel(
          [pt(0, 2, 0.02), pt(1, 2, 0.02), pt(1, 2, 0.88), pt(0, 2, 0.88)],
          dark,
        );
      }
      if (use === 1 && len > 12) {
        wall(
          0,
          h,
          0.08,
          ["72,101,130", "162,130,102", "85,121,121"][variant],
          "",
          1,
          1,
          0.04,
          0.095,
        );
        for (let y = 3; y < h; y += 3)
          panel(
            [pt(0.12, y), pt(0.94, y), pt(0.94, y, 0.48), pt(0.12, y, 0.48)],
            "206,208,207",
          );
      }
      if (special && len > 13) {
        const w = Math.min(0.43, 10 / len);
        const y = use === 2 ? h * 0.6 : h * 0.86;
        wall(
          y,
          y + Math.min(4, h * 0.12),
          0.25,
          white,
          label,
          1,
          1,
          0.5 - w,
          0.5 + w,
        );
        if (kind === "fins") {
          for (let j = 0; j < len; j += 1.5)
            wall(
              0,
              h,
              0.18,
              "211,213,210",
              "",
              1,
              1,
              j / len,
              (j + 0.21) / len,
            );
          if (len > 50)
            wall(h * 0.44, h * 0.67, 0.22, "46,62,65", "", 1, 1, 0.29, 0.7);
        }
        if (kind === "tower" || kind === "hotel")
          wall(h - 2.4, h - 0.28, 0.09, "191,207,215");
      }
    }
    if (near && best > 4) {
      const w = Math.min(10, best * 0.48);
      add(roofX - w / 2, h, roofZ - w / 2, w, 2.7, w, "187,188,181");
      add(
        roofX - w / 2 - 0.12,
        h + 2.7,
        roofZ - w / 2 - 0.12,
        w + 0.24,
        0.2,
        w + 0.24,
        dark,
      );
      if (best > 8)
        for (let i = -1; i <= 1; i++)
          add(
            roofX + i * 1.45 - 0.58,
            h,
            roofZ + w / 2 + 0.35,
            1.16,
            1.08,
            1.18,
            grey,
          );
    }
    if (kind === "brick") {
      // Green copper dome and lantern on the former Seoul station.
      for (let i = 0; i < 24; i++) {
        const point = (n, k) => [
          x + 9 * Math.cos((n * Math.PI) / 12) * Math.cos((k * Math.PI) / 14),
          level + h + 10 * Math.sin((k * Math.PI) / 14),
          z + 9 * Math.sin((n * Math.PI) / 12) * Math.cos((k * Math.PI) / 14),
        ];
        for (let k = 0; k < 7; k++)
          panel(
            [
              point(i, k),
              point(i + 1, k),
              point(i + 1, k + 1),
              point(i, k + 1),
            ],
            i % 2 ? "61,112,101" : "78,131,119",
          );
      }
      add(x - 1, h + 9, z - 1, 2, 3, 2, "75,107,97");
    }
    seen.add(id);
    groups.set(anchor, (groups.get(anchor) || "") + mesh);
    env.record(
      Math.round(s),
      ["", "apartment", "shop", "house", "industrial", "office"][use],
      cm(x),
      env.use(v) ? "OSM-use" : "estimated-use",
    );
    report.push(
      [
        cm(s),
        cm(x),
        id,
        name.replaceAll(",", " "),
        special ? "landmark" : "polygon",
        kind,
        h,
        height ? "height" : floors ? "levels" : "estimate",
        floors,
        poly.length - 1,
        anchor,
      ].join(","),
    );
  }
  for (const [x, y, name, row] of marks) emit([x, y], row, name);
  for (const { v } of r.buildings) {
    const shape = shapes.get(v);
    if (shape) emit(v, shape);
  }
  for (const [s, mesh] of groups)
    place(
      s,
      object("cityBlock" + s, () => mesh),
    );
  write("city.csv", report.join("\r\n"));
  return shapes;
}

// Local road coordinates: lateral position, then distance from the first node.
function streetFurniture(point, length, w, bridge, ids, claimed, seed) {
  let mesh = "",
    car = 0,
    lamp = 0;
  const half = w / 2,
    marks = [];
  const quad = (v, color, t = "") =>
    (mesh += face(
      v.map((a) => a.map(cm)),
      color,
      t,
    ));
  const rect = (x, z, a, b, y, c) =>
    quad([point(x, z, y), point(a, z, y), point(a, b, y), point(x, b, y)], c);
  const prism = (x, z, y, width, depth, height, color) => {
    const bottom = [
      [x, z],
      [x + width, z],
      [x + width, z + depth],
      [x, z + depth],
    ];
    for (let i = 0; i < 4; i++) {
      const a = bottom[i],
        b = bottom[(i + 1) % 4];
      quad(
        [
          point(...a, y),
          point(...b, y),
          point(...b, y + height),
          point(...a, y + height),
        ],
        color,
      );
    }
    rect(x, z, x + width, z + depth, y + height, color);
  };
  if (length >= 5 && !bridge)
    for (const [k, id] of ids.entries()) {
      if (!id || claimed.has(id)) continue;
      const start = k === 0 ? 0.12 : length - 3.12;
      for (let x = -half + 0.38; x < half - 0.48; x += 0.83)
        rect(x, start, x + 0.42, start + 3, 0.045, "247,245,228");
      claimed.add(id);
      marks.push(id);
    }
  if (w >= 7 && length > 7 && !bridge) {
    for (const sign of [-1, 1]) {
      const edge = sign * half;
      quad(
        [
          point(edge, 0, 0.15),
          point(edge + sign * 1.55, 0, 0.15),
          point(edge + sign * 1.55, length, 0.15),
          point(edge, length, 0.15),
        ],
        white,
        "tiledPath",
      );
      quad(
        [
          point(edge, 0),
          point(edge, length),
          point(edge, length, 0.15),
          point(edge, 0, 0.15),
        ],
        grey,
      );
      rect(edge, 0, edge + sign * 0.14, length, 0.16, "215,211,202");
    }
    if (w >= 13 && length > 32) {
      prism(-0.36, 6, 0, 0.72, length - 12, 0.26, "175,173,159");
      rect(-0.27, 6.1, 0.27, length - 6.1, 0.28, "86,109,66");
    } else if (w >= 8 && length > 26) {
      const x = half + 1.4;
      for (let z = 5; z < length - 4; z += 4)
        prism(x, z, 0.15, 0.085, 0.085, 0.89, dark);
      for (const y of [0.59, 0.99])
        prism(x, 5, y, 0.08, Math.floor((length - 9) / 4) * 4, 0.075, grey);
    }
    if (length >= 24 || seed % 5 === 0) {
      const side = seed % 2 ? 1 : -1;
      const x = side * (half + 0.53),
        z = length * 0.32;
      prism(x - 0.075, z - 0.075, 0.15, 0.15, 0.15, 7.45, "92,103,111");
      prism(Math.min(x, x - side * 1.8), z - 0.06, 7.5, 1.8, 0.12, 0.13, grey);
      prism(
        x - side * 1.75 - 0.36,
        z - 0.15,
        7.31,
        0.72,
        0.3,
        0.19,
        "238,238,219",
      );
      lamp = 1;
    }
  }
  if (length > 14 && w >= 6 && seed % 3 !== 1) {
    const side = seed % 2 ? 1 : -1,
      x = side * (half - 1.57),
      z = length / 2;
    const paint = ["222,228,230", "54,72,89", "181,187,185", "235,143,57"][
      seed % 4
    ];
    mesh += vehicleDetails(point, x, z, side, paint);
    car = 1;
  }
  return { mesh, marks, lamp, car };
}
