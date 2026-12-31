// Conventional Korean-style colour light signals. Distances and speeds are
// simulation defaults, not interlocking data or real railway instructions.
function signalHead(n, aspect) {
  const lamps = {
    3: ["G", "Y", "R"],
    4: ["Y", "G", "R", "Y"],
    5: ["Y", "G", "R", "Y", "G"],
  }[n];
  const lit = [
    [lamps.indexOf("R")],
    [0, 3],
    [n === 3 ? 1 : 3],
    [1, 3],
    [lamps.lastIndexOf("G")],
  ][aspect];
  const paint = "29,34,37",
    rim = "75,82,85",
    step = 0.365,
    half = ((n - 1) * step) / 2;
  let mesh = "";
  const round = (a) => a.map((v) => +v.toFixed(4));
  function sheet(v, c, glow = false) {
    mesh += face(v.map(round), c);
    if (glow) mesh += "SetEmissiveColor," + c + "\r\n";
  }
  function arc(cx, cy, r, a, z) {
    return [cx + r * Math.sin(a), cy + r * Math.cos(a), z];
  }
  function annulus(
    y,
    r,
    s,
    z,
    f,
    c,
    glow = false,
    start = 0,
    end = Math.PI * 2,
  ) {
    for (let i = 0; i < 24; i++) {
      const a = start + ((end - start) * i) / 24,
        b = start + ((end - start) * (i + 1)) / 24;
      sheet(
        [
          arc(0, y, r, a, z),
          arc(0, y, r, b, z),
          arc(0, y, s, b, f),
          arc(0, y, s, a, f),
        ],
        c,
        glow,
      );
    }
  }
  // Painted backing plate with rounded ends, metal trim and individual hoods.
  mesh += box(-0.244, -half, 0, 0.488, 2 * half, 0.18, paint);
  for (const q of [-1, 1]) {
    const a = q === 1 ? -Math.PI / 2 : Math.PI / 2;
    annulus(q * half, 0.244, 0, 0, 0, paint, false, a, a + Math.PI);
    annulus(q * half, 0.244, 0.244, 0, 0.18, rim, false, a, a + Math.PI);
    annulus(q * half, 0.244, 0.227, -0.004, -0.004, rim, false, a, a + Math.PI);
    mesh += box(q * 0.235 - 0.009, -half, -0.005, 0.018, 2 * half, 0.01, rim);
  }
  lamps.forEach((color, i) => {
    const y = half - step * i,
      on = lit.includes(i);
    annulus(y, 0.164, 0.144, -0.006, -0.064, rim);
    annulus(y, 0.144, 0.122, -0.064, -0.062, "12,16,18");
    const colors = {
      G: ["0,157,91", "10,255,149", "154,255,221"],
      Y: ["237,139,0", "255,210,12", "255,245,144"],
      R: ["178,8,6", "255,18,8", "255,99,60"],
    };
    const [a, b, c] = on ? colors[color] : ["25,29,30", "38,43,43", "49,55,55"];
    annulus(y, 0.122, 0.105, -0.063, -0.071, a, on);
    annulus(y, 0.105, 0.056, -0.071, -0.081, b, on);
    annulus(y, 0.056, 0, -0.081, -0.085, c, on);
    for (let j = -9; j < 9; j++) {
      const hood = (k) => {
        let a = (k * Math.PI) / 18;
        return arc(0, y, 0.158, a, -0.125 - 0.235 * Math.cos(a));
      };
      sheet(
        [
          arc(0, y, 0.158, (j * Math.PI) / 18, -0.016),
          arc(0, y, 0.158, ((j + 1) * Math.PI) / 18, -0.016),
          hood(j + 1),
          hood(j),
        ],
        "18,23,26",
      );
    }
  });
  return mesh;
}
function mast(n, height, lite) {
  const h = height + (n - 1) * 0.1825,
    steel = "131,141,145",
    black = "50,54,56";
  let m =
    box(-0.29, -0.5, -0.16, 0.58, 0.7, 0.6, "158,157,150") +
    box(-0.205, 0.2, -0.06, 0.41, 0.05, 0.42, black);
  for (let i = 0; i < 12; i++) {
    const p = (k, y) => [
      0.089 * Math.cos((k * Math.PI) / 6),
      y,
      0.24 + 0.089 * Math.sin((k * Math.PI) / 6),
    ];
    m += face(
      [p(i, 0.24), p(i + 1, 0.24), p(i + 1, h), p(i, h)].map((v) =>
        v.map((x) => +x.toFixed(4)),
      ),
      [169, 162, 147, 126, 106, 96, 93, 100, 108, 122, 141, 157].map((q) =>
        [q, q + 5, q + 8].join(","),
      )[i],
    );
  }
  for (let j = 0; j < 6; j++)
    m += box(
      -0.102,
      0.29 + j * 0.155,
      0.138,
      0.204,
      0.153,
      0.204,
      j % 2 ? "244,183,27" : black,
    );
  if (!lite) {
    for (const x of [-0.185, 0.155])
      m += box(x, 0.45, 0.58, 0.03, h - 0.44, 0.04, steel);
    for (let y = 0.56; y < h; y += 0.32)
      m += box(-0.18, y, 0.58, 0.36, 0.028, 0.038, steel);
    for (let y = 1.15; y < h; y += 1.2)
      m += box(-0.04, y, 0.25, 0.08, 0.06, 0.35, steel);
    m += box(-0.34, height - 1.11, 0.26, 0.68, 0.07, 0.55, black);
  }
  return m;
}
// All artwork is generated offline. Board fronts face the approaching cab.
function driving(
  r,
  opt,
  selected,
  profile,
  add,
  object,
  place,
  files,
  folder,
  write,
) {
  const settings = opt.drive,
    definitions = [],
    times = new Map(),
    inventory = ["position_m,device,label,x_m,source"],
    signals = [];
  if (!settings) return { times, definitions };
  const { aspect, signs, ats, interval, departure, dwell } = settings;
  const end = r.len + 250;
  const stops = r.list
    .map((t, j) => ({
      j,
      name: t.name,
      at: r.layout?.stations[j].at ?? 250 + t.s,
      side: r.layout?.stations[j].side ?? -1,
    }))
    .filter((t) => selected.has(t.j));
  const speedAt = (s) =>
    profile[clamp(Math.floor(s / 25), 0, profile.length - 1)];
  // Integrate a speed envelope with acceleration and braking at station stops.
  let clock = departure;
  function stamp(sec) {
    const p = (x) => String(x).padStart(2, "0");
    return (
      p(Math.floor(sec / 3600)) +
      "." +
      p(Math.floor(sec / 60) % 60) +
      p(sec % 60)
    );
  }
  const readable = (v) =>
    v.slice(0, -5) + ":" + v.slice(-4, -2) + ":" + v.slice(-2);
  const table = ["station,position_m,arrival,departure,dwell_s"];
  for (const [i, t] of stops.entries()) {
    if (i) {
      const from = stops[i - 1].at,
        len = t.at - from;
      let duration = 0;
      for (let x = 0; x < len; x += 10) {
        const step = Math.min(10, len - x),
          mid = x + step / 2;
        const v = Math.min(
          (speedAt(from + mid).speed / 3.6) * 0.91,
          Math.sqrt(1.4 * mid),
          Math.sqrt(1.6 * (len - mid)),
        );
        duration += step / Math.max(1, v);
      }
      clock += 5 * Math.ceil(duration / 5);
    }
    const arrival = stamp(i ? clock : Math.max(0, clock - dwell)),
      last = i === stops.length - 1;
    if (i && !last) clock += dwell;
    times.set(t.j, [arrival, last ? "T" : stamp(clock), dwell]);
    table.push(
      [
        t.name.replaceAll(",", " "),
        t.at,
        readable(arrival),
        last ? "" : readable(stamp(clock)),
        last ? 0 : dwell,
      ].join(","),
    );
  }
  write("timetable.csv", table.join("\r\n"));
  if (interval && aspect) definitions.push(".RunInterval " + interval);
  const any = aspect > 0;
  if (any) {
    definitions.push(
      ".Signal(0) 0",
      ".Signal(1) 25",
      ".Signal(2) 45",
      ".Signal(3) 65",
      ".Signal(4) 400",
    );
    const states = [];
    for (const a of [0, 1, 2, 3, 4]) {
      const valid =
        (aspect === 3 && (a === 1 || a === 3)) || (aspect === 4 && a === 1)
          ? 2
          : a;
      const name = "krLamp" + valid + ".csv";
      if (!files[folder + name])
        write(folder + name, signalHead(aspect, valid));
      states.push(name);
    }
    write(
      folder + "kr.animated",
      "[Object]\r\nStates = " +
        states.join(", ") +
        "\r\nStateFunction = section\r\n",
    );
    definitions.push(
      "Signal(30).Load " +
        folder.slice("Railway/Object/".length).replaceAll("/", "\\") +
        "kr.animated",
    );
  }
  function offset(s, preferred, wide) {
    const block = r.layout?.blocks[Math.floor(s / 25)];
    const xs = block
      ? block.parts.map(
          (p) => p.x + (p.y - p.x) * clamp((s - p.s) / (p.end - p.s), 0, 1),
        )
      : opt.dual
        ? [4]
        : [];
    for (const side of [preferred, -preferred]) {
      const gap = Math.min(
        30,
        ...xs.map((x) => x * side).filter((x) => x > 0.1),
      );
      if (gap < (wide ? 4.65 : 4.05)) continue;
      const x = side * Math.min(wide ? 2.85 : 2.37, gap / 2);
      if (wide && block?.pads.some((p) => x > p.a - 0.4 && x < p.b + 0.4))
        continue;
      return cm(x);
    }
    return 0;
  }
  function position(target, wide, side = -1, range = 55) {
    for (let k = 0; k <= range; k += 5)
      for (const q of [1, -1]) {
        const s = Math.round(target + q * k);
        if (
          s < 5 ||
          s > end + 220 ||
          signals.some((t) => Math.abs(t.s - s) < (wide ? 110 : 9))
        )
          continue;
        const x = offset(s, side, wide);
        if (x) return { s, x };
      }
  }
  function board(key, label, sub, w, h, style) {
    const file = "sign" + key;
    if (!files[folder + file + ".png"])
      files[folder + file + ".png"] = texture((g) => {
        g.scale(512 / Math.round((256 * w) / h), 1);
        const W = Math.round((256 * w) / h),
          bg = {
            speed: "#fffaf0",
            curve: "#f6f5e9",
            km: "#f5f4e9",
            stop: "#174787",
            approach: "#ffce29",
            plate: "#14181b",
            grade: "#f5f6ec",
          }[style];
        const ink = ["plate", "stop"].includes(style) ? "#fafcf6" : "#12181c";
        g.fillStyle = "#ff00ff";
        g.fillRect(0, 0, W, 256);
        g.fillStyle = bg;
        g.strokeStyle = ink;
        g.lineWidth = 9;
        g.beginPath();
        if (style === "speed") g.arc(W / 2, 128, 121, 0, 7);
        else if (style === "stop") {
          g.moveTo(W / 2, 7);
          g.lineTo(W - 7, 128);
          g.lineTo(W / 2, 249);
          g.lineTo(7, 128);
          g.closePath();
        } else g.roundRect(6, 6, W - 12, 244, 12);
        g.fill();
        g.stroke();
        function text(v, y, size, max) {
          g.fillStyle = ink;
          g.font =
            "bold " + size + 'px "Malgun Gothic","Noto Sans CJK KR",sans-serif';
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(v, W / 2, y, max);
        }
        if (style === "stop") text(label, 122, 89, W * 0.59);
        else if (sub) {
          text(label, 85, 112, W * 0.87);
          g.fillRect(15, 150, W - 30, 5);
          text(sub, 197, 66, W * 0.86);
        } else text(label, 121, style === "speed" ? 137 : 174, W * 0.84);
        if (style !== "speed" && style !== "stop")
          for (const x of [19, W - 19])
            for (const y of [19, 237]) {
              g.fillStyle = "#8e8f89";
              g.beginPath();
              g.arc(x, y, 3, 0, 7);
              g.fill();
            }
      });
    return (
      face(
        [
          [-w / 2, 0, -0.125],
          [w / 2, 0, -0.125],
          [w / 2, h, -0.125],
          [-w / 2, h, -0.125],
        ],
        white,
        file,
      ) + "SetDecalTransparentColor,255,0,255\r\n"
    );
  }
  if (any) {
    const schedule =
      aspect === 3 ? "0;2;4" : aspect === 4 ? "0;2;3;4" : "0;1;2;3;4";
    const addSignal = (at, role, station, range) => {
      let q;
      // Search forward for a clear mast location without moving a departure
      // signal behind the stopping point. Use a suspended head on narrow tracks.
      for (let d = 0; d <= range; d += 5) {
        for (const side of [1, -1]) {
          if (side < 0 && role === "출발" && d > 35) continue;
          q = position(at + side * d, true, -1, 0);
          if (q) break;
        }
        if (q) break;
      }
      if (!q) {
        const s = clamp(Math.round(at), 15, end + 220);
        if (signals.some((t) => Math.abs(t.s - s) < 65)) return;
        q = { s, x: -1.57, hung: true };
      }
      signals.push({ ...q, role, station });
    };
    for (const [i, t] of stops.entries()) {
      if (i) {
        // Bound the entire mast search by the first platform, including
        // opposite-direction platforms which extend beyond the stop marker.
        let first = t.at;
        for (const b of r.layout?.blocks || [])
          for (const pad of b.pads)
            if (pad.j === t.j) first = Math.min(first, pad.s);
        const previous = stops[i - 1].at;
        const target = Math.min(t.at - 360, Math.floor(first) - 200);
        const start = Math.max(previous + 120, target);
        if (start <= first - 50)
          addSignal(
            start,
            "장내",
            t.name,
            Math.min(
              95,
              Math.floor(first - start - 50),
              start - previous - 120,
            ),
          );
      }
      addSignal(t.at + 75, "출발", t.name, 135);
    }
    const bounds = [
      0,
      ...signals.map((p) => p.s).sort((a, b) => a - b),
      end + 150,
    ];
    for (let i = 1; i < bounds.length; i++) {
      const a = bounds[i - 1],
        d = bounds[i] - a,
        count = Math.ceil(d / 1050);
      for (let j = 1; j < count; j++)
        addSignal(a + (d * j) / count, "폐색", "", 110);
    }
    signals.sort((a, b) => a.s - b.s);
    for (const [i, { s, x, role, station, hung }] of signals.entries()) {
      const tunnel = speedAt(s).type === 1,
        h = hung ? (tunnel ? 5.22 : 5.75) : tunnel ? 3.48 : 4.18,
        number = String(i + 1).padStart(3, "0");
      add(s, ".Section " + schedule);
      add(s, ".SigF 30;0;" + x + ";" + h);
      if (hung) {
        const block = r.layout?.blocks[Math.floor(s / 25)],
          left = Math.floor((block?.left ?? 0) - 3),
          right = Math.ceil((block?.right ?? (opt.dual ? 4 : 0)) + 3);
        place(
          s,
          object("overhead" + [tunnel, left, right].join("_"), () => {
            let m = box(
              x - 0.055,
              h,
              0.24,
              0.11,
              (tunnel ? 6.42 : 7.2) - h,
              0.12,
              grey,
            );
            if (!tunnel) {
              for (const y of [7.1, 7.64])
                m += box(left, y, 0.15, right - left, 0.12, 0.24, grey);
              for (let u = left; u < right; u++)
                m += beam(
                  u,
                  7.17 + Math.abs(u % 2) * 0.51,
                  u + 1,
                  7.68 - Math.abs(u % 2) * 0.51,
                  0.25,
                  0.07,
                  0.1,
                  grey,
                );
              for (const u of [left, right])
                m += box(u - 0.11, -0.5, 0.14, 0.22, 8.25, 0.26, grey);
            }
            return m;
          }),
        );
      } else
        place(
          s,
          object("mast" + h.toString().replace(".", "_"), () =>
            mast(aspect, h, opt.lite),
          ),
          x,
        );
      place(
        s,
        object("number" + number, () =>
          board("id" + number, number, role, 0.48, 0.44, "plate"),
        ),
        x,
        h - (aspect - 1) * 0.1825 - 0.79,
      );
      inventory.push(
        [
          s,
          role,
          station + " " + number,
          x,
          hung ? "estimated-overhead" : "estimated-mast",
        ].join(","),
      );
      if (ats) {
        const beacon = object(
          "transponder",
          () =>
            box(-0.23, -0.14, -0.19, 0.46, 0.105, 0.38, dark) +
            box(-0.21, -0.036, -0.17, 0.42, 0.043, 0.34, "246,182,39") +
            box(-0.13, 0.01, -0.07, 0.26, 0.006, 0.14, "240,224,177"),
        );
        for (const d of [600, 20])
          if (s - d > (signals[i - 1]?.s ?? 0)) {
            add(s - d, ".Tr " + (d === 600 ? 0 : 1) + ";0;-1");
            place(s - d, beacon);
            inventory.push([s - d, "ATS", number, 0, "estimated"].join(","));
          }
      }
    }
  }
  const used = [];
  function sign(
    target,
    style,
    label,
    sub = "",
    side = -1,
    source = "estimated",
    range = 25,
  ) {
    if (!signs) return;
    let q;
    for (let t = 0; t <= range; t += 5) {
      q = position(target + t, false, side, 0);
      if (q && !used.some((v) => Math.abs(v - q.s) < 7)) break;
      q = null;
    }
    if (!q && ["stop", "speed", "approach"].includes(style)) {
      const s = Math.round(target);
      if (s > 0) q = { s, x: side * 2.02 };
    }
    if (!q) return;
    const { s, x } = q;
    used.push(s);
    const [w, h, y] = {
      speed: [0.74, 0.74, 1.75],
      curve: [0.73, 0.45, 1.2],
      km: [0.34, 0.51, 0.76],
      grade: [0.78, 0.35, 1.04],
      stop: [0.54, 0.54, 1.68],
      approach: [1.03, 0.57, 1.75],
    }[style];
    const key = "roadside" + style + inventory.length;
    const panel = board(key, String(label), sub, w, h, style);
    const band =
      style === "stop"
        ? box(-0.064, -0.38, -0.025, 0.128, 0.32, 0.1, "32,76,132")
        : "";

    place(
      s,
      object(
        key,
        () =>
          box(-0.052, -0.43 - y, 0, 0.104, y + h * 0.86, 0.095, "138,144,144") +
          box(-0.165, -0.47 - y, -0.12, 0.33, 0.56, 0.31, grey) +
          band +
          panel,
      ),
      x,
      y,
    );
    inventory.push([s, style, label + " " + sub, x, source].join(","));
  }
  for (const [j, t] of stops.entries()) {
    sign(t.at, "stop", "정지", "", t.side || -1, "stop", 0);
    if (j) sign(t.at - 500, "approach", t.name, "500 m", -1, "estimated", 0);
  }
  let lastCurve = -1e5,
    lastGrade = -1e5;
  for (const [i, p] of profile.entries()) {
    const s = i * 25,
      prev = profile[i - 1];
    if (s > end) break;
    if (!i || p.speed !== prev.speed)
      sign(
        !i ? stops[0].at + 35 : s,
        "speed",
        p.speed,
        "",
        -1,
        p.tag ? "OSM" : "default",
        10,
      );
    if (s >= 750 && (s - 250) % 500 === 0)
      sign(
        s,
        "km",
        Math.floor((s - 250) / 1000),
        String((s - 250) % 1000).padStart(3, "0"),
        1,
        "route",
      );
    if (
      s > 250 &&
      p.radius &&
      Math.abs(p.radius) <= 1800 &&
      s - lastCurve >= 350
    ) {
      sign(s, "curve", "R " + Math.abs(p.radius), p.radius < 0 ? "◀" : "▶");
      lastCurve = s;
    }
    if (p.pitch && p.pitch !== prev?.pitch && s - lastGrade >= 250) {
      sign(s, "grade", (p.pitch > 0 ? "+" : "") + p.pitch + "‰", "", 1, "DEM");
      lastGrade = s;
    }
  }
  write("signals.csv", inventory.join("\r\n"));
  return { definitions, times };
}
