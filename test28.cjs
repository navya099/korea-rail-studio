// Local regression: no VWorld requests, external datasets, or browser required.
const assert = require("node:assert/strict"),
  fs = require("node:fs");
const code =
  fs.readFileSync("imagery.js", "utf8").split("function tile24")[0] +
  ["geometry", "tiles28", "trace28", "design26"]
    .map((f) => fs.readFileSync(f + ".js", "utf8"))
    .join("\n");
const {
  solve28,
  targets28,
  plan28,
  loader28,
  batch28,
  archive28,
  parseTrace26,
} = Function(
  "clamp",
  code +
    "\nreturn {solve28,targets28,plan28,loader28,batch28,archive28,parseTrace26}",
)((x, a, b) => Math.min(b, Math.max(a, x)));
const point = (d) => ({
  prior: 0,
  scores: Array.from({ length: 17 }, (_, i) => (i === 8 + d ? 9 : 0)),
});
const chain = [
  point(3),
  point(3),
  point(-7),
  point(3),
  point(3),
  null,
  point(-3),
];
solve28(chain);
assert(chain[2].d > 0 && chain[6].d < 0);
const r = {
  list: [{ name: "A" }, { name: "B" }],
  path: [0, 1, 2, 3].map((i) => ({
    p: [129, 35 + i * 0.001],
    w: [0, i === 0 ? 1 : 0],
  })),
  block25: [true, false, false, false],
  fused20: Array(4).fill({ offset: 0 }),
};
const plan = plan28(r, 19, 25);
assert(plan.size > plan28(r, 19, 25, false).size);
assert(plan.size < plan28(r, 19, 100).size);
const hits = [3, 2, 3, 5].map((support) => ({ d: 0.6, spread: 0.2, support }));
assert.deepEqual(targets28(r, hits).map(Boolean), [false, false, true, true]);
const data = {
  from: "A",
  to: "B",
  coordinates: r.path.map((o) => o.p.map((x) => Math.round(x * 1e7))),
  report: { engine: 28, z: 19, from_m: 0, to_m: 75 },
  observations: hits.map((h, i) => ({
    ...h,
    distance_m: i * 25,
    level: 19,
    image_right_m: h.d,
    strength: 7,
  })),
};
assert.equal(parseTrace26(r, data).report.accepted, 2);
data.coordinates[1][1]++;
assert.throws(() => parseTrace26(r, data), /좌표/);
async function test() {
  await assert.rejects(archive28([{ name: "19.zip.002" }], 19), /누락/);
  const cache = new Set();
  let downloads = 0;
  global.fetch = async (url) => {
    const [path, query] = url.split("?");
    if (query && !cache.has(path)) return new Response(null, { status: 204 });
    if (!query) {
      downloads++;
      cache.add(path);
    }
    return new Response("test", {
      headers: { "X-Tile-Cache": query ? "hit" : "saved" },
    });
  };
  const set = new Map([...plan].slice(0, 3)),
    controller = new AbortController(),
    load = loader28(true, false, null);
  const scan = () =>
    batch28(
      set,
      loader28(true, false, null, true),
      new AbortController().signal,
      () => {},
    );
  assert.equal((await scan()).missing, 3);
  assert.equal(downloads, 0);
  await assert.rejects(
    batch28(set, load, controller.signal, () => controller.abort()),
    { name: "AbortError" },
  );
  assert.equal(downloads, 1);
  const stats = await batch28(
    set,
    load,
    new AbortController().signal,
    () => {},
  );
  assert.deepEqual(stats, { hit: 1, saved: 2 });
  assert.equal((await scan()).hit, 3);
  assert.equal(downloads, 3);
  console.log("v0.28 coverage, resume, DP, protection and replay OK");
}
test().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
