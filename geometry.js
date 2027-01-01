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
  if (!enabled || !weights.includes(1))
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
      weights[i] = 0.12;
    }
  const first = weights.findIndex((x) => x > 0),
    last = weights.findLastIndex((x) => x > 0);
  for (let i = 0; i < n; i++)
    if (i < first || i > last) {
      h[i] = h[i < first ? first : last];
      weights[i] = 0.08;
    }
  const fit = fairSeries(h, weights, 18000);
  const cap = stations.map((stop, i) =>
    i === 0 || i === n - 1 ? 0 : stop ? 2 : 25,
  );
  const aim = dem.map((v, i) => 40 * (fit[Math.min(n - 1, i + 1)] - fit[i]));
  let pitch = slew(aim, cap, 1.2);
  // Recover lost height after grade limits over a distributed 500 m window.
  for (let k = 0; k < 4; k++) {
    let y = fit[0];
    const residual = dem.map((v, i) => {
      const e = fit[i] - y;
      y += pitch[i] * 0.025;
      return e;
    });
    pitch = slew(
      pitch.map((p, i) => {
        const a = Math.max(0, i - 12),
          b = Math.min(n - 1, i + 12);
        return p + (40 * (residual[b] - residual[a])) / (b - a);
      }),
      cap,
      1.2,
    );
  }
  return { pitch: pitch.map((x) => Math.round(x * 10) / 10), datum: fit[0] };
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
    2,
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
  if (r.edits?.length) applyAlignment(rows, r.edits, east, north, tangent);
  const limits = rows.map((v, i) =>
    !opt.cant ||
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
      grade;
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
