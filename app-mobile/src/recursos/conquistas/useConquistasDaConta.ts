import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { calcularStats, leuDeMadrugada, type Stats } from "@/nucleo/conquistas";
import { filtrarObras } from "@/nucleo/filtros";
import { semanaAtual } from "@/nucleo/meta";
import { porSemana, type Leitura } from "@/nucleo/streak";
import {
  backupMarcado,
  contagensDaConta,
  corujaMarcada,
  marcarCoruja,
  type Resultado,
} from "@/recursos/conquistas/contagens";
import { fonteDasContagens } from "@/recursos/conquistas/contexto";
import { ouvirEstante } from "@/recursos/estante/avisos";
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
const SEMANA_MS = 7 * 86_400_000;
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
  // Lê o aparelho de novo (o "Tentar de novo" da tela que falhou).
  tentarDeNovo: () => void;
};

// ---------- a leitura que falhou tenta de novo sozinha (Passo 16f, ADR 0061) ----------
// No terceiro APK, depois de uma queda de rede, a leitura do aparelho
// falhou enquanto a sincronização gravava, e a tela ficou no erro até a
// pessoa sair e voltar. Agora ela tenta de novo duas vezes, e relê quando
// a descida avisa que a estante mudou.
export const ESPERAS_DA_RELEITURA = [1500, 4000] as const;

export function useConquistasDaConta(userId: string | null): ConquistasDaConta {
  const [obras, setObras] = useState<Obra[] | null>(null);
  const [todasAsObras, setTodasAsObras] = useState<Obra[] | null>(null);
  const [leituras, setLeituras] = useState<Leitura[]>([]);
  const [erro, setErro] = useState(false);
  const [agora, setAgora] = useState(() => new Date());
  const [contagens, setContagens] = useState<Resultado | null>(null);
  const [coruja, setCoruja] = useState(false);
  const [fezBackup, setFezBackup] = useState(false);
  const [rodada, setRodada] = useState(0);
  // As tentativas automáticas contam por tela, e zeram quando uma leitura
  // dá certo — ou quando a pessoa pede de novo.
  const tentativas = useRef(0);
  const tentarDeNovo = useCallback(() => {
    tentativas.current = 0;
    setErro(false);
    setRodada((r) => r + 1);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return undefined;
      // Cada rodada nova (tentar de novo, a estante mudou) é uma leitura nova.
      void rodada;
      let viva = true;
      let releitura: ReturnType<typeof setTimeout> | null = null;
      void obterRepositorio()
        .then(async (repo) => {
          const [todas, historia] = await Promise.all([
            repo.todas(userId),
            repo.leituras.desde(userId, JANELA_DA_HISTORIA),
          ]);
          if (!viva) return;
          setObras(filtrarObras(todas));
          setTodasAsObras(todas);
          setLeituras(historia);
          setAgora(new Date());
          setErro(false);
          tentativas.current = 0;
          // A Coruja que abriu não fecha: a marca fica, mesmo quando a
          // leitura da madrugada sair da janela de 182 dias.
          if (leuDeMadrugada(historia)) await marcarCoruja(userId);
          const [marcada, backup] = await Promise.all([
            corujaMarcada(userId),
            backupMarcado(userId),
          ]);
          if (viva) {
            setCoruja(marcada);
            setFezBackup(backup);
          }
        })
        .catch((e: unknown) => {
          registrar.erro("as conquistas não conseguiram ler o aparelho", e);
          if (!viva) return;
          const espera = ESPERAS_DA_RELEITURA[tentativas.current];
          if (espera !== undefined) {
            tentativas.current += 1;
            releitura = setTimeout(() => {
              if (viva) setRodada((r) => r + 1);
            }, espera);
            return;
          }
          setErro(true);
        });
      void contagensDaConta(fonteDasContagens(), userId).then((r) => {
        if (viva) setContagens(r);
      });
      return () => {
        viva = false;
        if (releitura) clearTimeout(releitura);
      };
    }, [userId, rodada])
  );

  // A descida grava em segundo plano: quando ela avisa, a tela relê.
  useEffect(
    () =>
      ouvirEstante((dono) => {
        if (dono === userId) setRodada((r) => r + 1);
      }),
    [userId]
  );

  // ---------- o que se deriva das leituras, uma vez por leitura ----------
  // A história inteira vem do aparelho (a sequência do Perfil precisa dela),
  // e o Perfil renderiza uma vez por cada resposta que chega — cinco ou
  // seis. Refazer estas contas a cada render, sobre milhares de linhas, é
  // o que deixava a tela lenta. Aqui elas só se refazem quando as leituras
  // (ou o instante) mudam, e só olham as últimas semanas: o corte é por
  // texto ISO, com folga de dois dias, e vale para as duas contas, que
  // ignoram o que é anterior à janela de oito semanas.
  const recentes = useMemo(() => {
    const corte = new Date(agora.getTime() - 9 * SEMANA_MS - 2 * 86_400_000).toISOString();
    return leituras.filter((l) => String(l.created_at) >= corte);
  }, [leituras, agora]);
  const semanas = useMemo(() => porSemana(recentes, agora), [recentes, agora]);
  // A meta da semana: só o `lidos` — a sequência que o `resumirSemana`
  // também calcula não entra aqui (o Perfil a mostra pelo próprio cartão).
  const lidosDaSemana = useMemo(() => {
    const semana = semanaAtual(agora);
    return Math.max(
      0,
      recentes
        .filter((l) => semanaAtual(new Date(l.created_at)) === semana)
        .reduce((soma, l) => soma + Number(l.delta), 0)
    );
  }, [recentes, agora]);
  const doServidor = contagens?.contagens ?? null;
  const stats = useMemo(
    () =>
      obras
        ? calcularStats(
            obras,
            {
              amigos: doServidor?.amigos,
              grupos: doServidor?.grupos,
              importadas: doServidor?.importadas,
              maxSemana: Math.max(0, ...semanas.valores),
              leituras,
              meta: doServidor ? { alvo: doServidor.alvo, lidos: lidosDaSemana } : null,
              // O backup exportado NESTE aparelho (Passo 12f); o da web é do
              // navegador e não chega aqui.
              fezBackup,
              coruja,
            },
            agora.getTime()
          )
        : null,
    [obras, doServidor, semanas, leituras, lidosDaSemana, fezBackup, coruja, agora]
  );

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
    tentarDeNovo,
  };
}
