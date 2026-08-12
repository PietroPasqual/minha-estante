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
        //
        // A `motion` saiu desta lista de propósito. Forçá-la num pedaço
        // só desfazia o `LazyMotion` de main.jsx: o Rollup juntava o
        // núcleo (que é preciso já) com as features pesadas (que só
        // fazem falta depois da primeira pintura) no MESMO arquivo, e
        // ele voltava para o caminho crítico. Deixando o Rollup decidir,
        // ele separa os dois pela alcançabilidade — o núcleo entra no
        // `index` e as features viram o pedaço `animacoes`, buscado
        // depois. Ver lib/animacoes.js.
        manualChunks: {
          supabase: ["@supabase/supabase-js"],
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
