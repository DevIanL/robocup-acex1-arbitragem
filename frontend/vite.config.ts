import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Proxy /api e /ws para o backend FastAPI (uvicorn na porta 8000).
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      // Registramos o SW manualmente em main.tsx (registerSW immediate),
      // para que o app recarregue sozinho quando uma versão nova ativar.
      injectRegister: null,
      includeAssets: ["icon.svg"],
      manifest: {
        name: "ACEX1 Arbitragem",
        short_name: "ACEX1",
        description: "PWA do árbitro — RoboCup ACEX1",
        theme_color: "#0075de",
        background_color: "#f6f5f4",
        display: "standalone",
        start_url: "/arbitro",
        icons: [
          {
            src: "icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      "/api": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/ws": { target: "ws://127.0.0.1:8000", ws: true },
    },
  },
});
