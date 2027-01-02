// Record transverse bright runs, never the underlying image.
function bands31(pixel) {
  const bands = [];
  let start = null;
  for (let n = -48; n <= 49; n++) {
    const x = n / 2;
    const v =
      n > 48
        ? 0
        : [-2, 0, 2]
            .map((k) => pixel(k, x))
            .filter(Number.isFinite)
            .sort((a, b) => a - b)[1];
    if (v >= 174) {
      start ??= x;
    } else if (start != null) {
      if (x - start >= 2 && x - start <= 14)
        bands.push([start - 0.25, x - 0.25]);
      start = null;
    }
  }
  return bands;
}
function validate31(r, rows) {
  let last = -1;
  if (!Array.isArray(rows) || rows.length > r.path.length)
    throw Error("승강장 관측 형식 오류");
  for (const row of rows) {
    if (
      !Array.isArray(row) ||
      row.length !== 2 ||
      !Number.isInteger(row[0]) ||
      row[0] <= last ||
      row[0] >= r.path.length ||
      r.path[row[0]].w[1] === 1 ||
      !Array.isArray(row[1]) ||
      row[1].length > 20 ||
      row[1].some(
        (b) =>
          !Array.isArray(b) ||
          b.length !== 2 ||
          !b.every(Number.isFinite) ||
          b[0] < -24.25 ||
          b[1] > 24.25 ||
          b[1] - b[0] < 2 ||
          b[1] - b[0] > 14,
      )
    )
      throw Error("승강장 관측 범위 오류");
    last = row[0];
  }
  return rows;
}
// Both rails and pads vary linearly within a block. A sign change means
// the track went through the slab even if both endpoints look clear.
function clearance31(p, parts) {
  let gap = Infinity;
  for (const t of [{ s: p.s, end: p.end, x: 0, y: 0 }, ...parts]) {
    const s = Math.max(p.s, t.s),
      end = Math.min(p.end, t.end);
    if (end <= s) continue;
    const ends = [s, end].map((z) => {
      const f = (z - p.s) / (p.end - p.s),
        x = t.x + ((t.y - t.x) * (z - t.s)) / (t.end - t.s);
      return [p.a + (p.c - p.a) * f - x, x - p.b - (p.d - p.b) * f];
    });
    gap = Math.min(
      gap,
      Math.max(
        0,
        Math.min(ends[0][0], ends[1][0]),
        Math.min(ends[0][1], ends[1][1]),
      ),
    );
  }
  return gap;
}
function refinePlatforms31(r, l) {
  const bands = new Map(r.trace25?.platforms31),
    pairs = new Map();
  for (const [k, block] of l.blocks.entries()) {
    const pads = block.pads;
    if (!pads.length) continue;
    pads.sort((p, q) => p.a - q.a);
    for (let n = 1; n < pads.length; n++) {
      const p = pads[n - 1],
        q = pads[n];
      if (
        p.j !== q.j ||
        !p.L ||
        p.R ||
        q.L ||
        !q.R ||
        p.high !== q.high ||
        p.psd !== q.psd ||
        p.roof !== q.roof ||
        p.source !== "polygon" ||
        q.source !== "polygon" ||
        Math.abs(p.s - q.s) > 0.5 ||
        Math.abs(p.end - q.end) > 0.5 ||
        Math.abs(p.b - q.a) > 0.35 ||
        Math.abs(p.d - q.c) > 0.35 ||
        Math.max(q.b - p.a, q.d - p.c) > 15
      )
        continue;
      const primary = q.side ? q : p;
      const merged = {
        ...primary,
        a: p.a,
        c: p.c,
        b: q.b,
        d: q.d,
        L: true,
        R: true,
        ref: [p.ref, q.ref].filter(Boolean).join(";"),
        other31: primary === p ? q.id : p.id,
      };
      if (clearance31(merged, block.parts) < 1.62) continue;
      pairs.set(merged.other31, merged.id);
      pads.splice(n - 1, 2, merged);
    }
    for (const p of pads) {
      // Recover the opposite boarding edge only alongside a continuous rail,
      // never extend the slab across a turnout, a platform or the driving line.
      if (
        p.source === "polygon" &&
        !p.psd &&
        p.L !== p.R &&
        p.end - p.s > 20 &&
        Math.min(p.b - p.a, p.d - p.c) > 5
      ) {
        const side = p.L ? 1 : -1;
        for (const t of block.tracks) {
          if (
            block.joins.some(
              (j) => Math.abs(j.x - t.x) < 2.8 || Math.abs(j.x - t.y) < 2.8,
            )
          )
            continue;
          const a = side * (t.x - (p.L ? p.b : p.a)),
            b = side * (t.y - (p.L ? p.d : p.c));
          if (
            Math.min(a, b) < 1.65 ||
            Math.max(a, b) > 4.35 ||
            Math.abs(a - b) > 0.65
          )
            continue;
          const edge = p.L
            ? { b: cm(t.x - 1.65), d: cm(t.y - 1.65), R: true }
            : { a: cm(t.x + 1.65), c: cm(t.y + 1.65), L: true };
          const next = { ...p, ...edge };
          if (
            pads.some(
              (q) =>
                q !== p &&
                ((q.a > p.a && (q.a < next.b || q.c < next.d)) ||
                  (q.a < p.a && (q.b > next.a || q.d > next.c))),
            )
          )
            continue;
          if (clearance31(next, block.parts) >= 1.64) {
            Object.assign(p, edge, { aligned31: side });
            break;
          }
        }
      }
      // Adjacent observations have to agree. Only narrow the canopy, not
      // the accessible platform, when a bright strip is visible.
      if (
        !p.roof ||
        Math.min(p.b - p.a, p.d - p.c) < 3 ||
        p.end - p.s < 18 ||
        !bands.has(k - 10)
      )
        continue;
      const mid = (p.a + p.b + p.c + p.d) / 4,
        w = Math.min(p.b - p.a, p.d - p.c);
      const hits = [k - 11, k - 10, k - 9].map((i) =>
        bands
          .get(i)
          ?.find(
            ([a, b]) =>
              Math.abs((a + b) / 2 - mid) < 1.6 &&
              b - a >= Math.max(2.5, w * 0.32) &&
              a > -24.25 &&
              b < 24.25 &&
              b - a <= w + 2,
          ),
      );
      if (hits[1] && (hits[0] || hits[2])) {
        const widths = hits.filter(Boolean).map(([a, b]) => b - a);
        const width = widths.reduce((a, b) => a + b) / widths.length;
        p.inset31 = Math.min(
          2.15,
          (w - 2.6) / 2,
          Math.max(0.18, (w - width) / 2),
        );
      }
    }
  }

  // At the end of a supported run, taper to the narrower polygon.
  // An isolated extension with neither end supported is discarded.
  for (const [k, b] of l.blocks.entries())
    for (const p of b.pads) {
      p.group31 = pairs.get(p.id) ?? p.id;
      if (!p.aligned31) continue;
      const right = p.aligned31 === 1;
      const first = right ? "b" : "a",
        last = right ? "d" : "c";
      const narrow = right ? Math.min : Math.max;
      let supported = 0;
      for (const step of [-1, 1]) {
        const q = l.blocks[k + step]?.pads.find(
          (t) =>
            t.id === p.id &&
            Math.abs(step < 0 ? t.end - p.s : t.s - p.end) < 0.05,
        );
        if (!q) continue;
        const key = step < 0 ? first : last,
          opposite = step < 0 ? last : first;
        if (Math.abs(p[key] - q[opposite]) < 0.15) {
          supported++;
          continue;
        }
        const x = narrow(p[key], q[opposite]);
        if (
          (right ? x - p[step < 0 ? "a" : "c"] : p[step < 0 ? "b" : "d"] - x) >
          2.6
        )
          p[key] = x;
      }
      if (supported < 2) p[right ? "R" : "L"] = false;
      if (!supported) p.aligned31 = 0;
    }
}
