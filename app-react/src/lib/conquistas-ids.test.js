import { describe, it, expect } from "vitest";
import { CONQUISTAS, conquistaPorId, idsDesbloqueados } from "./conquistas";

// ---------- por que um RETRATO, e não uma regra ----------
// Um teste que dissesse "todo id é minúsculo, sem acento e sem espaço"
// passaria numa renomeação — e renomear é exatamente o que este arquivo
// existe para impedir. O id de uma conquista vira dado no banco de outra
// pessoa (`perfis.insignias`), e mudá-lo transforma a insígnia dela em
// lixo silencioso.
//
// Então a lista está escrita aqui, inteira, à mão. Acrescentar conquista
// passa; mudar ou remover um id existente derruba o build, com a
// mensagem dizendo qual.
//
// A ORDEM também é guardada, e não só o conjunto: ela é a ordem em que a
// grade de insígnias e a lista de títulos aparecem, do mais fácil ao
// mais difícil. Reordenar não quebra dado nenhum, mas muda a tela de
// todo mundo — e isso merece ser uma decisão, não um efeito colateral.
const RETRATO = [
  "primeira-pagina",
  "colecionador",
  "centenario",
  "devorador",
  "lendario",
  "fim-de-jornada",
  "maratonista",
  "coracao-dividido",
  "critico",
  "obra-prima",
  "velocista",
  "organizado",
  "biblioteca",
  "imortal",
  "ponto-final",
  "apaixonado",
  "escalada",
  "multimidia",
  "sem-preferencia",
  "cinefilo",
  "rato-de-biblioteca",
  "estante-ilustrada",
  "anotador",
  "arquivista",
  "meta-batida",
  "sociavel",
  "rede-formada",
  "boa-indicacao",
  "fila-cheia",
  "malabarista",
  "saga-sem-fim",
  "alem-do-horizonte",
  "segunda-temporada",
  "tudo-a-mao",
  "juri-exigente",
  "padrao-ouro",
  "taxonomista",
  "em-boa-companhia",
  "comunidade",
  "um-mes-de-estante",
  "um-ano-juntos",
  "precavido",
  "coruja",
];

describe("os ids das conquistas são um contrato", () => {
  it("nenhum id sumiu nem mudou", () => {
    const agora = CONQUISTAS.map((c) => c.id);
    const sumidos = RETRATO.filter((id) => !agora.includes(id));
    expect(
      sumidos,
      "id que existia e não existe mais. Se a conquista foi renomeada, o " +
        "id NÃO acompanha — ele é o que está guardado em `perfis.insignias`. " +
        "Se ela foi mesmo removida, tire daqui e do CHECK do perfil-fase-2.sql, " +
        "e escreva no PENDENTE o que fazer com quem a tinha."
    ).toEqual([]);
  });

  it("a ordem dos que já existiam não mudou", () => {
    const agora = CONQUISTAS.map((c) => c.id).filter((id) => RETRATO.includes(id));
    expect(
      agora,
      "a ordem muda a tela de todo mundo; se foi de propósito, atualize o RETRATO"
    ).toEqual(RETRATO);
  });

  it("toda conquista tem id", () => {
    const sem = CONQUISTAS.filter((c) => !c.id).map((c) => c.nome);
    expect(sem, "conquista sem id não pode virar insígnia").toEqual([]);
  });

  it("nenhum id repetido", () => {
    const ids = CONQUISTAS.map((c) => c.id);
    expect(ids.length).toBe(new Set(ids).size);
  });

  // Estável quer dizer: sobrevive a um `encode`, a um `text[]` do
  // Postgres e a um arquivo de backup sem precisar de aspas.
  it("os ids são minúsculos, sem acento e sem espaço", () => {
    const ruins = CONQUISTAS.map((c) => c.id).filter((id) => !/^[a-z0-9-]+$/.test(id));
    expect(ruins).toEqual([]);
  });
});

describe("achar e listar por id", () => {
  it("`conquistaPorId` acha a certa", () => {
    expect(conquistaPorId("coruja").nome).toBe("Coruja");
  });

  // Id desconhecido vem de um banco à frente do app, ou de alguém
  // escrevendo direto na API. Estourar aqui derrubaria a tela inteira
  // por causa de uma insígnia.
  it("`conquistaPorId` devolve nulo para id que não existe", () => {
    expect(conquistaPorId("mestre-supremo")).toBeNull();
    expect(conquistaPorId(null)).toBeNull();
    expect(conquistaPorId(undefined)).toBeNull();
  });

  it("`idsDesbloqueados` devolve só o que passou no teste", () => {
    const ids = idsDesbloqueados({ totalObras: 1 });
    expect(ids).toContain("primeira-pagina");
    expect(ids).not.toContain("colecionador");
  });

  it("sem stats é lista vazia, e não a lista toda", () => {
    expect(idsDesbloqueados(null)).toEqual([]);
    expect(idsDesbloqueados(undefined)).toEqual([]);
  });

  it("devolve na ordem da lista, do mais fácil ao mais difícil", () => {
    const ids = idsDesbloqueados({ totalObras: 25, totalCaps: 100 });
    const posicoes = ids.map((id) => CONQUISTAS.findIndex((c) => c.id === id));
    expect(posicoes).toEqual([...posicoes].sort((a, b) => a - b));
  });
});
