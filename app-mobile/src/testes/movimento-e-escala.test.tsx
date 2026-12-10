import { act, render, renderHook, screen } from "@testing-library/react-native";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { AccessibilityInfo, Modal, Text } from "react-native";

import { Marcavel } from "@/componentes/BarraDeSelecao";
import { CaixaDeMarcar } from "@/componentes/CaixaDeMarcar";
import { FiltrosDaEstante } from "@/componentes/FiltrosDaEstante";
import {
  ESCALA_MAXIMA_DO_SIMBOLO,
  entradaDaFolha,
  useMovimentoReduzido,
} from "@/design/acessibilidade";
import { ProvedorDeTema } from "@/design/tema";

// ---------- o movimento reduzido e o texto ampliado (Passo 14g, ADR 0054) ----------
jest.mock(
  "react-native-safe-area-context",
  () =>
    (
      jest.requireActual("react-native-safe-area-context/jest/mock") as {
        default: Record<string, unknown>;
      }
    ).default
);
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: jest.fn(), aviso: (...a: unknown[]) => mockAviso(...a), info: jest.fn() },
}));

type Ouvinte = (valor: boolean) => void;
let ouvinte: Ouvinte | null = null;
const remover = jest.fn();

const folhaDosFiltros = () => (
  <ProvedorDeTema>
    <FiltrosDaEstante
      visivel
      criterios={{}}
      tags={[]}
      total={0}
      aoMudar={() => {}}
      aoLimpar={() => {}}
      aoFechar={() => {}}
    />
  </ProvedorDeTema>
);

// O primeiro desenho da folha (com a cobertura ligada e o cache frio)
// passa dos 5 s do caso; o aquecimento fica fora dele.
beforeAll(async () => {
  render(folhaDosFiltros());
  await act(async () => {});
  screen.unmount();
}, 30_000);

beforeEach(() => {
  jest.clearAllMocks();
  ouvinte = null;
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation(((
    _evento: string,
    f: Ouvinte
  ) => {
    ouvinte = f;
    return { remove: remover };
  }) as never);
});

afterEach(() => jest.restoreAllMocks());

describe("o movimento reduzido", () => {
  it("começa desligado e lê o que o sistema diz", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    const { result } = renderHook(() => useMovimentoReduzido());
    expect(result.current).toBe(false);
    await act(async () => {});
    expect(result.current).toBe(true);
  });

  it("acompanha a mudança com o app aberto, e solta a escuta ao sair", async () => {
    const { result, unmount } = renderHook(() => useMovimentoReduzido());
    await act(async () => {});
    expect(result.current).toBe(false);
    act(() => ouvinte?.(true));
    expect(result.current).toBe(true);
    act(() => ouvinte?.(false));
    expect(result.current).toBe(false);
    unmount();
    expect(remover).toHaveBeenCalledTimes(1);
  });

  it("se o sistema não responde, fica desligado, e a falha vai ao registro", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockRejectedValue(new Error("x"));
    const { result } = renderHook(() => useMovimentoReduzido());
    await act(async () => {});
    expect(result.current).toBe(false);
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para ler o 'reduzir movimento'",
      expect.any(Error)
    );
  });

  it("a folha desliza, ou só aparece", () => {
    expect(entradaDaFolha(false)).toBe("slide");
    expect(entradaDaFolha(true)).toBe("fade");
  });

  it("a folha dos filtros entra conforme o sistema", async () => {
    const abrir = () => render(folhaDosFiltros());
    abrir();
    await act(async () => {});
    expect(screen.UNSAFE_getByType(Modal).props.animationType).toBe("slide");
    screen.unmount();
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    abrir();
    await act(async () => {});
    expect(screen.UNSAFE_getByType(Modal).props.animationType).toBe("fade");
  });
});

describe("o símbolo na caixa fixa", () => {
  it("o ✓ da caixa de marcar para de crescer em 1,5×", () => {
    render(
      <ProvedorDeTema>
        <Marcavel nome="Berserk" marcada aoAlternar={() => {}}>
          <CaixaDeMarcar marcada />
          <Text>Berserk</Text>
        </Marcavel>
      </ProvedorDeTema>
    );
    expect(ESCALA_MAXIMA_DO_SIMBOLO).toBe(1.5);
    expect(screen.getByText("✓", { includeHiddenElements: true }).props.maxFontSizeMultiplier).toBe(
      1.5
    );
    // o texto de verdade continua sem teto
    // (o cartão dentro da caixa fica escondido do leitor de tela: a caixa já
    // diz o nome)
    expect(
      screen.getByText("Berserk", { includeHiddenElements: true }).props.maxFontSizeMultiplier
    ).toBeUndefined();
  });
});

// ---------- o que o código-fonte garante ----------
const RAIZ = join(__dirname, "..", "..");
function arquivos(dir: string): string[] {
  return readdirSync(join(RAIZ, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? arquivos(join(dir, e.name))
      : e.name.endsWith(".tsx") && !e.name.includes(".test.")
        ? [join(dir, e.name)]
        : []
  );
}
const FONTES = [...arquivos("app"), ...arquivos("src/componentes")].map((caminho) => ({
  caminho,
  texto: readFileSync(join(RAIZ, caminho), "utf8"),
}));

describe("o código-fonte", () => {
  it("nada trava o tamanho do texto do sistema", () => {
    const travas = FONTES.filter(({ texto }) => /allowFontScaling=\{false\}/.test(texto));
    expect(travas.map((f) => f.caminho)).toEqual([]);
  });

  it("toda folha (Modal) entra conforme o movimento reduzido", () => {
    const fora = FONTES.filter(
      ({ texto }) =>
        (texto.match(/<Modal\b/g) ?? []).length !==
        (texto.match(/animationType=\{entradaDaFolha\(movimentoReduzido\)\}/g) ?? []).length
    );
    expect(fora.map((f) => f.caminho)).toEqual([]);
  });

  it("os símbolos em caixa fixa têm o teto", () => {
    const esperado: Record<string, number> = {
      "app/obra/[id].tsx": 1,
      "app/perfil.tsx": 1,
      "src/componentes/AnotacaoEResenha.tsx": 1,
      "src/componentes/CaixaDeMarcar.tsx": 1,
      "src/componentes/EscolherCapa.tsx": 1,
      // o +1 do detalhe saiu para o botão comum (Passo 16c, ADR 0058)
      "src/componentes/BotaoMaisUm.tsx": 1,
    };
    const contagem = Object.fromEntries(
      Object.keys(esperado).map((caminho) => [
        caminho,
        (
          FONTES.find((f) => f.caminho === caminho)?.texto.match(
            /maxFontSizeMultiplier=\{ESCALA_MAXIMA_DO_SIMBOLO\}/g
          ) ?? []
        ).length,
      ])
    );
    expect(contagem).toEqual(esperado);
  });
});
