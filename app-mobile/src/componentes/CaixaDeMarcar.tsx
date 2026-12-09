import { Text, View } from "react-native";

import { ESCALA_MAXIMA_DO_SIMBOLO } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { borda, familias, raio } from "@/design/tokens";

export const TAMANHO_DA_CAIXA = 28;

export function CaixaDeMarcar({ marcada }: { marcada: boolean }) {
  const { cor } = useTema();
  return (
    <View
      testID="caixa-de-marcar"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: TAMANHO_DA_CAIXA,
        height: TAMANHO_DA_CAIXA,
        borderRadius: raio.pequeno,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        backgroundColor: marcada ? cor.red : cor.surface,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {marcada ? (
        <Text
          maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
          style={{
            fontFamily: familias.corpoBold,
            fontSize: 16,
            lineHeight: 20,
            color: cor.sobreRed,
          }}
        >
          ✓
        </Text>
      ) : null}
    </View>
  );
}
