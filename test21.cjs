// Test the production functions, including both simulated and strict graphs.
const assert = require("node:assert/strict"),
  fs = require("fs");
const dataset = JSON.parse(
  require("zlib").gunzipSync(fs.readFileSync("network.gz")),
);
const directions = require("./directions.json");
eval(
  ["engine", "geometry"]
    .map((k) => fs.readFileSync(k + ".js", "utf8"))
    .join("\n") +
    "\n(" +
    checks.toString() +
    ")()",
);
function checks() {
  for (const radius of [-300, 450, 1500]) {
    const s = Array.from({ length: 11 }, (_, j) => (j - 5) * 25);
    const fit = circle21(
      s.map((x) => radius * (1 - Math.cos(x / radius))),
      s.map((x) => radius * Math.sin(x / radius)),
      5,
      4,
    );
    assert(Math.abs(fit.radius - radius) < 1e-5 && fit.residual < 1e-5);
  }
  assert.equal(
    circle21(
      Array(9).fill(2),
      Array.from({ length: 9 }, (_, i) => i * 25),
      4,
      4,
    ),
    null,
  );
  for (const mode of [false, true, false]) {
    simulation21 = mode;
    const r = route(
      groups.get("청량리 · 중앙선"),
      groups.get("부전 · 동해선"),
      ["중앙선", "동해선"].map((n) => lines.indexOf(n)),
    );
    const paired = pairedAudit21(r);
    assert(paired.available);
    assert.equal(r.audit.opposing_m, 0);
    assert.equal(r.audit.constructionWays.length, mode ? 1 : 0);
    assert.equal(paired.reverseConstruction.length, mode ? 2 : 0);
    assert.equal(paired.shared.length, 3);
    const common = paired.shared
      .filter((v) => v.from > 219000 && v.from < 296700)
      .reduce((s, v) => s + v.length, 0);
    assert(
      mode ? common > 600 && common < 800 : common > 74000 && common < 75000,
    );
    console.log({ mode, common, len: r.len });
  }
}
