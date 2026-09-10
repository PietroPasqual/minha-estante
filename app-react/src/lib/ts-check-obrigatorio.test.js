// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

// ---------- um portão que dependia de disciplina ----------
// O `npm run typecheck` roda com `checkJs: false`, de propósito: só é
// verificado o arquivo que PEDE, com `// @ts-check` na primeira linha.
// Os 23 arquivos de `src/services/` pedem — hoje, todos. Mas nada
// obrigava o 24º, e um serviço novo sem o pragma entra no repositório
// com o `typecheck` verde, sem que ninguém veja.
//
// A medição que mostra o buraco:
//
//   printf 'const n = 1;\nexport const x = n.naoExiste();\n' \
//     > src/services/__sonda.js
//   npx tsc -p jsconfig.json --noEmit; echo "saída=$?"   # 0
//   # com `// @ts-check` na primeira linha: saída=1, TS2339
//
// É a mesma forma do defeito que o B4 fechou, um tamanho menor: um
// passo verde que não mede o que promete medir. A cobertura da camada
// era um acordo entre pessoas, não uma regra do repositório.
//
// ---------- por que teste, e não regra de ESLint ----------
// A regra daria o erro no editor, o que é melhor. Mas ela só roda SOBRE
// um arquivo: se `src/services/` for renomeado, esvaziado ou tirado do
// alcance do lint, a regra simplesmente nunca dispara e o portão fica
// verde sobre coisa nenhuma — que é exatamente o defeito que este
// arquivo existe para fechar. Um teste varre o diretório e pode exigir
// que a varredura tenha ACHADO algo. Além disso, uma regra nova exigiria
// um plugin local de ESLint, e não há nenhum aqui; a varredura de árvore
// com lista de diretórios já é o padrão da casa
// (`dependencia-declarada.test.js`).
//
// ---------- o que o tsc aceita, medido ----------
// Um `includes("@ts-check")` passaria com o pragma no meio do arquivo,
// dentro de uma string, ou num comentário de BLOCO. Os três casos foram
// medidos com a sonda acima, e o terceiro surpreende:
//
//   // @ts-check na linha 1 .................. verifica
//   // @ts-check depois de outro comentário .. verifica
//   /* @ts-check */ no topo ................. NÃO verifica
//   // @ts-check depois de código ............ NÃO verifica
//   dentro de string ........................ NÃO verifica
//
// Por isso a leitura abaixo varre a trivia inicial do arquivo como o
// compilador varre: comentário de LINHA antes do primeiro token de
// código conta; comentário de bloco, não; qualquer coisa depois do
// primeiro código encerra a busca.
const raiz = resolve(import.meta.dirname, "../..");

// ---------- a lista de diretórios cobertos mora aqui ----------
// Um diretório só, hoje. Está numa lista mesmo assim porque o dia em que
// `src/lib/` entrar no `@ts-check` é uma linha aqui, e não um arquivo de
// configuração novo para um caso só.
//
// A varredura NÃO desce em subdiretório, e isso é a decisão do
// `jsconfig.json` e não um descuido: `src/services/importers/` fica fora
// do `@ts-check` de propósito, porque fala com API de terceiro, e tipar
// resposta alheia é trabalho de outro tipo.
const DIRETORIOS_COBERTOS = ["src/services"];

// Percorre o começo do arquivo como o compilador percorre: espaço em
// branco e comentários até o primeiro token de código. Devolve `true` se
// algum comentário de linha desse trecho trouxer o pragma.
function pedeVerificacao(fonte) {
  let i = 0;
  while (i < fonte.length) {
    const c = fonte[i];
    if (c === " " || c === "\t" || c === "\r" || c === "\n") {
      i += 1;
      continue;
    }
    if (c === "/" && fonte[i + 1] === "/") {
      const quebra = fonte.indexOf("\n", i);
      const linha = fonte.slice(i, quebra === -1 ? fonte.length : quebra);
      if (/@ts-check\b/.test(linha)) return true;
      i = quebra === -1 ? fonte.length : quebra + 1;
      continue;
    }
    // Comentário de bloco é pulado, e nunca conta: o tsc não lê o pragma
    // dentro dele. Medido acima.
    if (c === "/" && fonte[i + 1] === "*") {
      const fim = fonte.indexOf("*/", i + 2);
      if (fim === -1) return false;
      i = fim + 2;
      continue;
    }
    return false;
  }
  return false;
}

const cobertos = DIRETORIOS_COBERTOS.flatMap((dir) =>
  readdirSync(resolve(raiz, dir), { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(".js") && !e.name.endsWith(".test.js"))
    .map((e) => `${dir}/${e.name}`)
);

describe("todo arquivo dos diretórios cobertos pede verificação de tipo", () => {
  // Sem isto, um diretório renomeado deixaria o teste abaixo passar
  // sobre uma lista vazia — que é a forma exata do defeito que ele
  // fecha. O número é um piso, e não a contagem: serviço novo não deve
  // obrigar a mexer aqui.
  it("a varredura acha os arquivos", () => {
    expect(
      cobertos.length,
      `a varredura não achou arquivo em ${DIRETORIOS_COBERTOS.join(", ")}`
    ).toBeGreaterThan(15);
  });

  it("nenhum deles fica de fora do typecheck", () => {
    const semPragma = cobertos.filter(
      (arquivo) => !pedeVerificacao(readFileSync(resolve(raiz, arquivo), "utf8"))
    );
    expect(
      semPragma,
      `estes arquivos passam pelo \`npm run typecheck\` sem serem ` +
        `verificados: o \`jsconfig.json\` roda com \`checkJs: false\`, ` +
        `então só é conferido quem começa com \`// @ts-check\`. ` +
        `Ponha o pragma na primeira linha (comentário de LINHA — o de ` +
        `bloco o tsc ignora) e rode \`npm run typecheck\`. Se o arquivo ` +
        `não puder entrar agora, o lugar de dizer isso é o ` +
        `\`jsconfig.json\`, com o motivo, e não este teste`
    ).toEqual([]);
  });
});

// ---------- e o portão que o portão pressupõe ----------
// O teste acima confere o pragma. O pragma só significa alguma coisa se
// o `tsc` estiver OLHANDO para esses arquivos: tirar `src/**/*.js` do
// `include` deixaria os 23 pragmas intactos, este teste verde, e o
// `typecheck` medindo nada.
describe("o typecheck alcança os diretórios cobertos", () => {
  const jsconfig = readFileSync(resolve(raiz, "jsconfig.json"), "utf8");

  it("o `include` do jsconfig pega o `.js` de dentro do src/", () => {
    // O jsconfig tem comentários, então não é JSON que o `JSON.parse`
    // leia. O que interessa é uma linha só, e ela é literal.
    expect(jsconfig, "o `include` deixou de alcançar os arquivos com pragma").toMatch(
      /"include"\s*:\s*\[[^\]]*"src\/\*\*\/\*\.js"/
    );
  });
});
