import { useEffect } from "react";
import { View, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { useMovimentoReduzido } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { borda, raio } from "@/design/tokens";

// ---------- esqueleto editorial (papel + tinta) ----------
// Usa os tokens `skelA` e `skelB` com borda fina em `cor.linha`,
// mantendo a identidade visual mesmo durante o carregamento. Com
// movimento reduzido ativo, permanece estático.
export function Esqueleto({
  largura,
  altura,
  arredondamento = raio.medio,
  style,
}: {
  largura?: number | `${number}%`;
  altura: number;
  arredondamento?: number;
  style?: ViewStyle;
}) {
  const { cor } = useTema();
  const reduzido = useMovimentoReduzido();
  const pulso = useSharedValue(0);

  useEffect(() => {
    if (reduzido) {
      pulso.value = 0;
      return;
    }
    pulso.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 750, easing: Easing.inOut(Easing.linear) }),
        withTiming(0, { duration: 750, easing: Easing.inOut(Easing.linear) })
      ),
      -1,
      false
    );
  }, [reduzido, pulso]);

  const estiloPulso = useAnimatedStyle(() => ({
    opacity: reduzido ? 1 : 0.45 + pulso.value * 0.55,
  }));

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width: largura ?? "100%",
          height: altura,
          borderWidth: borda.padrao,
          borderColor: cor.linha,
          borderRadius: arredondamento,
          backgroundColor: cor.skelB,
          overflow: "hidden",
        },
        style,
      ]}
    >
      <Animated.View
        style={[
          {
            width: "100%",
            height: "100%",
            backgroundColor: cor.skelA,
          },
          estiloPulso,
        ]}
      />
    </View>
  );
}
