// Offline regression tests for the actual bundled algorithms.
const fs = require("fs"),
  assert = require("node:assert/strict");
const dataset = JSON.parse(
  require("zlib").gunzipSync(fs.readFileSync("network.gz")),
);
const directions = require("./directions.json");
const source = ["engine", "geometry"]
  .map((name) => fs.readFileSync(name + ".js", "utf8"))
  .join("\n");
eval(source + "\n(" + test.toString() + ")()");
function test() {
  const first = groups.get("청량리 · 중앙선"),
    last = groups.get("부전 · 동해선");
  for (const reverse of [false, true]) {
    const names = reverse ? ["동해선", "중앙선"] : ["중앙선", "동해선"];
    const routeData = route(
      reverse ? last : first,
      reverse ? first : last,
      names.map((n) => lines.indexOf(n)),
    );
    const { checks, opposing_m, junction_m } = routeData.audit;
    assert.equal(opposing_m, 0);
    assert.equal(checks.length, 9);
    assert(
      checks.every((t) => t.delta_m !== null && Math.abs(t.delta_m) < 600),
    );
    assert(Math.abs(junction_m - (reverse ? 110100 : 323000)) < 600);
    for (let i = 1; i < routeData.seq.length; i++) {
      const [a, b] = routeData.seq[i - 1],
        [p, q] = routeData.seq[i];
      assert.equal(b, p);
      assert.notEqual(a, q);
      assert(
        Math.abs(
          wrapAngle(
            Math.atan2(dx(a, b), dy(a, b)) - Math.atan2(dx(p, q), dy(p, q)),
          ),
        ) <=
          Math.PI / 3,
      );
    }
  }
  const idx = Array.from({ length: 30 }, (_, i) => i);
  const noise = idx.map((i) => 0.05 * Math.sin(i)),
    along = idx.map((i) => i * 25);
  assert(
    straightHeadings(
      noise,
      along,
      idx.map(() => 0),
    ).filter(Number.isFinite).length >= 24,
  );
  const x = along.map((s) => 2000 * (1 - Math.cos(s / 2000))),
    y = along.map((s) => 2000 * Math.sin(s / 2000));
  assert(
    !straightHeadings(
      x,
      y,
      idx.map(() => 0),
    ).some(Number.isFinite),
  );
  // Three ordered legs, a tempting shortcut, and a physically impossible reversal.
  const offset = points.length;
  for (const x of [0, 1, 2, 3, 1.5]) {
    points.push([127 + x / 1000, 37]);
    graph.push([]);
  }
  const edge = (a, b, l) => graph[offset + a].push([offset + b, 90, [l], 0]);
  edge(0, 1, 0);
  edge(1, 2, 1);
  edge(2, 3, 2);
  edge(0, 3, 2);
  edge(2, 4, 2);
  const path = (to, order) =>
    search({ ids: [offset] }, { ids: new Set([offset + to]) }, order);
  assert.deepEqual(
    path(3, [0, 1, 2]).map((e) => e[2][0]),
    [0, 1, 2],
  );
  assert.equal(path(3, [0, 2, 1]).length, 0);
  assert.equal(path(4, [0, 1, 2]).length, 0);
  const pinned = (pins) =>
    search({ ids: [offset] }, { ids: new Set([offset + 3]) }, -1, null, pins);
  const firstEdge = [offset, offset + 1],
    secondEdge = [offset + 1, offset + 2];
  assert.equal(pinned([]).length, 1);
  assert.equal(pinned([firstEdge, secondEdge]).length, 3);
  assert.equal(pinned([secondEdge, firstEdge]).length, 0);
  assert.equal(pinned([[offset + 2, offset + 1]]).length, 0);
  console.log("OK");
}
