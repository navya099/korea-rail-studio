// A candidate is a path through measured gauge pairs, not a sequence of
// independent nearest pixels. Each step is shorter than half a track pitch.
function paths32(samples, blocked) {
  const runs = [];
  let previous = [];
  for (const [i, peaks] of samples) {
    const now = [];
    if (!blocked[i])
      for (const [d, strength] of peaks) {
        if (strength < 7) continue;
        let best = null,
          cost = Infinity;
        for (const q of previous) {
          const slope = d - q.d;
          if (q.run.at(-1) !== q || q.i !== i - 1 || Math.abs(slope) > 1.65)
            continue;
          const score =
            Math.abs(slope - 0.6 * q.slope) -
            Math.min(10, q.run.length) * 0.025;
          if (score < cost) {
            cost = score;
            best = q;
          }
        }
        const run = best?.run ?? [];
        if (!best) runs.push(run);
        const p = {
          i,
          d,
          strength,
          slope: best ? d - best.d : 0,
          run,
          ambiguous: peaks.some(
            ([x, s]) => s >= 7 && Math.abs(x) + 1 < Math.abs(d),
          ),
        };
        now.push(p);
        run.push(p);
      }
    previous = now;
  }
  const targets = Array(blocked.length).fill(null);
  for (const run of runs) {
    if (run.length < 7) continue;
    const anchors = run.filter((p) => Math.abs(p.d) <= 1.5 && p.strength >= 10);
    if (anchors.length < 3) continue;
    const wide =
      run.length >= 20 &&
      run.filter((p) => p.strength >= 11).length >= run.length * 0.65 &&
      run.filter((p) => p.ambiguous).length < run.length * 0.27;
    let first = 0,
      last = run.length - 1;
    while (first < last && (run[first].ambiguous || run[first + 1]?.ambiguous))
      first++;
    while (last > first && (run[last].ambiguous || run[last - 1]?.ambiguous))
      last--;
    if (wide) {
      first = Math.max(0, first - 2);
      last = Math.min(run.length - 1, last + 2);
    }
    for (const p of run) {
      if (p.i < run[first].i || p.i > run[last].i) continue;
      if (Math.abs(p.d) > 2 && !wide) continue;
      const old = targets[p.i];
      if (!old || Math.abs(p.d) < Math.abs(old.d))
        targets[p.i] = { d: p.d, strength: p.strength, wide };
    }
  }
  return targets;
}
function rebuild32(r, rows, E, N, tangent, stations, junction) {
  delete r.path32;
  const data = r.trace25;
  if (!data?.samples29 || r.edits?.length) return;
  const n = rows.length;
  const blocked = r.path.map(
    (o, i) =>
      i < 4 ||
      i >= n - 4 ||
      rows
        .slice(Math.max(0, i - 3), i + 4)
        .some((p) => p.radius && Math.abs(p.radius) < 360) ||
      stations[i] ||
      o.w[1] === 1 ||
      !!r.sourceRules?.some((rule) => rule.from <= i * 25 && i * 25 < rule.to),
  );
  const targets = paths32(data.samples29, blocked);
  const active = Array(n).fill(0);
  const spans = [];
  for (let i = 0; i < n; i++) {
    if (!targets[i]) continue;
    const start = i;
    while (
      i + 1 < n &&
      targets[i + 1] &&
      Math.abs(targets[i + 1].d - targets[i].d) < 1.7
    )
      i++;
    const end = i;
    if (end - start < 6) continue;
    const peak = Math.max(
      ...targets.slice(start, end + 1).map((p) => Math.abs(p.d)),
    );
    if (peak < 1.7) continue;
    let lo = start,
      hi = end;
    while (
      lo > 0 &&
      !blocked[lo - 1] &&
      !data.offsets[lo - 1] &&
      !targets[lo - 1] &&
      start - lo < 12
    )
      lo--;
    while (
      hi < n - 1 &&
      !blocked[hi + 1] &&
      !data.offsets[hi + 1] &&
      !targets[hi + 1] &&
      hi - end < 12
    )
      hi++;
    const previous = spans.at(-1);
    if (previous && previous.hi >= lo) {
      const mid = Math.floor((previous.end + start) / 2);
      previous.hi = mid;
      lo = mid;
    }
    spans.push({ lo, hi, start, end, peak });
  }
  for (const { lo, hi, start, end } of spans) {
    for (let j = lo; j <= hi; j++) {
      const d = targets[clamp(j, start, end)].d;
      const t = Math.min(1, (j - lo) / 10, (hi - j) / 10);
      active[j] = t * t * (3 - 2 * t) * (d - rows[j].cross);
    }
  }
  const base = rows.map((p) => p.cross);
  const before = preview27(r, rows);
  const U = rows.map((p, i) => p.x23 + active[i] * Math.cos(tangent[i]));
  const V = rows.map((p, i) => p.y23 - active[i] * Math.sin(tangent[i]));
  // Keep the original running direction, grade, station chainage and turnout
  // graph. Only fit radii. Score both outputs at exactly the same chainages.
  const references = targets.map(
    (p, i) => p?.d ?? (data.offsets[i] && !blocked[i] ? data.hits[i]?.d : null),
  );
  function score(a) {
    let sum = 0,
      count = 0,
      peak = 0;
    const over = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      if (references[i] == null) continue;
      const gap = Math.abs(a[i].cross - references[i]);
      count++;
      sum += gap * gap;
      peak = Math.max(peak, gap);
      [2, 5, 10].forEach((v, j) => {
        if (gap > v) over[j]++;
      });
    }
    return { count, rms: count ? Math.sqrt(sum / count) : null, peak, over };
  }
  const original = score(rows);
  let best = original,
    applied = false;
  const curvature = (p) => (p.radius ? 1 / p.radius : 0);
  if (spans.length)
    for (const penalty of [15, 35, 80]) {
      const trial = rows.map((p, i) => ({ ...p, cross: -active[i] }));
      fit23(
        trial,
        U,
        V,
        tangent,
        stations,
        junction,
        active,
        null,
        penalty,
        false,
        true,
        true,
      );
      let unsafe = false;
      for (const [i, p] of trial.entries()) {
        p.cross =
          (p.x23 - E[i]) * Math.cos(tangent[i]) -
          (p.y23 - N[i]) * Math.sin(tangent[i]);
        p.error = Math.hypot(p.x23 - E[i], p.y23 - N[i]);
        const delta = Math.abs(p.cross - base[i]);
        if (
          !Number.isFinite(p.error) ||
          Math.abs(curvature(p) - curvature(rows[i])) > 0.002 ||
          Math.abs(curvature(p)) >
            Math.max(1 / 300, Math.abs(curvature(rows[i])) + 0.00004) ||
          delta > (blocked[i] ? 0.25 : active[i] ? 24 : 0.55) ||
          Math.hypot(p.x23 - rows[i].x23, p.y23 - rows[i].y23) >
            Math.abs(active[i]) + 3
        )
          unsafe = true;
      }
      const next = score(trial);
      if (unsafe || !(next.rms < original.rms)) continue;
      rows.forEach((p, i) => Object.assign(p, trial[i]));
      best = next;
      applied = true;
      break;
    }
  const stats = {
    original,
    final: best,
    unknown: n - best.count,
    applied,
    segments: applied ? spans.length : 0,
  };
  r.path32 = { targets, base, active, blocked, stats, references, before };
}
function summary32(r) {
  const s = r.path32?.stats;
  if (!s) return "";
  return (
    " · 재구성 " +
    s.segments +
    "구간 · 비교 " +
    s.final.count +
    "점" +
    (s.final.count
      ? " RMS " +
        s.original.rms.toFixed(2) +
        " → " +
        s.final.rms.toFixed(2) +
        " m"
      : "") +
    " · 미측정 " +
    s.unknown +
    "점"
  );
}
function report32(r, rows, write) {
  const a = r.path32;
  if (!a) return;
  write("reconstruction32.json", JSON.stringify(a.stats, null, 2));
  write(
    "reconstruction32.csv",
    [
      "distance_m,viewer_m,status,reference,right_m,before_m,after_m,before_error_m,after_error_m,over_m",
      ...rows.map((p, i) => {
        const d = a.references[i],
          gap = d == null ? null : Math.abs(p.cross - d);
        return [
          25 * i,
          25 * i + 250,
          a.blocked[i]
            ? "protected"
            : a.active[i] && a.stats.applied
              ? a.targets[i]
                ? "fit"
                : "blend"
              : "retained",
          a.targets[i] ? "chain" : d != null ? "precise" : "unknown",
          d,
          a.base[i].toFixed(4),
          p.cross.toFixed(4),
          d == null ? "" : Math.abs(a.base[i] - d).toFixed(4),
          gap?.toFixed(4),
          [10, 5, 2].find((x) => gap > x),
        ].join(",");
      }),
    ].join("\r\n"),
  );
}
