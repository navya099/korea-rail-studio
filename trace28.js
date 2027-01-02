// One state per 20 cm lateral offset. Never connect runs separated by a
// protection mask, a missing tile, or a disagreement between resolutions.
function solve28(frames) {
  const cost = Array.from({ length: 17 }, (_, j) =>
    Float32Array.from({ length: 17 }, (_, k) => {
      const d = Math.abs(j - k) * 0.2;
      return 7.5 * d * d + 1.5 * d;
    }),
  );
  let prev = new Float64Array(17),
    next = new Float64Array(17);
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (!f) continue;
    if (!frames[i - 1]) prev.fill(0);
    f.back = new Uint8Array(17);
    for (let j = 0; j < 17; j++) {
      let best = -Infinity;
      for (let k = 0; k < 17; k++) {
        const trial = prev[k] - cost[j][k];
        if (trial > best) {
          best = trial;
          f.back[j] = k;
        }
      }
      const d = (j - 8) * 0.2;
      next[j] =
        best + clamp(f.scores[j] - 1, 0, 12) - 0.55 * Math.abs(d - f.prior);
    }
    [prev, next] = [next, prev];
    if (!frames[i + 1]) {
      let k = prev.indexOf(Math.max(...prev));
      for (let t = i; t >= 0 && frames[t]; t--) {
        frames[t].d = (k - 8) * 0.2;
        k = frames[t].back[k];
      }
    }
  }
}

// Keep observations distinct from the inferred path. Only move the axis
// when at least three sample positions support the same rail.
function targets28(r, hits) {
  return hits.map((h, i) => {
    if (
      !h ||
      r.block25[i] ||
      h.support < 3 ||
      Math.abs(h.d) < 0.15 ||
      Math.abs(h.d) > 1.4 + 1e-6 ||
      h.spread > 0.41
    )
      return 0;
    const adjacent = r.layout?.blocks[i + 10]?.parts ?? [];
    if (
      adjacent.some(
        (p) =>
          !p.extension &&
          Math.sign(p.x) === Math.sign(h.d) &&
          Math.min(Math.abs(p.x), Math.abs(p.y)) < 2 * Math.abs(h.d) + 0.4,
      )
    )
      return 0;
    const prior = r.fused20?.[i]?.offset ?? 0;
    return clamp(0.75 * h.d + 0.25 * prior, -0.9, 0.9);
  });
}

async function trace28(r, lo, hi, z, load, signal, progress, mixed = false) {
  const path = [],
    block25 = [],
    fused20 = [],
    frames = [];
  const report = {
    engine: 28,
    z: mixed ? 18 : z,
    mixed,
    step_m: 5,
    from_m: lo * 25,
    to_m: hi * 25,
    read: 0,
    protected: 0,
    missing: 0,
    matched: 0,
    accepted: 0,
    conflicts: 0,
    z19_attempts: 0,
  };
  // Place five samples around each output block centre, without extending
  // the trace beyond the user's interval or into a protected neighbour.
  for (let i = lo; i <= hi; i++)
    for (let j = -2; j <= 2; j++) {
      const a = r.path[i],
        other = i + Math.sign(j),
        b = r.path[other] ?? a,
        f = Math.abs(j) / 5;
      path.push({
        p: [0, 1].map((k) => a.p[k] + (b.p[k] - a.p[k]) * f),
        angle: a.angle + wrapAngle(b.angle - a.angle) * f,
      });
      block25.push(
        !!r.block25[i] || other < lo || other > hi || !!r.block25[other],
      );
      fused20.push(r.fused20?.[i]);
    }
  const run = async (level, mask) => {
    const obs = Array(path.length).fill(null);
    await trace25(
      { path, block25: mask, fused20 },
      0,
      path.length - 1,
      level,
      load,
      signal,
      (a, b) => progress(a, b, level),
      (i, pixel, prior) => {
        const scores = new Float32Array(17);
        let hit = pair25(pixel, prior, scores),
          bed = false;
        if (!hit && level === 18 && fused20[i]?.kind >= 0) {
          hit = ballast26(pixel, prior);
          if (hit) {
            bed = true;
            const k = Math.round(hit.d * 5) + 8;
            scores[k] = Math.max(scores[k], 5);
          }
        }
        obs[i] = { scores, prior, hit, level, bed };
      },
    );
    return obs;
  };
  const base = await run(report.z, block25);
  let fine;
  if (mixed) {
    const mask = base.map(
      (v, i) =>
        block25[i] ||
        !!(
          v?.hit &&
          !v.bed &&
          v.hit.strength >= 7 &&
          [base[i - 1], base[i + 1]].every(
            (f) => f?.hit && Math.abs(f.hit.d - v.hit.d) <= 0.4,
          )
        ),
    );
    report.z19_attempts = mask.filter((v) => !v).length;
    fine = await run(19, mask);
  }
  for (let i = 0; i < path.length; i++) {
    const a = base[i],
      b = fine?.[i];
    if (a?.hit && b?.hit && Math.abs(a.hit.d - b.hit.d) > 0.65) {
      report.conflicts++;
      frames.push(null);
      continue;
    }
    frames.push(b?.hit ? b : (a ?? b));
  }
  signal.throwIfAborted();
  solve28(frames);
  const hits = Array(r.path.length).fill(null);
  report.samples = frames.filter(Boolean).length;
  report.z19_samples = frames.filter((f) => f?.level === 19).length;
  for (let i = lo; i <= hi; i++) {
    const k = (i - lo) * 5 + 2,
      h = frames[k];
    if (r.block25[i]) {
      report.protected++;
      continue;
    }
    if (!h) {
      if (!base[k] && !fine?.[k]) report.missing++;
      else report.read++;
      continue;
    }
    report.read++;
    let a = k,
      b = k;
    while (a > k - 2 && frames[a - 1]) a--;
    while (b < k + 2 && frames[b + 1]) b++;
    const group = frames.slice(a, b + 1);
    const seen = group.filter((t) => t.hit);
    if (!seen.length) continue;
    const ds = group.map((t) => t.d);
    const spread = Math.max(...ds) - Math.min(...ds);
    const supported =
      seen.every((t) => Math.abs(t.hit.d - h.d) <= 0.41) &&
      seen.some((t) => !t.bed);
    hits[i] = {
      d: h.d,
      prior: h.prior,
      strength: Math.max(...seen.map((t) => t.hit.strength)),
      support: supported ? seen.length : 0,
      spread,
      level: h.level,
    };
    report.matched++;
  }
  const offsets = targets28(r, hits);
  report.accepted = offsets.filter(Boolean).length;
  return { hits, offsets, report };
}
