import { resolve } from "node:path";
import { minimal2023Preset } from "@vite-pwa/assets-generator/config";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const background = "#05080d";
const onBackground = { background, fit: "contain" } as const;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, resolve(import.meta.dirname, "../.."), "");
  const api = `http://localhost:${env.PORT ?? "3000"}`;
  return {
    plugins: [
      react(),
      VitePWA({
        registerType: "autoUpdate",
        pwaAssets: {
          image: "public/icon.svg",
          preset: {
            ...minimal2023Preset,
            maskable: { ...minimal2023Preset.maskable, resizeOptions: onBackground },
            apple: { ...minimal2023Preset.apple, resizeOptions: onBackground },
          },
        },
        manifest: {
          name: "RPG-App",
          short_name: "RPG-App",
          description: "Terminal de bord des joueurs",
          lang: "fr",
          start_url: "/",
          scope: "/",
          display: "standalone",
          orientation: "portrait",
          background_color: background,
          theme_color: background,
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,woff2,png,svg,ico}"],
          navigateFallbackDenylist: [/^\/api\//, /^\/socket\.io\//, /^\/gm(\/|$)/],
        },
      }),
    ],
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": api,
        "/socket.io": { target: api, ws: true },
      },
    },
  };
});
