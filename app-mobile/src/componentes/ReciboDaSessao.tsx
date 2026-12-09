import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Capa } from "@/componentes/Capa";
import { Botao } from "@/componentes/Cronometro";
import { IconeChama } from "@/componentes/Icones";
import { entradaDaFolha, useMovimentoReduzido } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { capTravado } from "@/nucleo/releitura";
import { ritmoCurto, tempoDaSessao } from "@/nucleo/ritmoDaSessao";
import { fmtChap, tipoDe } from "@/nucleo/tipos";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- o recibo da sessão (ADR 0085) ----------
// "Encerrar" com capítulos marcados não pergunta mais nada: a sessão sabe
// de onde partiu e onde está. O que faltava era mostrar o que ela rendeu,
// no momento em que isso ainda importa — de onde a onde, três números, a
// semana e a sequência —, e a porta para a próxima coisa: avaliar, se a
// obra acabou. O mesmo recibo da web, palavra por palavra.
//
// O tempo chega congelado, do instante em que o recibo abriu: um número
// que continua andando enquanto se lê deixa de ser recibo. A borda é a de
// tinta, de 2, como as notas do app impresso.
export type SemanaDoRecibo = {
  lidos: number;
  alvo: number;
  streak: number;
  hojeLido: boolean;
};

export function ReciboDaSessao({
  visivel,
  obra,
  nestaSessao,
  decorridoMs,
  semana,
  aoConcluir,
  aoContinuar,
  aoAvaliar,
}: {
  visivel: boolean;
  obra: Obra;
  nestaSessao: number;
  decorridoMs: number;
  // `null` enquanto a semana não foi lida do aparelho
  semana: SemanaDoRecibo | null;
  aoConcluir: () => void;
  aoContinuar: () => void;
  aoAvaliar: () => void;
}) {
  const { cor } = useTema();
  const insercoes = useSafeAreaInsets();
  const movimentoReduzido = useMovimentoReduzido();
  const t = tipoDe(obra);
  const ritmo = ritmoCurto(Math.floor(decorridoMs / 60000), nestaSessao, t.unidade);
  const numeros: { rotulo: string; valor: string; falado?: string }[] = [
    { rotulo: "Avanço", valor: `+${fmtChap(nestaSessao)} ${t.unidade}` },
    { rotulo: "Tempo", valor: tempoDaSessao(decorridoMs) },
    { rotulo: "Ritmo", valor: ritmo ?? "—", falado: ritmo ?? "sem conta" },
  ];
  const alvo = semana?.alvo ?? 0;
  const dias = semana?.streak ?? 0;
  const lidos = semana?.lidos ?? 0;

  return (
    <Modal
      visible={visivel}
      transparent
      animationType={entradaDaFolha(movimentoReduzido)}
      onRequestClose={aoContinuar}
      statusBarTranslucent
    >
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          paddingHorizontal: espaco.folgado,
          paddingTop: insercoes.top + espaco.folgado,
          paddingBottom: insercoes.bottom + espaco.folgado,
        }}
      >
        <Pressable
          onPress={aoContinuar}
          accessibilityRole="button"
          accessibilityLabel="Continuar lendo: fechar o recibo"
          style={StyleSheet.absoluteFill}
        >
          <View style={[StyleSheet.absoluteFill, { backgroundColor: cor.veu }]} />
        </Pressable>
        {/* Com a fonte do sistema grande, o recibo rola em vez de vazar. */}
        <ScrollView style={{ flexGrow: 0 }} bounces={false}>
          <View
            accessibilityViewIsModal
            style={{
              backgroundColor: cor.paper,
              borderWidth: borda.padrao,
              borderColor: cor.ink,
              borderRadius: raio.grande,
              padding: espaco.folgado,
              gap: espaco.padrao,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
              <Capa url={obra.coverUrl} nome={obra.name} largura={44} altura={64} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  accessibilityRole="header"
                  style={{
                    fontFamily: familias.corpoExtrabold,
                    fontSize: tipografia.rotulo.tamanho,
                    letterSpacing: 0.8,
                    textTransform: "uppercase",
                    color: cor.red,
                  }}
                >
                  Recibo da sessão
                </Text>
                <Text
                  numberOfLines={2}
                  style={{
                    fontFamily: familias.marca,
                    fontSize: 20,
                    lineHeight: 24,
                    letterSpacing: 0.5,
                    textTransform: "uppercase",
                    color: cor.ink,
                  }}
                >
                  {obra.name}
                </Text>
                <Text
                  accessibilityLabel={`De ${t.unidade} ${fmtChap(obra.chapter - nestaSessao)} a ${
                    t.unidade
                  } ${fmtChap(obra.chapter)}`}
                  style={{
                    fontFamily: familias.contador,
                    fontSize: 14,
                    color: cor.muted,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {`${t.unidade} ${fmtChap(obra.chapter - nestaSessao)} → ${t.unidade} ${fmtChap(
                    obra.chapter
                  )}`}
                </Text>
              </View>
            </View>

            {/* Os três números, entre a linha de tinta de cima e a de baixo.
                Cada linha é lida inteira: "Tempo: 31 min". */}
            <View
              style={{
                borderTopWidth: borda.padrao,
                borderBottomWidth: borda.padrao,
                borderColor: cor.ink,
              }}
            >
              {numeros.map(({ rotulo, valor, falado }, i) => (
                <View
                  key={rotulo}
                  accessible
                  accessibilityLabel={`${rotulo}: ${falado ?? valor}`}
                  style={{
                    flexDirection: "row",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    gap: espaco.padrao,
                    paddingVertical: espaco.apertado,
                    paddingHorizontal: 2,
                    borderTopWidth: i ? borda.fina : 0,
                    borderTopColor: cor.linha,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: familias.corpoBold,
                      fontSize: tipografia.meta.tamanho,
                      color: cor.muted,
                    }}
                  >
                    {rotulo}
                  </Text>
                  <Text
                    style={{
                      flexShrink: 1,
                      textAlign: "right",
                      fontFamily: familias.contador,
                      fontSize: 18,
                      color: cor.ink,
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {valor}
                  </Text>
                </View>
              ))}
            </View>

            {alvo > 0 || dias > 0 ? (
              <View style={{ gap: espaco.apertado }}>
                {alvo > 0 ? (
                  <View style={{ gap: espaco.respiro }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Text
                        style={{
                          fontFamily: familias.corpoBold,
                          fontSize: tipografia.meta.tamanho,
                          color: cor.muted,
                        }}
                      >
                        Meta da semana
                      </Text>
                      <Text
                        style={{
                          fontFamily: familias.contador,
                          fontSize: 14,
                          color: lidos >= alvo ? cor.green : cor.ink,
                          fontVariant: ["tabular-nums"],
                        }}
                      >
                        {`${fmtChap(lidos)} / ${alvo}`}
                      </Text>
                    </View>
                    <View
                      accessible
                      accessibilityLabel={`${fmtChap(lidos)} de ${alvo} capítulos nesta semana`}
                      style={{
                        height: 8,
                        borderRadius: raio.pequeno,
                        backgroundColor: cor.surface2,
                        overflow: "hidden",
                      }}
                    >
                      <View
                        style={{
                          width: `${Math.round(Math.min(1, lidos / alvo) * 100)}%`,
                          height: "100%",
                          backgroundColor: lidos >= alvo ? cor.green : cor.red,
                        }}
                      />
                    </View>
                  </View>
                ) : null}
                {dias > 0 ? (
                  <View
                    accessible
                    accessibilityLabel={`Sequência de ${dias === 1 ? "1 dia" : `${dias} dias`}${
                      semana?.hojeLido ? ", com hoje já lido" : ", e hoje ainda não"
                    }`}
                    style={{ flexDirection: "row", alignItems: "center", gap: espaco.respiro }}
                  >
                    <IconeChama tamanho={18} acesa={Boolean(semana?.hojeLido)} />
                    <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.ink }}>
                      <Text style={{ fontFamily: familias.contador }}>{dias}</Text>
                      {dias === 1 ? " dia seguido" : " dias seguidos"}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            <View style={{ gap: espaco.apertado }}>
              <Botao rotulo="Concluir sessão" principal aoTocar={aoConcluir} />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
                <View style={{ flexGrow: 1, flexBasis: 140 }}>
                  <Botao rotulo="Continuar lendo" aoTocar={aoContinuar} />
                </View>
                {capTravado(obra) ? (
                  <View style={{ flexGrow: 1, flexBasis: 140 }}>
                    <Botao rotulo="Avaliar / Resenhar" aoTocar={aoAvaliar} />
                  </View>
                ) : null}
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
