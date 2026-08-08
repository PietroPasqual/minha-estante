import { describe, it, expect } from "vitest";
import {
  leiturasTerminadas,
  porAno,
  melhorAno,
  melhorDe,
  semDataDeFim,
  fraseDoAno,
  MINIMO_ANOS,
} from "./anos";

// Meio-dia local: longe das bordas do fuso, para os testes que NÃO são
// sobre fuso não dependerem dele.
const fim = (ano, mes = 6, dia = 15) => new Date(ano, mes - 1, dia, 12, 0, 0).toISOString();

const obra = (p = {}) => ({
  id: "o1",
  name: "Berserk",
  status: "finalizado",
  releituras: [],
  finalizacoes: [],
  ...p,
});

describe("as leituras terminadas", () => {
  it("uma obra terminada uma vez dá uma leitura", () => {
    const l = leiturasTerminadas([obra({ finalizacoes: [fim(2024)] })]);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ n: 1, ano: 2024, releitura: false });
  });

  // `finalizacoes[i]` fecha a leitura i+1: a primeira não é releitura,
  // as outras são. É o mesmo pareamento de lib/releitura.js.
  it("a partir da segunda, é releitura", () => {
    const l = leiturasTerminadas([
      obra({ releituras: [fim(2024)], finalizacoes: [fim(2023), fim(2025)] }),
    ]);
    expect(l.map((x) => [x.n, x.ano, x.releitura])).toEqual([
      [1, 2023, false],
      [2, 2025, true],
    ]);
  });

  // O cache local do navegador pode ser de uma versão anterior, e
  // `new Date("nada").getFullYear()` é NaN — que viraria uma coluna
  // fantasma no gráfico.
  it("data que o navegador não entende é descartada", () => {
    expect(leiturasTerminadas([obra({ finalizacoes: ["nada disso", fim(2024)] })])).toHaveLength(1);
  });

  it("obra sem carimbo nenhum não entra", () => {
    expect(leiturasTerminadas([obra()])).toEqual([]);
    expect(leiturasTerminadas(null)).toEqual([]);
  });
});

describe("a tabela por ano", () => {
  // ---------- o buraco é a informação ----------
  // Um ano em branco no meio é o dado mais forte do gráfico: é onde a
  // pessoa parou. Pular o ano encostaria 2023 em 2025 e apagaria o
  // sumiço.
  it("ano sem nada aparece com zero, e não some", () => {
    const linhas = porAno([
      obra({ id: "a", finalizacoes: [fim(2023)] }),
      obra({ id: "b", finalizacoes: [fim(2025)] }),
    ]);
    expect(linhas.map((l) => [l.ano, l.terminadas])).toEqual([
      [2023, 1],
      [2024, 0],
      [2025, 1],
    ]);
  });

  // Quem terminou tudo em 2024 não precisa ver 2025 e 2026 vazios só
  // porque o calendário andou.
  it("o intervalo para no último ano com leitura, não em hoje", () => {
    const linhas = porAno([obra({ finalizacoes: [fim(2020)] })]);
    expect(linhas.map((l) => l.ano)).toEqual([2020]);
  });

  it("separa releitura da primeira leitura", () => {
    const linhas = porAno([
      obra({ releituras: [fim(2024)], finalizacoes: [fim(2024), fim(2024, 9)] }),
    ]);
    expect(linhas).toEqual([{ ano: 2024, terminadas: 2, releituras: 1 }]);
  });

  it("estante sem nada terminado devolve lista vazia", () => {
    expect(porAno([obra()])).toEqual([]);
  });
});

describe("o melhor ano", () => {
  it("é o de mais leituras", () => {
    const linhas = [
      obra({ id: "a", finalizacoes: [fim(2023), fim(2023, 8)], releituras: [fim(2023, 7)] }),
      obra({ id: "b", finalizacoes: [fim(2024)] }),
    ];
    expect(melhorAno(linhas).ano).toBe(2023);
  });

  // Empate fica com o mais recente: "seu melhor ano foi 2025" diz mais
  // do que "foi 2019" com o mesmo número. E sem desempate a ordem mudaria
  // a cada carregamento.
  it("empate fica com o ano mais recente", () => {
    const linhas = [
      obra({ id: "a", finalizacoes: [fim(2019)] }),
      obra({ id: "b", finalizacoes: [fim(2025)] }),
    ];
    expect(melhorAno(linhas).ano).toBe(2025);
  });

  it("sem leitura nenhuma, null", () => {
    expect(melhorAno([obra()])).toBe(null);
  });

  // ---------- este teste existe porque uma mutação sobreviveu ----------
  // O desempate estava escrito DUAS vezes: aqui e dentro da `fraseDoAno`.
  // Desfazendo o da frase, nenhum teste caía — as duas podiam apontar
  // anos diferentes e ninguém saberia. Agora há uma porta só
  // (`melhorDe`), e este teste passa pelas duas saídas.
  it("a frase e o `melhorAno` nunca discordam num empate", () => {
    const linhas = [
      { ano: 2019, terminadas: 5, releituras: 0 },
      { ano: 2025, terminadas: 5, releituras: 0 },
    ];
    expect(melhorDe(linhas).ano).toBe(2025);
    expect(fraseDoAno(linhas)).toMatch(/2025/);
    expect(fraseDoAno(linhas)).not.toMatch(/2019/);
  });
});

describe("as leituras sem data de término", () => {
  // Quem terminou a obra ANTES do supabase/finalizacoes.sql não tem
  // carimbo, e some do ano-a-ano sem deixar rastro. A tela precisa poder
  // nomear o buraco.
  it("conta a leitura finalizada que ficou sem carimbo", () => {
    expect(semDataDeFim([obra({ finalizacoes: [] })])).toBe(1);
  });

  it("conta a releitura sem carimbo também", () => {
    // duas releituras + a primeira = 3 leituras, e só 1 carimbada
    const o = obra({ releituras: [fim(2023), fim(2024)], finalizacoes: [fim(2022)] });
    expect(semDataDeFim([o])).toBe(2);
  });

  it("obra em andamento não conta: ela não terminou", () => {
    expect(semDataDeFim([obra({ status: "lendo", finalizacoes: [] })])).toBe(0);
  });

  it("tudo carimbado não deixa buraco", () => {
    expect(semDataDeFim([obra({ finalizacoes: [fim(2024)] })])).toBe(0);
  });
});

describe("a frase", () => {
  const linhas = (pares) => pares.map(([ano, terminadas]) => ({ ano, terminadas, releituras: 0 }));

  it(`cala com menos de ${MINIMO_ANOS} anos: não é comparação`, () => {
    expect(fraseDoAno(linhas([[2024, 7]]))).toBe(null);
    expect(fraseDoAno([])).toBe(null);
  });

  it("melhor ano sendo o último fala em 'até agora'", () => {
    expect(
      fraseDoAno(
        linhas([
          [2023, 2],
          [2024, 9],
        ])
      )
    ).toMatch(/2024 é o seu melhor ano até agora/);
  });

  it("com ano vazio no meio, a frase diz isso", () => {
    const f = fraseDoAno(
      linhas([
        [2022, 9],
        [2023, 0],
        [2024, 3],
      ])
    );
    expect(f).toMatch(/2022/);
    expect(f).toMatch(/um ano sem terminar nada/);
  });

  it("dois anos vazios ficam no plural", () => {
    const f = fraseDoAno(
      linhas([
        [2021, 9],
        [2022, 0],
        [2023, 0],
        [2024, 3],
      ])
    );
    expect(f).toMatch(/2 anos sem terminar nada/);
  });

  // O buraco vem junto da frase, e não numa nota de rodapé que ninguém
  // lê: uma contagem com 12 leituras de fora não é a mesma coisa que uma
  // contagem completa.
  it("avisa das leituras sem data, dentro da própria frase", () => {
    const f = fraseDoAno(
      linhas([
        [2023, 2],
        [2024, 9],
      ]),
      12
    );
    expect(f).toMatch(/12 sem data de término/);
  });

  it("sem buraco, não inventa ressalva", () => {
    const f = fraseDoAno(
      linhas([
        [2023, 2],
        [2024, 9],
      ]),
      0
    );
    expect(f).not.toMatch(/de fora/);
  });
});
