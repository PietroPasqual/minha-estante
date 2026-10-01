const expo = require("eslint-config-expo/flat");

module.exports = [
  ...expo,
  {
    ignores: ["node_modules/**", ".expo/**", "android/**", "ios/**", "coverage/**"],
  },
  // Os geradores de vetor importam a web EMPACOTADA num caminho fora do
  // repositório (o cabeçalho de cada um tem o comando; ver ADR 0007). O
  // pacote só existe depois de rodar o esbuild à mão, então o lint passava
  // apenas no container onde alguém tinha gerado os vetores por último — e
  // reprovava numa cópia limpa, que é onde um CI vai rodar. As outras regras
  // continuam valendo para eles.
  {
    files: ["src/nucleo/vetores/gerar*.mjs"],
    rules: { "import/no-unresolved": "off" },
  },
  // Os scripts do CI (orçamento e deriva dos vetores) rodam no Node, e não
  // no aparelho: o `eslint-config-expo` lê `.js` como código do app, onde
  // `__dirname` não existe. Declarado só aqui, e só ele — é o único global
  // do Node que eles usam além dos que o React Native também tem.
  {
    files: ["scripts/*.js"],
    languageOptions: { globals: { __dirname: "readonly" } },
  },
  // ---------- aviso, e não erro: dívida reconhecida ----------
  // O `eslint-config-expo` que o SDK 57 pede (~57.0.2; o projeto estava no
  // 10.0.0) traz o `react-hooks` 7, cuja regra nova acusa cinco efeitos
  // que carregam dados do SQLite: estante.tsx, ler.tsx, sincronizacao.tsx,
  // useSessao.ts e useSessaoLeitura.ts. Ela está certa em quatro — um
  // `setState` síncrono no caminho de borda (sem usuário, sem obra, sem
  // configuração), uma renderização a mais — e erra no quinto: a análise
  // não enxerga o `await`, e o carregar da sincronização só grava DEPOIS
  // dele.
  //
  // É a mesma decisão da web (app-react/eslint.config.js): consertar é
  // derivar o estado da chave que mudou, cinco telas reescritas, e isso é
  // tarefa própria, não efeito colateral de alinhar o lint. O `--max-warnings`
  // do script `lint` é a catraca: a dívida fica em cinco e não cresce
  // (ADR 0026).
  {
    rules: { "react-hooks/set-state-in-effect": "warn" },
  },
];
