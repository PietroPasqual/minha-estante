import { describe, it, expect } from "vitest";
import { montarTrilhas } from "./trilha";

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
const NOMES = { u2: { nome: "Duller" }, u3: { nome: "Zulli" }, u4: { nome: "Jão" } };

// ---------- o rival é quem está ENCOSTADO, não quem lidera ----------
// Ficar em 4º e ler "199 atrás do primeiro" não é uma disputa, é um
// placar: não há o que fazer com esse número hoje à noite. "2 atrás do
// Zulli" é uma disputa.
describe("com quem você está disputando", () => {
  it("atrás: o rival é o mais próximo, não o primeiro colocado", () => {
    const t = montarTrilhas(
      [minha("Berserk", 100)],
      [dele("u2", "Berserk", 300), dele("u3", "Berserk", 102)],
      NOMES
    );
    expect(t[0].rival).toMatchObject({ nome: "Zulli", n: 2, tipo: "atras" });
  });

  it("na frente de todos: o rival é o segundo, e a distância é a vantagem", () => {
    const t = montarTrilhas(
      [minha("Berserk", 300)],
      [dele("u2", "Berserk", 290), dele("u3", "Berserk", 100)],
      NOMES
    );
    expect(t[0].rival).toMatchObject({ nome: "Duller", n: 10, tipo: "frente" });
  });

  // Empate ganha de tudo: é a briga mais quente que existe, e a ordem
  // entre dois empatados é arbitrária — não dá para chamar de "atrás".
  it("empate é empate, mesmo com gente na frente", () => {
    const t = montarTrilhas(
      [minha("Berserk", 100)],
      [dele("u2", "Berserk", 500), dele("u3", "Berserk", 100)],
      NOMES
    );
    expect(t[0].rival).toMatchObject({ nome: "Zulli", n: 0, tipo: "empate" });
  });

  // A tabela ordena por capítulo, então "o de cima" e "o mais perto" nem
  // sempre são a mesma pessoa.
  it("é o mais PERTO, e não o vizinho de cima na tabela", () => {
    const t = montarTrilhas(
      [minha("Berserk", 100)],
      [dele("u2", "Berserk", 105), dele("u3", "Berserk", 98)],
      NOMES
    );
    expect(t[0].rival).toMatchObject({ nome: "Zulli", n: 2, tipo: "frente" });
  });

  // Ultrapassar é um plano para hoje à noite; defender vantagem não é.
  it("à mesma distância dos dois lados, vale quem está na frente", () => {
    const t = montarTrilhas(
      [minha("Berserk", 100)],
      [dele("u2", "Berserk", 102), dele("u3", "Berserk", 98)],
      NOMES
    );
    expect(t[0].rival).toMatchObject({ nome: "Duller", n: 2, tipo: "atras" });
  });

  it("o rival carrega o id, que é o que o botão de cutucar precisa", () => {
    const t = montarTrilhas([minha("Berserk", 100)], [dele("u2", "Berserk", 101)], NOMES);
    expect(t[0].rival.userId).toBe("u2");
  });

  it("sua posição e o tamanho da corrida saem prontos", () => {
    const t = montarTrilhas(
      [minha("Berserk", 100)],
      [dele("u2", "Berserk", 300), dele("u3", "Berserk", 200), dele("u4", "Berserk", 50)],
      NOMES
    );
    expect(t[0].minhaPos).toBe(3);
    expect(t[0].total).toBe(4);
  });
});

// ---------- a ordem da lista ----------
// A regra antiga era "mais gente primeiro", e ela enterrava justamente o
// que vale olhar.
describe("a disputa mais apertada vem primeiro", () => {
  it("um capítulo de diferença ganha de duzentos, mesmo com menos gente", () => {
    const t = montarTrilhas(
      [minha("Berserk", 100), minha("Vagabond", 100)],
      [
        // Vagabond: quatro na corrida, mas você está 200 atrás
        dele("u2", "Vagabond", 300),
        dele("u3", "Vagabond", 300),
        dele("u4", "Vagabond", 300),
        // Berserk: só você e o Duller, um capítulo de diferença
        dele("u2", "Berserk", 101),
      ],
      NOMES
    );
    expect(t.map((x) => x.obra.name)).toEqual(["Berserk", "Vagabond"]);
  });

  it("empate vem na frente de tudo", () => {
    const t = montarTrilhas(
      [minha("Berserk", 100), minha("Vagabond", 100)],
      [dele("u2", "Berserk", 101), dele("u2", "Vagabond", 100)],
      NOMES
    );
    expect(t[0].obra.name).toBe("Vagabond");
  });

  // Liderar por pouco também é disputa: quem está 1 na frente pode ser
  // ultrapassado hoje, e isso é mais urgente do que 50 de vantagem.
  it("liderar por pouco conta como apertado", () => {
    const t = montarTrilhas(
      [minha("Berserk", 100), minha("Vagabond", 100)],
      [dele("u2", "Berserk", 50), dele("u2", "Vagabond", 99)],
      NOMES
    );
    expect(t[0].obra.name).toBe("Vagabond");
  });
});

// ---------- a posição, que é o que vira medalha na tela ----------
// Tirar a posição do índice da lista dava 🥇 e 🥈 para duas pessoas no
// MESMO capítulo. Numa tela que existe para comparar, é a única coisa
// que não pode estar errada.
describe("empate ocupa o mesmo lugar", () => {
  it("dois no mesmo capítulo são os dois primeiros", () => {
    const t = montarTrilhas([minha("Berserk", 346)], [dele("u2", "Berserk", 346)], NOMES);
    expect(t[0].partes.map((p) => p.pos)).toEqual([1, 1]);
    expect(t[0].minhaPos).toBe(1);
  });

  // Ranking de competição: depois de dois em primeiro, o próximo é o
  // TERCEIRO — não o segundo.
  it("depois do empate, a posição seguinte pula", () => {
    const t = montarTrilhas(
      [minha("Berserk", 204)],
      [dele("u2", "Berserk", 205), dele("u3", "Berserk", 204), dele("u4", "Berserk", 1)],
      NOMES
    );
    expect(t[0].partes.map((p) => `${p.nome}:${p.pos}`)).toEqual([
      "Duller:1",
      "Você:2",
      "Zulli:2",
      "Jão:4",
    ]);
    expect(t[0].minhaPos).toBe(2);
  });
});

// ---------- quem se mexeu, e quando ----------
describe("a última mexida vai junto", () => {
  it("cada linha leva o carimbo de tempo do amigo", () => {
    const t = montarTrilhas(
      [minha("Berserk", 100, { updated_at: "2026-07-05T10:00:00Z" })],
      [dele("u2", "Berserk", 101, { updated_at: "2026-07-03T10:00:00Z" })],
      NOMES
    );
    const duller = t[0].partes.find((p) => p.nome === "Duller");
    expect(duller.quando).toBe("2026-07-03T10:00:00Z");
    expect(t[0].partes.find((p) => p.eu).quando).toBe("2026-07-05T10:00:00Z");
  });

  it("obra sem carimbo não inventa data", () => {
    const t = montarTrilhas(
      [minha("Berserk", 1)],
      [{ user_id: "u2", name: "Berserk", chapter: 2 }],
      NOMES
    );
    expect(t[0].partes.find((p) => !p.eu).quando).toBeNull();
  });
});
