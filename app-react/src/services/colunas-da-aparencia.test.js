import { describe, it, expect, vi, beforeEach } from "vitest";

// ---------- o que a aba Social pede, e o que ela NÃO pede ----------
// O `nomesDe` roda para dezenas de pessoas de uma vez: os autores de uma
// página do feed, a lista de amigos, o ranking. Duas colunas a mais ali
// são duas colunas vezes trinta pessoas, a cada abertura da aba, no
// celular — e a vitrine de destaques não é desenhada em nenhuma dessas
// telas.
//
// É o mesmo cuidado do `colunas-amigo.test.js`, do outro lado: lá o que
// não pode descer é a anotação privada; aqui é o que não vai ser usado.

const chamadas = [];

const criarSb = (respostas) => ({
  from: () => ({
    select: (colunas) => {
      chamadas.push(colunas);
      const r = respostas.shift() || { data: [], error: null };
      return {
        in: () => Promise.resolve(r),
        eq: () => ({ maybeSingle: () => Promise.resolve(r) }),
      };
    },
  }),
  rpc: () => Promise.resolve({ data: null, error: { code: "PGRST202", message: "sem função" } }),
});

// Cada teste recarrega o módulo: o recuo de coluna é estado de MÓDULO
// (uma tentativa perdida por sessão, de propósito), e sem isto o
// primeiro teste que derrubasse uma coluna a deixaria derrubada para os
// seguintes.
const carregar = async (respostas = []) => {
  vi.resetModules();
  chamadas.length = 0;
  vi.doMock("../lib/supabase", () => ({ sb: criarSb(respostas) }));
  return import("./socialService");
};

beforeEach(() => vi.resetAllMocks());

describe("o feed pede o selo, e nada além dele", () => {
  it("pede o título e a cor", async () => {
    const { nomesDe } = await carregar();
    await nomesDe(["u1"]);
    const colunas = chamadas[0].split(",").map((c) => c.trim());
    expect(colunas).toContain("titulo");
    expect(colunas).toContain("cor_destaque");
  });

  // ---------- este é o teste que o recurso precisa ter ----------
  // Pôr `destaques` no `PERFIL_BASE` seria o atalho óbvio no dia em que
  // alguém quiser a vitrine em mais uma tela, e nada quebraria — só
  // ficaria mais lento para todo mundo, o tempo todo.
  it("NÃO pede a vitrine de destaques", async () => {
    const { nomesDe } = await carregar();
    await nomesDe(["u1"]);
    expect(chamadas[0]).not.toContain("destaques");
  });

  it("nunca pede `*`", async () => {
    const { nomesDe } = await carregar();
    await nomesDe(["u1"]);
    expect(chamadas[0]).not.toBe("*");
  });
});

// ---------- o app funciona ANTES de o SQL ser rodado ----------
// Pedir coluna que não existe faz o PostgREST recusar a consulta
// INTEIRA. Sem o recuo, a lista de amigos ficaria sem nome nenhum até
// alguém abrir o painel do Supabase.
describe("banco sem a migração", () => {
  const erro42703 = (coluna) => ({
    data: null,
    error: { code: "42703", message: `column perfis.${coluna} does not exist` },
  });

  it("desiste só da coluna que o banco nomeou", async () => {
    const { nomesDe } = await carregar([
      erro42703("cor_destaque"),
      { data: [{ user_id: "u1", display_name: "Ana", estante_visivel: "publico" }], error: null },
    ]);
    const mapa = await nomesDe(["u1"]);

    expect(chamadas[1]).not.toContain("cor_destaque");
    // ---------- e mantém as outras ----------
    // Com um interruptor só, este banco perderia o `estante_visivel`
    // junto — e a estante de todo amigo voltaria a cair no padrão
    // `amigos` sem precisar.
    expect(chamadas[1]).toContain("estante_visivel");
    expect(chamadas[1]).toContain("titulo");
    expect(mapa.u1.estanteVisivel).toBe("publico");
  });

  it("o nome continua chegando, e a cor vira nulo", async () => {
    const { nomesDe } = await carregar([
      erro42703("cor_destaque"),
      { data: [{ user_id: "u1", display_name: "Ana" }], error: null },
    ]);
    const mapa = await nomesDe(["u1"]);
    expect(mapa.u1.nome).toBe("Ana");
    expect(mapa.u1.cor).toBeNull();
    expect(mapa.u1.titulo).toBeNull();
  });

  it("um 42703 sem nome de coluna cai para o mínimo de uma vez", async () => {
    const { nomesDe } = await carregar([
      { data: null, error: { code: "42703", message: "column does not exist" } },
      { data: [{ user_id: "u1", display_name: "Ana" }], error: null },
    ]);
    await nomesDe(["u1"]);
    for (const opcional of ["estante_visivel", "titulo", "cor_destaque"]) {
      expect(chamadas[1]).not.toContain(opcional);
    }
    expect(chamadas[1]).toContain("display_name");
  });

  // ---------- o que este teste guardava, e por que mudou ----------
  // Enquanto a `aparenciaDe` pedia três colunas fixas, um 42703 em
  // qualquer uma delas só podia virar `null`: não havia de que desistir.
  // Com a Fase 2 ela pede treze, e desistir de UMA é melhor que perder
  // as treze — a cor e o título continuam chegando num banco que ainda
  // não tem `ordem_modulos`.
  //
  // O `null` continua existindo, e é o caso abaixo: quando o 42703 é
  // numa coluna do MÍNIMO, não há mais o que cortar.
  it("42703 no mínimo ainda vira nulo", async () => {
    const { aparenciaDe } = await carregar([
      erro42703("destaques"),
      erro42703("destaques"),
      erro42703("destaques"),
      erro42703("destaques"),
      erro42703("destaques"),
      erro42703("destaques"),
      erro42703("destaques"),
      erro42703("destaques"),
      erro42703("destaques"),
      erro42703("destaques"),
      erro42703("destaques"),
    ]);
    expect(await aparenciaDe("u1")).toBeNull();
  });
});

describe("a aparência de uma pessoa", () => {
  // A lista cresceu de três para treze com a Fase 2. O que este teste
  // guarda continua sendo o mesmo: nenhuma coluna de OBRA desce por
  // aqui. `lendo_agora` e `obra_da_vez` são uuid, não a obra — a capa e
  // o nome saem da estante que a tela já tem.
  it("pede as colunas do perfil, e nenhuma é de obra", async () => {
    const { aparenciaDe } = await carregar([
      { data: { titulo: "Maratonista", cor_destaque: "jade", destaques: ["o1"] }, error: null },
    ]);
    const a = await aparenciaDe("u1");
    const colunas = chamadas[0].split(",").map((c) => c.trim());
    for (const proibida of ["name", "cover_url", "chapter", "rating", "resenha"]) {
      expect(colunas, `${proibida} é da obra, não do perfil`).not.toContain(proibida);
    }
    expect(a.titulo).toBe("Maratonista");
    expect(a.cor).toBe("jade");
    expect(a.destaques).toEqual(["o1"]);
    // O que o banco não devolveu vira vazio, e nunca `undefined`.
    expect(a.moldura).toBeNull();
    expect(a.ordemModulos).toEqual([]);
  });

  // A vitrine desce como uuid, e a capa é resolvida contra a estante que
  // a tela já baixou. Pedir nome ou capa daqui seria dado repetido —
  // e, pior, dado de obra fora da função que decide o que é visível.
  it("não pede nome nem capa de obra", async () => {
    const { aparenciaDe } = await carregar([{ data: null, error: null }]);
    await aparenciaDe("u1");
    expect(chamadas[0]).not.toContain("cover_url");
    expect(chamadas[0]).not.toContain("name");
  });

  it("sem id não vai ao banco", async () => {
    const { aparenciaDe } = await carregar();
    expect(await aparenciaDe("")).toBeNull();
    expect(chamadas).toHaveLength(0);
  });
});

// ============================================================
//  Fase 2 — supabase/perfil-fase-2.sql
// ============================================================

// ---------- o critério de quem entra no `nomesDe` ----------
// Esta consulta roda para dezenas de pessoas de uma vez. Cada coluna
// aqui é peso pago por todo mundo, a cada abertura da aba Social, no
// celular. Entra o que a aba DESENHA; o resto tem a `aparenciaDe`.
describe("a aba Social pede o leve da Fase 2", () => {
  it("pede moldura, insígnias e as três do status", async () => {
    const { nomesDe } = await carregar();
    await nomesDe(["u1"]);
    const colunas = chamadas[0].split(",").map((c) => c.trim());
    for (const c of ["moldura", "insignias", "status_emoji", "status_texto", "status_expira_em"]) {
      expect(colunas, `${c} sumiu da consulta da aba Social`).toContain(c);
    }
  });

  // ---------- o prazo vem junto, e não resolvido ----------
  // Sem ele a tela não tem como esconder um status vencido: quem
  // deixasse a aba aberta desde as 17h continuaria vendo um status que
  // venceu às 18h. Resolver no serviço congelaria a resposta no instante
  // da busca, que é o mesmo defeito com outro nome.
  it("o prazo do status desce junto com o texto", async () => {
    const { nomesDe } = await carregar([
      {
        data: [
          {
            user_id: "u1",
            display_name: "Ana",
            status_texto: "lendo Berserk",
            status_expira_em: "2026-09-20T12:00:00Z",
          },
        ],
        error: null,
      },
    ]);
    const mapa = await nomesDe(["u1"]);
    expect(mapa.u1.statusTexto).toBe("lendo Berserk");
    expect(mapa.u1.statusExpiraEm).toBe("2026-09-20T12:00:00Z");
  });

  // O mesmo argumento do `destaques`, agora para as sete colunas de
  // tela de perfil. Pôr qualquer uma delas aqui seria o atalho óbvio no
  // dia em que alguém quiser mostrá-la em mais um lugar.
  it("NÃO pede o que só o perfil mostra", async () => {
    const { nomesDe } = await carregar();
    await nomesDe(["u1"]);
    for (const c of [
      "banner_url",
      "destaques",
      "lendo_agora",
      "obra_da_vez",
      "lista_destaque",
      "ordem_modulos",
    ]) {
      expect(chamadas[0], `${c} não é desenhado na aba Social`).not.toContain(c);
    }
  });

  // Ausência é o padrão, e o padrão nunca é `undefined`: quem lê isto
  // desenha, e uma tela não trata campo ausente.
  it("banco sem a migração devolve os campos vazios, e não sumidos", async () => {
    const { nomesDe } = await carregar([
      { data: [{ user_id: "u1", display_name: "Ana" }], error: null },
    ]);
    const mapa = await nomesDe(["u1"]);
    expect(mapa.u1.moldura).toBeNull();
    expect(mapa.u1.insignias).toEqual([]);
    expect(mapa.u1.statusEmoji).toBeNull();
    expect(mapa.u1.statusExpiraEm).toBeNull();
  });
});

describe("a `aparenciaDe` traz a personalização inteira", () => {
  it("pede as dez colunas, e não só as três antigas", async () => {
    const { aparenciaDe } = await carregar([{ data: { titulo: null }, error: null }]);
    await aparenciaDe("u1");
    const colunas = chamadas[0].split(",").map((c) => c.trim());
    for (const c of [
      "titulo",
      "cor_destaque",
      "destaques",
      "banner_url",
      "moldura",
      "insignias",
      "status_emoji",
      "status_texto",
      "status_expira_em",
      "lendo_agora",
      "obra_da_vez",
      "lista_destaque",
      "ordem_modulos",
    ]) {
      expect(colunas).toContain(c);
    }
  });

  // ---------- e o recuo é por coluna aqui também ----------
  // A lista desta consulta é OUTRA (dez colunas, contra oito do
  // `nomesDe`). Compartilhá-la faria a aba Social perder a cor por causa
  // de uma coluna que só o perfil usa.
  it("desiste só da coluna que o banco nomeou", async () => {
    const { aparenciaDe } = await carregar([
      {
        data: null,
        error: { code: "42703", message: "column perfis.ordem_modulos does not exist" },
      },
      { data: { titulo: "Coruja", moldura: "anel" }, error: null },
    ]);
    const a = await aparenciaDe("u1");

    expect(chamadas[1]).not.toContain("ordem_modulos");
    expect(chamadas[1], "as outras nove caíram junto").toContain("moldura");
    expect(a.titulo).toBe("Coruja");
    expect(a.moldura).toBe("anel");
    expect(a.ordemModulos).toEqual([]);
  });

  // Quando o 42703 não nomeia a coluna, cai para o mínimo de uma vez.
  // É o lado certo de errar: o mínimo é o que sempre existiu.
  it("erro sem nome de coluna cai para o mínimo", async () => {
    const { aparenciaDe } = await carregar([
      { data: null, error: { code: "42703", message: "column does not exist" } },
      { data: { titulo: "Coruja" }, error: null },
    ]);
    await aparenciaDe("u1");
    expect(chamadas[1]).toBe("titulo,cor_destaque,destaques");
  });

  it("sem linha devolve nulo, e não um objeto vazio", async () => {
    const { aparenciaDe } = await carregar([{ data: null, error: null }]);
    expect(await aparenciaDe("u1")).toBeNull();
  });
});
