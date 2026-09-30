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
];
