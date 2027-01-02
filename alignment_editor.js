// All positions use route metres, before the 250 m OpenBVE approach.
const editHeader = "from_m,to_m,radius_m,pitch_per_mille,transition_m";
function checkedEdits(items, n) {
  if (!Array.isArray(items) || items.length > n)
    throw Error("구간 수를 확인하세요.");
  let end = 0;
  return items.map((v, i) => {
    const { from, to, radius, pitch, ease } = v;
    if (
      ![from, to, ease].every((x) => Number.isInteger(x) && x % 25 === 0) ||
      from < end ||
      to <= from ||
      to > n * 25 ||
      ease < 0 ||
      ease * 2 > to - from ||
      (radius === null && pitch === null) ||
      (radius !== null &&
        (!Number.isFinite(radius) ||
          Math.abs(radius) > 1000000 ||
          (radius !== 0 && Math.abs(radius) < 100))) ||
      (pitch !== null && (!Number.isFinite(pitch) || Math.abs(pitch) > 60))
    )
      throw Error(
        i +
          1 +
          "번째 구간의 범위·중복·수치를 확인하세요. 시작 거리순으로 입력하세요.",
      );
    end = to;
    return { from, to, radius, pitch, ease };
  });
}
function csvEdits(text, n) {
  const [head, ...lines] = text.trim().split(/\r?\n/);
  if (head.trim() !== editHeader || !lines.length)
    throw Error("CSV 서식을 확인하세요.");
  return checkedEdits(
    lines.map((line) => {
      const a = line
        .split(",")
        .map((x) => (x.trim() === "" ? null : Number(x)));
      if (a.length !== 5) throw Error("CSV 열은 5개입니다.");
      const [from, to, radius, pitch, ease] = a;
      return { from, to, radius, pitch, ease };
    }),
    n,
  );
}
function editCSV(edits) {
  return [
    editHeader,
    ...edits.map((v) => [v.from, v.to, v.radius, v.pitch, v.ease].join(",")),
  ].join("\r\n");
}
function editProject(r) {
  return {
    version: 1,
    simulation21,
    sources: r.sourceRules ?? [],
    route: [
      r.list[0].name,
      r.list.at(-1).name,
      r.pattern?.id ?? null,
      r.audit?.ordered ?? [],
    ],
    length: r.len,
    pins: r.pins ?? [],
    edits: r.edits ?? [],
  };
}
// A clothoid has linear curvature versus distance. Use the block average
// (midpoint) so the sum of the turns matches the integral of each ramp.
function applyAlignment(rows, edits, east, north, tangent) {
  const k = (r) => (r ? 1 / r : 0),
    original = rows.map((p) => [k(p.radius), p.pitch]);
  for (const { from, to, radius, pitch, ease } of edits) {
    const a = from / 25,
      b = to / 25;
    for (let i = a; i < b; i++) {
      const p = rows[i],
        side = i - a < b - i - 1 ? a - 1 : b;
      const factor = ease
        ? Math.min(1, (25 * Math.min(i - a + 0.5, b - i - 0.5)) / ease)
        : 1;
      const [base, grade] = original[side] ?? [0, 0];
      if (radius !== null) {
        const curv = base * (1 - factor) + k(radius) * factor;
        p.radius =
          factor === 1
            ? radius
            : Math.abs(curv) < 1e-9
              ? 0
              : +(1 / curv).toFixed(3);
        p.spiral = factor < 1 && Math.abs(base - k(radius)) > 1e-10;
      }
      if (pitch !== null) {
        p.pitch = +(grade * (1 - factor) + pitch * factor).toFixed(3);
        p.source = "manual";
      }
      p.edited = true;
    }
  }
  let x = 0,
    y = 0,
    yaw = rows[0].yaw,
    height = rows[0].height;
  for (const [i, p] of rows.entries()) {
    p.height = height;
    p.yaw = yaw;
    p.eastError = x - east[i];
    p.northError = y - north[i];
    p.error = Math.hypot(x - east[i], y - north[i]);
    p.cross =
      (x - east[i]) * Math.cos(tangent[i]) -
      (y - north[i]) * Math.sin(tangent[i]);
    const [u, v, a, h] = integrateBlock(yaw, p.radius, p.pitch);
    x += u;
    y += v;
    yaw += a;
    if (height !== null) height += h;
  }
}
// No styles, descriptions, images, links or remote overlays are evaluated.
function parseReference(bytes, kmz, asSource = false) {
  let data = bytes;
  if (kmz) {
    const files = fflate.unzipSync(bytes, {
      filter: (f) => {
        if (!/^doc\.kml$/i.test(f.name)) return false;
        if (f.originalSize > 32 * 1024 * 1024)
          throw Error("doc.kml은 32 MB 이하만 지원합니다.");
        return true;
      },
    });
    data = Object.values(files)[0];
    if (!data) throw Error("KMZ에서 doc.kml을 찾지 못했습니다.");
  }
  const text = new TextDecoder("utf-8", { fatal: true }).decode(data);
  if (/<!DOCTYPE|<!ENTITY/i.test(text))
    throw Error("외부 XML 선언을 지원하지 않습니다.");
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.getElementsByTagNameNS("*", "parsererror").length)
    throw Error("KML 문법을 확인하세요.");
  const paths = [],
    segments = [],
    folders = new Set();
  let lines = 0,
    places = 0,
    total = 0;
  const title = (node) =>
    Array.from(node.children)
      .find((v) => v.localName === "name")
      ?.textContent.trim()
      .slice(0, 120) || "";
  for (const tag of ["LineString", "Point"]) {
    for (const item of doc.getElementsByTagNameNS("*", tag)) {
      const raw = item.getElementsByTagNameNS("*", "coordinates")[0]
        ?.textContent;
      if (!raw) continue;
      let name = "",
        parts = [];
      for (let e = item.parentElement; e; e = e.parentElement) {
        if (e.localName === "Folder") parts.unshift(title(e));
        if (e.localName === "Placemark") name = title(e);
      }
      const folder = parts.join(" / ") || "기본";
      const coords = raw
        .trim()
        .split(/\s+/)
        .map((v) => v.split(",").slice(0, 2).map(Number));
      if (
        coords.length < (tag === "Point" ? 1 : 2) ||
        coords.some(([x, y]) => !(Math.abs(x) <= 180 && Math.abs(y) <= 90))
      )
        continue;
      if (asSource) {
        if (tag !== "LineString") continue;
        const rok = parts.indexOf("ROK");
        if (parts.includes("ASIA") && rok < 0) continue;
        if (
          rok >= 0 &&
          (!["영업", "미래"].includes(parts[rok + 1]) ||
            !["국철", "도시철도"].includes(parts[rok + 2]))
        )
          continue;
        const planned = parts.some((v) => /미래|계획|예정|공사중/.test(v));
        paths.push([
          planned ? 3 : 0,
          [...parts.slice(rok >= 0 ? rok + 3 : 0), name].join("/"),
          coords,
        ]);
        continue;
      }
      total += coords.length;
      if (total > 400000) throw Error("좌표 40만 개를 초과했습니다.");
      folders.add(folder);
      if (tag === "Point") {
        places++;
        segments.push({
          a: coords[0],
          b: coords[0],
          name,
          folder,
          point: true,
        });
      } else {
        lines++;
        for (let i = 1; i < coords.length; i++)
          segments.push({ a: coords[i - 1], b: coords[i], name, folder });
      }
    }
  }
  if (asSource) return { paths };
  if (!segments.length) throw Error("유효한 LineString 또는 Point가 없습니다.");
  return { segments, folders, lines, places };
}
let overlay19 = [],
  edges19,
  selected19,
  editorState,
  history19 = [];
function resetEditor(r) {
  edges19 = null;
  selected19 = null;
  history19 = r.history ?? [];
  $("status19").textContent = "";
  $("profileAt").value = 0;
  $("editEnd").value = Math.min(200, r.path.length * 25);
  $("editStart").value = 0;
  $("editL").value = Math.min(50, Math.floor(r.path.length / 2) * 25);
  $("editR").value = $("editP").value = "";
  listEdits(r);
}
function renderEditor(r, i, rows) {
  editorState = { r, i, rows };
  $("impact19").textContent = r.edits?.length
    ? "편집 후 최대 위치 편차 " +
      Math.max(...rows.map((p) => p.error)).toFixed(1) +
      " m · 이후 구간도 이동합니다. 지형과 배선을 확인하세요."
    : "";
  $("alignAt").max = (rows.length - 1) * 25;
  $("alignAt").value = i * 25;
  if (!$("editor").open) return;
  if (!edges19) {
    edges19 = [];
    for (const [u, neighbors] of graph.entries())
      for (const [v, , w, dir] of neighbors)
        if (u < v && (!w.construction || simulation21))
          edges19.push({ u, v, a: points[u], b: points[v], w, dir });
  }
  if (selected19 && i !== selected19.at) selected19 = null;
  const o = r.path[i],
    c = $("railMap"),
    g = c.getContext("2d"),
    width = +$("zoom19").value;
  const scale = c.width / width,
    mid = c.height / 2,
    cos = Math.cos(o.angle),
    sin = Math.sin(o.angle);
  const xy = (p) => {
    const x = dx(o.p, p),
      y = dy(o.p, p);
    return [
      700 + scale * (x * sin + y * cos),
      mid + scale * (x * cos - y * sin),
    ];
  };
  const visible = ({ a, b }) => {
    const d = width / 145000;
    return !(
      Math.min(a[0], b[0]) > o.p[0] + d ||
      Math.max(a[0], b[0]) < o.p[0] - d ||
      Math.min(a[1], b[1]) > o.p[1] + d ||
      Math.max(a[1], b[1]) < o.p[1] - d
    );
  };
  function stroke(a, b, color, w) {
    g.beginPath();
    g.moveTo(...a);
    g.lineTo(...b);
    g.strokeStyle = color;
    g.lineWidth = w;
    g.stroke();
  }
  const distance = ([x, y], [X, Y], a, b) => {
    const u = X - x,
      v = Y - y,
      t = clamp(((a - x) * u + (b - y) * v) / (u * u + v * v || 1), 0, 1);
    return Math.hypot(x + t * u - a, y + t * v - b);
  };
  g.fillStyle = "#102c3e";
  g.fillRect(0, 0, 1400, c.height);
  const grid = width / 10;
  for (let j = -5; j <= 5; j++)
    stroke([700 + 140 * j, 0], [700 + 140 * j, c.height], "#27485b", 2);
  stroke([0, mid], [1400, mid], "#315769", 2);
  const pick = r.fused20?.[i];
  $("info20").textContent = pack20.length
    ? "현재 참조 " +
      (refNames20[pick?.kind] ?? "OSM") +
      " · 횡방향 목표 " +
      (pick?.offset ?? 0).toFixed(2) +
      " m · 보정 " +
      r.fused20.filter((v) => v.kind >= 0).length +
      " / " +
      rows.length +
      " 블록"
    : "외부 자료 팩 없음 · OSM 사용";
  $("rules20").textContent = (r.sourceRules ?? [])
    .map((v) => v.from + "–" + v.to + " m " + (refNames20[v.kind] ?? "OSM"))
    .join(" · ");
  if ($("layers20").checked)
    for (const e of refs20(o.p, Math.ceil(width / 160))) {
      if (visible(e)) stroke(xy(e.a), xy(e.b), colors20[e.kind], 3);
    }
  const hits = [];
  for (const e of edges19) {
    if (!visible(e)) continue;
    const a = xy(e.a),
      b = xy(e.b);
    stroke(a, b, "#a2b9c8", 4);
    hits.push({ e, a, b });
  }
  let closest = Infinity,
    label = "";
  g.font = "22px sans-serif";
  for (const e of overlay19) {
    if (
      ($("kmFolder").value && $("kmFolder").value !== e.folder) ||
      !visible(e)
    )
      continue;
    const a = xy(e.a),
      b = xy(e.b);
    if (e.point) {
      g.fillStyle = "#fed285";
      g.fillRect(a[0] - 5, a[1] - 5, 10, 10);
      g.fillText(e.name, a[0] + 9, a[1] - 10);
      continue;
    }
    stroke(a, b, "#ffbc51", 5);
    const offset = distance(a, b, 700, mid) / scale;
    if (offset < closest) {
      closest = offset;
      label = e.folder + " · " + e.name;
    }
  }
  $("kmNear").textContent =
    closest <= width / 2
      ? "가까운 참조선 약 " + closest.toFixed(1) + " m · " + label
      : overlay19.length
        ? "가까운 참조선 없음"
        : "";
  // Render actual connected edges, including points between 25 m samples.
  let s = 0;
  for (const [a, b, , d] of r.seq) {
    if (s > o.s + width) break;
    if (s + d >= o.s - width) stroke(xy(a), xy(b), "#48ebc8", 5);
    s += d;
  }
  if (r.edits?.length) {
    for (
      let j = Math.max(1, i - Math.ceil(width / 25));
      j < Math.min(rows.length, i + width / 25);
      j++
    ) {
      const local = (k) => {
        const [x, y] = xy(r.path[k].p);
        return [
          x +
            rows[k].eastError * scale * sin +
            rows[k].northError * scale * cos,
          y +
            rows[k].eastError * scale * cos -
            rows[k].northError * scale * sin,
        ];
      };
      stroke(local(j - 1), local(j), "#ff95c9", 3);
    }
  }
  if (selected19) stroke(xy(selected19.a), xy(selected19.b), "#fff", 7);
  g.fillStyle = "white";
  g.fillText("출발 + " + o.s + " m     /     한 칸 " + grid + " m", 20, 37);
  g.fillText("진행 →", 1280, 37);
  g.beginPath();
  g.arc(700, mid, 9, 0, 2 * Math.PI);
  g.strokeStyle = "white";
  g.lineWidth = 3;
  g.stroke();
  $("useRail").disabled = !selected19 || !r.request;
  $("pinInfo").textContent = !r.request
    ? "지정 운행 경로에서는 주행선 선택을 지원하지 않습니다."
    : selected19
      ? selected19.label
      : "선로를 클릭해 진행 방향으로 경유합니다. 현재 지정 " +
        r.pins.length +
        "개";
  c.onclick = (event) => {
    const box = c.getBoundingClientRect(),
      x = ((event.clientX - box.left) * 1400) / box.width,
      y = ((event.clientY - box.top) * c.height) / box.height;
    let best = 16;
    selected19 = null;
    for (const { e, a, b } of hits) {
      const d = distance(a, b, x, y);
      if (d >= best || Math.abs(b[0] - a[0]) < 1) continue;
      best = d;
      const forward = b[0] > a[0],
        dir = e.dir === 5 ? 5 : forward ? e.dir : -e.dir;
      selected19 = {
        ...e,
        at: i,
        pair: forward ? [e.u, e.v] : [e.v, e.u],
        dir,
        label:
          lines[e.w[0]] +
          " · " +
          {
            0: "방향 미기재",
            1: "권장 방향",
            "-1": "권장 방향과 반대",
            2: "일방통행 순방향",
            "-2": "진입 불가",
            5: "건넘선",
          }[dir] +
          (dir === 0 ? parallelHint(hits, { e, a, b }, x) : ""),
      };
    }
    redraw19();
  };
}
function redraw19() {
  if (editorState) {
    const { r, i, rows } = editorState;
    renderEditor(r, i, rows);
  }
}
function jump19(value) {
  selected19 = null;
  $("profileAt").value = Math.round(value / 25) * 25;
  $("profileAt").oninput();
}
function listEdits(r) {
  const box = $("edits19");
  box.replaceChildren();
  $("undo19").disabled = !history19.length;
  $("clear19").disabled = !r.edits?.length && !r.pins?.length;
  for (const [i, e] of (r.edits ?? []).entries()) {
    const row = document.createElement("div"),
      go = document.createElement("button"),
      del = document.createElement("button");
    row.className = "row";
    go.textContent =
      e.from +
      "–" +
      e.to +
      " m · R " +
      (e.radius ?? "자동") +
      " / " +
      (e.pitch ?? "자동") +
      "‰ · 완화 " +
      e.ease +
      " m";
    go.onclick = () => {
      jump19(e.from);
      for (const [field, key] of Object.entries({
        editStart: "from",
        editEnd: "to",
        editR: "radius",
        editP: "pitch",
        editL: "ease",
      }))
        $(field).value = e[key] ?? "";
    };
    del.textContent = "삭제";
    del.onclick = () => changeEdits(r.edits.filter((_, j) => j !== i));
    row.append(go, del);
    box.append(row);
  }
}
function snapshot19() {
  return {
    pins: current.pins ?? [],
    edits: current.edits ?? [],
    at: +$("profileAt").value,
  };
}
function changeEdits(edits, record = true) {
  const next = checkedEdits(edits, current.path.length);
  if (record) history19 = [...history19.slice(-19), snapshot19()];
  current.edits = next;
  listEdits(current);
  if (current.trace25?.multi) refreshTracks();
  else showGeometry(current);
}
function reroute19(pins, edits, at, record = true, expected) {
  if (
    !Array.isArray(pins) ||
    pins.length > 8 ||
    pins.some(
      (p) =>
        !Array.isArray(p) ||
        p.length !== 2 ||
        !p.every(Number.isInteger) ||
        !graph[p[0]]?.some((e) => e[0] === p[1] && e[3] >= 0),
    )
  )
    throw Error("경유 선로를 확인하세요. 최대 8개입니다.");
  if (JSON.stringify(pins) === JSON.stringify(current.pins ?? [])) {
    if (expected != null && expected !== current.len)
      throw Error("경로 길이가 일치하지 않습니다.");
    changeEdits(edits, record);
    jump19(at);
    return;
  }
  if (!current.request || $("save").disabled)
    throw Error("자유 경로를 먼저 탐색하세요.");
  const { start, end, prefer } = current.request;
  const next = current.request?.keep29
    ? (current.request.paired30 ? paired30 : through29)(
        start,
        end,
        prefer,
        pins,
      )
    : route(start, end, prefer, null, pins);
  if (expected != null && expected !== next.len)
    throw Error("경로 길이가 일치하지 않습니다.");
  if (
    new Set(next.seq.map((e) => e[0])).size !== next.seq.length ||
    next.len > current.len + Math.max(3000, current.len * 0.1)
  )
    throw Error("반복 또는 장거리 우회가 필요합니다. 다른 선로를 선택하세요.");
  next.edits = checkedEdits(edits, next.path.length);
  const selected = new Set(
    current.list
      .filter((s, i) => $("stops").children[i].firstChild.checked)
      .map((t) => t.name),
  );
  next.history = record ? [...history19.slice(-19), snapshot19()] : history19;
  run(next);
  current.list.forEach(
    (s, i) =>
      ($("stops").children[i].firstChild.checked = selected.has(s.name)),
  );
  draw();
  jump19(at);
}
function save19(name, content) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([content], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function guard19(fn) {
  return async () => {
    $("status19").textContent = "";
    try {
      await fn();
    } catch (e) {
      $("status19").textContent = e.message;
    }
  };
}
$("editor").ontoggle = redraw19;
$("zoom19").onchange = $("kmFolder").onchange = () => {
  selected19 = null;
  redraw19();
};
$("alignAt").onchange = () => jump19(+$("alignAt").value);
$("prev19").onclick = () =>
  jump19(+$("profileAt").value - +$("zoom19").value / 2);
$("next19").onclick = () =>
  jump19(+$("profileAt").value + +$("zoom19").value / 2);
$("markStart").onclick = () => ($("editStart").value = $("profileAt").value);
$("markEnd").onclick = () => ($("editEnd").value = +$("profileAt").value + 25);
$("apply19").onclick = guard19(() => {
  const num = (id) => ($(id).value === "" ? null : +$(id).value);
  const value = {
    from: num("editStart"),
    to: num("editEnd"),
    radius: num("editR"),
    pitch: num("editP"),
    ease: num("editL"),
  };
  const keep = (current.edits ?? []).filter(
    (e) => e.from !== value.from || e.to !== value.to,
  );
  changeEdits([...keep, value].sort((a, b) => a.from - b.from));
  jump19(value.from);
});
$("useRail").onclick = guard19(() => {
  if (!selected19 || selected19.dir < 0)
    throw Error("반대 방향으로 표시된 선로입니다.");
  if (current.edits?.length)
    throw Error("선로 변경 전에 구간 제원을 저장하고 원래 경로를 복원하세요.");
  const pins = [...current.pins, selected19.pair];
  if (new Set(pins.map((p) => p.join())).size !== pins.length)
    throw Error("이미 지정한 선로입니다.");
  const pos = (p) => current.nearest(points[p[0]], 2000)?.s ?? Infinity;
  reroute19(
    pins.sort((a, b) => pos(a) - pos(b)),
    [],
    +$("profileAt").value,
  );
});
$("undo19").onclick = guard19(() => {
  const { pins, edits, at } = history19.at(-1);
  reroute19(pins, edits, at, false);
  history19 = history19.slice(0, -1);
  listEdits(current);
});
$("clear19").onclick = guard19(() => reroute19([], [], +$("profileAt").value));
$("project19").onclick = () =>
  save19(
    "alignment-project.json",
    JSON.stringify(editProject(current), null, 2),
  );
$("csv19").onclick = () =>
  save19("alignment-input.csv", editCSV(current.edits ?? []));
$("load19").onclick = () => $("source19").click();
$("source19").onchange = guard19(async () => {
  const file = $("source19").files[0],
    target = current;
  $("source19").value = "";
  if (!file) return;
  if (file.size > 5 * 1024 * 1024)
    throw Error("편집 파일은 5 MB 이하만 지원합니다.");
  const text = await file.text();
  if (current !== target) throw Error("경로가 변경되었습니다.");
  if (/\.csv$/i.test(file.name))
    changeEdits(csvEdits(text, current.path.length));
  else {
    const data = JSON.parse(text);
    if (
      data.version !== 1 ||
      !!data.simulation21 !== simulation21 ||
      !Number.isInteger(data.length) ||
      JSON.stringify(data.route) !== JSON.stringify(editProject(current).route)
    )
      throw Error("저장 당시의 출발·도착·경유 조건과 다릅니다.");
    const rules = validate20(data.sources ?? [], Math.ceil(data.length / 25));
    reroute19(
      data.pins,
      data.edits,
      data.edits?.[0]?.from ?? 0,
      true,
      data.length,
    );
    current.sourceRules = rules;
    showGeometry(current);
  }
  $("status19").textContent =
    "구간 " + current.edits.length + "개를 적용했습니다.";
});
$("kmlFile").onchange = guard19(async () => {
  const file = $("kmlFile").files[0];
  if (!file) return;
  if (file.size > 32 * 1024 * 1024)
    throw Error("32 MB 이하의 KML/KMZ를 선택하세요.");
  const info = parseReference(
    new Uint8Array(await file.arrayBuffer()),
    /\.kmz$/i.test(file.name),
  );
  overlay19 = info.segments;
  $("kmStats").textContent =
    "선형 " + info.lines + "개 · 지점 " + info.places + "개 · 평면 참조 전용";
  $("kmFolder").replaceChildren(new Option("모든 폴더", ""));
  for (const folder of [...info.folders].sort())
    $("kmFolder").add(new Option(folder, folder));
  redraw19();
});
// A hint only: a single parallel running track with an explicit direction
// can suggest the opposite direction. Never convert that into a one-way rule.
function parallelHint(hits, chosen, x) {
  const at = ({ a, b }) => a[1] + ((x - a[0]) * (b[1] - a[1])) / (b[0] - a[0]);
  const y = at(chosen),
    scale = 1400 / +$("zoom19").value;
  const candidates = hits.filter((t) => {
    if (
      t.e === chosen.e ||
      t.e.w[0] !== chosen.e.w[0] ||
      t.e.w[1] !== chosen.e.w[1] ||
      (x - t.a[0]) * (x - t.b[0]) > 0 ||
      Math.abs(t.b[0] - t.a[0]) < 1
    )
      return false;
    const offset = Math.abs(at(t) - y) / scale;
    return (
      offset >= 3.2 &&
      offset <= 6.8 &&
      Math.abs(
        (t.b[1] - t.a[1]) / (t.b[0] - t.a[0]) -
          (chosen.b[1] - chosen.a[1]) / (chosen.b[0] - chosen.a[0]),
      ) < 0.035
    );
  });
  if (candidates.length !== 1) return "";
  const { e, a, b } = candidates[0];
  if (!e.dir || e.dir === 5) return "";
  return (b[0] - a[0]) * e.dir < 0
    ? " · 평행선 기준 순방향 추정"
    : " · 평행선 기준 역방향 추정";
}
$("sample19").onclick = guard19(() => {
  if (
    !current?.audit?.checks.length ||
    current.list[0].name !== "청량리" ||
    current.pins.length ||
    $("save").disabled
  )
    throw Error("청량리 → 모량 → 부전을 먼저 선택하세요.");
  let s = 0;
  const seq = current.seq.filter((e) => {
    const m = s;
    s += e[3];
    return m >= 321600 && m < 324000;
  });
  const sample = route({ name: "모량 북측" }, { name: "모량 남측" }, -1, seq);
  run(sample);
  jump19(1125);
});
$("layers20").onchange = () => jump19(+$("alignAt").value);
$("set20").onclick = guard19(() => {
  const from = +$("editStart").value,
    to = +$("editEnd").value,
    kind = +$("src20").value;
  const rules = (current.sourceRules ?? []).filter(
    (v) => v.from !== from || v.to !== to,
  );
  rules.push({ from, to, kind });
  current.sourceRules = validate20(
    rules.sort((a, b) => a.from - b.from),
    current.path.length,
  );
  showGeometry(current);
  jump19(from);
});
$("reset20").onclick = () => {
  current.sourceRules = [];
  showGeometry(current);
};
