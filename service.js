// Ordered OSM route members. Only service sidings explicitly used by a pattern
// are admitted. The nationwide shortest path graph stays unchanged.
let serviceDB, serviceWays;
const patterns = {
  regular: [13781614, 8266158],
  local: [8692707, 8692830],
  express: [10685419, 10685420],
  ktx: [10882384, null],
};
function serviceRoute(kind, up = false) {
  const id = patterns[kind][+up];
  if (!id) throw Error("수원 경유 KTX는 서울 출발 자료만 있습니다.");
  serviceDB ??= JSON.parse(
    fflate.strFromU8(
      fflate.gunzipSync(
        Uint8Array.from(atob("@@SERVICES"), (v) => v.charCodeAt(0)),
      ),
    ),
  );
  const { source, nodes, rows } = railNetwork();
  if (!serviceWays) {
    serviceWays = new Map([...source].map(([w, row]) => [row, w]));
    const lookup = new Map();
    for (const [w, row] of source)
      row[5].forEach((v, i) => lookup.set(v, w[3][i]));
    for (const [, members] of Object.values(serviceDB))
      for (const index of members) {
        const row = rows[index];
        if (serviceWays.has(row)) continue;
        const ids = row[5],
          known = ids.find((v) => lookup.has(v)),
          alt = points[lookup.get(known)]?.[2] ?? 15;
        const w = [
          lines.indexOf("경부선"),
          row[1],
          "",
          ids.map((v) => {
            if (!lookup.has(v))
              lookup.set(v, points.push([...nodes[v], alt]) - 1);
            return lookup.get(v);
          }),
        ];
        source.set(w, row);
        serviceWays.set(row, w);
      }
  }
  const [name, members, st] = serviceDB[id],
    start = up ? "수원" : "서울",
    end = up ? "서울" : "수원";
  const norm = (v) => (v === "서울역" ? "서울" : v);
  const references = st.length ? st : serviceDB[13781614][2].slice().reverse();
  const schedule = references.slice(
    references.findIndex((v) => norm(v[0]) === start),
    references.findIndex((v) => norm(v[0]) === end) + 1,
  );
  const seq = [],
    axis = [];
  for (const [i, key] of members.entries()) {
    const row = rows[key],
      ids = row[5],
      next = rows[members[i + 1]]?.[5],
      w = serviceWays.get(row);
    const rev = next ? next.includes(ids[0]) : axis.at(-1) !== ids[0];
    const order = rev ? ids.slice().reverse() : ids,
      idx = rev ? w[3].slice().reverse() : w[3];
    if (axis.length && axis.at(-1) !== order[0]) break;
    if (!axis.length) axis.push(order[0]);
    for (let j = 1; j < idx.length; j++) {
      const a = points[idx[j - 1]],
        b = points[idx[j]];
      axis.push(order[j]);
      seq.push([a, b, w, dist(a, b)]);
    }
  }
  function locate([label, x, y]) {
    let best = Infinity,
      k = -1;
    axis.forEach((v, i) => {
      const d = dist(nodes[v], [x, y]);
      if (d < best) {
        k = i;
        best = d;
      }
    });
    if (best > 450) throw Error(label + " 부근 선로 연결 확인 필요");
    return k;
  }
  const first = locate(schedule[0]),
    last = locate(schedule.at(-1));
  const r = route({ name: start }, { name: end }, -1, seq.slice(first, last));
  const marks = serviceDB[up ? 8692830 : 8692707][2],
    a = marks.findIndex((m) => norm(m[0]) === start),
    b = marks.findIndex((m) => norm(m[0]) === end);
  r.list = marks.slice(a, b + 1).map(([label, x, y], i) => {
    const name = norm(label),
      stop = schedule.find((m) => norm(m[0]) === name);
    const o = r.nearest(stop ? stop.slice(1) : [x, y], 450);
    return {
      name,
      s: i === 0 ? 0 : i === b - a ? r.len : o.s,
      scheduled: !!stop,
    };
  });
  r.pattern = { id, name, kind, up };
  return r;
}

function stoppingPoints(r, layout, length) {
  for (const [j, t] of layout.stations.entries()) {
    const origin = 250 + r.list[j].s,
      segments = [];
    for (const b of layout.blocks)
      for (const p of b.pads) {
        if (p.j !== j || !p.side) continue;
        const old = segments.at(-1);
        if (old && old.side === p.side && Math.abs(old.end - p.s) < 0.15) {
          old.end = p.end;
        } else segments.push({ ...p });
      }
    const score = (p) =>
      Math.min(length + 10, p.end - p.s) -
      Math.abs((p.end + p.s) / 2 - origin) * 0.03;
    const best = segments.sort((a, b) => score(b) - score(a))[0];
    t.span = best ? Math.floor(best.end - best.s) : 0;
    t.ref = best?.ref || "";
    t.at = origin;
    t.side = best?.side || 0;
    t.short = t.span < length;
    if (best) {
      t.model = best.source;
      const goal = Math.floor(
        best.end - Math.min(5, Math.max(0, (t.span - length) / 2)),
      );
      if (!j && goal >= 180)
        t.at = Math.round(
          clamp(origin, Math.min(goal, Math.ceil(best.s + length + 2)), goal),
        );
      if (
        j &&
        goal > layout.stations[j - 1].at + 190 &&
        (!r.list[j + 1] || goal < r.list[j + 1].s + 55)
      )
        t.at = Math.round(
          clamp(origin, Math.min(goal, Math.ceil(best.s + length + 2)), goal),
        );
      t.short = t.at - length < best.s - 0.05 || t.at > best.end + 0.05;
      if (t.at < best.s || t.at > best.end) t.side = 0;
    }
  }
}
function operationReport(r, selected, write) {
  const header =
    "station,action,platform_ref,door,stop_m,usable_m,train_m,source,fit";
  const rows = r.list.map((t, j) => {
    const p = r.layout?.stations[j],
      stop = selected.has(j);
    return [
      t.name.replaceAll(",", " "),
      stop ? "stop" : "pass",
      p?.ref || "",
      stop ? (p?.side ?? -1) : "",
      stop ? (p?.at ?? 250 + t.s) : "",
      p?.span ?? "",
      r.trainLength,
      p?.model || "simple",
      !stop ? "" : !p?.side ? "unverified" : p.short ? "partial" : "ok",
    ].join(",");
  });
  write("operation.csv", [header, ...rows].join("\r\n"));
  const source = railNetwork().source;
  const ids = new Map(points.map((p, i) => [p, i])),
    pointIndex = (p) => ids.get(p);
  let s = 0;
  const list = ["from_m,to_m,osm_way,direction,service"];
  for (const [a, b, w, d] of r.seq) {
    const row = source.get(w);
    list.push(
      [
        cm(s + 250),
        cm(s + d + 250),
        row[0],
        w[3].indexOf(pointIndex(a)) < w[3].indexOf(pointIndex(b))
          ? "forward"
          : "backward",
        row[3],
      ].join(","),
    );
    s += d;
  }
  write("running_path.csv", list.join("\r\n"));
  if (r.pattern)
    write(
      "service.txt",
      r.pattern.name +
        "\r\nhttps://www.openstreetmap.org/relation/" +
        r.pattern.id +
        "\r\n" +
        (r.pattern.via || []).join("\r\n"),
    );
}

// Build a directed local graph. Track changes must use shared points and
// advance in the selected direction. Never connect tracks by proximity.
function platformPaths(r, j) {
  const t = r.list[j],
    l = r.layout,
    center = t.s + 250,
    out = new Map();
  const stations = l.blocks
    .flatMap((b) => b.pads)
    .filter((p) => p.j === j && p.id)
    .sort((a, b) => Math.abs(a.s - center) - Math.abs(b.s - center));
  const targets = new Map();
  for (const p of stations) {
    for (const [active, x] of [
      [p.L, p.a - 1.65],
      [p.R, p.b + 1.65],
    ]) {
      if (!active || Math.abs(x) < 2.7) continue;
      const rail = l.blocks[Math.floor(p.s / 25)].parts.find(
        (v) => !v.extension && Math.abs(v.x - x) < 0.6,
      );
      if (rail && !targets.has(rail.row)) targets.set(rail.row, p);
    }
  }
  if (!targets.size) return out;
  const forward = new Map(),
    backward = new Map(),
    locations = new Map(),
    owned = new Set(r.seq.map((e) => e[2]));
  function position(v) {
    if (locations.has(v)) return locations.get(v);
    const o = r.nearest(v, 140);
    if (!o || Math.abs(o.s - t.s) > 4950) return null;
    const s =
      o.s + dx(o.p, v) * Math.sin(o.angle) + dy(o.p, v) * Math.cos(o.angle);
    locations.set(v, s);
    return s;
  }
  const anchor = new Map();
  r.seq.forEach(([a, b], i) => {
    anchor.set(a, i);
    anchor.set(b, i + 1);
  });
  function append(map, key, e) {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(e);
  }
  for (const [row, w] of serviceWays) {
    const ids = w[3];
    for (let i = 1; i < ids.length; i++) {
      let a = points[ids[i - 1]],
        b = points[ids[i]];
      const sa = position(a),
        sb = position(b);
      if (sa == null || sb == null) continue;
      const d = dist(a, b);
      if (Math.abs(sb - sa) < 0.75 * d || d < 0.01) continue;
      if (sb < sa) [a, b] = [b, a];
      const edge = [a, b, w, d];
      append(forward, a, edge);
      append(backward, b, edge);
    }
  }
  function connect(v, reverse) {
    const step = reverse ? 0 : 1,
      map = reverse ? backward : forward;
    const q = [[0, v, []]],
      seen = new Set();
    while (q.length) {
      q.sort((a, b) => b[0] - a[0]);
      const [cost, node, path] = q.pop();
      if (seen.has(node)) continue;
      seen.add(node);
      if (anchor.has(node))
        return [anchor.get(node), reverse ? path.reverse() : path];
      for (const e of map.get(node) || [])
        if (!seen.has(e[step]))
          q.push([
            cost + e[3] * (owned.has(e[2]) ? 1 : 1.2),
            e[step],
            [...path, e],
          ]);
    }
  }
  for (const [row, p] of targets) {
    const w = serviceWays.get(row);
    if (!w) continue;
    const vertex = w[3]
      .map((i) => points[i])
      .filter((v) => locations.has(v))
      .sort(
        (a, b) => Math.abs(position(a) - t.s) - Math.abs(position(b) - t.s),
      )[0];
    if (!vertex || Math.abs(position(vertex) - t.s) > 340) continue;
    const prior = j === 0 ? [0, []] : connect(vertex, true),
      next =
        j === r.list.length - 1 ? [r.seq.length, []] : connect(vertex, false);
    if (!prior || !next || next[0] <= prior[0]) continue;
    const seq = [
      ...r.seq.slice(0, prior[0]),
      ...prior[1],
      ...next[1],
      ...r.seq.slice(next[0]),
    ];
    if (
      !seq.some((e) => e[2] === w) ||
      new Set(seq.map((e) => e[0])).size !== seq.length
    )
      continue;
    const label = (p.ref || "번호 미상") + " · 선로 " + row[0];
    out.set(label, () => {
      const candidate = route(r.list[0], r.list.at(-1), -1, seq);
      candidate.pattern = {
        ...r.pattern,
        via: [...(r.pattern.via || []), t.name + " " + label],
      };
      candidate.list = r.list.map((s, k) => ({
        ...s,
        s: !k
          ? 0
          : k === r.list.length - 1
            ? candidate.len
            : candidate.nearest(r.path[Math.round(s.s / 25)].p, 250)?.s,
      }));
      if (
        candidate.list.some(
          (s, k) =>
            !Number.isFinite(s.s) || (k && s.s - candidate.list[k - 1].s < 300),
        )
      )
        return null;
      const layout = buildLayout(candidate, l.width, true);
      layout.width = l.width;
      fitPlatforms(candidate, layout);
      stoppingPoints(candidate, layout, r.trainLength);
      if (!layout.stations[j].side || layout.stations[j].ref !== p.ref)
        return null;
      return candidate;
    });
  }
  return out;
}
