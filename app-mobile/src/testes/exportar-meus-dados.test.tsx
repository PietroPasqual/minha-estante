import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ProvedorDeTema } from "@/design/tema";

// ---------- o botão "Exportar todos os meus dados" (Passo 12h, ADR 0044) ----------
// O componente sozinho: é o mesmo na tela Dados e backup e no passo de
// cópia da exclusão da conta.
const mockExportar = jest.fn();
jest.mock("@/recursos/backup/meusDados", () => ({
  ...jest.requireActual<object>("@/recursos/backup/meusDados"),
  exportarMeusDados: (...a: unknown[]) => mockExportar(...a),
}));
const mockFonte = { pagina: jest.fn() };
jest.mock("@/recursos/backup/contexto", () => ({ fonteDosDados: () => mockFonte }));
const mockEntregar = jest.fn();
jest.mock("@/recursos/backup/entregar", () => ({
  entregarArquivo: (...a: unknown[]) => mockEntregar(...a),
}));
let mockQuadro = { pendentes: 0, quarentena: 0, esperandoBackoff: 0, deOutraConta: 0 };
let mockFilaFalha = false;
jest.mock("@/sync/contexto", () => ({
  obterFila: async () => {
    if (mockFilaFalha) throw new Error("banco");
    return { diagnostico: async () => mockQuadro };
  },
}));
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: jest.fn(), aviso: (...a: unknown[]) => mockAviso(...a), info: jest.fn() },
}));

const { ExportarMeusDados } = jest.requireActual<typeof import("@/componentes/ExportarMeusDados")>(
  "@/componentes/ExportarMeusDados"
);
const { NadaVeioDoServidor } = jest.requireActual<typeof import("@/recursos/backup/meusDados")>(
  "@/recursos/backup/meusDados"
);

const ANA = "ana";
const arquivo = (contagem: Record<string, number>, incompleto?: unknown[]) => ({
  contagem,
  completo: !incompleto,
  ...(incompleto ? { incompleto } : {}),
});

async function montar(aoSalvar?: () => void) {
  render(
    <ProvedorDeTema>
      <ExportarMeusDados userId={ANA} {...(aoSalvar ? { aoSalvar } : {})} />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(botao()).toBeTruthy());
}
const botao = () => screen.getByRole("button", { name: "Exportar todos os meus dados" });

beforeAll(async () => {
  const { unmount } = render(
    <ProvedorDeTema>
      <ExportarMeusDados userId={ANA} />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(botao()).toBeTruthy());
  unmount();
}, 30_000);

beforeEach(() => {
  jest.clearAllMocks();
  mockQuadro = { pendentes: 0, quarentena: 0, esperandoBackoff: 0, deOutraConta: 0 };
  mockFilaFalha = false;
  mockExportar.mockResolvedValue({ entrega: "salvo", arquivo: arquivo({ obras: 3, perfil: 1 }) });
});

it("diz o que sai, e que as mensagens dos outros para você vão junto", async () => {
  await montar();
  expect(screen.getByText(/^Tudo o que o Estanty guarda de você no servidor/)).toBeTruthy();
  expect(screen.getByText(/as mensagens que outras pessoas\s+mandaram para você/)).toBeTruthy();
  expect(screen.queryByText(/ainda não sub/)).toBeNull();
});

it("o que ainda não subiu deste aparelho é dito antes, e conta as paradas", async () => {
  mockQuadro = { pendentes: 2, quarentena: 1, esperandoBackoff: 0, deOutraConta: 9 };
  await montar();
  await waitFor(() =>
    expect(
      screen.getByText(
        '3 alterações deste aparelho ainda não subiram e não estarão no arquivo. Para levar a estante como está aqui, use "Exportar a estante".'
      )
    ).toBeTruthy()
  );
});

it("uma alteração, no singular", async () => {
  mockQuadro = { pendentes: 1, quarentena: 0, esperandoBackoff: 0, deOutraConta: 0 };
  await montar();
  await waitFor(() =>
    expect(
      screen.getByText(/^1 alteração deste aparelho ainda não subiu e não estará/)
    ).toBeTruthy()
  );
});

it("a fila que não abre não impede exportar, e vai ao registro", async () => {
  mockFilaFalha = true;
  await montar();
  await waitFor(() =>
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para ler a fila antes de exportar",
      expect.any(Error)
    )
  );
  expect(botao().props.accessibilityState).toEqual({ disabled: false });
});

it("salvo: a frase conta os registros, e avisa quem precisa saber", async () => {
  const aoSalvar = jest.fn();
  await montar(aoSalvar);
  await act(async () => {
    fireEvent.press(botao());
  });
  const [dep] = mockExportar.mock.calls[0] as [
    { fonte: unknown; userId: string; entregar: unknown },
  ];
  expect(dep.userId).toBe(ANA);
  expect(dep.fonte).toBe(mockFonte);
  await waitFor(() => expect(screen.getByText("Seus dados saíram: 4 registros.")).toBeTruthy());
  expect(aoSalvar).toHaveBeenCalledTimes(1);
});

it("faltando partes, diz quantas", async () => {
  mockExportar.mockResolvedValueOnce({
    entrega: "salvo",
    arquivo: arquivo({ obras: 3 }, [{ o_que: "mensagens", motivo: "x" }]),
  });
  await montar();
  await act(async () => {
    fireEvent.press(botao());
  });
  await waitFor(() =>
    expect(
      screen.getByText('Saíram 3 registros, mas 1 parte faltou — veja "incompleto" no arquivo.')
    ).toBeTruthy()
  );
});

it("desistiu de salvar: nada foi salvo, e ninguém é avisado de cópia", async () => {
  mockExportar.mockResolvedValueOnce({ entrega: "cancelado", arquivo: arquivo({ obras: 3 }) });
  const aoSalvar = jest.fn();
  await montar(aoSalvar);
  await act(async () => {
    fireEvent.press(botao());
  });
  await waitFor(() =>
    expect(screen.getByText("Nada foi salvo: o arquivo não saiu do aparelho.")).toBeTruthy()
  );
  expect(aoSalvar).not.toHaveBeenCalled();
});

it("sem servidor: a frase diz que nada foi exportado", async () => {
  mockExportar.mockRejectedValueOnce(new NadaVeioDoServidor("a conexão caiu no meio"));
  await montar();
  await act(async () => {
    fireEvent.press(botao());
  });
  expect(screen.getByRole("alert").props.children).toBe(
    "Não deu para falar com o servidor. Nada foi exportado."
  );
  expect(mockAviso).toHaveBeenCalledWith("não deu para exportar os dados", expect.any(Error));
});

it("outra falha: nada foi salvo, e o botão volta", async () => {
  mockExportar.mockRejectedValueOnce(new Error("disco cheio"));
  await montar();
  await act(async () => {
    fireEvent.press(botao());
  });
  expect(screen.getByRole("alert").props.children).toBe(
    "Não deu para exportar agora. Nada foi salvo."
  );
  expect(botao().props.accessibilityState).toEqual({ disabled: false });
});

it("o andamento diz o que está sendo reunido, e quando é hora de salvar", async () => {
  let andar: (a: { feitas: number; total: number; o_que: string }) => void = () => {};
  let soltar: (v: unknown) => void = () => {};
  mockExportar.mockImplementationOnce(
    (_dep: unknown, aoAndar: typeof andar) =>
      new Promise((r) => {
        andar = aoAndar;
        soltar = r;
      })
  );
  await montar();
  await act(async () => {
    fireEvent.press(botao());
  });
  expect(screen.getByText("Reunindo…")).toBeTruthy();
  expect(screen.getByLabelText("Reunindo os dados")).toBeTruthy();
  await act(async () => {
    andar({ feitas: 9, total: 20, o_que: "grupos_mensagens" });
  });
  expect(screen.getByText("Reunindo grupos mensagens… (10 de 20)")).toBeTruthy();
  await act(async () => {
    andar({ feitas: 20, total: 20, o_que: "" });
  });
  expect(screen.getByText("Tudo reunido. Escolha onde salvar o arquivo.")).toBeTruthy();
  await act(async () => {
    soltar({ entrega: "salvo", arquivo: arquivo({ obras: 1 }) });
  });
  await waitFor(() => expect(screen.getByText("Seus dados saíram: 1 registro.")).toBeTruthy());
  expect(screen.queryByText(/^Reunindo/)).toBeNull();
});

it("dois toques antes de redesenhar reúnem uma vez só", async () => {
  let soltar: (v: unknown) => void = () => {};
  mockExportar.mockImplementationOnce(
    () =>
      new Promise((r) => {
        soltar = r;
      })
  );
  await montar();
  const b = botao();
  await act(async () => {
    fireEvent.press(b);
    fireEvent.press(b);
  });
  expect(mockExportar).toHaveBeenCalledTimes(1);
  await act(async () => {
    soltar({ entrega: "salvo", arquivo: arquivo({}) });
  });
  // e depois de terminar, o próximo vale
  await act(async () => {
    fireEvent.press(botao());
  });
  expect(mockExportar).toHaveBeenCalledTimes(2);
});
