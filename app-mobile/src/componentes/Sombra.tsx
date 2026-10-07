import { memo, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { useTema } from "@/design/tema";
import { borda, deslocamentoDaSombra, raio, type AlturaDeSombra } from "@/design/tokens";

type Props = {
  children: ReactNode;
  altura?: AlturaDeSombra;
  arredondamento?: number;
  cor?: string;
  pressionado?: boolean;
  style?: StyleProp<ViewStyle>;
};

const Camada = memo(function Camada({
  deslocamento,
  arredondamento,
  cor,
}: {
  deslocamento: number;
  arredondamento: number;
  cor: string;
}) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: deslocamento,
        left: deslocamento,
        right: -deslocamento,
        bottom: -deslocamento,
        backgroundColor: cor,
        borderRadius: arredondamento,
      }}
    />
  );
});

export function Sombra({
  children,
  altura = "padrao",
  arredondamento = raio.medio,
  cor,
  pressionado = false,
  style,
}: Props) {
  const { cor: paleta } = useTema();
  const cheio = deslocamentoDaSombra[altura];
  const deslocamento = pressionado ? Math.max(1, cheio - 2) : cheio;

  return (
    <View style={[{ position: "relative" }, style]}>
      <Camada deslocamento={deslocamento} arredondamento={arredondamento} cor={cor ?? paleta.ink} />
      {/* A caixa cresce com quem a estica (uma fileira de cartões da mesma
          altura): a sombra é do tamanho de fora, e a borda tem de ser
          também (Passo 16c, ADR 0058). */}
      <View
        style={{
          flexGrow: 1,
          borderWidth: borda.padrao,
          borderColor: paleta.ink,
          borderRadius: arredondamento,
          backgroundColor: paleta.surface,
          transform: pressionado ? [{ translateX: 2 }, { translateY: 2 }] : undefined,
        }}
      >
        {children}
      </View>
    </View>
  );
}
