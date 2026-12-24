import { defineConfig } from "vite";

export default defineConfig({
  // GitHub Pages（https://<user>.github.io/<repo>/）でも動くよう相対パスで出力する
  base: "./",
  // 同じ Wi-Fi のスマホから http://<この PC の IP>:5173/ で開けるようにする（開発サーバーのみ）
  server: { host: true },
});
