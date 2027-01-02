// Regression against the actual Bujeon diamond in the bundled OSM extract.
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const dataset = JSON.parse(
  require("node:zlib").gunzipSync(fs.readFileSync("network.gz")),
);
const directions = require("./directions.json");
const mapLayers = () => {},
  elevation = () => 5;
eval(
  ["engine", "geometry", "design26", "switches27"]
    .map((n) => fs.readFileSync(n + ".js", "utf8"))
    .join("\n") +
    "\n(" +
    test.toString() +
    ")()",
);
function test() {
  const a = groups.get("부전 · 동해선"),
    b = groups.get("강릉 · 경강선");
  const seq = search(a, b, lines.indexOf("동해선"));
  const index = seq.findIndex((e) => e[4] === 5);
  assert(index > 0);
  const node = points.indexOf(seq[index][1]);
  assert(diamond27(node));
  assert.equal(seq[index][2], seq[index + 1][2]);
  const r = route(a, b, -1, seq.slice(0, 35));
  const g = routeGeometry(r, { speed: 80, cant: true });
  const t = r.switches27[0];
  assert.equal(t.kind, "SCO");
  assert(Math.abs(t.start - 207.81) < 0.1 && Math.abs(t.end - 267.87) < 0.1);
  assert(t.applied);
  const output = report27(r, g.rows)
    .split("\r\n")
    .slice(1)
    .map((l) => l.split(","));
  const mid = output.find((row) => +row[0] === 475);
  assert(Math.abs(+mid[5]) < 0.8, mid.join(","));
  assert(
    output
      .filter((row) => +row[0] >= 450 && +row[0] <= 525)
      .every((row) => +row[7] === 0),
  );
  assert(g.rows.every((p) => !p.radius || Math.abs(p.radius) >= 100));
  const view = preview27(r, g.rows);
  assert(Math.abs(dist(view[9][0], r.path[9].p) - g.rows[9].error) < 0.001);
  const saved = graph[node];
  // Isolate the four legs: crossing the diamond is legal, changing
  // diagonals in the middle is not.
  const legs = saved.map(([id]) => [id, graph[id]]);
  const one = (id) => ({ ids: new Set([id]) });
  for (const [id, edges] of legs)
    graph[id] = edges.filter((e) => e[0] === node);
  const entry = points.indexOf(seq[index][0]);
  const dest = points.indexOf(seq[index + 1][1]);
  assert.equal(search(one(entry), one(dest), -1).length, 2);
  for (const [id] of legs)
    if (id !== entry && id !== dest)
      assert.equal(search(one(entry), one(id), -1).length, 0);
  for (const [id, edges] of legs) graph[id] = edges;
  graph[node] = saved.slice(1);
  assert(!diamond27(node));
  graph[node] = saved;
  console.log("Bujeon SCO", mid);
}
