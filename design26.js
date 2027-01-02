// Independent heading segmentation, inspired by openTrainSim's GIS survey.
// Use the original OSM chords, not five interpolations of an exported block.
function design26(r, speeds) {
  const n = r.path.length,
    m = (n - 1) * 5 + 1;
  let start = 0,
    j = 0;
  const samples = [];
  for (let i = 0; i < m; i++) {
    const d = i * 5;
    while (j + 1 < r.seq.length && start + r.seq[j][3] <= d)
      start += r.seq[j++][3];
    const [a, b, , len] = r.seq[j],
      f = clamp((d - start) / Math.max(0.001, len), 0, 1);
    samples.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]);
  }
  const sums = [0],
    squares = [0],
    moments = [0];
  let theta = 0;
  for (let i = 0; i < m; i++) {
    const a = samples[Math.max(0, i - 9)],
      b = samples[Math.min(m - 1, i + 9)];
    theta += wrapAngle(Math.atan2(dx(a, b), dy(a, b)) - theta);
    sums.push(sums[i] + theta);
    squares.push(squares[i] + theta * theta);
    moments.push(moments[i] + i * theta);
  }
  // Bound segment length during optimisation to keep nationwide routes linear.
  const cost = new Float64Array(m + 1).fill(Infinity),
    back = new Int32Array(m + 1),
    k = new Float64Array(m + 1);
  cost[0] = 0;
  for (let b = 12; b <= m; b++) {
    for (let a = b - 12; a >= Math.max(0, b - 300); a--) {
      if (!Number.isFinite(cost[a])) continue;
      const l = b - a,
        y = sums[b] - sums[a],
        xy = moments[b] - moments[a] - (a + b - 1) * 0.5 * y,
        xx = (l * (l * l - 1)) / 12;
      const slope = xy / xx;
      const flat = Math.abs(slope) < 5 / 9000;
      const loss =
        cost[a] +
        0.00012 +
        Math.max(
          0,
          squares[b] - squares[a] - (y * y) / l - (flat ? 0 : xy * slope),
        );
      if (loss < cost[b]) {
        cost[b] = loss;
        back[b] = a;
        k[b] = flat ? 0 : slope / 5;
      }
    }
  }
  const segments = [];
  for (let b = m; b > 0; b = back[b]) {
    const a = back[b],
      right = segments.at(-1);
    if (right && Math.abs(right.k - k[b]) <= 0.045 * Math.abs(k[b])) {
      right.k = (right.k * (right.b - b) + k[b] * (b - a)) / (right.b - a);
      right.a = a;
    } else segments.push({ a, b, k: k[b] });
  }
  segments.reverse();
  const curve = new Float64Array(m),
    ramp = new Uint8Array(m);
  for (const s of segments) curve.fill(s.k, s.a, s.b);
  let transitions = 0;
  for (let i = 1; i < segments.length; i++) {
    const l = segments[i - 1],
      s = segments[i],
      v = speeds[Math.floor(s.a / 5)];
    // Cant in mm, 1:1000 ramp and 35 mm/s comfort target. Keep half of
    // each element intact. These are simulation parameters, not certified design.
    const cant = (q) => clamp(0.65 * 11.8 * v * v * q, -150, 150);
    const L = Math.abs(cant(s.k) - cant(l.k)) * Math.max(1, v / (3.6 * 35));
    const h = Math.min(
      Math.ceil(L / 10),
      Math.floor((l.b - l.a) / 4),
      Math.floor((s.b - s.a) / 4),
    );
    if (!h) continue;
    transitions++;
    for (let t = -h; t < h; t++) {
      curve[s.a + t] = l.k + ((s.k - l.k) * (t + h + 0.5)) / (2 * h);
      ramp[s.a + t] = 1;
    }
  }
  const elements = r.path.map((o, i) => {
    let sum = 0,
      transition = false;
    for (let t = i * 5; t < i * 5 + 5; t++) {
      const b = Math.min(t, m - 1);
      sum += curve[b];
      transition ||= !!ramp[b];
    }
    return { k: sum / 5, transition };
  });
  return {
    elements,
    segments,
    stats: {
      samples_5m: m,
      straight: segments.filter((s) => !s.k).length,
      circular: segments.filter((s) => s.k).length,
      transitions,
    },
  };
}

// Keep the v0.23 solution if either the overall or worst position deteriorates.
function solve26(r, rows, E, N, tangent, stations, junction, speeds) {
  const model = design26(r, speeds);
  r.design26 = model;
  const trial = rows.map((p) => ({ ...p }));
  fit23(trial, E, N, tangent, stations, junction, null, model.elements);
  const loss = (a) => a.reduce((s, p) => s + p.error * p.error, 0);
  const peak = (a) => a.reduce((s, p) => Math.max(s, p.error), 0);
  // Re-integrate the commands after a single curvature smoothing pass.
  // Retain exact straights and compare both position and bending energy.
  const k = (p) => (p?.radius ? 1 / p.radius : 0);
  const roughness = (a) =>
    a.reduce((v, p, i) => (i ? v + (k(p) - k(a[i - 1])) ** 2 : v), 0);
  const smoothed = trial.map((p) => ({ ...p }));
  const neighbours = trial.map((p, i) => ({
    k: p.radius ? (k(trial[i - 1] ?? p) + k(trial[i + 1] ?? p)) / 2 : 0,
  }));
  fit23(
    smoothed,
    E,
    N,
    tangent,
    stations,
    junction,
    null,
    neighbours,
    18,
    true,
  );
  if (
    loss(smoothed) < loss(rows) &&
    peak(smoothed) <= peak(rows) &&
    roughness(smoothed) < roughness(trial) &&
    smoothed.every((p) => !p.radius || Math.abs(p.radius) > 100)
  )
    smoothed.forEach((p, i) => (trial[i] = p));
  model.stats.applied =
    roughness(trial) <= roughness(rows) &&
    loss(trial) < loss(rows) &&
    peak(trial) <= peak(rows) &&
    trial.every((p) => !p.radius || Math.abs(p.radius) > 100);
  if (model.stats.applied) trial.forEach((p, i) => Object.assign(rows[i], p));
}

function parseTrace26(r, data) {
  const report = data?.report,
    obs = data?.observations,
    n = r.path.length;
  if (
    data?.from !== r.list[0].name ||
    data?.to !== r.list.at(-1).name ||
    !Array.isArray(obs) ||
    obs.length > n ||
    ![18, 19].includes(report?.z) ||
    report.from_m !== 0 ||
    report.to_m !== (n - 1) * 25
  )
    throw Error(
      "출발역·도착역과 전 구간 거리가 일치하는 Z18/19 분석 JSON을 선택하세요.",
    );
  const precise = report.engine === 28;
  if (
    precise &&
    (!Array.isArray(data.coordinates) ||
      data.coordinates.length !== n ||
      r.path.some((o, i) =>
        [0, 1].some(
          (k) => Math.round(o.p[k] * 1e7) !== data.coordinates[i]?.[k],
        ),
      ))
  )
    throw Error("분석 당시의 주행 경로 좌표가 다릅니다.");
  const hits = Array(n).fill(null),
    seen = new Set();
  for (const e of obs) {
    const i = e.distance_m / 25;
    if (
      !Number.isInteger(e.distance_m) ||
      !Number.isInteger(i) ||
      i < 0 ||
      i >= n ||
      seen.has(i) ||
      !Number.isFinite(e.image_right_m) ||
      Math.abs(e.image_right_m) > 1.6 ||
      !Number.isFinite(e.strength) ||
      e.strength < 0
    )
      throw Error("잘못되거나 중복된 영상 관측값입니다.");
    if (
      precise &&
      (!Number.isInteger(e.support) ||
        e.support < 0 ||
        e.support > 5 ||
        !Number.isFinite(e.spread) ||
        e.spread < 0 ||
        ![18, 19].includes(e.level))
    )
      throw Error("정밀 추적 근거가 올바르지 않습니다.");
    seen.add(i);
    if (!r.block25[i])
      hits[i] = {
        d: e.image_right_m,
        strength: e.strength,
        prior: r.fused20[i].offset,
        ...(precise
          ? { support: e.support, spread: e.spread, level: e.level }
          : {}),
      };
  }
  const offsets = precise ? targets28(r, hits) : accept25(hits);
  const accepted = offsets.filter(Boolean).length;
  if (!accepted && !(precise && data.samples29?.length))
    throw Error("이 경로에서 연속성 검사를 통과한 관측값이 없습니다.");
  return {
    hits,
    offsets,
    report: {
      z: report.z,
      from_m: 0,
      to_m: report.to_m,
      source: "JSON",
      ...(precise ? { engine: 28, step_m: 5, mixed: !!report.mixed } : {}),
      matched: hits.filter(Boolean).length,
      accepted,
    },
  };
}

// Filter only uninterrupted parallel track between same-side anchors.
// Exclude yards, diverging legs and junctions. Never change chain identity.
function parallel26(blocks, stops) {
  const log = [];
  let run = [];
  function flush() {
    const moves = [];
    for (let j = 2; j < run.length - 2; j++) {
      const p = run[j],
        prev = run[j - 1],
        window = run.slice(j - 2, j + 3);
      const values = window.map((q) => q.x).sort((a, b) => a - b);
      const x = p.x,
        median = values[2];
      if (
        values[4] - values[0] > 0.95 ||
        Math.abs(x) < 2.9 ||
        Math.abs(x) > 6.5
      )
        continue;
      const ref = (prev.x + run[j + 1].x) / 2;
      const target = (median + ref) / 2;
      if (Math.abs(target - x) < 0.05) continue;
      const y = cm(x + clamp(0.8 * (target - x), -0.25, 0.25));
      if (
        Math.max(Math.abs(y - prev.x), Math.abs(y - run[j + 1].x)) >
        Math.max(0.3, Math.abs(x - prev.x), Math.abs(x - run[j + 1].x))
      )
        continue;
      moves.push({ prev, p, y });
    }
    for (const { prev, p, y } of moves) {
      log.push([p.s, p.chain, p.x, y]);
      prev.y = p.x = y;
    }
    run = [];
  }
  for (const [i, b] of blocks.entries()) {
    const p = b.parts[0],
      prev = run.at(-1);
    if (
      b.parts.length !== 1 ||
      b.joins.length ||
      p.row[3] ||
      p.extension ||
      p.x * p.y <= 0 ||
      p.end - p.s < 24.9 ||
      Math.abs(p.x - p.y) > 0.65 ||
      stops.some((t) => Math.abs(t.s + 250 - i * 25) < 280)
    ) {
      flush();
      continue;
    }
    if (
      prev &&
      (prev.chain !== p.chain ||
        prev.row[1] !== p.row[1] ||
        Math.abs(prev.end - p.s) > 0.01 ||
        Math.abs(prev.y - p.x) > 0.02)
    )
      flush();
    run.push(p);
  }
  flush();
  return log;
}

// Z18: a rail head can be subpixel. Look for a common ballast strip with
// two flanks of the same polarity. Only use it near a matched vector prior.
function ballast26(pixel, prior) {
  const ranks = [];
  for (let j = -6; j <= 6; j++) {
    let score = 0,
      d = j * 0.2;
    for (let sign of [-1, 1]) {
      let sum = 0;
      for (let k = -8; k <= 8; k++) {
        const center =
          (pixel(k, d - 0.6) + pixel(k, d) + pixel(k, d + 0.6)) / 3;
        sum += Math.max(
          0,
          Math.min(
            45,
            sign * (center - pixel(k, d - 2)),
            sign * (center - pixel(k, d + 2)),
          ),
        );
      }
      score = Math.max(score, sum / 17);
    }
    ranks.push({ d, strength: score, rank: score - 2 * Math.abs(d - prior) });
  }
  ranks.sort((a, b) => b.rank - a.rank);
  const best = ranks[0];
  return best.strength >= 12 &&
    Math.abs(best.d - prior) < 0.55 &&
    best.rank - ranks.find((e) => Math.abs(e.d - best.d) > 0.6).rank > 4
    ? best
    : null;
}
