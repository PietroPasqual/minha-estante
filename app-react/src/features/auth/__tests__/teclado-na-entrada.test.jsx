import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("../../../services/authService", () => ({
  login: vi.fn(async () => ({})),
  cadastrar: vi.fn(async () => ({})),
  logout: vi.fn(async () => {}),
  recuperarSenha: vi.fn(async () => {}),
  pegarSessao: vi.fn(async () => null),
}));
vi.mock("../../../services/perfilService", () => ({ nickDisponivel: vi.fn(async () => true) }));
vi.mock("../../../lib/supabase", () => ({ sb: { auth: {} } }));

import AuthScreen from "../AuthScreen";
import Apresentacao from "../Apresentacao";

// jsdom não implementa `matchMedia` — o `useTelaLarga` vive dentro de
// try/catch por isso. Aqui ele é montado à mão para alcançar a vitrine,
// que só existe acima de 1000px. Mesmo arranjo do vitrine-entrada.test.jsx.
function comLargura(largo) {
  window.matchMedia = (consulta) => ({
    matches: largo,
    media: consulta,
    addEventListener() {},
    removeEventListener() {},
  });
}
afterEach(() => {
  cleanup();
  delete window.matchMedia;
});

const FOCAVEL = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';

// ---------- o defeito que três defesas não pegaram ----------
// Os dois `Card` de exemplo — os da apresentação e os da vitrine do PC —
// são decoração: os botões deles chamam a loja, e nesta tela não há obra
// nem sessão para eles mexerem. Havia duas defesas, e as duas erravam o
// mesmo alvo: `pointer-events: none` cobre o ponteiro, `aria-hidden`
// cobre o leitor de tela, e NENHUMA DAS DUAS cobre o teclado.
//
// Medido no navegador, antes: 18 paradas de tabulação na apresentação em
// todas as sete larguras, 16 delas dentro do `aria-hidden`; no login a
// 1440, 22 paradas e as mesmas 16. Quem entra por teclado digitava a
// senha e atravessava "Excluir Berserk", "Editar Arcane", "Diminuir
// capítulo" e mais treze botões mortos — dentro de uma região marcada
// como escondida, que é o pior dos dois mundos: o foco vai para um lugar
// que o leitor de tela se recusa a descrever.
//
// `inert` faz as três coisas de uma vez e não custa dependência. Depois:
// 2 paradas na apresentação, 6 no login, 6 no cadastro, nas duas
// larguras e nos dois temas.
describe("nenhum controle morto no caminho do teclado", () => {
  const casos = [
    ["a apresentação", () => render(<Apresentacao aoEntrar={() => {}} />)],
    [
      "o login no PC",
      () => {
        comLargura(true);
        return render(<AuthScreen />);
      },
    ],
    [
      "o cadastro no PC",
      () => {
        comLargura(true);
        return render(<AuthScreen modoInicial="cadastro" />);
      },
    ],
  ];

  for (const [nome, montar] of casos) {
    // A pergunta é geral de propósito: "toda região escondida que contém
    // focável é inerte?", e não "os dois `Card` que eu conheço têm
    // `inert`". Uma terceira região decorativa criada amanhã cai aqui
    // sozinha — que é o único jeito de este teste continuar valendo.
    it(`${nome}: toda região \`aria-hidden\` com focável dentro é inerte`, () => {
      const { container } = montar();
      const soltos = [...container.querySelectorAll('[aria-hidden="true"]')]
        .filter((r) => !r.hasAttribute("inert"))
        .flatMap((r) => [...r.querySelectorAll(FOCAVEL)])
        .map(
          (e) =>
            `${e.tagName.toLowerCase()}[${(e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 24)}]`
        );
      expect(
        soltos,
        "focável dentro de `aria-hidden` é o pior dos dois mundos: o foco vai para onde o leitor de tela não descreve"
      ).toEqual([]);
    });
  }

  // ---------- e o React 18 não escreve `inert={true}` ----------
  // Ele recusa o booleano num atributo que não conhece como booleano
  // ("Received `true` for a non-boolean attribute `inert`") e NÃO escreve
  // nada — o atributo some, silenciosamente, e o defeito volta inteiro
  // sem ninguém notar. `inert=""` é a forma que chega ao DOM.
  it("e o atributo chega mesmo ao DOM, e não só ao JSX", () => {
    comLargura(true);
    const { container } = render(<AuthScreen />);
    const vitrine = container.querySelector(".auth-vitrine");
    expect(vitrine.hasAttribute("inert"), "`inert` não chegou ao DOM").toBe(true);
    expect(vitrine.querySelectorAll(FOCAVEL).length, "a vitrine perdeu os cards").toBeGreaterThan(
      0
    );
  });
});

// ---------- a árvore de títulos ----------
// O D24 consertou estante, social e chat; as telas de entrada não foram
// olhadas. Medido antes, nas sete larguras: a apresentação ia de `H1:
// Estanty` direto para `H3: Berserk` — o título dos cards de exemplo, que
// são decoração. Não havia H2 nenhum, e os seis destaques, que PARECEM
// título (maiúsculas, 800 de peso), eram `<span>`. É o mesmo defeito do
// "Convites recebidos" no D24.
describe("a árvore de títulos não pula degrau", () => {
  // Os títulos que a tecnologia assistiva vê: subárvore inerte não conta,
  // e é por isso que os `H3: Berserk` dos cards saíram da conta em vez de
  // virarem um degrau falso. Confirmado no navegador pelo instantâneo de
  // acessibilidade do Chromium, e não só por dedução.
  const titulos = (container) =>
    [...container.querySelectorAll("h1, h2, h3, h4, h5, h6")]
      .filter((h) => !h.closest("[inert]"))
      .map((h) => ({ nivel: Number(h.tagName[1]), texto: h.textContent.trim() }));

  const semDegrauPulado = (lista) => {
    const erros = [];
    for (let i = 1; i < lista.length; i++)
      if (lista[i].nivel - lista[i - 1].nivel > 1)
        erros.push(
          `h${lista[i - 1].nivel} "${lista[i - 1].texto}" → h${lista[i].nivel} "${lista[i].texto}"`
        );
    return erros;
  };

  it("a apresentação vai de H1 a H4 passando pelo H2 e pelo H3", () => {
    const { container } = render(<Apresentacao aoEntrar={() => {}} />);
    const lista = titulos(container);
    expect(lista[0].nivel, "a marca deixou de ser o H1").toBe(1);
    // O bordão é o H2 porque ele É a seção: a frase principal da página,
    // o maior texto da tela. (Foi a tagline até o bordão chegar; ela
    // desceu para explicação, num parágrafo.)
    expect(lista[1].nivel, "o hero perdeu o H2 e a página voltou a não ter estrutura").toBe(2);
    expect(semDegrauPulado(lista), "a apresentação pula um nível").toEqual([]);
  });

  // Eram `h3` soltos embaixo do bordão. O grupo ganhou um `h3` com nome
  // ("O que dá para fazer") e os seis desceram para `h4` — continuam
  // títulos de verdade, e não `span` com cara de título, só um degrau
  // abaixo do nome da lista.
  it("e os seis destaques são títulos de verdade, um degrau abaixo do grupo", () => {
    const { container } = render(<Apresentacao aoEntrar={() => {}} />);
    const nomes = container.querySelectorAll(".apresenta-nome");
    expect(nomes.length, "os destaques sumiram").toBe(6);
    for (const n of nomes)
      expect(n.tagName, `"${n.textContent}" voltou a ser um ${n.tagName}`).toBe("H4");
    expect(container.querySelector("h3.apresenta-grupo"), "o grupo perdeu o título").toBeTruthy();
  });

  for (const [nome, modo] of [
    ["o login", "login"],
    ["o cadastro", "cadastro"],
  ]) {
    it(`${nome} abre o cartão com H2, embaixo da marca`, () => {
      comLargura(true);
      const { container } = render(<AuthScreen modoInicial={modo} />);
      const lista = titulos(container);
      expect(lista.map((x) => x.nivel)).toEqual([1, 2]);
      expect(semDegrauPulado(lista)).toEqual([]);
    });
  }
});

// ---------- e o olho da senha não envia o formulário ----------
// Ele é alcançável por Tab e anunciado (o `aria-label` já existia). O que
// importa aqui é o `type="button"`: sem ele, um `<button>` dentro de
// `<form>` é submit por padrão, e apertar Enter para revelar a senha
// mandaria o login em vez de mostrar o campo. Conferido no navegador —
// Enter nele troca `type=password` para `type=text` e não envia nada.
describe("o olho da senha", () => {
  it("é botão comum, e não o envio do formulário", () => {
    const { container } = render(<AuthScreen />);
    const olho = container.querySelector(".pass-eye");
    expect(olho.type).toBe("button");
    expect(olho.getAttribute("aria-label"), "sem rótulo, é um botão sem nome").toBeTruthy();
  });
});
