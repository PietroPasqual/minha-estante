import { Stack } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Text, View } from "react-native";

import { BotaoDeAcao } from "@/componentes/Formulario";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useTema } from "@/design/tema";
import { espaco, tipografia } from "@/design/tokens";
import {
  interpretar,
  NOME_DO_STREAMING,
  relogio,
  rotuloDoEpisodio,
  type SessaoBruta,
} from "@/nucleo/assistindo";
import { acompanhar, type Acompanhamento, type EpisodioVisto } from "@/nucleo/episodioAssistido";
import {
  abrirAjustesDeAcesso,
  disponivel,
  lerSessoes,
  observarSessoes,
  temAcesso,
} from "@/recursos/assistindo/nativo";

// ---------- O que está passando (ADR 0076) ----------
// A primeira tela do visto automático: mostra o que os streamings publicam
// agora, interpretado e em bruto. O bruto fica à vista de propósito nesta
// fase — é com ele que se confere, no aparelho, em que chave cada app põe a
// série e o episódio. Ainda não grava nada na estante: os episódios que
// passam do limite só aparecem numa lista, enquanto a tela está aberta.
export default function AssistindoAgora() {
  const { cor } = useTema();
  const [acesso, setAcesso] = useState(temAcesso);
  // A primeira leitura já no estado inicial; depois, só por evento.
  const [sessoes, setSessoes] = useState<SessaoBruta[]>(() => (temAcesso() ? lerSessoes() : []));

  const acompanhamento = useRef<Acompanhamento>({});
  const [vistos, setVistos] = useState<EpisodioVisto[]>([]);

  const reler = useCallback(() => {
    const ok = temAcesso();
    const lidas = ok ? lerSessoes() : [];
    setAcesso(ok);
    setSessoes(lidas);
    const leituras = lidas.map(interpretar).filter((a) => a !== null);
    const r = acompanhar(acompanhamento.current, leituras, Date.now());
    acompanhamento.current = r.acompanhamento;
    if (r.vistos.length > 0) setVistos((v) => [...r.vistos, ...v]);
  }, []);

  // Relê ao voltar dos Ajustes (onde o acesso é concedido) e a cada mudança
  // que o sistema avisa. Com algo tocando, relê a cada segundo só para a
  // posição andar na tela.
  useEffect(() => {
    const estado = AppState.addEventListener("change", (s) => {
      if (s === "active") reler();
    });
    const desligar = acesso ? observarSessoes(reler) : () => {};
    return () => {
      estado.remove();
      desligar();
    };
  }, [acesso, reler]);

  const tocando = sessoes.some((s) => s.estado === 3);
  useEffect(() => {
    if (!tocando) return;
    const id = setInterval(reler, 1000);
    return () => clearInterval(id);
  }, [tocando, reler]);

  const fraco = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };
  const forte = { fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 22 };

  return (
    <Tela titulo="Assistindo agora" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
      <Stack.Screen options={{ title: "Assistindo agora" }} />

      {!disponivel ? (
        <Text style={fraco}>
          Este aparelho não lê o que os streamings estão tocando. Só funciona no Android, num build
          com o módulo de sessões de mídia.
        </Text>
      ) : !acesso ? (
        <View style={{ gap: espaco.padrao }}>
          <Text style={forte}>
            Para ver o que está passando na Netflix, no HBO Max, no Disney+ e no Crunchyroll, o
            Android pede o acesso a notificações.
          </Text>
          <Text style={fraco}>
            O Estanty não lê as suas notificações: o acesso é a porta que o Android usa para
            entregar o que os players estão tocando. Só os quatro streamings são lidos; música,
            podcast e outros apps ficam de fora. Dá para tirar o acesso nos Ajustes a qualquer hora.
          </Text>
          <BotaoDeAcao rotulo="Abrir os Ajustes" aoTocar={abrirAjustesDeAcesso} />
        </View>
      ) : sessoes.length === 0 ? (
        <Text style={fraco}>Nada tocando nos streamings agora.</Text>
      ) : (
        sessoes.map((s, i) => {
          const a = interpretar(s);
          if (!a) return null;
          const episodio = rotuloDoEpisodio(a);
          const posicao =
            a.posicaoMs === null
              ? "posição desconhecida"
              : a.duracaoMs === null
                ? relogio(a.posicaoMs)
                : `${relogio(a.posicaoMs)} de ${relogio(a.duracaoMs)} (${Math.round((a.fracao ?? 0) * 100)}%)`;
          return (
            <View
              key={`${s.pacote}-${i}`}
              style={{ gap: espaco.apertado, marginBottom: espaco.padrao }}
            >
              <TituloDeSecao>{NOME_DO_STREAMING[a.streaming]}</TituloDeSecao>
              <Text style={forte}>{a.serie ?? "Série não informada pelo app"}</Text>
              <Text style={fraco}>
                {[episodio, a.tituloDoEpisodio].filter(Boolean).join(" · ") ||
                  "Episódio não informado pelo app"}
              </Text>
              <Text style={fraco}>{`${a.estado} · ${posicao}`}</Text>
              <Text selectable style={{ ...fraco, fontFamily: "monospace", fontSize: 12 }}>
                {Object.entries(s.metadata)
                  .map(([k, v]) => `${k.replace("android.media.metadata.", "")} = ${String(v)}`)
                  .join("\n") || "(sem metadata)"}
              </Text>
            </View>
          );
        })
      )}

      {vistos.length > 0 && (
        <View style={{ gap: espaco.apertado, marginTop: espaco.padrao }}>
          <TituloDeSecao>Contaria como assistido</TituloDeSecao>
          {vistos.map((v, i) => (
            <Text key={i} style={fraco}>
              {[
                NOME_DO_STREAMING[v.streaming],
                v.serie,
                rotuloDoEpisodio(v),
                v.tituloDoEpisodio,
                `${relogio(v.assistidoMs)} assistidos de ${relogio(v.duracaoMs)}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          ))}
        </View>
      )}
    </Tela>
  );
}
