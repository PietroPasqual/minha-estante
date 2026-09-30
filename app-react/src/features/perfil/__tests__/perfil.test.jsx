import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

// Serviços trocados por dublês: este teste verifica a INTERFACE (dados
// reais vindos do estado global), não a rede.
vi.mock("../../../services/socialService", () => ({
  // A `MaratonaCard` do Perfil pergunta por ela. O dublê tem de ter a
  // mesma superfície do módulo: uma chave a menos aqui não é "não
  // usada", é `undefined()` derrubando a árvore inteira.
  estatisticasDe: vi.fn(async () => null),
  outroLado: (amizade, meuId) => (amizade.de === meuId ? amizade.para : amizade.de),
  listarAmizades: vi.fn(async () => []),
  listarGrupos: vi.fn(async () => ({ grupos: [], membros: {} })),
  nomesDe: vi.fn(async () => ({})),
  totalVisitas: vi.fn(async () => 0),
  registrarVisita: vi.fn(),
}));

import { useStore } from "../../../store/useStore";
import Perfil from "../Perfil";

const obra = (p = {}) => ({
  id: "1",
  name: "Solo Leveling",
  chapter: 12,
  status: "lendo",
  favorite: true,
  tags: [],
  cover_url: null,
  link: "",
  rating: 9,
  tipo: "manga",
  updated_at: "2026-01-04T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

describe("Perfil (seção própria)", () => {
  beforeEach(() => {
    useStore.setState({
      user: {
        id: "u1",
        email: "leitor@example.com",
        created_at: "2020-01-01T00:00:00.000Z",
        last_sign_in_at: "2026-01-01T00:00:00.000Z",
        user_metadata: { display_name: "Pietro" },
      },
      perfil: { username: "pietro_leitor", share_enabled: false, bio: "" },
      obras: [
        obra(),
        obra({ id: "2", name: "Anime X", tipo: "anime", status: "finalizado", favorite: false }),
      ],
      amizades: [{ id: "a1", de: "u1", para: "u2", status: "aceita" }],
      nomes: { u2: { nome: "Amigo Um", nick: "amigo1" } },
      atividade: {},
      naoLidas: [],
      secao: "perfil",
      abaPerfil: "perfil",
      painelConfig: null,
      carregando: false,
    });
  });
  afterEach(cleanup);

  it("mostra os dados reais do usuário na aba Perfil", () => {
    render(<Perfil />);
    expect(screen.getByText("Pietro")).toBeTruthy();
    expect(screen.getByText("Obras favoritas")).toBeTruthy();
    expect(screen.getByText("Amigo Um")).toBeTruthy();
    // uma obra favoritada (Solo Leveling) deve aparecer na vitrine.
    // Buscar pelo título sozinho traria também o card "Em exibição
    // agora", que lista a mesma obra por outro motivo — daí olhar
    // dentro da grade de favoritos.
    const grade = document.querySelector(".perfil-fav-grid");
    expect(grade.querySelector('[title="Editar Solo Leveling"]')).toBeTruthy();
  });

  // A aba Configurações abre no ÍNDICE (seis categorias); o formulário
  // da conta fica um toque abaixo, em "Sua conta".
  it("troca para a aba Configurações e mostra o formulário da conta", () => {
    render(<Perfil />);
    fireEvent.click(screen.getByRole("tab", { name: "Configurações" }));
    fireEvent.click(screen.getByRole("button", { name: "Sua conta" }));
    expect(screen.getByLabelText("Nome de usuário")).toBeTruthy();
    expect(screen.getByLabelText("E-mail da conta")).toBeTruthy();
  });

  it("um atalho externo consegue abrir Configurações diretamente", () => {
    useStore.setState({ abaPerfil: "config", painelConfig: "conta" });
    render(<Perfil />);
    expect(screen.getByRole("tab", { name: "Configurações" }).getAttribute("aria-selected")).toBe(
      "true"
    );
    expect(screen.getByLabelText("Nome de usuário")).toBeTruthy();
  });

  it("deixa a organização só em Configurações › Aparência e esconde a retrospectiva", () => {
    useStore.setState({ ordemModulosAberta: false });
    render(<Perfil />);

    expect(screen.queryByRole("button", { name: /Retrospectiva de/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Arrumar o perfil" })).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "Configurações" }));
    fireEvent.click(screen.getByRole("button", { name: "Aparência" }));
    const organizar = screen.getByRole("button", { name: "Arrumar o perfil" });
    fireEvent.click(organizar);

    expect(useStore.getState().ordemModulosAberta).toBe(true);
  });

  // ---------- as três famílias, do lado do DOM ----------
  // O `perfil-painel.test.js` guarda que os TRÊS PESOS são diferentes no
  // CSS. Este guarda a outra metade: que cada bloco está na família
  // certa. As duas juntas é que impedem o painel de voltar a ser nove
  // cartões iguais — um CSS com três famílias e todo mundo na mesma não
  // adianta nada.
  it("todo cartão pertence a exatamente uma família", () => {
    render(<Perfil />);
    const FAMILIAS = ["perfil-identidade", "perfil-acervo", "perfil-manutencao"];
    const cartoes = [...document.querySelectorAll(".perfil-card")];
    expect(cartoes.length, "a varredura não achou cartão nenhum").toBeGreaterThan(5);

    // A contagem exata não serve como asserção: vários módulos não são
    // desenhados quando não há o que mostrar (sem sequência, sem título
    // em uso, sem obra no ar). O que vale sempre é que nenhum cartão
    // fique sem peso declarado — um cartão sem família volta a ter o
    // desenho genérico e desmancha a hierarquia em silêncio.
    const semFamilia = cartoes
      .filter((c) => !FAMILIAS.some((f) => c.classList.contains(f)))
      .map((c) => c.className);
    expect(semFamilia, "cartão sem família volta ao peso genérico").toEqual([]);

    const duas = cartoes
      .filter((c) => FAMILIAS.filter((f) => c.classList.contains(f)).length > 1)
      .map((c) => c.className);
    expect(duas, "duas famílias no mesmo cartão: o peso vira o da última regra").toEqual([]);

    // As duas primeiras precisam estar REPRESENTADAS: com uma delas
    // vazia, o painel volta a ter um peso só sem nada acusar.
    //
    // A terceira não entra nesta conta, e não é descuido: na aba Perfil
    // a manutenção é só o cartão de apoio, e ele não existe sem
    // configuração (ver `lib/apoio.js`). O resto da família mora na aba
    // Configurações, que este teste não monta. A varredura de "cartão
    // sem família" acima já cobre o caso de ele aparecer sem peso.
    for (const f of ["perfil-identidade", "perfil-acervo"])
      expect(
        cartoes.some((c) => c.classList.contains(f)),
        `nenhum cartão na família ${f}`
      ).toBe(true);
  });

  // ---------- o recolher desceu para o MÓDULO ----------
  // A primeira versão recolhia a ZONA inteira pelo cabeçalho "Acervo",
  // porque os cinco módulos ainda não recolhiam sozinhos — e o commit
  // que fez isso registrou a troca, com o que ela custava: não dava para
  // fechar só o Diário deixando os números abertos.
  //
  // Agora cada módulo tem o próprio botão. O cabeçalho da zona ficou,
  // mas SEM recolher: com os dois, seriam quase a mesma coisa oferecida
  // duas vezes a 40px de distância — a mesma objeção que tirou o
  // "⋯ Mais" do PC quando o rail passou a dar os mesmos quatro caminhos.
  it("cada módulo do acervo recolhe sozinho", () => {
    render(<Perfil />);
    const botao = screen.getByRole("button", { name: "Recolher Favoritos" });
    const corpo = document.querySelector("#favoritos-corpo");
    expect(corpo.hasAttribute("hidden")).toBe(false);

    fireEvent.click(botao);
    // `hidden`, e não escondido por CSS: recolhido de verdade sai da
    // árvore de acessibilidade junto.
    expect(document.querySelector("#favoritos-corpo").hasAttribute("hidden")).toBe(true);
    expect(screen.getByRole("button", { name: "Mostrar Favoritos" })).toBeTruthy();
  });

  // Cinco botões chamados "Recolher" numa coluna de cinco módulos não
  // dizem nada a quem lê a tela. Cada um nomeia o próprio bloco.
  it("e o botão de cada um diz qual bloco fecha", () => {
    render(<Perfil />);
    const nomes = screen
      .getAllByRole("button", { name: /^Recolher / })
      .map((b) => b.getAttribute("aria-controls"));
    expect(new Set(nomes).size, "dois módulos com o mesmo corpo").toBe(nomes.length);
    expect(nomes.length, "os cinco módulos do acervo recolhem").toBeGreaterThanOrEqual(3);
  });

  // Os DOIS cartões de estatísticas vivem na mesma tela e precisam
  // lembrar do próprio estado separadamente — daí o id sair do tipo.
  it("os dois cartões de números não compartilham o estado", () => {
    render(<Perfil />);
    expect(document.querySelector("#stats-anime-corpo")).toBeTruthy();
    expect(document.querySelector("#stats-manga-corpo")).toBeTruthy();
  });

  it("e cada um lembra disso na próxima visita", () => {
    // Explícito, e não herdado do teste anterior: o estado inicial sai
    // do `localStorage`, então um teste que dependesse do que o vizinho
    // deixou lá passaria ou falharia pela ordem de execução.
    localStorage.setItem("perfil:modulo:diario", "0");
    render(<Perfil />);
    fireEvent.click(screen.getByRole("button", { name: "Recolher Diário" }));
    expect(localStorage.getItem("perfil:modulo:diario")).toBe("1");
  });

  // ---------- o gráfico não pode depender só de cor ----------
  // As barras de status são cinco faixas coloridas; quem não distingue
  // as cores (ou lê a tela) precisa da mesma informação em texto. A
  // legenda é essa alternativa, e ela traz rótulo E número — não só o
  // ponto colorido.
  it("as barras de status têm alternativa em texto", () => {
    render(<Perfil />);
    const linhas = [...document.querySelectorAll(".perfil-legend-row")];
    expect(linhas.length, "sumiu a legenda das barras").toBeGreaterThan(0);
    for (const l of linhas) {
      expect(l.querySelector(".perfil-legend-label").textContent.trim().length).toBeGreaterThan(0);
      expect(l.querySelector(".perfil-legend-val").textContent.trim().length).toBeGreaterThan(0);
    }
  });
});
