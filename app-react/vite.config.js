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
  },
  // configuracao dos testes (Vitest)
  test: {
    environment: "jsdom", // simula o navegador nos testes
    globals: true,        // permite usar describe/it/expect sem importar
  },
});
