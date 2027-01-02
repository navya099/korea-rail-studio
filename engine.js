const [points, lines, ways, stations, houses] = dataset;
if (directions.length !== ways.length)
  throw Error("선로와 방향 자료의 버전이 다릅니다.");
// OSM contributors, /tmp/kr.pbf extract. These three Uiseong ways have
// railway=construction. Include only in the explicit what-if scenario.
let simulation21 = false;
const candidates21 = [
  [1055326303, 0, [128.6924704, 36.3577765], [128.6924481, 36.3578409]],
  [1055326297, 0, [128.6935475, 36.3493892], [128.6936019, 36.3489301]],
  [970877141, 2, [128.6936019, 36.3489301], [128.6936144, 36.3487514]],
];
for (const [id, type, ...coords] of candidates21) {
  const nodes = coords.map((p) => {
    let i = points.findIndex((q) => q[0] === p[0] && q[1] === p[1]);
    if (i < 0) {
      i = points.length;
      points.push([...p, 0]);
    }
    return i;
  });
  const way = [lines.indexOf("중앙선"), type, "", nodes];
  way.construction = id;
  ways.push(way);
  directions.push(0);
}

const graph = points.map(() => []),
  groups = new Map();
const dx = (a, b) =>
    (b[0] - a[0]) * 111320 * Math.cos(((a[1] + b[1]) * Math.PI) / 360),
  dy = (a, b) => (b[1] - a[1]) * 111132;
const dist = (a, b) => Math.hypot(dx(a, b), dy(a, b));
for (const [index, w] of ways.entries()) {
  const dir = directions[index];
  let prev;
  for (const id of w[3]) {
    if (prev != null) {
      const d = dist(points[prev], points[id]);
      graph[id].push([prev, d, w, dir === 5 ? 5 : -dir]);
      graph[prev].push([id, d, w, dir]);
    }
    prev = id;
  }
}
for (const [name, id] of stations) {
  for (const [, , [l]] of graph[id]) {
    const key = name + " · " + lines[l];
    if (!groups.has(key)) groups.set(key, { name, l, ids: new Set() });
    groups.get(key).ids.add(id);
  }
}
// The station node at the start of Jungang is tagged Gyeongwon.
if (groups.has("청량리 · 경원선") && !groups.has("청량리 · 중앙선"))
  groups.set("청량리 · 중앙선", {
    ...groups.get("청량리 · 경원선"),
    l: lines.indexOf("중앙선"),
  });
// Dijkstra over directed edges and the number of ordered lines already entered.
// Arrivals from opposite directions at a switch must not share a best cost.
// A parallel main on the left implies the wrong side for a left-running line.
// Only score selected conventional railways; never override explicit tags.
// Four crossover legs sharing the diamond do not form a fifth switch.
// Only constrain nodes where both continuous ways are unambiguous.
function diamond27(id) {
  const legs = graph[id];
  return (
    legs.length === 4 &&
    legs.every(
      ([, , w, tag]) =>
        tag === 5 && legs.filter((e) => e[2] === w).length === 2,
    )
  );
}
let pairing21;
function side21(a, b, w) {
  if (
    ![
      "중앙선",
      "동해선",
      "경부선",
      "경춘선",
      "호남선",
      "전라선",
      "경전선",
    ].includes(lines[w[0]])
  )
    return 0;
  const cell = (p) => Math.floor(p[0] * 300) * 50000 + Math.floor(p[1] * 300);
  if (!pairing21) {
    pairing21 = new Map();
    for (const [wi, way] of ways.entries()) {
      if (directions[wi] === 5) continue;
      let prev;
      for (const id of way[3]) {
        const q = points[id];
        if (prev) {
          const len = dist(prev, q);
          if (len > 1) {
            const item = {
              p: prev,
              w: way,
              len,
              x: dx(prev, q) / len,
              y: dy(prev, q) / len,
            };
            let last;
            for (let j = 0; j <= Math.ceil(len / 150); j++) {
              const t = j / Math.ceil(len / 150),
                key = cell([
                  prev[0] + (q[0] - prev[0]) * t,
                  prev[1] + (q[1] - prev[1]) * t,
                ]);
              if (key === last) continue;
              if (!pairing21.has(key)) pairing21.set(key, []);
              pairing21.get(key).push(item);
              last = key;
            }
          }
        }
        prev = q;
      }
    }
  }
  const d = dist(a, b);
  if (d < 3) return 0;
  const x = dx(a, b) / d,
    y = dy(a, b) / d;
  let sum = 0;
  for (const f of [0.2, 0.5, 0.8]) {
    const p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f],
      key = cell(p);
    let sign = 0;
    for (let u = -1; u <= 1; u++)
      for (let v = -1; v <= 1; v++)
        for (const e of pairing21.get(key + 50000 * u + v) ?? []) {
          if (
            e.w.construction ||
            e.w === w ||
            e.w[0] !== w[0] ||
            Math.abs(x * e.x + y * e.y) < 0.998
          )
            continue;
          const X = dx(p, e.p),
            Y = dy(p, e.p),
            along = -X * e.x - Y * e.y;
          if (along < 0 || along > e.len) continue;
          // Measure to the perpendicular foot, not a remote endpoint of the chord.
          const offset = (X + along * e.x) * y - (Y + along * e.y) * x;
          if (Math.abs(offset) >= 3.2 && Math.abs(offset) <= 26)
            sign |= offset < 0 ? 1 : 2;
        }
    sum += sign === 1 ? -1 : sign === 2 ? 1 : 0;
  }
  return Math.abs(sum) >= 2 ? Math.sign(sum) : 0;
}

function search(
  start,
  end,
  prefer,
  visit,
  pins = [],
  transfer = 1250,
  sideWeight = 0.2,
) {
  const ordered = Array.isArray(prefer) ? prefer : [];
  const q = [],
    cost = new Map(),
    base = points.length;
  function push(node) {
    const key =
      ((node.pin * (ordered.length + 1) + node.stage) * base + node.id) *
        (base + 1) +
      (node.prev?.id ?? base);
    if ((cost.get(key) ?? Infinity) <= node.c) return;
    cost.set(key, node.c);
    node.key = key;
    let i = q.length;
    while (i && q[(i - 1) >> 1].c > node.c) {
      q[i] = q[(i - 1) >> 1];
      i = (i - 1) >> 1;
    }
    q[i] = node;
  }
  for (const id of start.ids) push({ id, stage: 0, pin: 0, c: 0 });
  while (q.length) {
    let cur = q[0];
    const last = q.pop();
    if (q.length) {
      let i = 0;
      while (2 * i + 1 < q.length) {
        let j = 2 * i + 1;
        if (j + 1 < q.length && q[j + 1].c < q[j].c) j++;
        if (q[j].c >= last.c) break;
        q[i] = q[j];
        i = j;
      }
      q[i] = last;
    }
    const { id, stage, c, prev } = cur;
    if (cost.get(cur.key) < c) continue;
    if (visit) {
      cur.distance = prev ? prev.distance + cur.d : 0;
      visit(id, cur.distance);
    }
    if (
      end.ids.has(id) &&
      stage === ordered.length &&
      cur.pin === pins.length
    ) {
      const seq = [];
      while (cur.prev) {
        seq.push([points[cur.prev.id], points[cur.id], cur.w, cur.d, cur.dir]);
        cur = cur.prev;
      }
      return seq.reverse();
    }
    for (const [v, d, w, dir] of graph[id]) {
      if (w.construction && !simulation21) continue;
      if (v === prev?.id || dir === -2) continue;
      if (prev && cur.w !== w && diamond27(id)) continue;
      if (start.virtual && end.virtual && start.l === end.l && w[0] !== start.l)
        continue;
      const theta = Math.atan2(
        dx(points[id], points[v]),
        dy(points[id], points[v]),
      );
      const turn =
        prev && d
          ? Math.abs(
              Math.atan2(
                Math.sin(theta - cur.theta),
                Math.cos(theta - cur.theta),
              ),
            )
          : 0;
      if (turn > Math.PI / 3) continue;
      const l = w[0],
        enter = ordered[stage] === l;
      // This pair must change at the Moryang junction, not via the high-speed bypass.
      if (
        enter &&
        stage &&
        [lines[ordered[stage - 1]], lines[l]].sort().join("/") ===
          "동해선/중앙선" &&
        (cur.w?.[0] !== ordered[stage - 1] || dist(points[id], moryang) > 1000)
      )
        continue;
      if (
        ordered.length &&
        !enter &&
        ordered.includes(l) &&
        l !== ordered[stage - 1]
      )
        continue;
      const match = ordered.length
        ? enter || ordered[stage - 1] === l
        : prefer < 0 || prefer === l;
      const factor = match ? 1 : lines[l].startsWith("미분류") ? 1.3 : 4;
      // Charge a transfer once per continuous crossover, even for split ways.
      // Prefer staying on a through track when both exits serve the same line.
      const diverge =
        prev &&
        !dir &&
        cur.w !== w &&
        turn > 0.035 &&
        graph[id].some(
          ([u, , other, tag]) =>
            u !== v &&
            u !== prev.id &&
            !tag &&
            !other.construction &&
            other[0] === l &&
            Math.cos(
              Math.atan2(dx(points[id], points[u]), dy(points[id], points[u])) -
                cur.theta,
            ) > Math.cos(turn * 0.4),
        );
      const penalty =
        (diverge ? 160 : 0) +
        (!dir && side21(points[id], points[v], w) < 0 ? d * sideWeight : 0) +
        (dir === -1 ? d * 40 + 100 : 0) +
        (dir === 5 && cur.dir !== 5 ? transfer : 0) +
        (graph[id].length > 2 ? 12000 : 80) * turn * turn;
      push({
        id: v,
        stage: stage + Number(enter),
        pin:
          cur.pin + Number(pins[cur.pin]?.[0] === id && pins[cur.pin][1] === v),
        c: c + d * factor + penalty,
        prev: cur,
        theta: d ? theta : (cur.theta ?? 0),
        w,
        d,
        dir,
      });
    }
  }
  return [];
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// Compare complete legal routes, never jump between two nearby map points.
// Compare legal alternatives between common nodes. Do not divert across
// platforms by proximity alone or change an explicit crossover instruction.
function paired30(start, end, prefer, pins = []) {
  const base = through29(start, end, prefer, pins);
  base.request.paired30 = true;
  if (
    pins.length ||
    simulation21 ||
    start.virtual ||
    end.virtual ||
    !base.seq.some(([a, b, w, , tag]) => !tag && side21(a, b, w) < 0)
  )
    return base;
  const order = Array.isArray(prefer) ? [...prefer].reverse() : prefer;
  const reverse = through29IfReachable(end, start, order);
  if (!reverse.length) return base;
  const shared = new Map(reverse.map(([a, b]) => [b, a]));
  const alt = search(start, end, prefer, null, [], 5000, 4);
  const anchor = new Map(alt.map(([p], i) => [p, i]));
  if (!alt.length || anchor.size !== alt.length) return base;
  const seq = [],
    changes = [];
  let m = 0;
  const sum = (t) => t.reduce((s, e) => s + e[3], 0);
  for (let i = 0; i < base.seq.length;) {
    const e = base.seq[i],
      j = anchor.get(e[0]);
    let k = i + 1;
    if (
      j != null &&
      alt[j][1] !== e[1] &&
      i > 0 &&
      j > 0 &&
      alt[j - 1][0] === base.seq[i - 1][0]
    ) {
      while (k < base.seq.length && !anchor.has(base.seq[k][0])) k++;
      const endIndex = anchor.get(base.seq[k]?.[0]);
      if (endIndex > j && alt[endIndex][1] === base.seq[k][1]) {
        const old = base.seq.slice(i, k),
          next = alt.slice(j, endIndex);
        const oldLen = sum(old),
          newLen = sum(next);
        const sign = (es, v) =>
          sum(es.filter(([a, b, w]) => side21(a, b, w) === v));
        const allowed = new Set([
          base.seq[i - 1][2][0],
          ...old.map((v) => v[2][0]),
          base.seq[k][2][0],
        ]);
        if (
          oldLen <= 2000 &&
          Math.abs(newLen - oldLen) < 10 &&
          [...old, ...next].every(
            ([a, b, w, , dir]) => !dir && allowed.has(w[0]) && w[1] !== 1,
          ) &&
          old.every(([a, b]) => shared.get(a) === b) &&
          next.every(([a, b]) => shared.get(a) !== b) &&
          sign(old, -1) >= 100 &&
          sign(old, 1) === 0 &&
          sign(next, 1) >= 100 &&
          sign(next, -1) === 0
        ) {
          changes.push({
            from_m: Math.round(m),
            to_m: Math.round(m + newLen),
            old_m: oldLen,
            new_m: newLen,
          });
          seq.push(...next);
          m += newLen;
          i = k;
          continue;
        }
      }
    }
    seq.push(e);
    m += e[3];
    i++;
  }
  if (!changes.length) return base;
  const result = route(start, end, prefer, seq, pins);
  if (
    result.list.length !== base.list.length ||
    result.list.some((s, i) => base.list[i].name !== s.name) ||
    Math.abs(result.len - base.len) > 20 ||
    result.path.some((p, i) => !base.path[i] || dist(p.p, base.path[i].p) > 28)
  )
    return base;
  const audit = routeAudit(
    result,
    Array.isArray(prefer) ? prefer : prefer < 0 ? [] : [prefer],
  );
  if (
    audit.crossovers > base.audit.crossovers ||
    audit.opposing_m > base.audit.opposing_m
  )
    return base;
  Object.assign(audit, {
    separated30: changes,
    before29: base.audit.before29,
    replaced29: base.audit.replaced29,
  });
  return Object.assign(result, { audit, request: base.request, pins });
}
function through29IfReachable(start, end, order) {
  return search(start, end, order).length
    ? through29(start, end, order).seq
    : [];
}
function through29(start, end, prefer, pins = []) {
  const base = route(start, end, prefer, null, pins);
  base.request.keep29 = true;
  if (!base.audit.crossovers) return base;
  const seq = search(start, end, prefer, null, pins, 5000);
  if (!seq.length) return base;
  const alt = route(start, end, prefer, seq, pins);
  const audit = routeAudit(
    alt,
    Array.isArray(prefer) ? prefer : prefer < 0 ? [] : [prefer],
  );
  if (
    audit.crossovers >= base.audit.crossovers ||
    audit.opposing_m > base.audit.opposing_m ||
    audit.unspecified_m > base.audit.unspecified_m + 25 ||
    alt.list.length !== base.list.length ||
    alt.list.some((t, i) => t.name !== base.list[i].name) ||
    Math.abs(alt.len - base.len) > 40 ||
    alt.path.length !== base.path.length ||
    alt.path.some((o, i) => dist(o.p, base.path[i].p) > 25)
  )
    return base;
  // Require a continuous named through line in place of each detour.
  let changed = 0;
  for (let i = 0; i < alt.path.length; i++) {
    const a = alt.path[i],
      b = base.path[i];
    if (dist(a.p, b.p) < 2) continue;
    if (lines[a.w[0]].startsWith("미분류") || a.w[1] !== b.w[1]) return base;
    changed++;
  }
  if (!changed) return base;
  audit.before29 = base.audit.crossovers;
  audit.replaced29 = base.audit.changes
    .filter(
      (c) =>
        c.dir === 5 &&
        !audit.changes.some((v) => v.dir === 5 && Math.abs(v.m - c.m) < 50),
    )
    .map((c) => c.m);
  return Object.assign(alt, { audit, request: base.request, pins });
}
function route(start, end, prefer, fixed, pins = []) {
  const seq = fixed ?? search(start, end, prefer, null, pins);
  if (!seq.length)
    throw Error(
      "연결된 선로를 찾지 못했습니다. 다른 역이나 같은 역의 다른 노선을 선택하세요.",
    );
  const path = [];
  let len = 0,
    next = 0;
  for (const [a, b, w, d] of seq) {
    while (next < len + d) {
      path.push({
        p: a.map((x, i) => x + ((b[i] - x) * (next - len)) / d),
        w,
        s: next,
      });
      next += 25;
    }
    len += d;
  }
  if (len < 100) throw Error("더 먼 도착역을 선택하세요.");
  const grid = new Map();
  for (const [i, o] of path.entries()) {
    const a = path[Math.max(0, i - 1)].p,
      b = path[Math.min(path.length - 1, i + 1)].p;
    o.angle = Math.atan2(dx(a, b), dy(a, b));
    const k = Math.floor(o.p[0] * 250) * 50000 + Math.floor(o.p[1] * 250);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(o);
  }
  function nearest(v, max) {
    let res;
    const key = Math.floor(v[0] * 250) * 50000 + Math.floor(v[1] * 250);
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++)
        for (const o of grid.get(key + 50000 * x + y) || []) {
          const d = dist(o.p, v);
          if (d < max) {
            max = d;
            res = o;
          }
        }
    return res;
  }
  // A station on a parallel platform can be tagged with the intersecting
  // line (e.g. Yeongju). Permit it only near the reference kilometrage.
  const reference = new Map();
  if (
    Array.isArray(prefer) &&
    [start.name, end.name].sort().join("/") === "부전/청량리" &&
    prefer
      .map((i) => lines[i])
      .sort()
      .join("/") === "동해선/중앙선"
  ) {
    for (const [name, km] of corridorChecks)
      reference.set(name, 1000 * (start.name === "청량리" ? km : 433.1 - km));
  }
  const stops = new Map();
  for (const [name, id] of stations) {
    let p = points[id],
      o = nearest(p, 85);
    if (
      !o ||
      o.s < 300 ||
      len - o.s < 300 ||
      [start.name, end.name].includes(name)
    )
      continue;
    if (name.includes("레일바이크")) continue;
    const atReference =
      reference.has(name) && Math.abs(reference.get(name) - o.s) < 600;
    if (
      !atReference &&
      !graph[id].some((e) => e[2][0] === o.w[0]) &&
      dist(o.p, p) > 22
    )
      continue;
    if (!stops.has(name) || dist(o.p, p) < stops.get(name).d)
      stops.set(name, { name, s: o.s, d: dist(o.p, p) });
  }
  let list = [{ name: start.name, s: 0 }];
  for (const o of [...stops.values()].sort((a, b) => a.s - b.s))
    if (o.s - list.at(-1).s >= 300) list.push(o);
  list.push({ name: end.name, s: Math.round(len) });
  const buildings = [];
  for (const v of houses) {
    const o = nearest(v, 210);
    if (!o || o.w[1] === 1) continue;
    const x = dx(o.p, v) * Math.cos(o.angle) - dy(o.p, v) * Math.sin(o.angle);
    if (Math.abs(x) > 17 && v[2] >= 4 && v[3] >= 4) {
      // Retain the along-track displacement inside each sampling interval.
      const z = dx(o.p, v) * Math.sin(o.angle) + dy(o.p, v) * Math.cos(o.angle);
      if (Math.abs(z) < 26)
        buildings.push({
          s: clamp(Math.round(o.s + z), 0, Math.round(len)),
          x: Math.round(x),
          v,
        });
    }
  }
  const r = { seq, path, list, buildings, nearest, len: Math.round(len) };
  if (!fixed)
    r.audit = routeAudit(
      r,
      Array.isArray(prefer) ? prefer : prefer < 0 ? [] : [prefer],
    );
  if (!fixed) {
    r.pins = pins;
    r.request = { start, end, prefer };
  }
  return r;
}
// Approximate the diameter of each named connected component with two tree traversals.
function endpoints(line) {
  const seen = new Set();
  function farthest(root) {
    const queue = [[root, 0]],
      visited = new Set([root]);
    let best = queue[0];
    for (const [u, d] of queue) {
      seen.add(u);
      if (d > best[1]) best = [u, d];
      for (const [v, len, w] of graph[u])
        if (w[0] === line && !visited.has(v)) {
          visited.add(v);
          queue.push([v, d + len]);
        }
    }
    return best;
  }
  let best = [null, null, 0];
  for (const [l, , , nodes] of ways) {
    if (l !== line || seen.has(nodes[0])) continue;
    const [a] = farthest(nodes[0]),
      [b, d] = farthest(a);
    // Undirected diameter endpoints can be two stubs facing the same switch.
    // Check both approaches with exactly the restrictions used by route().
    if (d <= best[2]) continue;
    for (const root of new Set([a, b, nodes[0]])) {
      const reached = new Set();
      search(
        { ids: [root], l: line, virtual: true },
        { ids: new Set(), l: line, virtual: true },
        line,
        (v, length) => {
          if (reached.has(v)) return;
          reached.add(v);
          if (length > best[2]) best = [root, v, length];
        },
      );
    }
  }
  return best;
}
// Public station kilometrage, independent of the OSM polyline. See README.
const corridorChecks = [
  ["청량리", 0],
  ["제천", 132.1],
  ["영주", 188.3],
  ["안동", 219.4],
  ["영천", 296.7],
  ["모량신호장", 323],
  ["경주", 327.4],
  ["태화강", 369.3],
  ["부전", 433.1],
];
const moryang = [129.1261529, 35.8273331];
function routeAudit(r, ordered) {
  const names = ordered.map((i) => lines[i]);
  let length = 0,
    conflict = 0,
    unknown = 0,
    crossover = 0,
    junction = null;
  const changes = [];
  for (const [p, q, w, d, dir] of r.seq) {
    const line = lines[w[0]];
    if (dir === -1) conflict += d;
    if (!dir || dir === 5) unknown += d;
    if (dir === 5 && changes.at(-1)?.dir !== 5) crossover++;
    const last = changes.at(-1);
    if (last?.line !== line || last.dir !== dir) {
      changes.push({ m: Math.round(length), line, dir });
      if (
        last &&
        [last.line, line].sort().join("/") === "동해선/중앙선" &&
        dist(p, moryang) < 1000
      )
        junction = Math.round(length);
    }
    length += d;
  }
  const checks = [];
  const reverse = r.list[0].name === "부전";
  if (
    junction !== null &&
    [r.list[0].name, r.list.at(-1).name].sort().join("/") === "부전/청량리"
  ) {
    for (const [name, km] of reverse
      ? [...corridorChecks].reverse()
      : corridorChecks) {
      const reference = Math.round((reverse ? 433.1 - km : km) * 1000);
      const measured =
        name === "모량신호장"
          ? junction
          : r.list.find((t) => t.name === name)?.s;
      checks.push({
        name,
        reference_m: reference,
        route_m: measured ?? null,
        delta_m: measured == null ? null : measured - reference,
      });
    }
  }
  return {
    simulation21,
    constructionWays: [
      ...new Set(r.seq.map((e) => e[2].construction).filter(Boolean)),
    ],
    ordered: names,
    junction_m: junction,
    opposing_m: Math.round(conflict),
    unspecified_m: Math.round(unknown),
    crossovers: crossover,
    checks,
    changes,
  };
}

function pairedAudit21(r) {
  if (!r.request || !r.audit || r.pins?.length) return null;
  if (r.paired21) return r.paired21;
  const { start, end, prefer } = r.request;
  const order = Array.isArray(prefer) ? [...prefer].reverse() : prefer;
  let rev = search(end, start, order);
  if (rev.length && r.request.keep29)
    rev = (r.request.paired30 ? paired30 : through29)(end, start, order).seq;
  const reverse = new Map(rev.map(([a, b]) => [b, a]));
  const shared = [],
    directions21 = [];
  let m = 0,
    previous = false;
  for (const [a, b, w, d, dir] of r.seq) {
    const common = reverse.get(a) === b;
    if (common) {
      if (!previous) shared.push({ from: m, length: 0 });
      shared.at(-1).length += d;
    }
    const side = !dir ? side21(a, b, w) : 0;
    directions21.push([
      m.toFixed(2),
      (m + d).toFixed(2),
      dir,
      side,
      rev.length ? +common : "",
      w.construction ?? "",
    ]);
    previous = common;
    m += d;
  }
  return (r.paired21 = {
    shared,
    directions21,
    available: !!rev.length,
    reverseConstruction: [
      ...new Set(rev.map((e) => e[2].construction).filter(Boolean)),
    ],
  });
}
