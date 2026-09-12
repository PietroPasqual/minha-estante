import { useState } from "react";
import { Image, Text, View } from "react-native";

import { useTema } from "@/design/tema";
import { borda, familias } from "@/design/tokens";

// ---------- a capa que não carrega não pode virar um buraco ----------
// Numa lista de sugestões, metade das obras não tem capa e outra parte tem
// uma URL que não responde. Os dois casos caem no mesmo lugar: o retângulo
// com a inicial, que é o que a estante já desenha para obra sem capa.
export function Capa({
  url,
  nome,
  largura,
  altura,
}: {
  url: string | null;
  nome: string;
  largura: number;
  altura: number;
}) {
  const { cor } = useTema();
  const [falhou, setFalhou] = useState(false);

  const moldura = {
    width: largura,
    height: altura,
    borderWidth: borda.padrao,
    borderColor: cor.ink,
    borderRadius: 4,
    backgroundColor: cor.coverBg,
    overflow: "hidden" as const,
    justifyContent: "center" as const,
    alignItems: "center" as const,
  };

  if (!url || falhou) {
    return (
      <View style={moldura}>
        <Text
          style={{
            fontFamily: familias.display,
            fontSize: Math.min(largura, altura) * 0.45,
            color: cor.muted,
          }}
        >
          {nome.trim().slice(0, 1).toUpperCase() || "?"}
        </Text>
      </View>
    );
  }

  return (
    <View style={moldura}>
      <Image
        source={{ uri: url }}
        onError={() => setFalhou(true)}
        accessibilityIgnoresInvertColors
        style={{ width: "100%", height: "100%" }}
        resizeMode="cover"
      />
    </View>
  );
}
