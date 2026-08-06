import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";
import { TAG_ARQUIVO } from "../../../lib/arquivo";

vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarVolumes: vi.fn(async () => null),
  buscarSugestoes: vi.fn(async () => []),
  esperaDoAniList: vi.fn(() => 0),
}));
vi.mock("../../../services/midiasService", () => ({ vincular: vi.fn(async () => null) }));

const salvarObra = vi.fn(async () => {});

// O campo de tags mora dentro de "Mais detalhes", que abre fechado.
const abrir = (obra) => {
  useStore.setState({ formAberto: obra, user: { id: "u1" }, salvarObra });
  render(<ObraForm />);
  fireEvent.click(screen.getByText(/Mais detalhes/i));
};

const salvar = async () => {
  fireEvent.click(screen.getByRole("button", { name: /Salvar|Adicionar/i }));
  await waitFor(() => expect(salvarObra).toHaveBeenCalled());
  return salvarObra.mock.calls[0][0];
};

const obra = (p = {}) => ({
  id: "o1",
  name: "Berserk",
  tipo: "manga",
  status: "lendo",
  chapter: 10,
  tags: [],
  ...p,
});

beforeEach(() => {
  cleanup();
  salvarObra.mockClear();
  useStore.setState({ formAberto: null });
});

// `_arquivada` é tag RESERVADA: existe para não precisar de coluna nova
// no banco, e para ficar escondida. Ela vazava para o campo de texto do
// formulário — e quem mexesse nesse campo desarquivava a obra sem saber.
describe("a tag reservada não aparece nem se perde", () => {
  it("o campo de tags não mostra a reservada", () => {
    abrir(obra({ tags: ["favoritos", TAG_ARQUIVO, "reler"] }));
    expect(screen.getByLabelText(/Tags/i).value).toBe("favoritos, reler");
  });

  it("editar uma obra arquivada NÃO a desarquiva", async () => {
    abrir(obra({ tags: ["favoritos", TAG_ARQUIVO] }));
    fireEvent.change(screen.getByLabelText(/Tags/i), { target: { value: "outra coisa" } });
    expect((await salvar()).tags).toEqual(["outra coisa", TAG_ARQUIVO]);
  });

  it("obra não arquivada continua não arquivada", async () => {
    abrir(obra({ tags: ["favoritos"] }));
    expect((await salvar()).tags).toEqual(["favoritos"]);
  });

  // O contrário também: digitar a reservada à mão não pode arquivar,
  // porque o estado de arquivo é do botão Arquivar.
  it("digitar '_arquivada' à mão não arquiva", async () => {
    abrir(obra({ tags: [] }));
    fireEvent.change(screen.getByLabelText(/Tags/i), { target: { value: `ação, ${TAG_ARQUIVO}` } });
    expect((await salvar()).tags).toEqual(["ação"]);
  });
});
