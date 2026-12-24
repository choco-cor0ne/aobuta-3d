"""PLATEAU の道路（tran LOD1）から国道・県道だけを抜き出して public/data/roads.json にする

夜に道路を光らせるためのデータ。PLATEAU の道路は道路区域の面（ポリゴン）で、ベクトルタイル（MVT）で
配られている。そのままでは重い（ズーム 14 のタイル 1 枚が数 MB）ので、前もって
  - 国道・都道府県道だけ残す（市町村道・不明は捨てる）
  - タイルのふち（バッファ）ではみ出した部分を切り落とす（隣のタイルと重ならないように）
  - 頂点を間引く（ダグラス・ポイカー、SIMPLIFY_M）
したうえで JSON にする。精度が足りるのはズーム 14 以上（13 以下は座標が 512 刻みで 1 マス約 20 m）。

使い方:
  python tools/roads.py public/data/roads.json

出力: { "source": 出典, "roads": [ { "c": "国道" | "県道", "r": [[経度, 緯度, ...], ...] } ] }
  r はリングの並び。先頭が外周、続くのは穴（MVT の向きで判定）。
出典: 「3D都市モデル（Project PLATEAU）藤沢市（2025年度）・鎌倉市（2024年度）」（国土交通省）
"""
import json
import math
import struct
import sys
import urllib.request

SOURCES = [
    ("藤沢市", "https://assets.cms.plateau.reearth.io/assets/60/ed4848-c5d5-45bc-a00b-5186318f1477/14205_fujisawa-shi_city_2025_citygml_1_op_tran_mvt_lod1"),
    ("鎌倉市", "https://assets.cms.plateau.reearth.io/assets/60/b2b720-bceb-433d-8f75-47c0ee7dbcc9/14204_kamakura-shi_city_2024_citygml_1_op_tran_mvt_lod1"),
]
CREDIT = "「3D都市モデル（Project PLATEAU）藤沢市（2025年度）・鎌倉市（2024年度）」（国土交通省）を加工して作成"
ZOOM = 14
BBOX = (139.40, 35.27, 139.61, 35.44)  # 西, 南, 東, 北（両市が入る範囲）
CLASSES = {"一般国道": "国道", "高速自動車国道": "国道", "都道府県道": "県道"}
SIMPLIFY_M = 0.8


# ---- MVT の読み取り（protobuf を手で解く） -------------------------------------

def _varint(b, i):
    r = s = 0
    while True:
        c = b[i]
        i += 1
        r |= (c & 0x7F) << s
        s += 7
        if c < 0x80:
            return r, i


def _fields(b):
    i, n = 0, len(b)
    while i < n:
        k, i = _varint(b, i)
        f, t = k >> 3, k & 7
        if t == 0:
            v, i = _varint(b, i)
        elif t == 2:
            ln, i = _varint(b, i)
            v = b[i:i + ln]
            i += ln
        elif t == 5:
            v = b[i:i + 4]
            i += 4
        elif t == 1:
            v = b[i:i + 8]
            i += 8
        else:
            raise ValueError(f"wire type {t}")
        yield f, v


def _packed(b):
    out, i = [], 0
    while i < len(b):
        v, i = _varint(b, i)
        out.append(v)
    return out


def _zz(v):
    return (v >> 1) ^ -(v & 1)


def _value(b):
    for f, v in _fields(b):
        if f == 1:
            return v.decode()
        if f == 2:
            return struct.unpack("<f", v)[0]
        if f == 3:
            return struct.unpack("<d", v)[0]
        if f in (4, 5):
            return v
        if f == 6:
            return _zz(v)
        if f == 7:
            return bool(v)
    return None


def read_polygons(buf):
    """(属性, extent, リングの並び) を返す。リングは [(x, y), ...]（タイル座標）"""
    for f, layer in _fields(buf):
        if f != 3:
            continue
        keys, vals, feats, extent = [], [], [], 4096
        for f2, v2 in _fields(layer):
            if f2 == 3:
                keys.append(v2.decode())
            elif f2 == 4:
                vals.append(_value(v2))
            elif f2 == 5:
                extent = v2
            elif f2 == 2:
                feats.append(v2)
        for fb in feats:
            tags, geom, gtype = [], [], 0
            for f3, v3 in _fields(fb):
                if f3 == 2:
                    tags = _packed(v3)
                elif f3 == 3:
                    gtype = v3
                elif f3 == 4:
                    geom = _packed(v3)
            if gtype != 3:  # ポリゴンだけ
                continue
            props = {keys[tags[j]]: vals[tags[j + 1]] for j in range(0, len(tags), 2)}
            rings, cur, x, y, i = [], None, 0, 0, 0
            while i < len(geom):
                cmd, cnt = geom[i] & 7, geom[i] >> 3
                i += 1
                if cmd == 7:  # ClosePath
                    if cur:
                        rings.append(cur)
                    cur = None
                    continue
                for _ in range(cnt):
                    x += _zz(geom[i])
                    y += _zz(geom[i + 1])
                    i += 2
                    if cmd == 1:  # MoveTo
                        if cur:
                            rings.append(cur)
                        cur = [(x, y)]
                    else:
                        cur.append((x, y))
            if cur:
                rings.append(cur)
            yield props, extent, rings


# ---- 幾何 ---------------------------------------------------------------------

def clip_ring(ring, lo, hi):
    """リングを正方形 [lo, hi]² で切る（サザーランド・ホッジマン）"""
    def clip(pts, inside, cross):
        out = []
        for k in range(len(pts)):
            a, b = pts[k - 1], pts[k]
            ia, ib = inside(a), inside(b)
            if ib:
                if not ia:
                    out.append(cross(a, b))
                out.append(b)
            elif ia:
                out.append(cross(a, b))
        return out

    def at_x(xv):
        return lambda a, b: (xv, a[1] + (b[1] - a[1]) * (xv - a[0]) / (b[0] - a[0]))

    def at_y(yv):
        return lambda a, b: (a[0] + (b[0] - a[0]) * (yv - a[1]) / (b[1] - a[1]), yv)

    pts = ring
    for inside, cross in (
        (lambda p: p[0] >= lo, at_x(lo)), (lambda p: p[0] <= hi, at_x(hi)),
        (lambda p: p[1] >= lo, at_y(lo)), (lambda p: p[1] <= hi, at_y(hi)),
    ):
        if not pts:
            break
        pts = clip(pts, inside, cross)
    return pts


def signed_area(pts):
    return sum(pts[k - 1][0] * pts[k][1] - pts[k][0] * pts[k - 1][1] for k in range(len(pts))) / 2


def simplify(pts, tol):
    """ダグラス・ポイカー（閉じたリング。座標は m）"""
    if len(pts) < 4:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[len(pts) // 2] = True
    stack = [(0, len(pts) // 2), (len(pts) // 2, len(pts) - 1)]
    keep[-1] = True
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]
        bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        ln = math.hypot(dx, dy) or 1e-9
        best, bi = -1, -1
        for k in range(a + 1, b):
            d = abs(dy * (pts[k][0] - ax) - dx * (pts[k][1] - ay)) / ln
            if d > best:
                best, bi = d, k
        if best > tol:
            keep[bi] = True
            stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


def tile_range(z):
    n = 2 ** z
    def tx(lon):
        return int((lon + 180) / 360 * n)
    def ty(lat):
        return int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    w, s, e, nn = BBOX
    return range(tx(w), tx(e) + 1), range(ty(nn), ty(s) + 1)


def main(out):
    n = 2 ** ZOOM
    xs, ys = tile_range(ZOOM)
    roads = []
    for city, base in SOURCES:
        for x in xs:
            for y in ys:
                url = f"{base}/{ZOOM}/{x}/{y}.mvt"
                try:
                    buf = urllib.request.urlopen(url, timeout=120).read()
                except Exception:
                    continue  # 市の外のタイルは無い
                count = 0
                feats = []
                for props, extent, rings in read_polygons(buf):
                    cls = CLASSES.get(props.get("tran_function"))
                    if cls:
                        feats.append((cls, extent, rings))
                for cls, extent, rings in feats:
                    # タイル座標 → 経緯度。間引きは m で（緯度 35° 付近の近似）
                    def to_lonlat(p):
                        lon = (x + p[0] / extent) / n * 360 - 180
                        lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + p[1] / extent) / n))))
                        return lon, lat
                    out_rings = []
                    for ring in rings:
                        ring = clip_ring(ring, 0, extent)
                        if len(ring) < 3:
                            continue
                        area = signed_area(ring)
                        if abs(area) < 1e-6:
                            continue
                        ll = [to_lonlat(p) for p in ring]
                        m = [((lo - 139.5) * 91000, (la - 35.3) * 111000) for lo, la in ll]
                        keep = simplify(m + [m[0]], SIMPLIFY_M)[:-1]
                        if len(keep) < 3:
                            continue
                        ll = [(lo / 91000 + 139.5, la / 111000 + 35.3) for lo, la in keep]
                        flat = [round(v, 6) for pt in ll for v in pt]
                        # MVT の外周は（y が下向きの座標で）正の面積。外周が来たら新しい道路にする
                        if area > 0 or not out_rings:
                            if out_rings:
                                roads.append({"c": cls, "r": out_rings})
                            out_rings = [flat]
                        else:
                            out_rings.append(flat)
                    if out_rings:
                        roads.append({"c": cls, "r": out_rings})
                    count += 1
                print(f"{city} {ZOOM}/{x}/{y}: {count}", file=sys.stderr)
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"source": CREDIT, "roads": roads}, f, ensure_ascii=False, separators=(",", ":"))
    verts = sum(len(r) // 2 for rd in roads for r in rd["r"])
    print(f"{len(roads)} 本, 頂点 {verts}", file=sys.stderr)


if __name__ == "__main__":
    main(sys.argv[1])
