import {
  PASSOS,
  SO_O_SERVIDOR_CONSERTA,
  apagouTudo,
  confirmacaoConfere,
  lerResultado,
  mensagemDoQueFaltou,
  proximoPasso,
  repetirResolve,
} from "@/nucleo/auth/exclusao";
import vetores from "@/nucleo/vetores/exclusao.json";
import {
  EXCLUSAO_NAO_PUBLICADA,
  apagarConta,
  limparAConta,
  reautenticar,
  type ClienteDeAuth,
  type ClienteDeExclusao,
  type FaxinaDaConta,
} from "@/recursos/auth/servico";

// ---------- repetir resolve, ou não? ----------
// Para `storage` e `capas_anuladas` é verdade. Para
// `denuncias_anonimizadas` é falso — a coluna é `not null` até alguém rodar
// o SQL —, e o conselho "tente de novo" vira um laço: a pessoa digita a
// senha, espera, e lê a mesma frase.
describe("o que faltou, e o que dizer", () => {
  it.each(vetores.repetirResolve.map((c) => [JSON.stringify(c.faltou), c] as const))(
    "repetirResolve(%s)",
    (_r, caso) => {
      expect(repetirResolve(caso.faltou)).toBe(caso.saida);
    }
  );

  it.each(vetores.mensagemDoQueFaltou.map((c) => [JSON.stringify(c.faltou), c] as const))(
    "mensagemDoQueFaltou(%s)",
    (_r, caso) => {
      expect(mensagemDoQueFaltou(caso.faltou)).toBe(caso.saida);
    }
  );

  // ---------- 15/09/2026: o conjunto ficou vazio ----------
  // O SQL foi rodado em produção e `denuncias_anonimizadas` deixou de ser
  // falha permanente: escreve só nulo, roda como service_role e é
  // idempotente. Mandar procurar o suporte quando tentar de novo resolve
  // seria o defeito espelhado do que existia antes.
  it("nenhum passo é insolúvel hoje, e o vetor concorda", () => {
    expect([...SO_O_SERVIDOR_CONSERTA]).toEqual(vetores.insolucionaveis);
    expect([...SO_O_SERVIDOR_CONSERTA]).toEqual([]);
    expect(repetirResolve(["denuncias_anonimizadas"])).toBe(true);
  });

  // ---------- o mecanismo continua VIVO ----------
  // Com o conjunto vazio, nenhuma entrada exercita o ramo do suporte: um
  // teste que só afirmasse "hoje manda repetir" passaria igual se o `some`
  // tivesse sido apagado por engano. O vetor foi gerado com um passo posto
  // lá dentro justamente para cobrir esse ramo.
  it.each(vetores.comInsoluvel.map((c) => [JSON.stringify(c.faltou), c] as const))(
    "com um passo registrado, %s",
    (_r, caso) => {
      SO_O_SERVIDOR_CONSERTA.add("passo_de_teste");
      try {
        expect(repetirResolve(caso.faltou)).toBe(caso.repetir);
        expect(mensagemDoQueFaltou(caso.faltou)).toBe(caso.mensagem);
      } finally {
        SO_O_SERVIDOR_CONSERTA.delete("passo_de_teste");
      }
    }
  );

  it("o ramo do suporte não manda repetir", () => {
    SO_O_SERVIDOR_CONSERTA.add("passo_de_teste");
    try {
      const frase = mensagemDoQueFaltou(["passo_de_teste"]);
      expect(frase).not.toContain("repita");
      expect(frase).toContain("repetir não vai resolver");
      expect(frase).toContain("suporte");
    } finally {
      SO_O_SERVIDOR_CONSERTA.delete("passo_de_teste");
    }
  });

  it("e o que repetir resolve manda, sim — com o suporte como segunda tentativa", () => {
    const frase = mensagemDoQueFaltou(["storage"]);
    expect(frase).toContain("repita");
    expect(frase.indexOf("repita")).toBeLessThan(frase.indexOf("suporte"));
  });

  // Quem lê "repita" precisa da mesma garantia de quem lê "fale com o
  // suporte": que nada foi destruído pela metade.
  it("os dois caminhos avisam que a conta continua inteira", () => {
    expect(mensagemDoQueFaltou(["storage"])).toMatch(/continua inteira/i);
    SO_O_SERVIDOR_CONSERTA.add("passo_de_teste");
    try {
      expect(mensagemDoQueFaltou(["passo_de_teste"])).toMatch(/continua inteira/i);
    } finally {
      SO_O_SERVIDOR_CONSERTA.delete("passo_de_teste");
    }
  });

  it("toda mensagem começa dizendo que a conta NÃO foi apagada", () => {
    for (const caso of vetores.mensagemDoQueFaltou) {
      expect(caso.saida).toContain("NÃO foi apagada por inteiro");
    }
  });

  it("nada pendente não é mensagem de pendência", () => {
    expect(repetirResolve([])).toBe(false);
    expect(repetirResolve(null)).toBe(false);
  });
});

// ---------- escrever o próprio endereço é uma frase que a pessoa lê ----------
// Um segundo toque é reflexo.
describe("a confirmação digitada", () => {
  it.each(vetores.confirmacao.map((c) => [`${c.digitado} vs ${c.alvo}`, c] as const))(
    "%s",
    (_r, caso) => {
      expect(confirmacaoConfere(caso.digitado, caso.alvo)).toBe(caso.saida);
    }
  );

  it("espaço nas pontas e caixa não castigam quem acertou", () => {
    expect(confirmacaoConfere("  ANA@Exemplo.com  ", "ana@exemplo.com")).toBe(true);
  });

  it("mas o meio não é tolerado — aí já é outro endereço", () => {
    expect(confirmacaoConfere("ana@exemplo .com", "ana@exemplo.com")).toBe(false);
    expect(confirmacaoConfere("ana@exemplo.co", "ana@exemplo.com")).toBe(false);
  });

  it("sem alvo, nada confere — nem o vazio", () => {
    expect(confirmacaoConfere("", null)).toBe(false);
    expect(confirmacaoConfere("", "")).toBe(false);
  });
});

describe("os passos", () => {
  // A senha vem ANTES da confirmação digitada: pedir depois faria a pessoa
  // escrever o endereço inteiro para descobrir que errou a senha.
  it("a senha vem antes de confirmar", () => {
    expect(PASSOS.indexOf("senha")).toBeLessThan(PASSOS.indexOf("confirmar"));
  });

  it("o relatório vem primeiro, e apagar por último", () => {
    expect(PASSOS[0]).toBe("relatorio");
    expect(PASSOS[PASSOS.length - 1]).toBe("apagando");
  });

  it("o backup está no caminho, e não é opcional na ordem", () => {
    expect(PASSOS).toContain("backup");
  });

  it("proximoPasso percorre e para no fim", () => {
    expect(proximoPasso("relatorio")).toBe("backup");
    expect(proximoPasso("senha")).toBe("confirmar");
    expect(proximoPasso("apagando")).toBe(null);
  });
});

// ---------- dizer que apagou quando sobrou coisa é a mentira mais cara ----------
describe("a leitura da resposta", () => {
  it("apagado e faltou vêm como listas, sempre", () => {
    expect(lerResultado({ apagado: ["obras"], faltou: [] })).toEqual({
      apagado: ["obras"],
      faltou: [],
    });
  });

  it("resposta torta não inventa sucesso", () => {
    expect(lerResultado(null)).toEqual({ apagado: [], faltou: [] });
    expect(lerResultado({ apagado: "obras" })).toEqual({ apagado: [], faltou: [] });
  });

  it("só apagou tudo quando nada faltou", () => {
    expect(apagouTudo({ apagado: ["obras"], faltou: [] })).toBe(true);
    expect(apagouTudo({ apagado: ["obras"], faltou: ["storage"] })).toBe(false);
    // Uma resposta vazia não é sucesso silencioso do lado da tela: ela é
    // "nada faltou" porque nada veio, e a tela de cima confere o `apagado`.
    expect(apagouTudo({ apagado: [], faltou: [] })).toBe(true);
  });
});

describe("a chamada da exclusão", () => {
  const cliente = (r: { data?: unknown; error?: unknown } | (() => never)): ClienteDeExclusao => ({
    async invocar() {
      if (typeof r === "function") r();
      const dele = r as { data?: unknown; error?: unknown };
      return { data: dele.data ?? null, error: dele.error ?? null };
    },
  });

  it("sucesso limpo", async () => {
    const r = await apagarConta(cliente({ data: { apagado: ["obras", "auth"], faltou: [] } }));
    expect(r).toEqual({ estado: "apagou", apagado: ["obras", "auth"] });
  });

  it("pendência devolve o que faltou, e não 'erro'", async () => {
    const r = await apagarConta(
      cliente({ data: { apagado: ["obras"], faltou: ["denuncias_anonimizadas"] } })
    );
    expect(r).toEqual({
      estado: "faltou",
      apagado: ["obras"],
      faltou: ["denuncias_anonimizadas"],
    });
  });

  // ---------- função não publicada é estado esperado ----------
  // Um projeto que ainda não recebeu a última publicação tem de dizer o que
  // falta, e não "algo deu errado".
  it.each([
    ["404 no erro", { error: { status: 404 } }],
    ["404 no contexto", { error: { context: { status: 404 } } }],
    ["FunctionsFetchError", { error: { name: "FunctionsFetchError" } }],
  ])("%s vira 'não publicada'", async (_nome, resposta) => {
    expect(await apagarConta(cliente(resposta))).toEqual({ estado: "nao-publicada" });
  });

  it("a exceção lançada também é reconhecida", async () => {
    const quebrado = cliente(() => {
      throw Object.assign(new Error("x"), { status: 404 });
    });
    expect(await apagarConta(quebrado)).toEqual({ estado: "nao-publicada" });
  });

  it("outro erro sai traduzido, e nada é dado como apagado", async () => {
    const r = await apagarConta(cliente({ error: { message: "Failed to fetch" } }));
    expect(r).toEqual({ estado: "erro", mensagem: expect.stringContaining("Sem conexão") });
  });

  it("o nome do estado não publicado é estável", () => {
    expect(EXCLUSAO_NAO_PUBLICADA).toBe("exclusao-nao-publicada");
  });
});

// ---------- a senha separa "é você" de "é quem pegou o celular" ----------
describe("a reautenticação", () => {
  const auth = (erro: unknown = null): ClienteDeAuth & { vezes: number } => {
    const objeto = {
      vezes: 0,
      signInWithPassword: async () => {
        objeto.vezes += 1;
        return { error: erro };
      },
      signUp: async () => ({ error: null }),
      resetPasswordForEmail: async () => ({ error: null }),
      signOut: async () => ({ error: null }),
    };
    return objeto as unknown as ClienteDeAuth & { vezes: number };
  };

  it("senha vazia nem vira requisição", async () => {
    const c = auth();
    expect((await reautenticar(c, "a@b.com", "")).erro).toBe("Digite a sua senha.");
    expect(c.vezes).toBe(0);
  });

  it("senha errada não passa, e sai traduzida", async () => {
    const c = auth({ message: "Invalid login credentials" });
    expect((await reautenticar(c, "a@b.com", "errada")).erro).toBe("E-mail ou senha incorretos.");
  });

  it("senha certa passa", async () => {
    expect((await reautenticar(auth(), "a@b.com", "senha1")).erro).toBe(null);
  });
});

// ---------- apagar é diferente de sair ----------
// Ao sair, a estante e a fila ficam: a conta volta, e a fila é a única cópia
// do que não subiu. Ao apagar, a conta não existe mais.
describe("a faxina da conta apagada", () => {
  it("leva tudo daquela conta", async () => {
    const levadas: string[] = [];
    const faxina: FaxinaDaConta = {
      async tudoDaConta(userId) {
        levadas.push(userId);
      },
    };
    await limparAConta(faxina, "ana");
    expect(levadas).toEqual(["ana"]);
  });

  it("é uma faxina diferente da de sair — o contrato não é o mesmo", () => {
    const daConta: FaxinaDaConta = { async tudoDaConta() {} };
    expect(Object.keys(daConta)).toEqual(["tudoDaConta"]);
  });
});
