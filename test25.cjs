"use strict";
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const { pair25, accept25, apply25 } = eval(
  fs.readFileSync("geometry.js", "utf8") +
    "\n" +
    fs.readFileSync("trace25.js", "utf8") +
    "\n({pair25,accept25,apply25})",
);
assert.equal(
  pair25(() => 125),
  null,
);
assert.equal(
  pair25((k, x) => (Math.abs(x) < 0.22 ? 50 : 120)),
  null,
);
for (const sign of [-1, 1]) {
  const hit = pair25(
    (k, x) =>
      128 +
      sign * 60 * Math.exp(-(((Math.abs(x - sign * 0.6) - 0.72) / 0.2) ** 2)),
  );
  assert(Math.abs(hit.d - sign * 0.6) < 0.01);
  assert.deepEqual(accept25([hit, hit, null, hit, hit]), [0, 0, 0, 0, 0]);
  const n = 160,
    zero = Array(n).fill(0),
    north = zero.map((_, i) => 25 * i);
  const offsets = accept25(
    zero.map((_, i) => (i >= 50 && i < 90 ? { ...hit, prior: 0 } : null)),
  );
  const rows = north.map((y23) => ({
    pitch: 0,
    x23: 0,
    y23,
    cross: 0,
    error: 0,
    yaw: 0,
    radius: 0,
  }));
  const r = {
    block25: zero.map((_, i) => i < 50 || i >= 90),
    trace25: { offsets, report: {}, hits: zero.map(() => hit) },
  };
  assert(apply25(rows, r, zero, north, zero, zero, zero));
  assert(Math.abs(rows[70].cross - sign * 0.45) < 0.04);
  assert(Math.abs(rows.at(-1).cross) < 0.01);
  console.log(r.trace25.report);
}
