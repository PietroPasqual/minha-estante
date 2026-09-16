import { describe, it, expect } from "vitest";
import {
  IDS_ACEITOS,
  IDS_DOS_MODULOS,
  MODULOS,
  OCULTOS,
  definirVisibilidade,
  estaOculto,
} from "../modulos";

// ---------- a divisa dos escondidos ----------
// `ordem_modulos` é um `text[]` só, e ele responde duas perguntas: em que
// ordem os blocos aparecem, e quais a pessoa desligou. O que separa as
// duas respostas é o marcador `ocultos` — tudo depois dele está
// desligado.
//
// O caso que dá nome ao desenho é o último daqui: módulo AUSENTE não
// está escondido. Ausente é "sem opinião", e é o estado de todo módulo
// que nascer depois de alguém salvar a ordem.

describe("a lista", () => {
  it("cada módulo pertence a uma das duas famílias", () => {
    const fora = MODULOS.filter((m) => m.familia !== "identidade" && m.familia !== "acervo");
    expect(fora).toEqual([]);
  });

  it("nenhum id repetido", () => {
    expect(new Set(IDS_DOS_MODULOS).size).toBe(IDS_DOS_MODULOS.length);
  });

  it("todo módulo tem rótulo", () => {
    expect(MODULOS.filter((m) => !m.rotulo)).toEqual([]);
  });

  it("o que o banco aceita é a lista mais a divisa", () => {
    expect(IDS_ACEITOS).toEqual([...IDS_DOS_MODULOS, OCULTOS]);
  });
});

describe("estaOculto", () => {
  it("sem ordem nenhuma, nada está escondido", () => {
    expect(estaOculto(null, "lendo-agora")).toBe(false);
    expect(estaOculto(undefined, "lendo-agora")).toBe(false);
    expect(estaOculto([], "lendo-agora")).toBe(false);
  });

  it("ordem sem a divisa não esconde nada", () => {
    expect(estaOculto(["diario", "lendo-agora"], "lendo-agora")).toBe(false);
  });

  it("depois da divisa está escondido", () => {
    expect(estaOculto(["diario", OCULTOS, "lendo-agora"], "lendo-agora")).toBe(true);
  });

  it("antes da divisa continua aparecendo", () => {
    expect(estaOculto(["lendo-agora", OCULTOS, "diario"], "lendo-agora")).toBe(false);
  });

  // O caso que justifica o desenho inteiro: um módulo que nasce depois
  // de a ordem ser salva não está na lista, e ele TEM de aparecer.
  it("módulo ausente não está escondido", () => {
    expect(estaOculto(["diario", OCULTOS, "favoritos"], "obra-da-vez")).toBe(false);
  });
});

describe("definirVisibilidade", () => {
  it("esconder a partir do nada cria a divisa", () => {
    expect(definirVisibilidade(null, "lendo-agora", false)).toEqual([OCULTOS, "lendo-agora"]);
  });

  it("esconder o segundo reaproveita a divisa", () => {
    const ordem = definirVisibilidade([OCULTOS, "diario"], "lendo-agora", false);
    expect(ordem).toEqual([OCULTOS, "diario", "lendo-agora"]);
    expect(ordem.filter((x) => x === OCULTOS)).toHaveLength(1);
  });

  // Sem isto o id ficaria duas vezes no array, e o banco recusaria a
  // gravação inteira pelo `array_texto_sem_repetido`.
  it("esconder quem estava visível tira da parte de cima", () => {
    const ordem = definirVisibilidade(["lendo-agora", "diario"], "lendo-agora", false);
    expect(ordem).toEqual(["diario", OCULTOS, "lendo-agora"]);
  });

  it("mostrar de volta devolve ao padrão, e a divisa sozinha sai", () => {
    expect(definirVisibilidade([OCULTOS, "lendo-agora"], "lendo-agora", true)).toBe(null);
  });

  it("mostrar um dos dois escondidos mantém o outro", () => {
    const ordem = definirVisibilidade([OCULTOS, "diario", "lendo-agora"], "diario", true);
    expect(ordem).toEqual([OCULTOS, "lendo-agora"]);
  });

  // Ligar o que já está ligado não pode desfazer a ordem que a pessoa
  // escolheu — e o id da parte de cima é ordem, não visibilidade.
  it("mostrar quem já aparece não mexe em nada", () => {
    const ordem = ["lendo-agora", "diario"];
    expect(definirVisibilidade(ordem, "lendo-agora", true)).toEqual(ordem);
  });

  it("o ciclo esconder → mostrar volta ao começo", () => {
    const inicial = ["diario", "favoritos"];
    const escondido = definirVisibilidade(inicial, "lendo-agora", false);
    expect(definirVisibilidade(escondido, "lendo-agora", true)).toEqual(inicial);
  });

  it("nada para guardar vira null, e não um array vazio", () => {
    expect(definirVisibilidade([], "lendo-agora", true)).toBe(null);
  });
});
