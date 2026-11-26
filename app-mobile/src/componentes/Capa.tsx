import { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";

import { Pontilhado } from "@/componentes/Pontilhado";
import { useTema } from "@/design/tema";
import { borda, deslocamentoDaSombra, familias, raio } from "@/design/tokens";

// ---------- a capa que não carrega não pode virar um buraco ----------
// Numa lista de sugestões, metade das obras não tem capa e outra parte tem
// uma URL que não responde. Os dois casos caem no mesmo lugar: o retângulo
// com a inicial, que é o que a estante já desenha para obra sem capa.
//
// ---------- a inicial fica SEMPRE por baixo (Passo 16b, ADR 0057) ----------
// No primeiro APK, as capas do TMDB apareciam como quadrados vazios: a
// imagem não chegava e o `onError` não vinha (uma conexão que trava não
// é um erro, e o Android espera). O desenho da inicial agora está sempre
// atrás da imagem — ela o cobre quando chega, e enquanto não chega, ou se
// nunca chegar, a capa tem cara de capa. Para o leitor de tela, a letra
// não existe: quem lê o cartão já ouve o nome da obra.
//
// O desenho é o `.cover-ph` do site: o fundo da capa com pontos e a
// inicial na letra de cartaz.
export function Capa({
  url,
  nome,
  largura,
  altura,
  comSombra = false,
}: {
  url: string | null;
  nome: string;
  largura: number;
  altura: number;
  comSombra?: boolean;
}) {
  const { cor } = useTema();
  const [falhou, setFalhou] = useState(false);
  const deslocamento = comSombra ? deslocamentoDaSombra.padrao : 0;

  return (
    <View style={{ width: largura + deslocamento, height: altura + deslocamento }}>
      {comSombra ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: deslocamento,
            top: deslocamento,
            width: largura,
            height: altura,
            borderRadius: raio.medio,
            backgroundColor: cor.ink,
          }}
        />
      ) : null}
      <View
        style={{
          width: largura,
          height: altura,
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.medio,
          backgroundColor: cor.coverBg,
          overflow: "hidden",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Pontilhado cor={cor.ink} opacidade={0.2} passo={9} raio={1.2} />
        <Text
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            fontFamily: familias.display,
            fontSize: Math.min(largura, altura) * 0.5,
            color: cor.ink,
          }}
        >
          {nome.trim().slice(0, 1).toUpperCase() || "?"}
        </Text>
        {url && !falhou ? (
          <Image
            source={{ uri: url }}
            onError={() => setFalhou(true)}
            accessibilityIgnoresInvertColors
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
        ) : null}
      </View>
    </View>
  );
}
