"use strict";
// Run with Node, no data pack or map services required.
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const { restore21, fit23, integrateBlock, tunnelPairs23 } = eval(
  fs.readFileSync("geometry.js", "utf8") +
    "\n" +
    fs.readFileSync("layout.js", "utf8") +
    "\n({restore21,fit23,integrateBlock,tunnelPairs23})",
);
const blocks = () =>
  [
    4.6, 4, 3.2, 2.4, 1.6, 0.8, 0, -0.8, -1.6, -0.8, 0, 0.8, 1.6, 2.4, 3.2, 4,
    4.6,
  ].flatMap((x, i, a) =>
    i
      ? [
          {
            joins: [],
            parts: [
              {
                x: a[i - 1],
                y: x,
                s: (i - 1) * 25,
                end: i * 25,
                chain: 1,
                row: [123, 1],
              },
            ],
          },
        ]
      : [],
  );
let test = blocks();
assert(tunnelPairs23(test).length);
assert(test.every((b) => b.parts[0].x >= 4));
test = blocks();
test[8].joins.push({ id: 5 });
assert.equal(tunnelPairs23(test).length, 0);
test = blocks();
for (const b of test) b.parts[0].row[1] = 0;
assert.equal(tunnelPairs23(test).length, 0);

// Short reverse curves separated by less than the two filter margins.
// A lost turn would amplify into a large miss on the long tangent.
let x = 0,
  y = 0,
  yaw = 0;
const E = [],
  N = [],
  T = [],
  rows = [];
for (let i = 0; i < 2000; i++) {
  const radius =
    { 5: 240, 6: 280, 7: 310, 11: -220, 12: -260, 13: -300 }[i] || 0;
  E.push(x);
  N.push(y);
  T.push(yaw);
  rows.push({ radius, yaw, pitch: 0 });
  const [u, v, d] = integrateBlock(yaw, radius, 0);
  x += u;
  y += v;
  yaw += d;
}
restore21(rows, E, N, T);
assert(Math.abs(rows.at(-1).yaw - yaw) < 1e-5);
const before = rows.reduce((s, p) => s + p.error ** 2, 0);
fit23(rows, E, N, T, [], []);
assert(rows.reduce((s, p) => s + p.error ** 2, 0) <= before + 1e-6);
x = y = yaw = 0;
rows.forEach((p, i) => {
  assert(Math.abs(p.error - Math.hypot(x - E[i], y - N[i])) < 1e-7);
  const [u, v, d] = integrateBlock(yaw, p.radius, p.pitch);
  x += u;
  y += v;
  yaw += d;
});
console.log("Overlapping curves and tunnel alignment OK");
