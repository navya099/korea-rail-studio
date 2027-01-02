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
  const used = new Set();
  const write = (f, s) => {
    if (f.startsWith(folder))
      for (const match of s.matchAll(/LoadTexture,([a-zA-Z0-9_]+)\.jpg/g))
        used.add(match[1]);
    files[f] = fflate.strToU8("\ufeff" + s);
  };
  const object = (key, build) => {
    if (!ids.has(key)) {
      ids.set(key, ids.size);
      const mesh = build();
      write(
        folder + key + ".csv",
        /^(bank22|map[0-9]|urban_|rural_|cabinet|gantry|service|tension|cityBlock)/.test(
          key,
        )
          ? batchBoxes(mesh)
          : mesh,
      );
    }
    return ids.get(key);
  };
  function add(s, c) {
    if (!events.has(s)) events.set(s, []);
    events.get(s).push(c);
  }
  const place = (s, id, x = 0, y = 0, rot = 0) =>
    add(s, ".FreeObj 0;" + [id, x, y, rot].join(";"));
  write(folder + "rail.csv", railModel(false, opt.lite));
  write(folder + "concrete.csv", railModel(true, opt.lite));
  function noise(seed) {
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  }
  files[folder + "field.png"] = texture((g) => {
    const rnd = noise(775);
    g.fillStyle = "#808761";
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
  const civil = civilPlan(r, opt, files, folder, write, noise);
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

  const env = roadside(r, opt, files, folder, object, place, write, noise);
  if (opt.detail && !opt.lite)
    mappedUtilities(r, opt, object, place, write, env.record);
  exportRoads(r, write);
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
          tex === "gravel_floor_02" ? "143,135,132" : white,
          tex,
          tex === "gravel_floor_02" ? 2.67 : 1,
          repeats,
        );
      mesh += strip(-6.4, -2, -0.455, "gravel_floor_02", 15);
      mesh += box(x - side * 2 - 0.12, -0.46, 0, 0.24, 0.14, 25, grey);
      mesh += box(x - side * 1.7 - 0.1, -0.46, 0, 0.2, 0.14, 25, grey);
      mesh += strip(-1.6, 0, -0.395, "tiledPath", 6);
      mesh += strip(-2.55, -2.09, -0.298, "tiledPath", 3);
      mesh += box(
        x - side * 2.32 - 0.23,
        -0.46,
        0,
        0.46,
        0.15,
        25,
        "138,134,121",
      );
      if (!opt.lite)
        for (const t of [0.4, 1.5]) {
          const a = x + side * t;
          mesh += face(
            [
              [a, -0.51, 0],
              [a, -0.51, 25],
              [a, 0.28, 25],
              [a, 0.28, 0],
            ],
            white,
            "weeds",
            9,
            1,
          );
        }
      if (city) {
        mesh += box(x - 0.13, -0.56, 0, 0.26, 0.46, 25, "148,144,134");
        for (let z = 0; z < 25; z += 2.5)
          mesh += box(x - 0.045, -0.1, z, 0.09, 1.72, 0.09, "62,87,80");
        mesh += face(
          [
            [x, -0.1, 0],
            [x, -0.1, 25],
            [x, 1.59, 25],
            [x, 1.59, 0],
          ],
          white,
          "meshFence",
          10,
          1,
        );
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
  function grove(variant, x = 0, z = 0) {
    const key = "leaves" + variant;
    files[folder + key + ".png"] ??= texture((g) => {
      let rnd = noise(510 + variant * 137);
      g.fillStyle = "#ff00ff";
      g.fillRect(0, 0, 512, 256);
      g.fillStyle = "#504637";
      g.fillRect(249, 90, 14, 166);
      const colors =
        {
          spring: ["#415e31", "#5a853c", "#87aa4c", "#b4c779"],
          fall: ["#693e24", "#95491e", "#c7762e", "#d6ac46"],
          winter: ["#574a38", "#716450", "#837861", "#9d9274"],
        }[opt.season] ||
        [
          ["#243e2b", "#3d6338", "#618344", "#89a256"],
          ["#39442b", "#5b7136", "#829344", "#aab65b"],
        ][variant];
      for (let i = 0; i < 3800; i++) {
        const a = rnd() * Math.PI * 2,
          r =
            Math.sqrt(rnd()) *
            (0.89 + 0.08 * Math.sin(a * 7) + 0.055 * Math.cos(a * 13)),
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
    {
      const h = variant ? 8 : 6;
      if (!opt.lite) {
        m += box(x - 0.115, -0.52, z - 0.115, 0.23, h * 0.49, 0.23, "82,70,54");
        m += face(
          [
            [x - 1.85, -0.26, z - 1.22],
            [x + 2.16, -0.26, z - 1.22],
            [x + 2.16, -0.26, z + 1.38],
            [x - 1.85, -0.26, z + 1.38],
          ],
          "33,41,31,66",
        );
      }
      for (const k of opt.lite ? [-1, 1] : [-1, 0, 1]) {
        const d = h * (k === 0 ? 0.49 : 0.36);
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
  let lastWeight = -800,
    lastCab = -120,
    cabIndex = 0;
  const offset = 250;
  if (opt.sky) {
    add(0, ".Back 0");
  }
  operationReport(r, selected, write);
  const layout = opt.layout;
  const geometry = routeGeometry(r, opt);
  write30(r, write, geometry.rows);
  report32(r, geometry.rows, write);
  if (r.switches27?.length) write("switches27.csv", report27(r, geometry.rows));
  const sections = civilSections22(r, geometry, opt, urban, write);
  opt.sections22 = sections;
  if (r.design26)
    write(
      "design26.csv",
      ["start_m,end_m,estimated_radius_m,applied_as_prior"]
        .concat(
          r.design26.segments.map((s) =>
            [
              5 * s.a,
              Math.min(5 * s.b, (r.path.length - 1) * 25),
              s.k ? (1 / s.k).toFixed(2) : 0,
              Number(r.design26.stats.applied),
            ].join(","),
          ),
        )
        .join("\r\n"),
    );
  if (r.trace25?.multi) {
    write("tracks29.csv", report29(r));
    write(
      "restored29.csv",
      [
        "distance_m,chain,old_right_m,new_right_m,track_id",
        ...(layout?.changes29 ?? []).map((a) => a.join(",")),
      ].join("\r\n"),
    );
  }
  if (r.trace25)
    write(
      "imagery-targets.csv",
      ["distance_m,target_right_m,applied"]
        .concat(
          r.trace25.offsets.flatMap((d, i) =>
            d
              ? [
                  i * 25 +
                    "," +
                    d.toFixed(3) +
                    "," +
                    Number(r.trace25.report.applied && !r.block25[i]),
                ]
              : [],
          ),
        )
        .join("\r\n"),
    );
  write("alignment-project.json", JSON.stringify(editProject(r), null, 2));
  write("alignment-input.csv", editCSV(r.edits ?? []));
  if (r.fused20)
    write(
      "sources.csv",
      [
        "distance_m,source,target_lateral_m",
        ...r.fused20.map(({ kind, offset }, i) =>
          [25 * i, refNames20[kind] ?? "OSM", offset.toFixed(4)].join(","),
        ),
      ].join("\r\n"),
    );
  const paired = pairedAudit21(r);
  if (paired)
    write(
      "directions.csv",
      [
        "from_m,to_m,osm_direction,parallel_inference,shared_reverse,construction_way",
        ...paired.directions21.map((row) => row.join(",")),
      ].join("\r\n"),
    );
  if (r.audit) write("routing.json", JSON.stringify(r.audit, null, 2));
  if (layout)
    stationObjects(
      r,
      layout,
      { ...opt, geometry },
      files,
      folder,
      object,
      place,
      write,
    );
  if (layout)
    emitLayout(layout, { ...opt, code }, add, object, place, write, r);
  const details = landscape(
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
  );
  write("landscape.csv", details.join("\r\n"));
  let lastRail = -1;
  if (opt.dual) add(0, ".RailStart 1;4;0;0");
  add(0, ".Ground 0");
  if (opt.sky) add(0, ".Fog 310;1650;194;211;222");

  const driveProfile = [];
  let lastLimit = 0;

  write(
    "fit.json",
    JSON.stringify(
      {
        step_m: 25,
        offset_m: offset,
        minimum_radius_clips: geometry.clipped,
        previous_m: geometry.before,
        current_m: geometry.after,
        imagery: r.trace25?.report,
        design: r.design26?.stats,
        switches27: r.switches27,
        parallel_adjustments: opt.layout?.adjustments26?.length,
      },
      null,
      2,
    ),
  );
  const report = [
    "distance_m,longitude,latitude,dem_m,line,structure,radius_m,pitch_per_mille,speed_kmh,viewer_m,cant_mm,curve_type,rail_height_m,height_source,heading_rad,map_error_m,lateral_error_m,previous_error_m",
  ];
  for (let i = -10; i < r.path.length + 12; i++) {
    const o = r.path[clamp(i, 0, r.path.length - 1)],
      s = offset + 25 * i;
    const stopZone =
      !!layout?.blocks[s / 25]?.pads.length ||
      r.list.some((t) => s >= offset + t.s - 170 && s < offset + t.s + 30);
    let type = o.w[1];
    const sample = geometry.rows[i];
    const section = sections[clamp(i, 0, sections.length - 1)];
    const nextSection = sections[clamp(i + 1, 0, sections.length - 1)];
    const { radius, pitch, speed, cant } = sample || {
      radius: 0,
      pitch: 0,
      speed: geometry.rows[i < 0 ? 0 : r.path.length - 1].speed,
      cant: 0,
    };
    add(s, ".Curve " + radius + ";" + cant);
    add(s, ".Pitch " + pitch);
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
          ...o.p.slice(0, 2).map((x) => x.toFixed(8)),
          sample.dem.toFixed(2),
          lines[o.w[0]].replaceAll(",", " "),
          ["surface", "tunnel", "bridge"][type],
          radius,
          pitch,
          speed,
          s,
          cant,
          sample.kind,
          sample.height?.toFixed(3) ?? "",
          sample.source,
          sample.yaw.toFixed(10),
          sample.error.toFixed(3),
          sample.cross.toFixed(3),
          sample.previous.toFixed(3),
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
      ? type === 0
        ? []
        : [[stopZone ? -8 : -3.5, right]]
      : type === 2
        ? deckRanges(block, stopZone ? platform.side : 0)
        : [[L, R]];
    if (type === 2 && block && groups.length === 1) {
      // A short break in the adjacent OSM way at a portal must not cut
      // a hole in the deck. Limit the widening to the neighbouring spans.
      for (const k of [s / 25 - 1, s / 25 + 1]) {
        const b = layout.blocks[k];
        if (!b || b.pads.length) continue;
        const [left, right] = groups[0];
        groups[0] = [
          Math.min(left, Math.max(left - 10, Math.floor(b.left - 3.3))),
          Math.max(right, Math.min(right + 10, Math.ceil(b.right + 3.3))),
        ];
      }
    }
    for (const [l, h] of civil[i]?.bounds && !stopZone
      ? [civil[i].bounds]
      : groups) {
      if (type) {
        const sec = civil[i] || {};
        const stationBox = type === 1 && stopZone;
        const id = [
          "civil",
          type,
          l,
          h,
          +stationBox,
          +!!sec.entry,
          +!!sec.exit,
          +!!sec.steel,
          sec.label || "",
          type === 2 ? section.depth : 0,
          type === 2 ? nextSection.depth : 0,
          type === 2 ? +sec.pier : 0,
          type === 1 ? +sec.refuge : 0,
        ].join("_");
        if (stationBox && !block) place(s, hall);
        else
          place(
            s,
            object(id, () =>
              type === 2
                ? viaduct(l, h, sec, opt.lite, section.depth, nextSection.depth)
                : stationBox
                  ? frameObject(l, h, true, false)
                  : bore(l, h, sec, opt.lite),
            ),
          );
      }
      if (type !== 1 && (type === 2 || block?.parts.length)) {
        const yard =
          type === 0 &&
          block &&
          r.list.some((t) => Math.abs(s - offset - t.s) < 550);
        const y = type === 2 ? -0.46 : yard ? -0.345 : -0.48;
        const margin = (step) => {
          const other = layout?.blocks[s / 25 + step];
          return yard && other
            ? [
                Math.min(l, Math.floor(other.left - 3.4)),
                Math.max(h, Math.ceil(other.right + 3.4)),
              ]
            : [l, h];
        };
        const [a, b] = margin(-1),
          [c, d] = margin(1);
        place(
          s,
          object("yardBed" + [type, Number(!!yard), a, b, c, d].join("_"), () =>
            face(
              [
                [a + 0.3, y, 0],
                [b - 0.3, y, 0],
                [d - 0.3, y, 25],
                [c + 0.3, y, 25],
              ],
              yard ? "199,196,190" : "143,135,132",
              "gravel_floor_02",
              Math.max(1, Math.round((h - l) / 1.65)),
              15,
            ),
          ),
        );
      }
    }

    if (
      s === 0 ||
      section.depth !== sections[i - 1]?.depth ||
      section.depth !== nextSection.depth
    )
      add(s, ".Height " + section.depth);
    if (
      !type &&
      sample &&
      opt.scene &&
      !stopZone &&
      (section.sides.some(Boolean) ||
        (!nextSection.type && nextSection.sides.some(Boolean)) ||
        nextSection.depth > 0.5)
    ) {
      const key = [
        "bank22",
        ...section.edges,
        ...section.sides,
        +section.city,
        ...nextSection.edges,
        ...nextSection.sides,
        +nextSection.city,
        nextSection.type,
      ].join("_");
      place(
        s,
        object(key, () => earthMesh22(section, nextSection)),
      );
    }
    if (type === 1 && civil[i]?.entry) add(s, ".Brightness 95");
    if (type === 1 && civil[i]?.exit) add(s + 25, ".Brightness 255");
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
          for (const [left, right] of groups) {
            // A footing spans both blocks at a station boundary.
            const prev = layout.blocks[s / 25 - 1];
            const guard =
              !type && prev && (prev.pads.length || block.pads.length);
            const L = guard
              ? Math.min(left, Math.floor(prev.left - 3.4))
              : left;
            const R = guard
              ? Math.max(right, Math.ceil(prev.right + 3.4))
              : right;
            if (
              opt.detail &&
              !opt.lite &&
              !type &&
              !stopZone &&
              s - lastWeight >= 950 &&
              s >= 250
            ) {
              place(s, object("tension", tensioner), L);
              env.record(s, "tension", L);
              lastWeight = s;
            }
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
                !guard &&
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
          const hanger = object("hanger" + phase, () =>
            railhanger(phase, opt.lite),
          );
          place(s, hanger);
          for (const p of live)
            if (Math.abs(p.x) > 1.7)
              add(s, ".FreeObj " + p.rail + ";" + hanger + ";0;0;0");
        }
      } else if (type !== 1 && phase % 2 === 0) {
        if (
          opt.detail &&
          !opt.lite &&
          !type &&
          !stopZone &&
          s - lastWeight >= 950 &&
          s >= 250
        ) {
          place(s, object("tension", tensioner), -3.35);
          env.record(s, "tension", -3.35);
          lastWeight = s;
        }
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
      if (!opt.lite && i >= 0 && i < r.path.length && !stopZone) {
        for (const side of [-1, 1]) {
          const edge = side < 0 ? vl : vr;
          place(
            s,
            object("serviceStrip" + side, () => serviceStrip(side)),
            edge,
          );
          env.record(s + 12, "manhole", cm(edge + side * 6.96));
          if (city && i % 16 === (side < 0 ? 5 : 12)) {
            const gate = edge + side * 8;
            place(s + 12, object("serviceGate", gateModel), gate);
            env.record(s + 12, "maintenance_gate", gate);
          }
        }
      }
      if (
        !stopZone &&
        i >= 0 &&
        i < r.path.length &&
        s - lastCab >= (block?.joins.length ? 75 : 225)
      ) {
        const t = cabIndex++ % 2,
          x = vl - 4.8;
        place(
          s + 8,
          object("cabinet" + t, () => equipment(t)),
          x,
        );
        env.record(s + 8, t ? "telecom" : "power", x);
        if (!opt.lite) {
          place(
            s + 6,
            object(
              "relayMarker",
              () =>
                box(-0.16, -0.53, -0.145, 0.32, 0.82, 0.29, grey) +
                box(-0.2, 0.29, -0.19, 0.4, 0.09, 0.38, gold) +
                box(-0.17, 0.08, -0.15, 0.34, 0.1, 0.3, dark),
            ),
            x,
          );
          env.record(s + 6, "relay_marker", x);
        }
        lastCab = s;
      }
      for (const { s: at, x, k } of env.byPosition.get(s / 25) || []) {
        if (x > vl - 10 && x < vr + 10) continue;
        const variant = Math.abs(Math.round(x + at)) % 2;
        if (k === 2)
          place(
            at,
            object("grove" + variant, () => grove(variant)),
            x,
          );
        else
          place(
            at,
            object("meadow", () =>
              [-3, 0, 3]
                .map((z) =>
                  face(
                    [
                      [-5, -0.51, z],
                      [5, -0.51, z],
                      [5, 0.44, z],
                      [-5, 0.44, z],
                    ],
                    white,
                    "weeds",
                    4,
                    1,
                  ),
                )
                .join(""),
            ),
            x,
          );
        env.record(at, k === 2 ? "tree" : "grass", x, "OSM");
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
    const mapped = opt.lite
      ? null
      : urbanBuildings(r, opt, env, files, folder, object, place, write, noise);
    for (const { s, x, v } of r.buildings) {
      if (mapped?.has(v)) continue;
      if (
        layout?.halls?.some((t) =>
          hallSections(t.poly, s + offset - t.origin).some(
            ([a, b]) => x >= a - 3 && x <= b + 3,
          ),
        )
      )
        continue;
      const tagged = env.use(v),
        use =
          tagged ||
          (v[4] >= 34 || v[2] + v[3] > 55 ? 1 : v[2] + v[3] < 24 ? 3 : 5);
      let w = clamp(Math.round(v[2] / 5) * 5, 5, Math.min(40, Math.abs(x) - 8)),
        d = clamp(Math.round(v[3] / 5) * 5, 5, 35),
        h = clamp(
          Math.round((v[4] || [0, 40, 8, 8, 8, 20][use]) / 4) * 4,
          4,
          120,
        ),
        style = [0, 2, 1, 0, 4, 3][use],
        variant = Math.abs(x + s) % 4;
      const nearby = layout?.blocks[Math.round((s + offset) / 25)];
      if (nearby && x + w / 2 > nearby.left - 4 && x - w / 2 < nearby.right + 4)
        continue;
      env.record(
        s + offset,
        ["", "apartment", "shop", "house", "industrial", "office"][use],
        x,
        tagged ? "OSM-use" : "estimated-use",
      );
      place(
        s + offset,
        object(
          "b" + [w, d, h, style, use === 2 ? variant : 0].join("_"),
          () => {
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
            if (!opt.lite) {
              if (use === 1) {
                for (const a of [-w / 2, w / 2 - 0.95]) {
                  mesh += box(
                    a,
                    0,
                    -d / 2 - 0.22,
                    0.95,
                    h,
                    0.21,
                    "201,198,183",
                  );
                  mesh += box(
                    a,
                    h * 0.62,
                    -d / 2 - 0.23,
                    0.95,
                    h * 0.35,
                    0.22,
                    "94,127,145",
                  );
                }
                mesh += box(
                  -w / 2,
                  h - 0.5,
                  -d / 2 - 0.25,
                  w,
                  0.4,
                  d + 0.5,
                  "79,102,114",
                );
              } else if (use === 2) {
                const f = -d / 2 - 0.05;
                mesh += face(
                  [
                    [-w / 2, 2.1, f],
                    [w / 2, 2.1, f],
                    [w / 2, 3.6, f],
                    [-w / 2, 3.6, f],
                  ],
                  white,
                  "shop" + variant,
                  Math.max(1, Math.round(w / 7)),
                  1,
                );
                mesh += box(-w / 2, 2, -d / 2 - 0.75, w, 0.1, 0.78, dark);
              } else if (use === 3) {
                for (const q of [-1, 1]) {
                  const a = q * (w / 2 + 0.35);
                  mesh += face(
                    [
                      [a, h + 0.3, -d / 2 - 0.35],
                      [a, h + 0.3, d / 2 + 0.35],
                      [0, h + 2, d / 2 + 0.35],
                      [0, h + 2, -d / 2 - 0.35],
                    ],
                    "101,76,64",
                  );
                  const z = q * (d / 2);
                  mesh += face(
                    [
                      [-w / 2, h + 0.27, z],
                      [w / 2, h + 0.27, z],
                      [0.01, h + 2, z],
                      [-0.01, h + 2, z],
                    ],
                    "163,132,106",
                  );
                }
              }
            }
            return mesh;
          },
        ),
        x,
        r.path[clamp(Math.floor(s / 25), 0, r.path.length - 1)].w[1] === 2
          ? -9.5
          : 0,
      );
    }
  }
  env.finish();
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
      " / Korea Rail Studio 0.32 " +
      (simulation21 ? "의성 복선 가정 (개통 미확인)" : "") +
      " / © OpenStreetMap contributors",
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
          ".Rail(4) " + code + "\\foundation.csv",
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
      geometry.clipped +
      "\nprofile.csv에 25m별 선형과 추정 고도, fit.json에 지도 오차가 있습니다.\n" +
      "\n" +
      document.querySelector("footer").innerText +
      "\n" +
      document.getElementById("credit").textContent,
  );
  if (opt.sky) used.add("sky");
  for (const name of used) {
    files[folder + name + ".jpg"] = [
      Uint8Array.from(atob(materials[name]), (v) => v.charCodeAt(0)),
      { level: 0 },
    ];
  }
  return fflate.zipSync(files, { level: 3 });
}
