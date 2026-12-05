import { Pressable, Text, View } from "react-native";

import { IconeEstrela } from "@/componentes/Icones";
import { useTema } from "@/design/tema";
import { espaco } from "@/design/tokens";

// ---------- a escala é 1–10, e não 1–5 ----------
// Cinco estrelas, cada METADE valendo um ponto. É o que o
// `components/Estrelas.jsx` da web desenha e o que `obras_rating_check`
// permite (`rating >= 0 and rating <= 10`). A primeira versão disto aqui
// gravava 0,5 a 5,0: quem desse 4 estrelas no app veria 2 na web, e quem
// desse 4 na web veria 5 cheias no app. Nada estoura — os dois lados só
// mostram a nota errada da mesma linha.
export const NOTA_MAXIMA = 10;
export const ESTRELAS = 5;
export const PASSO = 1;

// 48 por estrela, e cada metade com 24 de largura: o mínimo de alvo da
// WCAG 2.5.8. Com 30, a metade tinha 15, e dar nota ímpar pedia mira (o
// site passou pelo mesmo e foi a 44, e a 52 no celular).
const LARGURA = 48;
const ALTURA = 48;
const DESENHO = 36;

export const rotuloDaNota = (nota: number | null | undefined): string =>
  nota === null || nota === undefined ? "sem nota" : `${nota} de ${NOTA_MAXIMA}`;

// ---------- a meia estrela é recortada, e não um caractere ----------
// A estrela é a do site (`IconeEstrela`, a mesma do favorito): apagada, o
// traço na `muted`; acesa, o traço na tinta e o miolo dourado. A meia é a
// cheia por cima da apagada, dentro de uma caixa de metade da largura.
// Antes era o "★" com a apagada na `linha` (a tinta a 16%): sem nota, as
// cinco quase não se viam.
function Estrela({ preenchimento }: { preenchimento: 0 | 0.5 | 1 }) {
  const centro = {
    width: LARGURA,
    height: ALTURA,
    alignItems: "center",
    justifyContent: "center",
  } as const;
  return (
    <View style={centro}>
      <IconeEstrela tamanho={DESENHO} cheia={preenchimento === 1} />
      {preenchimento === 0.5 ? (
        <View
          testID="meia-estrela"
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: LARGURA / 2,
            overflow: "hidden",
          }}
        >
          <View style={centro}>
            <IconeEstrela tamanho={DESENHO} cheia />
          </View>
        </View>
      ) : null}
    </View>
  );
}

// ---------- meia nota sem meio controle ----------
// A nota da web vai de 0,5 em 0,5. Num toque de polegar não dá para pedir
// que a pessoa acerte metade de um alvo, então cada estrela tem duas metades
// tocáveis, de 24 por 48. Tocar de
// novo no valor atual limpa a nota — é como se desfaz sem um botão "limpar"
// ocupando a linha.
export function Estrelas({
  nota,
  aoMudar,
}: {
  nota: number | null;
  aoMudar: (nota: number | null) => void;
}) {
  const { cor } = useTema();
  const atual = nota ?? 0;

  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel="Nota"
      accessibilityValue={{ min: 0, max: NOTA_MAXIMA, now: atual, text: rotuloDaNota(nota) }}
      style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}
    >
      {Array.from({ length: ESTRELAS }, (_, i) => i + 1).map((posicao) => (
        <View key={posicao}>
          <Estrela preenchimento={preenchimentoDe(atual, posicao)} />
          <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, flexDirection: "row" }}>
            {[posicao * 2 - 1, posicao * 2].map((valor) => (
              <Pressable
                key={valor}
                onPress={() => aoMudar(atual === valor ? null : valor)}
                accessibilityRole="button"
                accessibilityLabel={`Dar nota ${valor}`}
                style={{ width: LARGURA / 2, height: ALTURA }}
              />
            ))}
          </View>
        </View>
      ))}
      <Text style={{ marginLeft: espaco.apertado, fontSize: 13, color: cor.muted }}>
        {rotuloDaNota(nota)}
      </Text>
    </View>
  );
}

// A estrela na posição N cobre os pontos 2N-1 e 2N. Regra idêntica à do
// `components/Estrelas.jsx` da web.
export function preenchimentoDe(nota: number, posicao: number): 0 | 0.5 | 1 {
  const cheia = posicao * 2;
  if (nota >= cheia) return 1;
  if (nota >= cheia - 1) return 0.5;
  return 0;
}
