import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { calcularStats, leuDeMadrugada, type Stats } from "@/nucleo/conquistas";
import { filtrarObras } from "@/nucleo/filtros";
import { resumirSemana } from "@/nucleo/resumo";
import { porSemana, type Leitura } from "@/nucleo/streak";
import {
  backupMarcado,
  contagensDaConta,
  corujaMarcada,
  marcarCoruja,
  type Resultado,
} from "@/recursos/conquistas/contagens";
import { fonteDasContagens } from "@/recursos/conquistas/contexto";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra } from "@/recursos/estante/repositorio";
import { registrar } from "@/seguranca/logger";

// ---------- as conquistas da conta, para quem precisar delas ----------
// Saiu das Estatísticas (Passo 12b) no 12c, quando o Perfil passou a
// precisar das mesmas conquistas para o título e as insígnias (ADR 0039):
// duas telas com duas contas diferentes mostrariam dois conjuntos de
// conquistas abertas. Na web são três (o Stats, o cartão do título e o das
// insígnias leem contextos diferentes); aqui é uma.
//
// A estante e os últimos 182 dias de leituras vêm do aparelho; as
// contagens (amigos, grupos, obras de amigo, o alvo da meta), do servidor,
// com o que ficou guardado como reserva — e andam à parte: a tela não
// espera a rede para abrir.
const JANELA_DA_HISTORIA = "1970-01-01T00:00:00.000Z";

export const diaMes = (t: number) => {
  const d = new Date(t);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export type ConquistasDaConta = {
  obras: Obra[] | null;
  // A estante inteira, arquivadas incluídas: os números do acervo do
  // Perfil contam as arquivadas à parte (Passo 16e, ADR 0060).
  todas: Obra[] | null;
  leituras: Leitura[];
  agora: Date;
  erro: boolean;
  semanas: ReturnType<typeof porSemana>;
  // `null` enquanto as obras não chegaram
  stats: Stats | null;
  // `null` enquanto o servidor não respondeu e nada ficou guardado
  contagens: Resultado | null;
  servidorRespondeu: boolean;
  // "20/09" quando as contagens são as guardadas; `null` quando são de
  // agora ou quando não há nenhuma
  atualizadas: string | null;
};

export function useConquistasDaConta(userId: string | null): ConquistasDaConta {
  const [obras, setObras] = useState<Obra[] | null>(null);
  const [todasAsObras, setTodasAsObras] = useState<Obra[] | null>(null);
  const [leituras, setLeituras] = useState<Leitura[]>([]);
  const [erro, setErro] = useState(false);
  const [agora, setAgora] = useState(() => new Date());
  const [contagens, setContagens] = useState<Resultado | null>(null);
  const [coruja, setCoruja] = useState(false);
  const [fezBackup, setFezBackup] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return undefined;
      let viva = true;
      void obterRepositorio()
        .then(async (repo) => {
          const todas = await repo.todas(userId);
          const historia = await repo.leituras.desde(userId, JANELA_DA_HISTORIA);
          if (!viva) return;
          setObras(filtrarObras(todas));
          setTodasAsObras(todas);
          setLeituras(historia);
          setAgora(new Date());
          setErro(false);
          // A Coruja que abriu não fecha: a marca fica, mesmo quando a
          // leitura da madrugada sair da janela de 182 dias.
          if (leuDeMadrugada(historia)) await marcarCoruja(userId);
          const marcada = await corujaMarcada(userId);
          const backup = await backupMarcado(userId);
          if (viva) {
            setCoruja(marcada);
            setFezBackup(backup);
          }
        })
        .catch((e: unknown) => {
          registrar.erro("as conquistas não conseguiram ler o aparelho", e);
          if (viva) setErro(true);
        });
      void contagensDaConta(fonteDasContagens(), userId).then((r) => {
        if (viva) setContagens(r);
      });
      return () => {
        viva = false;
      };
    }, [userId])
  );

  const semanas = porSemana(leituras, agora);
  const doServidor = contagens?.contagens ?? null;
  const stats = obras
    ? calcularStats(
        obras,
        {
          amigos: doServidor?.amigos,
          grupos: doServidor?.grupos,
          importadas: doServidor?.importadas,
          maxSemana: Math.max(0, ...semanas.valores),
          leituras,
          meta: doServidor
            ? { alvo: doServidor.alvo, lidos: resumirSemana(leituras, agora).lidos }
            : null,
          // O backup exportado NESTE aparelho (Passo 12f); o da web é do
          // navegador e não chega aqui.
          fezBackup,
          coruja,
        },
        agora.getTime()
      )
    : null;

  return {
    obras,
    todas: todasAsObras,
    leituras,
    agora,
    erro,
    semanas,
    stats,
    contagens,
    servidorRespondeu: doServidor !== null,
    atualizadas:
      doServidor && contagens && !contagens.aoVivo ? diaMes(Date.parse(doServidor.em)) : null,
  };
}
