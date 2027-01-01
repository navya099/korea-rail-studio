// Independent checkpoints generated with EPSG:5179 (PROJ, always_xy).
const assert = require("node:assert/strict");
const source = require("node:fs").readFileSync("imagery.js", "utf8");
const api = Function(
  source.split("const imagery24 =")[0] +
    "\nreturn {from5179_24, world24, tile24, locate24};",
)();
for (const [x, y, lon, lat] of [
  [1141995.1255563179, 1686506.9634390923, 129.0591311, 35.1638095],
  [1123318.8602911783, 1974294.7390000303, 128.9, 37.76],
  [953184.3422121647, 1950205.443459767, 126.97, 37.55],
]) {
  const [a, b] = api.from5179_24(x, y);
  assert(Math.abs(a - lon) < 1e-7 && Math.abs(b - lat) < 1e-7);
}
assert.deepEqual(
  api.world24([129.059, 35.164], 19).map((v) => Math.floor(v / 256)),
  [450099, 207377],
);
assert.equal(
  api.tile24("Satellite", 19, 450099, 207377),
  "https://xdworld.vworld.kr/2d/Satellite/service/19/450099/207377.jpeg",
);
assert.throws(() => api.tile24("Satellite", 18, -1, 1));
assert.throws(() => api.locate24(new ArrayBuffer(100), 256, 256));
console.log("XYZ and EPSG:5179 checkpoints OK");
