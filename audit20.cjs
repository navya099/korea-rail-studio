// Run in a checkout containing the engine version under test.
const fs = require("fs"),
  assert = require("node:assert/strict");
const dataset = JSON.parse(
  require("zlib").gunzipSync(fs.readFileSync("network.gz")),
);
const directions = require("./directions.json");
eval(fs.readFileSync("engine.js", "utf8") + "\n(" + inspect.toString() + ")()");
function inspect() {
  simulation21 = process.argv.includes("--simulation");
  const start = groups.get("청량리 · 중앙선"),
    end = groups.get("부전 · 동해선");
  const via = ["중앙선", "동해선"].map((n) => lines.indexOf(n));
  const reverse = route(end, start, [...via].reverse()),
    r = route(start, end, via);
  const opposing = new Map(reverse.seq.map(([a, b]) => [b, a]));
  const shared = [],
    crossovers = [];
  let distance = 0,
    lastShared = false,
    previous,
    wrong = 0;
  const seen = new Set();
  for (const [a, b, w, d, dir] of r.seq) {
    if (previous) assert.equal(a, previous);
    assert(!seen.has(a));
    seen.add(a);
    previous = b;
    if (dir < 0) wrong += d;
    const common = opposing.get(a) === b;
    if (common) {
      if (!lastShared) shared.push({ from_m: distance, length_m: 0 });
      shared.at(-1).length_m += d;
    }
    if (dir === 5)
      crossovers.push({
        from_m: distance,
        to_m: distance + d,
        lon: a[0],
        lat: a[1],
      });
    lastShared = common;
    distance += d;
  }
  assert(!seen.has(previous));
  console.log(
    JSON.stringify(
      {
        simulation21,
        forwardConstruction: r.audit.constructionWays,
        reverseConstruction: reverse.audit.constructionWays,
        forward_m: distance,
        reverse_m: reverse.len,
        edges: r.seq.length,
        opposing_m: wrong,
        reverse_opposing_m: reverse.audit.opposing_m,
        shared,
        crossovers,
      },
      (k, v) => (typeof v === "number" && k.endsWith("_m") ? +v.toFixed(2) : v),
      2,
    ),
  );
}
