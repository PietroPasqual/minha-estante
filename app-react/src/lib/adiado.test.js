import { describe, it, expect, vi } from "vitest";
import { adiar } from "./adiado";

// ---------- o defeito que este arquivo guarda ----------
// Aba aberta desde antes do deploy: o `import()` de um modal pede um
// arquivo cujo nome o deploy renomeou, a hospedagem devolve o
// `index.html` no lugar, e o modal não abre. É invisível para todo teste
// que roda com o grafo de módulos já resolvido — inclusive para os deste
// repositório — porque lá o pedaço nunca vem da rede.
//
// Então o que se testa aqui é a DECISÃO: quantas vezes tentar, e quando
// desistir e recarregar.

// Uma sessão de mentira, para não depender do sessionStorage do ambiente
// nem deixar marca de um teste no outro.
const sessaoFalsa = () => {
  const dados = new Map();
  return {
    getItem: (k) => dados.get(k) ?? null,
    setItem: (k, v) => dados.set(k, v),
  };
};

// A sessão que estoura ao ser lida: é o que acontece com armazenamento
// bloqueado, e já mordeu no salva-vidas do index.html.
const sessaoBloqueada = () => ({
  getItem: () => {
    throw new Error("armazenamento bloqueado");
  },
  setItem: () => {
    throw new Error("armazenamento bloqueado");
  },
});

const opcoes = (extra = {}) => ({ espera: 0, sessao: sessaoFalsa(), ...extra });

describe("o pedaço que carrega de primeira", () => {
  it("não tenta de novo nem recarrega", async () => {
    const carregar = vi.fn(async () => ({ default: "modal" }));
    const recarregar = vi.fn();

    await expect(adiar(carregar, opcoes({ recarregar }))).resolves.toEqual({ default: "modal" });
    expect(carregar).toHaveBeenCalledTimes(1);
    expect(recarregar).not.toHaveBeenCalled();
  });
});

describe("uma falha é rede piscando", () => {
  // A cura da rede é paciência. Recarregar aqui seria trocar um tropeço
  // invisível por uma tela branca.
  it("tenta de novo e devolve o módulo, sem recarregar", async () => {
    const carregar = vi
      .fn()
      .mockRejectedValueOnce(new Error("Failed to fetch dynamically imported module"))
      .mockResolvedValueOnce({ default: "modal" });
    const recarregar = vi.fn();

    await expect(adiar(carregar, opcoes({ recarregar }))).resolves.toEqual({ default: "modal" });
    expect(carregar).toHaveBeenCalledTimes(2);
    expect(recarregar).not.toHaveBeenCalled();
  });
});

describe("duas falhas é o index.html velho", () => {
  it("recarrega, e não deixa a promessa rejeitar antes disso", async () => {
    const carregar = vi.fn().mockRejectedValue(new Error("404"));
    const recarregar = vi.fn();

    let assentou = false;
    adiar(carregar, opcoes({ recarregar })).then(
      () => (assentou = true),
      () => (assentou = true)
    );
    // Duas rodadas de microtarefa mais o `espera: 0` do meio.
    await new Promise((r) => setTimeout(r, 5));

    expect(carregar).toHaveBeenCalledTimes(2);
    expect(recarregar).toHaveBeenCalledTimes(1);
    // A tela de erro piscando no instante antes da recarga é ruído: a
    // pessoa veria um erro por um defeito que já está sendo curado.
    expect(assentou, "a promessa assentou em vez de esperar a recarga").toBe(false);
  });
});

describe("a segunda vez na mesma sessão não recarrega", () => {
  // Se a causa NÃO for o pedaço velho, recarregar não resolve — e sem
  // esta trava seriam recargas em laço, na cara de quem já está sem
  // conseguir abrir a tela.
  it("com a marca já posta, deixa o erro original subir", async () => {
    const sessao = sessaoFalsa();
    const recarregar = vi.fn();
    const carregar = vi.fn().mockRejectedValue(new Error("404"));

    // primeira camada: recarrega
    adiar(carregar, opcoes({ sessao, recarregar }));
    await new Promise((r) => setTimeout(r, 5));
    expect(recarregar).toHaveBeenCalledTimes(1);

    // segunda: a marca já está lá
    const erro = new Error("continua 404");
    const outra = vi.fn().mockRejectedValue(erro);
    await expect(adiar(outra, opcoes({ sessao, recarregar }))).rejects.toThrow("continua 404");
    expect(recarregar, "recarregou de novo na mesma sessão").toHaveBeenCalledTimes(1);
  });

  it("armazenamento bloqueado conta como já tentado", async () => {
    const recarregar = vi.fn();
    const carregar = vi.fn().mockRejectedValue(new Error("404"));

    await expect(
      adiar(carregar, opcoes({ sessao: sessaoBloqueada(), recarregar }))
    ).rejects.toThrow("404");
    expect(recarregar, "recarregou sem conseguir marcar a sessão").not.toHaveBeenCalled();
  });
});
