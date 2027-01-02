// XYZ pixel centres, right-positive offsets in metres. Sample only a narrow
// strip along the chosen railway. The image cannot select a different route.
function strip25(o, z) {
  const [x, y] = world24(o.p, z),
    scale =
      (256 * 2 ** z) / (40075016.686 * Math.cos((o.p[1] * Math.PI) / 180));
  const s = Math.sin(o.angle) * scale,
    c = Math.cos(o.angle) * scale;
  return (along, right) => [
    x + s * along + c * right,
    y - c * along + s * right,
  ];
}

// Require both rails to have the same contrast polarity relative to their
// flanks. Test both bright metal and dark lines over multiple sleepers.
function pair25(pixel, prior = 0, scores28) {
  const scores = [];
  for (let j = -8; j <= 8; j++) {
    const d = j * 0.2;
    let dark = 0,
      light = 0;
    for (let k = -10; k <= 10; k++) {
      const at = (x) => pixel(k * 0.85, d + x);
      const left = at(-0.72),
        right = at(0.72);
      const a = at(-1.22) - left,
        b = at(-0.22) - left,
        c = at(0.22) - right,
        e = at(1.22) - right;
      dark += Math.max(0, Math.min(150, a, b, c, e));
      light += Math.max(0, Math.min(150, -a, -b, -c, -e));
    }
    const strength = Math.max(dark, light) / 21;
    if (scores28) scores28[j + 8] = strength;
    scores.push({ d, strength, rank: strength - 1.4 * Math.abs(d - prior) });
  }
  scores.sort((a, b) => b.rank - a.rank);
  const best = scores[0],
    other = scores.find((e) => Math.abs(e.d - best.d) > 0.65);
  if (
    !(best.strength >= 5 && best.rank - other.rank >= 1.6) ||
    Math.abs(best.d) > 1.41
  )
    return null;
  return best;
}

function accept25(hits) {
  return hits.map((hit, i) => {
    if (!hit || i < 2 || i + 2 >= hits.length) return 0;
    const group = hits.slice(i - 2, i + 3);
    if (group.some((e) => !e || Math.abs(e.d - hit.d) > 0.45)) return 0;
    const median = group.map((e) => e.d).sort((a, b) => a - b)[2];
    return Math.abs(median) < 0.15
      ? 0
      : clamp(0.75 * median + 0.25 * hit.prior, -0.9, 0.9);
  });
}

async function trace25(
  r,
  lo,
  hi,
  z,
  load,
  signal,
  progress,
  observe,
  wide = false,
) {
  const hits = Array(r.path.length).fill(null),
    cache = new Map();
  const report = {
    z,
    from_m: lo * 25,
    to_m: hi * 25,
    protected: 0,
    missing: 0,
    read: 0,
    matched: 0,
    accepted: 0,
  };
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  let failures = 0;
  async function read(id) {
    if (cache.has(id)) return cache.get(id);
    let gray = null,
      bitmap;
    try {
      bitmap = await createImageBitmap(await load(id, signal));
      if (bitmap.width !== 256 || bitmap.height !== 256) throw Error();
      ctx.clearRect(0, 0, 256, 256);
      ctx.drawImage(bitmap, 0, 0);
      const rgba = ctx.getImageData(0, 0, 256, 256).data;
      gray = new Uint8Array(65536);
      for (let j = 0; j < 65536; j++)
        gray[j] =
          (rgba[4 * j] * 3 + rgba[4 * j + 1] * 6 + rgba[4 * j + 2]) / 10;
      failures = 0;
    } catch (e) {
      signal.throwIfAborted();
      if (++failures >= 8 && !load.local)
        throw Error("타일 연속 수신 실패 · 연결 확인 또는 내 XYZ 타일 선택");
    } finally {
      bitmap?.close();
    }
    cache.set(id, gray);
    if (cache.size > 32) cache.delete(cache.keys().next().value);
    return gray;
  }
  for (let i = lo; i <= hi; i++) {
    signal.throwIfAborted();
    if ((i - lo) % 40 === 0) {
      progress(i - lo, hi - lo + 1);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    const o = r.path[i];
    if (r.block25[i]) {
      report.protected++;
      continue;
    }
    const point = strip25(o, z),
      [x, y] = point(0, 0);
    const span = wide
      ? Math.ceil(Math.hypot(...point(27, 0).map((v, k) => v - [x, y][k]))) + 2
      : Math.ceil(Math.hypot(...point(11, 0).map((v, k) => v - [x, y][k]))) + 2;
    const left = Math.floor((x - span) / 256),
      top = Math.floor((y - span) / 256);
    const tiles = [],
      stride = Math.floor((y + span) / 256) - top + 1;
    for (let a = left; a <= Math.floor((x + span) / 256); a++)
      for (let b = top; b <= Math.floor((y + span) / 256); b++)
        tiles[(a - left) * stride + b - top] = await read([z, a, b].join("/"));
    if (!wide && tiles.some((v) => !v)) {
      report.missing++;
      continue;
    }
    report.read++;
    function sample(a, b) {
      return tiles[((a >> 8) - left) * stride + (b >> 8) - top]?.[
        (b & 255) * 256 + (a & 255)
      ];
    }
    function pixel(k, d) {
      const [u, v] = point(k, d),
        a = Math.floor(u - 0.5),
        b = Math.floor(v - 0.5),
        f = u - 0.5 - a,
        g = v - 0.5 - b;
      return (
        (1 - g) * ((1 - f) * sample(a, b) + f * sample(a + 1, b)) +
        g * ((1 - f) * sample(a, b + 1) + f * sample(a + 1, b + 1))
      );
    }
    const prior = r.fused20?.[i]?.offset || 0;
    if (observe) {
      observe(i, pixel, prior);
      continue;
    }
    const hit =
      pair25(pixel, prior) ??
      (z === 18 && r.fused20?.[i]?.kind >= 0 ? ballast26(pixel, prior) : null);
    if (hit) {
      hits[i] = { ...hit, prior };
      report.matched++;
    }
  }
  const offsets = accept25(hits);
  report.accepted = offsets.filter(Boolean).length;
  return { offsets, report, hits };
}

// Second pass tracks image-supported absolute lateral targets. Everywhere
// else anchor to the original integrated OpenBVE solution, including its yaw.
function apply25(rows, r, E, N, tangent, stations, junction) {
  // Retry with a stiffer curve penalty when a local constraint fails.
  const report = r.trace25.report;
  delete report.gain;
  if (!r.trace25.offsets.some(Boolean)) return false;
  for (const gain of report.engine === 28 ? [1, 0.75, 0.5, 0.25] : [1])
    for (const penalty of [4, 9, 18]) {
      if (tryTrace26(rows, r, E, N, tangent, stations, junction, penalty, gain))
        return true;
    }
  return false;
}
function tryTrace26(
  rows,
  r,
  E,
  N,
  tangent,
  stations,
  junction,
  penalty,
  gain = 1,
) {
  const { offsets, report, hits } = r.trace25;
  let rawBefore = 0,
    rawAfter = 0;
  const active = offsets.map((d, i) => (d && !r.block25[i] ? d : 0));
  const U = [],
    V = [];
  let before = 0,
    after = 0,
    count = 0,
    unsafe = false;
  const trial = rows.map((p, i) => {
    const move = active[i] ? gain * clamp(active[i] - p.cross, -0.8, 0.8) : 0;
    U.push(p.x23 + move * Math.cos(tangent[i]));
    V.push(p.y23 - move * Math.sin(tangent[i]));
    if (active[i]) {
      count++;
      before += (p.cross - active[i]) ** 2;
      rawBefore += (p.cross - hits[i].d) ** 2;
    }
    return { ...p, error: Math.abs(move), cross: -move };
  });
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
    report.engine === 28,
  );
  trial.forEach((p, i) => {
    const shift = Math.hypot(p.x23 - rows[i].x23, p.y23 - rows[i].y23);
    if (
      !Number.isFinite(shift) ||
      Math.abs(1 / (p.radius || Infinity) - 1 / (rows[i].radius || Infinity)) >
        0.00075 ||
      shift > (r.block25[i] ? 0.04 : active[i] ? 0.92 : 0.3) ||
      (p.radius &&
        Math.abs(p.radius) <
          Math.min(250, Math.abs(rows[i].radius || Infinity)))
    )
      unsafe = true;
    p.error = Math.hypot(p.x23 - E[i], p.y23 - N[i]);
    p.cross =
      (p.x23 - E[i]) * Math.cos(tangent[i]) -
      (p.y23 - N[i]) * Math.sin(tangent[i]);
    if (active[i]) {
      after += (p.cross - active[i]) ** 2;
      rawAfter += (p.cross - hits[i].d) ** 2;
    }
  });
  if (unsafe || !(after < before && rawAfter < rawBefore)) return false;
  report.curvature_penalty = penalty;
  report.gain = gain;
  report.image_rms_before = Math.sqrt(rawBefore / count);
  report.image_rms_after = Math.sqrt(rawAfter / count);
  rows.forEach((p, i) => Object.assign(p, trial[i]));
  report.target_rms_before = Math.sqrt(before / count);
  report.target_rms_after = Math.sqrt(after / count);
  return true;
}
