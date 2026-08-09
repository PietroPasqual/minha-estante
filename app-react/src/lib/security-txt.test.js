import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const caminho = resolve(process.cwd(), "public/.well-known/security.txt");

// ---------- por que um arquivo de texto tem teste ----------
// O `security.txt` diz para onde mandar um aviso de falha. Ele tem duas
// formas de apodrecer em silêncio, e as duas são piores que não ter o
// arquivo — porque ele PROMETE um canal:
//
//   1. a data de validade passa, e aí ele diz "este contato pode não
//      valer mais" para quem tentar avisar de alguma coisa;
//   2. alguém mexe no `public/` e o arquivo deixa de ir para o `dist/`.
//
// Nenhuma das duas dá erro em lugar nenhum. Este arquivo é o que
// transforma as duas em teste vermelho.
describe("security.txt", () => {
  it("existe onde o RFC 9116 manda procurar", () => {
    expect(existsSync(caminho), "public/.well-known/security.txt sumiu").toBe(true);
  });

  const texto = existsSync(caminho) ? readFileSync(caminho, "utf8") : "";
  const campo = (nome) => {
    const m = texto.match(new RegExp(`^${nome}:\\s*(.+)$`, "m"));
    return m && m[1].trim();
  };

  it("tem os dois campos obrigatórios", () => {
    expect(campo("Contact"), "Contact é obrigatório no RFC 9116").toBeTruthy();
    expect(campo("Expires"), "Expires é obrigatório no RFC 9116").toBeTruthy();
  });

  it("o contato é um endereço utilizável", () => {
    const contato = campo("Contact");
    expect(contato).toMatch(/^(mailto:\S+@\S+\.\S+|https:\/\/\S+)$/);
  });

  // ---------- o teste que avisa ANTES de vencer ----------
  // Falhar no dia do vencimento seria tarde: alguém teria de descobrir
  // no mesmo dia. Trinta dias de antecedência dão tempo de conferir se o
  // e-mail ainda é lido e empurrar a data com calma.
  //
  // Se você chegou aqui por causa deste teste: abra o
  // public/.well-known/security.txt, confirme que o contato continua
  // valendo, e empurre o `Expires`.
  it("a validade está a mais de 30 dias de distância", () => {
    const vence = new Date(campo("Expires"));
    expect(Number.isNaN(vence.getTime()), "Expires não é uma data válida").toBe(false);

    const diasQueFaltam = Math.round((vence - Date.now()) / 86400000);
    expect(
      diasQueFaltam,
      `o security.txt vence em ${diasQueFaltam} dias — confira o contato e empurre a data`
    ).toBeGreaterThan(30);
  });

  // O RFC recomenda menos de um ano. Uma data muito longe é a mesma
  // promessa vazia, só que demorando mais para aparecer.
  it("e não está longe demais", () => {
    const vence = new Date(campo("Expires"));
    const dias = (vence - Date.now()) / 86400000;
    expect(dias, "o RFC 9116 recomenda validade menor que um ano").toBeLessThan(366);
  });

  // O endereço canônico precisa apontar para onde o arquivo REALMENTE
  // está servido. Apontar para o domínio errado (o `.com` que hoje só
  // redireciona, por exemplo) manda o pesquisador para o lugar errado.
  it("o canônico aponta para o domínio que está no ar", () => {
    expect(campo("Canonical")).toBe("https://estanty.com.br/.well-known/security.txt");
  });
});
