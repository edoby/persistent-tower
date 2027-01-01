import { defineConfig } from "vite";

const pages = process.env.GITHUB_PAGES === "1";

export default defineConfig({
  base: pages ? "/persistent-tower/" : "./",
  build: {
    outDir: "dist",
    assetsDir: "assets",
    sourcemap: false,
    rollupOptions: {
      output: {
        entryFileNames: "assets/boot.js",
        chunkFileNames: "assets/game.js",
        assetFileNames: "assets/[name][extname]",
      },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION || "0.1.0"),
    __PAGES_ORIGIN__: JSON.stringify("https://edoby.github.io/persistent-tower"),
  },
});
