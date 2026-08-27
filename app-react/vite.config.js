import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import apresentacaoNoHtml from "./plugins/apresentacao-no-html";
import cspPorHash from "./plugins/csp-por-hash";

// Config do Vite + Vitest.
export default defineConfig(({ mode }) => ({
  // O `cspPorHash` vem DEPOIS do `apresentacaoNoHtml` porque lê o HTML
  // que aquele terminou de escrever — inclusive o `<script>` do JSON-LD
  // que ele injeta.
  plugins: [react(), apresentacaoNoHtml(), cspPorHash()],
  server: {
    port: 3000,
    open: true,
    // ---------- os testes alcançam as Edge Functions ----------
    // A lógica pura das funções do Supabase mora em
    // `supabase/functions/_compartilhado/`, que fica FORA da raiz do
    // Vite (esta pasta). Sem esta liberação o Vitest não consegue nem
    // carregar o arquivo de teste de lá.
    //
    // Só no modo `test`: o servidor de DESENVOLVIMENTO continua
    // limitado ao app, e é ele que fica escutando numa porta.
    ...(mode === "test" ? { fs: { allow: [".."] } } : {}),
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
    // O padrão do Vitest não sai da raiz. A lógica das Edge Functions
    // (autorização, agrupamento, limite de chamadas) é testada como
    // qualquer outra — ver o `fs.allow` logo acima.
    include: [
      "src/**/*.{test,spec}.{js,jsx,ts,tsx}",
      "scripts/**/*.{test,spec}.js",
      "../supabase/functions/**/*.{test,spec}.ts",
    ],
    // Credenciais de mentira para os testes: dezenas deles importam os
    // services (e, por tabela, o cliente do Supabase) sem dublê. Sem
    // isto o resultado passaria a depender de existir um .env na
    // máquina — e o console encheria de aviso de credencial faltando.
    env: {
      VITE_SUPABASE_URL: "https://testes.invalid",
      VITE_SUPABASE_ANON_KEY: "chave-de-teste",
    },

    // ---------- cobertura: catraca, não meta ----------
    // Os pisos abaixo são a MEDIÇÃO DE HOJE arredondada para baixo, e não
    // um número aspiracional. Eles existem para uma coisa só: avisar
    // quando a cobertura CAIR. Um piso inventado acima do real deixaria o
    // CI vermelho no dia em que foi escrito, e a primeira reação a uma
    // trava que grita sempre é desligá-la.
    //
    // Subir esses números é bem-vindo, e é uma linha visível no diff —
    // como o teto do `orcamento.json`.
    coverage: {
      provider: "v8",
      // `text-summary` para o log do CI (três linhas, não trezentas) e
      // `html` para quem for procurar o vazio de verdade na máquina.
      reporter: ["text-summary", "html"],
      reportsDirectory: "coverage",
      include: ["src/**/*.{js,jsx}"],
      exclude: [
        // Os próprios testes: contá-los mediria o quanto o teste executa
        // a si mesmo, que é sempre quase 100% e não diz nada.
        "src/**/*.test.{js,jsx}",
        "src/**/__tests__/**",
        // `main.jsx` monta o React na página e não tem o que testar sem
        // um navegador; ele é justamente o que o E2E do M4 vai cobrir.
        "src/main.jsx",
        // `tipos/tabelas.js` são 230 linhas de `@typedef` e UMA de
        // código (`export {}`). O próprio cabeçalho dele diz: "ele não
        // roda". O v8 conta as 230 como não executadas, e elas sozinhas
        // derrubavam o total de 90,99% para 89,99% — abaixo do piso, com
        // o CI vermelho por um arquivo que não tem o que testar.
        //
        // Não há teste que conserte isso: escrever um que importe o
        // arquivo cobriria a linha do `export` e deixaria as outras 230
        // exatamente como estão. Quem guarda este arquivo é o
        // `npm run typecheck`, e o `colunas-do-banco.test.js` guarda os
        // nomes de coluna que ele declara.
        "src/tipos/tabelas.js",
      ],
      // Medição de 16/08/2026, arredondada para baixo: linhas e
      // instruções 90,98%, ramos 88,65%, funções 80,73%.
      //
      // Funções fica bem abaixo das outras três porque o vazio está
      // concentrado em tela — um modal que nenhum teste monta conta zero
      // função e uma linha só de import. Ver a seção "Testes" do README.
      thresholds: {
        lines: 90,
        statements: 90,
        functions: 80,
        branches: 88,
      },
    },
  },
}));
