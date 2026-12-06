import { act, configure, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet, type ViewStyle } from "react-native";

import { Avatar } from "@/componentes/Avatar";
import { AvatarDoTopo } from "@/componentes/AvatarDoTopo";
import { MolduraDoAvatar } from "@/componentes/MolduraDoAvatar";
import { ProvedorDeTema } from "@/design/tema";
import { cores } from "@/design/tokens";
import {
  aparenciaDaLeitura,
  esquecerAparencias,
  guardarAparencia,
  useAparenciaDaConta,
} from "@/recursos/perfil/aparencia";
import type { LeituraDoPerfil, PerfilDaTela } from "@/recursos/perfil/servico";

// ---------- a foto quadrada e a moldura do site (Passo 16m, ADR 0067) ----------
const mockLerArte = jest.fn();
const mockAviso = jest.fn();
let mockUsuario: string | null = null;
const mockPerfilDaConta = jest.fn();

jest.mock("@/recursos/molduras/arquivos", () => ({
  lerArte: (m: unknown) => mockLerArte(m),
}));
jest.mock("@/seguranca/logger", () => ({
  registrar: { aviso: (...a: unknown[]) => mockAviso(...a), erro: jest.fn(), info: jest.fn() },
}));
jest.mock("@/dados/useSessao", () => ({
  useSessao: () => ({ userId: mockUsuario, email: null, pronto: true }),
}));
jest.mock("@/recursos/perfil/contexto", () => ({ fonteDoPerfil: () => ({}) }));
jest.mock("@/recursos/perfil/servico", () => ({
  perfilDaConta: (_f: unknown, id: string) => mockPerfilDaConta(id),
}));

// O avatar é escondido do leitor de tela (o nome está escrito ao lado):
// as buscas daqui olham dentro dele.
configure({ defaultIncludeHiddenElements: true });

const comTema = (no: React.ReactElement, tema: "claro" | "escuro" = "claro") =>
  render(<ProvedorDeTema escolhaInicial={tema}>{no}</ProvedorDeTema>);
const estilo = (no: { props: { style?: unknown } }) =>
  StyleSheet.flatten(no.props.style as ViewStyle) as ViewStyle;

const SEM = {
  foto: null,
  moldura: null,
  corDaMoldura: null,
  corDestaque: null,
  statusEmoji: null,
  statusTexto: null,
  statusExpiraEm: null,
};
const webview = () =>
  screen.getByTestId("webview").props as {
    source: { html: string; baseUrl?: string };
    androidLayerType?: string;
  };

let reduzido = false;
beforeEach(() => {
  jest.clearAllMocks();
  reduzido = false;
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockImplementation(async () => reduzido);
  mockLerArte.mockImplementation(async (m: string) => (m.includes("viva.js") ? "RU9H" : "QUJD"));
  mockUsuario = null;
  esquecerAparencias();
});

describe("o avatar", () => {
  it("sem foto, a inicial no quadrado de canto curto, com o contorno", () => {
    comTema(<Avatar tamanho={76} nome="ana clara" aparencia={SEM} />);
    expect(screen.getByText("A")).toBeTruthy();
    const miolo = estilo(screen.getByTestId("miolo-do-avatar"));
    expect(miolo.borderRadius).toBe(6);
    expect(miolo.borderColor).not.toBe("transparent");
    expect(screen.queryByTestId("moldura-do-avatar")).toBeNull();
  });

  it("a inicial anda por ponto de código, e o nome vazio vira ?", () => {
    comTema(<Avatar tamanho={40} nome="😀 Ana" aparencia={null} />);
    expect(screen.getByText("😀")).toBeTruthy();
    screen.unmount();
    comTema(<Avatar tamanho={40} nome="  " aparencia={null} />);
    expect(screen.getByText("?")).toBeTruthy();
  });

  it("com foto, a foto cobre o quadrado; se ela não abre, volta a inicial", () => {
    comTema(<Avatar tamanho={76} nome="Ana" aparencia={{ ...SEM, foto: "https://f/a.png" }} />);
    const foto = screen.getByTestId("foto-do-avatar");
    expect(foto.props.source).toEqual({ uri: "https://f/a.png" });
    expect(screen.queryByText("A")).toBeNull();
    act(() => fireEvent(foto, "error"));
    expect(screen.queryByTestId("foto-do-avatar")).toBeNull();
    expect(screen.getByText("A")).toBeTruthy();
  });

  it("sem foto e com o que pôr no lugar, põe", () => {
    const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
    comTema(<Avatar tamanho={40} nome="" aparencia={null} semFoto={<Text>ícone</Text>} />);
    expect(screen.getByText("ícone")).toBeTruthy();
  });

  it("com moldura: o contorno some e a moldura vem parada, em 150% e centrada", async () => {
    comTema(<Avatar tamanho={40} nome="Ana" aparencia={{ ...SEM, moldura: "cantos" }} />);
    expect(estilo(screen.getByTestId("miolo-do-avatar")).borderColor).toBe("transparent");
    await waitFor(() => expect(screen.getByTestId("webview")).toBeTruthy());
    const caixa = estilo(screen.getByTestId("moldura-do-avatar"));
    expect([caixa.left, caixa.top, caixa.width, caixa.height]).toEqual([-10, -10, 60, 60]);
    expect(webview().source.html).toContain("pauseAnimations");
    expect(webview().source.html).toContain(`--acento:${cores.claro.red}`);
    // com endereço, o Android resolve os url(#…) da arte (Passo 16q)
    expect(webview().source.baseUrl).toBe("about:blank");
    // desenhada pela CPU: na GPU do aparelho do dono, o que passa por
    // filtro do SVG some (Passo 16aa)
    expect(webview().androidLayerType).toBe("software");
    // parada, o desenho parado do site, e não o quadro zero da viva (Passo 16p)
    expect(mockLerArte).toHaveBeenCalledWith("assets/molduras/cantos.parada.svg.lzma");
    // a moldura não recebe toque: o avatar é que é o botão
    expect(screen.getByTestId("moldura-do-avatar").props.pointerEvents).toBe("none");
  });

  it("viva, a arte com animação; a que não tem parada própria usa a mesma parada", async () => {
    comTema(<Avatar tamanho={76} nome="Ana" animar aparencia={{ ...SEM, moldura: "cantos" }} />);
    await waitFor(() => expect(screen.getByTestId("webview")).toBeTruthy());
    expect(mockLerArte).toHaveBeenCalledWith("assets/molduras/cantos.svg.lzma");
    screen.unmount();
    comTema(<Avatar tamanho={40} nome="Ana" aparencia={{ ...SEM, moldura: "anel" }} />);
    await waitFor(() => expect(screen.getByTestId("webview")).toBeTruthy());
    expect(mockLerArte).toHaveBeenCalledWith("assets/molduras/anel.svg.lzma");
  });

  it("uma moldura que o app não conhece não desenha nada, e o contorno fica", () => {
    comTema(<Avatar tamanho={40} nome="Ana" aparencia={{ ...SEM, moldura: "do-futuro" }} />);
    expect(screen.queryByTestId("moldura-do-avatar")).toBeNull();
    expect(estilo(screen.getByTestId("miolo-do-avatar")).borderColor).not.toBe("transparent");
  });

  it("viva, a Chama é o fogo em canvas com a cor escolhida, no tema de quem olha", async () => {
    comTema(
      <Avatar
        tamanho={76}
        nome="Ana"
        animar
        aparencia={{ ...SEM, moldura: "chama", corDestaque: "oceano" }}
      />,
      "escuro"
    );
    await waitFor(() => expect(webview().source.html).toContain('abrir("RU9H")'));
    expect(webview().source.html).toContain("--acento:#2094C5");
    expect(webview().source.html).not.toContain("pauseAnimations");
  });

  it("com o movimento reduzido no aparelho, a moldura viva fica parada", async () => {
    reduzido = true;
    comTema(<Avatar tamanho={76} nome="Ana" animar aparencia={{ ...SEM, moldura: "chama" }} />);
    await waitFor(() => expect(webview().source.html).toContain("pauseAnimations"));
    expect(webview().source.html).not.toContain("molduraViva");
  });

  it("a arte que não deu para ler deixa o avatar sem moldura", async () => {
    mockLerArte.mockResolvedValue(null);
    comTema(<Avatar tamanho={40} nome="Ana" aparencia={{ ...SEM, moldura: "anel" }} />);
    await act(async () => {});
    expect(screen.queryByTestId("webview")).toBeNull();
  });

  it("a página que falhou lá dentro vira aviso no registro", async () => {
    comTema(<MolduraDoAvatar id="anel" tamanho={40} />);
    await waitFor(() => expect(screen.getByTestId("webview")).toBeTruthy());
    const { onMessage, onShouldStartLoadWithRequest: pode } = screen.getByTestId("webview")
      .props as {
      onMessage: (e: { nativeEvent: { data: string } }) => void;
      onShouldStartLoadWithRequest: (r: { url: string }) => boolean;
    };
    onMessage({ nativeEvent: { data: "pronta" } });
    expect(mockAviso).not.toHaveBeenCalled();
    onMessage({ nativeEvent: { data: "falhou" } });
    expect(mockAviso).toHaveBeenCalledWith("a moldura não abriu na WebView");
    // e ela não navega para lugar nenhum
    expect(pode({ url: "about:blank" })).toBe(true);
    expect(pode({ url: "https://exemplo.com" })).toBe(false);
  });
});

const perfil = (p: Partial<PerfilDaTela>): LeituraDoPerfil => ({
  origem: "servidor",
  perfil: {
    displayName: null,
    username: null,
    titulo: null,
    insignias: [],
    mostrarNivel: true,
    ...SEM,
    ...p,
  },
});

describe("a aparência da conta, para todo avatar", () => {
  it("o que a leitura do perfil diz", () => {
    expect(aparenciaDaLeitura({ origem: "nenhuma" })).toBeUndefined();
    expect(aparenciaDaLeitura({ origem: "servidor", perfil: null })).toBeNull();
    // só o que o avatar desenha: o status não entra na aparência
    expect(aparenciaDaLeitura(perfil({ moldura: "anel", foto: "https://f" }))).toEqual({
      foto: "https://f",
      moldura: "anel",
      corDaMoldura: null,
      corDestaque: null,
    });
  });

  it("o topo lê uma vez por conta, mostra a foto e acompanha o que o Perfil leu", async () => {
    mockUsuario = "ana";
    mockPerfilDaConta.mockResolvedValue(perfil({ foto: "https://f/1.png" }));
    comTema(<AvatarDoTopo tamanho={40} />);
    await waitFor(() =>
      expect(screen.getByTestId("foto-do-avatar").props.source).toEqual({ uri: "https://f/1.png" })
    );
    screen.unmount();
    comTema(<AvatarDoTopo tamanho={40} />);
    expect(mockPerfilDaConta).toHaveBeenCalledTimes(1);
    act(() => guardarAparencia("ana", perfil({ foto: "https://f/2.png" })));
    expect(screen.getByTestId("foto-do-avatar").props.source).toEqual({ uri: "https://f/2.png" });
    // sem resposta, fica a de antes
    act(() => guardarAparencia("ana", { origem: "nenhuma" }));
    expect(screen.getByTestId("foto-do-avatar").props.source).toEqual({ uri: "https://f/2.png" });
  });

  it("sem conta, a pessoa desenhada, e nada é pedido", () => {
    comTema(<AvatarDoTopo tamanho={40} />);
    expect(screen.queryByTestId("foto-do-avatar")).toBeNull();
    expect(mockPerfilDaConta).not.toHaveBeenCalled();
  });

  it("a leitura que falhou avisa e tenta de novo na próxima vez", async () => {
    mockUsuario = "bia";
    mockPerfilDaConta.mockRejectedValueOnce(new Error("rede"));
    const ler = (id: string) => mockPerfilDaConta(id) as Promise<LeituraDoPerfil>;
    function Sonda() {
      useAparenciaDaConta("bia", ler);
      return null;
    }
    render(<Sonda />);
    await waitFor(() =>
      expect(mockAviso).toHaveBeenCalledWith(
        "não deu para ler a aparência da conta",
        expect.any(Error)
      )
    );
    screen.unmount();
    mockPerfilDaConta.mockResolvedValueOnce(perfil({}));
    render(<Sonda />);
    await waitFor(() => expect(mockPerfilDaConta).toHaveBeenCalledTimes(2));
  });
});
