import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// ---------- "pode melhorar o design das novas adições dessa área" ----------
// Pedido do dono, com foto do celular. A seção de descoberta chegou com
// três listas da mesma natureza — busca no catálogo, "Recomendadas" e a
// semana — e cada uma tinha inventado a própria aparência: título de
// 15px em negrito, linhas sem moldura a 4px umas das outras, e o botão
// preso a 108px, quebrando "＋ QUERO COMEÇAR" em duas linhas cinco vezes
// na mesma rolagem.
//
// O que o desenho novo faz é PARAR de inventar: cabeçalho do app, a
// linha da estante compacta e o ícone traçado que o resto do app já usa.
// É isso que estes testes guardam — nenhum deles mede pixel, e o que
// eles impedem é a volta das peças próprias.

const fonte = (p) => readFileSync(resolve(process.cwd(), "src", p), "utf8");
const css = fonte("features/alta/alta.css");
const semComentario = (c) => c.replace(/\/\*[\s\S]*?\*\//g, " ");

describe("os blocos da descoberta usam o cabeçalho do app", () => {
  const TELAS = [
    ["features/alta/BuscaCatalogo.jsx", "Encontrar novas obras"],
    // O bloco se chamava "Para você" e virou "Recomendadas" quando a
    // SEÇÃO inteira passou a se chamar "For you": um "Para você" dentro
    // de um "For you" é o mesmo nome em duas línguas, uma dentro da
    // outra. O arquivo continua `ParaVoce.jsx` — nome de arquivo é
    // endereço interno, e trocá-lo não diria nada a ninguém de fora.
    ["features/alta/ParaVoce.jsx", "Recomendadas"],
    ["features/alta/EmAlta.jsx", "Populares de sempre"],
  ];

  for (const [arquivo, titulo] of TELAS) {
    it(`${arquivo.split("/").pop()} monta "${titulo}" com o CabecalhoSecao`, () => {
      const src = fonte(arquivo);
      expect(src).toMatch(/import CabecalhoSecao from/);
      expect(src).toMatch(new RegExp(`titulo="${titulo}"`));
    });
  }

  // O `h3` próprio de cada bloco era o que fazia a seção parecer outro
  // app: 15px em negrito, sem a versal nem a sombra vermelha que todo
  // título de bloco do Estanty tem.
  it("e nenhum deles voltou a ter título próprio", () => {
    expect(semComentario(css)).not.toMatch(/\.(bcat|pv|populares)-titulo\s*\{/);
  });
});

describe("as três listas são a MESMA linha", () => {
  const regra = semComentario(css).match(
    /\.em-alta-item,\s*\.bcat-item,\s*\.pv-item\s*\{([^}]*)\}/
  );

  it("uma regra só veste as três, e não três cópias", () => {
    expect(regra, "as listas voltaram a ter cada uma a sua linha").toBeTruthy();
  });

  // A forma não foi inventada: é a `.lc-row` do modo compacto da
  // estante. Usar a mesma é o que faz a descoberta parecer o mesmo app.
  it("com a moldura da linha compacta da estante", () => {
    expect(regra[1]).toMatch(/border:\s*2px solid var\(--ink\)/);
    expect(regra[1]).toMatch(/background:\s*var\(--surface\)/);
  });
});

describe("o botão de começar cabe numa linha", () => {
  // O teto de 108px era o que forçava a quebra mesmo numa janela de
  // 1440px, onde havia espaço de sobra. Os rótulos encurtaram no
  // BotaoQueroComecar.jsx, que é a fonte única deles.
  it("nenhum dos três botões tem mais o teto de 108px", () => {
    for (const sel of ["em-alta-add", "bcat-add", "pv-add"]) {
      const r = semComentario(css).match(new RegExp(`\\.${sel}\\s*\\{([^}]*)\\}`));
      expect(r, `sumiu a regra do .${sel}`).toBeTruthy();
      expect(r[1], `.${sel} voltou a ser espremido a 108px`).not.toMatch(/max-width:\s*108px/);
    }
  });

  it("e o rótulo é curto na fonte única, e não encurtado numa lista só", () => {
    const botao = fonte("features/alta/BotaoQueroComecar.jsx");
    expect(botao).toMatch(/"＋ Começar"/);
    expect(botao).toMatch(/Ver na estante/);
    // A frase inteira continua onde ela ajuda: no nome acessível.
    expect(botao).toMatch(/aria-label=\{`Adicionar \$\{titulo\} em Começar`\}/);
  });
});

// ---------- "pode mudar os ícones também" ----------
// Os chips de tipo traziam os emoji do `TIPOS` (📚 📺 🎭 🌸 🎬 📖):
// coloridos, de outra família e do tamanho que o sistema quisesse — os
// mesmos três problemas que tiraram o `★` de favorito do app. Sobre a
// tinta do chip escolhido o emoji ainda virava um borrão, porque emoji
// não herda cor.
describe("os chips de tipo usam o ícone traçado do app", () => {
  const src = fonte("features/alta/BuscaCatalogo.jsx");

  it("o chip desenha o IconeTipo", () => {
    expect(src).toMatch(/import \{ IconeTipo \}/);
    expect(src).toMatch(/<IconeTipo tipo=\{c\.id\}/);
  });

  it("e o emoji não é mais lido para o chip", () => {
    expect(src, "o emoji voltou ao chip").not.toMatch(/\{c\.emoji\}/);
  });

  // O ícone herda a cor do chip, inclusive a inversão do escolhido.
  it("o desenho segue a cor do chip", () => {
    expect(semComentario(css)).toMatch(/\.bcat-tipo svg\s*\{[^}]*width:\s*14px/);
  });
});

// ---------- o alvo do ✕ não pode invadir o botão ----------
// Apontado pelo review do Codex. O ✕ ganha os 44px do dedo por um
// `::after` que cresce 8px para FORA da caixa, inclusive para cima — e o
// vizinho de cima é o botão de adicionar. Com os 2px de vão que a
// primeira versão tinha, o expansor cobria os 6px de baixo do botão:
// medido no Chromium a 390px com toque, o `elementFromPoint` no fundo do
// botão devolvia o ✕. Quem quisesse adicionar e tocasse um pouco mais
// embaixo DISPENSAVA a sugestão.
//
// Geometria se mede no navegador, e foi lá que os dois números saíram.
// O que dá para travar em texto é a relação entre eles: o vão precisa
// ser maior que o quanto o expansor sobe.
describe("o ✕ e o botão de adicionar não dividem alvo", () => {
  const numero = (regra, prop) => {
    const m = semComentario(css)
      .match(new RegExp(`${regra}\\s*\\{([^}]*)\\}`))[1]
      .match(new RegExp(`${prop}:\\s*(-?\\d+)px`));
    return m ? Number(m[1]) : null;
  };

  it("o vão entre os dois é maior que o quanto o expansor sobe", () => {
    const vao = numero("\\.pv-acoes", "gap");
    const sobe = Math.abs(numero("\\.pv-dispensar::after", "inset"));
    expect(vao, "sumiu o vão do `.pv-acoes`").toBeTruthy();
    expect(sobe, "sumiu o expansor do ✕").toBeTruthy();
    expect(
      vao,
      `o expansor sobe ${sobe}px e o vão é ${vao}px: o alvo do ✕ cobre o fundo do botão de adicionar`
    ).toBeGreaterThan(sobe);
  });

  // Subir o vão e não encolher o expansor foi escolha: o alvo do dedo
  // continua com os 44px (28 do desenho + 8 de cada lado).
  it("e o ✕ continua com o alvo de 44px", () => {
    expect(numero("\\.pv-dispensar", "width")).toBe(28);
    expect(Math.abs(numero("\\.pv-dispensar::after", "inset"))).toBe(8);
  });
});

// ---------- a tira das populares era a última sem moldura ----------
// "Pode melhorar a aparência do Em alta baseado nas melhorias de
// aparência feitas recentemente no site", o dono. As duas listas em
// linha já tinham ganhado a `.lc-row` da estante compacta; a tira ficou
// com capa nua, texto solto e um botão — do lado delas, lia como um
// pedaço de outro app.
//
// A forma também não foi inventada: capa em cima, nome e contador
// embaixo é o `.tile` do modo grade, e é dele que vêm os números.
describe("o cartão da tira é o tile da estante", () => {
  const cartao = semComentario(css).match(/\.popular-card\s*\{([^}]*)\}/);

  it("tem a moldura do tile: superfície, borda de tinta e sombra dura", () => {
    expect(cartao, "sumiu a regra do cartão da tira").toBeTruthy();
    expect(cartao[1]).toMatch(/background:\s*var\(--surface\)/);
    expect(cartao[1]).toMatch(/border:\s*2\.5px solid var\(--ink\)/);
    expect(cartao[1]).toMatch(/box-shadow:\s*4px 4px 0 var\(--ink\)/);
  });

  // A sombra é pintada 4px abaixo e à direita, e a tira rola: fora do
  // respiro dela, o navegador corta — no último cartão à direita, e em
  // todos embaixo.
  it("e a tira tem respiro para a sombra não ser cortada", () => {
    const tira = semComentario(css).match(/\.populares-tira\s*\{([^}]*)\}/)[1];
    const pad = tira
      .match(/padding:\s*([^;]+);/)[1]
      .trim()
      .split(/\s+/)
      .map((v) => parseInt(v, 10));
    const [cima, direita, baixo] = pad;
    expect(direita, "sem respiro à direita, a sombra do último cartão some").toBeGreaterThanOrEqual(
      4
    );
    expect(baixo, "sem respiro embaixo, a sombra de todos some").toBeGreaterThanOrEqual(4);
    expect(cima).toBeGreaterThanOrEqual(0);
  });

  // A capa fica em PX porque o cartão tem largura fixa. Percentagem aqui
  // entraria na tabela do `capa-nao-arrasta-a-pagina`, que confere o piso
  // das colunas da grade em que a capa mora — e a tira é flex, não grade.
  it("a capa acompanha a largura do cartão, e a conta fecha", () => {
    const capa = semComentario(css).match(/\.popular-card \.cover\s*\{([^}]*)\}/)[1];
    const larguraCapa = Number(capa.match(/width:\s*(\d+)px/)[1]);
    const larguraCartao = Number(cartao[1].match(/width:\s*(\d+)px/)[1]);
    const borda = Number(cartao[1].match(/border:\s*([\d.]+)px/)[1]);
    const respiro = Number(cartao[1].match(/padding:\s*(\d+)px/)[1]);
    expect(
      larguraCapa,
      `capa de ${larguraCapa}px num cartão de ${larguraCartao} com ${borda} de borda e ${respiro} de respiro`
    ).toBe(larguraCartao - 2 * borda - 2 * respiro);
  });

  // O terceiro estado do botão é o mesmo das outras duas listas, e a
  // tira é o lugar mais estreito onde ele aparece: medido no Chromium,
  // "Ver na estante" pede 120px e o cartão precisa oferecer isso.
  it("o cartão é largo o bastante para o rótulo mais longo do botão", () => {
    const larguraCartao = Number(cartao[1].match(/width:\s*(\d+)px/)[1]);
    expect(
      larguraCartao,
      "abaixo disso o `Ver na estante` volta a quebrar em duas linhas"
    ).toBeGreaterThanOrEqual(138);
  });
});

// "Ver na estante" não é um rótulo curto inventado para caber: é a frase
// que o app JÁ usa para este destino no aviso de obra adicionada, na
// camada de busca e no sorteio.
describe("o botão manda para a estante com as palavras do app", () => {
  it("o rótulo é o mesmo que o resto do app usa", () => {
    expect(fonte("features/alta/BotaoQueroComecar.jsx")).toMatch(/Ver na estante/);
    for (const outro of ["store/estanteSlice.js", "components/BuscaCamada.jsx"]) {
      expect(fonte(outro), `${outro} deixou de usar a frase`).toMatch(/Ver na estante/);
    }
  });
});

// ---------- a obra SEM capa continua com a inicial no meio ----------
// Apontado pelo review do Codex. O `Capa` desenha um `span.cover.cover-ph`
// quando não há imagem, e quem o centra é o `.cover-ph` do index.css, que
// pede `display: flex`. Uma regra de capa mais específica que declare
// `display` apaga isso — e, com o `line-height: 0` do `.popular-capa` por
// cima, a inicial vai parar FORA da capa: medido no Chromium, 17px acima
// do topo dela, para fora do cartão.
describe("a capa da tira não desmancha o lugar da inicial", () => {
  it("a regra da capa não declara display", () => {
    const capa = semComentario(css).match(/\.popular-card \.cover\s*\{([^}]*)\}/)[1];
    expect(
      capa,
      "declarar `display` aqui vence o `.cover-ph` do index.css, que é quem centra a inicial"
    ).not.toMatch(/display:/);
  });

  // O `display: block` do `.tile-cover` existe para matar o vão que o
  // navegador reserva embaixo de uma imagem inline. Aqui quem mata é o
  // `line-height: 0` do envelope — e é por isso que a capa pode passar
  // sem `display`.
  it("porque quem mata o vão da imagem é o envelope", () => {
    const env = semComentario(css).match(/\.popular-capa\s*\{([^}]*)\}/)[1];
    expect(env).toMatch(/line-height:\s*0/);
  });
});
