// Classify the driven path independently of the projected side-track chains.
function switches27(r, layout) {
  const ids = new Map(points.map((p, i) => [p, i]));
  const spans = [];
  let s = 0;
  for (const [a, b, , d, tag] of r.seq) {
    if (tag === 5) {
      let item = spans.at(-1);
      if (!item || item.end !== s) {
        item = { start: s, end: s, kind: "crossover" };
        spans.push(item);
      }
      item.end += d;
      if (diamond27(ids.get(a)) || diamond27(ids.get(b))) item.kind = "SCO";
    }
    s += d;
  }
  // The driven diagonal has a different side chain at each toe.
  for (const t of layout?.turnouts ?? []) {
    if (t.base) continue;
    const z = t.s - 250;
    const pair = spans.find(
      (p) => Math.abs((t.dir > 0 ? p.start : p.end) - z) < 0.35,
    );
    if (pair) {
      const other = layout.turnouts.find(
        (q) =>
          !q.base &&
          q.dir === -t.dir &&
          Math.abs(q.s - 250 - (t.dir > 0 ? pair.end : pair.start)) < 0.35,
      );
      if (other && !t.pair && !other.pair) {
        t.pair = other.id;
        other.pair = t.id;
        t.kind = other.kind = pair.kind;
      }
    }
  }
  for (const t of layout?.turnouts ?? []) {
    const z = t.s - 250;
    if (
      t.base ||
      z < 0 ||
      z >= s ||
      spans.some((p) => z >= p.start - 25 && z <= p.end + 25)
    )
      continue;
    spans.push({ start: z, end: z, kind: "single" });
  }
  return spans.sort((a, b) => a.start - b.start);
}

// Fit changes in block rotation to one-metre observations. Eliminate the
// last variable so the sum of rotations (exit heading) is unchanged.
function local27(rows, lo, hi, samples, items) {
  const n = hi - lo - 1;
  if (n < 3 || n > 24) return;
  const A = Array.from({ length: n }, () => new Float64Array(n + 1));
  const turns = rows
    .slice(lo, hi)
    .map((p) => (p.radius ? horizontalRun(p.pitch) / p.radius : 0));
  function replay(angles) {
    let { x23: x, y23: y, yaw } = rows[lo],
      loss = 0,
      peak = 0;
    const poses = [];
    for (let i = 0; i <= n; i++) {
      poses.push({ x, y, yaw });
      const k = angles[i],
        len = horizontalRun(rows[lo + i].pitch);
      const chord = k ? (2 * len * Math.sin(k / 2)) / k : len;
      x += chord * Math.sin(yaw + k / 2);
      y += chord * Math.cos(yaw + k / 2);
      yaw += k;
    }
    for (const p of samples) {
      const j = Math.min(n, Math.floor(p.z / 25)),
        f = p.z / 25 - j;
      const a = poses[j],
        k = angles[j] * f;
      const d =
        f *
        horizontalRun(rows[lo + j].pitch) *
        (k ? (2 * Math.sin(k / 2)) / k : 1);
      const ex = a.x + d * Math.sin(a.yaw + k / 2) - p.x,
        ey = a.y + d * Math.cos(a.yaw + k / 2) - p.y;
      p.delta = ey * Math.sin(a.yaw) - ex * Math.cos(a.yaw);
      if (!p.anchor) loss += p.w * (ex * ex + ey * ey);
      peak = Math.max(peak, Math.hypot(ex, ey));
    }
    return { loss, peak, x, y };
  }
  const before = replay(turns);
  for (const p of samples) {
    // Lateral derivative of an arc at fractional block distance.
    const h = (i) => {
      const t = p.z / 25 - i;
      return t <= 0 ? 0 : t < 1 ? 12.5 * t * t : 25 * (t - 0.5);
    };
    const v = Array.from({ length: n }, (_, i) => h(i) - h(n));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) A[i][j] += p.w * v[i] * v[j];
      A[i][n] += p.w * v[i] * p.delta;
    }
  }
  // Suppress reverse bends away from the toes. Preserve the incoming
  // curvature prior on the outer blocks rather than forcing a straight.
  const weight = turns.map((_, i) => {
    const mid = (lo + i + 0.5) * 25;
    return items.some(
      (p) => Math.min(Math.abs(p.start - mid), Math.abs(p.end - mid)) < 20,
    )
      ? 220
      : 3600;
  });
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      A[i][j] += weight[n] + (i === j ? weight[i] : 0);
  for (let i = 0; i < n; i++) {
    const k = A[i][i];
    for (let j = i; j <= n; j++) A[i][j] /= k;
    for (let l = 0; l < n; l++)
      if (l !== i) {
        const m = A[l][i];
        for (let j = i; j <= n; j++) A[l][j] -= m * A[i][j];
      }
  }
  const shift = A.map((a) => a[n]);
  shift.push(-shift.reduce((a, b) => a + b, 0));
  const radii = turns.map((t, i) =>
    Math.abs(t + shift[i]) < 1e-11
      ? 0
      : +(horizontalRun(rows[lo + i].pitch) / (t + shift[i])).toFixed(7),
  );
  if (radii.some((v) => !Number.isFinite(v) || (v && Math.abs(v) < 120)))
    return;
  const after = replay(
    radii.map((v, i) => (v ? horizontalRun(rows[lo + i].pitch) / v : 0)),
  );
  if (
    after.loss >= before.loss ||
    after.peak > before.peak + 0.02 ||
    Math.hypot(after.x - before.x, after.y - before.y) > 0.16
  )
    return;
  return radii;
}

function restore27(r, layout, rows, E, N, tangent) {
  const spans = switches27(r, layout),
    ranges = [];
  for (const p of spans) {
    const lo = Math.max(0, Math.floor(p.start / 25) - 3),
      hi = Math.min(rows.length - 1, Math.ceil(p.end / 25) + 3);
    for (
      let j = Math.max(0, Math.floor(p.start / 25) - 1);
      j <= Math.ceil(p.end / 25) && j < rows.length;
      j++
    )
      rows[j].switch27 = true;
    const at = Math.round(p.start / 25);
    if (
      p.kind === "single" &&
      Math.abs(
        wrapAngle(
          r.path[Math.min(at + 1, rows.length - 1)].angle -
            r.path[Math.max(0, at - 1)].angle,
        ),
      ) < 0.022
    ) {
      p.applied = false;
      continue;
    }
    let last = ranges.at(-1);
    if (last && lo <= last.hi && hi - last.lo <= 25)
      last.hi = Math.max(last.hi, hi);
    else {
      if (last && lo < last.hi) {
        const cut = Math.floor((lo + last.hi) / 2);
        last.hi = cut;
        last = { lo: cut, hi, items: [] };
      } else last = { lo, hi, items: [] };
      ranges.push(last);
    }
    last.items.push(p);
  }
  let cursor = 0,
    start = 0;
  for (const { lo, hi, items } of ranges) {
    const samples = [];
    for (let m = lo * 25; m <= hi * 25; m++) {
      while (cursor + 1 < r.seq.length && start + r.seq[cursor][3] <= m)
        start += r.seq[cursor++][3];
      const [a, b, , d] = r.seq[cursor],
        f = (m - start) / d;
      const q = [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])],
        i = Math.floor(m / 25);
      const w = items.some(
        (p) => Math.min(Math.abs(p.start - m), Math.abs(p.end - m)) <= 1,
      )
        ? 10
        : 1;
      samples.push({
        z: m - lo * 25,
        x: E[i] + dx(r.path[i].p, q),
        y: N[i] + dy(r.path[i].p, q),
        w,
      });
    }
    if (samples.length < 2) continue;
    const end = rows[hi];
    samples.push({
      z: (hi - lo) * 25,
      x: end.x23,
      y: end.y23,
      w: 50000,
      anchor: true,
    });
    const radii = local27(rows, lo, hi, samples, items);
    for (const p of items) p.applied = !!radii;
    if (radii) radii.forEach((v, j) => (rows[lo + j].radius = v));
  }
  if (!spans.some((p) => p.applied)) return spans;
  // A sharper S curve shortens its chord. Recover that residual on ordinary
  // curves using the previous fitted alignment as the downstream target.
  const U = rows.map((p, i) => (p.switch27 ? E[i] : p.x23));
  const V = rows.map((p, i) => (p.switch27 ? N[i] : p.y23));
  const active = rows.map(
    (p, i) =>
      !!p.radius &&
      !p.switch27 &&
      !rows[i - 1]?.switch27 &&
      !rows[i + 1]?.switch27,
  );
  let x = 0,
    y = 0,
    yaw = rows[0].yaw;
  for (const [i, p] of rows.entries()) {
    const ex = x - U[i],
      ey = y - V[i];
    Object.assign(p, {
      yaw,
      x23: x,
      y23: y,
      error: Math.hypot(ex, ey),
      cross: ex * Math.cos(tangent[i]) - ey * Math.sin(tangent[i]),
    });
    const [u, v, k] = integrateBlock(yaw, p.radius, p.pitch);
    x += u;
    y += v;
    yaw += k;
  }
  fit23(rows, U, V, tangent, [], [], active, null, 350);
  for (const [i, p] of rows.entries()) {
    const ex = p.x23 - E[i],
      ey = p.y23 - N[i];
    p.error = Math.hypot(ex, ey);
    p.cross = ex * Math.cos(tangent[i]) - ey * Math.sin(tangent[i]);
  }
  for (const p of spans) p.applied ??= false;
  if (r.trace25?.report.applied) {
    let total = 0,
      count = 0;
    r.trace25.offsets.forEach((offset, i) => {
      if (offset && !r.block25[i]) {
        total += (rows[i].cross - r.trace25.hits[i].d) ** 2;
        count++;
      }
    });
    if (count) r.trace25.report.image_rms_after = Math.sqrt(total / count);
  }
  return spans;
}

// Return sub-block arc positions in the same local projection as routeGeometry.
function preview27(r, rows) {
  let x = 0,
    y = 0,
    e = 0,
    n = 0;
  return rows.map((p, i) => {
    const a = r.path[i].p;
    if (i) {
      e += dx(r.path[i - 1].p, a);
      n += dy(r.path[i - 1].p, a);
    }
    const run = horizontalRun(p.pitch),
      t = p.radius ? run / p.radius : 0;
    const lon = 111320 * Math.cos((a[1] * Math.PI) / 180);
    const coords = [];
    for (let j = 0; j < 5; j++) {
      const u = (t * j) / 5,
        d = u ? 2 * p.radius * Math.sin(u / 2) : (run * j) / 5;
      coords.push([
        a[0] + (x - e + d * Math.sin(p.yaw + u / 2)) / lon,
        a[1] + (y - n + d * Math.cos(p.yaw + u / 2)) / 111132,
      ]);
    }
    const [u, v] = integrateBlock(p.yaw, p.radius, p.pitch);
    x += u;
    y += v;
    return coords;
  });
}

function report27(r, rows) {
  const lines = [
    "viewer_m,kind,applied,map_heading_deg,output_heading_deg,delta_deg,radius_m,cant_mm",
  ];
  const deg = (a) => ((a * 180) / Math.PI).toFixed(5);
  const covered = new Set();
  for (const p of r.switches27) {
    const a = Math.max(0, Math.floor(p.start / 25) - 1);
    const b = Math.min(rows.length - 2, Math.ceil(p.end / 25) + 1);
    for (let i = a; i <= b; i++) {
      if (covered.has(i)) continue;
      covered.add(i);
      const v = rows[i],
        x = r.path[i].p,
        y = r.path[i + 1].p;
      const source = Math.atan2(dx(x, y), dy(x, y));
      const output =
        v.yaw + (v.radius ? horizontalRun(v.pitch) / v.radius / 2 : 0);
      lines.push(
        [
          250 + 25 * i,
          p.kind,
          +p.applied,
          deg(source),
          deg(wrapAngle(output)),
          deg(wrapAngle(output - source)),
          v.radius,
          v.cant,
        ].join(","),
      );
    }
  }
  return lines.join("\r\n");
}
