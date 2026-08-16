import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import {
  arquivosDeCodigo,
  classesDe,
  classesDoSeletor,
  seletores,
} from "./classes-usadas.js";

// ---------- a fronteira entre o index.css e a folha da estante ----------
// Aqui a fronteira NÃO se paga em bytes, e é bom dizer isso na cara: a
// estante é a seção de entrada, a folha dela viaja no mesmo pedaço do
// `index.css` e ninguém baixa menos por causa da divisão (o cabeçalho do
// `estante.css` traz a medição).
//
// O que este teste guarda é a divisão continuar querendo dizer alguma
// coisa. Sem ele a folha volta a se misturar em duas semanas: uma regra
// da estante escrita no `index.css` não quebra nada e não pesa nada — e
// é exatamente por isso que ninguém repara.
//
// O lado perigoso é o outro, e vale para as duas folhas: uma classe que
// ficou aqui mas é usada por um componente de FORA. Hoje isso não
// aparece na tela, porque a folha é ansiosa; no dia em que a estante for
// adiada, aparece. O teste cobra a fronteira antes disso.

const raiz = resolve(process.cwd(), "src");
const indexCss = readFileSync(join(raiz, "styles/index.css"), "utf8");
const estanteCss = readFileSync(join(raiz, "features/estante/estante.css"), "utf8");

// Os modais adiados da pasta não entram: as regras deles continuam no
// `index.css` até ganharem folha própria (passo 3 do M11), e tratá-los
// como "de dentro" faria o teste aprovar regra no lugar errado.
const MODAIS_ADIADOS = ["RoletaModal.jsx", "HistoricoModal.jsx", "LegendaModal.jsx"];
const daEstante = (caminho) =>
  caminho.includes(`features${sep}estante${sep}`) &&
  !MODAIS_ADIADOS.some((m) => caminho.endsWith(m));

const TODOS = arquivosDeCodigo(raiz);
const DA_ESTANTE = classesDe(TODOS.filter(daEstante));
const DE_FORA = classesDe(TODOS.filter((c) => !daEstante(c)));
const SO_DA_ESTANTE = [...DA_ESTANTE].filter((c) => !DE_FORA.has(c));

describe("a folha da estante existe e é carregada com a estante", () => {
  it("tem conteúdo", () => {
    expect(estanteCss.length).toBeGreaterThan(2000);
  });

  // Todos os seis são ansiosos hoje, e um `import` a mais não custa
  // byte nenhum: o pedaço é o mesmo. O que ele compra é o dia em que um
  // deles for adiado — aí a folha vai junto, sem ninguém lembrar disso.
  it("todo componente da estante importa a folha", () => {
    const componentes = [
      "Estante",
      "Toolbar",
      "BarraSelecao",
      "MetaBar",
      "ObraForm",
      "PublicarPasta",
    ];
    const sem = componentes.filter(
      (nome) =>
        !readFileSync(join(raiz, `features/estante/${nome}.jsx`), "utf8").includes(
          'import "./estante.css"'
        )
    );
    expect(sem, "componente da estante sem a folha").toEqual([]);
  });

  // A folha base precisa ser escrita ANTES das folhas de feature, e num
  // pedaço só quem manda é a ordem do `import`. Com o `index.css`
  // embaixo do `import App`, a `estante.css` saía primeiro e perdia
  // qualquer empate de especificidade para o `index.css`.
  it("o main.jsx importa a folha base antes de qualquer componente", () => {
    const main = readFileSync(join(raiz, "main.jsx"), "utf8");
    const imports = [...main.matchAll(/^import\s.*$/gm)].map((m) => m[0]);
    expect(imports[0]).toContain("styles/index.css");
  });
});

describe("nada da estante sobrou no arquivo que todo mundo baixa", () => {
  it("o index.css não guarda regra que só a estante usa", () => {
    const soDaEstante = new Set(SO_DA_ESTANTE);
    const sobrando = seletores(indexCss).filter((sel) => {
      const cs = classesDoSeletor(sel);
      return cs.length > 0 && cs.every((c) => soDaEstante.has(c));
    });
    expect([...new Set(sobrando)]).toEqual([]);
  });
});

describe("nada de fora da estante depende da folha da estante", () => {
  it("toda classe de estante.css é usada só por componentes da estante", () => {
    const usadasFora = [];
    for (const sel of seletores(estanteCss))
      for (const c of classesDoSeletor(sel)) if (DE_FORA.has(c)) usadasFora.push(c);
    expect([...new Set(usadasFora)]).toEqual([]);
  });

  // `.card`, `.chip`, `.badge`… continuam no index.css de propósito: a
  // estante do amigo e a estante pública desenham os mesmos cartões, e
  // as duas chegam sem passar pela estante.
  it("as regras compartilhadas continuam no index.css", () => {
    const compartilhadas = seletores(indexCss).filter((sel) => {
      const cs = classesDoSeletor(sel);
      return cs.some((c) => DA_ESTANTE.has(c)) && cs.some((c) => !SO_DA_ESTANTE.includes(c));
    });
    expect(compartilhadas.length).toBeGreaterThan(10);
  });
});
