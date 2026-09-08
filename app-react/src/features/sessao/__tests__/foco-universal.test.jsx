import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import EscolherObraFoco, { obrasParaFoco } from "../EscolherObraFoco";
import Masthead from "../../../components/Masthead";

// ---------- "deixar o Modo Foco como algo universal" ----------
// Pedido do dono. Ele só existia dentro do card: para focar era preciso
// achar a obra na estante, abrir o card e descer até o botão — e, com uma
// sessão já correndo, voltar a ela pedia procurar a MESMA obra de novo.
//
// A porta nova responde à situação: com sessão, volta para ela; sem
// sessão, abre uma NOVA — só com o cronômetro. A obra é opcional e entra
// depois, de dentro do foco ("não precisa colocar uma obra em si, pode
// ser só o timer com o tempo").

const obra = (p = {}) => ({
  id: "o1",
  name: "Eleceed",
  status: "lendo",
  chapter: 12,
  last_chapter: 416,
  tags: [],
  tipo: "manga",
  favorite: false,
  updated_at: "2026-09-06T12:00:00.000Z",
  ...p,
});

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "u1" },
    perfil: null,
    obras: [obra()],
    sessaoLeitura: null,
    escolhaFocoAberta: false,
    modoFocoAberto: false,
    trocaSessaoPendente: null,
    secao: "lib",
    idioma: "pt",
    ...p,
  });

beforeEach(() => {
  localStorage.clear();
  montar();
});
afterEach(cleanup);

describe("a porta do foco no cabeçalho", () => {
  // ---------- primeiro o tempo, depois a obra ----------
  // A primeira versão abria uma lista perguntando "o que você vai ler?".
  // O dono cortou a pergunta: "não precisa colocar uma obra em si, pode
  // ser só o timer com o tempo". Quem toca no foco quer o cronômetro
  // correndo agora — a obra, se ela importar, entra depois.
  it("sem sessão, ela abre o foco com o cronômetro e nenhuma obra", () => {
    render(<Masthead />);
    fireEvent.click(screen.getByRole("button", { name: "Modo Foco" }));
    const { sessaoLeitura, modoFocoAberto, escolhaFocoAberta } = useStore.getState();
    expect(modoFocoAberto).toBe(true);
    expect(sessaoLeitura, "a sessão nasce no toque").toBeTruthy();
    expect(sessaoLeitura.obraId, "e nasce sem obra").toBe(null);
    expect(escolhaFocoAberta, "nada de lista antes do cronômetro").toBe(false);
  });

  it("com sessão, ela volta para a sessão em vez de perguntar", () => {
    montar({ sessaoLeitura: { obraId: "o1", estado: "lendo", usuarioId: "u1" } });
    render(<Masthead />);
    // o nome muda junto: o botão promete o que ele faz
    fireEvent.click(screen.getByRole("button", { name: "Voltar ao Modo Foco" }));
    expect(useStore.getState().modoFocoAberto).toBe(true);
    expect(useStore.getState().escolhaFocoAberta).toBe(false);
  });
});

describe("a escolha da obra", () => {
  it("sem sessão, escolher uma obra abre a sessão dela", () => {
    montar({ escolhaFocoAberta: true });
    render(<EscolherObraFoco />);
    fireEvent.click(screen.getByRole("button", { name: /Eleceed/ }));
    const { sessaoLeitura, modoFocoAberto, escolhaFocoAberta } = useStore.getState();
    expect(sessaoLeitura?.obraId).toBe("o1");
    expect(modoFocoAberto, "escolher já entra no foco").toBe(true);
    expect(escolhaFocoAberta, "e a escolha sai da frente").toBe(false);
  });

  // O caso do dono: o foco já está aberto com o cronômetro correndo, e a
  // obra chega depois. O tempo não pode recomeçar por causa disso.
  it("com sessão correndo, a obra é pendurada sem reiniciar o tempo", () => {
    const criadaEm = Date.now() - 5 * 60 * 1000;
    montar({
      escolhaFocoAberta: true,
      sessaoLeitura: {
        versao: 1,
        obraId: null,
        usuarioId: "u1",
        estado: "lendo",
        criadaEm,
        atualizadaEm: criadaEm,
        limiteLeitura: { estado: "inativo" },
        cronometroPausa: { estado: "inativo" },
      },
    });
    render(<EscolherObraFoco />);
    fireEvent.click(screen.getByRole("button", { name: /Eleceed/ }));
    const { sessaoLeitura } = useStore.getState();
    expect(sessaoLeitura.obraId).toBe("o1");
    expect(sessaoLeitura.criadaEm, "a sessão é a mesma; só ganhou etiqueta").toBe(criadaEm);
  });

  it("estante sem obra em andamento oferece cadastrar, e não um beco", () => {
    montar({ obras: [], escolhaFocoAberta: true });
    render(<EscolherObraFoco />);
    fireEvent.click(screen.getByRole("button", { name: /Cadastrar a primeira/ }));
    expect(useStore.getState().formAberto).toBeTruthy();
    expect(useStore.getState().escolhaFocoAberta).toBe(false);
  });
});

// A regra da lista mora numa função pura para poder ser conferida sem
// montar tela nenhuma — são quatro casos e nenhum deles é visual.
describe("quais obras a escolha oferece", () => {
  const emAndamento = obra({ id: "a", name: "Andando", updated_at: "2026-01-01" });
  const antiga = obra({ id: "b", name: "Antiga", updated_at: "2020-01-01" });
  const nova = obra({ id: "c", name: "Nova", updated_at: "2026-09-01" });

  it("as em 'Lendo' vêm primeiro, mesmo sendo as mais antigas", () => {
    const lista = obrasParaFoco([
      obra({ id: "x", name: "Começar", status: "comecar", updated_at: "2026-09-05" }),
      antiga,
    ]);
    expect(lista.map((o) => o.id)).toEqual(["b", "x"]);
  });

  it("dentro do grupo, a mexida por último vem antes", () => {
    expect(obrasParaFoco([antiga, nova, emAndamento]).map((o) => o.id)).toEqual(["c", "a", "b"]);
  });

  it("finalizada e arquivada ficam de fora", () => {
    const lista = obrasParaFoco([
      obra({ id: "f", status: "finalizado" }),
      obra({ id: "arq", tags: ["_arquivada"] }),
      antiga,
    ]);
    expect(lista.map((o) => o.id)).toEqual(["b"]);
  });

  it("a lista tem teto: escolher não pode virar rolagem", () => {
    const muitas = Array.from({ length: 40 }, (_, i) => obra({ id: `o${i}` }));
    expect(obrasParaFoco(muitas)).toHaveLength(12);
  });
});
