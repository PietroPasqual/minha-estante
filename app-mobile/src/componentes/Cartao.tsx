import { type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { useTema } from "@/design/tema";
import { borda, raio } from "@/design/tokens";

type Props = {
  children: ReactNode;
  arredondamento?: number;
  // A borda de destaque — o que antes era a cor da sombra.
  cor?: string;
  pressionado?: boolean;
  discreto?: boolean;
  style?: StyleProp<ViewStyle>;
};

// ---------- o cartão é chapado (ADR 0062) ----------
// O cartão do Steely: a superfície um tom acima do papel, uma borda fina
// e o canto redondo — no lugar da caixa de borda grossa com a sombra
// deslocada. O destaque, que era a cor da sombra, passa a ser a cor da
// borda; o toque, que afundava a caixa, acende a superfície.
//
// O canto corta o que está dentro (a capa no alto de um cartão, o
// rodapé de outra cor): sem isso, o fundo do filho vazava pela curva.
export function Cartao({
  children,
  arredondamento = raio.medio,
  cor,
  pressionado = false,
  discreto = false,
  style,
}: Props) {
  const { cor: paleta } = useTema();
  return (
    <View
      style={[
        {
          borderWidth: discreto ? borda.fina : borda.padrao,
          borderColor: cor ?? (discreto ? paleta.contorno : paleta.ink),
          borderRadius: arredondamento,
          backgroundColor: pressionado ? paleta.surface2 : paleta.surface,
          overflow: "hidden",
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
