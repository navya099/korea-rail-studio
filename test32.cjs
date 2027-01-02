// Exercise the exported radius solver with a smooth displacement, a
// competing track and no actual satellite tiles in the repository.
const assert = require("node:assert/strict"),
  fs = require("node:fs");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const dx = () => 0,
  dy = () => 25;
eval(
  ["geometry", "switches27", "path32"]
    .map((name) => fs.readFileSync(name + ".js", "utf8"))
    .join("\n") +
    "\n(" +
    test.toString() +
    ")()",
);
function test() {
  const n = 120,
    indices = Array.from({ length: n }, (_, i) => i),
    zeros = indices.map(() => 0);
  const samples = indices.slice(15, 105).map((i) => {
    const v = 9 * Math.sin((Math.PI * (i - 15)) / 89) ** 4;
    return [
      i,
      [
        [v, 20],
        [v + 4.2, 25],
      ],
    ];
  });
  const path = indices.map(() => ({ p: [129, 36], w: [0, 0] }));
  const r = {
    path,
    trace25: { samples29: samples, offsets: zeros, hits: zeros },
  };
  const rows = indices.map((i) => ({
    x23: 0,
    y23: i * 25,
    yaw: 0,
    pitch: 0,
    radius: 0,
    cross: 0,
    error: 0,
  }));
  const solve = () =>
    rebuild32(
      r,
      rows,
      zeros,
      indices.map((i) => 25 * i),
      zeros,
      zeros,
      zeros,
    );
  const straight = rows.map((p) => ({ ...p }));
  solve();
  assert(r.path32.stats.applied);
  assert(r.path32.stats.final.rms < 0.25);
  assert(Math.abs(rows[60].cross - 9) < 0.3);
  assert(rows.every((p) => !p.radius || Math.abs(p.radius) >= 300));
  const files = {};
  report32(r, rows, (name, s) => (files[name] = s));
  assert.equal(files["reconstruction32.csv"].split("\r\n").length, 121);
  const mask = zeros.slice();
  mask[60] = 1;
  assert.equal(paths32(samples, mask)[60], null);
  assert(
    !paths32(
      samples.map(([i, p]) => [i, [p[1]]]),
      zeros,
    ).some(Boolean),
  );
  assert(!paths32(samples.slice(0, 5), zeros).some(Boolean));
  // A fine observation beyond a chain must terminate the taper.
  rows.splice(0, n, ...straight);
  r.trace25.samples29 = samples.slice(0, 50);
  r.trace25.offsets = zeros.slice();
  r.trace25.hits = zeros.slice();
  r.trace25.offsets[70] = -0.6;
  r.trace25.hits[70] = { d: -0.6 };
  solve();
  assert.equal(r.path32.active[70], 0);
  assert.equal(r.path32.references[70], -0.6);
  assert.equal(r.path32.active[71], 0);
  r.sourceRules = [{ from: 25 * 45, to: 25 * 51 }];
  solve();
  assert(r.path32.blocked[48]);
  assert.equal(r.path32.active[48], 0);
  r.edits = [{}];
  solve();
  assert(!r.path32);
  delete r.edits;
  delete r.trace25;
  solve();
  assert(!r.path32);
  console.log("32 reconstruction OK");
}
