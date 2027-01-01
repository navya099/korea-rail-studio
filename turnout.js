// Work in the coordinates of the exported rails (including the driven axis).
// Only a shared three-leg node can start a single turnout. A crossing of
// projected lines alone is not evidence of a switch.
function mapTurnouts(blocks, starts, ends, axis, degree) {
  const result = [],
    chains = new Map();
  for (const b of blocks)
    for (const p of b.parts) {
      if (!chains.has(p.chain)) chains.set(p.chain, []);
      chains.get(p.chain).push(p);
    }
  for (const node of blocks.flatMap((b) => b.joins)) {
    const { id, s } = node;
    if (degree[id] !== 3) continue;
    const onAxis = axis.has(id);
    for (const dir of [1, -1]) {
      const legs = (dir > 0 ? starts : ends).get(id) || [];
      if (legs.length !== (onAxis ? 1 : 2)) continue;
      const branch = legs.find((l) => !(dir > 0 ? l.prev : l.next));
      const main = legs.find((l) => l !== branch);
      if (!branch || (!main && !onAxis)) continue;
      const range = (p) =>
        !p.extension &&
        p.s < s + (dir > 0 ? 56 : 0) &&
        p.end > s - (dir < 0 ? 56 : 0);
      const parts = (chains.get(branch.chain) || []).filter(range);
      const through = (chains.get(main?.chain) || []).filter(range);
      const at = (list, d) => {
        const z = s + dir * d;
        const p = list.find((p) => p.s <= z + 0.025 && p.end >= z - 0.025);
        return p ? lateralAt(p, z) : NaN;
      };
      const stock = (d) => (onAxis ? 0 : at(through, d));
      const gap = (d) => at(parts, d) - stock(d);
      if (!(Math.abs(gap(0)) < 0.18)) continue;
      // The centre lines of the two 73 mm rail heads cross at 1508 mm.
      let d = 0;
      while (d < 48 && Math.abs(gap(d)) < 1.508) d += 0.25;
      if (d < 6 || d >= 48 || !Number.isFinite(gap(d))) continue;
      const hand = Math.sign(gap(d));
      const frog =
        d - (0.25 * (gap(d) - hand * 1.508)) / (gap(d) - gap(d - 0.25));
      const slope = (hand * (gap(frog + 2) - gap(frog - 2))) / 4;
      if (!(slope >= 0.032 && slope <= 0.2)) continue;
      const number = [8, 10, 12, 15].reduce((a, b) =>
        Math.abs(1 / b - slope) < Math.abs(1 / a - slope) ? b : a,
      );
      const reach = Math.min(54, frog + 5);
      const t = {
        id,
        s,
        dir,
        hand,
        frog,
        slope,
        number,
        reach,
        stock,
        chain: branch.chain,
        base: main?.chain || 0,
        way: branch.row[0],
      };
      for (const p of parts)
        if ((dir > 0 ? p.s - s : s - p.end) < reach)
          (p.switches ??= []).push(t);
      node.turnout = t;
      result.push(t);
      break;
    }
  }
  // Match opposing toes only on the same continuous mapped branch.
  for (const t of result) {
    if (t.dir < 0) continue;
    const q = result.find(
      (q) =>
        q.chain === t.chain &&
        q.dir < 0 &&
        q.s > t.s &&
        q.s - t.s <= 160 &&
        q.s - t.s > t.frog + q.frog &&
        !q.pair,
    );
    if (!q) continue;
    let end = t.s;
    for (const p of chains.get(t.chain))
      if (!p.extension && p.s <= end + 0.03) end = Math.max(end, p.end);
    if (end < q.s - 0.03) continue;
    t.pair = q.id;
    q.pair = t.id;
    t.kind = q.kind =
      t.base !== q.base && t.hand !== q.hand ? "crossover" : "paired";
  }
  return result;
}
function lateralAt(p, z) {
  return p.x + ((p.y - p.x) * (z - p.s)) / (p.end - p.s);
}
function turnoutReport(rows) {
  return [
    "route_m,node_index,osm_branch_way,branch_chain,through_chain,direction,hand,estimated_number,frog_m,angle_deg,kind,paired_node",
    ...rows.map((t) =>
      [
        cm(t.s),
        t.id,
        t.way,
        t.chain,
        t.base,
        t.dir,
        t.dir * t.hand > 0 ? "R" : "L",
        t.number,
        cm(t.s + t.dir * t.frog),
        cm((Math.atan(t.slope) * 180) / Math.PI),
        t.kind || "single",
        t.pair ?? "",
      ].join(","),
    ),
  ].join("\r\n");
}

// Split at block boundaries to follow OpenBVE's changing heading and pitch.
// The driven stock rails remain continuous. Cut the diverging rail at the frog.
function pointwork(p, origin, slab, lite) {
  const x = (z) => lateralAt(p, z),
    local = (z) => z - origin;
  let m = "";
  const panel = (a, b, u, v, w, h, y, Y = y) => [
    [u - w, y, local(a)],
    [u + w, Y, local(a)],
    [v + h, Y, local(b)],
    [v - h, y, local(b)],
  ];
  const bed = slab ? "slab" : "gravel_floor_02";
  m += face(
    panel(p.s, p.end, p.x, p.y, 1.65, 1.65, -0.252),
    slab ? white : "143,135,132",
    bed,
    2,
    (p.end - p.s) / 1.667,
  );
  for (const sign of [-1, 1])
    m += face(
      panel(
        p.s,
        p.end,
        p.x + sign * 1.825,
        p.y + sign * 1.825,
        0.175,
        0.175,
        sign > 0 ? -0.252 : -0.51,
        sign > 0 ? -0.51 : -0.252,
      ),
      "159,154,152",
      "gravel_floor_02",
      0.14,
      (p.end - p.s) / 2.5,
    );
  function steel(a, b, u, v, w = 0.0365, h = w, top = -0.003) {
    if (Math.abs(b - a) < 0.0001) return;
    const cap = panel(a, b, u, v, w, h, top);
    const lower = panel(a, b, u, v, w, h, top - 0.045);
    m +=
      quads([cap], "211,214,209") +
      quads(
        [
          [cap[0], cap[3], lower[3], lower[0]],
          [cap[1], cap[2], lower[2], lower[1]],
        ],
        "120,91,72",
      );
    const web = panel(a, b, u, v, 0.009, 0.009, -0.157);
    m += quads(
      [
        [lower[0], lower[3], web[3], web[0]],
        [lower[1], lower[2], web[2], web[1]],
      ],
      "112,70,49",
    );
    if (!lite)
      m += quads([panel(a, b, u, v, w * 2, h * 2, -0.159)], "94,70,55");
  }
  const dist = (t, z) => (z - t.s) * t.dir;
  const nearest = (z) =>
    p.switches
      .filter((t) => dist(t, z) >= -0.001 && dist(t, z) <= t.reach)
      .sort((a, b) => dist(a, z) - dist(b, z))[0];
  const cuts = [p.s, p.end];
  for (const t of p.switches) {
    const f = t.frog,
      slot = 0.056 / t.slope;
    for (const d of [
      0,
      2,
      t.number * 0.54,
      f - 2.85,
      f - 1.5,
      f - slot - 1.4,
      f - slot,
      f,
      f + slot,
      f + slot + 1.4,
      f + 1.5,
      f + 2.85,
      t.reach,
    ]) {
      const z = t.s + d * t.dir;
      if (z > p.s && z < p.end) cuts.push(z);
    }
  }
  cuts.sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1],
      b = cuts[i],
      mid = (a + b) / 2,
      t = nearest(mid);
    for (const side of [-1, 1]) {
      const center = (z) => x(z) + side * 0.754;
      if (!t) {
        steel(a, b, center(a), center(b));
        continue;
      }
      const inner = side === -t.hand,
        slot = 0.056 / t.slope;
      const delta = dist(t, mid) - t.frog;
      if (inner && Math.abs(delta) < slot) continue;
      const width = (z) =>
        0.005 +
        0.0315 *
          Math.min(
            1,
            Math.max(0, dist(t, z) / (0.54 * t.number)),
            inner
              ? Math.max(0, (Math.abs(dist(t, z) - t.frog) - slot) / 1.4)
              : 1,
          );
      // Offset the open tongue toward the gauge side at the toe.
      const tip = (z) =>
        center(z) +
        (inner
          ? t.hand * 0.105 * Math.max(0, 1 - dist(t, z) / (0.54 * t.number))
          : 0);
      steel(a, b, tip(a), tip(b), width(a), width(b));
    }
    if (!t) continue;
    const stock = (z) => t.stock(dist(t, z));
    const offset = dist(t, mid) - t.frog;
    if (Math.abs(offset) < 2.85 && Number.isFinite(stock(a) + stock(b))) {
      // Flared check rails opposite the crossing and two short wing rails.
      const inset = (z) =>
        0.117 + 0.065 * Math.max(0, Math.abs(dist(t, z) - t.frog) - 1.5);
      for (const sign of [-1, 1]) {
        const guard = (z) =>
          (sign > 0 ? x(z) : stock(z)) + sign * t.hand * (0.754 - inset(z));
        steel(a, b, guard(a), guard(b), 0.028, 0.028, 0.008);
      }
      const wing = (z) =>
        stock(z) +
        t.hand *
          (0.754 +
            Math.sign(offset) *
              (0.115 +
                0.04 * Math.max(0, Math.abs(dist(t, z) - t.frog) - 1.5)));
      steel(a, b, wing(a), wing(b), 0.026, 0.026, -0.008);
    }
  }
  // Use the same 625 mm sleeper grid as the running line.
  for (let z = origin + 0.3125; z < origin + 25; z += 0.625) {
    if (z < p.s || z >= p.end) continue;
    const t = nearest(z),
      c = x(z),
      ref = t?.stock(dist(t, z));
    const base = Number.isFinite(ref) && Math.abs(ref - c) < 2.95 ? ref : c;
    const l = Math.min(base, c) - 1.28,
      r = Math.max(base, c) + 1.28;
    m += face(
      panel(
        z - 0.13,
        z + 0.13,
        (l + r) / 2,
        (l + r) / 2,
        (r - l) / 2,
        (r - l) / 2,
        -0.174,
      ),
      white,
      "tie",
    );
    if (!lite) {
      m += box(l, -0.25, local(z) - 0.129, r - l, 0.074, 0.258, "115,110,99");
      for (const side of [-1, 1])
        m += box(
          c + side * 0.754 - 0.15,
          -0.173,
          local(z) - 0.095,
          0.3,
          0.023,
          0.19,
          "76,65,54",
        );
    }
  }
  for (const t of p.switches) {
    const z = t.s + t.dir * 1.25;
    if (z < p.s || z >= p.end) continue;
    const c = x(z),
      motor = c - t.hand * 1.56,
      a = local(z);
    m +=
      box(Math.min(c - 1, motor), -0.123, a - 0.045, 2.56, 0.055, 0.09, dark) +
      box(motor - 0.245, -0.185, a - 0.43, 0.49, 0.245, 0.86, "77,82,80") +
      box(motor - 0.23, 0.06, a - 0.41, 0.46, 0.046, 0.82, "155,157,146") +
      box(motor - 0.2, 0.107, a - 0.09, 0.4, 0.01, 0.18, gold);
    for (const k of [-1, 1])
      m += box(motor - 0.24, 0.106, a + k * 0.31, 0.48, 0.033, 0.032, dark);
  }
  return m;
}
