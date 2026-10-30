import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor, act, screen } from "@testing-library/react";

const exportarObras = vi.fn();
const importarObras = vi.fn();
const baixarRelatorio = vi.fn(() => true);
const exportarTodosOsDados = vi.fn();
const previaDoBackup = vi.fn();
const exportarObrasCsv = vi.fn();
const anotarBackup = vi.fn();
const ultimoBackup = vi.fn(() => null);
vi.mock("../../../services/backupService", () => ({
  previaDoBackup: (...a) => previaDoBackup(...a),
  exportarObrasCsv: (...a) => exportarObrasCsv(...a),
  anotarBackup: (...a) => anotarBackup(...a),
  ultimoBackup: (...a) => ultimoBackup(...a),
  exportarObras: (...a) => exportarObras(...a),
  importarObras: (...a) => importarObras(...a),
  baixarRelatorio: (...a) => baixarRelatorio(...a),
  exportarTodosOsDados: (...a) => exportarTodosOsDados(...a),
}));

// O retorno da importação passou a ter quatro montes — criadas,
// duplicadas, inválidas e falhas. Antes era só a lista das criadas, e
// tudo o que não entrava virava a mesma ausência.
const resultado = (parcial = {}) => ({
  criadas: [],
  duplicadas: 0,
  invalidas: [],
  falhas: [],
  ...parcial,
});

import { useStore } from "../../../store/useStore";
import BackupCard from "../BackupCard";

const setObras = vi.fn();
const mostrarToast = vi.fn();

const arquivo = () => new File(["conteudo"], "estante.json", { type: "application/json" });

const montar = (obras = []) =>
  useStore.setState({ user: { id: "u1" }, versaoDaSessao: 0, obras, setObras, mostrarToast });

beforeEach(() => {
  cleanup();
  exportarObras.mockReset();
  importarObras.mockReset();
  setObras.mockClear();
  mostrarToast.mockClear();
  baixarRelatorio.mockClear();
  baixarRelatorio.mockReturnValue(true);
  exportarTodosOsDados.mockReset();
  previaDoBackup.mockReset();
  previaDoBackup.mockResolvedValue({ total: 1, novas: 1, duplicadas: 0, invalidas: 0 });
  exportarObrasCsv.mockReset();
  anotarBackup.mockClear();
  ultimoBackup.mockReset();
  ultimoBackup.mockReturnValue(null);
});

// Escolher o arquivo agora só mostra o resumo; quem grava é o botão.
const escolherEConfirmar = async (container) => {
  fireEvent.change(container.querySelector('input[type="file"]'), {
    target: { files: [arquivo()] },
  });
  fireEvent.click(await screen.findByRole("button", { name: /^Importar \d+ obras?$/ }));
};

describe("BackupCard — exportar a estante", () => {
  it("estante vazia avisa em vez de baixar arquivo vazio", () => {
    exportarObras.mockImplementation(() => {
      throw new Error("Nada para exportar ainda.");
    });
    montar([]);
    const { getByRole } = render(<BackupCard />);
    fireEvent.click(getByRole("button", { name: /Exportar estante/ }));
    expect(mostrarToast).toHaveBeenCalledWith("Nada para exportar ainda.");
  });

  it("exporta e avisa quantas obras saíram", () => {
    exportarObras.mockReturnValue(5);
    montar([{ id: "1" }]);
    const { getByRole } = render(<BackupCard />);
    fireEvent.click(getByRole("button", { name: /Exportar estante/ }));
    expect(mostrarToast).toHaveBeenCalledWith("Exportadas 5 obras.");
  });
});

// ---------- e "todos os meus dados", que é outra coisa ----------
// A exportação da estante leva as obras. Esta leva tudo o que o app
// guarda da conta — e não volta pela importação.
describe("BackupCard — exportar todos os dados", () => {
  const arquivo = (parcial = {}) => ({
    completo: true,
    contagem: { obras: 12, mensagens: 30 },
    ...parcial,
  });

  it("os dois botões são coisas diferentes, e dizem isso", () => {
    montar([]);
    const { getByRole } = render(<BackupCard />);
    expect(getByRole("button", { name: /Exportar estante/ })).toBeTruthy();
    expect(getByRole("button", { name: /Exportar todos os meus dados/ })).toBeTruthy();
  });

  it("conta quantos registros saíram", async () => {
    exportarTodosOsDados.mockResolvedValue(arquivo());
    montar([]);
    const { getByText } = render(<BackupCard />);
    fireEvent.click(getByText(/Exportar todos os meus dados/));
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith("Seus dados saíram: 42 registros.")
    );
  });

  // Um arquivo furado com cara de completo é pior do que nenhum: a
  // pessoa guarda e só descobre quando precisa.
  it("com parte faltando, avisa que está incompleto", async () => {
    exportarTodosOsDados.mockResolvedValue(
      arquivo({ completo: false, incompleto: [{ o_que: "mensagens", motivo: "recusou" }] })
    );
    montar([]);
    const { getByText } = render(<BackupCard />);
    fireEvent.click(getByText(/Exportar todos os meus dados/));
    await waitFor(() => {
      expect(mostrarToast.mock.calls.at(-1)[0]).toMatch(/1 parte\(s\) faltaram/);
    });
  });

  it("o que está saindo aparece enquanto sai", async () => {
    let terminar;
    exportarTodosOsDados.mockImplementation(async (_id, aoAndar) => {
      aoAndar({ feitas: 3, total: 19, o_que: "sessoes_de_leitura" });
      return new Promise((r) => (terminar = () => r(arquivo())));
    });
    montar([]);
    const { getByRole, findByText } = render(<BackupCard />);
    fireEvent.click(getByRole("button", { name: /Exportar todos os meus dados/ }));

    // o `_` do nome da fonte não vai para a tela
    await findByText(/sessoes de leitura/);
    expect(getByRole("button", { name: /Reunindo/ }).disabled).toBe(true);
    terminar();
    await waitFor(() => expect(mostrarToast).toHaveBeenCalled());
  });

  it("falha ao exportar chega à tela com o motivo", async () => {
    exportarTodosOsDados.mockRejectedValue(new Error("O navegador bloqueou o download."));
    montar([]);
    const { getByText } = render(<BackupCard />);
    fireEvent.click(getByText(/Exportar todos os meus dados/));
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith("O navegador bloqueou o download.")
    );
  });
});

describe("BackupCard — importar", () => {
  it.each([
    { user: { id: "u2" }, versaoDaSessao: 1 },
    { user: { id: "u1" }, versaoDaSessao: 2 },
  ])("não entrega uma importação atrasada à nova sessão ($versaoDaSessao)", async (sessao) => {
    let terminar;
    importarObras.mockReturnValue(
      new Promise((resolve) => {
        terminar = resolve;
      })
    );
    montar([{ id: "velha" }]);
    const { container, unmount } = render(<BackupCard />);
    await escolherEConfirmar(container);
    unmount();
    useStore.setState({ ...sessao, obras: [{ id: "nova-conta" }] });
    await act(async () => terminar(resultado({ criadas: [{ id: "importada-na-anterior" }] })));
    expect(setObras).not.toHaveBeenCalled();
    expect(mostrarToast).not.toHaveBeenCalled();
    expect(useStore.getState().obras).toEqual([{ id: "nova-conta" }]);
  });

  it("a renovação do usuário na mesma sessão preserva a importação", async () => {
    let terminar;
    importarObras.mockReturnValue(
      new Promise((resolve) => {
        terminar = resolve;
      })
    );
    montar([{ id: "velha" }]);
    const { container } = render(<BackupCard />);
    await escolherEConfirmar(container);
    act(() => useStore.setState({ user: { id: "u1", atualizado: true } }));
    await act(async () => terminar(resultado({ criadas: [{ id: "nova" }] })));
    expect(setObras).toHaveBeenCalledWith([{ id: "nova" }, { id: "velha" }]);
  });

  it("importa e põe as novas na estante", async () => {
    importarObras.mockResolvedValue(resultado({ criadas: [{ id: "n1", name: "Berserk" }] }));
    montar([{ id: "velha", name: "Outra" }]);
    const { container } = render(<BackupCard />);
    await escolherEConfirmar(container);

    await waitFor(() => expect(setObras).toHaveBeenCalled());
    const ids = setObras.mock.calls[0][0].map((o) => o.id);
    expect(ids).toEqual(["n1", "velha"]);
  });

  it("tudo duplicado não mexe na estante, e é dito assim", async () => {
    importarObras.mockResolvedValue(resultado({ duplicadas: 3 }));
    montar([{ id: "velha" }]);
    const { container } = render(<BackupCard />);
    await escolherEConfirmar(container);

    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith("3 já estavam aqui."));
    expect(setObras).not.toHaveBeenCalled();
  });

  // ---------- a mentira que este bloco veio corrigir ----------
  // Com TODAS as obras falhando, `criadas` vinha vazia — e a tela lia
  // essa ausência como "já estavam todas aqui". A pessoa fechava o app
  // achando que o backup tinha entrado.
  it("com tudo falhando, NÃO diz que já estavam aqui", async () => {
    const falhas = Array.from({ length: 300 }, (_, i) => ({
      linha: i + 1,
      nome: "Obra " + i,
      motivo: "recusada pelo servidor",
    }));
    importarObras.mockResolvedValue(resultado({ falhas }));
    montar([]);
    const { container, findByText } = render(<BackupCard />);
    await escolherEConfirmar(container);

    await waitFor(() => expect(mostrarToast).toHaveBeenCalled());
    const dito = mostrarToast.mock.calls.at(-1)[0];
    expect(dito, "a frase antiga voltou").not.toMatch(/já estava/i);
    expect(dito).toMatch(/300 não entraram/);
    expect(setObras).not.toHaveBeenCalled();

    // e o que não entrou fica na tela, com como saber o quê
    await findByText(/300 obra\(s\) não entraram/);
  });

  it("o relatório do que não entrou pode ser baixado", async () => {
    const r = resultado({
      criadas: [{ id: "n1", name: "Boa" }],
      falhas: [{ linha: 2, nome: "Ruim", motivo: "recusada pelo servidor" }],
    });
    importarObras.mockResolvedValue(r);
    montar([]);
    const { container, findByText } = render(<BackupCard />);
    await escolherEConfirmar(container);

    fireEvent.click(await findByText(/Baixar relatório/));
    expect(baixarRelatorio).toHaveBeenCalledWith(r);
  });

  it("o progresso da importação aparece enquanto ela anda", async () => {
    let terminar;
    importarObras.mockImplementation(async (_f, _o, _u, aoAndar) => {
      aoAndar({ feitas: 10, total: 25 });
      return new Promise((r) => (terminar = () => r(resultado({ criadas: [] }))));
    });
    montar([]);
    const { container, findByText } = render(<BackupCard />);
    await escolherEConfirmar(container);
    await findByText(/Importando 10 de 25/);
    terminar();
    await waitFor(() => expect(mostrarToast).toHaveBeenCalled());
  });

  it("navegador que bloqueia o relatório avisa, em vez de não fazer nada", async () => {
    baixarRelatorio.mockReturnValue(false);
    importarObras.mockResolvedValue(
      resultado({ falhas: [{ linha: 1, nome: "X", motivo: "recusada" }] })
    );
    montar([]);
    const { container, findByText } = render(<BackupCard />);
    await escolherEConfirmar(container);
    fireEvent.click(await findByText(/Baixar relatório/));
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith("O navegador bloqueou o download.")
    );
  });

  it("importação sem problema nenhum não mostra painel de falhas", async () => {
    importarObras.mockResolvedValue(resultado({ criadas: [{ id: "n1", name: "Boa" }] }));
    montar([]);
    const { container, queryByText } = render(<BackupCard />);
    await escolherEConfirmar(container);

    await waitFor(() => expect(setObras).toHaveBeenCalled());
    expect(queryByText(/Baixar relatório/)).toBeNull();
  });

  // "Inválido ou corrompido" para todo caso não dava a ninguém o que
  // fazer a respeito. A mensagem do serviço diz QUAL é o problema.
  it("o motivo real do arquivo recusado chega à tela", async () => {
    importarObras.mockRejectedValue(new Error("Arquivo de uma versão mais nova (2)."));
    montar([]);
    const { container } = render(<BackupCard />);
    await escolherEConfirmar(container);

    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith("Arquivo de uma versão mais nova (2).")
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
    await escolherEConfirmar(container);

    useStore.setState({
      obras: [
        { id: "velha", name: "Outra" },
        { id: "concorrente", name: "Chegou de outro aparelho" },
      ],
    });

    terminar(resultado({ criadas: [{ id: "n1", name: "Berserk" }] }));
    await waitFor(() => expect(setObras).toHaveBeenCalled());

    const ids = setObras.mock.calls.at(-1)[0].map((o) => o.id);
    expect(ids).toContain("concorrente");
    expect(ids).toContain("n1");
  });
});

// ---------- escolher o arquivo não grava ----------
// Um toque no arquivo errado gravava cem obras na estante. Agora o
// arquivo é lido e resumido, e só o botão do resumo grava.
describe("BackupCard — confirmar antes de restaurar", () => {
  it("mostra o resumo e não grava até confirmar", async () => {
    previaDoBackup.mockResolvedValue({ total: 12, novas: 9, duplicadas: 3, invalidas: 0 });
    montar([]);
    const { container } = render(<BackupCard />);
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [arquivo()] },
    });
    await screen.findByText(/O arquivo tem 12 obras/);
    expect(screen.getByText(/3 já na estante/)).toBeTruthy();
    expect(importarObras).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(importarObras).not.toHaveBeenCalled();
  });

  it("arquivo recusado na leitura avisa e não abre o resumo", async () => {
    previaDoBackup.mockRejectedValue(new Error("Arquivo não é um JSON válido."));
    montar([]);
    const { container } = render(<BackupCard />);
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [arquivo()] },
    });
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith("Arquivo não é um JSON válido."));
    expect(screen.queryByText(/O arquivo tem/)).toBeNull();
  });
});

describe("BackupCard — último backup e planilha", () => {
  it("sem backup, diz que nunca houve; exportar anota", () => {
    exportarObras.mockReturnValue(1);
    montar([{ id: "1" }]);
    render(<BackupCard />);
    expect(screen.getByText(/ainda não fez nenhum backup/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Exportar estante/ }));
    expect(anotarBackup).toHaveBeenCalledWith("u1");
  });

  it("com backup antigo, diz há quanto tempo", () => {
    ultimoBackup.mockReturnValue(Date.now() - 14 * 864e5);
    montar([]);
    render(<BackupCard />);
    expect(screen.getByText(/Último backup neste aparelho: há 14 dias/)).toBeTruthy();
  });

  it("baixa a planilha", () => {
    exportarObrasCsv.mockReturnValue(2);
    montar([{ id: "1" }, { id: "2" }]);
    render(<BackupCard />);
    fireEvent.click(screen.getByRole("button", { name: /planilha/ }));
    expect(mostrarToast).toHaveBeenCalledWith("Exportadas 2 obras em planilha.");
  });
});
