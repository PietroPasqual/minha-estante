import {
  AVISO_PARCIAL,
  garantirPerfil,
  lerDadosDaConta,
  limparNick,
  sairDosOutrosAparelhos,
  salvarDadosDaConta,
  trocarSenha,
  type ClienteDaConta,
  type DadosDaConta,
} from "@/recursos/perfil/conta";

// ---------- a conta segue as regras do site (Passo 16n, ADR 0068) ----------
// A ordem é a do `useSalvarConta`: o nome, o @nick conferido antes de
// tudo, o login e depois `perfis` — e, se o segundo falhar, a frase diz
// o que já mudou.
function cliente(sobre: Partial<ClienteDaConta> = {}) {
  const c = {
    lerConta: jest.fn(async () => ({
      data: { display_name: "Ana", username: "ana", bio: "oi" },
      error: null,
    })),
    gravarConta: jest.fn(async (_u: string, campos: Record<string, unknown>) => ({
      data: { username: "ana", bio: "", ...campos },
      error: null,
    })),
    nickDisponivel: jest.fn(async () => true),
    atualizarLogin: jest.fn(async () => ({ error: null })),
    conferirSenha: jest.fn(async () => true),
    sairDosOutros: jest.fn(async () => ({ error: null })),
    ...sobre,
  };
  return c as unknown as { [K in keyof ClienteDaConta]: jest.Mock } & ClienteDaConta;
}

const ANTES: DadosDaConta = { nome: "Ana", nick: "ana", bio: "oi" };

describe("limparNick", () => {
  it("como no site: minúsculas, sem acento, só letra, número e _, até 20", () => {
    expect(limparNick("  João.Ñandú_99 ")).toBe("joaonandu_99");
    expect(limparNick("a".repeat(30))).toHaveLength(20);
    expect(limparNick(null)).toBe("");
  });
});

describe("ler", () => {
  it("o nome do login vence o da linha; sem linha, null", async () => {
    expect(await lerDadosDaConta(cliente(), "u", "Ana Clara")).toEqual({
      nome: "Ana Clara",
      nick: "ana",
      bio: "oi",
    });
    expect(await lerDadosDaConta(cliente(), "u", null)).toMatchObject({ nome: "Ana" });
    const sem = cliente({ lerConta: jest.fn(async () => ({ data: null, error: null })) });
    expect(await lerDadosDaConta(sem, "u", null)).toBeNull();
    const falha = cliente({
      lerConta: jest.fn(async () => ({ data: null, error: { message: "x" } })),
    });
    await expect(lerDadosDaConta(falha, "u", null)).rejects.toThrow();
  });
});

describe("salvar nome, @nick e bio", () => {
  it("o nome não fica vazio, nem com palavrão; nada vai para o servidor", async () => {
    const c = cliente();
    expect(await salvarDadosDaConta(c, "u", ANTES, { ...ANTES, nome: "  " })).toEqual({
      estado: "recusado",
      mensagem: "O nome não pode ficar vazio.",
    });
    const r = await salvarDadosDaConta(c, "u", ANTES, { ...ANTES, nome: "merda" });
    expect(r.estado).toBe("recusado");
    expect(c.atualizarLogin).not.toHaveBeenCalled();
    expect(c.gravarConta).not.toHaveBeenCalled();
  });

  it("o @nick curto ou ocupado é recusado ANTES de mexer no login", async () => {
    const c = cliente({ nickDisponivel: jest.fn(async () => false) });
    expect(
      await salvarDadosDaConta(c, "u", ANTES, { nome: "Outra", nick: "ab", bio: "" })
    ).toMatchObject({ mensagem: "O @nick precisa ter ao menos 3 caracteres." });
    expect(
      await salvarDadosDaConta(c, "u", ANTES, { nome: "Outra", nick: "bia", bio: "" })
    ).toMatchObject({ estado: "recusado", mensagem: "O @bia já está em uso — escolha outro." });
    expect(c.atualizarLogin).not.toHaveBeenCalled();
  });

  it("a conferência do @nick que falha não muda nada", async () => {
    const c = cliente({
      nickDisponivel: jest.fn(async () => {
        throw new Error("rede");
      }),
    });
    const r = await salvarDadosDaConta(c, "u", ANTES, { ...ANTES, nick: "nova" });
    expect(r).toMatchObject({ estado: "recusado" });
    expect(c.gravarConta).not.toHaveBeenCalled();
  });

  it("o mesmo @nick não é conferido de novo; o nome igual não toca o login", async () => {
    const c = cliente();
    const r = await salvarDadosDaConta(c, "u", ANTES, { ...ANTES, bio: "  nova bio  " });
    expect(r).toEqual({ estado: "salvo", dados: { nome: "Ana", nick: "ana", bio: "nova bio" } });
    expect(c.nickDisponivel).not.toHaveBeenCalled();
    expect(c.atualizarLogin).not.toHaveBeenCalled();
    expect(c.gravarConta).toHaveBeenCalledWith(
      "u",
      { display_name: "Ana", bio: "nova bio" },
      "user_id,display_name,username,bio"
    );
  });

  it("o nome novo vai para o login e para a linha; o @nick novo, limpo", async () => {
    const c = cliente();
    const r = await salvarDadosDaConta(c, "u", ANTES, { nome: "Bia", nick: "Bía_1", bio: "" });
    expect(c.atualizarLogin).toHaveBeenCalledWith({ data: { display_name: "Bia" } });
    expect(c.nickDisponivel).toHaveBeenCalledWith("bia_1");
    expect(c.gravarConta.mock.calls[0]?.[1]).toEqual({
      display_name: "Bia",
      bio: "",
      username: "bia_1",
    });
    expect(r).toMatchObject({ estado: "salvo", dados: { nome: "Bia", nick: "bia_1" } });
  });

  it("a bio vai cortada em 300", async () => {
    const c = cliente();
    await salvarDadosDaConta(c, "u", ANTES, { ...ANTES, bio: "x".repeat(400) });
    expect((c.gravarConta.mock.calls[0]?.[1] as { bio: string }).bio).toHaveLength(300);
  });

  it("o login recusa: nada mudou, e a linha não é gravada", async () => {
    const c = cliente({ atualizarLogin: jest.fn(async () => ({ error: new Error("x") })) });
    const r = await salvarDadosDaConta(c, "u", ANTES, { ...ANTES, nome: "Bia" });
    expect(r.estado).toBe("recusado");
    expect(c.gravarConta).not.toHaveBeenCalled();
  });

  it("o login mudou e a linha falhou: a frase diz o que já mudou", async () => {
    const c = cliente({
      gravarConta: jest.fn(async () => ({ data: null, error: { code: "500" } })),
    });
    expect(await salvarDadosDaConta(c, "u", ANTES, { ...ANTES, nome: "Bia" })).toEqual({
      estado: "parcial",
      mensagem: AVISO_PARCIAL,
    });
    const lanca = cliente({
      gravarConta: jest.fn(async () => {
        throw new Error("rede");
      }),
    });
    expect(await salvarDadosDaConta(lanca, "u", ANTES, { ...ANTES, nome: "Bia" })).toMatchObject({
      estado: "parcial",
    });
  });

  it.each([
    [{ code: "23505" }, "O @bia já está em uso — escolha outro."],
    [{ code: "23514" }, "O servidor recusou o perfil. Nada mudou."],
    [{ code: "x" }, /^Não foi possível salvar/],
  ])("sem mexer no login, a falha da linha %j é dita como recusa", async (erro, frase) => {
    const c = cliente({ gravarConta: jest.fn(async () => ({ data: null, error: erro })) });
    const r = await salvarDadosDaConta(c, "u", ANTES, { ...ANTES, nick: "bia" });
    expect(r.estado).toBe("recusado");
    expect((r as { mensagem: string }).mensagem).toMatch(frase);
  });

  it("a conta sem linha em perfis: dito, e nada criado", async () => {
    const c = cliente({ gravarConta: jest.fn(async () => ({ data: null, error: null })) });
    const r = await salvarDadosDaConta(c, "u", ANTES, { ...ANTES, bio: "x" });
    expect(r).toMatchObject({ estado: "recusado", mensagem: /ainda não existe no servidor/ });
  });
});

describe("trocar a senha", () => {
  it.each([
    ["abc", "abc", "atual", /ao menos 6/],
    ["abcdef", "abcdef", "atual", /um número/],
    ["abc123", "abc124", "atual", /^As senhas não conferem\.$/],
    ["abc123", "abc123", "", /^Digite a senha atual/],
    ["abc123", "abc123", "abc123", /igual à atual/],
  ])("%s / %s / %s é recusada antes da rede", async (nova, nova2, atual, frase) => {
    const c = cliente();
    const { erro } = await trocarSenha(c, "ana@x.invalid", atual, nova, nova2);
    expect(erro).toMatch(frase);
    expect(c.conferirSenha).not.toHaveBeenCalled();
    expect(c.atualizarLogin).not.toHaveBeenCalled();
  });

  it("a atual errada não troca nada", async () => {
    const c = cliente({ conferirSenha: jest.fn(async () => false) });
    expect(await trocarSenha(c, "ana@x.invalid", "velha1", "nova12", "nova12")).toEqual({
      erro: "Senha atual incorreta.",
    });
    expect(c.atualizarLogin).not.toHaveBeenCalled();
  });

  it("a atual conferida com o e-mail limpo, e a nova vai para o login", async () => {
    const c = cliente();
    expect(await trocarSenha(c, " Ana@X.invalid ", "velha1", "nova12", "nova12")).toEqual({
      erro: null,
    });
    expect(c.conferirSenha).toHaveBeenCalledWith("ana@x.invalid", "velha1");
    expect(c.atualizarLogin).toHaveBeenCalledWith({ password: "nova12" });
  });

  it("sem e-mail, sem rede ou com o login recusando: a frase diz", async () => {
    expect((await trocarSenha(cliente(), null, "velha1", "nova12", "nova12")).erro).toMatch(
      /e-mail/
    );
    const semRede = cliente({
      conferirSenha: jest.fn(async () => {
        throw new Error("rede");
      }),
    });
    expect((await trocarSenha(semRede, "a@x.invalid", "velha1", "nova12", "nova12")).erro).toMatch(
      /conferir a senha/
    );
    const recusa = cliente({ atualizarLogin: jest.fn(async () => ({ error: new Error("x") })) });
    expect(
      (await trocarSenha(recusa, "a@x.invalid", "velha1", "nova12", "nova12")).erro
    ).toBeTruthy();
  });
});

describe("sair dos outros aparelhos", () => {
  it("devolve null quando deu, e a frase quando não", async () => {
    expect(await sairDosOutrosAparelhos(cliente())).toBeNull();
    const erro = cliente({ sairDosOutros: jest.fn(async () => ({ error: new Error("x") })) });
    expect(await sairDosOutrosAparelhos(erro)).toBeTruthy();
    const lanca = cliente({
      sairDosOutros: jest.fn(() => {
        throw new Error("x");
      }),
    });
    expect(await sairDosOutrosAparelhos(lanca)).toBeTruthy();
  });
});

describe("garantirPerfil", () => {
  const semLinha = (sobre = {}) =>
    cliente({
      lerConta: jest.fn(async () => ({ data: null, error: null })),
      ...sobre,
    });

  it("perfil que já existe não é tocado", async () => {
    const c = cliente();
    expect(await garantirPerfil(c, "u", { username: "ana" })).toBe("existia");
    expect(c.gravarConta).not.toHaveBeenCalled();
  });

  it("sem perfil, nasce com o nome e o @nick do cadastro", async () => {
    const c = semLinha();
    expect(await garantirPerfil(c, "u", { username: "Ána_1", display_name: " Ana " })).toBe(
      "criado"
    );
    expect(c.gravarConta.mock.calls[0]?.[1]).toEqual({ display_name: "Ana", username: "ana_1" });
  });

  it("@nick tomado, reservado ou sem metadado: o perfil nasce sem @nick", async () => {
    const tomado = semLinha({ nickDisponivel: jest.fn(async () => false) });
    await garantirPerfil(tomado, "u", { username: "ana", display_name: "Ana" });
    expect(tomado.gravarConta.mock.calls[0]?.[1]).toEqual({ display_name: "Ana" });

    const reservado = semLinha();
    await garantirPerfil(reservado, "u", { username: "admin" });
    expect(reservado.gravarConta.mock.calls[0]?.[1]).toEqual({ display_name: "Leitor" });
    expect(reservado.nickDisponivel).not.toHaveBeenCalled();

    const sem = semLinha();
    await garantirPerfil(sem, "u", null);
    expect(sem.gravarConta.mock.calls[0]?.[1]).toEqual({ display_name: "Leitor" });
  });

  it("perde a corrida no índice único: tenta de novo sem o @nick", async () => {
    const gravarConta = jest
      .fn()
      .mockResolvedValueOnce({ data: null, error: { code: "23505" } })
      .mockResolvedValueOnce({ data: { user_id: "u" }, error: null });
    const c = semLinha({ gravarConta });
    expect(await garantirPerfil(c, "u", { username: "ana", display_name: "Ana" })).toBe("criado");
    expect(gravarConta.mock.calls[1]?.[1]).toEqual({ display_name: "Ana" });
  });

  it("falha de leitura ou de rede nunca lança", async () => {
    const leitura = cliente({
      lerConta: jest.fn(async () => ({ data: null, error: { code: "x" } })),
    });
    expect(await garantirPerfil(leitura, "u", {})).toBe("nao-deu");
    const rede = semLinha({
      gravarConta: jest.fn(async () => {
        throw new Error("rede");
      }),
    });
    expect(await garantirPerfil(rede, "u", {})).toBe("nao-deu");
  });
});
