import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

// ---------- o defeito que 4.470 testes deixaram passar ----------
// Uma foto do app instalado no telefone mostrou a faixa do topo, as abas
// e a barra de contagem terminando no meio da tela, com a grade e a
// barra de baixo indo até a borda. Não era a faixa encolhendo: era a
// PÁGINA ficando mais larga que a janela, e tudo que obedece à largura
// da janela ficando do tamanho certo dentro de um documento errado.
//
// A causa foi uma coluna de grade escrita como `1fr`. `1fr` é atalho de
// `minmax(auto, 1fr)`, e esse `auto` de MÍNIMO vale o min-content da
// coluna. Numa coluna que contém `<img>`, min-content é a largura
// INTRÍNSECA da imagem — 1200px numa capa de verdade —, e `width: 100%`
// no `<img>` não muda min-content nenhum. Duas colunas dessas dentro de
// um telefone de 390px arrastam o documento inteiro para o lado.
//
// A primeira varredura de transbordo não viu nada porque as capas dela
// tinham 200 e 400px de largura. Com capas de 1200x1800 — o tamanho que
// vem dos servidores de verdade — o transbordo apareceu em toda largura
// de telefone: +369px a 320, +302 a 390, +152 a 540.
//
// ---------- por que este teste não conta pixel ----------
// Nenhum teste de CSS deste repositório enxerga layout: eles leem a
// folha. Então o que dá para guardar não é "a página não transborda" e
// sim a CONDIÇÃO que fez ela transbordar — uma capa que estica dentro de
// uma coluna sem piso. Um teste de pixel exigiria navegador; este pega o
// mesmo erro no arquivo, que é onde ele é escrito.

const DIR = resolve(process.cwd(), "src");
const folhas = [];
(function varrer(d) {
  for (const nome of readdirSync(d, { withFileTypes: true })) {
    const caminho = resolve(d, nome.name);
    if (nome.isDirectory()) varrer(caminho);
    else if (nome.name.endsWith(".css"))
      folhas.push({ caminho, css: readFileSync(caminho, "utf8") });
  }
})(DIR);

const REGRAS = folhas.flatMap(({ caminho, css }) =>
  analisarCss(css).map((r) => ({ ...r, arquivo: caminho.slice(DIR.length + 1) }))
);

const declaracao = (corpo, prop) => {
  const m = corpo.match(new RegExp(`(?:^|[;{])\\s*${prop}\\s*:\\s*([^;}]+)`));
  return m ? m[1].trim() : null;
};

// ---------- as capas que esticam, e a grade de cada uma ----------
// Uma capa de largura FIXA (`.cover`, 64px) não tem esse problema: o
// min-content dela é conhecido e pequeno. Quem estica é quem foi escrito
// em porcentagem, e cada uma dessas precisa de uma coluna com piso.
//
// A tabela é a mão humana do teste, e as duas primeiras asserções
// existem para que ela não apodreça em silêncio: se alguém der largura
// fixa à `.tile-cover`, a linha passa a mentir e o teste avisa em vez de
// continuar verde por engano.
const CAPAS_QUE_ESTICAM = [
  { capa: ".tile-cover", grade: ".grade", onde: "o modo Grade da estante" },
  // O leque da pasta na grade: as três capinhas deixaram de medir 40×58px
  // fixos e passaram a valer uma porcentagem da caixa, para ocuparem o
  // mesmo espaço que a capa do tile ao lado. Elas são `position:
  // absolute`, então não entram no min-content de coluna nenhuma — mas a
  // grade em que moram é a mesma `.grade`, e é ela que a linha confere.
  { capa: ".grade .mini-cover", grade: ".grade", onde: "o leque da pasta, no modo Grade" },
  // A vitrine de destaques do perfil: quatro capas GRANDES numa linha, o
  // que só funciona com largura em porcentagem — capa de 72px fixos aqui
  // seria a mesma capa do cartão de favoritos, e o bloco perderia a
  // razão de existir. Entrou já com o defeito que este arquivo descreve,
  // e foi este teste que o pegou.
  {
    capa: ".perfil-destaque-item .cover",
    grade: ".perfil-destaques-grid",
    onde: "a vitrine de destaques do perfil",
  },
  // O modo Grade da estante pública: a mesma pintura do `.tile`, numa
  // folha própria porque a pública não pode usar classe do estante.css.
  { capa: ".pub-tile-cover", grade: ".pub-grade", onde: "a Grade da estante pública" },
  // A vista Capas da estante pública: só os pôsteres, três por linha no
  // celular e quantos couberem de 140px para cima no PC.
  { capa: ".pub-poster-capa", grade: ".pub-capas", onde: "a vista Capas da estante pública" },
  // A grade de populares do primeiro passo do onboarding: começar sem
  // digitar, tocando nas capas.
  {
    capa: ".onboarding-popular-capa",
    grade: ".onboarding-grade",
    onde: "as populares do primeiro passo do onboarding",
  },
  // As capas encontradas para escolher, no formulário da obra.
  {
    capa: ".escolher-capa-op img",
    grade: ".escolher-capa-grade",
    onde: "a escolha de capa no formulário",
  },
];

describe("capa que estica não arrasta a página para o lado", () => {
  it.each(CAPAS_QUE_ESTICAM)("$capa continua sendo uma capa que estica", ({ capa }) => {
    const regra = REGRAS.find((r) => r.sel === capa && declaracao(r.corpo, "width"));
    expect(regra, `${capa} sumiu da folha — a tabela deste teste está velha`).toBeTruthy();
    expect(declaracao(regra.corpo, "width")).toMatch(/%/);
  });

  // ---------- toda faixa da grade precisa de piso explícito ----------
  // Não é só a declaração base: um `@media` que redefine as colunas pode
  // reintroduzir o `1fr` pelado, e foi assim que a versão anterior desta
  // regra existiu por seis dias. Por isso a asserção varre TODAS as
  // declarações de `grid-template-columns` do seletor.
  it.each(CAPAS_QUE_ESTICAM)("$grade dá piso a cada coluna ($onde)", ({ grade, capa }) => {
    const decls = REGRAS.filter((r) => r.sel === grade)
      .map((r) => ({ valor: declaracao(r.corpo, "grid-template-columns"), contexto: r.contexto }))
      .filter((d) => d.valor);
    expect(decls.length, `${grade} não declara colunas em lugar nenhum`).toBeGreaterThan(0);
    for (const { valor, contexto } of decls) {
      // `1fr` fora de um `minmax(` é `minmax(auto, 1fr)`, e é o mínimo
      // `auto` que abre a porta para a largura intrínseca da ${capa}.
      const semMinmax = valor.replace(/minmax\([^)]*\)/g, "");
      expect(
        semMinmax,
        `${grade}${contexto ? ` dentro de ${contexto}` : ""} usa \`1fr\` sem piso: ` +
          `a ${capa} passa a valer a largura intrínseca da imagem (1200px numa capa real) ` +
          `e o documento fica mais largo que a janela. Use \`minmax(0, 1fr)\`.`
      ).not.toMatch(/\dfr|\bfr\b/);
    }
  });

  // ---------- e uma capa nova não entra sem passar por aqui ----------
  // A tabela acima só protege o que ela conhece. Esta asserção é o que
  // impede a próxima capa em porcentagem de repetir o defeito: qualquer
  // regra nova que estique uma imagem tem de aparecer na tabela, com a
  // grade dela conferida junto.
  it("nenhuma capa em porcentagem ficou de fora da tabela", () => {
    const conhecidas = new Set(CAPAS_QUE_ESTICAM.map((c) => c.capa));
    const esticam = REGRAS.filter(
      (r) =>
        /-(cover|capa)\b|\bcover\b/.test(r.sel) &&
        /%/.test(declaracao(r.corpo, "width") || "") &&
        !declaracao(r.corpo, "max-width")
    ).map((r) => `${r.sel} (${r.arquivo})`);
    const novas = esticam.filter((s) => !conhecidas.has(s.split(" (")[0]));
    expect(
      novas,
      "capa em porcentagem sem entrada na tabela deste teste: confira em que grade ela mora " +
        "e se as colunas dessa grade têm piso explícito"
    ).toEqual([]);
  });
});
