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
