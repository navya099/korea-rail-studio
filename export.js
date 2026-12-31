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
            "LoadTexture," + texture + ".png",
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
function hill(o, side) {
  const x = o.p[0] + (side * 650 * Math.cos(o.angle)) / 90000,
    y = o.p[1] - (side * 650 * Math.sin(o.angle)) / 111132;
  const a = ((x + 180) / 360) * 256,
    b = ((1 - Math.asinh(Math.tan((y * Math.PI) / 180)) / Math.PI) / 2) * 256;
  const z =
    dataset[5][Math.floor(a) * 256 + Math.floor(b)]?.[
      Math.floor((b % 1) * 256) * 256 + Math.floor((a % 1) * 256)
    ];
  return clamp(Math.round((z - o.p[2]) / 10) || 0, 0, 60) * 10;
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
  files[folder + "ballast.png"] = texture((g) => {
    let seed = 71;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.fillStyle = "#77716c";
    g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 18000; i++) {
      const v = Math.floor(random() * 90) + 63;
      g.fillStyle = "rgb(" + v + "," + (v - 4) + "," + (v - 9) + ")";
      g.fillRect(
        random() * 512,
        random() * 256,
        2 + random() * 5,
        2 + random() * 4,
      );
    }
  });
  let track = box(-1.8, -0.47, 0, 3.6, 0.25, 25, "108,102,96");
  for (let i = 0; i < 10; i++)
    track += face(
      [
        [-1.8, -0.215, i * 2.5],
        [1.8, -0.215, i * 2.5],
        [1.8, -0.215, i * 2.5 + 2.5],
        [-1.8, -0.215, i * 2.5 + 2.5],
      ],
      white,
      "ballast",
    );
  for (let i = 0; i < 40; i++)
    track += box(-1.28, -0.22, i * 0.625, 2.56, 0.1, 0.24, grey);
  for (const x of [-0.7175, 0.7175])
    track += box(x - 0.037, -0.12, 0, 0.074, 0.12, 25, "181,190,196");
  write(folder + "rail.csv", track);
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
  write(
    folder + "ground.csv",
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
  const wire = object(
    "wire",
    () =>
      box(-0.014, 5.2, 0, 0.028, 0.028, 25, dark) +
      (opt.dual ? box(3.986, 5.2, 0, 0.028, 0.028, 25, dark) : ""),
  );
  const post = object(
    "pole",
    () =>
      box(-3, -0.5, 0, 0.18, 7, 0.2, grey) +
      box(-3, 6, 0, right - 1.8, 0.13, 0.1, dark) +
      box(-0.05, 5.2, 0, 0.1, 0.8, 0.1, dark) +
      (opt.dual ? box(3.95, 5.2, 0, 0.1, 0.8, 0.1, dark) : ""),
  );
  const platform = object(
    "platform",
    () =>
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
      box(-2.12, 4.53, 0, 0.14, 0.08, 25, white),
  );

  const urban = new Set();
  for (const b of r.buildings)
    if (Math.abs(b.x) < 105) {
      const k = Math.round(b.s / 25);
      for (let j = k - 2; j <= k + 2; j++) urban.add(j);
    }
  function verge(city) {
    let mesh = "";
    for (const side of [-1, 1]) {
      const x = side < 0 ? -8 : opt.dual ? 12 : 8;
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
  add(0, ".RailType 0;0");
  if (opt.dual) add(0, ".RailStart 1;4;0;0");
  add(0, ".Ground 0");
  if (r.path[0].w[1] !== 2) add(0, ".Height 0.5");
  let lastLimit = 0,
    clipped = 0;
  const report = [
    "distance_m,longitude,latitude,dem_m,line,structure,radius_m,pitch_per_mille,speed_kmh",
  ];
  for (let i = -10; i < r.path.length + 12; i++) {
    const o = r.path[clamp(i, 0, r.path.length - 1)],
      s = offset + 25 * i;
    const stopZone = r.list.some(
      (t) => s >= offset + t.s - 170 && s < offset + t.s + 30,
    );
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
    if (stopZone) place(s, platform);
    if (type === 1) place(s, stopZone ? hall : tunnel);
    if (type === 2) {
      place(s, bridge);
      if (i > 0 && r.path[i - 1]?.w[1] !== 2 && r.path[i - 2]?.w[1] !== 2)
        add(s - 25, ".Height 0.5");
      add(s, ".Height 10");
    } else if (r.path[i - 1]?.w[1] === 2) add(s, ".Height 0.5");
    if (opt.wire) {
      place(s, wire);
      if (i % 2 === 0 && !stopZone && type !== 1) place(s, post);
    }
    if (opt.detail && type === 0) {
      const city = urban.has(i) || stopZone;
      place(
        s,
        object(city ? "urban" : "rural", () => verge(city)),
      );
      if (!stopZone && i % 8 === 0) place(s, object("cabinet", cabinet), -5);
      if (!stopZone && (!city || i % 3 === 0)) {
        const variant = Math.abs(i) % 2;
        place(
          s,
          object("grove" + variant, () => grove(variant)),
          i % 3 === 0 ? -12 : opt.dual ? 15 : 11,
        );
      }
    }
    if (opt.scene && type !== 1) {
      for (const side of [-1, 1]) {
        const h = hill(o, side),
          end = hill(r.path[i + 1] || o, side);
        if (h || end)
          place(
            s,
            object("hill" + [side, h, end].join("_"), () =>
              face(
                [
                  [side * 170, -1, 0],
                  [side * 650, h, 0],
                  [side * 650, end, 25],
                  [side * 170, -1, 25],
                ],
                "76,109,78",
              ),
            ),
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
  r.list.forEach(({ s, name }, j) => {
    const at = offset + s,
      sign = "station" + j;
    files[folder + sign + ".png"] = texture((g) => {
      g.fillStyle = "#163b72";
      g.fillRect(0, 0, 512, 256);
      g.fillStyle = "white";
      g.textAlign = "center";
      g.font = "bold 82px sans-serif";
      g.fillText(name, 256, 155, 480);
    });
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
    );
    if (selected.has(j)) {
      add(
        at - 175,
        ".Sta " +
          name.replace(/[,;()=]/g, " ") +
          ";S;" +
          (j === r.list.length - 1 ? "T" : "") +
          ";0;-1;0;0;;20;100",
      );
      add(at, ".Stop 1;5;5;0");
    }
  });
  const title = r.list[0].name + " - " + r.list.at(-1).name;
  let csv = [
    "With Route",
    ".Comment " +
      title +
      " / Korea Rail Studio 0.2 / © OpenStreetMap contributors",
    ".Gauge 1435",
    "With Structure",
    ".Rail(0) " + code + "\\rail.csv",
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
      "\nRailway/Route 안의 CSV를 열고 차량을 직접 선택하세요. 출발역 정차점 250 m.\n지도 기반 근사 노선. 실제 운전용이 아닙니다. 반경 100m로 보정한 구간 수 " +
      clipped +
      "\n" +
      document.querySelector("footer").innerText +
      "\n" +
      document.getElementById("credit").textContent,
  );
  return fflate.zipSync(files, { level: 3 });
}
