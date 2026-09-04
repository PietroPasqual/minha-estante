import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

// ---------- o painel não pode cobrir a saída ----------
// Ele é acompanhamento; a BottomNav é como se sai da tela. Um painel por
// cima dela troca uma coisa útil por uma essencial — e é um defeito que
// só aparece no celular, num canto específico, depois de arrastar.

const raiz = resolve(process.cwd(), "src");
const indexCss = readFileSync(join(raiz, "styles/index.css"), "utf8");
const sessaoCss = readFileSync(join(raiz, "features/sessao/sessao.css"), "utf8");
const painelJsx = readFileSync(join(raiz, "features/sessao/PainelFlutuante.jsx"), "utf8");

const camada = (nome) => {
  const achado = indexCss.match(new RegExp(`--${nome}:\\s*(\\d+)`));
  expect(achado, `--${nome} sumiu da lista de camadas`).toBeTruthy();
  return Number(achado[1]);
};

describe("a camada do painel", () => {
  it("é declarada na lista de camadas, e não solta na folha", () => {
    expect(sessaoCss).toContain("z-index: var(--z-painel-sessao)");
    expect(sessaoCss, "voltou a calcular a camada dentro da folha").not.toMatch(
      /z-index:\s*calc\(/
    );
  });

  it("fica abaixo da BottomNav e acima das abas", () => {
    expect(camada("z-painel-sessao")).toBeLessThan(camada("z-bottomnav"));
    expect(camada("z-painel-sessao")).toBeGreaterThan(camada("z-tabs"));
  });

  // O modal do Modo Foco precisa cobrir o painel, senão os dois
  // aparecem juntos ao entrar no foco.
  it("fica abaixo do overlay dos modais", () => {
    expect(camada("z-painel-sessao")).toBeLessThan(camada("z-overlay"));
  });
});

describe("a borda de baixo do celular", () => {
  // O painel é posicionado por `transform`, e `env()` não chega ao
  // JavaScript. Daí a variável: o valor continua vindo do navegador, que
  // é o único que sabe quanto a barra de gestos ocupa.
  it("a altura segura é uma variável, alimentada pelo env()", () => {
    expect(indexCss).toMatch(/--altura-segura-baixo:\s*env\(safe-area-inset-bottom/);
  });

  it("o painel lê essa variável ao se prender à tela", () => {
    expect(painelJsx, "o painel voltou a usar só número fixo na reserva").toContain(
      "--altura-segura-baixo"
    );
  });
});

describe("regra morta não volta", () => {
  // Havia um `prefers-reduced-motion` desligando uma `transition` que o
  // painel nunca teve. Regra morta faz a próxima pessoa acreditar que o
  // movimento já foi tratado.
  it("não desliga animação que não existe", () => {
    // O bloco de movimento reduzido sai da conta ANTES da pergunta: ele
    // contém `.sessao-painel { transition: none }`, e procurar
    // "transition" no arquivo inteiro encontraria a própria regra morta
    // e a daria como prova de que a animação existe. Foi o que a
    // primeira versão deste teste fez — ela não sabia falhar.
    const semBlocoDeMovimento = sessaoCss.replace(
      /@media[^{]*prefers-reduced-motion[\s\S]*?\n\}/g,
      ""
    );
    const declaraTransicao = /\.sessao-painel[^{]*\{[^}]*transition:/.test(semBlocoDeMovimento);
    const desliga = /prefers-reduced-motion[\s\S]*?transition:\s*none/.test(sessaoCss);
    expect(
      desliga && !declaraTransicao,
      "voltou a desligar uma transição que o painel não declara"
    ).toBe(false);
  });
});

// ---------- o painel não pode cobrir o que a pessoa ia apertar ----------
// Ele tem `z-index: 44`: acima das abas (30) e do `+` (40), abaixo da
// navegação de baixo (45). Ou seja, ele se desenha POR CIMA do `+` e do
// rail, e é o `limitar()` do componente — não o CSS — que o mantém fora
// deles. Estas asserções leem o JavaScript porque é lá que a conta mora:
// o painel se posiciona por `transform`, e `env()` não chega lá.
describe("o painel desvia do que está por baixo dele", () => {
  it("no celular ele para acima do `+`, e não só acima da navegação", () => {
    // 154px é onde o `+` termina (`bottom: 92px`, 62px de lado, medido
    // no index.css). Uma reserva menor que isso deixa o painel por cima
    // dele — e num telefone de 360px o painel tem 340px de largura, ou
    // seja, não tem como desviar de lado.
    const m = painelJsx.match(/celular\s*\?\s*(\d+)\s*:\s*\d+\)\s*\+\s*seguraBaixo/);
    expect(m, "sumiu a reserva de baixo do painel").toBeTruthy();
    expect(Number(m[1]), "o painel voltou a cobrir o botão de nova obra").toBeGreaterThanOrEqual(
      154
    );
  });

  it("no PC ele para à direita do rail, lendo a reserva do CSS", () => {
    expect(painelJsx, "o painel se desenha por cima dos três caminhos do app").toContain(
      "--rail-reserva"
    );
    expect(
      painelJsx,
      "a reserva do rail é constante e tem dono: duplicar o número é a sétima cópia"
    ).not.toMatch(/reservaEsquerda\s*=\s*\d+/);
  });
});

// ---------- minimizar é um movimento ----------
// O painel trocava de 310x150 para 58x58 em UM quadro, e a bolinha
// aparecia num canto sem nada dizendo que era o mesmo painel.
describe("a troca entre minimizado e expandido é acompanhável", () => {
  it("a caixa transiciona, com a duração declarada do app", () => {
    const corpo = sessaoCss.match(/\.sessao-painel\s*\{[^}]*\}/g).find((r) => /transition/.test(r));
    expect(corpo, "a troca voltou a ser um salto").toBeTruthy();
    expect(corpo).toMatch(/var\(--dur-media\)/);
    expect(corpo).toMatch(/var\(--ease\)/);
  });

  // O painel se POSICIONA por `transform` (é ele que o arraste escreve).
  // Animar o `transform` aqui faria a transição competir com o dedo: o
  // painel voltaria correndo para a posição antiga a cada quadro.
  it("mas o `transform` fica de fora: ele é do arraste", () => {
    const corpo = sessaoCss.match(/\.sessao-painel\s*\{[^}]*\}/g).find((r) => /transition/.test(r));
    expect(corpo, "a transição briga com o arraste").not.toMatch(/transition:[^;]*transform/);
  });
});
