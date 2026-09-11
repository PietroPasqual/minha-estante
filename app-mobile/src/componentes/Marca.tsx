import { View, Text, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Rect } from "react-native-svg";

import { useTema } from "@/design/tema";
import { PROPORCOES_DA_PILHA, familias } from "@/design/tokens";

type PilhaProps = {
  tamanho?: number;
  corDaBarra?: string;
  corDoMeio?: string;
  style?: StyleProp<ViewStyle>;
};

export function Pilha({ tamanho = 24, corDaBarra, corDoMeio, style }: PilhaProps) {
  const { cor } = useTema();
  const clara = corDaBarra ?? cor.mastInk;
  const meio = corDoMeio ?? cor.red;
  const { larguraDaBarraDoMeio } = PROPORCOES_DA_PILHA;

  return (
    <View style={style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={tamanho} height={tamanho} viewBox="0 0 100 100">
        <Rect x={18} y={22} width={64} height={16} rx={4} fill={clara} />
        <Rect x={18} y={42} width={64 * larguraDaBarraDoMeio} height={16} rx={4} fill={meio} />
        <Rect x={18} y={62} width={64} height={16} rx={4} fill={clara} />
      </Svg>
    </View>
  );
}

type MarcaProps = {
  tamanho?: number;
  cor?: string;
  style?: StyleProp<ViewStyle>;
};

export function Marca({ tamanho = 20, cor, style }: MarcaProps) {
  const { cor: paleta } = useTema();
  const tinta = cor ?? paleta.mastInk;

  return (
    <View
      style={[{ flexDirection: "row", alignItems: "center", gap: 8 }, style]}
      accessibilityRole="header"
      accessibilityLabel="Estanty"
    >
      <Pilha tamanho={tamanho * 1.2} />
      <Text
        style={{
          fontFamily: familias.display,
          fontSize: tamanho,
          letterSpacing: 1,
          textTransform: "uppercase",
          color: tinta,
        }}
      >
        Estanty
      </Text>
    </View>
  );
}
