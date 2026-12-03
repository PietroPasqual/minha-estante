import { Pressable, Text, View } from "react-native";

import { useTema } from "@/design/tema";
import { borda, espaco, familias, status as tokensDeStatus } from "@/design/tokens";
import type { Obra } from "@/recursos/estante/repositorio";

const LARGURA = 36;
const ALTURA = 116;
// Do pé da lombada até perto da faixa do status.
const COMPRIMENTO_DO_NOME = 92;

// ---------- a lombada ----------
// A assinatura do Passo 2: a obra vira uma lombada vertical com a cor do
// status na cabeça. Ela é estreita, então o alvo de toque vem da altura —
// 116 pt passa dos 48 dp do Android com folga. Saiu da Estante para cá
// porque a Pilha também a usa, no carrossel; duas cópias divergiriam no
// primeiro ajuste feito de um lado só.
export function Lombada({
  obra,
  aoAbrir,
  aoSegurar,
}: {
  obra: Obra;
  aoAbrir: () => void;
  aoSegurar?: () => void;
}) {
  const { cor } = useTema();
  const corDoStatus = cor[tokensDeStatus[obra.status].cor];

  return (
    <Pressable
      onPress={aoAbrir}
      onLongPress={aoSegurar}
      accessibilityRole="button"
      accessibilityLabel={`${obra.name}, ${tokensDeStatus[obra.status].rotulo}`}
      style={{
        width: LARGURA,
        height: ALTURA,
        borderWidth: borda.padrao,
        borderColor: cor.linha,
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
      {/* ---------- o nome deitado (Passo 16b, ADR 0057) ----------
          O texto girado era medido na largura da lombada (36) antes de
          girar: saía "Elec…" na prévia e, no Android, o começo cortado
          ("eed"). Agora a caixa do texto já nasce com o comprimento da
          lombada e é girada inteira em volta do próprio centro; o nome
          corre de baixo para cima e as reticências caem no fim. */}
      <View
        style={{
          position: "absolute",
          width: COMPRIMENTO_DO_NOME,
          height: LARGURA - borda.padrao * 2,
          left: (LARGURA - borda.padrao * 2 - COMPRIMENTO_DO_NOME) / 2,
          top:
            ALTURA -
            borda.padrao * 2 -
            espaco.apertado -
            COMPRIMENTO_DO_NOME / 2 -
            (LARGURA - borda.padrao * 2) / 2,
          justifyContent: "center",
          transform: [{ rotate: "-90deg" }],
        }}
      >
        <Text
          numberOfLines={1}
          style={{ fontFamily: familias.display, fontSize: 13, letterSpacing: 0.3, color: cor.ink }}
        >
          {obra.name}
        </Text>
      </View>
    </Pressable>
  );
}
