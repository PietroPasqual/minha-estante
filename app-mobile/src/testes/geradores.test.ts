import { readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";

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
  const cabecalho = texto.slice(0, texto.search(/^import /m));
  const comando = cabecalho
    .split("\n")
    .filter((linha) => linha.startsWith("//   "))
    .join("\n");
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
