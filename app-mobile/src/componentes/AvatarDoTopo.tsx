import { useCallback } from "react";

import { Avatar } from "@/componentes/Avatar";
import { IconePessoa } from "@/componentes/Icones";
import { useSessao } from "@/dados/useSessao";
import { useTema } from "@/design/tema";
import { useAparenciaDaConta } from "@/recursos/perfil/aparencia";
import { fonteDoPerfil } from "@/recursos/perfil/contexto";
import { perfilDaConta } from "@/recursos/perfil/servico";

// A porta do Perfil no topo das abas é a própria foto, com a moldura
// PARADA (ADR 0067): é um avatar pequeno que está em toda tela, e o site
// também só anima a moldura nos avatares grandes. Nas abas fora de foco,
// a moldura desmonta para manter apenas 1 WebView ativa.
export function AvatarDoTopo({ tamanho, ativa = true }: { tamanho: number; ativa?: boolean }) {
  const { cor } = useTema();
  const { userId } = useSessao();
  const ler = useCallback((id: string) => perfilDaConta(fonteDoPerfil(), id), []);
  const aparencia = useAparenciaDaConta(userId, ler);
  // Sem foto, a pessoa desenhada de antes (Passo 16e).
  return (
    <Avatar
      tamanho={tamanho}
      nome=""
      aparencia={aparencia}
      mostrarMoldura={ativa}
      semFoto={<IconePessoa tamanho={tamanho / 2} cor={cor.ink} />}
    />
  );
}
