import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  arquivosDeCodigo,
  classesDe,
  classesDoSeletor,
  classesQueVazam,
  seletores,
} from "./classes-usadas.js";

// ---------- as folhas dos modais raros ----------
// Aqui a divisão volta a se pagar em bytes, ao contrário da `estante.css`:
// estes modais entram por `lazy()` e só são baixados quando alguém os
// abre. Quem nunca abre "Estatísticas" nunca baixa o CSS dela.
//
// A fronteira quebra dos dois lados, e os dois estão neste arquivo:
//
//   regra do modal escrita no index.css volta a pesar para todo mundo,
//   e nada na tela denuncia;
//
//   classe do modal usada por um componente de FORA fica sem estilo até
//   alguém abrir o modal — e o defeito só aparece para quem NÃO passou
//   por ele antes, que é a maioria.

const raiz = resolve(process.cwd(), "src");
const indexCss = readFileSync(join(raiz, "styles/index.css"), "utf8");
const TODOS = arquivosDeCodigo(raiz);

// Uma linha por folha. `componentes` são os que a importam; `dono` é o
// conjunto de arquivos cujas classes podem morar nela — nem todo dono
// precisa importar (um cartão que só usa classe compartilhada não
// precisa), mas todo importador é dono.
const FOLHAS = [
  {
    nome: "features/stats/stats.css",
    dono: [
      "features/stats/StatsModal.jsx",
      "features/stats/AnosCard.jsx",
      "features/stats/GenerosCard.jsx",
      "features/stats/GraficoBarras.jsx",
      "features/stats/NotasCard.jsx",
      "features/stats/TempoCard.jsx",
    ],
    // O `GraficoBarras` fica de fora de propósito: ele só usa `.chart`,
    // `.bar-col`, `.bar` e `.chart-labels`, que são de todo o app.
    componentes: [
      "features/stats/StatsModal.jsx",
      "features/stats/AnosCard.jsx",
      "features/stats/GenerosCard.jsx",
      "features/stats/NotasCard.jsx",
      "features/stats/TempoCard.jsx",
    ],
  },
  {
    nome: "features/estante/citacao.css",
    dono: ["features/estante/CitacaoModal.jsx"],
    componentes: ["features/estante/CitacaoModal.jsx"],
  },
  {
    nome: "features/estante/roleta.css",
    dono: ["features/estante/RoletaModal.jsx"],
    componentes: ["features/estante/RoletaModal.jsx"],
  },
  {
    nome: "features/estante/historico.css",
    // O passo de nota e resenha ao terminar (ConclusaoModal) usa a mesma
    // marca de spoiler da resenha do histórico, e importa a folha.
    dono: ["features/estante/HistoricoModal.jsx", "features/estante/ConclusaoModal.jsx"],
    componentes: ["features/estante/HistoricoModal.jsx", "features/estante/ConclusaoModal.jsx"],
  },
  // A sessão de leitura não é um modal raro como os de cima — ela tem
  // Modo Foco E painel flutuante. Entra aqui pelo mesmo motivo que eles:
  // é uma folha que viaja num pedaço adiado, e a fronteira dela quebra
  // dos mesmos dois jeitos.
  {
    nome: "features/sessao/sessao.css",
    dono: [
      "features/sessao/SessaoLeituraGlobal.jsx",
      "features/sessao/ConteudoSessao.jsx",
      "features/sessao/PainelFlutuante.jsx",
      "features/sessao/ConfigurarTimer.jsx",
      // Os dois que chegaram com o Modo Foco universal: a escolha de
      // obra (a tela de quem abre o foco sem sessão) e o botão da
      // janelinha. Os dois são adiados junto com o resto da sessão.
      "features/sessao/EscolherObraFoco.jsx",
      "features/sessao/BotaoJanelinha.jsx",
    ],
    // Todos importam a folha. No pedaço adiado isso não custa byte
    // nenhum — é o mesmo arquivo —, e é o que mantém cada componente
    // trazendo o próprio estilo se um dia for usado noutro lugar.
    componentes: [
      "features/sessao/SessaoLeituraGlobal.jsx",
      "features/sessao/ConteudoSessao.jsx",
      "features/sessao/PainelFlutuante.jsx",
      "features/sessao/ConfigurarTimer.jsx",
      "features/sessao/EscolherObraFoco.jsx",
      "features/sessao/BotaoJanelinha.jsx",
    ],
  },
];

describe.each(FOLHAS)("$nome", ({ nome, dono, componentes }) => {
  const css = readFileSync(join(raiz, nome), "utf8");
  const arquivosDono = dono.map((d) => join(raiz, d));
  const DO_DONO = classesDe(arquivosDono);
  const DE_FORA = classesDe(TODOS.filter((c) => !arquivosDono.includes(c)));
  const SO_DO_DONO = new Set([...DO_DONO].filter((c) => !DE_FORA.has(c)));

  // Regras, e não bytes: a `roleta.css` tem cinco regras e um cabeçalho
  // maior que elas, e contar caracteres deixaria o teste passar com a
  // folha vazia desde que a explicação continuasse lá.
  it("tem regra", () => {
    expect(seletores(css).length).toBeGreaterThan(0);
  });

  it("todo componente que desenha classe dela importa a folha", () => {
    const sem = componentes.filter(
      (c) => !readFileSync(join(raiz, c), "utf8").includes(`import "./${nome.split("/").pop()}"`)
    );
    expect(sem, "componente sem a folha").toEqual([]);
  });

  // O contrário do teste acima, e o que ele sozinho não pega: um
  // componente que desenha classe da folha e NÃO está na lista de
  // importadores abriria sem estilo.
  it("nenhum dono desenha classe da folha sem importá-la", () => {
    const daFolha = new Set(seletores(css).flatMap(classesDoSeletor));
    const faltando = dono
      .filter((d) => !componentes.includes(d))
      .filter((d) => [...classesDe([join(raiz, d)])].some((c) => daFolha.has(c)));
    expect(faltando, "desenha classe da folha e não a importa").toEqual([]);
  });

  it("o index.css não guarda regra que só esta folha usa", () => {
    const sobrando = seletores(indexCss).filter((sel) => {
      const cs = classesDoSeletor(sel);
      return cs.length > 0 && cs.every((c) => SO_DO_DONO.has(c));
    });
    expect([...new Set(sobrando)]).toEqual([]);
  });

  it("nenhuma regra da folha vale para componente de fora", () => {
    expect(classesQueVazam(css, DE_FORA, SO_DO_DONO)).toEqual([]);
  });
});
