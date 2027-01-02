// Coordinates refer to pixel edges in the global XYZ mosaic, never rounded
// to tile boundaries. The raster and vector layers share this transform.
function world24([lon, lat], z) {
  const size = 256 * 2 ** z;
  return [
    (size * (lon + 180)) / 360,
    (size * (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI)) / 2,
  ];
}
function lonlat24([x, y], z) {
  const size = 256 * 2 ** z;
  return [
    (x / size) * 360 - 180,
    (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / size))) * 180) / Math.PI,
  ];
}
function tile24(layer, z, x, y) {
  if (
    !["Satellite", "Base"].includes(layer) ||
    ![z, x, y].every(Number.isInteger) ||
    z < 12 ||
    z > 19 ||
    Math.min(x, y) < 0 ||
    Math.max(x, y) >= 2 ** z
  )
    throw Error("잘못된 타일 범위");
  return (
    "https://xdworld.vworld.kr/2d/" +
    layer +
    "/service/" +
    [z, x, y].join("/") +
    (layer === "Base" ? ".png" : ".jpeg")
  );
}
// Inverse transverse Mercator for the old QGIS extent files (GRS80,
// Korea 2000 / Unified CS). Only the SHP header is needed here.
function from5179_24(x, y) {
  const a = 6378137,
    f = 1 / 298.257222101,
    e = f * (2 - f),
    k = 0.9996;
  const origin = (38 * Math.PI) / 180;
  const A = 1 - e / 4 - (3 * e ** 2) / 64 - (5 * e ** 3) / 256;
  const arc = (t) =>
    a *
    (A * t -
      ((3 * e) / 8 + (3 * e ** 2) / 32 + (45 * e ** 3) / 1024) *
        Math.sin(2 * t) +
      ((15 * e ** 2) / 256 + (45 * e ** 3) / 1024) * Math.sin(4 * t) -
      ((35 * e ** 3) / 3072) * Math.sin(6 * t));
  const M = arc(origin) + (y - 2000000) / k;
  let t = M / (a * A);
  for (let i = 0; i < 4; i++)
    t += ((M - arc(t)) * (1 - e * Math.sin(t) ** 2) ** 1.5) / (a * (1 - e));
  const C = (e / (1 - e)) * Math.cos(t) ** 2,
    T = Math.tan(t) ** 2,
    N = a / Math.sqrt(1 - e * Math.sin(t) ** 2);
  const D = (x - 1000000) / (k * N);
  const lat =
    t -
    (1 + C) *
      Math.tan(t) *
      (D ** 2 / 2 -
        ((5 + 3 * T + 10 * C - 4 * C * C - (9 * e) / (1 - e)) * D ** 4) / 24 +
        ((61 +
          90 * T +
          298 * C +
          45 * T * T -
          (252 * e) / (1 - e) -
          3 * C * C) *
          D ** 6) /
          720);
  const lon =
    (D -
      ((1 + 2 * T + C) * D ** 3) / 6 +
      ((5 - 2 * C + 28 * T - 3 * C * C + (8 * e) / (1 - e) + 24 * T * T) *
        D ** 5) /
        120) /
    Math.cos(t);
  return [127.5 + (lon * 180) / Math.PI, (lat * 180) / Math.PI];
}
// Reproduce the original script's two corners and integer crop. Do not
// stretch a legacy PNG over a newly transformed four-corner bounding box.
function locate24(header, w, h) {
  const view = new DataView(header);
  if (view.byteLength < 100 || view.getInt32(0) !== 9994)
    throw Error("SHP 헤더를 읽을 수 없습니다.");
  const [x, y, u, v] = [36, 44, 52, 60].map((k) => view.getFloat64(k, true));
  const convert =
    x >= 123 && u <= 133 && y >= 32 && v <= 40 ? (x, y) => [x, y] : from5179_24;
  const sw = convert(x, y),
    ne = convert(u, v);
  if (
    sw[0] >= 123 &&
    sw[0] < ne[0] &&
    ne[0] <= 133 &&
    sw[1] >= 32 &&
    sw[1] < ne[1] &&
    ne[1] <= 40
  ) {
    const matches = [];
    for (let z = 12; z <= 19; z++) {
      const [left, bottom] = world24(sw, z).map(Math.floor);
      const [right, top] = world24(ne, z).map(Math.floor);
      if (right - left === w && bottom - top === h)
        matches.push({ z, left, top });
    }
    if (matches.length === 1) return matches[0];
  }
  throw Error(
    "영상 크기와 SHP 범위가 일치하지 않습니다. 원본 PNG와 EPSG:5179 또는 4326 SHP를 확인하세요.",
  );
}

const imagery24 = (() => {
  const modal = $("atlas24"),
    photo = $("photo24"),
    canvas = $("rails24"),
    base = $("base24"),
    zoom = $("zoom24");
  const layers = [
    ["OSM 배선", "#e4edf8", 1.6],
    ["브이월드 SHP", "#3bc7ff", 2.7],
    ["국가기본도 SHP", "#f296ff", 2.3],
    ["KMZ 영업", "#ffbd41", 2.5],
    ["KMZ 계획", "#ff7878", 2],
    ["내 KMZ", "#b7fc63", 2.4],
    ["주행선", "#36f5c3", 3],
    ["영상 목표", "#ff8b24", 2],
    ["OpenBVE 출력", "#fff153", 2],
    ["영상 배선 · 강함", "#52ddff", 2.7],
    ["추정", "#ff91e7", 2],
    ["분기 후보", "#ff5049", 5],
    ["연결 추정", "#bb93ff", 3],
    ["누락 후보", "#fff076", 3],
    ["재구성 전", "#fa729c", 2.5],
  ];
  const checks = layers.map(([name, color], k) => {
    const label = document.createElement("label"),
      box = document.createElement("input"),
      swatch = document.createElement("i");
    box.type = "checkbox";
    box.checked = k !== 4;
    box.id = "layer24_" + k;
    box.onchange = vectors;
    swatch.style.background = color;
    label.append(box, swatch, name);
    $("legend24").append(label);
    return box;
  });
  for (let n = 12; n <= 19; n++) zoom.add(new Option("Z " + n, n));
  zoom.value = 18;
  let route,
    idx,
    center,
    drag,
    width,
    height,
    scale,
    origin,
    segments = [],
    osmIndex,
    frameId,
    timer;
  // This memory-only LRU belongs to the viewer. No raster is passed to generate().
  const disk =
    location.hostname === "127.0.0.1" &&
    /^\/[A-Z2-7]{26}\/$/.test(location.pathname);
  if (disk) setInterval(() => fetch("alive").catch(() => {}), 60000);
  const cache = new Map(),
    local = new Map();
  let segment,
    visible = new Map(),
    active = 0,
    last = 0,
    scheduled;
  const at = (x, y) => lonlat24([origin[0] + x, origin[1] + y], +zoom.value);
  const screen = (p) => world24(p, +zoom.value).map((v, j) => v - origin[j]);
  const setText = (id, s) => ($(id).textContent = s);
  let controller, preview, lastTrace, lastApplied, lastMatches, lastRules;
  const result25 = (s) => setText("result25", s);
  let plan = new Map(),
    batch;
  const managed = [
    "get28",
    "check28",
    "level28",
    "width28",
    "station28",
    "tunnel28",
    "zip28",
    "clear28",
    "scope25",
    "files24",
    "base24",
    "mode28",
  ];
  function lock28(on) {
    for (const id of managed) $(id).disabled = on;
    $("stop28").disabled = !batch;
    $("run25").disabled = !!batch;
    $("get28").disabled = on || !disk || base.value !== "Satellite";
    $("check28").disabled = on || (!disk && base.value !== "local");
  }
  function planTiles() {
    if (!route || batch) return;
    const level = +$("level28").value;
    plan = plan28(
      route,
      level,
      +$("width28").value,
      $("tunnel28").checked,
      $("station28").checked,
    );
    $("progress28").value = 0;
    setText(
      "status28",
      plan.size.toLocaleString() +
        "장 · 약 " +
        ((plan.size * (level === 19 ? 14 : 16)) / 1024).toFixed(0) +
        " MiB · " +
        (base.value === "local"
          ? "내 XYZ " + local.size + "장"
          : disk
            ? "PC 캐시 기준"
            : "Windows EXE에서 저장 가능"),
    );
    lock28(!!controller);
    vectors();
  }
  $("batch28").ontoggle = () => {
    if ($("batch28").open && !plan.size) planTiles();
    vectors();
  };
  $("coverage28").onchange = vectors;
  for (const id of ["level28", "width28", "station28", "tunnel28"])
    $(id).onchange = planTiles;
  $("csv28").onclick = () =>
    save19(
      "tiles-Z" + $("level28").value + ".csv",
      "\uFEFFXYZ,from_m,to_m,state,bytes\r\n" +
        Array.from(plan.values(), (t) =>
          [t.id, t.start, t.end, t.state, t.bytes ?? ""].join(","),
        ).join("\r\n"),
    );
  $("stop28").onclick = () => batch?.abort();
  async function manage28(only) {
    if (batch || controller) return;
    if (!plan.size) planTiles();
    batch = new AbortController();
    lock28(true);
    const offline = base.value === "local",
      load = loader28(disk, offline, local, only);
    const signal = batch.signal;
    let last = "";
    try {
      await batch28(plan, load, signal, (n, s) => {
        $("progress28").value = n / plan.size;
        if (n % 30 === 0 && $("coverage28").checked) vectors();
        last =
          n +
          " / " +
          plan.size +
          "장 · 보유 " +
          ((s.local || 0) + (s.hit || 0)) +
          " · 새 저장 " +
          (s.saved || 0) +
          " · 누락 " +
          (s.missing || 0) +
          " · 실패 " +
          ((s.failed || 0) + (s["write-error"] || 0)) +
          " · 임시 " +
          (s.transient || 0);
        setText("status28", last);
      });
      setText("status28", "완료 · " + last);
    } catch (e) {
      setText(
        "status28",
        (signal.aborted ? "중지됨" : e.message) + " · " + last,
      );
    } finally {
      batch = null;
      lock28(!!controller);
      for (const [k, v] of cache) if (v.failed) cache.delete(k);
      redraw();
    }
  }
  $("get28").onclick = () => manage28(false);
  $("check28").onclick = () => manage28(true);
  function refreshLocal() {
    for (const k of cache.keys()) if (k.startsWith("local/")) cache.delete(k);
    reset25();
    base.value = "local";
    base.onchange();
  }
  $("clear28").onclick = () => {
    local.clear();
    refreshLocal();
  };
  $("zip28").onclick = () => $("zipFile28").click();
  $("zipFile28").onchange = async (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    if (!files.length) return;
    lock28(true);
    try {
      const entries = await archive28(files, +$("level28").value);
      for (const [id, file] of entries) local.set(id, file);
      refreshLocal();
      setText(
        "status28",
        "내 XYZ " +
          local.size +
          "장 · Z18 " +
          [...local.keys()].filter((k) => k.startsWith("18/")).length +
          "장 · Z19 " +
          [...local.keys()].filter((k) => k.startsWith("19/")).length +
          "장",
      );
    } catch (err) {
      setText("status28", err.message);
    } finally {
      lock28(false);
    }
  };
  function reset25() {
    preview = null;
    $("apply25").disabled = true;
    $("report25").disabled = !route?.trace25;
    $("undo25").disabled = !route?.trace25;
    result25(
      route?.path32
        ? "Z19" +
            summary32(route) +
            " · 인접선 " +
            (route.layout?.changes29.length ?? 0) +
            "곳"
        : route?.trace25?.report.applied
          ? "보정 " +
            route.trace25.report.accepted +
            "점 · 영상 RMS " +
            route.trace25.report.image_rms_before.toFixed(3) +
            " → " +
            route.trace25.report.image_rms_after.toFixed(3) +
            " m" +
            (route.trace25.multi
              ? " · 인접선 보정 " + (route.layout?.changes29.length ?? 0) + "곳"
              : "")
          : route?.trace25
            ? "주행선 보정 보류" +
              (route.trace25.multi
                ? " · 인접선 보정 " +
                  (route.layout?.changes29.length ?? 0) +
                  "곳"
                : " · 편집 또는 안전 제한")
            : "Z18·19 위성 또는 내 XYZ",
    );
  }
  $("report25").onclick = () => {
    const data = preview ?? route.trace25;
    if (!data) return;
    save19(
      data.multi
        ? "trace30.json"
        : data.report.engine === 28
          ? "trace28.json"
          : "trace25.json",
      JSON.stringify(
        {
          from: route.list[0].name,
          to: route.list.at(-1).name,
          report: data.report,
          samples29: data.samples29,
          platforms31: data.platforms31,
          coordinates:
            data.report.engine === 28
              ? route.path.map((o) =>
                  o.p.slice(0, 2).map((v) => Math.round(v * 1e7)),
                )
              : undefined,
          observations: data.hits.flatMap((e, i) =>
            e
              ? [
                  {
                    distance_m: i * 25,
                    image_right_m: e.d,
                    prior_m: e.prior,
                    target_right_m: data.offsets[i] || null,
                    strength: e.strength,
                    support: e.support,
                    spread: e.spread,
                    level: e.level,
                  },
                ]
              : [],
          ),
        },
        null,
        2,
      ),
    );
  };
  $("undo25").onclick = () => {
    delete route.trace25;
    reset25();
    refreshTracks();
  };
  $("apply25").onclick = () => {
    if (!preview) return;
    route.trace25 = preview;
    refreshTracks();
    reset25();
    redraw();
  };
  $("run25").onclick = async () => {
    if (controller) {
      controller.abort();
      return;
    }
    const offline = base.value === "local",
      mixed = $("mode28").value === "mixed",
      z = mixed ? 18 : $("mode28").value === "multi" ? 19 : +zoom.value;
    if ((!offline && base.value !== "Satellite") || z < 18)
      return result25("브이월드 위성 또는 내 XYZ에서 Z18·19 선택");
    if (offline && !local.size) return result25("위성 XYZ 폴더를 열어 주세요");
    if (route.edits?.length)
      return result25("수동 편집 적용 중 · 자동 보정 중지");
    const range = $("scope25").value === "all" ? route.path.length : 40;
    const lo = Math.max(0, idx - range),
      hi = Math.min(route.path.length - 1, idx + range);
    controller = new AbortController();
    const signal = controller.signal;
    reset25();
    $("run25").textContent = "중지";
    $("undo25").disabled = true;
    for (const id of ["base24", "files24", "scope25"]) $(id).disabled = true;
    lock28(true);
    const load = loader28(disk, offline, local);
    try {
      const analyze =
        $("mode28").value === "multi"
          ? multi29
          : $("mode28").value === "classic"
            ? trace25
            : trace28;
      const original = route;
      const data = await analyze(
        route,
        lo,
        hi,
        z,
        load,
        signal,
        (a, b, level) =>
          result25("Z" + (level ?? z) + " 분석 " + a + " / " + b),
        mixed,
      );
      signal.throwIfAborted();
      if (route !== original) return;
      const q = data.report;
      q.source = offline ? "XYZ" : "VWorld";
      preview = data;
      $("report25").disabled = false;
      $("apply25").disabled = !q.accepted && !data.multi?.points.length;
      result25(
        (q.engine === 28 ? "5 m 표본 " + q.samples + " · " : "") +
          "분석 " +
          q.read +
          " · 보호 " +
          q.protected +
          " · 누락 " +
          q.missing +
          " · 후보 " +
          q.accepted +
          "점" +
          (data.multi
            ? " · 영상 선로 조각 " +
              data.multi.stats.chains +
              " · 분기 후보 " +
              (q.graph30?.branches ?? data.multi.stats.branches)
            : "") +
          (q.conflicts ? " · 해상도 충돌 " + q.conflicts : ""),
      );
    } catch (e) {
      result25(signal.aborted ? "중지됨 · 기존 선형 유지" : e.message);
    } finally {
      controller = null;
      lock28(false);
      $("run25").textContent = "자동 추적";
      $("undo25").disabled = !route.trace25;
      for (const id of ["base24", "files24", "scope25"]) $(id).disabled = false;
      redraw();
    }
  };

  function sync(r, i) {
    const changed = route !== r;
    route = r;
    if (changed) {
      batch?.abort();
      controller?.abort();
      plan.clear();
      if ($("batch28").open) planTiles();
    }
    if (
      changed ||
      lastTrace !== r.trace25 ||
      lastApplied !== r.trace25?.report.applied ||
      lastMatches !== r.matches20 ||
      lastRules !== r.sourceRules
    ) {
      lastTrace = r.trace25;
      lastApplied = r.trace25?.report.applied;
      lastMatches = r.matches20;
      lastRules = r.sourceRules;
      reset25();
    }
    if (changed) {
      osmIndex = null;
      $("open24").disabled = false;
      $("station24").replaceChildren(new Option("역으로 이동", ""));
      for (const t of r.list)
        $("station24").add(
          new Option(t.name + "　" + (t.s / 1000).toFixed(2) + " km", t.s),
        );
      $("at24").max = $("seek24").max = (r.path.length - 1) * 25;
      setText(
        "route24",
        r.list[0].name +
          " → " +
          r.list.at(-1).name +
          "　" +
          (r.len / 1000).toFixed(1) +
          " km",
      );
    }
    idx = i;
    if (modal.open) home();
  }
  function home() {
    const o = route.path[idx];
    center = o.p.slice(0, 2);
    $("at24").value = $("seek24").value = idx * 25;
    $("station24").value =
      route.list.find((t) => Math.round(t.s / 25) === idx)?.s ?? "";
    setText(
      "position24",
      (lines[o.w[0]] || "연결선") +
        "　·　" +
        (["지상", "터널", "교량"][o.w[1]] || "선로") +
        "　·　" +
        (idx * 0.025).toFixed(3) +
        " km",
    );
    setText("rv24", "RV " + (idx * 25 + 250).toLocaleString() + " m");
    redraw();
  }
  function indexOSM() {
    const db = railNetwork(),
      map = new Map();
    for (const row of db.rows) {
      let prev;
      for (const id of row[5]) {
        const b = db.nodes[id];
        if (prev) {
          const a = prev,
            e = { a, b, tunnel: row[1] === 1 };
          const steps = Math.max(
            1,
            Math.ceil(
              Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * 250,
            ),
          );
          let lastKey;
          for (let j = 0; j <= steps; j++) {
            const key =
              Math.floor((a[0] + ((b[0] - a[0]) * j) / steps) * 250) * 50000 +
              Math.floor((a[1] + ((b[1] - a[1]) * j) / steps) * 250);
            if (key === lastKey) continue;
            if (!map.has(key)) map.set(key, []);
            map.get(key).push(e);
            lastKey = key;
          }
        }
        prev = b;
      }
    }
    return map;
  }
  function collect() {
    osmIndex ??= indexOSM();
    segments = layers.map(() => []);
    const [west, north] = at(0, 0),
      [east, south] = at(width, height);
    const include = ({ a, b }) =>
      Math.min(a[0], b[0]) <= east &&
      Math.max(a[0], b[0]) >= west &&
      Math.min(a[1], b[1]) <= north &&
      Math.max(a[1], b[1]) >= south;
    const nearby = new Set();
    for (
      let x = Math.floor(west * 250) - 1;
      x <= Math.floor(east * 250) + 1;
      x++
    )
      for (
        let y = Math.floor(south * 250) - 1;
        y <= Math.floor(north * 250) + 1;
        y++
      )
        for (const e of osmIndex.get(x * 50000 + y) ?? []) nearby.add(e);
    segments[0] = [...nearby].filter(include);
    refs20(center, 0);
    const references = new Set();
    for (let x = Math.floor(west * 500); x <= Math.floor(east * 500); x++)
      for (let y = Math.floor(south * 500); y <= Math.floor(north * 500); y++)
        for (const e of index20.get(x * 50000 + y) ?? []) references.add(e);
    for (const e of references)
      if (include(e)) segments[[3, 1, 2, 4, 2][e.kind]].push(e);
    segments[5] = overlay19.filter(
      (e) =>
        (!$("kmFolder").value || e.folder === $("kmFolder").value) &&
        include(e),
    );
    for (let i = 1; i < route.path.length; i++) {
      const e = { a: route.path[i - 1].p, b: route.path[i].p };
      if (include(e)) segments[6].push(e);
      if (route.path32) {
        const old = route.path32.before;
        const edge = { a: old[i - 1][0], b: old[i][0] };
        if (include(edge)) segments[14].push(edge);
      }
      if (route.preview27) {
        const part = route.preview27[i - 1];
        for (let j = 0; j < part.length; j++) {
          const arc = { a: part[j], b: part[j + 1] ?? route.preview27[i][0] };
          if (include(arc)) segments[8].push(arc);
        }
      }
    }
    const trace = preview ?? route.trace25;
    if (trace?.multi) {
      const graph = trace.multi.graph30,
        z = +zoom.value;
      const location = (p) => lonlat24(strip25(route.path[p.i], z)(0, p.d), z);
      const ids = new Set(graph?.candidates);
      for (const e of graph?.links ?? []) {
        if (e.kind === "observed") continue;
        const line = {
          a: location(graph.nodes[e.a]),
          b: location(graph.nodes[e.b]),
          tunnel: true,
        };
        if (include(line)) segments[e.kind === "gap" ? 12 : 11].push(line);
      }
      let prev;
      for (const p of trace.multi.points) {
        const a = route.path[p.i];
        if (!prev || prev.id !== p.id) {
          prev = p;
          continue;
        }
        const z = +zoom.value;
        const line = {
          a: lonlat24(strip25(route.path[prev.i], z)(0, prev.d), z),
          b: lonlat24(strip25(a, z)(0, p.d), z),
        };
        if (include(line))
          segments[ids.has(p.id) ? 13 : p.strong && prev.strong ? 9 : 10].push(
            line,
          );
        prev = p;
      }
    }
    if (trace)
      trace.offsets.forEach((d, i) => {
        if (trace === route.trace25) d = route.path32?.targets[i]?.d ?? d;
        if (!d) return;
        const a = route.path[i].p;
        if (!include({ a, b: a })) return;
        const point = strip25(route.path[i], +zoom.value);
        segments[7].push({
          a: lonlat24(point(-11, d), +zoom.value),
          b: lonlat24(point(11, d), +zoom.value),
        });
      });
    checks.forEach((box, i) => {
      box.parentNode.hidden =
        (i === 5 && !overlay19.length) ||
        (i === 7 && !trace) ||
        (i >= 9 && !trace?.multi);
      const missing = i >= 1 && i <= 4 && !pack20.length;
      box.parentNode.lastChild.textContent =
        layers[i][0] + " " + (missing ? "미로드" : segments[i].length);
      box.parentNode.title = "화면 범위에 걸친 선분 수";
    });
  }
  function vectors() {
    if (!origin) return;
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, width, height);
    g.lineCap = "round";
    g.lineJoin = "round";
    if ($("batch28").open && $("coverage28").checked) {
      const z = +$("level28").value,
        size = 256 * 2 ** (+zoom.value - z);
      if (size >= 12) {
        for (
          let x = Math.floor(origin[0] / size);
          x * size < origin[0] + width;
          x++
        )
          for (
            let y = Math.floor(origin[1] / size);
            y * size < origin[1] + height;
            y++
          ) {
            const t = plan.get([z, x, y].join("/"));
            if (!t) continue;
            const rgb =
              t.state === "pending"
                ? "167,184,199"
                : ["saved", "hit", "local"].includes(t.state)
                  ? "30,210,157"
                  : "255,81,61";
            g.fillStyle = "rgba(" + rgb + ",.16)";
            g.strokeStyle = "rgba(" + rgb + ",.95)";
            g.lineWidth = 1;
            const u = x * size - origin[0],
              v = y * size - origin[1];
            g.fillRect(u, v, size, size);
            g.strokeRect(u, v, size, size);
          }
      }
    }
    layers.forEach(([, color, w], k) => {
      if (!checks[k].checked) return;
      for (const dashed of [false, true]) {
        g.beginPath();
        for (const e of segments[k]) {
          if (!!e.tunnel !== dashed) continue;
          const [x, y] = screen(e.a),
            [u, v] = screen(e.b);
          g.moveTo(x, y);
          g.lineTo(e.point ? x + 1 : u, v);
        }
        g.setLineDash(
          dashed ? [6, 5] : k === 3 ? [10, 5] : k === 6 ? [13, 6] : [],
        );
        g.strokeStyle = "#00111e9c";
        g.lineWidth = w + 2;
        g.stroke();
        g.strokeStyle = color;
        g.lineWidth = w;
        g.stroke();
      }
    });
    g.setLineDash([]);
    const [x, y] = screen(route.path[idx].p);
    g.beginPath();
    g.arc(x, y, 6, 0, 2 * Math.PI);
    g.fillStyle = "#00a990";
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = "white";
    g.stroke();
    g.font = "bold 14px sans-serif";
    g.textBaseline = "middle";
    for (const t of route.list) {
      const [u, v] = screen(
        route.path[clamp(Math.round(t.s / 25), 0, route.path.length - 1)].p,
      );
      if (u < 0 || v < 0 || u > width || v > height) continue;
      const len = g.measureText(t.name).width + 18;
      g.fillStyle = "#0b1f30ef";
      g.fillRect(u + 10, v - 34, len, 26);
      g.fillStyle = "white";
      g.fillText(t.name, u + 19, v - 21);
    }
    const m =
      (40075016.68557849 * Math.cos((center[1] * Math.PI) / 180)) /
      2 ** (+zoom.value + 8);
    const meters =
      [10, 20, 50, 100, 200, 500, 1000, 2000, 5000]
        .filter((v) => v / m <= 130)
        .at(-1) || 10;
    g.fillStyle = "#0b1f30dc";
    g.fillRect(13, height - 48, meters / m + 18, 38);
    g.fillStyle = "white";
    g.fillText(meters + " m", 22, height - 33);
    g.fillRect(22, height - 21, meters / m, 2);
    setText(
      "coords24",
      center[1].toFixed(6) +
        "° N　" +
        center[0].toFixed(6) +
        "° E　" +
        m.toFixed(2) +
        " m/px",
    );
  }
  function paint() {
    if (!modal.open || !origin) return;
    const g = photo.getContext("2d");
    g.clearRect(0, 0, width, height);
    if (base.value === "segment") {
      const status = $("status24");
      status.style.color = "white";
      if (!segment) {
        status.textContent = "같은 이름의 segment PNG와 SHP를 함께 선택하세요.";
        return;
      }
      const ratio = 2 ** (+zoom.value - segment.z);
      const x = segment.left * ratio - origin[0],
        y = segment.top * ratio - origin[1];
      g.globalAlpha = +$("light24").value / 100;
      g.drawImage(
        segment.img,
        x,
        y,
        segment.img.width * ratio,
        segment.img.height * ratio,
      );
      g.globalAlpha = 1;
      status.textContent =
        segment.name +
        " · Z " +
        segment.z +
        (x > width ||
        y > height ||
        x + segment.img.width * ratio < 0 ||
        y + segment.img.height * ratio < 0
          ? " · 화면 밖"
          : "");
      return;
    }
    let saved = 0,
      hits = 0,
      transient = 0;
    let count = 0,
      failed = 0;
    for (const [key, t] of visible) {
      const value = cache.get(key),
        x = t.x * 256 - origin[0],
        y = t.y * 256 - origin[1];
      if (value?.img) {
        g.globalAlpha = +$("light24").value / 100;
        g.drawImage(value.img, x, y, 256.5, 256.5);
        g.globalAlpha = 1;
        count++;
        if (value.state === "saved") saved++;
        else if (value.state === "hit") hits++;
        else transient++;
      } else {
        if (value?.failed) failed++;
        g.strokeStyle = "#294356";
        g.strokeRect(x, y, 256, 256);
      }
    }
    const status = $("status24");
    status.style.color = failed ? "#ffca80" : "#dcf6ff";
    status.textContent =
      base.value === "off"
        ? "선형만 표시"
        : (base.value === "local" ? "내 타일" : "브이월드") +
          "　" +
          count +
          " / " +
          visible.size +
          "장" +
          (failed
            ? "　·　" +
              failed +
              "장 " +
              (base.value === "local" ? "파일 없음" : "수신 실패")
            : "");
    if (disk && ["Base", "Satellite"].includes(base.value))
      status.textContent +=
        "　·　디스크 " +
        hits +
        "장 / 새 저장 " +
        saved +
        "장" +
        (transient ? " / 미저장 " + transient + "장" : "");
  }
  function pump() {
    if (!modal.open || active >= 3 || scheduled) return;
    const pair = [...visible].find(([key]) => !cache.has(key));
    if (!pair) return;
    const [key, t] = pair,
      offline = t.mode === "local";
    const wait = offline ? 0 : Math.max(0, last + 155 - Date.now());
    if (wait) {
      scheduled = setTimeout(() => {
        scheduled = null;
        pump();
      }, wait);
      return;
    }
    const item = { loading: true };
    cache.set(key, item);
    active++;
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    let file = offline && local.get(t.id),
      url = file instanceof Blob ? URL.createObjectURL(file) : null;
    const timeout = setTimeout(
      () => {
        img.src = "";
        finish(false);
      },
      disk ? 30000 : 15000,
    );
    function finish(ok) {
      if (!item.loading) return;
      clearTimeout(timeout);
      item.loading = false;
      active--;
      if (url) URL.revokeObjectURL(url);
      if (ok && img.naturalWidth === 256 && img.naturalHeight === 256)
        item.img = img;
      else item.failed = true;
      if (visible.has(key)) paint();
      pump();
    }
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    if (offline && typeof file === "function") {
      file()
        .then((blob) => {
          if (item.loading) {
            url = URL.createObjectURL(blob);
            img.src = url;
          }
        })
        .catch(() => finish(false));
      pump();
      return;
    }
    if (offline && !url) {
      finish(false);
      return;
    }
    if (!offline) last = Date.now();
    const direct = () => {
      if (item.loading) img.src = tile24(t.mode, t.z, t.x, t.y);
    };
    if (offline) img.src = url;
    else if (!disk) direct();
    else
      fetch("tiles/" + key)
        .then(async (res) => {
          if (!res.ok) throw Error();
          const blob = await res.blob();
          if (!item.loading) return;
          item.state = res.headers.get("X-Tile-Cache");
          url = URL.createObjectURL(blob);
          img.src = url;
        })
        .catch(direct);
    pump();
  }
  function redraw() {
    if (!modal.open || !center) return;
    clearTimeout(timer);
    cancelAnimationFrame(frameId);
    visible.clear();
    frameId = requestAnimationFrame(() => {
      if (!modal.open) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      scale = Math.min(devicePixelRatio || 1, 2);
      for (const c of [photo, canvas]) {
        c.width = Math.round(width * scale);
        c.height = Math.round(height * scale);
        c.getContext("2d").setTransform(scale, 0, 0, scale, 0, 0);
      }
      const z = +zoom.value,
        mode = base.value;
      origin = world24(center, z).map((v, j) => v - (j ? height : width) / 2);
      const list = [];
      if (mode !== "off" && mode !== "segment")
        for (
          let x = Math.floor(origin[0] / 256);
          x * 256 < origin[0] + width;
          x++
        )
          for (
            let y = Math.floor(origin[1] / 256);
            y * 256 < origin[1] + height;
            y++
          ) {
            const id = [z, x, y].join("/");
            list.push({
              mode,
              id,
              x,
              y,
              z,
              d: Math.hypot(
                x * 256 + 128 - origin[0] - width / 2,
                y * 256 + 128 - origin[1] - height / 2,
              ),
            });
          }
      for (const t of list.sort((a, b) => a.d - b.d)) {
        const key = mode + "/" + t.id;
        visible.set(key, t);
        if (cache.has(key)) {
          const v = cache.get(key);
          cache.delete(key);
          cache.set(key, v);
        }
      }
      for (const [key, v] of cache)
        if (cache.size > 180 && !visible.has(key) && !v.loading)
          cache.delete(key);
      setText(
        "credit24",
        (mode === "off"
          ? ""
          : mode === "segment"
            ? "내 QGIS 영상　·　"
            : mode === "local"
              ? "내 XYZ 타일　·　"
              : "영상 © 브이월드　·　") + "© OpenStreetMap 기여자",
      );
      collect();
      paint();
      vectors();
      timer = setTimeout(pump, 240);
    });
  }
  function pan(p) {
    center = [clamp(p[0], 123, 133), clamp(p[1], 32, 40)];
    redraw();
  }
  function changeZoom(step, x = width / 2, y = height / 2) {
    const old = +zoom.value,
      z = clamp(old + step, 12, 19);
    const focus = world24(at(x, y), z);
    zoom.value = z;
    pan(lonlat24([focus[0] - x + width / 2, focus[1] - y + height / 2], z));
  }
  canvas.onwheel = (e) => {
    e.preventDefault();
    changeZoom(-Math.sign(e.deltaY), e.offsetX, e.offsetY);
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY, ...world24(center, +zoom.value)];
  };
  canvas.onpointermove = (e) => {
    if (drag)
      pan(
        lonlat24(
          [drag[2] + drag[0] - e.clientX, drag[3] + drag[1] - e.clientY],
          +zoom.value,
        ),
      );
  };
  canvas.onpointercancel = () => (drag = null);
  canvas.onpointerup = (e) => {
    if (!drag) return;
    const click = Math.hypot(drag[0] - e.clientX, drag[1] - e.clientY) < 4;
    drag = null;
    if (click) {
      let best = Infinity,
        found = 0;
      const p = at(e.offsetX, e.offsetY);
      route.path.forEach((o, i) => {
        const d = dist(p, o.p);
        if (d < best) {
          found = i;
          best = d;
        }
      });
      jump19(found * 25);
    }
  };
  $("open24").onclick = () => {
    modal.showModal();
    home();
  };
  $("close24").onclick = () => modal.close();
  modal.onclose = () => {
    controller?.abort();
    batch?.abort();
    visible.clear();
    drag = null;
    clearTimeout(timer);
  };
  $("edit24").onclick = () => {
    modal.close();
    $("editor").open = true;
    jump19(idx * 25);
    $("editor").scrollIntoView();
  };
  $("home24").onclick = home;
  $("station24").onchange = (e) => {
    if (e.target.value !== "") jump19(+e.target.value);
  };
  $("seek24").oninput = $("at24").onchange = (e) => jump19(+e.target.value);
  $("back24").onclick = () => jump19(idx * 25 - 25);
  $("next24").onclick = () => jump19(idx * 25 + 25);
  $("in24").onclick = () => changeZoom(1);
  $("out24").onclick = () => changeZoom(-1);
  zoom.onchange = redraw;
  $("light24").oninput = paint;
  base.onchange = () => {
    if ($("batch28").open) planTiles();
    else plan.clear();
    $("pair24").hidden = base.value !== "segment";
    $("files24").hidden = base.value !== "local";
    $("retry24").hidden = ["local", "off", "segment"].includes(base.value);
    redraw();
  };
  $("retry24").onclick = () => {
    for (const k of visible.keys()) if (cache.get(k)?.failed) cache.delete(k);
    redraw();
  };
  $("pair24").onclick = () => $("input24").click();
  $("input24").onchange = async (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    if (!files.length) return;
    let img;
    try {
      const png = files.find((f) => /\.png$/i.test(f.name)),
        shp = files.find((f) => /\.shp$/i.test(f.name));
      if (
        files.length !== 2 ||
        !png ||
        !shp ||
        png.name.slice(0, -4).toLowerCase() !==
          shp.name.slice(0, -4).toLowerCase()
      )
        throw Error("같은 이름의 PNG와 SHP를 함께 선택하세요.");
      const info = new DataView(await png.slice(0, 24).arrayBuffer());
      const w = info.getUint32(16),
        h = info.getUint32(20);
      if (info.getUint32(0) !== 0x89504e47 || w * h > 50000000)
        throw Error("5천만 픽셀 이하의 원본 PNG를 선택하세요.");
      const loc = locate24(await shp.slice(0, 100).arrayBuffer(), w, h);
      img = await createImageBitmap(png);
      if (base.value !== "segment" || !modal.open) {
        img.close();
        return;
      }
      segment?.img.close();
      segment = { img, ...loc, name: png.name };
      zoom.value = loc.z;
      center = lonlat24([loc.left + w / 2, loc.top + h / 2], loc.z);
      redraw();
    } catch (error) {
      alert(error.message);
    }
  };
  $("files24").onclick = () => $("folder24").click();
  $("folder24").onchange = (e) => {
    reset25();
    for (const f of e.target.files) {
      const m = f.webkitRelativePath.match(
        /(?:^|\/)(1[2-9])\/(\d+)\/(\d+)\.(?:jpe?g|png)$/i,
      );
      if (m) local.set(m.slice(1).join("/"), f);
    }
    for (const k of cache.keys()) if (k.startsWith("local/")) cache.delete(k);
    if (local.size) refreshLocal();
    if (!local.size)
      alert("Z/X/Y.jpeg 또는 Z/X/Y.png 구조의 폴더를 선택하세요.");
    redraw();
  };
  new ResizeObserver(redraw).observe(canvas);
  return { sync };
})();
