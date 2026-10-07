import { describe, it, expect } from "vitest";
import { cssDaEstante } from "./folhas.js";
import { analisarCss } from "./analisar-css";

// A estante mora em duas folhas; ver `folhas.js`.
const css = cssDaEstante();
const regras = analisarCss(css);
const de = (seletor) => regras.filter((r) => r.sel === seletor);
// Vários testes daqui procuram uma declaração que SAIU, e o comentário
// que explica a saída cita justamente o que ela dizia. Sem tirar os
// comentários, o teste casa com a explicação e acusa a volta do defeito.
const semComentario = (corpo) => corpo.replace(/\/\*[\s\S]*?\*\//g, " ");

// ---------- o rail é o maior risco de vazamento do documento ----------
// Ele é um elemento novo no JSX, dentro do `HomePage.jsx`, que é a
// moldura de TODAS as telas — a do celular inclusive. O que o segura
// fora de lá é uma declaração de `display` na regra base, e nada mais.
//
// Os testes de componente não alcançam isto: em jsdom não existe layout,
// então o rail-nav.test.jsx enxerga o rail em qualquer largura.
//
// Medido no Chromium, com o DOM real do RailNav + Masthead:
//
//    390px  rail escondido   container 0..390     3 botões de nav no cabeçalho
//    800px  rail escondido   container 20..780    3 botões
//   1024px  rail escondido   container 102..922   3 botões
//   1199px  rail escondido   container 190..1010  3 botões
//   1200px  rail 200px       container 200..1200  0 botões
//   1440px  rail 200px       container 280..1360  0 botões
//   2000px  rail 200px       container 440..1760  0 botões
//
// Sem rolagem lateral em nenhuma delas, e sem canaleta vazia nas páginas
// públicas (que são `#app-view` sem `.com-rail`): padding-left 0px a
// 1440 e a 2000px.

describe("o rail não alcança o celular", () => {
  it("a regra base esconde o rail", () => {
    const base = de(".rail").filter((r) => !r.contexto);
    expect(base.length, "sumiu a regra que esconde o rail").toBe(1);
    expect(base[0].corpo).toMatch(/display:\s*none/);
  });

  it("ele só aparece dentro de um piso de largura", () => {
    const mostra = de(".rail").filter((r) => /display:\s*(block|flex|grid)/.test(r.corpo));
    expect(mostra.length, "o rail não é mostrado em lugar nenhum").toBeGreaterThan(0);
    for (const r of mostra) expect(r.contexto).toMatch(/min-width/);
  });

  it("o recuo que abre espaço para ele também", () => {
    const recuo = de("#app-view.com-rail");
    expect(recuo.length, "sumiu o recuo do conteúdo").toBeGreaterThan(0);
    for (const r of recuo) {
      expect(r.contexto).toMatch(/min-width/);
      expect(r.corpo).toMatch(/padding-left/);
    }
  });

  // ---------- e não alcança as páginas públicas ----------
  // A estante pública e a lista pública também são `#app-view`, e não
  // desenham rail nenhum. Se o recuo escapasse para o `#app-view` solto,
  // as duas ganhariam uma canaleta vazia de 200px — o mesmo defeito da
  // tira preta que o `.masthead` solto causou na tela de login.
  it("o recuo é da classe `.com-rail`, e não de todo `#app-view`", () => {
    const soltos = de("#app-view").filter((r) => /padding-left/.test(r.corpo));
    expect(
      soltos,
      "a estante e a lista públicas não têm rail: recuá-las abre uma canaleta vazia"
    ).toHaveLength(0);
  });
});

// ---------- o cabeçalho atravessa, o rail passa por baixo ----------
// A sangria (`margin-left` negativo do tamanho da reserva, mais um recuo
// igual) devolve a caixa do cabeçalho à borda da janela. O par é o que
// mantém o título alinhado com a primeira coluna de cards.
//
// ---------- esta decisão foi desfeita e refeita ----------
// Num passo intermediário a sangria SAIU, para aproximar os caminhos do
// título: com o cabeçalho atravessando, ele cobre os 187px do alto da
// coluna, e a navegação só pode começar depois disso. Sem ela as duas
// regiões ficaram lado a lado e os caminhos subiram de y=200 para y=30.
//
// O dono viu na tela e recusou: o cabeçalho passava a acabar na borda da
// coluna, e a régua vermelha começava no meio da janela — "esse corte
// feio". A sangria voltou, e os 200px de vão com ela.
//
// Os testes deste bloco chegaram a guardar a decisão CONTRÁRIA. Estão
// escritos de novo para guardar esta, que é a que está na tela.
//
// O que NÃO voltou: o risco divisório do rail. Aquele o dono pediu para
// tirar, e o teste que o segura fora continua logo abaixo.
//
// Medido no Chromium, `.masthead-inner` contra `.container`, nos dois
// temas:
//
//   1200px   os dois em x=200
//   1440px   os dois em x=280
//   2000px   os dois em x=440
describe("o cabeçalho não é cortado pelo rail", () => {
  const sangria = de("#app-view.com-rail > .masthead");

  it("ele sangra para a borda da janela", () => {
    expect(sangria.length, "sumiu a sangria do cabeçalho").toBe(1);
    expect(sangria[0].corpo).toMatch(/margin-left:\s*calc\(-1 \* var\(--rail-reserva\)\)/);
  });

  // Sem o recuo do mesmo tamanho, a sangria levaria o TÍTULO junto e ele
  // deixaria de bater com a coluna de cards — o defeito que o
  // coluna-unica.test.js existe para pegar.
  it("e devolve o conteúdo para o lugar com um recuo igual", () => {
    expect(sangria[0].corpo).toMatch(/padding-left:\s*var\(--rail-reserva\)/);
  });

  it("os dois só valem acima do piso do rail", () => {
    expect(sangria[0].contexto).toMatch(/min-width/);
  });

  // ---------- e o vão de cima é obrigatório por causa dela ----------
  // O rail fica ABAIXO do cabeçalho no empilhamento. Sem o vão, o botão
  // de recolher e os três caminhos nascem escondidos atrás da faixa
  // escura — navegação que existe no DOM e não aparece na tela.
  //
  // O piso de 150px é folgado de propósito: guarda a RELAÇÃO com a
  // altura do cabeçalho (187px medidos) sem prender o valor exato.
  // ---------- este teste guardava um número, e o número envelheceu ----------
  // Ele exigia que o respiro de cima do rail passasse de 150px, contra um
  // `padding: 200px` escrito à mão com "187px medidos" no comentário ao
  // lado. Um número que descreve OUTRO elemento envelhece na primeira vez
  // que o outro muda — e mudou: quando o cabeçalho ganhou a linha de
  // contexto ("Estante · 16 obras") ele foi de 187 para 223px, e o botão
  // de recolher passou a nascer 23px ATRÁS da faixa escura.
  //
  // O teste continuou verde o tempo todo: 200 > 150. Quem pegou foi a
  // primeira captura de tela do PC.
  //
  // Agora o respiro é derivado (`--mast-altura`, que soma as duas partes
  // do cabeçalho que já eram variáveis), e o teste guarda o MECANISMO. É
  // mais forte que o piso de 150: mexer no cabeçalho passa a mover o
  // rail junto, em vez de exigir que alguém lembre.
  it("a navegação começa depois da faixa escura", () => {
    const noPc = de(".rail").find((r) => /padding:/.test(r.corpo));
    expect(noPc, "sumiu o respiro da coluna").toBeTruthy();
    const corpo = semComentario(noPc.corpo);
    expect(
      corpo,
      "o respiro voltou a ser um número solto: ele envelhece quando o cabeçalho muda"
    ).toMatch(/padding:\s*calc\(var\(--mast-altura\)/);
  });

  it("e a altura do cabeçalho é somada, não reescrita", () => {
    const raiz = regras.filter((r) => /--mast-altura:/.test(r.corpo));
    expect(raiz.length, "sumiu a altura do cabeçalho").toBe(1);
    // Somando as duas partes que já existiam: o que sobe e sai, e a
    // faixa que fica. Escrever um pixel aqui seria a terceira medida do
    // mesmo elemento.
    expect(raiz[0].corpo).toMatch(
      /--mast-altura:\s*calc\(var\(--mast-acima\)\s*\+\s*var\(--mast-faixa\)\)/
    );
  });

  // ---------- o risco branco que o dono fotografou ----------
  // Era `border-right: 2.5px solid var(--ink)`, e no tema escuro `--ink`
  // é #F1EADC: um risco quase branco de cima a baixo da tela. Quem separa
  // as duas regiões agora é o fundo próprio do cabeçalho, onde elas se
  // encostam.
  it("a coluna não tem risco divisório", () => {
    for (const r of de(".rail")) {
      // só as DECLARAÇÕES: o comentário desta regra cita o
      // `border-right` que saiu, para dizer por que saiu, e casaria por
      // engano — a mesma armadilha que o teste do z-index já desviava
      expect(semComentario(r.corpo), "o risco divisório do rail voltou").not.toMatch(
        /border-right:\s*[1-9]/
      );
    }
  });

  // O rail precisa ficar ABAIXO do cabeçalho no empilhamento: é isso que
  // faz a faixa escura cobrir o topo dele em vez de ser cortada por ele.
  // E vale para baixo também — um modal aberto precisa cobrir a
  // navegação, senão ela continua clicável sob o fundo escurecido.
  it("o rail fica abaixo do cabeçalho preso", () => {
    const rail = de(".rail").find((r) => /z-index/.test(r.corpo));
    const valor = rail.corpo.replace(/\/\*[\s\S]*?\*\//g, " ").match(/z-index:\s*([^;]+)/)[1];
    // o cabeçalho é `--z-tabs + 1`; o rail é `--z-tabs` puro, sem soma
    expect(valor.trim()).toBe("var(--z-tabs)");
  });
});

// ---------- a faixa de 560 a 1200px ----------
// O documento avisava que é "a que mais provavelmente quebra": ali o
// `.bottom-nav` já sumiu (só existe até 559px) e o rail ainda não
// apareceu. Quem serve essa faixa são os botões do cabeçalho, e eles
// PRECISAM continuar existindo lá.
describe("entre o BottomNav e o rail, o cabeçalho continua sendo o caminho", () => {
  it("os botões do cabeçalho só somem a partir do piso do rail", () => {
    const some = de(".masthead .logout-btn.desktop-only");
    expect(some.length, "sumiu a regra que tira os botões do cabeçalho no PC").toBe(1);
    const piso = some[0].contexto.match(/min-width:\s*(\d+)px/);
    expect(piso, "a regra precisa ter piso de largura").toBeTruthy();

    // o mesmo piso em que o rail aparece: um pixel de diferença deixaria
    // uma faixa sem navegação nenhuma, ou com as duas ao mesmo tempo
    // A mesma peneira do teste "ele só aparece dentro de um piso de
    // largura", lá em cima, e não `display: block` cravado: o rail virou
    // `flex` quando ganhou o rodapé de identidade (o `margin-top: auto`
    // que empurra o bloco para baixo só existe em contêiner flex). Preso
    // ao valor literal, este teste quebrava por uma troca que não tem
    // nada a ver com o piso de largura que ele guarda.
    const mostraRail = de(".rail").find((r) => /display:\s*(block|flex|grid)/.test(r.corpo));
    const pisoRail = mostraRail.contexto.match(/min-width:\s*(\d+)px/);
    expect(piso[1]).toBe(pisoRail[1]);
  });

  it("o `.bottom-nav` continua sendo só do celular", () => {
    const base = de(".bottom-nav").filter((r) => !r.contexto);
    expect(base.some((r) => /display:\s*none/.test(r.corpo))).toBe(true);
  });

  // ---------- e o "⋯ Mais" é o outro lado da mesma troca ----------
  // Os quatro destinos do menu passaram a ficar à vista no rail, então o
  // botão sai do PC — duas portas para os mesmos quatro lugares na mesma
  // tela era o que o dono mandou tirar.
  //
  // O piso precisa ser o MESMO do rail pelo motivo dos botões do
  // cabeçalho, logo acima: um pixel de diferença deixa uma faixa de
  // largura com as duas portas ao mesmo tempo — ou, do outro lado, sem
  // nenhuma. Este segundo caso é o grave: entre os dois pisos a seleção
  // múltipla ficaria sem entrada alcançável por teclado.
  it("o `⋯ Mais` some no mesmo piso em que o rail aparece", () => {
    const some = de(".subbar .menu-wrap").filter((r) => /display:\s*none/.test(r.corpo));
    expect(some.length, "o menu voltou a existir no PC, junto com o rail").toBe(1);
    const piso = some[0].contexto.match(/min-width:\s*(\d+)px/);
    expect(
      piso,
      "sem piso, o menu some no celular também — e ali ele é o único caminho"
    ).toBeTruthy();

    const mostraRail = de(".rail").find((r) => /display:\s*(block|flex|grid)/.test(r.corpo));
    const pisoRail = mostraRail.contexto.match(/min-width:\s*(\d+)px/);
    expect(piso[1], "os dois pisos divergiram: sobra uma faixa com duas portas ou nenhuma").toBe(
      pisoRail[1]
    );
  });
});

// ---------- os flutuantes não pousam sobre a navegação ----------
// `.to-top` e `.toast` são `position: fixed`: nenhum enxerga o recuo do
// `#app-view`, porque os dois se posicionam pela JANELA. E o `.to-top`
// tem `--z-fab`, acima do rail — sem o desvio, ele fica pousado em cima
// da coluna de navegação.
//
// Desviam da RESERVA, não da largura da tira: seguindo a tira, eles
// seriam a única coisa a se mexer quando ela recolhe.
describe("os flutuantes saem de cima do rail", () => {
  for (const classe of [".to-top", "body:has(#app-view.com-rail) .toast"]) {
    it(`${classe} desvia do espaço do rail, e só acima do piso`, () => {
      const desvio = regras.filter((r) => r.sel === classe && /--rail-reserva/.test(r.corpo));
      expect(desvio.length, `${classe} não desvia do rail`).toBeGreaterThan(0);
      for (const r of desvio) expect(r.contexto).toMatch(/min-width/);
    });
  }

  // Um modal aberto precisa cobrir o rail, senão a navegação continua
  // clicável por baixo do fundo escurecido.
  it("o rail fica abaixo do overlay dos modais", () => {
    const noPc = de(".rail").find((r) => /z-index/.test(r.corpo));
    expect(noPc, "o rail precisa dizer onde fica no empilhamento").toBeTruthy();
    // só a DECLARAÇÃO: o comentário desta regra cita `--z-overlay` para
    // explicar por que o rail fica abaixo dele, e casaria por engano
    const valor = noPc.corpo.replace(/\/\*[\s\S]*?\*\//g, " ").match(/z-index:\s*([^;]+)/)[1];
    expect(valor).toMatch(/--z-tabs/);
    expect(valor).not.toMatch(/--z-overlay|--z-toast|--z-fab/);
  });
});

// ---------- o rodapé de identidade ----------
// Abaixo dos três caminhos o rail ia vazio até o fim da tela. Medido no
// Chromium com o DOM real, janela de 820px: os caminhos acabam em y=232
// e o rail vai até 820 — ~590px de nada, mais vazio do que ocupado.
//
// Depois, nos dois temas, a 1200 e 1600px, aberto e recolhido:
//
//   aberto      rodapé y=741  avatar 34×34  nome y=757  chip y=775
//   recolhido   rodapé y=748  avatar 34×34  nome e chip fora
//
// E o que NÃO podia mexer, remedido nos quatro casos: o botão de
// recolher continua em y=30 e os caminhos em y=77 — as mesmas
// coordenadas de antes de o `.rail` virar flex.
describe("o rodapé ocupa o vão da coluna", () => {
  it("o rail é flex em coluna, senão o rodapé não desce", () => {
    const rail = de(".rail").find((r) => /position:\s*fixed/.test(r.corpo));
    expect(rail, "sumiu a regra do rail no PC").toBeTruthy();
    const corpo = semComentario(rail.corpo);
    expect(corpo, "sem flex, o `margin-top: auto` do rodapé não faz nada").toMatch(
      /display:\s*flex/
    );
    expect(corpo).toMatch(/flex-direction:\s*column/);
  });

  it("o rodapé é empurrado para baixo, e não posicionado à mão", () => {
    const rodape = de(".rail-rodape").find((r) => /margin-top/.test(r.corpo));
    expect(rodape, "sumiu o rodapé do rail").toBeTruthy();
    // `margin-top: auto` e não `position: absolute; bottom: 0`: assim o
    // bloco empurra em vez de flutuar, e um rail com muitos itens no
    // futuro o desce em vez de deixá-lo por cima deles.
    expect(rodape.corpo).toMatch(/margin-top:\s*auto/);
    expect(rodape.contexto).toMatch(/min-width/);
  });

  // ---------- e o rodapé não tem mais um segundo estado ----------
  // Aqui se exigia que, com a tira recolhida, o nome e o chip sumissem e
  // sobrasse o avatar. O recolher saiu (ver a nota no fim do arquivo), e
  // com ele o único estado em que o rodapé mudava de forma. Esta
  // asserção é o que restou da pergunta: nada esconde o rodapé.
  it("o rodapé não é escondido em estado nenhum", () => {
    for (const r of de(".rail-rodape")) expect(r.corpo).not.toMatch(/display:\s*none/);
  });

  // O nome de 47 letras do teste do cabeçalho cabe aqui também: numa
  // tira de 200px ele precisa reticenciar, e não empurrar o avatar para
  // fora nem esticar a altura do rodapé.
  it("nome comprido corta em vez de empurrar", () => {
    const nome = de(".rail-nome")[0];
    expect(nome, "sumiu a regra do nome").toBeTruthy();
    expect(nome.corpo).toMatch(/text-overflow:\s*ellipsis/);
    expect(nome.corpo).toMatch(/white-space:\s*nowrap/);
    // sem `min-width: 0` no pai, o item flex nasce com a largura do
    // conteúdo e o `ellipsis` nunca chega a valer
    expect(de(".rail-eu")[0].corpo).toMatch(/min-width:\s*0/);
  });

  // Toda a decisão do rodapé vive acima do piso do rail. Uma delas
  // escapando levaria o bloco para o celular, onde não há rail nenhum.
  it("nada disto alcança o celular", () => {
    const doRodape = regras.filter((r) => /\.rail-(rodape|avatar|eu|nome|streak)/.test(r.sel));
    expect(doRodape.length, "a varredura não achou o rodapé").toBeGreaterThan(0);
    for (const r of doRodape) expect(r.contexto, r.sel).toMatch(/min-width:\s*1200px/);
  });
});

// ---------- C6: a bolinha continua sendo bolinha ----------
// Perguntado se ela não deveria virar número, como o contador do mesmo
// item. Não deveria, e o motivo está no dado: `naoLidas` guarda IDS DE
// AMIGOS com mensagem não lida, não mensagens. Um "3" diria "três
// amigos" e seria lido como "três mensagens".
//
// O BottomNav já resolve os dois assim — número para convite, ponto para
// não lida —, e o rail existe para não obrigar a reaprender nada no PC.
describe("os dois avisos falam línguas diferentes de propósito", () => {
  it("a bolinha não tem texto, tem tamanho", () => {
    const ponto = de(".rail-ponto")[0];
    expect(ponto, "sumiu a bolinha").toBeTruthy();
    const corpo = semComentario(ponto.corpo);
    // um indicador que vira número perde a redondeza fixa e ganha padding
    expect(corpo).toMatch(/border-radius:\s*50%/);
    expect(corpo).toMatch(/width:\s*\d+px/);
    expect(corpo).toMatch(/height:\s*\d+px/);
  });
});

// ---------- a seção aberta ganha uma segunda marca ----------
// Marcar só invertendo tinta e papel funciona, mas a inversão é PARECIDA
// com o `:active`, que também afunda 2px e come a sombra. Parado numa
// tela, "aberto" e "sendo clicado" desenhavam quase a mesma coisa.
//
// Medido no Chromium, nos dois temas, a 1200 e 1600px, contando da borda
// esquerda do botão:
//
//   aberto      item 172px   faixa 2..5   ícone 14..33
//   recolhido   item  36px   faixa 2..5   ícone  9..28
//
// Recolhido é o caso apertado, e sobram 4px entre a faixa e o ícone.
describe("o item ativo tem faixa, além da inversão", () => {
  const faixa = () => regras.filter((r) => /\.rail-item\.ativo::before/.test(r.sel));

  it("a faixa existe e é do acento", () => {
    const rs = faixa();
    expect(rs.length, "sumiu a faixa do item ativo").toBeGreaterThan(0);
    const corpo = semComentario(rs[0].corpo);
    expect(corpo).toMatch(/background:\s*var\(--acento\)/);
    expect(corpo).toMatch(/width:\s*3px/);
    expect(rs[0].contexto).toMatch(/min-width/);
  });

  // ---------- ela ACRESCENTA, não substitui ----------
  // Sem a inversão, a faixa sozinha seria uma marca mais fraca do que a
  // que existia antes — e o item ativo pareceria menos ativo.
  it("a inversão de tinta e papel continua lá", () => {
    const ativo = de(".rail-item.ativo").find((r) => /background:/.test(r.corpo));
    expect(ativo, "sumiu a regra do item ativo").toBeTruthy();
    const corpo = semComentario(ativo.corpo);
    expect(corpo).toMatch(/background:\s*var\(--ink\)/);
    expect(corpo).toMatch(/color:\s*var\(--paper\)/);
  });

  // ---------- `::before`, e não `border-left` ----------
  // Uma borda de 3px entraria na conta da caixa e empurraria o ícone 3px
  // para dentro SÓ no item ativo: trocar de seção passaria a mexer no
  // alinhamento dos três.
  it("a faixa não ocupa espaço na caixa", () => {
    for (const r of de(".rail-item.ativo")) {
      expect(
        semComentario(r.corpo),
        "borda entra na conta da caixa e desalinha o ícone do item ativo"
      ).not.toMatch(/border-left:\s*[1-9]/);
    }
    expect(semComentario(faixa()[0].corpo)).toMatch(/position:\s*absolute/);
  });
});

// ---------- o rail deixa de parecer outro sistema ----------
// Ele era liso ao lado de um conteúdo pontilhado. A causa não era falta
// de textura: o padrão mora no `body` e o `background: var(--paper)`
// opaco do rail o cobria.
describe("a tira tem a mesma textura da página", () => {
  const doRail = () => de(".rail").find((r) => /position:\s*fixed/.test(r.corpo));

  it("a tira desenha o padrão de pontos", () => {
    const corpo = semComentario(doRail().corpo);
    expect(corpo, "a tira voltou a ser lisa").toMatch(/background-image:\s*radial-gradient/);
    expect(corpo).toMatch(/background-size:\s*16px 16px/);
  });

  // ---------- e é o MESMO padrão, não um parecido ----------
  // Uma opacidade "bem baixinha" mas diferente manteria as duas colunas
  // parecendo dois sistemas, que é justamente o que se queria resolver.
  it("é o mesmo gradiente do `body`, valor por valor", () => {
    const doBody = regras.filter((r) => r.sel === "body" && /radial-gradient/.test(r.corpo))[0];
    expect(doBody, "sumiu a textura do body").toBeTruthy();
    const tirar = (c) =>
      semComentario(c).match(/background-image:\s*(radial-gradient\([^;]+\))/)[1];
    const tamanho = (c) =>
      semComentario(c)
        .match(/background-size:\s*([^;]+)/)[1]
        .trim();
    expect(tirar(doRail().corpo)).toBe(tirar(doBody.corpo));
    expect(tamanho(doRail().corpo)).toBe(tamanho(doBody.corpo));
  });

  // O fundo continua opaco: hoje nada rola por baixo da tira, mas um
  // rail transparente deixaria de ser parede no dia em que o
  // `padding-left` do `#app-view` mudasse.
  it("a tira continua sendo uma parede opaca", () => {
    const corpo = semComentario(doRail().corpo);
    expect(corpo, "sem cor de fundo, o conteúdo aparece por baixo da navegação").toMatch(
      /background-color:\s*var\(--paper\)/
    );
    expect(corpo).not.toMatch(/background(-color)?:\s*(none|transparent)/);
  });
});

// ---------- o que saiu deste arquivo, e por quê ----------
// Sete blocos falavam do estado recolhido do rail: a medida trocada no
// ancestral, o rótulo saindo da tela em vez de sumir, o convite ganhando
// um canto próprio, o botão que não fugia do ponteiro, a transição do
// movimento e o avatar que encolhia em vez de vazar.
//
// O dono mandou tirar o recolher ("somente deixar normal"). Sumiram o
// botão, o campo na loja, a classe `rail-recolhido` e as ~30 regras que
// a usavam — e estes testes, que existiam para prender aquelas regras.
//
// O que continua guardado aqui é o que não dependia do estado: o rail
// não alcançar o celular, o cabeçalho não ser cortado por ele, os
// flutuantes saírem de cima, o rodapé ocupar o vão, a faixa do item
// ativo e a textura da tira.
