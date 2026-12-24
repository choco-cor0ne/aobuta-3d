// 青ブタシリーズ 聖地3Dマップ
// Mapray JS 1.0 の使い方は https://mapray.com/documents/ を参照
import mapray from "@mapray/mapray-js";
import maprayui from "@mapray/ui";

import { SPOTS, WORKS, ARCS, arcOf, VIDEOS, COMMON_SOURCES } from "./data/spots.js";
import { SOURCES } from "./data/sources.js";
import { shortsFor } from "./data/shorts.js";
import {
  sunDirectionGocs, moonDirectionGocs,
  gmstDegree, jstDate,
} from "./sun.js";
import { enableTouch } from "./touch.js";
import { createFlattenedDemProvider } from "./flat-dem.js";
import { createNightLights } from "./night-lights.js";

const ACCESS_TOKEN = import.meta.env.VITE_MAPRAY_ACCESS_TOKEN ?? "";
// 地形 (DEM) をどこまで細かく読み込むか（タイルのレベル。元のデータは 17 前後まである）。
// 聖地のある藤沢〜鎌倉（bbox: 西・南・東・北）は DEM_MAX_LEVEL、その外（遠くの山など）は farMaxLevel で打ち切る。
// 数字を大きくすると細かくなって容量が増える。Infinity で打ち切りなし。
const DEM_MAX_LEVEL = 15;
const DEM_NEAR = { bbox: [139.42, 35.28, 139.58, 35.42], farMaxLevel: 9 };

const OVERVIEW = {
  camera: { longitude: 139.505, latitude: 35.225, height: 6500 },
  lookat: { longitude: 139.485, latitude: 35.33, height: 0 },
};
const IS_TOUCH = matchMedia("(pointer: coarse)").matches;
const isNarrow = () => matchMedia("(max-width: 720px)").matches;

// ---------------------------------------------------------------
// 橋の下の地形を下げる範囲
// ---------------------------------------------------------------

// 橋（PLATEAU の 3D Tiles）の下に地形が盛り上がって見えないよう、標高を海面まで下げる範囲
// （橋の向きに沿った長方形。岸にかかる両端は除いてある）。
// PLATEAU の CityGML の橋の頂点から求めた
const BRIDGE_FLATS = [
  {
    name: "江の島弁天橋",
    flat: [[139.4816073, 35.3026141], [139.482928, 35.3054926], [139.4824641, 35.3056356], [139.4811434, 35.3027571]],
  },
  {
    name: "江の島大橋",
    flat: [[139.4820213, 35.3031158], [139.4830896, 35.3054331], [139.4825902, 35.3055878], [139.4815218, 35.3032706]],
  },
  {
    name: "境川の歩道橋（片瀬江ノ島駅前）",
    flat: [[139.4845771, 35.3081337], [139.4839868, 35.308585], [139.4836459, 35.3082854], [139.4842362, 35.3078341]],
  },
  {
    name: "境川の道路橋（片瀬江ノ島駅前）",
    flat: [[139.4842087, 35.3079144], [139.4830379, 35.3081916], [139.4828148, 35.3075585], [139.4839856, 35.3072812]],
  },
];

// ---------------------------------------------------------------
// Viewer
// ---------------------------------------------------------------

class SeichiViewer extends maprayui.StandardUIViewer {
  constructor(container, token, options, onPick) {
    super(container, token, options);
    this._onPick = onPick;
    this._downAt = null;
    this._lastUpEvent = null;
  }

  onUpdateFrame(delta_time) {
    super.onUpdateFrame(delta_time);
    this.afterCameraUpdate?.(); // カメラを動かした直後に、それに合わせる処理（夜の窓明かり）
    this.checkReady?.(); // 最初の読み込みが済んだか（mapReady）
  }

  onMouseDown(point, event) {
    super.onMouseDown(point, event);
    cancelFly(); // 操作を始めたら自動のカメラ移動はやめる（タッチもここを通る）
    if (event.button === 0) this._downAt = point;
  }

  /**
   * ズーム（ホイール・ピンチ）。@mapray/ui 1.0.0 の updateTranslationOfEyeDirection を元に 2 点を直した:
   *  - カメラ位置を前フレームの行列ではなく _camera_parameter から取る。同じフレームで回転した結果を
   *    上書きしてしまい、2 本指でひねっても向きしか変わらなかったため
   *  - 寄る先が遠すぎる（地平線近くの山など）と 1 回で数 km 飛ぶので、地表からの高さに応じた距離までに抑える
   */
  updateTranslationOfEyeDirection() {
    let zoom = 0;
    if (this._zoom_wheel !== 0) {
      zoom = Math.pow(0.9, this._zoom_wheel);
      this._zoom_wheel = 0;
    } else if (this._translate_eye_drag[1] !== 0) {
      zoom = Math.pow(0.995, this._translate_eye_drag[1]);
      this._translate_eye_drag[1] = 0;
    }
    if (zoom === 0) return;

    const G = mapray.GeoMath;
    const viewer = this.viewer;
    const cam = this._camera_parameter;
    const camPos = new mapray.GeoPoint(cam.longitude, cam.latitude, cam.height).getAsGocs(G.createVector3());
    const ray = viewer.camera.getRay(G.createVector2(this._mouse_down_position));

    const pick = viewer.pick(this._mouse_down_position, { get_b3d_detail: false });
    let center;
    if (pick) {
      center = pick.position;
    } else {
      if (!this._is_underground && zoom < 1.0) return;
      const d = this._is_underground ? 1000 : this._min_zoom_limit;
      center = G.createVector3([ray.position[0] + ray.direction[0] * d, ray.position[1] + ray.direction[1] * d, ray.position[2] + ray.direction[2] * d]);
    }

    const v = G.sub3(center, camPos, G.createVector3());
    let dist = G.length3(v);
    // 遠すぎる点へは寄らない（地表からの高さの 4 倍か 1.5 km の大きいほうまで）
    const ground = viewer.getElevation(new mapray.GeoPoint(cam.longitude, cam.latitude, 0));
    const maxDist = Math.max(4 * (cam.height - ground), 1500);
    if (dist > maxDist) {
      G.scale3(maxDist / dist, v, v);
      dist = maxDist;
    }

    const actualZoom = zoom >= 1.0 ? zoom
      : this._min_zoom_limit < dist * zoom ? zoom
      : this._min_zoom_limit / dist;
    // 新しい位置 = 寄る点 - (寄る点 - カメラ) * actualZoom
    const target = G.add3(camPos, v, G.createVector3());
    G.scale3(actualZoom, v, v);
    const next = new mapray.GeoPoint().setFromGocs(G.sub3(target, v, G.createVector3()));

    const elevation = viewer.getElevation(next);
    if (elevation + this._altitude_range.min > next.altitude) next.altitude = elevation + this._altitude_range.min;
    else if (elevation + this._altitude_range.max < next.altitude) next.altitude = elevation + this._altitude_range.max;

    cam.latitude = next.latitude;
    cam.longitude = next.longitude;
    cam.height = next.altitude;
  }

  onMouseUp(point, event) {
    super.onMouseUp(point, event);
    // canvas と document の両方の mouseup から呼ばれるので 1 回にまとめる
    if (event === this._lastUpEvent) return;
    this._lastUpEvent = event;
    const down = this._downAt;
    this._downAt = null;
    if (down && event.button === 0 && Math.hypot(point[0] - down[0], point[1] - down[1]) < 5) {
      this._onPick(point);
    }
  }
}

const viewer = new SeichiViewer(
  "mapray-container",
  ACCESS_TOKEN,
  {
    camera_position: OVERVIEW.camera,
    lookat_position: OVERVIEW.lookat,
    url_update: false,
    // 標準の DEM のうち、橋の下だけ海面まで下げたもの
    dem_provider: createFlattenedDemProvider(
      new mapray.StandardDemProvider(new mapray.cloud.CloudApiV2(ACCESS_TOKEN).getDefaultDemAsResource()),
      BRIDGE_FLATS.map((m) => ({ ring: m.flat, height: 0 })),
      { maxLevel: DEM_MAX_LEVEL, near: DEM_NEAR },
    ),
    atmosphere: new mapray.Atmosphere(),
    sun_visualizer: new mapray.SunVisualizer(),
    // 月と星（素材は Mapray 公式サンプルと同じもの）
    moon_visualizer: new mapray.MoonVisualizer("https://resource.mapray.com/assets/images/moon.jpg"),
    star_visualizer: new mapray.StarVisualizer(
      "https://resource.mapray.com/assets/data/star75.json",
      "https://resource.mapray.com/assets/images/starmap_512n2.jpg",
    ),
    light_shadow: { enabled: !IS_TOUCH, quality: "medium" },
  },
  (point) => pickAt(point),
);
const mv = viewer.viewer; // mapray.Viewer

// iPhone など軽いプロファイル（大気が low / minimal）の端末は、メモリが少なく、使いすぎると Safari がページを落とす
// （「問題が発生しました」）。PLATEAU の建物はテクスチャ付きで重いので、3D Tiles を手元に残す量を自動の値
// （384 MB）より絞る。元に戻すなら LIGHT_DEVICE_TILES_CACHE_MB を null にする
const IS_LIGHT_DEVICE = ["low", "minimal"].includes(mv.device_profile?.atmosphere);
const LIGHT_DEVICE_TILES_CACHE_MB = 160;
if (IS_LIGHT_DEVICE && LIGHT_DEVICE_TILES_CACHE_MB) {
  mv.overrideDeviceProfile({
    tiles3d: { max_cache_bytes: LIGHT_DEVICE_TILES_CACHE_MB * 1024 * 1024, max_content_bytes: 32 * 1024 * 1024 },
  });
}

enableTouch(viewer, { onTap: (point) => pickAt(point) });

// 右下の著作権表示（Data attributions の並び）に、参考文献へのリンクを足す
// addAttribution は渡した HTML を <a> 要素で包んで並べる
mv.attribution_controller.addAttribution('<span id="open-refs">参考文献・クレジット</span>');
// 表示は Viewer の準備ができてから作られるので、押されたときに判定する（取り込み段階で捕まえる）
document.addEventListener("click", (e) => {
  if (!e.target.closest?.("#open-refs")) return;
  e.preventDefault();
  e.stopPropagation(); // Data attributions のダイアログを開かないように
  document.getElementById("refs").showModal();
}, true);

// 描画の解像度比。自動のプロファイルはスマホ・iPad で 0.8（Retina の 3 倍画面だと実解像度の 1/4 ほど）、
// PC で 1 にするので、ピンや線の文字が粗く見える。端末の比に近づける（重くなりすぎないよう上限あり）
// iPhone など軽い端末（IS_LIGHT_DEVICE）は、描画用の画像のメモリを抑えるため 1.5 まで（2 だと画素数が約 1.8 倍）
const PIXEL_RATIO_MAX = { mobile: 2, desktop: 2, light: 1.5 };
const applyPixelRatio = () => {
  const max = IS_LIGHT_DEVICE ? PIXEL_RATIO_MAX.light
    : matchMedia("(max-width: 720px)").matches ? PIXEL_RATIO_MAX.mobile : PIXEL_RATIO_MAX.desktop;
  mv.setPixelRatio(Math.min(window.devicePixelRatio || 1, max));
  applyPinScale();
};
// ピンの大きさはキャンバスのピクセルで指定するので、解像度比を上げると画面上では小さくなる。
// 比を掛けて、見た目（CSS ピクセル）の大きさをそろえる
const PIN_SIZE = 26;      // CSS ピクセル
const PIN_FONT_SIZE = 16; // 〃（ピンの中の番号）
const applyPinScale = () => {
  const r = mv.pixel_ratio;
  for (const pin of pinOfSpot.values()) {
    pin.setFontSize(PIN_FONT_SIZE * r);
    pin.setSize([PIN_SIZE * r, PIN_SIZE * r]);
  }
};

mv.init_promise.then(() => {
  mv.applyAutoDeviceProfile();
  applyPixelRatio();
  // ブラウザのズームや、別の解像度の画面への移動で比が変わったら当て直す
  addEventListener("resize", applyPixelRatio);
});

// ---------------------------------------------------------------
// PLATEAU の建物と橋（PLATEAU 配信サービスの 3D Tiles を直接読む）
// ---------------------------------------------------------------

// https://docs.plateauview.mlit.go.jp/api/ の 3D Tiles 結合エンドポイント
// spec: <市区町村コード>-<bldg(建物)|brid(橋)>-<LOD>-texture-<年度|latest>
// 年度を固定しておくと、配信側の更新で見た目が急に変わらない
const PLATEAU_TILES = [
  { city: "藤沢市", spec: "14205-bldg-lod2-texture-2025", year: 2025 },
  { city: "鎌倉市", spec: "14204-bldg-lod2-texture-2024", year: 2024 },
  // 橋（江の島弁天橋・江の島大橋・境川の橋など。鎌倉市は橋のデータがない）
  { city: "藤沢市", spec: "14205-brid-lod3-texture-2025", year: 2025 },
];
// PLATEAU の 3D Tiles の高さは楕円体高（標高＋ジオイド高）で、Mapray の地形は標高なので、そのままだと
// ジオイド高のぶん浮く。江の島の橋で同じ点の 3D Tiles と CityGML（標高）を比べると 37.19 m だったので、
// その分だけ鉛直に下げる（藤沢〜鎌倉の範囲では、ジオイド高の差は数十 cm 程度）
const GEOID_HEIGHT = 37.19;
const geoidShift = (() => {
  const lon = (139.50 * Math.PI) / 180, lat = (35.32 * Math.PI) / 180; // 藤沢〜鎌倉の中ほど
  const up = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
  const m = mapray.GeoMath.setIdentity(mapray.GeoMath.createMatrix());
  m[12] = -GEOID_HEIGHT * up[0];
  m[13] = -GEOID_HEIGHT * up[1];
  m[14] = -GEOID_HEIGHT * up[2];
  return m;
})();
// テクスチャのない建物（LOD1 の箱）は真っ白で浮くので、くすんだ半透明の色にする。
// 既定の合成（HIGHLIGHT）はタイルの色にスタイル色を掛けるので、テクスチャ付き（uro:lodType が LOD2.0）は白＝そのまま
const BLDG_PLAIN_COLOR = "#888a7f"; // 暗めの、ほんのり緑がかった灰色（地形の色に寄せる）
const BLDG_PLAIN_ALPHA = 0.8; // 半透明にして、下の航空写真を透かす（1 で不透明）
// 夕方・夜は透かさない（下の暗い航空写真が透けると、窓明かりの街がにごって見える）
// 聖地の建物（地点の buildings）は、地点を選んでカメラが着いたら数回点滅させる（金色のスタイル＋night-lights.js の光）
const BLDG_SELECTED_COLOR = "#ffbf3f";
const bldgStyleState = { alpha: BLDG_PLAIN_ALPHA, selected: [] };
const bldgStyle = ({ alpha, selected }) => {
  const conditions = [];
  if (selected.length) {
    conditions.push([selected.map((id) => `\${gml_id} === '${id}'`).join(" || "), `color('${BLDG_SELECTED_COLOR}')`]);
  }
  conditions.push(["${uro:lodType} === 'LOD2.0'", "color('white')"]);
  conditions.push(["true", `color('${BLDG_PLAIN_COLOR}', ${alpha})`]);
  return { color: { conditions } };
};
const bldgScenes = [];
function applyBldgStyle() {
  const style = bldgStyle(bldgStyleState);
  bldgScenes.forEach((sc) => sc.setStyle(style));
}
// 橋（gml_id が brid_…）は窓明かりのフックを当てないので、スタイルの金色を付けたり外したりして点滅させる
const bridgeScenes = [];
const bridgeStyle = (ids) => ({
  color: {
    conditions: [
      ...(ids.length ? [[ids.map((id) => `\${gml_id} === '${id}'`).join(" || "), `color('${BLDG_SELECTED_COLOR}')`]] : []),
      ["true", "color('white')"], // テクスチャのまま
    ],
  },
});
const setBridgeHighlight = (ids) => bridgeScenes.forEach((sc) => sc.setStyle(bridgeStyle(ids)));
/** 選んだ地点の建物を覚えておく（null で解除）。光らせるのは blinkBuildings() */
let blinkTimer = 0;
let bridgeBlinkTimer = 0;
function highlightBuildings(spot) {
  clearTimeout(blinkTimer);
  clearInterval(bridgeBlinkTimer);
  bldgStyleState.selected = [];
  applyBldgStyle();
  setBridgeHighlight([]);
  // 範囲（box）は夜の光に使う。橋には無いので省く
  nightLights.setSelection((spot?.buildings ?? []).filter((b) => b.box).map((b) => b.box));
}
/** 地点の建物を数回点滅させ、終わったら元の色に戻す（点滅の間だけ金色のスタイルを当てる） */
function blinkBuildings(spot) {
  if (!spot?.buildings?.length) return;
  clearTimeout(blinkTimer);
  bldgStyleState.selected = spot.buildings.map((b) => b.id);
  applyBldgStyle();
  const seconds = nightLights.blink();
  blinkTimer = setTimeout(() => {
    bldgStyleState.selected = [];
    applyBldgStyle();
  }, seconds * 1000);
  // 橋は、建物の明るさの波（1 回の中ほどで最も明るい）に合わせて、各回の中ほどの半分だけ金色にする
  const bridges = spot.buildings.map((b) => b.id).filter((id) => id.startsWith("brid_"));
  clearInterval(bridgeBlinkTimer);
  if (bridges.length) {
    const t0 = performance.now();
    const period = nightLights.blinkPeriod * 1000;
    let on = null;
    bridgeBlinkTimer = setInterval(() => {
      const t = performance.now() - t0;
      const phase = (t % period) / period;
      const next = t < seconds * 1000 && phase > 0.25 && phase < 0.75;
      if (next !== on) setBridgeHighlight((on = next) ? bridges : []);
      if (t >= seconds * 1000) clearInterval(bridgeBlinkTimer);
    }, 40);
  }
}
// 夜は建物の窓に明かりをともす（src/night-lights.js）
// 窓の明かりは全端末で出す。重い端末で省くなら createNightLights(mv, { windows: false })（シーキャンドル・聖地の点滅は残る）
const nightLights = createNightLights(mv);
viewer.afterCameraUpdate = () => nightLights.update();

for (const c of PLATEAU_TILES) {
  const provider = new mapray.StandardTiles3DProvider(
    { url: `https://api.plateauview.mlit.go.jp/datacatalog/3dtiles/${c.spec}/tileset.json` },
    { attributions: [`出典：「3D都市モデル（Project PLATEAU）${c.city}（${c.year}年度）」（国土交通省）`] },
  );
  // 出典は画面下には並べず、Data attributions のダイアログ（Building の欄）に出す
  const scene = mv.b3d_collection.createTiles3DScene(provider, { scene_transform: geoidShift });
  if (c.spec.includes("-bldg-")) {
    bldgScenes.push(scene);
    scene.setStyle(bldgStyle(bldgStyleState));
    nightLights.addScene(scene);
  } else {
    bridgeScenes.push(scene);
  }
}

// ---------------------------------------------------------------
// 海（WaterPolygonEntity）
// ---------------------------------------------------------------

// 相模湾を覆う水面。北側の辺は陸の内側に置き、陸地の下に隠す。
// 汀線（打ち寄せる波）は DEM の陸のきわから自動で求まる。
// 南側の辺も汀線として扱われるので、見えないくらい沖に置く。
const SEA_OUTLINE = [
  [139.30, 35.330], [139.47, 35.330], [139.52, 35.318], [139.58, 35.318],
  [139.58, 35.05], [139.30, 35.05],
];
const waterVisualizer = new mapray.WaterPolygonEntityVisualizer({
  usage: mapray.WaterPolygonEntityVisualizer.Usage.SHORE,
  seabed: mapray.WaterPolygonEntityVisualizer.Seabed.VIRTUAL,
  preset: mapray.WaterPolygonEntityVisualizer.Preset.OPEN_SEA,
});
// 外洋プリセットは澄んだ水と明るい砂地で、浅瀬が明るいターコイズになる。
// 湘南の海に寄せて、少し濁らせ、水底を暗くし、水底の透けを弱める
waterVisualizer.applyPreset({
  water_turbidity: 0.12,                 // 既定 0.005（0 = 純水、1 = 濁った湖）
  refraction_scale: 0.6,                 // 既定 0.9（水底の透け）
  seabed_sand_color: [0.38, 0.35, 0.28], // 既定 [0.62, 0.55, 0.42]（線形の反射率）
  seabed_rock_color: [0.16, 0.16, 0.15], // 既定 [0.28, 0.27, 0.25]
});
const sea = new mapray.WaterPolygonEntity(mv.scene);
sea.setAltitudeMode(mapray.AltitudeMode.ABSOLUTE);
// 海の DEM はちょうど 0m なので、同じ高さだと地表と水面がちらつく。少しだけ上げる
const SEA_LEVEL = 1.0;
sea.addOuterBoundary(SEA_OUTLINE.flatMap(([lon, lat]) => [lon, lat, SEA_LEVEL]));
sea.setVisualizer(waterVisualizer);
mv.scene.addEntity(sea);

// ---------------------------------------------------------------
// 鉄道（江ノ電・東海道線・小田急線を地形に沿わせて太線で描く）
// public/data/railways.json は OpenStreetMap の線路を tools/railways.py で抜き出したもの
// ---------------------------------------------------------------

const RAIL_STYLES = {
  enoden: { color: [0.0, 0.62, 0.33], width: 5 },   // 江ノ電の緑
  tokaido: { color: [0.96, 0.52, 0.12], width: 5 }, // 東海道線のオレンジ
  odakyu: { color: [0.12, 0.44, 0.82], width: 5 },  // 小田急線の青
};
const railEntities = [];
const railToggle = document.getElementById("show-rail");

fetch(import.meta.env.BASE_URL + "data/railways.json")
  .then((r) => r.json())
  .then((data) => {
    const railAttributions = new mapray.Attributions();
    railAttributions.add(new mapray.Attribution("江ノ電・東海道線・小田急線の路線、聖地の位置（参考）: © OpenStreetMap contributors", "https://www.openstreetmap.org/copyright"));
    for (const line of data.lines) {
      const style = RAIL_STYLES[line.key];
      for (const seg of line.segments) {
        const e = new mapray.MarkerLineEntity(mv.scene);
        e.setAltitudeMode(mapray.AltitudeMode.CLAMP); // 地表に貼り付ける
        const pts = [];
        for (let i = 0; i < seg.length; i += 2) pts.push(seg[i], seg[i + 1], 0);
        e.addPoints(pts);
        e.setLineWidth(style.width);
        e.setColor(style.color);
        e.setVisibility(railToggle.checked);
        e.setAttributions(railAttributions); // 出典は Data attributions のダイアログ（Entities の欄）に出す（ODbL）
        viewer.addEntity(e);
        railEntities.push(e);
      }
    }
  })
  .catch((e) => console.warn("鉄道の線を読み込めませんでした", e));

railToggle.checked = localStorage.getItem("aobuta-rail") !== "off";
railToggle.addEventListener("change", () => {
  railEntities.forEach((e) => e.setVisibility(railToggle.checked));
  localStorage.setItem("aobuta-rail", railToggle.checked ? "on" : "off");
});

// ---------------------------------------------------------------
// 道路（国道・県道を地表に貼った面でうっすら色づける。夜は光って見える）
// public/data/roads.json は PLATEAU の道路（LOD1）から tools/roads.py で抜き出したもの
// 地表に貼った面（高さのない PolygonEntity）はライティングを受けないので、夜でも色のまま光って見える
// ---------------------------------------------------------------

// 道路の面全体をうっすら光らせる（点の街灯も試したが、見た目が安っぽくなったのでやめた）
const ROAD_STYLES = {
  国道: { color: [0.97, 0.97, 0.97], opacity: 0.32 }, // 白（黄色みを抜いて、鉄道の線の色とも重ならないように）
  県道: { color: [0.90, 0.90, 0.92], opacity: 0.22 }, // 少しだけ暗い白
};
const ROAD_CHUNK = 150; // 1 つのエンティティにまとめる道路の数（エンティティを増やしすぎない）
const roadEntities = []; // [{ entity, style }]
const roadLight = { level: 0 };

function applyRoadLight() {
  for (const { entity, style } of roadEntities) {
    entity.setVisibility(roadLight.level > 0);
    entity.setOpacity(style.opacity * roadLight.level);
  }
}

fetch(import.meta.env.BASE_URL + "data/roads.json")
  .then((r) => r.json())
  .then((data) => {
    const attributions = new mapray.Attributions();
    attributions.add(new mapray.Attribution("道路: 「3D都市モデル（Project PLATEAU）藤沢市（2025年度）・鎌倉市（2024年度）」（国土交通省）を加工して作成"));
    for (const [cls, style] of Object.entries(ROAD_STYLES)) {
      const roads = data.roads.filter((r) => r.c === cls);
      for (let i = 0; i < roads.length; i += ROAD_CHUNK) {
        const e = new mapray.PolygonEntity(mv.scene);
        e.setAltitudeMode(mapray.AltitudeMode.CLAMP);
        for (const road of roads.slice(i, i + ROAD_CHUNK)) {
          road.r.forEach((ring, k) => {
            const pts = [];
            for (let j = 0; j < ring.length; j += 2) pts.push(ring[j], ring[j + 1], 0);
            if (k === 0) e.addOuterBoundary(pts);
            else e.addInnerBoundary(pts);
          });
        }
        e.setColor(style.color);
        e.setAttributions(attributions);
        viewer.addEntity(e);
        roadEntities.push({ entity: e, style });
      }
    }
    applyRoadLight();
  })
  .catch((e) => console.warn("道路のデータを読み込めませんでした", e));

// ---------------------------------------------------------------
// ピン
// ---------------------------------------------------------------

// スポット（駅・神社・浜など一般にも名所・施設と言える場所）は青、作中の景色だけの場所（kind: "scenery"）は灰色
const PIN_COLORS = { spot: [0.23, 0.44, 0.85], scenery: [0.45, 0.50, 0.58] };
const kindOf = (spot) => (spot.kind === "scenery" ? "scenery" : "spot");
const entityToSpot = new Map();
const pinOfSpot = new Map();

/**
 * 真上から光線を落として、その地点のいちばん上の面（建物の屋上か地表）を調べる
 * まだ読み込まれていない建物タイルは考慮されない
 */
function surfaceAt(longitude, latitude) {
  const ground = mv.getElevation(new mapray.GeoPoint(longitude, latitude, 0), true);
  const top = new mapray.GeoPoint(longitude, latitude, ground + 1500);
  const origin = top.getAsGocs(mapray.GeoMath.createVector3());
  const up = top.getUpwardVector(mapray.GeoMath.createVector3());
  const dir = mapray.GeoMath.createVector3([-up[0], -up[1], -up[2]]);
  const hit = mv.pickWithRay(new mapray.Ray(origin, dir), {
    exclude_category: [mapray.Viewer.Category.ENTITY],
    get_b3d_detail: false,
  });
  const alt = hit ? new mapray.GeoPoint().setFromGocs(hit.position).altitude : ground;
  return { ground, top: Math.max(alt, ground) };
}

/** ピンの足（棒の先）を、建物の屋上・地面からどれだけ浮かせるか（m） */
const PIN_GAP = 0;

/** ピンの足を建物の屋上（建物が無ければ地面）に合わせる */
const pinLift = new WeakMap();
function liftPins() {
  for (const [spot, pin] of pinOfSpot) {
    if (!pin.visibility) continue;
    const { ground, top } = surfaceAt(spot.position.longitude, spot.position.latitude);
    const lift = Math.max(top - ground, 0) + PIN_GAP;
    if (Math.abs(lift - (pinLift.get(pin) ?? -1)) < 0.05) continue; // 変わっていなければ置き直さない
    pinLift.set(pin, lift);
    pin.setPosition(new mapray.GeoPoint(spot.position.longitude, spot.position.latitude, lift));
  }
}
// 建物タイルは視点に応じて順に読み込まれるので、しばらく定期的に測り直す
setInterval(liftPins, 3000);

SPOTS.forEach((spot, i) => {
  const pin = new mapray.TextPinEntity(mv.scene);
  pin.setText(String(i + 1));
  pin.setFontSize(PIN_FONT_SIZE * mv.pixel_ratio);
  pin.setSize([PIN_SIZE * mv.pixel_ratio, PIN_SIZE * mv.pixel_ratio]);
  pin.setBGColor(PIN_COLORS[kindOf(spot)]);
  pin.setFGColor([1, 1, 1]);
  // 地表からの相対高度。liftPins() で建物の高さに合わせて上げる
  pin.setAltitudeMode(mapray.AltitudeMode.RELATIVE);
  pin.setPosition(new mapray.GeoPoint(spot.position.longitude, spot.position.latitude, PIN_GAP));
  viewer.addEntity(pin);
  entityToSpot.set(pin, spot);
  pinOfSpot.set(spot, pin);
});

// 調整モード（開発サーバーで ?adjust。src/adjust.js）: タップした場所の座標・建物 ID を出す
let adjustPick = null;
if (import.meta.env.DEV && new URLSearchParams(location.search).has("adjust")) {
  import("./adjust.js").then(({ startAdjust }) => {
    adjustPick = startAdjust({ mapray, mv, viewer, getSpot: () => currentSpot });
  });
}

function pickAt(point) {
  const result = mv.pick(point, { get_b3d_detail: false });
  adjustPick?.(result);
  if (result && result.category === mapray.Viewer.Category.ENTITY) {
    const spot = entityToSpot.get(result.entity);
    if (spot) selectSpot(spot);
  }
}

// ---------------------------------------------------------------
// カメラ移動
// ---------------------------------------------------------------

const M_PER_DEG_LAT = 111320;

// 地点を選んだときの視点。view に camera・angle が無ければ、少し離れた上空から見下ろす
const AERIAL = { distance: 200, lookDown: 40 }; // ピンからの水平距離（m）、見下ろす角度（度）
// スマホでは画面の下半分ほどに説明のパネルが出るので、そのぶん少し多めに見下ろして、地点を画面の上寄りに置く（度）
const NARROW_LOOK_DOWN = 8;

function spotView(spot) {
  const v = spot.view;
  if (v.camera && v.angle) {
    const angle = { roll: 0, ...v.angle };
    if (isNarrow()) angle.pitch -= NARROW_LOOK_DOWN;
    return { camera: { ...v.camera }, angle };
  }
  return aerialView(spot);
}

/** ピンを、view.heading の向きに AERIAL.distance 離れた上空から見下ろす */
function aerialView(spot) {
  const v = spot.view;
  const h = (v.heading ?? 0) * Math.PI / 180;
  const d = AERIAL.distance;
  const down = AERIAL.lookDown;
  const target = surfaceAt(spot.position.longitude, spot.position.latitude);
  return {
    camera: {
      latitude: spot.position.latitude - (d * Math.cos(h)) / M_PER_DEG_LAT,
      longitude: spot.position.longitude
        - (d * Math.sin(h)) / (M_PER_DEG_LAT * Math.cos(spot.position.latitude * Math.PI / 180)),
      height: target.top + d * Math.tan(down * Math.PI / 180),
    },
    // スマホでは下からパネルが出るので、少し多めに見下ろして対象を画面の上寄りに置く
    angle: { roll: 0, pitch: 90 - down - (isNarrow() ? NARROW_LOOK_DOWN : 0), yaw: -(v.heading ?? 0) },
  };
}

let tween = null;
let settleTimer = null;

function cancelFly() {
  if (tween) cancelAnimationFrame(tween);
  tween = null;
  clearTimeout(settleTimer);
}

/**
 * @param target  目的のカメラ。関数を渡すと移動中に何度か計算し直す
 *                （近づくにつれて建物タイルが読み込まれるため）
 */
/** onArrive: 最初の移動が終わったときに 1 回だけ呼ぶ（見直しの小さな移動では呼ばない） */
function flyTo(targetOrFn, duration = 2.5, retries = 3, onArrive = null) {
  if (tween) cancelAnimationFrame(tween);
  clearTimeout(settleTimer);
  const resolve = typeof targetOrFn === "function" ? targetOrFn : () => targetOrFn;
  let target = resolve();
  let frame = 0;
  const from = { camera: viewer.getCameraPosition(), angle: viewer.getCameraAngle() };
  const dLat = (target.camera.latitude - from.camera.latitude) * M_PER_DEG_LAT;
  const dLon = (target.camera.longitude - from.camera.longitude) * M_PER_DEG_LAT * Math.cos(from.camera.latitude * Math.PI / 180);
  const dist = Math.hypot(dLat, dLon);
  const lift = Math.min(Math.max(dist * 0.35, 120), 4000);
  let dYaw = ((target.angle.yaw - from.angle.yaw) % 360 + 540) % 360 - 180;
  const t0 = performance.now();
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const lerp = (a, b, t) => a + (b - a) * t;

  const step = (now) => {
    const raw = Math.min((now - t0) / (duration * 1000), 1);
    const t = ease(raw);
    // 後半は 10 フレームごとと最後に、目的地を計算し直す
    frame++;
    if (raw > 0.4 && (frame % 10 === 0 || raw >= 1)) {
      target = resolve();
      dYaw = ((target.angle.yaw - from.angle.yaw) % 360 + 540) % 360 - 180;
    }
    const endHeight = target.camera.height;
    viewer.setCameraPosition({
      longitude: lerp(from.camera.longitude, target.camera.longitude, t),
      latitude: lerp(from.camera.latitude, target.camera.latitude, t),
      height: lerp(from.camera.height, endHeight, t) + lift * 4 * t * (1 - t),
    });
    viewer.setCameraAngle({
      roll: 0,
      pitch: lerp(from.angle.pitch, target.angle.pitch, t),
      yaw: from.angle.yaw + dYaw * t,
    });
    if (raw < 1) {
      tween = requestAnimationFrame(step);
      return;
    }
    tween = null;
    onArrive?.();
    // 到着してから近くの建物タイルが読み込まれるので、少し待って見直す（最大 3 回）
    if (typeof targetOrFn === "function" && retries > 0) {
      settleTimer = setTimeout(() => {
        const next = resolve();
        const moved = Math.hypot(
          (next.camera.latitude - target.camera.latitude) * M_PER_DEG_LAT,
          (next.camera.longitude - target.camera.longitude) * M_PER_DEG_LAT * Math.cos(next.camera.latitude * Math.PI / 180),
        ) + Math.abs(next.camera.height - target.camera.height);
        if (moved > 2) flyTo(targetOrFn, 0.8, retries - 1);
      }, 1200);
    }
  };
  tween = requestAnimationFrame(step);
}

function flyToOverview() {
  // 上空視点は注視点から角度を求める
  const cam = OVERVIEW.camera;
  const look = OVERVIEW.lookat;
  const dN = (look.latitude - cam.latitude) * M_PER_DEG_LAT;
  const dE = (look.longitude - cam.longitude) * M_PER_DEG_LAT * Math.cos(cam.latitude * Math.PI / 180);
  const heading = Math.atan2(dE, dN) * 180 / Math.PI;
  const pitch = Math.atan2(Math.hypot(dN, dE), cam.height) * 180 / Math.PI;
  flyTo({ camera: { ...cam }, angle: { roll: 0, pitch, yaw: -heading } }, 2.5);
}

// ---------------------------------------------------------------
// パネル
// ---------------------------------------------------------------

const panel = document.getElementById("panel");
const panelBody = document.getElementById("panel-body");
// 動画のサムネイル（タッチ端末）を押したら、埋め込みを読み込んで再生する（パネルの中身を描き直しても 1 つで済むよう、ここで 1 回だけ登録）
panelBody.addEventListener("click", (e) => {
  const f = e.target.closest?.(".video-facade");
  if (f) setVideo(f.parentElement, f.dataset.id, Number(f.dataset.start), true);
});
const listEl = document.getElementById("spot-list");

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// ---------------------------------------------------------------
// 視聴の進み具合（ネタバレ防止の絞り込み）
// ---------------------------------------------------------------

const WORK_KEYS = Object.keys(WORKS); // 放送・公開順
const progressSelect = document.getElementById("progress");
const PROGRESS_KEY = "aobuta-progress";
const MODE_KEY = "aobuta-filter-mode";
const modeInputs = [...document.querySelectorAll('input[name="filter-mode"]')];
const filterMode = () => modeInputs.find((i) => i.checked)?.value ?? "upto";

// 放送・公開順の通し番号。TV は 1 話ごと、劇場版は 1 本で 1 つ
const SLOT = new Map();
{
  let n = 0;
  for (const key of WORK_KEYS) {
    const w = WORKS[key];
    if (w.eps) for (let ep = 1; ep <= w.eps; ep++) SLOT.set(`${key}:${ep}`, n++);
    else SLOT.set(key, n++);
  }
}
const slotOf = (work, ep) => SLOT.get(WORKS[work].eps ? `${work}:${ep ?? 1}` : work);

const arcRange = (arc) => arc.from == null
  ? `劇場版`
  : `TV ${arc.work === "bunny" ? "1" : "2"}期 第${arc.from}〜${arc.to}話`;

/** ショート動画の一覧に出す、作品と話数の短い表示名。TV は「TV1期 第5話」、劇場版は作品名（例: ゆめみる少女） */
function episodeLabel(work, eps) {
  if (!eps || !eps.length) return arcOf(work).label;
  const season = work === "bunny" ? "TV1期" : work === "santa" ? "TV2期" : WORKS[work].short;
  return `${season} 第${[...eps].sort((x, y) => x - y).join("・")}話`;
}

/** 場面のタグ。TV は「マイスチューデント (TV2期 10話)」、劇場版は作品名。話数の決まっていない TV の場面は「TV2期」だけ */
function sceneTag(work, eps) {
  if (!WORKS[work].eps) return arcOf(work).label;
  const season = work === "bunny" ? "TV1期" : "TV2期";
  if (!eps?.length) return season;
  const sorted = [...eps].sort((x, y) => x - y);
  const arcs = [...new Set(sorted.map((ep) => arcOf(work, ep).label))];
  return `${arcs.join("・")} (${season} ${sorted.join("・")}話)`;
}

// 選択肢: "all" / "arc:<編>"（原作の巻ごと）
function buildProgressOptions() {
  progressSelect.innerHTML = ['<option value="all">すべて</option>']
    .concat(ARCS.map((arc) =>
      `<option value="arc:${arc.key}">${escapeHtml(arc.label)}（${escapeHtml(arcRange(arc))}）</option>`))
    .join("");
}

/** 選択を通し番号の範囲 [始め, 終わり] にする */
function selectedRange() {
  const v = progressSelect.value;
  if (!v || v === "all") return null;
  if (v.startsWith("arc:")) {
    const arc = ARCS.find((a) => a.key === v.slice(4));
    return [slotOf(arc.work, arc.from), slotOf(arc.work, arc.to)];
  }
  return null;
}

/**
 * 絞り込みに合うか
 *   ここまで … 選んだところまでに出てくる（それより後の話はネタバレになるので出さない）
 *   この巻だけ … 選んだ巻（編）に出てくる
 */
function matches(work, eps) {
  const range = selectedRange();
  if (!range) return true;
  const slots = (eps && eps.length ? eps : [null]).map((ep) => slotOf(work, ep));
  if (filterMode() === "only") return slots.some((n) => n >= range[0] && n <= range[1]);
  return Math.min(...slots) <= range[1];
}

const visibleAppearances = (spot) => spot.appearances.filter((a) => matches(a.work, a.eps));

/** 動画の中身（VIDEOS の arc か work・ep）が絞り込みに合うか */
function videoVisible(v) {
  if (v.arc) {
    const arc = ARCS.find((x) => x.key === v.arc);
    const eps = arc.from == null ? null : Array.from({ length: arc.to - arc.from + 1 }, (_, i) => arc.from + i);
    return matches(arc.work, eps);
  }
  return matches(v.work, v.ep == null ? null : [v.ep]);
}

function applyProgress() {
  localStorage.setItem(PROGRESS_KEY, progressSelect.value);
  localStorage.setItem(MODE_KEY, filterMode());
  for (const spot of SPOTS) {
    const show = visibleAppearances(spot).length > 0;
    pinOfSpot.get(spot).setVisibility(show);
    listEl.querySelector(`button[data-id="${spot.id}"]`).hidden = !show;
  }
  if (currentSpot) {
    if (visibleAppearances(currentSpot).length) renderPanel(currentSpot);
    else closePanel();
  }
}

// ---------------------------------------------------------------
// パネル
// ---------------------------------------------------------------

let currentSpot = null;

const youtubeEmbed = (id, start = 0) =>
  `https://www.youtube-nocookie.com/embed/${id}?start=${start}&rel=0&playsinline=1`;

const shortLink = (sh) =>
  `<a href="https://www.youtube.com/shorts/${sh.id}" target="_blank" rel="noopener">${escapeHtml(sh.label)}</a>`;

const youtubeIframe = (id, start, autoplay) => `
      <iframe src="${youtubeEmbed(id, start)}${autoplay ? "&autoplay=1" : ""}"
        title="YouTube" loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
// YouTube の埋め込みは 1 つで数十 MB のメモリを使う。タッチ端末（スマホ・タブレット）では、まずサムネイルだけ出して、
// 押したら埋め込みを読み込む（地点を次々に開いてもメモリが積み上がりにくい）
const VIDEO_TAP_TO_LOAD = IS_TOUCH;
const youtubeFacade = (id, start) => `
      <button class="video-facade" data-id="${id}" data-start="${start}" aria-label="動画を再生">
        <img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy"><span class="play">▶</span>
      </button>`;
/** 動画の枠の中身を差し替える（タッチ端末では、押されるまではサムネイル） */
function setVideo(box, id, start, autoplay) {
  box.innerHTML = VIDEO_TAP_TO_LOAD && !autoplay ? youtubeFacade(id, start) : youtubeIframe(id, start, autoplay);
}

function videoBox(id, start, vertical, link) {
  return `
    <div class="video${vertical ? " vertical" : ""}">${VIDEO_TAP_TO_LOAD ? youtubeFacade(id, start) : youtubeIframe(id, start)}</div>
    <p class="video-title">${link}（アニプレックス チャンネル）</p>`;
}

function renderPanel(spot) {
  const apps = visibleAppearances(spot);
  // 動画: 場面に付けた動画がその地点の代表動画（隠れている場面に付けたものも含む）。
  // その動画の中身が絞り込みで隠れる話なら出さず、ショート動画の一覧だけにする。
  // 代表動画を付けていない地点は、見えている場面の編の動画を出す
  const chosen = spot.appearances.filter((a) => a.video);
  let found = null;
  if (chosen.length) {
    const a = chosen.find((x) => videoVisible(VIDEOS[x.video.key]));
    if (a) found = { video: VIDEOS[a.video.key], start: a.video.start ?? 0 };
  } else {
    found = apps.map((a) => VIDEOS[arcOf(a.work, a.eps?.[0]).key]).filter(Boolean)
      .map((video) => ({ video, start: 0 }))[0] ?? null;
  }

  // その場所が出てくる話のショート動画（作品と話数で対応づけ。場面そのものとは限らない）
  const shorts = [];
  const seen = new Set();
  for (const a of apps) {
    for (const sh of shortsFor(a.work, a.eps)) {
      if (!seen.has(sh.id) && matches(sh.work, sh.ep == null ? null : [sh.ep])) {
        seen.add(sh.id);
        shorts.push(sh);
      }
    }
  }

  const sourceLinks = spot.sources
    .map((k) => SOURCES[k])
    .map((s) => `<li><a href="${s.url}" target="_blank" rel="noopener">${escapeHtml(s.publisher)}</a></li>`)
    .join("");
  const scenes = apps.map((a) => `
    <li>
      <span class="work" title="${escapeHtml(WORKS[a.work].label)}">${escapeHtml(sceneTag(a.work, a.eps))}</span>
      <p>${escapeHtml(a.scene)}</p>
    </li>`).join("");
  const hidden = spot.appearances.length - apps.length;
  const shortItems = shorts.map((sh) => `
    <button class="short" data-id="${sh.id}" title="${escapeHtml(sh.label)}">
      <img src="https://i.ytimg.com/vi/${sh.id}/hqdefault.jpg" alt="" loading="lazy">
      <span>${escapeHtml(episodeLabel(sh.work, sh.ep == null ? null : [sh.ep]))}<br>${escapeHtml(sh.label)}</span>
    </button>`).join("");

  panelBody.innerHTML = `
    <h2>${escapeHtml(spot.name)}</h2>
    <ul class="scenes">${scenes}</ul>
    ${hidden ? `<p class="spoiler">${filterMode() === "only" ? `ほかの巻での登場が ${hidden} 件あります` : `ほかに ${hidden} 件、この先の巻での登場があります`}</p>` : ""}
    <p class="access">${escapeHtml(spot.access)}${spot.approx ? "<br>※ 位置はおおよそです" : ""}</p>
    ${found ? videoBox(found.video.id, found.start, found.video.vertical,
        `<a href="https://www.youtube.com/watch?v=${found.video.id}&t=${found.start}s" target="_blank" rel="noopener">${escapeHtml(found.video.title)}</a>${found.start ? `（${Math.floor(found.start / 60)}:${String(found.start % 60).padStart(2, "0")} から）` : ""}`)
      : shorts.length ? `<div hidden class="video-slot">${videoBox(shorts[0].id, 0, true, shortLink(shorts[0]))}</div>` : ""}
    ${shorts.length ? `
      <h3>この場所が出てくる話のショート動画 <small>${shorts.length} 本</small></h3>
      <div class="shorts">${shortItems}</div>` : ""}
    <details class="sources"><summary>この場所の出典</summary><ul>${sourceLinks}</ul></details>
  `;


  // ショートを押したら上の動画と入れ替える（縦長で表示）
  const box = panelBody.querySelector(".video");
  const title = panelBody.querySelector(".video-title");
  panelBody.querySelectorAll("button.short").forEach((b) => {
    b.addEventListener("click", () => {
      const sh = shorts.find((x) => x.id === b.dataset.id);
      panelBody.querySelector(".video-slot")?.removeAttribute("hidden"); // 代表動画が無いときは、押してから出す
      box.classList.add("vertical");
      setVideo(box, sh.id, 0, true);
      title.innerHTML = `${shortLink(sh)}（アニプレックス チャンネル）`;
      panelBody.querySelectorAll("button.short").forEach((x) => x.classList.toggle("active", x === b));
      box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  });
}

function selectSpot(spot) {
  currentSpot = spot;
  renderPanel(spot);
  panel.hidden = false;
  panel.classList.remove("expanded");
  panel.scrollTop = 0;
  document.body.classList.add("panel-open");
  listEl.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.id === spot.id));
  highlightBuildings(spot);
  // 建物の点滅は、カメラが着いてから
  flyTo(() => spotView(spot), 2.5, 3, () => { if (currentSpot === spot) blinkBuildings(spot); });
}

function closePanel() {
  currentSpot = null;
  panel.hidden = true;
  panelBody.innerHTML = ""; // 動画を止める
  document.body.classList.remove("panel-open");
  listEl.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
  highlightBuildings(null);
}

document.getElementById("panel-close").addEventListener("click", closePanel);

// スマホではパネルが下からのシートになる。取っ手を上下にドラッグ（またはタップ）して
// 半分 ⇔ 全画面を切り替え、半分の状態で下に引くと閉じる。中身をスクロールし始めたら全画面にする
{
  const handle = document.getElementById("panel-handle");
  const isSheet = () => matchMedia("(max-width: 720px)").matches;
  let startY = null;
  let dy = 0;
  handle.addEventListener("pointerdown", (e) => {
    if (!isSheet()) return;
    startY = e.clientY;
    dy = 0;
    handle.setPointerCapture(e.pointerId);
    panel.classList.add("dragging");
  });
  handle.addEventListener("pointermove", (e) => {
    if (startY == null) return;
    dy = e.clientY - startY;
    panel.style.transform = dy > 0 ? `translateY(${dy}px)` : "";
  });
  const end = () => {
    if (startY == null) return;
    startY = null;
    panel.classList.remove("dragging");
    panel.style.transform = "";
    const expanded = panel.classList.contains("expanded");
    if (Math.abs(dy) < 8) panel.classList.toggle("expanded");
    else if (dy < -40) panel.classList.add("expanded");
    else if (dy > 60) {
      if (expanded) panel.classList.remove("expanded");
      else closePanel();
    }
  };
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);
  panel.addEventListener("scroll", () => {
    if (isSheet() && panel.scrollTop > 30) panel.classList.add("expanded");
  });
}
document.getElementById("btn-overview").addEventListener("click", () => {
  closePanel();
  flyToOverview();
});

// 地点一覧（index.html では開いた状態。スマホ幅では地図が隠れるので閉じておく）
if (matchMedia("(max-width: 720px)").matches) document.getElementById("spot-details").removeAttribute("open");
SPOTS.forEach((spot, i) => {
  const b = document.createElement("button");
  b.dataset.id = spot.id;
  b.innerHTML = `<span class="num ${kindOf(spot)}">${i + 1}</span>${escapeHtml(spot.name)}`;
  b.addEventListener("click", () => {
    selectSpot(spot);
    document.getElementById("spot-details").removeAttribute("open");
  });
  listEl.appendChild(b);
});

buildProgressOptions();
progressSelect.value = localStorage.getItem(PROGRESS_KEY) ?? "all";
// 以前の話数単位の保存値などは選択肢に無いので「すべて」に戻す
if (!progressSelect.value) progressSelect.value = "all";
const savedMode = localStorage.getItem(MODE_KEY);
modeInputs.forEach((i) => {
  i.checked = savedMode ? i.value === savedMode : i.value === "upto";
  i.addEventListener("change", applyProgress);
});
progressSelect.addEventListener("change", applyProgress);
applyProgress();

// ---------------------------------------------------------------
// 時刻と太陽
// ---------------------------------------------------------------

// 季節（夏・冬）と時間帯（朝・昼・夕・夜）で光を切り替える
// 日付はどちらも満月の日に固定（輝面比 1.00）。時刻は季節ごとに、朝・夕の太陽の高さがそろうように選んだ
//   夏 2026-07-29: 朝 5:30 太陽 7° / 昼 太陽 73° / 夕 18:15 太陽 5° / 夜 22:00 月 28°（南東）
//   冬 2026-12-24: 朝 7:30 太陽 6° / 昼 太陽 31° / 夕 16:00 太陽 5° / 夜 21:30 月 55°（東）
// 夕方は、太陽が 3° だと地表が暗すぎたので 5° にしている
const SEASONS = {
  summer: { day: "2026-07-29", morning: 5 * 60 + 30, noon: 12 * 60, evening: 18 * 60 + 15, night: 22 * 60 },
  winter: { day: "2026-12-24", morning: 7 * 60 + 30, noon: 12 * 60, evening: 16 * 60, night: 21 * 60 + 30 },
};
const TIME_KEY = "aobuta-time";
const SEASON_KEY = "aobuta-season";
const timeButtons = document.querySelectorAll("#time-control [data-time]");
const seasonButtons = document.querySelectorAll("#time-control [data-season]");
const lightState = {
  season: SEASONS[localStorage.getItem(SEASON_KEY)] ? localStorage.getItem(SEASON_KEY) : "winter",
  time: ["morning", "noon", "evening", "night"].includes(localStorage.getItem(TIME_KEY)) ? localStorage.getItem(TIME_KEY) : "noon",
};

// iPhone など大気の品質が low / minimal の端末では、Mapray が地表を照らさず（ground_physical_lighting が無効）、
// 夜も航空写真が昼の明るさのままになる。そういう端末だけ、夜は航空写真を外して地面を暗い色一色にする（タイルの読み込みも止まる）。
// PC（medium 以上）は地表が照らされて暗くなるので、砂浜などが見えるよう航空写真のまま
const NIGHT_GROUND_COLOR = "#05080f";
const nightGroundTile = document.createElement("canvas");
nightGroundTile.width = nightGroundTile.height = 256;
{
  const g = nightGroundTile.getContext("2d");
  g.fillStyle = NIGHT_GROUND_COLOR;
  g.fillRect(0, 0, 256, 256);
}
const nightGroundProvider = new mapray.ImageProvider({
  init: async () => ({ zoom_level_range: new mapray.ImageProvider.Range(0, 0), image_size: 256 }),
  requestTile: async () => nightGroundTile,
});
let dayImageProvider = null;
const groundUnlit = () => ["low", "minimal"].includes(mv.device_profile?.atmosphere);
function setNightGround(on) {
  if (on && groundUnlit()) {
    dayImageProvider ??= mv.image_provider;
    mv.setImageProvider(nightGroundProvider);
  } else if (dayImageProvider) {
    mv.setImageProvider(dayImageProvider);
  }
}

function applyTime() {
  const { season, time } = lightState;
  const date = jstDate(SEASONS[season].day, SEASONS[season][time]);
  mv.sun.setSunDirection(mapray.GeoMath.createVector3(sunDirectionGocs(date)));
  mv.moon.setMoonDirection(mapray.GeoMath.createVector3(moonDirectionGocs(date)));
  mv.moon.setIlluminance(mapray.Moon.DEFAULT_ILLUMINANCE);
  // 窓明かりは夜に。夕方は点き始めの頃として、少しだけ（明るさ・点いている窓の数とも 4 割）
  nightLights.setEnabled(time === "night" || time === "evening", time === "evening" ? 0.4 : 1);
  // 道路は昼も出す（航空写真の上でも道筋が分かるよう、朝・昼は夜より少し濃く）
  roadLight.level = time === "night" ? 1 : time === "evening" ? 0.6 : 1.4;
  const dark = time === "night" || time === "evening";
  bldgStyleState.alpha = dark ? 1 : BLDG_PLAIN_ALPHA;
  applyBldgStyle();
  applyRoadLight();
  setNightGround(time === "night");
  // 星: 天球を恒星時に合わせて回す
  // 星データは春分点方向を x とする赤道座標。StarVisualizer は (値 + 180°) だけ z 軸まわりに回すので、
  // GOCS の経度 = 赤経 − 恒星時 になるよう −恒星時 − 180° を渡す
  mv.starVisualizer?.setLongitude(-gmstDegree(date) - 180);
  const mark = (buttons, attr, value) => buttons.forEach((b) => {
    b.classList.toggle("active", b.dataset[attr] === value);
    b.setAttribute("aria-checked", String(b.dataset[attr] === value));
  });
  mark(timeButtons, "time", time);
  mark(seasonButtons, "season", season);
  localStorage.setItem(TIME_KEY, time);
  localStorage.setItem(SEASON_KEY, season);
}

timeButtons.forEach((b) => {
  b.setAttribute("role", "radio");
  b.addEventListener("click", () => { lightState.time = b.dataset.time; applyTime(); });
});
seasonButtons.forEach((b) => {
  b.setAttribute("role", "radio");
  b.addEventListener("click", () => { lightState.season = b.dataset.season; applyTime(); });
});
mv.init_promise.then(applyTime);

// ---------------------------------------------------------------
// 最初の読み込み（読み込み画面を消すタイミング。src/boot.js が待つ）
// ---------------------------------------------------------------

// 目安は航空写真のタイル。建物や細かい地形は、最初の上空からの景色ではほとんど見えないので待たない
const READY = {
  rest: 4,     // 読み込み中の航空写真のタイルがこの数以下になったら、そろったとみなす
  hold: 300,   // その状態がこの時間（ミリ秒）続いたら表示する（粗いタイルから細かいタイルへ移る合間を除く）
};

/** 最初の景色がある程度そろったら解決する（待つ時間の上限は src/boot.js の MAX_WAIT） */
export const mapReady = mv.init_promise.then(() => new Promise((resolve) => {
  let started = false; // 航空写真の読み込みが始まったか（始まる前の 0 枚を、そろったと間違えないため）
  let calmSince = null;
  // 毎フレーム調べる（load_status は直前のフレームの終わりの値）
  viewer.checkReady = () => {
    const n = mv.load_status.img_loading;
    const now = performance.now();
    if (n > 0) started = true;
    if (!started || n > READY.rest) calmSince = null;
    else calmSince ??= now;
    if (calmSince == null || now - calmSince < READY.hold) return;
    viewer.checkReady = null;
    resolve();
  };
}));

// ---------------------------------------------------------------
// 参考文献
// ---------------------------------------------------------------

const refsList = document.getElementById("refs-list");
const usedKeys = [...new Set([...SPOTS.flatMap((s) => s.sources), ...COMMON_SOURCES, "odakyuSC"])];
refsList.innerHTML = usedKeys
  .map((k) => SOURCES[k])
  .map((s) => `<li>${escapeHtml(s.publisher)}「${escapeHtml(s.title)}」${s.date ? `（${s.date}）` : ""}<br><a href="${s.url}" target="_blank" rel="noopener">${escapeHtml(s.url)}</a>${s.note ? `<br><small>${escapeHtml(s.note)}</small>` : ""}</li>`)
  .join("");

if (!ACCESS_TOKEN) {
  console.warn("VITE_MAPRAY_ACCESS_TOKEN が未設定です。.env.example を .env.local にコピーして設定してください。");
}
