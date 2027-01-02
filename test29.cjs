const fs = require("fs"),
  assert = require("node:assert/strict");
const dataset = JSON.parse(
  require("zlib").gunzipSync(fs.readFileSync("network.gz")),
);
const directions = require("./directions.json");
eval(
  ["engine", "geometry", "layout", "multi29", "tiles28"]
    .map((n) => fs.readFileSync(n + ".js", "utf8"))
    .join("\n") +
    "\n(" +
    test.toString() +
    ")()",
);
async function test() {
  const a = groups.get("부전 · 동해선"),
    b = groups.get("강릉 · 경강선"),
    l = lines.indexOf("동해선");
  const old = route(a, b, l),
    r = through29(a, b, l);
  assert.equal(old.audit.crossovers, 2);
  assert.equal(r.audit.crossovers, 1);
  assert.equal(r.audit.opposing_m, 0);
  assert.deepEqual(r.audit.replaced29, [337085]);
  assert.deepEqual(
    r.list.map((t) => t.name),
    old.list.map((t) => t.name),
  );
  const axes = [-4.2, 0, 4.8];
  const peaks = peaks29((k, d) =>
    axes.some((x) => Math.abs(Math.abs(d - x) - 0.72) < 0.058) ? 30 : 130,
  );
  assert.deepEqual(
    peaks.map((p) => p[0]),
    axes,
  );
  assert.equal(peaks29(() => NaN).length, 0);
  const samples = [0, 1, 2, 4, 5, 6].map((i) => [i, peaks]);
  const chains = chains29(samples);
  assert.equal(chains.length, 6);
  assert(chains.every((t) => t.length === 3));
  assert.throws(() =>
    attach29(r, {}, [
      [
        0,
        [
          [0, 10],
          [0.3, 8],
        ],
      ],
    ]),
  );
  const path = Array.from({ length: 9 }, () => ({ w: [0, 0] })),
    blocks = Array.from({ length: 19 }, (_, i) => ({
      joins: [],
      parts: [{ chain: 1, s: i * 25, end: i * 25 + 25, x: 4.3, y: 4.3 }],
    }));
  const track = {
    path,
    layout: { blocks },
    list: [],
    block25: Array(9).fill(false),
  };
  track.trace25 = attach29(
    track,
    { report: { engine: 28, z: 19 } },
    path.map((_, i) => [i, peaks]),
  );
  assert(restore29(track, blocks, 25).length > 0);
  assert(blocks[14].parts[0].x > 4.3);
  assert.equal(blocks[14].parts[0].x, blocks[13].parts[0].y);
  track.block25.fill(true);
  assert.equal(restore29(track, blocks, 25).length, 0);
  await assert.rejects(archive28([{ name: "19.z01" }], 19), /zip/);
  console.log(
    "v0.29 route continuity, paired tracks, missing tiles, protection and split ZIP passed",
  );
}
