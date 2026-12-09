import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

import { criarSessaoLeitura } from "../../../lib/sessaoLeitura";
import { useStore } from "../../../store/useStore";
import SessaoLeituraGlobal from "../SessaoLeituraGlobal";

const obra = {
  id: "obra-1",
  name: "Frieren",
  chapter: 12,
  last_chapter: 140,
  cover_url: null,
  status: "lendo",
};

beforeEach(() => {
  localStorage.clear();
  useStore.setState({
    obras: [obra],
    sessaoLeitura: criarSessaoLeitura(obra.id),
    sessaoLeituraAntiga: false,
    modoFocoAberto: true,
    trocaSessaoPendente: null,
    confirmarEncerrarSessao: false,
    painelSessao: { x: null, y: null, minimizado: false },
    eventoSessaoFinalizado: null,
  });
});

afterEach(() => {
  cleanup();
});

describe("Modo Foco e painel persistente", () => {
  it("mantém capa, título, progresso e controles essenciais", () => {
    render(<SessaoLeituraGlobal />);
    expect(screen.getByRole("dialog", { name: "Modo Foco" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Frieren" })).toBeTruthy();
    // O grupo carrega a frase inteira: na tela o número aparece uma vez
    // só, dentro do stepper, e é o rótulo do grupo que a conta para quem
    // lê por leitor de tela.
    expect(screen.getByRole("group", { name: "Capítulo 12 de 140" })).toBeTruthy();
    expect(screen.getByLabelText("Aumentar capítulo")).toBeTruthy();
    // Os dois cronômetros viraram um cartão com o seletor [ Foco | Pausa ].
    const cronometro = screen.getByRole("region", { name: "Cronômetro da sessão" });
    expect(within(cronometro).getByRole("radio", { name: "Foco" })).toBeTruthy();
    expect(within(cronometro).getByRole("radio", { name: "Pausa" })).toBeTruthy();
  });

  it("Escape sai do foco sem encerrar e mostra o painel", () => {
    render(<SessaoLeituraGlobal />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(useStore.getState().sessaoLeitura).not.toBeNull();
    expect(screen.getByLabelText("Sessão de leitura em andamento")).toBeTruthy();
  });

  it("minimiza, expande e encerra somente depois de confirmação", () => {
    render(<SessaoLeituraGlobal />);
    fireEvent.click(screen.getByRole("button", { name: "Continuar no painel" }));
    fireEvent.click(screen.getByRole("button", { name: "Minimizar" }));
    expect(screen.getByRole("button", { name: "Expandir sessão de leitura" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Expandir sessão de leitura" }));
    fireEvent.click(screen.getByRole("button", { name: "Encerrar" }));
    expect(screen.getByRole("dialog", { name: "Encerrar sessão de leitura" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Encerrar", exact: true }));
    expect(useStore.getState().sessaoLeitura).toBeNull();
  });

  it("permite mover o painel por teclado e o mantém em coordenadas válidas", () => {
    render(<SessaoLeituraGlobal />);
    fireEvent.click(screen.getByRole("button", { name: "Continuar no painel" }));
    const painel = screen.getByLabelText("Sessão de leitura em andamento");
    const mover = screen.getByRole("button", { name: "Mover painel da sessão" });
    const anterior = Number.parseFloat(painel.style.left);
    fireEvent.keyDown(mover, { key: "ArrowRight" });
    expect(Number.parseFloat(painel.style.left)).toBeGreaterThanOrEqual(anterior);
    expect(Number.parseFloat(painel.style.top)).toBeGreaterThanOrEqual(10);
  });

  it("remove o listener de visibilidade depois de desmontar", () => {
    const remover = vi.spyOn(document, "removeEventListener");
    const tela = render(<SessaoLeituraGlobal />);
    tela.unmount();
    expect(remover).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
  });

  it("inicia, pausa, retoma, acrescenta e cancela o foco", () => {
    render(<SessaoLeituraGlobal />);
    const limite = screen.getByRole("region", { name: "Cronômetro da sessão" });
    fireEvent.click(within(limite).getByRole("button", { name: "15 min" }));
    expect(useStore.getState().sessaoLeitura.limiteLeitura.estado).toBe("em_andamento");
    fireEvent.click(within(limite).getByRole("button", { name: "Pausar" }));
    fireEvent.click(within(limite).getByRole("button", { name: "Retomar" }));
    const antes = useStore.getState().sessaoLeitura.limiteLeitura.duracaoMs;
    fireEvent.click(within(limite).getByRole("button", { name: "+5 min" }));
    expect(useStore.getState().sessaoLeitura.limiteLeitura.duracaoMs).toBe(antes + 300_000);
    fireEvent.click(within(limite).getByRole("button", { name: "Cancelar" }));
    expect(useStore.getState().sessaoLeitura.limiteLeitura.estado).toBe("cancelado");
  });

  it("inicia uma pausa manual e volta à leitura", () => {
    render(<SessaoLeituraGlobal />);
    const pausa = screen.getByRole("region", { name: "Cronômetro da sessão" });
    fireEvent.click(within(pausa).getByRole("radio", { name: "Pausa" }));
    fireEvent.click(within(pausa).getByRole("button", { name: "5 min" }));
    expect(useStore.getState().sessaoLeitura.estado).toBe("intervalo");
    fireEvent.click(screen.getByRole("button", { name: "Voltar à leitura" }));
    expect(useStore.getState().sessaoLeitura.estado).toBe("lendo");
  });

  it("aceita tempo personalizado", () => {
    render(<SessaoLeituraGlobal />);
    const limite = screen.getByRole("region", { name: "Cronômetro da sessão" });
    // O campo só aparece para quem pede: "Outro" o revela.
    expect(within(limite).queryByLabelText("Minutos personalizados")).toBeNull();
    fireEvent.click(within(limite).getByRole("button", { name: "Outro" }));
    fireEvent.change(within(limite).getByLabelText("Minutos personalizados"), {
      target: { value: "7" },
    });
    fireEvent.click(within(limite).getByRole("button", { name: "Iniciar" }));
    expect(useStore.getState().sessaoLeitura.limiteLeitura.duracaoMs).toBe(420_000);
  });

  it("restaura sessão antiga somente depois de confirmação", () => {
    useStore.setState({ sessaoLeituraAntiga: true, modoFocoAberto: false });
    render(<SessaoLeituraGlobal />);
    fireEvent.click(screen.getByRole("button", { name: "Retomar" }));
    expect(useStore.getState().sessaoLeituraAntiga).toBe(false);
  });

  it("confirma a troca de obra e trata obra removida", () => {
    useStore.setState({
      modoFocoAberto: false,
      trocaSessaoPendente: { id: "obra-2", name: "Outra" },
    });
    const tela = render(<SessaoLeituraGlobal />);
    fireEvent.click(screen.getByRole("button", { name: "Substituir" }));
    expect(useStore.getState().sessaoLeitura.obraId).toBe("obra-2");
    tela.unmount();

    // `carregando: false` é o que faz este caso significar "a obra saiu
    // da estante", e não "a estante ainda não chegou". Sem ele, o estado
    // aqui é idêntico ao da abertura do app — e era assim que este teste
    // aprovava o aviso aparecendo em toda reabertura.
    useStore.setState({
      obras: [],
      carregando: false,
      trocaSessaoPendente: null,
      modoFocoAberto: false,
    });
    render(<SessaoLeituraGlobal />);
    expect(screen.getByRole("dialog", { name: "Obra indisponível" })).toBeTruthy();
  });

  // ---------- reabrir o app não é perder a obra ----------
  // A sessão é restaurada no import do módulo; a estante chega depois,
  // por efeito. Entre os dois instantes `obras` está vazio, e é o mesmo
  // formato de "a obra foi apagada". Avisar aí é avisar errado — e o
  // botão principal do aviso encerra a sessão que a pessoa acabou de
  // reabrir.
  it("não avisa que a obra sumiu enquanto a estante não chegou", () => {
    useStore.setState({
      obras: [],
      carregando: true,
      trocaSessaoPendente: null,
      modoFocoAberto: false,
      confirmarEncerrarSessao: false,
      sessaoLeituraAntiga: false,
    });
    render(<SessaoLeituraGlobal />);
    expect(
      screen.queryByRole("dialog", { name: "Obra indisponível" }),
      "avisou que a obra sumiu antes de a estante responder"
    ).toBeNull();
    expect(useStore.getState().sessaoLeitura, "a sessão foi perdida na abertura").toBeTruthy();
  });
});

// ---------- a sessão é da conta, não do aparelho ----------
// Ela mora no localStorage, e o `logout()` não a alcança: ele limpa o
// prefixo `cache:` e as chaves de progresso, e a chave da sessão é
// `estante:sessao-leitura:v1`. A guarda no componente é a única coisa
// entre "sair da conta" e "a próxima pessoa ver a obra de quem saiu".
//
// Ela não tinha teste nenhum.
describe("a sessão não atravessa a troca de conta", () => {
  const sessaoDe = (dono) => ({ ...criarSessaoLeitura("obra-1", Date.now(), dono) });

  const montarCom = (sessao, user) => {
    useStore.setState({
      sessaoLeitura: sessao,
      sessaoLeituraAntiga: false,
      modoFocoAberto: false,
      trocaSessaoPendente: null,
      confirmarEncerrarSessao: false,
      carregando: false,
      obras: [{ id: "obra-1", name: "Obra", chapter: 1 }],
      user,
    });
    render(<SessaoLeituraGlobal />);
  };

  it("encerra a sessão de outra conta", () => {
    montarCom(sessaoDe("u1"), { id: "u2" });
    expect(useStore.getState().sessaoLeitura, "a sessão de u1 sobreviveu para u2").toBeNull();
  });

  it("mantém a sessão da própria conta", () => {
    montarCom(sessaoDe("u1"), { id: "u1" });
    expect(useStore.getState().sessaoLeitura).toBeTruthy();
  });

  // Sessão sem dono é sessão que não dá para provar que é sua. Ela só
  // aparece com armazenamento corrompido — o `HomePage` (e o Card, que
  // inicia a sessão) exigem `user` para renderizar. Tratá-la como "de
  // todos" deixaria justamente a mais duvidosa atravessar.
  it("encerra a sessão sem dono", () => {
    montarCom(sessaoDe(null), { id: "u1" });
    expect(useStore.getState().sessaoLeitura, "sessão sem dono sobreviveu").toBeNull();
  });
});

// ---------- a largura que a folha pedia e a tela não dava ----------
// `sessao.css` declarava `width: min(760px, 100%)` para o Modo Foco, e
// isso NUNCA valeu: o `.modal` do index.css traz `max-width: 460px`, e
// max-width vence width. Medido no Chromium com o DOM real — o modal
// desenhava 460px, cada coluna de cronômetro ficava com 203, e os três
// atalhos de minuto quebravam 2+1. Foi fotografado por quem usa.
//
// Nada acusava, e nada acusaria: é uma declaração morta, não um erro. Os
// dois testes abaixo cobram as duas metades do conserto — pedir o degrau
// de largura que o app já tem, e não voltar a escrever largura na folha
// da feature, onde ela é engolida.
describe("o Modo Foco pede a largura pelo degrau do app", () => {
  const raiz = resolve(process.cwd(), "src");

  it("o modal carrega a classe do degrau", () => {
    // `user: null` explícito: o describe da guarda de conta acima deixa
    // um `user` no store, e a sessão do `beforeEach` nasce sem dono — a
    // guarda encerraria a sessão e não haveria modal para inspecionar.
    useStore.setState({ modoFocoAberto: true, user: null });
    render(<SessaoLeituraGlobal />);
    const dialogo = screen.getByRole("dialog", { name: "Modo Foco" });
    expect([...dialogo.classList], "sem degrau, o modal volta aos 460px").toContain("medio");
  });

  it("o degrau existe no index.css e é um teto maior que o padrão", () => {
    const css = readFileSync(join(raiz, "styles/index.css"), "utf8");
    const degrau = css.match(/\.modal\.medio\s*\{[^}]*max-width:\s*(\d+)px/);
    expect(degrau, "`.modal.medio` sumiu do index.css").toBeTruthy();
    const padrao = css.match(/\.modal\s*\{[\s\S]*?max-width:\s*(\d+)px/);
    expect(Number(degrau[1])).toBeGreaterThan(Number(padrao[1]));
  });

  it("a folha da sessão não volta a declarar largura para o modal", () => {
    const css = readFileSync(join(raiz, "features/sessao/sessao.css"), "utf8");
    // Só a regra `.sessao-foco` de fora de media query: o bloco de
    // celular declara `width: 100%` de propósito, junto do `border: 0`
    // que transforma o modal em tela cheia.
    const semMedia = css.split("@media")[0];
    const regra = semMedia.match(/\.sessao-foco\s*\{([^}]*)\}/);
    expect(regra, "a regra `.sessao-foco` sumiu").toBeTruthy();
    expect(regra[1], "largura aqui é engolida pelo max-width do `.modal`").not.toMatch(
      /(^|[^-])width\s*:/
    );
  });
});

it("continua no painel sem obra, pausa e volta ao foco com a mesma sessão", () => {
  useStore.setState({ sessaoLeitura: criarSessaoLeitura(null) });
  render(<SessaoLeituraGlobal />);
  const inicio = useStore.getState().sessaoLeitura.criadaEm;
  fireEvent.click(screen.getByRole("button", { name: "Continuar no painel" }));
  expect(screen.getByLabelText("Sessão de leitura em andamento")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Pausar", exact: true }));
  expect(useStore.getState().sessaoLeitura.estado).toBe("pausado");
  fireEvent.click(screen.getByRole("button", { name: "Retomar", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Expandir", exact: true }));
  expect(screen.getByRole("dialog", { name: "Modo Foco" })).toBeTruthy();
  expect(useStore.getState().sessaoLeitura.criadaEm).toBe(inicio);
});

// ---------- o fim da sessão pergunta onde a pessoa parou ----------
// Encerrar só apagava o cronômetro: os 25 minutos lidos não deixavam
// rastro na obra, e o "+" no card era o passo que se esquecia.
describe("encerrar a sessão grava onde a pessoa parou", () => {
  const abrirEncerrar = () => {
    useStore.setState({ confirmarEncerrarSessao: true });
    render(<SessaoLeituraGlobal />);
  };

  it("pergunta o capítulo, já preenchido com o atual", () => {
    abrirEncerrar();
    expect(screen.getByLabelText("Capítulo em que você parou").value).toBe("12");
  });

  it("“+5” e “Salvar e encerrar” gravam o novo capítulo e encerram", async () => {
    abrirEncerrar();
    fireEvent.click(screen.getByRole("button", { name: "+5" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar e encerrar" }));
    await vi.waitFor(() => expect(useStore.getState().sessaoLeitura).toBeNull());
    expect(useStore.getState().obras[0].chapter).toBe(17);
  });

  it("sem mudar o número, só encerra e o progresso fica como estava", async () => {
    abrirEncerrar();
    fireEvent.click(screen.getByRole("button", { name: "Encerrar" }));
    await vi.waitFor(() => expect(useStore.getState().sessaoLeitura).toBeNull());
    expect(useStore.getState().obras[0].chapter).toBe(12);
  });

  it("obra finalizada não pergunta nada", () => {
    useStore.setState({ obras: [{ ...obra, status: "finalizado", chapter: 140 }] });
    abrirEncerrar();
    expect(screen.queryByLabelText("Capítulo em que você parou")).toBeNull();
    expect(screen.getByText(/O progresso da obra não será alterado/)).toBeTruthy();
  });
});

// ---------- o fim do tempo também pergunta onde a pessoa parou ----------
describe("quando o limite de leitura termina", () => {
  it("pergunta o capítulo; salvar mantém a sessão", async () => {
    useStore.setState({ perguntaFimDoTempo: true, modoFocoAberto: false });
    render(<SessaoLeituraGlobal />);
    expect(screen.getByRole("dialog", { name: "Tempo de leitura concluído" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "+2" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar e continuar" }));
    await vi.waitFor(() => expect(useStore.getState().obras[0].chapter).toBe(14));
    expect(useStore.getState().sessaoLeitura, "a sessão continua").not.toBeNull();
    await vi.waitFor(() => expect(useStore.getState().perguntaFimDoTempo).toBe(false));
  });
});
