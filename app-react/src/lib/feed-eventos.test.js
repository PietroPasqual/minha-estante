import { describe, it, expect } from "vitest";
import { eventosDe, eventoDeCriacao, podePublicar, TIPOS_PADRAO } from "./feed";

const obra = (p = {}) => ({
  id: "o1",
  name: "Berserk",
  tipo: "manga",
  status: "lendo",
  chapter: 10,
  favorite: false,
  ...p,
});

const tipos = (evs) => evs.map((e) => e.tipo);

// ---------- a porta única ----------
// Mesma disciplina do `carimbarFim`: as mudanças de obra entram por
// vários caminhos, e espalhar "publique isto aqui" por todos eles
// garante que o próximo caminho a existir vai esquecer.
describe("iniciou", () => {
  // É a SAÍDA de "começar", não a entrada em "lendo". Sem essa
  // distinção, pausar e despausar uma obra viraria um "começou a ver"
  // no feed de todo mundo a cada vez.
  it("sai de 'começar' para 'lendo'", () => {
    expect(tipos(eventosDe(obra({ status: "comecar" }), { status: "lendo" }))).toEqual(["iniciou"]);
  });

  it("mas voltar de 'em pausa' para 'lendo' não é começar", () => {
    expect(eventosDe(obra({ status: "em_pausa" }), { status: "lendo" })).toEqual([]);
  });

  it("nem de 'finalizado' para 'lendo'", () => {
    expect(eventosDe(obra({ status: "finalizado" }), { status: "lendo" })).toEqual([]);
  });
});

describe("finalizou", () => {
  it("atravessa para finalizado", () => {
    expect(tipos(eventosDe(obra(), { status: "finalizado" }))).toEqual(["finalizou"]);
  });

  // Mesma guarda do `carimbarFim`, pelo mesmo motivo: arrastar dentro
  // da coluna, ou marcar em lote obras que já acabaram, geraria um post
  // por clique.
  it("quem já estava finalizado não publica de novo", () => {
    expect(eventosDe(obra({ status: "finalizado" }), { status: "finalizado" })).toEqual([]);
  });
});

describe("avaliou", () => {
  it("publica a nota nova", () => {
    const [ev] = eventosDe(obra(), { rating: 9 });
    expect(ev.tipo).toBe("avaliou");
    expect(ev.dados).toEqual({ nota: 9 });
  });

  // Regravar a mesma nota não é avaliar de novo — e o formulário
  // reenvia todos os campos a cada salvamento, então sem esta guarda
  // corrigir a capa republicaria a nota.
  it("a mesma nota de novo não publica", () => {
    expect(eventosDe(obra({ rating: 9 }), { rating: 9 })).toEqual([]);
    expect(eventosDe(obra({ rating: 9 }), { rating: "9" })).toEqual([]);
  });

  it("mudar a nota publica", () => {
    expect(tipos(eventosDe(obra({ rating: 7 }), { rating: 9 }))).toEqual(["avaliou"]);
  });

  it("apagar a nota não é avaliar", () => {
    expect(eventosDe(obra({ rating: 9 }), { rating: null })).toEqual([]);
    expect(eventosDe(obra({ rating: 9 }), { rating: 0 })).toEqual([]);
  });
});

describe("favoritou", () => {
  it("marcar publica", () => {
    expect(tipos(eventosDe(obra(), { favorite: true }))).toEqual(["favoritou"]);
  });

  // Tirar da lista é o tipo de gesto que ninguém quer anunciado.
  it("desmarcar não publica", () => {
    expect(eventosDe(obra({ favorite: true }), { favorite: false })).toEqual([]);
  });

  it("marcar o que já estava marcado não publica", () => {
    expect(eventosDe(obra({ favorite: true }), { favorite: true })).toEqual([]);
  });
});

describe("releu", () => {
  it("publica com o número da leitura que começa agora", () => {
    const [ev] = eventosDe(obra({ releituras: [] }), { releituras: ["2026-08-06T00:00:00.000Z"] });
    expect(ev.tipo).toBe("releu");
    // uma releitura na lista = está começando a 2ª leitura
    expect(ev.dados).toEqual({ n: 2 });
  });

  it("a terceira vez diz 3", () => {
    const [ev] = eventosDe(obra({ releituras: ["a"] }), { releituras: ["a", "b"] });
    expect(ev.dados).toEqual({ n: 3 });
  });

  // O `salvarOpcional` reenvia a lista inteira quando cai para a fila.
  it("lista do mesmo tamanho não publica", () => {
    expect(eventosDe(obra({ releituras: ["a"] }), { releituras: ["a"] })).toEqual([]);
  });
});

describe("uma mudança pode gerar dois eventos", () => {
  // O formulário salva tudo de uma vez: dar nota e marcar como
  // finalizado no mesmo salvamento é um gesto só e dois fatos.
  it("finalizar e avaliar juntos", () => {
    expect(tipos(eventosDe(obra(), { status: "finalizado", rating: 10 }))).toEqual([
      "finalizou",
      "avaliou",
    ]);
  });

  it("todo evento carrega o id da obra", () => {
    const evs = eventosDe(obra(), { status: "finalizado", rating: 10, favorite: true });
    expect(evs.every((e) => e.obra_id === "o1")).toBe(true);
  });
});

describe("o que não gera evento nenhum", () => {
  it("mexer no capítulo", () => {
    expect(eventosDe(obra(), { chapter: 42 })).toEqual([]);
  });

  it("corrigir capa, notas, tags, pasta", () => {
    expect(
      eventosDe(obra(), { cover_url: "x", notes: "y", tags: ["z"], serie: "w", name: "outro" })
    ).toEqual([]);
  });

  it("arquivar", () => {
    expect(eventosDe(obra(), { tags: ["_arquivada"] })).toEqual([]);
  });

  it("entrada vazia, nula ou sem obra", () => {
    expect(eventosDe(null, { status: "finalizado" })).toEqual([]);
    expect(eventosDe(obra(), null)).toEqual([]);
    expect(eventosDe(obra(), {})).toEqual([]);
  });
});

// ---------- nascimento ----------
describe("a obra que acabou de entrar", () => {
  // Um evento, nunca dois: `adicionou` + `iniciou` faria toda obra nova
  // ocupar duas linhas do feed dizendo a mesma coisa.
  it("entrando como 'começar' é adicionou", () => {
    expect(tipos(eventoDeCriacao(obra({ status: "comecar" })))).toEqual(["adicionou"]);
  });

  it("entrando já em leitura é iniciou, e só", () => {
    expect(tipos(eventoDeCriacao(obra({ status: "lendo" })))).toEqual(["iniciou"]);
  });

  it("entrando finalizada também é iniciou (quem cadastra o que já leu)", () => {
    expect(tipos(eventoDeCriacao(obra({ status: "finalizado" })))).toEqual(["iniciou"]);
  });

  it("obra sem id não vira evento", () => {
    expect(eventoDeCriacao({ status: "lendo" })).toEqual([]);
    expect(eventoDeCriacao(null)).toEqual([]);
  });
});

// ---------- o interruptor ----------
describe("publicar é opt-in", () => {
  it("o padrão são dois tipos, e é decisão consciente", () => {
    expect(TIPOS_PADRAO).toEqual(["iniciou", "finalizou"]);
  });

  it("quem não tem preferência publica o padrão", () => {
    expect(podePublicar("finalizou", null)).toBe(true);
    expect(podePublicar("iniciou", undefined)).toBe(true);
    // e os outros quatro nascem desligados
    for (const t of ["adicionou", "avaliou", "favoritou", "releu"]) {
      expect(podePublicar(t, null)).toBe(false);
    }
  });

  // Lista vazia é uma escolha ("não publicar nada"), não uma ausência —
  // por isso a checagem é de Array e não de valor-verdade.
  it("lista vazia não cai no padrão: não publica nada", () => {
    for (const t of ["iniciou", "finalizou", "adicionou"]) {
      expect(podePublicar(t, [])).toBe(false);
    }
  });

  it("a lista escolhida manda", () => {
    expect(podePublicar("avaliou", ["avaliou"])).toBe(true);
    expect(podePublicar("finalizou", ["avaliou"])).toBe(false);
  });

  // `postou` nasce do botão Publicar, não de uma mudança automática — a
  // pessoa já decidiu publicar ao apertar o botão, então a preferência
  // (que existe para o que é automático) não chega a valer para ele.
  it("postou nunca passa pelo interruptor", () => {
    expect(podePublicar("postou", null)).toBe(true);
    expect(podePublicar("postou", [])).toBe(true);
    expect(podePublicar("postou", ["iniciou"])).toBe(true);
  });

  // O motivo de a preferência ser uma lista do que PUBLICA e não do que
  // bloqueia: um tipo novo simplesmente não está na lista de ninguém, e
  // nasce desligado. Com lista de bloqueio, nasceria ligado para todo
  // mundo que já existe.
  it("um tipo que ainda não existe nasce desligado", () => {
    expect(podePublicar("resenhou", ["iniciou", "finalizou"])).toBe(false);
    expect(podePublicar("listou", TIPOS_PADRAO)).toBe(false);
  });
});
