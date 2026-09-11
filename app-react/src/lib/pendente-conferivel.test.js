// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// ---------- o arquivo que cresce sem nada obrigar a reler o antigo ----------
// O `PENDENTE.md` é a memória do projeto, e ele falhou de um jeito
// específico: o item 3 mediu em 02/09 que o `pg_cron` não estava
// instalado e recomendou não montar o aviso de capítulo por causa disso.
// Em 03/09 o item 12 registrou que o `pg_cron` fora agendado. Os dois
// ficaram lado a lado por seis dias, cada um dizendo o contrário do
// outro sobre a mesma extensão, e duas rodadas de trabalho passaram por
// cima sem reparar.
//
// Nenhum dos dois textos estava errado quando foi escrito. O que faltava
// é que o FATO medido morava dentro de um item — onde só quem lê aquele
// item o encontra — e um item não sabe quem depende dele.
//
// A resposta é a seção "Premissas": os fatos que sustentam outros itens
// saem de dentro deles e viram linha numa tabela, cada uma com data,
// comando de reconferir e a lista de quem se apoia nela. Mudar um fato
// passa a ter um lugar óbvio de mudar, e esse lugar diz o que reler.
//
// ---------- o que este teste mede, e o que ele NÃO mede ----------
// Ele NÃO mede se uma premissa continua verdadeira. Não teria como: as
// que importam vivem no banco de produção, e um teste que tentasse
// alcançá-lo ou mentiria com dublê ou ficaria vermelho por rede. Um
// teste que grita sem poder estar certo é desligado na primeira semana —
// o `catraca-da-cobertura.test.js` já escreveu isso aqui.
//
// Ele mede que o MECANISMO continua ligado, que é o mesmo recorte da
// catraca: a seção existe, cada linha carrega data e comando, e a coluna
// de dependentes aponta para item que existe de verdade. É essa última
// que pega o caso realista — alguém renumera ou renomeia uma seção, e a
// premissa passa a apontar para o nada em silêncio.
const raiz = resolve(import.meta.dirname, "../..");
const pendente = readFileSync(resolve(raiz, "../PENDENTE.md"), "utf8");

// Como o GitHub monta a âncora de um título: minúsculas, fora a
// pontuação, espaço vira hífen. `\w` com `u` mantém o acento, que este
// arquivo usa em título.
const ancora = (titulo) =>
  titulo
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s/g, "-");

const titulos = [...pendente.matchAll(/^#{2,4}\s+(.*)$/gm)].map((m) => m[1]);
const ancoras = new Set(titulos.map(ancora));

// Os números de item que existem como seção. O arquivo escreve os dois
// jeitos — `## 12. Título` com ponto e `### 12.1 Título` sem —, e até
// três níveis (`#### 12.6.1`). Exigir o ponto final deixaria todo
// subitem de fora, e a conferência abaixo passaria a acusar item vivo.
const itens = new Set(
  titulos.flatMap((t) => {
    const m = t.match(/^(\d+(?:\.\d+){0,2})[.\s]/);
    return m ? [m[1]] : [];
  })
);

// A tabela de premissas: as linhas entre o cabeçalho dela e a linha em
// branco que a encerra.
const linhasDePremissa = (() => {
  const depois = pendente.split(/^## Premissas/m)[1];
  if (!depois) return [];
  // Só até o próximo `##`: o arquivo é feito de tabelas, e sem este
  // corte a varredura engoliria as das outras seções e mediria outra
  // coisa — verde ou vermelha pelo motivo errado.
  const secao = depois.split(/^## /m)[0];
  return secao
    .split("\n")
    .filter((l) => l.startsWith("|") && !/^\|[\s|:-]+\|$/.test(l))
    .slice(1) // fora o cabeçalho da tabela
    .map((l) =>
      l
        .split("|")
        .slice(1, -1)
        .map((c) => c.trim())
    );
})();

describe("a seção de premissas do PENDENTE.md", () => {
  // Sem isto, apagar a seção inteira deixaria os testes abaixo passarem
  // sobre uma lista vazia — a mesma forma de defeito que o
  // `ts-check-obrigatorio.test.js` fecha do outro lado.
  it("existe, e tem premissa dentro", () => {
    expect(
      linhasDePremissa.length,
      "a tabela de premissas sumiu ou ficou vazia: é ela que diz quais " +
        "fatos sustentam quais itens, e sem ela o arquivo volta a guardar " +
        "medição dentro de item, onde ninguém a encontra para atualizar"
    ).toBeGreaterThan(4);
  });

  it("cada linha tem as cinco colunas", () => {
    for (const linha of linhasDePremissa)
      expect(linha.length, `linha com ${linha.length} colunas: ${linha[0]}`).toBe(5);
  });

  // Premissa sem data é opinião: a data é o que permite decidir se vale
  // reconferir antes de reusar o fato.
  //
  // ---------- "nunca medido" também é uma resposta ----------
  // A primeira versão exigia uma data e só isso, e ficou vermelha na
  // primeira premissa acrescentada depois dela: a contagem da tabela
  // `erros`, que NUNCA foi medida e é justamente por isso que aparece
  // ali — ela decide o item 19. Exigir data teria empurrado o fato
  // desconhecido para fora da tabela, ou seja, de volta para dentro de
  // um item, que é o defeito inteiro que esta seção existe para fechar.
  //
  // Então valem duas respostas, e nenhuma terceira: uma data, ou a
  // palavra "nunca". Coluna vazia continua sendo falha — é a diferença
  // entre "não sei" declarado e "ninguém escreveu nada aqui".
  //
  // "nunca" cobre dois casos que NÃO são o mesmo, e os dois já
  // apareceram: "nunca medido" (a contagem da tabela `erros` — dá para
  // medir, ninguém mediu) e "nunca rodado" (o retroativo das
  // finalizadas — não há valor porque a ação não aconteceu). Os dois
  // pertencem à tabela pelo mesmo motivo: é a ausência que decide um
  // item, e ausência guardada dentro do item não é encontrada por quem
  // não abre aquele item.
  it("cada premissa diz quando foi medida, ou que nunca foi", () => {
    const semData = linhasDePremissa
      .filter((l) => !/\b\d{2}\/\d{2}\/\d{4}\b/.test(l[2]) && !/\bnunca\b/i.test(l[2]))
      .map((l) => l[0]);
    expect(
      semData,
      "premissa sem data na terceira coluna: ponha a data da medição, ou " +
        "a palavra `nunca` se ela ainda não foi medida"
    ).toEqual([]);
  });

  // O comando é o que separa "eu acho" de "vá lá e veja". Se não couber
  // um comando, cabe dizer onde olhar — o que não cabe é a coluna vazia.
  it("cada premissa diz como reconferir", () => {
    const semComando = linhasDePremissa.filter((l) => l[3].length < 8).map((l) => l[0]);
    expect(semComando, "premissa sem como reconferir na quarta coluna").toEqual([]);
  });

  // ---------- a coluna que faz o trabalho ----------
  // É a única que aponta para fora de si mesma, e por isso a única que
  // pode apodrecer sem ninguém ver: renumerar uma seção não quebra nada
  // visível, e a premissa passa a listar um item que não existe.
  it("cada premissa aponta para itens que existem", () => {
    const quebrados = [];
    for (const linha of linhasDePremissa) {
      const citados = linha[4].match(/\d+(?:\.\d+)?/g) || [];
      if (citados.length === 0) quebrados.push(`${linha[0]}: não cita item nenhum`);
      for (const n of citados)
        if (!itens.has(n)) quebrados.push(`${linha[0]}: cita o item ${n}, que não existe`);
    }
    expect(quebrados).toEqual([]);
  });
});

// ---------- citar só serve se a citação chegar a algum lugar ----------
// A regra da casa passa a ser que entrada nova que contradiz uma antiga
// tem de citá-la. Um link interno quebrado transforma essa citação em
// nada — e é o que acontece quando um item é renomeado, que é
// exatamente o momento em que alguém está mexendo no que ele afirma.
describe("os links internos do PENDENTE.md", () => {
  const alvos = [...pendente.matchAll(/\]\(#([^)]+)\)/g)].map((m) => m[1]);

  it("existem para conferir", () => {
    expect(alvos.length, "nenhum link interno: o teste passaria vazio").toBeGreaterThan(4);
  });

  it("todos apontam para uma seção que existe", () => {
    const quebrados = alvos.filter((a) => !ancoras.has(a));
    expect(quebrados, "link interno para seção inexistente").toEqual([]);
  });
});
