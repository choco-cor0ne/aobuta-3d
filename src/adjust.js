// 調整モード（開発サーバーだけ。URL に ?adjust を付けると出る）
//
// 地点を選んでから地図をタップすると、その場所の座標と、建物ならその建物の ID と範囲を表示する。
// 「ピンをここに」「この建物を追加」「今の視点を記録」で集めた内容を、spots.js にそのまま書ける形でまとめ、
// 「コピー」でクリップボードに入れる（チャットに貼って、spots.js に反映してもらう）。
// LAN（http://192.168.…）ではブラウザがクリップボードを使わせないことがあるので、文字欄を長押しでもコピーできる

const round = (x, n) => Number(x.toFixed(n));

/**
 * @param ctx.mapray     mapray
 * @param ctx.mv         mapray.Viewer
 * @param ctx.viewer     StandardUIViewer
 * @param ctx.getSpot    いま選んでいる地点を返す関数（無ければ null）
 * @returns pick(result) … 地図をタップしたときに呼ぶ
 */
export function startAdjust({ mapray, mv, viewer, getSpot }) {
  const css = document.createElement("style");
  css.textContent = `
#adjust {
  position: fixed; z-index: 30; top: calc(8px + env(safe-area-inset-top)); left: 50%; transform: translateX(-50%);
  width: min(420px, calc(100vw - 16px)); box-sizing: border-box; padding: 10px 12px;
  background: rgba(20, 24, 34, 0.9); color: #f2f4f8; border-radius: 12px; font: 13px/1.5 system-ui, sans-serif;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
}
#adjust .row { display: flex; gap: 6px; align-items: baseline; margin: 2px 0; }
#adjust .k { color: #9aa3b5; flex: none; width: 4.5em; }
#adjust .v { flex: 1; min-width: 0; overflow-wrap: anywhere; }
#adjust .btns { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0 6px; }
#adjust button {
  border: 0; border-radius: 8px; padding: 6px 10px; font: inherit; color: #fff; background: #3b6fd8; cursor: pointer;
}
#adjust button.sub { background: #4a5266; }
#adjust button:disabled { opacity: 0.4; cursor: default; }
#adjust textarea {
  width: 100%; box-sizing: border-box; height: 7.5em; resize: vertical; border: 0; border-radius: 8px; padding: 6px;
  font: 12px/1.4 ui-monospace, Menlo, Consolas, monospace; background: #0d1018; color: #e8ecf4;
}
#adjust .hide { display: none; }
`;
  document.head.appendChild(css);

  const box = document.createElement("div");
  box.id = "adjust";
  box.innerHTML = `
<div class="row"><b style="flex:1">調整モード</b><button class="sub" data-act="fold">たたむ</button></div>
<div class="body">
  <div class="row"><span class="k">地点</span><span class="v" data-f="spot"></span></div>
  <div class="row"><span class="k">タップ</span><span class="v" data-f="point">地図をタップしてください</span></div>
  <div class="row"><span class="k">建物</span><span class="v" data-f="bldg">—</span></div>
  <div class="btns">
    <button data-act="pos" disabled>ピンをここに</button>
    <button data-act="bldg" disabled>この建物を追加</button>
    <button data-act="view">今の視点を記録</button>
  </div>
  <textarea readonly data-f="out"></textarea>
  <div class="btns">
    <button data-act="copy">コピー</button>
    <button class="sub" data-act="clear">クリア</button>
    <span data-f="msg" style="align-self:center;color:#9be29b"></span>
  </div>
</div>`;
  document.body.appendChild(box);
  const $ = (name) => box.querySelector(`[data-f="${name}"]`);
  const btn = (name) => box.querySelector(`[data-act="${name}"]`);

  // 集めた内容（地点が変わったら捨てる）
  let rec = { spotId: null, position: null, view: null, buildings: [] };
  let last = { point: null, bldg: null };

  const spotLabel = (s) => (s ? `${s.id}（${s.name}）` : "（未選択。先に地点を選ぶ）");

  function syncSpot() {
    const s = getSpot();
    const id = s?.id ?? null;
    if (id !== rec.spotId) rec = { spotId: id, position: null, view: null, buildings: [] };
    $("spot").textContent = spotLabel(s);
    render();
  }

  function render() {
    const s = getSpot();
    const lines = [`地点: ${spotLabel(s)}`];
    if (rec.position) lines.push(`position: { longitude: ${rec.position[0]}, latitude: ${rec.position[1]} },`);
    if (rec.view) lines.push(`view: ${rec.view},`);
    if (rec.buildings.length) {
      lines.push("buildings: [");
      for (const b of rec.buildings) {
        lines.push(b.box
          ? `  { id: "${b.id}", box: [${b.box.join(", ")}] }, // ${b.name}`
          : `  { id: "${b.id}" }, // ${b.name}`);
      }
      lines.push("],");
    }
    $("out").value = lines.length > 1 ? lines.join("\n") : "";
  }

  function flash(text) {
    $("msg").textContent = text;
    clearTimeout(flash.t);
    flash.t = setTimeout(() => ($("msg").textContent = ""), 1800);
  }

  box.addEventListener("click", async (e) => {
    const act = e.target.closest("button")?.dataset.act;
    if (!act) return;
    if (act === "fold") {
      const body = box.querySelector(".body");
      body.classList.toggle("hide");
      e.target.textContent = body.classList.contains("hide") ? "ひらく" : "たたむ";
    } else if (act === "pos" && last.point) {
      rec.position = last.point;
      render();
      flash("位置を記録");
    } else if (act === "bldg" && last.bldg) {
      if (!rec.buildings.some((b) => b.id === last.bldg.id)) rec.buildings.push(last.bldg);
      render();
      flash("建物を追加");
    } else if (act === "view") {
      const pos = viewer.getCameraPosition();
      const ang = viewer.getCameraAngle();
      rec.view = JSON.stringify({
        camera: { longitude: round(pos.longitude, 7), latitude: round(pos.latitude, 7), height: round(pos.height, 1) },
        angle: { pitch: round(ang.pitch, 2), yaw: round(ang.yaw, 2) },
      });
      render();
      flash("視点を記録");
    } else if (act === "clear") {
      rec = { spotId: rec.spotId, position: null, view: null, buildings: [] };
      render();
    } else if (act === "copy") {
      const ta = $("out");
      if (!ta.value) return flash("まだ何もありません");
      let ok = false;
      try {
        await navigator.clipboard.writeText(ta.value);
        ok = true;
      } catch {
        // http の LAN 接続などでクリップボード API が使えないとき
        ta.removeAttribute("readonly");
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        try { ok = document.execCommand("copy"); } catch { ok = false; }
        ta.setAttribute("readonly", "");
      }
      flash(ok ? "コピーしました" : "文字欄を長押ししてコピーしてください");
    }
  });

  setInterval(syncSpot, 500);
  syncSpot();

  /** 地図をタップしたときのピック結果を受け取る */
  return function pick(result) {
    if (!result) return;
    const g = new mapray.GeoPoint().setFromGocs(result.position);
    last.point = [round(g.longitude, 7), round(g.latitude, 7)];
    $("point").textContent = `${last.point[0]}, ${last.point[1]}（高さ ${g.altitude.toFixed(1)} m）`;
    btn("pos").disabled = false;

    last.bldg = null;
    if (result.category === mapray.Viewer.Category.TILES_3D && result.tile_content) {
      try {
        const p = result.tile_content.getFeatureProperties(result.tile_feature_id) ?? {};
        if (p.gml_id) {
          // 範囲（_xmin など）は建物にだけある。橋（brid_…）には無いので省く
          const b = [p._xmin, p._ymin, p._xmax, p._ymax].map((v) => round(Number(v), 6));
          const isBridge = p.gml_id.startsWith("brid_");
          last.bldg = {
            id: p.gml_id,
            box: b.every(Number.isFinite) ? b : null,
            name: p["gml:name"] || p["bldg:usage"] || (isBridge ? "橋" : "建物"),
          };
        }
      } catch { /* 属性の無いタイル */ }
    }
    $("bldg").textContent = last.bldg ? `${last.bldg.name} ${last.bldg.id}` : "—（建物ではない）";
    btn("bldg").disabled = !last.bldg;
  };
}
