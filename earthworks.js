// Ground elevations are DEM estimates. Keep the rendered clearance separate from
// the fitted rail elevation: a DEM cell may contain a bridge deck or a roof.
function civilSections22(r, geometry, opt, urban, write) {
  const raw = r.path.map((o, i) => {
    const p = geometry.rows[i],
      b = opt.layout?.blocks[i + 10],
      at = frame(o).at;
    const reference = opt.slope && p.height != null ? p.height : p.dem;
    const delta = reference - p.dem;
    const edges = [
      Math.floor(b?.left || 0) - 8,
      Math.ceil(b?.right || (opt.dual ? 4 : 0)) + 8,
    ];
    const sides = edges.map((x) => {
      const side = Math.sign(x);
      return (
        0.5 * at(x + side * 16) +
        0.3 * at(x + side * 32) +
        0.2 * at(x + side * 8) -
        reference
      );
    });
    const zone =
      !!b?.pads.length || r.list.some((t) => Math.abs(o.s - t.s) < 205);
    return { edges, sides, delta, type: o.w[1], zone, city: urban.has(i) };
  });
  const sections = raw.map((q, i) => {
    const window = raw
      .slice(Math.max(0, i - 3), i + 4)
      .filter((v) => v.type === q.type);
    const median = (fn) =>
      window.map(fn).sort((a, b) => a - b)[window.length >> 1];
    const sides = q.sides.map((s, k) => {
      if (!opt.scene || q.type || q.zone) return 0;
      const v = median((p) => p.sides[k]);
      if (q.city && v < 3) return 0;
      return v > 2
        ? clamp(Math.round(v), 2, q.city ? 5 : 17)
        : v < -2
          ? clamp(Math.round(v), -12, -2)
          : 0;
    });
    const depth =
      q.type === 2
        ? clamp(Math.round(median((p) => p.delta)), 6, 36)
        : Math.max(0.5, -Math.min(...sides));
    return { ...q, sides, depth };
  });
  // Limit ground steps at abutments and blend embankment ends.
  for (const step of [1, -1]) {
    for (
      let i = step > 0 ? 1 : sections.length - 2;
      i >= 0 && i < sections.length;
      i += step
    ) {
      const p = sections[i],
        prev = sections[i - step];
      if (p.type === 2) p.depth = Math.min(p.depth, Math.floor(prev.depth + 6));
      else if (!p.type) p.depth = Math.min(p.depth, Math.floor(prev.depth + 2));
    }
  }
  const table = [
    "viewer_m,type,dem_m,rail_m,rail_minus_dem_m,render_depth_m,left_relief_m,right_relief_m,left_work,right_work,grade_permille,grade_step_permille,vertical_radius_m",
  ];
  sections.forEach((q, i) => {
    const p = geometry.rows[i],
      step = cm(p.pitch - (geometry.rows[i - 1]?.pitch ?? 0));
    q.work = q.sides.map((v) =>
      v > 0 ? (q.city ? "wall" : "cut") : v < 0 ? "fill" : "level",
    );
    q.sides = q.sides.map((v) => (v < 0 ? -q.depth : v));
    table.push(
      [
        250 + 25 * i,
        ["surface", "tunnel", "bridge"][q.type],
        cm(p.dem),
        p.height == null ? "" : cm(p.height),
        opt.slope && p.height != null ? cm(q.delta) : "",
        q.depth,
        ...q.sides,
        ...q.work,
        p.pitch,
        step,
        step ? Math.round(25000 / Math.abs(step)) : "",
      ].join(","),
    );
  });
  write("civil-profile.csv", table.join("\r\n"));
  return sections;
}

function earthMesh22(q, next) {
  const [left, right] = q.edges;
  let mesh = "";
  if (q.depth > 0.5 || next.depth > 0.5)
    mesh += face(
      [
        [left, -0.48, -0.3],
        [right, -0.48, -0.3],
        [right, -0.48, 25.3],
        [left, -0.48, 25.3],
      ],
      "150,145,136",
      "gravel_floor_02",
      (right - left) / 1.7,
      15,
    );
  for (let k = 0; k < 2; k++) {
    const side = k ? 1 : -1,
      x = q.edges[k],
      limit = next.type ? x : next.edges[k];
    const h = q.sides[k],
      t = next.type ? h : next.sides[k];
    if (!h && !t) {
      if (q.depth > 0.5 || next.depth > 0.5)
        mesh += face(
          [
            [x, -0.47, 0],
            [limit, -0.47, 25],
            [limit + side * 12, -next.depth - 0.3, 25],
            [x + side * 12, -q.depth - 0.3, 0],
          ],
          white,
          "field",
          2,
          1,
        );
      continue;
    }
    const cut = Math.max(h, t) > 0;
    const H = Math.max(0, h),
      T = Math.max(0, t);
    const foot = (u, z) => (z ? limit : x) + side * u;
    const strip = (a, b, tex, u, v, tint = white) => {
      const pt = (p, i) => [cm(foot(p[0], i)), cm(p[1]), i ? 25.4 : -0.4];
      mesh += face(
        [pt(a[0], 0), pt(a[1], 1), pt(b[1], 1), pt(b[0], 0)],
        tint,
        tex,
        u,
        v,
      );
    };
    const pair = (a, b) => [a, b ?? a];
    const start = pair([0, -0.44]);
    if (h < 0 || t < 0) {
      const toe = [h, t].map((v) => [
        Math.max(1, -v * 1.7),
        Math.min(-0.6, v - 0.25),
      ]);
      const shoulder = toe.map(([d, y]) => [d * 0.3, (y + 0.44) * 0.3 - 0.44]);
      strip(start, shoulder, "riprap", 5, 1);
      strip(shoulder, toe, "field", 3, 1.2, "197,208,170");
      for (let j = 0; j < 2; j++) {
        const z = j ? 25 : 0;
        mesh += face(
          [
            [foot(0, j), -0.45, z],
            [foot(toe[j][0], j), toe[j][1], z],
            [foot(toe[j][0], j), -14, z],
            [foot(0, j), -14, z],
          ],
          white,
          "riprap",
          2,
          3,
        );
      }
    }
    if (!cut) continue;
    const wall = q.city || next.city;
    const top = [H, T].map((y) => [
      0.25 + y * 0.09,
      Math.min(y, wall ? 5 : 2.4),
    ]);
    strip(start, top, "concrete_wall_004", 5, 1.2);
    strip(
      top,
      top.map(([d, y]) => [d + 0.42, y + 0.02]),
      "concreteWall",
      5,
      0.2,
    );
    const max = Math.max(H, T);
    const tiers = Math.max(1, Math.ceil((max - 2.4) / 5));
    let last = top.map(([d, y]) => [d + 0.42, y + 0.02]);
    for (let j = 1; j <= tiers; j++) {
      const crest = [H, T].map((y, i) => {
        const rise = Math.max(0, y - top[i][1]);
        return [
          top[i][0] + 0.42 + (rise * 1.18 * j) / tiers + 1.15 * (j - 1),
          top[i][1] + (rise * j) / tiers + 0.02,
        ];
      });
      strip(
        last,
        crest,
        j === 1 && max > 8 ? "riprap" : "field",
        4,
        1.4,
        "197,207,184",
      );
      last = crest.map(([d, y]) => [d + 1.15, y]);
      strip(crest, last, "field", 4, 0.3);
    }
    strip(
      last,
      last.map(([d, y]) => [d + 14, y * 0.78]),
      "forest",
      2,
      0.7,
    );
    strip(
      last.map(([d, y]) => [d + 14, y * 0.78]),
      pair([49, -1]),
      "forest",
      2,
      1,
    );
    // Close the ends below the crest, where the adjacent terrain is culled.
    for (let j = 0; j < 2; j++) {
      const z = j ? 25.35 : -0.35,
        [d, y] = last[j];
      mesh += face(
        [
          [foot(d, j), y, z],
          [foot(d + 14, j), y * 0.78, z],
          [foot(d + 14, j), -1, z],
          [foot(d, j), -1, z],
        ],
        white,
        "forest",
        1,
        1,
      );
    }
    if (Math.min(H, T) > 1) {
      for (let j = 0; j < 10; j++) {
        const z = 1.25 + 2.5 * j;
        mesh += box(foot(0.026, 0) - 0.065, 0.35, z, 0.13, 0.11, 0.15, dark);
      }
      if (!wall && max >= 7) {
        for (let j = 0; j <= 5; j++)
          mesh += box(x - 0.034, 2.28, j * 5, 0.068, 1.15, 0.08, "78,86,80");
        for (const y of [2.45, 2.88, 3.32])
          mesh += box(x - 0.022, y, 0, 0.044, 0.04, 25, dark);
      }
    }
  }
  return mesh;
}
