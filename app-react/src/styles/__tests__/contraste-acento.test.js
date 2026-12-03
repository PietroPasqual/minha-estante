import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

// ---------- por que este arquivo calcula em vez de olhar ----------
// Nenhum teste da suíte olhava COR. Dava para deixar o tema escuro
// inteiro com texto branco sobre acento — contraste de 2.24 a 3.15, todos
// abaixo do mínimo de 4.5 — e os 1832 testes continuavam verdes.
//
// Medido no Chromium, o defeito era do tema todo e não de um selo: red
// 3.09, green 2.24, blue 3.01, purple 3.15, social 2.42. A correção foi
// um token só (`--sobre-acento`), escuro no tema escuro.
//
// O cálculo aqui é o do WCAG, e roda em cima dos valores que estão no
// arquivo. Não precisa de navegador e não depende de eu lembrar de
// remedir.

const luminancia = (hex) => {
  // ---------- `#fff` tem TRÊS dígitos ----------
  // A primeira versão fazia `parseInt("fff", 16)` = 4095 e lia isso como
  // rgb(0, 15, 255) — um azul. O teste acusou "social deu 1.39" onde o
  // valor real é 6.02, e o defeito era do medidor, não do CSS.
  //
  // A forma curta é legítima em CSS e é justamente a que
  // `--sobre-acento: #fff` usa, então expandir aqui não é detalhe.
  const curto = hex.length === 4;
  const cheio = curto
    ? "#" +
      hex
        .slice(1)
        .split("")
        .map((c) => c + c)
        .join("")
    : hex;
  const n = parseInt(cheio.slice(1), 16);
  const canais = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * canais[0] + 0.7152 * canais[1] + 0.0722 * canais[2];
};

const contraste = (a, b) => {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return +((claro + 0.05) / (escuro + 0.05)).toFixed(2);
};

// O arquivo tem três blocos de variáveis: o claro, o do
// `prefers-color-scheme: dark` e o do `[data-theme="dark"]`. Os dois
// últimos precisam ser idênticos — quem escolhe o tema à mão tem de ver
// a mesma coisa de quem deixa no automático.
//
// ---------- por que o parser, e não `indexOf` ----------
// Estes três blocos eram recortados por posição de texto, e o recorte
// mentia de três jeitos diferentes:
//
//   - o "escolhido" era `css.slice(css.indexOf('[data-theme="dark"]'))`,
//     ou seja, do primeiro casamento até o FIM DO ARQUIVO. Um `--red:`
//     declarado 3000 linhas abaixo, em qualquer regra de componente,
//     podia ser lido como se fosse o token do tema;
//   - o "claro" era tudo antes do `@media`, e só acertava porque o
//     `:root` é o primeiro do arquivo;
//   - e `indexOf` devolve -1 quando não acha. `slice(0, -1)` e
//     `slice(-1)` não estouram: devolvem quase tudo e o último
//     caractere. Renomear o `@media` não quebraria o teste — ele
//     passaria a medir outra coisa, em silêncio.
//
// `analisarCss` responde "onde esta regra mora" de verdade, contando
// chaves. O bloco vira o corpo da regra, e não uma fatia de texto.
const REGRAS = analisarCss(css);
const corpoDe = (sel, contexto = "") => {
  const r = REGRAS.find((x) => x.sel === sel && x.contexto === contexto);
  return r ? r.corpo : null;
};

const blocos = {
  claro: corpoDe(":root"),
  automatico: corpoDe(':root:not([data-theme="light"])', "@media (prefers-color-scheme: dark)"),
  escolhido: corpoDe(':root[data-theme="dark"]'),
};

const token = (bloco, nome) => {
  const m = blocos[bloco].match(new RegExp(`--${nome}:\\s*(#[0-9A-Fa-f]{3,8})`));
  return m && m[1];
};

// Antes de qualquer medida: se um bloco não foi encontrado, todo o resto
// deste arquivo mediria `null` e falharia por um motivo que não é o
// verdadeiro. Esta é a conferência que diz que o recorte achou os três.
describe("os três blocos de tema existem", () => {
  for (const nome of ["claro", "automatico", "escolhido"]) {
    it(`o bloco ${nome} foi encontrado`, () => {
      expect(
        blocos[nome],
        `o seletor do bloco ${nome} mudou: o resto do arquivo mediria o nada`
      ).toBeTruthy();
    });
  }
});

const ACENTOS = ["red", "green", "blue", "purple", "social"];

describe("texto sobre cor cheia passa no mínimo do WCAG", () => {
  it("o token existe nos três blocos", () => {
    for (const bloco of Object.keys(blocos)) {
      expect(token(bloco, "sobre-acento"), `--sobre-acento faltou no bloco ${bloco}`).toBeTruthy();
    }
  });

  // Os dois blocos escuros descrevem o MESMO tema. Divergir aqui daria
  // uma tela para quem escolhe no botão e outra para quem deixa no
  // automático do sistema.
  it("os dois blocos escuros combinam", () => {
    for (const nome of [...ACENTOS, "sobre-acento"]) {
      expect(token("automatico", nome), nome).toBe(token("escolhido", nome));
    }
  });

  for (const bloco of ["claro", "escolhido"]) {
    for (const acento of ACENTOS) {
      it(`${bloco}: ${acento} com --sobre-acento em cima`, () => {
        const fundo = token(bloco, acento);
        const texto = token(bloco, "sobre-acento");
        const v = contraste(texto, fundo);
        // 4.5 é o mínimo do WCAG AA para texto pequeno, que é o caso dos
        // selos, chips e abas — 10 a 12px, mesmo em negrito.
        expect(v, `${acento} deu ${v} sobre ${fundo} com texto ${texto}`).toBeGreaterThanOrEqual(
          4.5
        );
      });
    }
  }
});

// ---------- o detector, e o que ele NÃO alcança ----------
// A troca original varreu as regras procurando `background: var(--acento)`
// e `color: #fff` na MESMA regra, e trocou 27. Faltaram duas: `.tab.active`
// define a cor do texto numa regra e recebe o fundo de outra
// (`.tab.active[data-tab="lendo"]`). Só apareceu ao remedir no navegador.
//
// Por isso são duas conferências: a genérica, que pega o padrão comum, e
// a lista fixa dos casos partidos, que nenhuma varredura de regra isolada
// encontraria.
describe("nenhuma regra volta a escrever o branco à mão", () => {
  const regras = css.match(/[^{}]+\{[^{}]*\}/g) || [];
  const comAcento = /background:\s*var\(--(red|green|blue|purple|social|gold)\)/;

  it("cor do texto e fundo de acento na mesma regra", () => {
    const ruins = regras
      .filter((r) => comAcento.test(r) && /color:\s*#fff/i.test(r))
      .map((r) => r.split("{")[0].trim().replace(/\s+/g, " "));
    expect(ruins).toEqual([]);
  });

  // Lista fixa porque a varredura acima não os encontra: o fundo mora em
  // outra regra. Se aparecer um terceiro caso assim, ele entra aqui à mão.
  //
  // E apareceram mais dois: a pílula de status do card e a da estante de
  // outra pessoa. As duas pintam o fundo por status (`.status-select.lendo`
  // …) e o texto na regra base — e continuavam brancas no tema escuro,
  // de 2.24 a 3.09 de contraste, até uma foto do Finalizado travado.
  for (const seletor of [
    ".tab.active",
    ".tab.tab-social.active",
    ".status-select",
    ".status-static",
  ]) {
    it(`${seletor} usa o token`, () => {
      // pelo parser: `indexOf(seletor)` acha o primeiro casamento de
      // TEXTO — que pode estar dentro de um comentário ou de um seletor
      // mais longo — e `indexOf("}")` para na primeira chave, que nem
      // sempre é a que fecha a regra.
      const corpo = corpoDe(seletor);
      expect(corpo, `${seletor} sumiu`).toBeTruthy();
      expect(corpo).toContain("var(--sobre-acento)");
      expect(corpo).not.toMatch(/color:\s*#fff/i);
    });
  }
});

// ---------- toda aba social ativa precisa de fundo cheio ----------
// `.tab.tab-social.active` dá `color: var(--sobre-acento)` a QUALQUER aba
// social ativa — mas esse token só lê bem em cima de uma cor CHEIA. Cada aba
// ganha essa cor cheia numa regra `.tab.active[data-tab=…]` própria; sem
// ela, o texto não fica errado — fica sem fundo nenhum por baixo, e no tema
// escuro (onde --sobre-acento é quase preto) some contra o fundo quase
// transparente do `.tab-social`, sobrando só a sombra deslocada do
// `.active`, como uma pílula vazia. Foi o que aconteceu com o Feed antes de
// ele virar seção própria (ver HomePage.jsx) e sair daqui de vez.
//
// Nenhum teste de contraste (acima) pega isso: ele mede o PAR de tokens, não
// se a regra que aplicaria esse par numa aba existe. Por isso esta lista é
// fixa e nomeada — as abas que TabsSocial.jsx realmente renderiza —, e não
// um cálculo: se uma aba nova nascer sem essa regra, o teste cai e obriga a
// decisão consciente, em vez de a aba ficar ilegível até alguém notar no
// aparelho.
describe("toda aba social ativa tem fundo cheio, não só a sombra", () => {
  const ABAS_SOCIAIS = ["amigos", "trilha", "ranking"];

  for (const id of ABAS_SOCIAIS) {
    it(`data-tab="${id}" define background: var(--social)`, () => {
      const seletor = `.tab.active[data-tab="${id}"]`;
      const corpo = corpoDe(seletor);
      expect(corpo, `${seletor} sumiu`).toBeTruthy();
      expect(corpo).toContain("var(--social)");
    });
  }
});

// ---------- o aviso não pode sumir dentro da aba que ele avisa ----------
// O `.con-badge` conta convite parado e mensagem nova, e é `background:
// var(--red)` em qualquer lugar. Na aba social ATIVA o fundo também é
// `var(--red)`: medido no Chromium, a razão entre a pílula e a aba dava
// 1.00 nos dois temas — a pílula não ficava fraca, deixava de existir.
// Sobrava um número solto ao lado do `.count`, e o par lia-se como "2 1".
//
// Nenhum teste pegava: os de cima medem o par TEXTO/FUNDO do token, e o
// texto do badge continuava legível (5.94). O que estava errado era a
// pílula contra o que está ATRÁS dela.
//
// Este bloco guarda a regra que separa os dois, e guarda também a razão
// de ela existir: badge e count não podem ter o mesmo fundo na aba
// ativa, senão o aviso vira gêmeo da contagem e a hierarquia se perde.
describe("na aba social ativa, o aviso continua sendo um aviso", () => {
  const ativa = (sel) => corpoDe(`.tab.tab-social.active ${sel}`);

  // A inversão tem de seguir o MESMO token do fundo da aba. Enquanto os
  // dois eram `--red` isso era automático; agora que a aba usa
  // `--acento`, deixar a pílula em `--red` a faria voltar a sumir para
  // quem escolhesse um vermelho, e a deixaria vermelha dentro de uma aba
  // verde para todo o resto.
  it("o badge inverte, e inverte no mesmo token da aba", () => {
    const corpo = ativa(".con-badge");
    expect(corpo, "sumiu a regra que salva o aviso na aba aberta").toBeTruthy();
    expect(corpo).toMatch(/background:\s*var\(--sobre-acento\)/);
    expect(corpo).toMatch(/color:\s*var\(--acento\)/);
    expect(corpoDe(".tab.tab-social.active"), "o fundo da aba mudou de token").toMatch(
      /background:\s*var\(--acento\)/
    );
  });

  // ---------- o count usa os mesmos dois valores da estante ----------
  // A primeira saída deixou o `.count` em contorno para ele não virar
  // gêmeo do aviso. O dono comparou as duas fileiras lado a lado e
  // preferiu a da estante: "deixar os botões trilha e amigos como esse
  // de lendo". A asserção mudou junto com a decisão, e ficou mais forte:
  // não guarda mais uma forma escolhida por mim, guarda que as duas
  // fileiras de aba do app dizem a MESMA coisa do mesmo jeito.
  it("o count da aba social aberta é o mesmo da estante", () => {
    const social = ativa(".count");
    const estante = corpoDe(".tab.active .count");
    expect(social, "sumiu a regra do count na aba social aberta").toBeTruthy();
    expect(estante, "sumiu a regra do count na aba da estante").toBeTruthy();
    const par = (corpo) => ({
      fundo: (corpo.match(/background:\s*([^;]+)/) || [])[1]?.trim(),
      tinta: (corpo.match(/color:\s*([^;]+)/) || [])[1]?.trim(),
    });
    expect(par(social)).toEqual(par(estante));
  });

  // ---------- e por que a regra precisa existir mesmo assim ----------
  // `.tab.tab-social .count` (a versão da aba FECHADA) tem a mesma
  // especificidade que `.tab.active .count` e vem depois no arquivo — em
  // empate, quem vem por último vence. Sem uma regra de especificidade
  // maior, a aba aberta herda a pílula da aba fechada: medido, a
  // contagem saía em `rgba(--ink, 0.12)` com texto `--muted` em cima do
  // vermelho.
  it("a regra é mais específica que a da aba fechada", () => {
    const fechada = REGRAS.findIndex((r) => r.sel === ".tab.tab-social .count");
    const aberta = REGRAS.findIndex((r) => r.sel === ".tab.tab-social.active .count");
    expect(fechada, "sumiu a regra da aba social fechada").toBeGreaterThan(-1);
    expect(
      aberta,
      "a aba social aberta perdeu a regra própria do count e vai herdar a da fechada"
    ).toBeGreaterThan(-1);
  });

  it("os dois não dividem o mesmo fundo", () => {
    const fundo = (corpo) => (corpo.match(/background:\s*([^;]+)/) || [])[1]?.trim();
    expect(fundo(ativa(".con-badge"))).not.toBe(fundo(ativa(".count")));
  });
});
