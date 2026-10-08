import { describe, it, expect } from "vitest";
import { limparUrl, limparEndereco, limparMigalha, limparEvento, limparTexto } from "./scrub";

// O ?share= é o pior caso da lista, e não é PII: é CAPABILITY. Quem tem
// o link abre a estante inteira sem login. Num log de erro vira uma
// chave de acesso em texto, lida por quem der suporte e guardada em
// retenção fora do nosso controle.
describe("limparUrl: o token de compartilhamento", () => {
  it("apaga o share e mantém o resto do endereço", () => {
    const r = limparUrl("https://app.exemplo/?share=6f1c-abcd-4321&aba=social");
    expect(r).not.toContain("6f1c-abcd-4321");
    expect(r).toContain("aba=social");
    expect(r).toContain("app.exemplo");
  });

  it.each(["lista", "LISTA", "Lista", "%6cista"])(
    "apaga a capability de coleção no parâmetro %s",
    (parametro) => {
      const r = limparEndereco(
        `https://app.exemplo/colecao?${parametro}=token-da-lista&aba=lendo#topo`
      );
      expect(r).not.toContain("token-da-lista");
      expect(r).toContain("aba=lendo");
      expect(r).toContain("#topo");
      expect(r).toContain("/colecao?");
    }
  );

  it("apaga todos os valores repetidos de lista em endereço relativo", () => {
    const r = limparEndereco("/?lista=primeiro-token&lista=segundo-token&secao=lib");
    expect(r).not.toContain("primeiro-token");
    expect(r).not.toContain("segundo-token");
    expect(r).toMatch(/^\/\?/);
    expect(r).toContain("secao=lib");
  });

  it("reconhece o esquema HTTPS em maiúsculas", () => {
    const r = limparEndereco("HTTPS://app.exemplo/?lista=token-maiusculo&secao=lib");
    expect(r).not.toContain("token-maiusculo");
    expect(r).toContain("secao=lib");
  });

  it("apaga tokens de sessão que aparecem em fluxo de recuperação", () => {
    for (const p of ["access_token", "refresh_token", "token", "code", "apikey"]) {
      expect(limparUrl(`https://x/?${p}=segredo123`)).not.toContain("segredo123");
    }
  });

  // O PostgREST põe o filtro na query: ?user_id=eq.<uuid> viaja em toda
  // leitura, e numa migalha vira índice de quem-consultou-o-quê.
  it("apaga os filtros do PostgREST que identificam pessoas", () => {
    const r = limparUrl("https://p.supabase.co/rest/v1/obras?user_id=eq.11111111-2222&select=*");
    expect(r).not.toContain("11111111-2222");
    expect(r).toContain("select=*");
    expect(r).toContain("/rest/v1/obras"); // o caminho ajuda a achar o bug
  });

  it("URL sem nada sensível volta idêntica", () => {
    const u = "https://app.exemplo/estante?aba=lendo";
    expect(limparUrl(u)).toBe(u);
  });

  // roda dentro do beforeSend: uma exceção aqui derruba o envio inteiro
  it("entrada estranha não lança", () => {
    expect(limparUrl(null)).toBeNull();
    expect(limparUrl(undefined)).toBeUndefined();
    expect(limparUrl(123)).toBe(123);
    expect(limparUrl("nem url é")).toBe("nem url é");
  });

  it("URL relativa continua relativa", () => {
    expect(limparEndereco("/estante?user_id=eq.abc")).toMatch(/^\/estante\?/);
  });
});

// O Supabase devolve o token no FRAGMENTO na recuperação de senha. Ele
// nem chega ao servidor — mas chega ao Sentry.
describe("limparEndereco: o fragmento", () => {
  it("apaga token que vem depois do #", () => {
    const r = limparEndereco("https://app/#access_token=abc123&type=recovery");
    expect(r).not.toContain("abc123");
  });

  it("fragmento inocente sobrevive", () => {
    expect(limparEndereco("https://app/#topo")).toContain("#topo");
  });
});

describe("limparMigalha", () => {
  it("limpa a URL da migalha de rede", () => {
    const r = limparMigalha({
      category: "fetch",
      data: { url: "https://p/rest/v1/mensagens?para=eq.uuid-do-amigo" },
    });
    expect(r.data.url).not.toContain("uuid-do-amigo");
  });

  // migalha de clique guarda o texto do elemento: num chat isso é o
  // conteúdo da mensagem
  it("descarta clique e digitação por inteiro", () => {
    expect(limparMigalha({ category: "ui.click", message: "Oi, tudo bem?" })).toBeNull();
    expect(limparMigalha({ category: "ui.input", message: "senha" })).toBeNull();
  });

  it("não muda o objeto original", () => {
    const orig = { category: "fetch", data: { url: "https://p/?share=segredo" } };
    limparMigalha(orig);
    expect(orig.data.url).toContain("segredo");
  });
});

describe("limparEvento", () => {
  const evento = () => ({
    message: "falhou ao abrir https://app/?share=token-secreto",
    request: {
      url: "https://app/?share=token-secreto",
      headers: { Authorization: "Bearer xyz" },
      cookies: "sb-auth=abc",
      data: { texto: "mensagem privada" },
    },
    user: { id: "u1", email: "pessoa@exemplo.com", username: "fulano" },
    breadcrumbs: [
      { category: "fetch", data: { url: "https://p/rest/v1/obras?user_id=eq.uuid" } },
      { category: "ui.click", message: "texto de uma mensagem" },
    ],
    exception: { values: [{ value: "erro em https://app/?share=token-secreto" }] },
  });

  it("tira o share de todos os lugares onde ele aparece", () => {
    const r = limparEvento(evento());
    expect(JSON.stringify(r)).not.toContain("token-secreto");
  });

  it("tira lista do endereço, mensagem, pilha e navegação sem perder URLs benignas", () => {
    const url = "https://app.exemplo/?lista=capability-da-colecao&secao=lib";
    const benigna = "https://app.exemplo/assets/index.js?v=1#linha";
    const original = {
      request: { url },
      message: `Falhou ao abrir ${url}; recurso ${benigna}`,
      exception: { values: [{ value: `Error: ${url}\n    at abrir (${url}:1:2)` }] },
      breadcrumbs: [{ category: "navigation", data: { from: url, to: benigna } }],
    };
    const limpo = limparEvento(original);
    expect(JSON.stringify(limpo)).not.toContain("capability-da-colecao");
    expect(limpo.message).toContain(benigna);
    expect(limpo.breadcrumbs[0].data.to).toBe(benigna);
    expect(limpo.exception.values[0].value).toContain("at abrir");
    expect(original.request.url).toBe(url);
  });

  it("limpa a capability com esquema maiúsculo na mensagem e na pilha", () => {
    const url = "HTTPS://app.exemplo/?lista=token-maiusculo&secao=lib";
    const limpo = limparEvento({
      message: `Erro ao abrir ${url}`,
      exception: { values: [{ value: `Error: falhou\n    at abrir (${url}:1:2)` }] },
    });
    expect(limpo.message).not.toContain("token-maiusculo");
    expect(limpo.exception.values[0].value).not.toContain("token-maiusculo");
    expect(limpo.exception.values[0].value).toContain("at abrir");
  });

  it("joga fora cabeçalho, cookie e corpo do request", () => {
    const r = limparEvento(evento());
    expect(r.request.headers).toBeUndefined();
    expect(r.request.cookies).toBeUndefined();
    expect(r.request.data).toBeUndefined();
  });

  // só o id importa, para agrupar "quantas pessoas viram este erro"
  it("mantém só o id do usuário", () => {
    const r = limparEvento(evento());
    expect(r.user).toEqual({ id: "u1" });
  });

  it("limpa migalhas e descarta as de clique", () => {
    const r = limparEvento(evento());
    expect(r.breadcrumbs).toHaveLength(1);
    expect(JSON.stringify(r.breadcrumbs)).not.toContain("uuid");
  });

  it("aceita o formato { values: [...] } de migalhas", () => {
    const r = limparEvento({ breadcrumbs: { values: [{ category: "ui.click", message: "x" }] } });
    expect(r.breadcrumbs.values).toEqual([]);
  });

  it("evento vazio ou nulo não estoura", () => {
    expect(limparEvento(null)).toBeNull();
    expect(limparEvento({})).toEqual({});
  });
});

describe("limparTexto", () => {
  it("apaga e-mail solto, que aparece em erro de autenticação", () => {
    expect(limparTexto("login falhou para pessoa@exemplo.com")).not.toContain("pessoa@exemplo.com");
  });

  it("limpa URL no meio do texto", () => {
    expect(limparTexto("erro ao buscar https://app/?share=abc def")).not.toContain("abc");
  });

  it("texto comum passa inteiro", () => {
    expect(limparTexto("Cannot read properties of undefined")).toBe(
      "Cannot read properties of undefined"
    );
  });
});
