import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const { logout } = vi.hoisted(() => ({ logout: vi.fn(async () => {}) }));

vi.mock("../../services/authService", () => ({
  logout: (...args) => logout(...args),
}));

vi.mock("../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => c),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
  alternarEstantePublica: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
}));
vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../../store/useStore";
import RailNav from "../RailNav";
import BottomNav from "../BottomNav";

const sairComSegurancaOriginal = useStore.getState().sairComSeguranca;

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: { display_name: "Pietro" },
    obras: [],
    amizades: [],
    grupos: [],
    naoLidas: [],
    railRecolhido: false,
    toast: null,
    streak: { atual: 0, hojeLido: false },
    secao: "lib",
    abaPerfil: "perfil",
    saindo: false,
    sairComSeguranca: sairComSegurancaOriginal,
    // ---------- este precisa ser zerado, e o motivo é sutil ----------
    // O `cleanup` desmonta o componente, mas a loja é módulo e sobrevive
    // entre testes: `setState` MESCLA, então o que um teste liga fica
    // ligado para o próximo.
    //
    // Morde aqui de verdade: o teste "nenhum botão leva ao Feed" clica em
    // TODOS os botões do rail, e um deles passou a ser o de arquivadas.
    // Sem esta linha ele deixava `mostrarArquivadas: true`, e os testes
    // seguintes procuravam "Ver arquivadas" num botão que já dizia
    // "Sair do arquivo".
    mostrarArquivadas: false,
    // Mesma armadilha, e o quarto atalho a pisou de novo: "Selecionar"
    // também é botão do rail, e o teste que clica em todos deixava a
    // seleção ligada para o teste seguinte — que então achava "Sair da
    // seleção" onde procurava "Selecionar".
    selecionadas: [],
    statsAberto: false,
    roletaAberta: false,
    // fixo em português: o padrão real vem do idioma do navegador, e o
    // jsdom fala "en-US" — sem isto os textos abaixo quebrariam
    idioma: "pt",
    ...p,
  });

afterEach(() => {
  cleanup();
  logout.mockReset();
  logout.mockResolvedValue(undefined);
});

// ---------- a coluna da esquerda é a navegação do PC ----------
// Ela é escondida por CSS abaixo de 1200px. Em jsdom não existe layout,
// então tudo aqui a enxerga em qualquer largura: quem responde pelo "não
// aparece no celular" é o rail-no-pc.test.js, que lê o CSS.
describe("o rail dá os três caminhos", () => {
  const botao = (texto) => screen.getByText(texto).closest("button");

  it("Estante, Social e Perfil aparecem", () => {
    montar();
    render(<RailNav />);
    expect(screen.getByText("Estante")).toBeTruthy();
    expect(screen.getByText("Social")).toBeTruthy();
    expect(screen.getByText(/perfil/i)).toBeTruthy();
  });

  it("Estante troca a seção para 'lib'", () => {
    montar({ secao: "social" });
    render(<RailNav />);
    fireEvent.click(botao("Estante"));
    expect(useStore.getState().secao).toBe("lib");
  });

  it("Social troca a seção para 'social'", () => {
    montar();
    render(<RailNav />);
    fireEvent.click(botao("Social"));
    expect(useStore.getState().secao).toBe("social");
  });

  it("Perfil abre o perfil (pela ação própria, não pelo setSecao cru)", () => {
    montar();
    render(<RailNav />);
    fireEvent.click(botao(/perfil/i));
    expect(useStore.getState().secao).toBe("perfil");
  });

  // ---------- e nenhum leva ao Feed ----------
  // O par dos testes que já existem no bottom-nav e no masthead-nav-pc:
  // o rail é a terceira porta, e é por ela que um `setSecao("feed")` de
  // volta religaria a seção sem querer. Ver uiSlice.js.
  it("nenhum botão leva ao Feed", () => {
    montar();
    const { container } = render(<RailNav />);
    expect(screen.queryByText(/feed/i)).toBeNull();
    for (const b of container.querySelectorAll("button")) {
      fireEvent.click(b);
      expect(useStore.getState().secao).not.toBe("feed");
    }
  });

  // ---------- o rail e o BottomNav são a MESMA navegação ----------
  // O ponto do rail é que quem aprendeu a navegar no celular não
  // reaprende nada no PC. Se um ganhar um caminho que o outro não tem,
  // ou trocar a ordem, isso deixa de ser verdade — e nada mais acusaria.
  it("os mesmos caminhos do BottomNav, na mesma ordem", () => {
    montar();
    const { container: r } = render(<RailNav />);
    const doRail = [...r.querySelectorAll("[data-nav]")].map((e) => e.dataset.nav);
    cleanup();
    montar();
    const { container: b } = render(<BottomNav />);
    const doBottom = [...b.querySelectorAll("[data-nav]")].map((e) => e.dataset.nav);
    expect(doRail).toEqual(doBottom);
    expect(doRail).toEqual(["lib", "social", "perfil"]);
  });
});

describe("o rail marca a seção aberta", () => {
  const botao = (texto) => screen.getByText(texto).closest("button");

  it("na estante, só o botão Estante fica marcado", () => {
    montar({ secao: "lib" });
    render(<RailNav />);
    expect(botao("Estante").className).toContain("ativo");
    expect(botao("Social").className).not.toContain("ativo");
    expect(botao(/perfil/i).className).not.toContain("ativo");
  });

  it("trocar de seção move a marca junto", () => {
    montar({ secao: "lib" });
    render(<RailNav />);
    fireEvent.click(botao("Social"));
    expect(botao("Social").className).toContain("ativo");
    expect(botao("Estante").className).not.toContain("ativo");
  });

  // A inversão de cor não chega a quem usa leitor de tela.
  it("quem não vê a cor recebe `aria-current`", () => {
    montar({ secao: "social" });
    render(<RailNav />);
    expect(botao("Social").getAttribute("aria-current")).toBe("page");
    expect(botao("Estante").getAttribute("aria-current")).toBeNull();
  });
});

// ---------- os avisos precisam existir em TODA porta ----------
// Convite parado e mensagem não lida já aparecem no BottomNav e (o
// convite) no cabeçalho. Faltando aqui, ficariam invisíveis para quem
// usa o PC, que é justamente quem passa a navegar por esta coluna.
describe("o rail avisa de convite e de mensagem", () => {
  it("convite de amizade parado vira número no Social", () => {
    montar({ amizades: [{ id: "a1", de: "amigo1", para: "u1", status: "pendente" }] });
    render(<RailNav />);
    expect(screen.getByText("Social").closest("button").textContent).toContain("1");
  });

  it("convite já aceito não conta", () => {
    montar({ amizades: [{ id: "a1", de: "amigo1", para: "u1", status: "aceita" }] });
    const { container } = render(<RailNav />);
    expect(container.querySelector(".con-badge")).toBeNull();
  });

  it("convite que EU mandei não conta (é para o outro responder)", () => {
    montar({ amizades: [{ id: "a1", de: "u1", para: "amigo1", status: "pendente" }] });
    const { container } = render(<RailNav />);
    expect(container.querySelector(".con-badge")).toBeNull();
  });

  it("mensagem não lida acende o ponto", () => {
    montar({ naoLidas: ["conversa1"] });
    const { container } = render(<RailNav />);
    expect(container.querySelector(".rail-ponto")).toBeTruthy();
  });

  it("sem nada pendente, nem número nem ponto", () => {
    montar();
    const { container } = render(<RailNav />);
    expect(container.querySelector(".con-badge")).toBeNull();
    expect(container.querySelector(".rail-ponto")).toBeNull();
  });
});

// ---------- recolher não é esconder ----------
// Recolhido, o rail vira uma tira de ícones e devolve 136px ao conteúdo
// (200px → 64px, medido) — mas continua na tela. Esconder de vez
// deixaria o PC sem caminho nenhum à vista, que é o defeito que este
// componente existe para consertar.
describe("o rail recolhe e volta", () => {
  const alternar = () => screen.getByRole("button", { name: /menu/i });

  it("o botão está lá, e é o único que não é navegação", () => {
    montar();
    const { container } = render(<RailNav />);
    expect(container.querySelector(".rail-alternar")).toBeTruthy();
    // os três caminhos continuam sendo três
    expect(container.querySelectorAll("[data-nav]")).toHaveLength(3);
  });

  it("tocar recolhe, e tocar de novo devolve", () => {
    montar({ railRecolhido: false });
    render(<RailNav />);
    fireEvent.click(alternar());
    expect(useStore.getState().railRecolhido).toBe(true);
    fireEvent.click(alternar());
    expect(useStore.getState().railRecolhido).toBe(false);
  });

  // ---------- os caminhos continuam alcançáveis recolhido ----------
  // É o que separa "recolher" de "esconder". Se recolher tirasse os
  // botões do DOM, o rail viraria uma tira decorativa.
  it("recolhido, os três caminhos continuam clicáveis", () => {
    montar({ railRecolhido: true, secao: "lib" });
    const { container } = render(<RailNav />);
    expect(container.querySelectorAll("[data-nav]")).toHaveLength(3);
    fireEvent.click(screen.getByText("Social").closest("button"));
    expect(useStore.getState().secao).toBe("social");
  });

  // O rótulo diz o que o TOQUE faz, não o estado atual — o mesmo padrão
  // do seletor de idioma do cabeçalho, que mostra a língua de destino.
  it("o rótulo é a ação, e o estado vai no `aria-expanded`", () => {
    montar({ railRecolhido: false });
    const { rerender } = render(<RailNav />);
    expect(alternar().getAttribute("aria-label")).toMatch(/recolher/i);
    expect(alternar().getAttribute("aria-expanded")).toBe("true");

    useStore.setState({ railRecolhido: true });
    rerender(<RailNav />);
    expect(alternar().getAttribute("aria-label")).toMatch(/expandir/i);
    expect(alternar().getAttribute("aria-expanded")).toBe("false");
  });
});

describe("o rail fala os dois idiomas", () => {
  it("em inglês, os rótulos traduzem", () => {
    montar({ idioma: "en" });
    render(<RailNav />);
    expect(screen.getByText("Shelf")).toBeTruthy();
    expect(screen.getByText("Profile")).toBeTruthy();
    // "Social" é igual nos dois — fica como está, de propósito
    expect(screen.getByText("Social")).toBeTruthy();
  });
});

// ---------- o rodapé de identidade ----------
// O rail ia vazio dos três caminhos até o fim da tela — ~590px numa
// janela de 820, mais espaço vazio do que ocupado. O rodapé o ocupa com
// o que NÃO é caminho: quem você é, e há quantos dias está lendo.
describe("o rodapé do rail", () => {
  it("mostra o nome e a inicial de quem está na conta", () => {
    montar({ perfil: { display_name: "Pietro Pasqual" } });
    const { container } = render(<RailNav />);
    expect(screen.getByText("Pietro Pasqual")).toBeTruthy();
    expect(container.querySelector(".rail-avatar").textContent).toBe("P");
  });

  it("com foto, a inicial dá lugar à imagem", () => {
    montar({ perfil: { display_name: "Pietro", avatar_url: "https://x/eu.jpg" } });
    const { container } = render(<RailNav />);
    const img = container.querySelector(".rail-avatar img");
    expect(img).toBeTruthy();
    expect(img.getAttribute("src")).toBe("https://x/eu.jpg");
    expect(container.querySelector(".rail-avatar").textContent).toBe("");
  });

  // O nome do `perfil` ganha do nome da conta: é ele que a pessoa troca
  // em Configurações. O cabeçalho decide igual (os dois leem o mesmo
  // `nomeDeExibicao`), e os dois aparecem na MESMA tela — nomes
  // diferentes lado a lado seriam o defeito mais visível dos dois.
  it("o nome é o mesmo que o cabeçalho mostra", () => {
    montar({
      perfil: { display_name: "Do Perfil" },
      user: { id: "u1", user_metadata: { display_name: "Da Conta" } },
    });
    render(<RailNav />);
    expect(screen.getByText("Do Perfil")).toBeTruthy();
    expect(screen.queryByText("Da Conta")).toBe(null);
  });

  it("sem nome em lugar nenhum, ainda sobra uma inicial", () => {
    montar({ perfil: null, user: { id: "u1", user_metadata: {} } });
    const { container } = render(<RailNav />);
    expect(container.querySelector(".rail-avatar").textContent).toBe("L"); // "Leitor"
  });

  describe("a sequência de leitura", () => {
    it("aparece com o número e o degrau da escada", () => {
      montar({ streak: { atual: 13, hojeLido: true } });
      const { container } = render(<RailNav />);
      const chip = container.querySelector(".rail-streak");
      expect(chip.textContent).toContain("13");
      // `data-nivel` é o DEGRAU (1 = o marco de 10 dias), e não o marco
      // em si: o CSS pinta a chama por degrau, com teto no 8. Um número
      // de dias fora da escada não casa com regra nenhuma, que é o
      // motivo de ir num `data-` em vez de uma classe montada na mão.
      expect(chip.getAttribute("data-nivel")).toBe("1");
      expect(container.querySelector(".chama.aceso")).toBeTruthy();
    });

    it("sem ler hoje, a chama fica apagada", () => {
      montar({ streak: { atual: 4, hojeLido: false } });
      const { container } = render(<RailNav />);
      expect(container.querySelector(".chama.aceso")).toBe(null);
      expect(container.querySelector(".chama")).toBeTruthy();
    });

    // Zero dias não é uma sequência — um chip com "0" seria um troféu de
    // não ter feito nada.
    it("sem sequência, o chip não existe", () => {
      montar({ streak: { atual: 0, hojeLido: false } });
      const { container } = render(<RailNav />);
      expect(container.querySelector(".rail-streak")).toBe(null);
    });
  });

  // ---------- virou uma porta de conta, não um quarto caminho ----------
  // A área conjunta agora abre o menu pedido no desktop, mas não recebe
  // `data-nav`: Estante, Social e Perfil continuam sendo os únicos três
  // caminhos da navegação principal.
  it("é um único botão de conta e os caminhos continuam sendo três", () => {
    montar({ streak: { atual: 13, hojeLido: true } });
    const { container } = render(<RailNav />);
    const rodape = container.querySelector(".rail-rodape");
    expect(rodape.tagName).toBe("BUTTON");
    expect(rodape.getAttribute("aria-haspopup")).toBe("menu");
    expect(rodape.getAttribute("data-nav")).toBe(null);
    expect(container.querySelectorAll("[data-nav]")).toHaveLength(3);
  });
});

// ---------- recolhido, o ícone sozinho é adivinhação ----------
// O rótulo continua no DOM (fora da tela, ver rail-no-pc.test.js), o que
// resolve o leitor de tela. Quem usa MOUSE não tem leitor nenhum: para
// esse, o que descobre o ícone é o balão do `title`.
describe("o rail recolhido se explica ao ponteiro", () => {
  const caminho = (chave) => document.querySelector(`[data-nav="${chave}"]`);

  it("recolhido, cada caminho ganha o balão com o próprio nome", () => {
    montar({ railRecolhido: true });
    render(<RailNav />);
    expect(caminho("lib").getAttribute("title")).toBe("Estante");
    expect(caminho("social").getAttribute("title")).toBe("Social");
    expect(caminho("perfil").getAttribute("title")).toBe("Perfil");
  });

  // Com o rótulo à vista, o balão repetiria a palavra escrita a 11px de
  // distância.
  it("aberto, não há balão nenhum", () => {
    montar({ railRecolhido: false });
    render(<RailNav />);
    for (const c of ["lib", "social", "perfil"]) {
      expect(caminho(c).getAttribute("title")).toBe(null);
    }
  });

  it("o balão fala o idioma da tela", () => {
    montar({ railRecolhido: true, idioma: "en" });
    render(<RailNav />);
    expect(caminho("lib").getAttribute("title")).toBe("Shelf");
  });

  // O texto tem de continuar no DOM nos dois estados: é ele o nome
  // acessível do botão. Este teste NÃO prova que ele está fora da tela
  // — jsdom não aplica CSS —, só que ninguém o removeu do JSX.
  it("o rótulo continua no DOM mesmo recolhido", () => {
    montar({ railRecolhido: true });
    render(<RailNav />);
    expect(screen.getByRole("button", { name: /Estante/ })).toBeTruthy();
    expect(caminho("social").querySelector(".rail-txt").textContent).toBe("Social");
  });
});

// ---------- o botão diz o estado DE QUÊ ----------
// `aria-expanded` sozinho anuncia "recolhido" sem dizer o que foi
// recolhido — a pessoa ouve um estado solto. `aria-controls` amarra o
// botão à região que ele encolhe.
describe("o botão de recolher aponta para a região que controla", () => {
  const alternar = () => screen.getByRole("button", { name: /menu|collapse|expand/i });

  it("o `aria-controls` acha o `<nav>` de verdade", () => {
    montar();
    const { container } = render(<RailNav />);
    const alvo = alternar().getAttribute("aria-controls");
    expect(alvo, "sem `aria-controls`, o estado fica sem dono").toBeTruthy();
    // o id tem de existir no DOM: um `aria-controls` apontando para o
    // nada é pior que nenhum, porque parece resolvido
    expect(container.querySelector(`#${alvo}`)).toBe(container.querySelector("nav.rail"));
  });

  it("o nome da região continua sendo o `aria-label`", () => {
    montar();
    render(<RailNav />);
    expect(screen.getByRole("navigation", { name: "Navegação principal" })).toBeTruthy();
  });

  it("o id não muda entre os dois estados", () => {
    montar({ railRecolhido: false });
    const { rerender, container } = render(<RailNav />);
    const aberto = container.querySelector("nav.rail").id;
    useStore.setState({ railRecolhido: true });
    rerender(<RailNav />);
    expect(container.querySelector("nav.rail").id).toBe(aberto);
  });
});

// ---------- e o botão fala inglês ----------
// As chaves passavam por `traduzir()` mas não existiam no dicionário EN,
// e a função devolve a própria chave quando não acha: o único controle
// do rail que muda de estado era o único que ficava em português.
describe("o botão de recolher traduz", () => {
  it("em inglês, o rótulo e o balão vêm em inglês", () => {
    montar({ idioma: "en", railRecolhido: false });
    const { container } = render(<RailNav />);
    const b = container.querySelector(".rail-alternar");
    expect(b.getAttribute("aria-label")).toBe("Collapse menu");
    expect(b.getAttribute("title")).toBe("Collapse menu");
  });

  it("e a outra face também", () => {
    montar({ idioma: "en", railRecolhido: true });
    const { container } = render(<RailNav />);
    expect(container.querySelector(".rail-alternar").getAttribute("aria-label")).toBe(
      "Expand menu"
    );
  });
});

// ---------- recolhido, o convite não pode sumir do JSX ----------
// O CSS já garante que ele não é escondido (rail-no-pc.test.js). Este
// guarda o outro lado: ninguém pode "resolver" deixando de renderizar o
// contador quando a tira está recolhida.
describe("os avisos sobrevivem à tira recolhida", () => {
  it("o contador de convites continua no DOM", () => {
    montar({
      railRecolhido: true,
      amizades: [
        { id: "a1", de: "x", para: "u1", status: "pendente" },
        { id: "a2", de: "y", para: "u1", status: "pendente" },
      ],
    });
    const { container } = render(<RailNav />);
    expect(container.querySelector(".con-badge")).toBeTruthy();
    expect(container.querySelector(".con-badge").textContent).toBe("2");
  });

  it("a bolinha de não lida também", () => {
    montar({ railRecolhido: true, naoLidas: ["amigo1"] });
    const { container } = render(<RailNav />);
    expect(container.querySelector(".rail-ponto")).toBeTruthy();
  });

  // C6: `naoLidas` guarda ids de AMIGOS, não mensagens. Um número ali
  // diria "3 amigos" e seria lido como "3 mensagens".
  it("a bolinha não vira número", () => {
    montar({ railRecolhido: true, naoLidas: ["a1", "a2", "a3"] });
    const { container } = render(<RailNav />);
    expect(
      container.querySelector(".rail-ponto").textContent,
      "`naoLidas` conta amigos, não mensagens: o número mentiria"
    ).toBe("");
  });
});

// ---------- a seta virou ícone ----------
// Eram os caracteres « e » soltos: os únicos glifos de texto fazendo
// trabalho de ícone na interface. Não herdavam espessura de traço nem
// alinhamento óptico dos vizinhos.
describe("o botão de recolher mostra um chevron de verdade", () => {
  const alternar = () => document.querySelector(".rail-alternar");

  it("é um SVG, e não um caractere", () => {
    montar();
    render(<RailNav />);
    expect(alternar().querySelector("svg"), "a seta voltou a ser texto").toBeTruthy();
    expect(alternar().textContent, "sobrou glifo de texto no botão").toBe("");
  });

  // A ponta aponta para onde a tira VAI, não para onde ela está — o
  // mesmo critério do `aria-label`, que diz a ação e não o estado.
  it("a ponta troca de lado conforme o estado", () => {
    montar({ railRecolhido: false });
    const { rerender } = render(<RailNav />);
    const aberto = alternar().querySelector("path").getAttribute("d");
    useStore.setState({ railRecolhido: true });
    rerender(<RailNav />);
    expect(alternar().querySelector("path").getAttribute("d")).not.toBe(aberto);
  });

  // O ícone é decoração: quem nomeia o botão é o `aria-label`.
  it("o ícone não é anunciado", () => {
    montar();
    render(<RailNav />);
    expect(alternar().querySelector("[aria-hidden]")).toBeTruthy();
    expect(screen.getByRole("button", { name: /menu/i })).toBeTruthy();
  });
});

// ---------- o vão do rail virou destino ----------
// Abaixo dos três caminhos o rail ia vazio até o rodapé — ~500px numa
// janela de 820, e o dono pediu para ocupar. O que entra não é invenção:
// Estatísticas, Sortear e Arquivo já existiam atrás do "⋯ Mais" da barra
// da estante, que os agrupou "para a barra não estourar". É falta de
// espaço na barra, e no rail sobra.
describe("os destinos secundários do rail", () => {
  const extra = (nome) => screen.getByText(nome).closest("button");

  it("os quatro aparecem", () => {
    montar();
    render(<RailNav />);
    expect(extra("Estatísticas")).toBeTruthy();
    expect(extra("Sortear")).toBeTruthy();
    expect(extra("Ver arquivadas")).toBeTruthy();
    expect(extra("Selecionar")).toBeTruthy();
  });

  // ---------- este é o único que NÃO tem segunda porta ----------
  // Os outros três continuam no "⋯ Mais" abaixo de 1200px. Acima, o menu
  // inteiro some (ver `.subbar .menu-wrap` no CSS, e o piso comparado no
  // rail-no-pc.test.js), e a seleção múltipla fica sem NENHUMA entrada
  // alcançável por teclado se este botão sair daqui: segurar um card é
  // gesto de ponteiro.
  //
  // O Card.jsx desliga uma regra de a11y apontando para este botão. Se
  // ele sumir, aquele comentário passa a mentir — e este teste é quem
  // avisa.
  it("Selecionar entra no modo de seleção", () => {
    montar({ obras: [{ id: "o1", name: "Obra", chapter: 1, status: "lendo", tags: [] }] });
    render(<RailNav />);
    fireEvent.click(extra("Selecionar"));
    expect(useStore.getState().selecionadas).toEqual(["o1"]);
  });

  // Mesmo critério do Arquivo logo acima: o rótulo diz o que o toque
  // FAZ. Já em seleção, o que ele faz é sair dela.
  it("já em seleção, ele vira a saída", () => {
    montar({ selecionadas: ["o1"] });
    render(<RailNav />);
    expect(screen.queryByText("Selecionar")).toBe(null);
    fireEvent.click(extra("Sair da seleção"));
    expect(useStore.getState().selecionadas).toEqual([]);
  });

  it("Estatísticas abre as estatísticas", () => {
    montar();
    render(<RailNav />);
    fireEvent.click(extra("Estatísticas"));
    expect(useStore.getState().statsAberto).toBe(true);
  });

  it("Sortear abre a roleta", () => {
    montar();
    render(<RailNav />);
    fireEvent.click(extra("Sortear"));
    expect(useStore.getState().roletaAberta).toBe(true);
  });

  // O rótulo diz o que o toque FAZ, e este alterna: nas arquivadas ele
  // precisa oferecer a volta, senão vira um caminho só de ida.
  it("Arquivo alterna, e o rótulo acompanha o estado", () => {
    montar({ mostrarArquivadas: false });
    const { rerender } = render(<RailNav />);
    fireEvent.click(extra("Ver arquivadas"));
    expect(useStore.getState().mostrarArquivadas).toBe(true);

    rerender(<RailNav />);
    expect(screen.queryByText("Ver arquivadas")).toBe(null);
    expect(extra("Sair do arquivo")).toBeTruthy();
  });

  // ---------- e eles NÃO viram navegação ----------
  // Os três de cima são as seções do app e carregam `data-nav` e
  // `aria-current`. Estes são atalhos: dar-lhes o mesmo tratamento faria
  // a coluna anunciar seis destinos de igual peso, e o teste que conta
  // os caminhos passaria a contar seis.
  it("os caminhos continuam sendo três", () => {
    montar();
    const { container } = render(<RailNav />);
    expect(container.querySelectorAll("[data-nav]")).toHaveLength(3);
    expect(container.querySelectorAll(".rail-extra")).toHaveLength(4);
    for (const b of container.querySelectorAll(".rail-extra")) {
      expect(b.getAttribute("aria-current")).toBe(null);
      expect(b.className, "o atalho ganhou a caixa dos caminhos").not.toContain("rail-item");
    }
  });

  // Mesma regra dos caminhos (ver C1): recolhido, o rótulo sai da tela
  // pelo CSS e o balão cobre o mouse.
  it("recolhido, cada atalho ganha o balão com o próprio nome", () => {
    montar({ railRecolhido: true });
    render(<RailNav />);
    expect(extra("Estatísticas").getAttribute("title")).toBe("Estatísticas");
    expect(extra("Sortear").getAttribute("title")).toBe("Sortear");
  });

  it("aberto, não há balão", () => {
    montar({ railRecolhido: false });
    render(<RailNav />);
    expect(extra("Estatísticas").getAttribute("title")).toBe(null);
  });

  it("e falam inglês", () => {
    montar({ idioma: "en" });
    render(<RailNav />);
    expect(screen.getByText("Stats")).toBeTruthy();
    expect(screen.getByText("Shuffle")).toBeTruthy();
  });
});


// ---------- menu da conta no rodapé desktop ----------
describe("o rodapé abre o menu da conta", () => {
  const abrir = () => fireEvent.click(screen.getByRole("button", { name: "Conta de Pietro" }));

  it("foto, nome e sequência formam um único botão", () => {
    montar({ streak: { atual: 16, hojeLido: true } });
    const { container } = render(<RailNav />);
    const botao = screen.getByRole("button", { name: "Conta de Pietro" });
    expect(botao.contains(container.querySelector(".rail-avatar"))).toBe(true);
    expect(botao.contains(screen.getByText("Pietro"))).toBe(true);
    expect(botao.contains(screen.getByText("16"))).toBe(true);
  });

  it("abre e fecha ao tocar novamente na área da conta", () => {
    montar();
    render(<RailNav />);
    abrir();
    expect(screen.getByRole("menu", { name: "Conta" })).toBeTruthy();
    abrir();
    expect(screen.queryByRole("menu", { name: "Conta" })).toBeNull();
  });

  it("fecha ao clicar fora", () => {
    montar();
    render(<RailNav />);
    abrir();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu", { name: "Conta" })).toBeNull();
  });

  it("Escape fecha e devolve o foco ao botão", async () => {
    montar();
    render(<RailNav />);
    abrir();
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Conta de Pietro" })
      )
    );
  });

  it("Ver perfil usa a ação existente e fecha o menu", () => {
    montar({ secao: "lib", abaPerfil: "config" });
    render(<RailNav />);
    abrir();
    fireEvent.click(screen.getByRole("menuitem", { name: "Ver perfil" }));
    expect(useStore.getState().secao).toBe("perfil");
    expect(useStore.getState().abaPerfil).toBe("perfil");
    expect(screen.queryByRole("menu", { name: "Conta" })).toBeNull();
  });

  it("Configurações abre diretamente a aba já existente", () => {
    montar({ secao: "lib", abaPerfil: "perfil" });
    render(<RailNav />);
    abrir();
    fireEvent.click(screen.getByRole("menuitem", { name: "Configurações" }));
    expect(useStore.getState().secao).toBe("perfil");
    expect(useStore.getState().abaPerfil).toBe("config");
  });

  it("mudança de seção fecha um menu que esteja aberto", () => {
    montar({ secao: "lib" });
    render(<RailNav />);
    abrir();
    fireEvent.click(screen.getByText("Social").closest("button"));
    expect(screen.queryByRole("menu", { name: "Conta" })).toBeNull();
  });

  it("Sair chama o logout existente uma só vez mesmo com cliques repetidos", async () => {
    let liberar;
    const seguro = vi.fn(
      () =>
        new Promise((resolve) => {
          liberar = resolve;
        })
    );
    montar({ sairComSeguranca: seguro });
    render(<RailNav />);
    abrir();

    const sair = screen.getByRole("menuitem", { name: "Sair da conta" });
    fireEvent.click(sair);
    fireEvent.click(sair);

    expect(seguro).toHaveBeenCalledTimes(1);
    expect(logout).not.toHaveBeenCalled();
    liberar(true);
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
  });

  it("erro no logout aparece e a interface deixa de carregar", async () => {
    logout.mockRejectedValueOnce(new Error("Falha específica ao sair."));
    montar();
    render(<RailNav />);
    abrir();
    fireEvent.click(screen.getByRole("menuitem", { name: "Sair da conta" }));

    await waitFor(() => expect(useStore.getState().toast?.msg).toBe("Falha específica ao sair."));
    expect(useStore.getState().saindo).toBe(false);
    expect(screen.getByRole("menuitem", { name: "Sair da conta" }).disabled).toBe(false);
  });

  it("o BottomNav mobile não recebe uma segunda cópia do menu", () => {
    montar();
    render(<BottomNav />);
    expect(screen.queryByRole("button", { name: /Conta de/ })).toBeNull();
    expect(screen.queryByRole("menu", { name: "Conta" })).toBeNull();
  });
});

// ---------- os secundários agem NA ESTANTE, e por isso levam até ela ----------
// Fotografado pelo dono, com a coluna aberta. Os quatro botões abaixo da
// linha tracejada aparecem em toda seção, mas dois deles mexem na
// ESTANTE: "Selecionar" marca uma obra, "Ver arquivadas" troca o filtro
// da prateleira.
//
// Fora da estante isso acontecia às cegas: no Social, tocar em
// "Selecionar" marcava a primeira obra de uma tela que não estava à
// vista — e o próprio botão passava a dizer "Sair da seleção", ou seja, a
// coluna exibia o estado de um lugar em que a pessoa não estava.
//
// Estatísticas e Sortear NÃO entram nesta regra: são modais, aparecem por
// cima de qualquer seção e não dependem da prateleira estar à vista.
describe("os secundários da coluna levam à estante antes de agir", () => {
  const obras = [{ id: "o1", name: "Loki", status: "lendo", chapter: 1 }];

  it("Selecionar, vindo do Social, abre a estante junto", () => {
    montar({ secao: "social", obras });
    render(<RailNav />);
    fireEvent.click(screen.getByRole("button", { name: /Selecionar/ }));

    expect(useStore.getState().secao, "marcou obra numa tela invisível").toBe("lib");
    expect(useStore.getState().selecionadas).toEqual(["o1"]);
  });

  it("Ver arquivadas, vindo do Perfil, abre a estante junto", () => {
    montar({ secao: "perfil", obras });
    render(<RailNav />);
    fireEvent.click(screen.getByRole("button", { name: /Ver arquivadas/ }));

    expect(useStore.getState().secao).toBe("lib");
    expect(useStore.getState().mostrarArquivadas).toBe(true);
  });

  // O contrário: já na estante, nada de troca de seção — e o botão
  // continua sendo o mesmo interruptor de sempre.
  it("na própria estante, continua só ligando e desligando", () => {
    montar({ secao: "lib", obras, selecionadas: ["o1"] });
    render(<RailNav />);
    fireEvent.click(screen.getByRole("button", { name: /Sair da seleção/ }));

    expect(useStore.getState().secao).toBe("lib");
    expect(useStore.getState().selecionadas).toEqual([]);
  });

  it("Estatísticas e Sortear não mexem na seção: são modais", () => {
    montar({ secao: "social", obras });
    render(<RailNav />);
    fireEvent.click(screen.getByRole("button", { name: /Estatísticas/ }));
    expect(useStore.getState().secao, "tirou a pessoa do Social para abrir um modal").toBe("social");
    expect(useStore.getState().statsAberto).toBe(true);
  });
});

// ---------- o rodapé se chama pelo nome de quem está logado ----------
// O `aria-label` SUBSTITUI o texto visível no nome acessível. Com "Abrir
// opções da conta", quem usa leitor de tela nunca ouvia de quem é a
// conta, e quem usa comando de voz não conseguia dizer "clique em Pietro"
// — o nome que está escrito na tela não existia para o navegador (é o
// critério 2.5.3 da WCAG, "rótulo no nome").
describe("o rodapé da conta se anuncia pelo nome visível", () => {
  it("o nome acessível contém o nome que está escrito", () => {
    montar({ perfil: { display_name: "Pietro Pasqual" } });
    render(<RailNav />);
    const botao = screen.getByRole("button", { name: /Pietro Pasqual/ });
    expect(botao.getAttribute("aria-haspopup")).toBe("menu");
  });
});

// ---------- um menu só para o app inteiro ----------
// O menu da conta tinha desenho PRÓPRIO — borda 2px, canto 8, sombra 4x4,
// item de 12,5px — enquanto o `.menu-lista` do "⋯ Mais" da estante e do
// "⋯" do social tem 2,5px, canto 9, sombra 5x5 e item de 13px. Dois
// menus que ninguém distingue de propósito, errando um do outro em cinco
// números.
//
// Divergir de novo não quebra nada e não aparece em teste nenhum: o menu
// continua abrindo, continua bonito, e só fica um fio diferente do resto.
// Por isso a trava é sobre a CLASSE, e não sobre os pixels.
describe("o menu da conta é o mesmo menu do resto do app", () => {
  const abrir = () => {
    montar({ perfil: { display_name: "Pietro" } });
    render(<RailNav />);
    fireEvent.click(screen.getByRole("button", { name: /Pietro/ }));
    return screen.getByRole("menu", { name: "Conta" });
  };

  it("usa a caixa compartilhada", () => {
    expect([...abrir().classList], "voltou a ter caixa própria").toContain("menu-lista");
  });

  // A posição é a única coisa que continua sendo dele: quem o coloca na
  // tela é o efeito que mede o botão, e `absolute` do `.menu-lista` não
  // serve para um portal preso ao `body`.
  it("mantém a classe própria, que é o que carrega a posição", () => {
    expect([...abrir().classList]).toContain("rail-conta-menu");
  });

  // A saída vermelha vinha de uma regra `.sair` só daqui. Agora é o
  // `danger` que o "Denunciar" do social também usa — se alguém trocar a
  // classe, o item perde a cor e nada mais avisa.
  it("a saída usa o modificador de perigo do app", () => {
    abrir();
    const sair = screen.getByRole("menuitem", { name: /Sair da conta/ });
    expect([...sair.classList], "a saída perdeu o vermelho").toContain("danger");
  });

  it("a seta do rodapé não vira nome acessível do botão", () => {
    montar({ perfil: { display_name: "Pietro" } });
    render(<RailNav />);
    const botao = screen.getByRole("button", { name: /Pietro/ });
    const seta = botao.querySelector(".rail-conta-seta");
    expect(seta, "a seta sumiu do rodapé").toBeTruthy();
    expect(seta.getAttribute("aria-hidden")).toBe("true");
  });
});
