// Optional reference files stay in the browser tab. No uploads or persistence.
function dbf25(bytes, encoding) {
  if (!bytes) return () => ({});
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const count = view.getUint32(4, true),
    head = view.getUint16(8, true),
    size = view.getUint16(10, true);
  if (head < 33 || head + count * size > bytes.length)
    throw Error("DBF 길이 오류");
  const fields = [],
    decoder = new TextDecoder(
      /utf.?8|65001/i.test(encoding) ? "utf-8" : "euc-kr",
    );
  let offset = 1;
  for (let i = 32; i < head && bytes[i] !== 13; i += 32) {
    const name = decoder
      .decode(bytes.subarray(i, i + 11))
      .split("\0")[0]
      .toLowerCase();
    const len = bytes[i + 16];
    if (["name", "rlway_nm", "nf_id", "rlroad_se", "rlwty_se"].includes(name))
      fields.push([name, offset, len]);
    offset += len;
  }
  if (offset > size) throw Error("DBF 필드 오류");
  return (i) => {
    if (i >= count) throw Error("SHP와 DBF 레코드 수가 다릅니다.");
    const start = head + i * size;
    if (bytes[start] === 42) return null;
    const row = {};
    for (const [name, k, len] of fields)
      row[name] = decoder
        .decode(bytes.subarray(start + k, start + k + len))
        .trim();
    return row;
  };
}
function shape25(data, regional, seen, add) {
  const bytes = data.shp,
    view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const read = (i) => view.getInt32(i, true),
    real = (i) => view.getFloat64(i, true);
  if (
    view.byteLength < 100 ||
    view.getInt32(0) !== 9994 ||
    view.getUint32(24) * 2 !== bytes.length ||
    ![3, 13, 23].includes(read(32))
  )
    throw Error("Polyline SHP 형식과 길이를 확인하세요.");
  const text = (k) => (data[k] ? new TextDecoder().decode(data[k]) : "");
  const prj = text("prj");
  const geographic =
    real(36) >= 123 && real(52) <= 133 && real(44) >= 32 && real(60) <= 40;
  if (prj && !geographic && !/5179|Korea[_ ]Unified|Unified CS/i.test(prj))
    throw Error("EPSG:5179 또는 경위도 SHP만 지원합니다.");
  const record = dbf25(data.dbf, text("cpg"));
  for (let at = 100, i = 0; at < bytes.length; i++) {
    const start = at + 8;
    at = start + view.getUint32(at + 4) * 2;
    if (at > bytes.length || at < start + 4) throw Error("SHP 레코드 오류");
    if (!read(start)) continue;
    if (read(start) !== read(32) || start + 44 > at)
      throw Error("SHP 도형 오류");
    const parts = read(start + 36),
      n = read(start + 40),
      coords = start + 44 + 4 * parts;
    if (parts < 1 || n < 2 || coords + 16 * n > at)
      throw Error("SHP 좌표 오류");
    const row = record(i);
    if (!row) continue;
    if (regional) {
      if (["RRC005", "RRC006"].includes(row.rlroad_se)) continue;
      if (row.nf_id && seen.has(row.nf_id)) continue;
      if (row.nf_id) seen.add(row.nf_id);
    }
    for (let j = 0; j < parts; j++) {
      const a = read(start + 44 + 4 * j),
        b = j + 1 < parts ? read(start + 48 + 4 * j) : n;
      if (a < 0 || a >= b || b > n) throw Error("SHP 부분선 오류");
      const vertices = [];
      for (let k = a; k < b; k++) {
        const x = real(coords + 16 * k),
          y = real(coords + 16 * k + 8);
        vertices.push(geographic ? [x, y] : from5179_24(x, y));
      }
      add(
        regional ? (row.rlwty_se === "RRT002" ? 2 : 4) : 1,
        row.rlway_nm || row.name || "",
        vertices,
      );
    }
  }
}
async function read25(files, slot) {
  const rows = [],
    seen = new Set();
  let points = 0,
    budget = 192 * 1024 * 1024,
    unnamed = 0;
  function add(kind, name, coords) {
    const pts = [];
    for (const [x, y] of coords) {
      if (!(x > 123 && x < 133 && y > 32 && y < 40)) return;
      const a = Math.round(x * 1e7),
        b = Math.round(y * 1e7);
      if (a !== pts.at(-2) || b !== pts.at(-1)) pts.push(a, b);
    }
    points += pts.length / 2;
    if (points > 2000000) throw Error("좌표 200만 개를 초과했습니다.");
    if (pts.length >= 4) {
      rows.push([kind, name, pts]);
      if (!name) unnamed++;
    }
  }
  if (files.reduce((s, f) => s + f.size, 0) > budget)
    throw Error("입력 파일 합계가 192MB를 초과했습니다.");
  function archive(entries, depth) {
    const groups = new Map();
    for (const [path, bytes] of Object.entries(entries)) {
      const name = path.toLowerCase();
      if (name.endsWith(".zip")) {
        if (depth > 1) throw Error("ZIP 중첩은 두 단계까지 지원합니다.");
        archive(
          fflate.unzipSync(bytes, {
            filter: (f) => {
              if (!/\.(zip|shp|dbf|cpg|prj)$/i.test(f.name)) return false;
              budget -= f.originalSize;
              if (budget < 0) throw Error("압축 해제 한도를 초과했습니다.");
              return true;
            },
          }),
          depth + 1,
        );
        continue;
      }
      const pos = name.lastIndexOf("."),
        key = name.slice(0, pos),
        ext = name.slice(pos + 1);
      if (!["shp", "dbf", "cpg", "prj"].includes(ext)) continue;
      if (!groups.has(key)) groups.set(key, {});
      groups.get(key)[ext] = bytes;
    }
    for (const group of groups.values())
      if (group.shp) shape25(group, slot === 2, seen, add);
  }
  const entries = Object.create(null);
  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (slot === 0) {
      const info = parseReference(bytes, /\.kmz$/i.test(f.name), true);
      for (const [kind, name, coords] of info.paths) add(kind, name, coords);
    } else entries[f.name] = bytes;
  }
  if (slot) archive(entries, 0);
  if (!rows.length)
    throw Error(
      "국내 선형을 찾지 못했습니다. 파일 종류와 좌표계를 확인하세요.",
    );
  return { rows, unnamed };
}
(() => {
  const sources = [[], [], []];
  for (const [slot, title] of [
    "KMZ · KML",
    "브이월드 SHP",
    "국가기본도 SHP",
  ].entries()) {
    const div = document.createElement("div"),
      btn = document.createElement("button"),
      clear = document.createElement("button"),
      input = document.createElement("input"),
      status = document.createElement("small");
    div.className = "row";
    btn.textContent = title + " 열기";
    clear.textContent = "제거";
    clear.disabled = true;
    input.multiple = true;
    input.hidden = true;
    input.type = "file";
    input.id = "inputRef" + slot;
    input.accept = slot ? ".zip,.shp,.shx,.dbf,.prj,.cpg" : ".kmz,.kml";
    status.id = "refStatus" + slot;
    status.setAttribute("role", "status");
    status.textContent = "미로드";
    div.append(btn, clear, input);
    $("sources25").append(div, status);
    btn.onclick = () => input.click();
    function apply(rows) {
      sources[slot] = rows;
      pack20 = sources.flat();
      index20 = null;
      clear.disabled = !rows.length;
      if (current) {
        delete current.trace25;
        delete current.matches20;
        delete current.fused20;
        showGeometry(current);
      }
    }
    clear.onclick = () => {
      apply([]);
      status.textContent = "미로드";
    };
    input.onchange = async () => {
      const files = Array.from(input.files);
      input.value = "";
      if (!files.length) return;
      btn.disabled = clear.disabled = true;
      status.textContent = "읽는 중…";
      try {
        const { rows, unnamed } = await read25(files, slot);
        apply(rows);
        status.textContent =
          files[0].name +
          (files.length > 1 ? " 외 " + (files.length - 1) + "개" : "") +
          " · " +
          rows.length.toLocaleString() +
          "개" +
          (unnamed ? " · 이름 없는 선은 표시 전용" : "");
      } catch (e) {
        status.textContent =
          e.message + " (기존 " + sources[slot].length + "개 유지)";
      } finally {
        btn.disabled = false;
        clear.disabled = !sources[slot].length;
      }
    };
  }
})();
