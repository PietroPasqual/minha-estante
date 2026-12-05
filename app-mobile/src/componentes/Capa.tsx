import { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";

import { useTema } from "@/design/tema";
import { borda, familias, raio } from "@/design/tokens";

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
// O desenho é o da mídia do Steely (ADR 0062): o fundo um tom acima da
// superfície, a borda fina e a inicial em Space Grotesk, apagada.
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
  // A falha vale para a URL que falhou: trocada a capa (no Editar), a nova
  // tenta carregar. Antes, um `falhou` booleano ficava preso, e a capa
  // nova só aparecia depois de sair e voltar da tela.
  const [falhouEm, setFalhouEm] = useState<string | null>(null);
  const falhou = url !== null && falhouEm === url;

  return (
    <View
      style={{
        width: largura,
        height: altura,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.pequeno,
        backgroundColor: cor.coverBg,
        overflow: "hidden",
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          fontFamily: familias.display,
          fontSize: Math.min(largura, altura) * 0.42,
          color: cor.muted,
        }}
      >
        {nome.trim().slice(0, 1).toUpperCase() || "?"}
      </Text>
      {url && !falhou ? (
        <Image
          source={{ uri: url }}
          onError={() => setFalhouEm(url)}
          accessibilityIgnoresInvertColors
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      ) : null}
    </View>
  );
}
