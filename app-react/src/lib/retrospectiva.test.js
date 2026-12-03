import { describe, it, expect } from "vitest";
import {
  MESES,
  anosDisponiveis,
  calcularRetrospectiva,
  diaPorExtenso,
  inicioDoAno,
} from "./retrospectiva";

// ---------- A retrospectiva do ano ----------
// A conta inteira, sem tela e sem rede. O que estes testes guardam é o
// que a `RetrospectivaModal` e o cartão vão dizer à pessoa: quanto ela
// leu, o que ela terminou, quando foi o dia grande — e, principalmente,
// o que a conta faz quando não há nada para contar.
//
// ---------- as datas são construídas no fuso LOCAL, de propósito ----------
// O contrato é "o ano de quem leu, no aparelho de quem leu". Um ISO
// escrito à mão ("2025-01-01T02:00:00Z") só prova isso numa máquina a
// oeste de Greenwich, e a suíte roda em UTC aqui e em -03:00 na minha.
// Então toda data abaixo nasce de `new Date(ano, mes, dia)` — que é
// local por definição — e o teste continua dizendo a mesma coisa em
// qualquer fuso.

/** O ISO de um instante LOCAL. */
const local = (...args) => new Date(...args).toISOString();

const leitura = (obra_id, delta, quando) => ({ obra_id, delta, created_at: quando });

const obra = (id, extra = {}) => ({
  id,
  name: `Obra ${id}`,
  tipo: "manga",
  status: "lendo",
  chapter: 10,
  created_at: local(2020, 0, 1),
  ...extra,
});

describe("anosDisponiveis", () => {
  // Fora da janela de dezembro/janeiro só há o ano anterior — ele fica
  // acessível o ano inteiro, pelo perfil.
  it("em junho, só o ano passado", () => {
    expect(anosDisponiveis(new Date(2026, 5, 10))).toEqual([2025]);
  });

  it("em dezembro, o ano corrente e o anterior", () => {
    expect(anosDisponiveis(new Date(2026, 11, 3))).toEqual([2026, 2025]);
  });

  // Em janeiro "o ano da vez" e "o ano anterior" são o mesmo número, e
  // ele não pode aparecer duas vezes na fila de botões.
  it("em janeiro, um só — e sem repetir", () => {
    expect(anosDisponiveis(new Date(2026, 0, 20))).toEqual([2025]);
  });
});

describe("inicioDoAno", () => {
  it("é a meia-noite LOCAL de 1º de janeiro", () => {
    expect(inicioDoAno(2025)).toBe(new Date(2025, 0, 1, 0, 0, 0, 0).toISOString());
  });
});

describe("o ano sem nada", () => {
  const vazia = calcularRetrospectiva({
    ano: 2025,
    obras: [obra("a")],
    leituras: [],
    hoje: new Date(2026, 0, 15),
  });

  it("diz que está vazio, e não quebra em nenhum campo", () => {
    expect(vazia.vazio).toBe(true);
    expect(vazia.porTipo).toEqual([]);
    expect(vazia.finalizadas).toEqual([]);
    expect(vazia.iniciadas).toEqual([]);
    expect(vazia.mesMaisAtivo).toBe(null);
    expect(vazia.maratona.total).toBe(0);
    expect(vazia.melhorSequencia).toBe(0);
    expect(vazia.notaMedia).toBe(null);
    expect(vazia.conquistasDoAno).toEqual([]);
    expect(vazia.diaDaMaratona).toBe(null);
  });

  // Sem a RPC dos totais de sempre a tela do nível não existe — e isso
  // é `null`, não um nível 1 inventado.
  it("sem os totais do banco, não há nível", () => {
    expect(vazia.nivel).toBe(null);
  });

  // Uma obra registrada no ano, sem leitura nenhuma, JÁ é alguma coisa:
  // a pessoa começou algo. "Vazio" é não ter tocado em nada.
  it("obra começada no ano tira o ano do vazio", () => {
    const r = calcularRetrospectiva({
      ano: 2025,
      obras: [obra("a", { created_at: local(2025, 4, 2) })],
      leituras: [],
      hoje: new Date(2026, 0, 15),
    });
    expect(r.vazio).toBe(false);
    expect(r.iniciadas.map((o) => o.id)).toEqual(["a"]);
  });
});

describe("a virada do ano", () => {
  // O caso que dói: um milissegundo antes da meia-noite local de 1º de
  // janeiro. Para quem leu, aquilo foi no ano que acabou — mesmo que o
  // ISO guardado diga outro número.
  const ultimoDe2025 = new Date(new Date(2026, 0, 1).getTime() - 1).toISOString();
  const primeiroDe2026 = local(2026, 0, 1, 0, 0, 0, 0);

  const contar = (ano, quando) =>
    calcularRetrospectiva({
      ano,
      obras: [obra("a")],
      leituras: [leitura("a", 7, quando)],
      hoje: new Date(2026, 5, 1),
    });

  it("o último instante do ano ainda é do ano", () => {
    const r = contar(2025, ultimoDe2025);
    expect(r.porTipo[0].total).toBe(7);
    expect(r.vazio).toBe(false);
  });

  it("e não vaza para o ano seguinte", () => {
    expect(contar(2026, ultimoDe2025).vazio).toBe(true);
  });

  it("o primeiro instante do ano novo é do ano novo", () => {
    expect(contar(2026, primeiroDe2026).porTipo[0].total).toBe(7);
    expect(contar(2025, primeiroDe2026).vazio).toBe(true);
  });

  // `MESES` é indexado pelo mês LOCAL: dezembro é dezembro.
  it("o mês mais ativo é o mês local", () => {
    const r = contar(2025, ultimoDe2025);
    expect(r.mesMaisAtivo.nome).toBe("dezembro");
    expect(MESES[r.mesMaisAtivo.mes]).toBe("dezembro");
  });
});

describe("um ano cheio", () => {
  const obras = [
    obra("a", {
      name: "Vagabond",
      created_at: local(2025, 1, 3),
      status: "finalizado",
      finalizacoes: [local(2025, 2, 20)],
      rating: 10,
      tags: ["Ação"],
    }),
    obra("b", {
      name: "Frieren",
      tipo: "anime",
      created_at: local(2025, 5, 1),
      status: "finalizado",
      finalizacoes: [local(2025, 5, 30)],
      rating: 9,
      tags: ["Ação", "Fantasia"],
    }),
    obra("c", { name: "Berserk", created_at: local(2024, 0, 1), tags: ["Ação"] }),
  ];
  const leituras = [
    leitura("a", 30, local(2025, 2, 10)),
    leitura("a", 20, local(2025, 2, 11)),
    leitura("b", 12, local(2025, 5, 20)),
    leitura("c", 5, local(2025, 8, 4)),
    // fora do ano: não pode entrar em conta nenhuma do ano
    leitura("c", 999, local(2026, 0, 9)),
  ];
  const r = calcularRetrospectiva({
    ano: 2025,
    obras,
    leituras,
    totaisAgora: { capitulos: 1055, episodios: 12, paginas: 0, minutos: 0 },
    hoje: new Date(2026, 1, 1),
  });

  it("separa por tipo, do maior para o menor", () => {
    expect(r.porTipo.map((t) => [t.tipo, t.total])).toEqual([
      ["manga", 55],
      ["anime", 12],
    ]);
    expect(r.porTipo[0].unidade).toBe("cap.");
  });

  it("conta o que terminou e o que começou no ano", () => {
    expect(r.finalizadas.map((o) => o.id)).toEqual(["a", "b"]);
    expect(r.iniciadas.map((o) => o.id)).toEqual(["a", "b"]);
  });

  it("acha o mês mais cheio, o maior dia e a sequência", () => {
    expect(r.mesMaisAtivo.nome).toBe("março");
    expect(r.maratona.total).toBe(30);
    expect(r.diaDaMaratona).toBe("10 de março");
    // `obras` vem do `obrasDoDia`: pares `{ obra, total }`, do maior
    // para o menor — a tela mostra quanto de cada uma.
    expect(r.maratona.obras.map((x) => [x.obra.name, x.total])).toEqual([["Vagabond", 30]]);
    expect(r.melhorSequencia).toBe(2);
  });

  it("tira a média só das que terminou e avaliou", () => {
    expect(r.notaMedia).toEqual({ media: 9.5, n: 2 });
  });

  it("o gênero mais frequente sai das obras que ela tocou no ano", () => {
    expect(r.maisFrequente).toEqual({ nome: "Ação", n: 3, tipo: "genero" });
  });

  // O nível do FIM do ano é o de hoje menos o que veio depois dele; o do
  // começo é o do fim menos o próprio ano. Os 999 capítulos de janeiro
  // de 2026 saem da conta, senão o ano de 2025 terminaria num nível que
  // ele não alcançou.
  it("o nível anda do começo para o fim do ano, sem contar o que veio depois", () => {
    expect(r.nivel.inicio.nivel).toBeLessThan(r.nivel.fim.nivel);
    const semDepois = calcularRetrospectiva({
      ano: 2025,
      obras,
      leituras: leituras.filter((l) => l.delta !== 999),
      totaisAgora: { capitulos: 1055 - 999, episodios: 12, paginas: 0, minutos: 0 },
      hoje: new Date(2026, 1, 1),
    });
    expect(semDepois.nivel.fim.nivel).toBe(r.nivel.fim.nivel);
  });

  // A reconstrução: o app não guarda QUANDO cada conquista caiu, então a
  // conta compara a estante de 1º de janeiro com a do fim do ano. A obra
  // "c" existia antes; "a" e "b" não.
  it("as conquistas do ano são as que não estavam desbloqueadas em janeiro", () => {
    const ids = r.conquistasDoAno.map((c) => c.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    // "Primeira página" é de 2024, quando "c" entrou — e não pode
    // aparecer como novidade de 2025.
    expect(ids).not.toContain("primeira-pagina");
  });
});

describe("diaPorExtenso", () => {
  it("escreve o dia do jeito que a tela lê", () => {
    expect(diaPorExtenso("2025-03-10")).toBe("10 de março");
  });

  it("o que não é dia volta como veio", () => {
    expect(diaPorExtenso("")).toBe("");
    expect(diaPorExtenso("nada")).toBe("nada");
  });
});

// ---------- a tag do ano não se divide por causa de uma maiúscula ----------
// Sem gênero conhecido, o "mais frequente" cai na tag. "Reler" e "reler"
// são a mesma tag (lib/tags.js): contadas à parte, cada uma tinha metade
// do número, e a do ano podia sair outra.
describe("a tag mais frequente do ano", () => {
  it("as grafias de uma tag somam juntas", () => {
    const r = calcularRetrospectiva({
      ano: 2025,
      obras: [
        obra("a", { tags: ["Reler"] }),
        obra("b", { tags: ["reler"] }),
        obra("c", { tags: ["favoritas"] }),
      ],
      leituras: [
        leitura("a", 1, local(2025, 2, 1)),
        leitura("b", 1, local(2025, 2, 2)),
        leitura("c", 1, local(2025, 2, 3)),
      ],
      hoje: new Date(2026, 0, 15),
    });
    expect(r.maisFrequente).toEqual({ nome: "reler", n: 2, tipo: "tag" });
  });
});
