import { memo } from "react";
import { Pressable, Text, View } from "react-native";

import { CaixaDeMarcar, TAMANHO_DA_CAIXA } from "@/componentes/CaixaDeMarcar";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, status as tokensDeStatus } from "@/design/tokens";
import { rotuloDoStatus } from "@/nucleo/tipos";
import type { Obra } from "@/recursos/estante/repositorio";

const LARGURA = 36;
const ALTURA = 116;

// ---------- a lombada ----------
// A assinatura do Passo 2: a obra vira uma lombada vertical com a cor do
// status na cabeça. Ela é estreita, então o alvo de toque vem da altura —
// 116 pt passa dos 48 dp do Android com folga. Saiu da Estante para cá
// porque a Pilha também a usa, no carrossel; duas cópias divergiriam no
// primeiro ajuste feito de um lado só.
export const Lombada = memo(function Lombada({
  obra,
  altura = ALTURA,
  aoAbrir,
  aoSegurar,
  marcacao,
}: {
  obra: Obra;
  altura?: number;
  aoAbrir: () => void;
  aoSegurar?: () => void;
  marcacao?: boolean;
}) {
  const { cor } = useTema();
  const corDoStatus = cor[tokensDeStatus[obra.status].cor];
  const emSelecao = marcacao !== undefined;
  const comprimento = Math.max(
    emSelecao ? 40 : 60,
    altura - 24 - (emSelecao ? TAMANHO_DA_CAIXA + espaco.respiro : 0)
  );

  return (
    <Pressable
      onPress={aoAbrir}
      onLongPress={aoSegurar}
      accessibilityRole="button"
      accessibilityLabel={`${obra.name}, ${rotuloDoStatus(obra)}`}
      style={{
        width: LARGURA,
        height: altura,
        borderWidth: borda.padrao,
        borderColor: marcacao ? cor.red : cor.ink,
        borderRadius: 4,
        backgroundColor: cor.coverBg,
        overflow: "hidden",
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: espaco.apertado,
      }}
    >
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 6,
          backgroundColor: corDoStatus,
        }}
      />
      {marcacao ? (
        <View
          testID="borda-da-marcacao"
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            borderWidth: borda.enfase - borda.padrao,
            borderColor: cor.red,
            borderRadius: 4 - borda.padrao,
          }}
        />
      ) : null}
      {emSelecao ? (
        <View
          style={{
            position: "absolute",
            top: 6 + espaco.respiro,
            left: (LARGURA - borda.padrao * 2 - TAMANHO_DA_CAIXA) / 2,
          }}
        >
          <CaixaDeMarcar marcada={marcacao} />
        </View>
      ) : null}
      {/* ---------- o nome deitado (Passo 16b, ADR 0057) ----------
          O texto girado era medido na largura da lombada (36) antes de
          girar: saía "Elec…" na prévia e, no Android, o começo cortado
          ("eed"). Agora a caixa do texto já nasce com o comprimento da
          lombada e é girada inteira em volta do próprio centro; o nome
          corre de baixo para cima e as reticências caem no fim. */}
      <View
        style={{
          position: "absolute",
          width: comprimento,
          height: LARGURA - borda.padrao * 2,
          left: (LARGURA - borda.padrao * 2 - comprimento) / 2,
          top:
            altura -
            borda.padrao * 2 -
            espaco.apertado -
            comprimento / 2 -
            (LARGURA - borda.padrao * 2) / 2,
          justifyContent: "center",
          transform: [{ rotate: "-90deg" }],
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            fontFamily: familias.corpoBold,
            fontSize: 13,
            letterSpacing: 0.3,
            color: cor.ink,
          }}
        >
          {obra.name}
        </Text>
      </View>
    </Pressable>
  );
});
