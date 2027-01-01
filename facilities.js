// The index refers to the ordering of the bundled network's building array.
let roadsideData;
function roadside(r, opt, files, folder, object, place, write, noise) {
  const log = ["route_m,feature,x_m,source"];
  const record = (s, key, x, src = "estimated") =>
    log.push([s, key, x, src].join(","));
  const finish = () => write("facilities.csv", log.join("\r\n"));
  const paint = (key, draw) => (files[folder + key + ".png"] = texture(draw));
  const byPosition = new Map();
  if (opt.detail || opt.scene) {
    if (!roadsideData) {
      const [uses, green] = JSON.parse(
        fflate.strFromU8(
          fflate.gunzipSync(
            Uint8Array.from(atob("@@ROADSIDE"), (c) => c.charCodeAt(0)),
          ),
        ),
      );
      const map = new Map();
      for (const [i, use] of Object.entries(uses)) map.set(houses[i], use);
      const grid = new Map();
      for (const [x, y, k] of green) {
        const id = Math.floor(x / 500) * 50000 + Math.floor(y / 500);
        if (!grid.has(id)) grid.set(id, []);
        grid.get(id).push([x, y, k]);
      }
      roadsideData = { map, grid };
    }
    if (opt.detail) {
      const seen = new Set();
      for (const o of r.path) {
        const id = Math.floor(o.p[0] * 200) * 50000 + Math.floor(o.p[1] * 200);
        if (seen.has(id)) continue;
        seen.add(id);
        for (let i = -1; i <= 1; i++)
          for (let j = -1; j <= 1; j++) {
            const cell = id + i * 50000 + j;
            if (seen.has("c" + cell)) continue;
            seen.add("c" + cell);
            for (const [a, b, k] of roadsideData.grid.get(cell) || []) {
              const m = r.nearest([a / 1e5, b / 1e5], 112);
              if (!m || m.w[1] !== 0) continue;
              const [x, z] = frame(m).local(a, b);
              if (Math.abs(z) > 18) continue;
              const s = 250 + Math.round(m.s + z);
              if (s < 250 || s > 250 + r.len) continue;
              const n = Math.floor(s / 25);
              if (!byPosition.has(n)) byPosition.set(n, []);
              byPosition.get(n).push({ s, x: cm(x), k });
            }
          }
      }
    }
  }
  if (opt.detail) {
    paint("restricted", (g) => {
      g.fillStyle = "#f5f2e5";
      g.fillRect(0, 0, 512, 256);
      g.fillStyle = "#ae2426";
      g.fillRect(7, 7, 498, 129);
      g.fillStyle = "white";
      g.textAlign = "center";
      g.font = "bold 92px sans-serif";
      g.fillText("출입금지", 256, 104);
      g.fillStyle = "#192c37";
      g.font = "bold 51px sans-serif";
      g.fillText("철도시설 보호구역", 256, 211, 484);
    });
    paint("meshFence", (g) => {
      g.clearRect(0, 0, 512, 256);
      g.fillStyle = "#415d5c";
      for (let i = 0; i < 512; i += 16) g.fillRect(i, 0, 2, 256);
      for (let i = 0; i < 256; i += 20) g.fillRect(0, i, 512, 2);
      for (const i of [0, 70, 185, 248]) {
        g.fillStyle = "#324c4b";
        g.fillRect(0, i, 512, 8);
        g.fillStyle = "#91a79c";
        g.fillRect(0, i, 512, 3);
      }
    });
    paint("tiledPath", (g) => {
      const rnd = noise(78);
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 3; i++) {
          const c = 145 + Math.floor(rnd() * 24);
          g.fillStyle = "#584f43";
          g.fillRect(i * 171, j * 32, 171, 32);
          g.fillStyle = "rgb(" + [c, c - 3, c - 11] + ")";
          g.fillRect(i * 171 + 2, j * 32 + 1, 167, 30);
          g.fillStyle = "#ffffff55";
          g.fillRect(i * 171 + 2, j * 32 + 1, 167, 1);
        }
      for (let i = 0; i < 12000; i++) {
        g.fillStyle = i % 2 ? "#18130925" : "#ffffee30";
        g.fillRect(rnd() * 512, rnd() * 256, 3, 1);
      }
    });
    paint("weeds", (g) => {
      const rnd = noise(291);
      for (let n = 0; n < 1900; n++) {
        const x = rnd() * 512,
          y = 230 - rnd() * (125 + 60 * Math.sin(x / 36));
        g.strokeStyle = ({
          spring: ["#9cb652", "#729841", "#557f30"],
          fall: ["#b49450", "#987336", "#a7884a"],
          winter: ["#a8946e", "#877552", "#c5b38a"],
        }[opt.season] || ["#6c762c", "#93974c", "#465624"])[n % 3];
        g.lineWidth = 1 + rnd() * 3;
        g.beginPath();
        g.moveTo(x, 256);
        g.quadraticCurveTo(x, y + 50, x + rnd() * 55 - 27, y);
        g.stroke();
      }
    });
    for (let i = 0; i < 2; i++)
      paint("door" + i, (g) => {
        g.fillStyle = "#c5cbc6";
        g.fillRect(0, 0, 512, 256);
        for (const x of [5, 260]) {
          g.strokeStyle = "#495454";
          g.lineWidth = 3;
          g.strokeRect(x, 5, 246, 246);
          g.fillStyle = "#444e50";
          for (let j = 0; j < 5; j++) g.fillRect(x + 42, 196 + 7 * j, 160, 3);
          g.fillRect(x === 5 ? 213 : 273, 98, 12, 55);
        }
        g.fillStyle = i ? "#13476c" : "#266653";
        g.fillRect(30, 23, 188, 44);
        g.fillStyle = "white";
        g.font = "bold 31px sans-serif";
        g.fillText(i ? "통 신 함" : "배 전 함", 53, 56);
        g.fillStyle = "#e7b321";
        g.fillRect(301, 57, 159, 55);
        g.fillStyle = "#271912";
        g.font = "bold 29px sans-serif";
        g.fillText("⚠ 주의", 320, 94);
      });
  }
  if (opt.scene)
    for (const [i, label] of [
      "한빛약국",
      "우리마트",
      "부동산",
      "커피",
    ].entries()) {
      paint("shop" + i, (g) => {
        g.fillStyle = ["#27654b", "#cb5431", "#175884", "#45382e"][i];
        g.fillRect(0, 0, 512, 256);
        g.fillStyle = "#fff7e3";
        g.fillRect(22, 15, 468, 3);
        g.fillRect(22, 232, 468, 3);
        g.font = "bold 35px sans-serif";
        g.textAlign = "center";
        g.fillText(
          ["PHARMACY", "FRESH FOOD", "공인중개사", "COFFEE & TEA"][i],
          256,
          211,
          412,
        );
        g.shadowBlur = 6;
        g.shadowOffsetY = 6;
        g.shadowColor = "#121b25";
        g.font = "bold 119px sans-serif";
        g.textAlign = "center";
        g.fillText(label, 256, 145, 454);
      });
    }
  return { record, finish, byPosition, use: (v) => roadsideData?.map.get(v) };
}

function equipment(i) {
  const w = i ? 0.96 : 1.45,
    h = i ? 1.35 : 1.63;
  let m =
    box(-w / 2 - 0.1, -0.54, -0.5, w + 0.2, 0.4, 1, grey) +
    box(-w / 2, -0.14, -0.35, w, h, 0.7, "174,185,182") +
    box(-w / 2 - 0.07, h - 0.14, -0.43, w + 0.14, 0.09, 0.86, dark);
  for (const z of [-0.356, 0.356])
    m += face(
      [
        [-w / 2, -0.14, z],
        [w / 2, -0.14, z],
        [w / 2, h - 0.14, z],
        [-w / 2, h - 0.14, z],
      ],
      white,
      "door" + i,
    );
  for (const x of [-w / 2, w / 2])
    m += face(
      [
        [x, -0.14, -0.35],
        [x, -0.14, 0.35],
        [x, h - 0.14, 0.35],
        [x, h - 0.14, -0.35],
      ],
      white,
      "door" + i,
    );
  for (const z of [-0.69, 0.69])
    m +=
      box(0.44, -0.5, z, 0.095, 0.94, 0.095, gold) +
      box(0.435, 0.1, z - 0.005, 0.105, 0.18, 0.105, dark);
  return m;
}

function tensioner() {
  let m =
    box(-0.15, 6.25, -0.94, 0.3, 0.15, 1, grey) +
    box(-0.04, 1.1, -0.78, 0.08, 5.15, 0.08, dark);
  for (let i = 0; i < 12; i++)
    m += box(
      -0.25,
      1.12 + i * 0.119,
      -0.98,
      0.5,
      0.103,
      0.48,
      i % 4 ? grey : gold,
    );
  for (const x of [-0.29, 0.26])
    m += box(x, 0.84, -0.75, 0.03, 3.25, 0.04, grey);
  for (const h of [1.05, 4.06, 6.1])
    m += box(-0.29, h, -0.84, 0.58, 0.08, 0.84, dark);
  for (const x of [-0.115, 0.115])
    for (let i = 0; i < 16; i++) {
      const p = (j) => [
        x,
        6.48 + 0.31 * Math.cos((j * Math.PI) / 8),
        -0.63 + 0.31 * Math.sin((j * Math.PI) / 8),
      ];
      const a = p(i),
        b = p(i + 1);
      m +=
        face([a, b, [0, b[1], b[2]], [0, a[1], a[2]]], grey) +
        face([a, b, [x, 6.48, -0.63], [x, 6.48, -0.63]], dark);
    }
  return m;
}
