// 画面の CSS は、注意の画面にも効くようここで読み込む
import "@mapray/ui/mapray.css";
import "./style.css";

// スマホ幅で開いたときは、3D 地図のデータ転送量が多いことを先に知らせてから地図を読み込む

const gate = document.getElementById("data-warning");

function start() {
  gate?.remove();
  import("./main.js");
}

if (!gate || !matchMedia("(max-width: 720px)").matches) {
  start();
} else {
  gate.hidden = false;
  document.getElementById("data-warning-ok").addEventListener("click", start);
}
