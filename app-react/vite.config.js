import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import apresentacaoNoHtml from "./plugins/apresentacao-no-html";

// Config do Vite + Vitest.
export default defineConfig({
  plugins: [react(), apresentacaoNoHtml()],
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
    // Credenciais de mentira para os testes: dezenas deles importam os
    // services (e, por tabela, o cliente do Supabase) sem dublê. Sem
    // isto o resultado passaria a depender de existir um .env na
    // máquina — e o console encheria de aviso de credencial faltando.
    env: {
      VITE_SUPABASE_URL: "https://testes.invalid",
      VITE_SUPABASE_ANON_KEY: "chave-de-teste",
    },
  },
});
