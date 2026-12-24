"""OpenStreetMap の線路から江ノ電・東海道線・小田急線を抜き出して public/data/railways.json にする

使い方:
  1. Overpass API で、江ノ電・東海道線・小田急線の路線（route リレーション）に属する線路を取る
       [out:json];
       rel[route~"^(train|railway|tram|light_rail)$"][name~"江ノ|東海道|小田急"](35.29,139.38,35.41,139.56)->.r;
       .r out body;
       way(r.r)[railway~"rail|tram|light_rail"](35.29,139.38,35.41,139.56);
       out tags geom;
  2. python tools/railways.py <取得した JSON> public/data/railways.json

線路の way には路線名が付いていないことが多いので、どのリレーションのメンバーかで振り分ける。
出力: { "lines": [ { "key": "enoden" | "tokaido" | "odakyu", "name": ..., "segments": [[経度, 緯度, ...], ...] } ] }
データは © OpenStreetMap contributors（ODbL）
"""
import json
import sys

LINES = [
    # key, 表示名, リレーションの name に含まれる語、含まれてはいけない語、北の端（緯度。これより北は切る）
    ("enoden", "江ノ電", ["江ノ島電鉄", "江ノ電"], [], None),
    ("tokaido", "東海道線", ["東海道"], ["新幹線", "貨物"], 35.36),   # 大船の先（戸塚方面）は出さない
    ("odakyu", "小田急線", ["小田急"], [], 35.3976),                   # 湘南台駅（ホームの北端あたり）まで
]


def main(src, out):
    data = json.load(open(src, encoding="utf-8"))
    ways = {e["id"]: e for e in data["elements"] if e["type"] == "way"}
    rels = [e for e in data["elements"] if e["type"] == "relation"]
    result = []
    for key, label, words, ng, north in LINES:
        ids = set()
        for r in rels:
            name = r.get("tags", {}).get("name", "")
            if any(w in name for w in words) and not any(w in name for w in ng):
                print(f"  {label}: relation {r['id']} {name}")
                ids |= {m["ref"] for m in r.get("members", []) if m["type"] == "way"}
        # way 自体に名前がある場合も拾う
        for w in ways.values():
            name = w.get("tags", {}).get("name", "")
            if any(x in name for x in words) and not any(x in name for x in ng):
                ids.add(w["id"])
        segments = []
        for wid in sorted(ids):
            w = ways.get(wid)
            if not w or "geometry" not in w:
                continue
            seg = []
            for p in w["geometry"]:
                # 範囲外の点は null になる。北の端より先の点も捨てて、そこで線を切る
                if p and (north is None or p["lat"] <= north):
                    seg += [round(p["lon"], 6), round(p["lat"], 6)]
                else:
                    if len(seg) >= 4:
                        segments.append(seg)
                    seg = []
            if len(seg) >= 4:
                segments.append(seg)
        result.append({"key": key, "name": label, "segments": segments})
        print(label, len(segments), "本")
    json.dump({"source": "© OpenStreetMap contributors (ODbL)", "lines": result},
              open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
