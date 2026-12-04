import { type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { useTema } from "@/design/tema";

// ---------- o carimbo do site (Passo 16j) ----------
// A marca que o Estanty trouxe do site e do primeiro desenho do app: a
// borda de 2 na tinta e a sombra dura, deslocada 3 para baixo e para a
// direita (`box-shadow: 3px 3px 0 var(--ink)` no `index.css`). Ao tocar,
// a peça desce sobre a sombra, como um carimbo.
//
// Só o que REGISTRA leitura usa o carimbo — o +1 e o "+" da barra. O resto
// segue chapado (ADR 0062): espalhada por tudo, a sombra deixava de dizer
// "aperte aqui", que é o que ela diz no site.
//
// O RN não desenha sombra dura: a sombra é uma camada da tinta atrás da
// peça. O deslocamento fica dentro de quem chama (a margem de 3 abaixo e à
// direita), para um cartão com o canto cortado não comer a sombra.
export const DESLOCAMENTO_DO_CARIMBO = 3;

export function Carimbo({
  children,
  arredondamento,
  fundo,
  pressionado = false,
  style,
}: {
  children: ReactNode;
  arredondamento: number;
  fundo: string;
  pressionado?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { cor } = useTema();
  const d = DESLOCAMENTO_DO_CARIMBO;
  const afundou = pressionado ? d - 1 : 0;
  return (
    <View style={[{ marginRight: d, marginBottom: d }, style]}>
      <View
        pointerEvents="none"
        testID="sombra-do-carimbo"
        style={{
          position: "absolute",
          top: d,
          left: d,
          right: -d,
          bottom: -d,
          borderRadius: arredondamento,
          backgroundColor: cor.ink,
        }}
      />
      <View
        style={{
          flexGrow: 1,
          borderWidth: 2,
          borderColor: cor.ink,
          borderRadius: arredondamento,
          backgroundColor: fundo,
          alignItems: "center",
          justifyContent: "center",
          transform: afundou ? [{ translateX: afundou }, { translateY: afundou }] : undefined,
        }}
      >
        {children}
      </View>
    </View>
  );
}
