import { Platform, Share } from "react-native";

import { conteudoDaFolha, resultadoDaFolha, type ResultadoDaFolha } from "@/nucleo/compartilhar";

// ---------- a folha de compartilhar do sistema (Passo 9j, ADR 0036) ----------
// O `Share` do próprio React Native: nenhuma dependência nova, nenhuma
// permissão. O teste troca a função e a plataforma.
type AbrirFolha = (
  conteudo: Parameters<typeof Share.share>[0],
  opcoes?: Parameters<typeof Share.share>[1]
) => Promise<{ action: string }>;

export async function compartilharLink(
  link: string,
  abrir: AbrirFolha = Share.share,
  plataforma: string = Platform.OS
): Promise<ResultadoDaFolha> {
  const { conteudo, opcoes } = conteudoDaFolha(plataforma, link);
  try {
    const r = await abrir(conteudo as Parameters<typeof Share.share>[0], opcoes);
    return resultadoDaFolha(r?.action);
  } catch {
    // A falha não vai para o log: o que ela traria é o conteúdo, e o
    // conteúdo é o token. A tela diz o que fazer (copiar à mão).
    return "falhou";
  }
}
