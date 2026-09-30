import { describe, it, expect } from "vitest";
import {
  ABAS_SOCIAIS,
  MODAIS,
  PAINEIS_CONFIG,
  SECOES,
  ehPublica,
  escreverRota,
  lerRota,
  normalizar,
} from "./rota";

// ---------- ida e volta ----------
// A garantia que sustenta o hook inteiro: o que o endereço diz e o que a
// loja tem são a MESMA coisa, medida com a mesma régua. Se a ida e a
// volta discordassem em qualquer combinação, o assinante da loja acharia
// que algo mudou a cada aviso e empilharia histórico para sempre.
describe("ida e volta de cada combinação", () => {
  const combinacoes = [];
  for (const secao of SECOES)
    for (const abaSocial of ABAS_SOCIAIS)
      for (const modal of [null, ...MODAIS]) combinacoes.push({ secao, abaSocial, modal });

  it.each(combinacoes)("%o sobrevive à ida e à volta", (rota) => {
    expect(lerRota(escreverRota(rota))).toEqual(normalizar(rota));
  });

  it("são 78 combinações, e todas passaram", () => {
    expect(combinacoes).toHaveLength(SECOES.length * ABAS_SOCIAIS.length * (MODAIS.length + 1));
  });
});

// ---------- a estante é a raiz ----------
// O padrão sai do endereço: quem está na tela de entrada tem de ver `/`,
// e não `/?secao=lib&aba=amigos`.
describe("o que é padrão não aparece no endereço", () => {
  it("a estante não escreve nada", () => {
    expect(escreverRota({ secao: "lib", abaSocial: "amigos", modal: null })).toBe("");
  });

  it("rota vazia também não", () => {
    expect(escreverRota()).toBe("");
  });

  it("a aba padrão do social não aparece", () => {
    expect(escreverRota({ secao: "social", abaSocial: "amigos" })).toBe("?secao=social");
  });

  it("a aba que não é padrão aparece", () => {
    expect(escreverRota({ secao: "social", abaSocial: "trilha" })).toBe("?secao=social&aba=trilha");
  });
});

// ---------- a aba social só existe dentro do social ----------
// Guardá-la fora dele criaria dois endereços para a mesma tela, e voltar
// pelo histórico dispararia um `setAbaSocial` invisível — que fecha a
// conversa aberta de brinde.
describe("a aba social fora do social", () => {
  it("não é escrita na estante", () => {
    expect(escreverRota({ secao: "lib", abaSocial: "trilha" })).toBe("");
  });

  it("não é escrita no perfil", () => {
    expect(escreverRota({ secao: "perfil", abaSocial: "trilha" })).toBe("?secao=perfil");
  });

  it("um `?aba=` colado fora do social é ignorado na leitura", () => {
    expect(lerRota("?secao=perfil&aba=trilha").abaSocial).toBe("amigos");
  });
});

// ---------- saneamento, como o `saneiaView` ----------
describe("valor que veio de fora", () => {
  it("seção que não existe vira a estante", () => {
    expect(lerRota("?secao=kanban").secao).toBe("lib");
    expect(lerRota("?secao=perfilzinho").secao).toBe("lib");
  });

  // ---------- "feed" esteve nos dois lados desta linha ----------
  // Ele foi seção, saiu quando a tela foi desligada por segurança (e
  // caía aqui, na estante, que é degradar e não falhar), e voltou quando
  // o banco fechou o buraco — supabase/feed-desligado.sql. Um
  // `?secao=feed` guardado no meio do caminho volta a levar ao feed
  // sozinho.
  it("`?secao=feed` leva ao feed de novo", () => {
    expect(lerRota("?secao=feed").secao).toBe("feed");
  });

  it("seção ausente vira a estante", () => {
    expect(lerRota("").secao).toBe("lib");
    expect(lerRota(undefined).secao).toBe("lib");
  });

  it("aba social que não existe vira amigos", () => {
    expect(lerRota("?secao=social&aba=grupos").abaSocial).toBe("amigos");
  });

  // Um link de uma versão futura aberto numa versão velha tem de cair na
  // seção que ele pede, sem a camada que ela não conhece.
  it("modal que não existe vira nenhum, e a seção sobrevive", () => {
    const rota = lerRota("?secao=perfil&modal=inventado");
    expect(rota.modal).toBeNull();
    expect(rota.secao).toBe("perfil");
  });

  it("o saneamento também vale na escrita", () => {
    expect(escreverRota({ secao: "kanban", modal: "inventado" })).toBe("");
  });

  // ---------- "post" e "repostar" deixaram de ser nomes de camada ----------
  // As duas telas abriam o compositor de texto livre e o de citar. O feed
  // voltou carregando só leitura (`TIPOS_DO_FEED`, no lib/feed.js), os
  // dois tipos sumiram dele e as portas saíram junto — um endereço que
  // ainda as abrisse deixaria alguém escrever, publicar, e nada apareceria
  // em lugar nenhum.
  it("`?modal=post` e `?modal=repostar` viram endereço sem camada", () => {
    expect(lerRota("?modal=post").modal).toBe(null);
    expect(lerRota("?modal=repostar").modal).toBe(null);
    expect(escreverRota({ modal: "post" })).toBe("");
  });
});

// ---------- as portas públicas ----------
// `?share=` e `?lista=` entram antes da sessão e são o link que alguém
// recebeu. Reescrevê-los seria trocar esse link por um que não leva a
// lugar nenhum.
describe("portas públicas", () => {
  it("reconhece `?share=`", () => {
    expect(ehPublica("?share=abc")).toBe(true);
  });

  it("reconhece `?lista=`", () => {
    expect(ehPublica("?lista=abc")).toBe(true);
  });

  it("um endereço comum não é público", () => {
    expect(ehPublica("?secao=perfil")).toBe(false);
    expect(ehPublica("")).toBe(false);
  });

  // Parâmetro vazio não é porta: `?share=` sem token não abre estante
  // nenhuma, e tratá-lo como pública deixaria o app sem navegação.
  it("`?share=` sem token não conta", () => {
    expect(ehPublica("?share=")).toBe(false);
  });

  it("o token passa intocado pela escrita", () => {
    expect(escreverRota({ secao: "perfil" }, "?share=abc-123")).toBe("?share=abc-123&secao=perfil");
  });

  it("o de lista também", () => {
    expect(escreverRota({ secao: "social" }, "?lista=xyz")).toBe("?lista=xyz&secao=social");
  });
});

// ---------- o que não é nosso passa inteiro ----------
// A divulgação do site traz `?utm_source=`; apagá-lo na primeira troca de
// seção estragaria a medição de quem chegou por onde.
describe("parâmetros de terceiros", () => {
  it("sobrevivem à escrita", () => {
    const query = escreverRota({ secao: "perfil" }, "?utm_source=whatsapp&utm_campaign=lancamento");
    const p = new URLSearchParams(query);
    expect(p.get("utm_source")).toBe("whatsapp");
    expect(p.get("utm_campaign")).toBe("lancamento");
    expect(p.get("secao")).toBe("perfil");
  });

  // Sem o `delete`, cada troca de seção deixaria mais um `secao=` colado
  // e o endereço cresceria sem parar.
  it("as nossas chaves não se acumulam", () => {
    const query = escreverRota({ secao: "social" }, "?secao=perfil&modal=stats");
    expect(query.match(/secao=/g)).toHaveLength(1);
    expect(query).not.toContain("modal=");
  });
});

describe("caracteres que quebrariam a URL", () => {
  it("o token público é codificado, e volta inteiro", () => {
    const query = escreverRota({ secao: "perfil" }, "?share=a%26b");
    expect(new URLSearchParams(query).get("share")).toBe("a&b");
  });
});

// ---------- "Em alta" virou seção, e o endereço acompanhou ----------
// Ela foi aba do social por um dia. Sem entrar em `SECOES`, o `saneia`
// a trocaria por "lib" e a seção funcionaria até alguém recarregar a
// página — o pior tipo de defeito de rota, porque só aparece depois.
describe("a seção Em alta", () => {
  it("sobrevive a um recarregamento", () => {
    expect(lerRota("?secao=alta").secao).toBe("alta");
    expect(escreverRota({ secao: "alta" })).toBe("?secao=alta");
  });

  it("não carrega aba social nenhuma no endereço", () => {
    // `aba` só vale em `social`: escrevê-la aqui sujaria o endereço com
    // um estado que a tela não usa.
    expect(escreverRota({ secao: "alta", abaSocial: "trilha" })).toBe("?secao=alta");
  });

  // O endereço velho não quebra: `alta` saiu de `ABAS_SOCIAIS`, então o
  // `saneia` troca o `aba` por "amigos" e a pessoa cai no Social. É
  // degradar, não falhar — e por isso não há alias para ele.
  it("o endereço antigo `?secao=social&aba=alta` degrada para o Social", () => {
    const rota = lerRota("?secao=social&aba=alta");
    expect(rota.secao).toBe("social");
    expect(rota.abaSocial).toBe("amigos");
  });

  it("`alta` deixou de ser aba", () => {
    expect(ABAS_SOCIAIS).not.toContain("alta");
    expect(SECOES).toContain("alta");
  });
});

// ---------- a subtela de Configurações ----------
// A aba Configurações virou um índice com seis painéis, e cada painel é
// um degrau no histórico: o Voltar do aparelho tem de fechar o painel e
// cair no índice, não sair do Perfil. Para isso ele entra no endereço —
// e entra com as mesmas três regras da aba social: saneado, só dentro
// da seção dele, e sem encostar no que não é nosso.
describe("a subtela de Configurações no endereço", () => {
  it("cada painel sobrevive à ida e à volta", () => {
    for (const config of PAINEIS_CONFIG) {
      const rota = { secao: "perfil", config };
      expect(lerRota(escreverRota(rota))).toEqual(normalizar(rota));
      expect(escreverRota(rota)).toBe(`?secao=perfil&config=${config}`);
    }
  });

  // Um link de uma versão futura, ou um nome que já foi renomeado, cai
  // no índice — que é a tela que sempre existe — e não numa tela vazia.
  it("valor inválido cai no índice, e o Perfil sobrevive", () => {
    const rota = lerRota("?secao=perfil&config=inventado");
    expect(rota.config).toBeNull();
    expect(rota.secao).toBe("perfil");
    expect(escreverRota({ secao: "perfil", config: "inventado" })).toBe("?secao=perfil");
  });

  it("`config` só é escrito com `secao=perfil`", () => {
    expect(escreverRota({ secao: "lib", config: "conta" })).toBe("");
    expect(escreverRota({ secao: "social", config: "conta" })).toBe("?secao=social");
    expect(escreverRota({ secao: "alta", config: "dados" })).toBe("?secao=alta");
  });

  it("e um `?config=` colado fora do perfil é ignorado na leitura", () => {
    expect(lerRota("?config=conta").config).toBeNull();
    expect(lerRota("?secao=social&config=conta").config).toBeNull();
  });

  // As portas públicas são o link que alguém recebeu; o painel passa ao
  // lado dele sem tocá-lo.
  it("o parâmetro não quebra `?share=`", () => {
    const query = escreverRota({ secao: "perfil", config: "privacidade" }, "?share=abc-123");
    const p = new URLSearchParams(query);
    expect(p.get("share")).toBe("abc-123");
    expect(p.get("config")).toBe("privacidade");
    expect(ehPublica(query)).toBe(true);
  });

  it("não se acumula na escrita", () => {
    const query = escreverRota({ secao: "perfil", config: "dados" }, "?secao=perfil&config=conta");
    expect(query.match(/config=/g)).toHaveLength(1);
    expect(new URLSearchParams(query).get("config")).toBe("dados");
  });
});
