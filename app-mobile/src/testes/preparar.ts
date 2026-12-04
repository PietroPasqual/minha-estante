import { screen } from "@testing-library/react-native/pure";

import { definirSaida } from "@/seguranca/logger";
import { semNome } from "@/testes/acessivel";

beforeEach(() => {
  definirSaida(null);
});

// ---------- todo elemento tocável tem nome (Passo 14e, ADR 0052) ----------
// Depois de todo caso que desenhou alguma coisa, a árvore final passa pela
// varredura (testes/acessivel.ts). Este arquivo importa o `pure` do RNTL,
// que não registra a limpeza; a limpeza automática se registra quando o
// arquivo de teste importa o RNTL — depois deste `afterEach`, e o Jest os
// roda na ordem em que foram registrados. Por isso a tela ainda está aqui.
afterEach(() => {
  let raiz;
  try {
    raiz = screen.root;
  } catch {
    // nada foi desenhado, ou o caso já desmontou a tela
    return;
  }
  const achados = semNome(raiz);
  if (achados.length) {
    throw new Error(`Sem nome para o leitor de tela: ${achados.join("; ")}`);
  }
});

// ---------- a WebView da moldura (Passo 16m, ADR 0067) ----------
// Não há WebView sem aparelho: no teste ela é uma caixa que guarda o que
// recebeu, e o HTML da moldura é testado à parte (molduras-desenho.test).
jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  const { createElement } = jest.requireActual<typeof import("react")>("react");
  return {
    WebView: (props: Record<string, unknown>) =>
      createElement(View, { testID: "webview", ...props }),
  };
});
