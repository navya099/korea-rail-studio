// City bus livery and glazing. Route digits are illustrative.
function busSkin(blue, end) {
  return texture((g) => {
    const rect = (c, x, y, w, h) => {
      g.fillStyle = c;
      g.fillRect(x, y, w, h);
    };
    const body = blue ? "#2163ad" : "#59ab3f";
    rect(body, 0, 0, 512, 256);
    rect("#e7ece6", 0, 0, 512, 15);
    rect("#111d25", 0, 23, 512, 119);
    const glass = g.createLinearGradient(0, 27, 0, 145);
    glass.addColorStop(0, "#1b2a39");
    glass.addColorStop(0.43, "#607582");
    glass.addColorStop(0.46, "#314550");
    glass.addColorStop(1, "#162431");
    if (end) {
      rect(glass, 13, 46, 486, 91);
      rect("#1b2528", 0, 139, 512, 9);
      for (const x of [20, 404]) {
        rect("#212937", x, 163, 88, 50);
        rect("#e3e8dd", x + 5, 167, 78, 21);
        rect("#da582e", x + 5, 193, 78, 10);
      }
      rect("#edba3c", 205, 208, 102, 23);
      g.fillStyle = "#fff6bf";
      g.font = "bold 32px monospace";
      g.textAlign = "center";
      g.fillText(blue ? "470" : "7017", 256, 48);
    } else {
      for (let i = 0; i < 9; i++) {
        const x = 5 + i * 56;
        rect(glass, x, 32, 52, 99);
        rect("#1c262d", x, 67, 52, 5);
        rect("#b2c4cf55", x, 32, 2, 95);
      }
      rect("#e5eae8", 0, 159, 512, 8);
      for (const x of [12, 252]) {
        rect("#172029", x, 32, 49, 203);
        for (const dx of [4, 26]) rect(glass, x + dx, 41, 19, 171);
      }
      for (let j = 0; j < 6; j++) rect("#223040", 420, 170 + j * 6, 72, 3);
      g.font = "bold 36px sans-serif";
      g.fillStyle = "#fff";
      g.fillText(blue ? "B   470" : "G   7017", 94, 208);
    }
    rect("#1f2a32", 0, 240, 512, 16);
  });
}

function vehicleDetails(point, x, z, side, paint) {
  // Sweep the cross section along the street. The front faces the direction of travel.
  const panels = new Map();
  const P = (a, b, h) => point(x + a, z + b * side, h).map(cm);
  function put(c, ...p) {
    if (!panels.has(c)) panels.set(c, []);
    panels.get(c).push(p);
  }
  const bands = [
    [-2.21, 0.82, 0.69],
    [-1.43, 0.9, 0.85],
    [-0.78, 0.7, 1.42],
    [0.68, 0.7, 1.42],
    [1.33, 0.9, 0.84],
    [2.21, 0.84, 0.69],
  ];
  for (let i = 1; i < bands.length; i++) {
    const [a, w, y] = bands[i - 1],
      [b, v, h] = bands[i];
    const glass = i === 2 || i === 4;
    put(
      glass ? "41,60,74" : paint,
      P(-w, a, y),
      P(w, a, y),
      P(v, b, h),
      P(-v, b, h),
    );
    for (const s of [-1, 1]) {
      const A = P(w * s, a, y),
        B = P(v * s, b, h);
      if (i >= 2 && i <= 4)
        put("42,58,68", A, B, P(0.89 * s, b, 0.8), P(0.89 * s, a, 0.8));
      put(
        paint,
        P(0.89 * s, a, 0.18),
        P(0.89 * s, b, 0.18),
        P(0.89 * s, b, Math.min(h, 0.8)),
        P(0.89 * s, a, Math.min(y, 0.8)),
      );
    }
  }
  for (const s of [-1, 1]) {
    const a = 2.21 * s;
    put(
      paint,
      P(-0.89, a, 0.18),
      P(0.89, a, 0.18),
      P(0.89, a, 0.69),
      P(-0.89, a, 0.69),
    );
    for (const f of [-1, 1]) {
      const q = a + 0.02 * s;
      put(
        s > 0 ? white : "164,34,24",
        P(f * 0.42, q, 0.47),
        P(f * 0.82, q, 0.47),
        P(f * 0.82, q, 0.63),
        P(f * 0.42, q, 0.63),
      );
    }
    put(
      dark,
      P(-0.39, a + 0.02 * s, 0.21),
      P(0.39, a + 0.02 * s, 0.21),
      P(0.39, a + 0.02 * s, 0.42),
      P(-0.39, a + 0.02 * s, 0.42),
    );
    for (const t of [-1.38, 1.38]) {
      const edge = (k) =>
        P(
          s * 0.92,
          t + 0.32 * Math.cos((k * Math.PI) / 4),
          0.34 + 0.32 * Math.sin((k * Math.PI) / 4),
        );
      for (let j = 0; j < 8; j += 2)
        put(
          "26,29,31",
          P(s * 0.92, t, 0.34),
          edge(j),
          edge(j + 1),
          edge(j + 2),
        );
      put(
        grey,
        P(s * 0.94, t - 0.13, 0.21),
        P(s * 0.94, t + 0.13, 0.21),
        P(s * 0.94, t + 0.13, 0.47),
        P(s * 0.94, t - 0.13, 0.47),
      );
    }
  }
  put(
    "40,42,44",
    P(-1, -2.33, 0.03),
    P(1, -2.33, 0.03),
    P(1, 2.33, 0.03),
    P(-1, 2.33, 0.03),
  );
  return [...panels].map(([color, faces]) => quads(faces, color)).join("");
}

function lanePaint(point, length, w, lanes) {
  const edges = [],
    center = [];
  const stripe = (target, x, a, b, d = 0.065) =>
    target.push(
      [
        [x - d, a],
        [x + d, a],
        [x + d, b],
        [x - d, b],
      ].map(([f, p]) => point(f, p, 0.012)),
    );
  if (length < 2) return "";
  for (const s of [-1, 1]) stripe(edges, s * (w / 2 - 0.18), 0, length);
  for (let k = 1; k < lanes; k++) {
    const x = w * (k / lanes - 0.5);
    if (k * 2 === lanes) stripe(center, x, 0, length, 0.09);
    else
      for (let a = 0; a < length; a += 10)
        stripe(edges, x, a, Math.min(a + 4.6, length));
  }
  return (
    quads(edges, "211,211,196") +
    (center.length ? quads(center, "226,167,54") : "")
  );
}
