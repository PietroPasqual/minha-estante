import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import apresentacaoNoHtml from "./plugins/apresentacao-no-html.js";
import cspPorHash from "./plugins/csp-por-hash.js";

// Ver o comentário da catraca, mais abaixo.
export const CALIBRADO_PARA_VITEST = 4;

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

    // A major do vitest sob a qual os pisos de cobertura abaixo foram
    // medidos. Ela não muda comportamento nenhum: existe para o
    // `catraca-da-cobertura.test.js` comparar com a versão instalada e
    // quebrar quando alguém subir o vitest sem refazer a medição.
    //
    // Foi exatamente o que aconteceu na subida do 2 para o 4: os pisos
    // continuaram parecendo válidos, e não eram — mediam outra coisa.
    // Sem esta amarra, o único aviso é o CI vermelho, e a reação mais
    // provável a um CI vermelho é baixar o número.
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
      // ---------- a régua mudou, e o número sozinho mente ----------
      // Até o vitest 2 estes pisos eram 90 / 90 / 80 / 88, medidos em
      // 16/08/2026. O vitest 4 troca o provider v8 de "faixas de
      // execução mapeadas por sourcemap" para contagem por AST, e isso
      // não é ajuste fino: é outra unidade.
      //
      // O MESMO código, na mesma suíte, medido nas duas versões:
      //
      //                    vitest 2              vitest 4
      //   instruções   22566/24290  92,90%    7475/8670  86,21%
      //   linhas       22566/24290  92,90%    6158/7031  87,58%
      //   ramos         6002/6763   88,74%    5772/7118  81,09%
      //   funções       1100/1343   81,90%    2037/2445  83,31%
      //
      //   linhas NÃO cobertas          1724                 873
      //
      // A porcentagem caiu enquanto o buraco real ENCOLHEU PELA METADE.
      // O denominador de linhas passou de 24.290 para 7.031 porque o v8
      // antigo inflava a conta; funções, que o v4 enxerga em MAIOR
      // número (2.445 contra 1.343), até subiu de piso — de 80 para 83.
      //
      // Baixar piso para destravar CI é proibido, e não é o que está
      // acontecendo aqui: não há como comparar 90 de uma régua com 90 de
      // outra. Os valores abaixo são a medição de 03/09/2026 sob a régua
      // NOVA, arredondada para baixo, exatamente como os antigos eram
      // sob a antiga. A catraca segue fazendo a única coisa que faz:
      // avisar quando cair a partir de hoje.
      //
      // ---------- o que a régua nova revelou, e é dívida real ----------
      // 15 arquivos que o vitest 2 mostrava com 100% de linhas não estão
      // cobertos. Os piores: ImportarCard.jsx (50%), FavoritosCard.jsx
      // (66,7%), Estrelas.jsx (75%), Perfil.jsx (80%), BottomNav.jsx
      // (85,7%), useRota.js (86,1%). Isso NÃO é mudança de unidade — é
      // vazio que estava escondido. Fechar não cabia neste upgrade: as
      // 873 linhas descobertas estão espalhadas por 101 arquivos, e os
      // 15 maiores somam só metade delas.
      //
      // Funções segue abaixo das outras porque o vazio se concentra em
      // tela — um modal que nenhum teste monta conta zero função e uma
      // linha só de import. Ver a seção "Testes" do README.
      //
      // Quem trocar de vitest de novo tem de repetir esta medição: o
      // `catraca-da-cobertura.test.js` amarra estes pisos à major
      // declarada em CALIBRADO_PARA_VITEST, e quebra se as duas se
      // separarem.
      thresholds: {
        lines: 87,
        statements: 86,
        functions: 83,
        branches: 81,
      },
    },
  },
}));
