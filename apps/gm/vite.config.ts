import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, resolve(import.meta.dirname, "../.."), "");
  const api = `http://localhost:${env.PORT ?? "3000"}`;
  return {
    base: "/gm/",
    plugins: [react()],
    server: {
      port: 5174,
      strictPort: true,
      proxy: {
        "/api": api,
        "/socket.io": { target: api, ws: true },
      },
    },
  };
});
