import {
  censurar,
  encontrarEmIdentidade,
  encontrarPalavrao,
  recusaDeIdentidade,
} from "@/nucleo/auth/identidade";
import { mensagemDeAuth } from "@/nucleo/auth/mensagens";
import { DICA_SENHA, MINIMO_SENHA, problemaNaSenha } from "@/nucleo/auth/senha";
import vetores from "@/nucleo/vetores/auth.json";

describe("a regra da senha bate com a web", () => {
  it("o mínimo e a dica são os mesmos", () => {
    expect({ MINIMO_SENHA, DICA_SENHA }).toEqual({
      MINIMO_SENHA: vetores.senha.MINIMO_SENHA,
      DICA_SENHA: vetores.senha.DICA_SENHA,
    });
  });

  it.each(vetores.senha.casos.map((c) => [JSON.stringify(c.entrada), c] as const))(
    "problemaNaSenha(%s)",
    (_r, caso) => {
      expect(problemaNaSenha(caso.entrada)).toBe(caso.saida);
    }
  );

  // ---------- a-z e 0-9, e não \p{L} e \p{N} ----------
  // O preset "Letters and digits" do GoTrue é uma lista LITERAL, e letra
  // acentuada não está nela. Um `\p{L}` aceitaria "áéíóú1" como tendo letra,
  // o servidor recusaria assim mesmo, e a pessoa ficaria olhando para uma
  // tela que disse que estava tudo certo.
  it("senha só com acento e número é recusada AQUI, antes de ir ao servidor", () => {
    expect(problemaNaSenha("áéíóú1")).toContain("uma letra");
  });

  it("mas o acento não é proibido — senhã1 passa, porque tem s, n e h", () => {
    expect(problemaNaSenha("senhã1")).toBe(null);
  });

  it("a ordem é tamanho, letra, número — um problema por vez", () => {
    expect(problemaNaSenha("ab")).toContain("caracteres");
    expect(problemaNaSenha("abcdef")).toContain("número");
    expect(problemaNaSenha("123456")).toContain("letra");
  });
});

describe("a tradução do erro de Auth bate com a web", () => {
  it.each(vetores.mensagemDeAuth.map((c) => [c.nome, c] as const))("%s", (_r, caso) => {
    expect(mensagemDeAuth(caso.erro)).toBe(caso.saida);
  });

  // ---------- as duas chegam com o mesmo código ----------
  // 'weak_password' cobre "curta" e "vazada". Adivinhar pela frase em inglês
  // quebraria no dia em que ela mudasse; a lista de motivos é o sinal
  // preciso.
  it("senha vazada e senha curta são ditas diferente", () => {
    const vazada = mensagemDeAuth({ message: "x", reasons: ["pwned"] });
    const curta = mensagemDeAuth({ message: "x", reasons: ["length"] });
    expect(vazada).not.toBe(curta);
    expect(vazada).toContain("vazamentos");
    expect(vazada).toContain("o tamanho não é o problema");
  });

  // ---------- nada é engolido ----------
  // Uma frase genérica bonitinha esconderia justamente o caso raro, que é
  // quando a mensagem de verdade importa.
  it("erro desconhecido volta com a mensagem original", () => {
    expect(mensagemDeAuth({ message: "Algo bem específico que ninguém previu" })).toBe(
      "Algo bem específico que ninguém previu"
    );
  });

  it("o número de segundos do servidor é repassado, e não trocado por 'um pouco'", () => {
    expect(
      mensagemDeAuth({
        message: "For security purposes, you can only request this after 47 seconds.",
      })
    ).toBe("Espere 47 segundos antes de tentar de novo.");
  });

  it.each(vetores.mensagemComPadrao.map((c) => [c.nome, c] as const))("%s", (_r, caso) => {
    expect(mensagemDeAuth(caso.erro, caso.padrao)).toBe(caso.saida);
  });

  it("nenhuma frase traduzida sai em inglês", () => {
    const emIngles = vetores.mensagemDeAuth
      .filter((c) => c.nome !== "desconhecido volta como veio" && c.nome !== "texto solto")
      .filter((c) => /password|email|invalid|rate limit|fetch/i.test(c.saida));
    expect(emIngles).toEqual([]);
  });
});

// ---------- nome e @nick aparecem para estranhos ----------
describe("a moderação de identidade bate com a web", () => {
  it("a lista de raízes veio inteira", () => {
    expect(vetores.moderacao.raizes).toHaveLength(vetores.moderacao.quantasRaizes);
    expect(vetores.moderacao.quantasRaizes).toBeGreaterThanOrEqual(20);
  });

  // O filtro do texto livre (a resenha): a web responde, o porte confere.
  it.each(vetores.moderacao.palavrao.map((c) => [JSON.stringify(c.entrada), c] as const))(
    "palavrão em texto livre: %s",
    (_nome, caso) => {
      expect(encontrarPalavrao(caso.entrada)).toBe(caso.encontrado);
      expect(censurar(caso.encontrado)).toBe(caso.censurado);
    }
  );

  it.each(vetores.moderacao.identidade.map((c) => [JSON.stringify(c.entrada), c] as const))(
    "identidade %s",
    (_r, caso) => {
      expect(encontrarEmIdentidade(caso.entrada)).toBe(caso.encontrado);
      expect(recusaDeIdentidade("O nome", caso.entrada)).toBe(caso.recusa);
    }
  );

  // A fronteira de palavra é buraco num campo de identidade: ninguém escreve
  // "eu odeio merda" num @nick.
  it("palavrão colado é pego", () => {
    expect(encontrarEmIdentidade("euodeiomerda")).toBe("merda");
  });

  // E sem fronteira, algumas raízes colidiriam com palavra comum.
  it.each(["computador", "deputado", "reputacao", "disputa", "enviado", "aviador", "cuscuz"])(
    "%s não é palavrão",
    (palavra) => {
      expect(encontrarEmIdentidade(palavra)).toBe(null);
    }
  );

  it("o acento não escapa da busca", () => {
    expect(encontrarEmIdentidade("MÉRDA")).toBe("merda");
  });

  it("a frase censurada guarda a primeira e a última letra", () => {
    expect(censurar("merda")).toBe("m***a");
    expect(censurar("ab")).toBe("**");
    expect(censurar("")).toBe("");
  });

  it("a recusa diz QUAL campo — um @nick não é 'um texto'", () => {
    expect(recusaDeIdentidade("O @nick", "euodeiomerda")).toContain("O @nick");
  });
});
