# 青ブタシリーズ 聖地3Dマップ

**地図を開く → https://choco-cor0ne.github.io/aobuta-3d/**

「青春ブタ野郎」シリーズの舞台（藤沢・湘南）を Mapray で 3D 表示する、ファンメイドの非公式地図です。

- ピンを押すと地上視点へ移動し、パネルにアニプレックス公式 YouTube の動画を表示
- 夏・冬と、朝・昼・夕・夜の時間帯で光を切り替え（日付はどちらも満月の日: 夏 2026-07-29、冬 2026-12-24。夜は満月と星空）
- スマホのタッチ操作に対応（1 本指でパン、ピンチでズーム、2 本指でひねって回転・上下に動かして傾ける、タップで選択）

## 開発

```powershell
npm install
copy .env.example .env.local   # トークンを書き込む
npm run dev                    # http://localhost:5173/
```

| 変数 | 内容 |
|---|---|
| `VITE_MAPRAY_ACCESS_TOKEN` | Mapray Cloud の組織トークン（地形 DEM の取得に使う） |

建物と橋は PLATEAU 配信サービス（https://api.plateauview.mlit.go.jp ）の 3D Tiles（建物: 藤沢市・鎌倉市の LOD2、橋: 藤沢市の LOD3。どちらもテクスチャ付き）を直接読み込むので、Mapray Cloud への登録は不要です。3D Tiles の高さは楕円体高なので、ジオイド高（37.19 m）だけ下げて Mapray の地形（標高）に合わせています。江の島の橋などの下は、地形を海面まで下げています（`main.js` の `BRIDGE_FLATS`）。

地形は容量を抑えるため、藤沢〜鎌倉はレベル 15、その外はレベル 9 で読み込みを打ち切っています（`main.js` の `DEM_MAX_LEVEL` と `DEM_NEAR`）。数字を大きくすると細かくなり、容量が増えます。

## 聖地データの編集

`src/data/spots.js` に 1 地点 1 オブジェクトで書きます。

### 視点の調整

下の「調整モード」で地図をいい角度にして「今の視点を記録」を押し、出てきた `view` を貼り付けます。`view: { heading: 200 }` のように向きだけ書くと、上空から見下ろす視点になります。

```js
view: { camera: { longitude: 139.48, latitude: 35.30, height: 12.3 }, angle: { pitch: 92, yaw: -170 } },
```

### 登場シーン（視聴の進み具合での絞り込み）

地点ごとの `appearances` に、作品（`WORKS` のキー）・話数・シーンを並べます。メニューの「話数で絞り込む」で編（TV の話数の範囲・劇場版）を選ぶと、合う地点だけがピンと一覧に出て、パネルにもそのシーンだけが出ます。

- ここまで（ネタバレ防止）… 選んだところまでに出てくる地点
- この巻だけ … 選んだ巻（編）に出てくる地点

表示名は原作タイトルの編で出します（例: プチデビル後輩 第5・6話）。編と話数の対応は `ARCS` にあります。選択はブラウザに保存されます。

```js
appearances: [
  { work: "bunny", eps: [5, 6], scene: "…", video: { key: "petit", start: 95 } },
  { work: "odekake", scene: "…" }, // 劇場版は eps を省く
],
```

### 動画

`video: { key, start }` の `start` に秒数を入れると、その場面から再生されます。動画の候補は `VIDEOS` にあり、省いた場合は作品の既定の動画になります。

パネル下の「この話のショート動画」は、`src/data/shorts.js`（アニプレックス チャンネルのショート一覧）から、その地点が登場する作品・話数のものを出しています。話数で対応づけているだけなので、その場所の場面とは限りません。

### 海・月・星

- 海は `WaterPolygonEntity` で相模湾を 1 枚の水面として描いています（`main.js` の `SEA_OUTLINE`）。海の DEM が 0m なので、水面は 1m に置いています。
- 月と星は Mapray 公式サンプルの素材（resource.mapray.com）を使い、選んだ時間帯の時刻から月の位置と星空の向きを計算しています（`src/sun.js`）。

### 出典

`src/data/sources.js` に追加し、地点の `sources` にキーを書くと、パネルと「参考文献・クレジット」に表示されます。


### 調整モード（開発サーバーだけ）

`http://localhost:5173/?adjust`（スマホは `http://<PC の IP>:5173/?adjust`）で開くと、画面上に調整パネルが出ます。

1. 地点を選ぶ
2. 地図をタップすると、その場所の座標と、建物ならその名前と ID が出る
3. 「ピンをここに」「この建物を追加」「今の視点を記録」で、直したい内容を集める
4. 「コピー」して、チャットに貼る（コピーできないときは文字欄を長押し）

本番のビルドには入りません（`src/adjust.js`）。

### 動画のタイムスタンプ・聖地の建物

- 地点の場面に `video: { key: "bunny", start: 196 }` のように `start`（秒）を書くと、その時刻から再生し、動画名の横に「3:16 から」と出ます。
- 地点に `buildings: [{ id, box }]` を書くと、地点を選んでカメラが着いたら、その建物を黄色く 3 回点滅させ、元の色に戻します（点滅の回数・速さは `src/night-lights.js` の `SELECTED`）。`id` は PLATEAU の建物の `gml_id`、`box` は外接長方形 [西, 南, 東, 北]。開発中のブラウザで建物を `viewer.viewer.pick(...)` して `tile_content.getFeatureProperties(tile_feature_id)` で調べられます。

### 鉄道の線（江ノ電・東海道線・小田急線）

`public/data/railways.json` を地表に沿わせた太線で描きます（メニューのチェックで表示・非表示）。データは OpenStreetMap の線路（江ノ電は `railway=light_rail` の「江ノ島電鉄」、東海道線は `railway=rail` の「東海道本線」、小田急線は「小田急江ノ島線」など名前に「小田急」を含む路線）を Overpass API で取り、`tools/railways.py` で変換したものです（© OpenStreetMap contributors）。

### 夜の明かり（窓・シーキャンドル・道路）

夕方と夜は、街に明かりをともします（夕方は夜の 4 割）。
夕方は、暗くなりすぎないよう太陽の高さを 5° にしています（夏 18:15・冬 16:00。`src/main.js` の `SEASONS`）。

iPhone など大気の品質が low の端末では、Mapray が地表を照らさず夜も航空写真が昼の明るさのままになるため、夜だけ航空写真を外して地面を暗い色一色にします（`src/main.js` の `NIGHT_GROUND_COLOR`）。PC では夜も航空写真のままです。

- 建物の窓: 3D Tiles の `MaterialHook`（`src/night-lights.js`）で、壁に窓の格子を描き、ランダムな窓を光らせます。窓以外も、テクスチャの色をわずかに出します。江の島シーキャンドルは骨組み（テクスチャの白いところ）を光らせます（色は `LANDMARK` で変えられます）
- 道路: `public/data/roads.json` の国道・県道を、地表に貼った面でうっすら光らせます。データは PLATEAU の道路（LOD1、ベクトルタイル）から `python tools/roads.py public/data/roads.json` で抜き出したものです（「3D都市モデル（Project PLATEAU）藤沢市（2025年度）・鎌倉市（2024年度）」（国土交通省））

## 公開（GitHub Pages）

`.github/workflows/deploy.yml` で main への push 時にビルドして公開します。

1. Settings → Pages → Source を「GitHub Actions」にする
2. Settings → Secrets and variables → Actions に `VITE_MAPRAY_ACCESS_TOKEN`（Secret）を登録する

トークンはビルド後の JavaScript に埋め込まれ、閲覧者から見える点に注意してください。

## ライセンスとデータの出典

コードは MIT License（`LICENSE`）です。次のデータには、それぞれの提供元の条件が適用されます。

- 建物・橋・道路（`public/data/roads.json`）: 「3D都市モデル（Project PLATEAU）藤沢市（2025年度）・鎌倉市（2024年度）」（国土交通省）。道路は加工して作成
- 鉄道の線（`public/data/railways.json`）: © OpenStreetMap contributors。このファイルは [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) で提供
- 画面では、右下の「Data attributions」と「参考文献・クレジット」に表示

## 実装メモ

- Mapray JS / UI 1.0.0。API はインストール済みパッケージの `src` と https://mapray.com/documents/ で確認
- タッチ操作（`src/touch.js`）は `StandardUIViewer` の内部変数を直接動かしているため、`@mapray/ui` を更新したら動作確認が必要
- 太陽方向（`src/sun.js`）は低精度の天文暦式で計算し、`viewer.sun.setSunDirection()` に渡している

## 最初の読み込み画面

開いた直後はプログレスバー（上限の時間に合わせて伸びる）を出し、最初の景色の航空写真がほぼそろったら、ふわっと地図に切り替えます。そろわなくても、最長 5 秒で切り替えます（`src/boot.js` の `MAX_WAIT`）。その間も聖地一覧は使えます。そろったとみなす目安は `src/main.js` の `READY`、消える速さは `src/style.css` の `#loading` の `transition` で変えられます。

## iPhone のメモリ対策

iPhone の Safari はメモリを使いすぎるとページを落とす（「問題が発生しました」）ので、軽い端末（大気の品質が low / minimal）では次のようにしています（`src/main.js`）。

- 3D Tiles（PLATEAU の建物）を手元に残す量を 160 MB までにする（`LIGHT_DEVICE_TILES_CACHE_MB`。自動の値は 384 MB）
- 描画の解像度比を 1.5 までにする（`PIXEL_RATIO_MAX.light`）
- タッチ端末では、パネルの動画は最初サムネイルだけを出し、押したら YouTube の埋め込みを読み込む（`VIDEO_TAP_TO_LOAD`）
