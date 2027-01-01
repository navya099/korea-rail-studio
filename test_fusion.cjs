const fs = require("fs"),
  assert = require("node:assert/strict");
const dx = (a, b) => b[0] - a[0],
  dy = (a, b) => b[1] - a[1],
  lines = ["동해선"];
const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
eval(
  fs.readFileSync("geometry.js", "utf8") +
    "\n" +
    fs.readFileSync("fusion.js", "utf8") +
    "\n(" +
    test.toString() +
    ")()",
);
function test() {
  let sample = [
    { a: [1, -15], len: 30, ux: 0, uy: 1, name: "동해남부선", kind: 2 },
  ];
  refs20 = () => sample;
  const o = { angle: 0, w: [0], p: [0, 0] },
    r = { path: Array(15).fill(o) };
  const auto = () => fusion20(r, [], []);
  assert.equal(auto()[7].kind, 2);
  assert.equal(fusion20(r, [], { 7: true })[7].kind, -1);
  assert.equal(fusion20(r, { 8: true }, [])[7].kind, -1);
  r.sourceRules = [{ from: 0, to: 375, kind: 5 }];
  assert(auto().every((t) => !t.offset));
  r.sourceRules = [];
  for (const patch of [
    { name: "경부선" },
    { a: [3, -15] },
    { ux: 1, uy: 0 },
    { kind: 3 },
  ]) {
    delete r.matches20;
    sample = [
      { ...sample[0], name: "동해선", a: [1, -15], ux: 0, uy: 1, ...patch },
    ];
    assert(auto().every((t) => !t.offset));
  }
  r.sourceRules = validate20([{ from: 0, to: 375, kind: 3 }], 15);
  assert.equal(auto()[7].kind, 3);
  assert.throws(() => validate20([...r.sourceRules, ...r.sourceRules], 15));
  assert.throws(() => validate20([{ from: 0, to: 40, kind: 1 }], 15));
  console.log("OK");
}
