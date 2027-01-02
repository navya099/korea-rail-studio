// Sample one transverse profile per metre and reuse it for all gauge pairs.
// Pixel holes remain NaN. A seam with a missing tile is never a rail edge.
function peaks29(pixel) {
  const dark = new Float32Array(397),
    light = new Float32Array(397);
  for (let k = -8; k <= 8; k++) {
    const row = Float32Array.from({ length: 417 }, (_, j) =>
      pixel(k, (j - 208) * 0.12),
    );
    for (let j = 10; j < 407; j++) {
      const a = row[j - 10] - row[j - 6],
        b = row[j - 2] - row[j - 6],
        c = row[j + 2] - row[j + 6],
        e = row[j + 10] - row[j + 6];
      dark[j - 10] += Math.max(0, Math.min(a, b, c, e, 100));
      light[j - 10] += Math.max(0, Math.min(-a, -b, -c, -e, 100));
    }
  }
  const s = dark.map((v, j) => Math.max(v, light[j]) / 17),
    peaks = [];
  for (let j = 1; j < s.length - 1; j++) {
    if (s[j] >= 4.6 && s[j] >= s[j - 1] && s[j] > s[j + 1])
      peaks.push([
        Math.round((j - 198) * 12) / 100,
        Math.round(s[j] * 10) / 10,
      ]);
  }
  const keep = [];
  for (const p of peaks.sort((a, b) => b[1] - a[1]))
    if (keep.every((q) => Math.abs(p[0] - q[0]) >= 2.75)) keep.push(p);
  return keep.sort((a, b) => a[0] - b[0]);
}

// Match a detection to at most one track. Never continue across a gap,
// a tunnel, or a reversal of left/right order.
function chains29(samples) {
  const chains = [];
  let active = [];
  for (const [i, peaks] of samples) {
    const edges = [],
      next = [],
      used = new Set(),
      seen = new Set();
    active.forEach((t) => {
      const last = t.at(-1);
      if (last.i !== i - 1) return;
      const slope = t.length > 1 ? last.d - t.at(-2).d : 0;
      peaks.forEach(([d], j) => {
        const err = Math.abs(d - last.d - 0.5 * slope);
        if (Math.abs(d - last.d) <= 1.55 && err <= 1.35)
          edges.push({ t, j, err });
      });
    });
    for (const { t, j } of edges.sort((a, b) => a.err - b.err)) {
      if (used.has(t) || seen.has(j)) continue;
      seen.add(j);
      used.add(t);
      t.push({ i, d: peaks[j][0], strength: peaks[j][1] });
      next.push(t);
    }
    peaks.forEach(([d, strength], j) => {
      if (seen.has(j)) return;
      const t = [{ i, d, strength }];
      chains.push(t);
      next.push(t);
    });
    active = next;
  }
  return chains.filter((t) => t.length >= 3);
}

function classify29(r, samples) {
  const chains = chains29(samples),
    points = [],
    byIndex = new Map();
  let id = 0,
    branches = 0;
  for (const track of chains) {
    id++;
    for (const p of track) {
      const b = r.layout?.blocks[p.i + 10],
        s = 250 + 25 * p.i;
      let nearest = Math.abs(p.d),
        chain = 0;
      for (const v of b?.parts ?? []) {
        if (v.extension || v.s > s + 0.05) continue;
        if (Math.abs(v.x - p.d) < nearest) {
          nearest = Math.abs(v.x - p.d);
          chain = v.chain;
        }
      }
      p.id = id;
      p.strong = track.length >= 4 && p.strength >= 6 && nearest <= 1.1;
      p.role =
        nearest > 1.4
          ? "unmapped"
          : !chain
            ? "driven"
            : b.pads?.some(
                  (q) => Math.min(Math.abs(q.a - p.d), Math.abs(q.b - p.d)) < 3,
                )
              ? "platform"
              : "parallel";
      p.chain = nearest <= 1.4 ? chain : null;
      if (!byIndex.has(p.i)) byIndex.set(p.i, []);
      byIndex.get(p.i).push(p);
      points.push(p);
    }
  }
  for (const t of chains) {
    for (const [p, q] of [
      [t[0], t[2]],
      [t.at(-1), t.at(-3)],
    ]) {
      const gap = (v) =>
        Math.min(
          ...byIndex
            .get(v.i)
            .filter((o) => o.id !== v.id)
            .map((o) => Math.abs(v.d - o.d)),
        );
      if (gap(p) < 4.6 && Number.isFinite(gap(q)) && gap(q) > gap(p) + 0.85) {
        p.branch = true;
        branches++;
      }
    }
  }
  return {
    points,
    byIndex,
    stats: {
      chains: chains.length,
      observations: points.length,
      parallel_blocks: [...byIndex.values()].filter((v) => v.length >= 2)
        .length,
      branches,
      strong: points.filter((p) => p.strong).length,
    },
  };
}

async function multi29(r, lo, hi, z, load, signal, progress) {
  const samples = [];
  const platforms31 = [];
  if (z !== 19 || !r.layout) throw Error("지도 배선과 Z19를 선택하세요.");
  // Only request tiles in the planned corridor, even at oblique crossings.
  const plan = plan28(r, 19, 25);
  const limited = Object.assign(
    (id, s) => (plan.has(id) ? load(id, s) : Promise.resolve(null)),
    { local: load.local },
  );
  await trace25(
    { path: r.path, block25: r.path.map((o) => o.w[1] === 1) },
    lo,
    hi,
    19,
    limited,
    signal,
    (a, b) => progress(a, b, "19 배선"),
    (i, pixel) => {
      const peaks = peaks29(pixel);
      if (r.layout.blocks[i + 10]?.pads?.length)
        platforms31.push([i, bands31(pixel)]);
      if (peaks.length) samples.push([i, peaks]);
    },
    true,
  );
  const data = await trace28(r, lo, hi, 19, load, signal, progress);
  data.platforms31 = platforms31;
  return attach29(r, data, samples);
}
function attach29(r, data, samples) {
  if (
    data.report.engine !== 28 ||
    data.report.z !== 19 ||
    !Array.isArray(samples) ||
    samples.length > r.path.length
  )
    throw Error("다중 선로 자료 오류");
  let last = -1;
  for (const entry of samples) {
    if (!Array.isArray(entry)) throw Error("배선 관측 형식 오류");
    const [i, peaks] = entry;
    if (
      !Number.isInteger(i) ||
      i <= last ||
      i >= r.path.length ||
      r.path[i].w[1] === 1 ||
      !Array.isArray(peaks) ||
      peaks.length > 18 ||
      peaks.some(
        (v, j) =>
          !Array.isArray(v) ||
          v.length !== 2 ||
          !v.every(Number.isFinite) ||
          Math.abs(v[0]) > 24 ||
          v[1] < 4.6 ||
          v[1] > 100 ||
          (j && v[0] - peaks[j - 1][0] < 2.74),
      )
    )
      throw Error("배선 관측 범위 오류");
    last = i;
  }
  data.samples29 = samples;
  data.multi = classify29(r, samples);
  data.report.multi29 = data.multi.stats;
  if (typeof graph30 === "function") {
    const g = (data.multi.graph30 = graph30(r, data.multi));
    data.report.graph30 = {
      nodes: g.nodes.length,
      edges: g.links.length,
      bridges: g.links.filter((e) => e.kind === "gap").length,
      branches: g.links.filter((e) => e.kind === "branch").length,
      candidates: g.candidates.length,
    };
  }
  return data;
}

// Use relative center spacing so a uniform shift of the orthophoto cancels.
// A shared endpoint is moved once, before rail numbering and object placement.
function restore29(r, blocks, width) {
  const changes = [],
    multi = r.trace25?.multi;
  if (!multi || r.edits?.length) return changes;
  const safe = (i) =>
    i > 1 &&
    i < r.path.length - 2 &&
    !r.block25[i] &&
    r.path[i].w[1] !== 1 &&
    !blocks[i + 10].joins.length &&
    !r.list.some((t) => Math.abs(t.s - 25 * i) < 300);
  const adjacent = (p, d) =>
    !p.extension &&
    p.end - p.s > 24.95 &&
    Math.abs(p.x - d) < 1.2 &&
    Math.abs(p.x - p.y) < 0.5 &&
    p.x * d > 0;
  const pairs = new Map();
  for (const [i, ps] of multi.byIndex) {
    if (!safe(i)) continue;
    const axis = ps.find((p) => p.strong && p.role === "driven");
    if (!axis) continue;
    for (const p of ps) {
      const d = p.d - axis.d;
      if (
        !p.strong ||
        p.branch ||
        p.role !== "parallel" ||
        Math.abs(d) < 3.55 ||
        Math.abs(d) > width - 0.3
      )
        continue;
      pairs.set(i + ":" + p.id, { d, axis: axis.id });
    }
  }
  for (const p of multi.points) {
    const { i, id } = p;
    const group = [-1, 0, 1].map((j) => pairs.get(i + j + ":" + id));
    if (
      !group[1] ||
      !group.every(
        (v) =>
          v && v.axis === group[1].axis && Math.abs(v.d - group[1].d) < 0.48,
      )
    )
      continue;
    const d = group.map((v) => v.d).sort((a, b) => a - b)[1];
    const a = blocks[i + 9],
      b = blocks[i + 10],
      v = b.parts.find((t) => adjacent(t, d));
    if (!v) continue;
    const u = a.parts.find(
      (t) =>
        t.chain === v.chain && adjacent(t, d) && Math.abs(t.y - v.x) < 0.02,
    );
    if (!u || Math.abs(v.x - d) > 0.75 || Math.abs(v.x - d) < 0.07) continue;
    const x = cm(v.x + clamp(0.45 * (d - v.x), -0.18, 0.18));
    if (
      Math.abs(x) < 3.5 ||
      Math.max(Math.abs(x - u.x), Math.abs(x - v.y)) > 0.45 ||
      [...a.parts, ...b.parts].some(
        (t) =>
          t !== u &&
          t !== v &&
          Math.min(t.x, t.y) < x + 3.45 &&
          Math.max(t.x, t.y) > x - 3.45,
      )
    )
      continue;
    changes.push([i * 25, v.chain, v.x, x, id]);
    u.y = v.x = x;
  }
  return changes;
}

function report29(r) {
  const multi = r.trace25.multi;
  return [
    "distance_m,track_id,right_m,contrast,confidence,role,branch_candidate,osm_chain",
    ...multi.points.map((p) =>
      [
        25 * p.i,
        p.id,
        p.d,
        p.strength,
        p.strong ? "high" : "candidate",
        p.role,
        +!!p.branch,
        p.chain,
      ].join(","),
    ),
  ].join("\r\n");
}
