function face(vertices, color, texture = "", u = 1, v = 1) {
  return (
    [
      "CreateMeshBuilder",
      ...vertices.map((v) => "AddVertex," + v.join(",")),
      "AddFace2,0,1,2,3",
      "SetColor," + color,
      ...(texture
        ? [
            "GenerateNormals",
            "LoadTexture," +
              texture +
              (Object.hasOwn(materials, texture) ? ".jpg" : ".png"),
            "SetTextureCoordinates,0,0," + v,
            "SetTextureCoordinates,1," + u + "," + v,
            "SetTextureCoordinates,2," + u + ",0",
            "SetTextureCoordinates,3,0,0",
          ]
        : []),
    ].join("\r\n") + "\r\n"
  );
}
function box(x, y, z, w, h, d, c) {
  const a = x + w,
    b = y + h,
    f = z + d;
  return [
    "CreateMeshBuilder",
    ...[
      [x, y, z],
      [a, y, z],
      [a, b, z],
      [x, b, z],
      [x, y, f],
      [a, y, f],
      [a, b, f],
      [x, b, f],
    ].map((v) => "AddVertex," + v.map((t) => +t.toFixed(4)).join(",")),
    ...["0,3,2,1", "4,5,6,7", "1,2,6,5", "0,4,7,3", "2,3,7,6", "0,1,5,4"].map(
      (v) => "AddFace2," + v,
    ),
    "SetColor," + c,
    "GenerateNormals",
    "",
  ].join("\r\n");
}
const grey = "158,162,163",
  white = "255,255,255",
  dark = "56,62,68",
  gold = "250,192,45";
function texture(draw) {
  let c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  draw(c.getContext("2d"));
  return Uint8Array.from(atob(c.toDataURL().split(",")[1]), (v) =>
    v.charCodeAt(0),
  );
}
function generate(r, selected, opt) {
  const files = {},
    ids = new Map(),
    events = new Map();
  const code = "KR" + Date.now().toString(36).toUpperCase(),
    folder = "Railway/Object/" + code + "/";
  const write = (f, s) => (files[f] = fflate.strToU8("\ufeff" + s));
  const object = (key, build) => {
    if (!ids.has(key)) {
      ids.set(key, ids.size);
      write(folder + key + ".csv", build());
    }
    return ids.get(key);
  };
  function add(s, c) {
    if (!events.has(s)) events.set(s, []);
    events.get(s).push(c);
  }
  const place = (s, id, x = 0, y = 0, rot = 0) =>
    add(s, ".FreeObj 0;" + [id, x, y, rot].join(";"));
  for (const [name, encoded] of Object.entries(materials))
    files[folder + name + ".jpg"] = Uint8Array.from(atob(encoded), (v) =>
      v.charCodeAt(0),
    );
  write(folder + "rail.csv", railModel(false, opt.lite));
  write(folder + "concrete.csv", railModel(true, opt.lite));
  function noise(seed) {
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  }
  files[folder + "field.png"] = texture((g) => {
    const rnd = noise(775);
    g.fillStyle = "#85875c";
    g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 24000; i++) {
      g.fillStyle = ["#475b3045", "#dcc28a40", "#4d602c4f", "#a697655c"][i % 4];
      g.fillRect(rnd() * 512, rnd() * 256, rnd() * 9 + 1, rnd() * 5 + 1);
    }
  });
  // Cover track-block seams below the running surface without obscuring water.
  const underlay = face(
    [
      [-1100, -12, -135],
      [1100, -12, -135],
      [1100, -12, 160],
      [-1100, -12, 160],
    ],
    white,
    "field",
    55,
    12,
  );
  write(
    folder + "ground.csv",
    underlay +
      face(
        [
          [-800, 0, 0],
          [800, 0, 0],
          [800, 0, 25],
          [-800, 0, 25],
        ],
        white,
        "field",
        40,
        1,
      ),
  );
  const right = opt.dual ? 7.5 : 3.5;
  const tunnel = object(
    "tunnel",
    () =>
      box(-3.8, -0.6, 0, 0.3, 7, 25, dark) +
      box(right, -0.6, 0, 0.3, 7, 25, dark) +
      box(-3.8, 6.4, 0, right + 4, 0.3, 25, "41,46,52") +
      box(-3.5, 3.9, 2, 0.12, 0.16, 4, white) +
      box(-3.5, -0.52, 0, right + 3.5, 0.05, 25, dark),
  );
  const hall = object(
    "hall",
    () =>
      box(-7.4, -0.6, 0, 0.35, 7, 25, grey) +
      box(right, -0.6, 0, 0.35, 7, 25, grey) +
      box(-7.4, 6.4, 0, right + 7.7, 0.3, 25, dark) +
      box(-7.3, -0.54, 0, right + 7.3, 0.07, 25, dark) +
      box(-7.05, 2, 0, 0.1, 0.35, 25, "32,92,139") +
      box(right - 0.1, 2, 0, 0.1, 0.35, 25, "32,92,139") +
      box(right - 0.3, 4.5, 1, 0.2, 0.2, 22, white),
  );
  const bridge = object(
    "bridge",
    () =>
      box(-3, -1, 0, right + 2.5, 0.52, 25, grey) +
      box(-3, -0.5, 0, 0.2, 1.1, 25, grey) +
      box(right - 0.7, -0.5, 0, 0.2, 1.1, 25, grey) +
      box(-1, -10, 10, right - 1, 9, 3, grey),
  );
  const platformModel = () =>
    box(-7, -0.5, 0, 5.4, 1.6, 25, grey) +
    box(-2, 1.1, 0, 0.25, 0.015, 25, gold) +
    box(-5.4, 1.1, 0, 0.24, 3.4, 0.24, grey) +
    box(-7, 4.5, 0, 5, 0.22, 25, "57,89,130") +
    box(-3.2, 4.41, 1, 0.18, 0.09, 21, white) +
    box(-5.4, 1.46, 7, 0.56, 0.09, 3.4, "56,109,147") +
    box(-5.4, 1.55, 7, 0.08, 0.46, 3.4, "56,109,147") +
    box(-5.25, 1.1, 7.2, 0.2, 0.36, 0.12, dark) +
    box(-5.25, 1.1, 10, 0.2, 0.36, 0.12, dark) +
    box(-5.4, 1.1, 12.5, 0.24, 3.4, 0.24, grey) +
    box(-6.9, 4.25, 12.5, 4.7, 0.25, 0.24, grey) +
    box(-6.9, 4.25, 0, 4.7, 0.25, 0.24, grey) +
    box(-2.12, 4.53, 0, 0.14, 0.08, 25, white);
  const platformId = (side, narrow) =>
    object("platform" + side + (narrow ? "N" : ""), () =>
      platformModel()
        .replace(/AddFace2,([0-9,]+)/g, (line, idx) =>
          side === 1 ? "AddFace2," + idx.split(",").reverse().join(",") : line,
        )
        .replace(/AddVertex,([^,]+),/g, (_, x) => {
          const coord = +x;
          return (
            "AddVertex," +
            cm(
              (side < 0 ? 1 : -1) *
                (narrow ? -1.6 + (coord + 1.6) * 0.42 : coord),
            ) +
            ","
          );
        }),
    );

  const urban = new Set();
  for (const b of r.buildings)
    if (Math.abs(b.x) < 105) {
      const k = Math.round(b.s / 25);
      for (let j = k - 2; j <= k + 2; j++) urban.add(j);
    }
  function verge(city, left = 0, right = opt.dual ? 4 : 0) {
    let mesh = "";
    for (const side of [-1, 1]) {
      const x = side < 0 ? left - 8 : right + 8;
      // Ballast shoulder, drainage channel and a maintenance path.
      const strip = (a, b, y, tex, repeats) =>
        face(
          [
            [x + side * a, y, 0],
            [x + side * b, y, 0],
            [x + side * b, y, 25],
            [x + side * a, y, 25],
          ],
          white,
          tex,
          1,
          repeats,
        );
      mesh += strip(-6.4, -2, -0.455, "ballast", 9);
      mesh += box(x - side * 2 - 0.12, -0.46, 0, 0.24, 0.14, 25, grey);
      mesh += box(x - side * 1.7 - 0.1, -0.46, 0, 0.2, 0.14, 25, grey);
      mesh += strip(-1.6, 0, -0.445, "ballast", 14);
      if (city) {
        mesh += box(x - 0.13, -0.56, 0, 0.26, 0.62, 25, "148,144,134");
        for (let z = 0; z < 25; z += 5)
          mesh += box(x - 0.06, 0, z, 0.12, 1.45, 0.12, dark);
        for (let y of [0.42, 0.92, 1.4])
          mesh += box(x - 0.04, y, 0, 0.08, 0.07, 25, dark);
        mesh += box(
          side < 0 ? x - 3.2 : x + 0.14,
          -0.55,
          0,
          3,
          0.16,
          25,
          "157,154,145",
        );
      }
    }
    return mesh;
  }
  function grove(variant) {
    const key = "leaves" + variant;
    files[folder + key + ".png"] = texture((g) => {
      let rnd = noise(510 + variant * 137);
      g.fillStyle = "#ff00ff";
      g.fillRect(0, 0, 512, 256);
      g.fillStyle = "#504637";
      g.fillRect(249, 90, 14, 166);
      const colors = [
        ["#243e2b", "#3d6338", "#618344", "#89a256"],
        ["#39442b", "#5b7136", "#829344", "#aab65b"],
      ][variant];
      for (let i = 0; i < 3800; i++) {
        const a = rnd() * Math.PI * 2,
          r = Math.sqrt(rnd()),
          x = 256 + 200 * r * Math.cos(a),
          y = 102 + 84 * r * Math.sin(a);
        g.fillStyle =
          colors[clamp(Math.floor(rnd() * 2.5 + (180 - y) / 95), 0, 3)];
        g.fillRect(
          Math.round(x),
          Math.round(y),
          8 + Math.floor(rnd() * 21),
          4 + Math.floor(rnd() * 9),
        );
      }
    });
    let m = "";
    for (const [x, z, h] of [
      [0, 4, 6],
      [1, 11, 8],
      [-0.5, 18, 5],
    ]) {
      for (const k of [-1, 1]) {
        const d = h * 0.36;
        m +=
          face(
            [
              [x - d, -0.55, z - d * k],
              [x + d, -0.55, z + d * k],
              [x + d, h, z + d * k],
              [x - d, h, z - d * k],
            ],
            white,
            key,
          ) + "SetDecalTransparentColor,255,0,255\r\n";
      }
    }
    return m;
  }
  const cabinet = () =>
    box(-0.65, -0.5, 0, 1.3, 0.28, 0.8, grey) +
    box(-0.56, -0.22, 0.08, 1.12, 1.35, 0.64, "201,206,198") +
    box(-0.62, 1.13, 0, 1.24, 0.09, 0.8, dark) +
    box(-0.02, -0.2, 0.065, 0.04, 1.3, 0.025, dark);
  const offset = 250;
  if (opt.sky) {
    add(0, ".Back 0");
  }
  operationReport(r, selected, write);
  const layout = opt.layout;
  if (layout)
    stationObjects(r, layout, opt, files, folder, object, place, write);
  if (layout)
    emitLayout(layout, { ...opt, code }, add, object, place, write, r);
  const details = landscape(r, opt, place, object, offset);
  write("landscape.csv", details.join("\r\n"));
  let lastRail = -1;
  if (opt.dual) add(0, ".RailStart 1;4;0;0");
  add(0, ".Ground 0");
  if (r.path[0].w[1] !== 2) add(0, ".Height 0.5");
  const driveProfile = [];
  let lastLimit = 0,
    clipped = 0;
  const report = [
    "distance_m,longitude,latitude,dem_m,line,structure,radius_m,pitch_per_mille,speed_kmh",
  ];
  for (let i = -10; i < r.path.length + 12; i++) {
    const o = r.path[clamp(i, 0, r.path.length - 1)],
      s = offset + 25 * i;
    const stopZone =
      !!layout?.blocks[s / 25]?.pads.length ||
      r.list.some((t) => s >= offset + t.s - 170 && s < offset + t.s + 30);
    let type = o.w[1];
    const prev = r.path[i - 1];
    let delta = prev && i < r.path.length ? o.angle - prev.angle : 0;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    if (Math.abs(delta) > 0.25) clipped++;
    const radius =
      Math.abs(delta) < 0.0005 ? 0 : Math.round(25 / clamp(delta, -0.25, 0.25));
    const alt = (j) => r.path[clamp(j, 0, r.path.length - 1)].p[2];
    const pitch =
      opt.slope && !stopZone && !type
        ? clamp(Math.round(alt(i + 20) - alt(i - 20)), -25, 25)
        : 0;
    add(s, ".Curve " + radius + ";0");
    add(s, ".Pitch " + pitch);
    const speed = /^[0-9]+$/.test(o.w[2]) && +o.w[2] > 0 ? +o.w[2] : opt.speed;
    driveProfile.push({
      speed,
      type,
      radius,
      pitch,
      tag: /^[0-9]+$/.test(o.w[2]) && +o.w[2] > 0,
    });
    if (speed !== lastLimit) {
      add(s, ".Limit " + speed + ";0");
      lastLimit = speed;
    }
    if (i >= 0 && i < r.path.length)
      report.push(
        [
          o.s,
          ...o.p.map((x) => x.toFixed(6)),
          lines[o.w[0]].replaceAll(",", " "),
          ["surface", "tunnel", "bridge"][type],
          radius,
          pitch,
          speed,
        ].join(","),
      );
    const block = layout?.blocks[s / 25];
    const stationIndex = stopZone
      ? r.list.findIndex(
          (t) => s >= offset + t.s - 170 && s < offset + t.s + 30,
        )
      : -1;
    const platform = layout?.stations[stationIndex] || { side: -1 };
    const L = block
      ? Math.floor(
          Math.min(block.left - 3.4, stopZone && platform.side < 0 ? -7.65 : 0),
        )
      : 0;
    const R = block
      ? Math.ceil(
          Math.max(block.right + 3.4, stopZone && platform.side > 0 ? 7.65 : 0),
        )
      : 0;
    if (!layout && stopZone && platform.side)
      place(s, platformId(platform.side, platform.narrow));
    const groups = !block
      ? []
      : type === 2
        ? deckRanges(block, stopZone ? platform.side : 0)
        : [[L, R]];
    for (const [l, h] of groups) {
      if (type !== 0) {
        place(
          s,
          object("deck" + [type, l, h].join("_"), () =>
            frameObject(l, h, type === 1, type === 2),
          ),
        );
      }
      if (type !== 1 && block.parts.length) {
        const y = type === 2 ? -0.46 : -0.48;
        place(
          s,
          object("yardBed" + [type, l, h].join("_"), () =>
            face(
              [
                [l + 0.3, y, 0],
                [h - 0.3, y, 0],
                [h - 0.3, y, 25],
                [l + 0.3, y, 25],
              ],
              "218,213,205",
              "ballast",
              Math.max(1, Math.round((h - l) / 3.3)),
              10,
            ),
          ),
        );
      }
    }
    if (!block && type === 1) place(s, stopZone ? hall : tunnel);
    if (type === 2) {
      if (!block) place(s, bridge);
      if (i > 0 && r.path[i - 1]?.w[1] !== 2 && r.path[i - 2]?.w[1] !== 2)
        add(s - 25, ".Height 0.5");
      add(s, ".Height 10");
    } else if (r.path[i - 1]?.w[1] === 2) add(s, ".Height 0.5");
    const rail = Number(
      opt.bed === "slab" || (opt.bed !== "gravel" && type === 1),
    );
    if (rail !== lastRail) {
      add(s, ".RailType 0;" + rail);
      if (opt.dual) add(s, ".RailType 1;" + rail);
      lastRail = rail;
    }
    if (opt.wire) {
      const phase = (s / 25) % 4;
      place(
        s,
        object((type === 1 ? "rigid" : "span") + phase, () =>
          span(phase, opt.dual, type === 1, opt.lite),
        ),
      );
      if (block) {
        const live = block.tracks.filter(
          (p) => !["no", "rail", "4th_rail"].includes(p.row[4]),
        );
        const spanID = object((type === 1 ? "rigid" : "span") + phase, () =>
          span(phase, false, type === 1, opt.lite),
        );
        for (const p of live)
          add(s, ".FreeObj " + p.rail + ";" + spanID + ";0;0;0");
        if (type !== 1 && phase % 2 === 0) {
          for (const [L, R] of groups) {
            const gaps = [
              L,
              ...[0, ...block.parts.map((p) => p.x)].filter(
                (x) => x > L && x < R,
              ),
              R,
            ].sort((a, b) => a - b);
            const posts = [];
            let previous = L;
            for (let j = 1; j < gaps.length; j++) {
              const a = gaps[j - 1],
                b = gaps[j],
                mid = cm((a + b) / 2);
              if (
                !block.pads.length &&
                b - a >= 7 &&
                mid - previous > 17 &&
                R - mid > 10 &&
                Math.abs(mid) > 9 &&
                block.parts.every((p) => Math.abs(mid - p.y) > 2.8)
              ) {
                posts.push(mid);
                previous = mid;
              }
            }
            place(
              s,
              object("gantry" + [L, R, ...posts].join("_"), () =>
                gantry(L, R, posts),
              ),
            );
          }
          const hanger = object("hanger" + phase, () => railhanger(phase));
          place(s, hanger);
          for (const p of live)
            if (Math.abs(p.x) > 1.7)
              add(s, ".FreeObj " + p.rail + ";" + hanger + ";0;0;0");
        }
      } else if (type !== 1 && phase % 2 === 0) {
        const style = stopZone ? "portal" : type === 2 ? "bridgePole" : "mast";
        place(
          s,
          object(style + phase, () =>
            support(phase, opt.dual, stopZone, type === 2, opt.lite),
          ),
        );
      }
    }
    if (opt.detail && type === 0) {
      const city = urban.has(i) || stopZone;
      const vl = block ? Math.floor(block.left) : 0,
        vr = block ? Math.ceil(block.right) : opt.dual ? 4 : 0;
      place(
        s,
        object((city ? "urban" : "rural") + "_" + vl + "_" + vr, () =>
          verge(city, vl, vr),
        ),
      );
      if (!stopZone && i % 8 === 0)
        place(s, object("cabinet", cabinet), vl - 5);
      if (!stopZone && (!city || i % 3 === 0)) {
        const variant = Math.abs(i) % 2;
        place(
          s,
          object("grove" + variant, () => grove(variant)),
          i % 3 === 0 ? vl - 12 : vr + 11,
        );
      }
    }
  }
  if (opt.scene) {
    for (let style = 0; style < 5; style++) {
      files[folder + "wall" + style + ".png"] = texture((g) => {
        const rnd = noise(711 + style);
        g.fillStyle = ["#bc9b85", "#b9c3c3", "#dfd6c5", "#889eab", "#cfc6b6"][
          style
        ];
        g.fillRect(0, 0, 512, 256);
        const glass = style === 3;
        for (let j = 0; j < 2; j++) {
          const y = j * 128;
          g.fillStyle = "#25354655";
          g.fillRect(0, y, 512, 5);
          g.fillStyle = "#ffffff77";
          g.fillRect(0, y + 5, 512, 3);
          for (let i = 0; i < 4; i++) {
            const x = i * 128 + (glass ? 3 : 17),
              w = glass ? 122 : 94,
              h = glass ? 107 : 71,
              t = y + (glass ? 12 : 27);
            g.fillStyle = "#edf1e7";
            g.fillRect(x - 3, t - 3, w + 6, h + 7);
            let grad = g.createLinearGradient(0, t, 0, t + h);
            grad.addColorStop(0, rnd() < 0.4 ? "#405668" : "#617c8b");
            grad.addColorStop(1, rnd() < 0.3 ? "#9aabad" : "#344a59");
            g.fillStyle = grad;
            g.fillRect(x, t, w, h);
            if (rnd() < 0.32) {
              g.fillStyle = "#d3cebb";
              g.fillRect(x, t, w / 2, 12 + rnd() * 40);
            }
            g.fillStyle = "#b8c3bf";
            g.fillRect(x + w / 2 - 2, t, 4, h);
            g.fillRect(x, t + h * 0.72, w, 3);
            g.fillStyle = "#25354377";
            g.fillRect(x - 3, t + h + 4, w + 6, 5);
          }
        }
      });
    }
    for (const { s, x, v } of r.buildings) {
      let w = clamp(Math.round(v[2] / 5) * 5, 5, Math.min(40, Math.abs(x) - 8)),
        d = clamp(Math.round(v[3] / 5) * 5, 5, 35),
        h = clamp(
          Math.round((v[4] || (v[2] + v[3] > 55 ? 30 : 8)) / 4) * 4,
          4,
          120,
        ),
        style = (Math.abs(x) + s) % 5;
      const nearby = layout?.blocks[Math.round((s + offset) / 25)];
      if (nearby && x + w / 2 > nearby.left - 4 && x - w / 2 < nearby.right + 4)
        continue;
      place(
        s + offset,
        object("b" + [w, d, h, style].join("_"), () => {
          let mesh =
            box(-w / 2, -1, -d / 2, w, 1, d, "128,125,117") +
            box(
              -w / 2 - 0.1,
              h,
              -d / 2 - 0.1,
              w + 0.2,
              0.28,
              d + 0.2,
              "151,161,157",
            );
          if (w >= 10 && d >= 10)
            mesh += box(
              -w * 0.24,
              h + 0.28,
              -d * 0.2,
              3,
              2.2,
              4,
              "204,202,188",
            );

          for (let side of [-1, 1]) {
            let a = side * (w / 2),
              b = side * (d / 2);
            mesh +=
              face(
                [
                  [a, 0, -d / 2],
                  [a, 0, d / 2],
                  [a, h, d / 2],
                  [a, h, -d / 2],
                ],
                white,
                "wall" + style,
                Math.round(d / 3.2) / 4,
                h / 8,
              ) +
              face(
                [
                  [-w / 2, 0, b],
                  [w / 2, 0, b],
                  [w / 2, h, b],
                  [-w / 2, h, b],
                ],
                white,
                "wall" + style,
                Math.round(w / 3.2) / 4,
                h / 8,
              );
          }
          return mesh;
        }),
        x,
      );
    }
  }
  const { definitions, times } = driving(
    r,
    opt,
    selected,
    driveProfile,
    add,
    object,
    place,
    files,
    folder,
    write,
  );
  r.list.forEach(({ s, name }, j) => {
    const at = layout?.stations[j].at ?? offset + s,
      sign = "station" + j;
    files[folder + sign + ".png"] = texture((g) => {
      g.fillStyle = "#163b72";
      g.fillRect(0, 0, 512, 256);
      g.fillStyle = "white";
      g.textAlign = "center";
      g.font = "bold 82px sans-serif";
      g.fillText(name, 256, 155, 480);
    });
    const stop = layout?.stations[j] || { side: -1 };
    if (!layout && stop.side)
      place(
        at - 15,
        object(
          sign,
          () =>
            box(-4.1, 1, 0, 0.1, 2, 0.1, grey) +
            face(
              [
                [-5.6, 2, 0],
                [-2.4, 2, 0],
                [-2.4, 3.6, 0],
                [-5.6, 3.6, 0],
              ],
              white,
              sign,
            ),
        ),
        stop.side > 0 ? (stop.narrow ? 6.8 : 8) : stop.narrow ? 1 : 0,
      );
    if (selected.has(j)) {
      const [arrival, departure, dwell] = times.get(j) || [
        "S",
        j === r.list.length - 1 ? "T" : "",
        20,
      ];
      add(
        at - 175,
        ".Sta " +
          name.replace(/[,;()=]/g, " ") +
          ";" +
          arrival +
          ";" +
          departure +
          ";0;" +
          (stop.side || "N") +
          (opt.drive?.aspect && j === r.list.length - 1 ? ";1;0;;" : ";0;0;;") +
          dwell +
          ";100",
      );
      add(at, ".Stop 1;5;5;0");
    }
  });
  const title = r.list[0].name + " - " + r.list.at(-1).name;
  let csv = [
    "With Route",
    ".Comment " +
      title +
      " / Korea Rail Studio 0.8 / © OpenStreetMap contributors",
    ".Gauge 1435",
    ...definitions,
    ...(opt.sky
      ? [
          "With Texture",
          ".Background(0) " + code + "\\sky.jpg",
          ".Background(0).X 1",
          ".Background(0).Aspect 0",
        ]
      : []),
    "With Structure",
    ".Rail(0) " + code + "\\rail.csv",
    ".Rail(1) " + code + "\\concrete.csv",
    ...(layout
      ? [
          ".Rail(2) " + code + "\\adjacent.csv",
          ".Rail(3) " + code + "\\adjSlab.csv",
        ]
      : []),
    ".Ground(0) " + code + "\\ground.csv",
    ...[...ids].map(
      ([k, id]) => ".FreeObj(" + id + ") " + code + "\\" + k + ".csv",
    ),
    "With Track",
    ...[...events]
      .sort((a, b) => a[0] - b[0])
      .map(([s, arr]) => s + "," + arr.join(",")),
  ].join("\r\n");
  write("Railway/Route/" + code + ".csv", csv);
  write("profile.csv", report.join("\r\n"));
  write(
    "README.txt",
    title +
      "\nRailway/Route 안의 CSV를 열고 차량을 직접 선택하세요. 출발역 정차점은 operation.csv의 stop_m을 확인하세요. 시각표는 timetable.csv에, 신호 및 표지 추정 위치는 signals.csv에 기록됩니다.\n지도 기반 근사 노선. 실제 운전용이 아닙니다. 반경 100m로 보정한 구간 수 " +
      clipped +
      "\n" +
      document.querySelector("footer").innerText +
      "\n" +
      document.getElementById("credit").textContent,
  );
  return fflate.zipSync(files, { level: 3 });
}
