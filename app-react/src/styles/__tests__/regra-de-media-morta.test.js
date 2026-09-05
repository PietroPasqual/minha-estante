import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve, join } from "node:path";
import { analisarCss } from "./analisar-css";

// ---------- a regra de `@media` que nasce morta ----------
// `@media` NÃO acrescenta especificidade. Uma regra dentro de um
// `@media`, escrita ANTES de uma regra de mesmo seletor fora de qualquer
// media, perde o empate — e perde em silêncio: ela continua no arquivo,
// continua parecendo que está fazendo alguma coisa, e não faz.
//
// Não é hipótese. Aconteceu três vezes neste projeto:
//
//   `.mast-busca`   a regra que a acendia no celular vinha antes do
//                   `display: none` da base, e a lupa não aparecia;
//   `.mast-busca`   de novo, quando `.user-actions .logout-btn` (duas
//                   classes) passou a vencer a de uma classe;
//   `.perfil-tabs`  um `flex-basis: 100%` dentro de `max-width: 379px`
//                   escrito acima do `flex: 1` da base — e `flex: 1` é
//                   atalho de `flex: 1 1 0%`, então ele reescrevia o
//                   `flex-basis` sem nomeá-lo. O transbordo de 31px a
//                   320px continuou exatamente igual.
//
// O terceiro é o que este arquivo existe para pegar, e é o mais
// escorregadio: a propriedade morta nem aparece na regra que a matou.
//
// ---------- o que ele NÃO tenta fazer ----------
// Comparar dois `@media` entre si. Duas condições podem se sobrepor ou
// não, e decidir isso direito é escrever um resolvedor de media queries.
// A regra aqui é a inequívoca: quem está DENTRO de um media perde para
// quem vem DEPOIS e está FORA de todos.

const DIR = resolve(process.cwd(), "src");
const folhas = [];
(function varrer(d) {
  for (const nome of readdirSync(d)) {
    const caminho = join(d, nome);
    if (statSync(caminho).isDirectory()) varrer(caminho);
    else if (nome.endsWith(".css")) folhas.push(caminho);
  }
})(DIR);

// ---------- atalhos que matam sem nomear ----------
// `flex: 1` escreve `flex-basis`. `margin: 0` escreve `margin-top`.
// Comparar só o nome da propriedade deixaria passar exatamente o caso
// que motivou este arquivo.
const ATALHOS = {
  flex: ["flex-grow", "flex-shrink", "flex-basis"],
  margin: ["margin-top", "margin-right", "margin-bottom", "margin-left"],
  padding: ["padding-top", "padding-right", "padding-bottom", "padding-left"],
  background: [
    "background-color",
    "background-image",
    "background-size",
    "background-position",
    "background-repeat",
    "background-attachment",
  ],
  border: ["border-width", "border-style", "border-color"],
  font: ["font-size", "font-weight", "font-family", "font-style", "line-height"],
  inset: ["top", "right", "bottom", "left"],
  "grid-template": ["grid-template-columns", "grid-template-rows"],
  gap: ["row-gap", "column-gap"],
  overflow: ["overflow-x", "overflow-y"],
};

// Um `Set` com a propriedade e tudo o que ela escreve por baixo.
const escreve = (prop) => new Set([prop, ...(ATALHOS[prop] || [])]);

const declaracoes = (corpo) =>
  [...corpo.replace(/\/\*[\s\S]*?\*\//g, " ").matchAll(/(^|[;{])\s*([a-z-]+)\s*:/g)].map(
    (m) => m[2]
  );

const mortas = [];
for (const caminho of folhas) {
  const css = readFileSync(caminho, "utf8");
  const regras = analisarCss(css);
  // O `analisarCss` devolve na ordem do arquivo, e é essa ordem que
  // decide o empate — por isso o índice serve de "quem vem depois".
  regras.forEach((r, i) => {
    if (!r.contexto.includes("@media")) return;
    const props = new Set(declaracoes(r.corpo));
    for (let j = i + 1; j < regras.length; j++) {
      const outra = regras[j];
      if (outra.sel !== r.sel || outra.contexto !== "") continue;
      for (const p of declaracoes(outra.corpo))
        for (const alcancada of escreve(p))
          if (props.has(alcancada))
            mortas.push(
              `${caminho.slice(DIR.length + 1)}: \`${r.sel}\` declara ` +
                `\`${alcancada}\` dentro de \`${r.contexto}\` (linha ${r.linha}), e a ` +
                `regra sem media da linha ${outra.linha} escreve \`${p}\` por cima`
            );
    }
  });
}

describe("nenhuma regra de `@media` é apagada por uma regra sem media escrita depois", () => {
  it("as folhas não têm declaração morta por ordem", () => {
    expect(
      [...new Set(mortas)],
      "regra dentro de `@media` perdendo para uma regra de mesma força escrita depois: " +
        "`@media` não acrescenta especificidade, então mover o bloco para DEPOIS resolve"
    ).toEqual([]);
  });

  // Guarda do próprio medidor: se o varredor parar de achar folhas ou o
  // `analisarCss` mudar de forma, o teste acima passaria feliz medindo o
  // nada — que é o jeito mais comum de um teste destes morrer.
  it("o varredor achou as folhas do projeto", () => {
    expect(folhas.length).toBeGreaterThanOrEqual(5);
    expect(folhas.some((f) => f.endsWith("index.css"))).toBe(true);
  });
});
