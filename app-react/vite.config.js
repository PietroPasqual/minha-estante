import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Config do Vite + Vitest.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    open: true,
  },
  build: {
    outDir: "dist",
    rollupOptions: {
      output: {
        // separa as bibliotecas grandes em arquivos próprios: o navegador
        // as guarda em cache e não rebaixa tudo a cada atualização do app
        manualChunks: {
          supabase: ["@supabase/supabase-js"],
          motion: ["motion"],
          vendor: ["react", "react-dom", "zustand"],
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
  },
});
