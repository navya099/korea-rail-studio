"use strict";
const cm = (x) => Math.round(x * 100) / 100;
const assert = require("node:assert/strict"),
  fs = require("node:fs");
const dx = (p, q) => q[0] - p[0],
  dy = (p, q) => q[1] - p[1];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const { design26, parallel26, parseTrace26, ballast26 } = eval(
  ["geometry", "trace25", "design26"]
    .map((name) => fs.readFileSync(name + ".js", "utf8"))
    .join("\n") + "\n({design26,parallel26,parseTrace26,ballast26})",
);
const line = (k) => {
  const n = 1201,
    seq = [];
  let a = [0, 0],
    yaw = 0;
  for (let i = 0; i < n - 1; i++) {
    let turn = i >= 300 && i < 900 ? 5 * k : 0;
    let b = [
      a[0] + 5 * Math.sin(yaw + turn / 2),
      a[1] + 5 * Math.cos(yaw + turn / 2),
    ];
    seq.push([a, b, null, 5]);
    a = b;
    yaw += turn;
  }
  return design26({ seq, path: Array(241).fill(null) }, Array(241).fill(120));
};
assert.equal(line(0).segments.length, 1);
for (const k of [-0.001, 0.001]) {
  const model = line(k);
  assert.equal(model.stats.samples_5m, 1201);
  assert(Math.abs(model.elements[120].k - k) < 0.00002);
  assert.equal(model.elements[10].k, 0);
  assert(model.elements.some((e) => e.transition));
}
const r = {
  path: Array(12).fill(0),
  list: [{ name: "A" }, { name: "B" }],
  block25: Array(12).fill(false),
  fused20: Array(12).fill({ offset: 0 }),
};
const data = {
  from: "A",
  to: "B",
  report: { z: 18, from_m: 0, to_m: 275 },
  observations: r.path.map((_, i) => ({
    distance_m: 25 * i,
    image_right_m: 0.6,
    strength: 10,
    target_right_m: 700,
  })),
};
assert.equal(parseTrace26(r, data).report.accepted, 8);
assert.throws(() => parseTrace26(r, { ...data, to: "C" }));
assert.throws(() =>
  parseTrace26(r, {
    ...data,
    observations: Array(6).fill(data.observations[0]),
  }),
);
r.block25.fill(true);
assert.throws(() => parseTrace26(r, data));
assert.equal(
  ballast26(() => 45, 0),
  null,
);
const blocks = [4, 4, 4, 3.38, 4, 4, 4, 4].map((x, i, a) => ({
  joins: [],
  parts: [
    {
      chain: 1,
      row: [1, 0, "", ""],
      s: 25 * i,
      end: 25 * (i + 1),
      x,
      y: a[i + 1] ?? 4,
    },
  ],
}));
const joined = structuredClone(blocks);
joined[3].joins = [{}];
assert.equal(parallel26(joined, []).length, 0);
assert(parallel26(blocks, []).length > 0);
assert.equal(blocks[3].parts[0].x, blocks[2].parts[0].y);
console.log("v0.26 survey, trace validation and track continuity OK");
