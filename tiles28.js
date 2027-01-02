// Cover each 5 m subsegment by a buffered XYZ bounding box. The width
// includes a margin for the maximum 11 m analysis footprint.
function plan28(r, z, width, tunnels = true, stations = true) {
  const plan = new Map();
  for (let i = 0; i < r.path.length; i++) {
    if (
      (!tunnels && r.path[i].w[1] === 1) ||
      (!stations && r.block25[i] && r.path[i].w[1] !== 1)
    )
      continue;
    const a = r.path[i].p,
      b = r.path[i + 1]?.p ?? a;
    const [x, y] = world24(a, z),
      [u, v] = world24(b, z);
    const pad =
      Math.ceil(
        (Math.max(11, width) * 256 * 2 ** z) /
          (40075016.686 * Math.cos((Math.max(a[1], b[1]) * Math.PI) / 180)),
      ) + 3;
    for (let j = 0; j < 5; j++) {
      const x1 = x + ((u - x) * j) / 5,
        x2 = x + ((u - x) * (j + 1)) / 5,
        y1 = y + ((v - y) * j) / 5,
        y2 = y + ((v - y) * (j + 1)) / 5;
      for (
        let col = Math.floor((Math.min(x1, x2) - pad) / 256);
        col <= Math.floor((Math.max(x1, x2) + pad) / 256);
        col++
      )
        for (
          let row = Math.floor((Math.min(y1, y2) - pad) / 256);
          row <= Math.floor((Math.max(y1, y2) + pad) / 256);
          row++
        ) {
          const id = [z, col, row].join("/");
          if (!plan.has(id))
            plan.set(id, { id, start: i * 25, end: i * 25, state: "pending" });
          plan.get(id).end = Math.min(
            (r.path.length - 1) * 25,
            i * 25 + (j + 1) * 5,
          );
        }
    }
  }
  return plan;
}

// Cache probes never contact VWorld. Only cache misses incur the network delay.
function loader28(disk, offline, local, only = false) {
  let last = 0;
  return Object.assign(
    async (id, signal, record) => {
      signal.throwIfAborted();
      if (offline) {
        const file = local.get(id);
        if (!file) return;
        if (record) record.state = "local";
        return typeof file === "function" ? file() : file;
      }
      const url = "tiles/Satellite/" + id;
      const request = (path) =>
        fetch(path, {
          signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
          referrerPolicy: "no-referrer",
        });
      if (disk) {
        const cached = await request(url + "?cache=only");
        if (cached.status === 200) {
          if (record) record.state = "hit";
          return cached.blob();
        }
        if (cached.status !== 204) throw Error("캐시 검사 실패");
      }
      if (only) return;
      const wait = last + 160 - Date.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      signal.throwIfAborted();
      last = Date.now();
      const response = await request(
        disk ? url : tile24("Satellite", ...id.split("/").map(Number)),
      );
      if (!response.ok) throw Error("수신 실패");
      if (record)
        record.state = response.headers.get("X-Tile-Cache") || "transient";
      return response.blob();
    },
    { local: offline || only },
  );
}

async function batch28(plan, load, signal, progress) {
  let errors = 0,
    n = 0;
  const stats = {};
  for (const t of plan.values()) {
    t.state = "pending";
    delete t.bytes;
  }
  for (const t of plan.values()) {
    signal.throwIfAborted();
    let bitmap;
    try {
      const blob = await load(t.id, signal, t);
      if (!blob) t.state = "missing";
      else {
        if (load.local && t.state === "local") {
          bitmap = await createImageBitmap(blob);
          if (bitmap.width !== 256 || bitmap.height !== 256) throw Error();
        }
        t.bytes = blob.size;
      }
    } catch (e) {
      signal.throwIfAborted();
      t.state = "failed";
    } finally {
      bitmap?.close();
    }
    stats[t.state] = (stats[t.state] ?? 0) + 1;
    progress(++n, stats);
    if (
      !load.local &&
      ["failed", "write-error", "transient"].includes(t.state)
    ) {
      if (++errors >= 8)
        throw Error(
          "8장 연속 저장 실패 · 연결, 캐시 정책과 디스크 공간을 확인하세요.",
        );
    } else errors = 0;
    if (n % 50 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return stats;
}

// Read only the central directory. Each tile is inflated on demand, with
// bounded output. Accept normal ZIPs or contiguous .zip.001 ... file slices.
async function archive28(files, defaultZ) {
  const groups = new Map(),
    tiles = new Map();
  for (const f of files) {
    const volume = f.name.match(/^(.+)\.z([0-9]{2,3})$/i);
    const m = f.name.match(/^(.+\.zip)(?:\.(\d{3}))?$/i);
    if (!m && !volume)
      throw Error("ZIP, .z01 또는 .zip.001 형식을 선택하세요.");
    const key = (volume ? volume[1] + ".zip" : m[1]).toLowerCase();
    if (!groups.has(key)) groups.set(key, new Map());
    const parts = groups.get(key),
      i = volume ? -Number(volume[2]) : Number(m[2] ?? 0);
    if (!i && (volume || m[2])) throw Error("분할 번호는 1부터 시작합니다.");
    if (parts.has(i)) throw Error("분할 파일 중복");
    parts.set(i, f);
  }
  const read = async (f, a, n) =>
      new DataView(await f.slice(a, a + n).arrayBuffer()),
    u = (v, i) => v.getUint16(i, true),
    l = (v, i) => v.getUint32(i, true);
  for (const [name, parts] of groups) {
    const offsets = [0],
      pieces = [];
    if ([...parts.keys()].some((n) => n < 0)) {
      if (!parts.has(0)) throw Error("마지막 .zip도 함께 선택하세요.");
      for (let n = 1; n < parts.size; n++) {
        const part = parts.get(-n);
        if (!part)
          throw Error("분할 누락 · .z01부터 .zip까지 함께 선택하세요.");
        offsets.push(offsets.at(-1) + part.size);
        pieces.push(part);
      }
      pieces.push(parts.get(0));
    } else if (parts.has(0) && parts.size !== 1)
      throw Error("원본 ZIP과 분할 파일을 따로 선택하세요.");
    const f = pieces.length
      ? new Blob(pieces)
      : (parts.get(0) ??
        new Blob(
          Array.from({ length: parts.size }, (_, i) => {
            if (!parts.has(i + 1))
              throw Error("분할 파일 누락 · 001부터 모두 선택하세요.");
            return parts.get(i + 1);
          }),
        ));
    const fallback = name.match(/^(?:z)?(18|19)\b|^(18|19)_/i);
    const v = await read(f, Math.max(0, f.size - 65557), 65557);
    let i = v.byteLength - 22;
    while (i >= 0 && l(v, i) !== 0x06054b50) i--;
    if (i < 0 || u(v, i + 10) === 65535 || l(v, i + 12) > 5e7)
      throw Error(
        "ZIP 끝을 찾을 수 없거나 ZIP64입니다. 압축을 풀고 폴더로 여세요.",
      );
    if (u(v, i + 4) !== offsets.length - 1 || u(v, i + 6) >= offsets.length)
      throw Error("분할 ZIP 디스크 번호 오류 · 모든 조각을 선택하세요.");
    const c = await read(f, offsets[u(v, i + 6)] + l(v, i + 16), l(v, i + 12)),
      utf = new TextDecoder();
    for (let j = 0; j < c.byteLength;) {
      if (l(c, j) !== 0x02014b50) throw Error("ZIP 목차 오류");
      const path = utf
        .decode(new Uint8Array(c.buffer, j + 46, u(c, j + 28)))
        .replaceAll("\\", "/");
      const disk = u(c, j + 34);
      if (disk >= offsets.length) throw Error("분할 ZIP 디스크 누락");
      const off = offsets[disk] + l(c, j + 42),
        size = l(c, j + 20),
        len = l(c, j + 24),
        mode = u(c, j + 10),
        flags = u(c, j + 8);
      j += 46 + u(c, j + 28) + u(c, j + 30) + u(c, j + 32);
      const m = path.match(
        /(?:^|\/)(?:(18|19)\/)?(\d{6})\/(\d{6})\.(?:jpe?g|png)$/i,
      );
      if (!m) continue;
      const id = [
        m[1] ?? fallback?.[1] ?? fallback?.[2] ?? defaultZ,
        m[2],
        m[3],
      ].join("/");
      if (size > 2e6 || len > 2e6 || flags & 1 || ![0, 8].includes(mode))
        throw Error("지원하지 않는 타일 압축 방식 또는 크기");
      tiles.set(id, async () => {
        const h = await read(f, off, 30),
          a = off + 30 + u(h, 26) + u(h, 28),
          b = f.slice(a, a + size);
        if (l(h, 0) !== 0x04034b50 || b.size !== size) throw Error("타일 오류");
        if (!mode) return b;
        const reader = b
            .stream()
            .pipeThrough(new DecompressionStream("deflate-raw"))
            .getReader(),
          chunks = [];
        let sum = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if ((sum += value.length) > len) {
            await reader.cancel();
            throw Error("압축 길이 오류");
          }
          chunks.push(value);
        }
        if (sum !== len) throw Error("타일 손상");
        return new Blob(chunks);
      });
    }
  }
  if (!tiles.size) throw Error("Z18/19 XYZ 이미지가 없습니다.");
  return tiles;
}
