import { describe, it, expect } from "vitest";
import { linkValido, temApoio } from "./apoio";

// ---------- o link externo precisa ser link ----------
// Ele vira um botão que a pessoa toca para ir pagar. Um valor mal colado
// viraria um botão que não leva a lugar nenhum — e um `http://` sem `s`
// mandaria alguém digitar dado de pagamento numa página sem cadeado.
describe("o link de apoio", () => {
  it("aceita https", () => {
    expect(linkValido("https://ko-fi.com/fulano")).toBe(true);
    expect(linkValido("https://apoia.se/estanty")).toBe(true);
  });

  it("recusa http sem cadeado", () => {
    expect(linkValido("http://ko-fi.com/fulano")).toBe(false);
  });

  it("recusa texto que não é endereço", () => {
    expect(linkValido("ko-fi.com/fulano")).toBe(false);
    expect(linkValido("meu pix é 123")).toBe(false);
    expect(linkValido("")).toBe(false);
  });

  // Um `https://` sozinho passaria numa checagem que só olhasse o começo.
  it("recusa o esquema sem endereço nenhum", () => {
    expect(linkValido("https://")).toBe(false);
  });

  // `javascript:` num `href` executa código ao toque. Não é o caso de uso
  // aqui, mas é o motivo de a checagem exigir https em vez de só recusar
  // o que parece errado.
  it("recusa esquema perigoso", () => {
    expect(linkValido("javascript:alert(1)")).toBe(false);
  });

  it("recusa espaço no meio, que denuncia valor colado errado", () => {
    expect(linkValido("https://ko-fi.com/ fulano")).toBe(false);
  });
});

// ---------- quando o cartão existe ----------
// Sem configuração ele não aparece — que é o estado de quem clonar o
// repositório, e é o único estado seguro: um cartão "Apoiar" com a chave
// vazia faria alguém copiar um texto que não é chave nenhuma.
describe("quando há apoio para mostrar", () => {
  it("só a chave Pix basta", () => {
    expect(temApoio("estanty@exemplo.com", "")).toBe(true);
  });

  it("só o link basta", () => {
    expect(temApoio("", "https://ko-fi.com/fulano")).toBe(true);
  });

  it("os dois vazios, não há o que mostrar", () => {
    expect(temApoio("", "")).toBe(false);
  });

  // Link inválido não conta como configuração: senão o cartão apareceria
  // com um botão que não leva a lugar nenhum.
  it("link mal colado não conta", () => {
    expect(temApoio("", "ko-fi.com/fulano")).toBe(false);
    expect(temApoio("", "http://ko-fi.com/fulano")).toBe(false);
  });
});
