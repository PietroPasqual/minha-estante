import { Pressable, Text, View } from "react-native";

import { useTema } from "@/design/tema";
import { borda, espaco, familias, status as tokensDeStatus } from "@/design/tokens";
import type { Obra } from "@/recursos/estante/repositorio";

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
        width: 36,
        height: 116,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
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
      <Text
        numberOfLines={1}
        style={{
          fontFamily: familias.display,
          fontSize: 12,
          color: cor.ink,
          transform: [{ rotate: "-90deg" }],
          width: 84,
          textAlign: "left",
        }}
      >
        {obra.name}
      </Text>
    </Pressable>
  );
}
