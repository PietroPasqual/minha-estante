import type { Local } from "@/dados/local";
import {
  FalhaDoPerfil,
  SEM_PERFIL,
  chaveDoNivel,
  chaveDoPerfil,
  fraseDaFalhaDoPerfil,
  nivelDaConta,
  nomeDaConta,
  perfilDaConta,
  perfilDaLinha,
  salvarAparencia,
  salvarEscolha,
  totaisDaResposta,
  type FonteDoPerfil,
  type Resposta,
} from "@/recursos/perfil/servico";

// ---------- o perfil e o servidor (Passo 12c, ADR 0039) ----------
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { aviso: (...a: unknown[]) => mockAviso(...a), erro: jest.fn(), info: jest.fn() },
}));

function armazem(falhar: { ler?: boolean; gravar?: boolean; apagar?: boolean } = {}) {
  const dados = new Map<string, string>();
  const a: Local & { dados: Map<string, string> } = {
    dados,
    ler: async (k) => {
      if (falhar.ler) throw new Error("disco");
      return dados.get(k) ?? null;
    },
    gravar: async (k, v) => {
      if (falhar.gravar) throw new Error("cheio");
      dados.set(k, v);
    },
    apagar: async (k) => {
      if (falhar.apagar) throw new Error("disco");
      dados.delete(k);
    },
  };
  return a;
}

const LINHA = {
  user_id: "ana",
  display_name: "Ana",
  username: "ana_le",
  titulo: "Colecionador",
  insignias: ["colecionador", "sociavel"],
  mostrar_nivel: true,
  avatar_url: "https://fotos.exemplo/ana.png",
  moldura: "chama",
  moldura_cor: null,
  cor_destaque: "oceano",
  status_emoji: "📖",
  status_texto: "lendo Berserk",
  status_expira_em: null,
};

const PERFIL = {
  displayName: "Ana",
  username: "ana_le",
  titulo: "Colecionador",
  insignias: ["colecionador", "sociavel"],
  mostrarNivel: true,
  foto: "https://fotos.exemplo/ana.png",
  moldura: "chama",
  corDaMoldura: null,
  corDestaque: "oceano",
  statusEmoji: "📖",
  statusTexto: "lendo Berserk",
  statusExpiraEm: null,
};

// Sem a aparência escolhida no site (Passo 16m, ADR 0067).
const SEM_APARENCIA = {
  foto: null,
  moldura: null,
  corDaMoldura: null,
  corDestaque: null,
  statusEmoji: null,
  statusTexto: null,
  statusExpiraEm: null,
};

const TOTAIS = {
  total_capitulos: 1200,
  total_episodios: 40,
  total_paginas: 3000,
  total_minutos: 600,
  maior_maratona: 80,
  maior_maratona_dia: "2026-05-01",
};

const ok = (data: unknown): Resposta => ({ data, error: null });
const erro = (code: string, message = "falhou"): Resposta => ({
  data: null,
  error: { code, message, details: "Failing row contains (ana, Ana, bio secreta)" } as never,
});

function fonte(campos: Partial<FonteDoPerfil> = {}) {
  const f = {
    ler: jest.fn(async () => ok(LINHA)),
    gravar: jest.fn(async (_u: string, c: object) => ok({ ...LINHA, ...c })),
    totais: jest.fn(async () => ok([TOTAIS])),
    ...campos,
  };
  return f as typeof f & FonteDoPerfil;
}

const AGORA = () => Date.parse("2026-10-02T12:00:00Z");
const COLUNAS =
  "user_id,display_name,username,titulo,insignias,mostrar_nivel,avatar_url,moldura,moldura_cor,cor_destaque,status_emoji,status_texto,status_expira_em";

beforeEach(() => jest.clearAllMocks());

describe("a linha vira o que a tela mostra", () => {
  it("só as colunas do cabeçalho, e o que não é texto é nada", () => {
    expect(perfilDaLinha(LINHA)).toEqual(PERFIL);
    expect(
      perfilDaLinha({ display_name: "  ", username: 7, titulo: "", insignias: ["a", 2, null] })
    ).toEqual({
      displayName: null,
      username: null,
      titulo: null,
      insignias: ["a"],
      mostrarNivel: true,
      ...SEM_APARENCIA,
    });
    expect(perfilDaLinha({ insignias: "colecionador", mostrar_nivel: false })).toEqual({
      displayName: null,
      username: null,
      titulo: null,
      insignias: [],
      mostrarNivel: false,
      ...SEM_APARENCIA,
    });
    expect(perfilDaLinha(null)).toBeNull();
    expect(perfilDaLinha("linha")).toBeNull();
  });

  it("a foto só vale por https; a moldura e as cores são ids, como vieram", () => {
    for (const avatar_url of [
      "http://x/a.png",
      "file:///a.png",
      "data:image/png;base64,AA",
      "https://a b",
      7,
    ]) {
      expect(perfilDaLinha({ ...LINHA, avatar_url })?.foto).toBeNull();
    }
    expect(perfilDaLinha({ ...LINHA, moldura: " ", moldura_cor: "preto" })).toMatchObject({
      moldura: null,
      corDaMoldura: "preto",
    });
  });

  it("o nome: o do login, o apelido, ou Leitor — como no cabeçalho da web", () => {
    expect(nomeDaConta("Ana Clara", perfilDaLinha(LINHA))).toBe("Ana Clara");
    expect(nomeDaConta(undefined, perfilDaLinha(LINHA))).toBe("ana_le");
    expect(nomeDaConta("   ", perfilDaLinha(LINHA))).toBe("ana_le");
    expect(nomeDaConta(42, null)).toBe("Leitor");
  });
});

describe("ler o perfil", () => {
  it("do servidor, com as colunas explícitas, e fica guardado por conta", async () => {
    const f = fonte();
    const a = armazem();
    expect(await perfilDaConta(f, "ana", a, AGORA)).toEqual({ origem: "servidor", perfil: PERFIL });
    expect(f.ler).toHaveBeenCalledWith("ana", COLUNAS);
    expect(JSON.parse(a.dados.get(chaveDoPerfil("ana")) ?? "null")).toEqual({
      ...PERFIL,
      em: "2026-10-02T12:00:00.000Z",
    });
    expect(chaveDoPerfil("ana")).toBe("perfil:linha:ana");
  });

  it("a conta sem linha é uma resposta, e esquece a que estava guardada", async () => {
    const a = armazem();
    a.dados.set(chaveDoPerfil("ana"), JSON.stringify({ ...PERFIL, em: "2026-09-01T00:00:00Z" }));
    expect(await perfilDaConta(fonte({ ler: async () => ok(null) }), "ana", a)).toEqual({
      origem: "servidor",
      perfil: null,
    });
    expect(a.dados.has(chaveDoPerfil("ana"))).toBe(false);
  });

  it("não esquecer a guardada não derruba a resposta", async () => {
    const a = armazem({ apagar: true });
    expect(await perfilDaConta(fonte({ ler: async () => ok(null) }), "ana", a)).toEqual({
      origem: "servidor",
      perfil: null,
    });
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para esquecer o perfil guardado",
      expect.any(Error)
    );
  });

  it("não guardar não derruba a resposta", async () => {
    expect(await perfilDaConta(fonte(), "ana", armazem({ gravar: true }))).toEqual({
      origem: "servidor",
      perfil: PERFIL,
    });
    expect(mockAviso).toHaveBeenCalledWith("não deu para guardar o perfil", expect.any(Error));
  });

  it("sem servidor, o que ficou guardado, com a data", async () => {
    const a = armazem();
    a.dados.set(chaveDoPerfil("ana"), JSON.stringify({ ...PERFIL, em: "2026-09-20T12:00:00Z" }));
    expect(await perfilDaConta(fonte({ ler: async () => erro("PGRST000") }), "ana", a)).toEqual({
      origem: "aparelho",
      perfil: PERFIL,
      em: "2026-09-20T12:00:00Z",
    });
  });

  it("sem servidor e sem nada guardado (ou guardado torto), nenhuma", async () => {
    const semRede = fonte({
      ler: async () => {
        throw new TypeError("Network request failed");
      },
    });
    expect(await perfilDaConta(semRede, "ana", armazem())).toEqual({ origem: "nenhuma" });
    const torto = armazem();
    torto.dados.set(chaveDoPerfil("ana"), "{nao é json");
    expect(await perfilDaConta(semRede, "ana", torto)).toEqual({ origem: "nenhuma" });
    const semData = armazem();
    semData.dados.set(chaveDoPerfil("ana"), JSON.stringify({ ...PERFIL, em: "ontem" }));
    expect(await perfilDaConta(semRede, "ana", semData)).toEqual({ origem: "nenhuma" });
    expect(await perfilDaConta(semRede, "ana", armazem({ ler: true }))).toEqual({
      origem: "nenhuma",
    });
  });

  it("o erro do servidor vai ao log sem o `details`, que traz a linha inteira", async () => {
    await perfilDaConta(
      fonte({ ler: async () => erro("42501", "permission denied") }),
      "ana",
      armazem()
    );
    const [, falha] = mockAviso.mock.calls[0] as [string, FalhaDoPerfil];
    expect(falha).toBeInstanceOf(FalhaDoPerfil);
    expect(falha.codigo).toBe("42501");
    expect(JSON.stringify(falha)).not.toContain("bio secreta");
    expect(String(falha.message)).toBe("permission denied");
  });
});

describe("gravar o título e as insígnias", () => {
  it("só a coluna que muda, com as colunas explícitas de volta", async () => {
    const f = fonte();
    const a = armazem();
    expect(await salvarEscolha(f, "ana", { titulo: "Lendário" }, a, AGORA)).toEqual({
      ...PERFIL,
      titulo: "Lendário",
    });
    expect(f.gravar).toHaveBeenCalledWith("ana", { titulo: "Lendário" }, COLUNAS);
    expect(JSON.parse(a.dados.get(chaveDoPerfil("ana")) ?? "null")).toEqual({
      ...PERFIL,
      titulo: "Lendário",
      em: "2026-10-02T12:00:00.000Z",
    });
  });

  it("o padrão grava nulo", async () => {
    const f = fonte();
    expect((await salvarEscolha(f, "ana", { titulo: null }, armazem())).titulo).toBeNull();
    expect(f.gravar).toHaveBeenCalledWith("ana", { titulo: null }, COLUNAS);
  });

  it("as insígnias, na ordem", async () => {
    const f = fonte();
    const nova = ["sociavel", "colecionador"];
    expect((await salvarEscolha(f, "ana", { insignias: nova }, armazem())).insignias).toEqual(nova);
    expect(f.gravar).toHaveBeenCalledWith("ana", { insignias: nova }, COLUNAS);
  });

  it("a conta sem linha não vira sucesso, e a linha não nasce aqui", async () => {
    const f = fonte({ gravar: jest.fn(async () => ok(null)) });
    const a = armazem();
    await expect(salvarEscolha(f, "ana", { titulo: "Lendário" }, a)).rejects.toMatchObject({
      codigo: SEM_PERFIL,
    });
    expect(a.dados.size).toBe(0);
  });

  it("resposta que não confirma o pedido não é sucesso", async () => {
    const velha = fonte({ gravar: jest.fn(async () => ok(LINHA)) });
    await expect(salvarEscolha(velha, "ana", { titulo: "Lendário" }, armazem())).rejects.toThrow(
      "o servidor não confirmou a mudança"
    );
    await expect(
      salvarEscolha(velha, "ana", { insignias: ["sociavel", "colecionador"] }, armazem())
    ).rejects.toThrow("o servidor não confirmou a mudança");
    await expect(salvarEscolha(velha, "ana", { titulo: null }, armazem())).rejects.toThrow(
      "o servidor não confirmou a mudança"
    );
    await expect(salvarEscolha(velha, "ana", { insignias: [] }, armazem())).rejects.toThrow(
      "o servidor não confirmou a mudança"
    );
    // o que não foi pedido não precisa bater
    expect((await salvarEscolha(velha, "ana", {}, armazem())).titulo).toBe("Colecionador");
  });

  it("o erro do banco sobe com o código e sem o `details`", async () => {
    const f = fonte({ gravar: jest.fn(async () => erro("23514", "violates check constraint")) });
    const falha = await salvarEscolha(f, "ana", { titulo: "Inventado" }, armazem()).catch(
      (e: unknown) => e
    );
    expect(falha).toBeInstanceOf(FalhaDoPerfil);
    expect((falha as FalhaDoPerfil).codigo).toBe("23514");
    expect(JSON.stringify(falha)).not.toContain("bio secreta");
  });

  it("o erro sem código nem mensagem ainda é um erro", async () => {
    const f = fonte({ gravar: jest.fn(async () => ({ data: null, error: {} })) });
    const falha = (await salvarEscolha(f, "ana", { titulo: null }, armazem()).catch(
      (e: unknown) => e
    )) as FalhaDoPerfil;
    expect(falha.codigo).toBe("");
    expect(falha.message).toBe("");
  });
});

// ---------- a moldura, as cores e o status (Passo 16o, ADR 0069) ----------
describe("gravar a aparência", () => {
  it("grava só o pedido, confere o que voltou e guarda no aparelho", async () => {
    const f = fonte();
    const a = armazem();
    const p = await salvarAparencia(f, "ana", { moldura: "anel", cor_destaque: "rubi" }, a, AGORA);
    expect(f.gravar).toHaveBeenCalledWith(
      "ana",
      { moldura: "anel", cor_destaque: "rubi" },
      COLUNAS
    );
    expect(p.moldura).toBe("anel");
    expect(p.corDestaque).toBe("rubi");
    expect(JSON.parse(a.dados.get(chaveDoPerfil("ana")) as string)).toMatchObject({
      moldura: "anel",
      em: "2026-10-02T12:00:00.000Z",
    });
  });

  it("o prazo volta no formato do banco e vale o mesmo instante", async () => {
    const f = fonte({
      gravar: jest.fn(async () =>
        ok({ ...LINHA, status_texto: "oi", status_expira_em: "2026-10-02T15:00:00+00:00" })
      ),
    });
    const p = await salvarAparencia(
      f,
      "ana",
      { status_texto: "oi", status_expira_em: "2026-10-02T15:00:00.000Z" },
      armazem(),
      AGORA
    );
    expect(p.statusTexto).toBe("oi");
  });

  it("o servidor que devolve outra coisa não é sucesso", async () => {
    const velha = fonte({ gravar: jest.fn(async () => ok(LINHA)) });
    await expect(salvarAparencia(velha, "ana", { moldura: "anel" }, armazem())).rejects.toThrow(
      "o servidor não confirmou"
    );
  });

  it("sem linha, SEM_PERFIL; com erro, a falha do banco", async () => {
    await expect(
      salvarAparencia(fonte({ gravar: jest.fn(async () => ok(null)) }), "ana", { moldura: null })
    ).rejects.toMatchObject({ codigo: SEM_PERFIL });
    await expect(
      salvarAparencia(
        fonte({ gravar: jest.fn(async () => erro("23514", "violates check constraint")) }),
        "ana",
        { status_texto: "x" }
      )
    ).rejects.toBeInstanceOf(FalhaDoPerfil);
  });
});

describe("os totais do nível", () => {
  it("os quatro, de uma lista ou de uma linha", () => {
    const esperado = { capitulos: 1200, episodios: 40, paginas: 3000, minutos: 600 };
    expect(totaisDaResposta([TOTAIS])).toEqual(esperado);
    expect(totaisDaResposta(TOTAIS)).toEqual(esperado);
    // o bigint pode vir como texto
    expect(totaisDaResposta({ ...TOTAIS, total_capitulos: "1200" })).toEqual(esperado);
  });

  it("sem linha, ou a função antiga (dois totais): nenhum nível, como na web", () => {
    expect(totaisDaResposta([])).toBeNull();
    expect(totaisDaResposta(null)).toBeNull();
    expect(totaisDaResposta("x")).toBeNull();
    const { total_paginas: _p, ...semPaginas } = TOTAIS;
    expect(totaisDaResposta(semPaginas)).toBeNull();
    const { total_minutos: _m, ...semMinutos } = TOTAIS;
    expect(totaisDaResposta(semMinutos)).toBeNull();
  });

  it("um total que não veio é falha, e não zero", () => {
    for (const ruim of [null, "", "abc", -1, Infinity, true]) {
      expect(() => totaisDaResposta({ ...TOTAIS, total_episodios: ruim })).toThrow(
        "o total de episódios não veio"
      );
    }
    expect(() => totaisDaResposta({ ...TOTAIS, total_capitulos: undefined })).toThrow(
      "o total de capítulos não veio"
    );
    expect(() => totaisDaResposta({ ...TOTAIS, total_paginas: null })).toThrow(
      "o total de páginas não veio"
    );
    expect(() => totaisDaResposta({ ...TOTAIS, total_minutos: null })).toThrow(
      "o total de minutos não veio"
    );
    expect(totaisDaResposta({ ...TOTAIS, total_episodios: 0 })?.episodios).toBe(0);
  });

  it("do servidor, com o fuso, e ficam guardados por conta", async () => {
    const f = fonte();
    const a = armazem();
    expect(await nivelDaConta(f, "ana", "America/Sao_Paulo", a, AGORA)).toEqual({
      origem: "servidor",
      totais: { capitulos: 1200, episodios: 40, paginas: 3000, minutos: 600 },
    });
    expect(f.totais).toHaveBeenCalledWith("ana", "America/Sao_Paulo");
    expect(JSON.parse(a.dados.get(chaveDoNivel("ana")) ?? "null")).toEqual({
      capitulos: 1200,
      episodios: 40,
      paginas: 3000,
      minutos: 600,
      em: "2026-10-02T12:00:00.000Z",
    });
    expect(chaveDoNivel("ana")).toBe("perfil:totais:ana");
  });

  it("a função antiga responde sem nível, e nada é guardado", async () => {
    const a = armazem();
    const antiga = fonte({ totais: async () => ok([{ total_capitulos: 3, total_episodios: 1 }]) });
    expect(await nivelDaConta(antiga, "ana", "UTC", a)).toEqual({
      origem: "servidor",
      totais: null,
    });
    expect(a.dados.size).toBe(0);
  });

  it("não guardar não derruba a resposta", async () => {
    expect((await nivelDaConta(fonte(), "ana", "UTC", armazem({ gravar: true }))).origem).toBe(
      "servidor"
    );
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para guardar os totais do nível",
      expect.any(Error)
    );
  });

  it("sem servidor, os guardados, com a data", async () => {
    const a = armazem();
    a.dados.set(
      chaveDoNivel("ana"),
      JSON.stringify({
        capitulos: 10,
        episodios: 2,
        paginas: 0,
        minutos: 0,
        em: "2026-09-20T12:00:00Z",
      })
    );
    expect(
      await nivelDaConta(fonte({ totais: async () => erro("PGRST000") }), "ana", "UTC", a)
    ).toEqual({
      origem: "aparelho",
      totais: { capitulos: 10, episodios: 2, paginas: 0, minutos: 0 },
      em: "2026-09-20T12:00:00Z",
    });
  });

  it("um total do servidor que não veio usa os guardados", async () => {
    const a = armazem();
    a.dados.set(
      chaveDoNivel("ana"),
      JSON.stringify({
        capitulos: 10,
        episodios: 2,
        paginas: 0,
        minutos: 0,
        em: "2026-09-20T12:00:00Z",
      })
    );
    const quebrado = fonte({ totais: async () => ok([{ ...TOTAIS, total_capitulos: null }]) });
    expect((await nivelDaConta(quebrado, "ana", "UTC", a)).origem).toBe("aparelho");
  });

  it("sem servidor e sem nada guardado (ou guardado torto), nenhuma", async () => {
    const semRede = fonte({
      totais: async () => {
        throw new TypeError("Network request failed");
      },
    });
    expect(await nivelDaConta(semRede, "ana", "UTC", armazem())).toEqual({ origem: "nenhuma" });
    for (const bruto of [
      "{torto",
      JSON.stringify({ capitulos: 1, episodios: 1, paginas: 1, minutos: 1 }),
      JSON.stringify({ capitulos: 1, episodios: 1, paginas: 1, minutos: 1, em: "ontem" }),
      JSON.stringify({
        capitulos: null,
        episodios: 1,
        paginas: 1,
        minutos: 1,
        em: "2026-09-20T12:00:00Z",
      }),
      JSON.stringify({ capitulos: 1, episodios: 1, em: "2026-09-20T12:00:00Z" }),
      JSON.stringify("texto"),
    ]) {
      const a = armazem();
      a.dados.set(chaveDoNivel("ana"), bruto);
      expect([bruto, await nivelDaConta(semRede, "ana", "UTC", a)]).toEqual([
        bruto,
        { origem: "nenhuma" },
      ]);
    }
    expect(await nivelDaConta(semRede, "ana", "UTC", armazem({ ler: true }))).toEqual({
      origem: "nenhuma",
    });
  });
});

describe("o que a tela diz quando gravar falha", () => {
  it("cada falha com a sua frase, e todas dizem que nada mudou", () => {
    expect(fraseDaFalhaDoPerfil(new FalhaDoPerfil(SEM_PERFIL, "x"), "o título")).toBe(
      "O seu perfil ainda não existe no servidor: ele nasce na primeira vez que você o salva na web. Nada mudou."
    );
    expect(fraseDaFalhaDoPerfil(new FalhaDoPerfil("23514", "check"), "as insígnias")).toBe(
      "O servidor recusou as insígnias. Nada mudou."
    );
    for (const e of [
      new FalhaDoPerfil("PGRST301", "jwt"),
      new TypeError("Network request failed"),
      null,
    ]) {
      expect(fraseDaFalhaDoPerfil(e, "o título")).toBe(
        "Não foi possível salvar o título. Nada mudou: confira a internet e tente de novo."
      );
    }
    // o código, e não a mensagem, decide
    expect(fraseDaFalhaDoPerfil(new Error(SEM_PERFIL), "o título")).toMatch(/^Não foi possível/);
  });
});

// ---------- a ligação com o cliente de verdade ----------
const mockChamadas: unknown[][] = [];
let mockSessao: unknown = { session: { user: { user_metadata: { display_name: "Ana Clara" } } } };
jest.mock("@/dados/supabase", () => {
  const consulta: Record<string, unknown> = {};
  for (const m of ["select", "eq", "update", "upsert", "maybeSingle"]) {
    consulta[m] = (...a: unknown[]) => {
      mockChamadas.push([m, ...a]);
      return consulta;
    };
  }
  consulta.then = (ok: (v: unknown) => void) => ok({ data: { user_id: "ana" }, error: null });
  return {
    obterCliente: () => ({
      from: (t: string) => (mockChamadas.push(["from", t]), consulta),
      rpc: async (nome: string, args: unknown) => {
        mockChamadas.push(["rpc", nome, args]);
        return { data: [], error: null };
      },
      auth: {
        getSession: async () => {
          if (mockSessao instanceof Error) throw mockSessao;
          return { data: mockSessao };
        },
      },
    }),
  };
});

// As leituras do "Lendo agora" (Passo 16e): o repositório do aparelho.
let mockRecentes: jest.Mock = jest.fn();
jest.mock("@/recursos/estante/contexto", () => ({
  obterRepositorio: async () => ({ leituras: { recentes: mockRecentes } }),
}));

describe("a fonte de verdade", () => {
  const { datasDaSessao, fonteDoPerfil, fusoDoAparelho, leiturasDoPerfil, nomeDaSessao } =
    jest.requireActual<typeof import("@/recursos/perfil/contexto")>("@/recursos/perfil/contexto");

  beforeEach(() => {
    mockChamadas.length = 0;
    mockSessao = { session: { user: { user_metadata: { display_name: "Ana Clara" } } } };
  });

  it("ler: a própria linha, com as colunas pedidas", async () => {
    expect(await fonteDoPerfil().ler("ana", COLUNAS)).toEqual({
      data: { user_id: "ana" },
      error: null,
    });
    expect(mockChamadas).toEqual([
      ["from", "perfis"],
      ["select", COLUNAS],
      ["eq", "user_id", "ana"],
      ["maybeSingle"],
    ]);
  });

  it("gravar: `update` da própria linha (nunca `upsert`), e a linha de volta", async () => {
    await fonteDoPerfil().gravar("ana", { titulo: "Lendário" }, COLUNAS);
    expect(mockChamadas).toEqual([
      ["from", "perfis"],
      ["update", { titulo: "Lendário" }],
      ["eq", "user_id", "ana"],
      ["select", COLUNAS],
      ["maybeSingle"],
    ]);
  });

  it("os totais: a estatisticas_publicas da própria conta, com o fuso", async () => {
    await fonteDoPerfil().totais("ana", "America/Sao_Paulo");
    expect(mockChamadas).toEqual([
      ["rpc", "estatisticas_publicas", { alvo: "ana", fuso: "America/Sao_Paulo" }],
    ]);
  });

  it("o fuso do aparelho, ou UTC", () => {
    expect(fusoDoAparelho()).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    const real = Intl.DateTimeFormat;
    try {
      (Intl as { DateTimeFormat: unknown }).DateTimeFormat = () => ({
        resolvedOptions: () => ({ timeZone: "" }),
      });
      expect(fusoDoAparelho()).toBe("UTC");
      (Intl as { DateTimeFormat: unknown }).DateTimeFormat = () => {
        throw new Error("sem Intl");
      };
      expect(fusoDoAparelho()).toBe("UTC");
    } finally {
      (Intl as { DateTimeFormat: unknown }).DateTimeFormat = real;
    }
  });

  it("o nome da sessão: o metadado do login, ou nada", async () => {
    expect(await nomeDaSessao()).toBe("Ana Clara");
    mockSessao = { session: null };
    expect(await nomeDaSessao()).toBeUndefined();
    mockSessao = new Error("cofre");
    expect(await nomeDaSessao()).toBeNull();
    expect(mockAviso).toHaveBeenCalledWith("não deu para ler o nome da sessão", expect.any(Error));
  });

  // ---------- o alto do Perfil do site (Passo 16e, ADR 0060) ----------
  it("as datas da sessão: quando a conta nasceu e o último acesso — e nada mais", async () => {
    mockSessao = {
      session: {
        access_token: "segredo",
        user: {
          email: "ana@exemplo.invalid",
          created_at: "2025-03-03T15:00:00Z",
          last_sign_in_at: "2026-10-07T16:05:00Z",
        },
      },
    };
    expect(await datasDaSessao()).toEqual({
      criadaEm: "2025-03-03T15:00:00Z",
      ultimoAcesso: "2026-10-07T16:05:00Z",
    });
    mockSessao = { session: null };
    expect(await datasDaSessao()).toEqual({ criadaEm: null, ultimoAcesso: null });
    mockSessao = new Error("cofre");
    expect(await datasDaSessao()).toEqual({ criadaEm: null, ultimoAcesso: null });
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para ler as datas da sessão",
      expect.any(Error)
    );
  });

  it("as leituras do Lendo agora: os seis meses que a web carrega, com a obra", async () => {
    const linhas = [{ id: "l1", obraId: "o1", delta: 1, createdAt: "2026-10-01T10:00:00Z" }];
    mockRecentes = jest.fn(async () => linhas);
    const agora = Date.parse("2026-10-07T12:00:00Z");
    expect(await leiturasDoPerfil("ana", agora)).toBe(linhas);
    expect(mockRecentes).toHaveBeenCalledWith("ana", "2026-04-08T12:00:00.000Z");
  });

  it("sem as leituras, uma lista vazia e o aviso — o bloco ainda responde", async () => {
    mockRecentes = jest.fn(async () => {
      throw new Error("disco");
    });
    expect(await leiturasDoPerfil("ana")).toEqual([]);
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para ler as leituras do perfil",
      expect.any(Error)
    );
  });
});
