import { readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";

import { comandoDoCabecalho, derivas } from "../../scripts/vetores";

// ---------- o comando do cabeçalho produz o que o gerador importa ----------
// Cada gerador de vetor (ver ADR 0007) documenta no cabeçalho o `esbuild`
// que empacota a web, e importa o pacote de um caminho fora do repositório.
// Os dois divergiram em sete dos nove: o cabeçalho gravava em `/tmp/web` e
// o import lia de `/tmp/claude-0/web`. Quem seguisse o comando documentado
// via o gerador falhar sem pacote — e o jeito mais curto de "consertar"
// seria transcrever o vetor à mão, que é o defeito que o mecanismo existe
// para impedir.
const PASTA = join(__dirname, "..", "nucleo", "vetores");

const geradores = readdirSync(PASTA).filter((n) => /^gerar.*\.mjs$/.test(n));

function lerGerador(nome: string) {
  const texto = readFileSync(join(PASTA, nome), "utf8");
  // O mesmo leitor que o CI usa para refazer os vetores (scripts/vetores.js):
  // o comando que este teste confere é o que a deriva executa.
  const comando = comandoDoCabecalho(texto);
  return {
    entradas: [...comando.matchAll(/src\/lib\/([\w-]+)\.js/g)].map((m) => m[1] as string),
    arquivos: [...comando.matchAll(/--outfile=(\S+)/g)].map((m) => m[1] as string),
    pastas: [...comando.matchAll(/--outdir=(\S+)/g)].map((m) => m[1] as string),
    importados: [...texto.matchAll(/from "(\/tmp\/[^"]+)"/g)].map((m) => m[1] as string),
  };
}

describe("os geradores de vetor", () => {
  it("cada vetor .json tem um gerador que o escreve", () => {
    const fontes = geradores.map((g) => readFileSync(join(PASTA, g), "utf8"));
    const semGerador = readdirSync(PASTA)
      .filter((n) => n.endsWith(".json"))
      .filter((json) => !fontes.some((f) => f.includes(`new URL("./${json}"`)));
    expect(semGerador).toEqual([]);
  });

  it.each(geradores)("%s importa só o que o comando do cabeçalho grava", (nome) => {
    const { entradas, arquivos, pastas, importados } = lerGerador(nome);
    expect(importados.length).toBeGreaterThan(0);
    const orfaos = importados.filter(
      (caminho) =>
        !arquivos.includes(caminho) &&
        !(pastas.includes(dirname(caminho)) && entradas.includes(basename(caminho, ".js")))
    );
    expect(orfaos).toEqual([]);
  });
});

// ---------- a deriva (scripts/vetores.js, ADR 0026) ----------
// O CI refaz os vetores e compara com os gravados. As peças puras moram
// aqui; o script inteiro roda no job `vetores` do mobile.yml.
describe("a deriva dos vetores", () => {
  it("o carimbo do dia não é deriva; o conteúdo é", () => {
    const a = '{"gerado_em":"2026-09-01","casos":[1,2]}';
    expect(
      derivas({ "x.json": a }, { "x.json": '{"gerado_em":"2026-10-01","casos":[1,2]}' })
    ).toEqual([]);
    expect(
      derivas({ "x.json": a }, { "x.json": '{"gerado_em":"2026-09-01","casos":[1,3]}' })
    ).toEqual(["x.json"]);
  });

  it("vetor que some ou aparece também é deriva", () => {
    const v = '{"casos":[]}';
    expect(derivas({ "a.json": v }, {})).toEqual(["a.json"]);
    expect(derivas({}, { "b.json": v })).toEqual(["b.json"]);
  });

  it("o comando sai do cabeçalho sem o prefixo e para no primeiro import", () => {
    const texto = [
      "// Explicação que não é comando.",
      "//   cd app-react",
      "//   npx esbuild x.js",
      "import { a } from 'b';",
      "//   isto já é código",
    ].join("\n");
    expect(comandoDoCabecalho(texto)).toBe("cd app-react\nnpx esbuild x.js");
  });

  it("cada gerador do repositório tem comando", () => {
    for (const nome of geradores) {
      expect(comandoDoCabecalho(readFileSync(join(PASTA, nome), "utf8"))).toMatch(/esbuild/);
    }
  });
});
