// O Jest não lê asset: no app, `require("x.svg.lzma")` é um número que o
// Metro dá ao arquivo. Aqui ele vira o caminho do arquivo, que é único
// como o número e diz qual é (Passo 16m, ADR 0067).
const { relative } = require("node:path");

module.exports = {
  process(_fonte, caminho, { config }) {
    return { code: `module.exports = ${JSON.stringify(relative(config.rootDir, caminho))};` };
  },
};
