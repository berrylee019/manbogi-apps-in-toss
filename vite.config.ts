import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import aitDevtools from "@apps-in-toss/devtools/unplugin";

// `aitDevtools.vite()`는 브라우저(vite dev)에서 앱인토스 SDK를 흉내 내 주는 개발 도구예요.
// devDependency라서 배포 번들에는 들어가지 않아요.
// (테스트(vitest)에서는 개발 서버를 띄우지 않으므로 붙이지 않아요.)
export default defineConfig(({ mode }) => ({
  plugins: mode === "test" ? [react()] : [aitDevtools.vite(), react()],
  // 앱인토스 번들은 webBundleDir(index.html이 있는 폴더) 기준으로 로드되므로 상대 경로를 써요.
  base: "./",
  build: {
    outDir: "dist",
    sourcemap: false,
  },
  server: { host: "127.0.0.1", hmr: false },
  test: {
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
    environment: "node",
    api: false,
  },
}));
