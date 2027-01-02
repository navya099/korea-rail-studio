// Read the same public network and alignment as the Windows build.
// The synthetic image tracks below require no local tile cache.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  zlib = require("node:zlib");
const dataset = JSON.parse(zlib.gunzipSync(fs.readFileSync("network.gz"))),
  directions = require("./directions.json");
const fflate = {
  strFromU8: (b) => b.toString(),
  gunzipSync: () => zlib.gunzipSync(fs.readFileSync("alignment.gz")),
};
eval(
  ["engine", "geometry", "design26", "layout", "turnout", "graph30"]
    .map((n) => fs.readFileSync(n + ".js", "utf8").replace("@@ALIGNMENT", ""))
    .join("\n") +
    "\n(" +
    test.toString() +
    ")()",
);
function test() {
  const a = groups.get("부전 · 동해선"),
    b = groups.get("강릉 · 경강선"),
    l = lines.indexOf("동해선");
  const r = paired30(a, b, l),
    old = through29(a, b, l);
  const left = (t) =>
    t.seq.reduce(
      (s, [a, b, w, d, dir]) => s + (!dir && side21(a, b, w) < 0 ? d : 0),
      0,
    );
  assert.equal(r.audit.separated30.length, 3);
  assert(left(old) - left(r) > 1600);
  assert.deepEqual(
    r.list.map((t) => t.name),
    old.list.map((t) => t.name),
  );
  assert.equal(r.audit.opposing_m, 0);
  assert.equal(r.audit.crossovers, 1);
  assert(r.seq.every((e, i) => !i || e[0] === r.seq[i - 1][1]));
  const shared = (t) =>
    pairedAudit21(t).shared.reduce((s, x) => s + x.length, 0);
  assert(shared(old) - shared(r) > 2400);
  const layout = buildLayout(r, 25, true);
  const restored = layout.turnouts.find((t) => t.id === 11966);
  assert(restored && Number.isFinite(restored.frog) && restored.frog > 0);
  assert(layout.turnouts.every((t) => railDB.degree[t.id] === 3));
  assert.deepEqual(
    [50, 306475, 319275].map((m) => section30(layout, m / 25).length),
    [6, 5, 8],
  );
  const path = Array.from({ length: 16 }, () => ({ w: [0, 0] }));
  const strip = (id, start, ds) =>
    ds.map((d, j) => ({ i: start + j, d, id, strength: 8, role: "unmapped" }));
  const points = [
    ...strip(1, 0, [0, 0, 0, 0, 0, 0, 0]),
    ...strip(2, 3, [3, 4, 5]),
    ...strip(3, 8, [0, 0, 0]),
  ];
  const g = graph30({ path }, { points });
  assert.equal(g.links.filter((e) => e.kind === "gap").length, 1);
  assert.equal(g.links.filter((e) => e.kind === "branch").length, 1);
  path[7].w[1] = 1;
  assert(!graph30({ path }, { points }).links.some((e) => e.kind === "gap"));
  console.log(
    "Paired routing, junction preservation, section counts and image graph passed.",
  );
}
