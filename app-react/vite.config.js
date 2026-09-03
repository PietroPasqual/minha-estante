import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import apresentacaoNoHtml from "./plugins/apresentacao-no-html.js";
import cspPorHash from "./plugins/csp-por-hash.js";

// Config do Vite + Vitest.
export default defineConfig({
  // O `cspPorHash` vem DEPOIS do `apresentacaoNoHtml` porque lê o HTML
  // que aquele terminou de escrever — inclusive o `<script>` do JSON-LD
  // que ele injeta.
  plugins: [react(), apresentacaoNoHtml(), cspPorHash()],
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
        // ---------- forma de função, e não de objeto ----------
        // O rolldown, que o Vite 8 usa no lugar do rollup, recusa a
        // forma de objeto: "Invalid type: Expected Function but received
        // Object". A de função vale nos dois, e casa por CAMINHO em vez
        // de por nome de pacote — o que também conserta a divisão sob o
        // React 19, onde a lista de strings deixava o React inteiro cair
        // dentro do `index`.
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("@supabase/supabase-js")) return "supabase";
          if (/node_modules\/(motion|framer-motion)\//.test(id)) return "motion";
          if (
            /node_modules\/(react|react-dom|scheduler|zustand|use-sync-external-store)\//.test(id)
          )
            return "vendor";
        },
      },
    },
  },
  // ---------- o JSX dos TESTES caiu no runtime clássico ----------
  // O build sempre compilou certo — o `@vitejs/plugin-react` cuida
  // dele. Os testes é que não: com o Vite 8, 918 deles morriam com
  // `ReferenceError: React is not defined`, porque o transform do
  // Vitest passou a assumir o runtime clássico, que exige `import React`
  // em todo arquivo com JSX.
  //
  // Nenhum arquivo do projeto importa React de propósito: o runtime
  // automático existe desde o React 17 justamente para isso. Declarar
  // aqui diz ao transform o que o plugin já fazia no build.
  esbuild: { jsx: "automatic" },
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
});
