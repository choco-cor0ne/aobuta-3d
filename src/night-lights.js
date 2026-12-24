// 夜、建物の窓に明かりをともす（3D Tiles の MaterialHook）
//
// PLATEAU の建物には窓の情報がないので、壁に一定間隔の格子（階の高さ × 窓の幅）を描き、
// ランダムに選んだ窓だけを自己発光させる。
//
// 格子は東西南北・上下の座標（ENU）で決める。フラグメントのビュー空間の位置（カメラ基準、m）を
// 毎フレーム JS で求めた行列で ENU に直すので、地球中心の座標（float では 0.5 m 刻み）を使わずに済み、
// 窓のふちがガタつかない。行列はカメラを更新した直後（onUpdateFrame の中）に当て直す。

import mapray from "@mapray/mapray-js";

// ENU の原点（藤沢〜鎌倉の中ほど）。ここから数 km なら地球の丸みは無視できる
const ORIGIN = { longitude: 139.50, latitude: 35.31 };

// 江の島シーキャンドル。ランドマークで聖地でもあるので、窓明かりより強く、塔ごと光らせる
// 位置は PLATEAU の塔の形から求めた軸（聖地のピンより西に 4.6 m・南に 1.6 m）。
// radius は軸からの距離（m、上の展望台が半径約 9 m）。足もとの円盤状の建物は光らせない。
// 色: 普段の点灯色は公式に見つからなかった（有料ライトアップで 12 色から選べ、啓発デーには赤・青などになる）。
// ここでは白っぽい暖色を基本に、上へ行くほど少し明るく・淡くする
// margin は外接長方形を広げる量（m）
// 選んだ聖地の建物の点滅（period 秒で 1 往復）。glow は夜、dayGlow は朝・昼の自己発光、mix は色を黄色に寄せる割合
// color は白に寄らない、彩度の高い黄色。count 回点滅したら止まり、元の色に戻る
const SELECTED = { color: [1.0, 0.78, 0.0], glow: 0.05, dayGlow: 0.08, mix: 0.9, period: 0.9, count: 3, margin: 0.5 };

const LANDMARK = {
  longitude: 139.47843, latitude: 35.299745, radius: 9.5, glow: 0.22, // 骨組み（白いところ）だけ光らせる。塔全体を光らせていたときは 0.3 で浮きすぎた
  frameLo: 0.35, frameHi: 0.55, // 骨組みとみなすテクスチャの明るさ（線形。この間でなめらかに切り替える）
  color: [1.0, 0.86, 0.66],    // 基本の色（線形）
  topColor: [1.0, 0.96, 0.9],  // 上のほうの色
};

const FRAGMENT_GLSL = /* glsl */ `
float nlHash( vec2 q ) {
    q = fract( q * vec2( 123.34, 456.21 ) );
    q += dot( q, q + 45.32 );
    return fract( q.x * q.y );
}

void material( inout MaterialInputs m ) {
    if ( nlGlow <= 0.0 && nlSelGlow <= 0.0 ) return;

    // 法線と位置を ENU に（位置はビュー空間 → ENU、原点からの m）
    vec3 n = vec3( dot( nlAxisE, m.normal ), dot( nlAxisN, m.normal ), dot( nlAxisU, m.normal ) );
    vec3 p = vec3( dot( nlRowE, m.position ), dot( nlRowN, m.position ), dot( nlRowU, m.position ) ) + nlCamEnu;

    // 選んだ聖地の建物をゆっくり点滅させる（昼も夜も）。外接する長方形の中で、
    // スタイルで金色にした面（青が赤よりずっと弱い）だけを光らせ、長方形に入った隣の建物は光らせない
    vec2 inSel = step( nlSelMin.xy, p.xy ) * step( p.xy, nlSelMax.xy );
    float gold = 1.0 - smoothstep( 0.35, 0.6, m.baseColor.b / max( m.baseColor.r, 1e-3 ) );
    // 選んでから nlSelCount 回だけ点滅し、その後はスタイルの金色のまま
    float tt = nlTime - nlSelStart;
    float pulse = tt < nlSelCount * nlSelPeriod ? 0.5 - 0.5 * cos( tt * 6.2832 / nlSelPeriod ) : 0.0;
    float selMask = inSel.x * inSel.y * gold * pulse;
    // 明るいときも白く飛ばないよう、色そのものを黄色に寄せ（昼の光で明るくなる）、自己発光は控えめに足す
    m.baseColor.rgb = mix( m.baseColor.rgb, nlSelColor, selMask * nlSelMix );
    m.emissive += nlSelColor * ( selMask * nlSelGlow );

    if ( nlGlow <= 0.0 ) return;

    // 壁だけ（屋根・床は光らせない）
    float wall = 1.0 - smoothstep( 0.35, 0.6, abs( n.z ) );

    // 窓（性能の低い端末では nlWindows = 0 にして、計算ごと省く）
    float pane = 0.0;
    vec3 col = vec3( 0.0 );
    if ( nlWindows > 0.5 ) {
      // 壁に沿った横方向の座標と高さを、窓のマス単位に
      vec2 t = normalize( vec2( -n.y, n.x ) + 1e-6 );
      vec2 g = vec2( dot( p.xy, t ) / nlWindowWidth, p.z / nlFloorHeight );
      vec2 cell = floor( g );
      vec2 f = fract( g );

      // マスごとに、点いているか・色・明るさを決める
      float r1 = nlHash( cell + floor( p.xy / 211.0 ) * 17.0 );
      float r2 = nlHash( cell.yx + 31.7 );
      float lit = step( 1.0 - nlLitRatio, r1 );

      // 窓の形（マスの中の長方形）。ふちは画面のピクセル幅でぼかす
      vec2 w = max( fwidth( g ), vec2( 1e-4 ) );
      vec2 lo = vec2( 0.18, 0.28 );
      vec2 hi = vec2( 0.82, 0.82 );
      vec2 box = smoothstep( lo - w, lo + w, f ) * ( 1.0 - smoothstep( hi - w, hi + w, f ) );
      pane = box.x * box.y * lit;

      // 遠くでマスが 2 ピクセルより小さくなったら、ちらつかないよう平均の明るさに置き換える
      float avg = nlLitRatio * ( hi.x - lo.x ) * ( hi.y - lo.y ) * 0.5; // 0.5 ≒ 色ごとの明るさの平均
      pane = mix( pane, avg, smoothstep( 0.15, 0.4, max( w.x, w.y ) ) ); // 早めに平均へ（遠くの細かい点がざわつかないよう）


      // 色は窓ごとにばらす（電球色・温白色・昼白色・蛍光灯の青白さ・カーテン越しの色みなど）。
      // 色相は 2 色の間を連続的に混ぜ、彩度も窓ごとに変えて、同じ色が並ばないようにする
      float r3 = nlHash( cell * 1.7 + 9.1 );
      float r4 = nlHash( cell.yx * 2.3 + 4.7 );
      vec3 bulb  = vec3( 1.00, 0.62, 0.32 ); // 電球色
      vec3 warmW = vec3( 1.00, 0.80, 0.58 ); // 温白色
      vec3 white = vec3( 0.95, 0.93, 0.88 ); // 昼白色
      vec3 cool  = vec3( 0.72, 0.84, 1.00 ); // 青白い蛍光灯
      vec3 tint  = 0.5 + 0.5 * cos( 6.2832 * ( r4 + vec3( 0.0, 0.33, 0.67 ) ) ); // カーテン越しの色（何色でも）
      col = r2 < 0.35 ? mix( bulb, warmW, r3 )
               : r2 < 0.65 ? mix( warmW, white, r3 )
               : r2 < 0.85 ? mix( white, cool, r3 )
               :             mix( warmW, tint, 0.6 );
      col = mix( vec3( dot( col, vec3( 0.3, 0.5, 0.2 ) ) ), col, 0.6 + 0.4 * r4 ); // 彩度を少しばらす
      col *= 0.25 + 0.75 * r3 * r3; // 明るさもばらし、暗めの窓を多くする
    }

    // ランドマーク（江の島シーキャンドル）: 塔の軸から nlLandmarkRadius m 以内を、窓ではなく塔ごと強めに光らせる。
    // 高さの絶対値は使わず（地形の有無で変わる）、高さ方向は色の移り変わりだけに使う
    float dL = length( p.xy - nlLandmark.xy );
    float tower = 1.0 - smoothstep( nlLandmarkRadius, nlLandmarkRadius + 1.5, dL );
    // 上へ行くほど topColor に（高さ 0〜120 m を目安。地形がないときは塔全体がやや下寄りの色になる）
    vec3 lc = mix( nlLandmarkColor, nlLandmarkTop, smoothstep( 40.0, 115.0, p.z ) );

    m.emissive += col * ( pane * wall * nlGlow * ( 1.0 - tower ) );
    // 窓以外も、街の明かりにうっすら照らされているように、テクスチャの色をわずかに出す（壁は強め、屋根は弱め）
    m.emissive += m.baseColor.rgb * ( nlBaseGlow * mix( 0.4, 1.0, wall ) * ( 1.0 - tower ) );
    // 塔はテクスチャの白いところ（骨組み）だけ光らせる。明るく、色みの少ない画素を選ぶ
    vec3 bc = m.baseColor.rgb;
    float lum = dot( bc, vec3( 0.2126, 0.7152, 0.0722 ) );
    float sat = max( bc.r, max( bc.g, bc.b ) ) - min( bc.r, min( bc.g, bc.b ) );
    float frame = smoothstep( nlFrameLo, nlFrameHi, lum ) * ( 1.0 - smoothstep( 0.08, 0.2, sat ) );
    m.emissive += lc * ( tower * frame * nlLandmarkGlow );
}
`;

/**
 * @param viewer  mapray.Viewer
 * @param options.windows     窓を光らせるか（false でも、シーキャンドル・聖地の点滅・壁のうっすらした色は出る）
 * @param options.glow        窓の明るさ（自己発光の倍率）
 * @param options.litRatio    点いている窓の割合
 * @param options.baseGlow    窓以外の壁・屋根に、テクスチャの色をどれだけ出すか
 */
export function createNightLights(viewer, { windows = true, glow = 0.25, litRatio = 0.16, baseGlow = 0.003, floorHeight = 3.2, windowWidth = 2.6 } = {}) {
  const G = mapray.GeoMath;
  const hook = new mapray.MaterialHook({ fragment_glsl: FRAGMENT_GLSL });

  const enuToGocs = new mapray.GeoPoint(ORIGIN.longitude, ORIGIN.latitude, 0).getMlocsToGocsMatrix(G.createMatrix());
  const E = [enuToGocs[0], enuToGocs[1], enuToGocs[2]];
  const N = [enuToGocs[4], enuToGocs[5], enuToGocs[6]];
  const U = [enuToGocs[8], enuToGocs[9], enuToGocs[10]];
  const O = [enuToGocs[12], enuToGocs[13], enuToGocs[14]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  hook.setVector3("nlAxisE", E);
  hook.setVector3("nlAxisN", N);
  hook.setVector3("nlAxisU", U);
  hook.setFloat("nlFloorHeight", floorHeight);
  hook.setFloat("nlWindowWidth", windowWidth);
  hook.setFloat("nlLitRatio", litRatio);
  hook.setFloat("nlGlow", 0);
  hook.setFloat("nlWindows", windows ? 1 : 0);
  for (const k of ["nlRowE", "nlRowN", "nlRowU", "nlCamEnu"]) hook.setVector3(k, [0, 0, 0]); // 先に宣言しておく

  // ランドマーク（江の島シーキャンドル）の塔の軸の位置（ENU の東・北、m）
  const lm = new mapray.GeoPoint(LANDMARK.longitude, LANDMARK.latitude, 0).getAsGocs(G.createVector3());
  const lmd = [lm[0] - O[0], lm[1] - O[1], lm[2] - O[2]];
  hook.setVector3("nlLandmark", [dot(E, lmd), dot(N, lmd), 0]);
  hook.setFloat("nlLandmarkRadius", LANDMARK.radius);
  hook.setFloat("nlLandmarkGlow", 0);
  hook.setFloat("nlFrameLo", LANDMARK.frameLo);
  hook.setFloat("nlFrameHi", LANDMARK.frameHi);
  hook.setFloat("nlBaseGlow", 0);
  hook.setVector3("nlSelMin", [0, 0, 0]);
  hook.setVector3("nlSelMax", [0, 0, 0]);
  hook.setVector3("nlSelColor", SELECTED.color);
  hook.setFloat("nlSelGlow", 0);
  hook.setFloat("nlSelPeriod", SELECTED.period);
  hook.setFloat("nlSelCount", SELECTED.count);
  hook.setFloat("nlSelMix", SELECTED.mix);
  hook.setFloat("nlSelStart", -1e6);
  const now = () => (performance.now() / 1000) % 3600;
  hook.setFloat("nlTime", 0);
  let selected = false;
  let currentLevel = 0;
  // 夜の明かり・選んだ建物の点滅のどちらかが要るときだけ、フックを付ける
  const attach = () => { for (const s of scenes) s.setMaterialHook(on || selected ? hook : null); };
  const applySelGlow = () => {
    hook.setFloat("nlSelGlow", !selected ? 0 : on ? SELECTED.glow * currentLevel : SELECTED.dayGlow);
  };
  const toEnu = (lon, lat) => {
    const g = new mapray.GeoPoint(lon, lat, 0).getAsGocs(G.createVector3());
    const d = [g[0] - O[0], g[1] - O[1], g[2] - O[2]];
    return [dot(E, d), dot(N, d)];
  };
  hook.setVector3("nlLandmarkColor", LANDMARK.color);
  hook.setVector3("nlLandmarkTop", LANDMARK.topColor);

  const scenes = [];
  let on = false;

  return {
    /** 窓を光らせる 3D Tiles のシーンを足す */
    addScene(scene) {
      scenes.push(scene);
      if (on || selected) scene.setMaterialHook(hook);
    },
    /**
     * 光らせるか。消すときはフックごと外す（昼に余計なシェーダを通さない）
     * @param level  0〜1。明るさと点いている窓の割合に掛ける（夕方は少しだけ、など）
     */
    setEnabled(enabled, level = 1) {
      on = enabled && level > 0;
      hook.setFloat("nlGlow", on ? glow * level : 0);
      hook.setFloat("nlLitRatio", litRatio * level);
      hook.setFloat("nlLandmarkGlow", on ? LANDMARK.glow * level : 0);
      hook.setFloat("nlBaseGlow", on ? baseGlow * level : 0);
      currentLevel = on ? level : 0;
      applySelGlow();
      attach();
    },
    /**
     * 選んだ聖地の建物を点滅させる。boxes は建物の外接長方形 [西, 南, 東, 北]（経緯度）の並び。
     * 空・null で解除。複数のときは全体を囲む長方形にする
     */
    setSelection(boxes) {
      selected = !!boxes?.length;
      if (selected) {
        const m = SELECTED.margin;
        const lo = toEnu(Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])));
        const hi = toEnu(Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3])));
        hook.setVector3("nlSelMin", [lo[0] - m, lo[1] - m, 0]);
        hook.setVector3("nlSelMax", [hi[0] + m, hi[1] + m, 0]);
      }
      hook.setFloat("nlSelStart", -1e6); // 点滅は blink() で始める
      applySelGlow();
      attach();
    },
    /** 選んだ建物の点滅を、いまから始める。点滅にかかる秒数を返す */
    blink() {
      hook.setFloat("nlSelStart", now());
      return SELECTED.count * SELECTED.period;
    },
    /** 点滅 1 回の秒数（橋など、このフックを当てないシーンを同じ速さで点滅させるのに使う） */
    get blinkPeriod() {
      return SELECTED.period;
    },
    /** カメラを更新した直後に呼ぶ（ビュー空間 → ENU の行列を当てる） */
    update() {
      if (!on && !selected) return;
      hook.setFloat("nlTime", now());
      const m = viewer.camera.view_to_gocs;
      const rx = [m[0], m[1], m[2]];
      const ry = [m[4], m[5], m[6]];
      const rz = [m[8], m[9], m[10]];
      const c = [m[12] - O[0], m[13] - O[1], m[14] - O[2]]; // 倍精度で引いてから float に
      hook.setVector3("nlRowE", [dot(E, rx), dot(E, ry), dot(E, rz)]);
      hook.setVector3("nlRowN", [dot(N, rx), dot(N, ry), dot(N, rz)]);
      hook.setVector3("nlRowU", [dot(U, rx), dot(U, ry), dot(U, rz)]);
      hook.setVector3("nlCamEnu", [dot(E, c), dot(N, c), dot(U, c)]);
    },
  };
}
