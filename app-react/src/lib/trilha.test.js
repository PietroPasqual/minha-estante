import { describe, it, expect } from "vitest";
import { montarTrilhas, ultimaDeCada } from "./trilha";

const minha = (nome, cap, extra = {}) => ({
  id: "m-" + nome,
  name: nome,
  chapter: cap,
  status: "lendo",
  ...extra,
});
const dele = (uid, nome, cap, extra = {}) => ({
  user_id: uid,
  name: nome,
  chapter: cap,
  updated_at: "2026-07-01T10:00:00Z",
  ...extra,
});

const NOMES = { u2: { nome: "Duller" }, u3: { nome: "Zulli" } };

describe("montar as trilhas", () => {
  it("só entra obra que você também tem", () => {
    const t = montarTrilhas(
      [minha("Berserk", 300)],
      [dele("u2", "Berserk", 250), dele("u2", "Vagabond", 100)],
      NOMES
    );
    expect(t).toHaveLength(1);
    expect(t[0].obra.name).toBe("Berserk");
  });

  it("obra que só você tem não vira trilha", () => {
    expect(montarTrilhas([minha("Solo Leveling", 10)], [], NOMES)).toEqual([]);
  });

  it("compara acentos e caixa como o mesmo título", () => {
    const t = montarTrilhas(
      [minha("Ataque dos Titãs", 100)],
      [dele("u2", "ATAQUE DOS TITAS", 90)],
      NOMES
    );
    expect(t).toHaveLength(1);
  });

  it("ordena do mais adiantado para o menos, com você no meio", () => {
    const t = montarTrilhas(
      [minha("Berserk", 200)],
      [dele("u2", "Berserk", 300), dele("u3", "Berserk", 100)],
      NOMES
    );
    expect(t[0].partes.map((p) => p.nome)).toEqual(["Duller", "Você", "Zulli"]);
  });

  it("o final é o maior capítulo conhecido entre todos", () => {
    const t = montarTrilhas(
      [minha("Berserk", 200, { last_chapter: 360 })],
      [dele("u2", "Berserk", 300, { last_chapter: 374 })],
      NOMES
    );
    expect(t[0].final).toBe(374);
  });

  it("sem capítulo final em lugar nenhum, não inventa um", () => {
    const t = montarTrilhas([minha("Berserk", 200)], [dele("u2", "Berserk", 300)], NOMES);
    expect(t[0].final).toBeNull();
  });

  // Este teste já existia com o nome "mais gente na corrida vem
  // primeiro", que era a regra ANTIGA de ordenação. Hoje ela é só o
  // desempate: as duas obras abaixo estão à mesma distância (4), e é aí
  // que o tamanho da corrida decide.
  it("com o mesmo aperto, mais gente na corrida vem primeiro", () => {
    const t = montarTrilhas(
      [minha("Berserk", 1), minha("Vagabond", 1)],
      [dele("u2", "Vagabond", 5), dele("u2", "Berserk", 5), dele("u3", "Berserk", 5)],
      NOMES
    );
    expect(t[0].obra.name).toBe("Berserk");
    expect(t[0].partes).toHaveLength(3);
  });

  it("amigo sem nome cadastrado vira 'Leitor'", () => {
    const t = montarTrilhas([minha("Berserk", 1)], [dele("u9", "Berserk", 2)], NOMES);
    expect(t[0].partes.some((p) => p.nome === "Leitor")).toBe(true);
  });

  it("listas vazias não quebram", () => {
    expect(montarTrilhas([], [], {})).toEqual([]);
    expect(montarTrilhas(null, null, {})).toEqual([]);
  });
});

// A mesma busca alimenta a linha "está lendo X" da lista de amigos.
describe("última obra de cada amigo", () => {
  it("fica com a mais recente de cada um", () => {
    const u = ultimaDeCada([
      dele("u2", "Antiga", 1, { updated_at: "2026-01-01T10:00:00Z" }),
      dele("u2", "Recente", 9, { updated_at: "2026-07-30T10:00:00Z" }),
      dele("u3", "Só essa", 3, { updated_at: "2026-05-05T10:00:00Z" }),
    ]);
    expect(u.u2.name).toBe("Recente");
    expect(u.u3.name).toBe("Só essa");
  });

  it("lista vazia devolve mapa vazio", () => {
    expect(ultimaDeCada([])).toEqual({});
    expect(ultimaDeCada(null)).toEqual({});
  });
});
