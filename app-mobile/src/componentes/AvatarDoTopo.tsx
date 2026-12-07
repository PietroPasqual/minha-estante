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
// também só anima a moldura nos avatares grandes.
export function AvatarDoTopo({ tamanho }: { tamanho: number }) {
  const { cor } = useTema();
  const { userId } = useSessao();
  const ler = useCallback((id: string) => perfilDaConta(fonteDoPerfil(), id), []);
  const aparencia = useAparenciaDaConta(userId, ler);
  // Sem foto, a pessoa desenhada de antes (Passo 16e).
  return (
    <Avatar
      tamanho={tamanho}
      nome=""
      // TESTE: sem moldura (WebView) no cabeçalho, para isolar a causa das telas quebradas.
      aparencia={aparencia ? { ...aparencia, moldura: null } : null}
      semFoto={<IconePessoa tamanho={tamanho / 2} cor={cor.ink} />}
    />
  );
}
