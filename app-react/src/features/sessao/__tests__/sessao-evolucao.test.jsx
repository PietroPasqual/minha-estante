import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (obra) => ({ ...obra, id: "nova" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  inicioSemana: (data) => data,
}));

import { CONFIRMADO, NOTA_NAO_SALVA } from "../../../lib/resultado-gravacao";
import { criarSessaoLeitura, criarTimer } from "../../../lib/sessaoLeitura";
import { useStore } from "../../../store/useStore";
import { estadoDaJanelinha } from "../BotaoJanelinha";
import SessaoLeituraGlobal from "../SessaoLeituraGlobal";

// ---------- a sessão que acompanha a leitura ----------
// O relógio que corre só lendo, o ritmo vivo, a meta rápida, o salto, o
// número que se digita, o link da obra, a anotação, as preferências atrás
// da engrenagem, o painel com "+1" e o recibo do fim. Cada bloco abaixo é
// uma dessas peças, olhada pela tela — como quem usa a vê.

const MIN = 60_000;
const inicial = useStore.getState();

afterEach(() => {
  cleanup();
  useStore.setState(inicial, true);
  localStorage.clear();
});

const obraBase = (p = {}) => ({
  id: "obra-1",
  name: "Frieren",
  tipo: "manga",
  chapter: 12,
  last_chapter: 140,
  cover_url: null,
  status: "lendo",
  ...p,
});

// O que o `mudarCap` de verdade faz na tela: anda o número da obra. A
// gravação no banco é de outro teste; aqui importa o que a sessão mostra.
const andar = (id, delta) =>
  useStore.setState((s) => ({
    obras: s.obras.map((o) =>
      o.id === id ? { ...o, chapter: (Number(o.chapter) || 0) + delta } : o
    ),
  }));

function montar({ obra = obraBase(), sessao = {}, foco = true, ...resto } = {}) {
  const mudarCap = vi.fn(andar);
  const definirCap = vi.fn(async () => {});
  useStore.setState({
    user: null,
    carregando: false,
    obras: obra ? [obra] : [],
    sessaoLeitura: { ...criarSessaoLeitura(obra ? obra.id : null, Date.now()), ...sessao },
    sessaoLeituraAntiga: false,
    modoFocoAberto: foco,
    trocaSessaoPendente: null,
    confirmarEncerrarSessao: false,
    perguntaFimDoTempo: false,
    painelSessao: { x: null, y: null, minimizado: false },
    eventoSessaoFinalizado: null,
    mudarCap,
    definirCap,
    ...resto,
  });
  render(<SessaoLeituraGlobal />);
  return { mudarCap, definirCap };
}

describe("o relógio da sessão", () => {
  it("o selo diz há quanto tempo se lê, e começa no zero", () => {
    montar({ sessao: { criadaEm: Date.now() - (18 * 60 + 42) * 1000 - 300 } });
    expect(screen.getByRole("timer", { name: "Tempo de sessão: 18:42" })).toBeTruthy();
    expect(document.querySelector(".sessao-estado-rotulo").textContent).toBe("Lendo");
  });

  it("sessão recém-aberta mostra 00:00, e não 00:01", () => {
    montar();
    expect(screen.getByRole("timer", { name: "Tempo de sessão: 00:00" })).toBeTruthy();
  });

  it("com a sessão pausada, o relógio para onde a pausa começou", () => {
    const criadaEm = Date.now() - 40 * MIN;
    montar({ sessao: { criadaEm, estado: "pausado", pausadaSessaoEm: criadaEm + 5 * MIN } });
    expect(screen.getByRole("timer", { name: "Tempo de sessão: 05:00" })).toBeTruthy();
    expect(document.querySelector(".sessao-estado-rotulo").textContent).toBe("Pausado");
  });
});

describe("o ritmo, vivo", () => {
  it("a linha conta o que a sessão rendeu, enquanto ela acontece", () => {
    montar({ sessao: { criadaEm: Date.now() - 24 * MIN - 1000, capituloInicial: 8 } });
    expect(screen.getByText(/^\+4 cap\. · 24 min · ≈ 6 min por capítulo/)).toBeTruthy();
  });

  it("sem nada marcado ainda, ela diz onde o ritmo vai aparecer", () => {
    montar({ sessao: { capituloInicial: 12 } });
    expect(screen.getByText(/Nada registrado nesta sessão ainda/)).toBeTruthy();
  });
});

describe("a meta rápida e o salto", () => {
  it("a pílula cria a meta, a barra conta, e bater a meta é anunciado", () => {
    montar({ sessao: { capituloInicial: 10 } });
    const status = document.querySelector(".sessao-meta-status");
    // A região existe ANTES de ter o que dizer: é o que faz o anúncio ser
    // lido quando a meta é batida.
    expect(status.getAttribute("role")).toBe("status");
    fireEvent.click(screen.getByRole("button", { name: "Meta de 5 capítulos nesta sessão" }));
    expect(useStore.getState().sessaoLeitura.metaSessao).toBe(5);
    expect(screen.getByText("2 / 5 cap.")).toBeTruthy();
    expect(status.textContent).toBe("");

    fireEvent.click(screen.getByRole("button", { name: "Avançar 5 capítulos" }));
    expect(useStore.getState().obras[0].chapter).toBe(17);
    expect(status.textContent).toBe("Meta da sessão batida ✓");
  });

  it("a meta sai com um toque", () => {
    montar({ sessao: { capituloInicial: 10, metaSessao: 5 } });
    fireEvent.click(screen.getByRole("button", { name: "Tirar a meta da sessão" }));
    expect(useStore.getState().sessaoLeitura.metaSessao).toBe(null);
    expect(screen.getByRole("button", { name: "Meta de 3 capítulos nesta sessão" })).toBeTruthy();
  });

  it("livro anda em páginas: metas e salto na escala delas", () => {
    montar({
      obra: obraBase({ tipo: "livro", chapter: 40, last_chapter: 300 }),
      sessao: { capituloInicial: 40 },
    });
    expect(screen.getByRole("button", { name: "Meta de 25 páginas nesta sessão" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Avançar 10 páginas" }));
    expect(useStore.getState().obras[0].chapter).toBe(50);
  });

  it("obra finalizada não tem salto nem meta: o botão é o de reler", () => {
    montar({
      obra: obraBase({ status: "finalizado", chapter: 140 }),
      sessao: { capituloInicial: 130 },
    });
    expect(screen.queryByRole("button", { name: /^Avançar / })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Meta de / })).toBeNull();
    expect(screen.getByRole("button", { name: "Reler Frieren" })).toBeTruthy();
  });
});

describe("o número que se toca para digitar", () => {
  const abrirCampo = () => {
    fireEvent.click(screen.getByRole("button", { name: /Capítulo 12 — tocar para digitar/ }));
    return screen.getByRole("spinbutton", { name: "Capítulo em que você está" });
  };

  it("Enter grava onde a pessoa parou, uma vez só", () => {
    const { definirCap } = montar();
    const campo = abrirCampo();
    expect(campo.value).toBe("12");
    fireEvent.change(campo, { target: { value: "20" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    // o campo que some não pode gravar de novo pelo `blur`
    fireEvent.blur(campo);
    expect(definirCap).toHaveBeenCalledTimes(1);
    expect(definirCap).toHaveBeenCalledWith("obra-1", 20);
    expect(screen.getByRole("button", { name: /tocar para digitar/ })).toBe(document.activeElement);
  });

  it("Esc desiste do número, sem gravar e sem fechar o Modo Foco", () => {
    const { definirCap } = montar();
    const campo = abrirCampo();
    fireEvent.change(campo, { target: { value: "99" } });
    fireEvent.keyDown(campo, { key: "Escape" });
    fireEvent.blur(campo);
    expect(definirCap).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Modo Foco" })).toBeTruthy();
  });

  it("sair do campo também grava", () => {
    const { definirCap } = montar();
    const campo = abrirCampo();
    fireEvent.change(campo, { target: { value: "15" } });
    fireEvent.blur(campo);
    expect(definirCap).toHaveBeenCalledWith("obra-1", 15);
  });
});

describe("o link da obra", () => {
  it("abre onde a obra é lida, em outra aba e sem dar a janela a ela", () => {
    montar({ obra: obraBase({ link: "mangadex.org/title/abc" }) });
    const link = screen.getByRole("link", { name: "Abrir em mangadex.org ↗" });
    expect(link.getAttribute("href")).toBe("https://mangadex.org/title/abc");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("sem link de verdade, não há atalho prometendo um", () => {
    montar({ obra: obraBase({ link: "anotei aqui o site" }) });
    expect(screen.queryByRole("link", { name: /Abrir em/ })).toBeNull();
  });
});

describe("a anotação sem sair do foco", () => {
  it("abre a anotação de agora, e salvar grava na obra", async () => {
    const salvarCampos = vi.fn(async () => CONFIRMADO);
    montar({ obra: obraBase({ notes: "onde parei: cap 11" }), salvarCampos });
    const anotar = screen.getByRole("button", { name: "Anotar" });
    expect(anotar.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(anotar);
    const campo = screen.getByLabelText("Anotação de Frieren");
    expect(campo.value).toBe("onde parei: cap 11");
    fireEvent.change(campo, { target: { value: "teoria: o vilão é o pai" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar anotação" }));
    await vi.waitFor(() =>
      expect(salvarCampos).toHaveBeenCalledWith(
        "obra-1",
        { notes: "teoria: o vilão é o pai", notes_publica: false },
        "anotação"
      )
    );
    expect(useStore.getState().obras[0].notes).toBe("teoria: o vilão é o pai");
    await vi.waitFor(() => expect(screen.queryByLabelText("Anotação de Frieren")).toBeNull());
  });

  it("a anotação que o banco não guardou volta a ser a de antes", async () => {
    const salvarCampos = vi.fn(async () => NOTA_NAO_SALVA);
    montar({ obra: obraBase({ notes: "antiga" }), salvarCampos });
    fireEvent.click(screen.getByRole("button", { name: "Anotar" }));
    fireEvent.change(screen.getByLabelText("Anotação de Frieren"), { target: { value: "nova" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar anotação" }));
    await vi.waitFor(() => expect(salvarCampos).toHaveBeenCalled());
    await vi.waitFor(() => expect(useStore.getState().obras[0].notes).toBe("antiga"));
  });

  it("anotação pública avisa que aparece no perfil", () => {
    montar({ obra: obraBase({ notes: "minha teoria", notes_publica: true }) });
    fireEvent.click(screen.getByRole("button", { name: "Anotar" }));
    expect(screen.getByText(/aparece no seu perfil/)).toBeTruthy();
  });
});

describe("as preferências atrás da engrenagem", () => {
  it("guardam o som e os atalhos; o Esc fecha só a caixa", () => {
    montar();
    const botao = screen.getByRole("button", { name: "Preferências da sessão" });
    expect(screen.queryByRole("checkbox", { name: "Som ao terminar" })).toBeNull();
    fireEvent.click(botao);
    expect(botao.getAttribute("aria-expanded")).toBe("true");
    const som = screen.getByRole("checkbox", { name: "Som ao terminar" });
    fireEvent.click(som);
    expect(useStore.getState().somSessaoPermitido).toBe(true);
    fireEvent.keyDown(som, { key: "Escape" });
    expect(screen.queryByRole("checkbox", { name: "Som ao terminar" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Modo Foco" })).toBeTruthy();
    expect(document.activeElement).toBe(botao);
  });
});

describe("o teclado no Modo Foco", () => {
  it("+ avança e − volta; dentro de um campo de texto, a tecla é do campo", () => {
    const { mudarCap } = montar();
    fireEvent.keyDown(document.body, { key: "+" });
    expect(mudarCap).toHaveBeenLastCalledWith("obra-1", 1);
    fireEvent.keyDown(document.body, { key: "-" });
    expect(mudarCap).toHaveBeenLastCalledWith("obra-1", -1);
    fireEvent.click(screen.getByRole("button", { name: "Anotar" }));
    fireEvent.keyDown(screen.getByLabelText("Anotação de Frieren"), { key: "-" });
    expect(mudarCap).toHaveBeenCalledTimes(2);
  });

  it("com Ctrl, o + é do navegador (zoom), e não da sessão", () => {
    const { mudarCap } = montar();
    fireEvent.keyDown(document.body, { key: "+", ctrlKey: true });
    expect(mudarCap).not.toHaveBeenCalled();
  });
});

describe("o cartão único do cronômetro", () => {
  it("correndo, mostra a contagem grande, a barra e as três ações", () => {
    montar({ sessao: { limiteLeitura: criarTimer(25, Date.now()) } });
    const cartao = screen.getByRole("region", { name: "Cronômetro da sessão" });
    expect(within(cartao).getByRole("timer", { name: "Foco: 25:00" })).toBeTruthy();
    expect(cartao.querySelector(".sessao-timer-barra > span").style.transform).toMatch(/scaleX\(/);
    for (const nome of ["Pausar", "+5 min", "Cancelar"])
      expect(within(cartao).getByRole("button", { name: nome })).toBeTruthy();
  });

  it("quando o foco acaba, oferece a pausa de 5 min ou mais 5 de leitura", () => {
    const inicio = Date.now() - 26 * MIN;
    const acabou = () => ({
      ...criarTimer(25, inicio),
      estado: "finalizado",
      endsAt: inicio + 25 * MIN,
      restantePausadoMs: 0,
    });
    montar({ sessao: { limiteLeitura: acabou() } });
    const cartao = screen.getByRole("region", { name: "Cronômetro da sessão" });
    expect(within(cartao).getByText("Tempo de foco concluído.")).toBeTruthy();
    fireEvent.click(within(cartao).getByRole("button", { name: "Fazer pausa de 5 min" }));
    const depois = useStore.getState().sessaoLeitura;
    expect(depois.estado).toBe("intervalo");
    expect(depois.cronometroPausa.duracaoMs).toBe(5 * MIN);

    cleanup();
    montar({ sessao: { limiteLeitura: acabou() } });
    fireEvent.click(screen.getByRole("button", { name: "+5 min de leitura" }));
    const lendo = useStore.getState().sessaoLeitura;
    expect(lendo.limiteLeitura.estado).toBe("em_andamento");
    expect(lendo.limiteLeitura.duracaoMs).toBe(5 * MIN);
  });

  it("começar um Foco no meio do intervalo é voltar a ler", () => {
    montar({
      sessao: {
        estado: "intervalo",
        pausadaSessaoEm: Date.now() - MIN,
        cronometroPausa: {
          ...criarTimer(5, Date.now() - 6 * MIN),
          estado: "finalizado",
          restantePausadoMs: 0,
        },
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "25 min" }));
    const sessao = useStore.getState().sessaoLeitura;
    expect(sessao.estado).toBe("lendo");
    expect(sessao.limiteLeitura.duracaoMs).toBe(25 * MIN);
  });
});

describe("o painel fora do foco", () => {
  const painel = () => screen.getByLabelText("Sessão de leitura em andamento");

  it("sem cronômetro, mostra o relógio da sessão em vez de nada", () => {
    montar({ foco: false, sessao: { criadaEm: Date.now() - 5 * MIN - 200 } });
    expect(within(painel()).getByRole("timer", { name: "Sessão: 05:00" })).toBeTruthy();
  });

  it("com o foco correndo, mostra a contagem dele", () => {
    montar({ foco: false, sessao: { limiteLeitura: criarTimer(25, Date.now()) } });
    expect(within(painel()).getByRole("timer", { name: "Foco: 25:00" })).toBeTruthy();
  });

  it("o +1 marca um capítulo, também pelo teclado com o foco no painel", () => {
    const { mudarCap } = montar({ foco: false });
    fireEvent.click(within(painel()).getByRole("button", { name: "Aumentar capítulo" }));
    expect(mudarCap).toHaveBeenCalledWith("obra-1", 1);
    fireEvent.keyDown(within(painel()).getByRole("button", { name: "Expandir" }), { key: "+" });
    fireEvent.keyDown(within(painel()).getByRole("button", { name: "Expandir" }), {
      key: "ArrowUp",
    });
    expect(mudarCap).toHaveBeenCalledTimes(3);
    // as setas do botão de mover continuam sendo dele
    fireEvent.keyDown(within(painel()).getByRole("button", { name: "Mover painel da sessão" }), {
      key: "ArrowUp",
    });
    expect(mudarCap).toHaveBeenCalledTimes(3);
  });

  it("com meta, mostra quanto já foi dela", () => {
    montar({ foco: false, sessao: { capituloInicial: 10, metaSessao: 5 } });
    expect(within(painel()).getByText("meta 2/5")).toBeTruthy();
  });

  it("sessão sem obra: sem +1, e o nome ocupa a linha", () => {
    montar({ obra: null, foco: false });
    expect(within(painel()).queryByRole("button", { name: /^Aumentar/ })).toBeNull();
    expect(painel().querySelector(".sessao-painel-obra.sem-capa")).toBeTruthy();
  });

  // O painel mede a própria altura quando monta; antes da obra chegar ele
  // nem está na tela, e a conta usava o palpite de 150px. Com a capa ele
  // passa disso — e, no celular, terminava por cima do `+`.
  it("o painel que cresce depois de medido sobe, em vez de cobrir o + do celular", () => {
    const avisos = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(aviso) {
          this.aviso = aviso;
        }
        observe() {
          avisos.push(this.aviso);
        }
        disconnect() {}
      }
    );
    const antes = { largura: window.innerWidth, altura: window.innerHeight };
    const janela = (largura, altura) => {
      Object.defineProperty(window, "innerWidth", {
        value: largura,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(window, "innerHeight", {
        value: altura,
        configurable: true,
        writable: true,
      });
    };
    janela(390, 844);
    // o jsdom não mede nada: altura 0 é o painel ainda sem medida
    let altura = 0;
    const medida = vi
      .spyOn(HTMLElement.prototype, "offsetHeight", "get")
      .mockImplementation(function () {
        return this.classList.contains("sessao-painel") ? altura : 0;
      });
    try {
      montar({ foco: false });
      // o palpite: 150px de painel, 164px de reserva para a navegação e o `+`
      expect(painel().style.top).toBe(`${844 - 150 - 164}px`);

      altura = 180;
      act(() => avisos.forEach((aviso) => aviso()));
      expect(painel().style.top).toBe(`${844 - 180 - 164}px`);
      expect(useStore.getState().painelSessao.y).toBe(844 - 180 - 164);

      // e quem não encosta em nada fica onde está
      altura = 120;
      act(() => avisos.forEach((aviso) => aviso()));
      expect(painel().style.top).toBe(`${844 - 180 - 164}px`);
    } finally {
      medida.mockRestore();
      vi.unstubAllGlobals();
      janela(antes.largura, antes.altura);
    }
  });
});

describe("o recibo de fim de sessão", () => {
  const comAvanco = (obra = obraBase(), extra = {}) =>
    montar({
      obra,
      foco: false,
      confirmarEncerrarSessao: true,
      sessao: { criadaEm: Date.now() - 31 * MIN - 2000, capituloInicial: 7 },
      meta: { alvo: 30, lidos: 12, semana: "2026-12-07" },
      streak: { atual: 4, hojeLido: true },
      ...extra,
    });

  it("mostra de onde a sessão partiu, onde parou e os três números", () => {
    comAvanco();
    const recibo = screen.getByRole("dialog", { name: "Recibo da sessão" });
    expect(within(recibo).getByText("cap. 7 → cap. 12")).toBeTruthy();
    expect(within(recibo).getByText("+5 cap.")).toBeTruthy();
    expect(within(recibo).getByText("31 min")).toBeTruthy();
    expect(within(recibo).getByText("≈ 6,2 min/cap")).toBeTruthy();
    expect(within(recibo).getByText("12 / 30")).toBeTruthy();
    expect(within(recibo).getByText(/dias seguidos/)).toBeTruthy();
    expect(within(recibo).queryByRole("button", { name: "Avaliar / Resenhar" })).toBeNull();
  });

  it("“Concluir sessão” encerra", () => {
    comAvanco();
    fireEvent.click(screen.getByRole("button", { name: "Concluir sessão" }));
    expect(useStore.getState().sessaoLeitura).toBeNull();
  });

  it("“Continuar lendo” volta para a sessão, sem perder nada", () => {
    comAvanco();
    const antes = useStore.getState().sessaoLeitura;
    fireEvent.click(screen.getByRole("button", { name: "Continuar lendo" }));
    expect(useStore.getState().confirmarEncerrarSessao).toBe(false);
    expect(useStore.getState().sessaoLeitura).toBe(antes);
  });

  it("obra que acabou oferece avaliar: encerra e abre a nota e a resenha", () => {
    comAvanco(obraBase({ status: "finalizado", chapter: 140 }));
    fireEvent.click(screen.getByRole("button", { name: "Avaliar / Resenhar" }));
    expect(useStore.getState().sessaoLeitura).toBeNull();
    expect(useStore.getState().conclusaoObra?.id).toBe("obra-1");
  });

  it("sem avanço, o fim continua sendo a pergunta de onde parou", () => {
    montar({ foco: false, confirmarEncerrarSessao: true, sessao: { capituloInicial: 12 } });
    expect(screen.queryByRole("dialog", { name: "Recibo da sessão" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Encerrar sessão de leitura" })).toBeTruthy();
  });
});

describe("o que a janelinha desenha", () => {
  it("leva o relógio da sessão e a meta rápida", () => {
    const agora = Date.now();
    const loja = {
      obras: [obraBase()],
      sessaoLeitura: {
        ...criarSessaoLeitura("obra-1", agora - (18 * 60 + 42) * 1000),
        capituloInicial: 10,
        metaSessao: 5,
      },
    };
    const estado = estadoDaJanelinha(loja, agora);
    expect(estado.relogio).toBe("18:42");
    expect(estado.meta).toBe("meta 2/5");
    expect(estado.tempo).toBe(null);
  });

  it("sem meta, nada de meta", () => {
    const agora = Date.now();
    const loja = { obras: [obraBase()], sessaoLeitura: criarSessaoLeitura("obra-1", agora) };
    expect(estadoDaJanelinha(loja, agora).meta).toBe(null);
  });
});
