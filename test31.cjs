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
  [
    "engine",
    "geometry",
    "design26",
    "layout",
    "turnout",
    "graph30",
    "station",
    "platform31",
  ]
    .map((n) =>
      fs
        .readFileSync(n + ".js", "utf8")
        .replace(/@@(ALIGNMENT|PLATFORMS)/g, ""),
    )
    .join("\n") +
    "\n(" +
    test.toString() +
    ")()",
);
function test() {
  const a = groups.get("부전 · 동해선"),
    b = groups.get("강릉 · 경강선"),
    l = lines.indexOf("동해선");
  const r = paired30(a, b, l);
  platformDB = JSON.parse(zlib.gunzipSync(fs.readFileSync("platforms.gz")));
  const layout = buildLayout(r, 65, true);
  layout.width = 65;
  fitPlatforms(r, layout);
  const padsAt = (m) => layout.blocks[m / 25].pads;
  assert.deepEqual(
    [250, 306775, 319625].map((m) => padsAt(m).length),
    [5, 1, 2],
  );
  assert.deepEqual(
    padsAt(319625).map((p) => p.ref),
    ["4;3", "2;1"],
  );
  assert.equal(padsAt(319625)[1].side, -1);
  assert.equal(padsAt(306775)[0].side, 1);
  assert.equal(
    layout.stations[r.list.findIndex((s) => s.name === "동해")].count,
    2,
  );
  for (let m = 175; m <= 325; m += 25) {
    const edge = (d) => padsAt(d).find((p) => p.id === 165267653);
    assert(Math.abs(edge(m).d - edge(m + 25).b) < 0.05);
  }
  // A short diagonal crossing the common boundary prevents a merge.
  const half = { j: 1, source: "polygon", s: 0, end: 25, roof: true };
  const candidate = {
    pads: [
      { ...half, id: 1, L: true, a: 2, b: 5, c: 2, d: 5 },
      { ...half, id: 2, R: true, a: 5, b: 8, c: 5, d: 8 },
    ],
    parts: [{ s: 5, end: 8, x: 0, y: 10 }],
    joins: [],
    tracks: [],
  };
  refinePlatforms31({}, { blocks: [candidate] });
  assert.equal(candidate.pads.length, 2);
  candidate.parts = [];
  refinePlatforms31({}, { blocks: [candidate] });
  assert.equal(candidate.pads.length, 1);
  const pad = padsAt(250).find((p) => p.side);
  assert.equal(clearance31(pad, [{ s: 253, end: 255, x: -10, y: 12 }]), 0);
  assert.equal(clearance31(pad, [{ s: 300, end: 310, x: 4, y: 4 }]), 1.65);
  const bands = bands31((k, x) => (x >= 3 && x <= 8 ? 205 : 44));
  assert.deepEqual(bands, [[2.75, 8.25]]);
  assert.throws(() =>
    validate31(r, [
      [0, bands],
      [0, bands],
    ]),
  );
  assert.throws(() => validate31(r, [[0, [[1, Infinity]]]]));
  r.trace25 = {
    platforms31: validate31(r, [
      [0, bands],
      [1, bands],
    ]),
  };
  fitPlatforms(r, layout);
  assert(padsAt(250).find((p) => p.side).inset31 > 0.5);
  assert(!padsAt(300).some((p) => p.inset31));
  console.log("31 station layout OK");
}
