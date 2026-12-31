const [points, lines, ways, stations, houses] = dataset;
const graph = points.map(() => []),
  groups = new Map();
const dx = (a, b) =>
    (b[0] - a[0]) * 111320 * Math.cos(((a[1] + b[1]) * Math.PI) / 360),
  dy = (a, b) => (b[1] - a[1]) * 111132;
const dist = (a, b) => Math.hypot(dx(a, b), dy(a, b));
for (const w of ways) {
  let prev;
  for (const id of w[3]) {
    if (prev != null) {
      const d = dist(points[prev], points[id]);
      graph[id].push([prev, d, w]);
      graph[prev].push([id, d, w]);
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
function search(start, end, prefer) {
  const q = [],
    cost = new Float64Array(points.length).fill(Infinity),
    back = [];
  function push(id, c) {
    let i = q.length;
    while (i && q[(i - 1) >> 1][0] > c) {
      q[i] = q[(i - 1) >> 1];
      i = (i - 1) >> 1;
    }
    q[i] = [c, id];
    cost[id] = c;
  }
  for (const id of start.ids) push(id, 0);
  while (q.length) {
    const [c, id] = q[0],
      last = q.pop();
    if (q.length) {
      let i = 0;
      while (2 * i + 1 < q.length) {
        let j = i * 2 + 1;
        if (j + 1 < q.length && q[j + 1][0] < q[j][0]) j++;
        if (q[j][0] >= last[0]) break;
        q[i] = q[j];
        i = j;
      }
      q[i] = last;
    }
    if (cost[id] < c) continue;
    if (end.ids.has(id)) {
      let seq = [],
        v = id;
      while (back[v]) {
        const [u, w, d] = back[v];
        seq.push([points[u], points[v], w, d]);
        v = u;
      }
      return seq.reverse();
    }
    for (const [v, d, w] of graph[id]) {
      if (start.virtual && end.virtual && start.l === end.l && w[0] !== start.l)
        continue;
      const n =
        c +
        d *
          (prefer < 0 || w[0] === prefer
            ? 1
            : lines[w[0]].startsWith("미분류")
              ? 1.3
              : 4);
      if (n < cost[v]) {
        back[v] = [id, w, d];
        push(v, n);
      }
    }
  }
  return [];
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function route(start, end, prefer, fixed) {
  const seq = fixed ?? search(start, end, prefer);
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
    if (!graph[id].some((e) => e[2][0] === o.w[0]) && dist(o.p, p) > 22)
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
  return { seq, path, list, buildings, nearest, len: Math.round(len) };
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
    if (d > best[2]) best = [a, b, d];
  }
  return best;
}
