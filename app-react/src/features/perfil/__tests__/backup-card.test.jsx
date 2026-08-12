import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";

const exportarObras = vi.fn();
const importarObras = vi.fn();
vi.mock("../../../services/backupService", () => ({
  exportarObras: (...a) => exportarObras(...a),
  importarObras: (...a) => importarObras(...a),
}));

import { useStore } from "../../../store/useStore";
import BackupCard from "../BackupCard";

const setObras = vi.fn();
const mostrarToast = vi.fn();

const arquivo = () => new File(["conteudo"], "estante.json", { type: "application/json" });

const montar = (obras = []) =>
  useStore.setState({ user: { id: "u1" }, obras, setObras, mostrarToast });

beforeEach(() => {
  cleanup();
  exportarObras.mockReset();
  importarObras.mockReset();
  setObras.mockClear();
  mostrarToast.mockClear();
});

describe("BackupCard — exportar", () => {
  it("exporta e avisa quantas obras saíram", () => {
    exportarObras.mockReturnValue(5);
    montar([{ id: "1" }]);
    const { getByText } = render(<BackupCard />);
    fireEvent.click(getByText(/Exportar dados/));
    expect(mostrarToast).toHaveBeenCalledWith("Exportadas 5 obras.");
  });
});

describe("BackupCard — importar", () => {
  it("importa e põe as novas na estante", async () => {
    importarObras.mockResolvedValue([{ id: "n1", name: "Berserk" }]);
    montar([{ id: "velha", name: "Outra" }]);
    const { container } = render(<BackupCard />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [arquivo()] } });

    await waitFor(() => expect(setObras).toHaveBeenCalled());
    const ids = setObras.mock.calls[0][0].map((o) => o.id);
    expect(ids).toEqual(["n1", "velha"]);
  });

  it("nada novo não mexe na estante, só avisa", async () => {
    importarObras.mockResolvedValue([]);
    montar([{ id: "velha" }]);
    const { container } = render(<BackupCard />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [arquivo()] } });

    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith("Todas as obras do arquivo já estão na estante.")
    );
    expect(setObras).not.toHaveBeenCalled();
  });

  it("arquivo inválido avisa sem travar", async () => {
    importarObras.mockRejectedValue(new Error("json malformado"));
    montar([]);
    const { container } = render(<BackupCard />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [arquivo()] } });

    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith("Arquivo inválido ou corrompido.")
    );
  });

  // `useRealtimeObras` atualiza a estante quando OUTRO aparelho mexe
  // nela. Se isso chegar enquanto o arquivo ainda está sendo lido e
  // comparado (importarObras), mesclar em cima do fecho VELHO de
  // `obras` apagaria essa mudança concorrente.
  it("uma mudança na estante vinda de outro aparelho, no meio da importação, não se perde", async () => {
    let terminar;
    importarObras.mockReturnValue(
      new Promise((r) => {
        terminar = r;
      })
    );
    montar([{ id: "velha", name: "Outra" }]);
    const { container } = render(<BackupCard />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [arquivo()] } });

    useStore.setState({
      obras: [
        { id: "velha", name: "Outra" },
        { id: "concorrente", name: "Chegou de outro aparelho" },
      ],
    });

    terminar([{ id: "n1", name: "Berserk" }]);
    await waitFor(() => expect(setObras).toHaveBeenCalled());

    const ids = setObras.mock.calls.at(-1)[0].map((o) => o.id);
    expect(ids).toContain("concorrente");
    expect(ids).toContain("n1");
  });
});
