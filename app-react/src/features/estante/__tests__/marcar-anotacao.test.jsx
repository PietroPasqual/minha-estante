import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarVolumes: vi.fn(async () => null),
}));
vi.mock("../../../services/capaService", () => ({ enviarCapa: vi.fn(async () => "") }));
vi.mock("../../../services/midiasService", () => ({ vincular: vi.fn(async () => null) }));
vi.mock("../../../services/buscaCompartilhadaService", () => ({
  registrarEscolha: vi.fn(async () => {}),
}));
vi.mock("../../../hooks/useSugestoes", () => ({
  useSugestoes: () => ({ sugestoes: [], buscando: false, vazio: false, limpar: vi.fn() }),
}));

import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";

const salvarObra = vi.fn();

const abrir = (obra) => {
  salvarObra.mockReset();
  useStore.setState({
    formAberto: obra,
    user: { id: "u1" },
    fecharForm: vi.fn(),
    salvarObra,
    mostrarToast: vi.fn(),
  });
  return render(<ObraForm />);
};

const marca = () => screen.queryByLabelText(/Mostrar esta anotação no meu perfil/i);
const campoNotas = () => document.getElementById("f-notes");
const salvar = () => fireEvent.click(screen.getByText(/Salvar alterações|Adicionar/));
const enviado = () => salvarObra.mock.calls[0][0];

beforeEach(() => {
  try {
    localStorage.clear();
  } catch {
    /* depósito bloqueado: o formulário funciona sem ele */
  }
});
afterEach(cleanup);

// ---------- publicar é um ato sobre ESTE texto ----------
// A marca fica colada no campo de Anotações, e não numa tela de
// Configurações, porque é aqui que a pessoa está lendo o que escreveu.
// Uma chave distante publicaria de uma vez tudo que ela já escreveu
// achando que ninguém leria.
describe("a marca vive ao lado do texto", () => {
  it("obra sem anotação não oferece a marca", () => {
    abrir({ id: "o1", name: "Obra", notes: "" });
    expect(marca()).toBeNull();
  });

  // Marcar num campo vazio seria prometer sobre nada — e viraria uma
  // permissão esquecida, esperando o dia em que alguém escrevesse ali.
  it("a marca aparece assim que há texto", () => {
    abrir({ id: "o1", name: "Obra", notes: "" });
    fireEvent.change(campoNotas(), { target: { value: "escrevi agora" } });
    expect(marca()).toBeTruthy();
  });

  it("apagar o texto tira a marca da tela de novo", () => {
    abrir({ id: "o1", name: "Obra", notes: "tinha texto" });
    expect(marca()).toBeTruthy();
    fireEvent.change(campoNotas(), { target: { value: "  " } });
    expect(marca()).toBeNull();
  });

  it("obra já marcada abre com a marca ligada", () => {
    abrir({ id: "o1", name: "Obra", notes: "pode ler", notes_publica: true });
    expect(marca().checked).toBe(true);
  });

  it("obra com anotação não marcada abre desligada", () => {
    abrir({ id: "o1", name: "Obra", notes: "só minha" });
    expect(marca().checked).toBe(false);
  });
});

// ---------- o que chega ao `salvarObra` ----------
// O par viaja junto porque o `salvarNota` regrava a linha inteira:
// mandar só um dos dois apagaria o outro.
describe("o que o formulário manda ao salvar", () => {
  it("marcar manda o par, mesmo sem tocar no texto", async () => {
    abrir({ id: "o1", name: "Obra", notes: "texto igual" });
    fireEvent.click(marca());
    salvar();
    await waitFor(() => expect(salvarObra).toHaveBeenCalled());
    expect(enviado().notes).toBe("texto igual");
    expect(enviado().notes_publica).toBe(true);
  });

  it("desmarcar também chega ao banco", async () => {
    abrir({ id: "o1", name: "Obra", notes: "texto", notes_publica: true });
    fireEvent.click(marca());
    salvar();
    await waitFor(() => expect(salvarObra).toHaveBeenCalled());
    expect(enviado().notes_publica).toBe(false);
  });

  // Sumir da tela nunca foi garantia: quem marcou, apagou o texto e
  // salvou não pode deixar para trás uma linha marcada.
  it("apagar o texto zera a marca no que sobe", async () => {
    abrir({ id: "o1", name: "Obra", notes: "tinha", notes_publica: true });
    fireEvent.change(campoNotas(), { target: { value: "" } });
    salvar();
    await waitFor(() => expect(salvarObra).toHaveBeenCalled());
    expect(enviado().notes).toBeNull();
    expect(enviado().notes_publica).toBe(false);
  });

  // Quem não mexeu em anotação nenhuma não deve regravá-la: o campo
  // ausente é o que protege o texto de quem editou só o progresso.
  it("editar outro campo não manda anotação nem marca", async () => {
    abrir({ id: "o1", name: "Obra", notes: "intacta", notes_publica: true });
    fireEvent.change(document.getElementById("f-name"), { target: { value: "Outro nome" } });
    salvar();
    await waitFor(() => expect(salvarObra).toHaveBeenCalled());
    expect("notes" in enviado()).toBe(false);
    expect("notes_publica" in enviado()).toBe(false);
  });
});
