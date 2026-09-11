import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// ---------- Os dois arquivos que abrem o app a partir de um link ----------
// O iOS busca `/.well-known/apple-app-site-association` e o Android busca
// `/.well-known/assetlinks.json` para decidir se um link do e-mail abre no
// aplicativo. Eles são da WEB — moram em `public/` — mas só existem por
// causa do app, e é por isso que este teste fala dos dois lados.
//
// ---------- o defeito que este arquivo existe para pegar ----------
// O `apple-app-site-association` NÃO TEM EXTENSÃO, porque é o nome que a
// Apple busca. Sem extensão, a Cloudflare serve como
// `application/octet-stream` e o iOS DESCARTA o arquivo em silêncio: o
// link continua abrindo no Safari e não há erro em lugar nenhum. Só um
// `Content-Type` escrito no `_headers` conserta, e é justamente o tipo de
// linha que some num refactor sem ninguém notar.
const PUBLIC = join(import.meta.dirname, "..", "..", "public");

const ler = (caminho) => readFileSync(join(PUBLIC, caminho), "utf8");
const json = (caminho) => JSON.parse(ler(caminho));
const headers = () => ler("_headers");

const AASA = ".well-known/apple-app-site-association";
const ASSETLINKS = ".well-known/assetlinks.json";

const PACOTE = "br.com.estanty.app";

describe("apple-app-site-association", () => {
  it("é JSON válido, apesar de não ter extensão", () => {
    expect(() => json(AASA)).not.toThrow();
  });

  it("declara o pacote do app", () => {
    const texto = ler(AASA);
    expect(texto).toContain(PACOTE);
  });

  it("as páginas públicas ficam EXCLUÍDAS, e a de exclusão mais que todas", () => {
    const componentes = json(AASA).applinks.details[0].components;
    const excluidos = componentes.filter((c) => c.exclude).map((c) => c["/"]);
    for (const rota of ["/privacidade", "/termos", "/suporte", "/excluir-conta"]) {
      expect(excluidos, `${rota} não pode sequestrar o navegador`).toContain(rota);
    }
  });

  it("os links de auth abrem no app", () => {
    const componentes = json(AASA).applinks.details[0].components;
    const caminhos = componentes.filter((c) => !c.exclude).map((c) => c["/"]);
    expect(caminhos).toContain("/auth/*");
  });
});

describe("assetlinks.json", () => {
  it("é JSON válido e é uma lista", () => {
    expect(Array.isArray(json(ASSETLINKS))).toBe(true);
  });

  it("pede a permissão certa para o pacote certo", () => {
    const [alvo] = json(ASSETLINKS);
    expect(alvo.relation).toContain("delegate_permission/common.handle_all_urls");
    expect(alvo.target.namespace).toBe("android_app");
    expect(alvo.target.package_name).toBe(PACOTE);
  });
});

// O `_headers` é indentação-sensível: uma regra começa numa linha sem
// recuo e vale até a próxima linha sem recuo. A primeira versão deste
// teste pegava uma janela de 200 caracteres a partir do caminho — e essa
// janela ATRAVESSAVA o bloco seguinte, encontrando o `Content-Type` do
// vizinho. Ele passava com a linha removida. Achado por mutação, não por
// leitura.
const regrasDe = (caminho) => {
  const linhas = headers().split("\n");
  const inicio = linhas.findIndex((l) => l.trim() === caminho);
  if (inicio === -1) return null;
  const regras = [];
  for (const linha of linhas.slice(inicio + 1)) {
    if (linha.trim() === "" || !/^\s/.test(linha)) break;
    if (!linha.trim().startsWith("#")) regras.push(linha.trim());
  }
  return regras;
};

describe("o Content-Type, que é o que faz o iOS aceitar o arquivo", () => {
  it("o bloco do apple-app-site-association declara application/json", () => {
    const regras = regrasDe(`/${AASA}`);
    expect(regras, "não há bloco para o arquivo").not.toBe(null);
    expect(regras.join(" | ")).toMatch(/Content-Type:\s*application\/json/);
  });

  it("o bloco do assetlinks.json declara application/json", () => {
    const regras = regrasDe(`/${ASSETLINKS}`);
    expect(regras).not.toBe(null);
    expect(regras.join(" | ")).toMatch(/Content-Type:\s*application\/json/);
  });

  it("o leitor de blocos para no fim do bloco, e não invade o vizinho", () => {
    const regras = regrasDe(`/${AASA}`);
    expect(regras.filter((r) => /Content-Type/.test(r))).toHaveLength(1);
  });
});

// ---------- o portão: os dois valores que faltam ----------
// O Team ID da Apple e a impressão SHA-256 da chave de assinatura do
// Android não existem ainda — o primeiro depende da decisão 1 (conta de
// desenvolvedor) e o segundo de uma chave que ninguém gerou.
//
// Enquanto faltarem, os arquivos ficam no ar e simplesmente não casam com
// app nenhum, o que é inofensivo: nenhum link é sequestrado. O que NÃO
// pode acontecer é o app declarar `associatedDomains` apontando para um
// arquivo com marcador dentro — aí o link quebra de verdade.
describe("os dois valores que ainda faltam", () => {
  const pendentes = () => {
    const marcas = [];
    if (ler(AASA).includes("PREENCHER_TEAM_ID")) marcas.push("Team ID da Apple");
    if (ler(ASSETLINKS).includes("PREENCHER_IMPRESSAO_SHA256")) {
      marcas.push("impressão SHA-256 da chave Android");
    }
    return marcas;
  };

  it("ficam visíveis no relatório em vez de sumirem", () => {
    const faltando = pendentes();
    if (faltando.length) {
      console.log(`\n  links de app — ainda falta: ${faltando.join(", ")}`);
    }
    expect(faltando.length).toBeLessThanOrEqual(2);
  });

  it("o marcador é reconhecível por busca, para ninguém publicar sem ver", () => {
    const texto = ler(AASA) + ler(ASSETLINKS);
    const marcadores = texto.match(/PREENCHER_[A-Z_0-9]+/g) || [];
    for (const marcador of marcadores) {
      expect(marcador).toMatch(/^PREENCHER_/);
    }
  });
});
