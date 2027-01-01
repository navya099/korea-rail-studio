// OSM rings and stops use integer microdegrees. Heights are rail-relative.
let groundData;
const plazaNames = {
  782906487: "서울",
  926264165: "용산",
  925780061: "청량리",
};
function district(r, opt, rows, files, folder, write, noise, grove) {
  groundData ??= JSON.parse(
    fflate.strFromU8(
      fflate.gunzipSync(
        Uint8Array.from(atob("@@GROUND"), (c) => c.charCodeAt(0)),
      ),
    ),
  );
  const report = [
    "osm_id,kind,station,anchor_m,lateral_m,local_z_m,trees,parking_bays,shelters",
  ];
  const paint = (name, fn) => (files[folder + name + ".png"] = texture(fn));
  if (opt.roads)
    for (const blue of [false, true])
      for (const end of [false, true]) {
        files[folder + "bus" + Number(blue) + Number(end) + ".png"] = busSkin(
          blue,
          end,
        );
      }
  for (const [key, title, bg] of [
    ["bus", "BUS   버스", "#164a83"],
    ["taxi", "TAXI   택시", "#e98c23"],
  ]) {
    paint(key + "Stop", (g) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, 512, 256);
      g.fillStyle = "#ffffff";
      g.font = 'bold 112px "Malgun Gothic",sans-serif';
      g.textAlign = "center";
      g.fillText(title, 256, 170, 475);
    });
  }
  const add = (o, m) => rows.set(o.s / 25, (rows.get(o.s / 25) || "") + m);
  const safe = (o, x, z, margin) => {
    const block = opt.layout?.blocks[Math.floor((o.s + z) / 25) + 10];
    return (
      x < (block?.left ?? 0) - margin ||
      x > (block?.right ?? (opt.dual ? 4 : 0)) + margin
    );
  };
  const shelters = [];
  for (const [id, kind, X, Y, ring] of [
    ...(opt.scene ? groundData[0] : []),
    ...(opt.roads ? groundData[1] : []),
  ]) {
    const station = plazaNames[id] || "";
    const o = r.nearest([X / 1e6, Y / 1e6], station ? 345 : 245);
    if (!o || o.w[1] !== 0) continue;
    const { local } = frame(o),
      [x, z] = local(X / 10, Y / 10);
    if (!station && Math.abs(z) > 175) continue;
    let m = "",
      trees = 0,
      bays = 0,
      stops = 0;
    const plane = (v, t = "", u = 1, w = 1, c = white) =>
      (m += face(
        v.map((pt) => pt.map(cm)),
        c,
        t,
        u,
        w,
      ));
    const slab = (a, b, y, l, h, d, c) => (m += box(a, y, b, l, h, d, c));
    if (ring) {
      const p = ring.map(([a, b]) => local(a / 10, b / 10));
      const zs = [...new Set(p.map((v) => v[1]))].sort((a, b) => a - b);
      if (zs.length > 140 || zs.at(-1) - zs[0] > 600) continue;
      const [tex, y] = {
        block: ["concrete_wall_004", -0.45],
        green: ["field", -0.42],
        parking: ["clean_asphalt", -0.37],
        square: ["concrete_pavement_02", -0.31],
      }[kind];
      // Estimated hardscape around mapped squares, clipped away from tracks.
      // Extents [inward, outward, half length] in metres from the OSM centroid.
      if (station) {
        const [inside, outside, half] = {
          782906487: [36, 165, 158],
          926264165: [38, 103, 144],
          925780061: [35, 110, 106],
        }[id];
        const side = Math.sign(x);
        const inner = Math.max(12, Math.abs(x) - inside),
          outer = Math.abs(x) + outside;
        const apron = (a, b, h, tex) =>
          plane(
            [
              [a * side, h, z - half],
              [b * side, h, z - half],
              [b * side, h, z + half],
              [a * side, h, z + half],
            ],
            tex,
            (b - a) / 10,
            half / 4,
          );
        apron(inner, outer, -0.395, "concrete_wall_004");
        apron(
          Math.abs(x) + 14,
          Math.abs(x) + outside * 0.8,
          -0.382,
          "clean_asphalt",
        );
        if (id === 782906487) {
          // Long pedestrian islands along Hangang-daero
          for (const d of [12, 30, 56]) {
            const a = x + side * d;
            slab(a - 2.5, z - 56, -0.36, 5, 0.22, 124, grey);
            for (const edge of [-2.41, 2.31])
              slab(a + edge, z - 56, -0.14, 0.1, 0.04, 124, gold);
            for (let j = -50; j < 48; j += 16) {
              slab(a - 0.09, z + j, -0.14, 0.18, 7, 0.18, dark);
              slab(a - 1.2, z + j, 6.84, 2.4, 0.14, 0.24, white);
            }
          }
        }
      }
      // Slice concave lots at each vertex, keeping both sides of notches.
      for (let j = 1; j < zs.length; j++) {
        const a = zs[j - 1],
          b = zs[j],
          eps = Math.min(0.00001, (b - a) / 4);
        if (b - a < 0.01) continue;
        const lo = hallSections(p, a + eps),
          hi = hallSections(p, b - eps);
        if (lo.length !== hi.length) continue;
        lo.forEach(([l, h], k) => {
          const [L, H] = hi[k];
          if (kind !== "square" && Math.min(l, L) < 6 && Math.max(h, H) > -6)
            return;
          plane(
            [
              [l, y, a],
              [h, y, a],
              [H, y, b],
              [L, y, b],
            ],
            tex,
            Math.max(0.1, (h - l + H - L) / 22),
            Math.max(0.05, (b - a) / 7),
          );
        });
      }
      if (kind === "parking") {
        for (let b = zs[0] + 2; b < zs.at(-1) - 6 && bays < 28; b += 12) {
          for (const [l, h] of hallSections(p, b))
            for (let a = l + 1; a < h - 3 && bays < 28; a += 2.6) {
              if (
                !safe(o, a, b, 10) ||
                !hallSections(p, b + 5).some(([u, v]) => a >= u && a + 2.6 < v)
              )
                continue;
              slab(a, b, -0.35, 0.11, 0.025, 5, white);
              slab(a, b, -0.35, 2.6, 0.025, 0.11, white);
              if ((bays + id) % 3 && bays < 10) {
                m += vehicleDetails(
                  (u, v, h) => [u, h - 0.35, v],
                  a + 1.3,
                  b + 2.54,
                  bays % 2 ? 1 : -1,
                  [white, grey, dark][(id + bays) % 3],
                );
              }
              bays++;
            }
        }
      }
      if (kind === "square" || kind === "green") {
        for (
          let b = zs[0] + 7;
          b < zs.at(-1) - 3 && trees < (station ? 24 : 6);
          b += station ? 13 : 21
        ) {
          for (const [l, h] of hallSections(p, b)) {
            if (h - l < 11) continue;
            for (const a of [l + 3, h - 3]) {
              if (!safe(o, a, b, 10)) continue;
              if (kind === "square") {
                slab(a - 1.6, b - 1.6, y, 3.2, 0.49, 3.2, "105,109,107");
                slab(a - 1.4, b - 1.4, y + 0.49, 2.8, 0.11, 2.8, "74,100,55");
                slab(
                  a - 1.6,
                  b + 1.27,
                  y + 0.49,
                  3.2,
                  0.08,
                  0.42,
                  "150,102,62",
                );
              }
              m += grove((id + trees) % 2, cm(a), cm(b));
              trees++;
            }
          }
        }
      }
    } else {
      if (
        !safe(o, x, z, 12) ||
        shelters.some(([a, b]) => Math.hypot(X - a, Y - b) < 90)
      )
        continue;
      shelters.push([X, Y]);
      if (id % 3 !== 0 && Math.abs(z) < 100) {
        for (let j = 0; j < 1 + (id % 3); j++) {
          const style = (id + j) % 4;
          m += commuter(style, x + 0.68, z + 1.35 * j - 1);
        }
      }
      stops++;
      const a = x - 1.45,
        b = z - 3.6;
      // Curb, tactile strip and a representative stationary city bus or taxi.
      slab(a - 0.6, b - 6, -0.4, 4.1, 0.31, 19.2, "158,161,158");
      slab(a + 2.78, b - 6, -0.085, 0.26, 0.04, 19.2, gold);
      if (
        [
          5589798218, 5589801221, 9796362772, 357954147, 357873274, 3391069573,
        ].includes(id)
      ) {
        const bus = kind === "bus",
          w = bus ? 2.48 : 1.84,
          d = bus ? 10.9 : 4.56;
        const left = x + Math.sign(x) * 3.7 - w / 2,
          front = z - d / 2;
        const color = bus
          ? id % 2
            ? "34,105,177"
            : "67,148,66"
          : "234,118,46";
        for (const dx of [0, w - 0.25])
          for (const dz of [0.18, 0.78])
            slab(
              left + dx,
              front + d * dz,
              -0.29,
              0.26,
              0.87,
              0.87,
              "34,35,37",
            );
        slab(left, front, 0.19, w, bus ? 1.03 : 0.53, d, color);
        const y = bus ? 1.22 : 0.72;
        slab(
          left + 0.04,
          front + (bus ? 0.04 : 1),
          y,
          w - 0.08,
          bus ? 1.23 : 0.6,
          bus ? d - 0.08 : 2.61,
          "38,57,69",
        );
        if (bus) {
          const skin = "bus" + (id % 2);
          for (const side of [-1, 1]) {
            const a = left + (side > 0 ? w + 0.02 : -0.02),
              b = front + (side > 0 ? d + 0.02 : -0.02);
            plane(
              [
                [a, 0.19, front],
                [a, 0.19, front + d],
                [a, 2.76, front + d],
                [a, 2.76, front],
              ],
              skin + "0",
            );
            plane(
              [
                [left, 0.19, b],
                [left + w, 0.19, b],
                [left + w, 2.76, b],
                [left, 2.76, b],
              ],
              skin + "1",
            );
            for (const f of [0.22, 0.82]) {
              const centre = front + d * f;
              const edge = (k) => [
                a + 0.03 * side,
                0.17 + 0.48 * Math.sin((k * Math.PI) / 6),
                centre + 0.48 * Math.cos((k * Math.PI) / 6),
              ];
              for (let k = 0; k < 12; k += 2)
                plane(
                  [
                    [a + 0.03 * side, 0.17, centre],
                    edge(k),
                    edge(k + 1),
                    edge(k + 2),
                  ],
                  "",
                  1,
                  1,
                  "24,27,29",
                );
              slab(
                a + 0.04 * side - 0.01,
                centre - 0.17,
                0,
                0.02,
                0.34,
                0.34,
                grey,
              );
            }
          }
          slab(
            left - 0.18,
            front - 0.12,
            -0.32,
            w + 0.36,
            0.025,
            d + 0.24,
            "32,34,38",
          );
          slab(left, front, 2.45, w, 0.32, d, white);
          slab(left + 0.51, front + 3, 2.77, 1.46, 0.24, 3.4, grey);
          slab(left, front, 1.05, w, 0.14, d, white);
        } else {
          slab(left, front + 1, 1.32, w, 0.1, 2.61, color);
          slab(x + Math.sign(x) * 3.7 - 0.28, z, 1.42, 0.56, 0.19, 0.21, white);
        }
      }
      slab(a, b, -0.46, 2.9, 0.41, 7.2, grey);
      for (const d of [0.3, 3.6, 6.9])
        slab(a + 0.2, b + d, -0.05, 0.14, 2.9, 0.14, dark);
      slab(a + 0.2, b + 0.3, 0.33, 0.08, 1.95, 6.6, "112,149,158");
      slab(a + 0.42, b + 1.7, 0.45, 0.5, 0.13, 4, "154,106,66");
      slab(a, b, 2.8, 2.9, 0.17, 7.2, dark);
      plane(
        [
          [a + 2.92, 2.18, b],
          [a + 2.92, 2.18, b + 7.2],
          [a + 2.92, 2.97, b + 7.2],
          [a + 2.92, 2.97, b],
        ],
        kind + "Stop",
      );
    }
    if (!m) continue;
    add(o, m);
    report.push(
      [id, kind, station, o.s + 250, cm(x), cm(z), trees, bays, stops].join(
        ",",
      ),
    );
  }
  write("surfaces.csv", report.join("\r\n"));
}
