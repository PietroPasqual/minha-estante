import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

// ---------- todo `var(--x)` aponta para alguém ----------
// Um `var()` de variável que ninguém define não dá erro em lugar nenhum:
// a declaração inteira vira `unset` na hora do cálculo, e a tela segue
// em frente errada, em silêncio. Três passaram assim:
//
//   - `.moldura-progresso` pedia `var(--mono)`, que não existia: o
//     número saía na fonte do texto;
//   - `.feed-post-autor:focus-visible` pedia `var(--accent)` (em
//     inglês, num app de `--acento`): o contorno de foco virava `none`,
//     e quem anda de Tab não via onde estava;
//   - `.sugestao-avatar` pedia `var(--card-2, #2a2a2a)`: a reserva valia
//     sempre, e no tema claro a inicial sumia no cinza-chumbo.
//
// A reserva não salva: o terceiro tinha uma, e o defeito era ela.
//
// Definir vale de dois lugares: numa folha (`--x: ...`) ou no código,
// que escreve variáveis no `style` (a cor de destaque do perfil, a
// alvenaria do painel). Do código, basta o nome aparecer entre aspas.
// Comentário não conta, nem para usar nem para definir.

// caminho a partir da raiz do projeto: em jsdom, o import.meta.url do
// vitest não é um endereço de arquivo
const raiz = resolve(process.cwd(), "src");
const arquivos = [];
const andar = (dir) => {
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) andar(caminho);
    else arquivos.push(caminho);
  }
};
andar(raiz);

const semComentario = (texto) => texto.replace(/\/\*[\s\S]*?\*\//g, "");
const nomes = (texto, padrao) => [...texto.matchAll(padrao)].map((m) => m[1]);
const USO = /var\(\s*(--[\w-]+)/g;

const folhas = arquivos
  .filter((a) => a.endsWith(".css"))
  .map((a) => [a.slice(raiz.length + 1), semComentario(readFileSync(a, "utf8"))]);
const codigo = arquivos
  .filter((a) => /\.jsx?$/.test(a) && !/\.test\.|__tests__/.test(a))
  .map((a) => readFileSync(a, "utf8"))
  .join("\n");

const definidas = new Set([
  ...folhas.flatMap(([, css]) => nomes(css, /(--[\w-]+)\s*:/g)),
  ...nomes(codigo, /["'`](--[\w-]+)["'`]/g),
]);
const orfas = (texto) => [...new Set(nomes(texto, USO))].filter((n) => !definidas.has(n));

describe("toda variável de CSS usada tem quem a defina", () => {
  it("há folhas para conferir", () => {
    expect(folhas.length).toBeGreaterThan(5);
  });

  it.each(folhas)("%s", (_arquivo, css) => {
    expect(orfas(css), "variável sem definição: a declaração inteira vira `unset`").toEqual([]);
  });

  it("e o código, nos estilos que escreve", () => {
    expect(orfas(codigo)).toEqual([]);
  });
});
