// Local, read-only plan references. Segments are indexed in short geographic cells.
const refNames20 = [
  "KMZ 영업",
  "브이월드",
  "국가기본도 선로",
  "KMZ 미래",
  "국가기본도 중심선",
];
const colors20 = ["#ffb453", "#63c7ff", "#eb91fa", "#fb7863", "#bb9ddb"];
const pack20 = "@@REF20";
let index20;
function refs20(p, radius = 1) {
  if (!index20) {
    index20 = new Map();
    if (pack20) {
      const rows = JSON.parse(
        fflate.strFromU8(
          fflate.gunzipSync(
            Uint8Array.from(atob(pack20), (v) => v.charCodeAt(0)),
          ),
        ),
      );
      for (const [kind, name, pts] of rows) {
        let a;
        for (let i = 0; i < pts.length; i += 2) {
          const b = [pts[i] / 1e7, pts[i + 1] / 1e7];
          if (a) {
            const len = dist(a, b);
            if (len > 0 && len < 2000) {
              const e = {
                a,
                b,
                kind,
                name,
                len,
                ux: dx(a, b) / len,
                uy: dy(a, b) / len,
              };
              for (
                let x = Math.floor(500 * Math.min(a[0], b[0]));
                x <= 500 * Math.max(a[0], b[0]);
                x++
              )
                for (
                  let y = Math.floor(500 * Math.min(a[1], b[1]));
                  y <= 500 * Math.max(a[1], b[1]);
                  y++
                ) {
                  const k = x * 50000 + y;
                  if (!index20.has(k)) index20.set(k, []);
                  index20.get(k).push(e);
                }
            }
          }
          a = b;
        }
      }
    }
  }
  const k = Math.floor(p[0] * 500) * 50000 + Math.floor(p[1] * 500),
    result = new Set();
  for (let x = -radius; x <= radius; x++)
    for (let y = -radius; y <= radius; y++)
      for (const e of index20.get(k + x * 50000 + y) ?? []) result.add(e);
  return result;
}
function line20(s) {
  return s
    .replace(/동해남부선/g, "동해선")
    .replace(/고속철도/g, "고속선")
    .replace(/지하철|서울교통공사|\s/g, "");
}
function match20(o) {
  const sx = Math.sin(o.angle),
    sy = Math.cos(o.angle),
    line = line20(lines[o.w[0]]);
  const best = [];
  for (const e of refs20(o.p)) {
    const x = dx(o.p, e.a),
      y = dy(o.p, e.a),
      t = clamp(-x * e.ux - y * e.uy, 0, e.len);
    const u = x + t * e.ux,
      v = y + t * e.uy,
      d = Math.hypot(u, v);
    if (
      d > 1.75 ||
      Math.abs(e.ux * sx + e.uy * sy) < 0.997 ||
      !line ||
      !line20(e.name).includes(line)
    )
      continue;
    const q = { kind: e.kind, d, x: u * sy - v * sx };
    if (!best[e.kind] || d < best[e.kind].d) best[e.kind] = q;
  }
  return best;
}
function fusion20(r, junction, stations) {
  const rules = r.sourceRules ?? [];
  const matches = (r.matches20 ??= r.path.map(match20));
  const candidates = matches.map((choices, i) => {
    if (stations[i] || junction[i] || junction[i - 1] || junction[i + 1])
      return null;
    const src =
      rules.find((v) => v.from <= 25 * i && 25 * i < v.to)?.kind ?? -1;
    if (src !== -1) return choices[src];
    // Future projects require explicit opt-in. Prefer a nearby physical rail.
    return [2, 1, 0, 4]
      .map((k) => choices[k])
      .filter(Boolean)
      .sort(
        (a, b) =>
          a.d -
          b.d +
          ([0.2, 0.1, 0, 0, 0.4][a.kind] - [0.2, 0.1, 0, 0, 0.4][b.kind]),
      )[0];
  });
  const offsets = candidates.map((q, i) => {
    if (!q) return 0;
    const run = candidates.slice(Math.max(0, i - 2), i + 3);
    if (
      run.length !== 5 ||
      run.some((v) => !v || v.kind !== q.kind || Math.abs(v.x - q.x) > 0.65)
    )
      return 0;
    return clamp(q.x * 0.32, -0.45, 0.45);
  });
  const filtered = fairSeries(
    offsets,
    offsets.map(() => 1),
    6,
  );
  r.fused20 = offsets.map((x, i) => ({
    kind: x ? candidates[i].kind : -1,
    offset: x ? filtered[i] : 0,
  }));
  return r.fused20;
}
function validate20(rules, n) {
  if (!Array.isArray(rules) || rules.length > n)
    throw Error("자료 구간 목록 오류");
  let end = 0;
  for (const { from, to, kind } of rules) {
    if (
      ![from, to, kind].every(Number.isInteger) ||
      from % 25 ||
      to % 25 ||
      from < end ||
      from >= to ||
      to > 25 * n ||
      kind < 0 ||
      kind > 5
    )
      throw Error("자료 적용 범위와 중복을 확인하세요. 25m 단위입니다.");
    end = to;
  }
  return rules;
}
