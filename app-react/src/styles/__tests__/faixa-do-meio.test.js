import { describe, it, expect } from "vitest";
import { cssDaEstante } from "./folhas.js";
import { analisarCss } from "./analisar-css";

const css = cssDaEstante();
const REGRAS = analisarCss(css);
const semComentario = (c) => c.replace(/\/\*[\s\S]*?\*\//g, " ");

// ---------- a varredura de 320 a 2560 ----------
// A faixa de 560 a 1199px era a sobra do app: a `.bottom-nav` para em
// 559, a `.rail` só começa em 1200, e no meio ficavam quatro botões de
// 12px numa linha de cabeçalho. Tecnicamente havia caminho; visualmente
// não havia navegação.
//
// Um teste que perguntasse "a faixa do meio está certa?" olharia
// justamente a largura que alguém lembrou de olhar. Este pergunta outra
// coisa: em TODA largura de 320 a 2560, de 20 em 20, existe exatamente
// uma navegação completa? Nem zero (faixa órfã) nem duas (o defeito
// oposto, e o mais fácil de criar consertando o primeiro).
//
// ---------- como ele sabe, sem navegador ----------
// Lendo do CSS a condição em que cada uma das três aparece, e avaliando
// essa condição para cada largura. Se alguém mudar um piso, o teste
// acompanha sozinho — ele não guarda os números, guarda a REGRA.

// Avalia um contexto de `@media` feito só de largura para uma janela.
// Devolve `null` para qualquer consulta com outra condição
// (`hover`, `pointer`, `prefers-*`): elas não se decidem por largura, e
// chutar ali daria alarme falso.
const valeEm = (contexto, largura) => {
  const consultas = (contexto || "").split(" > ").filter(Boolean);
  if (!consultas.length) return true; // regra base: vale sempre
  for (const c of consultas) {
    const condicoes = [...c.matchAll(/\((min|max)-width:\s*(\d+)px\)/g)];
    const sobra = c
      .replace(/@media\s*/, "")
      .replace(/\((min|max)-width:\s*\d+px\)\s*(and)?\s*/g, "")
      .trim();
    if (!condicoes.length || sobra) return null;
    for (const [, lado, px] of condicoes) {
      if (lado === "min" && largura < Number(px)) return false;
      if (lado === "max" && largura > Number(px)) return false;
    }
  }
  return true;
};

// "Esta peça está na tela nesta largura?" — percorre as regras do
// seletor na ORDEM DO ARQUIVO, aplicando as que valem, e fica com o
// último `display` declarado. É a cascata de verdade para este caso:
// mesma especificidade em todas, `@media` não acrescenta nenhuma, quem
// vem por último vence.
//
// Nenhum `display` declarado quer dizer VISÍVEL, e não o contrário: os
// botões do cabeçalho são o caso — eles não têm regra que os mostre,
// têm duas que os escondem (uma no celular, outra no PC), e no meio
// existem porque nada os apaga. Ler a ausência como "escondido" faria o
// teste acusar 32 larguras órfãs que não são.
const visivelEm = (seletores, largura) => {
  let display = null;
  for (const r of REGRAS) {
    if (!seletores.includes(r.sel)) continue;
    if (valeEm(r.contexto, largura) !== true) continue;
    const m = semComentario(r.corpo).match(/display:\s*([a-z-]+)/);
    if (m) display = m[1];
  }
  return display !== "none";
};

// As três navegações do app, cada uma pelo seletor que decide se ela
// existe. `.desktop-only` entra junto com a regra do cabeçalho porque
// são as duas que somem os botões: a primeira no celular (com
// `!important`), a segunda no PC.
const NAVEGACOES = {
  "barra de baixo": [".bottom-nav"],
  cabeçalho: [".desktop-only", ".masthead .logout-btn.desktop-only"],
  rail: [".rail"],
};

const LARGURAS = [];
for (let w = 320; w <= 2560; w += 20) LARGURAS.push(w);

describe("toda largura tem exatamente uma navegação completa", () => {
  it("a varredura enxerga as três", () => {
    // Sem isto, um seletor renomeado faria o teste passar vazio — que é
    // o defeito que ele existe para pegar.
    for (const [nome, sels] of Object.entries(NAVEGACOES)) {
      const achadas = REGRAS.filter((r) => sels.includes(r.sel));
      expect(achadas.length, `sumiu a navegação "${nome}"`).toBeGreaterThan(0);
    }
  });

  it("nenhuma largura fica órfã, e nenhuma tem duas", () => {
    const problemas = [];
    for (const w of LARGURAS) {
      const presentes = Object.entries(NAVEGACOES)
        .filter(([, sels]) => visivelEm(sels, w))
        .map(([nome]) => nome);
      if (presentes.length !== 1)
        problemas.push(
          `${w}px: ${presentes.length === 0 ? "nenhuma navegação" : `duas ou mais (${presentes.join(", ")})`}`
        );
    }
    expect(problemas).toEqual([]);
  });

  // As três se sucedem sem sobrepor e sem vão. Esta asserção nomeia as
  // fronteiras para o erro dizer ONDE, em vez de listar 112 larguras.
  it("a troca é limpa nas duas fronteiras", () => {
    const quem = (w) => Object.entries(NAVEGACOES).find(([, sels]) => visivelEm(sels, w))?.[0];
    expect(quem(540)).toBe("barra de baixo");
    expect(quem(560)).toBe("cabeçalho");
    expect(quem(1180)).toBe("cabeçalho");
    expect(quem(1200)).toBe("rail");
  });
});

// ---------- nada na faixa do meio depende de passar o mouse ----------
// Entre 560 e 1200 estão os tablets, e um tablet com teclado ou trackpad
// (Surface, iPad com Magic Keyboard, Chromebook conversível) responde
// `hover: hover`. As ferramentas do card ficavam invisíveis ali até um
// ponteiro que a pessoa não está usando passar por cima.
describe("hover é reforço, e só a partir do piso do rail", () => {
  it("o que some por hover só some no PC", () => {
    const porHover = REGRAS.filter(
      (r) => /hover:\s*hover/.test(r.contexto || "") && /opacity:\s*0\b/.test(r.corpo)
    );
    expect(porHover.length, "a varredura não achou nada escondido por hover").toBeGreaterThan(0);
    for (const r of porHover) {
      const piso = (r.contexto.match(/min-width:\s*(\d+)px/) || [])[1];
      expect(piso, `${r.sel} some por hover em qualquer largura`).toBeTruthy();
      expect(
        Number(piso),
        `${r.sel} some por hover a partir de ${piso}px, dentro da faixa do tablet`
      ).toBeGreaterThanOrEqual(1200);
    }
  });
});

// ---------- e o alvo continua sendo de dedo ----------
// A faixa do meio é a única em que o aparelho pode ser as duas coisas.
// Os quatro caminhos são a navegação inteira ali: se eles ficarem com o
// alvo de 12px do cabeçalho do PC, a navegação do tablet fica menor que
// o mínimo de qualquer recomendação.
describe("na faixa do meio, a navegação tem alvo de dedo", () => {
  it("os botões do cabeçalho têm os 44px", () => {
    // O seletor carrega `:not(.mast-busca)` desde que a lupa passou a
    // ser reacesa por ele — ver o bloco logo abaixo.
    const naFaixa = REGRAS.filter(
      (r) =>
        r.sel === ".user-actions .logout-btn:not(.mast-busca)" &&
        /min-width:\s*560px/.test(r.contexto || "") &&
        /max-width:\s*1199px/.test(r.contexto || "")
    );
    expect(naFaixa.length, "sumiu o alvo da navegação do tablet").toBeGreaterThan(0);
    const alto = Number(semComentario(naFaixa[0].corpo).match(/min-height:\s*(\d+)px/)[1]);
    expect(alto).toBeGreaterThanOrEqual(44);
  });
});

// ---------- a lupa não pode ser reacesa pela própria faixa ----------
// A lupa do cabeçalho é um `.logout-btn` (ela reusa o botão do app), e a
// regra que dá alvo de tablet aos destinos — `.user-actions .logout-btn`
// — tem DUAS classes contra a UMA de `.mast-busca { display: none }`.
// Ela vencia, e a lupa reaparecia no tablet ao lado do campo de busca da
// barra, que ali ainda existe: dois caminhos para a mesma busca na mesma
// tela.
//
// Medido a 768px antes do conserto: a lupa desenhava 47x44. Depois:
// `display: none`.
describe("a lupa do cabeçalho é só do celular", () => {
  const regrasDaFaixa = REGRAS.filter(
    (r) =>
      /min-width:\s*560px/.test(r.contexto || "") && /max-width:\s*1199px/.test(r.contexto || "")
  );

  it("a faixa do meio não alcança a lupa", () => {
    const alcancam = regrasDaFaixa
      .filter((r) => /\.user-actions .*\.logout-btn/.test(r.sel))
      .filter((r) => !/:not\(\.mast-busca\)/.test(r.sel))
      .map((r) => `linha ${r.linha}: ${r.sel}`);
    expect(
      alcancam,
      "`.user-actions .logout-btn` também casa com a lupa e a reacende no tablet"
    ).toEqual([]);
  });
});

// ---------- o telefone deitado é uma tela de celular com altura de cabeçalho ----------
// A primeira versão deste bloco só encolhia a fileira de destinos, e o
// commit dizia que isso levava o cabeçalho de 138 para 92px. Era
// previsão, não medida — e estava errada: 182px a 844x390, ou 47% da
// altura da tela antes da primeira obra.
//
// O que sobrava eram as três coisas que o celular já dispensa: o título
// com a régua embaixo, o selo com nome e título, e a linha do usuário
// ocupando altura própria. Depois do conserto, 58px.
describe("deitado, o cabeçalho vira uma linha", () => {
  const DEITADO = /max-height:\s*480px/;
  const noDeitado = (sel) => REGRAS.filter((r) => r.sel === sel && DEITADO.test(r.contexto || ""));

  // A segunda metade deste teste mudou junto com a decisão que a
  // motivou, e não por incômodo. Ele exigia que a régua fosse escondida
  // AQUI, dentro do bloco do telefone deitado. Hoje as barras da marca
  // somem no `#app-view` inteiro, em largura nenhuma sobra — a regra
  // subiu para fora de qualquer `@media` porque a pilha custava altura em
  // TODA tela, não só nas pequenas, e foi uma foto do monitor que
  // mostrou. Exigir a cópia aqui passou a exigir de volta a duplicação
  // que produziu o defeito.
  //
  // Quem guarda o novo desenho é `marca-e-icone.test.js`: uma regra só,
  // fora de `@media`. O que continua sendo assunto DESTE bloco é o
  // tamanho do título, que é mesmo específico do telefone deitado.
  it("a marca encolhe", () => {
    const h1 = noDeitado("#app-view .masthead h1").find((r) => /font-size/.test(r.corpo));
    expect(h1, "o título voltou ao tamanho de retrato").toBeTruthy();
  });

  it("o selo com nome e título sai, como no celular", () => {
    const selo = noDeitado("#app-view .user-badge");
    expect(selo.length, "o selo custa uma linha inteira de uma tela de 390px").toBeGreaterThan(0);
    expect(selo[0].corpo).toMatch(/display:\s*none/);
  });

  it("e a fileira de destinos volta para a linha da marca", () => {
    const acoes = noDeitado(".user-actions").find((r) => /width/.test(r.corpo));
    expect(acoes, "sumiu o desfazer da linha própria").toBeTruthy();
    const corpo = semComentario(acoes.corpo);
    expect(corpo, "a linha própria vem do bloco da faixa do meio e precisa ser desfeita").toMatch(
      /width:\s*auto/
    );
    expect(corpo).toMatch(/border-top:\s*none/);
  });

  // O alvo para em 38px e não desce mais: abaixo disso a navegação
  // inteira do aparelho fica menor que qualquer mínimo recomendado, e
  // ganhar 12px de altura de tela não vale perder o caminho.
  it("mas o alvo não desce abaixo de 38px", () => {
    const btn = noDeitado(".user-actions .logout-btn:not(.mast-busca)").find((r) =>
      /min-height/.test(r.corpo)
    );
    expect(btn, "sumiu o alvo da navegação deitada").toBeTruthy();
    const alto = Number(semComentario(btn.corpo).match(/min-height:\s*(\d+)px/)[1]);
    expect(alto).toBeGreaterThanOrEqual(38);
  });
});

// ---------- a faixa presa daqui é OUTRA ----------
// O `--mast-faixa` do bloco de 560px descreve o cabeçalho do PC, onde os
// quatro destinos NÃO estão no cabeçalho (foram para o rail). Aqui eles
// estão, numa linha própria, e o cabeçalho preso é bem mais alto.
//
// Medido no Chromium, com a página rolada, o que sobra na tela:
//   640: 184   768: 184   900: 185   1024: 185   1199: 186   1200: 111
//
// Quem lê a variável são as colunas que grudam ao lado do conteúdo. Com
// 113 na faixa do meio, elas paravam 71px acima e escorregavam para trás
// do cabeçalho.
describe("a faixa presa do meio tem medida própria", () => {
  const px = (r) => Number(semComentario(r.corpo).match(/--mast-faixa:\s*(\d+)px/)[1]);
  const declara = (filtro) =>
    REGRAS.filter((r) => /--mast-faixa:/.test(r.corpo) && filtro(r.contexto || ""));

  // ---------- o filtro do PC precisou ficar exato ----------
  // Ele era "toda regra que declara `--mast-faixa` fora de um
  // `max-width`", e isso funcionou enquanto havia só dois contextos. Ao
  // entrar um terceiro — o telefone DEITADO, que é `max-height`, sem
  // `max-width` nenhum —, o filtro passou a pegar dois e o teste caiu.
  //
  // Ele estava certo em cair: dizia "existe uma definição do PC" e havia
  // duas casando com a descrição dele. O conserto é dizer melhor QUAL é a
  // do PC, e não afrouxar a contagem.
  const doPc = declara((c) => !/max-width/.test(c) && !/max-height/.test(c));
  const doMeio = declara((c) => /min-width:\s*560px/.test(c) && /max-width:\s*1199px/.test(c));
  const doDeitado = declara((c) => /max-height:\s*480px/.test(c));

  it("cada um dos três contextos declara a sua, uma vez só", () => {
    expect(doPc.length, "sumiu a medida do PC").toBe(1);
    expect(doMeio.length, "a faixa do meio voltou a herdar a medida do PC").toBe(1);
    expect(doDeitado.length, "o telefone deitado voltou a herdar a medida do meio").toBe(1);
  });

  it("a do meio é a maior: ali o cabeçalho carrega os quatro destinos", () => {
    expect(px(doMeio[0])).toBeGreaterThan(px(doPc[0]));
  });

  // Deitado o cabeçalho é uma linha só — ele tem de ser o menor dos três.
  // E ali nada sobe: `--mast-acima` é zero, senão o corte (feito para um
  // cabeçalho de 197px) leva os 58px inteiros e a tela fica sem
  // navegação presa no alto. Foi assim que a varredura o encontrou.
  it("e a do deitado é a menor, com o corte zerado junto", () => {
    expect(px(doDeitado[0])).toBeLessThan(px(doPc[0]));
    const acima = REGRAS.filter(
      (r) => /--mast-acima:/.test(r.corpo) && /max-height:\s*480px/.test(r.contexto || "")
    );
    expect(acima.length, "sem isto, o cabeçalho deitado sai inteiro da tela").toBe(1);
    expect(semComentario(acima[0].corpo)).toMatch(/--mast-acima:\s*0px/);
  });
});

// ---------- e a porta de entrada, que tinha ficado de fora ----------
// Este arquivo varria o app inteiro e nunca olhou para as três telas por
// onde todo mundo passa ANTES de existir dentro dele. Entre 560 e 999px
// a entrada era um cartão de 420px no meio do papel — medido na
// auditoria: 380px vazios a 768, 456 a 844. É literalmente a frase que
// motivou a vitrine do PC, e a faixa do meio não tinha ido junto.
//
// A pergunta aqui é a mesma que o resto do arquivo faz, aplicada à
// entrada: em toda largura existe exatamente UMA coisa dizendo o que o
// app é? Nem zero (o cartão solto) nem duas (a promessa empilhada
// aparecendo junto com a vitrine, que diria a mesma frase duas vezes na
// mesma tela).
describe("a entrada não deixa nenhuma largura com o cartão solto", () => {
  const regraDe = (seletor) =>
    REGRAS.filter(
      (r) => r.sel === seletor || (r.sel || "").split(",").some((s) => s.trim() === seletor)
    );

  // A promessa empilhada: nasce escondida e aparece só na faixa.
  const promessa = regraDe(".auth-promessa");
  // A vitrine é montada por CONDIÇÃO no JSX (`useTelaLarga(1000)`), e o
  // CSS dela vive num `min-width: 1000px`. O piso é o mesmo nos dois, e
  // é isso que este teste amarra.
  const daVitrine = REGRAS.filter((r) => /min-width:\s*1000px/.test(r.contexto || ""));

  it("a promessa nasce escondida e é ligada dentro da faixa", () => {
    const base = promessa.find((r) => !r.contexto);
    expect(base, "sumiu a regra base da promessa").toBeTruthy();
    expect(semComentario(base.corpo)).toMatch(/display:\s*none/);

    const naFaixa = promessa.filter(
      (r) =>
        /min-width:\s*560px/.test(r.contexto || "") && /max-width:\s*999px/.test(r.contexto || "")
    );
    expect(naFaixa.length, "a promessa deixou de aparecer na faixa do meio").toBe(1);
    expect(semComentario(naFaixa[0].corpo)).toMatch(/display:\s*block/);
  });

  it("ela para exatamente onde a vitrine começa, sem sobrepor nem deixar buraco", () => {
    // Um pixel de sobreposição diria a mesma promessa duas vezes; um de
    // buraco devolveria o cartão solto a uma largura só — que é o tipo
    // de defeito que só aparece na largura que ninguém abriu.
    expect(daVitrine.length, "o bloco do PC sumiu").toBeGreaterThan(0);
    const naFaixa = promessa.find((r) => /max-width:\s*999px/.test(r.contexto || ""));
    expect(naFaixa, "a promessa perdeu o teto de 999px").toBeTruthy();
  });

  // Deitado, a largura diz "faixa do meio" e a altura diz outra coisa: o
  // aparelho tem 390px de altura, e o cartão de cadastro já mede 602. A
  // frase seria a terceira coisa empurrando o formulário para fora.
  it("e deitado ela sai, porque ali falta altura e não largura", () => {
    const deitado = promessa.filter((r) => /max-height:\s*480px/.test(r.contexto || ""));
    expect(deitado.length, "a promessa voltou a aparecer no telefone deitado").toBe(1);
    expect(semComentario(deitado[0].corpo)).toMatch(/display:\s*none/);
  });
});
