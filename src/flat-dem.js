// 指定した範囲の地形 (DEM) を海面の高さまで下げる DEM プロバイダ
//
// 標高データには橋の上面が地形として焼き込まれていて、橋のモデルを置くと海の上に
// 土手のような地形が見えてしまう。Mapray Cloud の標準 DEM をそのまま取り、
// 橋の下の範囲だけ標高を下げてから Mapray に渡す。
//
// DEM タイルは Web メルカトルの z/x/y で、1 枚 257×257 点。
// 形式（DemBinary）:
//   v1: ヘッダー 105 バイト。4 バイト目からタイルの最小・最大標高 (float32)。
//       本体は 16 ビットの量子化値（65535 は NaN）で、標高 = 値 × (最大 − 最小) / 65534 + 最小
//   v0: ヘッダー 96 バイト。本体は float32
//   どちらも先頭 4 バイトは、タイルを四分割した各領域の下に、あと何段細かいタイルがあるか（0 なら終わり）。
//   Mapray はこれを見て次の段を読みに行くので、小さくすると、そこで読み込みが止まる
// 下げるだけなので、タイルの最小・最大やその他の要約値はそのまま使える（範囲の内側に収まる）

import mapray from "@mapray/mapray-js";

const SIZE = 257;

function pointInPolygon(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * @param base   元の DEM プロバイダ
 * @param areas  [{ ring: [[経度, 緯度], ...], height: 下げる高さ (m) }]
 * @param options.maxLevel  読み込む最大のレベル。これより細かいタイルは読まない（Infinity で打ち切りなし）
 * @param options.near      { bbox: [西, 南, 東, 北], farMaxLevel } を渡すと、この範囲の外は farMaxLevel で打ち切る
 */
export function createFlattenedDemProvider(base, areas, { maxLevel = Infinity, near = null } = {}) {
  const boxes = areas.map((a) => {
    const lons = a.ring.map((p) => p[0]);
    const lats = a.ring.map((p) => p[1]);
    return { ...a, w: Math.min(...lons), e: Math.max(...lons), s: Math.min(...lats), n: Math.max(...lats) };
  });
  let major = 1;

  return new mapray.DemProvider({
    async init(options) {
      const info = await base.init(options);
      major = Number(String(info.version ?? "1.0").split(".")[0]);
      return info;
    },
    async requestTile(z, x, y, options) {
      const buffer = await base.requestTile(z, x, y, options);
      const n = 2 ** z;
      const tileLon = (tx) => (tx / n) * 360 - 180;
      const tileLat = (ty) => Math.atan(Math.sinh(Math.PI * (1 - (2 * ty) / n))) * 180 / Math.PI;

      // 四分割した領域（左上・右上・左下・右下の順）ごとに、下の段数を上限までに抑える
      const levels = new Uint8Array(buffer, 0, 4);
      for (let i = 0; i < 4; i++) {
        const qx = x + (i % 2) / 2, qy = y + (i >> 1) / 2;
        const isNear = !near || (
          tileLon(qx + 0.5) >= near.bbox[0] && tileLon(qx) <= near.bbox[2]
          && tileLat(qy) >= near.bbox[1] && tileLat(qy + 0.5) <= near.bbox[3]);
        const max = isNear ? maxLevel : Math.min(maxLevel, near.farMaxLevel);
        levels[i] = Math.min(levels[i], Math.max(max - z, 0));
      }
      const w = tileLon(x), e = tileLon(x + 1), north = tileLat(y), south = tileLat(y + 1);
      const hits = boxes.filter((b) => b.e >= w && b.w <= e && b.n >= south && b.s <= north);
      if (!hits.length) return buffer;

      const out = buffer.slice(0);
      const view = new DataView(out);
      let get, set;
      if (major >= 1) {
        const hmin = view.getFloat32(4, true);
        const hmax = view.getFloat32(8, true);
        if (Number.isNaN(hmin)) return buffer;
        const factor = (hmax - hmin) / 65534;
        get = (i) => {
          const v = view.getUint16(105 + i * 2, true);
          return v === 65535 ? NaN : v * factor + hmin;
        };
        set = (i, h) => {
          const q = factor > 0 ? Math.round((h - hmin) / factor) : 0;
          view.setUint16(105 + i * 2, Math.min(Math.max(q, 0), 65534), true);
        };
      }
      else {
        get = (i) => view.getFloat32(96 + i * 4, true);
        set = (i, h) => view.setFloat32(96 + i * 4, h, true);
      }

      for (let v = 0; v < SIZE; v++) {
        const lat = tileLat(y + v / (SIZE - 1));
        for (let u = 0; u < SIZE; u++) {
          const lon = tileLon(x + u / (SIZE - 1));
          for (const b of hits) {
            if (lon < b.w || lon > b.e || lat < b.s || lat > b.n) continue;
            if (!pointInPolygon(lon, lat, b.ring)) continue;
            const i = v * SIZE + u;
            const h = get(i);
            if (h > b.height) set(i, b.height); // 下げるだけ
          }
        }
      }
      return out;
    },
  });
}
