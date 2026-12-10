import {
  DESTINO_DA_RECUPERACAO,
  avisoDePendencias,
  cadastrar,
  entrar,
  recuperarSenha,
  reenviarConfirmacao,
  sair,
  type ClienteDeAuth,
  type Faxina,
} from "@/recursos/auth/servico";

type Chamada = { metodo: string; args: unknown[] };

function clienteFalso(erro: unknown = null): ClienteDeAuth & { chamadas: Chamada[] } {
  const chamadas: Chamada[] = [];
  const registrar =
    (metodo: string) =>
    (...args: unknown[]) => {
      chamadas.push({ metodo, args });
      return Promise.resolve({ error: erro });
    };
  return {
    chamadas,
    signInWithPassword: registrar("signInWithPassword") as ClienteDeAuth["signInWithPassword"],
    signUp: registrar("signUp") as ClienteDeAuth["signUp"],
    resetPasswordForEmail: registrar(
      "resetPasswordForEmail"
    ) as ClienteDeAuth["resetPasswordForEmail"],
    signOut: registrar("signOut") as ClienteDeAuth["signOut"],
    resend: registrar("resend") as ClienteDeAuth["resend"],
  };
}

describe("entrar", () => {
  it("o e-mail vai aparado e em minúscula", async () => {
    const c = clienteFalso();
    await entrar(c, "  Ana@Exemplo.COM  ", "senha1");
    expect(c.chamadas[0]?.args[0]).toEqual({ email: "ana@exemplo.com", password: "senha1" });
  });

  it("campo vazio nem vira requisição", async () => {
    const c = clienteFalso();
    expect((await entrar(c, "", "senha1")).erro).toBe("Preencha e-mail e senha.");
    expect((await entrar(c, "a@b.com", "")).erro).toBe("Preencha e-mail e senha.");
    expect(c.chamadas).toEqual([]);
  });

  // ---------- no login a senha NÃO é conferida aqui ----------
  // Recusar trancaria quem criou a conta quando a regra do servidor era
  // outra.
  it("senha curta ainda tenta entrar — quem decide é o servidor", async () => {
    const c = clienteFalso();
    await entrar(c, "a@b.com", "123");
    expect(c.chamadas.map((x) => x.metodo)).toEqual(["signInWithPassword"]);
  });

  it("o erro sai traduzido", async () => {
    const c = clienteFalso({ message: "Invalid login credentials" });
    expect((await entrar(c, "a@b.com", "senha1")).erro).toBe("E-mail ou senha incorretos.");
  });

  it("sucesso devolve erro nulo", async () => {
    expect((await entrar(clienteFalso(), "a@b.com", "senha1")).erro).toBe(null);
  });
});

describe("cadastrar", () => {
  it("a senha é conferida ANTES da rede", async () => {
    const c = clienteFalso();
    const r = await cadastrar(c, "a@b.com", "abc", "Ana", "ana_1");
    expect(r.erro).toContain("caracteres");
    expect(c.chamadas).toEqual([]);
  });

  // O nome aparece para estranhos antes de qualquer conversa.
  it("o nome passa pela moderação, também antes da rede", async () => {
    const c = clienteFalso();
    const r = await cadastrar(c, "a@b.com", "senha1", "euodeiomerda", "ana_1");
    expect(r.erro).toContain("O nome não pode conter");
    expect(c.chamadas).toEqual([]);
  });

  it("nome comum não é recusado", async () => {
    const c = clienteFalso();
    expect((await cadastrar(c, "a@b.com", "senha1", "Maria Silva", "ana_1")).erro).toBe(null);
  });

  it("o nome vai no display_name, aparado", async () => {
    const c = clienteFalso();
    await cadastrar(c, "a@b.com", "senha1", "  Ana  ", "ana_1");
    expect(c.chamadas[0]?.args[0]).toMatchObject({
      email: "a@b.com",
      password: "senha1",
      options: { data: { display_name: "Ana", username: "ana_1" } },
    });
  });

  it("sem nome, o padrão é o mesmo da web", async () => {
    const c = clienteFalso();
    await cadastrar(c, "a@b.com", "senha1", "   ", "ana_1");
    expect(c.chamadas[0]?.args[0]).toMatchObject({
      options: { data: { display_name: "Leitor", username: "ana_1" } },
    });
  });

  it("o @nick é limpo e vai nos metadados, como na web", async () => {
    const c = clienteFalso();
    await cadastrar(c, "a@b.com", "senha1", "Ana", "Ána_Luz");
    expect(c.chamadas[0]?.args[0]).toMatchObject({ options: { data: { username: "ana_luz" } } });
  });

  it("sem @nick, @nick curto, reservado ou grosseiro: recusa ANTES da rede", async () => {
    for (const [nick, trecho] of [
      ["", "Escolha seu @nick"],
      ["ab", "ao menos 3"],
      ["admin", "endereço do site"],
      ["merda", "O @nick não pode conter"],
    ] as const) {
      const c = clienteFalso();
      const r = await cadastrar(c, "a@b.com", "senha1", "Ana", nick);
      expect(r.erro).toContain(trecho);
      expect(c.chamadas).toEqual([]);
    }
  });

  it("@nick ocupado recusa antes da rede; conferência que cai deixa passar", async () => {
    const c = clienteFalso();
    const r = await cadastrar(c, "a@b.com", "senha1", "Ana", "ana", async () => false);
    expect(r.erro).toBe("O @ana já está em uso — escolha outro.");
    expect(c.chamadas).toEqual([]);

    const d = clienteFalso();
    const ok = await cadastrar(d, "a@b.com", "senha1", "Ana", "ana", async () => {
      throw new Error("rede");
    });
    expect(ok.erro).toBe(null);
    expect(d.chamadas).toHaveLength(1);
  });

  it("e-mail já cadastrado sai traduzido", async () => {
    const c = clienteFalso({ message: "User already registered" });
    expect((await cadastrar(c, "a@b.com", "senha1", "Ana", "ana_1")).erro).toContain(
      "já tem conta"
    );
  });
});

// ---------- o link da recuperação vai para a WEB ----------
// Um link que voltasse para o app precisaria de link universal, que depende
// do Team ID da Apple e da impressão da chave do Android.
describe("a confirmação do e-mail", () => {
  it("sem sessão na volta do cadastro, a conta espera o link", async () => {
    const c = clienteFalso();
    expect(await cadastrar(c, "a@b.com", "senha1", "Ana", "ana_1")).toEqual({
      erro: null,
      confirmar: true,
    });
  });

  it("com sessão na volta, não há o que confirmar", async () => {
    const c = clienteFalso();
    c.signUp = (() =>
      Promise.resolve({ data: { session: { access_token: "x" } }, error: null })) as never;
    expect(await cadastrar(c, "a@b.com", "senha1", "Ana", "ana_1")).toEqual({
      erro: null,
      confirmar: false,
    });
  });

  it("o login sem e-mail confirmado é marcado, para a tela oferecer o reenvio", async () => {
    const c = clienteFalso({ message: "Email not confirmed" });
    expect(await entrar(c, "a@b.com", "senha1")).toEqual({
      erro: "Confirme seu e-mail pelo link que enviamos antes de entrar.",
      naoConfirmado: true,
    });
  });

  it("outra recusa do login não é marcada", async () => {
    const c = clienteFalso({ message: "Invalid login credentials" });
    expect((await entrar(c, "a@b.com", "senha1")).naoConfirmado).toBeUndefined();
  });

  it("reenviar manda o link do cadastro para o e-mail limpo", async () => {
    const c = clienteFalso();
    expect((await reenviarConfirmacao(c, "  Ana@B.com ")).erro).toBe(null);
    expect(c.chamadas).toEqual([
      { metodo: "resend", args: [{ type: "signup", email: "ana@b.com" }] },
    ]);
  });

  it("reenviar sem e-mail nem vira requisição; o limite sai com os segundos", async () => {
    const vazio = clienteFalso();
    expect((await reenviarConfirmacao(vazio, " ")).erro).toBe("Digite o e-mail da conta.");
    expect(vazio.chamadas).toEqual([]);
    const c = clienteFalso({
      message: "For security purposes, you can only request this after 42 seconds.",
    });
    expect((await reenviarConfirmacao(c, "a@b.com")).erro).toBe(
      "Espere 42 segundos antes de tentar de novo."
    );
  });
});

describe("recuperar senha", () => {
  it("manda o e-mail com o destino do site", async () => {
    const c = clienteFalso();
    await recuperarSenha(c, "  Ana@X.com ");
    expect(c.chamadas[0]?.args).toEqual(["ana@x.com", { redirectTo: DESTINO_DA_RECUPERACAO }]);
    expect(DESTINO_DA_RECUPERACAO).toBe("https://estanty.com.br");
  });

  it("e-mail vazio nem vira requisição", async () => {
    const c = clienteFalso();
    expect((await recuperarSenha(c, "  ")).erro).toBe("Digite o e-mail da conta.");
    expect(c.chamadas).toEqual([]);
  });

  // O servidor limita o reenvio, e o número que ele dá é a única informação
  // útil que existe.
  it("o limite de reenvio sai com os segundos do servidor", async () => {
    const c = clienteFalso({
      message: "For security purposes, you can only request this after 47 seconds.",
    });
    expect((await recuperarSenha(c, "a@b.com")).erro).toBe(
      "Espere 47 segundos antes de tentar de novo."
    );
  });
});

// ---------- sair não pode perder o que não subiu ----------
// A fila é a única cópia do capítulo marcado no metrô.
describe("sair", () => {
  function faxinaFalsa(): Faxina & { feito: string[] } {
    const feito: string[] = [];
    return {
      feito,
      async cofre() {
        feito.push("cofre");
      },
      async cacheDeBusca() {
        feito.push("cacheDeBusca");
      },
    };
  }

  it("a sessão sai do cofre ANTES do signOut", async () => {
    const c = clienteFalso();
    const f = faxinaFalsa();
    await sair(c, f);

    expect(f.feito).toEqual(["cofre", "cacheDeBusca"]);
    expect(c.chamadas.map((x) => x.metodo)).toEqual(["signOut"]);
  });

  it("mesmo com o signOut falhando, a sessão já saiu do aparelho", async () => {
    const c = clienteFalso({ message: "Failed to fetch" });
    const f = faxinaFalsa();
    const r = await sair(c, f);

    expect(f.feito).toContain("cofre");
    expect(r.erro).toContain("Sem conexão");
  });

  it("a fila e a estante NÃO são apagadas — não há faxina para elas", () => {
    const f = faxinaFalsa();
    expect(
      Object.keys(f)
        .filter((k) => k !== "feito")
        .sort()
    ).toEqual(["cacheDeBusca", "cofre"]);
  });
});

describe("o aviso de pendências", () => {
  it("sem nada pendente, não há aviso", () => {
    expect(avisoDePendencias({ pendentes: 0, quarentena: 0 })).toBe(null);
  });

  it("uma alteração fala no singular", () => {
    expect(avisoDePendencias({ pendentes: 1, quarentena: 0 })).toContain("1 alteração");
  });

  it("a quarentena conta junto — ela também não subiu", () => {
    expect(avisoDePendencias({ pendentes: 2, quarentena: 3 })).toContain("5 alterações");
  });

  // Sair não perde nada, e dizer isso é o que evita a pessoa achar que
  // perdeu.
  it("o aviso diz que nada se perde, e o que fazer", () => {
    const frase = avisoDePendencias({ pendentes: 1, quarentena: 0 }) ?? "";
    expect(frase).toContain("ficam salvas no aparelho");
    expect(frase).toContain("entrar de novo");
  });
});
