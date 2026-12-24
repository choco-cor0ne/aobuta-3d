// StandardUIViewer にタッチ操作を足す
//
// Mapray の StandardUIViewer はマウスとキーボードしか扱わないので、
// タッチをマウス操作に読み替える。
//   1 本指ドラッグ   … 平行移動（左ドラッグ相当）
//   2 本指ピンチ     … ズーム
//   2 本指ひねり     … 向きを回す（一定以上ひねってから。ピンチ中の小さなぶれでは回さない）
//   2 本指で上下     … 傾ける（2 本をそろえて上下に動かしたときだけ。その間はズーム・回転しない）
//   タップ           … onTap(point) を呼ぶ（ピンの選択など）
//
// 2 本指の操作は StandardUIViewer の内部の値を直接動かしている。
// @mapray/ui 1.0.0 の src/StandardUIViewer.ts で確認した実装に依存するので、
// バージョンを上げたら動作を確認すること。

const TAP_MOVE_PX = 10;
const TAP_TIME_MS = 350;
const ZOOM_BASE = Math.log(0.995); // updateTranslationOfEyeDirection と同じ底
const TWIST_GAIN = 10;  // 1° ひねると rotate_drag が 10px ぶん動く = ヨー 1°
const TILT_GAIN = 2.5;  // 指を 100px 上下に動かすと約 25° 傾く（rotate_drag 10px = 1°）
// 2 本指の操作を見分けるしきい値（ジェスチャの開始からの累計）
const ROTATE_START_DEG = 10;   // これだけひねったら回転を始める
const TILT_START_PX = 12;      // 2 本がそろってこれだけ上下に動いたら傾け操作にする
const TILT_MAX_PINCH = 0.08;   // 傾けと判定するのは、指の間隔の変化がこれ未満のとき
const TILT_MAX_TWIST_DEG = 8;  // 〃 ひねりがこれ未満のとき

const fakeMouse = (button) => ({ button, shiftKey: false, ctrlKey: false, preventDefault() {} });

export function enableTouch(uiViewer, { onTap } = {}) {
  const canvas = uiViewer.viewer.canvas_element;
  canvas.style.touchAction = "none";
  if (import.meta.env.DEV) window.__touchUi = uiViewer; // 開発時の確認用

  let mode = "none"; // none | pan | multi
  let tap = null;
  let prev = null;   // 2 本指のときの { mid, dist, angle }

  const pos = (t) => {
    const r = canvas.getBoundingClientRect();
    return [t.clientX - r.left - canvas.clientLeft, t.clientY - r.top - canvas.clientTop];
  };

  const twoFinger = (touches) => {
    const a = pos(touches[0]);
    const b = pos(touches[1]);
    return {
      mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      dist: Math.hypot(b[0] - a[0], b[1] - a[1]),
      angle: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI,
    };
  };

  const endCurrent = (p) => {
    if (mode !== "none") uiViewer.onMouseUp(p ?? [0, 0], fakeMouse(0));
    mode = "none";
    prev = null;
  };

  const startPan = (p) => {
    uiViewer.onMouseDown(p, fakeMouse(0));
    mode = "pan";
  };

  // 2 本指のジェスチャ: undecided → zoom（ピンチ。ひねりが大きくなったら回転も）/ tilt
  let gesture = null; // { kind, start, rotating }

  const startMulti = (touches) => {
    prev = twoFinger(touches);
    gesture = { kind: "undecided", start: prev, rotating: false };
    // 中ボタン相当 = 2 本指の中点を中心に回転
    uiViewer.onMouseDown(prev.mid, fakeMouse(1));
    mode = "multi";
  };

  const angleDiff = (a, b) => {
    let d = a - b;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    return d;
  };

  // 回す・傾ける。中心が取れず自由回転になっている（空を向いているなど）ときは、そちらの値を動かす
  const rotateBy = (dx, dy) => {
    const FREE_ROTATE = uiViewer.constructor.OperationMode?.FREE_ROTATE ?? 3;
    if (uiViewer._operation_mode === FREE_ROTATE || !uiViewer._rotate_center) {
      uiViewer._free_rotate_drag[0] += -dx;
      uiViewer._free_rotate_drag[1] += -dy;
    } else {
      uiViewer._rotate_drag[0] += dx;
      uiViewer._rotate_drag[1] += dy;
    }
  };

  canvas.addEventListener("touchstart", (e) => {
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    if (e.touches.length === 1) {
      const p = pos(e.touches[0]);
      tap = { p, t: performance.now() };
      endCurrent(p);
      startPan(p);
    }
    else {
      tap = null;
      endCurrent();
      startMulti(e.touches);
    }
  }, { passive: false });

  canvas.addEventListener("touchmove", (e) => {
    e.preventDefault();
    if (mode === "pan" && e.touches.length === 1) {
      const p = pos(e.touches[0]);
      if (tap && Math.hypot(p[0] - tap.p[0], p[1] - tap.p[1]) > TAP_MOVE_PX) tap = null;
      uiViewer.onMouseMove(p, fakeMouse(0));
    }
    else if (mode === "multi" && e.touches.length >= 2) {
      const cur = twoFinger(e.touches);
      const g = gesture;

      // 最初の動きで、傾けか（2 本そろって上下）、それ以外（ピンチ・ひねり）かを決める
      if (g.kind === "undecided") {
        const dy = cur.mid[1] - g.start.mid[1];
        const pinch = g.start.dist > 0 ? Math.abs(Math.log(cur.dist / g.start.dist)) : 0;
        const twist = Math.abs(angleDiff(cur.angle, g.start.angle));
        if (Math.abs(dy) > TILT_START_PX && pinch < TILT_MAX_PINCH && twist < TILT_MAX_TWIST_DEG) {
          g.kind = "tilt";
        } else if (pinch > 0.04 || twist > ROTATE_START_DEG || Math.abs(dy) > TILT_START_PX) {
          g.kind = "zoom";
        } else {
          return; // まだ決めない（prev も進めない）
        }
      }

      if (g.kind === "tilt") {
        rotateBy(0, (cur.mid[1] - prev.mid[1]) * TILT_GAIN);
      } else {
        // ピンチ → ズーム（指が離れる = 近づく）
        if (prev.dist > 0 && cur.dist > 0) {
          uiViewer._mouse_down_position = cur.mid;
          uiViewer._translate_eye_drag[1] += -Math.log(cur.dist / prev.dist) / ZOOM_BASE;
        }
        // ひねり → ヨー。ジェスチャの開始から一定以上ひねるまでは回さない
        if (!g.rotating && Math.abs(angleDiff(cur.angle, g.start.angle)) > ROTATE_START_DEG) g.rotating = true;
        if (g.rotating) rotateBy(-angleDiff(cur.angle, prev.angle) * TWIST_GAIN, 0);
      }
      prev = cur;
    }
  }, { passive: false });

  const onEnd = (e) => {
    if (e.touches.length < 2) gesture = null;
    e.preventDefault();
    if (e.touches.length === 0) {
      const p = pos(e.changedTouches[0]);
      endCurrent(p);
      if (tap && performance.now() - tap.t < TAP_TIME_MS && onTap) onTap(tap.p);
      tap = null;
    }
    else if (e.touches.length === 1) {
      // 2 本指 → 1 本指に戻ったらパンを続ける
      endCurrent();
      startPan(pos(e.touches[0]));
    }
  };
  canvas.addEventListener("touchend", onEnd, { passive: false });
  canvas.addEventListener("touchcancel", onEnd, { passive: false });
}
