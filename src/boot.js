// 画面の CSS は、注意の画面にも効くようここで読み込む
import "@mapray/ui/mapray.css";
import "./style.css";

// スマホ幅で開いたときは、3D 地図のデータ転送量が多いことを先に知らせてから地図を読み込む

const gate = document.getElementById("data-warning");
const loading = document.getElementById("loading");

// 読み込み画面を出しておく最大の時間（ミリ秒）。地図がそろっていなくても、ここで切り替える
const MAX_WAIT = 5000;

async function start() {
  gate?.remove();
  loading.style.setProperty("--wait", `${MAX_WAIT}ms`);
  loading.classList.add("run"); // プログレスバーを伸ばし始める
  const limit = new Promise((resolve) => setTimeout(resolve, MAX_WAIT));
  try {
    const { mapReady } = await import("./main.js");
    await Promise.race([mapReady, limit]); // 地図がある程度そろうまで、読み込み画面を出しておく
    loading.classList.add("done");
    setTimeout(() => loading.remove(), 1200); // ふわっと消える時間（style.css の transition）より少し長く
  } catch (e) {
    console.error(e);
    loading.classList.add("failed");
    loading.querySelector("p").textContent = "地図を読み込めませんでした。ページを再読み込みしてください。";
  }
}

if (!gate || !matchMedia("(max-width: 720px)").matches) {
  start();
} else {
  gate.hidden = false;
  document.getElementById("data-warning-ok").addEventListener("click", start);
}
