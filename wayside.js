// Roadview is opened by the user. No third-party panorama is downloaded or bundled.
const roadChecks = new WeakMap();
function roadReview(r) {
  if (roadChecks.has(r)) return roadChecks.get(r);
  const best = new Map();
  for (const [a, b, c, d, width, bridge] of mapLayers().segments) {
    if (width <= 0 || bridge) continue;
    const o = r.nearest([(a + c) / 2e5, (b + d) / 2e5], 290);
    if (!o || o.w[1] === 1) continue;
    const { local } = frame(o);
    const [x, z] = local(a, b),
      [X, Z] = local(c, d);
    const u = X - x,
      v = Z - z;
    const t = clamp(-(x * u + z * v) / (u * u + v * v || 1), 0, 1);
    const lateral = x + t * u,
      along = z + t * v;
    if (Math.abs(lateral) < 6 || Math.abs(along) > 85) continue;
    const s = Math.round(o.s + 250 + along),
      side = lateral < 0 ? "좌" : "우";
    if (s < 0 || s > r.len + 500) continue;
    const k = Math.round(s / 100) * 100 + side;
    const score =
      Math.abs(lateral) + Math.abs(s - Math.round(s / 100) * 100) * 0.35;
    if (best.has(k) && best.get(k).score <= score) continue;
    const lat = ((b + t * (d - b)) / 1e5).toFixed(6),
      lon = ((a + t * (c - a)) / 1e5).toFixed(6);
    best.set(k, {
      s,
      side,
      x: cm(lateral),
      lat,
      lon,
      score,
      url: "https://map.kakao.com/link/roadview/" + lat + "," + lon,
    });
  }
  const list = [...best.values()].sort((a, b) => a.s - b.s);
  roadChecks.set(r, list);
  return list;
}
function nearbyRoads(r, s) {
  const el = $("streetReview");
  el.replaceChildren();
  for (const side of ["좌", "우"]) {
    const hit = roadReview(r)
      .filter((p) => p.side === side && Math.abs(p.s - s) <= 250)
      .sort((a, b) => Math.abs(a.s - s) - Math.abs(b.s - s))[0];
    if (!hit) continue;
    const link = document.createElement("a");
    link.href = hit.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent =
      side +
      "측 로드뷰 ↗  " +
      hit.s +
      " m · 선로에서 약 " +
      Math.round(Math.abs(hit.x)) +
      " m";
    el.append(link);
  }
  if (!el.childElementCount) el.textContent = "근처 지도 도로 후보 없음";
}
function exportRoads(r, write) {
  const points = roadReview(r);
  write(
    "roadview.csv",
    [
      "route_m,side,lateral_m,lat,lon,url",
      ...points.map((p) =>
        [p.s, p.side, p.x, p.lat, p.lon, '"' + p.url + '"'].join(","),
      ),
    ].join("\r\n"),
  );
  const body = points
    .map(
      (p) =>
        '<tr data-s="' +
        p.s +
        '"><td>' +
        p.s +
        " m</td><td>" +
        p.side +
        "측 " +
        Math.abs(p.x) +
        " m</td><td>" +
        p.lat +
        ", " +
        p.lon +
        '</td><td><a target="_blank" rel="noopener noreferrer" href="' +
        p.url +
        '">로드뷰 열기 ↗</a></td></tr>',
    )
    .join("");
  write(
    "roadview.html",
    '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>선로 주변 로드뷰</title><style>body{background:#0a1c28;color:#e8f4f9;font:16px/1.6 sans-serif;max-width:910px;margin:4% auto;padding:1em}section{position:sticky;top:0;background:#0a1c28;padding:12px 0}a{color:#79e2bf}input,select{font:inherit;padding:.4em;border-radius:6px}table{width:100%;text-align:left}td,th{padding:.6em;border-bottom:1px solid #365065}</style><h1>선로 주변 로드뷰</h1><p>OSM 도로에서 추린 카카오맵 열람 후보 ' +
      points.length +
      '곳입니다. 거리 기준은 RouteViewer 위치이며 좌우는 진행 방향 기준입니다. 실제 촬영 위치와 촬영 여부는 다를 수 있습니다. 링크를 누르면 좌표가 카카오맵에 전달됩니다.</p><section>역 <select id="station"><option value="">전체</option>' +
      r.list
        .map(
          (t) =>
            '<option value="' +
            Math.round(t.s + 250) +
            '">' +
            t.name.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
            "</option>",
        )
        .join("") +
      '</select>　거리(m) <input id="at" type="number" min="0" placeholder="전체"> ±250 m <span id="count"></span></section><table><thead><tr><th>위치</th><th>선로 이격</th><th>도로 좌표</th><th>카카오맵</th></tr></thead><tbody>' +
      body +
      "</tbody></table><scr" +
      'ipt>const loc=document.getElementById("at"),st=document.getElementById("station");function filter(){let n=0;for(const row of document.querySelectorAll("tbody tr")){row.hidden=loc.value!==""&&Math.abs(+loc.value-row.dataset.s)>250;if(!row.hidden)n++}document.getElementById("count").textContent=" · "+n+"곳"}st.onchange=()=>{loc.value=st.value;filter()};loc.oninput=()=>{st.value="";filter()};filter()</scr' +
      "ipt></html>",
  );
}

let waysideNodes;
function mappedUtilities(r, opt, object, place, write, record) {
  waysideNodes ??= JSON.parse(
    fflate.strFromU8(
      fflate.gunzipSync(
        Uint8Array.from(atob("@@WAYSIDE"), (c) => c.charCodeAt(0)),
      ),
    ),
  );
  const rows = ["osm_node,kind,route_m,lateral_m,lon,lat"];
  for (const [id, k, lon, lat] of waysideNodes) {
    const o = r.nearest([lon / 1e6, lat / 1e6], 135);
    if (!o || o.w[1] !== 0) continue;
    const [x, z] = frame(o).local(lon / 10, lat / 10),
      s = Math.round(250 + o.s + z);
    if (Math.abs(z) > 18 || s < 250 || s > r.len + 250) continue;
    const b = opt.layout?.blocks[Math.floor(s / 25)];
    if (x > (b?.left ?? 0) - 10 && x < (b?.right ?? (opt.dual ? 4 : 0)) + 10)
      continue;
    if (k !== "gate") {
      place(
        s,
        object("mapped_" + k, () => utilityPole(k)),
        cm(x),
      );
      record(s, k, cm(x), "OSM");
    }
    // General gates may serve private lots. Never assume they are railway entrances.
    rows.push([id, k, s, cm(x), lon / 1e6, lat / 1e6].join(","));
  }
  write("wayside.csv", rows.join("\r\n"));
}
function utilityPole(k) {
  const lamp = k === "lamp",
    h = lamp ? 8 : 10.6;
  let m =
    box(-0.29, -0.55, -0.29, 0.58, 0.74, 0.58, grey) +
    box(-0.105, 0.19, -0.105, 0.21, h, 0.21, lamp ? dark : grey);
  for (let j = 0; j < 4; j++)
    m += box(
      -0.115,
      0.35 + j * 0.22,
      -0.115,
      0.23,
      0.2,
      0.23,
      j % 2 ? dark : gold,
    );
  if (lamp)
    return (
      m +
      box(-0.08, h, 0, 0.16, 0.13, 1.8, dark) +
      box(-0.22, h - 0.11, 1.4, 0.44, 0.16, 0.82, grey) +
      box(-0.18, h - 0.14, 1.45, 0.36, 0.04, 0.74, "253,246,209")
    );
  for (const y of [7.8, 10]) {
    m += box(-1.17, y, -0.09, 2.34, 0.14, 0.18, dark);
    for (const x of [-1, -0.47, 0.47, 1])
      m += box(x - 0.065, y + 0.14, -0.065, 0.13, 0.25, 0.13, "112,147,149");
  }
  return m;
}
function gateModel() {
  let m = "";
  for (const z of [-2, 0, 2])
    m += box(-0.075, -0.52, z - 0.075, 0.15, 2.45, 0.15, dark);
  for (const h of [0.06, 1.69]) m += box(-0.07, h, -2, 0.14, 0.09, 4, grey);
  for (const z of [-1, 1]) {
    m += face(
      [
        [0, 0.15, z - 1],
        [0, 0.15, z + 1],
        [0, 1.69, z + 1],
        [0, 1.69, z - 1],
      ],
      white,
      "meshFence",
    );
    for (const x of [-0.1, 0.1])
      m += face(
        [
          [x, 0.78, z - 0.51],
          [x, 0.78, z + 0.51],
          [x, 1.34, z + 0.51],
          [x, 1.34, z - 0.51],
        ],
        white,
        "restricted",
      );
  }
  return m;
}
function serviceStrip(side) {
  let m = "";
  const x = side * 5.68;
  const plate = (X, Z, w, d, y, c) => [
    [X - w, y, Z - d],
    [X + w, y, Z - d],
    [X + w, y, Z + d],
    [X - w, y, Z + d],
  ];
  const seams = [],
    slots = [];
  for (let j = 0; j < 25; j++) {
    seams.push(plate(x, j + 0.5, 0.22, 0.016, -0.267));
    if (j % 4 === 1)
      for (let n = -4; n <= 4; n++)
        slots.push(
          plate(side * 6.15, j + 0.5 + n * 0.059, 0.072, 0.015, -0.296),
        );
  }
  m += quads(seams, "79,82,79") + quads(slots, "44,49,52");
  m += box(side * 6.96 - 0.49, -0.44, 11.5, 0.98, 0.12, 1.04, grey);
  const ring = (r, i, h) => [
    side * 6.96 + Math.cos((i * Math.PI) / 8) * r,
    h,
    12.02 + Math.sin((i * Math.PI) / 8) * r,
  ];
  const disk = [];
  for (let j = 0; j < 16; j += 2)
    disk.push([
      [side * 6.96, -0.306, 12.02],
      ring(0.39, j, -0.306),
      ring(0.39, j + 1, -0.306),
      ring(0.39, j + 2, -0.306),
    ]);
  m += quads(disk, dark);
  for (let k = -2; k <= 2; k++)
    m += box(
      side * 6.96 - 0.23,
      -0.305,
      12 + k * 0.083,
      0.46,
      0.012,
      0.023,
      grey,
    );
  return m;
}
function commuter(i, X, Z) {
  const part = (x, y, z, ...rest) => box(X + x, y, Z + z, ...rest);
  const coat = ["58,80,113", "161,93,58", "92,101,82", "61,59,74"][i];
  let m =
    part(-0.17, 0.64, -0.11, 0.34, 0.55, 0.22, coat) +
    part(-0.101, 1.19, -0.099, 0.202, 0.241, 0.198, "212,170,137") +
    part(-0.11, 1.39, -0.108, 0.22, 0.09, 0.218, dark);
  for (const d of [-1, 1]) {
    const x = d * 0.09;
    m +=
      part(x - 0.063, -0.07, d * 0.07 - 0.075, 0.126, 0.73, 0.15, "46,52,65") +
      part(x - 0.07, -0.094, d * 0.07 - 0.09, 0.14, 0.076, 0.25, "31,33,39") +
      part(d * 0.216 - 0.046, 0.69, -0.083, 0.092, 0.48, 0.166, coat);
  }
  return m + part(-0.13, 0.76, -0.21, 0.26, 0.36, 0.11, "36,42,47");
}
// Merge independent opaque untextured boxes of the same colour within one
// FreeObj only. Keep distinct vertices, winding and all textured meshes.
function batchBoxes(text) {
  const parts = new Map();
  const rest = text.replace(
    /CreateMeshBuilder\r\n((?:AddVertex,[^\r\n]+\r\n){8})((?:AddFace2,[\d,]+\r\n){6})SetColor,(\d+,\d+,\d+)\r\nGenerateNormals\r\n/g,
    (_, v, f, c) => {
      let group = parts.get(c);
      if (!group) parts.set(c, (group = []));
      group.push([v, f]);
      return "";
    },
  );
  let merged = rest;
  for (const [color, boxes] of parts) {
    for (let i = 0; i < boxes.length; i += 128) {
      const page = boxes.slice(i, i + 128);
      merged +=
        "CreateMeshBuilder\r\n" +
        page.map((b) => b[0]).join("") +
        page
          .map((b, j) =>
            b[1].replace(/,(\d+)/g, (_, n) => "," + (Number(n) + 8 * j)),
          )
          .join("") +
        "SetColor," +
        color +
        "\r\nGenerateNormals\r\n";
    }
  }
  return merged;
}
