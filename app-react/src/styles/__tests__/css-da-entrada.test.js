import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { arquivosDeCodigo, classesDe } from "./classes-usadas.js";

// ---------- as regras da entrada que ninguém aplicava ----------
// `.auth-msg.err { color: var(--red) }` e `.auth-msg.ok { color:
// var(--green) }` moravam no `index.css` desde que a tela nasceu, e
// NENHUMA DAS DUAS era aplicada: o JSX escrevia `className="auth-msg"` e
// mais nada. Na tela, "Email ou senha inválidos", "Entrando…" e "Conta
// criada!" saíam exatamente iguais.
//
// O `classes-usadas.js` existe justamente para pegar isso, e pegaria —
// só que ele era chamado por três testes (estante, social, modais) e
// nenhum deles olha para a entrada. Este arquivo fecha esse buraco.
//
// A pergunta que ele faz é uma só, nos dois sentidos:
//
//   toda classe que o CSS da entrada pinta é usada por alguém?
//   toda classe que o JSX da entrada usa é pintada em algum lugar?
//
// A primeira pega regra morta (o defeito acima). A segunda pega tela sem
// estilo, que é o erro simétrico e o mais visível dos dois.

const raiz = resolve(process.cwd(), "src");
const css = readFileSync(join(raiz, "styles/index.css"), "utf8");
const usadasNoCodigo = classesDe(arquivosDeCodigo(raiz));

// As classes que só a porta de entrada usa. Não é a lista de tudo que
// aparece nas três telas — `btn-primary`, `field` e `link-btn` são do app
// inteiro e não são assunto daqui.
const DA_ENTRADA = [
  "auth-msg",
  "auth-msg-slot",
  "err",
  "ok",
  "trabalhando",
  "auth-card",
  "auth-wrap",
  // As abas do topo do cartão substituíram o `.auth-switch` do rodapé; o
  // "esqueci" ganhou linha própria embaixo da senha; o "← Voltar" só
  // existe para quem veio da apresentação; e a promessa da faixa do meio
  // e a frase da vitrine passaram a ser bordão + tagline.
  "auth-coluna",
  "auth-topo",
  "auth-abas",
  "auth-aba",
  "auth-esqueci",
  "auth-voltar",
  "auth-promessa",
  "auth-promessa-bordao",
  "auth-promessa-tagline",
  "auth-actions",
  "auth-vitrine",
  "auth-vitrine-frase",
  "auth-vitrine-tagline",
  "auth-vitrine-cards",
  // Os dois avisos embaixo de campo (@nick e senha) passaram a dividir
  // a mesma classe e a mesma gramática de marcadores.
  "auth-aviso",
  "nick-prefix",
  "pass-wrap",
  "pass-eye",
  "label-hint",
  "com-vitrine",
  // Nasceu como `style={{ color: "var(--muted)" }}` inline no "Esqueci
  // minha senha", onde nenhum teste a alcançava.
  "suave",
  // O "Esqueci minha senha" passou a dizer o endereço de destino, e
  // email longo precisa poder quebrar.
  "destino",
];

describe("nenhuma regra da entrada pinta uma classe que ninguém usa", () => {
  for (const classe of DA_ENTRADA) {
    it(`\`.${classe}\` é usada por algum componente`, () => {
      expect(
        usadasNoCodigo.has(classe),
        `\`.${classe}\` está no CSS e em nenhum JSX — ou ganha dono, ou sai`
      ).toBe(true);
    });
  }
});

// ---------- e o caminho inverso NÃO cabe neste helper ----------
// A pergunta simétrica — "toda classe escrita no JSX é pintada em algum
// lugar?" — seria valiosa, e eu a escrevi antes de medir. Ela não
// funciona com o `classesDe`: ele extrai TODO token de texto do atributo,
// e num `className={`pass-eye ${verSenha ? "on" : ""}`}` isso inclui
// `verSenha`. O teste acusava `verSenha`, `calma` e `ver` como classes
// sem estilo — três falsos positivos e nenhum defeito.
//
// Ele serve para a pergunta que os outros três testes fazem (quem usa
// esta classe?), onde um token a mais não atrapalha. Para o inverso
// seria preciso um segundo leitor, que distinguisse literal de
// identificador — e isso é um arquivo novo, não uma linha aqui.

describe("os três estados da mensagem são distinguíveis sem cor", () => {
  // Vermelho e verde são a mesma coisa para quem não distingue os dois,
  // e o mesmo cinza no preto e branco. O marcador antes do texto é o que
  // diz o estado sem depender de cor nenhuma — se ele sumir, a tela volta
  // a ter três notícias com a mesma cara para parte das pessoas.
  const corpoDe = (seletor) => {
    const m = css.match(new RegExp(`\\${seletor}\\s*\\{([^}]*)\\}`));
    expect(m, `${seletor} não existe mais`).toBeTruthy();
    return m[1];
  };

  for (const estado of ["err", "ok", "trabalhando"]) {
    it(`\`.auth-msg.${estado}\` tem marcador próprio, além da cor`, () => {
      const corpo = corpoDe(`.auth-msg.${estado}::before`);
      expect(corpo, "sem `content`, não há forma nenhuma").toMatch(/content:\s*"[^"]+"/);
    });
  }

  it("e os três marcadores são diferentes entre si", () => {
    const conteudos = ["err", "ok", "trabalhando"].map(
      (e) => corpoDe(`.auth-msg.${e}::before`).match(/content:\s*"([^"]+)"/)[1]
    );
    expect(new Set(conteudos).size, "dois estados com o mesmo marcador").toBe(3);
  });

  it("e a regra do vazio vem DEPOIS das três, senão ela não vale", () => {
    // `.auth-msg:empty::before` e `.auth-msg.err::before` têm a mesma
    // especificidade (0,2,0). Escrita antes, a do vazio perde para as
    // três e vira letra morta — e foi assim que ela nasceu: um `!`
    // vermelho aparecia embaixo do campo de senha com o formulário
    // limpo. Só a renderização pegou; nenhum teste olhava para ordem.
    const vazio = css.indexOf(".auth-msg:empty::before");
    expect(vazio, "a regra do vazio sumiu").toBeGreaterThan(-1);
    for (const estado of ["err", "ok", "trabalhando"]) {
      expect(
        css.indexOf(`.auth-msg.${estado}::before`),
        `\`.${estado}\` está escrita depois do \`:empty\` e vence dele`
      ).toBeLessThan(vazio);
    }
  });

  it("o marcador some quando a região está vazia", () => {
    // As duas regiões vivas ficam sempre no DOM para o `aria-live`
    // funcionar. Sem esta regra, a vazia mostraria um `!` solto embaixo
    // do campo — um erro que não existe.
    expect(css).toMatch(/\.auth-msg:empty::before\s*\{\s*content:\s*none/);
  });
});

// ---------- e o fim do caminho tem peso próprio ----------
// Os dois sucessos desta tela — "Conta criada!" e "Enviamos um link de
// recuperação" — mandam a pessoa para a caixa de entrada dela. É a única
// vez em que ela precisa SAIR do app para continuar, e a forma saía com os
// mesmos 13px de "Entrando…".
describe("o sucesso é bloco, e não mais uma linha", () => {
  const corpoOk = () => {
    const m = css.match(/\n\s*\.auth-msg\.ok\s*\{([^}]*)\}/);
    expect(m, "`.auth-msg.ok` deixou de existir").toBeTruthy();
    return m[1];
  };

  it("tem borda e ar em volta, e não só cor", () => {
    const corpo = corpoOk();
    expect(corpo, "sem borda, é uma linha colorida como as outras").toMatch(/border:/);
    expect(corpo, "sem respiro, o bloco não se separa do formulário").toMatch(/padding:/);
  });

  it("e corpo maior que o das outras duas mensagens", () => {
    // `.auth-msg` são 13px. O sucesso tem de ler como conclusão, não como
    // rodapé.
    const base = Number(css.match(/\.auth-msg\s*\{[^}]*font-size:\s*(\d+)px/)[1]);
    const ok = Number(corpoOk().match(/font-size:\s*(\d+)px/)[1]);
    expect(ok, "o sucesso saiu do mesmo tamanho das outras").toBeGreaterThan(base);
  });

  it("mas continua verde e com o `✓`, porque a gramática não muda", () => {
    expect(corpoOk()).toMatch(/color:\s*var\(--green\)/);
    expect(css).toMatch(/\.auth-msg\.ok::before\s*\{[^}]*content:\s*"✓"/);
  });
});

// ---------- o campo errado é marcado, e não só descrito ----------
// "Esse e-mail já tem conta" saía embaixo do botão, e os quatro campos
// acima continuavam idênticos. Quem decide qual campo é o
// `features/auth/campoDoErro.js`; o `aria-invalid` é o gancho, e é o mesmo
// para os olhos e para o leitor de tela — sem uma classe paralela dizendo
// a mesma coisa por fora.
describe("o campo marcado pelo erro se vê", () => {
  it("`aria-invalid` pinta a borda do campo", () => {
    const m = css.match(/input\[aria-invalid="true"\]\s*\{([^}]*)\}/);
    expect(m, "a marcação do campo com erro sumiu do CSS").toBeTruthy();
    expect(m[1], "sem cor de borda, a marca não aparece").toMatch(/border-color:\s*var\(--red\)/);
  });
});
