import {
  REDIGIDO,
  definirSaida,
  redigir,
  redigirTexto,
  registrar,
  type Nivel,
} from "@/seguranca/logger";

const JWT_DE_MENTIRA =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dBjftJeZ4CVPmB92K27uhbUJU1p1r_wW1gFWFOEjXk";

describe("redigirTexto", () => {
  it("apaga um JWT solto no meio da frase", () => {
    const saida = redigirTexto(`falhou com ${JWT_DE_MENTIRA} no cabeçalho`);
    expect(saida).not.toContain("eyJ");
    expect(saida).toContain(REDIGIDO);
  });

  it("apaga o cabeçalho Bearer inteiro", () => {
    expect(redigirTexto("authorization: Bearer abc.def_ghi-jkl=")).not.toContain("abc.def");
  });

  it("apaga e-mail", () => {
    expect(redigirTexto("conta de pietro@exemplo.com.br")).not.toContain("@exemplo");
  });

  it("não mexe no que é inofensivo", () => {
    expect(redigirTexto("capítulo 112 de 179")).toBe("capítulo 112 de 179");
  });

  // ---------- o token da estante pública é credencial (ADR 0036) ----------
  it("apaga o token do `?share=` e do `?lista=`, e guarda o endereço", () => {
    const token = "0f8e7d6c-5b4a-4321-9876-0123456789ab";
    expect(redigirTexto(`abrindo https://estanty.com.br/?share=${token} agora`)).toBe(
      `abrindo https://estanty.com.br/?share=${REDIGIDO} agora`
    );
    expect(redigirTexto(`https://estanty.com.br/?utm=x&lista=${token}#topo`)).toBe(
      `https://estanty.com.br/?utm=x&lista=${REDIGIDO}#topo`
    );
    expect(redigirTexto(`?SHARE=${token}&b=1`)).toBe(`?SHARE=${REDIGIDO}&b=1`);
    // a palavra sozinha, sem `=`, não é token
    expect(redigirTexto("compartilhar o link (share)")).toBe("compartilhar o link (share)");
  });
});

describe("redigir", () => {
  it("apaga o valor de toda chave proibida, sem olhar o conteúdo", () => {
    const saida = redigir({
      access_token: "qualquer coisa",
      senha: "1234",
      email: "a@b.co",
      mensagem: "texto privado de alguém",
      anotacao: "nota privada",
      notes: "a anotação como viaja na fila",
      notes_publica: true,
      texto: "a anotação como desce de obras_notas",
      resenha: "a resenha",
      share_id: "0f8e7d6c-5b4a-4321-9876-0123456789ab",
      shareId: "0f8e7d6c-5b4a-4321-9876-0123456789ab",
      capitulo: 112,
    }) as Record<string, unknown>;

    expect(saida.access_token).toBe(REDIGIDO);
    expect(saida.senha).toBe(REDIGIDO);
    expect(saida.email).toBe(REDIGIDO);
    expect(saida.mensagem).toBe(REDIGIDO);
    expect(saida.anotacao).toBe(REDIGIDO);
    expect(saida.notes).toBe(REDIGIDO);
    expect(saida.notes_publica).toBe(REDIGIDO);
    expect(saida.texto).toBe(REDIGIDO);
    expect(saida.resenha).toBe(REDIGIDO);
    expect(saida.share_id).toBe(REDIGIDO);
    expect(saida.shareId).toBe(REDIGIDO);
    expect(saida.capitulo).toBe(112);
  });

  it("desce em objeto aninhado e em lista", () => {
    const saida = redigir({
      usuarios: [{ nome: "Ana", email: "ana@exemplo.com" }],
      dentro: { fundo: { jwt: JWT_DE_MENTIRA } },
    }) as { usuarios: { nome: string; email: string }[]; dentro: { fundo: { jwt: string } } };

    expect(saida.usuarios[0]?.nome).toBe("Ana");
    expect(saida.usuarios[0]?.email).toBe(REDIGIDO);
    expect(saida.dentro.fundo.jwt).toBe(REDIGIDO);
  });

  it("guarda o nome e a mensagem de um Error, já redigida", () => {
    const saida = redigir(new Error(`falhou para joao@exemplo.com`)) as {
      nome: string;
      mensagem: string;
    };
    expect(saida.nome).toBe("Error");
    expect(saida.mensagem).not.toContain("@exemplo");
  });

  it("corta recursão profunda em vez de estourar a pilha", () => {
    const raiz: Record<string, unknown> = {};
    let atual = raiz;
    for (let i = 0; i < 40; i += 1) {
      const proximo: Record<string, unknown> = {};
      atual.dentro = proximo;
      atual = proximo;
    }
    expect(() => redigir(raiz)).not.toThrow();
  });

  it("não acha chave proibida onde não há: `notificacao` não é `nota_privada`", () => {
    const saida = redigir({ contagem_de_obras: 886 }) as Record<string, unknown>;
    expect(saida.contagem_de_obras).toBe(886);
  });
});

describe("registrar", () => {
  it("redige a mensagem e os dados antes de chegar na saída", () => {
    const vistos: { nivel: Nivel; mensagem: string; dados?: unknown }[] = [];
    definirSaida((nivel, mensagem, dados) => vistos.push({ nivel, mensagem, dados }));

    registrar.erro(`sessão de joao@exemplo.com expirou`, { access_token: JWT_DE_MENTIRA });

    expect(vistos).toHaveLength(1);
    expect(vistos[0]?.nivel).toBe("erro");
    expect(vistos[0]?.mensagem).not.toContain("@exemplo");
    expect((vistos[0]?.dados as Record<string, unknown>).access_token).toBe(REDIGIDO);
  });

  it("não inventa um segundo argumento quando não houve dados", () => {
    const vistos: unknown[][] = [];
    definirSaida((...args) => vistos.push(args));
    registrar.info("subiu");
    expect(vistos[0]).toHaveLength(2);
  });
});
