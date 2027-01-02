// Independent observation graph. Nodes reference trace samples, never OSM
// routable nodes. Inferred links cannot authorize a change of running track.
function graph30(r, multi) {
  const nodes = multi.points.map(({ i, d, id, strength, role }, n) => ({
    n,
    i,
    d,
    id,
    strength,
    role,
  }));
  const links = [],
    heads = new Map(),
    tails = [],
    byIndex = new Map(),
    chains = new Map();
  for (const p of nodes) {
    if (!chains.has(p.id)) chains.set(p.id, []);
    chains.get(p.id).push(p);
    if (!byIndex.has(p.i)) byIndex.set(p.i, []);
    byIndex.get(p.i).push(p);
  }
  function edge(a, b, kind) {
    links.push({ a: a.n, b: b.n, kind });
  }
  for (const t of chains.values()) {
    const p = t[0];
    if (!heads.has(p.i)) heads.set(p.i, []);
    heads.get(p.i).push(t);
    tails.push(t);
    for (let k = 1; k < t.length; k++) edge(t[k - 1], t[k], "observed");
  }
  // Bridge a short occlusion only with compatible tangents, no nearby
  // alternative, no tunnel and no crossed rail. Keep both endpoints unique.
  const choices = [];
  for (const t of tails) {
    const a = t.at(-1),
      u = (a.d - t.at(-3).d) / 2;
    for (const step of [2, 3]) {
      const k = a.i + step;
      if (r.path.slice(a.i, k + 1).some((o) => o.w[1] === 1)) continue;
      for (const q of heads.get(k) ?? []) {
        const b = q[0],
          v = (q[2].d - b.d) / 2;
        const error = Math.max(
          Math.abs(a.d + u * step - b.d),
          Math.abs(b.d - v * step - a.d),
        );
        if (error > 0.86 || Math.abs(u - v) > 0.43 || Math.abs(a.d - b.d) > 1.6)
          continue;
        let clear = true;
        for (let j = 1; j < step; j++) {
          const d = a.d + ((b.d - a.d) * j) / step;
          if (byIndex.get(a.i + j)?.some((p) => Math.abs(p.d - d) < 2.8))
            clear = false;
        }
        if (clear) choices.push({ a, b, cost: error + 0.25 * step });
      }
    }
  }
  const used = new Set();
  for (const { a, b } of choices.sort((x, y) => x.cost - y.cost)) {
    if (used.has(a.n) || used.has(b.n)) continue;
    used.add(a.n);
    used.add(b.n);
    edge(a, b, "gap");
  }
  // A candidate toe must converge toward the same neighbouring track over
  // three consecutive sections. Project it only within a short visible range.
  for (const t of chains.values())
    for (const dir of [-1, 1]) {
      const [a, b, c] = dir > 0 ? t : t.slice(-3).reverse();
      if (used.has(a.n)) continue;
      for (const near of byIndex.get(a.i)) {
        if (near.id === a.id) continue;
        const gaps = [a, b, c].map(
          (p) => p.d - byIndex.get(p.i)?.find((v) => v.id === near.id)?.d,
        );
        const [x, y, z] = gaps.map(Math.abs),
          slope = (z - x) / 50;
        if (!(
          x < 4.65 &&
          x < y &&
          y < z &&
          slope >= 0.033 &&
          slope < 0.19 &&
          x / slope < 100 &&
          gaps[0] * gaps[2] > 0
        ))
          continue;
        const toe = Math.round((a.i * 25 - (dir * x) / slope) / 25);
        const q = byIndex.get(toe)?.find((p) => p.id === near.id);
        if (
          !q ||
          r.path
            .slice(Math.min(toe, a.i), Math.max(toe, a.i) + 1)
            .some((o) => o.w[1] === 1)
        )
          continue;
        edge(q, a, "branch");
        // Keep the image graph independent, but record corroborating
        // mapped pointwork with the same facing direction and stock position.
        const match = r.layout?.turnouts
          ?.filter(
            (t) =>
              t.dir === dir &&
              Math.abs(t.s - 250 - toe * 25) <= 30 &&
              Math.abs(t.stock(0) - q.d) <= 1.5,
          )
          .sort(
            (u, v) =>
              Math.abs(u.s - 250 - toe * 25) - Math.abs(v.s - 250 - toe * 25),
          )[0];
        if (match) links.at(-1).turnout = match.id;
        break;
      }
    }
  const candidates = [];
  for (const t of chains.values()) {
    if (
      t.length < 5 ||
      t.filter((p) => p.role === "unmapped" && p.strength >= 6).length <
        t.length * 0.8
    )
      continue;
    if (
      t.some(
        (p, k) =>
          Math.abs(p.d) < 3.4 || (k && Math.abs(p.d - t[k - 1].d) > 0.6),
      )
    )
      continue;
    candidates.push(t[0].id);
  }
  return { nodes, links, candidates };
}

// The transverse section is half-open so splitting a line at a joint does
// not count it twice. Include custom meshes as well as numbered OpenBVE rails.
function section30(layout, i) {
  const b = layout.blocks[i + 10],
    s = 250 + i * 25,
    rails = [{ chain: 0, x: 0, role: "driven" }];
  if (!b) return [];
  for (const p of b.parts) {
    if (p.s > s + 0.001 || p.end <= s + 0.001 || p.extension) continue;
    const x = p.x;
    if (Math.abs(x) > 25 || rails.some((v) => Math.abs(v.x - x) < 0.18))
      continue;
    const platform = b.pads?.some(
      (q) => Math.min(Math.abs(q.a - x), Math.abs(q.b - x)) < 2.5,
    );
    rails.push({
      chain: p.chain,
      x,
      role: platform ? "platform" : p.row[3] || "parallel",
    });
  }
  return rails.sort((a, b) => a.x - b.x);
}

function compare30(r, i) {
  const rails = section30(r.layout, i),
    obs = r.trace25?.multi?.byIndex.get(i) ?? [];
  const taken = new Set();
  for (const p of obs) {
    const q = rails
      .filter((v) => !taken.has(v) && Math.abs(v.x - p.d) <= 1.45)
      .sort((a, b) => Math.abs(a.x - p.d) - Math.abs(b.x - p.d))[0];
    if (q) taken.add(q);
  }
  return { rails, seen: obs.length, matched: taken.size };
}
function write30(r, write, profile) {
  const graph = r.trace25?.multi?.graph30;
  if (graph) write("image-graph30.json", JSON.stringify(graph));
  if (!r.layout) return;
  const rows = [
    "distance_m,generated,detected,matched,offsets_m,roles,section,geometry",
  ];
  const special = new Map();
  for (const t of r.layout.turnouts) {
    const a = t.s - 250,
      b = a + t.reach * t.dir;
    for (
      let j = Math.floor(Math.min(a, b) / 25);
      j <= Math.floor(Math.max(a, b) / 25);
      j++
    ) {
      if (special.get(j) !== "crossover")
        special.set(j, t.kind === "crossover" ? "crossover" : "turnout");
    }
  }
  for (let i = 0; i < r.path.length; i++) {
    const { rails, seen, matched } = compare30(r, i);
    rows.push(
      [
        i * 25,
        rails.length,
        graph ? seen : "",
        graph ? matched : "",
        rails.map((v) => v.x).join("|"),
        rails.map((v) => v.role).join("|"),
        rails.length === 1
          ? "single"
          : rails.length === 2
            ? "double"
            : "multiple",
        special.get(i) ?? (profile[i].radius ? "curve" : "straight"),
      ].join(","),
    );
  }
  write("sections30.csv", rows.join("\r\n"));
}
