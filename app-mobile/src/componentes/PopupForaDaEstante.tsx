import { usePathname, useRouter } from "expo-router";
import { useMemo } from "react";

import { Confirmacao } from "@/componentes/Confirmacao";
import { NOME_DO_STREAMING, rotuloDoEpisodio } from "@/nucleo/assistindo";
import { usePendenciasAssistindo } from "@/recursos/assistindo/contexto";

// Pop-up global exibido quando a pessoa entra no app depois de terminar um
// filme ou episódio de uma obra que ainda não está na estante.
export function PopupForaDaEstante() {
  const router = useRouter();
  const pathname = usePathname();
  const { estanteCarregada, vistosPendentes, casar, dispensar } = usePendenciasAssistindo();

  // Casar cada pendente varre a estante e o catálogo: só refaz quando a lista
  // ou o casamento mudam, e não a cada troca de rota.
  const candidato = useMemo(
    () =>
      vistosPendentes.flatMap((v) => {
        const casamento = casar(v);
        return casamento.situacao === "fora-da-estante" ? [{ v, casamento }] : [];
      })[0] ?? null,
    [vistosPendentes, casar]
  );

  if (!estanteCarregada || pathname === "/obra/nova") return null;

  if (!candidato) return null;

  const { v, casamento } = candidato;
  const ehFilme = v.tipo === "filme" || casamento.tipos[0] === "filme";
  const streaming = NOME_DO_STREAMING[v.streaming];
  const ep = rotuloDoEpisodio(v);

  const titulo = ehFilme ? "Adicionar filme à estante?" : "Adicionar série à estante?";
  const texto = ehFilme
    ? `Você terminou "${casamento.nome}" (${streaming}), mas ele ainda não está na sua estante. Quer adicionar como finalizado?`
    : ep
      ? `Você terminou "${casamento.nome}" (${ep} · ${streaming}), mas essa obra ainda não está na sua estante. Quer adicionar agora?`
      : `Você terminou um episódio de "${casamento.nome}" (${streaming}), mas essa obra ainda não está na sua estante. Quer adicionar agora?`;

  const aoAdicionar = () => {
    const tipo = casamento.tipos[0] ?? (ehFilme ? "filme" : "serie");
    void dispensar(v.id);
    router.push({
      pathname: "/obra/nova",
      params: {
        nome: casamento.nome,
        tipo,
        ...(ehFilme ? { status: "finalizado" } : { status: "lendo" }),
        ...(!ehFilme && v.episodio !== null ? { capitulo: String(v.episodio) } : {}),
      },
    });
  };

  return (
    <Confirmacao
      visivel
      titulo={titulo}
      texto={texto}
      rotuloDaAcao="Adicionar à estante"
      rotuloDaSaida="Agora não"
      aoConfirmar={aoAdicionar}
      aoCancelar={() => void dispensar(v.id)}
    />
  );
}
