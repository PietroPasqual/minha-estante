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
  // ---------- a dívida foi paga: erro, e não aviso (Passo 14a, ADR 0048) ----------
  // O `react-hooks` 7 (do `eslint-config-expo` do SDK 57) acusou cinco
  // efeitos com `setState` síncrono; a regra ficou como aviso, com a
  // catraca do `--max-warnings` descendo (5 no Passo 15, 4 desde o 9a). As
  // quatro que sobravam foram consertadas como a regra pede — derivar o
  // estado da chave que mudou (`nucleo/daSessao`), ou mudar o estado só
  // nos `.then` —, e a regra volta a ser erro: um efeito novo assim não
  // passa mais nem como aviso.
  {
    rules: { "react-hooks/set-state-in-effect": "error" },
  },
];
