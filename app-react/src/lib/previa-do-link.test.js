import { describe, it, expect } from "vitest";
import { montarPrevia, lerResposta } from "../../functions/previa";

// ---------- o cartão do link compartilhado ----------
// Quem lê essas metas é um SERVIDOR (o do WhatsApp, o do Discord), não um
// navegador: ele não roda JavaScript, então o cartão sai da Function da
// Cloudflare, antes do HTML. Aqui fica a parte que tem decisão dentro; o
// encanamento (HTMLRewriter, fetch) só existe na borda.

describe("o texto do cartão", () => {
  it("põe o nome de quem é a estante", () => {
    const p = montarPrevia({ dono: "Pietro", obras: 39, lendo: 12 });
    expect(p.titulo).toBe("A estante do Pietro 📚");
    expect(p.descricao).toBe("39 obras · 12 em leitura agora. Veja a estante completa no Estanty.");
  });

  // "Leitor" é o que o banco devolve quando a conta não tem
  // `display_name`. Escrever "A estante do Leitor" seria pior que não
  // personalizar.
  it("sem nome cadastrado, não inventa um dono", () => {
    const p = montarPrevia({ dono: "Leitor", obras: 5, lendo: 1 });
    expect(p.titulo).toBe("Uma estante no Estanty 📚");
  });

  it("no singular, não diz '1 obras'", () => {
    const p = montarPrevia({ dono: "Ana", obras: 1, lendo: 1 });
    expect(p.descricao).toContain("1 obra ·");
    expect(p.descricao).not.toContain("1 obras");
  });

  // Ninguém está lendo nada agora: a segunda metade da frase sai em vez
  // de virar "0 em leitura agora", que é um motivo para não clicar.
  it("sem nada em leitura, some a segunda contagem", () => {
    const p = montarPrevia({ dono: "Ana", obras: 8, lendo: 0 });
    expect(p.descricao).toBe("8 obras. Veja a estante completa no Estanty.");
  });

  // ---------- estante vazia não vira cartão ----------
  // "0 obras" é um convite para não clicar. Devolver `null` faz a Function
  // deixar a prévia genérica de pé.
  it("estante vazia devolve null", () => {
    expect(montarPrevia({ dono: "Ana", obras: 0, lendo: 0 })).toBeNull();
  });

  // ---------- o que NÃO pode estar no cartão ----------
  // Os títulos das obras. A função do banco nem os devolve — este teste
  // guarda o contrato do lado de cá: se alguém um dia passar a lista para
  // cá, ela não pode acabar no texto.
  it("não escreve nada além do nome e das contagens", () => {
    const p = montarPrevia({
      dono: "Pietro",
      obras: 39,
      lendo: 12,
      // campos que não deveriam nem chegar aqui
      titulos: ["Berserk", "Oyasumi Punpun"],
      notes: "parei aqui porque enjoei",
    });
    const texto = `${p.titulo} ${p.descricao}`;
    expect(texto).not.toContain("Berserk");
    expect(texto).not.toContain("enjoei");
  });
});

// ---------- a resposta do banco ----------
// Sem linha nenhuma significa token errado, estante desligada ou perfil
// que não existe — e as três dão no mesmo: prévia genérica.
describe("ler a resposta do PostgREST", () => {
  it("array com uma linha vira cartão", () => {
    expect(lerResposta([{ dono: "Pietro", obras: 39, lendo: 12 }]).titulo).toBe(
      "A estante do Pietro 📚"
    );
  });

  it("array vazio não vira cartão", () => {
    expect(lerResposta([])).toBeNull();
  });

  it("estante desligada chega como array vazio, e não quebra", () => {
    expect(lerResposta([])).toBeNull();
    expect(lerResposta(null)).toBeNull();
    expect(lerResposta(undefined)).toBeNull();
  });

  // O PostgREST devolve `{"code":"42883","message":...}` quando a função
  // não existe — que é o estado do banco ANTES de o SQL ser rodado. Ele
  // não pode virar um cartão com "undefined obras".
  it("erro do banco não vira cartão", () => {
    expect(lerResposta({ code: "42883", message: "function does not exist" })).toBeNull();
  });

  it("linha sem os números não vira cartão", () => {
    expect(lerResposta([{ dono: "Pietro" }])).toBeNull();
  });

  // ---------- bigint pode chegar como string ----------
  // As contagens vêm de `count()`, que é `bigint`, e o PostgREST
  // serializa bigint como string em algumas configurações. Recusar o que
  // não fosse `typeof "number"` transformaria uma diferença de
  // configuração do servidor em prévia genérica para todo mundo — em
  // silêncio, que é o pior jeito de quebrar.
  it("contagem como string funciona igual", () => {
    const p = lerResposta([{ dono: "Pietro", obras: "39", lendo: "12" }]);
    expect(p.descricao).toBe("39 obras · 12 em leitura agora. Veja a estante completa no Estanty.");
  });

  it("contagem que não é número nenhum vira null", () => {
    expect(lerResposta([{ dono: "Pietro", obras: "muitas", lendo: "3" }])).toBeNull();
  });

  // Metade estragada não joga fora a outra metade: sem o `lendo` a frase
  // continua de pé com o que dá para afirmar.
  it("só o `lendo` ilegível ainda dá cartão, sem a segunda contagem", () => {
    // `"?"` dá NaN de verdade — `Number(null)` daria 0, que é outro caso.
    const p = lerResposta([{ dono: "Pietro", obras: 39, lendo: "?" }]);
    expect(p.descricao).toBe("39 obras. Veja a estante completa no Estanty.");
  });
});
