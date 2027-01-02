// Sample spacing is also the OpenBVE block length in metres.
const stepM = 25;
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const horizontalRun = (grade) => stepM / Math.hypot(1, grade / 1000);
function integrateBlock(yaw, radius, pitch) {
  const run = horizontalRun(pitch),
    turn = radius ? run / radius : 0;
  const chord = radius ? 2 * radius * Math.sin(turn / 2) : run;
  return [
    chord * Math.sin(yaw + turn / 2),
    chord * Math.cos(yaw + turn / 2),
    turn,
    (run * pitch) / 1000,
  ];
}

// Least squares with a second-difference penalty. Banded LDL factorization
// keeps long routes linear in memory and time, including long unobserved bores.
function fairSeries(samples, weights, penalty) {
  const n = samples.length,
    d = Float64Array.from(weights),
    a = new Float64Array(n),
    b = new Float64Array(n);
  const y = Float64Array.from(samples, (v, i) => v * weights[i]);
  for (let i = 2; i < n; i++) {
    d[i - 2] += penalty;
    d[i - 1] += 4 * penalty;
    d[i] += penalty;
    a[i - 1] -= 2 * penalty;
    a[i] -= 2 * penalty;
    b[i] = penalty;
  }
  for (let i = 0; i < n; i++) {
    if (i >= 2) {
      b[i] /= d[i - 2];
      a[i] -= b[i] * d[i - 2] * a[i - 1];
      d[i] -= b[i] * b[i] * d[i - 2];
      y[i] -= b[i] * y[i - 2];
    }
    if (i) {
      a[i] /= d[i - 1];
      d[i] -= a[i] * a[i] * d[i - 1];
      y[i] -= a[i] * y[i - 1];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    y[i] /= d[i];
    if (i + 1 < n) y[i] -= a[i + 1] * y[i + 1];
    if (i + 2 < n) y[i] -= b[i + 2] * y[i + 2];
  }
  return y;
}
function slew(values, caps, rate) {
  const bound = caps.slice();
  for (let i = 1; i < bound.length; i++)
    bound[i] = Math.min(bound[i], bound[i - 1] + rate);
  for (let i = bound.length - 2; i >= 0; i--)
    bound[i] = Math.min(bound[i], bound[i + 1] + rate);
  const out = values.map((v, i) => clamp(v, -bound[i], bound[i]));
  for (let i = 1; i < out.length; i++)
    out[i] = clamp(out[i], out[i - 1] - rate, out[i - 1] + rate);
  return out;
}
function verticalProfile(dem, types, stations, enabled) {
  const n = dem.length,
    zero = Array(n).fill(0);
  const weights = types.map((t) => (t ? 0 : 1));
  if (!enabled || !types.some((t) => t !== 1))
    return { pitch: zero, datum: enabled ? null : 0 };
  // Downweight terrain spikes from roofs, ravines and portal cuttings.
  let h = dem.slice();
  for (let i = 0; i < n; i++)
    if (weights[i]) {
      const window = [];
      for (let j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 6); j++)
        if (weights[j]) window.push(dem[j]);
      h[i] = window.sort((a, b) => a - b)[window.length >> 1];
    }
  // A weak deck-height observation stops long viaducts from following the
  // terrain on either side of the valley. Never sample a tunnel roof as rail.
  for (let i = 0; i < n; i++)
    if (types[i] === 2) {
      const window = [];
      for (let j = Math.max(0, i - 12); j <= Math.min(n - 1, i + 12); j++)
        if (types[j] === 2) window.push(dem[j]);
      h[i] =
        window.sort((a, b) => a - b)[Math.floor(window.length * 0.3)] + 9.5;
      weights[i] = 0.55;
    }
  const first = weights.findIndex((x) => x > 0),
    last = weights.findLastIndex((x) => x > 0);
  for (let i = 0; i < n; i++)
    if (i < first || i > last) {
      h[i] = h[i < first ? first : last];
      weights[i] = 0.08;
    }
  // Solve for rail elevations. Split first and second differences from the
  // data term so stations and vertical curves are constrained in the fit.
  const cap = stations.map((stop, i) =>
    i === 0 || i === n - 1 ? 0 : stop ? 1.5 : 25,
  );
  const limit = 0.8,
    rho = 350,
    beta = 18000,
    smooth = 48000;
  const d = Float64Array.from(weights),
    a = new Float64Array(n),
    b = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    d[i - 1] += rho;
    d[i] += rho;
    a[i] -= rho;
    if (i < 2) continue;
    const k = beta + smooth;
    d[i - 2] += k;
    d[i - 1] += 4 * k;
    d[i] += k;
    a[i] -= 2 * k;
    a[i - 1] -= 2 * k;
    b[i] += k;
  }
  // The banded factorization is invariant across all projections.
  for (let i = 1; i < n; i++) {
    if (i >= 2) {
      b[i] /= d[i - 2];
      a[i] -= b[i] * d[i - 2] * a[i - 1];
      d[i] -= b[i] * b[i] * d[i - 2];
    }
    a[i] /= d[i - 1];
    d[i] -= a[i] * a[i] * d[i - 1];
  }
  const q = new Float64Array(n),
    u = q.slice(),
    v = q.slice(),
    z = q.slice(),
    y = q.slice();
  const seed = fairSeries(h, weights, smooth);
  for (let i = 1; i < n; i++) q[i] = seed[i] - seed[i - 1];
  for (let pass = 0; pass < 110; pass++) {
    for (let i = 0; i < n; i++) y[i] = weights[i] * h[i];
    for (let i = 1; i < n; i++) {
      const f = rho * (q[i] - u[i]);
      y[i] += f;
      y[i - 1] -= f;
      if (i >= 2) {
        const g = beta * (z[i] - v[i]);
        y[i] += g;
        y[i - 1] -= 2 * g;
        y[i - 2] += g;
      }
    }
    for (let i = 1; i < n; i++)
      y[i] -= a[i] * y[i - 1] + (i >= 2 ? b[i] * y[i - 2] : 0);
    for (let i = n - 1; i >= 0; i--)
      y[i] =
        y[i] / d[i] -
        (i + 1 < n ? a[i + 1] * y[i + 1] : 0) -
        (i + 2 < n ? b[i + 2] * y[i + 2] : 0);
    for (let i = 1; i < n; i++) {
      const bound = cap[i - 1] / 40;
      u[i] += y[i] - y[i - 1];
      q[i] = clamp(u[i], -bound, bound);
      u[i] -= q[i];
      if (i >= 2) {
        v[i] += y[i] - 2 * y[i - 1] + y[i - 2];
        z[i] = clamp(v[i], -limit / 40, limit / 40);
        v[i] -= z[i];
      }
    }
  }
  const aim = cap.map((_, i) => (i + 1 < n ? 40 * (y[i + 1] - y[i]) : 0));
  const pitch = slew(aim, cap, limit);
  let height = 0,
    offset = 0,
    sum = 0,
    carry = 0;
  for (let i = 0; i < n; i++) {
    sum += weights[i];
    offset += (y[i] - height) * weights[i];
    const prev = i ? pitch[i - 1] : 0;
    const value = clamp(
      Math.round((pitch[i] + carry) * 10) / 10,
      Math.max(-cap[i], prev - limit),
      Math.min(cap[i], prev + limit),
    );
    carry = clamp(carry + pitch[i] - value, -0.05, 0.05);
    pitch[i] = Math.round(value * 10) / 10;
    height += (pitch[i] * horizontalRun(pitch[i])) / 1000;
  }
  return { pitch, datum: offset / sum };
}
// Fit a straight chord only where all intermediate observations agree.
// Overlapping 200 m windows tolerate decimetre digitising noise without
// treating an isolated collinear pair on a long curve as a tangent.
function straightHeadings(east, north, headings) {
  const result = new Array(east.length),
    span = 8;
  for (let i = 0; i + span < east.length; i++) {
    const x = east[i + span] - east[i],
      y = north[i + span] - north[i];
    const length = Math.hypot(x, y);
    if (length < span * stepM - 0.04) continue;
    let residual = 0;
    for (let j = i + 1; j < i + span; j++)
      residual = Math.max(
        residual,
        Math.abs((east[j] - east[i]) * y - (north[j] - north[i]) * x) / length,
      );
    if (residual > 0.2) continue;
    const angle = headings[i] + wrapAngle(Math.atan2(x, y) - headings[i]);
    for (let j = i + 2; j <= i + span - 2; j++) result[j] = angle;
  }
  return result;
}
// Fit x² + y² = Ax + By + C to a centred observation window.
function circle21(E, N, i, h) {
  if (i < h || i + h >= E.length) return null;
  let x = 0,
    y = 0,
    xx = 0,
    yy = 0,
    xy = 0,
    xr = 0,
    yr = 0;
  const n = 2 * h + 1;
  for (let j = i - h; j <= i + h; j++) {
    x += E[j] / n;
    y += N[j] / n;
  }
  for (let j = i - h; j <= i + h; j++) {
    const a = E[j] - x,
      b = N[j] - y,
      r = a * a + b * b;
    xx += a * a;
    yy += b * b;
    xy += a * b;
    xr += a * r;
    yr += b * r;
  }
  const det = xx * yy - xy * xy;
  if (det < 1e-9 * (xx + yy) ** 2) return null;
  const u = (xr * yy - yr * xy) / (2 * det),
    v = (yr * xx - xr * xy) / (2 * det);
  const R = Math.sqrt(u * u + v * v + (xx + yy) / n);
  let residual = 0;
  for (let j = i - h; j <= i + h; j++)
    residual = Math.max(
      residual,
      Math.abs(Math.hypot(E[j] - x - u, N[j] - y - v) - R),
    );
  const sign = Math.sign(u * (N[i + h] - N[i - h]) - v * (E[i + h] - E[i - h]));
  return { radius: R * sign, residual };
}
function restore21(rows, E, N, tangent) {
  const n = rows.length;
  const runs = rows.map((p) => horizontalRun(p.pitch));
  const original = rows.map((p, i) => (p.radius ? runs[i] / p.radius : 0));
  const fits = rows.map((p, i) => circle21(E, N, i, 4));
  if (n < 10) return;
  const turns = original.slice();
  for (let i = 1; i < n - 1; i++) {
    if (Math.abs(original[i]) < 0.068) continue;
    let end = i;
    while (
      end + 1 < n &&
      Math.sign(original[end + 1]) === Math.sign(original[i]) &&
      Math.abs(original[end + 1]) > 0.038
    )
      end++;
    const lo = Math.max(i - 3, 0),
      hi = Math.min(end + 4, n),
      span = hi - lo;
    // Adjacent fitting windows can overlap. Preserve the corrected turn sum.
    const data = turns.slice(lo, hi);
    const target = data.map((t, j) => {
      const f = fits[lo + j];
      return f &&
        f.residual < 0.55 &&
        f.radius * t > 0 &&
        Math.abs(f.radius) > 100
        ? 0.4 * t + (0.6 * runs[lo + j]) / f.radius
        : t;
    });
    const sol = fairSeries(
      target,
      target.map(() => 1),
      6,
    );
    const mid = (span - 1) / 2;
    let d = 0,
      m = 0,
      den = 0;
    for (let j = 0; j < span; j++) {
      const e = data[j] - sol[j];
      d += e;
      m += e * (j - mid);
      den += (j - mid) ** 2;
    }
    let lateral = 0,
      angle = 0,
      max = 0;
    for (let j = 0; j < span; j++) {
      sol[j] += d / span + (m * (j - mid)) / den;
      lateral += 25 * (angle + (sol[j] - data[j]) / 2);
      angle += sol[j] - data[j];
      max = Math.max(max, Math.abs(lateral));
    }
    let weight = Math.min(1, 1.75 / (max || 1));
    for (let j = 0; j < span; j++)
      if (Math.abs(sol[j]) > runs[lo + j] / 100) weight = 0;
    for (let j = 0; j < span; j++)
      turns[lo + j] = data[j] + weight * (sol[j] - data[j]);
    i = hi - 1;
  }
  for (let i = 2; i < n - 2; i++) {
    let k = turns[i];
    if (
      Math.abs(k) < 0.002 &&
      (k * turns[i - 1] < 0 || k * turns[i + 1] < 0) &&
      Math.max(Math.abs(turns[i - 1]), Math.abs(turns[i + 1])) < 0.008
    ) {
      turns[i - 1] += k / 2;
      turns[i + 1] += k / 2;
      turns[i] = 0;
    }
  }
  let x = 0,
    y = 0,
    yaw = rows[0].yaw;
  rows.forEach((p, i) => {
    p.x23 = x;
    p.y23 = y;
    p.yaw = yaw;
    p.error = Math.hypot(x - E[i], y - N[i]);
    p.cross =
      (x - E[i]) * Math.cos(tangent[i]) - (y - N[i]) * Math.sin(tangent[i]);
    p.radius =
      Math.abs(turns[i]) < 1e-7
        ? 0
        : Math.round((runs[i] * 100) / turns[i]) / 100;
    const [a, b, c] = integrateBlock(yaw, p.radius, p.pitch);
    x += a;
    y += b;
    yaw += c;
  });
}

// Global least squares on the actual 25 m block commands. State is east,
// north and 25 * heading correction. The scalar control is 25 * change in
// block turn. Eliminate controls backwards, then replay rounded radii.
// No teleporting or resetting accumulated position at the control points.
function fit23(
  rows,
  E,
  N,
  tangent,
  stations,
  junction,
  active,
  model,
  imagePenalty = 18,
  smoothing = false,
  precise = false,
  lateral = false,
) {
  const n = rows.length;
  if (n < 10) return;
  const gains = new Float64Array(4 * n);
  for (let iteration = 0; iteration < (smoothing ? 1 : 3); iteration++) {
    let xx = 0,
      xy = 0,
      yy = 0,
      xh = 0,
      yh = 0,
      hh = 0,
      vx = 0,
      vy = 0,
      vh = 0;
    for (let i = n - 1; i >= 0; i--) {
      const p = rows[i],
        run = horizontalRun(p.pitch);
      const turn = p.radius ? run / p.radius : 0;
      const mid = p.yaw + turn / 2;
      const a = (Math.cos(mid) * run) / 25,
        b = (-Math.sin(mid) * run) / 25;
      // Linearized motion x' = x + a*(heading + control/2), likewise y.
      const dx = xx * a + xy * b,
        dy = xy * a + yy * b;
      const cx = xh + dx / 2,
        cy = yh + dy / 2,
        ch = hh + (xh * a + yh * b) / 2;
      const c = a * cx + b * cy + ch,
        v = vx * a + vy * b;
      const design = model?.[i];
      const eligible =
        design && !junction[i] && !stations[i] && Math.abs(turn) < 0.09;
      const delta = eligible ? clamp(design.k * run - turn, -0.006, 0.006) : 0;
      const reg = design
        ? p.radius
          ? smoothing
            ? 90
            : 18
          : design.k && Math.abs(delta) > 0.002
            ? 120
            : 1e10
        : active
          ? active[i] || active[i + 1]
            ? imagePenalty
            : 1e7
          : p.radius
            ? 90
            : 1e10;
      const inv = 1 / (reg + ch + (cx * a + cy * b) / 2);
      const k = 4 * i;
      gains[k] = cx * inv;
      gains[k + 1] = cy * inv;
      gains[k + 2] = c * inv;
      gains[k + 3] =
        (vh +
          v / 2 -
          (eligible && reg < 1e6
            ? reg *
              delta *
              (smoothing ? 0.65 : design.transition ? 0.25 : 0.12) *
              25
            : 0)) *
        inv;
      const w = active
        ? active[i]
          ? 1
          : 100
        : (stations[i] || junction[i] ? 3 : 1) *
          (iteration && Math.abs(p.cross) > 1.2 ? 15 : 1);
      hh += a * (2 * xh + dx) + b * (2 * yh + dy) - c * c * inv;
      xh += dx - cx * c * inv;
      yh += dy - cy * c * inv;
      const east = Math.cos(tangent[i]),
        north = -Math.sin(tangent[i]);
      const ex = p.x23 - E[i],
        ey = p.y23 - N[i],
        residual = ex * east + ey * north;
      xx += (lateral ? w * east * east : w) - cx * cx * inv;
      xy += (lateral ? w * east * north : 0) - cx * cy * inv;
      yy += (lateral ? w * north * north : w) - cy * cy * inv;
      vh += v - c * gains[k + 3];
      vx += w * (lateral ? residual * east : ex) - cx * gains[k + 3];
      vy += w * (lateral ? residual * north : ey) - cy * gains[k + 3];
    }
    let x = 0,
      y = 0,
      yaw = rows[0].yaw,
      loss = 0,
      old = 0;
    const next = [];
    for (let i = 0; i < n; i++) {
      const p = rows[i],
        k = i * 4,
        run = horizontalRun(p.pitch);
      const adjust =
        -(
          gains[k] * (x - p.x23) +
          gains[k + 1] * (y - p.y23) +
          gains[k + 2] * 25 * (yaw - p.yaw) +
          gains[k + 3]
        ) / 25;
      const t = clamp(
        (p.radius ? run / p.radius : 0) + adjust,
        -run / 100,
        run / 100,
      );
      const radius =
        Math.abs(t) < (p.radius ? 1e-7 : 0.00015)
          ? 0
          : precise
            ? +(run / t).toFixed(6)
            : Math.round((100 * run) / t) / 100;
      const error = Math.hypot(x - E[i], y - N[i]);
      const cross =
        (x - E[i]) * Math.cos(tangent[i]) - (y - N[i]) * Math.sin(tangent[i]);
      next.push({ x23: x, y23: y, yaw, radius, error, cross });
      if (lateral) {
        loss += cross ** 2;
        old += p.cross ** 2;
      } else {
        loss += error ** 2 + 5 * Math.max(0, error - 1.2) ** 2;
        old += p.error ** 2 + 5 * Math.max(0, p.error - 1.2) ** 2;
      }
      const [u, v, d] = integrateBlock(yaw, radius, p.pitch);
      x += u;
      y += v;
      yaw += d;
    }
    if (!smoothing && !(loss < old)) break;
    rows.forEach((p, i) => Object.assign(p, next[i]));
  }
}

function routeGeometry(r, opt) {
  mapLayers();
  const path = r.path,
    n = path.length;
  const types = path.map((o) => o.w[1]),
    dem = path.map((o) => elevation(...o.p));
  const stations = path.map(
    (o, i) =>
      !!opt.layout?.blocks[i + 10]?.pads.length ||
      r.list.some((t) => o.s >= t.s - 170 && o.s < t.s + 30),
  );
  const junction = path.map(
    (o, i) =>
      !!opt.layout?.blocks[i + 10]?.joins.some((v) => Math.abs(v.x) < 1.7),
  );
  const speeds = path.map((o) =>
    /^\d+$/.test(o.w[2]) && +o.w[2] > 0 ? +o.w[2] : opt.speed,
  );
  const { pitch, datum } = verticalProfile(dem, types, stations, opt.slope);
  // Use the chord midpoint for each observation, not the start of the next block.
  const headings = [],
    east = [0],
    north = [0];
  for (let i = 1; i < n; i++) {
    const a = path[i - 1].p,
      b = path[i].p,
      x = dx(a, b),
      y = dy(a, b),
      theta = Math.atan2(x, y);
    east.push(east[i - 1] + x);
    north.push(north[i - 1] + y);
    headings.push(
      i === 1 ? theta : headings.at(-1) + wrapAngle(theta - headings.at(-1)),
    );
  }
  const fused =
    typeof fusion20 === "function" ? fusion20(r, junction, stations) : null;
  const smooth = fairSeries(
    headings,
    headings.map(() => 1),
    1.65,
  );
  const tangent = [smooth[0] - (smooth[1] - smooth[0]) / 2];
  for (let i = 1; i < n - 1; i++) tangent.push((smooth[i - 1] + smooth[i]) / 2);
  tangent.push(smooth.at(-1) + (smooth.at(-1) - smooth.at(-2)) / 2);
  tangent.push(tangent.at(-1));
  const straight = straightHeadings(east, north, headings);
  straight.forEach((angle, i) => {
    tangent[i] = angle;
  });
  const turns = tangent.map((t, i) =>
    i ? t - tangent[i - 1] : tangent[1] - t,
  );
  // Use a common radius in stable portions. Vary curvature across approach blocks.
  // Collapse nearly uniform signed curvature to a common radius. Preserve
  // total heading across each group. Leave the entry and exit ramps free.
  const circular = new Float64Array(n);
  for (let i = 0; i < n;) {
    const t = turns[i + 1];
    if (Math.abs(t) < 0.001) {
      i++;
      continue;
    }
    let end = i + 1;
    while (
      end < n &&
      end - i < 12 &&
      Math.abs(turns[end + 1] - t) < 0.105 * Math.abs(t)
    )
      end++;
    if (end - i < 4) {
      i++;
      continue;
    }
    let length = 0;
    for (let j = i; j < end; j++) length += horizontalRun(pitch[j]);
    const R = Math.round((length / (tangent[end] - tangent[i])) * 100) / 100;
    if (Math.abs(R) >= 100) circular.fill(R, i, end);
    i = end;
  }
  let yaw = tangent[0],
    x = 0,
    y = 0,
    height = datum,
    oldYaw = path[0].angle,
    ox = 0,
    oy = 0;
  let clipped = 0;
  const rows = path.map((o, i) => {
    const ex = x - east[i],
      ey = y - north[i],
      cross = ex * Math.cos(tangent[i]) - ey * Math.sin(tangent[i]);
    const run = horizontalRun(pitch[i]);
    // Gently steer back to the observed alignment after filtering and rounding.
    const target =
      (tangent[i] - yaw) * 0.65 +
      turns[i + 1] -
      clamp((cross - (fused?.[i].offset ?? 0)) * 0.006, -0.012, 0.012);
    const fixed =
      circular[i] &&
      Math.abs(cross) < 0.65 &&
      Math.abs(tangent[i] - yaw) < 0.005;
    const onLine =
      straight[i + 1] != null &&
      Math.abs(cross) < 0.45 &&
      Math.abs(straight[i + 1] - yaw) < 0.006;
    // Acquire the fitted heading, then hold zero curvature through the tangent.
    const turn = onLine
      ? straight[i] != null &&
        Math.abs(cross + 150 * (yaw - straight[i + 1])) < 0.45
        ? 0
        : straight[i + 1] - yaw - cross / 180
      : fixed
        ? run / circular[i]
        : clamp(target, -run / 100, run / 100);
    if (!onLine && !fixed && turn !== target) clipped++;
    const radius =
      Math.abs(turn) < 0.00045 ? 0 : Math.round((run / turn) * 100) / 100;
    const legacy = i ? wrapAngle(o.angle - path[i - 1].angle) : 0;
    const oldRadius =
      Math.abs(legacy) < 0.0005
        ? 0
        : Math.round(25 / clamp(legacy, -0.25, 0.25));
    const oldGrade =
      opt.slope && !stations[i] && !types[i]
        ? clamp(
            Math.round(
              path[Math.min(n - 1, i + 20)].p[2] -
                path[Math.max(0, i - 20)].p[2],
            ),
            -25,
            25,
          )
        : 0;
    const [u, v, a, h] = integrateBlock(yaw, radius, pitch[i]),
      [du, dv, da] = integrateBlock(oldYaw, oldRadius, oldGrade);
    const row = {
      s: o.s,
      radius,
      pitch: pitch[i],
      speed: speeds[i],
      dem: dem[i],
      height,
      yaw,
      error: Math.hypot(ex, ey),
      previous: Math.hypot(ox - east[i], oy - north[i]),
      cross,
      source: !opt.slope
        ? "flat"
        : datum === null
          ? "unanchored"
          : types[i] === 2
            ? "deck"
            : types[i]
              ? "interpolated"
              : "DEM",
    };
    x += u;
    y += v;
    yaw += a;
    if (height !== null) height += h;
    ox += du;
    oy += dv;
    oldYaw += da;
    return row;
  });
  restore21(rows, east, north, tangent);
  fit23(rows, east, north, tangent, stations, junction);
  if (
    typeof design26 === "function" &&
    r.seq?.length &&
    n >= 10 &&
    !r.edits?.length
  )
    solve26(r, rows, east, north, tangent, stations, junction, speeds);
  else delete r.design26;
  r.block25 = path.map(
    (o, i) =>
      i < 3 ||
      i >= n - 3 ||
      o.w[1] === 1 ||
      stations[i] ||
      junction[i] ||
      junction[i - 1] ||
      junction[i + 1] ||
      !!r.sourceRules?.some((rule) => rule.from <= i * 25 && i * 25 < rule.to),
  );
  if (r.trace25) {
    for (const key of [
      "image_rms_before",
      "image_rms_after",
      "target_rms_before",
      "target_rms_after",
    ])
      delete r.trace25.report[key];
    r.trace25.report.applied =
      !r.edits?.length &&
      apply25(rows, r, east, north, tangent, stations, junction);
  }
  if (r.edits?.length) applyAlignment(rows, r.edits, east, north, tangent);
  r.switches27 =
    typeof restore27 === "function" && r.seq?.length && !r.edits?.length
      ? restore27(r, opt.layout, rows, east, north, tangent)
      : [];
  if (typeof rebuild32 === "function")
    rebuild32(r, rows, east, north, tangent, stations, junction);
  const limits = rows.map((v, i) =>
    !opt.cant ||
    v.switch27 ||
    junction[i] ||
    stations[i] ||
    i === 0 ||
    i === n - 1 ||
    !v.radius
      ? 0
      : 150,
  );
  for (let i = 1; i < n; i++)
    if (rows[i].radius * rows[i - 1].radius < 0) limits[i] = limits[i - 1] = 0;
  const bank = slew(
    rows.map((p) =>
      p.radius ? (0.65 * 11.8 * p.speed * p.speed) / p.radius : 0,
    ),
    limits,
    20,
  );
  rows.forEach((p, i) => {
    const k = (q) => (q?.radius ? 1 / q.radius : 0);
    const change = Math.max(
      Math.abs(k(p) - k(rows[i - 1])),
      Math.abs(k(p) - k(rows[i + 1])),
    );
    p.kind = p.spiral
      ? "transition"
      : !p.radius
        ? "straight"
        : change > Math.max(0.000025, Math.abs(k(p)) * 0.09)
          ? "transition"
          : "circular";
    p.cant =
      Math.sign(bank[i]) === Math.sign(p.radius)
        ? Math.round(Math.abs(bank[i]))
        : 0;
  });
  const stats = (key) => {
    const values = rows.map((v) => v[key]).sort((a, b) => a - b);
    return {
      rms: Math.sqrt(values.reduce((s, x) => s + x * x, 0) / n),
      p95: values[Math.floor(0.95 * n)],
      max: values.at(-1),
    };
  };
  return { rows, clipped, before: stats("previous"), after: stats("error") };
}

// Only reconcile segments with the same chain. Do not shift shared switch nodes,
// platforms or intentional changes of gauge between lines.
function refineParallel(blocks, stops) {
  const last = new Map(),
    changes = [];
  for (const [i, block] of blocks.entries()) {
    for (const p of block.parts) {
      const prev = last.get(p.chain);
      last.set(p.chain, p);
      if (
        !prev ||
        p.extension ||
        prev.extension ||
        Math.abs(prev.end - p.s) > 0.05 ||
        Math.abs(prev.y - p.x) > 0.1
      )
        continue;
      const joint =
        block.joins.length ||
        blocks[i - 1]?.joins.length ||
        blocks[i + 1]?.joins.length;
      if (joint || stops.some((t) => Math.abs(t.s + 250 - p.s) < 270)) continue;
      const x = (p.x + prev.y) / 2;
      if (
        Math.abs(x) < 3.4 ||
        Math.abs(x) > 7 ||
        Math.max(Math.abs(x - prev.x), Math.abs(x - p.y)) > 0.35
      )
        continue;
      const target =
        prev.x + ((p.y - prev.x) * (p.s - prev.s)) / (p.end - prev.s);
      changes.push([prev, p, cm(x + clamp(0.5 * (target - x), -0.08, 0.08))]);
    }
  }
  for (const [prev, p, x] of changes) prev.y = p.x = x;
}

function showGeometry(r) {
  const result = routeGeometry(r, {
    layout: r.layout,
    cant: $("cant").checked,
    slope: $("slope").checked,
    speed: +$("speed").value || 80,
  });
  if (typeof preview27 === "function") r.preview27 = preview27(r, result.rows);
  const { rows, after } = result,
    n = rows.length;
  $("curveStats").textContent =
    "직선 " +
    ((rows.filter((p) => !p.radius).length * 100) / n).toFixed(1) +
    "% · 최소 반경 제한 " +
    result.clipped +
    "회 · 측방 편차 최대 " +
    Math.max(...rows.map((p) => Math.abs(p.cross))).toFixed(2) +
    " m";
  const design = r.design26?.stats,
    report = r.trace25?.report;
  $("designStatus26").textContent = design
    ? "5 m 설계 추정 · 직선 " +
      design.straight +
      " / 원곡선 " +
      design.circular +
      " / 완화 " +
      design.transitions +
      (design.applied ? " · 적용" : " · 기존 선형 유지")
    : "";
  if (r.switches27.length)
    $("designStatus26").textContent +=
      " · 분기부 보정 " +
      r.switches27.filter((p) => p.applied).length +
      "/" +
      r.switches27.length +
      " · SCO " +
      r.switches27.filter((p) => p.kind === "SCO").length;
  $("traceStatus26").textContent = report
    ? "영상 후보 " +
      report.accepted +
      "점 · " +
      (report.applied
        ? "1차 RMS " +
          report.image_rms_before.toFixed(3) +
          " → " +
          report.image_rms_after.toFixed(3) +
          " m"
        : "보정 보류")
    : "";
  if (r.trace25?.multi)
    $("traceStatus26").textContent +=
      " · 인접선 보정 " + (r.layout?.changes29.length ?? 0) + "곳";
  if (r.path32) $("traceStatus26").textContent += summary32(r);
  quality21(r, rows);
  const canvas = $("profilePlot"),
    g = canvas.getContext("2d"),
    slider = $("profileAt");
  slider.max = (n - 1) * 25;
  const x = (i) => 98 + (1310 * i) / (n - 1);
  const max = Math.max(10, ...rows.map((p) => Math.max(p.dem, p.height || 0)));
  const min = Math.min(0, ...rows.map((p) => Math.min(p.dem, p.height || 0)));
  const y = (v) => 215 - (180 * (v - min)) / (max - min);
  const signed = (p) => p.cant * Math.sign(p.radius);
  $("fitError").textContent =
    "지도 위치 오차 · RMS " +
    after.rms.toFixed(2) +
    " m  /  최대 " +
    after.max.toFixed(2) +
    " m";
  function render() {
    const i = clamp(Math.round(+slider.value / 25), 0, n - 1),
      row = rows[i];
    g.fillStyle = "#102c3e";
    g.fillRect(0, 0, 1440, 390);
    g.font = "21px sans-serif";
    for (const [v, label] of [
      [35, Math.ceil(max) + " m"],
      [215, Math.floor(min) + " m"],
      [291, "캔트"],
    ]) {
      g.fillStyle = "#a7c5d4";
      g.fillText(label, 9, v + 7);
      g.fillStyle = "#305163";
      g.fillRect(98, v, 1310, 2);
    }
    rows.forEach((p, j) => {
      if (!r.path[j].w[1]) return;
      g.fillStyle = r.path[j].w[1] === 1 ? "#7b92aa" : "#65c7ff";
      g.fillRect(x(j), 225, Math.ceil(1310 / n), 7);
    });
    function trace(color, f, w) {
      g.beginPath();
      g.strokeStyle = color;
      g.lineWidth = w;
      rows.forEach((p, j) => g.lineTo(x(j), f(p)));
      g.stroke();
    }
    trace("#b7c8d0", (p) => y(p.dem), 2);
    if (row.height != null && ($("slope").checked || r.edits?.length))
      trace("#59e7bf", (p) => y(p.height), 4);
    trace("#ffc56f", (p) => 291 - signed(p) * 0.31, 3);
    for (let k = 0; k <= 5; k++) {
      g.fillStyle = "#c1d6e2";
      g.textAlign = k === 5 ? "right" : "left";
      g.fillText(
        (((n - 1) * 0.025 * k) / 5).toFixed(1) + " km",
        x(((n - 1) * k) / 5),
        373,
      );
    }
    g.textAlign = "left";
    g.fillStyle = "#fff";
    g.fillRect(x(i), 16, 2, 321);
    renderEditor(r, i, rows);
    imagery24.sync(r, i, rows);
    const grade =
      row.source === "manual"
        ? "입력 " + row.pitch + "‰"
        : row.source === "unanchored"
          ? "지상 기준점 없음 · 평탄"
          : row.source === "flat"
            ? "평탄 설정"
            : "추정 " +
              row.height.toFixed(1) +
              " m · " +
              row.pitch.toFixed(1) +
              "‰";
    $("geometryReadout").textContent =
      (row.edited ? "편집 · " : "") +
      "RouteViewer " +
      (row.s + 250) +
      " m  ·  " +
      { straight: "직선", transition: "완화곡선", circular: "원곡선" }[
        row.kind
      ] +
      (row.radius
        ? " " +
          (row.radius > 0 ? "우" : "좌") +
          " R" +
          Math.abs(row.radius).toFixed(1) +
          " m"
        : "") +
      "  ·  캔트 " +
      row.cant +
      " mm  ·  " +
      grade +
      (row.height === null || row.source === "flat"
        ? ""
        : " · DEM " +
          row.dem.toFixed(1) +
          "m · 레일−지표 " +
          (row.height - row.dem).toFixed(1) +
          "m · 구배 변화 " +
          (row.pitch - (rows[i - 1]?.pitch ?? 0)).toFixed(1) +
          "‰");
  }
  slider.oninput = render;
  canvas.onclick = (e) => {
    const box = canvas.getBoundingClientRect();
    slider.value =
      25 *
      Math.round(
        clamp((((e.clientX - box.left) * 1440) / box.width - 98) / 1310, 0, 1) *
          (n - 1),
      );
    render();
  };
  render();
}

function quality21(r, rows) {
  const list = $("issues21"),
    paired = pairedAudit21(r);
  list.replaceChildren();
  $("mode21").textContent =
    (simulation21 ? "복선 가정 · 공사 중 링크 사용 가능" : "OSM 운행망") +
    " · " +
    (paired?.available
      ? "양방향 공용 " +
        (paired.shared.reduce((s, v) => s + v.length, 0) / 1000).toFixed(3) +
        " km"
      : "역방향 대조 없음") +
    " · 출발 기준 거리";
  function issue(m, label) {
    const b = document.createElement("button");
    b.textContent = (m / 1000).toFixed(3) + " km · " + label;
    b.onclick = () => {
      $("editor").open = true;
      jump19(m);
      $("editor").scrollIntoView();
    };
    list.append(b);
  }
  for (const v of paired?.shared ?? [])
    issue(v.from, "양방향 공용 " + Math.round(v.length) + "m");
  for (const row of paired?.directions21 ?? [])
    if (row[5]) issue(+row[0], "공사 중 가정 " + row[5]);
  for (const c of r.layout?.crossings21 ?? [])
    issue(c.at - 250, "입체교차 추정 " + c.height + "m");
  for (let i = 0; i < rows.length; i++) {
    const p = rows[i];
    if (p.radius && Math.abs(p.radius) < 300) {
      let low = i;
      while (
        i + 1 < rows.length &&
        rows[i + 1].radius * p.radius > 0 &&
        Math.abs(rows[i + 1].radius) < 300
      ) {
        if (Math.abs(rows[++i].radius) < Math.abs(rows[low].radius)) low = i;
      }
      issue(rows[low].s, "급곡선 R" + Math.abs(rows[low].radius).toFixed(1));
    } else if (Math.abs(p.cross) > 2)
      issue(p.s, "측방 편차 " + p.cross.toFixed(1) + "m");
    else if (
      p.radius * rows[i - 1]?.radius < 0 &&
      Math.min(Math.abs(p.radius), Math.abs(rows[i - 1].radius)) < 2000
    )
      issue(p.s, "곡률 반전");
  }
  if (!list.children.length) list.textContent = "검출 항목 없음";
}
