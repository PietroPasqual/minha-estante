import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Profiler } from "react";
import { render, cleanup, act } from "@testing-library/react";

vi.mock("../lib/supabase", () => ({
  sb: {
    channel: () => ({
      on() {
        return this;
      },
      subscribe() {
        return this;
      },
    }),
    removeChannel: () => {},
  },
}));
vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => ({ ...o, id: "r" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "../store/useStore";
import { useSync } from "./useSync";
import { useRealtimeObras } from "./useRealtimeObras";
import { useMensagens } from "./useMensagens";
import { useNovidades } from "./useNovidades";

// Estes hooks moram no App, acima de tudo. Se algum deles assinar o
// estado inteiro (`const { ... } = useStore()` sem seletor), qualquer
// mudança — um toast, marcar um capítulo, o progresso da conferência —
// redesenha a aplicação inteira, e nenhuma otimização abaixo adianta.
function AppFalso() {
  useSync();
  useRealtimeObras();
  useMensagens();
  useNovidades();
  return <div>árvore</div>;
}

describe("hooks da raiz não redesenham o app à toa", () => {
  beforeEach(() => {
    useStore.setState({
      user: { id: "u1" },
      obras: [],
      toast: null,
      conferindo: null,
      pendentes: 0,
      selecionadas: [],
      naoLidas: [],
      novidades: {},
    });
  });
  afterEach(cleanup);

  it("toast, seleção e progresso não custam redesenho da árvore", () => {
    let renders = 0;
    render(
      <Profiler
        id="app"
        onRender={() => {
          renders++;
        }}
      >
        <AppFalso />
      </Profiler>
    );
    const naMontagem = renders;

    act(() => {
      useStore.setState({ toast: { msg: "oi", desfazer: null } });
    });
    act(() => {
      useStore.setState({ toast: null });
    });
    act(() => {
      useStore.setState({ conferindo: { feitas: 1, total: 3, nome: "x" } });
    });
    act(() => {
      useStore.setState({ selecionadas: ["1"] });
    });

    expect(renders).toBe(naMontagem);
  });
});
