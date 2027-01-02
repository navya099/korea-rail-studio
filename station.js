// Clip map polygons against the track corridor, independently at both ends of each block.
let platformDB;
function fitPlatforms(r, l) {
  platformDB ??= JSON.parse(
    fflate.strFromU8(
      fflate.gunzipSync(
        Uint8Array.from(atob("@@PLATFORMS"), (c) => c.charCodeAt(0)),
      ),
    ),
  );
  const stops = l.stations,
    B = l.blocks;
  B.forEach((b) => (b.pads = []));
  for (const [
    id,
    ref,
    name,
    layer,
    loc,
    height,
    pts,
    doors,
    metro,
    shelter,
  ] of platformDB) {
    const poly = pts.map((v) => {
      const o = r.nearest(v, 490);
      if (!o) return null;
      const a = o.angle,
        x = dx(o.p, v),
        y = dy(o.p, v);
      return [
        o.s + 250 + x * Math.sin(a) + y * Math.cos(a),
        x * Math.cos(a) - y * Math.sin(a),
      ];
    });
    if (poly.includes(null)) continue;
    const low = Math.min(...poly.map((p) => p[0])),
      high = Math.max(...poly.map((p) => p[0])),
      mid = (low + high) / 2;
    if (high - low < 25 || high - low > 800 || high < 0 || low > B.length * 25)
      continue;
    let j = 0;
    r.list.forEach((t, i) => {
      if (Math.abs(t.s + 250 - mid) < Math.abs(r.list[j].s + 250 - mid)) j = i;
    });
    if (Math.abs(r.list[j].s + 250 - mid) > 330) continue;
    const underground =
      r.path[clamp(Math.round(mid / 25) - 10, 0, r.path.length - 1)].w[1] === 1;
    if (
      (!underground && (layer < 0 || loc === "underground")) ||
      (underground && layer > 0)
    )
      continue;
    const closed = dist(pts[0], pts.at(-1)) < 0.2;
    function slice(s) {
      const xs = [];
      for (let i = 1; i < poly.length; i++) {
        const [u, x] = poly[i - 1],
          [v, y] = poly[i];
        if (s >= Math.min(u, v) && s < Math.max(u, v))
          xs.push(x + ((y - x) * (s - u)) / (v - u));
      }
      if (!xs.length) return null;
      const a = Math.min(...xs),
        b = Math.max(...xs);
      return closed ? [a, b] : [a - 2.4, a + 2.4];
    }
    for (
      let k = Math.max(0, Math.floor(low / 25));
      k < B.length && k * 25 < high;
      k++
    ) {
      const block = B[k],
        s = Math.max(k * 25, low),
        e = Math.min(k * 25 + 25, high);
      if (e - s < 1) continue;
      const ends = [slice(s + 0.15), slice(e - 0.15)];
      if (ends.includes(null)) continue;
      const center = ends.reduce((z, [a, b]) => z + (a + b) / 4, 0);
      if (Math.abs(center) > l.width || Math.abs(ends[0][0] - ends[1][0]) > 10)
        continue;
      const bounds = ends.map(([a, b], i) => {
        const t = i ? e : s,
          c = (a + b) / 2;
        let left = -Infinity,
          right = Infinity;
        for (const p of [{ x: 0, y: 0, s, end: e }, ...block.parts]) {
          const x = p.x + (p.y - p.x) * clamp((t - p.s) / (p.end - p.s), 0, 1);
          if (x < c) left = Math.max(left, x);
          else right = Math.min(right, x);
        }
        const gap = r.pattern ? 5.6 : 3.25,
          L = a - left < (left === 0 ? gap : 3.25),
          R = right - b < (right === 0 ? gap : 3.25);
        return [
          cm(L ? left + 1.65 : a),
          cm(R ? right - 1.65 : b),
          L,
          R,
          left,
          right,
        ];
      });
      if (bounds.some(([a, b]) => b - a < 1.35 || b - a > 19)) continue;
      const [[a, b, L, R, x, y], [c, d]] = bounds;
      if (!(L || R) || Math.max(Math.abs(a - c), Math.abs(b - d)) > 5) continue;
      if (block.pads.some((p) => Math.min(p.b, b) - Math.max(p.a, a) > 0.1))
        continue;
      const highFloor =
        metro === "yes" ||
        underground ||
        doors === "yes" ||
        parseFloat(height) > 0.85;
      block.pads.push({
        a,
        b,
        c,
        d,
        L,
        R,
        j,
        id,
        ref,
        s: cm(s),
        end: cm(e),
        high: highFloor,
        roof: shelter !== "no",
        psd: doors === "yes" || (underground && doors !== "no"),
        side: L && x === 0 ? 1 : R && y === 0 ? -1 : 0,
        source: closed ? "polygon" : "line",
      });
    }
  }
  refinePlatforms31(r, l);
  for (const [j, t] of stops.entries()) {
    const pos = 250 + r.list[j].s;
    let pads = B.flatMap((b) => b.pads.filter((p) => p.j === j));
    const near = pads
      .filter((p) => p.side)
      .sort((a, b) => Math.abs(a.s - pos) - Math.abs(b.s - pos))[0];
    t.side = near?.side ?? (pads.length ? 0 : t.side);
    t.at = pos;
    if (near) {
      const run = pads.filter((p) => p.id === near.id && p.side === near.side);
      const start = run[0].s,
        end = run.at(-1).end;
      if (j && j < stops.length - 1 && end - start > 55) {
        const aim = clamp(
          pos,
          start + Math.min(175, (end - start) * 0.8),
          end - 10,
        );
        if (aim < r.list[j + 1].s + 50 && aim > stops[j - 1].at + 190)
          t.at = Math.round(aim);
      }
    }
    if (!near && t.side) {
      const w = t.narrow ? 2.4 : 5.3,
        a = t.side < 0 ? -1.65 - w : 1.65,
        b = a + w;
      for (let k = 0; k < B.length; k++) {
        const s = k * 25;
        if (s < pos - 170 || s >= pos + 30 || B[k].pads.length) continue;
        const p = {
          a,
          b,
          c: a,
          d: b,
          L: t.side > 0,
          R: t.side < 0,
          j,
          id: 0,
          ref: "",
          s,
          end: s + 25,
          high: r.path[clamp(k - 10, 0, r.path.length - 1)].w[1] === 1,
          roof: true,
          side: t.side,
          source: "estimate",
        };
        p.psd = p.high;
        B[k].pads.push(p);
        pads.push(p);
      }
    }
    t.count = new Set(pads.map((p) => p.group31 ?? p.id)).size;
    t.model = pads[0]?.source || "omitted";
    t.kind = pads.some((p) => p.L && p.R)
      ? pads.some((p) => !p.L || !p.R)
        ? "혼합식"
        : "섬식"
      : "상대식·단면";
  }
  for (const b of B)
    for (const p of b.pads) {
      b.left = Math.min(b.left, p.a, p.c);
      b.right = Math.max(b.right, p.b, p.d);
    }
}

function stationObjects(r, l, opt, files, folder, object, place, write) {
  const paint = (key, draw) => {
    if (!files[folder + key + ".png"])
      files[folder + key + ".png"] = texture(draw);
    return key;
  };
  const rect = (g, color, x = 0, y = 0, w = 512, h = 256) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  function label(g, str, x, y, size, color, w) {
    g.font =
      "bold " + size + 'px "Malgun Gothic","Noto Sans CJK KR",sans-serif';
    g.textAlign = "center";
    g.fillStyle = color;
    g.fillText(str, x, y, w);
  }
  const blue = "23,83,138",
    silver = "196,204,209",
    steel = "104,119,130",
    navy = "#103964";
  paint("paving", (g) => {
    rect(g, "#969393");
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 4; j++) {
        const q = 181 + ((i * 17 + j * 9) % 13);
        rect(g, "rgb(" + [q, q - 1, q - 4] + ")", 64 * i, 64 * j, 63, 63);
        rect(g, "#dfdedb", 64 * i, 64 * j, 63, 1);
      }
  });
  paint("warning", (g) => {
    rect(g, "#edb823");
    for (let x = 0; x < 512; x += 32)
      for (let y = 0; y < 256; y += 32) {
        rect(g, "#bc8419", x + 7, y + 7, 20, 20);
        rect(g, "#ffdb48", x + 6, y + 5, 18, 18);
      }
  });
  paint("plinth", (g) => {
    rect(g, "#696b6e");
    for (let i = 0; i < 4; i++) {
      rect(g, "#858689", i * 128, 0, 125, 256);
      rect(g, "#47494b", i * 128, 0, 126, 42);
    }
    rect(g, "#454548", 0, 226, 512, 30);
  });
  for (const [key, base, rib] of [
    ["lightSeam", "#e3e4e0", "#b8bfc0"],
    ["redSeam", "#ac6054", "#813f37"],
  ]) {
    paint(key, (g) => {
      rect(g, base);
      for (let i = 0; i < 512; i += 32) {
        rect(g, rib, i, 0, 3, 256);
        rect(g, "#ffffff55", i + 3, 0, 2, 256);
      }
      rect(g, rib, 0, 0, 512, 2);
    });
  }
  paint("standingSeam", (g) => {
    rect(g, "#9aa9ae");
    for (let i = 0; i < 512; i += 64) {
      rect(g, "#798c96", i, 0, 4, 256);
      rect(g, "#beccd0", i + 4, 0, 4, 256);
    }
    rect(g, "#788b96", 0, 0, 512, 3);
  });
  paint("hallglass", (g) => {
    rect(g, "#273f51");
    for (let i = 0; i < 512; i += 64) {
      rect(g, "#57778c", i + 3, 4, 58, 245);
      rect(g, "#83a0b2", i + 3, 6, 58, 50);
      rect(g, "#a4b5ba", i, 0, 3, 256);
    }
    rect(g, "#22384d", 0, 56, 512, 6);
    rect(g, "#abb7c2", 0, 191, 512, 6);
  });
  paint("screenDoor", (g) => {
    rect(g, "#364e60");
    rect(g, "#618291", 12, 34, 488, 187);
    for (const x of [6, 102, 252, 399, 501]) rect(g, "#ccd0d0", x, 30, 7, 199);
    rect(g, "#e3d338", 0, 129, 512, 4);
    rect(g, "#207774", 0, 137, 512, 11);
    rect(g, "#ddd", 0, 224, 512, 32);
    label(g, "안전문     •     출입문", 256, 23, 17, "white", 230);
  });
  buildHalls(r, l, opt, paint, label, rect, place, object, write);
  const survey = [
    "station,start_m,end_m,group,way,paired_way,ref,extended,roof,roof_inset_m,z19,min_center_gap_m,check",
  ];
  const report = [
    "station,way,ref,source,start_m,end_m,left_m,right_m,left_end_m,right_end_m,type,door_side,screen,stop_m",
  ];
  for (const [k, block] of l.blocks.entries()) {
    if (!block.pads.length) continue;
    let mesh = "";
    const part = (...args) => {
      mesh += box(...args);
    };
    const panel = (v, t = "", color = white, u = 1, w = 1) => {
      mesh += face(
        v.map((a) => a.map((x) => +x.toFixed(3))),
        color,
        t,
        u,
        w,
      );
    };
    function slab(a, b, c, d, y, z, f, t = "", color = white, u = 1, v = 1) {
      panel(
        [
          [a, y, z],
          [b, y, z],
          [d, y, f],
          [c, y, f],
        ],
        t,
        color,
        u,
        v,
      );
    }
    function edge(a, b, y, h, z, f, t = "", color = white, u = 1) {
      panel(
        [
          [a, y, z],
          [b, y, f],
          [b, h, f],
          [a, h, z],
        ],
        t,
        color,
        u,
      );
    }
    const cross = (a, b, y, h, z, t = "", color = white, u = 1) =>
      panel(
        [
          [a, y, z],
          [b, y, z],
          [b, h, z],
          [a, h, z],
        ],
        t,
        color,
        u,
      );
    const stairs = [];
    for (const p of block.pads) {
      const { a, b, c, d, j, ref, id, psd } = p,
        z = p.s - k * 25,
        f = p.end - k * 25,
        len = f - z,
        h = p.high ? 1.135 : 0.5,
        w = Math.min(b - a, d - c),
        m = (a + b + c + d) / 4,
        t = l.stations[j],
        name = r.list[j].name,
        at = 250 + r.list[j].s,
        [model, en, brand, accent, trim] = t.style,
        detailed =
          !opt.lite || ["Bujeon", "Samcheok", "Donghae"].includes(model),
        mapped = l.halls.some((q) => q.j === j && q.base > 0),
        entry =
          r.path[clamp(k - 10, 0, r.path.length - 1)].w[1] !== 1 &&
          t.count >= 2 &&
          k === (mapped ? t.entry : Math.floor((at + 80) / 25)) &&
          len > 22,
        sign = paint("stop" + j + "p" + id + (p.other31 ? "pair" : ""), (g) => {
          rect(g, navy);
          rect(g, "#f7fafb", 7, 7, 498, 242);
          rect(g, brand, 7, 188, 498, 61);
          rect(g, accent, 7, 178, 498, 10);
          label(
            g,
            name,
            ref ? 190 : 256,
            en ? 102 : 122,
            en ? 82 : 89,
            navy,
            ref ? 336 : 470,
          );
          if (en)
            label(
              g,
              en.replace(" STATION", ""),
              ref ? 190 : 256,
              151,
              29,
              brand,
              ref ? 326 : 460,
            );
          if (ref) {
            rect(g, brand, 369, 17, 128, 158);
            label(
              g,
              ref
                .split(";")
                .sort((x, y) => x - y)
                .join("·"),
              433,
              113,
              52,
              "#fff",
              118,
            );
          }
          label(
            g,
            (r.list[j - 1]?.name || "") +
              "     •     " +
              (r.list[j + 1]?.name || "종착"),
            256,
            232,
            34,
            "white",
            460,
          );
        });
      const gap = clearance31(p, block.parts);
      survey.push(
        [
          name.replaceAll(",", " "),
          p.s,
          p.end,
          p.group31 ?? p.id,
          id,
          p.other31 ?? "",
          ref.replaceAll(",", " "),
          +!!p.aligned31,
          +p.roof,
          p.roof ? (p.inset31 ?? 0.18).toFixed(2) : "",
          +!!p.inset31,
          gap.toFixed(3),
          gap < 1.63 ? "review" : "ok",
        ].join(","),
      );
      report.push(
        [
          name.replaceAll(",", " "),
          id,
          ref.replaceAll(",", " "),
          p.source,
          p.s,
          p.end,
          a,
          b,
          c,
          d,
          p.L && p.R ? "island" : "single",
          p.side,
          psd ? 1 : 0,
          t.at,
        ].join(","),
      );
      slab(
        a,
        b,
        c,
        d,
        h,
        z,
        f,
        "paving",
        white,
        Math.max(1, Math.round(w / 4)),
        len / 2,
      );
      cross(a, b, -0.48, h, z, "plinth", white, Math.ceil(w / 4));
      cross(c, d, -0.48, h, f, "plinth", white, Math.ceil(w / 4));
      for (const side of [1, -1]) {
        const x = side > 0 ? a : b,
          y = side > 0 ? c : d,
          active = side > 0 ? p.L : p.R;
        edge(x, y, -0.5, h - 0.12, z, f, "plinth", white, len / 4);
        edge(x, y, h - 0.12, h, z, f, "", "221,220,213");
        if (!active) {
          for (const dy of [0.45, 0.94])
            edge(x, y, h + dy, h + dy + 0.065, z, f, "", steel);
          if (detailed)
            for (let dz = 0; dz < len; dz += 2.5)
              part(
                x + ((y - x) * dz) / len - 0.03,
                h,
                z + dz,
                0.06,
                1,
                0.06,
                steel,
              );
          continue;
        }
        function strip(i, o, level, color, texture = "") {
          slab(
            x + i * side,
            x + o * side,
            y + i * side,
            y + o * side,
            level,
            z,
            f,
            texture,
            color,
            1,
            len / 0.3,
          );
        }
        strip(0, 0.32, h + 0.006, "221,220,212");
        strip(0.23, 0.31, h + 0.009, "248,244,240");
        strip(0.38, 0.67, h + 0.011, white, "warning");
        if (psd)
          edge(
            x + 0.14 * side,
            y + 0.14 * side,
            h,
            h + 2.65,
            z,
            f,
            "screenDoor",
            white,
            Math.max(1, Math.round(len / 5)),
          );
      }
      if (w < 2.65 || len < 6) continue;
      const roof = h + 3.91,
        u = p.inset31 ?? 0.18,
        span = w - 2 * u;
      const opening =
        entry &&
        detailed &&
        span >= 5.5 &&
        w >= 6 &&
        Math.abs(d - b) <= 3 &&
        (!mapped ||
          l.halls.some(
            (q) =>
              q.j === j &&
              q.base > 0 &&
              !q.shed &&
              [4, 21].every((v) =>
                hallSections(q.poly, p.s + v - q.origin).some(
                  ([lo, hi]) => lo < m - 1.9 && hi > m + 1.9,
                ),
              ),
          ));
      if (p.roof) {
        const left = a + u,
          right = b - u;
        // Leave the roof open between the stair stringers.
        for (const level of [roof, roof - 0.22]) {
          function cover(l, r, x, y, lo, hi) {
            if (level === roof)
              slab(
                l,
                r,
                x,
                y,
                level,
                lo,
                hi,
                model === "Bujeon" || p.inset31 ? "lightSeam" : "standingSeam",
                white,
                Math.max(1, Math.round((r - l) / 5)),
                (hi - lo) / 5,
              );
            else slab(l, r, x, y, level, lo, hi, "", "181,190,194");
          }
          if (opening) {
            const l = m - 1.87,
              v = m + 1.74;
            cover(left, l, c + u, l, z, f);
            cover(v, right, v, d - u, z, f);
            cover(l, v, l, v, z, z + 4);
            cover(l, v, l, v, z + (mapped ? 21 : 17), f);
          } else cover(left, right, c + u, d - u, z, f);
        }
        for (const [x, y] of [
          [left, c + u],
          [right, d - u],
        ]) {
          edge(x, y, roof - 0.25, roof, z, f, "", silver);
          edge(x, y, roof - 0.24, roof - 0.12, z, f, "", trim);
          if (detailed) {
            const sign = x === left ? 1 : -1;
            slab(
              x,
              x + 0.13 * sign,
              y,
              y + 0.13 * sign,
              roof - 0.265,
              z,
              f,
              "",
              dark,
            );
            for (const v of [0.35, 0.68]) {
              const margin = sign * Math.min(0.85, w / 4);
              const start = x + (y - x) * v + margin;
              part(
                start - 0.08,
                roof - 0.355,
                z + v * len - 0.9,
                0.16,
                0.085,
                1.8,
                "255,252,224",
              );
            }
          }
        }
        cross(left, right, roof - 0.25, roof, z, "", steel);
        cross(c + u, d - u, roof - 0.25, roof, f, "", steel);
        for (const fraction of len > 16 ? [0.23, 0.77] : [0.5]) {
          const q = z + len * fraction,
            x = (a + b + (c + d - a - b) * fraction) / 2;
          if (!opening) {
            part(x - 0.15, h, q - 0.15, 0.3, 3.65, 0.3, silver);
            part(x - 0.18, h, q - 0.18, 0.36, 0.54, 0.36, steel);
            part(x - 0.16, h + 1.25, q - 0.16, 0.32, 0.18, 0.32, trim);
            part(
              x - span * 0.46,
              roof - 0.45,
              q - 0.1,
              span * 0.92,
              0.2,
              0.2,
              steel,
            );
            if (detailed && mapped && w > 5 && len > 16) {
              const shell = l.halls.find(
                (t) =>
                  t.j === j &&
                  t.base > 0 &&
                  hallSections(t.poly, k * 25 + q - t.origin).some(
                    ([a, b]) => x > a + 0.5 && x < b - 0.5,
                  ),
              );
              if (shell) {
                const top = shell.shed ? 13.2 : shell.base;
                part(x - 0.31, roof, q - 0.31, 0.62, top - roof, 0.62, steel);
                part(x - 0.57, top - 0.71, q - 0.55, 1.14, 0.71, 1.1, silver);
              }
            }
            if (detailed)
              for (const s of [-1, 1]) {
                if (span > 4.5) {
                  const arm = s * span * 0.42;
                  part(
                    Math.min(x, x + arm),
                    roof - 0.88,
                    q - 0.065,
                    Math.abs(arm),
                    0.085,
                    0.13,
                    trim,
                  );
                  for (let i = 0; i < 4; i++)
                    mesh += beam(
                      x + (arm * i) / 4,
                      roof - (i % 2 ? 0.45 : 0.84),
                      x + (arm * (i + 1)) / 4,
                      roof - (i % 2 ? 0.84 : 0.45),
                      q,
                      0.06,
                      0.075,
                      steel,
                    );
                }
                panel(
                  [
                    [x, roof - 1.26, q],
                    [x + s * span * 0.34, roof - 0.45, q],
                    [x + s * span * 0.28, roof - 0.45, q],
                    [x, roof - 1.06, q],
                  ],
                  "",
                  steel,
                );
                part(
                  x + s * span * 0.31 - 0.09,
                  roof - 0.51,
                  q - 1.25,
                  0.18,
                  0.065,
                  2.5,
                  white,
                );
              }
          }
        }
      }
      if (len < 15 || Math.abs(d - b) > 3) continue;
      if (opening) {
        if (!mapped) stairs.push(m);
        // Stairs and adjoining escalator leading up into the concourse.
        const landing = mapped ? 9.39 : 7.65,
          rise = landing - h;
        for (let i = 0; i < 40; i++)
          part(
            m - 1.74,
            h + (i * rise) / 40,
            z + 2 + i * 0.31,
            1.96,
            rise / 40,
            0.32,
            "164,168,171",
          );
        for (const x of [m - 1.78, m + 0.22, m + 1.62]) {
          panel(
            [
              [x, h, z + 2],
              [x, landing, z + 14.4],
              [x, landing + 0.97, z + 14.4],
              [x, h + 0.97, z + 2],
            ],
            "",
            "104,129,141",
          );
          panel(
            [
              [x, h + 0.94, z + 2],
              [x, landing + 0.94, z + 14.4],
              [x, landing + 1.03, z + 14.4],
              [x, h + 1.03, z + 2],
            ],
            "",
            dark,
          );
        }
        panel(
          [
            [m + 0.22, h, z + 2],
            [m + 1.62, h, z + 2],
            [m + 1.62, landing, z + 14.4],
            [m + 0.22, landing, z + 14.4],
          ],
          "",
          steel,
        );
        for (let i = 0; i < 40; i++)
          part(
            m + 0.26,
            h + (i * rise) / 40,
            z + 2 + i * 0.31,
            1.32,
            rise / 40,
            0.312,
            "81,88,93",
          );
        part(m - 1.75, h, z + 14.4, 3.4, rise, 2.5, silver);
        if (mapped) {
          const lift = paint("lift", (g) => {
            rect(g, "#344550");
            for (const x of [22, 258]) rect(g, "#a5b4bd", x, 30, 232, 226);
            rect(g, "#182433", 157, 1, 198, 26);
            label(g, "▲  2F", 256, 21, 21, "#ffd364", 130);
          });
          part(m - 1.22, h, z + 17.4, 2.44, rise, 2.4, steel);
          for (const x of [m - 1.23, m + 1.23])
            edge(x, x, h, landing, z + 17.4, z + 19.8, "hallglass", white);
          cross(m - 1.18, m + 1.18, h, h + 2.45, z + 19.81, lift);
          cross(m - 1.18, m + 1.18, h, h + 2.45, z + 17.39, lift);
          part(m - 1.23, h + 2.47, z + 17.31, 2.46, 0.22, 2.58, trim);
        }
        continue;
      }
      const q = z + len * 0.5,
        sw = Math.min(w - 1.4, span - 0.18, 3.15);
      if (p.roof && (k % 2 === 0 || !detailed || w <= 3.7)) {
        for (const x of [m - sw * 0.33, m + sw * 0.33])
          part(x - 0.025, h + 3.1, q, 0.05, 0.6, 0.05, steel);
        cross(m - sw / 2, m + sw / 2, h + 1.85, h + 3.22, q, sign);
        if (detailed && ref && span >= 4.6) {
          const refs = ref.split(";");
          for (const side of [-1, 1]) {
            const num = refs[side < 0 ? 0 : refs.length - 1];
            const tile = paint(
              "number" + j + "_" + num.replace(/[^0-9A-Za-z]/g, "_"),
              (g) => {
                rect(g, brand);
                rect(g, accent, 0, 235, 512, 21);
                label(g, num, 256, 188, 188, "white", 436);
              },
            );
            const x = m + side * (span / 2 - 0.75);
            part(x - 0.025, h + 3, q + 1.5, 0.05, 0.69, 0.05, steel);
            cross(x - 0.46, x + 0.46, h + 2.12, h + 3.02, q + 1.5, tile);
          }
        }
      }
      if (detailed && w > 3.7) {
        for (const s of [-1, 1]) {
          const x = m + s * 0.23;
          if (k % 2) {
            edge(x, x, h + 1.36, h + 2.68, q - s * 1.42, q + s * 1.42, sign);
            for (const v of [-1.32, 1.32])
              part(x - 0.04, h, q + v, 0.08, 1.45, 0.08, steel);
          }
          part(
            m + (s < 0 ? -0.87 : 0.28),
            h + 0.43,
            q - 1.5,
            0.59,
            0.1,
            3,
            blue,
          );
          part(
            m + (s < 0 ? -0.39 : 0.29),
            h + 0.5,
            q - 1.5,
            0.1,
            0.46,
            3,
            blue,
          );
        }
      }
    }
    if (stairs.length) {
      const x = block.left - 2,
        width = block.right - x + 2;
      let cursor = x;
      for (const center of stairs.sort((a, b) => a - b)) {
        part(cursor, 7.35, 9, center - 1.85 - cursor, 0.32, 12, silver);
        part(center - 1.85, 7.35, 14.5, 3.57, 0.32, 6.5, silver);
        cursor = center + 1.72;
      }
      part(cursor, 7.35, 9, x + width - cursor, 0.32, 12, silver);
      const station = block.pads[0].j,
        title = r.list[station].name;
      const banner = paint("hall" + station, (g) => {
        rect(g, navy);
        rect(g, "#196897", 0, 218, 512, 38);
        label(
          g,
          title.endsWith("역") ? title : title + "역",
          256,
          146,
          123,
          "white",
          476,
        );
        label(
          g,
          { 서울: "SEOUL STATION", 용산: "YONGSAN STATION" }[title] ||
            "철 도 역",
          256,
          209,
          39,
          "#bde7fa",
          462,
        );
      });
      for (const cx of width > 62 ? [-14, 14] : [x + width / 2]) {
        if (cx - 5 < x || cx + 5 > x + width) continue;
        cross(cx - 5, cx + 5, 7.96, 12.31, 8.87, banner);
        cross(cx + 5, cx - 5, 7.96, 12.31, 21.13, banner);
      }
      part(x - 0.32, 12.33, 8.6, width + 0.64, 0.43, 12.8, silver);
      for (const q of [9, 21]) {
        cross(
          x,
          x + width,
          7.67,
          12.33,
          q,
          "hallglass",
          white,
          Math.ceil(width / 10),
        );
        part(x, 7.76, q - 0.08, width, 0.22, 0.16, blue);
        for (const v of [x, x + width - 0.5])
          part(v, -0.5, q - 0.25, 0.5, 8, 0.5, silver);
      }
      for (const v of [x, x + width])
        edge(v, v, 7.67, 12.33, 9, 21, "hallglass");
    }
    place(
      k * 25,
      object("concourse" + k, () => mesh),
    );
  }
  write("platform31.csv", survey.join("\r\n"));
  write("platform_geometry.csv", report.join("\r\n"));
}
