import {
  LIMITE_DE_BYTES,
  VARREDURA_MAXIMA,
  bytesDe,
  criarCofre,
  partir,
  type CofreNativo,
} from "@/seguranca/cofre";
import { CHAVE_DA_MARCA, conferirInstalacao } from "@/seguranca/instalacao";

function cofreDeMentira(): CofreNativo & { dados: Map<string, string>; maiorGravado: number } {
  const dados = new Map<string, string>();
  const falso = {
    dados,
    maiorGravado: 0,
    async getItemAsync(chave: string) {
      return dados.has(chave) ? (dados.get(chave) as string) : null;
    },
    async setItemAsync(chave: string, valor: string) {
      falso.maiorGravado = Math.max(falso.maiorGravado, bytesDe(valor));
      dados.set(chave, valor);
    },
    async deleteItemAsync(chave: string) {
      dados.delete(chave);
    },
  };
  return falso;
}

describe("bytesDe", () => {
  it("conta ASCII como um byte", () => {
    expect(bytesDe("abc")).toBe(3);
  });

  it("conta acento como dois", () => {
    expect(bytesDe("á")).toBe(2);
  });

  it("conta um emoji como quatro, e não como dois caracteres", () => {
    expect("📚".length).toBe(2);
    expect(bytesDe("📚")).toBe(4);
  });
});

describe("partir", () => {
  it("devolve um pedaço só quando cabe", () => {
    expect(partir("abc", 10)).toEqual(["abc"]);
  });

  it("nenhum pedaço passa do limite EM BYTES", () => {
    const texto = "ação".repeat(200);
    for (const pedaco of partir(texto, 16)) {
      expect(bytesDe(pedaco)).toBeLessThanOrEqual(16);
    }
  });

  it("nunca corta um par substituto ao meio", () => {
    const pedacos = partir("📚📚📚📚", 6);
    for (const pedaco of pedacos) {
      expect(pedaco).not.toMatch(/[\uD800-\uDBFF]$/);
      expect(pedaco).not.toMatch(/^[\uDC00-\uDFFF]/);
    }
    expect(pedacos.join("")).toBe("📚📚📚📚");
  });

  it("juntar os pedaços devolve o original, byte a byte", () => {
    const texto = JSON.stringify({ nick: "leitor_de_mangá", emoji: "📚", jwt: "x".repeat(3000) });
    expect(partir(texto, 100).join("")).toBe(texto);
  });

  it("texto vazio não vira pedaço nenhum", () => {
    expect(partir("", 10)).toEqual([]);
  });

  it("recusa limite que não cabe nem um caractere", () => {
    expect(() => partir("a", 2)).toThrow();
  });
});

describe("o cofre partido", () => {
  const sessao = JSON.stringify({
    access_token: "a".repeat(1200),
    refresh_token: "r".repeat(60),
    user: { id: "u1", nome: "João Ação 📚", bio: "leio mangá" },
  });

  it("grava e lê de volta exatamente o que entrou", async () => {
    const nativo = cofreDeMentira();
    const cofre = criarCofre(nativo);
    await cofre.gravar("estanty.sessao", sessao);
    expect(await cofre.ler("estanty.sessao")).toBe(sessao);
  });

  it("nenhum valor gravado passa do limite do SecureStore", async () => {
    const nativo = cofreDeMentira();
    await criarCofre(nativo).gravar("estanty.sessao", sessao);
    expect(nativo.maiorGravado).toBeLessThanOrEqual(LIMITE_DE_BYTES);
  });

  it("sessão ausente é null, não erro", async () => {
    expect(await criarCofre(cofreDeMentira()).ler("estanty.sessao")).toBe(null);
  });

  it("regravar menor não deixa pedaço velho para trás", async () => {
    const nativo = cofreDeMentira();
    const cofre = criarCofre(nativo, 20);
    await cofre.gravar("k", "x".repeat(200));
    const depoisDoGrande = nativo.dados.size;
    await cofre.gravar("k", "curta");
    expect(nativo.dados.size).toBeLessThan(depoisDoGrande);
    expect(await cofre.ler("k")).toBe("curta");
  });

  it("pedaço faltando devolve null e limpa o resto — meia sessão é pior que nenhuma", async () => {
    const nativo = cofreDeMentira();
    const cofre = criarCofre(nativo, 20);
    await cofre.gravar("k", "x".repeat(200));
    nativo.dados.delete("k.3");
    expect(await cofre.ler("k")).toBe(null);
    expect(nativo.dados.size).toBe(0);
  });

  it("contagem estragada devolve null e limpa", async () => {
    const nativo = cofreDeMentira();
    const cofre = criarCofre(nativo, 20);
    await cofre.gravar("k", "x".repeat(200));
    nativo.dados.set("k.n", "nao-e-numero");
    expect(await cofre.ler("k")).toBe(null);
    expect(nativo.dados.size).toBe(0);
  });

  it("apagar tira tudo, contagem inclusive", async () => {
    const nativo = cofreDeMentira();
    const cofre = criarCofre(nativo, 20);
    await cofre.gravar("k", "x".repeat(200));
    await cofre.apagar("k");
    expect(nativo.dados.size).toBe(0);
  });
});

describe("a reinstalação no iOS", () => {
  const marcaDeMentira = () => {
    let valor: string | null = null;
    return {
      async ler() {
        return valor;
      },
      async gravar(novo: string) {
        valor = novo;
      },
      get atual() {
        return valor;
      },
    };
  };

  it("primeira abertura com o keystore sujo limpa a sessão herdada", async () => {
    const nativo = cofreDeMentira();
    const cofre = criarCofre(nativo);
    await cofre.gravar("estanty.sessao", "sessao-de-antes-da-desinstalacao");

    const marca = marcaDeMentira();
    const r = await conferirInstalacao(marca, cofre, ["estanty.sessao"], () => "id-novo");

    expect(r.limpou).toBe(true);
    expect(await cofre.ler("estanty.sessao")).toBe(null);
    expect(marca.atual).toBe("id-novo");
  });

  it("abertura normal não apaga nada", async () => {
    const nativo = cofreDeMentira();
    const cofre = criarCofre(nativo);
    await cofre.gravar("estanty.sessao", "sessao-viva");

    const marca = marcaDeMentira();
    await marca.gravar("id-de-antes");
    const r = await conferirInstalacao(marca, cofre, ["estanty.sessao"], () => "nao-deve-usar");

    expect(r.limpou).toBe(false);
    expect(r.instalacaoId).toBe("id-de-antes");
    expect(await cofre.ler("estanty.sessao")).toBe("sessao-viva");
  });

  it("instalação nova e keystore limpo não reporta limpeza", async () => {
    const cofre = criarCofre(cofreDeMentira());
    const r = await conferirInstalacao(marcaDeMentira(), cofre, ["estanty.sessao"], () => "id");
    expect(r.limpou).toBe(false);
    expect(r.instalacaoId).toBe("id");
  });

  it("a marca mora onde a desinstalação alcança, e o nome diz isso", () => {
    expect(CHAVE_DA_MARCA).toBe("estanty.instalacao");
  });
});

// ---------- o que a contagem estragada custava ----------
// Primeira versão do `apagar`: com a contagem ilegível, `Number(...)` dava
// NaN, o laço não rodava, e SÓ a contagem saía. Os pedaços ficavam no
// keystore para sempre — invisíveis, porque sem a contagem ninguém os lê.
// Achado pelo teste "contagem estragada devolve null e limpa", que estava
// olhando exatamente para isso.
describe("a varredura de segurança", () => {
  it("limpa mesmo sem saber quantos pedaços havia", async () => {
    const nativo = cofreDeMentira();
    const cofre = criarCofre(nativo, 20);
    await cofre.gravar("k", "x".repeat(200));
    const quantos = nativo.dados.size;
    expect(quantos).toBeGreaterThan(5);

    nativo.dados.delete("k.n");
    await cofre.apagar("k");
    expect(nativo.dados.size).toBe(0);
  });

  it("a varredura tem teto, para não virar laço sem fim", () => {
    expect(VARREDURA_MAXIMA).toBeGreaterThan(8);
    expect(VARREDURA_MAXIMA).toBeLessThanOrEqual(256);
  });

  it("o caminho normal NÃO varre — ele usa a contagem", async () => {
    const nativo = cofreDeMentira();
    let apagados = 0;
    const espiao = {
      ...nativo,
      async deleteItemAsync(chave: string) {
        apagados += 1;
        await nativo.deleteItemAsync(chave);
      },
    };
    const cofre = criarCofre(espiao, 20);
    await cofre.gravar("k", "x".repeat(200));
    apagados = 0;
    await cofre.apagar("k");
    expect(apagados).toBeLessThan(VARREDURA_MAXIMA);
  });
});
